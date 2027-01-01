import { snap } from '../core/net.js';
import { num, usd, day, plural, regionName } from '../core/dom.js';
import { STATES } from '../core/geo.js';
import { Q, tools, list, stopped } from './ask.js';
import { agree, bare, differ, inFull, keyOf, oneOff, siteOf, words as norm } from './kinds.js';
import { british, namedBy, readings } from './readings.js';
// Companies and people in public registers.
/* Names repeat. When a source has more than one entry that fits, or none that fits exactly, nothing is written on the item:
   each entry becomes an item of its own, linked with "may be". Joining the right one to the item settles it, because the
   entry's number is then known and used from then on. */
export const may = (kind, label, facts, url, more) => ({ kind, label, rel: 'may be', c: 1, facts, url, ...more });
export const PICK = 'Join the right one to this item (select both, then Merge) and run the lookup again.';
/** The same for an entry whose details contradict the item, or of which only the name agrees. why: “born 1961 and 1984” or ''. */
export const notThis = (kind, why) =>
  why
    ? `${kind === 'person' ? 'The person of this name there is somebody else' : 'The one of this name there is another one'}, as far as is known: ${why}. Nothing was written on this item. The other one is added as “may be”, in case a detail is wrong.`
    : `Only the name agrees, so nothing was written on this item. The entry is added as “may be”. ${PICK}`;
/** Whether two company names are the same apart from the legal form. */
export const sameOrg = (a, b) => norm(a) === norm(b) || bare(a) === bare(b);

/* Sanctions rows: [list, name, type, programme, other names, record number, identifiers, details, also].
   also: the same party on other lists, [[list, record number, programme]] */
const LISTS = {
  US: ['US sanctions list (OFAC SDN)', id => 'https://sanctionssearch.ofac.treas.gov/Details.aspx?id=' + id],
  'US other': [
    'US other sanctions lists (OFAC, not fully blocked)',
    id => 'https://sanctionssearch.ofac.treas.gov/Details.aspx?id=' + id,
  ],
  UN: ['UN Security Council list', () => 'https://main.un.org/securitycouncil/en/content/un-sc-consolidated-list'],
  UK: [
    'UK sanctions list',
    (id, type) =>
      `https://search-uk-sanctions-list.service.gov.uk/designations/${id}/${{ individual: 'Individual', vessel: 'Ship' }[type] || 'Entity'}`,
  ],
  // a record has a number for people and one for its address: "EU.1168.77 (2700)"
  EU: ['EU sanctions list', id => 'https://data.europa.eu/apps/eusanctionstracker/subjects/' + (/\((\d+)\)/.exec(id)?.[1] || '')],
};
/** Every list a row is on: [[list, record number, programme]], the main one first. */
export const listsOf = r => [[r[0], r[5], r[3]], ...(r[8] || [])];
const OFFICE = { US: 'OFAC', 'US other': 'OFAC', UN: 'UN', UK: 'UK Foreign Office', EU: 'European Commission' };
const listName = l => LISTS[l]?.[0] || l,
  numberOf = id => String(id || '').replace(/ \(\d+\)$/, '');
