// Where a place or an event of a case lies, in the words that stand under Country, Town or Address, and whether two of them lie in one spot.
import { STATES } from '../core/geo.js';
import { alsoCalled, codeName, countryOf, given, plainKey, regionsOf, townsNamed, words } from './kinds.js';

const set = s => new Set(s.split(' ')),
  LIES = {
    street: /^(address|street|adresse|stra(ß|ss)e)$/i,
    land: /^(country|land|pays)$/i,
    state: /^(state|province)$/i,
    town: /^(town|city|ort|stadt)$/i,
    zip: /^(post ?code|zip( ?code)?|plz)$/i,
    region: /^region$/i,
    county: /^county$/i,
    district: /^district$/i,
  };

/* ---- countries and states, however they are written ---- */
/* Codes of three letters that do not begin with the two of the country: “CHE” is Switzerland, where “CH” is the beginning of China’s. */
const THREE = new Map(
  'ABWAW AGOAO ALAAX ANDAD AREAE ARMAM ATAAQ ATFTF ATGAG AUTAT BDIBI BENBJ BESBQ BGDBD BHSBS BIHBA BLRBY BLZBZ BRBBB BRNBN CAFCF CHLCL CHNCN CODCD COGCG COKCK COMKM CPVCV CUWCW CYMKY DNKDK ESHEH ESTEE FLKFK FROFO FSMFM GINGN GLPGP GNBGW GNQGQ GRDGD GRLGL GUFGF GUYGY IRLIE IRQIQ ISRIL JAMJM KAZKZ KORKR LBRLR LBYLY MACMO MAFMF MDGMG MDVMV MEXMX MLTMT MNEME MNPMP MOZMZ MTQMQ MYTYT NIUNU PAKPK PCNPN PLWPW PNGPG POLPL PRKKP PRTPT PRYPY PYFPF SENSN SGSGS SLBSB SLVSV SPMPM SRBRS SURSR SVKSK SVNSI SWESE SWZSZ SYCSC TCDTD TKMTM TUNTN TURTR TUVTV UKRUA URYUY WLFWF'
    .split(' ')
    .map(x => [x.slice(0, 3), x.slice(3)]),
);
let called; // what the countries are called in other languages -> the usual English name
function inOtherWords(name) {
  if (!called) {
    called = new Map();
    const AZ = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
      codes = AZ.flatMap(a => AZ.map(b => a + b)).filter(codeName);
    for (const lang of 'de fr es it nl pt pl sv da nb fi cs sk hu ro tr hr sl et lv lt id vi ru uk bg sr el ar he fa hi zh ja ko'.split(
      ' ',
    ))
      try {
        const say = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' });
        for (const c of codes) {
          const x = words(say.of(c) || '');
          if (x.length > 1 && !called.has(x)) called.set(x, codeName(c));
        }
      } catch {
        // a browser that does not know this language
      }
  }
  return called.get(name) || '';
}
/** The country that a text says, by its name in any language or its code, or ''. */
export function landOf(v) {
  const s = String(v).trim(),
    up = s.replace(/\./g, ''),
    turned = /^([^,]+), (.+)$/.exec(s); // “Korea, South”, “Iran, Islamic Republic of”
  if (turned) return landOf(`${turned[2]} ${turned[1]}`) || landOf(turned[1]);
  return (
    countryOf(s) ||
    countryOf(up) ||
    (/^[A-Z]{2}$/.test(up) && codeName(up)) ||
    (/^[A-Z]{3}$/.test(up) && codeName(THREE.get(up) || up.slice(0, 2))) ||
    (PARTS.has(words(s)) ? codeName('GB') : inOtherWords(words(s)))
  );
}
const PARTS = new Set(['scotland', 'wales', 'northern ireland', 'schottland', 'ecosse']),
  STATE = new Map(Object.entries(STATES).map(([c, n]) => [words(n), c])),
  LETTERS = {
    CA: 'AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NL Newfoundland and Labrador|NS Nova Scotia|NT Northwest Territories|NU Nunavut|ON Ontario|PE Prince Edward Island|PEI Prince Edward Island|QC Quebec|PQ Quebec|SK Saskatchewan|YT Yukon',
    AU: 'ACT Australian Capital Territory|NSW New South Wales|NT Northern Territory|QLD Queensland|SA South Australia|TAS Tasmania|VIC Victoria|WA Western Australia',
  },
  PROVINCES = new Map(); // their letters, and their names -> [[country, name]]
