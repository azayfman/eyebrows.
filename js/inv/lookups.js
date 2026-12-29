import { get, snap, hasRelay } from '../core/net.js';
import { secret } from '../core/store.js';
import { num, big, usd, day, when, regionName } from '../core/dom.js';
import { km, findPlaces } from '../core/geo.js';
// Every lookup returns { facts, items:[{ kind, label, rel, c, facts, url, back, note }], note }. c = how sure: 3 certain, 2 likely, 1 name match only.
const j = (src, url, o = {}) => get(url, { src, ttl: 6e5, timeout: 20000, ...o }),
  Q = encodeURIComponent;
const dns = async (n, t) => (await j('Google Public DNS', `https://dns.google/resolve?name=${Q(n)}&type=${t}`)).Answer || [];
const PORTN = p =>
  ({
    21: 'FTP',
    22: 'SSH',
    23: 'Telnet',
    25: 'mail',
    53: 'DNS',
    80: 'web',
    443: 'secure web',
    445: 'file sharing',
    3389: 'remote desktop',
    3306: 'MySQL',
    5432: 'PostgreSQL',
    8080: 'web',
  })[p];
const vcard = e => {
  const v = k => e.vcardArray?.[1]?.find(x => x[0] === k)?.[3];
  return { fn: v('fn') || v('org'), email: v('email'), roles: e.roles || [] };
};
const base = d => {
  const p = d.split('.');
  return p.length > 2 && /^(co|com|org|net|gov|ac|edu)$/.test(p.at(-2)) && p.at(-1).length === 2
    ? p.slice(-3).join('.')
    : p.slice(-2).join('.');
};
const norm = s =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const CORP = /\b(inc|llc|ltd|limited|corp|corporation|company|co|gmbh|ag|plc|sa|bv|nv|the)\b/g,
  bare = s => norm(s).replace(CORP, '').replace(/\s+/g, ' ').trim();
