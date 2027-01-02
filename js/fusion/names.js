import { fold } from '../core/dom.js';
import { STATES, commonName } from '../core/geo.js';
// Finds countries and proper names in headlines, for Fusion Center.

/* Capitals and seats of power stand for their country in headlines. Longer names win over shorter ones inside them:
   "South Sudan" is not Sudan and "New Jersey" is not Jersey. A name after "-" is no country at all. */
const ALIAS = `
US|united states of america|american|americans|white house|pentagon|new jersey|jersey city|jersey shore|new mexico|american indian|african american|native american|capitol hill
GB|britain|british|great britain|england|scotland|scottish|wales|welsh|northern ireland|london|downing street|u.k.
RU|russia|russian|russians|kremlin|moscow
UA|ukrainian|ukrainians|kyiv|kiev|crimea|donbas
IL|israeli|israelis|tel aviv|idf
PS|gaza|west bank|palestinian|palestinians|hamas|state of palestine|occupied palestinian territory
CN|chinese|beijing|people's republic of china
TW|taiwanese|taipei
HK|hong kong's
IR|iranian|iranians|tehran|islamic republic of iran
IQ|iraqi|iraqis|baghdad
SY|syrian|syrians|damascus|syrian arab republic
LB|lebanese|hezbollah|beirut
YE|yemeni|houthi|houthis|sanaa
SA|saudi|saudis|riyadh
AE|uae|u.a.e.|emirati|dubai|abu dhabi
QA|qatari|doha
KW|kuwaiti
JO|jordanian|amman
EG|egyptian|egyptians|cairo
TR|turkish|turkiye|ankara
KR|south korea|south korean|south koreans|seoul
KP|north korea|north korean|north koreans|pyongyang|dprk|democratic people's republic of korea
JP|japanese|tokyo
IN|indian|indians|new delhi|kashmir
PK|pakistani|pakistanis|islamabad
AF|afghan|afghans|kabul|taliban
BD|bangladeshi|dhaka
LK|sri lankan
MM|burma|burmese|rohingya
TH|thai|bangkok
VN|viet nam|vietnamese|hanoi
PH|philippine|filipino|filipinos|manila
ID|indonesian|jakarta
MY|malaysian|kuala lumpur
KH|cambodian
AU|new south wales|australian|australians|canberra
NZ|new zealander|new zealanders
PG|new guinea
FR|french|macron|elysee
DE|german|germans|berlin
ES|spanish|madrid|catalonia
IT|italian|italians|rome
PT|portuguese|lisbon
NL|dutch|the hague
BE|belgian
CH|swiss
AT|austrian
PL|polish|warsaw
HU|hungarian|budapest
CZ|czechia|czech
SK|slovak
RO|romanian
BG|bulgarian
GR|greek|greeks
RS|serbian|belgrade
HR|croatian
BA|bosnian|bosnia
AL|albanian
XK|kosovar
SE|swedish
NO|norwegian
FI|finnish
DK|danish
IE|irish|dublin
EE|estonian
LV|latvian
LT|lithuanian
BY|belarusian|minsk
MD|moldovan|republic of moldova|transnistria
GE|georgian|tbilisi
AM|armenian
AZ|azerbaijani|nagorno karabakh
KZ|kazakh
UZ|uzbek
LA|laos|lao people's democratic republic
CA|canadian|canadians|ottawa
MX|mexican|mexicans|mexico city
CU|cuban|cubans|havana
HT|haitian|haitians|port au prince
VE|venezuelan|venezuelans|caracas|maduro
CO|colombian|colombians|bogota
BR|brazilian|brazilians|brasilia
AR|argentine|argentinian|buenos aires|falklands
CL|chilean
PE|peruvian
EC|ecuadorian|ecuadorean
BO|bolivian
ZA|south african|south africans|pretoria|johannesburg
NG|nigerian|nigerians|abuja|lagos
GH|ghanaian
KE|kenyan|kenyans|nairobi
UG|ugandan|kampala
RW|rwandan|kigali
TZ|tanzanian|united republic of tanzania
ET|ethiopian|addis ababa|tigray
ER|eritrean
SO|somali|somalis|mogadishu
SD|sudanese|khartoum|darfur
SS|south sudanese|juba
CD|dr congo|drc|d.r. congo|democratic republic of congo|dem. rep. congo|dem rep congo|congo-kinshasa|congo|congolese|kinshasa|goma
CG|congo brazzaville|congo-brazzaville|republic of congo
ML|malian|bamako
NE|niamey
BF|burkinabe|ouagadougou
TD|chadian
LY|libyan|tripoli
TN|tunisian
DZ|algerian
MA|moroccan
SN|senegalese
CI|ivory coast|ivorian
ZW|zimbabwean|harare
MZ|mozambican|cabo delgado
CV|cape verde
SZ|swaziland
GM|gambia
MO|macau
MK|macedonia
PR|puerto rican
GS|south georgia
ST|sao tome
VI|us virgin islands
-|new england|indian ocean|west indian|south american|south americans|north american|latin american|central american|south america|north america|latin america|central america|gulf of mexico|guinea pig|guinea pigs|michael jordan|jordan peterson|jim jordan|jordan spieth|jordan pickford|jordan henderson|chad kelly|london, ontario|korean war|vietnam war|french open|spanish flu|german shepherd|cuba gooding|paris hilton|turkey trot|israel adesanya`;
/* Those of the names above that are a place inside the country and not another name for all of it: asked about Kashmir, nobody
   wants to read about all of India. The states of the USA belong here too. */
