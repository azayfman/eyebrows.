// Where a place or an event of a case lies, in the words that stand under Country, Town or Address, and whether two of them lie in one
// spot. Nobody can know all ways to write an address. So two are only one spot when at most one of them says something that the other
// one does not speak of: “12 Oak Road” and “12 Oak Road, Leeds”. What is left over on both sides makes two: “12 Oak Road” and “12 Oak
// Grove”. One spot that stands there twice is soon seen and joined, but two that became one are not.
import { STATES, km } from '../core/geo.js';
import { alsoCalled, codeName, countryOf, given, plainKey, regionsOf, townsCalled, townsNamed, words } from './kinds.js';

const set = s => new Set(s.split(' ')),
  /* What stands above the words that say where something lies, in the languages that lists are often in. */
  LIES = {
    street:
      /^((street|full|postal) address|address|address ?(line ?)?1|street|adresse|anschrift|stra(ß|ss)e|straat|адрес|улица|адреса|вулиця|rue|gata|ulica|calle|direcci[oó]n|indirizzo|endere[cç]o|adres|adress|location|venue|ubicaci[oó]n|lieu|lugar|luogo)$/i,
    land: /^(country|land|pays|pa[ií]s|paese|kraj|страна|країна)$/i,
    state: /^(state|province|bundesland|kanton|canton|oblast|provinz|provincia|d[eé]partement)$/i,
    town: /^(town|city|ort|stadt|municipality|village|settlement|locality|ville|commune|ciudad|citt[aà]|cidade|miasto|gemeinde|kommune|comune|municipio|localit[eé]|localidad|plaats|stad|город|місто)$/i,
    zip: /^(post ?code|zip( ?code)?|plz|postal ?code|postleitzahl|code postal|c[oó]digo postal|postnummer)$/i,
    region: /^region$/i,
    county: /^(county|landkreis|kreis)$/i,
    line: /^address ?(line ?)?[23]$/i,
    district: /^(district|borough|suburb|neighbou?rhood|bezirk|stadtteil|arrondissement|quartier|barrio)$/i,
    no: /^((house|street|building) ?(no\.?|nr\.?|num(ber)?)|haus ?(nummer|nr\.?))$/i,
    unit: /^(unit|flat|apartment|apt\.?|suite|room|floor|level|etage|stockwerk|wohnung|zimmer|hangar|plot)( ?(no\.?|nr\.?|num(ber)?))?$/i,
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
/** Whether a detail of this name says where something lies. */
export const saysWhere = key => !!kindOf(key);
/** Whether a column “Nr.” can be the number of the house, because the one before it is “Straße”. What is in them has to fit as well. */
export const isHouse = (key, before = '') =>
  /^(nr|no|n[°º]|number|num[eé]ro|n[uú]mero|nummer)\.?$/i.test(key) && kindOf(before) === 'street' && !VAGUE.test(plainKey(before)); // prettier-ignore
/* Under these stands anything, from “12 Oak Road” to “near the harbour”. */
const VAGUE = /^(location|venue|ubicaci|lieu|lugar|luogo)/i;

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
const PARTS = new Map([['scotland', 'scotland'], ['wales', 'wales'], ['northern ireland', 'ulster'], ['england', 'england'], ['schottland', 'scotland'], ['ecosse', 'scotland'], ['nordirland', 'ulster']]), // prettier-ignore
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
      'kingston upon hull': 'hull',
      'tel aviv yafo': 'tel aviv',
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
  little = w => w.replace(/ (?:am|an|der|im|in|bei|ob|vor|upon|on|sur|sous|under)(?= )/g, ''),
  asked = new Map(),
  /** What is known about the name of a town. A list can have thousands of them, and each is held against all the others. */
  about = w => {
    let o = asked.get(w);
    if (!o) {
      o = {
        rows: new Set(rowsFor(w)),
        also: new Set(alsoCalled(w).flatMap(t => [...t.names])),
        little: little(w),
        plain: noUmlaut(w),
      };
      if (asked.size > 50000) asked.clear();
      asked.set(w, o);
    }
    return o;
  },
  isKnown = w => about(w).rows.size > 0 || about(w).also.size > 0,
  // what may stand behind the name of a town without making another one of it: “Freiburg im Breisgau”, “Dublin 1”
  BEHIND = /^(?:kommune?|municipality|gemeinde|am|an der|im|in der|bei|ob der|vor der|upon|on|sur|sous|under|d c|dc|a \p{L}|\p{L}$|\d{1,2}(?:e|er)?$)(?: |$)/u, // prettier-ignore
  // and when the two together are no town of their own: “Derby City”, but not “Jersey City”
  CALLED = /^(?:stadt|city|town|commune)$/,
  /** Whether a name alone rather means another town: “Stratford” is larger than Stratford-upon-Avon, but no Frankfurt than that on the Main. */
  larger = (s, l) =>
    l.rows.size > 0 && Math.max(0, ...[...s.rows].map(c => +c[5] || 0)) > Math.max(...[...l.rows].map(c => +c[5] || 0)),
  /** One town, in any of its names. “Miami” and “Miami Beach” are two, and so are “Valence” and “Valencia”. */
  sameTown = (x, y) => {
    if (x === y) return true;
    const [p, q] = [about(x), about(y)],
      [s, l] = x.length < y.length ? [x, y] : [y, x],
      more = l.startsWith(s + ' ') && l.slice(s.length + 1);
    if (more && ((BEHIND.test(more) && !larger(about(s), about(l))) || (CALLED.test(more) && !about(l).rows.size))) return true;
    if (p.rows.size && q.rows.size) {
      for (const c of p.rows) if (q.rows.has(c)) return true;
      return false;
    }
    return p.also.has(y) || p.little === q.little || p.plain === q.plain;
  };

/* ---- an address ---- */
const WAYS = { gt: 'gate', jl: 'jalan', utca: 'utca', u: 'utca', est: 'estate', nám: 'náměstí', nam: 'náměstí', ulitsa: 'улица', st: 'street', str: 'strasse', rd: 'road', ave: 'avenue', av: 'avenue', avenida: 'avenue', cad: 'caddesi', sok: 'sokak', ul: 'ulica', ул: 'улица', вул: 'вулиця', blvd: 'boulevard', bd: 'boulevard', dr: 'drive', ln: 'lane', sq: 'square', pl: 'place', hwy: 'highway', ct: 'court', ter: 'terrace', pkwy: 'parkway', cres: 'crescent', rte: 'route', pza: 'plaza', avda: 'avenue', cl: 'close', al: 'allee' }, // prettier-ignore
  WAY = new Set([
    ...Object.values(WAYS),
    ...set(
      'way row mews hill circle gardens embankment quay broadway rue via viale corso calle paseo carrer rua praca piazza plaza quai impasse platz weg gasse damm ufer laan straat gade gatan gata vei vej ulica grove trail view rise walk parade loop approach caddesi sokak utca улица вулиця',
    ),
  ]),
  SIDES = { n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest' },
  SIDE = new Set(Object.values(SIDES)),
  LITTLE = set(
    'the de la le les du des d l of der die das den am an im in zum zur del della di da do dos y and und et no nr nº n° n jr sr д дом',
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
    /(?<![\p{L}\p{N}])(unit|suite|ste|flat|apartment|apt|room|shop|studio|office|floor|level|fl|building|bldg|block|hall|gate|halle|etage)\.?\s*(?:no\.?\s*|#\s*)?(\d{1,4}[a-z]?|[a-z])(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(\d{1,3})(?:st|nd|rd|th|\.)?\s+(floor|etage|stock|og)(?=\s*(?:[,;]|$))/giu,
  UNITS = { ste: 'suite', apt: 'flat', apartment: 'flat', fl: 'floor', level: 'floor', etage: 'floor', stock: 'floor', og: 'floor', bldg: 'building', halle: 'hall' }, // prettier-ignore
  NUMBER = /^\d+(?:[a-z]|bis|ter|quater)?(?:[-–/]\d*[a-z]?)?$/i,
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
    parts: [],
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
    else if (m && m[2].length === 2 && isKnown(words(m[1])))
      l.push(m[1]); // “Roma RM”
    else if (x) l.push(x);
  }
  for (let i = l.length - 1; i >= 0; i--) {
    const x = l[i],
      w = words(x),
      land = landOf(x),
      st = statesOf(x),
      part = PARTS.get(w),
      add = () => o.towns.unshift(town(x)),
      // in America, Canada and Australia a town is not called like its state, with a few exceptions
      plainly = st.some(s => /^(?:US|CA|AU)$/.test(s[1])) && !/^(?:new york|washington|victoria)$/.test(w);
    if (part && land) o.parts = [part]; // Bangor is in Wales and in Northern Ireland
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
      .replace(/(?<=s)['’´`]s(?!\p{L})/gu, '') // “St James’s” is also written “St James”
      .replace(/(?<=\p{L})['’´`](?=s(?!\p{L}))/gu, '')
      .replace(/丁目|番地?(?=\d)/g, '-')
      .replace(/(?<=\d)号/g, '')
      .replace(/ [-–—] /g, ', ') // “São Paulo - SP”
      .replace(/(?<![\p{L}\p{N}])c\/ ?(?=\p{L})/giu, 'calle ')
      .replace(/^(?:cl|cll)\.? (?=\d)/i, 'calle ')
      .replace(/^(?:cra|cr|kr)\.? (?=\d)/i, 'carrera ') // “Cl. 85 # 12-10”
      .replace(/^\s*(\d{1,5}(?:[a-z]|bis|ter)?(?:[-–/]\d+)?)\s*,\s*(?=\p{L})/iu, '$1 ') // “10, rue de Rivoli”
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
  // “Avenue S” and “Avenue D” are names, and no “south” and “de”; “St James Street” is not James Street
  l = l.map((t, i) => (i === 1 && l.length === 2 && WAY.has(l[i - 1].w) && /^\p{Lu}$/u.test(t.raw) ? { ...t, w: '№' + t.raw } : /^st\.?$/i.test(t.raw) && i < l.length - 1 && (WAY.has(l[0].w) || l.slice(i + 1).some(x => WAY.has(x.w))) ? { ...t, w: 'saint' } : t)); // prettier-ignore
  l = l.filter(t => !LITTLE.has(t.w) && !(SIDE.has(t.w) && o.sides.push(t.w)));
  // the word for the kind of street: the last one in “St James Street”, the first in “Rue de Rivoli”
  const last = l.findLastIndex(t => WAY.has(t.w)),
    way = WAY.has(l[0]?.w) && last !== l.length - 1 ? 0 : last;
  o.way = l[way]?.w || '';
  o.core = l.filter((t, i) => i !== way).map(t => t.w);
  behind([tail.map(t => t.raw).join(' '), ...parts.slice(0, at).filter(townOf), ...parts.slice(at + 1)].filter(Boolean), o); // prettier-ignore
  return o;
}
/** What of one list is not in the other one. */
const left = (x, y, same = (a, b) => a === b) => x.filter(p => !y.some(q => same(p, q))),
  /** Whether each of two lists has something that the other one has not. */
  parted = (x, y, same) => left(x, y, same).length > 0 && left(y, x, same).length > 0,
  nos = l => l.flatMap(x => x.split(/[-–/]/)).filter(Boolean),
  /** “12” is a part of “12-14” and of “3/12”, but “12/5” and “5/12” are two, as “Calle 10 # 12-30” and “Calle 12 # 10-30” are. */
  inOrder = (x, y) => {
    const [s, l] = x.length < y.length ? [x, y] : [y, x];
    return s.every((v, i) => v === l[i]) || s.every((v, i) => v === l[l.length - s.length + i]);
  },
  apart = s => s.split(' ').filter(w => !LITTLE.has(w)).map(plain), // prettier-ignore
  glued = o => [...o.core, o.way].join(''),
  DULL = set('hall hotel house building centre center town city central main old new station road street'),
  names = new Map(),
  /** What the comparison of two names asks of each: its words, without spaces, as a town, and whether a town is called so. */
  ofName = n => {
    let o = names.get(n);
    if (!o) {
      o = { flat: n.replaceAll(' ', ''), words: apart(n), town: town(n), known: isKnown(n) };
      if (names.size > 50000) names.clear();
      names.set(n, o);
    }
    return o;
  },
  /** “Hilton Hotel” and “The Hilton”, but not “Hyde Park” and “Finsbury Park”. One has to hold all words of the other. */
  sameName = (n, m) => {
    const [a, b] = [ofName(n), ofName(m)];
    if (n === m || a.flat === b.flat) return true;
    if (a.known && b.known) return sameTown(a.town, b.town);
    const [s, l] = a.words.length < b.words.length ? [a.words, b.words] : [b.words, a.words];
    return s.some(w => !DULL.has(w)) && !left(s, l).length;
  };
/** Whether two streets with their numbers can be one. */
function sameStreet(a, b) {
  if (a.street && b.street && !inOrder((a.nos ||= nos(a.no)), (b.nos ||= nos(b.no)))) return false;
  for (const [k, v] of a.units) if (b.units.has(k) && b.units.get(k) !== v) return false;
  if (a.units.size && b.units.size && parted([...a.units.keys()], [...b.units.keys()])) return false; // “Flat 4” and “Shop 2”
  if (!a.street || !b.street) {
    const names = a.names.some(n =>
        b.names.some(m => sameName(n, m) || (!a.street && !b.street && sameTown(ofName(n).town, ofName(m).town))),
      ),
      // “Town Hall, York” and “Town Hall, 1 High Street, York”. One that only says the town is no other place
      within = (x, y) => !x.street && x.names.some(n => y.towns.some(t => sameTown(ofName(n).town, t)));
    return (!a.street && !a.names.length) || (!b.street && !b.names.length) || names || within(a, b) || within(b, a);
  }
  if (parted(a.sides, b.sides)) return false;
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
    if (kind === 'land') [o.lands, o.parts] = [[landOf(v) || words(v)], [PARTS.get(words(v))].filter(Boolean)];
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
  PLAIN = ['lands', 'parts', 'states', 'regions', 'county', 'district', 'houses', 'zips', 'towns'],
  known = new WeakMap(); // the details of an item -> { n: how many, of: the ones that say where, is: what they say }
const listed = new WeakSet();
/** These details come from the rows of a list: what stands under one heading after “; ” is from another row, and no part of an address. */
export const fromRows = facts => listed.add(facts);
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
    if (t === 'line') {
      // “Flat 2” says more than “12 Mill Lane” does, and “Mill House” or “Derbyshire” may say the same
      for (const [u, n] of parsed('street', facts[k]).units) is.units[u] = n;
      continue;
    }
    let l = String(facts[k]).split('; ');
    // “1 Main Street; York; UK” is one address, and “Tripoli, Libya; Tripoli” stood in two rows
    if (t === 'street' && l.length > 1 && !listed.has(facts) && l.filter(x => parsed('street', x).street).length < 2 && !l.some((x, i) => l.some((y, j) => i !== j && within(words(x), words(y))))) l = [l.join(', ')]; // prettier-ignore
    // what stood beside each of them in the list: “York (Owner Acme Ltd); York, UK (Owner Kite Ltd)”
    if (l.length > 1 && l.every(x => x.endsWith(')'))) l = l.map(x => x.replace(/ \([^()]*(?:\([^()]*\)[^()]*)*\)$/, ''));
    for (const v of l) {
      if (!v.trim()) continue;
      const o = parsed(t, v);
      if (t === 'street') is.streets.push([v, o, VAGUE.test(k)]);
      for (const p of PLAIN) for (const x of o[p] || []) is[p].push([x, v]);
    }
  }
  known.set(facts, { n: names.length, of, is });
  return is;
}
const within = (x, y) => ` ${y} `.includes(` ${x} `),
  is = (x, y) => x === y,
  sameZip = (x, y) => {
    if (x === y) return true;
    const [s, l] = x.length < y.length ? [x, y] : [y, x];
    if (!l.startsWith(s)) return false;
    // “SW1A” is the first half of “SW1A 2AA”, and nine figures have four more behind five
    return /^\d+$/.test(l) ? s.length === 5 && l.length === 9 : s === l.slice(0, -3) || (/^\d{4}[a-z]{2}$/.test(l) && s.length === 4);
  },
  one = (l, m, same) => l.some(p => m.some(q => same(p[0], q[0]))),
  /* One thing that both say after the other, and how two of it are compared. */
  STEPS = [['lands', is], ['parts', is], ['states', is], ['regions', is], ['county', is], ['district', is], ['houses', is], ['zips', sameZip]]; // prettier-ignore
/* Names that hundreds have: in a list of these each village has another one, whether the app knows it or not. “Eiffel Tower” is none. */
const COMMON =
  /^(?:the |a |an )?(?:(?:military|police|army|border|road|old|new|local|central|main|public|primary|secondary|gas|petrol|power|railway|train|bus|fire|water|field|naval|air|oil|fuel|ammunition|ammo|weapons|arms) )*(?:check ?point|road ?block|post|command post|caf[eé]|restaurant|bar|pub|kiosk|bakery|pharmacy|clinic|lab|laboratory|workshop|cache|arms cache|safe ?house|monument|memorial|square|station|outpost|church|mosque|synagogue|temple|clinic|hospital|school|kindergarten|camp|base|barracks|depot|dump|warehouse|factory|plant|farm|mill|mine|quarry|bridge|crossing|port|harbou?r|pier|airfield|airstrip|heliport|helipad|market|shop|store|office|house|home|building|tower|bunker|trench|cemetery|grave|mass grave|prison|jail|garage|hotel|bank|court|library|park|substation|refinery|pipeline|well|dam|reservoir|silo|shelter|stadium|flat|apartment|unit|hangar|storage|kirche|schule|krankenhaus|bahnhof|brücke|lager|halle|église|école|hôpital|gare|pont|iglesia|escuela|hospital|puente|puesto|retén)s?(?: (?:\d+|\p{L}|\p{Lu}?\d+))?$/iu;
/* Parts of the world that are often named and have no outline in the lists: west, south, east, north. */
const AREAS = {
    crimea: [32.4, 44.3, 36.7, 46.3],
    krim: [32.4, 44.3, 36.7, 46.3],
    donbas: [36.5, 46.8, 40.3, 50.1],
    darfur: [21.8, 8.6, 27.5, 20],
    tigray: [36.4, 12.2, 40, 14.9],
    kashmir: [72.5, 32.2, 80.4, 37.1],
    somaliland: [42.6, 7.9, 49.1, 11.5],
    gaza: [34.2, 31.2, 34.6, 31.6],
    transnistria: [28.1, 46.5, 29.9, 48.2],
    kurdistan: [41, 34, 46.4, 37.4],
  },
  areaOf = v => AREAS[words(v).replace(/^the /, '')],
  /* “Donetsk Oblast” is in the list as “Donetsk” */
  boxesOf = v => {
    const l = regionsOf(v);
    return l.length
      ? l
      : regionsOf(v.trim().replace(/\s(?:oblast|region|province|governorate|prefecture|voivodeship|state|krai)$/i, ''));
  },
  PARENT = { HK: 'CN', MO: 'CN', PR: 'US', GU: 'US', GL: 'DK', FO: 'DK' },
  isIn = (cc, land) => [cc, PARENT[cc]].some(c => c && (codeName(c) === land || landOf(codeName(c)) === land));
/** Whether a town or a region lies in that country or region: “Toronto” in “Ontario”, “Hesse” in “Germany”. undefined: the lists do not say. */
const liesIn = known2((v, w) => {
  const land = landOf(w),
    area = areaOf(w),
    boxes = area ? [{ box: area }] : boxesOf(w),
    isIt = cc => isIn(cc, land) || (cc === 'CD' && words(w) === 'congo');
  if (!land && !boxes.length) return undefined;
  if (land && statesOf(v).some(s => isIt(s[1]))) return true;
  const l = [...about(town(v)).rows];
  // “Duhok” in “Kurdistan”: the middle of the one is in the other
  if (!l.length && boxes.length && boxesOf(v).length)
    return boxesOf(v).some(
      ({ cc, box: [a, b, c, d] }) =>
      boxes.some(r => (!r.cc || r.cc === cc) && (c - a) * (d - b) < (r.box[2] - r.box[0]) * (r.box[3] - r.box[1]) && (a + c) / 2 >= r.box[0] && (a + c) / 2 <= r.box[2] && (b + d) / 2 >= r.box[1] && (b + d) / 2 <= r.box[3]), // prettier-ignore
    );
  if (!l.length) return undefined;
  const inside = (r, c) =>
    (!r.cc || r.cc === c[1]) && +c[4] >= r.box[0] && +c[4] <= r.box[2] && +c[3] >= r.box[1] && +c[3] <= r.box[3];
  return l.some(c => (land && isIt(c[1])) || boxes.some(r => inside(r, c)));
});
/* “Odesa” is a town in the region of that name, and “Mykolaiv” one that the list calls “Mykolayiv”. “Texas” is none, though there is a
   Texas City, and “New York” is the state as well, in which Brooklyn lies. */
const isTownToo = v =>
  liesIn(v, v) && (townsNamed(words(v)).length > 0 || [...about(town(v)).rows].some(c => c[5] > 2e5 && c[1] !== 'US'));
/** Whether two towns are next to each other, so that what is said to be in the one can lie in the other: “Arlington” and “Washington”. */
const nextTo = known2((v, w) =>
  [...about(town(v)).rows].some(c => [...about(town(w)).rows].some(d => km(+c[3], +c[4], +d[3], +d[4]) < 15)),
);
/** f() of two texts, worked out once for each pair. */
function known2(f) {
  const had = new Map();
  return (v, w) => {
    const k = `${v}|${w}`;
    let is = had.get(k);
    if (is === undefined) {
      if (had.size > 50000) had.clear();
      had.set(k, (is = f(v, w)));
    }
    return is;
  };
}
/** Whether one of two texts has all words of the other: “Dolna Vyska” and “hill above Dolna Vyska”. */
const hasAll = (v, w) => {
  const [x, y] = [v, w].map(t => words(t).split(' ')).sort((p, q) => p.length - q.length);
  return x.some(t => t.length > 3) && x.every(t => y.includes(t));
};
/** Whether it says a town, and no more. */
const isPlace = o => !o.street && o.names.length === 1 && isKnown(o.names[0]) && !landOf(o.names[0]),
  /** Whether it says a country, a state or a region. isOnly: and no town that is called like one, as “New York” and “Odesa” are. */
  // “DR Congo” is no Congo Drive
  isWide = (o, v) => (o.wide ??= !!landOf(v) || !!areaOf(v) || (!o.street && (statesOf(v).length > 0 || boxesOf(v).length > 0))),
  isOnly = (o, v) => isWide(o, v) && !(!areaOf(v) && isPlace(o) && isTownToo(v)),
  /** Whether it says something that much lies in: a country, a town or a part of one. */
  holds = (o, v) =>
    (o.holds ??=
      isPlace(o) ||
      !!landOf(v) ||
      statesOf(v).length > 0 ||
      /(?<!\p{L})(?:district|quarter|borough|arrondissement|bezirk|stadtteil|region|province|county|oblast|old town|altstadt|city cent(?:re|er)|downtown|island|valley|desert|mountains|peninsula|sea|ocean|gulf|strait|channel|bay|lake|river|coast|near|nahe|close to|outside|crimea|krim|donbas)(?!\p{L})/iu.test(v)),
  // in these are many rooms, floors and flats, and they are one all the same
  WHOLE = /(?<!\p{L})(?:hotel|hostel|inn|motel|tower|building|centre|center|mall|plaza|house|hospital|school|university|airport|station|camp|base|castle|palace|prison|embassy|ministry|court|arcade|turm|haus|hochhaus|krankenhaus|schule|torre|edificio|tour|immeuble|hôtel)(?!\p{L})/iu; // prettier-ignore
/* What many are called: of these each floor and each room is another one. */
const MANY =
  /^(?:the )?(?:warehouse|depot|office|flat|apartment|shop|store|unit|suite|room|studio|garage|workshop|lab|hangar|storage|lager|b[uü]ro|wohnung|laden|halle|zimmer|bureau|entrep[oô]t|appartement|magasin|oficina|almac[eé]n|piso|tienda|ufficio|magazzino|negozio|appartamento|safe ?house|plot|stand|stall|locker)s?(?: \p{L}?\d*)?$/iu;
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
  // a town hall has many rooms and a tower many floors, but each flat or office is one, and so is each café in a unit at one address
  const name = a.label || b.label || '',
    many = MANY.test(name),
    sight = a.kind === 'place' && !COMMON.test(name),
    each = l.streets.length && m.streets.length && !WHOLE.test(name);
  for (const k in l.units)
    if (
      (many ||
        (each &&
          !/^(?:room|floor|level|etage|stock|stockwerk|raum|zimmer|hall|gate|block|salle|[eé]tage|piso|sala|planta|piano)$/.test(
            k,
          ))) &&
      k in m.units
    ) {
      if (l.units[k] !== m.units[k]) return [`${k} ${l.units[k]}`, `${k} ${m.units[k]}`];
      found = true;
    }
  let odd = null, // two texts about one sight that the lists cannot compare: “Hillingdon” and “West London”
    alike = false; // and two that do agree: “London” and “West London”
  for (const [v, o, vague] of l.streets)
    for (const [w, p, loose] of m.streets) {
      // the Eiffel Tower lies in “Paris”, in “France” and in the “7th arrondissement”. But of the checkpoints in two villages each is
      // another one, whether the lists know the villages or not
      if (v !== w && (vague || loose) && !(o.street && p.street)) {
        const [x, y] = sight ? [isWide(o, v), isWide(p, w)] : [isOnly(o, v), isOnly(p, w)],
          [n, q] = [o.names[0] || v, p.names[0] || w];
        if (sight && hasAll(n, q) && !(isPlace(o) && isPlace(p))) {
          alike = true;
          continue;
        }
        // “Kassel” and “Germany” can be one spot, “Kassel” and “France” not
        if (x !== y && (sight || (y ? liesIn(n, w) : liesIn(q, v)) !== false)) continue;
        if (x && y && (liesIn(v, w) || liesIn(w, v))) continue;
        if (sight && !(isPlace(o) && isPlace(p))) {
          if (!holds(o, v) && !holds(p, w) && !sameStreet(o, p)) odd ||= [v, w];
          continue;
        }
        if (sight && nextTo(n, q)) continue;
      }
      if (v !== w && !sameStreet(o, p)) return [v, w];
      found = alike = true;
    }
  if (odd && !alike) return odd;
  const [x, y] = [l.towns, m.towns];
  if (!x.length || !y.length) return found;
  // the first town of one has to be among those of the other: two towns of one county are two. And “Ashford, Kent” and “Ashford,
  // Middlesex” are two, because each says something that the other one does not
  const first = y.some(q => sameTown(x[0][0], q[0])) || x.some(p => sameTown(p[0], y[0][0]));
  return (first && !parted(x, y, (p, q) => sameTown(p[0], q[0]))) || [x[0][1], y[0][1]];
}