/* Wikidata */
const WD = async p => {
  const r = await j('Wikidata', 'https://www.wikidata.org/w/api.php?format=json&origin=*&' + new URLSearchParams(p));
  if (r.error) throw new Error('Wikidata: ' + r.error.info);
  return r;
};
const REL = {
  P31: 'is a',
  P106: 'works as',
  P39: 'held the post',
  P108: 'worked for',
  P69: 'studied at',
  P102: 'member of party',
  P463: 'member of',
  P1830: 'owns',
  P112: ['founded by', 'person'],
  P169: ['led by', 'person'],
  P488: ['chaired by', 'person'],
  P127: ['owned by', 'org'],
  P749: ['part of', 'org'],
  P355: ['has subsidiary', 'org'],
  P159: ['head office in', 'place'],
  P17: ['country', 'country'],
  P452: 'works in',
  P1056: 'makes',
  P414: 'traded on',
};
const PERSON = { P39: 'topic', P108: 'org', P69: 'org', P102: 'org', P463: 'org', P1830: 'org' };
async function wikidata(label, person) {
  const s = await WD({ action: 'wbsearchentities', search: label, language: 'en', type: 'item', limit: 8 });
  if (!s.search.length) return { note: 'Wikidata has no entry under this name.' };
  const ids = s.search.map(x => x.id),
    e = (
      await WD({
        action: 'wbgetentities',
        ids: ids.join('|'),
        props: 'claims|labels|descriptions|sitelinks',
        languages: 'en',
        sitefilter: 'enwiki',
      })
    ).entities,
    val = (x, p) =>
      (x.claims?.[p] || [])
        .filter(c => c.rank !== 'deprecated' && c.mainsnak.datavalue)
        .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'))
        .map(c => c.mainsnak.datavalue.value),
    human = x => val(x, 'P31').some(v => v.id === 'Q5');
  const hit = ids
    .map(i => e[i])
    .find(x => (person ? human(x) : !human(x) && (x.claims?.P856 || x.claims?.P159 || x.claims?.P452 || x.claims?.P571)));
  if (!hit)
    return { note: person ? 'No public figure under this name in Wikidata.' : 'No organisation under this name in Wikidata.' };
  const want = person
      ? ['P39', 'P108', 'P69', 'P102', 'P463', 'P1830']
      : ['P112', 'P169', 'P488', 'P127', 'P749', 'P355', 'P159', 'P17'],
    plain = person ? ['P106'] : ['P452', 'P1056', 'P414'],
    refs = [
      ...new Set(
        [...want, ...plain]
          .flatMap(p =>
            val(hit, p)
              .slice(0, 9)
              .map(v => v.id),
          )
          .filter(Boolean),
      ),
    ],
    lab = {};
  for (let i = 0; i < refs.length; i += 50)
    Object.assign(
      lab,
      (await WD({ action: 'wbgetentities', ids: refs.slice(i, i + 50).join('|'), props: 'labels', languages: 'en' })).entities,
    );
  const L = id => lab[id]?.labels?.en?.value,
    nm = hit.labels?.en?.value,
    exact = norm(nm) === norm(label) || bare(nm) === bare(label),
    c = exact ? 2 : 1,
    items = [];
  for (const p of want)
    for (const v of [...new Map(val(hit, p).map(v => [v.id, v])).values()].slice(0, p === 'P355' ? 9 : 6))
      if (L(v.id))
        items.push({
          kind: person ? PERSON[p] : REL[p][1],
          label: L(v.id),
          rel: person ? REL[p] : REL[p][0],
          c,
          url: 'https://www.wikidata.org/wiki/' + v.id,
        });
  if (!person) {
    const men = new Set(items.filter(i => i.kind === 'person').map(i => i.label));
    items.forEach(i => {
      if (i.rel === 'owned by' && men.has(i.label)) i.kind = 'person';
    });
  }
  const web = val(hit, 'P856')[0];
  if (web) items.push({ kind: 'domain', label: new URL(web).hostname.replace(/^www\./, ''), rel: 'website', c, url: web });
  const born = val(hit, 'P571')[0]?.time;
  const T = [
    ['P2002', 'X'],
    ['P4003', 'Facebook'],
    ['P2013', 'Facebook'],
    ['P4264', 'LinkedIn company'],
    ['P2037', 'GitHub'],
    ['P12361', 'Bluesky'],
  ];
  for (const [p, n] of T)
    for (const v of val(hit, p).slice(0, 1)) items.push({ kind: 'account', label: `${n}: ${v}`, rel: 'account', c });
  return {
    items,
    facts: {
      'Wikidata entry': `${nm} (${hit.id})`,
      Described: hit.descriptions?.en?.value,
      Wikipedia: hit.sitelinks?.enwiki && 'https://en.wikipedia.org/wiki/' + hit.sitelinks.enwiki.title.replace(/ /g, '_'),
      ...(person
        ? {
            'Works as': val(hit, 'P106')
              .map(v => L(v.id))
              .filter(Boolean)
              .slice(0, 5)
              .join(', '),
          }
        : {
            Founded: born && born.slice(1, 5),
            Industry: val(hit, 'P452')
              .map(v => L(v.id))
              .filter(Boolean)
              .join(', '),
            Makes: val(hit, 'P1056')
              .map(v => L(v.id))
              .filter(Boolean)
              .slice(0, 6)
              .join(', '),
            Employees: val(hit, 'P1128')[0] && num(+val(hit, 'P1128')[0].amount),
            'SEC number': val(hit, 'P5531')[0],
            LEI: val(hit, 'P1278')[0],
          }),
    },
    note: exact
      ? 'Matched by name. Check that it is the right one.'
      : `Closest match is “${nm}”. Check that it is the right one.`,
  };
}
/* Sanctions rows: [list, name, type, programme, other names, record number, identifiers, details] */
const LISTS = {
  US: ['US sanctions list (OFAC SDN)', id => 'https://sanctionssearch.ofac.treas.gov/Details.aspx?id=' + id],
  'US other': [
    'US other sanctions lists (OFAC, not fully blocked)',
    id => 'https://sanctionssearch.ofac.treas.gov/Details.aspx?id=' + id,
  ],
  UN: ['UN Security Council list', () => 'https://main.un.org/securitycouncil/en/content/un-sc-consolidated-list'],
};
const listIndex = new WeakMap(); // names worked out once for each copy of the file
const tidyId = s =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9@.]/g, '');
function indexOfLists(data) {
  if (listIndex.has(data)) return listIndex.get(data);
  const ids = new Map(),
    names = data.map(r => {
      for (const x of r[6] || []) {
        const m = /^(IMO|MMSI|Call sign|Tail|Mode S|Email|Site|Phone|\S+) (.+)$/.exec(x);
        if (m) (ids.get(tidyId(m[2])) || ids.set(tidyId(m[2]), []).get(tidyId(m[2]))).push([m[1], r]);
      }
      return [r[1], ...(r[4] || [])].map(n => norm(n).split(' '));
    });
  const o = { ids, names };
  listIndex.set(data, o);
  return o;
}
/** True when two words differ by at most one letter. */
export function oneOff(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
export const validImo = n => /^\d{7}$/.test(n) && [...n.slice(0, 6)].reduce((s, d, i) => s + d * (7 - i), 0) % 10 === +n[6];
/** Compares a name, or a number such as IMO or a wallet address, with the US and UN lists. */
export async function watchlists(label, { kind = '', facts = {} } = {}) {
  const { data, updated, parts } = await snap('sanctions'),
    { ids, names } = indexOfLists(data),
    out = new Map(),
    put = (r, c, how) => {
      if (!out.has(r) || out.get(r)[0] < c) out.set(r, [c, how]);
    };
  /* numbers and addresses */
  const numbers = new Set();
  const m = /^\s*(IMO|MMSI)?[\s:.#-]*(\d{7}|\d{9})\s*$/i.exec(label);
  if (m) numbers.add(m[2]);
  else if (/^(crypto|email|domain|phone|aircraft|vessel)$/.test(kind)) numbers.add(label);
  for (const [k, v] of Object.entries(facts))
    if (/\b(imo|mmsi|call ?sign|tail|registration|transponder)\b/i.test(k)) numbers.add(String(v));
  for (const n of numbers)
    for (const [t, r] of ids.get(tidyId(kind === 'domain' ? n.replace(/^www\./i, '') : n)) || [])
      put(
        r,
        5,
        `Same ${{ Site: 'website', Email: 'email address', Phone: 'phone number', Tail: 'tail number' }[t] || t + (/^(IMO|MMSI)$/.test(t) ? ' number' : /^(Call sign|Mode S)$/.test(t) ? '' : ' address')}`,
      );
  /* names */
  const byName = !m && !/^(crypto|email|domain|phone)$/.test(kind),
    q = byName ? norm(label).split(' ').filter(Boolean) : [];
  if (q.length)
    data.forEach((r, i) => {
      for (const w of names[i]) {
        if (q.every(x => w.includes(x))) {
          if (w.length === q.length) return put(r, 4, 'Full name');
          if (q.length > 1) put(r, 3, 'Every word of the name you gave');
        } else if (q.length > 1 && w.length > 1 && q.every(x => w.some(y => x === y || (x.length > 4 && oneOff(x, y)))))
          put(r, 2, 'Nearly the same spelling');
      }
    });
  const hits = [...out].sort((a, b) => b[1][0] - a[1][0]),
    sure = hits.filter(h => h[1][0] === 5).length,
    date = l => day(parts?.[l] || updated),
    old = [...new Set(Object.values(parts || { all: updated }))].some(t => Date.now() - Date.parse(t) > 3 * 864e5),
    what = m
      ? `${m[1]?.toUpperCase() || (m[2].length === 7 ? 'IMO' : 'MMSI')} number ${m[2]}`
      : byName
        ? 'the name and other known names'
        : 'this exact address or number',
    notes = [];
  if (m && m[2].length === 7 && !validImo(m[2]))
    notes.push(`${m[2]} is not a valid IMO number: its last digit does not add up. Check for a typing slip.`);
  if (sure) notes.push('The number or address itself is on the list, so this is the same one.');
  else if (hits.length)
    notes.push('Shares a name with a listed party. A shared name proves nothing by itself: compare birth dates and places.');
  else notes.push(`Not found. Checked ${what}. A different spelling or a missing number can hide a match.`);
  if (hits.length > 12) notes.push(`${hits.length} matches, the closest 12 are shown.`);
  notes.push(
    `US lists copied ${date('US')}, UN list ${date('UN')}${old ? ' (older than usual)' : ''}. EU, UK and other lists are not included.`,
  );
  return {
    items: hits.slice(0, 12).map(([r, [c, how]]) => ({
      kind: 'list',
      label: `${r[0]}: ${r[1]}`,
      rel: c === 5 ? 'is on' : 'same name on',
      c: c === 5 ? 3 : 1,
      facts: {
        List: LISTS[r[0]]?.[0] || r[0],
        Type: r[2],
        Programme: r[3],
        'Record number': r[5],
        Details: r[7],
        'Numbers and addresses': (r[6] || []).slice(0, 6).join('; '),
        'Also known as': (r[4] || []).slice(0, 6).join('; '),
        Match: how,
      },
      url: LISTS[r[0]]?.[1](r[5]),
    })),
    note: notes.join(' '),
  };
}
async function icij(label) {
  const r = await j('ICIJ Offshore Leaks', 'https://offshoreleaks.icij.org/api/v1/reconcile', {
      method: 'POST',
      body: new URLSearchParams({
        queries: JSON.stringify(Object.fromEntries(['Entity', 'Officer'].map(t => [t, { query: label, type: t, limit: 25 }]))),
      }),
    }),
    want = norm(label)
      .split(' ')
      .filter(w => !/^(plc|ltd|limited|inc|llc|sa|ag|gmbh|corp|corporation|company|co|bv|nv|the|of|and)$/.test(w)),
    seen = new Set(),
    l = Object.values(r)
      .flatMap(q => q.result || [])
      .filter(x => {
        const n = norm(x.name),
          has = new Set(n.split(' '));
        return want.length && want.every(w => has.has(w)) && !seen.has(n) && seen.add(n);
      })
      .sort((x, y) => y.score - x.score)
      .slice(0, 10);
  return {
    items: l.map(x => ({
      kind: 'document',
      label: `Offshore Leaks: ${x.name}`,
      rel: 'similar name in',
      c: 1,
      facts: { Record: x.id, Type: x.types?.[0]?.name || x.type?.[0]?.name, Score: Math.round(x.score) },
      url: 'https://offshoreleaks.icij.org/nodes/' + x.id,
    })),
    note: l.length
      ? 'Being in this database is not evidence of wrongdoing, and names repeat.'
      : 'Nothing similar in the Offshore Leaks database.',
  };
}
/* accounts with the same username */
export const SITES = [
  [
    'GitHub',
    async u => {
      const r = await j('GitHub', 'https://api.github.com/users/' + Q(u));
      return {
        url: r.html_url,
        facts: {
          Name: r.name,
          About: r.bio,
          Company: r.company,
          Place: r.location,
          Since: day(r.created_at),
          Followers: num(r.followers),
          Projects: r.public_repos,
        },
        extra: [
          r.blog && ['domain', r.blog, 'links to'],
          r.twitter_username && ['account', 'X: ' + r.twitter_username, 'names account'],
        ],
      };
    },
  ],
  [
    'GitLab',
    async u => {
      const [r] = await j('GitLab', 'https://gitlab.com/api/v4/users?username=' + Q(u));
      return r && { url: r.web_url, facts: { Name: r.name } };
    },
  ],
  [
    'Hacker News',
    async u => {
      const r = await j('Hacker News', 'https://hacker-news.firebaseio.com/v0/user/' + Q(u) + '.json');
      return (
        r && {
          url: 'https://news.ycombinator.com/user?id=' + u,
          facts: { Since: day(r.created * 1e3), Karma: num(r.karma), About: r.about?.replace(/<[^>]+>/g, ' ').slice(0, 240) },
        }
      );
    },
  ],
  [
    'Bluesky',
    async u => {
      const r = await j(
        'Bluesky',
        'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=' + Q(u.includes('.') ? u : u + '.bsky.social'),
      );
      return {
        url: 'https://bsky.app/profile/' + r.handle,
        facts: {
          Name: r.displayName,
          About: r.description?.slice(0, 240),
          Followers: num(r.followersCount),
          Posts: num(r.postsCount),
          Since: day(r.createdAt),
        },
      };
    },
  ],
  [
    'Mastodon',
    async u => {
      const r = await j('Mastodon', 'https://mastodon.social/api/v1/accounts/lookup?acct=' + Q(u));
      return {
        url: r.url,
        facts: {
          Name: r.display_name,
          Followers: num(r.followers_count),
          Posts: num(r.statuses_count),
          Since: day(r.created_at),
        },
      };
    },
  ],
  [
    'DEV',
    async u => {
      const r = await j('DEV', 'https://dev.to/api/users/by_username?url=' + Q(u));
      return {
        url: 'https://dev.to/' + r.username,
        facts: { Name: r.name, About: r.summary, Place: r.location, Since: r.joined_at },
        extra: [
          r.github_username && ['account', 'GitHub: ' + r.github_username, 'names account'],
          r.website_url && ['domain', r.website_url, 'links to'],
        ],
      };
    },
  ],
  [
    'Lichess',
    async u => {
      const r = await j('Lichess', 'https://lichess.org/api/user/' + Q(u));
      return (
        !r.disabled && {
          url: 'https://lichess.org/@/' + r.username,
          facts: {
            Name: r.profile?.realName,
            Place: r.profile?.location,
            Since: day(r.createdAt),
            'Last seen': day(r.seenAt),
            Games: num(r.count?.all),
          },
        }
      );
    },
  ],
  [
    'Chess.com',
    async u => {
      const r = await j('Chess.com', 'https://api.chess.com/pub/player/' + Q(u.toLowerCase()));
      return {
        url: r.url,
        facts: {
          Name: r.name,
          Country: r.country?.split('/').pop(),
          Since: day(r.joined * 1e3),
          'Last seen': day(r.last_online * 1e3),
        },
      };
    },
  ],
  [
    'Keybase',
    async u => {
      const r = await j(
          'Keybase',
          'https://keybase.io/_/api/1.0/user/lookup.json?usernames=' + Q(u) + '&fields=basics,profile,proofs_summary',
        ),
        t = r.them?.[0];
      return (
        t && {
          url: 'https://keybase.io/' + u,
          facts: { Name: t.profile?.full_name, Place: t.profile?.location, Since: day(t.basics?.ctime * 1e3) },
          extra: (t.proofs_summary?.all || [])
            .slice(0, 8)
            .map(p =>
              /web|dns/.test(p.proof_type)
                ? ['domain', p.nametag, 'proved to own', 3]
                : [
                    'account',
                    `${{ twitter: 'X', github: 'GitHub', reddit: 'Reddit', hackernews: 'Hacker News' }[p.proof_type] || p.proof_type}: ${p.nametag}`,
                    'proved to own',
                    3,
                  ],
            ),
        }
      );
    },
  ],
  [
    'Lemmy',
    async u => {
      const r = (await j('Lemmy', 'https://lemmy.world/api/v3/user?username=' + Q(u))).person_view;
      return {
        url: r.person.actor_id,
        facts: {
          Name: r.person.display_name,
          Posts: r.counts.post_count,
          Comments: r.counts.comment_count,
          Since: day(r.person.published),
        },
      };
    },
  ],
  [
    'Codeberg',
    async u => {
      const r = await j('Codeberg', 'https://codeberg.org/api/v1/users/' + Q(u));
      return { url: r.html_url, facts: { Name: r.full_name, Since: day(r.created) } };
    },
  ],
  [
    'Wikipedia',
    async u => {
      const [r] = (
        await j(
          'Wikipedia',
          'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&list=users&usprop=editcount|registration&ususers=' +
            Q(u),
        )
      ).query.users;
      return (
        r?.userid && {
          url: 'https://en.wikipedia.org/wiki/User:' + Q(u),
          facts: { Edits: num(r.editcount), Since: day(r.registration) },
        }
      );
    },
  ],
  [
    'Stack Overflow',
    async u => {
      const r = (
        await j('Stack Exchange', 'https://api.stackexchange.com/2.3/users?site=stackoverflow&pagesize=5&inname=' + Q(u))
      ).items.find(x => x.display_name.toLowerCase() === u.toLowerCase());
      return r && { url: r.link, facts: { Reputation: num(r.reputation), Place: r.location, Since: day(r.creation_date * 1e3) } };
    },
  ],
];
async function sweep(u, step) {
  const items = [],
    miss = [];
  let n = 0;
  await Promise.all(
    SITES.map(async ([name, f]) => {
      try {
        const r = await f(u);
        if (!r) throw 0;
        items.push({
          kind: 'account',
          label: `${name}: ${u}`,
          rel: 'same username on',
          c: 1,
          url: r.url,
          facts: { Site: name, ...r.facts },
          extra: r.extra?.filter(Boolean),
        });
      } catch (e) {
        if (e && e.status !== 404 && e.status !== 400) miss.push(name);
      }
      step?.(++n / SITES.length);
    }),
  );
  return {
    items,
    note: `${items.length} of ${SITES.length} sites have this username. The same name can belong to different people.${miss.length ? ' No answer from ' + miss.join(', ') + '.' : ''}`,
  };
}
/* posts: { at, who, text, url, site } */
export async function posts(q) {
  const O = (s, u) => j(s, u, { timeout: 9000 }).catch(() => null);
  const tag = q.replace(/[^\p{L}\p{N}_]/gu, '');
  const [b, m, hn, le] = await Promise.all([
      O('Bluesky', 'https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?limit=60&sort=latest&q=' + Q(q)),
      tag ? O('Mastodon', 'https://mastodon.social/api/v1/timelines/tag/' + Q(tag) + '?limit=40') : null,
      O('Hacker News', 'https://hn.algolia.com/api/v1/search_by_date?hitsPerPage=50&query=' + Q('"' + q + '"')),
      O('Lemmy', 'https://lemmy.world/api/v3/search?type_=Posts&sort=New&limit=30&q=' + Q(q)),
    ]),
    strip = s => {
      const d = new DOMParser().parseFromString(s || '', 'text/html');
      return d.body.textContent.trim();
    };
  return [
    ...(b?.posts || []).map(p => ({
      site: 'Bluesky',
      at: p.record.createdAt,
      who: p.author.handle,
      text: p.record.text,
      likes: p.likeCount,
      url: `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split('/').pop()}`,
    })),
    ...(m || []).map(p => ({
      site: 'Mastodon',
      at: p.created_at,
      who: p.account.acct,
      text: strip(p.content),
      likes: p.favourites_count,
      url: p.url,
    })),
    ...(hn?.hits || []).map(p => ({
      site: 'Hacker News',
      at: p.created_at,
      who: p.author,
      text: p.title || strip(p.comment_text),
      likes: p.points,
      url: 'https://news.ycombinator.com/item?id=' + p.objectID,
    })),
    ...(le?.posts || []).map(p => ({
      site: 'Lemmy',
      at: p.post.published,
      who: p.creator.name,
      text: p.post.name,
      likes: p.counts.score,
      url: p.post.ap_id,
    })),
  ].sort((x, y) => new Date(y.at) - new Date(x.at));
}
export async function newsAbout(q) {
  const n = norm(q),
    out = (await snap('news')).data
      .filter(x => norm(x.t + ' ' + x.d).includes(n))
      .map(x => ({ t: x.t, src: x.s, at: x.at, url: x.u, text: x.d }));
  if (hasRelay())
    try {
      const g = await get(
        'https://api.gdeltproject.org/api/v2/doc/doc?mode=artlist&format=json&maxrecords=75&timespan=3months&sort=datedesc&query=' +
          Q('"' + q + '" sourcelang:english'),
        { via: 'relay', src: 'GDELT news search', ttl: 9e5 },
      );
      for (const a of g.articles || [])
        out.push({
          t: a.title,
          src: a.domain,
          at: a.seendate.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d).*/, '$1-$2-$3T$4:$5Z'),
          url: a.url,
          cc: a.sourcecountry,
        });
    } catch {
      /* the bundled headlines still show */
    }
  return out.sort((a, b) => new Date(b.at) - new Date(a.at));
}