const FORM_APART = 'Full name, apart from the kind of company';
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
      const all = [r[1], ...(r[4] || [])],
        split = n => norm(n).split(' ').map(british),
        // “Haqqani Network (HQN)” is found by its name alone, and by HQN
        read = r[2] === 'entity' ? all.map(n => readings(n)) : [],
        full = [...all, ...read.flatMap(o => [...o.lead, ...o.also])],
        // “Tupolev Public Joint Stock Company” is found as Tupolev. [words, how, whether the sort of company is left out]
        own = r[2] === 'entity' ? full.map(n => [namedBy(n).map(british), FORM_APART, true]) : [];
      return [
        ...full.map(n => [split(n), 'Full name']),
        ...own.filter(([w], i) => w.join(' ') !== split(full[i]).join(' ')),
        ...read.flatMap(o => o.short).map(n => [split(n), 'Short form in its name']),
      ].map(([w, how, apart]) => [w, how, apart, w.join('')]);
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
    return r
      ? `${r[1]}, on the ${listsOf(r)
          .map(x => listName(x[0]))
          .join(', ')}`
      : '';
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
        `Same ${{ Site: 'website', Email: 'email address', Phone: 'phone number', Tail: 'tail number', 'Company-IMO': 'IMO number of a company' }[t] || t + (/^(IMO|MMSI)$/.test(t) ? ' number' : /^(Call sign|Mode S)$/.test(t) ? '' : ' address')}`,
      );
  /* names */
  const byName = !m && !/^(crypto|email|domain|phone)$/.test(kind),
    asked = byName ? norm(label).split(' ').filter(Boolean).map(british) : [],
    named = byName ? namedBy(label).map(british) : [],
    [askedAsOne, namedAsOne] = [asked.join(''), named.join('')],
    longer = []; // names that have the one word which was asked for, and others
  if (asked.length)
    data.forEach((r, i) => {
      for (const [w, how, apart, asOne] of names[i]) {
        const q = apart ? named : asked;
        // one list writes “T-Bank” and another “TBank”
        if (w.length !== q.length && asOne.length > 3 && asOne === (apart ? namedAsOne : askedAsOne))
          put(r, 3.9, 'Full name, apart from a space or a hyphen');
        if (q.every(x => w.includes(x))) {
          if (w.length === q.length) return put(r, /^Full/.test(how) ? 4 : 3, how);
          if (q.length > 1) put(r, 3, 'Every word of the name you gave');
        } else if (q.length > 1 && w.length > 1 && q.every(x => w.some(y => x === y || (x.length > 4 && oneOff(x, y)))))
          put(r, 2, 'Nearly the same spelling');
      }
      if (named.length === 1 && named[0].length > 2 && names[i].some(([w]) => w.includes(named[0]))) longer.push(r[1]);
    });
  const hits = [...out].sort((a, b) => b[1][0] - a[1][0]),
    sure = hits.filter(h => h[1][0] === 5).length,
    dates = ['US', 'UN', 'UK', 'EU'].filter(l => !parts || l in parts).map(l => [l, parts?.[l] || updated]),
    // one date for all lists, and apart from it those that are older
    newest = Math.max(...dates.map(x => +new Date(x[1]))),
    old = dates.filter(x => newest - +new Date(x[1]) > 864e5 || Date.now() - +new Date(x[1]) > 3 * 864e5),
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
  else if (longer.length)
    notes.push(
      `No entry is called just “${label.trim()}”, but the word “${named[0]}” is in ${longer.length === 1 ? 'a longer name' : `${num(longer.length)} longer names`} on the lists: ${list(longer.map(n => `“${n}”`))}. Look for the whole name to see an entry.`,
    );
  else notes.push(`Not found. Checked ${what}. A different spelling or a missing number can hide a match.`);
  if (hits.length > 12) notes.push(`${hits.length} matches, the closest 12 are shown.`);
  const own = dates.map(x => 'the ' + x[0]);
  notes.push(
    `The lists of ${own.slice(0, -1).join(', ')} and ${own.at(-1)} are copied here every day, last on ${day(newest)}.${old.length ? ` Older than usual: ${old.map(x => `${x[0]} of ${day(x[1])}`).join(', ')}.` : ''} Lists of other countries, such as Switzerland and Canada, are not included.`,
  );
  return {
    items: hits.slice(0, 12).map(([r, [c, how]]) => ({
      kind: 'list',
      label: `${r[0]}: ${r[1]}`,
      rel: c === 5 ? 'is on' : 'same name on',
      c: c === 5 ? 3 : 1,
      by: OFFICE[r[0]],
      facts: {
        // one list may have somebody twice, for two reasons
        [r[8] ? 'Lists' : 'List']: [...new Set(listsOf(r).map(x => listName(x[0])))].join('; '),
        Type: r[2],
        Programme: [...new Set(listsOf(r).map(x => (r[8] ? `${x[2]} (${x[0]})` : x[2])))].join('; '),
        'Record number': listsOf(r)
          .map(x => (r[8] ? `${x[0]} ${numberOf(x[1])}` : numberOf(x[1])))
          .join('; '),
        Details: r[7],
        'Numbers and addresses': (r[6] || []).slice(0, 6).join('; '),
        'Also known as': (r[4] || []).slice(0, 6).join('; '),
        Match: how,
      },
      url: LISTS[r[0]]?.[1](r[5], r[2]),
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
/**
 * Who has a website, from the entries in Wikidata that name it as their official website.
 * Gives null when there is none, else { said: 'BBC, British public broadcaster', owners: [names], items, url }.
 */
export async function siteOwner(name, t) {
  const host = name.replace(/^www\./, '').toLowerCase(),
    at = v => {
      try {
        const u = new URL(v);
        return u.pathname + u.search === '/' ? u.hostname.replace(/^www\./, '').toLowerCase() : '';
      } catch {
        return '';
      }
    },
    // the search knows addresses only as a whole, so every way to write it is asked for
    ways = ['https', 'http'].flatMap(p => ['www.' + host, host].flatMap(h => [`P856=${p}://${h}/`, `P856=${p}://${h}`])),
    found = (
      await WD(t, { action: 'query', list: 'search', srlimit: 20, srprop: '', srsearch: `haswbstatement:"${ways.join('|')}"` })
    ).query?.search;
  if (!found?.length) return null;
  const ids = found.map(x => x.title).filter(x => /^Q\d+$/.test(x)),
    e = ids.length
      ? (await WD(t, { action: 'wbgetentities', ids: ids.join('|'), props: 'claims|labels|descriptions', languages: 'en|mul' }))
          .entities
      : {},
    now = (x, p) => {
      const l = (x.claims?.[p] || []).filter(c => c.rank !== 'deprecated' && c.mainsnak.datavalue && !c.qualifiers?.P582),
        best = l.filter(c => c.rank === 'preferred');
      return (best.length ? best : l).map(c => c.mainsnak.datavalue.value);
    },
    size = x => Object.values(x.claims || {}).reduce((n, l) => n + l.length, 0),
    all = ids
      .map(i => e[i])
      .filter(x => x && !x.missing && now(x, 'P856').some(v => at(v) === host))
      .sort((a, b) => size(b) - size(a));
  if (!all.length) return null;
  const x = all[0],
    label = y => y?.labels?.en?.value || y?.labels?.mul?.value || '',
    // owned by, run by, part of; the first that is there
    by =
      ['P127', 'P137', 'P749']
        .map(p =>
          now(x, p)
            .map(v => v.id)
            .filter(Boolean),
        )
        .find(l => l.length) || [],
    // without these the entry itself is still worth telling
    names = by.length
      ? (
          await t.soft(
            'Wikidata',
            WD(t, { action: 'wbgetentities', ids: by.slice(0, 6).join('|'), props: 'labels', languages: 'en|mul' }),
          )
        )?.entities || {}
      : {},
    owners = by.map(i => label(names[i])).filter(Boolean),
    // a thing with a head office, staff or a legal form is an organisation; others are works, such as an encyclopedia
    firm = ['P159', 'P1128', 'P1454', 'P1278', 'P452'].some(p => x.claims?.[p]),
    me = label(x) || x.id,
    what = x.descriptions?.en?.value,
    url = 'https://www.wikidata.org/wiki/' + x.id;
  return {
    said: `${me}${what ? `, ${what}` : ''}${owners.length ? `. ${firm ? 'Owned' : 'Run or owned'} by ${list(owners, 3)}` : ''}`,
    owners,
    items: [
      firm && {
        kind: 'org',
        label: me,
        rel: 'official website of',
        c: 2,
        url,
        facts: { Described: what, 'Wikidata number': x.id },
      },
      ...(firm ? [] : owners.slice(0, 3).map(o => ({ kind: 'org', label: o, rel: 'run or owned by', c: 2, url }))),
    ].filter(Boolean),
    url,
    more: all.length - 1,
  };
}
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
    me = { kind: person ? 'person' : 'org', facts: n.facts || {} },
    // an entry can give two dates or several numbers: the one that the item has is taken, else the first
    best = (l, name) => l.find(v => v && agree(me, { kind: me.kind, facts: { [name]: v } })) || l[0],
    about = x => ({
      Described: x.descriptions?.en?.value,
      ...(person && { Born: best(val(x, 'P569').map(wdDate), 'Born'), Died: wdDate(val(x, 'P570')[0]) }),
      'Wikidata number': x.id,
      Wikipedia: x.sitelinks?.enwiki && 'https://en.wikipedia.org/wiki/' + encodeURI(x.sitelinks.enwiki.title.replace(/ /g, '_')),
    }),
    numbers = x => !person && { LEI: best(val(x, 'P1278'), 'LEI'), 'SEC number': best(val(x, 'P5531'), 'SEC number') },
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
  /* A name can belong to several. What the item says already, such as the year of birth or a number, decides between them, and rules
     out an entry that contradicts it. */
  const several = (name, l) => Object.fromEntries(l.filter(Boolean).map((v, i) => [i ? `${name} (${i + 1})` : name, v])),
    dates = (x, p) =>
      val(x, p)
        .filter(v => !(v.precision < 9)) // a decade is no year
        .map(wdDate),
    self = x => ({
      kind: me.kind,
      facts: person
        ? { ...several('Born', dates(x, 'P569')), ...several('Died', dates(x, 'P570')) }
        : { ...several('LEI', val(x, 'P1278')), ...several('SEC number', val(x, 'P5531')) },
    }),
    agreed = known ? [] : exact.filter(x => agree(me, self(x))),
    against = known ? [] : exact.filter(x => differ(me, self(x))),
    able = agreed.length ? agreed : exact.filter(x => !against.includes(x));
  let hit = able.length === 1 ? able[0] : null;
  if (!hit && !person && able.length > 1) {
    const [a, b] = [...able].sort((x, y) => size(y) - size(x));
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
          // its own number tells it from this one. An equal one would say that it is this one, and that is for the reader to say
          { ...about(x), ...(!agree(me, self(x)) && numbers(x)) },
          'https://www.wikidata.org/wiki/' + x.id,
        ),
      );
  if (!hit && !able.length && against.length)
    return {
      items: others(against, 6),
      note:
        against.length > 1
          ? `The ${against.length} entries of this name are others, as far as is known: ${differ(me, self(against[0]))}. They are added as “may be”, in case a detail is wrong.`
          : notThis(me.kind, differ(me, self(against[0]))),
    };
  if (!hit)
    return {
      items: others(able.length ? able : all, 6),
      note: `${able.length ? `${able.length} entries have this name${against.length ? `, without ${against.length} that cannot be this one (${differ(me, self(against[0]))})` : ''}` : 'No entry has exactly this name; the closest are shown'}. ${PICK}`,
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
  const more = able.length - 1;
  if (more > 0) items.push(...others(able, 4));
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
            ...numbers(hit),
          }),
    },
    note: [
      known
        ? 'Read from the entry chosen earlier.'
        : more > 0
          ? `Taken from the fullest of ${able.length} entries with this name; the others are added as “may be”.`
          : agreed.length
            ? `Matched by name and ${person ? 'date of birth' : 'number'}.`
            : `Matched by name. Check that it is the right one.${against.length ? ` Not ${plural(against.length, 'other')} of this name (${differ(me, self(against[0]))}).` : ''}`,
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
/* Registers whose numbers the company registers in registers.js use as well: with one of them the right company is read there. */
const HOME = {
  RA000189: ['FR', s => s.replace(/\s/g, '')],
  RA000472: ['NO', s => s.replace(/\s/g, '')],
  RA000188: ['FI'],
  RA000163: ['CZ'],
  RA000484: ['PL'],
  RA000681: ['BR', s => s.replace(/\D/g, '')],
  RA000548: ['CH'],
  RA000549: ['CH'],
};
/* The parts of a country that have a company law or a register of their own, by their ISO code: all that the register of legal
   entity numbers used on 2027-01-01, and the other parts of the same countries. */
const PARTS = {
  US: STATES,
  ...Object.fromEntries(
    `CA AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NL Newfoundland and Labrador|NS Nova Scotia|NT Northwest Territories|NU Nunavut|ON Ontario|PE Prince Edward Island|QC Quebec|SK Saskatchewan|YT Yukon
AE AJ Ajman|AZ Abu Dhabi|DU Dubai|FU Fujairah|RK Ras Al Khaimah|SH Sharjah|UQ Umm Al Quwain
AU ACT Australian Capital Territory|NSW New South Wales|NT Northern Territory|QLD Queensland|SA South Australia|TAS Tasmania|VIC Victoria|WA Western Australia
GB ENG England|EAW England and Wales|NIR Northern Ireland|SCT Scotland|WLS Wales
BE BRU Brussels|VLG Flanders|WAL Wallonia
KN K Saint Kitts|N Nevis
MY 14 Kuala Lumpur|15 Labuan|16 Putrajaya
PT 20 Azores|30 Madeira`
      .split('\n')
      .map(l => [
        l.slice(0, 2),
        Object.fromEntries(
          l
            .slice(3)
            .split('|')
            .map(x => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)]),
        ),
      ]),
  ),
};
/** "US-DE" -> "Delaware, United States", "CA-ON" -> "Ontario, Canada" */
export const law = code => {
  const [cc, part] = String(code || '').split('-'),
    land = regionName(cc),
    name = PARTS[cc]?.[part];
  // Hong Kong is written HK-HK
  return !part || part === cc ? land : name ? `${name}, ${land}` : `a part of ${land} with the code ${part}`;
};
/* Three letters for a country, as US registers write them. */
const THREE = Object.fromEntries(
  'AUSAU AUTAT BELBE BHSBS BMUBM BRABR CANCA CHECH CHNCN COLCO CYMKY CYPCY DEUDE DNKDK ESPES FINFI FRAFR GBRGB GRBGB GUMGU HKGHK INDIN IRLIE ISRIL ITAIT JPNJP KORKR LUXLU MEXMX MHLMH MLTMT MYSMY NLDNL NORNO NZLNZ PAKPK PANPA PHLPH PRIPR SGPSG SWESE TCATC TWNTW USAUS VGBVG VIRVI'
    .split(' ')
    .map(x => [x.slice(0, 3), x.slice(3)]),
);
/** The law a company was set up under, as the registers of US states write it: "DE", "DELAWARE", "ON", "JPN" or "ENGLAND". */
export const stateLaw = v => {
  const s = String(v || '').trim(),
    up = s.toUpperCase();
  if (STATES[up]) return law('US-' + up);
  // the other provinces have the letters of a country: NL is the Netherlands too
  if (/^(?:AB|BC|MB|NB|NS|ON|QC)$/.test(up)) return law('CA-' + up);
  if (THREE[up]) return regionName(THREE[up]);
  for (const cc of ['US', 'CA'])
    for (const [k, name] of Object.entries(PARTS[cc])) if (name.toUpperCase() === up) return law(`${cc}-${k}`);
  if (/^[A-Z]{2,4}$/.test(s)) return `${s} (a code that only the register knows)`;
  return s === up ? s.toLowerCase().replace(/(?<![\p{L}'’])\p{L}/gu, c => c.toUpperCase()).replace(/ (Of|And|The) /g, x => x.toLowerCase()) : s; // prettier-ignore
};
const homeNumber = e => {
  const [cc, same = s => s] = HOME[e.registeredAt?.id] || [];
  return cc && e.registeredAs ? `${cc} ${same(e.registeredAs)}` : '';
};
export async function gleif(n, t = tools()) {
  const G = 'https://api.gleif.org/api/v1/lei-records',
    known = /^[A-Z0-9]{18}\d\d$/.exec(n.facts?.LEI || '')?.[0],
    named = x => [x.attributes.entity.legalName, ...(x.attributes.entity.otherNames || [])].map(y => y.name),
    head = x => {
      const a = x.attributes.entity.headquartersAddress;
      return [a.city, a.country === 'US' && STATES[a.region?.slice(3)], regionName(a.country)].filter(Boolean).join(', ');
    },
    // the legal name can be in any script, and the English one then stands beside it
    english = ({ attributes: { entity: e } }) =>
      /^en/.test(e.legalName.language || 'en') ? '' : e.otherNames?.find(o => /^en/.test(o.language || ''))?.name || '',
    about = x => ({
      'Legal name': x.attributes.entity.legalName.name,
      'Name in English': english(x),
      LEI: x.id,
      'Company number': homeNumber(x.attributes.entity),
      'Registered in': law(x.attributes.entity.jurisdiction),
      'Entity status': x.attributes.entity.status === 'ACTIVE' ? 'Active' : x.attributes.entity.status?.toLowerCase(),
      Registered: x.attributes.entity.creationDate ? day(x.attributes.entity.creationDate) : '',
    });
  let x,
    how = 'Read by legal entity number.';
  if (known) x = (await t.or404(t.ask('GLEIF', `${G}/${known}`)))?.data;
  if (!x) {
    how = 'Matched by name. Check that it is the right one.';
    /* The register only finds names that hold every word of the question, and it writes the legal form in its own way: "Siemens
       Aktiengesellschaft", or the name in another script with the English one beside it. So it is asked in several ways. */
    const short = core(n.label),
      ask = q => t.ask('GLEIF', `${G}?page[size]=100&filter[entity.names]=${Q(q)}`),
      ways = [...new Set([n.label, ...inFull(n.label).map(f => `${short} ${f}`), short])],
      r = await Promise.all(ways.map((q, i) => (i ? t.soft('GLEIF (another way to write the name)', ask(q)) : ask(q)))),
      all = [...new Map(r.flatMap(y => y?.data || []).map(a => [a.id, a])).values()],
      exact = all.filter(a => named(a).some(l => sameOrg(l, n.label))),
      active = exact.filter(a => a.attributes.entity.status === 'ACTIVE'),
      // of several with this name, the one that is written exactly like it
      twin = active.filter(a => named(a).some(l => keyOf('org', l) === keyOf('org', n.label)));
    x = exact.length === 1 ? exact[0] : active.length === 1 ? active[0] : twin.length === 1 && short !== n.label ? twin[0] : null;
    if (!x) {
      // Wikidata holds the number of most large companies, also of those with another name in the register
      const lei = (await t.soft('Wikidata', wikidata(n, false, t)))?.facts?.LEI;
      if (lei) x = all.find(a => a.id === lei) || (await t.soft('GLEIF', t.or404(t.ask('GLEIF', `${G}/${Q(lei)}`))))?.data;
      if (x) how = `Found through the number that Wikidata has for ${short}. Check that it is the right one.`;
    }
    if (!x && !all.length) return { note: 'No legal entity number under this name.' };
    if (!x)
      return {
        items: (active.length ? active : exact.length ? exact : all)
          .slice(0, 6)
          .map(a => may('org', `${named(a)[0]} (${head(a)})`, about(a), 'https://search.gleif.org/#/record/' + a.id)),
        note: `${exact.length ? `${exact.length} legal entities have this name` : 'No legal entity has exactly this name; the closest are shown'}. ${PICK}`,
      };
  }
  const c = known ? 3 : 2,
    items = [{ kind: 'place', label: head(x), rel: 'legal head office', c }],
    kin = (a, rel) => ({
      kind: 'org',
      label: english(a) || a.attributes.entity.legalName.name,
      rel,
      c,
      facts: {
        LEI: a.id,
        'Company number': homeNumber(a.attributes.entity),
        'Registered in': law(a.attributes.entity.jurisdiction),
        'Legal name': english(a) ? a.attributes.entity.legalName.name : '',
      },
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
      how,
      !direct?.data && !t.failed.length ? 'It has not reported a parent company.' : '',
      total > 15 ? `${total} daughter companies are reported, 15 are shown.` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/* ---- US stock market ---- */
async function secNumber(n, t) {
  const own = String(n.facts?.['SEC number'] || '').replace(/\D/g, '');
  if (own) return +own;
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
    f = r.filings.recent,
    since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10),
    // forms 3, 4 and 5: directors, officers and large owners report what they hold, buy and sell
    trades = f.form.filter((x, i) => /^[345](\/A)?$/.test(x) && f.filingDate[i] >= since).length;
  return {
    facts: {
      'SEC number': String(cik),
      'Name at the SEC': r.name,
      'Trades as': r.tickers?.join(', '),
      'Business type (SEC)': r.sicDescription,
      // it writes "DE" in both fields for a US state
      'Incorporated in':
        (STATES[r.stateOfIncorporation] && law('US-' + r.stateOfIncorporation)) ||
        r.stateOfIncorporationDescription ||
        r.stateOfIncorporation,
      'Former names': r.formerNames?.map(x => x.name).join(', '),
      'Insider trading reports, last 12 months': num(trades),
      'Insiders, on the SEC’s own page': ownPage(cik),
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
    note: 'The six newest reports are added. The names of directors and other insiders stand on a page of the SEC that only opens for people, so there is a link to it.',
  };
}

/* ---- US government contracts ---- */
/** "The Boeing Company" -> "Boeing": the search looks for these letters inside the registered names. */
export const core = s =>
  s
    .replace(/^the\s+/i, '')
    .replace(/([\s,]+(incorporated|inc|llc|llp|ltd|limited|corporation|corp|company|co|gmbh|plc|ag|sa|nv|bv|lp)\b\.?)+$/i, '')
    .replace(/\s+(&|and)$/i, '') // "JPMorgan Chase & Co."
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

/* ---- who sits on whose board ---- */
export async function littlesis(n, t = tools()) {
  const L = 'https://littlesis.org/api/entities',
    want = n.kind === 'person' ? 'Person' : 'Org',
    of = x => ({ id: x.id, url: x.links?.self, ...x.attributes }),
    known = /^\d+$/.exec(n.facts?.['LittleSis number'] || '')?.[0],
    about = x => ({ Described: x.blurb?.trim(), 'LittleSis number': String(x.id) });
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
      facts: { Described: x.blurb?.trim() },
      url: x.url,
    })),
    note: `${
      !l.length
        ? 'No positions are recorded.'
        : (want === 'Org'
            ? `${plural(l.length, 'person or body', 'people and bodies')} with a position there`
            : `${plural(l.length, 'company or body', 'companies and bodies')} where this person has or had a position`) +
          ((r.meta?.pageCount || 1) > 1 ? ' (the first page of more).' : '.')
    } LittleSis is written by volunteers and does not say here whether a position is still held. Text: LittleSis, CC BY-SA 4.0.`,
  };
}
