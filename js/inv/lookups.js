import { byCode, plateOf, vinChecks } from '../core/numbers.js';
import { hasRelay, health } from '../core/net.js';
import { secret, get as pref, put as keepPref } from '../core/store.js';
import { num, day, when, regionName, plural, serverState } from '../core/dom.js';
import { dist } from '../core/units.js';
import { km, onePlace, nearTo, STREET, notAName, borders, countryAt, commonName, STATES } from '../core/geo.js';
import { Q, tools, mentions, list, short } from './ask.js';
import { affected, versionsOf } from './versions.js';
import { findClaims, claimFits, claimKeys } from './claims.js';
import { record, whoisPage } from './rdap.js';
import { BYHAND, SITES, sweep, posts, newsAbout, webSearch } from './accounts.js';
import { watchlists, icij, wikidata, openalex, gleif, sec, siteOwner, spend, littlesis } from './companies.js';
import { registers, states, overseas, records, REGISTERS } from './registers.js';
import { dutchPlate } from './rdw.js';
import {
  clean,
  bare,
  words as norm,
  regBase,
  ownBase,
  ipOf,
  isHost,
  valid,
  numberOf,
  countryOf,
  SAMPLE,
  aKind,
  kindWord,
} from './kinds.js';
import { wallet, holder, extorted, isBitcoin, isName } from './wallets.js';
export { oneOff } from './kinds.js';
export { validImo, watchlists } from './companies.js';
export { SITES, posts, postCounts, newsAbout, hashtag, TONGUES } from './accounts.js';
/* Every lookup returns { facts, items, note, at, zoomTo, failed }. zoomTo: how exact the position is, where that is known, see js/map/layers.js.
   items: [{ kind, label, rel, c, facts, url, back, by, about, on, at, zoomTo, extra }]
     c      how sure the link is: 3 certain, 2 likely, 1 only a name in common. Items linked with "may be" are candidates.
     about  details of the link itself, such as the years
     on     { kind, label, rel }: the item this one hangs on, when that is not the item that was looked up
     by     the source, when it differs from the lookup's
   from   the source of a detail, { name of the detail: source }, and by the source of all of it, where a lookup asks several
   failed: [{ site, error }] sources that did not answer, so that the gap is told and not taken for "nothing found". */
const dnsAsk = async (t, name, type) => {
  const r = await t.ask('Google Public DNS', `https://dns.google/resolve?name=${Q(name)}&type=${type}`);
  // 0: answered. 3: there is no such name. Anything else is a fault, not an empty answer
  if (r.Status && r.Status !== 3) throw new Error(`The name servers of ${name} gave no usable answer (code ${r.Status})`);
  const l = r.Answer || [];
  l.missing = r.Status === 3;
  return l;
};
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
const FREE =
  /^(gmail|googlemail|yahoo|ymail|rocketmail|outlook|hotmail|live|msn|icloud|me|mac|proton|protonmail|pm|aol|gmx|web|mail|email|inbox|yandex|ya|rambler|bk|list|qq|foxmail|163|126|sina|sohu|yeah|tutanota|tutamail|tuta|keemail|zoho|zohomail|fastmail|hey|hushmail|t-online|freenet|orange|wanadoo|free|laposte|sfr|seznam|centrum|atlas|wp|o2|onet|interia|op|libero|virgilio|tiscali|naver|hanmail|daum|nate|rediffmail|ukr|duck|posteo|mailbox|disroot|riseup|btinternet|comcast|verizon|att|sbcglobal|bellsouth|cox|uol|bol|terra)\.(com?|net|org|me|de|at|ch|fr|es|it|pt|pl|cz|ru|ua|jp|kr|in|br|mx|uk|co\.uk|co\.jp|co\.in|com\.br|com\.au|ca|cn|eu|fm|li|io)$/;
const isFree = d => FREE.test(d) && !/^(mail|email|web|me|list|atlas|free|att|terra)\.(org|io|eu|in|uk|co\.uk)$/.test(d);
const INSIDE =
  /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|(22[4-9]|2[3-5]\d)\.|::1?$|fe[89ab]|f[cd]|ff)/i;

const L = [];
/** more.fits(n): whether this lookup can be asked about the item; more.why(n): words for when it cannot. */
const def = (id, kinds, group, name, src, run, { fits = () => true, why = () => 'This lookup does not fit this item.' } = {}) => {
  const reason = n =>
    !kinds.includes(n.kind)
      ? `This lookup is not for items of the kind “${kindWord(n.kind)}”.`
      : !valid(n.kind, n.label)
        ? `“${n.label.slice(0, 60)}” is not written like ${aKind(n.kind)}${SAMPLE[n.kind] ? `, such as ${SAMPLE[n.kind]}` : ''}. Nothing was asked.`
        : fits(n)
          ? ''
          : why(n);
  L.push({
    id,
    kinds,
    group,
    name,
    src,
    why: reason,
    fits: n => !reason(n),
    async run(n, o = {}) {
      const no = reason(n);
      if (no) return { note: no, skipped: true };
      const t = tools(typeof o === 'function' ? { step: o } : o),
        r = (await run(n, t)) || {};
      return t.failed.length ? { ...r, failed: t.failed } : r;
    },
  });
};
// how sure a link is that rests on finding the words in a text: a name of two words or more rarely fits by chance, except people's
const textual = n => (n.kind !== 'person' && /\s/.test(n.label.trim()) ? 2 : 1);

/* ---- websites ---- */
const PROOFS = [
  [/^google-site-verification/, 'Google'],
  [/^ms=/, 'Microsoft 365'],
  [/^facebook-domain/, 'Facebook'],
  [/^atlassian-/, 'Atlassian'],
  [/^stripe-/, 'Stripe'],
  [/^docusign=/, 'DocuSign'],
  [/^zoom_verify|^zoom-domain/, 'Zoom'],
  [/^adobe-/, 'Adobe'],
  [/^apple-domain/, 'Apple'],
  [/^openai-/, 'OpenAI'],
  [/^anthropic-/, 'Anthropic'],
  [/^slack-/, 'Slack'],
  [/^hubspot-/, 'HubSpot'],
];
const txtOf = l => l.filter(x => x.type === 16).map(x => x.data.replace(/^"|"$/g, '').replace(/"\s*"/g, ''));
const tags = s =>
  Object.fromEntries(
    s.split(';').flatMap(x => (/=/.test(x) ? [[x.split('=')[0].trim().toLowerCase(), x.slice(x.indexOf('=') + 1).trim()]] : [])),
  );