const L = [];
const def = (id, kinds, group, name, src, run) => L.push({ id, kinds, group, name, src, run });
def('dns', ['domain'], 'Website', 'Addresses and mail servers', 'Google Public DNS', async n => {
  const d = n.label,
    [a, a6, mx, ns, txt, dm] = await Promise.all([
      dns(d, 'A'),
      dns(d, 'AAAA'),
      dns(d, 'MX'),
      dns(d, 'NS'),
      dns(d, 'TXT'),
      dns('_dmarc.' + d, 'TXT'),
    ]),
    T = txt.map(x => x.data.replace(/"/g, '')),
    spf = T.find(t => t.startsWith('v=spf1')),
    dk = dm.map(x => x.data.replace(/"/g, '')).find(t => /v=DMARC1/i.test(t));
  const V = [
    ['google-site-verification', 'Google'],
    ['ms=', 'Microsoft 365'],
    ['facebook-domain', 'Facebook'],
    ['atlassian', 'Atlassian'],
    ['stripe', 'Stripe'],
    ['docusign', 'DocuSign'],
    ['zoom', 'Zoom'],
    ['adobe', 'Adobe'],
    ['apple-domain', 'Apple'],
    ['openai', 'OpenAI'],
    ['anthropic', 'Anthropic'],
    ['slack', 'Slack'],
    ['hubspot', 'HubSpot'],
  ]
    .filter(([k]) => T.some(t => t.toLowerCase().includes(k)))
    .map(x => x[1]);
  return {
    facts: {
      'Mail sender list (SPF)': spf ? 'Set' : 'Missing',
      'Mail forgery rule (DMARC)': dk
        ? { none: 'Watching only', quarantine: 'Forgeries go to spam', reject: 'Forgeries are refused' }[
            dk.match(/p=(\w+)/)?.[1]
          ] || 'Set'
        : 'Missing',
      'Services in DNS': V.join(', '),
    },
    items: [...a.filter(x => x.type === 1), ...a6.filter(x => x.type === 28).slice(0, 2)]
      .slice(0, 8)
      .map(x => ({ kind: 'ip', label: x.data, rel: 'points to', c: 3 }))
      .concat(
        mx
          .filter(x => x.type === 15)
          .slice(0, 4)
          .map(x => ({ kind: 'domain', label: x.data.split(' ')[1] || '', rel: 'gets mail at', c: 3 })),
        ns
          .filter(x => x.type === 2)
          .slice(0, 4)
          .map(x => ({ kind: 'domain', label: x.data, rel: 'uses name server', c: 3 })),
      )
      .filter(x => x.label.length > 1),
  };
});
def('rdap', ['domain'], 'Website', 'Who registered it, and when', 'RDAP registry', async n => {
  const r = await j('RDAP registry', 'https://rdap.org/domain/' + Q(base(n.label))),
    ev = k => day(r.events?.find(e => e.eventAction === k)?.eventDate),
    es = (r.entities || []).map(vcard),
    rg = es.find(e => e.roles.includes('registrar')),
    ow = es.find(e => e.roles.includes('registrant'));
  return {
    facts: {
      Registered: ev('registration'),
      Expires: ev('expiration'),
      'Last changed': ev('last changed'),
      Registrar: rg?.fn,
      Status: r.status?.slice(0, 4).join(', '),
    },
    items: [
      rg?.fn && { kind: 'org', label: rg.fn, rel: 'registered through', c: 3 },
      ow?.fn && !/redacted|privacy|proxy|not disclosed/i.test(ow.fn) && { kind: 'org', label: ow.fn, rel: 'registered to', c: 3 },
    ].filter(Boolean),
  };
});
def('certs', ['domain'], 'Website', 'Subdomains from certificates', 'Cert Spotter', async n => {
  const d = base(n.label),
    s = new Set();
  let r = [],
    after = '';
  for (let k = 0; k < 3; k++) {
    const p = await j(
      'Cert Spotter',
      `https://api.certspotter.com/v1/issuances?domain=${Q(d)}&include_subdomains=true&expand=dns_names${after && '&after=' + after}`,
    ).catch(e => {
      if (k) return [];
      throw e;
    });
    r = r.concat(p);
    if (p.length < 100) break;
    after = p.at(-1).id;
  }
  if (hasRelay())
    try {
      for (const x of await get(`https://crt.sh/?output=json&q=${Q(d)}`, {
        via: 'relay',
        src: 'crt.sh',
        ttl: 36e5,
        timeout: 40000,
      }))
        r.push({ dns_names: x.name_value.split('\n') });
    } catch {
      /* optional */
    }
  for (const x of r)
    for (const y of x.dns_names) {
      const z = y.replace(/^\*\./, '');
      if (z.endsWith('.' + d) && z !== n.label) s.add(z);
    }
  const l = [...s].sort((a, b) => a.split('.').length - b.split('.').length || a.localeCompare(b));
  return {
    facts: { 'Subdomains seen in certificates': l.length },
    items: l.slice(0, 40).map(x => ({ kind: 'domain', label: x, rel: 'has subdomain', c: 3 })),
    note: l.length > 40 ? `${l.length} found, the 40 shortest added.` : l.length ? '' : 'No subdomains in current certificates.',
  };
});
def('wayback', ['domain', 'url'], 'Website', 'Oldest copy in the Internet Archive', 'Internet Archive', async n => {
  const r = await j('Internet Archive', 'https://archive.org/wayback/available?timestamp=19960101&url=' + Q(n.label)),
    s = r.archived_snapshots?.closest;
  return s
    ? {
        facts: { 'First archived near': day(s.timestamp.replace(/(\d{4})(\d\d)(\d\d).*/, '$1-$2-$3')) },
        items: [{ kind: 'url', label: s.url.replace(/^http:/, 'https:'), rel: 'old copy', c: 3, url: s.url }],
      }
    : { note: 'Not in the archive.' };
});
def('breach', ['domain'], 'Website', 'Known data breaches of this site', 'Have I Been Pwned', async n => {
  const r = await j('Have I Been Pwned', 'https://haveibeenpwned.com/api/v3/breaches?domain=' + Q(base(n.label)));
  return {
    items: r.map(b => ({
      kind: 'event',
      label: `${b.Title} breach`,
      rel: 'was breached',
      c: 3,
      facts: { Date: day(b.BreachDate), Accounts: num(b.PwnCount), 'What leaked': b.DataClasses.join(', ') },
      url: 'https://haveibeenpwned.com/Breach/' + b.Name,
    })),
    note: r.length ? '' : 'No breach of this site is listed.',
  };
});
def('mentions', ['domain'], 'News and posts', 'Who links to it', 'Hacker News, Bluesky', async n => {
  const [a, b] = await Promise.all([
    j(
      'Hacker News',
      `https://hn.algolia.com/api/v1/search?hitsPerPage=6&restrictSearchableAttributes=url&query=${Q(n.label)}`,
    ).catch(() => ({ hits: [] })),
    j('Bluesky', `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?limit=25&q=${Q(n.label)}&domain=${Q(n.label)}`).catch(
      () => ({ posts: [] }),
    ),
  ]);
  return {
    facts: { 'Newest Bluesky posts linking to it': b.posts.length },
    items: a.hits
      .filter(h => h.title)
      .map(h => ({
        kind: 'url',
        label: h.url,
        rel: 'discussed',
        c: 3,
        facts: { Title: h.title, Points: h.points, Date: day(h.created_at) },
        url: 'https://news.ycombinator.com/item?id=' + h.objectID,
      })),
  };
});
def('todomain', ['url', 'email'], 'Website', 'Split into its parts', 'This page', async n => {
  if (n.kind === 'url')
    return { items: [{ kind: 'domain', label: new URL(n.label).hostname.replace(/^www\./, ''), rel: 'on site', c: 3 }] };
  const [u, d] = n.label.split('@'),
    free = /^(gmail|googlemail|yahoo|outlook|hotmail|live|icloud|proton|protonmail|aol|gmx)\./.test(d);
  const mx = await dns(d, 'MX');
  return {
    facts: {
      'Domain can receive mail': mx.length ? 'Yes' : 'No',
      'Mail run by': mx[0]?.data.split(' ')[1]?.replace(/\.$/, ''),
      'Free mail service': free ? 'Yes' : 'No',
    },
    items: [
      !free && { kind: 'domain', label: d, rel: 'at', c: 3 },
      { kind: 'username', label: u, rel: 'uses name', c: 2 },
    ].filter(Boolean),
  };
});
def('internetdb', ['ip'], 'Address', 'Open ports and known weaknesses', 'Shodan InternetDB', async n => {
  let r;
  try {
    r = await j('Shodan InternetDB', 'https://internetdb.shodan.io/' + n.label);
  } catch (e) {
    if (e.status === 404) return { note: 'Shodan has seen nothing answering here.' };
    throw e;
  }
  return {
    facts: {
      'Open ports': r.ports.map(p => p + (PORTN(p) ? ` (${PORTN(p)})` : '')).join(', '),
      Labels: r.tags.join(', '),
      Software: r.cpes
        .slice(0, 6)
        .map(c =>
          c
            .split(':')
            .slice(2)
            .join(' ')
            .replace(/_/g, ' ')
            .replace(/^(\S+) \1/, '$1'),
        )
        .join(', '),
    },
    items: [
      ...r.hostnames.slice(0, 8).map(x => ({ kind: 'domain', label: x, rel: 'answers as', c: 2 })),
      ...r.vulns.slice(0, 12).map(x => ({ kind: 'cve', label: x, rel: 'may have', c: 1 })),
    ],
    note: r.vulns.length ? 'Weaknesses are guessed from version numbers.' : '',
  };
});
def('ipwho', ['ip'], 'Address', 'Network and rough area', 'ipwho.is', async n => {
  const r = await j('ipwho.is', 'https://ipwho.is/' + n.label);
  if (!r.success) return { note: r.message || 'No answer for this address.' };
  return {
    at: [r.latitude, r.longitude],
    facts: { Area: [r.city, r.region, r.country].filter(Boolean).join(', '), Provider: r.connection?.isp },
    items: [
      r.connection?.asn && {
        kind: 'asn',
        label: 'AS' + r.connection.asn,
        rel: 'in network',
        c: 3,
        facts: { Name: r.connection.org },
      },
      r.connection?.org && { kind: 'org', label: r.connection.org, rel: 'used by', c: 2 },
      r.country && { kind: 'country', label: r.country, rel: 'located in', c: 2 },
    ].filter(Boolean),
    note: 'The area is an estimate and can be far off.',
  };
});
def('iprdap', ['ip'], 'Address', 'Who the block belongs to', 'RDAP registry', async n => {
  const r = await j('RDAP registry', 'https://rdap.org/ip/' + n.label),
    es = (r.entities || []).flatMap(e => [e, ...(e.entities || [])]).map(vcard),
    o = es.find(e => e.roles.includes('registrant')),
    ab = es.find(e => e.roles.includes('abuse'));
  return {
    facts: { Block: `${r.startAddress} to ${r.endAddress}`, 'Block name': r.name, 'Report abuse to': ab?.email },
    items: [o?.fn && { kind: 'org', label: o.fn, rel: 'block belongs to', c: 3 }].filter(Boolean),
  };
});
def('ptr', ['ip'], 'Address', 'Its own name', 'Google Public DNS', async n => {
  const a = n.label.includes(':') ? [] : await dns(n.label.split('.').reverse().join('.') + '.in-addr.arpa', 'PTR');
  return {
    items: a
      .filter(x => x.type === 12)
      .slice(0, 3)
      .map(x => ({ kind: 'domain', label: x.data, rel: 'named', c: 3 })),
    note: a.length ? '' : 'No name set.',
  };
});
def('tor', ['ip'], 'Address', 'Tor relay?', 'Tor Metrics', async n => {
  const r = (await j('Tor Metrics', 'https://onionoo.torproject.org/details?limit=5&search=' + Q(n.label))).relays;
  return r.length
    ? {
        facts: {
          'Tor relay': r.map(x => x.nickname).join(', '),
          'Exit relay': r.some(x => x.flags.includes('Exit')) ? 'Yes' : 'No',
          Since: day(r[0].first_seen),
        },
      }
    : { note: 'Not a Tor relay.' };
});
def('c2', ['ip'], 'Threats', 'Listed as a botnet server?', 'abuse.ch Feodo Tracker', async n => {
  const s = await snap('c2'),
    r = s.data.find(x => x[0] === n.label);
  return r
    ? { items: [{ kind: 'malware', label: r[5], rel: 'controlled', c: 3, facts: { Port: r[1], 'First seen': day(r[6]) } }] }
    : { note: 'Not on today’s list.' };
});
def('shodan', ['ip'], 'Address', 'Full Shodan record (your key)', 'Shodan', async n => {
  const k = secret.get('shodan');
  if (!k) return { note: 'Add a Shodan key in Settings to use this.' };
  const r = await j('Shodan', `https://api.shodan.io/shodan/host/${n.label}?key=${k}`);
  return {
    facts: {
      System: r.os,
      'Last scan': day(r.last_update),
      Services: r.data.map(d => `${d.port} ${d.product || ''}`.trim()).join(', '),
    },
    items: (r.domains || []).slice(0, 8).map(x => ({ kind: 'domain', label: x, rel: 'answers as', c: 2 })),
  };
});
def('asn', ['asn'], 'Address', 'Owner, size and neighbours', 'RIPEstat', async n => {
  const R = 'https://stat.ripe.net/data/',
    [a, p, b] = await Promise.all(
      ['as-overview', 'announced-prefixes', 'asn-neighbours'].map(x => j('RIPEstat', `${R}${x}/data.json?resource=${n.label}`)),
    ),
    nb = b.data.neighbours.sort((x, y) => y.power - x.power).slice(0, 8);
  return {
    facts: {
      Name: a.data.holder,
      'Address blocks': num(p.data.prefixes.length),
      'Direct neighbours': num(b.data.neighbour_counts?.unique ?? b.data.neighbours.length),
    },
    items: [
      { kind: 'org', label: a.data.holder.replace(/^\S+ - /, ''), rel: 'run by', c: 3 },
      ...nb.map(x => ({ kind: 'asn', label: 'AS' + x.asn, rel: x.type === 'left' ? 'buys transit from' : 'connects to', c: 2 })),
    ],
  };
});
def('sweep', ['username'], 'Accounts', 'Look for the same username', `${SITES.length} sites`, (n, step) => sweep(n.label, step));
def('ghub', ['account', 'username'], 'Accounts', 'GitHub projects and groups', 'GitHub', async n => {
  const u = n.kind === 'account' ? n.label.match(/^GitHub: (.+)/)?.[1] : n.label;
  if (!u) return { note: 'This lookup is for GitHub accounts.' };
  const [r, o] = await Promise.all([
      j('GitHub', `https://api.github.com/users/${Q(u)}/repos?per_page=100&sort=updated`),
      j('GitHub', `https://api.github.com/users/${Q(u)}/orgs`),
    ]),
    l = [...new Set(r.map(x => x.language).filter(Boolean))];
  return {
    facts: { Languages: l.slice(0, 6).join(', ') },
    items: [
      ...o.map(x => ({ kind: 'org', label: x.login, rel: 'member of', c: 3, url: 'https://github.com/' + x.login })),
      ...r
        .filter(x => !x.fork)
        .sort((a, b) => b.stargazers_count - a.stargazers_count)
        .slice(0, 6)
        .map(x => ({
          kind: 'url',
          label: x.html_url,
          rel: 'made',
          c: 3,
          facts: { About: x.description, Stars: x.stargazers_count, Updated: day(x.pushed_at) },
        })),
    ],
  };
});
def('wdperson', ['person'], 'Public record', 'Public figure profile', 'Wikidata', n => wikidata(n.label, true));
def('openalex', ['person'], 'Public record', 'Research papers and employers', 'OpenAlex', async n => {
  const r = (await j('OpenAlex', 'https://api.openalex.org/authors?per-page=5&search=' + Q(n.label))).results,
    a = r.find(x => norm(x.display_name) === norm(n.label)) || null;
  if (!a) return { note: 'No researcher under exactly this name.' };
  return {
    facts: {
      'Papers (OpenAlex)': num(a.works_count),
      'Times cited': num(a.cited_by_count),
      Subjects: a.topics
        ?.slice(0, 4)
        .map(t => t.display_name)
        .join(', '),
      ORCID: a.orcid,
    },
    items: (a.affiliations || []).slice(0, 6).map(x => ({
      kind: 'org',
      label: x.institution.display_name,
      rel: 'researcher at',
      c: 1,
      facts: { Years: x.years?.length ? `${Math.min(...x.years)} to ${Math.max(...x.years)}` : '' },
    })),
    note:
      r.length > 1
        ? 'Several researchers have similar names. Check that it is the right one.'
        : 'Matched by name. Check that it is the right one.',
  };
});
def('wdorg', ['org'], 'Company', 'Owners, leaders, head office, website', 'Wikidata', n => wikidata(n.label, false));
def('gleif', ['org'], 'Company', 'Legal entity and parent company', 'GLEIF', async n => {
  const G = 'https://api.gleif.org/api/v1/lei-records',
    r = (await j('GLEIF', `${G}?page[size]=20&filter[entity.legalName]=${Q(n.label)}`)).data,
    q = bare(n.label),
    x =
      r.find(a => bare(a.attributes.entity.legalName.name) === q && a.attributes.entity.status === 'ACTIVE') ||
      r.find(a => bare(a.attributes.entity.legalName.name) === q) ||
      r[0];
  if (!x) return { note: 'No legal entity number under this name.' };
  const e = x.attributes.entity,
    ad = e.headquartersAddress,
    items = [
      {
        kind: 'place',
        label: [ad.city, ad.region?.split('-')[1], ad.country].filter(Boolean).join(', '),
        rel: 'legal head office',
        c: 2,
      },
    ];
  for (const [k, rel] of [
    ['direct-parent', 'owned by'],
    ['ultimate-parent', 'finally owned by'],
  ])
    try {
      const p = (await j('GLEIF', `${G}/${x.id}/${k}`)).data;
      items.push({ kind: 'org', label: p.attributes.entity.legalName.name, rel, c: 2 });
    } catch {
      /* none reported */
    }
  try {
    for (const c of (await j('GLEIF', `${G}/${x.id}/direct-children?page[size]=10`)).data)
      items.push({ kind: 'org', label: c.attributes.entity.legalName.name, rel: 'owns', c: 2 });
  } catch {
    /* none reported */
  }
  return {
    items,
    facts: {
      'Legal name': e.legalName.name,
      LEI: x.id,
      'Registered in': e.jurisdiction,
      'Entity status': e.status === 'ACTIVE' ? 'Active' : e.status,
      Registered: day(e.creationDate),
    },
    note: bare(e.legalName.name) === q ? '' : `Closest match is “${e.legalName.name}”.`,
  };
});
def('sec', ['org'], 'Company', 'US stock market filings', 'SEC EDGAR', async n => {
  let cik = n.facts?.['SEC number'];
  if (!cik) {
    const w = await wikidata(n.label, false);
    cik = w.facts?.['SEC number'];
  }
  if (!cik) return { note: 'No SEC number known for this name. It may not be listed in the US.' };
  const r = await j('SEC EDGAR', `https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`),
    f = r.filings.recent;
  return {
    facts: {
      'Trades as': r.tickers?.join(', '),
      'Business type (SEC)': r.sicDescription,
      'Incorporated in': r.stateOfIncorporationDescription || r.stateOfIncorporation,
      'Former names': r.formerNames?.map(x => x.name).join(', '),
    },
    items: f.form
      .map((x, i) => i)
      .filter(i => /^(10-K|10-Q|8-K|DEF 14A|S-1|20-F)$/.test(f.form[i]))
      .slice(0, 6)
      .map(i => ({
        kind: 'document',
        label: `${f.form[i]} filed ${day(f.filingDate[i])}`,
        rel: 'filed',
        c: 3,
        facts: { About: f.primaryDocDescription[i] },
        url: `https://www.sec.gov/Archives/edgar/data/${+cik}/${f.accessionNumber[i].replace(/-/g, '')}/${f.primaryDocument[i]}`,
      })),
  };
});
def('spend', ['org'], 'Company', 'US government contracts', 'USAspending', async n => {
  const y = new Date().getFullYear(),
    r = (
      await get('https://api.usaspending.gov/api/v2/search/spending_by_award/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          filters: {
            recipient_search_text: [n.label.slice(0, 80)],
            award_type_codes: ['A', 'B', 'C', 'D'],
            time_period: [{ start_date: `${y - 3}-01-01`, end_date: `${y}-12-31` }],
          },
          fields: ['Recipient Name', 'Award Amount', 'Awarding Agency', 'Description'],
          sort: 'Award Amount',
          order: 'desc',
          limit: 100,
          page: 1,
        }),
        src: 'USAspending',
        ttl: 36e5,
        timeout: 40000,
      })
    ).results,
    m = new Map();
  for (const x of r) m.set(x['Awarding Agency'], (m.get(x['Awarding Agency']) || 0) + x['Award Amount']);
  return {
    facts: r.length ? { 'US contracts, last 3 years (100 largest)': usd(r.reduce((s, x) => s + x['Award Amount'], 0)) } : {},
    items: [...m]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k, v]) => ({ kind: 'org', label: k, rel: 'paid by', c: 2, facts: { Contracts: usd(v) } })),
    note: r.length ? 'Matched by recipient name.' : 'No contracts under this name.',
  };
});
def(
  'lists',
  ['person', 'org', 'vessel', 'aircraft', 'crypto', 'email', 'domain', 'phone'],
  'Checks',
  'US and UN sanctions lists',
  'OFAC, UN',
  n => watchlists(n.label, n),
);
def('icij', ['person', 'org'], 'Checks', 'Offshore Leaks database', 'ICIJ', n => icij(n.label));
def('ransom', ['org', 'domain'], 'Threats', 'Named by a ransomware gang?', 'ransomware.live', async n => {
  const s = await snap('ransomware'),
    q = n.kind === 'org' ? bare(n.label) : base(n.label),
    r = s.data.filter(x => (n.kind === 'org' ? bare(x[0]) === q : (x[5] || '').includes(q)));
  return {
    items: r.map(x => ({
      kind: 'event',
      label: `Claimed by ${x[1]}, ${day(x[4])}`,
      rel: 'claimed victim',
      c: 2,
      url: 'https://www.ransomware.live/',
    })),
    note: r.length ? 'This is the gang’s own claim.' : `Not among the ${s.data.length} newest claims.`,
  };
});
def('atlas', ['org', 'place'], 'Public record', 'Police surveillance technology (US)', 'EFF Atlas of Surveillance', async n => {
  const { data } = await snap('atlas'),
    q = norm(n.label.split(',')[0]),
    r = data.rows.filter(x =>
      n.kind === 'place' ? norm(x[2]) === q : norm(x[1]).includes(q) || norm(data.vendor[x[6]] || '').includes(q),
    ),
    ven = r.filter(x => norm(data.vendor[x[6]] || '').includes(q));
  return {
    facts: r.length ? { 'Records in the Atlas of Surveillance': num(r.length) } : {},
    items: r.slice(0, 15).map(x => ({
      kind: 'org',
      label: `${x[1]} (${x[3]})`,
      rel: ven.includes(x) ? `sold ${data.tech[x[0]].toLowerCase()} to` : `uses ${data.tech[x[0]].toLowerCase()}`,
      c: 2,
      facts: { 'What is known': x[7] },
      url: x[8],
    })),
    note: r.length ? '' : 'No records.',
  };
});
def('frreg', ['org', 'topic', 'person'], 'Public record', 'US government notices', 'Federal Register', async n => {
  const r = await j(
    'Federal Register',
    'https://www.federalregister.gov/api/v1/documents.json?per_page=8&order=newest&conditions[term]=' + Q('"' + n.label + '"'),
  );
  return {
    facts: { 'Federal Register documents': num(r.count) },
    items: (r.results || []).map(x => ({
      kind: 'document',
      label: x.title.slice(0, 160),
      rel: 'named in',
      c: 2,
      facts: { Date: day(x.publication_date), Type: x.type },
      url: x.html_url,
    })),
  };
});
def(
  'news',
  ['person', 'org', 'topic', 'country', 'place', 'malware', 'vessel'],
  'News and posts',
  'In the news',
  'News feeds, GDELT',
  async n => {
    const r = await newsAbout(n.label);
    return {
      items: r.slice(0, 10).map(x => ({
        kind: 'url',
        label: x.url,
        rel: 'in the news',
        c: 2,
        facts: { Title: x.t, Paper: x.src, Date: day(x.at) },
        url: x.url,
      })),
      note: r.length
        ? ''
        : hasRelay()
          ? 'No recent articles.'
          : 'Nothing in today’s headlines. A relay (Settings) opens a three-month news search.',
    };
  },
);
def(
  'posts',
  ['topic', 'org', 'malware', 'cve', 'domain'],
  'News and posts',
  'Newest public posts',
  'Bluesky, Mastodon, HN, Lemmy',
  async n => {
    const r = await posts(n.label);
    return {
      items: r.slice(0, 12).map(x => ({
        kind: 'url',
        label: x.url,
        rel: 'mentioned on ' + x.site,
        c: 2,
        facts: { Text: x.text.slice(0, 300), Author: x.who, Date: when(x.at) },
        url: x.url,
      })),
      note: r.length ? `${r.length} posts found, 12 added.` : 'No posts.',
    };
  },
);
def(
  'wiki',
  ['person', 'org', 'topic', 'place', 'country', 'vessel', 'malware'],
  'Public record',
  'Wikipedia article',
  'Wikipedia',
  async n => {
    const r = (
        await j(
          'Wikipedia',
          'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=extracts|info|coordinates&exintro=1&explaintext=1&exsentences=3&inprop=url&generator=search&gsrlimit=1&gsrsearch=' +
            Q(n.label),
        )
      ).query?.pages,
      p = r && Object.values(r)[0];
    return p
      ? {
          facts: { 'Wikipedia article': p.title, 'In short': p.extract },
          items: [
            {
              kind: 'url',
              label: p.fullurl,
              rel: 'described in',
              c: norm(p.title) === norm(n.label) ? 2 : 1,
              facts: { Title: p.title },
              url: p.fullurl,
            },
          ],
          at: n.kind === 'place' && p.coordinates ? [p.coordinates[0].lat, p.coordinates[0].lon] : null,
        }
      : { note: 'No article found.' };
  },
);
def('where', ['place'], 'Place', 'Find it on the map', 'OpenStreetMap', async n => {
  const [p] = await findPlaces(n.label);
  return p
    ? { at: [p.lat, p.lon], facts: { 'Found as': [p.name, p.sub].filter(Boolean).join(', '), People: p.pop && num(p.pop) } }
    : { note: 'Not found.' };
});
def('around', ['place', 'ip'], 'Place', 'Cameras and sites within 5 km', 'DeFlock, city cameras', async n => {
  let { lat, lon } = n;
  if (lat == null) {
    const [p] = await findPlaces(n.label);
    if (!p) return { note: 'Not found.' };
    lat = p.lat;
    lon = p.lon;
  }
  const [a, c, w] = await Promise.all([snap('alpr'), snap('cams'), snap('plants')]),
    near = (r, i, k) =>
      r
        .map(x => [km(lat, lon, x[i], x[i + 1]), x])
        .filter(x => x[0] <= k)
        .sort((p, q) => p[0] - q[0]),
    A = near(a.data.rows, 0, 5),
    C = near(c.data.rows, 1, 5),
    P = near(w.data.rows, 1, 25);
  return {
    at: [lat, lon],
    facts: {
      'Plate readers within 5 km': num(A.length),
      'Live traffic cameras within 5 km': num(C.length),
      'Power plants within 25 km': num(P.length),
    },
    items: [
      ...C.slice(0, 4).map(([k, x]) => ({
        kind: 'url',
        label: x[3],
        rel: `camera, ${k.toFixed(1)} km`,
        c: 3,
        facts: { Name: x[0] },
        url: x[3],
      })),
      ...P.slice(0, 3).map(([k, x]) => ({
        kind: 'place',
        label: x[0],
        rel: `power plant, ${k.toFixed(0)} km`,
        c: 3,
        at: [x[1], x[2]],
      })),
    ],
  };
});
def('cve', ['cve'], 'Threats', 'What it is, and is it being used?', 'MITRE, FIRST, CISA', async n => {
  const [a, e, k] = await Promise.all([
      j('CVE list (MITRE)', 'https://cveawg.mitre.org/api/cve/' + n.label),
      j('EPSS (FIRST)', 'https://api.first.org/data/v1/epss?cve=' + n.label).catch(() => null),
      j(
        'CISA known exploited list',
        'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json',
      ).catch(() => null),
    ]),
    c = a.containers.cna,
    x = k?.vulnerabilities.find(v => v.cveID === n.label),
    s = (c.metrics || []).map(m => m.cvssV4_0 || m.cvssV3_1 || m.cvssV3_0).find(Boolean);
  return {
    facts: {
      Title: c.title,
      Severity: s && `${s.baseScore} (${s.baseSeverity?.toLowerCase()})`,
      'Chance of attack, 30 days': e?.data?.[0] && (e.data[0].epss * 100).toFixed(1) + '%',
      'Used in real attacks': x ? `Yes, listed ${day(x.dateAdded)}` : 'Not on the CISA list',
      'In short': c.descriptions?.[0]?.value?.slice(0, 400),
    },
    items: [...new Map((c.affected || []).map(v => [v.vendor, v])).values()]
      .filter(v => v.vendor && v.vendor !== 'n/a')
      .slice(0, 4)
      .map(v => ({ kind: 'org', label: v.vendor, rel: 'affects product of', c: 3, facts: { Product: v.product } })),
  };
});
def('wallet', ['crypto'], 'Money', 'Balance and movements', 'mempool.space, Ethplorer', async n => {
  if (/^0x/i.test(n.label)) {
    const r = await j('Ethplorer', `https://api.ethplorer.io/getAddressInfo/${n.label}?apiKey=freekey`);
    return {
      facts: {
        'Balance (ETH)': r.ETH?.balance?.toFixed(4),
        Movements: num(r.countTxs),
        Tokens: r.tokens?.length,
        Contract: r.contractInfo ? 'Yes' : 'No',
      },
    };
  }
  const [r, t] = await Promise.all([
      j('mempool.space', 'https://mempool.space/api/address/' + n.label),
      j('mempool.space', `https://mempool.space/api/address/${n.label}/txs`),
    ]),
    s = r.chain_stats,
    m = new Map();
  for (const x of t)
    for (const o of [...x.vin.map(v => v.prevout), ...x.vout]) {
      const a = o?.scriptpubkey_address;
      if (a && a !== n.label) m.set(a, (m.get(a) || 0) + 1);
    }
  return {
    facts: {
      'Balance (BTC)': ((s.funded_txo_sum - s.spent_txo_sum) / 1e8).toFixed(6),
      'Received in total (BTC)': (s.funded_txo_sum / 1e8).toFixed(4),
      Movements: num(s.tx_count),
      'Last movement': t[0]?.status.block_time && day(t[0].status.block_time * 1e3),
    },
    items: [...m]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([a, c]) => ({ kind: 'crypto', label: a, rel: `in ${c} shared movements`, c: 2 })),
  };
});
def('plane', ['aircraft'], 'Transport', 'Owner and type', 'adsbdb', async n => {
  const r = (await j('adsbdb', 'https://api.adsbdb.com/v0/aircraft/' + Q(n.label.toUpperCase()))).response.aircraft;
  return r
    ? {
        facts: { Type: r.type, Maker: r.manufacturer, Registration: r.registration, 'Transponder code': r.mode_s },
        items: [
          r.registered_owner && { kind: 'org', label: r.registered_owner, rel: 'registered to', c: 3 },
          r.registered_owner_country_name && {
            kind: 'country',
            label: r.registered_owner_country_name,
            rel: 'registered in',
            c: 3,
          },
        ].filter(Boolean),
      }
    : { note: 'Not in the register.' };
});
def('phone', ['phone'], 'Phone', 'Country of the number', 'Built in', async n => {
  const D = {
      1: 'United States or Canada',
      7: 'Russia or Kazakhstan',
      20: 'Egypt',
      27: 'South Africa',
      30: 'Greece',
      31: 'Netherlands',
      32: 'Belgium',
      33: 'France',
      34: 'Spain',
      36: 'Hungary',
      39: 'Italy',
      40: 'Romania',
      41: 'Switzerland',
      43: 'Austria',
      44: 'United Kingdom',
      45: 'Denmark',
      46: 'Sweden',
      47: 'Norway',
      48: 'Poland',
      49: 'Germany',
      52: 'Mexico',
      54: 'Argentina',
      55: 'Brazil',
      56: 'Chile',
      57: 'Colombia',
      61: 'Australia',
      62: 'Indonesia',
      63: 'Philippines',
      64: 'New Zealand',
      65: 'Singapore',
      66: 'Thailand',
      81: 'Japan',
      82: 'South Korea',
      84: 'Vietnam',
      86: 'China',
      90: 'Türkiye',
      91: 'India',
      92: 'Pakistan',
      98: 'Iran',
      234: 'Nigeria',
      254: 'Kenya',
      351: 'Portugal',
      353: 'Ireland',
      358: 'Finland',
      380: 'Ukraine',
      420: 'Czechia',
      852: 'Hong Kong',
      886: 'Taiwan',
      966: 'Saudi Arabia',
      971: 'United Arab Emirates',
      972: 'Israel',
    },
    d = n.label.replace(/\D/g, ''),
    k = [3, 2, 1].map(i => d.slice(0, i)).find(x => D[x]);
  return k
    ? {
        items: [{ kind: 'country', label: D[k], rel: 'number from', c: 3 }],
        note: 'Finding the owner of a private number is not part of this tool.',
      }
    : { note: 'Country code not recognised.' };
});
def('state', ['country'], 'Public record', 'Censorship and network size', 'OONI, World Bank', async n => {
  const s = await snap('ooni'),
    r = s.data.filter(x => x.cc.some(c => regionName(c) === n.label));
  return {
    items: r.slice(0, 6).map(x => ({
      kind: 'event',
      label: x.t,
      rel: 'blocked or limited',
      c: 3,
      facts: { Started: day(x.s), 'In short': x.d },
      url: 'https://explorer.ooni.org/findings/' + (x.slug || x.id),
    })),
    note: r.length ? '' : 'No incident written up by OONI.',
  };
});
export const LOOKUPS = L,
  byId = id => L.find(l => l.id === id),
  forKind = k => L.filter(l => l.kinds.includes(k));

