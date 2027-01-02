import * as G from './model.js';
import { STATES } from '../core/geo.js';
import {
  words,
  countryOf,
  codeOf,
  codeName,
  isTown,
  alsoCalled,
  isProvince,
  regionsOf,
  townsNamed,
  townsCalled,
  isSomewhere,
  inside,
  remembered,
} from './kinds.js';
import { zipState, areaLand, landByZip, hasAreas, inEnglish, partOfTown } from './addresses.js';
import { regionsCalled, regionsNamed, isInRegion } from './areas.js';
// What one detail of an item says about its place: the country, the state or province, the postcode and the town in an address, however
// it is written. where.js works out with it whether an item is in the place that a question asks for.

/* “12 Washington Street, Oslo” is in Oslo. */
export const ROAD =
    '(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|square|sq|parkway|pkwy|highway|hwy|terrace|quay|bridge|court|way)',
  STREET = new RegExp(`\\d|\\b${ROAD}\\b`, 'i');
/* ---- where something is ----
   A country, state or town that is asked for with “in” or “from” is looked for where the item says its place. The name of a source,
   “Norway (Brønnøysund registers)”, is no such thing, nor is a web address ending in “.uk”. */
export const WHERE =
    /\b(?:countr(?:y|ies)|nation\w*|citizen\w*|jurisdiction|flag|registered in|incorporated in|law of|address|place|seat|located|location|office|area|found as)\b/i,
  /** Names of details that say where something is, and those that say it more exactly than by a country. */
  AT = new RegExp(
    `${WHERE.source}|\\b(?:region|state|province|county|city|town|municipality|district|street|born|birth\\w*|resid\\w+|lives|hometown|headquarters|where|offices|locations|addresses|branches)\\b`,
    'i',
  ),
  NEAR =
    /\b(?:address|place|seat|located|location|office|found as|city|town|municipality|street|born|birth\w*|resid\w+|lives|hometown|headquarters|offices|locations|addresses|branches)\b/i,
  // here US registers write their own states
  LAW = /incorporated in|law of/i,
  STATE_NAMES = new Map(Object.entries(STATES).map(([c, name]) => [words(name), c])),
  SPOKEN = { US: /(?<![\p{L}\p{N}])(?:USA?|U\.S\.)(?![\p{L}\p{N}])/u, GB: /(?<![\p{L}\p{N}])(?:UK|U\.K\.)(?![\p{L}\p{N}])/u },
  // their names say nothing about where they are: Jordan is a family name too, and ships are called after countries
  ONLY_NAME = /^(?:person|username|account|email|phone|vessel|aircraft|vehicle|malware|crypto|hash)$/,
  BIRTH = /\b(?:born|birth)/i,
  isWeb = v => /^https?:\/\//i.test(v);
STATE_NAMES.delete('georgia'); // also a country
export const USA = countryOf('usa'),
  // parts of the world: which countries belong to them is not written on any item
  REGIONS = new Set(
    'africa,antarctica,asia,europe,oceania,scandinavia,balkans,caribbean,eu,european union,middle east,far east,latin america,north america,south america,central america,north africa,west africa,east africa,central asia,south asia,east asia,southeast asia,south east asia,western europe,eastern europe,northern europe,southern europe,central europe'.split(
      ',',
    ),
  ),
  /* A place as the question has it can be several words of the question: “erlangen, germany” is a town in a country, and
     “norway|sweden” is one or the other. A name that is a state and something else too is written out where it is clear which one
     is meant: “state of georgia” is not the country, “city of washington” not the state. */
  orsOf = x => x.split('|'),
  partsOf = x => x.split(', '),
  STATE = /^state of (?=georgia$|washington$|victoria$)/,
  CITY = /^city of (?!.* (?:and|or|in) )/,
  /* The provinces of Canada and Australia: their letters | their names | west, south, east and north. */
  PROVINCES = new Map(
    `CA-AB|Alberta|-120 49 -110 60\nCA-BC|British Columbia|-139.1 48.3 -114 60\nCA-MB|Manitoba|-102 49 -88.9 60
    CA-NB|New Brunswick|-69.1 44.6 -63.8 48.1\nCA-NL|Newfoundland and Labrador/Newfoundland/Labrador|-67.8 46.6 -52.6 60.4
    CA-NS|Nova Scotia|-66.3 43.4 -59.7 47\nCA-NT|Northwest Territories|-136.4 60 -102 78.8\nCA-NU|Nunavut|-120.7 51.9 -61.1 83.1
    CA-ON|Ontario|-95.2 41.7 -74.3 56.9\nCA-PE|Prince Edward Island|-64.4 46 -62 47.1\nCA-QC|Quebec|-79.8 45 -57.1 62.6
    CA-SK|Saskatchewan|-110 49 -101.4 60\nCA-YT|Yukon/Yukon Territory|-141 60 -123.8 69.7
    AU-ACT|Australian Capital Territory|148.8 -35.9 149.4 -35.1\nAU-NSW|New South Wales|141 -37.5 153.6 -28.1
    AU-NT|Northern Territory|129 -26 138 -11\nAU-QLD|Queensland|138 -29.2 153.5 -9.2\nAU-SA|South Australia|129 -38.1 141 -26
    AU-TAS|Tasmania|143.8 -43.6 148.5 -39.6\nAU-VIC|Victoria|141 -39.1 150 -34\nAU-WA|Western Australia|112.9 -35.1 129 -13.7`
      .split('\n')
      .map(x => x.trim().split('|'))
      .map(([c, names, box]) => [
        c,
        { names: names.split('/').map(words), name: names.split('/')[0], box: box.split(' ').map(Number) },
      ]),
  ),
  PROVINCE_NAMES = new Map([...PROVINCES].flatMap(([c, { names }]) => names.map(x => [x, c]))),
  stateOf = x => STATE_NAMES.get(x.replace(STATE, '')) || (x === 'state of georgia' ? 'GA' : undefined),
  /** The letters of a province, as “CA-ON”. “Victoria” alone is a town in Canada as well. */
  provinceOf = x => (x === 'victoria' ? undefined : PROVINCE_NAMES.get(x.replace(STATE, ''))),
  /** The letters of a US state or a province, and the country that it is a part of. */
  areaOf = x => stateOf(x) || provinceOf(x),
  landOfArea = c => (c in STATES ? USA : codeName(c.slice(0, 2))),
  /* The parts of the United Kingdom, which a question can ask for like a country. */
  IN_BRITAIN = /^(?:england|scotland|wales|northern ireland)$/,
  /** The country of a place that is one or lies in one: of a country, a state, a province or a part of the United Kingdom. */
  landOf = x => (areaOf(x) ? landOfArea(areaOf(x)) : IN_BRITAIN.test(x) ? codeName('GB') : countryOf(x)),
  /** How large a place is: 0 a town or something unknown, 1 a US state or a province, 2 a country, 3 a part of the world. */
  sizeOf = x => (CITY.test(x) ? 0 : areaOf(x) || IN_BRITAIN.test(x) ? 1 : countryOf(x) ? 2 : REGIONS.has(x) ? 3 : 0),
  isPlace = w => orsOf(w).every(o => partsOf(o).every(x => CITY.test(x) || sizeOf(x) > 0 || isTown(x)));