/** What happens to mail that pretends to come from this name. The rule of the registered name also covers names below it. */
async function mailRule(t, d) {
  const of = async name => {
    const s = txtOf(await dnsAsk(t, '_dmarc.' + name, 'TXT')).find(x => /^v=DMARC1\b/i.test(x));
    return s && tags(s);
  };
  const say = p =>
    ({ none: 'Watching only', quarantine: 'Forgeries go to spam', reject: 'Forgeries are refused' })[p] ||
    'Set, but not readable';
  const own = await of(d);
  if (own) return say(own.p?.toLowerCase());
  const up = regBase(d);
  if (up === d) return 'Missing';
  const r = await of(up);
  return r ? `${say((r.sp || r.p)?.toLowerCase())} (rule of ${up})` : 'Missing';
}
def('dns', ['domain'], 'Website', 'Addresses and mail servers', 'Google Public DNS', async (n, t) => {
  const d = n.label,
    [a, a6, mx, ns, txt, rule, front] = await Promise.all([
      dnsAsk(t, d, 'A'),
      dnsAsk(t, d, 'AAAA'),
      dnsAsk(t, d, 'MX'),
      dnsAsk(t, d, 'NS'),
      dnsAsk(t, d, 'TXT'),
      mailRule(t, d),
      // the front page mostly stands at www, which often points at the company that runs it
      d === regBase(d) ? t.soft('Google Public DNS (www)', dnsAsk(t, 'www.' + d, 'A'), []) : [],
    ]);
  if (a.missing && a6.missing && mx.missing)
    return {
      facts: { 'In the DNS': 'No, this name does not exist' },
      note: 'There is no website or mail under this name today.',
    };
  const T = txtOf(txt),
    A = a.filter(x => x.type === 1),
    A6 = a6.filter(x => x.type === 28),
    // a single "." says: no mail here, on purpose
    M = mx.filter(x => x.type === 15).sort((x, y) => parseInt(x.data) - parseInt(y.data)),
    refuses = M.length === 1 && /\s\.$/.test(M[0].data),
    N = ns.filter(x => x.type === 2),
    own = ownBase(d).name,
    elsewhere = l => others([...new Set(l)], d).filter(x => ownBase(x).name !== own),
    runs = elsewhere([...a, ...front].filter(x => x.type === 5).map(x => x.data.toLowerCase().replace(/\.$/, ''))),
    // the companies whose servers may send mail in its name
    senders = elsewhere(
      (T.find(x => /^v=spf1\b/i.test(x)) || '')
        .split(/\s+/)
        .flatMap(x => /^[+~?]?(?:include:|redirect=)([\w.-]+)$/i.exec(x)?.[1] || [])
        .map(regBase),
    ),
    cut = [
      [A.length + A6.length, 10, 'addresses'],
      [M.length, 6, 'mail servers'],
      [N.length, 6, 'name servers'],
    ].filter(([k, m]) => k > m);
  return {
    facts: {
      'Takes mail': refuses ? 'No, it says so itself' : M.length ? 'Yes' : 'No mail server named',
      'Mail sender list (SPF)': T.some(x => /^v=spf1\b/i.test(x)) ? 'Set' : 'Missing',
      'Mail forgery rule (DMARC)': rule,
      'Services in DNS': PROOFS.filter(([k]) => T.some(x => k.test(x.toLowerCase())))
        .map(x => x[1])
        .join(', '),
    },
    items: [
      ...[...A, ...A6].slice(0, 10).map(x => ({ kind: 'ip', label: x.data, rel: 'points to', c: 3 })),
      ...(refuses ? [] : M)
        .slice(0, 6)
        .map(x => ({ kind: 'domain', label: x.data.split(/\s+/)[1] || '', rel: 'gets mail at', c: 3 })),
      ...N.slice(0, 6).map(x => ({ kind: 'domain', label: x.data, rel: 'uses name server', c: 3 })),
      ...runs.slice(0, 4).map(x => ({ kind: 'domain', label: x, rel: 'is run on', c: 3 })),
      ...senders.slice(0, 10).map(x => ({ kind: 'domain', label: x, rel: 'has mail sent by', c: 3 })),
    ].filter(x => x.label.length > 1),
    note: [
      A.length + A6.length ? '' : 'It has no web address at the moment.',
      cut.length ? `Only the first were added: it has ${cut.map(([k, , w]) => `${k} ${w}`).join(' and ')}.` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
});
def('rdap', ['domain'], 'Website', 'Who registered it, and when', 'RDAP registry', async (n, t) => {
  const b = regBase(n.label),
    lent = ownBase(n.label).host, // the address belongs to a hosting service
    r = await record(t, 'domain', b);
  if (r === undefined)
    return {
      facts: { 'Look it up by hand': whoisPage(b) },
      note: `The register of .${b.split('.').at(-1)} does not answer web pages, so this has to be looked up by hand. The link opens ${/iana\.org/.test(whoisPage(b)) ? 'the page that names the register' : 'the register’s own page'}. Whether ${b} is registered is not known here.`,
    };
  if (!r)
    return { note: `The register of .${b.split('.').at(-1)} has no record of ${b}, so nobody seems to have registered it.` };
  const ev = k => day(r.events?.find(e => e.eventAction === k)?.eventDate),
    es = (r.entities || []).map(vcard),
    rg = es.find(e => e.roles.includes('registrar')),
    ow = es.find(e => e.roles.includes('registrant'));
  if (lent)
    return {
      facts: { 'Hosted under': b },
      note: `${b} is a hosting service that lends out names, so its registration (${ev('registration')}) says nothing about who runs ${n.label}.`,
    };
  const on = b === n.label.replace(/^www\./, '') ? undefined : { kind: 'domain', label: b, rel: 'part of' };
  return {
    facts: {
      'Registered name': on ? b : '',
      Registered: ev('registration'),
      Expires: ev('expiration'),
      'Last changed': ev('last changed'),
      'Registrar (sold the name)': rg?.fn,
      Status: r.status?.slice(0, 4).join(', '),
    },
    items: [
      rg?.fn && {
        kind: 'org',
        label: rg.fn,
        rel: 'registered through',
        c: 3,
        on,
        about: { Role: 'sold the name, is not the owner' },
      },
      ow?.fn &&
        !/redacted|privacy|proxy|protect|not disclosed|withheld|whoisguard/i.test(ow.fn) && {
          kind: 'org',
          label: ow.fn,
          rel: 'registered to',
          c: 3,
          on,
        },
    ].filter(Boolean),
    note: ow?.fn ? '' : 'The registry does not name the owner.',
  };
});
/* companies that stand in front of other people's websites: an address of theirs says nothing about where the site is */
const FRONT = /cloudflare|akamai|fastly|cloudfront|imperva|incapsula|stackpath|edgio|bunny|cdn77|gcore|sucuri|ddos-guard|qrator/i;
def('behind', ['domain'], 'Website', 'Who is behind it, and where it runs', 'Wikidata, ipwho.is', async (n, t) => {
  const d = n.label.toLowerCase(),
    base = ownBase(d).host ? d : regBase(d),
    [who, where] = await Promise.all([
      t.soft(
        'Wikidata',
        (async () => (await siteOwner(d, t)) || (base === d.replace(/^www\./, '') ? null : siteOwner(base, t)))(),
      ),
      t.soft(
        'ipwho.is',
        (async () => {
          const a = (await dnsAsk(t, d, 'A')).filter(x => x.type === 1)[0]?.data;
          if (!a || INSIDE.test(a)) return null;
          const r = await t.ask('ipwho.is', 'https://ipwho.is/' + Q(a));
          if (!r.success) throw new Error(r.message || 'no answer for this address');
          return r;
        })(),
      ),
    ]),
    org = where?.connection?.org || where?.connection?.isp,
    area = where && [where.city, where.country].filter(Boolean).join(', ');
  return {
    facts: {
      'Behind it': who?.said,
      'Runs at':
        org &&
        `${org}${FRONT.test(org) ? ', which stands in front of many websites and hides where this one really is' : area && `, about ${area}`}`,
    },
    from: { 'Behind it': 'Wikidata', 'Runs at': 'ipwho.is' },
    items: [
      ...(who?.items || []).map(i => ({ by: 'Wikidata', ...i })),
      org && { kind: 'org', label: org, rel: 'runs on computers of', c: 2, by: 'ipwho.is', about: { Area: area } },
    ].filter(Boolean),
    note: who
      ? `Wikidata, which anybody can edit, names this as its official website${who.more ? `; ${plural(who.more, 'other entry', 'other entries')} there name it as well` : ''}.`
      : t.failed.some(f => f.site === 'Wikidata')
        ? ''
        : 'No entry in Wikidata names this as its official website. That is usual for small sites.',
  };
});
const bareHost = u => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
/** Companies first, then other names of the site itself; the site is left out. */
const others = (hosts, me) => {
  const own = ownBase(me).name,
    mine = h => ownBase(h).name === own;
  return hosts.filter(h => h && h !== me && isHost(h)).sort((a, b) => mine(a) - mine(b));
};
const USES = {
  script: 'programs',
  connect: 'data',
  frame: 'pages inside the page',
  child: 'pages inside the page',
  img: 'pictures',
  style: 'styles',
  font: 'fonts',
  media: 'sound and film',
};
/**
 * The sites that a page's own list of permitted sources names (its "content security policy") -> what for.
 * any: the sorts of thing it may load from every site there is, because the list says "https:" or "*". rules: how many lines of
 * the list are about where things may come from.
 */
export function permitted(policy) {
  const out = new Map();
  out.any = new Set();
  out.rules = 0;
  for (const part of policy.split(/[;,]/)) {
    const [k = '', ...from] = part.trim().split(/\s+/),
      use = /^([a-z]+)-src(-elem|-attr)?$/.exec(k.toLowerCase())?.[1];
    if (!use) continue; // the other rules say who may show the page, not what it uses
    out.rules++;
    for (const x of from) {
      if (/^(\*|https?:|wss?:|(https?|wss?):\/\/\*)(:(\*|\d+))?$/i.test(x))
        out.any.add(use === 'default' ? 'whatever has no line of its own' : USES[use] || 'other files');
      const h = /^'|^[a-z]+:$/.test(x)
        ? ''
        : bareHost(
            'https://' +
              x
                .replace(/^[a-z]+:\/\//i, '')
                .replace(/^\*\./, '')
                .replace(/:\*/, ''),
          );
      if (!isHost(h)) continue;
      if (!out.has(h)) out.set(h, new Set());
      if (USES[use]) out.get(h).add(USES[use]);
    }
  }
  return out;
}
const MANY = 40;
def('permits', ['domain'], 'Website', 'Outside services it may use', 'MDN Observatory', async (n, t) => {
  const d = n.label,
    r = await t.ask('MDN Observatory', 'https://observatory-api.mdn.mozilla.net/api/v2/analyze?host=' + Q(d), {
      ttl: 36e5,
      timeout: 25e3, // for a site that nobody asked about today it opens the site first
    });
  if (!r.scan?.response_headers) throw new Error(r.scan?.error || r.message || 'It could not open this site');
  const policy = r.scan.response_headers['content-security-policy'] || '',
    P = permitted(policy),
    // the address may lead to a site with another name
    end = bareHost(r.tests?.redirection?.route?.at(-1)),
    all = others([...P.keys()], d.replace(/^www\./, '')).filter(h => h !== end),
    // store1, store2, store3 and so on are one service, and so are the site's own names, such as one for each language: the first stands for all
    alike = new Map(),
    own = ownBase(d).name,
    like = h => (ownBase(h).name === own ? own : h.replace(/\d+/g, '#'));
  for (const h of all) alike.set(like(h), [...(alike.get(like(h)) || []), h]);
  const l = [...alike.values()].flatMap(g => (g.length > 3 ? g.slice(0, 1) : g)),
    more = h => {
      const g = alike.get(like(h));
      return g.length < 4
        ? ''
        : like(h) === own
          ? `${g.length - 1} more names that belong to ${own} itself, such as ${g[1]} and ${g[2]}`
          : `${g.length - 1} more names that differ only in a number`;
    },
    moved = end && end !== d.replace(/^www\./, '') && isHost(end);
  return {
    facts: {
      'Outside services it may use': P.any.size
        ? all.length
          ? `Any site; ${num(all.length)} are named`
          : 'Any site, it sets no limit'
        : all.length
          ? num(all.length)
          : '',
      'Security grade by MDN': r.scan.grade,
    },
    items: [
      ...(moved ? [{ kind: 'domain', label: end, rel: 'leads to', c: 3 }] : []),
      ...l.slice(0, MANY).map(h => ({
        kind: 'domain',
        label: h,
        rel: 'may use',
        c: 2, // on the list, which does not show that it is used today
        about: { For: [...P.get(h)].join(', '), Also: more(h) },
      })),
    ],
    note: [
      l.length
        ? `This is the site’s own list of the places its pages may load from. Being on it does not mean being used today. MDN shows publicly that the site was checked, not by whom.${l.length > MANY ? ` ${l.length} are on it, ${MANY} added.` : ''}`
        : '',
      P.any.size
        ? l.length
          ? `The list also allows any site at all for ${list([...P.any], 9)}, so there can be many more than these.`
          : 'The list allows any site, so it tells nothing about which ones the pages use.'
        : l.length
          ? ''
          : P.rules
            ? 'The site’s list of permitted sources names no other site.'
            : 'The site publishes no list of the places its pages may load from. Many sites have none.',
    ]
      .filter(Boolean)
      .join(' '),
  };
});
const PARTS = [
  ['script', 'script[src]', 'src', 'programs'],
  ['frame', 'iframe[src]', 'src', 'pages inside the page'],
  ['img', 'img[src]', 'src', 'pictures'],
  ['media', 'video[src],audio[src],source[src]', 'src', 'sound and film'],
  [
    'style',
    'link[rel~=stylesheet],link[rel~=preload],link[rel~=modulepreload],link[rel~=preconnect],link[rel~=dns-prefetch]',
    'href',
    'styles and other files',
  ],
  ['link', 'a[href]', 'href', ''],
];
/* Microlink opens five pages a day for everybody at one internet address, and says with every answer how many are left. */
const PAGES_A_DAY = 5;
/** How many pages may still be opened today: { left, of, until }, or null before the first one. */
export function pagesLeft() {
  const q = pref('pages');
  return q && (Date.now() < q.until ? q : { left: q.of, of: q.of });
}
const countPages = heads => {
  const [left, of, reset] = ['remaining', 'limit', 'reset'].map(k => parseInt(heads.get('x-rate-limit-' + k), 10));
  if (!(left >= 0 && of && reset)) return;
  keepPref('pages', { left, of, until: reset * 1000 });
  dispatchEvent(new Event('hb:pages')); // screens that say how many are left
};
const usedUp = () => {
  const until = pagesLeft()?.until;
  return Object.assign(
    new Error(
      `Microlink opens ${pagesLeft()?.of || PAGES_A_DAY} pages a day for free, and these are used up${until ? ` until ${when(until)}` : '. Try again tomorrow'}`,
    ),
    { status: 429 },
  );
};
def('loads', ['domain', 'url'], 'Website', 'Sites its page loads from and links to', 'Microlink', async (n, t) => {
  const page = n.kind === 'url' ? n.label : 'https://' + n.label,
    q = new URLSearchParams({ url: page, meta: 'false' });
  for (const [k, where, attr] of PARTS) {
    q.set(`data.${k}.selectorAll`, where);
    q.set(`data.${k}.attr`, attr);
  }
  if (pagesLeft()?.left === 0) throw usedUp();
  let r;
  try {
    // it starts a browser of its own for this, which takes some sites more than half a minute
    r = await t.ask('Microlink', 'https://api.microlink.io/?' + q, { ttl: 432e5, timeout: 45000, heads: countPages });
  } catch (e) {
    if (e.status === 429) throw usedUp();
    if (/in time/.test(e.message))
      throw new Error('Microlink could not open the page within 45 seconds. Large sites can be slow: a second try often works', {
        cause: e,
      });
    throw e;
  }
  const me = bareHost(page),
    used = new Map(),
    linked = new Map();
  for (const [k, , , what] of PARTS)
    for (const u of [r.data?.[k] || []].flat()) {
      let x;
      try {
        x = new URL(u, r.data.url || page);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(x.protocol)) continue;
      const h = bareHost(x);
      if (what) used.set(h, (used.get(h) || new Set()).add(what));
      else linked.set(h, (linked.get(h) || 0) + 1);
    }
  const from = others([...used.keys()], me),
    to = others([...linked.keys()], me).filter(h => !used.has(h));
  return {
    facts: { 'Other sites its page loads from': num(from.length), 'Other sites its page links to': num(to.length) },
    items: [
      ...from
        .slice(0, MANY)
        .map(h => ({ kind: 'domain', label: h, rel: 'loads from', c: 3, about: { What: [...used.get(h)].join(', ') } })),
      ...to.slice(0, MANY).map(h => ({ kind: 'domain', label: h, rel: 'links to', c: 3, about: { Links: num(linked.get(h)) } })),
    ],
    note: [
      from.length + to.length ? '' : 'The page loads from no other site and links to none.',
      from.length > MANY || to.length > MANY ? `Only the first ${MANY} of each were added.` : '',
      'One page was looked at, before anything was pressed. Other pages of the site can use more.',
    ]
      .filter(Boolean)
      .join(' '),
  };
});
const PAGES = 5;
def('certs', ['domain'], 'Website', 'Subdomains from certificates', 'Cert Spotter', async (n, t) => {
  const d = ownBase(n.label).name,
    s = new Set();
  let r = [],
    after = '',
    more = false;
  for (let k = 0; k < PAGES; k++) {
    const ask = t.ask(
        'Cert Spotter',
        `https://api.certspotter.com/v1/issuances?domain=${Q(d)}&include_subdomains=true&expand=dns_names${after && '&after=' + Q(after)}`,
      ),
      p = k ? await t.soft('Cert Spotter (later pages)', ask) : await ask;
    if (!p) break;
    r = r.concat(p);
    more = p.length >= 100;
    if (!more || t.spent() > 6000) break; // large sites have thousands of pages, and each takes seconds
    after = p.at(-1).id;
  }
  const me = n.label.replace(/^www\./, '');
  for (const x of r) for (const y of x.dns_names) below(y, d, me) && s.add(below(y, d, me));
  const l = shortFirst([...s]),
    on = me === d ? undefined : { kind: 'domain', label: d, rel: 'part of' };
  return {
    facts: { [on ? `Subdomains of ${d} in certificates` : 'Subdomains seen in certificates']: num(l.length) },
    items: l.slice(0, 40).map(x => ({ kind: 'domain', label: x, rel: 'has subdomain', c: 3, on })),
    note: [
      l.length > 40
        ? `${l.length} found, the 40 shortest added.`
        : l.length
          ? ''
          : `No subdomains of ${d} in current certificates.`,
      more ? `Only the first ${num(r.length)} certificates were read, so there may be more.` : '',
      'These are the certificates that are valid today. “Subdomains of earlier years” also reads the old ones.',
    ]
      .filter(Boolean)
      .join(' '),
  };
});
/** A name of a certificate as a subdomain of d, or '' when it is none, or the site that was asked about. */
const below = (name, d, me) => {
    const z = name.trim().toLowerCase().replace(/^\*\./, '');
    return z.endsWith('.' + d) && z !== me && z !== 'www.' + d && /^[a-z0-9._-]+$/.test(z) ? z : '';
  },
  shortFirst = l => l.sort((a, b) => a.split('.').length - b.split('.').length || a.localeCompare(b));
/* Every certificate ever made for the site. It is one computer for the whole world: slow, and often busy. */
def('certhistory', ['domain'], 'Website', 'Subdomains of earlier years (up to a minute)', 'crt.sh', async (n, t) => {
  const d = ownBase(n.label).name,
    me = n.label.replace(/^www\./, '');
  let r;
  try {
    r = await t.ask('crt.sh', `https://crt.sh/?output=json&q=${Q('%.' + d)}`, { ttl: 36e5, timeout: 60000 });
  } catch (e) {
    if (e.name === 'AbortError' || navigator.onLine === false) throw e;
    // its refusals cannot be read by a page, so they look like a site that is not there
    throw new Error(
      /in time/.test(e.message)
        ? 'crt.sh did not answer within a minute. It is often slow. Try again later'
        : 'crt.sh is too busy at the moment, as it often is. Try again in some minutes',
      { cause: e },
    );
  }
  const seen = new Map(); // subdomain -> [the first day of its oldest certificate, the last day of its newest]
  for (const x of r)
    for (const y of String(x.name_value).split('\n')) {
      const z = below(y, d, me);
      if (!z) continue;
      const [from, to] = seen.get(z) || [x.not_before, x.not_after];
      seen.set(z, [x.not_before < from ? x.not_before : from, x.not_after > to ? x.not_after : to]);
    }
  const now = new Date().toISOString().slice(0, 19),
    gone = [...seen.values()].filter(x => x[1] < now).length,
    // the newest first: a name of last year tells more than one of 2014
    l = [...seen].sort((a, b) => b[1][1].localeCompare(a[1][1]) || a[0].localeCompare(b[0])),
    on = me === d ? undefined : { kind: 'domain', label: d, rel: 'part of' };
  return {
    facts: {
      [on ? `Subdomains of ${d}, all years` : 'Subdomains, all years']: num(l.length),
      'Oldest certificate': r.length ? day(r.map(x => x.not_before).sort()[0]) : '',
    },
    items: l.slice(0, 40).map(([x, [from, to]]) => ({
      kind: 'domain',
      label: x,
      rel: to < now ? 'had subdomain' : 'has subdomain',
      c: 3,
      on,
      about: { Certificates: `${day(from)} to ${day(to)}` },
    })),
    note: [
      l.length
        ? `Read from ${plural(r.length, 'certificate')}.${gone ? ` ${num(gone)} of the names have no valid certificate any more.` : ''}`
        : `crt.sh knows no certificate for a subdomain of ${d}.`,
      l.length > 40 ? `${num(l.length)} found, the 40 most recent added.` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
});
def('wayback', ['domain', 'url'], 'Website', 'Oldest copy in the Internet Archive', 'Internet Archive', async (n, t) => {
  const r = await t.ask('Internet Archive', 'https://archive.org/wayback/available?timestamp=19960101&url=' + Q(n.label)),
    s = r.archived_snapshots?.closest;
  return s
    ? {
        facts: { 'First archived near': day(s.timestamp.replace(/(\d{4})(\d\d)(\d\d).*/, '$1-$2-$3')) },
        items: [{ kind: 'url', label: s.url.replace(/^http:/, 'https:'), rel: 'old copy', c: 3, url: s.url }],
      }
    : { note: 'The Internet Archive names no copy of this address.' };
});
/* Two lists of known breaches. Each has some that the other lacks. */
/* When a breach happened. Of many only the month is known, and the lists then give the first day of it. */
export const leakDay = d => (/^\d{4}-\d\d-01/.test(d || '') ? day(d.slice(0, 10)).replace(/^1 /, '') : day(d?.slice(0, 10)));
const leakName = x => x.breachID.replace(/[-_]+/g, ' ').trim(),
  leakUrl = x => 'https://xposedornot.com/breach/' + Q(x.breachID),
  plainName = s => s.toLowerCase().replace(/[^a-z0-9]|(19|20)\d\d$/g, '');
def('breach', ['domain'], 'Website', 'Known data breaches of this site', 'Have I Been Pwned, XposedOrNot', async (n, t) => {
  const b = regBase(n.label);
  let why;
  const kept = p => p.catch(e => ((why ||= e), Promise.reject(e))),
    [r, x] = await Promise.all([
      t.soft('Have I Been Pwned', kept(t.ask('Have I Been Pwned', 'https://haveibeenpwned.com/api/v3/breaches?domain=' + Q(b)))),
      t.soft(
        'XposedOrNot',
        kept(t.or404(t.ask('XposedOrNot', 'https://api.xposedornot.com/v1/breaches?domain=' + Q(b)))).then(
          a => a?.exposedBreaches || [],
        ),
      ),
    ]);
  if (!r && !x) throw why; // as it came, because “too many requests” is waited out
  // not every entry was a breach of the site it is filed under
  const doubt = x =>
      x.IsFabricated
        ? 'Judged to be made up'
        : x.IsVerified === false
          ? 'Not confirmed'
          : x.IsSpamList
            ? 'A list used for spam'
            : '',
    // the two lists write names and days in their own way
    known = y =>
      (r || []).some(
        z =>
          plainName(z.Name) === plainName(y.breachID) || Math.abs(new Date(z.BreachDate) - new Date(y.breachedDate)) < 45 * 864e5,
      ),
    items = (r || []).map(x => ({
      kind: 'event',
      label: `${x.Title} breach`,
      rel: doubt(x) ? 'said to be breached' : 'was breached',
      c: x.IsFabricated ? 1 : doubt(x) ? 2 : 3,
      by: 'Have I Been Pwned',
      facts: {
        Date: leakDay(x.BreachDate),
        Accounts: num(x.PwnCount),
        'What leaked': x.DataClasses.join(', '),
        Doubt: doubt(x),
      },
      url: 'https://haveibeenpwned.com/Breach/' + Q(x.Name),
    }));
  for (const y of x || [])
    if (!known(y))
      items.push({
        kind: 'event',
        label: `${leakName(y)} breach`,
        rel: y.verified ? 'was breached' : 'said to be breached',
        c: y.verified ? 3 : 2,
        by: 'XposedOrNot',
        facts: {
          Date: leakDay(y.breachedDate),
          Accounts: num(y.exposedRecords),
          'What leaked': y.exposedData?.join(', '),
          Doubt: y.verified ? '' : 'Not confirmed',
        },
        url: leakUrl(y),
      });
  return {
    items,
    note: items.length ? '' : `No breach of ${b} is listed. That covers breaches that became known, not all of them.`,
  };
});
def('leaks', ['email'], 'Accounts', 'Known data breaches with this address', 'XposedOrNot', async (n, t) => {
  const [a, l] = await Promise.all([
      t.or404(t.ask('XposedOrNot', 'https://api.xposedornot.com/v1/check-email/' + Q(n.label.toLowerCase()))),
      t.ask('XposedOrNot (list)', 'https://api.xposedornot.com/v1/breaches', { ttl: 864e5 }),
    ]),
    all = new Map(l.exposedBreaches.map(x => [x.breachID, x])),
    /* Having an account at some sites is nobody's business. The service marks them, and they are never shown, nor is it said
       that there are any. One that is not in the list cannot be judged, so it stays out as well. */
    hit = (a?.breaches?.[0] || []).map(x => all.get(x)).filter(x => x && !x.sensitive),
    with_ = hit.filter(x => x.exposedData?.some(y => /password/i.test(y))).length,
    MOST = 12;
  hit.sort((x, y) => String(y.breachedDate).localeCompare(x.breachedDate));
  return {
    facts: hit.length
      ? {
          'Known data breaches': num(hit.length),
          'Newest breach': leakDay(hit[0].breachedDate),
          'Passwords leaked': with_ ? `In ${num(with_)} of them` : 'In none of them',
        }
      : {},
    items: hit.slice(0, MOST).map(x => ({
      kind: 'event',
      label: `${leakName(x)} breach`,
      rel: 'was in',
      c: x.verified ? 3 : 2,
      facts: {
        Date: leakDay(x.breachedDate),
        Site: x.domain,
        'What leaked': x.exposedData?.join(', '),
        Doubt: x.verified ? '' : 'Not confirmed',
      },
      url: leakUrl(x),
    })),
    note:
      (hit.length > MOST
        ? `The ${MOST} newest of ${num(hit.length)} are added. `
        : hit.length
          ? ''
          : 'No breach found with this address. ') +
      'The address was sent to XposedOrNot to ask. Breaches of sensitive sites, such as dating or health, are never shown, nor whether there were any.',
  };
});
def('rank', ['domain'], 'Website', 'How popular the site is', 'Tranco', async (n, t) => {
  const d = ownBase(n.label).name,
    l = (await t.ask('Tranco', 'https://tranco-list.eu/api/ranks/domain/' + Q(d), { ttl: 36e5 })).ranks || [],
    old = l.at(-1);
  if (!l.length) return { note: `${d} is not among the million most popular sites.` };
  return {
    facts: {
      'Popularity rank': `${num(l[0].rank)} of 1,000,000${d === n.label.replace(/^www\./, '') ? '' : `, counted for ${d}`}`,
      [`Rank on ${day(old.date)}`]: l.length > 1 ? num(old.rank) : '',
    },
    url: 'https://tranco-list.eu/query',
  };
});
/* Says whether a site is listed, and never adds the address of a phishing page: somebody might press it. */
def('phish', ['domain', 'url'], 'Threats', 'Reported for phishing?', 'OpenPhish', async (n, t) => {
  const host = u => {
      try {
        return new URL(u).hostname.toLowerCase().replace(/^www\./, '');
      } catch {
        return '';
      }
    },
    me = host(n.kind === 'url' ? n.label : 'https://' + n.label),
    l = (
      await t.ask('OpenPhish', 'https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt', {
        as: 'text',
        ttl: 18e5,
      })
    )
      .split(/\s+/)
      .map(host)
      .filter(Boolean);
  if (!me) return { note: 'This address has no website name in it.' };
  if (!l.length) throw new Error('OpenPhish sent an empty list');
  const hits = l.filter(x => x === me || x.endsWith('.' + me));
  return {
    facts: { 'Reported for phishing': hits.length ? `Yes, ${plural(hits.length, 'page')} on the list now` : '' },
    note: hits.length
      ? 'Do not open it. On a site where anybody can put up pages, only some of them may be bad.'
      : `Not among the ${num(l.length)} pages on the list now. It only holds the newest reports, so this does not prove that a site is safe.`,
    url: 'https://openphish.com/',
  };
});
/* Sites at one address. Behind a delivery network or a large host that says nothing, so it says how many there are. */
const SHARED = 10, // more different sites than this at one address mean a shared host
  MOST = 25, // and of more than this none is named
  CROWD = 50; // names the source gives at most, so there may be more
def(
  'neighbours',
  ['domain', 'ip'],
  'Website',
  'Other sites on the same server',
  'HackerTarget',
  async (n, t) => {
    let ip = n.kind === 'ip' ? ipOf(n.label) : '';
    if (!ip) {
      const a = (await dnsAsk(t, n.label, 'A')).filter(x => x.type === 1);
      if (!a.length) return { note: `${n.label} has no address to look at.` };
      ip = a[0].data;
    }
    const s = await t.ask('HackerTarget', 'https://api.hackertarget.com/reverseiplookup/?q=' + Q(ip), { as: 'text', ttl: 864e5 });
    if (/API count exceeded/i.test(s))
      throw new Error('HackerTarget answers about 20 questions a day for free, and those are used up. Try again tomorrow.');
    const me = n.kind === 'ip' ? '' : ownBase(n.label).name,
      l = s
        .split(/\s*\n\s*/)
        .map(x => x.trim().toLowerCase())
        .filter(isHost);
    if (!l.length && s.trim() && !/^no (dns|records)|^error/i.test(s.trim())) throw new Error('The answer could not be read');
    // one entry for each site, not for each of its names
    const by = new Map();
    for (const x of l) {
      const o = ownBase(x).name;
      if (o !== me) by.set(o, Math.min(by.get(o) ?? 9, x === o ? 0 : 1));
    }
    const sites = [...by.keys()].sort(),
      // the source gives some of the names at a busy address, never all
      many = l.length >= CROWD ? 'at least ' : '',
      crowd = sites.length > MOST;
    return {
      facts: { [n.kind === 'ip' ? 'Sites on this server' : 'Other sites on its server']: many + num(sites.length) },
      items: [
        n.kind === 'ip' ? null : { kind: 'ip', label: ip, rel: 'points to', c: 3, by: 'Google Public DNS' },
        ...(crowd ? [] : sites).map(x => ({
          kind: 'domain',
          label: x,
          rel: 'is the address of',
          c: sites.length > SHARED ? 1 : 2,
          on: n.kind === 'ip' ? undefined : { kind: 'ip', label: ip },
        })),
      ].filter(Boolean),
      note: !sites.length
        ? l.length
          ? 'Only names of the site itself are known at this address.'
          : 'No other site is known at this address.'
        : [
            sites.length > SHARED
              ? 'So many sites at one address mean a shared host or a delivery network. That says little about who belongs together.'
              : 'Sites on one small server often belong together, but not always.',
            crowd ? `That is why none of the ${num(sites.length)} are added.` : '',
            many && !crowd ? `The source lists only a part of the ${num(l.length)} or more names at this address.` : '',
            'Some may have moved away since they were seen there.',
          ]
            .filter(Boolean)
            .join(' '),
    };
  },
  {
    fits: n => n.kind === 'domain' || (single.fits(n) && !n.label.includes(':')),
    why: n => (n.label.includes(':') ? 'This source only knows addresses of the older kind, such as 8.8.8.8.' : single.why(n)),
  },
);
def('mentions', ['domain'], 'News and posts', 'Who links to it', 'Hacker News, Bluesky', async (n, t) => {
  const d = n.label.replace(/^www\./, ''),
    [a, b] = await Promise.all([
      t.soft(
        'Hacker News',
        t.ask(
          'Hacker News',
          `https://hn.algolia.com/api/v1/search?hitsPerPage=30&restrictSearchableAttributes=url&query=${Q(d)}`,
        ),
      ),
      t.soft(
        'Bluesky',
        t.ask('Bluesky', `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?limit=25&q=${Q(d)}&domain=${Q(d)}`),
      ),
    ]);
  if (!a && !b) throw new Error('Neither Hacker News nor Bluesky answered.');
  // the search also finds look-alike addresses
  const here = (a?.hits || []).filter(h => {
    try {
      const x = new URL(h.url).hostname;
      return h.title && (x === d || x.endsWith('.' + d));
    } catch {
      return false;
    }
  });
  return {
    facts: { 'Newest Bluesky posts linking to it': b && (b.posts.length > 24 ? '25 or more' : b.posts.length) },
    from: { 'Newest Bluesky posts linking to it': 'Bluesky' },
    items: here.slice(0, 6).map(h => ({
      kind: 'url',
      label: h.url,
      rel: 'discussed',
      c: 3,
      by: 'Hacker News',
      facts: { Title: h.title, Points: h.points, Date: day(h.created_at) },
      url: 'https://news.ycombinator.com/item?id=' + h.objectID,
    })),
    note: [
      here.length > 6
        ? `${a.nbHits > a.hits.length ? `About ${num(a.nbHits)}` : here.length} discussions found, ${a.nbHits > a.hits.length ? 'the 6 that fit best' : '6'} added.`
        : here.length || !a
          ? ''
          : 'No discussion on Hacker News.',
      b && !b.posts.length ? 'No Bluesky posts link to it.' : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
});
/* mailboxes of a role: the same word at another site is somebody else */
const ROLE_BOX =
  /^(abuse|accounts?|accounting|admin|administrator|all|billing|book(ings?|keeping)?|careers?|compliance|contact(-?us)?|customer-?(care|service|support)|data-?protection|dpo|editor|editorial|enquir(y|ies)|events?|everyone|feedback|finance|general|hello|help(desk)?|hi|host(ing|master)?|hr|info|information|inquir(y|ies)|invoices?|it|jobs?|kontakt|legal|mail(box)?|mailer-daemon|marketing|media|membership|news(letter|room)?|no-?reply|do-?not-?reply|notifications?|office|orders?|payments?|postmaster|press|privacy|purchasing|reception|recruit(ing|ment)|reservations?|returns|root|sales|security|services?|shop|staff|store|subscribe|support|sysadmin|team|tech|technical|tickets?|training|unsubscribe|web|webmaster|website|welcome)$/i;
def('todomain', ['url', 'email'], 'Website', 'Split into its parts', 'This page', async (n, t) => {
  if (n.kind === 'url')
    return { items: [{ kind: 'domain', label: new URL(n.label).hostname.replace(/^www\./, ''), rel: 'on site', c: 3 }] };
  const at = n.label.lastIndexOf('@'),
    u = n.label.slice(0, at),
    d = n.label.slice(at + 1),
    free = isFree(d),
    user = u.split('+')[0],
    shared = ROLE_BOX.test(user),
    mx = await t.soft('Google Public DNS', dnsAsk(t, d, 'MX')),
    M = (mx || []).filter(x => x.type === 15).sort((x, y) => parseInt(x.data) - parseInt(y.data)),
    refuses = M.length === 1 && /\s\.$/.test(M[0].data);
  return {
    facts: {
      'Domain can receive mail': !mx
        ? 'Not known'
        : refuses
          ? 'No, it says so itself'
          : M.length
            ? 'Yes'
            : mx.missing
              ? 'No, this domain does not exist'
              : 'It names no mail server',
      'Mail run by': refuses ? '' : M[0]?.data.split(/\s+/)[1]?.replace(/\.$/, ''),
      'Shared mailbox': shared ? `Yes, “${user}” stands for a role and not for a person` : '',
      'Free mail service': free ? 'Yes' : 'Not one this page knows',
    },
    items: [
      !free && { kind: 'domain', label: d, rel: 'at', c: 3 },
      !shared && { kind: 'username', label: user, rel: 'uses name', c: 1 },
    ].filter(Boolean),
  };
});

/* ---- internet addresses ---- */
const single = {
  fits: n => !n.label.includes('/') && !INSIDE.test(ipOf(n.label)),
  why: n =>
    n.label.includes('/')
      ? 'This is a whole block of addresses. Look up one address, or ask who the block belongs to.'
      : 'This address is only used inside private networks, so outside sources know nothing about it.',
};
def(
  'internetdb',
  ['ip'],
  'IP address',
  'Open ports and known security flaws',
  'Shodan InternetDB',
  async (n, t) => {
    const r = await t.or404(t.ask('Shodan InternetDB', 'https://internetdb.shodan.io/' + Q(ipOf(n.label))));
    if (!r) return { note: 'Shodan has seen nothing answering here in its last scans.' };
    return {
      facts: {
        'Open ports': r.ports.map(p => p + (PORTN(p) ? ` (${PORTN(p)})` : '')).join(', '),
        Labels: r.tags.join(', '),
        Software: list(
          r.cpes.map(c =>
            c
              .split(':')
              .slice(2)
              .join(' ')
              .replace(/_/g, ' ')
              .replace(/^(\S+) \1/, '$1'),
          ),
          6,
        ),
      },
      items: [
        ...r.hostnames.slice(0, 8).map(x => ({ kind: 'domain', label: x, rel: 'answers as', c: 2 })),
        ...r.vulns.slice(0, 12).map(x => ({ kind: 'cve', label: x, rel: 'may have', c: 1 })),
      ],
      note: [
        r.vulns.length ? 'Security flaws are guessed from version numbers.' : 'No known security flaws listed.',
        r.vulns.length > 12 ? `${r.vulns.length} are listed, 12 added.` : '',
        r.hostnames.length > 8 ? `It answers to ${r.hostnames.length} names, 8 added.` : '',
      ]
        .filter(Boolean)
        .join(' '),
    };
  },
  single,
);
def(
  'ipwho',
  ['ip'],
  'IP address',
  'Network and rough area',
  'ipwho.is',
  async (n, t) => {
    const r = await t.ask('ipwho.is', 'https://ipwho.is/' + Q(ipOf(n.label)));
    if (!r.success) throw new Error(r.message || 'ipwho.is had no answer for this address');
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
        r.connection?.org && { kind: 'org', label: r.connection.org, rel: 'network run by', c: 2 },
        r.country && { kind: 'country', label: r.country, rel: 'located in', c: 2 },
      ].filter(Boolean),
      note: 'The area is an estimate and can be far off.',
    };
  },
  single,
);
def(
  'iprdap',
  ['ip'],
  'IP address',
  'Who the block belongs to',
  'RDAP registry',
  async (n, t) => {
    const r = await record(t, 'ip', ipOf(n.label));
    if (!r) return { note: 'No registry has a record of this address.' };
    const es = (r.entities || []).flatMap(e => [e, ...(e.entities || [])]).map(vcard),
      o = es.find(e => e.roles.includes('registrant')),
      ab = es.find(e => e.roles.includes('abuse'));
    return {
      facts: { Block: `${r.startAddress} to ${r.endAddress}`, 'Block name': r.name, 'Report abuse to': ab?.email },
      items: [o?.fn && { kind: 'org', label: o.fn, rel: 'block belongs to', c: 3 }].filter(Boolean),
      note: o?.fn ? '' : 'The registry gives no holder, only the block name.',
    };
  },
  { fits: n => !INSIDE.test(ipOf(n.label)), why: single.why },
);
/** The name under which the DNS keeps an address, for "which name does this address have". */
const reverse = ip => {
  if (!ip.includes(':')) return ip.split('.').reverse().join('.') + '.in-addr.arpa';
  const [a, b = ''] = ip.split('::'),
    left = a ? a.split(':') : [],
    right = b ? b.split(':') : [],
    all = ip.includes('::') ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  return [...all.map(x => x.padStart(4, '0')).join('')].reverse().join('.') + '.ip6.arpa';
};
def(
  'ptr',
  ['ip'],
  'IP address',
  'Its own name',
  'Google Public DNS',
  async (n, t) => {
    const a = (await dnsAsk(t, reverse(ipOf(n.label)), 'PTR')).filter(x => x.type === 12);
    return {
      items: a.slice(0, 5).map(x => ({ kind: 'domain', label: x.data, rel: 'named', c: 3 })),
      note: a.length ? (a.length > 5 ? `It has ${a.length} names, 5 added.` : '') : 'No name set.',
    };
  },
  single,
);
def(
  'tor',
  ['ip'],
  'IP address',
  'Tor relay?',
  'Tor Metrics',
  async (n, t) => {
    const ip = ipOf(n.label),
      r = (
        await t.ask(
          'Tor Metrics',
          'https://onionoo.torproject.org/details?limit=200&fields=nickname,or_addresses,exit_addresses,flags,first_seen,last_seen,running&search=' +
            Q(ip),
        )
      ).relays,
      // the search also gives addresses that only begin the same way
      own = r.filter(x =>
        [...(x.or_addresses || []).map(a => a.replace(/:\d+$/, '')), ...(x.exit_addresses || [])].some(a => ipOf(a) === ip),
      );
    return own.length
      ? {
          facts: {
            'Tor relay': list(own.map(x => x.nickname)),
            'Exit relay': own.some(x => x.flags.includes('Exit')) ? 'Yes' : 'No',
            'Running now': own.some(x => x.running) ? 'Yes' : `No, last seen ${day(own[0].last_seen)}`,
            Since: day(own.map(x => x.first_seen).sort()[0]),
          },
        }
      : { note: 'Not a Tor relay in the last week.' };
  },
  single,
);
def(
  'c2',
  ['ip'],
  'Threats',
  'Listed as a botnet server?',
  'abuse.ch Feodo Tracker',
  async (n, t) => {
    const s = await t.copy('c2'),
      r = s.data.filter(x => ipOf(x[0]) === ipOf(n.label));
    return {
      items: r.map(x => ({
        kind: 'malware',
        label: x[5],
        rel: 'controlled',
        c: 3,
        about: { Port: x[1], Status: serverState(x[2], x[7]), 'First seen': day(x[6]), 'Last online': day(x[7]) },
      })),
      note: r.length
        ? ''
        : `Not on the list copied ${day(s.updated)}. That list is short (${plural(s.data.length, 'server')}): it covers a few botnets only.`,
    };
  },
  single,
);
def(
  'shodan',
  ['ip'],
  'IP address',
  'Full Shodan record (your key)',
  'Shodan',
  async (n, t) => {
    const k = secret.get('shodan');
    if (!k) return { note: 'Add a Shodan key in Settings to use this.' };
    // ttl 0: answers are remembered under their address, and this address holds the key
    const r = await t.or404(t.ask('Shodan', `https://api.shodan.io/shodan/host/${Q(ipOf(n.label))}?key=${Q(k)}`, { ttl: 0 }));
    if (!r) return { note: 'Shodan has no record of this address.' };
    return {
      facts: {
        System: r.os,
        'Last scan': day(r.last_update),
        Services: list(
          r.data.map(d => `${d.port} ${d.product || ''}`.trim()),
          20,
        ),
      },
      items: (r.domains || []).slice(0, 8).map(x => ({ kind: 'domain', label: x, rel: 'answers as', c: 2 })),
      note: (r.domains || []).length > 8 ? `It answers to ${r.domains.length} names, 8 added.` : '',
    };
  },
  single,
);
def('asn', ['asn'], 'IP address', 'Owner, size and neighbours', 'RIPEstat', async (n, t) => {
  const ask = x => t.ask('RIPEstat', `https://stat.ripe.net/data/${x}/data.json?resource=${Q(n.label)}`),
    [a, p, b] = await Promise.all([
      ask('as-overview'),
      t.soft('RIPEstat (address blocks)', ask('announced-prefixes')),
      t.soft('RIPEstat (neighbours)', ask('asn-neighbours')),
    ]),
    holder = a.data?.holder || '',
    // "GOOGLE - Google LLC" or just "GOOGLE"
    owner = holder.replace(/^\S+ - /, ''),
    // "left" means: seen next to this network, on the way towards the rest of the internet. "right": reached behind it
    nb = (b?.data.neighbours || []).sort((x, y) => y.power - x.power),
    near = [...nb.filter(x => x.type === 'left').slice(0, 6), ...nb.filter(x => x.type === 'right').slice(0, 6)],
    who = near.length
      ? (
          await t.soft(
            'RIPEstat (names of networks)',
            t.ask('RIPEstat', 'https://stat.ripe.net/data/as-names/data.json?resource=' + near.map(x => 'AS' + x.asn).join()),
          )
        )?.data.names || {}
      : {},
    counts = b?.data.neighbour_counts;
  return {
    facts: {
      Name: holder,
      'In use': a.data?.announced === false ? 'No, it announces no addresses' : '',
      'Address blocks': p && num(p.data.prefixes.length),
      'Direct neighbours': b && num(counts?.unique ?? nb.length),
    },
    items: [
      owner && { kind: 'org', label: owner, rel: 'run by', c: 3 },
      ...near.map(x => ({
        kind: 'asn',
        label: 'AS' + x.asn,
        rel: x.type === 'left' ? 'probably reached through' : 'probably leads to',
        c: 2,
        facts: { Name: who[x.asn] },
      })),
    ].filter(Boolean),
    note: [
      holder ? '' : 'No holder is named for this number.',
      near.length
        ? `Neighbours are networks seen next to this one on routes across the internet, the most seen first${nb.length > near.length ? `: ${near.length} of ${num(nb.length)} are added` : ''}. A network that it is reached through is often its supplier, but the two may only exchange traffic.`
        : '',
      counts?.uncertain ? `For ${num(counts.uncertain)} more the side could not be told.` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
});

/* ---- accounts ---- */
def('sweep', ['username'], 'Accounts', 'Look for the same username', `${SITES.length} sites`, (n, t) => sweep(n.label, t));
const ghName = n => (n.kind === 'account' ? n.label.match(/^GitHub: ([\w-]+)$/i)?.[1] : n.label);
def(
  'ghub',
  ['account', 'username'],
  'Accounts',
  'GitHub projects and groups',
  'GitHub',
  async (n, t) => {
    const u = ghName(n),
      r = await t.or404(t.ask('GitHub', `https://api.github.com/users/${Q(u)}/repos?per_page=100&sort=updated`));
    if (!r) return { note: 'GitHub has no account with this name.' };
    const o = await t.soft('GitHub (groups)', t.ask('GitHub', `https://api.github.com/users/${Q(u)}/orgs`), []),
      l = [...new Set(r.map(x => x.language).filter(Boolean))],
      own = r.filter(x => !x.fork),
      // the name alone does not say that the person with this username is the one on GitHub
      c = n.kind === 'account' ? 3 : 1,
      on = n.kind === 'account' ? undefined : { kind: 'account', label: 'GitHub: ' + u, rel: 'same username on' };
    return {
      items: [
        ...o.map(x => ({ kind: 'org', label: x.login, rel: 'member of', c: 3, on, url: 'https://github.com/' + Q(x.login) })),
        ...own
          .sort((a, b) => b.stargazers_count - a.stargazers_count)
          .slice(0, 6)
          .map(x => ({
            kind: 'url',
            label: x.html_url,
            rel: 'made',
            c: 3,
            on,
            facts: { About: x.description, Stars: x.stargazers_count, Updated: day(x.pushed_at), Language: x.language },
          })),
        !o.length && !own.length && on && { kind: 'account', label: on.label, rel: on.rel, c },
      ].filter(Boolean),
      facts: n.kind === 'account' ? { Languages: list(l, 6) } : {},
      note: [
        `${own.length || 'No'} own projects among the ${r.length === 100 ? 'newest 100' : r.length}${own.length > 6 ? ', the 6 with most stars added' : ''}.`,
        on ? 'The account may belong to somebody else with the same name.' : '',
      ]
        .filter(Boolean)
        .join(' '),
    };
  },
  { fits: n => /^[a-z\d](?:-?[a-z\d]){0,38}$/i.test(ghName(n) || ''), why: () => 'This lookup is for GitHub accounts.' },
);

/* ---- people and companies ---- */
def('wdperson', ['person'], 'Public record', 'Public figure profile', 'Wikidata', (n, t) => wikidata(n, true, t));
def('openalex', ['person'], 'Public record', 'Research papers and employers', 'OpenAlex', openalex);
def('littlesis', ['person', 'org'], 'Company', 'Board members and other positions', 'LittleSis', littlesis);
def('wdorg', ['org'], 'Company', 'Owners, leaders, head office, website', 'Wikidata', (n, t) => wikidata(n, false, t));
def('gleif', ['org'], 'Company', 'Legal entity and parent company', 'GLEIF', gleif);
def('registers', ['org'], 'Company', `Company registers (${REGISTERS.registers})`, 'Registers in Europe', registers);
def('states', ['org'], 'Company', `US state registers (${REGISTERS.states})`, 'US state registers', states);
def('overseas', ['org'], 'Company', `Company registers (${REGISTERS.overseas})`, `Registers of ${REGISTERS.overseas}`, overseas);
def(
  'records',
  ['org'],
  'Checks',
  'US banks, recalls and environment, UK court rulings',
  'FDIC, openFDA, EPA, Find Case Law',
  records,
);
def('sec', ['org'], 'Company', 'US stock market filings', 'SEC EDGAR', sec);
def('spend', ['org'], 'Company', 'US government contracts', 'USAspending', spend);
def(
  'lists',
  ['person', 'org', 'vessel', 'aircraft', 'crypto', 'email', 'domain', 'phone'],
  'Checks',
  'Sanctions lists of the US, UN, UK and EU',
  'OFAC, UN, UK Foreign Office, European Commission',
  n => watchlists(n.label, n),
  {
    fits: n => !(n.kind === 'crypto' && isName(n)),
    why: () => 'The lists hold addresses, not names. Look up the address behind the name first.',
  },
);
def('icij', ['person', 'org'], 'Checks', 'Offshore Leaks database', 'ICIJ', (n, t) => icij(n.label, t));

/* ---- copies kept on this site ---- */
/* The newest claims are kept with their names, all since 2013 only as an index that knows a name when it is asked for it. The
   source's own list has 25 MB, so a page reads that only when somebody wants to see the names. */
const CLAIMS = 'https://data.ransomware.live/victims.json',
  LIKE = 8; // names that are only similar
let whole; // { at, rows }: the source's own list, once it has been read
async function allClaims(t) {
  if (whole && Date.now() - whole.at < 36e5) return whole.rows;
  const l = await t.ask('ransomware.live', CLAIMS, { ttl: 0, timeout: 180000 });
  whole = {
    at: Date.now(),
    rows: l.map(x => [
      x.post_title || '',
      x.group_name || '',
      x.country || '',
      x.activity || '',
      x.published || x.discovered || '',
      x.website || '',
    ]),
  };
  return whole.rows;
}
def('ransom', ['org', 'domain'], 'Threats', 'Named by a ransomware gang?', 'ransomware.live', async (n, t) => {
  const { site, name, said } = claimKeys(n.kind, n.label),
    how = claimFits(n.kind, n.label),
    has = name.length > 3 && [n.label, name, said].filter(Boolean).map(mentions),
    fits = x => {
      const h = how(x[0], x[5]);
      return h === 'same' ? 2 : h || (has && has.some(f => f(x[0]))) ? 1 : 0;
    },
    named = l =>
      l
        .map(x => [x, fits(x)])
        .filter(x => x[1])
        .map(([x, c]) => ({
          kind: 'event',
          label: `${x[0]}: claimed by ${x[1]}, ${day(x[4])}`,
          rel: c > 1 ? 'claimed victim' : 'similar name claimed',
          c,
          facts: { Date: day(x[4]), Victim: x[0], Gang: x[1], Country: regionName(x[2]), Website: x[5] },
          url: 'https://www.ransomware.live/search?q=' + Q(x[0]),
        })),
    end = l => {
      const like = l.filter(i => i.c < 2);
      return {
        items: [...l.filter(i => i.c > 1), ...like.slice(0, LIKE)],
        more: like.length > LIKE ? ` ${like.length} names are only similar, and the ${LIKE} newest of them are shown.` : '',
      };
    };
  if (t.itself) {
    const rows = await allClaims(t),
      { items, more } = end(named(rows));
    return {
      items,
      note: items.length
        ? `Read from the whole list of ${num(rows.length)} claims. They are the gangs’ own words.${more}`
        : `Not among the ${num(rows.length)} claims that ransomware.live has collected since 2013.`,
    };
  }
  const [recent, index] = await Promise.all([
    t.soft('Copy of the newest claims', t.copy('ransomware')),
    t.soft('Index of all claims', t.copy('claims')),
  ]);
  if (!recent && !index) throw new Error('This site’s copies of the claims could not be read');
  const now = named(recent?.data || []),
    // the hourly copy has the names of the newest ones, which are in the daily index as well
    seen = (recent?.data || []).filter(fits).map(x => [x[1], Date.parse(x[4])]),
    old = (index ? findClaims(index.data, n.kind, n.label) : [])
      .filter(x => !seen.some(([gang, at]) => gang === x.gang && Math.abs(at - Date.parse(x.day)) < 2 * 864e5))
      .map(x => {
        const who = {
          same: n.label,
          site: `A website called “${said || name}”`,
          name: `A company called “${said}”`,
          start: `A name that begins with “${said || n.label}”`,
        }[x.how];
        return {
          kind: 'event',
          label: `${who}: claimed by ${x.gang}, ${day(x.day)}`,
          rel: x.how === 'same' ? 'claimed victim' : 'similar name claimed',
          c: x.how === 'same' ? 2 : 1,
          facts: { Date: day(x.day), Gang: x.gang, Country: regionName(x.land) },
          url: 'https://www.ransomware.live/search?q=' + Q(site || name),
        };
      }),
    l = end([...new Map([...now, ...old].map(i => [i.label, i])).values()]),
    from = recent?.data.map(x => x[4]).sort()[0];
  return {
    items: l.items,
    note: l.items.length
      ? `This is what the gangs say, which nobody has checked. The dates are those of the claims.${l.more}`
      : index
        ? `Not among the ${num(index.data.total)} claims since ${index.data.from.slice(0, 4)}. A gang may have written the name in another way.`
        : `Not among the ${recent.data.length} newest claims, which go back to ${day(from)}. Older ones could not be checked.`,
    deeper: l.items.length || !index ? 'Read the whole list at the source, with the names (25 MB)' : '',
  };
});
/** Which US town or state a place item means: { city, st } or { why } when it cannot be told. */
async function usPlace(n) {
  const parts = n.label.split(',').map(x => x.trim()),
    codeOf = x => (STATES[x.toUpperCase()] ? x.toUpperCase() : Object.keys(STATES).find(k => norm(STATES[k]) === norm(x))),
    rest = parts.slice(1).filter(x => !/^\d/.test(x)),
    st = rest.map(x => codeOf(x.replace(/\s+\d{5}(-\d{4})?$/, ''))).find(Boolean),
    abroad = rest.map(countryOf).find(c => c && c !== countryOf('US') && c !== countryOf('usa'));
  if (st) return { city: norm(parts[0]), st };
  if (parts.length === 1 && codeOf(parts[0]) && !n.lat) return { st: codeOf(parts[0]) };
  if (abroad && norm(abroad) !== 'georgia') return { why: `It covers the United States only, and this place is in ${abroad}.` };
  if (n.lat != null) {
    await borders(); // countryAt reads them
    const c = countryAt(n.lat, n.lon);
    if (c && c.a2 !== 'US') return { why: `It covers the United States only, and this place is in ${commonName(c, n.lon)}.` };
    return { city: norm(parts[0]), at: [n.lat, n.lon] };
  }
  return { city: norm(parts[0]), open: true };
}
def(
  'atlas',
  ['org', 'place'],
  'Public record',
  'Police surveillance technology (US)',
  'EFF Atlas of Surveillance',
  async (n, t) => {
    const { data } = await t.copy('atlas'),
      groups = rows => {
        const m = new Map();
        for (const x of rows) {
          const k = `${x[1]} (${x[3]})`;
          (m.get(k) || m.set(k, []).get(k)).push(x);
        }
        return [...m];
      },
      tech = rows => list([...new Set(rows.map(x => data.tech[x[0]].toLowerCase()))], 8),
      known = rows => ({
        'What is known': rows
          .map(x => x[7])
          .filter(Boolean)
          .slice(0, 4)
          .join(' '),
      });
    if (n.kind === 'place') {
      const p = await usPlace(n);
      if (p.why) return { note: p.why };
      let rows = data.rows.filter(
        x =>
          (!p.city || norm(x[2]) === p.city) &&
          (!p.st || x[3] === p.st) &&
          (!p.at || (x[4] != null && km(...p.at, x[4], x[5]) < 40)),
      );
      const states = [...new Set(rows.map(x => x[3]))];
      if (p.open && states.length > 1)
        return {
          note: `Towns called ${n.label} are in ${list(
            states.map(s => STATES[s] || s),
            8,
          )}. Add the state to the name, such as “${n.label}, ${states[0]}”, and try again.`,
        };
      const g = groups(rows);
      return {
        facts: rows.length ? { 'Records in the Atlas of Surveillance': num(rows.length) } : {},
        items: g.slice(0, 20).map(([label, r]) => ({
          kind: 'org',
          label,
          rel: 'has police agency',
          c: p.open ? 1 : 3,
          facts: { Uses: tech(r), ...known(r) },
          url: r[0][8],
        })),
        note: rows.length
          ? [
              g.length > 20 ? `${g.length} agencies, 20 added.` : '',
              p.open ? `Counts the town in ${STATES[states[0]] || states[0]}. Add the state if you meant another place.` : '',
            ]
              .filter(Boolean)
              .join(' ')
          : 'No records for this place. The list covers the United States only.',
      };
    }
    const has = mentions(n.label),
      q = bare(n.label),
      sold = data.rows.filter(x => bare(data.vendor[x[6]] || '') === q || has(data.vendor[x[6]] || '')),
      // an agency may be written with its state, as this lookup itself names them
      st = /\(([A-Z]{2})\)$/.exec(n.label)?.[1],
      self = norm(n.label.replace(/\s*\([A-Z]{2}\)$/, '')),
      own = groups(data.rows.filter(x => norm(x[1]) === self && (!st || x[3] === st)));
    return {
      facts:
        own.length === 1
          ? { 'Surveillance technology': tech(own[0][1]), ...known(own[0][1]) }
          : sold.length
            ? { 'Sales in the Atlas of Surveillance': num(sold.length) }
            : {},
      items: [
        ...(own.length > 1
          ? own.slice(0, 10).map(([label, r]) => ({
              kind: 'org',
              label,
              rel: 'may be',
              c: 1,
              facts: { Uses: tech(r), ...known(r) },
              url: r[0][8],
            }))
          : []),
        ...groups(sold)
          .slice(0, 20)
          .map(([label, r]) => ({ kind: 'org', label, rel: `sold ${tech(r)} to`, c: 2, facts: known(r), url: r[0][8] })),
      ],
      note:
        own.length || sold.length
          ? [
              own.length > 1 ? `${own.length} agencies have this name, in different states.` : '',
              sold.length > 20 ? `${groups(sold).length} buyers, 20 added.` : '',
            ]
              .filter(Boolean)
              .join(' ')
          : 'No agency or seller with this name. The list covers the United States only.',
    };
  },
);
def('frreg', ['org', 'topic', 'person'], 'Public record', 'US government notices', 'Federal Register', async (n, t) => {
  const r = await t.ask(
    'Federal Register',
    'https://www.federalregister.gov/api/v1/documents.json?per_page=8&order=newest&conditions[term]=' +
      Q('"' + n.label.replace(/"/g, ' ') + '"'),
  );
  return {
    facts: { 'Federal Register documents': num(r.count) },
    items: (r.results || []).map(x => ({
      kind: 'document',
      label: short(x.title, 160),
      rel: 'named in',
      c: textual(n),
      facts: { Date: day(x.publication_date), Type: x.type },
      url: x.html_url,
    })),
    note: r.count
      ? r.count > 8
        ? `${num(r.count)} notices have these words, the 8 newest are added.`
        : ''
      : 'No notice has these words.',
  };
});

/* ---- news, posts and web pages ---- */
def(
  'news',
  ['person', 'org', 'topic', 'country', 'place', 'malware', 'vessel'],
  'News and posts',
  'In the news',
  'News feeds, GDELT',
  async (n, t) => {
    const r = await newsAbout(n.label, t);
    t.failed.push(...r.failed);
    return {
      items: r.slice(0, 10).map(x => ({
        kind: 'url',
        label: x.url,
        rel: 'named in the news',
        c: textual(n),
        by: x.src,
        facts: { Title: x.t, Paper: x.src, Date: day(x.at) },
        url: x.url,
      })),
      note: [
        r.length > 10 ? `${r.length} articles found, the 10 newest added.` : r.length ? '' : 'No recent article has these words.',
        hasRelay()
          ? ''
          : `Only the headlines collected by this site were searched${r.updated ? ` (${when(r.updated)})` : ''}. A relay (Settings) opens a three-month news search.`,
      ]
        .filter(Boolean)
        .join(' '),
    };
  },
);
def(
  'posts',
  ['topic', 'org', 'malware', 'cve', 'domain'],
  'News and posts',
  'Newest public posts',
  'Bluesky, Mastodon, Hacker News, Lemmy',
  async (n, t) => {
    const r = await posts(n.label, { ...t, part: undefined }),
      has = mentions(n.label);
    t.failed.push(...r.failed);
    return {
      items: r.slice(0, 12).map(x => ({
        kind: 'url',
        label: x.url,
        rel: 'mentioned on ' + x.site,
        c: has(x.text) ? textual(n) : 1,
        by: x.site,
        facts: { Text: short(x.text, 300), Author: x.who, Date: when(x.at) },
        url: x.url,
      })),
      note: r.length
        ? `${r.older ? 'More than ' : ''}${plural(r.length, 'post')} found${r.length > 12 ? ', the 12 newest added' : ''}. The tab Social media shows them all.`
        : 'No posts on the sites that answered.',
    };
  },
);
def(
  'web',
  ['person', 'org', 'topic', 'username', 'email', 'phone', 'domain', 'vessel', 'malware', 'place', 'crypto'],
  'News and posts',
  'Web pages (small independent search engine)',
  'Mwmbl',
  async (n, t) => {
    const r = await webSearch(n.label, t),
      l = r.filter(x => x.named);
    return {
      items: l.slice(0, 10).map(x => ({
        kind: 'url',
        label: x.url,
        rel: 'named on',
        c: textual(n),
        facts: { Title: x.title, Text: x.text },
        url: x.url,
      })),
      note: `${l.length ? '' : 'No page with these words. '}This index is small: it knows far fewer pages than Google or Bing, which do not let other pages read their answers. Use the links under “Search on other sites” for those.`,
    };
  },
);
def(
  'wiki',
  ['person', 'org', 'topic', 'place', 'country', 'vessel', 'malware'],
  'Public record',
  'Wikipedia article',
  'Wikipedia',
  async (n, t) => {
    const api =
        'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=extracts|info|coordinates|pageprops&coprop=dim&ppprop=disambiguation&exintro=1&explaintext=1&exsentences=3&exlimit=max&inprop=url&',
      ask = async x => Object.values((await t.ask('Wikipedia', api + x)).query?.pages || {}),
      card = (p, c, rel) => ({
        kind: 'url',
        label: p.fullurl,
        rel,
        c,
        facts: { Title: p.title, 'In short': p.extract },
        url: p.fullurl,
      }),
      many = p => p.pageprops?.disambiguation != null,
      // the first letter counts as a capital there; the others must be typed the way the article is named
      [own] = /[#<>[\]|{}]/.test(n.label) ? [] : await ask('titles=' + Q(n.label));
    if (own?.pageid && !many(own))
      return {
        // a person may only share the name of somebody with an article, so nothing is written on the item itself
        facts: n.kind === 'person' ? {} : { 'Wikipedia article': own.title, 'In short': own.extract },
        items: [card(own, n.kind === 'person' ? 1 : 2, n.kind === 'person' ? 'same name as' : 'described in')],
        at: n.kind === 'place' && own.coordinates ? [own.coordinates[0].lat, own.coordinates[0].lon] : null,
        zoomTo: across(own.coordinates?.[0].dim),
        note:
          norm(own.title) === norm(n.label)
            ? 'Matched by name. Check that it is the right one.'
            : `Wikipedia sends this name to its article “${own.title}”.`,
      };
    const l = (await ask('generator=search&gsrlimit=5&gsrsearch=' + Q(n.label)))
      .filter(p => !many(p))
      .sort((a, b) => a.index - b.index);
    return {
      items: l.slice(0, 4).map(p => card(p, 1, 'may be described in')),
      note: l.length
        ? `${own?.pageid ? 'Several articles share this name' : 'No article has exactly this name'}. The closest are added as possible matches.`
        : 'No article found.',
    };
  },
);

/* ---- places ---- */
/** How near one has to come to see something that is so many metres across, as zoomTo in js/map/layers.js. Nothing when that is not said. */
const across = m => (+m > 0 ? Math.max(0, Math.min(STREET, Math.log2(4e7 / m))) : undefined);
/** Finds a place and says when the map search itself did not answer, which onePlace keeps to itself. */
async function locate(n, t) {
  const from = Date.now(),
    p = await onePlace(n.label),
    down = ['Photon (OpenStreetMap search)', 'Nominatim (OpenStreetMap search)']
      .map(s => health.get(s))
      .filter(x => x?.at >= from && x.ok === false);
  t.signal?.throwIfAborted();
  if (down.length > 1) t.fail('OpenStreetMap place search', new Error(down[1].error || 'No answer'));
  if (!p && down.length > 1) throw new Error('The place search did not answer, so this place could not be looked for.');
  return p;
}
const spot = p => ({
  kind: 'place',
  label: [p.name, p.sub].filter(Boolean).join(', '),
  rel: 'may be',
  c: 1,
  at: [p.lat, p.lon],
  zoomTo: nearTo(p),
  facts: { People: p.pop && num(p.pop) },
});
def('where', ['place'], 'Place', 'Find it on the map', 'OpenStreetMap', async (n, t) => {
  const p = await locate(n, t);
  if (!p) return { note: notAName(n.label) || 'No place with this name was found.' };
  if (p.unsure)
    return {
      items: [p, ...p.others].map(spot),
      note: 'Several places fit. Join the right one to this item (select both, then Merge), or add the country or state to the name.',
    };
  return {
    at: [p.lat, p.lon],
    zoomTo: nearTo(p),
    facts: { 'Found as': [p.name, p.sub].filter(Boolean).join(', '), People: p.pop && num(p.pop) },
  };
});
def(
  'around',
  ['place'],
  'Place',
  'What is around it: cameras, crimes, hazards, airports and more',
  'The layers of the map and the Crime section',
  async (n, t) => {
    let { lat, lon, zoomTo } = n;
    if (lat == null) {
      const p = await locate(n, t);
      if (!p) return { note: notAName(n.label) || 'No place with this name was found.' };
      if (p.country) return { note: 'This is a whole country. Choose a town or an address in it.' };
      if (p.unsure)
        return { items: [p, ...p.others].map(spot), note: 'Several places fit. Choose one first: join it to this item.' };
      ({ lat, lon } = p);
      zoomTo = nearTo(p);
    }
    const { look, found } = await import('./around.js'),
      rows = await look({ name: n.label, lat, lon }, { signal: t.signal }),
      bad = rows.filter(r => r.err);
    for (const r of bad) t.fail(r.name, new Error(r.err));
    if (bad.length === rows.length) throw new Error('None of the lists could be read.');
    return {
      at: [lat, lon],
      zoomTo,
      ...(await found(rows)),
      note: `${rows.filter(r => r.n).length} of ${rows.length} lists know something near by. The tab “Around a place” shows each with its distance and newest entry. Many lists are kept by volunteers or cover only some countries, so none listed does not mean there are none.`,
    };
  },
);
/* Country codes of phone numbers. Numbers starting with 1 and 7 are shared and told apart by the next digits. */
const CALLING =
  '20 EG 211 SS 212 MA 213 DZ 216 TN 218 LY 220 GM 221 SN 222 MR 223 ML 224 GN 225 CI 226 BF 227 NE 228 TG 229 BJ 230 MU 231 LR 232 SL 233 GH 234 NG 235 TD 236 CF 237 CM 238 CV 239 ST 240 GQ 241 GA 242 CG 243 CD 244 AO 245 GW 246 IO 247 AC 248 SC 249 SD 250 RW 251 ET 252 SO 253 DJ 254 KE 255 TZ 256 UG 257 BI 258 MZ 260 ZM 261 MG 262 RE 263 ZW 264 NA 265 MW 266 LS 267 BW 268 SZ 269 KM 27 ZA 290 SH 291 ER 297 AW 298 FO 299 GL 30 GR 31 NL 32 BE 33 FR 34 ES 350 GI 351 PT 352 LU 353 IE 354 IS 355 AL 356 MT 357 CY 358 FI 359 BG 36 HU 370 LT 371 LV 372 EE 373 MD 374 AM 375 BY 376 AD 377 MC 378 SM 380 UA 381 RS 382 ME 383 XK 385 HR 386 SI 387 BA 389 MK 39 IT 40 RO 41 CH 420 CZ 421 SK 423 LI 43 AT 44 GB 45 DK 46 SE 47 NO 48 PL 49 DE 500 FK 501 BZ 502 GT 503 SV 504 HN 505 NI 506 CR 507 PA 508 PM 509 HT 51 PE 52 MX 53 CU 54 AR 55 BR 56 CL 57 CO 58 VE 590 GP 591 BO 592 GY 593 EC 594 GF 595 PY 596 MQ 597 SR 598 UY 599 CW 60 MY 61 AU 62 ID 63 PH 64 NZ 65 SG 66 TH 670 TL 672 NF 673 BN 674 NR 675 PG 676 TO 677 SB 678 VU 679 FJ 680 PW 681 WF 682 CK 683 NU 685 WS 686 KI 687 NC 688 TV 689 PF 690 TK 691 FM 692 MH 81 JP 82 KR 84 VN 850 KP 852 HK 853 MO 855 KH 856 LA 86 CN 880 BD 886 TW 90 TR 91 IN 92 PK 93 AF 94 LK 95 MM 960 MV 961 LB 962 JO 963 SY 964 IQ 965 KW 966 SA 967 YE 968 OM 970 PS 971 AE 972 IL 973 BH 974 QA 975 BT 976 MN 977 NP 98 IR 992 TJ 993 TM 994 AZ 995 GE 996 KG 998 UZ 441534 JE 441481 GG 441624 IM 3906698 VA 35818 AX 4779 SJ'.split(
    ' ',
  );
const CODE = new Map(CALLING.flatMap((x, i) => (i % 2 ? [] : [[x, CALLING[i + 1]]])));
const SHARED1 = {
  CA: '204 226 236 249 250 257 263 289 306 343 354 365 367 368 382 387 403 416 418 428 431 437 438 450 468 474 506 514 519 548 579 581 584 587 604 613 639 647 672 683 705 709 742 753 778 780 782 807 819 825 867 873 879 902 905 942',
  BS: '242',
  BB: '246',
  AI: '264',
  AG: '268',
  VG: '284',
  VI: '340',
  KY: '345',
  BM: '441',
  GD: '473',
  TC: '649',
  JM: '658 876',
  MS: '664',
  MP: '670',
  GU: '671',
  AS: '684',
  SX: '721',
  LC: '758',
  DM: '767',
  VC: '784',
  PR: '787 939',
  DO: '809 829 849',
  TT: '868',
  KN: '869',
};
const NOLAND = {
  800: 'an international free number',
  870: 'a ship or aircraft satellite phone',
  881: 'a satellite phone',
  882: 'an international network',
  883: 'an international network',
};
/** Country of a phone number: { cc } or { why }. */
export function phoneCountry(label) {
  let d = label.replace(/\D/g, '');
  const plus = /^\s*\+|^\s*00/.test(label);
  d = d.replace(/^00/, '');
  let guess = '';
  if (!plus) {
    if (/^1?[2-9]\d\d[2-9]\d{6}$/.test(d)) {
      if (d.length === 10) d = '1' + d;
      guess = 'Read as an American number, because it has no country code. ';
    } else if (/^0/.test(d) || d.length < 9)
      return { why: 'This number has no country code. Write it with + and the country, such as +44 20 7946 0000.' };
    else guess = 'Read as starting with a country code, although it has no plus sign. ';
  }
  if (NOLAND[d.slice(0, 3)]) return { why: `This is ${NOLAND[d.slice(0, 3)]}. It belongs to no country.` };
  if (d[0] === '1') {
    if (d.length !== 11) return { why: 'A number starting with +1 has ten more digits. This one does not.' };
    const area = d.slice(1, 4);
    if (/^(800|833|844|855|866|877|888|900)$/.test(area))
      return { why: 'A free or paid service number shared by the US, Canada and neighbours.' };
    return { cc: Object.keys(SHARED1).find(k => SHARED1[k].split(' ').includes(area)) || 'US', guess };
  }
  if (d[0] === '7') return { cc: /^7[67]/.test(d) ? 'KZ' : 'RU', guess };
  for (const k of [7, 6, 5, 4, 3, 2]) if (CODE.has(d.slice(0, k))) return { cc: CODE.get(d.slice(0, k)), guess };
  return { why: 'No country uses this code.' };
}
def('phone', ['phone'], 'Phone', 'Country of the number', 'Built in', async n => {
  const { cc, why, guess } = phoneCountry(n.label);
  return cc
    ? {
        items: [{ kind: 'country', label: regionName(cc), rel: 'number issued in', c: guess ? 1 : 3 }],
        note:
          guess +
          'The caller can be anywhere, and numbers can be faked. Finding the owner of a private number is not part of this tool.',
      }
    : { note: why };
});
def('state', ['country'], 'Public record', 'Censorship and network size', 'OONI, World Bank', async (n, t) => {
  const label = countryOf(n.label) || n.label,
    code = [...CODE.values(), 'US', 'CA', 'RU', 'KZ', ...Object.keys(SHARED1)].find(c => norm(regionName(c)) === norm(label));
  if (!code) return { note: `“${n.label}” is not a country name this page knows.` };
  const [s, w] = await Promise.all([
      t.soft('OONI (this site’s copy)', t.copy('ooni')),
      t.soft(
        'World Bank',
        t.ask(
          'World Bank',
          `https://api.worldbank.org/v2/country/${code}/indicator/IT.NET.USER.ZS;IT.NET.SECR?source=2&format=json&mrnev=1`,
        ),
      ),
    ]),
    of = id => w?.[1]?.find(x => x.indicator?.id === id && x.value != null),
    users = of('IT.NET.USER.ZS'),
    servers = of('IT.NET.SECR'),
    r = (s?.data || []).filter(x => x.cc.includes(code));
  if (!s && !w) throw new Error('Neither OONI’s list nor the World Bank answered.');
  return {
    facts: {
      'People online': users && `${users.value.toFixed(0)}% of the population (${users.date})`,
      'Secure web servers': servers && `${num(Math.round(servers.value))} (${servers.date})`,
      'Censorship incidents (OONI)': s && num(r.length),
    },
    from: { 'People online': 'World Bank', 'Secure web servers': 'World Bank', 'Censorship incidents (OONI)': 'OONI' },
    items: r.slice(0, 6).map(x => ({
      kind: 'event',
      label: x.t,
      rel: 'blocked or limited',
      c: 3,
      by: 'OONI',
      facts: { Date: day(x.s), Ended: day(x.e), 'In short': x.d },
      url: 'https://explorer.ooni.org/findings/' + Q(x.slug || x.id),
    })),
    note: [
      !s
        ? ''
        : r.length
          ? r.length > 6
            ? `${r.length} incidents, the 6 newest added.`
            : ''
          : `OONI has written up no incident here (its ${s.data.length} newest reports were searched).`,
      w && !users && !servers ? 'The World Bank has no internet figures for it.' : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
});

/* ---- weaknesses, money, transport ---- */
const KEV = 'CISA known exploited list';
def('cve', ['cve'], 'Threats', 'What it is, and is it being used?', 'MITRE, FIRST, CISA', async (n, t) => {
  const id = n.label.toUpperCase(),
    [a, e, k] = await Promise.all([
      t.or404(t.ask('CVE list (MITRE)', 'https://cveawg.mitre.org/api/cve/' + Q(id))),
      t.soft('EPSS (FIRST)', t.ask('EPSS (FIRST)', 'https://api.first.org/data/v1/epss?cve=' + Q(id))),
      t.soft(KEV, t.ask(KEV, 'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json')),
    ]),
    x = k?.vulnerabilities.find(v => v.cveID === id),
    used = !k ? 'Not known: the CISA list did not answer' : x ? `Yes, listed ${day(x.dateAdded)}` : 'Not on the CISA list',
    // an estimate is never certain, and never nothing
    p = e?.data?.[0] ? e.data[0].epss * 100 : NaN,
    odds = isNaN(p) ? '' : p >= 99.9 ? 'over 99.9%' : p < 0.1 ? 'under 0.1%' : p.toFixed(1) + '%';
  if (!a)
    return {
      facts: x ? { 'Used in real attacks': used } : {},
      from: { 'Used in real attacks': KEV },
      note: 'No security flaw with this number has been published. The number may be reserved, or have a typing slip.',
    };
  const c = a.containers.cna,
    dead = a.cveMetadata?.state === 'REJECTED',
    // other bodies, such as CISA, add a score when the maker gave none
    s = [c, ...(a.containers.adp || [])]
      .flatMap(q => q.metrics || [])
      .map(m => m.cvssV4_0 || m.cvssV3_1 || m.cvssV3_0)
      .find(Boolean),
    hit = affected(c.affected),
    makers = [...hit.makers.values()],
    versions = p => [p.name, versionsOf(p)].filter(Boolean).join(': ');
  return {
    facts: {
      Title: c.title,
      State: dead ? 'Withdrawn: this number should not be used' : '',
      Severity: s && `${s.baseScore} (${s.baseSeverity?.toLowerCase()})`,
      'Chance of attack, 30 days': odds || (e ? 'No estimate' : 'Not known: FIRST did not answer'),
      'Used in real attacks': used,
      Affected: hit.products.length
        ? hit.products.slice(0, 6).map(versions).join('; ') +
          (hit.products.length > 6 ? `; and ${plural(hit.products.length - 6, 'more product')}` : '')
        : '',
      'Not affected': list(hit.safe, 8),
      'In short': short((c.descriptions?.find(q => /^en/.test(q.lang)) || c.descriptions?.[0])?.value, 400),
    },
    by: 'CVE list (MITRE)',
    from: { 'Chance of attack, 30 days': 'EPSS (FIRST)', 'Used in real attacks': KEV },
    items: makers.slice(0, 6).map(m => ({
      kind: 'org',
      label: m.name,
      rel: m.sure ? 'affects product of' : 'may affect product of',
      c: m.sure ? 3 : 2,
      about: {
        Products: list(
          m.products.map(p => p.name),
          6,
        ),
        Versions:
          m.products.length === 1
            ? versionsOf(m.products[0])
            : m.products.filter(versionsOf).slice(0, 3).map(versions).join('; '),
      },
    })),
    note: [
      makers.length > 6 ? `${makers.length} makers are affected, 6 added.` : '',
      hit.products.length
        ? ''
        : hit.safe.length
          ? 'The record names no affected product, only ones that are not affected.'
          : 'The record has no list of products. What is affected stands in the description.',
      hit.products.some(p => !p.sure) ? 'For some products the maker has not said whether they are affected.' : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
});
/* A fingerprint says nothing when it is that of a file with nothing in it, which some lists still call bad. */
const EMPTY =
  /^(d41d8cd98f00b204e9800998ecf8427e|da39a3ee5e6b4b0d3255bfef95601890afd80709|e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855)$/;
def(
  'scanned',
  ['hash'],
  'Threats',
  'Known as a harmful file?',
  'Team Cymru',
  async (n, t) => {
    const x = n.label.trim().toLowerCase();
    if (EMPTY.test(x))
      return {
        facts: { 'What it is': 'An empty file' },
        note: 'This is the fingerprint of every file with nothing in it, so it says nothing about where it came from. Nobody was asked.',
      };
    // a part of a DNS name can have 63 letters, so the longest fingerprint goes in two halves
    const name = (x.length === 64 ? `${x.slice(0, 32)}.${x.slice(32)}` : x) + '.hash.cymru.com',
      hit = txtOf(await dnsAsk(t, name, 'TXT'))
        .map(y => /^(\d{9,11})\s+(\d{1,3})$/.exec(y.trim()))
        .find(Boolean);
    return hit
      ? {
          facts: {
            'Known as harmful': `Yes, by ${hit[2]}% of the virus scanners that looked at it`,
            'Last looked at': day(hit[1] * 1e3),
          },
          note:
            +hit[2] < 15
              ? 'Few scanners call it harmful, which can be a false alarm.'
              : 'Do not open the file. The registry does not say what it does; the sites below may.',
        }
      : {
          note: 'Not in the registry of known harmful files. That does not mean it is safe: new and rare harmful files are not in it either.',
        };
  },
  {
    fits: n => /^([\da-f]{32}|[\da-f]{40}|[\da-f]{64})$/i.test(n.label.trim()),
    why: () => 'The registry only knows MD5, SHA-1 and SHA-256 fingerprints. This one is longer.',
  },
);
def('wallet', ['crypto'], 'Money', 'Balance and movements', 'mempool.space, Ethplorer, PublicNode, TronGrid', wallet, {
  fits: n =>
    /^(0x([\da-f]{40}|[\da-f]{64})|bc1[a-z\d]{25,87}|ltc1[a-z\d]{25,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34}|T[1-9A-HJ-NP-Za-km-z]{33})$/i.test(
      n.label,
    ),
  why: n =>
    isName(n)
      ? 'This is a name. Look up the address behind it first, with “Name and other addresses”.'
      : 'This does not look like a Bitcoin, Litecoin, Ethereum or Tron address. Other coins are not covered.',
});
def('holder', ['crypto'], 'Money', 'Name and other addresses', 'WalletExplorer, ENS', holder, {
  fits: n => isBitcoin(n) || isName(n) || /^0x[\da-f]{40}$/i.test(n.label.trim()),
  why: () => 'Names and shared wallets are only known for Bitcoin and Ethereum.',
});
def('extorted', ['crypto'], 'Checks', 'Took ransoms?', 'Ransomwhere', extorted, {
  fits: isBitcoin,
  why: () => 'The list of Ransomwhere holds only Bitcoin addresses.',
});
/** A call sign that stands for a flight on a timetable, or ''. */
const flightOf = n => {
  const c = String(n.facts?.['Call sign'] || n.facts?.Callsign || '').trim();
  return numberOf(c)?.kind === 'flight' ? c : '';
};
def('route', ['flight'], 'Transport', 'Airline, from and to', 'adsbdb', async (n, t) => {
  const r = (await t.or404(t.ask('adsbdb', 'https://api.adsbdb.com/v0/callsign/' + Q(clean('flight', n.label)))))?.response
    ?.flightroute;
  if (!r)
    return {
      note: 'adsbdb does not know this flight. It knows most flights of airlines on a timetable, and no private or military ones.',
    };
  const port = x => x && `${x.name}${x.iata_code ? ` (${x.iata_code})` : ''}`,
    stop = (x, rel) =>
      x && {
        kind: 'place',
        label: port(x),
        rel,
        c: 2,
        at: [x.latitude, x.longitude],
        facts: {
          Town: x.municipality,
          Country: x.country_name,
          'Airport codes': [x.iata_code, x.icao_code].filter(Boolean).join(', '),
        },
      },
    [a, b] = [r.origin, r.destination],
    far = a && b && km(a.latitude, a.longitude, b.latitude, b.longitude);
  return {
    facts: {
      Airline: r.airline?.name,
      From: port(a),
      To: port(b),
      'Distance in a straight line': far && dist(far),
      'Number on tickets': r.callsign_iata,
      'Call sign on the radio': r.callsign_icao,
      'Spoken as': r.airline?.callsign && r.callsign_icao && `${r.airline.callsign} ${r.callsign_icao.slice(3)}`,
    },
    items: [
      r.airline && {
        kind: 'org',
        label: r.airline.name,
        rel: 'flown by',
        c: 2,
        facts: { Country: r.airline.country, 'Airline codes': [r.airline.iata, r.airline.icao].filter(Boolean).join(', ') },
      },
      stop(a, 'leaves from'),
      stop(r.midpoint, 'stops at'),
      stop(b, 'flies to'),
    ].filter(Boolean),
    route: [a, r.midpoint, b].filter(Boolean).map(x => [x.longitude, x.latitude]),
    note: 'adsbdb is kept by volunteers. It tells the usual route, and not whether the flight is in the air today. The links below show that.',
  };
});
def('plane', ['aircraft'], 'Transport', 'Owner and type', 'adsbdb', async (n, t) => {
  // from the map some come without a registration: then their transponder code is asked for
  const own =
      n.facts?.Registration ||
      (/^[0-9A-F]{6}$/i.test(n.facts?.['Transponder code'] || '') && n.facts['Transponder code']) ||
      n.label,
    flies = flightOf(n),
    air = flies && { kind: 'flight', label: flies, rel: 'flew as', c: 3 };
  const r = (await t.or404(t.ask('adsbdb', 'https://api.adsbdb.com/v0/aircraft/' + Q(own.toUpperCase()))))?.response?.aircraft;
  return r
    ? {
        facts: { Type: r.type, Maker: r.manufacturer, Registration: r.registration, 'Transponder code': r.mode_s },
        items: [
          air,
          r.registered_owner && { kind: 'org', label: r.registered_owner, rel: 'registered to', c: 2 },
          r.registered_owner_country_name && {
            kind: 'country',
            label: r.registered_owner_country_name,
            rel: 'registered in',
            c: 2,
          },
        ].filter(Boolean),
        note: 'adsbdb is kept by volunteers. National registers have the last word.',
      }
    : { items: air ? [air] : [], note: 'adsbdb does not know this aircraft.' };
});
const isPlate = n => !!plateOf(n.label, true);
def('plate', ['vehicle'], 'Transport', 'Dutch number plate: make, colour and dates', 'RDW', dutchPlate, {
  fits: isPlate,
  why: () => 'This is no Dutch number plate. One looks like 18-BXP-9.',
});
const vinLookup = async (n, t) => {
  const v = clean('vehicle', n.label),
    { land, maker } = byCode(v),
    ask = t.ask('NHTSA vPIC', `https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvalues/${Q(v)}?format=json`, { ttl: 864e5 }),
    // maker and country can be read without the register
    got = land ? await t.soft('NHTSA vPIC', ask) : await ask,
    r = got?.Results?.[0] || {};
  if (!r.Make && !r.Manufacturer && !land)
    return {
      note: 'The US register of vehicle makers does not know this number. It covers vehicles sold in the United States best.',
    };
  const known = r.Model && r.ModelYear,
    calls = known
      ? await t.soft(
          'NHTSA recalls',
          t.ask(
            'NHTSA recalls',
            `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${Q(r.Make)}&model=${Q(r.Model)}&modelYear=${Q(r.ModelYear)}`,
            { ttl: 864e5 },
          ),
        )
      : null,
    title = s => s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase()),
    // the register writes Sindelfingen with one letter too many
    town = s => title(s).replace('Sindelfindgen', 'Sindelfingen'),
    european = v.slice(3, 6) === 'ZZZ', // stands there when a maker has nothing to say in these places
    right = !european && vinChecks(v),
    // only vehicles made for North America must have a year and a check character in the number
    american = right || known,
    // the day comes first there: 27/06/2019
    at = x => x.ReportReceivedDate?.split('/').reverse().join('-') || '',
    l = [...(calls?.results || [])].sort((a, b) => at(b).localeCompare(at(a)));
  return {
    facts: {
      Vehicle: [american && r.ModelYear, r.Make ? title(r.Make) : maker, r.Model, r.Trim].filter(Boolean).join(' '),
      'Type of vehicle': r.VehicleType && title(r.VehicleType).replace(/ \(.*/, ''),
      'First three characters': `${v.slice(0, 3)}: ${[maker, land && regionName(land)].filter(Boolean).join(', ') || 'not known here'}`,
      'Year by the American code':
        !american && r.ModelYear ? `${r.ModelYear}. Makers in other countries need not follow that code` : '',
      Body: [r.BodyClass, r.Doors && r.Doors + ' doors'].filter(Boolean).join(', '),
      Engine: [
        r.DisplacementL && (+r.DisplacementL).toFixed(1) + ' litres',
        r.EngineCylinders && r.EngineCylinders + ' cylinders',
        r.EngineHP && Math.round(r.EngineHP) + ' hp',
        r.FuelTypePrimary,
      ]
        .filter(Boolean)
        .join(', '),
      'Built in': [r.PlantCity, r.PlantState, r.PlantCountry?.replace(/\s*\(.*/, '')].filter(Boolean).map(town).join(', '),
      'Check character': right
        ? 'Right'
        : european
          ? 'None. The ZZZ marks a European number, which has no check character'
          : /^[1-57L]/.test(v) // North America and China check it
            ? 'Does not fit. A typing mistake or an altered number'
            : 'Does not fit. That is normal for vehicles made for Europe and most other countries, whose numbers have none',
      'Recalls of this model and year': calls ? num(l.length) : '',
    },
    items: [
      r.Manufacturer && {
        kind: 'org',
        label: title(r.Manufacturer).replace(/\b(Ag|Ab|Nv|Sa|Llc|Usa|Bmw)\b/g, c => c.toUpperCase()),
        rel: 'made by',
        c: 3,
        by: 'NHTSA vPIC',
      },
      !r.Manufacturer && maker && { kind: 'org', label: maker, rel: 'made by', c: 2, by: 'Maker codes (ISO 3780)' },
      ...l.slice(0, 5).map(x => ({
        kind: 'event',
        label: `Recall ${x.NHTSACampaignNumber}: ${short(title(x.Component.replace(/:/g, ', ')), 80)}`,
        rel: 'model was recalled',
        c: 2,
        by: 'NHTSA recalls',
        facts: {
          Reported: day(at(x)),
          Danger: short(x.Consequence, 300),
          Remedy: short(x.Remedy, 300),
          'Do not drive': x.parkIt ? 'Yes, park it until it is repaired' : '',
        },
        url: 'https://www.nhtsa.gov/recalls?nhtsaId=' + Q(x.NHTSACampaignNumber),
      })),
    ].filter(Boolean),
    note: [
      l.length > 5 ? 'The 5 newest recalls are added.' : '',
      l.length ? 'They are for the model and year. Whether this very vehicle was repaired is told at nhtsa.gov/recalls.' : '',
      got && !r.Make && !r.Manufacturer
        ? 'The US register of vehicle makers does not know this number, so only its first characters could be read.'
        : '',
      'The number says what was built, not who owns it.',
    ]
      .filter(Boolean)
      .join(' '),
  };
};
def('vin', ['vehicle'], 'Transport', 'Make, year, factory and recalls', 'NHTSA', vinLookup, {
  fits: n => !isPlate(n),
  why: () =>
    'This is a number plate. This lookup needs the 17 characters of the VIN, which stand on the frame and in the papers.',
});
export const LOOKUPS = L,
  byId = id => L.find(l => l.id === id),
  forKind = k => L.filter(l => l.kinds.includes(k));

/** The company that a number belongs to, as { label, facts }, or null. no: what numberOf() gives. */
export async function companyOf(no) {
  const t = tools(),
    n = { kind: 'org', label: no.label, facts: no.facts };
  if (no.facts.LEI) {
    // asked here first, as the lookup would go on with the name when there is no such number
    const r = (await t.or404(t.ask('GLEIF', 'https://api.gleif.org/api/v1/lei-records/' + Q(no.facts.LEI))))?.data;
    return r && { label: r.attributes.entity.legalName.name, facts: no.facts };
  }
  if (no.facts['SEC number']) {
    const r = await t.or404(sec(n, t));
    return r?.facts && { label: r.facts['Name at the SEC'], facts: no.facts };
  }
  const own = /^BR/.test(no.facts['Company number']) ? overseas : registers,
    r = await own(n, t),
    name = r.facts?.['Name in the register'];
  return name ? { label: name, facts: no.facts } : null;
}

/** Searches that only work on the other site, as links to it. */
export const outs = n => {
  const q = Q(n.label),
    k = n.kind,
    o = [];
  if (k === 'domain')
    o.push(
      ['urlscan.io', `https://urlscan.io/domain/${q}`],
      ['crt.sh', `https://crt.sh/?q=${q}`],
      ['VirusTotal', `https://www.virustotal.com/gui/domain/${q}`],
      ['Wayback Machine', `https://web.archive.org/web/*/${q}`],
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
      ['OpenSanctions', `https://www.opensanctions.org/search/?q=${q}`],
      ['Swiss sanctions search', 'https://www.sesam.search.admin.ch/sesam-search-web/pages/search.xhtml?lang=en'],
      ['SEC full-text search', `https://www.sec.gov/edgar/search/#/q=%22${q}%22`],
      ['OCCRP Aleph', `https://aleph.occrp.org/search?q=${q}`],
      ['UK Companies House', `https://find-and-update.company-information.service.gov.uk/search?q=${q}`],
      ['German company register', 'https://www.handelsregister.de/'],
      ['North Data', `https://www.northdata.com/${q}`],
    );
  if (k === 'person')
    o.push(
      ['OpenSanctions', `https://www.opensanctions.org/search/?q=${q}`],
      ['Swiss sanctions search', 'https://www.sesam.search.admin.ch/sesam-search-web/pages/search.xhtml?lang=en'],
      ['CourtListener', `https://www.courtlistener.com/?q=%22${q}%22`],
      ['LittleSis', `https://littlesis.org/search?q=${q}`],
    );
  if (k === 'crypto' && !isName(n))
    o.push(['Blockchair', `https://blockchair.com/search?q=${q}`], ['Chainabuse', `https://www.chainabuse.com/address/${q}`]);
  if (k === 'vehicle' && isPlate(n))
    o.push(['RDW, the Dutch register', `https://ovi.rdw.nl/default.aspx?kenteken=${clean(k, n.label).replace(/-/g, '')}`]);
  if (k === 'aircraft')
    o.push(
      ['ADS-B Exchange', `https://globe.adsbexchange.com/?reg=${q}`],
      ['Planespotters', `https://www.planespotters.net/search?q=${q}`],
    );
  if (k === 'flight')
    o.push(
      ['FlightAware', `https://www.flightaware.com/live/flight/${q}`],
      ['Flightradar24', `https://www.flightradar24.com/data/flights/${q.toLowerCase()}`],
    );
  if (k === 'vessel')
    o.push(
      ['MarineTraffic', `https://www.marinetraffic.com/en/ais/index/search/all?keyword=${q}`],
      ['VesselFinder', `https://www.vesselfinder.com/vessels?name=${q}`],
      ['Equasis', 'https://www.equasis.org/'],
    );
  if (k === 'cve')
    o.push(['CVE record', `https://www.cve.org/CVERecord?id=${q}`], ['NVD', `https://nvd.nist.gov/vuln/detail/${q}`]);
  const near = n.zoomTo < 14 ? Math.max(5, Math.round(n.zoomTo)) : 17; // a province is more than the field in its middle
  if (k === 'place' && n.lat != null)
    o.push(
      ['Google Maps', `https://www.google.com/maps/@${n.lat},${n.lon},${near}z`],
      ['OpenStreetMap', `https://www.openstreetmap.org/#map=${near}/${n.lat}/${n.lon}`],
      ['Copernicus Browser', `https://browser.dataspace.copernicus.eu/?zoom=14&lat=${n.lat}&lng=${n.lon}`],
    );
  if (k === 'username') o.push(...BYHAND.map(([site, at]) => [site, at(n.label)]));
  if (!['hash', 'phone', 'email'].includes(k))
    o.push(
      ['Google', `https://www.google.com/search?q=%22${q}%22`],
      ['Bing', `https://www.bing.com/search?q=%22${q}%22`],
      ['DuckDuckGo', `https://duckduckgo.com/?q=%22${q}%22`],
      ['Google News', `https://news.google.com/search?q=%22${q}%22`],
    );
  return o;
};

/* steps: rounds, one after the other. A later round can use what an earlier one found, such as a company's SEC number.
   layout: how the graph is arranged while the results come in, when nothing else is on it.
   then: what is asked about new items of a kind; websites only when they belong to the same registered name. */
export const RECIPES = [
  {
    id: 'company',
    name: 'Company profile',
    kind: 'org',
    ask: 'Company name',
    about:
      'Owners, legal entity, registers of 14 countries and states, stock market filings, contracts, recalls, court rulings, sanctions lists, news and website.',
    steps: [
      ['wdorg', 'gleif'],
      [
        'registers',
        'states',
        'overseas',
        'records',
        'sec',
        'spend',
        'littlesis',
        'lists',
        'icij',
        'ransom',
        'wiki',
        'news',
        'web',
      ],
    ],
  },
  {
    id: 'figure',
    name: 'Public figure profile',
    kind: 'person',
    ask: 'Full name',
    about: 'Posts held, employers, board seats, papers, sanctions lists and news. Public sources about public people.',
    steps: [['wdperson'], ['openalex', 'littlesis', 'lists', 'icij', 'wiki', 'frreg', 'news', 'web']],
  },
  {
    id: 'sweep',
    name: 'Username sweep',
    kind: 'username',
    ask: 'Username',
    about: `Checks ${SITES.length} sites for the same name.`,
    steps: [['sweep']],
  },
  {
    id: 'mail',
    name: 'Email address check',
    kind: 'email',
    ask: 'Email address',
    about: 'Known data breaches it was in, who runs its mail, and the site behind it.',
    steps: [['todomain', 'leaks']],
    then: { domain: ['dns', 'breach'] },
  },
  {
    id: 'sites',
    name: 'Sites it connects to',
    kind: 'domain',
    ask: 'Website, such as example.org',
    about:
      'What its page loads from and links to, the services it may use, and who hosts it and sends its mail, with a branch for each.',
    steps: [['dns', 'loads', 'permits']],
    layout: 'branches',
  },
  {
    id: 'quick',
    name: 'Quick footprint',
    kind: 'domain',
    ask: 'Website, such as example.org',
    about: 'Addresses, mail and registration.',
    steps: [['dns', 'rdap', 'behind']],
  },
  {
    id: 'full',
    name: 'Full footprint',
    kind: 'domain',
    ask: 'Website, such as example.org',
    about:
      'Adds subdomains, connected sites, breaches, phishing reports, history, popularity, who hosts it, and other sites on its server.',
    steps: [
      ['dns', 'rdap', 'behind', 'certs', 'loads', 'permits', 'wayback', 'breach', 'phish', 'rank', 'neighbours', 'mentions'],
    ],
    then: { ip: ['ipwho', 'internetdb'] },
  },
  {
    id: 'deep',
    name: 'Deep footprint',
    kind: 'domain',
    ask: 'Website, such as example.org',
    about: 'Also looks up each subdomain, address and network. Takes a few minutes.',
    steps: [
      [
        'dns',
        'rdap',
        'certs',
        'certhistory',
        'loads',
        'permits',
        'wayback',
        'breach',
        'phish',
        'rank',
        'neighbours',
        'mentions',
        'ransom',
      ],
    ],
    then: { ip: ['ipwho', 'internetdb', 'iprdap', 'ptr'], domain: ['dns'], asn: ['asn'] },
    deep: true,
  },
  {
    id: 'money',
    name: 'Follow the money',
    kind: 'crypto',
    ask: 'Wallet address, or a name such as example.eth',
    about: 'Lists of sanctions and ransoms, the holder’s name, other addresses, balance and whom it dealt with.',
    steps: [['holder', 'lists', 'extorted', 'wallet']],
  },
  {
    id: 'behind',
    name: 'Who is behind this IP address?',
    kind: 'ip',
    ask: 'IP address',
    about: 'Network, owner of the block, open ports, sites on it, lists.',
    steps: [['ipwho', 'iprdap', 'ptr', 'internetdb', 'neighbours', 'tor', 'c2']],
    then: { asn: ['asn'] },
  },
];
