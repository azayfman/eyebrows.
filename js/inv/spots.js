// Where a place or an event of a case lies, in the words that stand under Country, Town or Address, and whether two of them lie in one
// spot. Nobody can know all ways to write an address. So two are only one spot when at most one of them says something that the other
// one does not speak of: “12 Oak Road” and “12 Oak Road, Leeds”. What is left over on both sides makes two: “12 Oak Road” and “12 Oak
// Grove”. One spot that stands there twice is soon seen and joined, but two that became one are not.
import { STATES } from '../core/geo.js';
import { alsoCalled, codeName, countryOf, given, plainKey, regionsOf, townsCalled, townsNamed, words } from './kinds.js';

const set = s => new Set(s.split(' ')),
  /* What stands above the words that say where something lies, in the languages that lists are often in. */
  LIES = {
    street:
      /^((street|full|postal) address|address|street|adresse|anschrift|stra(ß|ss)e|rue|calle|direcci[oó]n|indirizzo|endere[cç]o|adres|adress|location|venue|ubicaci[oó]n|lieu|lugar|luogo)$/i,
    land: /^(country|land|pays|pa[ií]s|paese|kraj)$/i,
    state: /^(state|province|bundesland|kanton|canton|oblast|provinz|provincia|d[eé]partement)$/i,
    town: /^(town|city|ort|stadt|municipality|village|settlement|locality|ville|commune|ciudad|citt[aà]|cidade|miasto|gemeinde|kommune|comune|municipio|localit[eé]|localidad|plaats|stad)$/i,
    zip: /^(post ?code|zip( ?code)?|plz|postal ?code|postleitzahl|code postal|c[oó]digo postal|postnummer)$/i,
    region: /^region$/i,
    county: /^(county|landkreis|kreis)$/i,
    district: /^(district|borough|suburb|neighbou?rhood|bezirk|stadtteil|arrondissement|quartier|barrio)$/i,
    no: /^((house|street|building) ?(no\.?|nr\.?|num(ber)?)|haus ?(nummer|nr\.?))$/i,
    unit: /^(unit|flat|apartment|apt\.?|suite|room|floor|etage|stockwerk|wohnung|zimmer|hangar|plot)( ?(no\.?|nr\.?|num(ber)?))?$/i,
  },
  kinds = new Map(), // the name of a detail -> what it says of these
  kindOf = key => {
    let t = kinds.get(key);
    if (t === undefined) {
      const x = plainKey(key).replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2').replace(/[_\s]+/g, ' ').trim(); // prettier-ignore
      t = Object.keys(LIES).find(k => LIES[k].test(x)) || '';
      if (kinds.size > 5000) kinds.clear();
      kinds.set(key, t);
    }
    return t;
  };
/** Whether a detail of this name says where something lies. before: the name of the one before it: “Nr.” behind “Straße” is the house. */
export const saysWhere = (key, before = '') => !!kindOf(key) || isHouse(key, before);
export const isHouse = (key, before) => /^(nr|no|n[°º]|number|num[eé]ro|n[uú]mero|nummer)\.?$/i.test(key) && kindOf(before) === 'street'; // prettier-ignore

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
  town = s => {
    const w = words(s)
      .replace(/^(?:greater|city of|town of|village of|stadt|ville de|comune di|the) (?=\p{L}{3})/u, '')
      .replace(/^(?:st|sankt|ste|sainte) /, 'saint ');
    return NICK.get(w) || w;
  },
  // “Koeln” for “Köln”
  noUmlaut = w => w.replace(/([aou])e(?=\p{L})/gu, '$1'),
  /** The rows of the list of towns for a name: those that are called so, or the one that is called so in another language. */
  rowsFor = w => {
    for (const x of new Set([w, noUmlaut(w)])) {
      const own = townsNamed(x),
        l = own.length ? own : townsCalled(x);
      if (l.length) return l;
    }
    return [];
  },
  isKnown = w => rowsFor(w).length > 0 || alsoCalled(w).length > 0,
  // what may stand behind the name of a town without making another one of it: “Oslo kommune”, “Freiburg im Breisgau”
  BEHIND =
    /^(?:kommune|municipality|gemeinde|stadt|city|town|commune|am|an der|im|in der|bei|ob der|vor der|upon|on|sur|sous|under|d c|dc|a \p{L}|\d{1,2}(?:e|er)?$)(?: |$)/u, // also “Dublin 1”
  little = w => w.replace(/ (?:am|an|der|im|in|bei|ob|vor|upon|on|sur|sous|under)(?= )/g, ''),
  pairs = new Map(),
  /** One town, in any of its names. “Miami” and “Miami Beach” are two, and so are “Valence” and “Valencia”. */
  sameTown = (x, y) => {
    if (x === y) return true;
    const k = `${x}|${y}`;
    let yes = pairs.get(k);
    if (yes === undefined) {
      const [p, q] = [rowsFor(x), rowsFor(y)],
        [s, l] = x.length < y.length ? [x, y] : [y, x];
      yes =
        p.length && q.length
          ? p.some(c => q.includes(c))
          : alsoCalled(x).some(t => t.names.has(y)) ||
            little(x) === little(y) ||
            noUmlaut(x) === noUmlaut(y) ||
            (l.startsWith(s + ' ') && BEHIND.test(l.slice(s.length + 1)));
      if (pairs.size > 50000) pairs.clear();
      pairs.set(k, yes);
    }
    return yes;
  };