/* How registers in other languages write countries at the end of an address: “Erlangen ALLEMAGNE”. */
const ABROAD = new Map(
  `DE:allemagne,tyskland,saksa,nemecko,deutschland BE:belgique,belgien,belgia ES:espagne,spanien,spania IT:italie,italien
  NL:pays bas,niederlande,nederland CH:suisse,schweiz,sveits
  GB:royaume uni,grande bretagne,storbritannia,storbritannien,scotland,wales,northern ireland ZA:suid afrika
  US:etats unis,etats unis d amerique AT:autriche,osterreich PL:pologne,polen,puola SE:suede,schweden,sverige,ruotsi
  NO:norvege,norwegen,norge,norja DK:danemark,danmark,tanska FI:finlande,finnland,suomi IE:irlande,irland,republic of ireland,eire
  CZ:republique tcheque,tchequie,cesko,ceska republika SK:slovenska republika HR:republika hrvatska HU:hongrie,ungarn RO:roumanie GR:grece,ellada,hellas UA:ukraina BG:balgariya TR:turquie CN:chine,kina,pr china,p r china,people s republic of china JP:japon IN:inde BR:bresil
  MA:maroc DZ:algerie TN:tunisie RU:russie,russland,rossiya,rossija LB:liban SG:singapour MX:mexique,mexiko,cdmx KR:coree du sud,republic of korea KP:democratic people s republic of korea AE:emirats arabes unis,u a e CY:chypre`
    .split(/\s(?=[A-Z]{2}:)/)
    .map(x => x.trim().split(':'))
    .flatMap(([c, l]) => l.split(',').map(x => [x.trim(), codeName(c)])),
);
/* What the browser calls the countries in these languages. “Island” is Iceland in several, and “Rhode Island” is none. */
const LEARNT = new Map();
export function abroad(name) {
  if (!LEARNT.size) {
    LEARNT.set('', '');
    const AZ = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
      codes = AZ.flatMap(a => AZ.map(b => a + b)).filter(c => codeName(c));
    for (const lang of 'it es de fr nl pt pl sv da nb fi cs sk hu ro tr hr sl et lv lt ca el ru uk bg ar he fil id vi ja zh ko'.split(
      ' ',
    ))
      try {
        const say = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' });
        for (const c of codes) {
          const x = words(say.of(c) || '');
          if ((x.length > 3 || /^[^a-z\d]{2,}$/.test(x)) && x !== 'island' && !LEARNT.has(x) && !countryOf(x) && !areaOf(x))
            LEARNT.set(x, codeName(c));
        }
      } catch {
        // an old browser: the list above has the most common ones
      }
  }
  if (ABROAD.has(name)) return ABROAD.get(name);
  const land = LEARNT.get(name);
  // “Grenade” is a town in France and another in Spain, and not only Grenada
  return land && !isProvince(name) && !townsNamed(name).length && !alsoCalled(name).some(x => x.cc !== codeOf(land))
    ? land
    : undefined;
}
/* Behind these words stands the name of a street or a house, and not where it is: “5 rue de Belgique”, “Haus Schweden”. */
const NO_LAND_BEHIND =
  / (?:de|du|des|d|la|le|l|rue|avenue|place|von|der|zur|av|boulevard|quai|impasse|chemin|allee|cite|cafe|hotel|haus|hof|maison|residence|villa|immeuble|palais|via|viale|piazza|corso|casa|palazzo|calle|plaza|edificio|rua|platz|strasse|huis) $/;
/** The country at the end of an address in another language, or ''. “5 rue de Belgique” is a street, and “31330 Grenade” a town. */
function landAbroad(s) {
  const last =
      s
        .split(/[,;/()|]|\s[-–]\s/)
        .map(x => x.trim())
        .filter(Boolean)
        .at(-1) || '',
    alone = abroad(words(last)),
    l = last.split(/\s+/);
  if (alone) return alone;
  // without a comma: “FREYESLEBENSTR 1 ERLANGEN ALLEMAGNE”. “Saint-Maurice” is one word, and not Mauritius
  for (const n of [4, 3, 2, 1]) {
    const name = l.length > n && words(l.slice(-n).join(' ')),
      land = name && abroad(name);
    if (!land) continue;
    const front = bareTown(l.slice(0, -n).join(' ')).split(' ').filter(Boolean),
      town = [4, 3, 2, 1].some(k => {
        const x = front.length >= k && front.slice(-k).join(' ');
        return x && (isSomewhere(x) || isProvince(x) || alsoCalled(words(x)).length > 0);
      });
    return (town || (ABROAD.has(name) && /\p{L}/u.test(front.join('')))) && !NO_LAND_BEHIND.test(` ${words(front.join(' '))} `)
      ? land
      : '';
  }
  return '';
}
/* The end of a street in front of a town without a comma: “5 Main St Boston”, “9 King Street West Hamilton”, “12 Elm Ave Suite 200 Toledo”, “Via Roma 5 Torino”. */
const STREET_END = new RegExp(`(?: \\d.* ${ROAD}(?: (?:[nsew]|north|south|east|west))?| (?!fort|port|mont|mount|lake|new|old|north|south|east|west|saint)\\S{3,} st| \\p{L}[^\\d]* \\d{1,4}\\p{L}?)(?: (?:suite|ste|unit|floor|apt))?(?: [\\p{L}\\d]*\\d[\\p{L}\\d]*){0,2} $`, 'u'); // prettier-ignore
/** Whether an address has only a street in front of this name, both in words: “ 5 main st boston ”. */
export const isBehindStreet = (s, name) => STREET_END.test(s.slice(0, s.indexOf(` ${name} `) + 1));
/** The towns that can stand there, the longest name first: “East Orange” and “Orange” in “5 Main Street East Orange”. */
export const townsBehind = x => {
  const l = x.split(' '),
    s = ` ${words(x)} `;
  return [4, 3, 2, 1]
    .filter(n => n < l.length)
    .map(n => l.slice(-n).join(' '))
    .filter(y => isSomewhere(y) && s.endsWith(` ${words(y)} `) && isBehindStreet(s, words(y)));
};
/** “Ohio 45036” without the postcode. */
const noZip = s => s.replace(/ \d{5}(?:-\d{4})?$/, '');
/** The country that the last words of a detail say, or ''. */
function landSaid([n, key, value]) {
  let s = String(inEnglish(value)).trim();
  if (/number$/i.test(key)) return codeName(/^([A-Z]{2})(?:-[A-Z]{2})? \S/.exec(s)?.[1]); // "NO 923609016"
  if (key && !AT.test(key)) return '';
  if (!key && !/^(?:place|country)$/.test(n.kind)) s = /\(([^()]*)\)$/.exec(s)?.[1] || ''; // "Acme (Norway 923609016)"
  const parts = s
      .split(/[,;/()]/)
      .map(x => x.trim())
      .filter(Boolean),
    last = parts.at(-1) || '',
    [, two, more] = /^([A-Z]{2})(-[A-Z\d]{1,3})?$/.exec(last) || [],
    land =
      countryOf(last) ||
      (key
        ? NEAR.test(key)
          ? landAbroad(s)
          : /^(?:countr|nation|flag)/i.test(key) && abroad(words(last))
        : countryOf(last.replace(/ \S*\d\S*$/, '')) || abroad(words(last)));
  // “Kinshasa, Congo”: two countries are called so
  if (/^congo$/i.test(last) && inside(bareTown(parts.at(-2) || ''), codeName('CD')) === true) return codeName('CD');
  // Georgia is a US state as well
  if (land && (codeOf(land) !== 'GE' || n.kind === 'country' || /^(?:countr|nation|citizen|jurisdiction|flag)/i.test(key)))
    return land;
  // “80134 Napoli (NA)” is not in Namibia: these are the letters of a province
  const letters = (key || /^(?:place|country)$/.test(n.kind)) && /(?:^|[^A-Z])[A-Z]{2}(?:[^A-Z]|$)/.test(s) && endOf(s);
  if (letters?.area) return letters.land;
  if (STATE_NAMES.has(words(noZip(last))) || (/^[A-Z]{2} \d{5}/.test(last) && last.slice(0, 2) in STATES)) return USA;
  if (two && /^state$/i.test(key)) return two in STATES ? USA : '';
  // two letters after a comma, or in the law of a state, can be a US state
  return two && (!key || WHERE.test(key)) && (more || !(two in STATES) || (last === s && !LAW.test(key))) ? codeName(two) : '';
}
/** The words of a detail, or of the name of an item, that say a place. */
export const placeIn = ([n, key, value]) =>
  key
    ? AT.test(key) && !isWeb(value) && inEnglish(value)
    : /^(?:place|country)$/.test(n.kind)
      ? value
      : /\(([^()]*)\)$/.exec(value)?.[1];