for (const [cc, l] of Object.entries(LETTERS))
  for (const x of l.split('|')) {
    const [c, ...name] = x.split(' ');
    const n = words(name.join(' '));
    for (const k of [c, n]) PROVINCES.set(k, [...(PROVINCES.get(k) || []).filter(x => k === c || x[0] !== cc), [cc, n]]);
  }
/** The states or provinces that a text can mean: [[a key that is equal for all ways to write it, two letters of the country]]. */
function statesOf(v) {
  const s = String(v).trim().replace(/\./g, ''),
    w = words(s),
    up = s.toUpperCase(),
    short = s.length < 4 && (s === up || /^\p{Lu}\p{Ll}+$/u.test(s)), // “IL”, “Vic”
    out = [];
  if (short && STATES[up]) out.push(['US ' + up, 'US']);
  if (STATE.has(w)) out.push(['US ' + STATE.get(w), 'US']);
  for (const [cc, name] of PROVINCES.get(short ? up : w) || []) out.push([keyOf(cc, name), cc]);
  for (const r of regionsOf(s)) if (r.cc !== 'US' && !out.some(x => x[1] === r.cc)) out.push([`${r.cc} ${r.box}`, r.cc]);
  return out;
}
/** “Bavaria” and “Bayern” have one outline. Before the list of outlines is here, or without one, it is the name. */
const keyOf = (cc, name) => {
  const r = regionsOf(name).find(r => r.cc === cc);
  return `${cc} ${r ? r.box : name}`;
};

/* ---- towns ---- */
const NICK = new Map(
    Object.entries({
      nyc: 'new york',
      ny: 'new york',
      'new york city': 'new york',
      la: 'los angeles',
      sf: 'san francisco',
      dc: 'washington',
      'washington dc': 'washington',
      'washington d c': 'washington',
      philly: 'philadelphia',
      hk: 'hong kong',
    }),
  ),
  BOROUGH = set('manhattan brooklyn queens bronx'),
  town = s => {
    const w = words(s)
      .replace(/^(?:greater|city of|town of|village of|stadt|ville de|comune di|the) (?=\p{L}{3})/u, '')
      .replace(/^(?:st|sankt|ste|sainte) /, 'saint ');
    return NICK.get(w) || w;
  },
  /** One town, or one name that says more than the other: “Oslo” and “Oslo kommune”. */
  sameTown = (x, y) =>
    x === y || `${x} `.startsWith(y + ' ') || `${y} `.startsWith(x + ' ') || alsoCalled(x).some(t => t.names.has(y));

