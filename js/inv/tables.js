import * as G from './model.js';
import { M, KINDS, kindName, guess } from './model.js';
import { countryOf, isFirm, isNamed, numbersOf } from './kinds.js';
import { parseCoords } from '../core/coords.js';
// Any table as items and links: the rows of a file, what stands above its columns, what each column is, and the case that comes of it.
// Nothing is left out without a word: what has no place of its own becomes a detail, and rows of one name are put together.
export const MOST = 5000, // items in one go
  LINKS = 20000, // links in one go
  WIDE = 300; // columns
export const byFile = name => `the file “${name}”`;

/* ---- reading ---- */
/** A table as rows of cells. The sign between the cells is worked out from the first lines. */
export function rowsOf(text) {
  let t = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), // a line can also end the way it does on old Macs
    sign = /^sep=(.)\n/i.exec(t)?.[1]; // Excel can say it itself
  if (sign) t = t.slice(t.indexOf('\n') + 1);
  const read = (s, most = Infinity) => {
    const rows = [];
    let row = [],
      cell = '',
      i = 0,
      open = 0; // quotes that nobody closed
    const end = () => {
      // an apostrophe that keeps a spreadsheet from taking a text for a formula is no part of it
      row.push(cell.trim().replace(/^'(?=\s*[=+\-@])/, ''));
      cell = '';
    };
    for (; i < t.length && rows.length < most; i++) {
      const c = t[i];
      if (c === '"' && !cell.trim() && open < 20) {
        const from = i;
        cell = '';
        for (i++; i < t.length; i++)
          if (t[i] !== '"') cell += t[i];
          else if (t[i + 1] === '"') cell += t[i++];
          else break;
        // never closed, or only by the quote of a cell some lines on: then it is a sign like any other, and not all of this one cell
        if (i < t.length && (!cell.includes('\n') || [s, '\n', ''].includes(/[^ ]|$/.exec(t.slice(i + 1, i + 40))[0]))) continue;
        cell = '"';
        i = from;
        open++;
      } else if (c === s) end();
      else if (c === '\n') {
        end();
        rows.push(row);
        row = [];
      } else cell += c;
    }
    if (rows.length < most && (cell || row.length)) {
      end();
      rows.push(row);
    }
    return rows.filter(r => r.some(Boolean));
  };
  if (!sign) {
    // the right one cuts every line into as many cells, and into more than one
    const worth = s => {
      const l = read(s, 30).map(r => r.length),
        most = Math.max(0, ...l);
      return most < 2 ? 0 : (l.filter(n => n === most).length / l.length) * 100 + Math.min(most, 50);
    };
    [sign] = [',', ';', '\t', '|'].map(s => [s, worth(s)]).sort((a, b) => b[1] - a[1])[0];
  }
  return read(sign);
}

/* ---- what the columns are ---- */
export const ROLES = {
  name: 'Name of the item',
  kind: 'Kind of the item',
  note: 'Note',
  url: 'Web page about it',
  lat: 'Latitude',
  lon: 'Longitude',
  to: 'Name of what it is linked to',
  tokind: 'Kind of that',
  rel: 'What the link says',
  by: 'Who says so',
  fact: 'A detail of the item',
  relfact: 'A detail of the link',
  tofact: 'A detail of what it is linked to',
  '': 'Leave out',
};
/** Several columns can be details, and only one of them each of the others. */
export const isDetail = r => !r || /fact$/.test(r);
const PEOPLE =
    /^(director|chair(man|woman|person)?|president|ceo|cfo|(co-?)?founder|officer|secretary|manager|managing director|board member|member|employee|spouse|geschäftsführer|gesellschafter|inhaber|vorstand|dirigeant|administrateur|gérant|name of (director|officer|owner))s?$/i,
  HEADS = {
    name: /^(name|label|title|entity|item|node|from|source|company|organi[sz]ation|person|full ?name|website|domain|vessel|ship|von|firma|titel|quelle|nom|nombre|nome)$/i,
    kind: /^(kind|type|category|class|entity ?type|from ?(kind|type)|source ?type|art|typ|kategorie)$/i,
    note: /^(notes?|comments?|remarks?|description|notiz|bemerkung|kommentar|beschreibung)$/i,
    url: /^(url|link|page|web ?page|web ?site|source ?url|adresse im netz)$/i,
    lat: /^(lat|latitude|breite|breitengrad|y)$/i,
    lon: /^(lon|lng|long|longitude|länge|längengrad|x)$/i,
    to: new RegExp(
      `${PEOPLE.source}|^(to|target|linked ?to|connected ?to|related ?to|parent( ?company)?|(owned|controlled) ?by|(beneficial ?)?owner|share ?holder|subsidiary|employer|operator|registrant|nach|zu|ziel|mutter(gesellschaft)?|tochter(gesellschaft)?|actionnaire)s?$`,
      'i',
    ),
    tokind: /^(to|target) ?(kind|type)$/i,
    rel: /^(relation(ship)?|rel|link|link ?type|edge|edge ?label|interaction|role|beziehung|rolle)$/i,
    by: /^(sources?|who says so|according to|reference|quellen?)$/i,
  },
  ENTITY = /^(company|organi[sz]ation|person|vessel|ship|firma|unternehmen)$/i,
  // what else stands above columns
  COLUMN =
    /^(id|nr\.?|no\.?|number|nummer|date|datum|day|year|jahr|time|country|land|pays|city|town|ort|sitz|stadt|state|region|address|adresse|street|post ?code|zip|phone|telephone|telefon|mobile|e-?mail|ip|ip address|born|birthday|dob|geboren|nationality|occupation|founded|established|incorporated|gründung|status|amount|betrag|value|weight|currency|position|tags?|flag|imo|mmsi|lei|industry|sector|since|until|start|end|appointed|resigned|stake|shares?|percent|owned)$|[\s_-]no\.$|^(company|reg(istration)?|register|tax|vat|serial|account|phone|licen[cs]e|imo|mmsi) no$|[\s_-](name|number|nr|id|code|date|type|kind|address|country|city|status|url|link|e-?mail|phone)$|^(date|place|year|country|name|number) of \p{L}+|(name|nummer|datum|adresse)$/iu,
  // details that are more often about a link than about an item
  LINKISH =
    /^(since|from|until|start(ed| ?date)?|end(ed| ?date)?|(date )?(appointed|resigned|joined|left)( ?on)?|(appointment|resignation) ?date|(share ?holding|stake|shares?|ownership|percent(age)?|amount|sum|value|weight|anteil|betrag|gewicht|seit|bis|%)( ?\(.*\)| ?%)?)$/i,
  OFPERSON = /^(born|dob|birth ?(date|year|day)|(date|year|place) ?of ?birth|nationality|occupation|geboren|geburts(datum|jahr)|died)$/i; // prettier-ignore
/** A first guess what each column is. heads: what stands above them. */
export function rolesOf(heads, rows) {
  const used = new Set(),
    // a person and a company in one row belong together, also when nothing says so
    two = heads.flatMap((x, i) => (ENTITY.test(x) ? [i] : [])),
    second = heads.some(x => HEADS.to.test(x)) ? -1 : (two[heads.some(x => HEADS.name.test(x) && !ENTITY.test(x)) ? 0 : 1] ?? -1),
    // in a list of links, “Source” is where a link begins and “Link” what it says; else one is who says so and the other a page
    links = second >= 0 || heads.some(x => HEADS.to.test(x)),
    web = i => rows.slice(0, 20).some(r => /^https?:\/\//i.test(r[i] || '')),
    out = heads.map((x, i) => {
      if (i === second) return 'to';
      const order = ['to', 'tokind', 'kind', 'lat', 'lon', links ? 'rel' : 'url', links ? 'url' : 'rel', 'note', ...(links ? ['name', 'by'] : ['by', 'name'])]; // prettier-ignore
      let r = order.find(k => HEADS[k].test(x) && !used.has(k)) || 'fact';
      if (r === 'url' && !web(i)) r = 'fact';
      if (r === 'rel' && !links) r = 'fact';
      if (r !== 'fact') used.add(r);
      return r;
    });
  // one of them has to be the name: the first that is a text and differs from row to row
  if (!used.has('name')) {
    const differ = i => new Set(rows.slice(0, 200).map(r => r[i])).size / Math.min(200, rows.length || 1),
      words = i => rows.slice(0, 20).some(r => /\p{L}/u.test(r[i] || '')),
      l = heads.map((_, i) => i).filter(i => ['fact', 'by', 'url'].includes(out[i]) && rows.some(r => r[i])),
      i = l.find(i => words(i) && differ(i) > 0.6) ?? l.find(words) ?? l[0];
    if (i != null) out[i] = 'name';
    else if (used.has('to')) out[out.indexOf('to')] = 'name';
  }
  return detailsOf(heads, rows, out);
}
/**
 * Whose details the columns hold that are one: of the item, of the link, or of what it is linked to. only: the columns that nobody has
 * decided about, or all of them.
 */
export function detailsOf(heads, rows, roles, only = () => true) {
  const [name, to] = [roles.indexOf('name'), roles.indexOf('to')],
    out = [...roles];
  if (name < 0) return out;
  const begins = (x, i) => heads[i] && x.toLowerCase().startsWith(heads[i].toLowerCase() + ' '),
    // Source and Target: a row is a link and nothing else
    edges = to >= 0 && /^(from|source|von)$/i.test(heads[name]) && /^(to|target|nach|zu|ziel)$/i.test(heads[to]),
    // one name that stands in several rows, each time with another value
    varies = i => {
      const had = new Map();
      for (const r of rows) {
        if (!r[name] || !r[i]) continue;
        if (had.has(r[name]) && had.get(r[name]) !== r[i]) return true;
        had.set(r[name], r[i]);
      }
      return false;
    };
  out.forEach((r, i) => {
    if (!r || !isDetail(r) || !only(i)) return;
    const x = heads[i];
    out[i] =
      to < 0 || begins(x, name)
        ? 'fact'
        : begins(x, to) || (PEOPLE.test(heads[to]) && OFPERSON.test(x))
          ? 'tofact'
          : edges || LINKISH.test(x) || varies(i)
            ? 'relfact'
            : 'fact';
  });
  return out;
}
const FIGURE = /^[+-]?[\d.,\s%€$£]+$/,
  /** Something that is written in one way only, such as a number, a date or a web address, and never stands above a column. */
  typed = x => FIGURE.test(x) || ['event', 'url', 'email', 'ip', 'phone', 'domain', 'hash', 'asn', 'crypto', 'cve'].includes(guess(x)), // prettier-ignore
  headish = x => COLUMN.test(x) || Object.values(HEADS).some(q => q.test(x)),
  // these can also be the name of something in a plain list
  EITHER = /^(target|source|owner|title|label|link|page|from|to|node|item|y|x)$/i,
  known = x => !!countryOf(x) || (!headish(x) && ((guess(x) === 'person' && isNamed(x)) || (isFirm(x) && /\s/.test(x))));
/**
 * Whether the first row says what the columns are: { top, sure }. When it cannot be told, the reader is asked to look (sure: false), and
 * the first row counts as one like the others unless something speaks against it.
 */
export function headsIn(rows) {
  const r = (rows[0] || []).map(x => x || ''),
    full = r.map((x, i) => [x, i]).filter(x => x[0]);
  if (rows.length < 2 || !full.length) return { top: false, sure: true };
  const below = i => rows.slice(1, 200).map(x => x[i]).filter(Boolean), // prettier-ignore
    most = (l, f) => l.length > 0 && l.filter(f).length > l.length / 2,
    role = x => PEOPLE.test(x) || HEADS.to.test(x),
    isHead = ([x, i]) => {
      if (x.length > 50 || known(x)) return false;
      const l = below(i);
      // “Company” or “Owner” above others of that kind is one of them
      return headish(x) && !(toKind(x) && most(l, toKind)) && !(role(x) && most(l, role));
    },
    l = full.filter(isHead),
    clear = l.filter(([x]) => !EITHER.test(x)).length;
  if (!clear && full.some(([x]) => typed(x) || known(x))) return { top: false, sure: true };
  if (l.length > full.length / 2 && (clear || l.length > 1)) return { top: true, sure: true };
  // a word above nothing but figures or dates
  const above = full.some(([x, i]) => {
    const l = below(i);
    return l.length > 1 && !/^(\W*|unknown|none|n\/?a|unbekannt)$/i.test(x) && l.filter(typed).length >= l.length * 0.8;
  });
  return { top: clear > 0 || above, sure: false };
}
/** The kind that a word stands for, such as “Company” or “Ship”. */
const WORDS = {
  org: 'organisation organization company companies firm business corporation entity agency ngo bank unternehmen firma organisation',
  person: 'people human individual man woman name personen',
  domain: 'domain site host hostname webseite internet',
  url: 'link web address webpage article uri',
  ip: 'ip ipv4 ipv6 server',
  asn: 'as network asn',
  email: 'e-mail mail emailaddress',
  username: 'user nickname alias handle benutzername',
  account: 'profile social konto',
  phone: 'telephone tel mobile telefon number',
  place: 'location address city town building port ort adresse stadt',
  country: 'nation state land',
  vessel: 'vessel boat ship schiff',
  aircraft: 'plane airplane helicopter flugzeug',
  vehicle: 'car truck auto fahrzeug',
  event: 'meeting incident ereignis',
};
/** What the things in a column are: the heading knows that a ship called “Ever Given” is no person. */
function kindUnder(head, x) {
  const g = guess(x),
    k = PEOPLE.test(head)
      ? 'person'
      : /^(parent|subsidiary|employer|mutter|tochter)/i.test(head)
        ? 'org'
        : /^name$/i.test(head)
          ? ''
          : toKind(head);
  if (!/^(org|person|vessel|aircraft|vehicle|place|country|event)$/.test(k)) return g;
  // a company can be a director, and a web address is one wherever it stands
  return /^(org|person|topic|place|vessel|username|document|country)$/.test(g) && !(k === 'person' && isFirm(x)) ? k : g;
}
export function toKind(t) {
  const s = String(t || '')
    .trim()
    .toLowerCase();
  if (!s) return '';
  return (
    Object.keys(KINDS).find(k => kindName(k).toLowerCase() === s) ||
    Object.keys(WORDS).find(k => KINDS[k] && ` ${WORDS[k]} `.includes(` ${s} `)) ||
    Object.keys(KINDS).find(k => k === s) ||
    ''
  );
}

/* ---- from rows to a case ---- */
export const empty = name => ({ ...G.blank(), name, from: { t: Date.now(), name } });
/** Latitude and longitude from two texts, or null when they say none. */
export function spot(a, b) {
  const one = t => {
      const s = String(t ?? '').trim();
      return s ? +s.replace(/^([+-]?\d+),(\d+)$/, '$1.$2') : NaN;
    },
    good = (x, y) => Math.abs(x) <= 90 && Math.abs(y) <= 180;
  if (good(one(a), one(b))) return [one(a), one(b)];
  const p = a && b && parseCoords(`${a}, ${b}`, { alone: true });
  return p && good(...p) ? [+p[0], +p[1]] : null;
}
/** Words for a kind that say more than the kind itself. */
const NARROW = /^(bank|ngo|agency|server|city|town|building|port|stadt|car|truck|lkw|boat|boot|helicopter|man|woman|site|article)$/i; // prettier-ignore
/* What tells two things of one name apart is looked up by its name in kinds.js, so other words for it are written the same way. */
const SAMEAS = [
  ['Born', /^(dob|birth ?(date|year|day)|(date|year) ?of ?birth|geboren( am)?|geburts(datum|jahr)|né le|née le)$/i],
  ['Died', /^(death ?(date|year)|(date|year) ?of ?death|gestorben( am)?|todes(datum|jahr))$/i],
  ['Company number', /^(company|co\.?) ?(no\.?|nr\.?|num|reg(istration)?( ?(no\.?|number))?)$/i],
  ['Registration number', /^(registration|reg\.?|register|handelsregister) ?-?(no\.?|nr\.?|num(mer|ber)?)$/i],
  ['IMO number', /^imo ?(no\.?|nr\.?|nummer)$/i],
  ['MMSI', /^mmsi ?(no\.?|nr\.?|number|nummer)$/i],
  ['LEI', /^lei ?(code|number)$/i],
];
/** The names of the details: what stands above the columns, without what only says whose they are, and no two alike. */
export function detailNames(heads, roles) {
  const had = new Set(),
    cut = (x, k) => {
      const w = heads[roles.indexOf(k)];
      return w && x.toLowerCase().startsWith(w.toLowerCase() + ' ') ? x.slice(w.length).trim().replace(/^\p{Ll}/u, c => c.toUpperCase()) : x; // prettier-ignore
    };
  return heads.map((x, i) => {
    const whose = /^(to|rel)fact$/.test(roles[i]) ? roles[i] : 'fact';
    const same = k => SAMEAS.find(s => s[1].test(k))?.[0],
      bare = roles[i] === 'tofact' ? cut(x, 'to') : roles[i] === 'fact' ? cut(x, 'name') : x;
    let k = same(x) || same(bare) || bare.slice(0, 80) || `Column ${i + 1}`;
    const own = k;
    for (let n = 2; had.has(`${whose} ${k.toLowerCase()}`); n++) k = `${own} ${n}`;
    had.add(`${whose} ${k.toLowerCase()}`);
    return k;
  });
}
/**
 * Several rows about one thing as one list of details. rows: [[name, value, aside]], aside: it is known already, and only says which row
 * the rest belongs to. What is the same in all of them is said once. What differs stays in one detail, with what stood beside it:
 * “Jane Roe (Appointed 2001); Sam Poe (Appointed 2004)”.
 */
export function together(rows) {
  const keys = new Map(); // name -> its values
  for (const r of rows) for (const [k, v] of r) (keys.get(k) || keys.set(k, new Set()).get(k)).add(v);
  // “1961” beside “1961-05-02” says the same with less
  for (const [k, s] of keys)
    if (/^(Born|Died)$/.test(k)) for (const v of s) if (/^\d{4}(-\d\d)?$/.test(v) && [...s].some(x => x.startsWith(v + '-'))) s.delete(v); // prettier-ignore
  // register numbers tell one thing from another: each stands by itself, once, however many zeros are in front of it
  const numbers = new Map();
  for (const [k, s] of keys) {
    const no = new Map();
    for (const v of s) for (const [, n] of numbersOf({ [k]: v })) no.has(n) || no.set(n, v);
    if (no.size) numbers.set(k, [...no.values()]);
  }
  const aside = new Set(rows.flatMap(r => r.filter(x => x[2]).map(x => x[0]))),
    odd = [...keys].filter(([k, s]) => (numbers.get(k)?.length ?? s.size) > 1).map(([k]) => k),
    lead = odd.find(k => !aside.has(k) && !numbers.has(k)),
    out = {};
  for (const [k, s] of keys) {
    if (numbers.has(k)) numbers.get(k).forEach((v, i) => (out[i ? `${k} (${i + 1})` : k] = v));
    else if (s.size < 2) aside.has(k) || (out[k] = [...s][0]);
    else if (k === lead) {
      const lines = rows.map(r => {
        const m = new Map(r.map(([a, b]) => [a, b])),
          rest = odd.filter(x => x !== lead && m.has(x)).map(x => `${x} ${m.get(x)}`);
        return m.has(lead) ? m.get(lead) + (rest.length ? ` (${rest.join(', ')})` : '') : rest.join(', ');
      });
      out[k] = [...new Set(lines.filter(Boolean))].join('; ');
    }
  }
  return out;
}
/**
 * Any table as a case. roles: what each column is, kind and tokind: what the things are where no column says so. Gives
 * { c, skipped: rows without a name, many: names that stood in several rows, over: there is more in it than a graph can show }.
 */
export function graphOf(rows, heads, roles, { name, kind = '', tokind = '' }) {
  const c = empty(name),
    col = k => roles.indexOf(k),
    get = (r, k) => (col(k) < 0 ? '' : r[col(k)] || ''),
    names = detailNames(heads, roles),
    says = (k, or) => (heads[col(k)] ? names[col(k)] : or),
    of = (r, role) => roles.flatMap((x, i) => (x === role && r[i] ? [[names[i], r[i]]] : [])),
    by = byFile(name),
    new_ = new Set(M.fresh),
    // without a column for it, the heading says how: “Parent company”. “Target” says nothing
    how = (heads[col('to')] || '').slice(0, 80),
    rel = !how || /^(to|target|(linked|connected|related) ?to|nach|zu|ziel)$/i.test(how) ? 'linked to' : how,
    told = new Map(), // item or link -> Map(who says so -> its rows)
    tell = (x, who, row) => {
      const m = told.get(x) || told.set(x, new Map()).get(x),
        one = new Map();
      // two columns can have one name
      for (const [k, v, aside] of row) {
        const had = one.get(k);
        if (!had) one.set(k, [k, v, aside]);
        else if (had[1] !== v) had[1] += `; ${v}`;
      }
      (m.get(who) || m.set(who, []).get(who)).push([...one.values()]);
    },
    /** What an item is called a kind of, when the word says more than the kind that it became. */
    word = (r, k) => {
      const w = get(r, k);
      return w && (!toKind(w) || NARROW.test(w)) ? [[k === 'kind' ? says('kind', 'Type') : 'Type', w]] : [];
    },
    // what is known so far tells the next row whether it means the same thing
    learn = (n, l, who) => l.forEach(([k, v]) => k in n.facts || G.putFact(n, k, v, who)),
    stands = new Map(); // item -> in how many rows it is the one that the row is about
  let skipped = 0,
    over = false;
  G.within(c, () => {
    for (const r of rows) {
      const label = get(r, 'name');
      if (!label) {
        skipped++;
        continue;
      }
      if (c.nodes.length > MOST || c.edges.length > LINKS) {
        over = true;
        break;
      }
      const who = get(r, 'by') || by,
        to = get(r, 'to'),
        at = spot(get(r, 'lat'), get(r, 'lon')),
        page = get(r, 'url'),
        web = /^https?:\/\//i.test(page),
        facts = [
          ...of(r, 'fact'),
          ...word(r, 'kind'),
          ...(at ? [] : ['lat', 'lon'].flatMap(k => (get(r, k) ? [[says(k, ROLES[k]), get(r, k)]] : []))),
          ...(page && !web ? [[says('url', 'Web page'), page]] : []),
          // a name is cut after 300 letters
          ...(label.length > 300 ? [['Full name', label]] : []),
        ],
        n = G.add(toKind(get(r, 'kind')) || kind || kindUnder(heads[col('name')] || '', label), label, {
          like: Object.fromEntries(facts),
          by: who,
          note: get(r, 'note'),
          url: web ? page : '',
          ...(at && { lat: at[0], lon: at[1] }),
        });
      if (!n) {
        skipped++;
        continue;
      }
      learn(n, facts, who);
      stands.set(n, (stands.get(n) || 0) + 1);
      const about = [...of(r, 'relfact'), ...(get(r, 'rel').length > 300 ? [[says('rel', 'Link'), get(r, 'rel')]] : [])],
        theirs = [...of(r, 'tofact'), ...word(r, 'tokind'), ...(to.length > 300 ? [['Full name', to]] : [])],
        o =
          to &&
          G.add(toKind(get(r, 'tokind')) || tokind || kindUnder(how, to), to, { like: Object.fromEntries(theirs), by: who }),
        e = o && o !== n && G.connect(n, o, get(r, 'rel').slice(0, 300) || rel, { by: who, c: 2 });
      if (e) {
        learn(o, theirs, who);
        tell(o, who, theirs);
        tell(e, '', about);
      } else facts.push(...about, ...theirs, ...(get(r, 'rel') ? [[says('rel', 'Link'), get(r, 'rel')]] : []));
      tell(n, who, [
        ...facts,
        // a name can stand there with more than one page or position, and an item has room for one
        ...(at ? [['Position', at.join(', '), true]] : []),
        ...(web ? [[says('url', 'Web page'), page, true]] : []),
        ...(e ? [[how || 'To', to, true]] : []),
      ]);
    }
    const links = new Set(c.edges);
    for (const [x, m] of told) {
      const all = [...m.values()].flat();
      if (links.has(x)) {
        const f = together(all);
        if (Object.keys(f).length) x.facts = { ...x.facts, ...f };
        continue;
      }
      delete x.facts['Seen earlier at']; // the positions of a ship: the table has all of them
      if (all.length < 2) {
        learn(x, all[0].filter(f => !f[2]), m.keys().next().value); // prettier-ignore
        continue;
      }
      for (const r of all) for (const [k] of r) (delete x.facts[k], delete x.said[k]);
      for (const [who, l] of m) {
        // one page and one position are on the item itself
        const more = k => new Set(all.flatMap(r => r.filter(f => f[0] === k).map(f => f[1]))).size > 1,
          [pos, web] = [more('Position'), more(says('url', 'Web page'))];
        const f = together(l.map(r => r.map(([k, v, a]) => [k, v, a && !(k === 'Position' ? pos : k === says('url', 'Web page') && web)]))); // prettier-ignore
        for (const [k, v] of Object.entries(f)) G.putFact(x, k, v, who);
      }
    }
  });
  for (const i of M.fresh) if (!new_.has(i)) M.fresh.delete(i); // they are not on the graph yet
  return { c, skipped, over, many: [...stands.values()].filter(x => x > 1).length };
}