/* ---- the end of an address ----
   “30 Spring Street, Delaware, OH 43015” is in Ohio: what a name means is decided by what stands behind it. So an address is read from its
   end, as it is written: the country, the postcode, the state or province by name or by letters, and then the town. */
/* A Canadian postcode begins with the letter of its province. */
export const CANADA = { A: 'NL', B: 'NS', C: 'PE', E: 'NB', G: 'QC', H: 'QC', J: 'QC', K: 'ON', L: 'ON', M: 'ON', N: 'ON', P: 'ON', R: 'MB', S: 'SK', T: 'AB', V: 'BC', Y: 'YT' }, // prettier-ignore
  OLD = { PQ: 'QC', NF: 'NL', NFLD: 'NL', PEI: 'PE', ONT: 'ON', QUE: 'QC', ALTA: 'AB', SASK: 'SK' },
  /* Provinces of other countries that have the letters of a US state: “Milano, MI”, “Perth, WA”. */
  FAR = Object.entries({
    IT: 'AL AR CA CO CT ME MI MN MO MS MT OR PA RI TN VA VT',
    BR: 'AL MA MS MT PA SC',
    IN: 'AR CT GA MN OR TN UT',
    MX: 'CO MI MO',
    ES: 'AL CA CO MA',
    RO: 'AR CT IL MS',
    CH: 'AR NE',
  }).map(([c, l]) => [codeName(c), l.split(' ')]),
  /* Small towns in the United States that are called like a state. The lists only have those with 15,000 people or more. */
  NAMESAKES = new Map(
    `alabama:NY,arkansas:WI,california:PA MD MO KY,delaware:OH OK AR NJ,florida:NY MA MO OH,georgia:VT,indiana:PA,iowa:LA WI,kansas:OK IL OH,louisiana:MO,maine:NY WI,maryland:NY,montana:WI,nevada:MO IA OH TX,ohio:IL NY,oklahoma:PA,oregon:OH WI IL MO,tennessee:IL,texas:WI,vermont:IL WI,virginia:MN IL,washington:PA MO IL IN IA NJ NC GA LA KS CT MA ME NH VT VA UT WV AR MS OK NE KY TX CA,wyoming:MI OH DE IL IA MN NY PA`
      .split(',')
      .map(x => x.split(':'))
      .map(([x, l]) => [x, l.split(' ')]),
  ),
  /* What a detail calls by one word is not what lies around it: “City: Delaware”. */
  TOWN_KEY = /^(?:city|town|municipality|village|suburb)\b/i,
  AREA_KEY = /\b(?:state|province|region|law|jurisdiction|incorporat\w*|registered in)\b/i,
  LISTED = /\b(?:places|locations|offices|states|countries|regions|provinces|cities|addresses)\b/i,
  // “Fort Washington” is no more in Washington than “Lake Ohio” is in Ohio
  BEFORE_NAME = /(?:^| )(?:fort|port|mount|mt|lake|new|old|north|south|east|west|upper|lower|little|avenue|rue|via|calle|baja)$/;
/** Whether a town lies in a state, a province or a country: as inside() in kinds.js, which knows provinces less well. */
export function lies(a, b) {
  const regions = sizeOf(words(b)) ? [] : regionsCalled(words(b));
  if (regions.length) {
    const l = townsNamed(a);
    return l.length ? l.some(c => regions.some(r => isInRegion(c, r))) || inside(a, b) === true : null;
  }
  if (IN_BRITAIN.test(words(a))) return codeOf(b) === 'GB' && !IN_BRITAIN.test(words(b));
  if (IN_BRITAIN.test(words(b))) {
    const l = townsNamed(a);
    return l.length ? l.some(c => c[1] === 'GB' && partOfTown(c) === words(b)) : null;
  }
  const code = provinceOf(words(b).replace(/^victoria$/, 'state of victoria'));
  if (!code) {
    // “San Isidro, Buenos Aires”: the region that is called after its town
    const is = inside(a, b);
    return is === false && regionsNamed(words(b)).some(r => townsNamed(a).some(c => isInRegion(c, r))) ? true : is;
  }
  if (provinceOf(words(a)) === code) return true;
  const [w, s, e, n] = PROVINCES.get(code).box,
    l = [...townsNamed(a), ...townsNamed(a.replace(/’/g, "'"))].filter(c => c[1] === code.slice(0, 2));
  return l.some(c => c[4] >= w && c[4] <= e && c[3] >= s && c[3] <= n) || (l.some(c => c[5] > 1e5) ? false : 'perhaps');
}
/** “Via Roma 12, Milano” is not in Rome, and “Münchener Platz” not in Munich: in many languages the kind of street stands in front, in others
   behind it. “Col. Roma” is a quarter in Mexico. “5th Avenue New York” is no street in front of a town, and “23 avenue Matignon” one. */
const ROAD_OF =
    '(?:via|viale|corso|piazza|piazzale|rue|quai|calle|carrer|passeig|cl|carrera|cra|avenida|avda|colonia|col|fracc|barrio|rua|ulica|ul|jalan|jl|jln)(?: (?:de|di|du|da|do|des|del|della|dela|la|las|los|l|d))*|(?:avenue|boulevard|place|route|chemin|allee|cours|impasse|plaza|paseo|carretera|praca|travessa|largo)(?: (?:de|du|des|del|da|do|d|la|las|los|l))+',
  AVENUE = '(?:av|ave|avenue|boulevard|bd|blvd)',
  ROAD_BEHIND =
    '(?:(?:north|south|east|west|middle) (?:road|rd|street|st|avenue|ave)|gate|circuit|close|crescent|parade|esplanade|place|gardens|row|mews|walk|strasse|str|platz|allee|weg|straat|laan|plein|kade|gatan|gata|gade|vej|veien|utca|caddesi|sokak|katu)',
  A_ROAD = new RegExp(
    `^(?:${ROAD_OF}|${AVENUE}) |(?: ${ROAD}| ${ROAD_BEHIND}|strasse|straat|str|platz|allee|weg|gatan|gata|gade)$`,
  );