/** Searches that only work on the other site. */
export const outs = n => {
  const q = Q(n.label),
    k = n.kind,
    o = [];
  if (k === 'domain')
    o.push(
      ['urlscan.io', `https://urlscan.io/domain/${q}`],
      ['crt.sh', `https://crt.sh/?q=${q}`],
      ['VirusTotal', `https://www.virustotal.com/gui/domain/${q}`],
      ['Wayback Machine', `https://web.archive.org/web/*/${n.label}`],
      ['BuiltWith', `https://builtwith.com/${q}`],
    );
  if (k === 'ip')
    o.push(
      ['Shodan', `https://www.shodan.io/host/${q}`],
      ['AbuseIPDB', `https://www.abuseipdb.com/check/${q}`],
      ['GreyNoise', `https://viz.greynoise.io/ip/${q}`],
      ['VirusTotal', `https://www.virustotal.com/gui/ip-address/${q}`],
    );
  if (k === 'hash')
    o.push(
      ['VirusTotal', `https://www.virustotal.com/gui/file/${q}`],
      ['MalwareBazaar', `https://bazaar.abuse.ch/browse.php?search=${q}`],
    );
  if (k === 'org')
    o.push(
      ['OpenCorporates', `https://opencorporates.com/companies?q=${q}`],
      ['SEC full-text search', `https://www.sec.gov/edgar/search/#/q=%22${q}%22`],
      ['OCCRP Aleph', `https://aleph.occrp.org/search?q=${q}`],
      ['UK Companies House', `https://find-and-update.company-information.service.gov.uk/search?q=${q}`],
    );
  if (k === 'person')
    o.push(
      ['OpenSanctions', `https://www.opensanctions.org/search/?q=${q}`],
      ['CourtListener', `https://www.courtlistener.com/?q=%22${q}%22`],
      ['LittleSis', `https://littlesis.org/search?q=${q}`],
    );
  if (k === 'crypto')
    o.push(['Blockchair', `https://blockchair.com/search?q=${q}`], ['Chainabuse', `https://www.chainabuse.com/address/${q}`]);
  if (k === 'aircraft')
    o.push(
      ['ADS-B Exchange', `https://globe.adsbexchange.com/?reg=${q}`],
      ['Planespotters', `https://www.planespotters.net/search?q=${q}`],
    );
  if (k === 'vessel')
    o.push(
      ['MarineTraffic', `https://www.marinetraffic.com/en/ais/index/search/all?keyword=${q}`],
      ['VesselFinder', `https://www.vesselfinder.com/vessels?name=${q}`],
      ['Equasis', 'https://www.equasis.org/'],
    );
  if (k === 'cve')
    o.push(['CVE record', `https://www.cve.org/CVERecord?id=${q}`], ['NVD', `https://nvd.nist.gov/vuln/detail/${q}`]);
  if (k === 'place' && n.lat != null)
    o.push(
      ['Google Maps', `https://www.google.com/maps/@${n.lat},${n.lon},17z`],
      ['OpenStreetMap', `https://www.openstreetmap.org/#map=17/${n.lat}/${n.lon}`],
      ['Copernicus Browser', `https://browser.dataspace.copernicus.eu/?zoom=14&lat=${n.lat}&lng=${n.lon}`],
    );
  if (k === 'username')
    o.push(
      ['Reddit', `https://www.reddit.com/user/${q}`],
      ['Instagram', `https://www.instagram.com/${q}/`],
      ['YouTube', `https://www.youtube.com/@${q}`],
      ['TikTok', `https://www.tiktok.com/@${q}`],
    );
  if (!['hash', 'phone', 'email'].includes(k))
    o.push(
      ['Google', `https://www.google.com/search?q=%22${q}%22`],
      ['Google News', `https://news.google.com/search?q=%22${q}%22`],
    );
  return o;
};