/* ---- an address ---- */
const WAYS = { st: 'street', str: 'strasse', rd: 'road', ave: 'avenue', av: 'avenue', blvd: 'boulevard', bd: 'boulevard', dr: 'drive', ln: 'lane', sq: 'square', pl: 'place', hwy: 'highway', ct: 'court', ter: 'terrace', pkwy: 'parkway', cres: 'crescent', rte: 'route', pza: 'plaza', avda: 'avenida', cl: 'close', al: 'allee' }, // prettier-ignore
  WAY = new Set([
    ...Object.values(WAYS),
    ...set(
      'way row mews hill circle gardens embankment quay broadway rue via viale corso calle paseo carrer rua praca piazza plaza quai impasse platz weg gasse damm ufer laan straat gade gatan gata vei vej ulica',
    ),
  ]),
  SIDES = { n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest' },
  SIDE = new Set(Object.values(SIDES)),
  LITTLE = set(
    'the de la le les du des d l of der die das den am an im in zum zur del della di da do dos y and und et no nr saint jr sr bis',
  ),
  TENTHS = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' '),
  ONES = 'one two three four five six seven eight nine ten'.split(' '),
  nth = n => n + (/1[123]$/.test(n) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'),
  /** “Fifth” and “5th”, “Hauptstr.” and “Hauptstraße”. */
  plain = w =>
    WAYS[w] ||
    SIDES[w] ||
    (TENTHS.includes(w) ? nth(TENTHS.indexOf(w) + 1) : w.replace(/(?<=\p{L}{3})str(?:asse)?$/u, 'strasse')),
  // a part of a building
  UNIT =
    /(?<![\p{L}\p{N}])(unit|suite|ste|flat|apartment|apt|room|shop|studio|floor|fl|building|bldg|block|hall|gate|halle|etage)\.?\s*(?:no\.?\s*|#\s*)?(\d{1,4}[a-z]?|[a-z])(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(\d{1,3})(?:st|nd|rd|th|\.)?\s+(floor|etage|stock|og)(?=\s*(?:[,;]|$))/giu,
  UNITS = { ste: 'suite', apt: 'flat', apartment: 'flat', fl: 'floor', etage: 'floor', stock: 'floor', og: 'floor', bldg: 'building', halle: 'hall' }, // prettier-ignore
  NUMBER = /^\d+[a-z]?(?:[-–/]\d*[a-z]?)?$/i,
  // postcodes: Britain, Canada, the Netherlands, and those of numbers only, with the letters of the country or without
  ZIP =
    /(?<![\p{L}\p{N}])(?:[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}|[A-Z]\d[A-Z]\s?\d[A-Z]\d|\d{4}\s?[A-Z]{2}|(?:[A-Z]{1,2}-)?(?:\d{5}-\d{4}|\d{3}-\d{4}|\d{3} \d{2}|\d{4,6}))(?![\p{L}\p{N}])/u,
  tokens = s =>
    s.split(/\s+/).flatMap(raw => {
      if (NUMBER.test(raw)) return [{ raw, w: raw.toLowerCase(), no: true }];
      return words(raw)
        .split(' ')
        .filter(Boolean)
        .map(w => ({ raw, w: plain(w) }));
    }),
  zipOf = s => s.toLowerCase().replace(/^[a-z]{1,2}-(?=\d)/, '').replace(/[\s-]/g, ''), // prettier-ignore
  empty = () => ({
    no: [],
    core: [],
    way: '',
    sides: [],
    units: new Map(),
    names: [],
    towns: [],
    zips: [],
    states: [],
    lands: [],
  });

/** What stands behind a street, or under Town, from its parts: the country, the state, the postcode and the towns. */
function behind(parts, o, under = false) {
  const l = [];
  for (let x of parts) {
    for (let m; (m = ZIP.exec(x));) {
      o.zips.push(zipOf(m[0]));
      x = `${x.slice(0, m.index)} ${x.slice(m.index + m[0].length)}`;
    }
    x = x.replace(/^[\s.-]+|[\s-]+$/g, '').replace(/\s+/g, ' ');
    const m = /^(.*\p{L}{2}.*) ([A-Z]{2,3})$/u.exec(x); // “Springfield IL”
    if (m && (statesOf(m[2]).length || landOf(m[2]))) l.push(m[1], m[2]);
    else if (x) l.push(x);
  }
  for (let i = l.length - 1; i >= 0; i--) {
    const x = l[i],
      w = words(x),
      land = landOf(x),
      st = statesOf(x),
      add = () => o.towns.unshift(town(x)),
      // in America, Canada and Australia a town is not called like its state, with a few exceptions
      plainly = st.some(s => /^(?:US|CA|AU)$/.test(s[1])) && !/^(?:new york|washington|victoria)$/.test(w);
    // the first one is the town, unless it is the only one and says something else
    if (!i && (under || l.length > 1 || !(land || plainly))) add();
    else if (land && x.length > 3 && w !== 'georgia' && !o.lands.length) o.lands = [land];
    else if (st.length && !o.states.length) {
      // “WA” is in two countries, and “DE” behind a town can be Delaware and Germany
      const here = st.filter(s => o.lands.includes(codeName(s[1]))),
        of = here.length ? here : st;
      o.states = of.map(s => s[0]);
      if (!o.lands.length) o.lands = [...new Set([...of.map(s => codeName(s[1])), land])].filter(Boolean);
      if (i && !plainly && x.length > 3) add(); // “Westminster, London”
    } else if (land && !o.lands.length) o.lands = [land];
    else if (w) add();
  }
  if (BOROUGH.has(o.towns[0]) && (!o.states.length || o.states.includes('US NY'))) o.towns.push('new york');
}

/** An address, taken apart. */
function address(text) {
  const o = empty(),
    parts = String(text)
      .replace(UNIT, (_, kind, no, n, floor) => {
        const k = (kind || floor).toLowerCase();
        o.units.set(UNITS[k] || k, (no || n).toLowerCase());
        return ' ';
      })
      .split(/[,;\n]/)
      .map(x =>
        x
          .replace(/\s+/g, ' ')
          .trim()
          .replace(
            /^(one|two|three|four|five|six|seven|eight|nine|ten) (?=\S+ \S)/i,
            (_, w) => ONES.indexOf(w.toLowerCase()) + 1 + ' ',
          ),
      ) // “One Microsoft Way”
      .filter(x => /[\p{L}\p{N}]/u.test(x)),
    hasWay = x => tokens(x).some(t => WAY.has(t.w) || /strasse$/.test(t.w)),
    hasNo = x => /\p{L}/u.test(x) && /(?<![\p{L}\p{N}])\d+[a-z]?(?![\p{L}\p{N}])/iu.test(x),
    // “1234 Oakwood” begins with four figures, as “8001 Zürich” does
    oddOne = /^\d{1,5} (?=\p{L})(.+)$/u.exec(parts[0] || ''),
    at = [
      x => hasWay(x) && /\d/.test(x),
      x => hasNo(x.replace(ZIP, ' ')),
      hasWay,
      x => x === parts[0] && oddOne && !townsNamed(words(oddOne[1])).length && !alsoCalled(words(oddOne[1])).length,
    ]
      .map(f => parts.findIndex(f))
      .find(i => i >= 0);
  if (at === undefined) {
    if (parts.length) o.names = [words(parts[0].replace(ZIP, ' ')) || words(parts[0])];
    behind(parts.slice(1), o);
    return o;
  }
  o.street = true;
  o.names = parts.slice(0, at).map(words);
  let l = tokens(parts[at]),
    tail = [];
  const front = l.findIndex(t => !t.no);
  if (front > 0) {
    o.no = l.slice(0, front).map(t => t.w);
    l = l.slice(front);
    // “1 Main Street York”: behind the street stands the town
    const way = l.findLastIndex((t, i) => i > 0 && WAY.has(t.w));
    if (way > 0) {
      tail = l.slice(way + 1);
      l = l.slice(0, way + 1);
      const isSide = () => SIDE.has(tail[0]?.w) && !(tail.length > 1 && townsNamed(tail.map(t => t.w).join(' ')).length);
      while (isSide()) l.push(tail.shift());
    }
  } else {
    o.no = l.filter(t => t.no).map(t => t.w);
    l = l.filter(t => !t.no);
  }
  l = l.filter(t => !LITTLE.has(t.w) && !(SIDE.has(t.w) && o.sides.push(t.w)));
  // the word for the kind of street: the last one in “St James Street”, the first in “Rue de Rivoli”
  const last = l.findLastIndex(t => WAY.has(t.w)),
    way = WAY.has(l[0]?.w) && last !== l.length - 1 ? 0 : last;
  o.way = l[way]?.w || '';
  o.core = l.filter((t, i) => i !== way && !(i < way && /^st\.?$/i.test(t.raw))).map(t => t.w);
  behind([tail.map(t => t.raw).join(' '), ...parts.slice(at + 1)].filter(Boolean), o);
  return o;
}
const meets = (a, b) => a.some(x => b.includes(x)),
  clash = (a, b) => a.length > 0 && b.length > 0 && !meets(a, b),
  nos = l => l.flatMap(x => x.split(/[-–/]/)).filter(Boolean);
/** Whether two streets with their numbers are one. */
function sameStreet(a, b) {
  for (const [k, v] of a.units) if (b.units.has(k) && b.units.get(k) !== v) return false;
  if (!a.street || !b.street) {
    const both = !a.street && !b.street,
      // “Town Hall, York” and “Town Hall, 1 High Street, York”. One that only says the town is no other place
      within = (x, y) => x.names.some(n => y.towns.some(t => sameTown(town(n), t)));
    return (
      (!a.street && !a.names.length) ||
      (!b.street && !b.names.length) ||
      a.names.some(n => b.names.some(m => n === m || (both && (sameName(n, m) || sameTown(town(n), town(m)))))) ||
      (!a.street && within(a, b)) ||
      (!b.street && within(b, a))
    );
  }
  if (clash(nos(a.no), nos(b.no)) || clash(a.sides, b.sides)) return false;
  if (glued(a) === glued(b)) return true; // “Bahnhof Str. 5” and “Bahnhofstraße 5”
  if (a.way && b.way && a.way !== b.way) return false;
  const rest = (x, y) => x.core.filter(w => !y.core.some(v => near(w, v, x, y)) && !y.towns.some(t => t.split(' ').includes(w))),
    [x, y] = [rest(a, b), rest(b, a)];
  if (x.length && y.length) return false;
  // “12 King Street” and “12 King William Street” are both written out
  return !(x.length || y.length) || !(a.way && b.way);
}
const near = (w, v, x, y) =>
    w === v || (x.core.length > 1 && y.core.length > 1 && (w.length === 1 || v.length === 1) && w[0] === v[0]), // “J F Kennedy”
  glued = o => [...o.core, o.way].join(''),
  DULL = set('the hall hotel house building centre center town city central main old new'),
  /** “Hilton Hotel” and “The Hilton”. */
  sameName = (n, m) => n === m || n.split(' ').some(w => w.length > 2 && !DULL.has(w) && m.split(' ').includes(w));

/* ---- two items ---- */
const read = new Map(); // [what stands above it, the text] -> taken apart
function parsed(kind, v) {
  const k = kind + '|' + v;
  let o = read.get(k);
  if (o) return o;
  if (kind === 'street') o = address(v);
  else {
    o = empty();
    if (kind === 'land') o.lands = [landOf(v) || words(v)];
    else if (kind === 'state' || kind === 'region') o[kind + 's'] = [...statesOf(v).map(s => s[0]), words(v)];
    else if (kind === 'zip') o.zips = [zipOf(v.trim())];
    else if (kind === 'town') behind(v.split(/[,;\n]/), o, true);
    else o[kind] = [words(v)];
  }
  if (read.size > 20000) read.clear();
  read.set(k, o);
  return o;
}
/** All that an item says about where it lies: [[what it is, the text, taken apart]]. */
const said = facts => {
  const out = [];
  for (const [k, v] of Object.entries(facts || {})) {
    if (!given(v)) continue;
    const key = plainKey(k);
    for (const t in LIES) if (LIES[t].test(key)) out.push([t, String(v), parsed(t, String(v))]);
  }
  return out;
};
const sameZip = (x, y) =>
    x === y ||
    // “SW1A” is the beginning of “SW1A 2AA”, and nine figures have four more behind five
    (/^[a-z]/.test(x + y) && (x.startsWith(y) || y.startsWith(x))) ||
    (x.length + y.length === 14 && (x.startsWith(y) || y.startsWith(x)) && /^\d+$/.test(x + y)),
  starts = (x, y) => `${x} `.startsWith(y + ' ') || `${y} `.startsWith(x + ' ');
/**
 * Whether two places, or two events, of one name lie in one spot as far as their details say: true, false, or null when they say
 * nothing about it that can be compared. Gives the two texts when they are different: [v, w].
 */
export function spotOf(a, b) {
  if (!/^(place|event)$/.test(a.kind)) return null;
  const [l, m] = [said(a.facts), said(b.facts)];
  if (!l.length || !m.length) return null;
  const all = (l, k) => l.flatMap(([t, v, o]) => (o[k] || []).map(x => [x, v, t])),
    /** Compares one thing that both say. Gives the texts when none of one is among those of the other. */
    other = (k, same, pick = x => x) => {
      const [x, y] = [all(l, k), all(m, k)];
      if (!x.length || !y.length) return null;
      found = true;
      return pick(x).some(p => y.some(q => same(p[0], q[0]))) || pick(y).some(p => x.some(q => same(p[0], q[0])))
        ? null
        : [x[0][1], y[0][1]];
    };
  let found = null;
  for (const [t, v, o] of l)
    if (t === 'street')
      for (const [u, w, p] of m)
        if (u === 'street') {
          if (!sameStreet(o, p)) return [v, w];
          found = true;
        }
  const is = (x, y) => x === y;
  // the first town of one has to be among those of the other: two towns of one county are two
  return other('lands', is) || other('states', is) || other('regions', starts) || other('county', starts) || other('district', starts) || other('zips', sameZip) || (all(l, 'zips').length && all(m, 'zips').length && found ? null : other('towns', sameTown, x => x.slice(0, 1))) || found; // prettier-ignore
}