/* ---- an address ---- */
const WAYS = { st: 'street', str: 'strasse', rd: 'road', ave: 'avenue', av: 'avenue', avenida: 'avenue', cad: 'caddesi', sok: 'sokak', ul: 'ulica', ул: 'улица', вул: 'вулиця', blvd: 'boulevard', bd: 'boulevard', dr: 'drive', ln: 'lane', sq: 'square', pl: 'place', hwy: 'highway', ct: 'court', ter: 'terrace', pkwy: 'parkway', cres: 'crescent', rte: 'route', pza: 'plaza', avda: 'avenue', cl: 'close', al: 'allee' }, // prettier-ignore
  WAY = new Set([
    ...Object.values(WAYS),
    ...set(
      'way row mews hill circle gardens embankment quay broadway rue via viale corso calle paseo carrer rua praca piazza plaza quai impasse platz weg gasse damm ufer laan straat gade gatan gata vei vej ulica grove trail view rise walk parade loop approach caddesi sokak utca улица вулиця',
    ),
  ]),
  SIDES = { n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest' },
  SIDE = new Set(Object.values(SIDES)),
  LITTLE = set(
    'the de la le les du des d l of der die das den am an im in zum zur del della di da do dos y and und et no nr nº n° n saint jr sr д дом',
  ),
  TENTHS = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' '),
  ONES = 'one two three four five six seven eight nine ten eleven twelve'.split(' '),
  nth = n => n + (/1[123]$/.test(n) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'),
  /** “Fifth” and “5th”, “Hauptstr.” and “Hauptstraße”. */
  plain = w =>
    WAYS[w] ||
    SIDES[w] ||
    (TENTHS.includes(w) ? nth(TENTHS.indexOf(w) + 1) : noUmlaut(w.replace(/(?<=\p{L}{3})str(?:asse)?$/u, 'strasse'))),
  // a part of a building
  UNIT =
    /(?<![\p{L}\p{N}])(unit|suite|ste|flat|apartment|apt|room|shop|studio|floor|fl|building|bldg|block|hall|gate|halle|etage)\.?\s*(?:no\.?\s*|#\s*)?(\d{1,4}[a-z]?|[a-z])(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(\d{1,3})(?:st|nd|rd|th|\.)?\s+(floor|etage|stock|og)(?=\s*(?:[,;]|$))/giu,
  UNITS = { ste: 'suite', apt: 'flat', apartment: 'flat', fl: 'floor', etage: 'floor', stock: 'floor', og: 'floor', bldg: 'building', halle: 'hall' }, // prettier-ignore
  NUMBER = /^\d+[a-z]?(?:[-–/]\d*[a-z]?)?$/i,
  // postcodes: Britain, also only the first half, Canada, the Netherlands, and those of numbers, with the letters of the country or without
  ZIP =
    /(?<![\p{L}\p{N}])(?:[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}|[A-Z]\d[A-Z]\s?\d[A-Z]\d|[A-Z]{1,2}\d[A-Z\d]?$|\d{4}\s?[A-Z]{2}|(?:[A-Z]{1,2}-)?(?:\d{5}-\d{4}|\d{4}-\d{3}|\d{3}-\d{4}|\d{2}-\d{3}|\d{3} \d{2}|\d{4,6}))(?![\p{L}\p{N}])/u,
  tokens = s =>
    s.split(/\s+/).flatMap(raw => {
      if (NUMBER.test(raw)) return [{ raw, w: raw.toLowerCase(), no: true }];
      return words(raw)
        .split(' ')
        .filter(Boolean)
        .map(w => ({ raw, w: plain(w), no: NUMBER.test(w) })); // “No:5”
    }),
  zipOf = s => s.toLowerCase().replace(/^[a-z]{1,2}-(?=\d)/, '').replace(/[\s-]/g, '').replace(/^0+(?=\d{3,}$)/, ''), // prettier-ignore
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
}

/** The text in one way to write it: figures, commas, “King’s” and “Kings”, “5 a” and “5a”, “路88” and “路 88”. */
const tidy = s =>
    String(s)
      .normalize('NFC')
      .replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660)
      .replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6f0)
      .replace(/[，、،；]/g, ',')
      .replace(/(?<=\p{L})['’´`](?=s(?!\p{L}))/gu, '')
      .replace(/ [-–—] /g, ', ') // “São Paulo - SP”
      .replace(/(?<![\p{L}\p{N}])c\/ ?(?=\p{L})/giu, 'calle ')
      .replace(/^\s*(\d{1,5}[a-z]?(?:[-–/]\d+)?)\s*,\s*(?=\p{L})/iu, '$1 ') // “10, rue de Rivoli”
      .replace(/(?<=\d) (bis|ter|quater|[a-z])(?=\s*(?:[,;\n]|$))|(?<=^\d+) (bis|ter|quater)(?= )/gi, (_, x, y) => x || y)
      .replace(/([\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\p{sc=Thai}])(?=\d)/gu, '$1 '),
  // “5”, “No. 5” and “д. 5” behind a comma
  ALONE = /^((?:no|nr|num|д|дом|hausnummer)[.:]?|n[.:º°]|[№#])?\s*(\d{1,5}[a-z]?(?:[-–/]\d+[a-z]?)?)$/i,
  /** The town of “8001 Zürich” or “Zürich 8001” without its postcode, or ''. “PO Box 1234” and “Corrientes 1234” have none. */
  townOf = x => {
    const rest = x.replace(ZIP, ' ').trim();
    return rest !== x && rest && (isKnown(words(rest)) || /^(?:[A-Z]{1,2}-)?\d{5}/.test(x) || /^\d{4} ?[A-Z]{2} |[A-Z]$/.test(x))
      ? rest
      : '';
  };
/** An address, taken apart. */
function address(text) {
  const o = empty(),
    hasWay = x => tokens(x).some(t => WAY.has(t.w) || /strasse$/.test(t.w)),
    hasNo = x => /\p{L}/u.test(x) && /(?<![\p{L}\p{N}])\d+[a-z]?(?![\p{L}\p{N}])/iu.test(x),
    parts = [];
  for (let x of tidy(text)
    .replace(UNIT, (_, kind, no, n, floor) => {
      const k = (kind || floor).toLowerCase();
      o.units.set(UNITS[k] || k, (no || n).toLowerCase().replace(/^(\d+)(?:st|nd|rd|th)$/, '$1'));
      return ' ';
    })
    .split(/[,;\n]/)) {
    x = x
      .replace(/\s+/g, ' ')
      .trim()
      .replace(
        /^(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?=\S+ \S)/i,
        (_, w) => ONES.indexOf(w.toLowerCase()) + 1 + ' ', // “One Microsoft Way”
      );
    if (!/[\p{L}\p{N}]/u.test(x)) continue;
    const m = parts.length && ALONE.exec(x),
      last = parts.at(-1);
    // “Via Roma, 5”, but “Milano, 20121”
    if (m && !/\d/.test(last) && (m[1] || parseInt(m[2]) < (hasWay(last) ? 1e4 : 1e3)))
      parts[parts.length - 1] = `${last} ${m[2]}`;
    else parts.push(x);
  }
  // “1234 Oakwood” begins with four figures, as “8001 Zürich” does
  const oddOne = /^\d{1,5} (?=\p{L})(.+)$/u.exec(parts[0] || ''),
    at = [
      x => hasWay(x) && /\d/.test(x),
      (x, i) => hasNo(i ? x.replace(ZIP, ' ') : townOf(x) || x),
      hasWay,
      x => x === parts[0] && oddOne && !isKnown(words(oddOne[1])),
    ]
      .map(f => parts.findIndex(f))
      .find(i => i >= 0);
  if (at === undefined) {
    if (parts.length) {
      const first = townOf(parts[0]);
      o.names = [town(first || parts[0])];
      if (first) o.zips.push(zipOf(ZIP.exec(parts[0])[0]));
    }
    behind(parts.slice(1), o);
    return o;
  }
  o.street = true;
  // “1055 Budapest, Kossuth tér 1”: the town can stand before the street
  const before = parts.slice(0, at).filter(x => !townOf(x));
  o.names = before.map(words);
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
  behind([tail.map(t => t.raw).join(' '), ...parts.slice(0, at).filter(townOf), ...parts.slice(at + 1)].filter(Boolean), o); // prettier-ignore
  return o;
}
/** What of one list is not in the other one. */
const left = (x, y, same = (a, b) => a === b) => x.filter(p => !y.some(q => same(p, q))),
  /** Whether each of two lists has something that the other one has not. */
  parted = (x, y, same) => left(x, y, same).length > 0 && left(y, x, same).length > 0,
  nos = l => l.flatMap(x => x.split(/[-–/]/)).filter(Boolean),
  apart = s => s.split(' ').filter(w => !LITTLE.has(w)).map(plain), // prettier-ignore
  glued = o => [...o.core, o.way].join(''),
  DULL = set('hall hotel house building centre center town city central main old new station road street'),
  /** “Hilton Hotel” and “The Hilton”, but not “Hyde Park” and “Finsbury Park”. One has to hold all words of the other. */
  sameName = (n, m) => {
    if (n === m || n.replaceAll(' ', '') === m.replaceAll(' ', '')) return true;
    const [x, y] = [apart(n), apart(m)],
      [s, l] = x.length < y.length ? [x, y] : [y, x];
    if (isKnown(n) && isKnown(m)) return sameTown(town(n), town(m));
    return s.some(w => !DULL.has(w)) && !left(s, l).length;
  };
/** Whether two streets with their numbers can be one. */
function sameStreet(a, b) {
  for (const [k, v] of a.units) if (b.units.has(k) && b.units.get(k) !== v) return false;
  if (!a.street || !b.street) {
    const names = a.names.some(n => b.names.some(m => sameName(n, m) || (!a.street && !b.street && sameTown(town(n), town(m))))),
      // “Town Hall, York” and “Town Hall, 1 High Street, York”. One that only says the town is no other place
      within = (x, y) => !x.street && x.names.some(n => y.towns.some(t => sameTown(town(n), t)));
    return (!a.street && !a.names.length) || (!b.street && !b.names.length) || names || within(a, b) || within(b, a);
  }
  if (parted(nos(a.no), nos(b.no)) || parted(a.sides, b.sides)) return false;
  // what stands before the street: a house, a floor, or the street itself before “No. 5”
  if (a.names.length && b.names.length && !a.names.every(n => b.names.some(m => sameName(n, m))) && !b.names.every(n => a.names.some(m => sameName(n, m)))) return false; // prettier-ignore
  if (glued(a) === glued(b)) return true; // “Bahnhof Str. 5” and “Bahnhofstraße 5”
  const all = o => [...o.core, o.way].filter(Boolean),
    // “1 Main Street York”, where the town is not in the list
    rest = (x, y) => left(all(x), all(y), (w, v) => near(w, v, x, y)).filter(w => !y.towns.some(t => t.split(' ').includes(w))),
    [x, y] = [rest(a, b), rest(b, a)];
  if (x.length && y.length) return false;
  // “12 King Street” and “12 King William Street” are both written out
  return !(x.length || y.length) || !(a.way && b.way);
}
const near = (w, v, x, y) =>
  w === v || (x.core.length > 1 && y.core.length > 1 && (w.length === 1 || v.length === 1) && w[0] === v[0]); // “J F Kennedy”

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
    else if (kind === 'state') o.states = [...statesOf(v).map(s => s[0]), words(v)];
    else if (kind === 'region') o.regions = [...statesOf(v).map(s => s[0]), plainArea(v)];
    else if (kind === 'zip') o.zips = [zipOf(v.trim())];
    else if (kind === 'town') behind(v.split(/[,;\n]/), o, true);
    else if (kind === 'no') o.houses = [words(v).replaceAll(' ', '')];
    else o[kind] = [plainArea(v)];
  }
  if (read.size > 20000) read.clear();
  read.set(k, o);
  return o;
}
/** “Kent” for “Kent County” and “County Kent”. */
const plainArea = v =>
    words(v).replace(/^(?:county|district|region|landkreis|kreis) (?=\p{L})| (?:county|district|region|oblast)$/u, ''),
  PLAIN = ['lands', 'states', 'regions', 'county', 'district', 'houses', 'zips', 'towns'],
  known = new WeakMap(); // the details of an item -> { n: how many, of: the ones that say where, is: what they say }
/**
 * All that the details of an item say about where it lies, or null: { streets: [[text, taken apart]], units: {name: value}, and under
 * each of PLAIN [[what, text]] }. One detail can hold several texts, when it stood in several rows: “1 Main Street; 1 Main Street, York”.
 */
function said(facts) {
  if (!facts) return null;
  const names = Object.keys(facts),
    had = known.get(facts);
  if (had && had.n === names.length && had.of.every(([k, v]) => facts[k] === v)) return had.is;
  const of = [];
  let is = null;
  for (const k of names) {
    const t = kindOf(k);
    if (!t || !given(facts[k])) continue;
    of.push([k, facts[k]]);
    is ||= { streets: [], units: {}, ...Object.fromEntries(PLAIN.map(p => [p, []])) };
    if (t === 'unit') {
      // “5” and “B”, but not “kg”
      if (/\d|^\s*\p{L}\s*$/u.test(facts[k])) is.units[words(plainKey(k))] = words(facts[k]);
      continue;
    }
    let l = String(facts[k]).split('; ');
    if (t === 'street' && l.filter(x => address(x).street).length < 2) l = [l.join(', ')]; // “1 Main Street; York; UK” is one
    // what stood beside each of them in the list: “York (Owner Acme Ltd); York, UK (Owner Kite Ltd)”
    if (l.length > 1 && l.every(x => x.endsWith(')'))) l = l.map(x => x.replace(/ \([^()]*(?:\([^()]*\)[^()]*)*\)$/, ''));
    for (const v of l) {
      if (!v.trim()) continue;
      const o = parsed(t, v);
      if (t === 'street') is.streets.push([v, o]);
      for (const p of PLAIN) for (const x of o[p] || []) is[p].push([x, v]);
    }
  }
  known.set(facts, { n: names.length, of, is });
  return is;
}
const is = (x, y) => x === y,
  sameZip = (x, y) => {
    if (x === y) return true;
    const [s, l] = x.length < y.length ? [x, y] : [y, x];
    if (!l.startsWith(s)) return false;
    // “SW1A” is the first half of “SW1A 2AA”, and nine figures have four more behind five
    return /^\d+$/.test(l) ? s.length === 5 && l.length === 9 : s === l.slice(0, -3) || (/^\d{4}[a-z]{2}$/.test(l) && s.length === 4);
  },
  one = (l, m, same) => l.some(p => m.some(q => same(p[0], q[0]))),
  /* One thing that both say after the other, and how two of it are compared. */
  STEPS = [['lands', is], ['states', is], ['regions', is], ['county', is], ['district', is], ['houses', is], ['zips', sameZip]]; // prettier-ignore
/**
 * Whether two places, or two events, of one name lie in one spot as far as their details say: true, false, or null when they say
 * nothing about it that can be compared. Gives the two texts when they are different: [v, w].
 */
export function spotOf(a, b) {
  if (!/^(place|event)$/.test(a.kind)) return null;
  const l = said(a.facts),
    m = l && said(b.facts);
  if (!m) return null;
  let found = null;
  for (const [k, same] of STEPS) {
    if (!l[k].length || !m[k].length) continue;
    if (!one(l[k], m[k], same)) return [l[k][0][1], m[k][0][1]];
    found = true;
  }
  for (const k in l.units)
    if (k in m.units) {
      if (l.units[k] !== m.units[k]) return [`${k} ${l.units[k]}`, `${k} ${m.units[k]}`];
      found = true;
    }
  for (const [v, o] of l.streets)
    for (const [w, p] of m.streets) {
      if (v !== w && !sameStreet(o, p)) return [v, w];
      found = true;
    }
  const [x, y] = [l.towns, m.towns];
  if (!x.length || !y.length) return found;
  // the first town of one has to be among those of the other: two towns of one county are two. And “Ashford, Kent” and “Ashford,
  // Middlesex” are two, because each says something that the other one does not
  const first = y.some(q => sameTown(x[0][0], q[0])) || x.some(p => sameTown(p[0], y[0][0]));
  return (first && !parted(x, y, (p, q) => sameTown(p[0], q[0]))) || [x[0][1], y[0][1]];
}