export const noStreets = (s, name) => {
  if (!s.includes(` ${name} `)) return s;
  return s
    .replace(new RegExp(` (?:${ROAD_OF}) ${name}(?= )`, 'g'), ' |')
    .replace(new RegExp(`^( (?:\\d+ )?)${AVENUE} ${name}(?= )`), '$1|')
    .replace(new RegExp(` ${name} ${ROAD_BEHIND}(?= )`, 'g'), ' |');
};
/** Whether a name is that of a street: “rue de rivoli”, “hamburger allee”. */
export const isRoadName = x => A_ROAD.test(x);
/** A street in one way of writing: “Berliner Str.” is “Berliner Straße”, “Av. Córdoba” Avenida Córdoba and “Calle Sevilla” Calle de Sevilla. */
const asRoad = s =>
  s
    .replace(/str(?= |$)/g, 'strasse')
    .replace(/(^| )(?:avenida|avinguda|avda|avenue|ave)(?= |$)/g, '$1av')
    .replace(/ (street|road)$/, (_, x) => (x === 'road' ? ' rd' : ' st'))
    .replace(
      /((?:^| )(?:calle|av|rua|via|plaza|praca|carrer|rue|place)) (?:de la|de los|de las|de|da|do|della|del|des|du|di|d)(?= )/,
      '$1',
    );
/** The names of several words in an address, between its commas and without numbers: “Dubai Marina”, “Rue de Rivoli” in “8 Rue de Rivoli”. */
const namesIn = remembered(text => {
  const l = text.split(/[,;/()|]|\s[-–]\s/).flatMap(x => {
    const name = words(x).replace(/^(?:\d+\p{L}? )+|(?: \d+\p{L}?)+$/gu, '');
    return [
      name,
      words(bareTown(x).replace(/ (?:[A-Z]{2}|NSW|QLD|VIC|TAS|ACT)$/, '')),
      // “Avenue des Champs-Élysées”
      /^(?:avenue|boulevard|rue) des \S+ \S/.test(name) && name.replace(/^\S+ des /, ''),
    ];
  });
  return new Set(l.filter(x => x && x.includes(' ')).map(asRoad));
});
/** Whether a detail has exactly this name of several words in its address. */
export const hasName = (p, x) => namesIn(String(placeIn(p) || '')).has(asRoad(x));
/** A test for such names that stand in an address of one of these items. They are read when it is used. */
export const nameFinder = nodes => {
  let all;
  return x =>
    x.includes(' ') &&
    (all ||= new Set(
      nodes.flatMap(n =>
        [[n, '', n.label], ...Object.entries(n.facts).map(f => [n, ...f])].flatMap(p => [...namesIn(String(placeIn(p) || ''))]),
      ),
    )).has(asRoad(x));
};
/* Words that make the name of another town out of one: “Miami Shores”, “Fort Worth”, “New Berlin”. “West Berlin” can be a part of it. */
export const BEHIND =
    /^ (?:beach|heights|hills?|springs?|grove|gardens|shores|lakes?|falls|park|junction|township|village|mills|island|bay|valley|ridge|point|harbou?r|creek|port) /,
  BEFORE =
    / (?:new|old|fort|port|mount|lake|little|upper|lower|saint|st|san|santa|east|west|north|south|nova|novo|nuevo|nueva|nowa|nowy|neu|alt|el|la|las|los) $/,
  /* “Newcastle-under-Lyme”, “Santiago de Cuba”, “Frankfurt an der Oder” */
  JOINED =
    /^ (?:de|del|dela|della|di|da|do|dos|das|du|des|d|la|le|les|en|sur|sous|les|lez|upon|on|under|in|by|am|an|im|a|ob|bei|vor|ob|nad|pod|v|na|op|aan|pe|sul|sulla) /;
