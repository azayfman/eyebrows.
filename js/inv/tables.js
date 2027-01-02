import * as G from './model.js';
import { M, KINDS, kindName, guess } from './model.js';
import { insteadOf, OF_FIRMS, countryOf, detailKey, given, isCalled, isFirm, isGiven, isNamed, isSomebody, isTrade, keyOf, numbersOf } from './kinds.js'; // prettier-ignore
import { parseCoords } from '../core/coords.js';
import { fromRows, isHouse, saysWhere } from './spots.js';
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
/** What stands above a column in plain words, also as programs write it: “date_of_birth”, “CompanyNumber”. */
const inWords = x => x.replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2').replace(/['’]s (?=\S)/g, ' ').replace(/[_\s]+/g, ' ').trim(), // prettier-ignore
  /** The thing that a column names: “Owner” for “owner_name”. */
  thing = x =>
    inWords(x).replace(/^(company|organi[sz]ation|person|vessel|ship|parent|parent company|owner|director|employer|source|target|entity|item) name$/i, '$1'), // prettier-ignore
  PEOPLE =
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
    /^(id|nr\.?|no\.?|number|nummer|date|datum|day|year|jahr|time|country|land|pays|city|town|ort|sitz|stadt|state|region|address|adresse|street|post ?code|zip|phone|telephone|telefon|mobile|e-?mail|ip|ip address|born|birthday|dob|geboren|nationality|occupation|founded|established|incorporated|gründung|status|amount|betrag|value|weight|currency|position|tags?|flag|imo|mmsi|lei|industry|sector|since|until|start|end|appointed|resigned|stake|shares?|percent|owned|registration|qid|cik|vin|(number |licen[cs]e )?plate|kennzeichen|aircraft|vehicle|building|place|event|incident|meeting)$|[\s_-]no\.$|^(company|reg(istration)?|register|tax|vat|serial|account|phone|licen[cs]e|imo|mmsi) no$|[\s_-](name|number|nr|id|code|date|type|kind|address|country|city|status|url|link|e-?mail|phone)$|^(date|place|year|country|name|number) of \p{L}+|(name|nummer|datum|adresse)$/iu,
  // details that are more often about a link than about an item
  LINKISH =
    /^(since|from|until|start(ed| ?date)?|end(ed| ?date)?|(date )?(appointed|resigned|joined|left)( ?on)?|(appointment|resignation) ?date|(share ?holding|stake|shares?|ownership|percent(age)?|amount|sum|value|weight|anteil|betrag|gewicht|seit|bis|%)( ?\(.*\)| ?%)?)$/i,
  OFPERSON = /^(place ?of ?birth|birth ?place|nationality|geburtsort|staatsangehörigkeit)$/i;