export const RECIPES = [
  {
    id: 'company',
    name: 'Company profile',
    kind: 'org',
    ask: 'Company name',
    about: 'Owners, legal entity, filings, contracts, watch lists, website.',
    steps: ['wdorg', 'gleif', 'sec', 'spend', 'lists', 'icij', 'wiki', 'news'],
    then: { domain: ['dns', 'rdap'] },
  },
  {
    id: 'figure',
    name: 'Public figure profile',
    kind: 'person',
    ask: 'Full name',
    about: 'Posts held, employers, papers, watch lists. Public sources about public people.',
    steps: ['wdperson', 'openalex', 'lists', 'icij', 'wiki', 'frreg', 'news'],
  },
  {
    id: 'sweep',
    name: 'Username sweep',
    kind: 'username',
    ask: 'Username',
    about: `Checks ${SITES.length} sites for the same name.`,
    steps: ['sweep'],
  },
  {
    id: 'quick',
    name: 'Quick footprint',
    kind: 'domain',
    ask: 'Website, such as example.org',
    about: 'Addresses, mail, registration.',
    steps: ['dns', 'rdap'],
  },
  {
    id: 'full',
    name: 'Full footprint',
    kind: 'domain',
    ask: 'Website, such as example.org',
    about: 'Adds subdomains, breaches, history, and who hosts it.',
    steps: ['dns', 'rdap', 'certs', 'wayback', 'breach', 'mentions'],
    then: { ip: ['ipwho', 'internetdb'] },
  },
  {
    id: 'deep',
    name: 'Deep footprint',
    kind: 'domain',
    ask: 'Website, such as example.org',
    about: 'Also looks up each subdomain, address and network. Takes a few minutes.',
    steps: ['dns', 'rdap', 'certs', 'wayback', 'breach', 'mentions', 'ransom'],
    then: { ip: ['ipwho', 'internetdb', 'iprdap', 'ptr'], domain: ['dns'], asn: ['asn'] },
    deep: true,
  },
  {
    id: 'behind',
    name: 'Who is behind this address?',
    kind: 'ip',
    ask: 'IP address',
    about: 'Network, owner of the block, open ports, lists.',
    steps: ['ipwho', 'iprdap', 'ptr', 'internetdb', 'tor', 'c2'],
    then: { asn: ['asn'] },
  },
];