/* What only says where a town is, so that many leave it out: “Newcastle upon Tyne”, “St. Anton am Arlberg”, “Brandenburg an der Havel”. */
export const AT_RIVER = /^ (?:upon|on|under|by|am|an de[rn]|im|in|ob|bei|vor|nad|pod|na|en|sur|sous|les|lez|sul|aan|op) /;
/* “San Juan Chamula” and “Santiago Ixcuintla” are not in San Juan and Santiago: many towns are called after a saint and something else. */
export const SAINTS = /^(?:san|santa?|santo|santiago|sao|sainte?|st|sankt)(?= |$)/;
/* What nobody calls a town of its own, but the middle of one. */
const MIDDLE = /^ (?:cent(?:er|re|ro|rum)|centre ville|mitte|city) $/;
/** The town of “Berlin-Mitte”, “Jakarta Pusat”, “Milano Centro” and “Freiburg i. Br.”, which name a part of it or are its name in full. */
export function mainTown(town) {
  const w = town.split(/[ -]/);
  if (w.length < 2 || w.length > 4 || isSomewhere(town) || alsoCalled(words(town)).length || sizeOf(words(town))) return town;
  const people = l => Math.max(0, ...l.map(c => c[5]));
  for (let n = w.length - 1; n; n--) {
    const [a, b] = [w.slice(0, n).join(' '), w.slice(n).join(' ')],
      [name, back] = [words(a), ` ${words(b)} `],
      // “Nizza Monferrato” is not in Nice
      most = people(
        MIDDLE.test(back) || town[a.length] === '-'
          ? [...townsCalled(a), ...alsoCalled(name).flatMap(e => e.towns())]
          : townsNamed(a),
      );
    if (most < 1e5) continue;
    const other = BEHIND.test(back) || (JOINED.test(back) && !/ i /.test(back)) || SAINTS.test(name) || STREET.test(back);
    // and “Metro Manila” not in Metro
    return other || sizeOf(name) || people(townsCalled(b)) > most || !noStreets(` ${words(town)} `, name).includes(` ${name} `) ? town : a; // prettier-ignore
  }
  return town;
}
/** Whether something is a street and a house, and not “5020 Salzburg”. */
const isRoad = x => STREET.test(x) && !isSomewhere(bareTown(x)) && !townsBehind(x).length;
/** “A-5020 Salzburg”, “1012 AB Amsterdam”, “111 22 Stockholm” and “Singapore 048616” without the postcode. */
export const bareTown = x =>
    x
      .replace(/(?<![\p{L}\p{N}])(?:CEP|PLZ|CAP|C\. ?P\.|CP)[ :]*(?=\d)/gu, ' ')
      .replace(/(?<![\p{L}\p{N}])(?:[A-Z]{1,3}[-–. ]\s?)?\d{4} ?[A-Z]{2}(?= (?:\p{Lu}|['’]s-)\p{L})/gu, ' ')
      .replace(/(?<![\p{L}\p{N}])(?:[A-Z]{1,3}[-–]\s?|[A-Z]{1,2} (?=\d{4}))?〒?[A-Z]{0,2}\d[\dA-Z-]*(?![\p{L}\p{N}])/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  /** “L-9501 Wiltz” and “111 22 Stockholm”: a town with its postcode in front, also where nobody knows the town. */
  isTownLine = x =>
    /^(?:[A-Z]{1,3}[-–. ]\s?)?(?:\d{4,6}|\d{3} \d{2})(?: ?[A-Z]{2})? \p{L}/u.test(x) &&
    !new RegExp(
      `\\b(?:${ROAD}|rue|av|bd|boul|chemin|place|route|allee|calle|paseo|via|viale|rua|plaza|platz|weg)\\b|strasse|straat`,
    ).test(words(x)),
  /* The letters that cars have, in front of a postcode: “L-1855 Luxembourg”, “A-5020 Salzburg”. Others have the two of their country. */
  CARS = { A: 'AT', B: 'BE', D: 'DE', E: 'ES', F: 'FR', H: 'HU', I: 'IT', L: 'LU', N: 'NO', P: 'PT', S: 'SE', FIN: 'FI' },
  landByPost = x => {
    // “Rīga, LV-1050” has it behind the town
    const [, town2, c2] = /(?:^|, )(\p{L}[^,;/(]*),? ([A-Z]{2})-?\d{4,5}$/u.exec(x) || [],
      [, c = c2, town = town2] =
        /(?:^|[, ])([A-Z]{1,3})[-–] ?\d[\d ]{2,6}(?:-\d{3})?(?: ?[A-Z]{2})? (\p{L}[^,;/(]*)/u.exec(x) ||
        /(?:^|[, ])(AZ)\d{4} (\p{L}[^,;/(]*)/u.exec(x) ||
        [],
      land = c && codeName(CARS[c] || c);
    // “I-39012 Merano BZ, Via Portici 5”
    return land && inside(mainTown(town.trim().replace(/ [A-Z]{2}$/, '')), land) === true ? land : '';
  };
/** The countries that have a province of this name, as two letters each. */
export const countriesWith = name => regionsOf(name).map(x => x.cc);
/** The countries that the region at the end of an address has: “Pune 411001, Maharashtra” is in India, and “Punjab” in one of two. */
function landsByRegion(l) {
  const [town, region] = l.slice(-2).map(bareTown),
    last = bareTown(l.at(-1) || ''),
    names = regions => [...new Set(regions.map(r => codeName(r.cc)))],
    around = (town, region) => [...regionsOf(region), ...regionsNamed(words(region))].filter(r => townsCalled(town).some(c => isInRegion(c, r))), // prettier-ignore
    // “Bornova, İzmir”, “Armenia, Quindío” and “Salta, Salta”, also the other way round: “Alberta, Edmonton”
    both = region ? names([...around(town, region), ...(l.length < 4 ? around(bareTown(l[1]), bareTown(l[0])) : [])]) : [];
  // “Castelnuovo, Toscana”, where nobody knows the town
  return both.length === 1 ? both : isSomewhere(last) || sizeOf(words(last)) ? [] : names(regionsCalled(words(last)));
}
/** “Toronto, Ontario, CA” is in Canada, and “3350 Shelby Street, Ontario, CA” in California. */
const toronto = s => {
  const l = s.split(', ');
  return (
    l.length > 2 &&
    l.at(-1) === 'CA' &&
    PROVINCE_NAMES.get(words(l.at(-2)))?.startsWith('CA') &&
    lies(bareTown(l.at(-3)), l.at(-2)) === true
  );
};
/** What stands in front of two letters where a text has them last: “(”, “/”, “-”, “,” or “ ”. */
function markOf(text, c) {
  for (let i = text.lastIndexOf(c); i > 0; i = text.lastIndexOf(c, i - 1))
    if (!/\p{L}/u.test(text[i - 1] + (text[i + c.length] || '')))
      return /[(/,–-]/.exec(text.slice(0, i).trimEnd().at(-1))?.[0] || ' ';
  return ',';
}
/**
 * What one address says: { text, st: a US state, prov: a province, land: another country, where only letters say it, either: the name can
 * be that of the town too, may: states and provinces that can be meant beside something else, lands: countries that can be, twin: as what
 * stands there is also the name of a town, area: whether its letters are those of a province of another country, town, zip, left: the parts
 * before }.
 */
export function endOf(text) {
  const x = ends(text);
  return { ...x, left: [...x.left], may: [...x.may], lands: [...x.lands] };
}
const ends = remembered(text => {
  const out = { text, st: '', prov: '', land: '', either: false, may: [], lands: [], twin: false, area: false, town: '', zip: '', left: [] }; // prettier-ignore
  let s = String(text)
      .replace(/(?<![\p{L}\p{N}])\p{Lu}(?:\.\s?\p{Lu})+\.?(?!\p{L})/gu, m => m.replace(/[.\s]/g, '')) // “N.Y.”, “D.C.”
      .replace(/(?<=\p{Ll})[-–](?=(?:A[CLMP]|BA|CE|DF|ES|GO|M[AGST]|P[ABEIR]|R[JNORS]|S[CEP]|TO)(?:[\s,)/–-]|$))/gu, ', ') // “Santos-SP”
      .replace(/\s*[(|/]\s*|\s+[-–]\s+/g, ', ')
      .replace(/[)\]]/g, ' ')
      .replace(/(?<=\p{L}[^,\d]* \d{1,4}\p{L}?) (?=\d{4,5} \p{Lu}\p{L})/gu, ', ') // “Via Roma 5 20121 Milano”
      .replace(/\s+/g, ' ')
      .replace(/\s*,[\s,]*/g, ', ')
      .replace(/^[, ]+|[, .]+$/g, ''),
    land = '',
    post = ''; // the kind of postcode: US, CA or AU
  const take = re => {
      const m = re.exec(s);
      if (m) s = s.slice(0, m.index).replace(/[, ]+$/, '');
      return m;
    },
    last = () => s.split(', ').at(-1) || '',
    /** Whether the last letters belong to the name of a town: “Paolo VI”, and not those of its state in “Downtown DC”. */
    isInName = () => last().includes(' ') && townsNamed(bareTown(last())).some(c => c[2] !== last().slice(-2)),
    zipAt = () => {
      let m;
      if (post) return;
      // “Porto Alegre, RS, 90010-000” and “Chennai, TN 600001”
      if ((m = take(/(?:^|[, ])(?:CEP[ :]*)?(\d{5}-\d{3})$/))) post = 'BR';
      else if ((m = /^(.*[, ][A-Z]{2}),? (\d{3} ?\d{3})$/.exec(s))) [post, s, m] = ['IN', m[1], [0, m[2]]];
      else if ((m = take(/(?:^|[, ])([A-CEGHJ-NPR-TVXY]\d[A-CEGHJ-NPR-TV-Z])[ -]?(\d[A-CEGHJ-NPR-TV-Z]\d)$/))) post = 'CA';
      else if ((m = take(/(?:^|[, ])(\d{5})(?:-\d{4}|(?<= \d{5})\d{4})?$/))) post = 'US';
      // the four digits of Australia only count behind a state
      else if ((m = /^(.*[, ](?:NSW|VIC|QLD|TAS|SA|WA|NT|ACT|New South Wales|Victoria|Queensland|Tasmania|(?:South|Western) Australia|Northern Territory|Australian Capital Territory)),? (\d{4})$/i.exec(s))) [post, s, m] = ['AU', m[1], [0, m[2]]]; // prettier-ignore
      if (m) out.zip = m[1];
    },
    done = () => {
      out.left = s.split(', ').filter(Boolean);
      out.town ||= words(bareTown(out.left.at(-1) || ''));
      return out;
    },
    /** Takes what the letters or the name mean: “TX” or “CA-ON”. */
    is = c => (c in STATES ? (out.st = c) : (out.prov = c)),
    /** The postcode in one part of the address: “50123” in “50123 Firenze”. */
    zipOf = x => /^(?:[A-Z]{1,3}[-–] ?)?(\d{5}-\d{3}|\d{4,6})(?= \p{L})/u.exec(x)?.[1] || '',
    /** Whether the letters are those of a province of another country, and what then is known. */
    province = (c, at, named) => {
      const x = s.slice(0, at).split(', ').at(-1) || '',
        a = areaLand(mainTown(bareTown(x)), c, { zip: zipOf(x) || out.zip, mark: markOf(String(text), c), text, named });
      if (!a) return null;
      out.area = true;
      [out.land, out.lands] = [a.land || '', a.lands || []];
      if (out.lands.length && out.lands.join() === codeName(c)) [out.land, out.lands] = [codeName(c), []]; // “Coyotepec, MX”
      return a;
    };
  {
    // “50123 Firenze FI, Italia”
    const parts = s.split(', '),
      end = parts.length > 1 ? parts.at(-1) : '',
      named = end && (countryOf(end) || abroad(words(end)) || codeName(end));
    if (named && hasAreas(named)) {
      const was = s;
      s = parts.slice(0, -1).join(', ');
      zipAt();
      const m = !isInName() && /(?:^|, | )([A-Z]{2})$/.exec(s);
      if (
        m &&
        !(m[1] in STATES && codeName(end) && lies(bareTown(parts.at(-2)), STATES[m[1]]) === true) &&
        province(m[1], m.index, named)
      ) {
        s = s.slice(0, m.index);
        return done();
      }
      [s, post, out.zip] = [was, '', ''];
    }
  }
  if (take(/(?:^|[, ])(?:USA?|Usa|United States(?: of America)?|UNITED STATES(?: OF AMERICA)?)$/)) land = 'US';
  else if (take(/(?:^|[, ])(?:Canada|CANADA|CAN|Kanada)$/)) land = 'CA';
  else if (!/\b(?:south|western) australia$/i.test(s) && take(/(?:^|[, ])(?:Australia|AUSTRALIA|AUS|Australien|Australie)$/)) land = 'AU';
  // “London, ON, CA” and “London, N6A 5R8, CA-ON, CA”
  else if (/(?:[, ](?:AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)|[A-Z]\d[A-Z] ?\d[A-Z]\d|CA-[A-Z]{2}), CA$|[A-Z]\d[A-Z] ?\d[A-Z]\d CA$/.test(s) || toronto(s)) [land, s] = ['CA', s.replace(/,? CA$/, '')]; // prettier-ignore
  else if (/(?:[, ](?:NSW|VIC|QLD|TAS|SA|WA|NT|ACT)(?:,? \d{4})?|AU-[A-Z]{2,3}), AU$/.test(s)) [land, s] = ['AU', s.slice(0, -4)]; // prettier-ignore
  zipAt();
  let m = take(/(?:^|[, ])(US|CA|AU)-([A-Z]{2,3})$/),
    code = m && (m[1] === 'US' ? m[2] : `${m[1]}-${m[2]}`);
  if (code && (code in STATES || PROVINCES.has(code))) {
    zipAt();
    is(code);
    return done();
  }
  m = !isInName() && /(^|, | )([A-Z]{2,4}|Ont|Q[ueé]{1,2}|Qc|Alta|Sask|Nfld)$/.exec(s);
  if (m) {
    const raw = s.slice(0, m.index).split(', ').at(-1),
      behind = townsBehind(raw),
      town = behind[0] || bareTown(raw),
      two = m[2] in STATES ? m[2] : '',
      upper = m[2].toUpperCase().replace('É', 'E'),
      up = OLD[upper] || upper,
      [ca, au] = ['CA-' + up, 'AU-' + up].map(x => (PROVINCES.has(x) ? x : '')),
      abroad = m[2].length === 2 && m[1] === ', ' && !/^(?:YT|NU|NF)$/.test(m[2]) ? codeName(m[2]) : '',
      all = [two, ca, au].filter(Boolean),
      at = c => [town, ...behind].some(x => lies(x, c in STATES ? STATES[c] : c === 'AU-VIC' ? 'state of victoria' : PROVINCES.get(c).name) === true), // prettier-ignore
      // a town of the United States that is called like a state or a country: “Indiana, PA”, “Nevada City, CA”, “Mexico, MO”
      twin = two && (STATE_NAMES.has(words(town).replace(/ city$/, '')) || !['', abroad].includes(countryOf(town)));
    let sure = '';
    // “20121 Milano MI”, “Porto Alegre/RS”
    const area = !land && !twin && !/^(?:CA|AU)$/.test(post) && /^[A-Z]{2}$/.test(m[2]) && !(post === 'US' && two && zipState(out.zip) === two) && !all.some(at) && m.index && province(m[2], m.index); // prettier-ignore
    if (area) {
      if (area.lands) {
        out.may = post === 'IN' || post === 'BR' ? [] : all;
        if (abroad && !out.lands.includes(abroad) && inside(town, abroad) === true) out.lands.push(abroad);
      }
      s = s.slice(0, m.index);
      return done();
    }
    if (land) sure = land === 'US' ? two : land === 'CA' ? ca : au;
    else if (post === 'CA') sure = ca;
    else if (post === 'AU') sure = au;
    else if (post === 'US' && two) {
      // “20121 Milano MI” and “Milano MI 20121” are not in Michigan
      if (zipState(out.zip) === two || at(two) || twin) sure = two;
      else out.may = [two];
    } else if (all.length && !post && (m[1] === ', ' || !m.index || all.some(at))) {
      const fit = all.filter(at),
        there = !!abroad && inside(town, abroad) === true,
        far = !fit.length && two && FAR.some(([l, c]) => c.includes(two) && inside(town, l) === true);
      if (!m.index) out.may = all;
      // “München, BY, DE” and “06108 Halle, DE”
      else if (
        abroad &&
        !fit.length &&
        (/^[A-Z\d]{2,3}$/.test(raw) || (/^(?:[A-Z]{1,2}-)?\d{4,6} ?\p{L}/u.test(raw) && !isRoad(raw)))
      )
        out.land = abroad;
      else if (fit.length + there === 1) fit.length ? (sure = fit[0]) : (out.land = abroad);
      else if (fit.length + there > 1)
        // “3350 Shelby Street, Ontario, CA”: behind a street stands a town
        fit.length === 1 && isRoad(s.split(', ').at(-3) || '') ? (sure = fit[0]) : (out.may = [...all, PROVINCE_NAMES.get(words(town))].filter(Boolean)); // prettier-ignore
      // “Media, Delaware County, PA”
      else if (twin || (two && / (?:County|Parish)$/.test(raw))) sure = two;
      else if (far) out.may = /^\S*\d{4}/.test(s.slice(0, m.index).split(', ').at(-1)) ? [] : all;
      else if (all.length + !!abroad === 1) sure = all[0];
      else out.may = all;
    }
    if (sure || out.may.length || out.land) {
      s = s.slice(0, m.index);
      zipAt();
      if (sure) is(sure);
      return done();
    }
  }
  // the name of a state or province, the longest first: “Charleston West Virginia”
  const l = last(),
    w = words(l).split(' '),
    n = [4, 3, 2, 1].find(
      n => w.length >= n && (STATE_NAMES.has(w.slice(-n).join(' ')) || PROVINCE_NAMES.has(w.slice(-n).join(' ')) || w.slice(-n).join(' ') === 'georgia'), // prettier-ignore
    ),
    name = n ? w.slice(-n).join(' ') : '',
    front = w.slice(0, -n).join(' '),
    before = s.split(', ').slice(0, -1);
  // “Cerro Colorado” and “West New York” are towns
  if (
    name &&
    !BEFORE_NAME.test(front) &&
    !/\b(?:county|city)$/.test(front) &&
    !(front && townsNamed(words(bareTown(l))).length)
  ) {
    const named = name === 'georgia' ? 'GA' : STATE_NAMES.get(name) || PROVINCE_NAMES.get(name),
      town = bareTown(front ? l.split(' ').slice(0, -n).join(' ') : before.at(-1) || ''),
      of = named in STATES ? 'US' : named.slice(0, 2),
      // the name stands where the town does: behind a street, or alone
      alone = !front && (!before.length || isRoad(before.at(-1))),
      zip = post === 'US' ? zipState(out.zip) : post === 'CA' ? 'CA-' + (CANADA[out.zip[0]] || '') : '',
      elsewhere = townsNamed(name).some(c => c[1] !== of || (of === 'US' && c[2] !== named));
    const keep = () => {
      s = [...before, ...(front ? [l.split(' ').slice(0, -n).join(' ')] : [])].join(', ');
      return done();
    };
    // “Ontario, USA”, “Delaware 43015” and “Ontario 91761” are towns
    if (land && land !== of) out.town = name;
    else if (alone && zip && zip !== named && (zip in STATES || PROVINCES.has(zip))) {
      out.town = name;
      is(zip);
    } else if (named === 'GA' && !land && zip !== 'GA') {
      // also a country. “Kutaisi, 120 King Ave, Georgia”
      const near = [l.split(' ').slice(0, -n).join(' '), ...before].flatMap(x => [bareTown(x), ...townsBehind(x)]).filter(Boolean), // prettier-ignore
        lies = c => near.some(x => inside(x, c) === true);
      if (lies('GA') && !lies('GE')) is('GA');
      else if (lies('GE') && !(town && inside(town, 'GA') === true && inside(town, 'GE') !== true)) out.land = codeName('GE');
      else out.may = ['GA'];
      return keep();
    } else if (named === 'AU-VIC' && !land && post !== 'AU' && !(town && !alone && lies(town, 'state of victoria') === true))
      out.town = name;
    else {
      // “410 George Street, New Brunswick”: the province, or the town in New Jersey
      out.either =
        alone &&
        !!before.length &&
        elsewhere &&
        !land &&
        !post &&
        named !== 'WA' &&
        !before.some(x => lies(bareTown(x), name) === true);
      is(named);
      return keep();
    }
  }
  // the other way round: “Texas, Houston” and “Georgia, Poti, 12 High St”
  const [first, second = ''] = s.split(', ').map(bareTown),
    lead = second && (words(first) === 'georgia' ? 'GA' : STATE_NAMES.get(words(first)) || PROVINCE_NAMES.get(words(first)));
  if (lead === 'GA' && inside(second, 'GE') === true) out.land = inside(second, 'GA') === true ? '' : codeName('GE');
  else if (lead && lies(second, first) === true) is(lead);
  // the postcode alone says it in Canada, and in the United States where the country stands there
  if (!out.st && !out.prov) {
    if (post === 'CA' && CANADA[out.zip[0]]) is('CA-' + CANADA[out.zip[0]]);
    else if (post === 'US' && land === 'US' && zipState(out.zip)) is(zipState(out.zip));
  }
  return done();
});
const SITES = new WeakMap(),
  isArea = x => !!countryOf(x) || STATE_NAMES.has(words(x)) || PROVINCE_NAMES.has(words(x));
/* Here a place is not the one where somebody sits: “Incorporated in: Delaware”. */
export const BY_LAW = /\b(?:law|registered|incorporat\w*|jurisdiction|nation\w*|citizen\w*)\b/i;
/* A detail with the one address of an item, and those that can stand beside it: “City: London”, “Country: Canada”. */
const MAIN =
    /^(?:(?:main|postal|legal|business|registered|head) )?(?:address|street|city|town|municipality|village|suburb|place|seat|location|office|headquarters|residence|hometown|home)\b(?! \d)/i,
  BESIDE = {
    town: /^(?:city|town|municipality)\b/i,
    state: /\b(?:state|province|region)\b/i,
    zip: /^(?:post ?code|postal code|zip(?: ?code)?|plz)$/i,
    land: /\bcountry\b/i,
  };
/** What stands beside one detail in others: { town, state, zip, land }, as the end of an address has them, or null. */
function besides([n, key], text) {
  if (key ? !MAIN.test(key) : n.kind !== 'place') return null;
  const has = {},
    // “Bavaria”, and not “EMEA”
    area = (k, v) => {
      const [s] = sitesOf([n, k, v]);
      return s?.st ? `US-${s.st}` : s?.prov || (!/region/i.test(k) || isProvince(v) || regionsNamed(words(v)).length ? v : '');
    };
  for (const [k, v] of Object.entries(n.facts))
    for (const w in BESIDE)
      if (!has[w] && k !== key && BESIDE[w].test(k) && !BY_LAW.test(k) && BIRTH.test(k) === BIRTH.test(key) && v)
        has[w] = w === 'state' ? area(k, String(v)) : w !== 'land' || IN_BRITAIN.test(words(v)) ? String(v) : landSaid([n, k, v]);
  if (TOWN_KEY.test(key) || (has.town && ` ${words(text)} `.includes(` ${words(has.town)} `))) has.town = '';
  return has.town || has.state || has.zip || has.land ? has : null;
}
/**
 * The addresses that one detail has, each as endOf() gives it. “Oslo, Norway; Houston, TX” are two, and “Offices: Delaware, Ohio” as well.
 * One that does not say its country is read with what the other details say: “Address: 5 High Street, Perth” and “Country: Australia”.
 */
export function sitesOf(p) {
  if (SITES.has(p)) return SITES.get(p);
  const text = String(placeIn(p) || '');
  let out = readSites(p, text);
  const [one] = out,
    more = out.length === 1 && !one.st && !one.prov && besides(p, text),
    land = one?.land || countryOf(text),
    // “City: Lebanon” with “State: PA” or “Country: United States”: also the name of a town there, and mostly a small one
    isTownThere = () => {
      const there = more.land || landOfArea(more.state.replace('US-', ''));
      return TOWN_KEY.test(p[1]) && !!there && there !== land && !PART_OF[codeOf(there)]?.includes(codeOf(land));
    };
  if (more && (!land || isTownThere())) {
    const { town, state, zip, land } = more,
      end = [town, [state, zip].filter(Boolean).join(' '), land].filter(Boolean).join(', ');
    // “City: Delaware” stays a town with “Country: United States”
    if (!(one.twin && !state)) out = readSites([p[0], p[1], `${text}, ${end}`]);
    for (const x of out) {
      if (!x.st && !x.prov) x.land ||= countryOf(land || '');
      // “Address: 5 rue Neuve” and “Country: Luxembourg” do not say that it is in the town of Luxembourg
      x.own = text;
    }
  }
  SITES.set(p, out);
  return out;
}
function readSites(p, text = String(p[2])) {
  const [, key] = p,
    out = [],
    /** The country that one of several addresses says. */
    saidBy = x => landSaid([p[0].kind === 'country' ? p[0] : { kind: 'place' }, key, x]),
    parts = text.split(/\s*,\s*/).filter(Boolean),
    said = landSaid(p);
  if (
    G.sources(p[0]).includes('GLEIF') &&
    /, [A-Z]{2}$/.test(text) &&
    codeName(text.slice(-2)) &&
    !/, (?:US|CA|AU)-[A-Z]{2,3}, [A-Z]{2}$/.test(text)
  ) {
    // the register of legal entities always ends with the country
    const land = codeName(text.slice(-2)),
      site = /^(?:US|CA|AU)$/.test(text.slice(-2)) ? endOf(text.slice(0, -2) + { US: 'USA', CA: 'Canada', AU: 'Australia' }[text.slice(-2)]) : { ...endOf(text.slice(0, -4)), st: '', prov: '', may: [], lands: [], either: false, land }; // prettier-ignore
    return [site];
  }
  // names of states and countries side by side are a list, but “Delaware, Ohio” under “Address” is a town
  if (
    parts.length > 1 &&
    parts.every(isArea) &&
    ((new Set(parts.map(words)).size === parts.length &&
      parts.every(x => countryOf(x) && words(x) !== 'georgia') &&
      countryOf(parts.at(-1)) !== USA) ||
      LISTED.test(key) ||
      parts.filter(x => countryOf(x) !== USA).length > 2 ||
      (AREA_KEY.test(key) && !/address|seat|place|office/i.test(key)))
  )
    // prettier-ignore
    out.push(...parts.map(endOf));
  else
    for (const x of text.split(/\s*[;\n]\s*/).filter(Boolean)) {
      const site = endOf(x),
        was = out.at(-1);
      // “Houston; TX 77002; US”
      const more = /^(?:(?:US-|CA-|AU-)?[A-Z]{2,3}|USA|United States|Canada|Australia)?(?: ?(?:\d{4,5}(?:-\d{4})?|[A-Z]\d[A-Z] ?\d[A-Z]\d))?$/.test(x) && !/^[A-Z]{2,3}$/.test(was?.text); // prettier-ignore
      if (was && (more || (!site.left.length && (was.either || (!was.st && !was.prov)) && !saidBy(was.text))))
        out[out.length - 1] = endOf(`${was.text}, ${x}`); // prettier-ignore
      else if (!was || site.left.length || site.st || site.prov) out.push(site);
    }
  // “State: TX”. With “City: Florianópolis” or “Country: Brazil” beside it, SC is no state of the United States, and WA none with “5 Oak Rd, Perth”
  if (out.length === 1 && /\b(?:state|province)\b/i.test(key) && /^[A-Z]{2,3}$/.test(text.trim())) {
    const beside = re => Object.entries(p[0].facts || {}).find(([k, v]) => v && re.test(k) && !BY_LAW.test(k) && BIRTH.test(k) === BIRTH.test(key)) || ['', ''], // prettier-ignore
      [town, country] = [beside(BESIDE.town)[1] || beside(MAIN)[1], landSaid([p[0], ...beside(BESIDE.land)])],
      can = ['', 'CA-', 'AU-'].map(x => x + text.trim()).filter(x => x in STATES || PROVINCES.has(x)),
      is = !country && town && can.length ? endOf(`${town}, ${text.trim()}`) : { st: '', prov: '', land: country, lands: [] },
      c = is.st || is.prov || (is.land || is.lands.length ? can.find(x => landOfArea(x) === country) : can[0]);
    if (c) Object.assign(out[0], { may: [], [c in STATES ? 'st' : 'prov']: c });
    else if (can.length) Object.assign(out[0], { may: [], land: is.land, lands: is.lands, area: true });
  }
  if (out.length === 1) {
    const [one] = out,
      c = one.st || one.prov,
      name = words(one.text);
    // “Registered in: DE” is Germany. The law of DE can be that of Delaware
    if (/^[A-Z]{2,3}$/.test(one.text) && one.may.length && !LAW.test(key)) {
      const l = one.may;
      one.may = [];
      if (!codeName(one.text)) Object.assign(one, { [l[0] in STATES ? 'st' : 'prov']: l[0] });
    }
    // “City: Delaware” is a town, and it lies somewhere else than in Delaware
    const within = c in STATES ? x => x[2] === c : x => x[1] === c.slice(0, 2);
    if (TOWN_KEY.test(key) && name === 'georgia') one.twin = true;
    else if (c && TOWN_KEY.test(key) && name !== 'new york' && areaOf(name) === c && !townsNamed(name).some(within))
      Object.assign(one, { st: '', prov: '', may: [c], twin: true, town: name });
  }
  // another country at the end: “Virginia, South Africa”
  for (const one of out) {
    const land = out.length === 1 ? said : saidBy(one.text);
    if (one.st || one.prov || one.may.length || one.lands.length) continue;
    one.land ||= (land !== USA && land) || landByPost(one.text) || landByZip(one.text);
    const lands = one.land ? [] : landsByRegion(one.left);
    if (lands.length === 1) one.land = lands[0];
    else if (lands.length < 4) one.lands = lands;
  }
  return out;
}
/* Countries that stand in front of another one in an address: “Kowloon, Hong Kong, China”. */
export const PART_OF = { CN: 'HK MO TW', US: 'PR GU VI AS MP', GB: 'JE GG IM GI BM KY VG FK', DK: 'GL FO', FR: 'GP MQ RE GF YT NC PF', NL: 'AW CW SX BQ', FI: 'AX' }; // prettier-ignore
/** The state or province that a detail says for sure, or ''. */
export const areaIn = p => {
  const s = sitesOf(p).at(-1);
  return (s && !s.either && (s.st || s.prov)) || '';
};
/** The countries that a detail gives as the place of an item. */
export const landsIn = p => {
    const l = sitesOf(p).map(s => s.land || (!(s.either && s.prov) && (s.st || s.prov) ? landOfArea(s.st || s.prov) : ''));
    return l.some(Boolean) ? l.filter(Boolean) : sitesOf(p).some(s => s.area) ? [] : [landSaid(p)].filter(Boolean);
  },
  /** The one that stands last, or ''. */
  landIn = p => landsIn(p).at(-1) || '';