const INSIDE = new Set(
  `white house|pentagon|jersey city|jersey shore|capitol hill|england|scotland|wales|northern ireland|london|downing street
  |kremlin|moscow|kyiv|kiev|crimea|donbas|tel aviv|gaza|west bank|beijing|taipei|tehran|baghdad|damascus|beirut|sanaa|riyadh|dubai
  |abu dhabi|doha|amman|cairo|ankara|seoul|pyongyang|tokyo|new delhi|kashmir|islamabad|kabul|dhaka|bangkok|hanoi|manila|jakarta
  |kuala lumpur|new south wales|canberra|berlin|madrid|catalonia|rome|lisbon|the hague|warsaw|budapest|belgrade|dublin|minsk
  |transnistria|tbilisi|nagorno karabakh|ottawa|mexico city|havana|port au prince|caracas|bogota|brasilia|buenos aires|falklands
  |pretoria|johannesburg|abuja|lagos|nairobi|kampala|kigali|addis ababa|tigray|mogadishu|khartoum|darfur|juba|kinshasa|goma|bamako
  |niamey|ouagadougou|tripoli|harare|cabo delgado`
    .replace(/\n\s*/g, '')
    .split('|'),
);
const OTHER = { kyiv: 'kiev', kiev: 'kyiv' }; // two spellings of one place
/* Georgia is a state as well as a country. These words tell that a headline means the state. */
const US_GEORGIA =
  /\b(atlanta|savannah|augusta|fulton|kemp|governor|gov\.|gop|republicans?|democrats?|county|sheriff|bulldogs|ossoff|warnock|state lawmakers|u\.?s\.?)\b/i;

/* What stands before the name of a state when it is called in full: the Kingdom of Denmark, the Federal Republic of Germany. The
   Islamic State of Iraq is a group. */
const TITLE =
  "(?<!islamic )(?!islamic state)(?:(?:federal|federative|democratic|people's|islamic|arab|bolivarian|plurinational|hashemite|united|independent|co-?operative|oriental|socialist) )*(?:republic|kingdom|state|sultanate|emirate|commonwealth|principality|grand duchy) of (?:the )?";