/* What tells two things of one name apart is looked up by its name in kinds.js, so other words for it are written the same way. */
const SAMEAS = [
    ['Born', /^(born( on| in)?|d\.?o\.?b\.?|year born|birth ?(date|year|day)|(date|year) ?of ?birth|data (urodzenia|di nascita|de nascimento)|fecha de nacimiento|geboortedatum|f[oöø]d(else|sel)s?(datum|dato)|syntymäaika|дата рождения|geboren( am)?|geburts(datum|jahr|tag)|né le|née le|(date de )?naissance)$/i], // prettier-ignore
    ['Died', /^(died( on| in)?|death ?(date|year)|(date|year) ?of ?death|gestorben( am)?|todes(datum|jahr|tag))$/i],
    ['Company number', /^((uk )?(company|co\.?|companies house) ?(no\.?|nr\.?|num(ber)?|nummer|reg(istration)?( ?(no\.?|nr\.?|number))?)|crn|(firmen|unternehmens)nummer|org(ani[sz]ation(s)?)?\.? ?(no\.?|nr\.?|num(ber|mer)))$/i], // prettier-ignore
    ['Registration number', /^(registration|reg\.?|register|handelsregister) ?-?(no\.?|nr\.?|num(mer|ber)?)$/i],
    ['IMO number', /^imo( ?(no\.?|nr\.?|num(mer|ber)?))?$/i],
    ['MMSI', /^mmsi( ?(no\.?|nr\.?|num(mer|ber)?))?$/i],
    ['LEI', /^lei( ?(code|number|nummer))?$/i],
    ['Registration', /^registration (mark|id)$/i],
    ['VIN', /^(vin( ?(code|no\.?|number))?|vehicle identification (no\.?|number)|chassis (no\.?|number)|fahrgestellnummer)$/i],
    ['Tail number', /^(tail ?-?(no\.?|nr\.?|num(ber)?)|n-?(no\.?|number)|aircraft registration)$/i],
    ['Number plate', /^((number|licen[cs]e|registration|car|vehicle) ?)?plate( ?(no\.?|number))?$|^(kfz-?)?kennzeichen$/i],
    ['Serial number', /^(manufacturer'?s? )?(serial ?(no\.?|nr\.?|num(ber)?)?|msn)$|^seriennummer$/i],
    ['Wikidata number', /^(wikidata( ?(q-?)?(id|no\.?|number|item))?|q-?id)$/i],
    ['Record number', /^record ?(id|no\.?|nr\.?|num(ber)?)$/i],
    ['LittleSis number', /^little ?sis( ?(id|no\.?|number))?$/i],
    ['SEC number', /^((sec )?(cik|central index key)( ?(code|no\.?|number))?|sec ?(id|no\.?|number))$/i],
    ['FDIC number', /^fdic( ?(cert(ificate)?))?( ?(id|no\.?|number|#))?$/i],
  ],
  // in brackets behind a heading, and no other detail: “Born (year)”, “Date of birth (DOB)”
  SAYS_HOW =
    /\s*[([](year|date|day|d\.?o\.?b\.?|[ymdhj./ -]+|no\.?|number|code|id|imo|mmsi|lei|vin|uk|if known|approx\.?)[)\]]$/i,
  /** The one name for it, or ''. */
  sameAs = x => {
    const one = x => SAMEAS.find(s => s[1].test(x.replace(SAYS_HOW, '').trim()))?.[0] || '',
      [a, b] = x.split(/\s*\/\s*/).map(one); // “DOB / Year of birth”
    return one(x) || (a && a === b ? a : '');
  },
  /** A heading without the words that only say whose it is: “Born” for “Director born”. of: what stands above the column of that thing. */
  bareOf = (x, of) => {
    const w = of && thing(of),
      s = inWords(x);
    return w && s.toLowerCase().startsWith(w.toLowerCase() + ' ') ? s.slice(w.length + 1) : '';
  },
  /* The kinds of things that have such a detail. Two of one name with another one are two things (differ() in kinds.js). */
  OWNERS = [
    [['person'], /^(Born|Died|ORCID)$/i],
    [['vessel'], /^(IMO number|MMSI)$/i],
    [['org'], OF_FIRMS],
    [['org', 'vessel', 'aircraft', 'vehicle'], /^Registration number$/i],
    [['aircraft', 'vehicle', 'vessel'], /^(Registration|Tail number|Number plate|VIN)$/i],
    [['org', 'person'], /^LittleSis number$/i],
    [Object.keys(KINDS), /^(Wikidata|Record) number$/i],
    [Object.keys(KINDS).filter(k => !/^(org|person)$/.test(k)), /^Serial number$/i],
    [['event'], /^Date$/i],
  ],
  // two places, or two events, of one name are two when they lie in different towns or streets
  LIES = /^(place|event)$/,
  ownersOf = k => OWNERS.find(o => o[1].test(k))?.[0] || [],
  /** Whether column i says where something lies: what stands above it does, or it holds the numbers of the houses of the streets before it. */
  isWhere = (heads, rows, i) => saysWhere(heads[i]) || hasHouses(heads, rows, i),
  hasHouses = (heads, rows, i) => {
    if (!i || !isHouse(heads[i], heads[i - 1])) return false;
    // “Protest, Main Square, 200” counts people. And an address has its number, unless a column for the town says that it is only a street
    if (heads.some(x => /^(event|incident|meeting|ereignis|vorfall)$/i.test(x))) return false;
    if (/address|adress|anschrift|direcci|indirizzo|endere/i.test(heads[i - 1]) && !heads.some((x, n) => n !== i - 1 && n !== i && saysWhere(x))) return false; // prettier-ignore
    // and “Camp Road, 12” can be twelve tanks
    if (/^number$/i.test(heads[i]) && !heads.some((x, n) => n !== i - 1 && n !== i && saysWhere(x))) return false;
    const l = rows.slice(0, 300).filter(r => r[i] && !/^(?:\W*|n\/?a|unknown|none|unbekannt|k\.? ?a\.?)$/i.test(r[i].trim()));
    return l.length > 0 && l.every(r => /^\d{1,4} ?[a-z]?(?: ?[-–/] ?\d{1,4} ?[a-z]?)?$/i.test(r[i].trim()) && r[i - 1] && !/\d/.test(r[i - 1])); // prettier-ignore
  },
  /**
   * Whether a column only numbers the rows: 1, 2, 3, or a “Record ID” that stands before the name. It says nothing about the things in
   * them, whatever it is called. head: what stands above it, name: the column with the names.
   */
  counts = (rows, i, head, name) => {
    if (i < name && sameAs(inWords(head)) === 'Record number') return true;
    const l = rows.slice(0, 300).map(r => r[i] || '');
    return l.length > 1 && /^[01]$/.test(l[0]) && l.every((x, n) => /^\d+$/.test(x) && +x === +l[0] + n);
  };
/** What a word above a column says that the things in it are, or ''. */
const saidKind = x =>
  PEOPLE.test(x)
    ? 'person'
    : /^(parent|subsidiary|employer|mutter|tochter)/i.test(x)
      ? 'org'
      : /^name$/i.test(x)
        ? ''
        : toKind(x);
/** A first guess what each column is. heads: what stands above them, kinds: see detailsOf(). */
export function rolesOf(heads, rows, kinds) {
  const used = new Set(),
    says = heads.map(thing),
    // a person and a company in one row belong together, also when nothing says so
    two = says.flatMap((x, i) => (ENTITY.test(x) ? [i] : [])),
    second = says.some(x => HEADS.to.test(x))
      ? -1
      : (two[says.some(x => HEADS.name.test(x) && !ENTITY.test(x)) || /^(event|incident|meeting)$/i.test(says[0]) ? 0 : 1] ?? -1),
    // in a list of links, “Source” is where a link begins and “Link” what it says; else one is who says so and the other a page
    links = second >= 0 || says.some(x => HEADS.to.test(x)),
    web = i => rows.slice(0, 20).some(r => /^https?:\/\//i.test(r[i] || '')),
    out = says.map((x, i) => {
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
      // a list that begins with a place or an event is about those, also when some of them have one name
      first =
        l[0] === 0 && /^(place|event|incident|meeting|building|aircraft|vehicle)$/i.test(says[0]) && words(0) ? 0 : undefined,
      i = first ?? l.find(i => words(i) && differ(i) > 0.6) ?? l.find(words) ?? l[0];
    if (i != null) out[i] = 'name';
    else if (used.has('to')) out[out.indexOf('to')] = 'name';
  }
  return detailsOf(heads, rows, out, undefined, kinds);
}
const mostOf = l => {
  const n = new Map();
  for (const x of l) n.set(x, (n.get(x) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
};
/**
 * Whose details the columns hold that are one: of the item, of the link, or of what it is linked to. only: the columns that nobody has
 * decided about, or all of them. kind, tokind: what the reader says that the things are.
 */
export function detailsOf(heads, rows, roles, only = () => true, { kind = '', tokind = '' } = {}) {
  const [name, to, kinds, tokinds] = ['name', 'to', 'kind', 'tokind'].map(k => roles.indexOf(k)),
    out = [...roles];
  if (name < 0) return out;
  const [nameIs, toIs] = [name, to].map(i => thing(heads[i] || '')),
    // Source and Target: a row is a link and nothing else
    edges = to >= 0 && /^(from|source|von)$/i.test(nameIs) && /^(to|target|nach|zu|ziel)$/i.test(toIs),
    // who has a director is a company, and who has an employer is a person
    has = /^(employer|spouse|manager)s?$/i.test(toIs) ? 'person' : PEOPLE.test(toIs) || /^(parent|subsidiary|mutter|tochter)/i.test(toIs) ? 'org' : '', // prettier-ignore
    /* What the things are that a detail stands beside. A name of two words can be a person, a ship or a firm: only what is linked to is
       taken for what it looks like. */
    nameKind = i => mostOf(rows.filter(r => r[i] && r[name]).slice(0, 300).map(r => toKind(r[kinds]) || kind || saidKind(nameIs) || has || (SOFT.test(guess(r[name])) ? '' : guess(r[name])))), // prettier-ignore
    toKinds = i =>
      mostOf(
        rows
          .filter(r => r[i] && r[to])
          .slice(0, 300)
          .map(r => toKind(r[tokinds]) || tokind || kindUnder(toIs, r[to])),
      ),
    /** Whose a detail is that only things of these kinds have. */
    whose = (owners, i) => {
      const a = nameKind(i),
        b = to < 0 ? '' : toKinds(i);
      if (owners[0] === 'event') return a === 'event' ? 'fact' : b === 'event' ? 'tofact' : '';
      return a && !owners.includes(a) && to >= 0 && (!b || b === 'topic' || owners.includes(b)) ? 'tofact' : 'fact';
    },
    /** What tells things apart is a detail of theirs, and so is what says itself whose it is. */
    told = (x, i) => {
      if (counts(rows, i, x, name)) return '';
      const [a, b] = [name, to].map(i => bareOf(x, heads[i])),
        owners = ownersOf(sameAs(inWords(x)) || inWords(x));
      // a serial number beside two companies is that of what goes from one to the other, and a registration beside a person that of a visit
      if (/^(serial|registration$)/i.test(sameAs(inWords(x))) && nameKind(i) && !owners.includes(nameKind(i)) && !(to >= 0 && owners.includes(toKinds(i)))) return ''; // prettier-ignore
      if (a || b) return a && !(b && toIs.length > nameIs.length) ? 'fact' : 'tofact';
      if (isWhere(heads, rows, i) && LIES.test(nameKind(i))) return 'fact';
      return owners.length ? whose(owners, i) : OFPERSON.test(inWords(x)) ? whose(['person'], i) : '';
    },
    open = heads.map((_, i) => i).filter(i => roles[i] && isDetail(roles[i]) && only(i));
  if (to < 0) {
    for (const i of open) out[i] = 'fact';
    return out;
  }
  const rest = open.filter(i => !(out[i] = told(heads[i], i))),
    // one name can stand for several things, each with its own number, year or place
    isApart = (x, i) => !counts(rows, i, x, name) && ownersOf(sameAs(inWords(x)) || sameAs(bareOf(x, heads[name])) || inWords(x)).length || (isWhere(heads, rows, i) && LIES.test(nameKind(i))), // prettier-ignore
    apart = heads.flatMap((x, i) => (/^(lat|lon)$/.test(out[i]) || (out[i] === 'fact' && isApart(x, i)) ? [i] : [])),
    keys = rows.map(r => r[name] && JSON.stringify([r[name], ...apart.map(i => r[i])])),
    // one thing that stands in several rows, each time with another value
    varies = i => {
      const had = new Map();
      return rows.some((r, j) => {
        if (!keys[j] || !r[i]) return false;
        if (had.has(keys[j])) return had.get(keys[j]) !== r[i];
        had.set(keys[j], r[i]);
        return false;
      });
    };
  for (const i of rest) {
    const x = inWords(heads[i]);
    out[i] =
      /^(occupation|beruf)$/i.test(x) && whose(['person'], i) === 'tofact'
        ? 'tofact'
        : edges || LINKISH.test(x) || varies(i)
          ? 'relfact'
          : 'fact';
  }
  return out;
}
/* What stands above the names of those who sell something: with the number of a firm beside them they are firms, also “Hugo Boss”. */
const SELLS =
  /^((sub-?)?contractor|supplier|vendor|manufacturer|provider|dealer|retailer|merchant|brand|marke|(business|trading|trade) name|lieferant|anbieter|hersteller|auftragnehmer|fournisseur|prestataire|proveedor|fornitore|dostawca|leverancier|leverantör)(s|en|es)?$/i;
/** And under these of one person as well. */
const WORKS = /^((sub-?)?contractor|vendor|provider|auftragnehmer|prestataire|proveedor)(s|en|es)?$/i;
/* Words that no family is called by, in the names of firms that say no trade: “Northern Lights”, “Quick Fix”. */
const PLAIN =
  /(?<!\p{L})(?:lights?|peaks?|ridge|horizons?|eagle|falcon|hawk|lion|tiger|phoenix|clean|metro|quick|rapid|fast|smart|sunny|sun|star|sky|ocean|river|lake|valley|creek|mountain|summit|alpine|pioneer|harbou?rs?|retail|glass|hardware|bright|natural|universal|global|national|united|allied|premier|superior|elite|prime|total|modern|golden|silver|diamond|crystal|dawn|sunrise|sunset|oak|pine|cedar|tree|green|blue|red|northern|southern|eastern|western|central|city|first|best|home|house|hands|team|crew|days|fix|works?|world|palo|rolls)(?!\p{L})/iu;
const FIGURE = /^[+-]?[\d.,\s%€$£]+$/,
  /** Something that is written in one way only, such as a number, a date or a web address, and never stands above a column. */
  typed = x => FIGURE.test(x) || ['event', 'url', 'email', 'ip', 'phone', 'domain', 'hash', 'asn', 'crypto', 'cve'].includes(guess(x)), // prettier-ignore
  headish = t => [t, thing(t)].some(x => COLUMN.test(x) || saysWhere(x) || SELLS.test(x) || OF_FIRMS.test(detailKey(x)) || Object.values(HEADS).some(q => q.test(x))), // prettier-ignore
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
    role = x => PEOPLE.test(thing(x)) || HEADS.to.test(thing(x)),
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
  org: 'organisation organization company companies firm business corporation entity agency ngo bank unternehmen firma organisation företag bolag selskab virksomhed bedrijf onderneming entreprise société empresa sociedad azienda società spółka yritys',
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
/** Kinds that a name only looks like. */
const SOFT = /^(org|person|topic|place|vessel|username|document|country)$/;
/**
 * What the things in a column are: the heading knows that a ship called “Ever Given” is no person, and so does its IMO number.
 * row: the details that stand beside it, as [name, value]. staff: see staffIn().
 */
function kindUnder(head, x, row = [], staff) {
  const g = guess(x),
    title = thing(head),
    ofFirm = row.find(([k]) => OF_FIRMS.test(k))?.[0],
    // the number of a firm can stand beside one who works there. The one that companies get at their register seldom does
    somebody = staff?.has(x) || (g === 'person' && !/^Company number$/i.test(ofFirm) && ((isNamed(x) && !isTrade(x)) || isCalled(x))),
    k =
      saidKind(title) ||
      ((staff?.sure.has(x) || (WORKS.test(title) && g === 'person' && !isTrade(x) && !isFirm(x) && (isCalled(x) || isSomebody(x) || !PLAIN.test(x)) && !/^Company number$/i.test(ofFirm))) && 'person') ||
      // “Hugo Boss” with a number of his own is a supplier, and “Heike Braun” with a tax number of hers can be a contractor herself
      (ofFirm && SELLS.test(title) && 'org') ||
      (staff?.has(x) && 'person') ||
      row.map(([k]) => ownersOf(k)).find(o => o.length === 1 && o[0] !== 'event' && !(o[0] === 'org' && (somebody || row.some(([k]) => toKind(k) === 'org'))))?.[0]; // prettier-ignore
  // “Drone DJI” is nobody's name when it stands under “Item” and has a serial number
  if (/^(item|product|device|model|equipment|article|gerät|artikel)$/i.test(title) && SOFT.test(g) && row.some(([k]) => /^serial number$/i.test(k))) return 'topic'; // prettier-ignore
  if (!/^(org|person|vessel|aircraft|vehicle|place|country|event)$/.test(k)) return g;
  // a company can be a director, and a web address is one wherever it stands
  return SOFT.test(g) && !(k === 'person' && isFirm(x)) ? k : g;
}
/**
 * The names in a column that are those of people who work for a firm, or own it, and not of the firm whose number stands beside them:
 * in “Name,EIN,City” a name of two words can be either. numbers: the columns with the numbers of firms, as [column, name of the number].
 */
function staffIn(rows, at, numbers) {
  const names = new Map(), // name -> whether it looks like one of a person
    beside = new Map(), // number -> the names that stand beside it
    inFull = s => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [],
    // “Wells Fargo” and “Wells Fargo Bank” are one firm, and “Heike Braun” and “Torsten Vogt” are two people
    alike = (a, b) => {
      const [x, y] = [inFull(a), inFull(b)].sort((p, q) => p.length - q.length);
      return x.every(w => y.includes(w));
    },
    // among people these are people too: “王小明”, “Kim”, “van den Berg Pieter”
    maybe = x =>
      isGiven(x) ||
      /^(?:van|von|vom|zu|de|den|der|di|da|del|dos|el|al|bin)[\s-]\p{L}/iu.test(x) ||
      (!/[\p{sc=Latin}\d]/u.test(x) && /^\S{2,12}(?:\s\S{1,15}){0,3}$/u.test(x)),
    staff = new Set();
  for (const r of rows) {
    const x = r[at];
    if (!x) continue;
    if (!names.has(x)) names.set(x, guess(x) === 'person' && !isTrade(x));
    for (const [i, k] of numbers)
      for (const [t, n] of numbersOf({ [k]: r[i] || '' })) (beside.get(t + n) || beside.set(t + n, new Set()).get(t + n)).add(x);
  }
  const people = [...names].filter(x => x[1]).map(x => x[0]);
  for (const s of beside.values()) {
    if (s.size < 2) continue;
    const n = [...s].filter(x => names.get(x)).length,
      // “王小明, 李华, 张伟” or “KRANZ DETLEF, MOLL HEDWIG, …” beside one number: as many as that are no firm with as many names
      crowd = s.size > 2 && ![...s].some(x => isFirm(x)) && [...s].filter(x => maybe(x) || /^\p{L}[\p{L}'’.-]*,? \p{L}[\p{L}'’. -]*$/u.test(x)).length > s.size * 0.8, // prettier-ignore
      mostly = crowd || (n > 1 && n >= s.size / 2);
    for (const x of s) if ((names.get(x) || crowd || (mostly && s.size > 2 && (maybe(x) || (guess(x) === 'person' && !isFirm(x))))) && [...s].some(y => y !== x && !alike(x, y))) staff.add(x); // prettier-ignore
  }
  // Without a number that several share it is a list of firms or one of people who have a firm each
  const firms = numbers.some(([, k]) => /^Company number$/i.test(k)),
    all =
      staff.size > people.length / 2 ||
      (people.length >= names.size * 0.7 && people.filter(firms ? isCalled : isSomebody).length >= people.length * (firms ? 0.5 : 0.2)); // prettier-ignore
  // sure: those who share the number with somebody who is called otherwise
  return Object.assign(new Set(all ? [...staff, ...people] : staff), { sure: staff });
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
/** The names of the details: what stands above the columns, without what only says whose they are, and no two alike. */
export function detailNames(heads, roles, rows = []) {
  const had = new Set();
  return heads.map((x, i) => {
    const whose = /^(to|rel)fact$/.test(roles[i]) ? roles[i] : 'fact',
      bare = whose === 'relfact' ? '' : bareOf(x, heads[roles.indexOf(whose === 'fact' ? 'name' : 'to')]),
      own =
        (hasHouses(heads, rows, i) && 'House number') || sameAs(inWords(x)) || sameAs(bare) || (bare || x).replace(/^\p{Ll}/u, c => (bare ? c.toUpperCase() : c)).slice(0, 80) || `Column ${i + 1}`; // prettier-ignore
    let k = detailKey(own);
    if (counts(rows, i, x, roles.indexOf('name')) && numbersOf({ [k]: '1' }).length) k += ' in the list';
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
    // and what stands there instead of one is kept: “Polish plates”
    if (no.size)
      numbers.set(k, [...no.values(), ...insteadOf(Object.fromEntries([...s].map(v => [`${k} (${v})`, v]))).map(x => x[1])]);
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
 * { c, skipped: rows without a name, many: names that stood in several rows, apart: names that several items have, over: there is more in
 * it than a graph can show }.
 */
export function graphOf(rows, heads, roles, { name, kind = '', tokind = '' }) {
  const c = empty(name),
    col = k => roles.indexOf(k),
    get = (r, k) => (col(k) < 0 ? '' : r[col(k)] || ''),
    names = detailNames(heads, roles, rows),
    says = (k, or) => (heads[col(k)] ? names[col(k)] : or),
    of = (r, role) => roles.flatMap((x, i) => (x === role && r[i] ? [[names[i], r[i]]] : [])),
    by = byFile(name),
    new_ = new Set(M.fresh),
    // without a column for it, the heading says how: “Parent company”. “Target” says nothing
    how = thing(heads[col('to')] || '').slice(0, 80),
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
    /* The names of people beside the number of a firm. The code that a firm has on a market stands beside nobody else. */
    staff = (at, role, head) => {
      const l = roles.flatMap((x, i) => (x === role && OF_FIRMS.test(names[i]) && !/^(LEI|SEC|FDIC)/.test(names[i]) ? [[i, names[i]]] : [])); // prettier-ignore
      return at < 0 || !l.length || saidKind(thing(head)) ? undefined : staffIn(rows, at, l);
    },
    [folk, theirFolk] = [staff(col('name'), 'fact', heads[col('name')] || ''), staff(col('to'), 'tofact', how)],
    /** What an item is called a kind of, when the word says more than the kind that it became. */
    word = (r, k) => {
      const w = get(r, k);
      return w && (!toKind(w) || NARROW.test(w)) ? [[k === 'kind' ? says('kind', 'Type') : 'Type', w]] : [];
    },
    // what is known so far tells the next row whether it means the same thing
    learn = (n, l, who) =>
      l.forEach(([k, v]) => {
        const had = n.facts[k];
        // “none” in one row and a number in the next: that is the number from then on, and another one is another thing
        if (given(had) && had !== v && numbersOf({ [k]: v }).length && !numbersOf({ [k]: had }).length) delete n.facts[k];
        if (!(k in n.facts)) G.putFact(n, k, v, who);
        // “1 Main Street” in one row and “1 Main Street, York” in the next: from then on it is not the one in Leeds
        else if (LIES.test(n.kind) && saysWhere(k) && !`; ${had}; `.includes(`; ${v}; `) && had.split('; ').length < 12) (n.facts[k] += `; ${v}`), fromRows(n.facts); // prettier-ignore
      }),
    /* The names under which more than one thing stands there, each with a number of its own. A row of such a name without a number can
       mean any of them, so it is a thing of its own. A ship with one IMO number and two MMSI is one. role: of their columns. */
    severalOf = (at, role) => {
      const one = new Map(), // number -> another one of the same thing
        end = k => {
          while (one.get(k) !== k) k = one.get(k);
          return k;
        },
        first = new Map(), // name -> its first number
        out = new Set(),
        l = at < 0 ? [] : roles.flatMap((x, i) => (x === role && numbersOf({ [names[i]]: '12345678' }).length ? [i] : [])),
        all = l.length
          ? rows.map(r => [r[at] && keyOf('org', r[at]), l.flatMap(i => numbersOf({ [names[i]]: r[i] || '' }))])
          : [];
      for (const [name, no] of all) {
        const ks = name ? no.map(([t, v]) => `${name}|${t}|${v}`) : [];
        for (const k of ks) if (!one.has(k)) one.set(k, k);
        for (const k of ks) one.set(end(k), end(ks[0]));
        if (ks.length && !first.has(name)) first.set(name, ks[0]);
      }
      for (const [name, no] of all)
        if (name && no.length && end(`${name}|${no[0].join('|')}`) !== end(first.get(name))) out.add(name);
      return out;
    },
    several = { fact: severalOf(col('name'), 'fact'), tofact: severalOf(col('to'), 'tofact') },
    /* Adds an item and learns its details. */
    put = (kind, label, l, role, who, more) =>
      G.add(kind, label, {
        like: Object.fromEntries(l),
        where: true,
        by: who,
        firms: kind === 'org' && saidKind(thing(role === 'fact' ? heads[col('name')] || '' : how)) === 'org',
        several: several[role].size > 0 && several[role].has(keyOf('org', label)),
        ...more,
      }),
    stands = new Map(), // item -> in how many rows it is the one that the row is about
    /* What stands beside the details only to say which row they are from has a name that no column has, or the two would be one. */
    besides = k => (names.some((x, i) => isDetail(roles[i]) && roles[i] && x.toLowerCase() === k.toLowerCase()) ? `${k} 2` : k),
    [POS, WEB, TO] = ['Position', says('url', 'Web page'), how || 'To'].map(besides);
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
        what = toKind(get(r, 'kind')) || kind || kindUnder(heads[col('name')] || '', label, facts, folk),
        n = put(what, label, facts, 'fact', who, {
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
        o = to && put(toKind(get(r, 'tokind')) || tokind || kindUnder(how, to, theirs, theirFolk), to, theirs, 'tofact', who),
        e = o && o !== n && G.connect(n, o, get(r, 'rel').slice(0, 300) || rel, { by: who, c: 2 });
      if (e) {
        learn(o, theirs, who);
        tell(o, who, theirs);
        tell(e, '', about);
      } else facts.push(...about, ...theirs, ...(get(r, 'rel') ? [[says('rel', 'Link'), get(r, 'rel')]] : []));
      tell(n, who, [
        ...facts,
        // a name can stand there with more than one page or position, and an item has room for one
        ...(at ? [[POS, at.join(', '), true]] : []),
        ...(web ? [[WEB, page, true]] : []),
        ...(e ? [[TO, to, true]] : []),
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
          [pos, web] = [more(POS), more(WEB)];
        const f = together(l.map(r => r.map(([k, v, a]) => [k, v, a && !(k === POS ? pos : k === WEB && web)])));
        for (const [k, v] of Object.entries(f)) G.putFact(x, k, v, who);
      }
    }
  });
  for (const i of M.fresh) if (!new_.has(i)) M.fresh.delete(i); // they are not on the graph yet
  const called = new Map();
  for (const n of c.nodes) {
    const k = `${n.kind}|${n.label}`;
    called.set(k, (called.get(k) || 0) + 1);
  }
  const many = [...stands.values()].filter(x => x > 1).length;
  return { c, skipped, over, many, apart: [...called.values()].filter(x => x > 1).length };
}
