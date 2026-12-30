import { manifest, snap } from '../core/net.js';
import { num, usd, day, plural, regionName } from '../core/dom.js';
import { Q, tools, list, stopped } from './ask.js';
import { bare, oneOff, siteOf, words as norm } from './kinds.js';
// Companies and people in public registers.
/* Names repeat. When a source has more than one entry that fits, or none that fits exactly, nothing is written on the item:
   each entry becomes an item of its own, linked with "may be". Joining the right one to the item settles it, because the
   entry's number is then known and used from then on. */
const may = (kind, label, facts, url, more) => ({ kind, label, rel: 'may be', c: 1, facts, url, ...more });
const PICK = 'Join the right one to this item (select both, then Merge) and run the lookup again.';
/** Whether two company names are the same apart from the legal form. */
const sameOrg = (a, b) => norm(a) === norm(b) || bare(a) === bare(b);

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
/** Gives a test for whether an address of a wallet is on a list: 'US sanctions list (OFAC SDN), NAME', or ''. */
export async function listedAddress() {
  const { ids } = indexOfLists((await snap('sanctions')).data);
  return a => {
    const r = ids.get(tidyId(a))?.[0]?.[1];
    return r ? `${r[1]}, on the ${LISTS[r[0]]?.[0] || r[0]}` : '';
  };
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
export async function icij(label, t = tools()) {
  const r = await t.ask('ICIJ Offshore Leaks', 'https://offshoreleaks.icij.org/api/v1/reconcile', {
      method: 'POST',
      body: new URLSearchParams({
        queries: JSON.stringify(Object.fromEntries(['Entity', 'Officer'].map(t => [t, { query: label, type: t, limit: 25 }]))),
      }),
    }),
    want = bare(label)
      .split(' ')
      .filter(w => !/^(of|and)$/.test(w)),
    all = Object.values(r)
      .flatMap(q => q.result || [])
      .filter(x => {
        const has = new Set(norm(x.name).split(' '));
        return want.length && want.every(w => has.has(w));
      })
      .sort((x, y) => y.score - x.score),
    names = new Map(); // one item for each name, with how many records carry it
  for (const x of all) (names.get(norm(x.name)) || names.set(norm(x.name), []).get(norm(x.name))).push(x);
  const l = [...names.values()];
  return {
    items: l.slice(0, 10).map(([x, ...same]) => ({
      kind: 'document',
      label: `Offshore Leaks: ${x.name}`,
      rel: 'similar name in',
      c: 1,
      facts: {
        Record: x.id,
        Type: x.types?.[0]?.name || x.type?.[0]?.name,
        'Other records with this name': same.length ? same.map(s => s.id).join(', ') : '',
      },
      url: 'https://offshoreleaks.icij.org/nodes/' + x.id,
    })),
    note: l.length
      ? `Being in this database is not evidence of wrongdoing, and names repeat.${l.length > 10 ? ` ${l.length} names fit, 10 are shown.` : ''}`
      : 'Nothing similar in the Offshore Leaks database.',
  };
}

/* ---- Wikidata ---- */
const WD = async (t, p) => {
  const r = await t.ask('Wikidata', 'https://www.wikidata.org/w/api.php?format=json&origin=*&' + new URLSearchParams(p));
  if (r.error) throw new Error('Wikidata: ' + r.error.info);
  return r;
};
// property: [words while it is true, words once it is over, kind of the other item]
const PERSON = {
  P39: ['holds the post', 'held the post', 'topic'],
  P108: ['works for', 'worked for', 'org'],
  P69: ['studied at', 'studied at', 'org'],
  P102: ['member of party', 'was member of party', 'org'],
  P463: ['member of', 'was member of', 'org'],
  P1830: ['owns', 'owned', 'org'],
};
const ORG = {
  P112: ['founded by', 'founded by', 'person'],
  P169: ['led by', 'formerly led by', 'person'],
  P488: ['chaired by', 'formerly chaired by', 'person'],
  P127: ['owned by', 'formerly owned by', 'org'],
  P749: ['part of', 'formerly part of', 'org'],
  P355: ['has subsidiary', 'formerly had subsidiary', 'org'],
  P159: ['head office in', 'formerly had its head office in', 'place'],
  P17: ['country', 'formerly in country', 'country'],
};
/** 2020-03-05, 2020-03 or 2020, as far as Wikidata knows it. */
const wdDate = v => {
  const m = /^([+-])0*(\d+)-(\d\d)-(\d\d)/.exec(v?.time || '');
  if (!m) return '';
  const y = m[1] === '-' ? m[2] + ' BC' : m[2].padStart(4, '0');
  return m[1] === '-' || v.precision < 10 ? y : v.precision === 10 ? `${y}-${m[3]}` : `${y}-${m[3]}-${m[4]}`;
};
const LEAST = 4; // an organisation counts as the one meant when its entry is this many times as full as the next one's
export async function wikidata(n, person, t = tools()) {
  const known = /^Q\d+$/.exec(n.facts?.['Wikidata number'] || '')?.[0];
  let ids = [known],
    said = [];
  if (!known) {
    said = (await WD(t, { action: 'wbsearchentities', search: n.label, language: 'en', type: 'item', limit: 12 })).search;
    if (!said.length) return { note: 'Wikidata has no entry under this name.' };
    ids = said.map(x => x.id);
  }
  const e = (
      await WD(t, {
        action: 'wbgetentities',
        ids: ids.join('|'),
        props: 'claims|labels|aliases|descriptions|sitelinks',
        languages: 'en|mul',
        sitefilter: 'enwiki',
      })
    ).entities,
    claims = (x, p) =>
      (x.claims?.[p] || [])
        .filter(c => c.rank !== 'deprecated' && c.mainsnak.datavalue)
        .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred')),
    val = (x, p) => claims(x, p).map(c => c.mainsnak.datavalue.value),
    name = x => x.labels?.en?.value || x.labels?.mul?.value || x.id,
    human = x => val(x, 'P31').some(v => v.id === 'Q5'),
    fits = x => (person ? human(x) : !human(x) && (x.claims?.P856 || x.claims?.P159 || x.claims?.P452 || x.claims?.P571)),
    size = x => Object.values(x.claims || {}).reduce((n, l) => n + l.length, 0),
    about = x => ({
      Described: x.descriptions?.en?.value,
      Born: person && wdDate(val(x, 'P569')[0]),
      Died: person && wdDate(val(x, 'P570')[0]),
      'Wikidata number': x.id,
      Wikipedia: x.sitelinks?.enwiki && 'https://en.wikipedia.org/wiki/' + encodeURI(x.sitelinks.enwiki.title.replace(/ /g, '_')),
    }),
    all = ids.map(i => e[i]).filter(x => x && !x.missing && (known || fits(x))),
    exact = all.filter(
      x =>
        known ||
        [name(x), ...(x.aliases?.en || []).map(a => a.value), said.find(s => s.id === x.id)?.match?.text]
          .filter(Boolean)
          .some(l => (person ? norm(l) === norm(n.label) : sameOrg(l, n.label))),
    );
  if (!all.length)
    return { note: person ? 'No public figure under this name in Wikidata.' : 'No organisation under this name in Wikidata.' };
  let hit = exact.length === 1 ? exact[0] : null;
  if (!hit && !person && exact.length > 1) {
    const [a, b] = [...exact].sort((x, y) => size(y) - size(x));
    if (size(a) >= LEAST * size(b)) hit = a;
  }
  const others = (l, max) =>
    l
      .filter(x => x !== hit)
      .slice(0, max)
      .map(x =>
        may(
          person ? 'person' : 'org',
          `${name(x)} (${x.descriptions?.en?.value || x.id})`,
          about(x),
          'https://www.wikidata.org/wiki/' + x.id,
        ),
      );
  if (!hit)
    return {
      items: others(exact.length ? exact : all, 6),
      note: `${exact.length ? `${exact.length} entries have this name` : 'No entry has exactly this name; the closest are shown'}. ${PICK}`,
    };
  const props = person ? PERSON : ORG,
    words = person ? ['P106'] : ['P452', 'P1056', 'P414'],
    MOST = 40,
    refs = [
      ...new Set(
        [...Object.keys(props), ...words]
          .flatMap(p =>
            val(hit, p)
              .slice(0, MOST)
              .map(v => v.id),
          )
          .filter(Boolean),
      ),
    ],
    lab = {};
  for (let i = 0; i < refs.length; i += 50)
    Object.assign(
      lab,
      (await WD(t, { action: 'wbgetentities', ids: refs.slice(i, i + 50).join('|'), props: 'labels', languages: 'en|mul' }))
        .entities,
    );
  const L = id => lab[id]?.labels?.en?.value || lab[id]?.labels?.mul?.value,
    many = (p, max) =>
      list(
        val(hit, p)
          .map(v => L(v.id))
          .filter(Boolean),
        max,
      ),
    c = known ? 3 : 2,
    items = [];
  let left = 0;
  for (const [p, [now, past, kind]] of Object.entries(props)) {
    const l = claims(hit, p),
      best = l.some(x => x.rank === 'preferred'), // editors marked which ones hold today
      seen = new Set();
    let k = 0;
    for (const x of l) {
      const id = x.mainsnak.datavalue.value.id,
        q = k => wdDate(x.qualifiers?.[k]?.[0]?.datavalue?.value),
        from = q('P580'),
        until = q('P582'),
        ended = !!until || !!x.qualifiers?.P582 || (best && x.rank !== 'preferred' && p !== 'P112' && p !== 'P355'),
        key = id + ended;
      if (!L(id) || seen.has(key)) continue;
      seen.add(key);
      if (++k > (p === 'P355' ? 15 : 10)) {
        left++;
        continue;
      }
      items.push({
        kind: p === 'P127' && !/\b(inc|ltd|llc|group|holding|fund|trust|company|corporation|bank)\b/i.test(L(id)) ? 'org' : kind,
        label: L(id),
        rel: ended ? past : now,
        c,
        facts: { 'Wikidata number': id },
        about: { From: from, Until: until || (ended ? 'Not known' : '') },
        url: 'https://www.wikidata.org/wiki/' + id,
      });
    }
  }
  if (!person) {
    // Wikidata uses one word for owners of every sort: those named as founder or leader are people
    const men = new Set(items.filter(i => i.kind === 'person').map(i => i.label));
    items.forEach(i => {
      if (/owned by/.test(i.rel) && men.has(i.label)) i.kind = 'person';
    });
  }
  const web = val(hit, 'P856')[0],
    s = web && siteOf(web);
  if (s) items.push({ kind: 'domain', label: new URL(web).hostname.replace(/^www\./, ''), rel: 'website', c, url: web });
  for (const [p, a] of [
    ['P2002', 'X'],
    ['P4003', 'Facebook'],
    ['P2013', 'Facebook'],
    ['P4264', 'LinkedIn company'],
    ['P2037', 'GitHub'],
    ['P12361', 'Bluesky'],
  ])
    for (const v of val(hit, p).slice(0, 1)) items.push({ kind: 'account', label: `${a}: ${v}`, rel: 'account', c });
  const more = exact.length - 1;
  if (more > 0) items.push(...others(exact, 4));
  return {
    items,
    facts: {
      ...about(hit),
      'Wikidata entry': name(hit),
      ...(person
        ? { 'Works as': many('P106', 5), ORCID: val(hit, 'P496')[0] && 'https://orcid.org/' + val(hit, 'P496')[0] }
        : {
            Founded: wdDate(val(hit, 'P571')[0]),
            Closed: wdDate(val(hit, 'P576')[0]),
            Industry: many('P452', 5),
            Makes: many('P1056', 6),
            'Traded on': many('P414', 4),
            Employees: val(hit, 'P1128')[0] && num(+val(hit, 'P1128')[0].amount),
            'SEC number': val(hit, 'P5531')[0],
            LEI: val(hit, 'P1278')[0],
          }),
    },
    note: [
      known
        ? 'Read from the entry chosen earlier.'
        : more > 0
          ? `Taken from the fullest of ${exact.length} entries with this name; the others are added as “may be”.`
          : 'Matched by name. Check that it is the right one.',
      left ? `${left} more links are in the entry itself.` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/* ---- researchers ---- */
export async function openalex(n, t = tools()) {
  const known = /(\d{4}-){3}\d{3}[\dX]/i.exec(n.facts?.ORCID || '')?.[0],
    where = l => (l || []).slice(0, 6),
    years = y => (y?.length ? `${Math.min(...y)} to ${Math.max(...y)}` : ''),
    about = a => ({
      'Papers (OpenAlex)': num(a.works_count),
      'Times cited': num(a.cited_by_count),
      Subjects: list(
        (a.topics || []).map(x => x.display_name),
        4,
      ),
      ORCID: a.orcid,
    });
  if (known) {
    const a = await t.or404(t.ask('OpenAlex', 'https://api.openalex.org/authors/https://orcid.org/' + known));
    if (!a) return { note: `OpenAlex has nobody with the ORCID number ${known}.` };
    return {
      facts: about(a),
      items: where(a.affiliations).map(x => ({
        kind: 'org',
        label: x.institution.display_name,
        rel: 'researcher at',
        c: 3,
        about: { Years: years(x.years) },
      })),
      note: 'Read by ORCID number.',
    };
  }
  const r = await t.ask(
      'OpenAlex',
      'https://api.openalex.org/authors?per-page=25&select=id,display_name,display_name_alternatives,works_count,cited_by_count,orcid,last_known_institutions,affiliations,topics&search=' +
        Q(n.label),
    ),
    same = r.results.filter(x => [x.display_name, ...(x.display_name_alternatives || [])].some(l => norm(l) === norm(n.label)));
  return {
    items: same.slice(0, 6).map(a => {
      const at = a.last_known_institutions?.[0]?.display_name || a.affiliations?.[0]?.institution.display_name;
      return may(
        'person',
        `${a.display_name} (${[at, plural(a.works_count, 'paper')].filter(Boolean).join(', ')})`,
        {
          ...about(a),
          Employers: list(
            where(a.affiliations).map(x => [x.institution.display_name, years(x.years)].filter(Boolean).join(' ')),
            6,
          ),
        },
        a.id,
      );
    }),
    note: same.length
      ? `${plural(same.length, 'researcher has', 'researchers have')} exactly this name${same.length > 6 ? ', 6 are shown' : ''}. A shared name proves nothing by itself. ${PICK}`
      : 'No researcher under exactly this name.',
  };
}

/* ---- legal entity numbers ---- */
export async function gleif(n, t = tools()) {
  const G = 'https://api.gleif.org/api/v1/lei-records',
    known = /^[A-Z0-9]{18}\d\d$/.exec(n.facts?.LEI || '')?.[0],
    named = x => [x.attributes.entity.legalName, ...(x.attributes.entity.otherNames || [])].map(y => y.name),
    head = x => {
      const a = x.attributes.entity.headquartersAddress;
      return [a.city, a.region?.split('-')[1], a.country].filter(Boolean).join(', ');
    },
    about = x => ({
      'Legal name': x.attributes.entity.legalName.name,
      LEI: x.id,
      'Registered in': x.attributes.entity.jurisdiction,
      'Entity status': x.attributes.entity.status === 'ACTIVE' ? 'Active' : x.attributes.entity.status?.toLowerCase(),
      Registered: x.attributes.entity.creationDate ? day(x.attributes.entity.creationDate) : '',
    });
  let x;
  if (known) x = (await t.or404(t.ask('GLEIF', `${G}/${known}`)))?.data;
  if (!x) {
    const r = await t.ask('GLEIF', `${G}?page[size]=50&filter[entity.legalName]=${Q(n.label)}`),
      exact = r.data.filter(a => named(a).some(l => sameOrg(l, n.label))),
      active = exact.filter(a => a.attributes.entity.status === 'ACTIVE');
    if (!r.data.length) return { note: 'No legal entity number under this name.' };
    x = exact.length === 1 ? exact[0] : active.length === 1 ? active[0] : null;
    if (!x)
      return {
        items: (active.length ? active : exact.length ? exact : r.data)
          .slice(0, 6)
          .map(a => may('org', `${named(a)[0]} (${head(a)})`, about(a), 'https://search.gleif.org/#/record/' + a.id)),
        note: `${exact.length ? `${exact.length} legal entities have this name` : 'No legal entity has exactly this name; the closest are shown'}. ${PICK}`,
      };
  }
  const c = known ? 3 : 2,
    items = [{ kind: 'place', label: head(x), rel: 'legal head office', c }],
    kin = (a, rel) => ({
      kind: 'org',
      label: a.attributes.entity.legalName.name,
      rel,
      c,
      facts: { LEI: a.id, 'Registered in': a.attributes.entity.jurisdiction },
    }),
    [direct, top, kids] = await Promise.all(
      ['direct-parent', 'ultimate-parent', 'direct-children?page[size]=15'].map(k =>
        t.soft('GLEIF (parent and daughter companies)', t.or404(t.ask('GLEIF', `${G}/${x.id}/${k}`))),
      ),
    );
  if (direct?.data) items.push(kin(direct.data, 'owned by'));
  if (top?.data) items.push(kin(top.data, 'finally owned by'));
  for (const k of kids?.data || []) items.push(kin(k, 'owns'));
  const total = kids?.meta?.pagination?.total || 0;
  return {
    items,
    facts: about(x),
    note: [
      known ? 'Read by legal entity number.' : 'Matched by name. Check that it is the right one.',
      !direct?.data && !t.failed.length ? 'It has not reported a parent company.' : '',
      total > 15 ? `${total} daughter companies are reported, 15 are shown.` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/* ---- US stock market ---- */
/** The copy of SEC insider filings, if this site has one: the SEC only gives it to programs that state a contact address. */
async function insiderFile(t) {
  const m = await manifest(6e5).catch(() => null);
  return m?.insiders ? t.copy('insiders') : null;
}
async function secNumber(n, t) {
  const own = String(n.facts?.['SEC number'] || '').replace(/\D/g, '');
  if (own) return +own;
  const f = await t.soft('Copy of SEC insider filings', insiderFile(t)),
    hits = (f?.data || []).filter(r => sameOrg(r[1], n.label));
  if (hits.length === 1) return hits[0][0];
  const w = await wikidata(n, false, t);
  return +w.facts?.['SEC number'] || 0;
}
const NOSEC =
  'No SEC number is known for this name. It may not be listed in the US, or Wikidata does not know it. You can add a detail called “SEC number” by hand.';
const company = (cik, t) => t.ask('SEC EDGAR', `https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`);
const ownPage = cik => `https://www.sec.gov/cgi-bin/own-disp?action=getissuer&CIK=${String(cik).padStart(10, '0')}`;
export async function sec(n, t = tools()) {
  const cik = await secNumber(n, t);
  if (!cik) return { note: NOSEC };
  const r = await company(cik, t),
    f = r.filings.recent;
  return {
    facts: {
      'SEC number': String(cik),
      'Name at the SEC': r.name,
      'Trades as': r.tickers?.join(', '),
      'Business type (SEC)': r.sicDescription,
      'Incorporated in': r.stateOfIncorporationDescription || r.stateOfIncorporation,
      'Former names': r.formerNames?.map(x => x.name).join(', '),
    },
    items: f.form
      .map((x, i) => i)
      .filter(i => /^(10-K|10-Q|8-K|DEF 14A|S-1|20-F|6-K)$/.test(f.form[i]))
      .slice(0, 6)
      .map(i => ({
        kind: 'document',
        // the company is part of the name, so that two companies' reports of one day stay two items
        label: `${r.name}: ${f.form[i]} filed ${day(f.filingDate[i])}`,
        rel: 'filed',
        c: 3,
        facts: { About: f.primaryDocDescription[i], Date: f.filingDate[i] },
        url: `https://www.sec.gov/Archives/edgar/data/${+cik}/${f.accessionNumber[i].replace(/-/g, '')}/${f.primaryDocument[i]}`,
      })),
    note: 'The six newest reports are added.',
  };
}
export async function insiders(n, t = tools()) {
  const cik = await secNumber(n, t);
  if (!cik) return { note: NOSEC };
  const f = await t.soft('Copy of SEC insider filings', insiderFile(t)),
    r = await company(cik, t),
    q = r.filings.recent,
    since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10),
    reports = q.form.filter((x, i) => /^[345](\/A)?$/.test(x) && q.filingDate[i] >= since).length,
    row = (f?.data || []).find(x => x[0] === cik);
  return {
    facts: {
      'SEC number': String(cik),
      'Insider trading reports, last 12 months': num(reports),
      'List of insiders at the SEC': ownPage(cik),
    },
    items: (row?.[3] || []).slice(0, 25).map(([who, role, date]) => ({
      kind: 'person',
      // the SEC writes "COOK TIMOTHY D": surname first
      label: who,
      rel: 'insider: ' + role.toLowerCase(),
      back: true,
      c: 3,
      about: { 'Newest filing': date },
      url: ownPage(cik),
    })),
    note: row
      ? `Directors, officers and large owners named in filings up to ${f.asOf || day(f.updated)}.${row[3].length > 25 ? ` ${row[3].length} are named, 25 are shown.` : ''}`
      : f
        ? 'The copy of recent insider filings has nobody for this company. The link in the details opens the full list on the SEC’s own site.'
        : 'Names are not shown here: the SEC only gives this list to programs that state a contact address. The link in the details opens it on the SEC’s own site.',
  };
}

/* ---- US government contracts ---- */
/** "The Boeing Company" -> "Boeing": the search looks for these letters inside the registered names. */
const core = s =>
  s
    .replace(/^the\s+/i, '')
    .replace(/([\s,]+(incorporated|inc|llc|llp|ltd|limited|corporation|corp|company|co|gmbh|plc|ag|sa|nv|bv|lp)\b\.?)+$/i, '')
    .trim() || s;
/** What was paid to a company in 12 months. all: [{ name, uei, amount, group }], group: a parent with everything its daughters got. */
function paidTo(label, all) {
  const named = all.filter(x => x.amount > 0 && sameOrg(x.name, label)),
    same = named.filter(x => !x.group),
    group = named.filter(x => x.group).sort((a, b) => b.amount - a.amount)[0],
    words = norm(core(label)),
    near = all.filter(x => x.amount > 0 && !x.group && !named.includes(x) && ` ${norm(x.name)} `.includes(` ${words} `)),
    sum = same.reduce((s, x) => s + x.amount, 0);
  return {
    same,
    group,
    sum,
    facts: {
      'US contracts, last 12 months': same.length ? usd(sum) : '',
      'US contracts of its whole group': group && group.amount > sum * 1.01 ? usd(group.amount) : '',
    },
    notes: [
      !same.length && group ? 'Only the group as a whole is registered under this name.' : '',
      near.length
        ? `Not counted, because the name differs: ${list(
            near.map(x => `${x.name} (${usd(x.amount)})`),
            4,
          )}.`
        : '',
    ],
  };
}
const payer = (name, amount) => ({
  kind: 'org',
  label: name,
  rel: 'paid by',
  c: 2,
  about: { 'Contracts, last 12 months': usd(amount) },
});
const said = notes => notes.filter(Boolean).join(' ');
/**
 * Looks in this site's copy of the largest contractors, because USAspending itself is slow. It is asked when somebody wants that,
 * without a copy, and when a company that is not in the copy is looked up again.
 */
export async function spend(n, t = tools()) {
  const copy = t.itself ? null : await t.copy('contractors').catch(e => (stopped(e) ? Promise.reject(e) : null));
  if (!copy) return spendLive(n, t);
  const { rows, offices, from, to } = copy.data,
    { same, group, facts, notes } = paidTo(
      n.label,
      rows.map(([name, uei, level, amount, by]) => ({ name, uei, amount, by, group: level === 'P' })),
    );
  if (!same.length && !group && t.fresh) return spendLive(n, t);
  if (!same.length && !group)
    return {
      note: said([
        `Not among the ${num(rows.length)} largest US government contractors of the last 12 months, which all got at least ${usd(rows.at(-1)[3])}.`,
        ...notes,
      ]),
      deeper: 'Ask USAspending itself (up to 40 seconds)',
    };
  const by = new Map();
  for (const x of same) for (const [i, a] of x.by || []) by.set(offices[i], (by.get(offices[i]) || 0) + a);
  return {
    facts,
    items: [...by]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, a]) => payer(name, a)),
    note: said([
      same.length ? `Counts ${plural(same.length, 'company registration')} with this name, ${from} to ${to}.` : '',
      ...notes,
      by.size ? '' : 'This site’s copy does not say which offices paid.',
      copy.note,
    ]),
    deeper: by.size ? '' : 'Ask USAspending itself (up to 40 seconds)',
  };
}
async function spendLive(n, t) {
  t.patience = 40000;
  const end = new Date(),
    start = new Date(end);
  start.setUTCFullYear(end.getUTCFullYear() - 1);
  const iso = d => d.toISOString().slice(0, 10),
    post = (path, body) =>
      t.ask('USAspending', `https://api.usaspending.gov/api/v2/${path}/`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        ttl: 36e5,
        timeout: 30000,
      }),
    r = await post('recipient', {
      keyword: core(n.label).slice(0, 80),
      award_type: 'contracts',
      sort: 'amount',
      order: 'desc',
      limit: 100,
      page: 1,
    }),
    { same, group, sum, facts, notes } = paidTo(
      n.label,
      r.results.map(x => ({ ...x, group: x.recipient_level === 'P' })),
    ),
    ids = same.map(x => x.uei).filter(Boolean),
    // searched by registration number, so that only these companies' money is counted
    whose = ids.length ? { recipient_search_text: ids.slice(0, 20) } : group && { recipient_id: group.id },
    a =
      whose &&
      (await t.soft(
        'USAspending (paying offices)',
        post('search/spending_by_category/awarding_agency', {
          filters: {
            ...whose,
            award_type_codes: ['A', 'B', 'C', 'D'],
            time_period: [{ start_date: iso(start), end_date: iso(end) }],
          },
          limit: 10,
          page: 1,
        }),
      ));
  return {
    facts,
    items: (a?.results || [])
      .filter(x => x.amount > 0)
      .slice(0, 6)
      .map(x => payer(x.name, x.amount)),
    note: said([
      same.length
        ? `Counts ${plural(same.length, 'company registration')} with this name, ${iso(start)} to ${iso(end)}.`
        : group
          ? ''
          : 'No contracts under exactly this name in the last 12 months.',
      r.page_metadata?.hasNext ? 'There are more than 100 similar names, so some may be missing.' : '',
      // the search by number also finds the daughters of these companies
      same.length && (a?.results || []).reduce((s, x) => s + x.amount, 0) > sum * 1.01
        ? 'The paying offices are those of the whole group.'
        : '',
      ...notes,
    ]),
  };
}

/* ---- company registers that let a page read them ---- */
const caps = s =>
  String(s || '')
    .toLowerCase()
    .replace(/(^|[\s'’-])\p{L}/gu, x => x.toUpperCase());
const NO_ROLES = {
  'Daglig leder': 'managed by',
  'Styrets leder': 'chaired by',
  Nestleder: 'has deputy chair',
  Styremedlem: 'has board member',
  Varamedlem: 'has deputy board member',
  Innehaver: 'owned by',
  Forretningsfører: 'managed by',
};
/** Each register gives [{ name, no, place, since, closed, url, at, extra facts, people }] */
const REGISTERS = [
  [
    'France (Annuaire des Entreprises)',
    'FR',
    async (q, ask) => {
      const r = await ask('https://recherche-entreprises.api.gouv.fr/search?per_page=10&q=' + Q(q));
      return {
        total: r.total_results,
        rows: r.results.map(x => ({
          name: x.nom_raison_sociale || x.nom_complet,
          no: x.siren,
          place: x.siege?.adresse,
          at: x.siege?.latitude ? [+x.siege.latitude, +x.siege.longitude] : null,
          since: x.date_creation,
          closed: x.etat_administratif === 'C' ? x.date_fermeture || 'yes' : '',
          url: 'https://annuaire-entreprises.data.gouv.fr/entreprise/' + x.siren,
          people: (x.dirigeants || []).map(d =>
            d.type_dirigeant === 'personne morale'
              ? { kind: 'org', label: d.denomination, role: d.qualite }
              : {
                  label: caps([d.prenoms?.split(/[\s,]+/)[0], d.nom?.replace(/\s*\(.*\)/, '')].filter(Boolean).join(' ')),
                  role: d.qualite,
                  facts: { Born: d.annee_de_naissance },
                },
          ),
        })),
      };
    },
  ],
  [
    'Norway (Brønnøysund registers)',
    'NO',
    async (q, ask) => {
      const r = await ask('https://data.brreg.no/enhetsregisteret/api/enheter?size=10&navn=' + Q(q));
      return {
        total: r.page?.totalElements,
        rows: (r._embedded?.enheter || []).map(x => ({
          name: x.navn,
          no: x.organisasjonsnummer,
          place: [x.forretningsadresse?.adresse?.join(' '), x.forretningsadresse?.poststed].filter(Boolean).join(', '),
          since: x.stiftelsesdato || x.registreringsdatoEnhetsregisteret,
          closed: x.slettedato || (x.konkurs ? 'bankrupt' : ''),
          web: x.hjemmeside,
          facts: { Employees: x.antallAnsatte },
          url: 'https://virksomhet.brreg.no/nb/oppslag/enheter/' + x.organisasjonsnummer,
          more: async () =>
            (await ask(`https://data.brreg.no/enhetsregisteret/api/enheter/${Q(x.organisasjonsnummer)}/roller`)).rollegrupper
              .flatMap(g => g.roller)
              .filter(p => !p.avregistrert && p.person?.navn && !p.person.erDoed)
              .map(p => ({
                label: [p.person.navn.fornavn, p.person.navn.mellomnavn, p.person.navn.etternavn].filter(Boolean).join(' '),
                role: p.type.beskrivelse,
                rel: NO_ROLES[p.type.beskrivelse],
                facts: { Born: p.person.fodselsdato?.slice(0, 4) },
              })),
        })),
      };
    },
  ],
  [
    'Finland (PRH)',
    'FI',
    async (q, ask) => {
      const r = await ask('https://avoindata.prh.fi/opendata-ytj-api/v3/companies?name=' + Q(q));
      return {
        total: r.totalResults,
        rows: r.companies.map(x => ({
          name: (x.names.find(y => y.type === '1' && !y.endDate) || x.names[0])?.name,
          no: x.businessId.value,
          place:
            x.addresses?.[0] &&
            [x.addresses[0].street, x.addresses[0].buildingNumber, x.addresses[0].postOffices?.[0]?.city]
              .filter(Boolean)
              .join(' '),
          since: x.registrationDate || x.businessId.registrationDate,
          closed: x.endDate,
          url: 'https://tietopalvelu.ytj.fi/yritys/' + x.businessId.value,
        })),
      };
    },
  ],
  [
    'Czechia (ARES)',
    'CZ',
    async (q, ask) => {
      const r = await ask('https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/vyhledat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ obchodniJmeno: q, pocet: 10, start: 0 }),
      });
      return {
        total: r.pocetCelkem,
        rows: r.ekonomickeSubjekty.map(x => ({
          name: x.obchodniJmeno,
          no: x.ico,
          place: x.sidlo?.textovaAdresa,
          since: x.datumVzniku,
          closed: x.datumZaniku,
          url: 'https://ares.gov.cz/ekonomicke-subjekty?ico=' + x.ico,
        })),
      };
    },
  ],
];
export const REGISTER_NAMES = REGISTERS.map(r => r[0].replace(/ \(.*/, ''));
export async function registers(n, t = tools()) {
  const items = [],
    notes = [];
  let answers = 0;
  await Promise.all(
    REGISTERS.map(async ([src, cc, search]) => {
      const r = await t.soft(
        src,
        search(n.label, (url, o) => t.ask(src, url, o)),
      );
      if (!r) return;
      answers++;
      const land = regionName(cc),
        same = r.rows.filter(x => x.name && sameOrg(x.name, n.label)),
        open = same.filter(x => !x.closed),
        hit = open.length === 1 ? open[0] : same.length === 1 ? same[0] : null,
        about = x => ({
          'Company number': `${cc} ${x.no}`,
          Address: x.place,
          Registered: x.since,
          Closed: x.closed === 'yes' ? 'Yes' : x.closed,
          ...x.facts,
        });
      if (!hit) {
        for (const x of same.slice(0, 4))
          items.push(may('org', `${x.name} (${land} ${x.no})`, about(x), x.url, { by: src, at: x.at }));
        notes.push(
          same.length
            ? `${land}: ${same.length} companies have this name.`
            : `${land}: none with exactly this name${r.total ? `, ${num(r.total)} similar` : ''}.`,
        );
        return;
      }
      // a company of the same name in another country may be a different one, so it stands on its own
      const label = `${hit.name} (${land} ${hit.no})`,
        on = { kind: 'org', label };
      items.push(may('org', label, about(hit), hit.url, { by: src, at: hit.at }));
      const people = [...(hit.people || []), ...((hit.more && (await t.soft(src + ', people', hit.more()))) || [])];
      for (const p of people.slice(0, 15))
        items.push({
          kind: p.kind || 'person',
          label: p.label,
          rel: p.rel || `has officer (${(p.role || 'role not given').toLowerCase()})`,
          c: 3,
          on,
          by: src,
          facts: p.facts,
        });
      const w = hit.web && siteOf(hit.web);
      if (w) items.push({ kind: w[0], label: w[1], rel: 'website', c: 3, on, by: src });
      notes.push(`${land}: found${people.length > 15 ? `, with 15 of ${people.length} officers` : ''}.`);
    }),
  );
  if (!answers) throw Object.assign(new Error('None of the company registers answered.'), { failed: t.failed });
  return { items, note: `${notes.sort().join(' ')} ${items.some(i => i.rel === 'may be') ? PICK : ''}`.trim() };
}

/* ---- who sits on whose board ---- */
export async function littlesis(n, t = tools()) {
  const L = 'https://littlesis.org/api/entities',
    want = n.kind === 'person' ? 'Person' : 'Org',
    of = x => ({ id: x.id, url: x.links?.self, ...x.attributes }),
    known = /^\d+$/.exec(n.facts?.['LittleSis number'] || '')?.[0],
    about = x => ({ Described: x.blurb, 'LittleSis number': String(x.id) });
  let hit;
  if (known) hit = of((await t.ask('LittleSis', `${L}/${known}`)).data);
  else {
    const all = (await t.ask('LittleSis', `${L}/search?q=${Q(n.label)}`)).data.map(of).filter(x => x.primary_ext === want),
      same = all.filter(x =>
        [x.name, ...(x.aliases || [])].some(l => (want === 'Org' ? sameOrg(l, n.label) : norm(l) === norm(n.label))),
      );
    if (!all.length) return { note: 'Not in LittleSis, which mostly covers US business and politics.' };
    if (same.length !== 1)
      return {
        items: (same.length ? same : all)
          .slice(0, 5)
          .map(x => may(n.kind, `${x.name} (${x.blurb || 'LittleSis ' + x.id})`, about(x), x.url)),
        note: `${same.length ? `${same.length} entries have this name` : 'No entry has exactly this name; the closest are shown'}. ${PICK}`,
      };
    hit = same[0];
  }
  const r = await t.ask('LittleSis', `${L}/${hit.id}/connections?category_id=1`),
    l = r.data.map(of);
  return {
    facts: about(hit),
    items: l.slice(0, 20).map(x => ({
      kind: x.primary_ext === 'Person' ? 'person' : 'org',
      label: x.name,
      rel: 'holds or held a position with',
      back: want === 'Org',
      c: 2,
      facts: { Described: x.blurb },
      url: x.url,
    })),
    note: `${l.length ? `${plural(l.length, 'person or body', 'people and bodies')} with a position there${(r.meta?.pageCount || 1) > 1 ? ' (the first page of more)' : ''}.` : 'No positions are recorded.'} LittleSis is written by volunteers and does not say here whether a position is still held. Text: LittleSis, CC BY-SA 4.0.`,
  };
}