const strip = s =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘]/g, "'");
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* America alone is the United States for those who ask, and not where it only belongs to a name. */
const AMERICA = "(?<!(?<!\\p{L})(?:bank of|voice of|captain|miss|copa)[ -])(?<!\\p{L}-)america(?! latina|'s (?:cup|got talent))";
/* Parts of the world, as people and headlines call them: [how they are called, the continent of the map file or the countries]. */
const AREAS = [
    ['africa|african|africans', 'Africa'],
    ['asia|asian|asians', 'Asia'],
    ['europe|european|europeans', 'Europe'],
    ['oceania', 'Oceania'],
    ['north america|north american|north americans', 'North America'],
    ['south america|south american|south americans', 'South America'],
    ['the americas', 'North America', 'South America'],
    ['latin america|latin american|latin americans|america latina', 'South America', 'MX GT BZ HN SV NI CR PA CU DO HT PR'],
    ['central america|central american', 'GT BZ HN SV NI CR PA'],
    ['caribbean', 'CU DO HT PR JM BS BB TT GD LC VC KN DM AG AI AW CW SX MF BL VI VG TC KY MS'],
    ['middle east|middle eastern', 'BH CY EG IR IQ IL JO KW LB OM PS QA SA SY TR AE YE'],
    ['scandinavia|scandinavian', 'DK NO SE'],
    ['balkans|balkan', 'AL BA BG HR XK ME MK RS SI GR RO'],
    ['european union|eu', 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'],
  ],
  // the map file files some islands under the sea, and Cyprus is on both sides
  ALSO = { MU: 'Africa', SC: 'Africa', SH: 'Africa', MV: 'Asia', CY: 'Europe' };

/** list: the countries of the map file. find(text) gives the countries a headline names, as display names. */
export function countryFinder(list) {
  const show = new Map(), // code -> display name
    part = new Map(), // continent -> display names
    map = new Map(); // phrase -> display name, or null for a phrase that is no country
  for (const c of list) {
    const code = /^[A-Z]{2}$/.test(c.a2) ? c.a2 : c.n;
    if (!show.has(code)) show.set(code, commonName(c));
    const n = show.get(code);
    for (const k of [c.c, ALSO[code]]) if (k) part.set(k, (part.get(k) || new Set()).add(n));
    map.set(strip(c.n).toLowerCase(), n);
    map.set(strip(n).toLowerCase(), n);
  }
  for (const l of ALIAS.trim().split('\n')) {
    const [code, ...names] = l.split('|');
    for (const n of names) if (code === '-' || show.has(code)) map.set(n, code === '-' ? null : show.get(code));
  }
  const us = show.get('US'),
    uk = show.get('GB');
  const state = new Map(); // name of a US state -> its two letters
  if (us)
    for (const [k, s] of Object.entries(STATES))
      if (!['Georgia', 'Puerto Rico'].includes(s)) {
        map.set(s.toLowerCase(), us);
        state.set(s.toLowerCase(), k);
      }
  const all = `(${[...map.keys(), 'u.s.', 'us', 'usa', 'uk']
      .sort((a, b) => b.length - a.length)
      .map(esc)
      .join('|')}|${AMERICA})(?![\\p{L}\\p{N}])`,
    re = new RegExp(`(?<![\\p{L}\\p{N}])${all}`, 'giu'),
    full = new RegExp(`(?<![\\p{L}\\p{N}])(?:${TITLE})?${all}`, 'giu');
  const areas = new Map(
      AREAS.flatMap(([names, ...of]) => {
        const lands = new Set(of.flatMap(k => [...(part.get(k) || k.split(' ').map(c => show.get(c)))]).filter(Boolean));
        return names.split('|').map(n => [
          n,
          {
            lands,
            name: names
              .split('|')[0]
              .replace(/(?<![\p{L}])\p{L}/gu, c => c.toUpperCase())
              .replace('The ', ''),
          },
        ]);
      }),
    ),
    area = new RegExp(
      // MERS has the Middle East in its name wherever it breaks out
      `(?<![\\p{L}\\p{N}])(${[...areas.keys()]
        .sort((a, b) => b.length - a.length)
        .join('|')
        .replaceAll(' ', '[ -]')})(?![\\p{L}\\p{N}]| respiratory)`,
      'giu',
    );
  /** Every country name in a text, as { said, key, land }. */
  const scan = (text, loose) => {
    const t = strip(text),
      out = [];
    for (const m of t.matchAll(re)) {
      const said = m[0],
        key = said.toLowerCase();
      let land;
      if (key === 'us' || key === 'u.s.' || key === 'usa') {
        if (said === said.toUpperCase() || (loose && /\bthe $/i.test(t.slice(0, m.index)))) land = us;
      } else if (key === 'america') {
        // in a headline it can be anything, in a question it is the country
        if (loose) land = us;
      } else if (key === 'uk') {
        if (loose || said === 'UK') land = uk;
      } else if (loose || said[0] !== said[0].toLowerCase()) land = key === 'georgia' && US_GEORGIA.test(t) ? us : map.get(key);
      if (land) out.push({ said, key, land });
    }
    return out;
  };
  /** loose: also takes names in small letters, for questions people type. */
  const find = (text, { loose = false } = {}) => [...new Set(scan(text, loose).map(x => x.land))],
    inside = x => INSIDE.has(x.key) || state.has(x.key);
  return {
    find,
    /** Countries a question names, by their own name or that of their people: [{ said, land }]. */
    named: text => scan(text, true).filter(x => !inside(x)),
    /** Places inside a country that a question names: [{ said, land, names: how a text may write it, code: letters of a US state }]. */
    places: text =>
      scan(text, true)
        .filter(inside)
        .map(x => ({ ...x, names: [x.key, OTHER[x.key]].filter(Boolean), code: state.get(x.key) })),
    /** Parts of the world that a text names: [{ said, key, name, lands: the countries there, as a set }]. */
    areas: text =>
      [...strip(text).matchAll(area)].map(m => {
        const key = m[0].toLowerCase().replace('-', ' ');
        return { said: m[0], key, ...areas.get(key) };
      }),
    /** Names that hold a country's name and are none, as the question writes them: Latin America, the Indian Ocean. */
    regions: text => [...strip(text).matchAll(re)].map(m => m[0]).filter(w => map.get(w.toLowerCase()) === null),
    /** The text without country names, for looking at the other words. */
    without: text => strip(text).replace(full, ' '),
    /** Display name for a country as the map file writes it, or for a two-letter code. */
    name: c => show.get(c) || map.get(strip(c).toLowerCase()) || c,
    /** The country this word stands for as a whole, by its name, its people or US, UK and the like in capitals. */
    whole: w => {
      const l = scan(w.trim(), false);
      return l.length === 1 && l[0].said.length === strip(w.trim()).length
        ? l[0].land
        : map.get(strip(w.trim()).toLowerCase()) || null;
    },
  };
}

const MONTHS = 'january february march april may june july august september october november december'.split(' '),
  DAYS = 'monday tuesday wednesday thursday friday saturday sunday'.split(' ');
/* Capitalised in headlines without being a name that ties two stories together: outlets, institutions named every day, and
   the first words of sentences. Ordinary words are found by themselves, see below. */
const STOP = new Set([
  ...MONTHS,
  ...DAYS,
  ...`about after again against amid among around before between could every first from have here into just last least less live
  make many more most much near never news next only other over photos quick since some still such than that their them then there these
  they this those three through today tomorrow under until update video watch week what when where which while will with without would year
  your christmas easter newsletter podcast analysis opinion explainer exclusive breaking reuters associated press agence france-presse
  guardian jazeera times post journal bbc cbc abc cnn afp npr dpa state states united nations national international president minister
  prime secretary general court supreme police army navy congress senate house government ministry department university hospital north
  south east west eastern western northern southern central europe european africa african asia asian america middle arab english
  secretary-general council organization organisation fund union commission commissioner coordinator initiative special doctrine saint holy
  king queen prince little black white red new old great brief space force group committee agency office bank company church island river lake
  green orange alert earthquake flood drought cyclone storm wildfire magnitude`.split(/\s+/),
]);
const WORD = /[\p{L}][\p{L}\p{N}'-]*/gu;
// written like a normal sentence: most of the longer words after the first are in small letters
const normal = s => {
  const w = (s.match(WORD) || []).slice(1).filter(x => x.length > 3);
  return w.length > 2 && w.filter(x => x[0] === x[0].toLowerCase()).length >= w.length * 0.5;
};
/** Whether the word at i begins a sentence, a quotation or the like, where every word gets a capital. */
export function opens(s, i) {
  for (; i && `'"“`.includes(s[i - 1]); i--) if (s[i - 1] !== "'") return true;
  while (i && /\s/.test(s[i - 1])) i--;
  return !i || '.:!?"“”([–—|'.includes(s[i - 1]) || (s[i - 1] === '-' && i > 1 && /\s/.test(s[i - 2]));
}
const read = new WeakMap(); // item -> its words. The Fusion Center asks again whenever a source answers.
/** The words of an item: { small: those in small letters, big: those with a capital, inner: those of them inside a normal sentence }. */
function wordsOf(x, countries) {
  if (read.has(x)) return read.get(x);
  const o = { small: new Set(), big: new Set(), inner: new Set() };
  for (const t of [x.title, x.kind === 'News' ? x.text : '']) {
    const s = countries.without(t || ''),
      plain = normal(s);
    for (const m of s.matchAll(WORD)) {
      const w = m[0].replace(/'s?$/, '').replace(/^'|-$/g, '');
      if (!w) continue;
      const k = fold(w);
      if (w === w.toLowerCase()) o.small.add(k);
      if (w[0] === w[0].toLowerCase()) continue;
      if (plain && !opens(s, m.index)) o.inner.add(k);
      if ((w.length > 3 || (w.length === 3 && w === w.toUpperCase())) && !STOP.has(k)) o.big.add(k);
    }
  }
  read.set(x, o);
  return o;
}
/**
 * The proper names of each item, for finding stories that belong together. A word counts as a name when it is written with a
 * capital in the middle of a normal sentence and never in small letters anywhere in the collection. That way "Station" or
 * "Center" are not taken for names just because a headline Writes Every Word Like This.
 */
export function properNames(items, countries) {
  const all = items.map(x => wordsOf(x, countries)),
    small = new Set(),
    names = new Set();
  for (const o of all) {
    for (const k of o.small) small.add(k);
    for (const k of o.inner) names.add(k);
  }
  return all.map(o => new Set([...o.big].filter(k => names.has(k) && !small.has(k))));
}
