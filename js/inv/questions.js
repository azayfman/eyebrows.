import { plural, num, fold } from '../core/dom.js';
import * as G from './model.js';
import { M, KINDS, node } from './model.js';
import { STATES } from '../core/geo.js';
import {
  kindWord,
  words,
  countryOf,
  codeOf,
  codeName,
  landNames,
  longerNames,
  isTown,
  alsoCalled,
  isProvince,
  regionsOf,
  isGiven,
  townsNamed,
  townsCalled,
  isSomewhere,
  inside,
  dateIn as firstDay,
  regBase,
  ascii,
} from './kinds.js';
import { zipState, areaLand, landByZip, ruledOut, townsMeant, hasAreas, partOfBritain, inEnglish } from './addresses.js';
import { short } from './ask.js';
// Questions about the graph that can be answered by counting, without Claude, and the case as text for the others.

/** Words people use for each kind of item, one and many. */
const NAMES = {
  person: 'person persons people human humans',
  org: 'organisation organisations organization organizations company companies firm firms business businesses',
  domain: 'website websites domain domains site sites',
  ip: 'address addresses ip ips server servers',
  asn: 'network networks',
  url: 'page pages article articles',
  email: 'email emails mail mails',
  username: 'username usernames nickname nicknames',
  account: 'account accounts profile profiles',
  phone: 'phone phones number numbers',
  place: 'place places location locations',
  country: 'country countries',
  aircraft: 'aircraft plane planes airplane airplanes',
  flight: 'flight flights',
  vessel: 'ship ships vessel vessels boat boats',
  crypto: 'wallet wallets',
  hash: 'file files hash hashes fingerprint fingerprints',
  bank: 'iban ibans',
  malware: 'malware virus viruses',
  cve: 'flaw flaws weakness weaknesses vulnerability vulnerabilities cve cves',
  event: 'event events incident incidents',
  document: 'document documents',
  list: 'list lists watchlist watchlists',
  topic: 'topic topics subject subjects',
  note: 'note notes',
};
/* Words for a part of a kind only. An item says by chance, if at all, that it is one of them: the word stays something to look
   for, and the answer is never given as sure. */
const PART = {
  person: 'man men woman women male males female females boy boys girl girls child children',
  org: 'agency agencies bank banks university universities',
  domain: 'subdomain subdomains',
  place: 'town towns city cities village villages',
  country: 'state states',
  aircraft: 'helicopter helicopters',
  document: 'filing filings report reports',
};
const namesOf = k => (NAMES[k] || words(KINDS[k][0])).split(' '),
  KIND = new Map(
    Object.keys(KINDS).flatMap(k => [...namesOf(k), ...(PART[k] || '').split(' ')].filter(Boolean).map(w => [w, k])),
  ),
  PARTS = new Set(Object.values(PART).flatMap(x => x.split(' ')));
const spaced = q => ` ${words(q)} `;
/** What is left of a question without the names of items, with each thing written in one way. q: the question as it was typed. */
const plainly = (rest, q) => {
  // “us” is the country only in capitals or after “the”
  const us = /(?<![\p{L}\p{N}])US(?![\p{L}\p{N}])/u.test(q) ? / (?:the )?us(?= )/g : / the us(?= (?:and|or) | $)/g;
  return rest
    .replace(us, ' united states')
    .replace(/ u s(?: a)?(?= )/g, ' united states')
    .replace(/ u k(?= )/g, ' uk')
    .replace(/(?<! (?:south|north|latin|central)) america(?= )/g, ' united states')
    .replace(/ e?mail address(?:es)?(?= )/g, ' emails')
    .replace(/ (?:ip|internet) address(?:es)?(?= )/g, ' ips')
    .replace(/ (?:phone|telephone) numbers?(?= )/g, ' phones')
    .replace(/ watch lists?(?= )/g, ' watchlists');
};
/** The country whose name begins at this word: { land, n: how many words it has }, or null. */
function landAt(l, i) {
  for (const n of [5, 4, 3, 2, 1]) {
    const land = i + n <= l.length && !(n === 1 && EMPTY.has(l[i])) && countryOf(l.slice(i, i + n).join(' '));
    if (land) return { land, n };
  }
  return null;
}
/**
 * The kinds a question asks for: the first one that it names, and those joined to it, as in “people and companies”. Another kind
 * word, as in “companies with a website”, is something to look for.
 */
function kindsIn(q) {
  // in front “list” is an order, and “number of” counts
  const l = q
      .replace(/^ (?:please )?(?:list|show|name|count|find|give)(?= )/, ' ')
      .replace(/ number of(?= )/g, ' ')
      .trim()
      .split(' '),
    k = new Set();
  for (let i = 0; i < l.length; i++) {
    const land = landAt(l, i);
    if (land) i += land.n - 1;
    else if (KIND.has(l[i])) {
      // “company websites” asks for the websites
      while (KIND.has(l[i + 1])) i++;
      k.add(KIND.get(l[i]));
      if (!/^(and|or)$/.test(l[i + 1]) || !KIND.has(l[i + 2])) break;
      i++;
    }
  }
  return [...k];
}
/** Items whose whole name is in the question, the longest names first. */
function named(q) {
  const s = spaced(q),
    l = M.c.nodes
      .map(n => [n, words(n.label)])
      .filter(([, w]) => w.length > 1 && s.includes(' ' + w + ' '))
      .sort((a, b) => b[1].length - a[1].length),
    out = [];
  let left = s;
  for (const [n, w] of l) {
    // “Acme” inside “Acme Bank” does not count a second time
    if (!left.includes(' ' + w + ' ')) continue;
    left = left.replaceAll(' ' + w + ' ', ' | ');
    out.push(n);
  }
  return out;
}
const called = i => (node(i) ? G.nameOf(node(i)) : '');
export const line = e => `${called(e.a)} ${e.label} ${called(e.b)}`;
const doubt = e => (e.gone ? ' (no longer listed)' : e.c < 3 ? ` (${G.sureOf(e).toLowerCase()})` : '');
/** The shortest chain of links between two items. least: how sure each of them must be. */
function chain(a, b, least) {
  const near = new Map();
  for (const e of M.c.edges.filter(e => e.c >= least).sort((x, y) => y.c - x.c)) {
    (near.get(e.a) || near.set(e.a, []).get(e.a)).push([e.b, e]);
    (near.get(e.b) || near.set(e.b, []).get(e.b)).push([e.a, e]);
  }
  const from = new Map([[a.id, null]]),
    w = [a.id];
  for (let i = 0; i < w.length && !from.has(b.id); i++)
    for (const [o, e] of near.get(w[i]) || [])
      if (!from.has(o)) {
        from.set(o, [w[i], e]);
        w.push(o);
      }
  if (!from.has(b.id)) return null;
  const out = [];
  for (let i = b.id; from.get(i); i = from.get(i)[0]) out.unshift(from.get(i)[1]);
  return out;
}

/** Every item that goes by the name of this one. */
const ofName = n => [n, ...G.namesakes(n)].slice(0, 12),
  all2 = (a, b) => ofName(a).flatMap(x => ofName(b).map(y => [x, y]));

/* ---- the words of a question that name a condition, such as “Norway” in “Which companies are in Norway?” ---- */
const EMPTY = new Set(
    'a an and the of in on at to from by for with this that these those there here it its they them their he she his her is are was were be been being do does did have has had having can could would will shall may might i me my we us our you your all both any every each some please also as about into which what who whose whom where when how many much number count list show name names give tell find get see display print say total kind kinds type types called named graph case investigation chart picture item items thing things node nodes entry entries exist present altogether overall linked connected connect links link connection connections ties tie one ones'.split(
      ' ',
    ),
  ),
  // these turn the meaning round or compare: a search for words cannot answer them
  TURNS = new Set(
    'not no non never without except excluding neither nor none nobody lack lacks lacking other than after before since until between during more less fewer least most older younger newer oldest youngest earlier later larger largest bigger biggest smaller smallest richest highest lowest above below over under last first latest newest recent recently same different only if why should likely probably important central near around outside'.split(
      ' ',
    ),
  ),
  // verbs that say little by themselves: they count when they are found, and are let go when they are not
  WEAK = new Set(
    'based located registered situated sit lives live living comes come came belongs belong belonging work works worked working related relate associated involved mentioned mention mentions listed held found'.split(
      ' ',
    ),
  );
/* Words that ask for everything else. “Don't” and “isn't” are written out first. */
const NOT = /^(?:not|no|non|never|without|except|excluding|neither|nor|none|nobody|lacks?|lacking|outside)$/;
const inFull = q =>
  q
    .replace(/\b(do|does|did|is|are|was|were|has|have|had|could|would|should)n['’´]?t\b/gi, '$1 not')
    .replace(/\b(?:can['’´]t|cannot)\b/gi, 'can not')
    .replace(/\bwon['’´]t\b/gi, 'will not');
const PLACED = /^(?:based|located|registered|situated|sits?|li(?:ves?|ving)|comes?|came|headquartered)$/;
const stem = w => (w.length > 5 ? w.replace(/(?:ies|ing|ed|es|s|y)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);
/** Words of several texts, each with a space around it, and their stems. */
function textOf(list) {
  const raw = list.filter(x => x != null && x !== '').join(' | '),
    t = ` ${words(raw)} `;
  return { t, raw, stems: new Set(t.split(' ').map(stem)) };
}
/** Whether a word stands in a text, whatever its ending. Short ones must stand alone: “AI” is not in “air”. */
const holds = ({ t, stems }, w) =>
  // whoever is a founder was not found
  w === 'found'
    ? t.includes(' found ')
    : (w.includes(' ') && t.includes(` ${w} `)) || stems.has(stem(w)) || (stem(w).length > 4 && t.includes(' ' + stem(w)));
/* ---- where something is ----
   A country, state or town that is asked for with “in” or “from” is looked for where the item says its place. The name of a source,
   “Norway (Brønnøysund registers)”, is no such thing, nor is a web address ending in “.uk”. */
const WHERE =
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
const USA = countryOf('usa'),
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
  /** How large a place is: 0 a town or something unknown, 1 a US state or a province, 2 a country, 3 a part of the world. */
  sizeOf = x => (CITY.test(x) ? 0 : areaOf(x) ? 1 : countryOf(x) ? 2 : REGIONS.has(x) ? 3 : 0),
  isPlace = w => orsOf(w).every(o => partsOf(o).every(x => CITY.test(x) || sizeOf(x) > 0 || isTown(x)));
/* How registers in other languages write countries at the end of an address: “Erlangen ALLEMAGNE”. */
const ABROAD = new Map(
  `DE:allemagne,tyskland,saksa,nemecko,deutschland BE:belgique,belgien,belgia ES:espagne,spanien,spania IT:italie,italien
  NL:pays bas,niederlande,nederland CH:suisse,schweiz,sveits
  GB:royaume uni,grande bretagne,storbritannia,storbritannien,scotland,wales,northern ireland ZA:suid afrika
  US:etats unis,etats unis d amerique AT:autriche,osterreich PL:pologne,polen,puola SE:suede,schweden,sverige,ruotsi
  NO:norvege,norwegen,norge,norja DK:danemark,danmark,tanska FI:finlande,finnland,suomi IE:irlande,irland,republic of ireland,eire
  CZ:republique tcheque,tchequie,cesko,ceska republika SK:slovenska republika HR:republika hrvatska HU:hongrie,ungarn RO:roumanie GR:grece,ellada,hellas UA:ukraina BG:balgariya TR:turquie CN:chine,kina,pr china,p r china,people s republic of china JP:japon IN:inde BR:bresil
  MA:maroc DZ:algerie TN:tunisie RU:russie,russland,rossiya,rossija LB:liban SG:singapour MX:mexique,mexiko,cdmx KR:coree du sud,republic of korea AE:emirats arabes unis,u a e CY:chypre`
    .split(/\s(?=[A-Z]{2}:)/)
    .map(x => x.trim().split(':'))
    .flatMap(([c, l]) => l.split(',').map(x => [x.trim(), codeName(c)])),
);
/* Parts of the United Kingdom that a question can ask for by themselves. */
const IN_BRITAIN = /^(?:scotland|wales|northern ireland)$/;
/* What the browser calls the countries in these languages. “Island” is Iceland in several, and “Rhode Island” is none. */
const LEARNT = new Map();
function abroad(name) {
  if (!LEARNT.size) {
    LEARNT.set('', '');
    const AZ = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
      codes = AZ.flatMap(a => AZ.map(b => a + b)).filter(c => codeName(c));
    for (const lang of 'it es de fr nl pt pl sv da nb fi cs sk hu ro tr hr sl et lv lt ca el ru uk bg ja zh ko'.split(' '))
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
const placeIn = ([n, key, value]) =>
  key
    ? AT.test(key) && !isWeb(value) && inEnglish(value)
    : /^(?:place|country)$/.test(n.kind)
      ? value
      : /\(([^()]*)\)$/.exec(value)?.[1];
/* ---- the end of an address ----
   “30 Spring Street, Delaware, OH 43015” is in Ohio: what a name means is decided by what stands behind it. So an address is read from its
   end, as it is written: the country, the postcode, the state or province by name or by letters, and then the town. */
/* A Canadian postcode begins with the letter of its province. */
const CANADA = { A: 'NL', B: 'NS', C: 'PE', E: 'NB', G: 'QC', H: 'QC', J: 'QC', K: 'ON', L: 'ON', M: 'ON', N: 'ON', P: 'ON', R: 'MB', S: 'SK', T: 'AB', V: 'BC', Y: 'YT' }, // prettier-ignore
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
  BEFORE_NAME = /(?:^| )(?:fort|port|mount|mt|lake|new|old|north|south|east|west|upper|lower|little|avenue|rue|via|calle)$/;
/** Whether a town lies in a state, a province or a country: as inside() in kinds.js, which knows provinces less well. */
function lies(a, b) {
  const code = provinceOf(words(b).replace(/^victoria$/, 'state of victoria'));
  if (!code) return inside(a, b);
  if (provinceOf(words(a)) === code) return true;
  const [w, s, e, n] = PROVINCES.get(code).box,
    l = [...townsNamed(a), ...townsNamed(a.replace(/’/g, "'"))].filter(c => c[1] === code.slice(0, 2));
  return l.some(c => c[4] >= w && c[4] <= e && c[3] >= s && c[3] <= n) || (l.some(c => c[5] > 1e5) ? false : 'perhaps');
}
/** Whether something is a street and a house, and not “5020 Salzburg”. */
const isRoad = x => STREET.test(x) && !isSomewhere(bareTown(x));
/** “A-5020 Salzburg”, “1012 AB Amsterdam”, “111 22 Stockholm” and “Singapore 048616” without the postcode. */
const bareTown = x =>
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
    return land && inside(town.trim(), land) === true ? land : '';
  };
/** The countries that have a province of this name, as two letters each. */
const countriesWith = name => regionsOf(name).map(x => x.cc);
/** “Pune 411001, Maharashtra” is in India: the one country where a town of this name lies in a province of that name. */
function landByRegion(l) {
  const [town, region] = l.length > 1 ? l.slice(-2).map(bareTown) : [],
    lands = new Set();
  for (const { cc, box } of (town && words(town) !== words(region) && regionsOf(region)) || [])
    for (const c of townsCalled(town))
      if (c[1] === cc && c[4] >= box[0] && c[3] >= box[1] && c[4] <= box[2] && c[3] <= box[3]) lands.add(cc);
  return lands.size === 1 ? codeName([...lands][0]) : '';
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
/**
 * What one address says: { text, st: a US state, prov: a province, land: another country, where only letters say it, either: the name can
 * be that of the town too, may: states and provinces that can be meant beside something else, lands: countries that can be, twin: as what
 * stands there is also the name of a town, area: whether its letters are those of a province of another country, town, zip, left: the parts
 * before }.
 */
function endOf(text) {
  const out = { text, st: '', prov: '', land: '', either: false, may: [], lands: [], twin: false, area: false, town: '', zip: '', left: [] }; // prettier-ignore
  let s = String(text)
      .replace(/(?<![\p{L}\p{N}])\p{Lu}(?:\.\s?\p{Lu})+\.?(?!\p{L})/gu, m => m.replace(/[.\s]/g, '')) // “N.Y.”, “D.C.”
      .replace(/(?<=\p{Ll})[-–](?=(?:A[CLMP]|BA|CE|DF|ES|GO|M[AGST]|P[ABEIR]|R[JNORS]|S[CEP]|TO)(?:[\s,)/–-]|$))/gu, ', ') // “Santos-SP”
      .replace(/\s*[(|/]\s*|\s+[-–]\s+/g, ', ')
      .replace(/[)\]]/g, ' ')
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
    /** What stands in front of two letters: “(”, “/”, “-”, “,” or “ ”. */
    markOf = c =>
      [...String(text).matchAll(new RegExp(`(\\S)\\s*(?<!\\p{L})${c}(?!\\p{L})`, 'gu'))].at(-1)?.[1].replace(/[^(/,–-]/u, ' ') ||
      ',',
    /** The postcode in one part of the address: “50123” in “50123 Firenze”. */
    zipOf = x => /^(?:[A-Z]{1,3}[-–] ?)?(\d{5}-\d{3}|\d{4,6})(?= \p{L})/u.exec(x)?.[1] || '',
    /** Whether the letters are those of a province of another country, and what then is known. */
    province = (c, at, named) => {
      const x = s.slice(0, at).split(', ').at(-1) || '',
        a = areaLand(bareTown(x), c, { zip: zipOf(x) || out.zip, mark: markOf(c), text, named });
      if (!a) return null;
      out.area = true;
      [out.land, out.lands] = [a.land || '', a.lands || []];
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
      const m = /(?:^|, | )([A-Z]{2})$/.exec(s);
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
  m = /(^|, | )([A-Z]{2,4}|Ont|Q[ueé]{1,2}|Qc|Alta|Sask|Nfld)$/.exec(s);
  if (m) {
    const town = bareTown(s.slice(0, m.index).split(', ').at(-1)),
      two = m[2] in STATES ? m[2] : '',
      upper = m[2].toUpperCase().replace('É', 'E'),
      up = OLD[upper] || upper,
      [ca, au] = ['CA-' + up, 'AU-' + up].map(x => (PROVINCES.has(x) ? x : '')),
      abroad = m[2].length === 2 && m[1] === ', ' && !/^(?:YT|NU|NF)$/.test(m[2]) ? codeName(m[2]) : '',
      raw = s.slice(0, m.index).split(', ').at(-1),
      all = [two, ca, au].filter(Boolean),
      at = c => lies(town, c in STATES ? STATES[c] : c === 'AU-VIC' ? 'state of victoria' : PROVINCES.get(c).name) === true,
      // a town of the United States that is called like a state: “Indiana, PA”
      twin = two && (STATE_NAMES.has(words(town)) || words(town) === 'georgia');
    let sure = '';
    // “20121 Milano MI”, “Porto Alegre/RS”
    const area = !land && !/^(?:CA|AU)$/.test(post) && /^[A-Z]{2}$/.test(m[2]) && !(post === 'US' && two && zipState(out.zip) === two) && !all.some(at) && m.index && province(m[2], m.index); // prettier-ignore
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
  if (name && !BEFORE_NAME.test(front) && !/\b(?:county|city)$/.test(front)) {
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
      // also a country
      if (town && inside(town, 'GA') === true && inside(town, 'GE') !== true) is('GA');
      else if (!town || inside(town, 'GE') !== true) out.may = ['GA'];
      else out.land = codeName('GE');
      return keep();
    } else if (named === 'AU-VIC' && !land && post !== 'AU' && !(town && !alone && lies(town, 'state of victoria') === true))
      out.town = name;
    else {
      // “410 George Street, New Brunswick”: the province, or the town in New Jersey
      out.either = alone && !!before.length && elsewhere && !land && !post && named !== 'WA';
      is(named);
      return keep();
    }
  }
  // the postcode alone says it in Canada, and in the United States where the country stands there
  if (!out.st && !out.prov) {
    if (post === 'CA' && CANADA[out.zip[0]]) is('CA-' + CANADA[out.zip[0]]);
    else if (post === 'US' && land === 'US' && zipState(out.zip)) is(zipState(out.zip));
  }
  return done();
}
const SITES = new WeakMap(),
  isArea = x => !!countryOf(x) || STATE_NAMES.has(words(x)) || PROVINCE_NAMES.has(words(x));
/** The addresses that one detail has, each as endOf() gives it. “Oslo, Norway; Houston, TX” are two, and “Offices: Delaware, Ohio” as well. */
function sitesOf(p) {
  if (SITES.has(p)) return SITES.get(p);
  const [, key, value] = p,
    text = String(placeIn(p) || ''),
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
    SITES.set(p, [site]);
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
  // “State: TX”
  if (out.length === 1 && /\b(?:state|province)\b/i.test(key) && /^[A-Z]{2,3}$/.test(String(value).trim())) {
    const c = ['', 'CA-', 'AU-'].map(x => x + String(value).trim()).find(x => x in STATES || PROVINCES.has(x));
    if (c) Object.assign(out[0], { may: [], [c in STATES ? 'st' : 'prov']: c });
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
    if (!one.st && !one.prov && !one.may.length && !one.lands.length)
      one.land ||= (land !== USA && land) || landByPost(one.text) || landByZip(one.text) || landByRegion(one.left);
  }
  SITES.set(p, out);
  return out;
}
/* Countries that stand in front of another one in an address: “Kowloon, Hong Kong, China”. */
const PART_OF = { CN: 'HK MO TW', US: 'PR GU VI AS MP', GB: 'JE GG IM GI BM KY VG FK', DK: 'GL FO', FR: 'GP MQ RE GF YT NC PF', NL: 'AW CW SX BQ', FI: 'AX' }; // prettier-ignore
/** The state or province that a detail says for sure, or ''. */
const areaIn = p => {
  const s = sitesOf(p).at(-1);
  return (s && !s.either && (s.st || s.prov)) || '';
};
/** The countries that a detail gives as the place of an item. */
const landsIn = p => {
    const l = sitesOf(p).map(s => s.land || (!(s.either && s.prov) && (s.st || s.prov) ? landOfArea(s.st || s.prov) : ''));
    return l.some(Boolean) ? l.filter(Boolean) : sitesOf(p).some(s => s.area) ? [] : [landSaid(p)].filter(Boolean);
  },
  /** The one that stands last, or ''. */
  landIn = p => landsIn(p).at(-1) || '';
/** Whether a link to a place is over. */
const over = e => {
  const until = e.facts?.Until;
  return (
    !!e.gone || /\bformer/i.test(e.label) || (!!until && !(firstDay(until)?.from.iso > new Date().toISOString().slice(0, 10)))
  );
};
/**
 * What is written about an item, in parts:
 * own: its own words, with those of the places it is linked to · far: those of its other links · web: addresses · by: names of sources
 * and for places, where only values count and not the names of details: said: its name and description · named: everything
 * from: what it says about its place, and the same without birth and nationality (home) and for birth alone (birth), each as
 * { places: [item, name of the detail, value, that name or the words of the link] of each, at: these in words, lands: the countries,
 * sited: whether it gives more than a country }
 */
function about(n, edges) {
  const facts = Object.entries(n.facts).map(([k, v]) => [k.replace(/ \(.*\)$/, ''), v]), // “Born (Norway (registers))”: the source
    plain = facts.filter(([, v]) => !isWeb(v)),
    thing = !ONLY_NAME.test(n.kind),
    own = [n.label, n.note, ...plain.flat()],
    named = [n.label, n.note, ...plain.map(x => x[1])],
    said = thing ? [n.label, n.note, n.facts.Described] : [],
    far = [],
    by = new Set(G.sources(n)),
    places = [...(thing ? [[n, '', n.label, '']] : []), ...facts.map(x => [n, ...x, x[0]])];
  for (const e of edges) {
    if (e.c < 2) continue;
    const o = node(e.a === n.id ? e.b : e.a),
      l = Object.entries(e.facts || {}).filter(([, v]) => !isWeb(v)),
      near = [e.label, o?.label, e.note, ...l.flat()];
    G.sources(e).forEach(x => by.add(x));
    if (!['place', 'country'].includes(o?.kind)) {
      far.push(...near);
      continue;
    }
    own.push(...near);
    named.push(o.label, e.note, ...l.map(x => x[1]));
    if (over(e)) continue;
    places.push([o, '', o.label, e.label], ...Object.entries(o.facts).map(([k, v]) => [o, k, v, e.label]));
  }
  /** What those of the places say for which f(words of the detail or link) is true. */
  const part = f => {
    const l = places.filter(x => f(x[3]));
    return {
      places: l,
      at: textOf(l.map(placeIn)),
      lands: new Set(l.flatMap(landsIn)),
      sited: l.some(([o, k]) => (k ? NEAR.test(k) : o.kind === 'place' && o !== n)),
    };
  };
  return {
    own: textOf(own),
    far: textOf(far),
    web: textOf([n.url, ...facts.map(x => x[1]).filter(isWeb)]),
    by,
    said: textOf(said),
    named: textOf(named),
    from: part(() => true),
    home: part(x => !BIRTH.test(x) && !/^(?:nation|citizen)/i.test(x)),
    birth: { ...part(x => BIRTH.test(x)), said: textOf([]) },
  };
}
/** Gives a function that reads each item once: f(item) -> about(). */
function reader() {
  const ends = new Map(),
    read = new Map();
  for (const e of M.c.edges) for (const i of [e.a, e.b]) (ends.get(i) || ends.set(i, []).get(i)).push(e);
  return n => read.get(n) || read.set(n, about(n, ends.get(n.id) || [])).get(n);
}
/* Countries are written by name or by two letters, and the letters of a US state can be the same: DE is Germany and Delaware.
   How sure it is that an item is in a place: */
const THERE = 2, // it says so, or the question only asks who mentions it
  MAY = 1, // its letters can mean something else
  VAGUE = 0.9, // its town has the name of several, and this can be the one
  PASSING = 0.5, // the name stands there, but not as the place of the item: “CEO of Example Norway” may live anywhere
  ELSEWHERE = 0.2; // the same, and the item gives another country as its place
/** What stands before the last part: “Oslo” in “Storgata 1, Oslo, NO”. */
const partBefore = s => /([^,;/(]*)[,;/]\s*[^,;/]*$/.exec(s)?.[1].trim() || '';
/** The same for the two letters of a country in one detail. */
function codeIn(code, p) {
  const [n, key, value] = p,
    s = String(value).trim(),
    twin = code in STATES;
  if (/number$/i.test(key)) return new RegExp(`^${code}(?:-[A-Z]{2})? \\S`).test(s) ? THERE : 0; // "NO 923609016"
  const isIt = key ? WHERE.test(key) : /^(?:place|country)$/.test(n.kind);
  if (isIt && new RegExp(`^${code}(?:-[A-Z\\d]{1,3})?$`).test(s)) return twin && LAW.test(key) ? MAY : THERE; // "Registered in: NO" and "US-DE"
  if (isIt && key && /^[A-Z]{2}(?:[,;/ ]+[A-Z]{2})+$/.test(s)) return s.split(/[,;/ ]+/).includes(code) ? THERE : 0;
  const sites = sitesOf(p),
    end = /(?:^|[,;/(])\s*([^,;/()]*?)\s*\)?$/.exec(s)?.[1] || ''; // the last part: "Oslo, NO" and "Acme (Oslo, NO)"
  return Math.max(
    0,
    ...sites.map(x => {
      const at = x.st || x.prov;
      // a state or province says the country: "Atlanta, GA", "Toronto, ON"
      if (at) return codeOf(landOfArea(at)) !== code ? 0 : x.either && x.prov ? MAY : THERE;
      if (x.land) return codeOf(x.land) === code ? THERE : 0;
      // “Bagheria, PA” is in Italy or in Pennsylvania
      if (x.lands.includes(codeName(code))) return MAY;
      // “Georgia” alone is the country when somebody asks for the United States
      if (x.may.some(c => codeOf(landOfArea(c)) === code) && !/ georgia $/.test(` ${words(x.text)} `)) return MAY;
      if (x.area || (key && !WHERE.test(key)) || x !== sites.at(-1) || end !== code || end === s) return 0;
      return twin || x.may.length ? MAY : THERE;
    }),
  );
}
const LANDS = new Map();
/** Looks for the name of a country in a text: f(text) -> true. Longer names that hold it, such as “New Mexico”, do not count. */
function landFinder(land) {
  if (!LANDS.has(land)) {
    const names = landNames(land),
      longer = longerNames(land),
      spoken = SPOKEN[codeOf(land)];
    LANDS.set(land, x => {
      // “Jersey City” is not in Jersey, and “Panama City” may be in Panama
      const cities = x.t.includes(' city ') ? names.map(l => `${l} city`).filter(l => townsNamed(l).length) : [],
        text = [...longer, ...cities.filter(l => !townsNamed(l).some(c => c[1] === codeOf(land)))].reduce(
          (t, l) => t.replaceAll(` ${l} `, ' | '),
          x.t,
        );
      return names.some(l => text.includes(` ${l} `)) || !!spoken?.test(x.raw);
    });
  }
  return LANDS.get(land);
}
/** Whether one address is in a country by its name there. “Lebanon, Ohio” and “Malta House, London” are not in the countries. */
function namesLand(s, land, has) {
  const at = s.st || s.prov,
    road = new RegExp(` (?:${landNames(land).join('|')}) ${ROAD}(?= )`, 'g'),
    says = x => {
      const t = textOf([x]);
      return has({ ...t, t: t.t.replace(road, ' |') });
    };
  // Georgia is a US state as well, and the question does not say which one it means
  if (at && !(s.either && s.prov)) return landOfArea(at) === land || (at === 'GA' && codeOf(land) === 'GE');
  if (!says(s.text)) return s.land === land;
  const parts = s.text.split(/\s*[,(|/]\s*/).filter(Boolean),
    last = bareTown(parts.at(-1));
  if (says(parts.at(-1)) || s.land === land) return true;
  if (s.land)
    return (
      !!PART_OF[codeOf(s.land)]?.split(' ').includes(codeOf(land)) ||
      parts.some((x, i) => i && countryOf(x) === land && inside(bareTown(parts[i - 1]), land) === true)
    );
  return !isSomewhere(last) || inside(last, land) === true;
}
/** Whether an item is in a country. asked: the question asks for its place, not only for who mentions the country. */
function inLand(t, land, asked) {
  const code = codeOf(land),
    has = landFinder(land),
    letters = code ? Math.max(0, ...t.places.map(p => codeIn(code, p))) : 0,
    there = t.places.some(p => sitesOf(p).some(s => namesLand(s, land, has))) || (has(t.said) && !t.lands.size),
    passing = !has(t.named) ? 0 : !asked ? THERE : t.lands.size ? ELSEWHERE : PASSING;
  if (letters === THERE || t.lands.has(land)) return THERE;
  if (code === 'GE' && (there || passing === THERE)) return MAY;
  if (code !== 'GE' && letters === MAY && !there) return code !== 'US' && inLand(t, USA, true) === THERE ? 0 : MAY;
  return there ? THERE : passing;
}
/* “12 Washington Street, Oslo” is in Oslo. */
const ROAD =
    '(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|square|sq|parkway|pkwy|highway|hwy|terrace|quay|bridge|court|way)',
  STREET = new RegExp(`\\d|\\b${ROAD}\\b`, 'i'),
  /** Whether one of these names stands in the words of a text. longer: names that hold one of them and are another place. */
  standsIn = (text, names, longer = []) => {
    const t = longer.reduce((s, l) => s.replaceAll(` ${l} `, ' | '), text);
    return names.some(x => t.replace(new RegExp(` ${x} ${ROAD}(?= )`, 'g'), ' |').includes(` ${x} `));
  },
  DC = ['district of columbia', 'washington dc', 'washington d c'],
  /** Whether a detail says just “Washington”, or a street in it: that can be the capital or the state. */
  isCapital = ([, key, value]) => {
    const l = String(value)
        .split(/[,;/()|]/)
        .map(x => x.trim())
        .filter(x => x && !/^(?:USA?|U\.S\.(?:A\.)?|United States(?: of America)?)$/i.test(x)),
      i = l.findIndex(x => words(x) === 'washington');
    return i >= 0 && !/\b(?:state|law|registered|incorporated|jurisdiction)\b/i.test(key) && (!i || STREET.test(l[i - 1]));
  };
/* Here a place is not the one where somebody sits: “Incorporated in: Delaware”. */
const BY_LAW = /\b(?:law|registered|incorporat\w*|jurisdiction|nation\w*|citizen\w*)\b/i,
  BOTH = /\b(?:and|or)\b|[&+]/;
/**
 * The same for a US state or a province of Canada or Australia. Its letters can mean something else, and its name can be that of a town:
 * “Delaware, OH” is not in Delaware. only(what): called with the doubt when it only may be there.
 */
function inState(t, code, asked, only = () => {}) {
  const land = landOfArea(code),
    us = code in STATES,
    names = code === 'DC' ? DC : us ? [words(STATES[code])] : PROVINCES.get(code).names,
    // “Delaware County” is in Ohio, and New York County in New York
    longer = [
      ...STATE_NAMES.keys(),
      ...PROVINCE_NAMES.keys(),
      ...(code === 'DC' ? [] : DC),
      ...(code === 'NY' ? [] : names.map(x => `${x} county`)),
      // Kansas City is in Missouri too, and Michigan City in Indiana
      ...names.map(x => `${x} city`).filter(x => townsNamed(x).some(c => (us ? c[2] !== code : c[1] !== code.slice(0, 2)))),
    ].filter(x => !names.includes(x) && names.some(n => ` ${x} `.includes(` ${n} `))),
    has = x => standsIn(x.t, names, longer),
    sits = t.places.filter(p => placeIn(p) && !BY_LAW.test(p[1]));
  let doubt = '',
    there = false,
    other = false; // an address says another state or country
  for (const p of t.places)
    for (const s of placeIn(p) ? sitesOf(p) : []) {
      const at = s.st || s.prov,
        named = has(textOf([s.text]));
      // no more than “Washington”: the state or the capital
      if (at === code) s.either ? (doubt = 'twin') : code === 'WA' && isCapital(p) ? (doubt ||= 'capital') : (there = true);
      else if (s.may.includes(code)) doubt ||= s.twin ? (code === 'WA' ? 'capital' : 'twin') : us ? 'letters' : 'province';
      else if (at || s.land) {
        other = true;
        // “Ohio and Indiana”
        there ||= named && s.text.split(', ').some(x => BOTH.test(x) && has(textOf([x])));
      } else if (named) {
        const last = s.text.split(/\s*[,(|/]\s*/).at(-1);
        // “Delaware Tower, Buffalo”
        there ||=
          has(textOf([last])) || !isSomewhere(bareTown(last)) || lies(bareTown(last), us ? STATES[code] : names[0]) === true;
      }
    }
  if (there) return THERE;
  // other details can say it: “Country: Canada”, “State: OH”
  const areas = sits.map(areaIn).filter(x => x && !(doubt === 'capital' && x === 'WA')),
    lands = new Set(sits.flatMap(landsIn));
  if (doubt) {
    if (t.lands.has(land) && doubt !== 'capital' && !(doubt === 'twin' && us)) return THERE;
    if (!areas.length && (!lands.size || lands.has(land)) && !(doubt === 'letters' && inLand(t, codeName(code), true) === THERE))
      return (only(doubt === 'letters' ? '' : doubt), MAY);
    other = true;
  }
  if (
    code === 'DC' &&
    !areas.some(x => x !== 'WA') &&
    t.places.some(p => placeIn(p) && isCapital(p) && /^(?:WA)?$/.test(areaIn(p)) && landsIn(p).every(l => l === USA))
  )
    return inState(t, 'WA', true) === THERE ? 0 : MAY;
  if (!other && has(t.said) && !t.sited && (!t.lands.size || t.lands.has(land))) return THERE;
  return !has(t.named) ? 0 : !asked ? THERE : other || (t.lands.size && !t.lands.has(land)) ? ELSEWHERE : PASSING;
}
/* Words of English that are also a town in some other language: “the rest of England” does not ask for Rasht. */
const ENGLISH = new Set('rest'.split(' '));
/** Whether a word can be meant as the name that a large town has in another language. In “from Kyle” it is a person, and not Kiel. */
function isOther(x, prep) {
  const l = alsoCalled(x);
  if (!l.length || TURNS.has(x) || KIND.has(x) || EMPTY.has(x) || ENGLISH.has(x)) return false;
  if (l.some(e => e.own.has(x)) || !isGiven(capital(x))) return true;
  return prep !== 'from' && !M.c.nodes.some(n => !/^(?:place|country)$/.test(n.kind) && ` ${words(n.label)} `.includes(` ${x} `));
}
/** The town whose name ends with “city” and begins at this word, as { n: how many words, x: its name }, or null. Without the word it is
 * something else: “Jersey City” is not in Jersey, and not all of Mexico is “Mexico City”. “Quebec City” is called Quebec. */
function cityAt(l, i) {
  // “the city of Luxembourg”
  for (const n of l[i] === 'city' && l[i + 1] === 'of' ? [4, 3, 2, 1] : []) {
    const x = l.slice(i + 2, i + 2 + n).join(' ');
    if (i + 2 + n <= l.length && isLand(x) && townsNamed(x).length) return { n: n + 2, x: `city of ${x}` };
    // “the city of Guatemala” is called Guatemala City in the list
    if (i + 2 + n <= l.length && countryOf(x) && townsNamed(`${x} city`).length) return { n: n + 2, x: `${x} city` };
  }
  for (const n of [4, 3, 2, 1]) {
    if (l[i + n] !== 'city' || (EMPTY.has(l[i]) && !/^(?:san|new)$/.test(l[i]))) continue;
    const x = l.slice(i, i + n).join(' ');
    if (townsNamed(`${x} city`).length) return { n: n + 1, x: `${x} city` };
    if (isLand(x) && townsNamed(x).length) return { n: n + 1, x: `city of ${x}` };
    // “Nevada City”: too small for the list, but nobody calls the state so
    if (areaOf(x)) return { n: n + 1, x: `${x} city` };
  }
  return null;
}
/** Whether people say “City” behind the name of a town to tell it from what lies around it: “New York City”, “Quebec City”. */
const calledCity = x => {
  const land = provinceOf(x) ? landOfArea(provinceOf(x)) : countryOf(x);
  return x === 'new york' || (!stateOf(x) && townsNamed(x).some(c => (land ? codeOf(land) === c[1] : isProvince(x))));
};
const isLand = x => sizeOf(x) > 0 || isProvince(x),
  BOROUGH = /^(?:manhattan|brooklyn|queens|(?:the )?bronx|staten island)$/,
  /* Parts of New York that stand in an address where the town does, in Queens above all. */
  QUARTERS =
    /^(?:harlem|tribeca|soho|midtown|williamsburg|bushwick|greenpoint|park slope|coney island|bay ridge|riverdale|long island city|astoria|flushing|jamaica|forest hills|ridgewood|woodside|elmhurst|corona|bayside|maspeth|middle village|rego park|jackson heights|kew gardens(?: hills)?|(?:south )?ozone park|howard beach|sunnyside|(?:south )?richmond hill|whitestone|college point|(?:far )?rockaway(?: park| beach)?|arverne|st albans|hollis|queens village|fresh meadows|glen oaks|little neck|cambria heights|springfield gardens|rosedale|laurelton|east elmhurst|woodhaven)$/,
  /** Whether a postcode is one of New York City. Two of them belong to it in part only. */
  cityZip = zip => (/^1(?:0[0-4]|1[1-46])|^1100[45]/.test(zip) ? THERE : /^110(?:01|40)/.test(zip) ? MAY : 0),
  /* What the capitals have as their postcodes that are called like the country. */
  CAPITAL_ZIP = { luxembourg: /^[12]\d{3}$/, mexico: /^(?:0\d|1[0-6])\d{3}$/, guatemala: /^01\d{3}$/, singapore: /^\d{5,6}$/ };
/**
 * How sure it is that one detail says a town that is called like the country or state around it: “New York, NY” and “5 Broadway, New York”
 * do, “Rochester, New York” does not. name: with “city” behind it where that belongs to it, as in “mexico city”. only: as in inState().
 * t: all that is known about the place of the item, where the other details count as well.
 */
function townIn(p, name, only = () => {}, t = null) {
  const s = String(placeIn(p) || ''),
    all = ` ${words(s)} `,
    land = name.replace(/ city$/, ''),
    country = countryOf(land),
    /* Mexico has a town of that name, and Lebanon has none: there is no other “city of Lebanon” than those in the US */
    home = x => townsNamed(x).some(c => c[1] === codeOf(country)),
    own = land !== name && !(country && home(name)),
    sites = s ? sitesOf(p) : [];
  if (
    [
      `${land} city`,
      `city of ${land}`,
      `ciudad de ${land}`,
      `ville de ${land}`,
      `stadt ${land}`,
      `${land} stadt`,
      `${land} ville`,
    ].some(x => all.includes(` ${x} `)) ||
    (land === 'mexico' && / (?:cdmx|mexico d ?f) /.test(all)) ||
    (land === 'new york' && / nyc /.test(all))
  )
    return THERE;
  if (own || (p[1] && /\b(?:state|country|region|province)\b|^law|nation|citizen|jurisdiction|flag/i.test(p[1]))) return 0;
  const l = sites.map(x => (land === 'new york' ? cityOfNewYork(x) : sited(x)));
  return Math.max(0, ...l);
  function cityOfNewYork(x) {
    const parts = x.text.split(/\s*[,;/()|]\s*/).map(y => words(bareTown(y))),
      twice = parts.filter(y => /^new york(?: ny| new york)?$/.test(y)).length > 1;
    if (x.st !== 'NY') {
      // “Brooklyn” is also in other states, and “The Bronx” is not
      if (x.st || x.prov || x.land) return 0;
      // “City: Flushing” and “State: NY” are two details of one address
      const more = TOWN_KEY.test(p[1]) && t ? t.places.filter(q => q !== p && !BY_LAW.test(q[1])).map(areaIn).filter(Boolean) : []; // prettier-ignore
      if (more.length) return more.includes('NY') && (BOROUGH.test(x.town) || QUARTERS.test(x.town)) ? THERE : 0;
      if (!BOROUGH.test(x.town)) return 0;
      if (/bronx|staten/.test(x.town)) return THERE;
      return (only('town'), MAY);
    }
    if (x.zip) {
      const level = cityZip(x.zip);
      return level || (twice ? MAY : 0);
    }
    if (BOROUGH.test(x.town) || QUARTERS.test(x.town) || x.town === 'new york' || twice || !x.left.length) return THERE;
    const before = x.left.at(-1);
    if (STREET.test(before)) return THERE;
    // “Malta, New York” is a small town, and nobody knows that of every other name
    return isSomewhere(before) || isLand(words(before)) || /\bNY\b/.test(x.text) ? 0 : (only('land'), MAY);
  }
  function sited(x) {
    const text =
        x.prov || x.st
          ? x.text.replace(/(?<=\p{L}{3}) (?=[A-Z]{2,3}(?: [A-Z\d]{3} ?[A-Z\d]{3}| \d{4,5})?(?:,|$))/gu, ', ')
          : x.text, // “Québec QC G1R 4S9”
      all = text.split(/\s*[,;/()|]\s*|\s+[-–]\s+/).filter(y => words(y)),
      cells = all.filter(y => bareTown(y)), // without “L-1855” alone
      alone = all.filter(y => !bareTown(y)).join(' '),
      parts = cells.map(y => words(bareTown(y))),
      quarter = cells.some(y => /\d/.test(y) && new RegExp(`\\b${land} \\S`).test(words(bareTown(y))) && /\p{L}-\p{L}/u.test(y)),
      i = parts.indexOf(land),
      state = x.st || x.prov,
      at = state ? landOfArea(state) : x.land || (sites.length < 2 ? landIn(p) : '');
    // “City: Luxembourg”
    if (i >= 0 && TOWN_KEY.test(p[1]) && (!country || (home(land) && (!at || at === country)))) return THERE;
    if (i < 0) return quarter && country && (!at || at === country) ? (only('land'), MAY) : 0;
    // “Mexico, Missouri” is another town
    if (country ? at && at !== country : state && state !== areaOf(land))
      return (country ? !home(land) && !home(`${land} city`) : x.town === land && !/^(?:washington|quebec)$/.test(land))
        ? THERE
        : 0;
    // twice, or with letters behind it: “New York, New York”, “New York, NY”
    if (parts.indexOf(land, i + 1) > 0) return THERE;
    const before = i && bareTown(cells[i - 1]),
      digits = y => / (\d{4,6}) /.exec(` ${y.replace(/[^\d\s]/g, ' ')} `)?.[1],
      zip = digits(cells[i]) || digits(alone),
      known = before && (isSomewhere(before) || isProvince(before) || (!state && isTownLine(cells[i - 1])));
    if (known) return 0;
    if (land === 'quebec' && x.zip) return /^G[1-3]/.test(x.zip) ? THERE : 0;
    // “L-1855 Luxembourg”, “5020 Salzburg”: a country or region has no postcode
    if (country && zip) return !CAPITAL_ZIP[land] || CAPITAL_ZIP[land].test(zip) ? THERE : 0;
    if (!state && /\d/.test(cells[i])) return THERE;
    if (!before) return country || (parts.length > 1 && !areaOf(land)) ? (only('land'), MAY) : THERE;
    if (STREET.test(cells[i - 1])) return THERE;
    // “Monterrey, NL, Mexico”
    return /^(?:[A-Z]{2,4}|\p{L}{2,5}\.)$/u.test(before) && i > 1 && isSomewhere(bareTown(cells[i - 2]))
      ? 0
      : (only('land'), MAY);
  }
}
/* Names that are also those of smaller towns, and that everybody today takes for the large one in some language. */
const TODAY = new Set('brunswick,calcutta,colonia,durango,florencia,hanover,hull,marsella,medina,odessa,pekin,singapur,st petersburg,tolosa,westminster'.split(',')); // prettier-ignore
/** Whether a large town can be meant with a name that it has in some language, and a smaller one just so: not Changchun with “Cancún”. */
const isKnownAs = (name, people, others) => TODAY.has(words(name)) || people >= others * 10;
/**
 * How sure it is that one detail says a town by the name that it has in another language: “80134 Napoli” is in Naples. lands: the countries
 * and states that the question names with it. Streets are often called after a large town, so the name has to stand where the town does.
 * “38200 Vienne” is a town in France, and not Vienna: what has the name of another town too is not sure.
 */
function calledIn(p, name, lands = [], only = () => {}) {
  const codes = lands.map(x => (areaOf(x) ? codeOf(landOfArea(areaOf(x))) : codeOf(countryOf(x)))).filter(Boolean),
    towns = alsoCalled(name).filter(e => codes.every(c => c === e.cc));
  let level = 0;
  for (const e of towns)
    for (const x of sitesOf(p)) {
      const at = x.st || x.prov ? landOfArea(x.st || x.prov) : x.land || landIn(p);
      if (at ? codeOf(at) !== e.cc : x.lands.length && !x.lands.includes(codeName(e.cc))) continue;
      const cells = x.left.length ? x.left : [x.town],
        kept = (x.words ||= []); // what is worked out once is kept for the next question
      // “Londres 5, Ciudad de México” is a street. “Milano, Via Dante 5” is turned round, and “Roma, Lazio” names the region
      cells.forEach((y, i) => {
        const rest = cells.slice(i + 1),
          [full, whole] = (kept[i] ||= [words(bareTown(y)), words(y)]),
          plain = e.names.has(full) ? full : full.replace(/ \p{L}$/u, ''), // “København V”
          [, own = plain] = /^(.{4,}) \d{1,2}$/.exec(whole) || [], // “Praha 1”
          said = e.names.has(plain) ? plain : !rest.length && e.names.has(own) ? own : '';
        if (
          said &&
          (said.length > 6 || alsoCalled(said).includes(e)) &&
          rest.every(
            z =>
              isProvince(z) ||
              countryOf(z) ||
              abroad(words(z)) ||
              /^[A-Z]{2}$/.test(z) ||
              (/^\p{L}/u.test(z) && !bareTown(z)) || // “Dublin 2, D02 X285”
              (!/ \d{1,3}$/.test(y) && /\d$/.test(z) && !isSomewhere(bareTown(z))),
          )
        )
          level = Math.max(level, at ? THERE : sureOf(e, said, x, y));
      });
    }
  // “Valence?” asks for the town in France rather than for Valencia
  if (level === THERE && !codes.length && !TODAY.has(name) && !towns.some(e => e.own.has(name)) && townsNamed(name).some(c => !towns.some(e => e.cc === c[1]))) level = MAY; // prettier-ignore
  if (level === MAY) only('twin');
  return level;
  /** The same where nothing says the country. */
  function sureOf(e, said, x, cell) {
    const { l, odd } = townsMeant(said, x.text, cell, x.zip),
      people = of => Math.max(0, ...of.map(c => c[5])),
      mine = l.filter(c => c[1] === e.cc),
      others = l.filter(c => !towns.some(t => t.cc === c[1]));
    if (!mine.length && e.towns().length) return 0;
    // “avenue de Toulouse, 31330 Grenade” is in France, and that Grenade too small for the list
    if (odd && !e.own.has(said)) return MAY;
    if (!others.length) return THERE;
    if (e.own.has(said)) return people(mine) >= people(others) * 10 ? THERE : MAY;
    return isKnownAs(said, people(mine), people(others)) ? MAY : 0;
  }
}
/* “Via Roma 12, Milano” is not in Rome, and “Münchener Platz” not in Munich: in many languages the kind of street stands in front, in others
   behind it. */
const noStreets = (s, name) => {
  if (!s.includes(` ${name} `)) return s;
  return s
    .replace(
      new RegExp(
        ` (?:(?:via|viale|corso|piazza|piazzale|rue|quai|calle|rua|ulica)(?: (?:de|di|du|da|do|des|del|della|dela|la|las|los|l|d))*|(?:avenue|boulevard|place|route|chemin|allee|cours|impasse|avenida|plaza|paseo|carretera|praca|travessa|largo)(?: (?:de|du|des|del|da|do|d|la|las|los|l))+) ${name}(?= )`,
        'g',
      ),
      ' |',
    )
    .replace(
      new RegExp(
        ` ${name} (?:circuit|close|crescent|place|gardens|row|mews|walk|strasse|str|platz|allee|weg|straat|laan|plein|kade|gatan|gata|gade|vej|veien|utca|caddesi|sokak|katu)(?= )`,
        'g',
      ),
      ' |',
    );
};
const LONGER = new Map();
/** Names of other towns that hold this one, such as “new york” for York, as [name, its countries]. Not “north york”, which is a part of it. */
function longerTowns(name) {
  if (!LONGER.has(name)) {
    const own = townsNamed(name),
      far = c => own.every(o => Math.abs(o[3] - c[3]) > 0.7 || Math.abs(o[4] - c[4]) > 0.7);
    LONGER.set(
      name,
      'new old north south east west fort port mount saint st san santa el la las los'
        .split(' ')
        .map(x => [`${x} ${name}`, townsCalled(`${x} ${name}`)]) // “New York City” as well
        .filter(([, l]) => l.length && l.every(far))
        .map(([x, l]) => [x, l.map(c => c[1])]),
    );
  }
  return LONGER.get(name);
}
/** The same as names alone. at: the country that an address says. */
const longerCalled = (name, at) =>
  longerTowns(name)
    .filter(([x, l]) => (at ? l.includes(codeOf(at)) : !/^(?:north|south|east|west) /.test(x)))
    .map(x => x[0]);
/** Whether one detail has the name of a town, and not that of a street or of a town with a longer name. */
function hasTown(p, name) {
  const text = String(placeIn(p) || '').replace(/(?<=\p{L})-(?=(?:ro|gil|daero)\b)/gu, ''), // “142 Teheran-ro” is in Seoul
    at = landIn(p);
  return standsIn(noStreets(` ${words(text)} `, name), [name], longerCalled(name, at));
}
/** The part of New York City by the postcode: “11354” is in Queens. */
const boroughOf = zip =>
  /^10[0-2]/.test(zip) ? 'manhattan' : /^103/.test(zip) ? 'staten island' : /^104/.test(zip) ? 'bronx' : /^112/.test(zip) ? 'brooklyn' : /^(?:11[1346]|1100[45])/.test(zip) ? 'queens' : ''; // prettier-ignore
/** How sure it is that one detail is in a part of New York City, also when it only says the quarter or the postcode. */
function boroughIn(p, name, only = () => {}) {
  const part = name.replace(/^the /, ''),
    quarter = x =>
      /^(?:harlem|tribeca|soho|midtown)$/.test(x)
        ? 'manhattan'
        : /^(?:williamsburg|bushwick|greenpoint|park slope|coney island|bay ridge)$/.test(x)
          ? 'brooklyn'
          : x === 'riverdale'
            ? 'bronx'
            : QUARTERS.test(x)
              ? 'queens'
              : x.replace(/^the /, '');
  return Math.max(
    0,
    ...sitesOf(p).map(x => {
      if (x.st !== 'NY' || !placeIn(p)) return 0;
      if (x.zip) return boroughOf(x.zip) === part ? THERE : 0;
      if (quarter(x.town) === part) return THERE;
      // the post says “New York, NY” for Manhattan
      return part === 'manhattan' && x.town === 'new york' ? (only('part'), MAY) : 0;
    }),
  );
}
/** The same for a town or a part of the world, by its name as the question has it. */
function inTown(t, name, city, only, lands) {
  const has = x => standsIn(noStreets(x.t, name), [name]);
  if (REGIONS.has(name)) return has(t.named) ? PASSING : 0;
  if (city || sizeOf(name.replace(/ city$/, '')) > 0) {
    const here = Math.max(0, ...t.places.map(p => townIn(p, name, only, t)));
    // “Dorval, Quebec” does not mention Quebec City
    return here || (standsIn(t.named.t, [`${name.replace(/ city$/, '')} city`]) ? (t.sited ? PASSING : THERE) : 0);
  }
  // Victoria is a town in Canada and a state in Australia
  if (name === 'victoria' && inState(t, 'AU-VIC', true) === THERE) return THERE;
  if ((has(t.at) && t.places.some(p => hasTown(p, name))) || (has(t.said) && !t.sited)) return THERE;
  const part = BOROUGH.test(name) ? Math.max(0, ...t.places.map(p => boroughIn(p, name, only))) : 0,
    level = part || Math.max(0, ...t.places.map(p => calledIn(p, name, lands, only)));
  // who lives in New York has nothing to do with York
  return level || (standsIn(noStreets(t.named.t, name), [name], longerCalled(name)) ? PASSING : 0);
}
/** The part of an address that says the town: [the town, the part, the postcode], or null. “1052 Budapest, Váci utca 19” begins with it. */
function townPart(x) {
  const all = x.left.length ? x.left : [x.town],
    zip = x.zip || all.find((y, i) => i && !bareTown(y)) || '', // “Rīga, LV-1050”
    // “64000 Monterrey, N.L.” ends with the letters of a province
    region = (y, i) =>
      i > 0 &&
      (/^(?:\p{Lu}\p{L}{1,4}\.|(?:\p{Lu}\.){2,3})$/u.test(y) ||
        (/^\p{Lu}\p{Ll}{1,2}$/u.test(y) && !isSomewhere(y) && !alsoCalled(words(y)).length && isSomewhere(bareTown(all[i - 1])))),
    cells = all.filter((y, i) => bareTown(y) && !region(y, i)),
    is = y => {
      const town = bareTown(y || '').replace(/ (?:\d{1,2}|\p{Lu})$/u, ''); // “Praha 1”, “København V”
      return town && !(STREET.test(y) && !isSomewhere(town) && !alsoCalled(words(town)).length) ? [town, y, zip] : null;
    },
    last = is(cells.at(-1));
  // “Hallein, Salzburg” and “Toulouse, Occitanie” end with the region
  // and “50000 Toluca, Edo. Méx.”, “06108 Halle (Saale)” with something that nobody knows
  if (
    last &&
    cells.length > 1 &&
    !townsNamed(last[0]).length &&
    (isProvince(last[0]) || (!/\d/.test(last[1]) && !isSomewhere(last[0])))
  ) {
    const before = is(cells.at(-2));
    if (before && (isProvince(last[0]) || isSomewhere(before[0]))) return before;
  }
  return last || cells.filter(isTownLine).map(is).find(Boolean) || null;
}
/** The towns that an address can mean: { town, own: the countries with a province of that name, l, form, odd: as townsMeant() says them }, or null. */
function meansTown(x) {
  const [town, cell, zip] = townPart(x) || [];
  return town && !sizeOf(words(town)) ? { town, own: countriesWith(town), ...townsMeant(town, x.text, cell, zip) } : null;
}
/** An item in “10117 Berlin” may be in Germany, and one in “Chicago” in Illinois, also when nobody has written that down. */
function byTown(t, land, code, only) {
  const cc = codeOf(land),
    // “City: Hamilton” and “Province: ON” belong together
    regions = code
      ? t.places
          .flatMap(sitesOf)
          .filter(x => x.st || x.prov)
          .map(x => x.st || x.prov)
      : [];
  let level = 0;
  for (const p of t.places)
    for (const x of sitesOf(p)) {
      if (x.st || x.prov || x.either || x.may.length || x.lands.length) continue;
      const at = x.land || landIn(p),
        means = (!at || (code && at === land)) && (x.means === undefined ? (x.means = meansTown(x)) : x.means);
      if (!means || (/^(?:city|town|municipality)\b/i.test(p[1]) && regions.length && !regions.includes(code))) continue;
      const { town, own, l, form, odd } = means,
        here = l.filter(
          c => c[1] === cc && (!code || (code in STATES ? c[2] === code : lies(town, PROVINCES.get(code).name) === true)),
        ),
        people = Math.max(0, ...here.map(c => c[5])),
        others = l.filter(c => c[1] !== cc || (code && !here.includes(c))),
        most = Math.max(0, ...others.map(c => c[5]));
      // “Punjab” is a province of two countries, and “Genève” a town that is a canton as well
      if (!here.length || (own.length && !own.some(c => c.includes(cc)) && !here.some(c => c[6]))) continue;
      const very = [here, others].map(l => l.some(c => c[6]));
      if (odd && !very[0]) continue;
      if (people >= most * 10 && (people >= 5e4 || form) && (very[0] || !very[1])) level = MAY;
      // Petrópolis is called just so, and St Petersburg only in some language
      else if (very[0] === very[1] ? people * 10 >= most : very[0] || isKnownAs(town, people, most))
        level = Math.max(level, VAGUE);
    }
  if (level) only(level === MAY ? undefined : 'twin');
  return level;
}
/** The same for any place of one name. */
function inPlace(t, x, asked, only, lands) {
  const code = !CITY.test(x) && areaOf(x),
    land = code ? landOfArea(code) : countryOf(x),
    level = placeSaid(t, x, code, asked, only, lands);
  return level || !asked || !land || CITY.test(x) || (!code && t.lands.size) ? level : byTown(t, land, code, only);
}
function placeSaid(t, x, code, asked, only, lands) {
  if (x === 'england' || IN_BRITAIN.test(x)) {
    // “5 Queen Street, Glasgow G1 3DN” is in Scotland, and so in the United Kingdom, and not in England
    const parts = t.places.flatMap(p => sitesOf(p).map(s => partOfBritain(s.text))).filter(Boolean);
    if (parts.length) return parts.includes(x) ? THERE : 0;
    if (x !== 'england') return standsIn(t.named.t, [x], ['new south wales']) ? (t.sited ? PASSING : THERE) : 0;
  }
  if (!code) return countryOf(x) ? inLand(t, countryOf(x), asked) : inTown(t, x.replace(CITY, ''), CITY.test(x), only, lands);
  const there = inState(t, code, asked, only);
  if (code === 'GA') {
    // the country has the same name
    const us = inLand(t, USA, true);
    const near = land => t.places.some(p => inside(partBefore(String(p[2])), land) === true);
    if (near('GE')) return 0;
    return !near('GA') && there === THERE && us !== THERE ? (t.lands.has(countryOf('georgia')) ? 0 : MAY) : there;
  }
  if (code !== 'WA' || !asked) return there;
  const capital = inState(t, 'DC', true) === THERE;
  // “Washington” alone is what many call the capital
  return STATE.test(x) ? (capital && there < THERE ? 0 : there) : capital ? Math.max(there, MAY) : there;
}
/**
 * The same for a town together with its country or state, [“erlangen”, “germany”]: both must be said of one and the same place. “Paris, TX”
 * is not in Paris, France, also when the company is registered in France.
 * only(what): called when nothing but the town is written there, or a name that is that of a country or state as well (“land”).
 */
function inBoth(t, group, asked, only = () => {}) {
  const towns = group.filter(x => !sizeOf(x)),
    lands = group.filter(x => sizeOf(x)),
    level = (t, l) => Math.min(...l.map(x => inPlace(t, x, asked, only, lands))),
    known = towns.length > 0 && lands.every(x => lies(towns.at(-1).replace(CITY, ''), x) === true),
    /* “New York, New York”: the town and what it lies in have one name */
    twin = x => lands.some(y => y.replace(STATE, '') === x.replace(CITY, '').replace(/ city$/, '')),
    /* “Quebec City, Canada”: the town, and not all of Quebec */
    called = x => {
      const a = x.replace(CITY, '').replace(/ city$/, '');
      return a !== x && isLand(a) && !countryOf(a) && calledCity(a) && lands.every(y => lies(a, y) === true);
    },
    sure = new Map(),
    at = t.places.filter(p => {
      const text = ` ${words(placeIn(p) || '')} `,
        level = Math.min(
          THERE,
          ...towns.map(x =>
            twin(x) || called(x)
              ? townIn(p, x.replace(CITY, ''), only, t)
              : standsIn(noStreets(text, x.replace(CITY, '')), [x.replace(CITY, '')]) && hasTown(p, x.replace(CITY, ''))
                ? THERE
                : (BOROUGH.test(x) && boroughIn(p, x, only)) || calledIn(p, x.replace(CITY, ''), lands, only),
          ),
        );
      sure.set(p, level);
      return towns.length && level;
    });
  if (group.length < 2 || !at.length) {
    return level(t, group);
  }
  return Math.max(...at.map(p => Math.min(sure.get(p), said(p))));
  /** The same for one detail in which the town stands. */
  function said(p) {
    const text = textOf([placeIn(p)]),
      land = landIn(p),
      area = areaIn(p),
      one = { places: [p], at: text, named: text, said: textOf([]), lands: new Set(landsIn(p)), sited: true },
      here = level(one, lands);
    if (here >= MAY) return known ? THERE : here;
    // the same place is in another country or state
    if (lands.some(x => (areaOf(x) ? (land && land !== landOfArea(areaOf(x))) || (area && area !== areaOf(x)) : land || area)))
      return 0;
    if (level(t, lands) === THERE) return THERE;
    // “City: Paris” and “Country: United States” are two details of one address
    if (t.lands.size && (!known || /^(?:city|town|municipality)\b/i.test(p[1]))) return 0;
    // “Torstraße 105, 10119 Berlin” is in none of the towns of that name in the United States
    const not = lands.map(x => (areaOf(x) ? landOfArea(areaOf(x)) : countryOf(x))).filter(Boolean);
    if (sitesOf(p).every(x => not.some(l => ruledOut(x.text, x.left.at(-1) || x.text, l, x.zip)))) return 0;
    only();
    return MAY;
  }
}
/**
 * The sources that the question itself names, such as “LittleSis” or “the Brønnøysund registers”, as [source, its name there].
 * “Norway” alone is the country.
 */
const askedSources = s =>
  [...new Set([...M.c.nodes, ...M.c.edges].flatMap(G.sources))].flatMap(src => {
    const names = src.split(', ').flatMap(x => {
        const m = /^(.*?)\s*\((.*)\)$/.exec(x),
          parts = (m ? m.slice(1) : [x]).map(words).filter(w => w && !isPlace(w));
        return m ? [words(x), ...parts] : parts;
      }),
      name = names.find(w => s.includes(` ${w} `));
    return name ? [[src, ` ${name} `]] : [];
  });
/* “Found in LittleSis” and “listed by LittleSis” ask what comes from there. */
const sourced = (s, asked) =>
  asked.reduce(
    (x, [, name]) =>
      x.replace(
        new RegExp(
          ` (?:found|listed|mentioned|named|reported|recorded|shown|held|known|registered|taken|looked up)(?= (?:in|by|on|from|at|with|through|via)(?: the)?${name})`,
          'g',
        ),
        '',
      ),
    s,
  );
/** Words that say that what comes after “in” is a place. */
const SITS = /^(?:based|located|situated|sits?|li(?:ves?|ving)|resid\w+|headquartered|born|near)$/;
/* Two letters in capitals that mean something else more often than a country. */
const NO_CODE = /^(?:AI|IT|TV|HR|PR|IS|AM|PM|CV|VC|PS|MS|BI|IO|ML|TM|ER|VR|ID|SA|AG|AS|SE|CO|US|UK|EU|UN|DC)$/,
  /** What letters can stand for: a US state, a country, or both. */
  codeMeans = c => [STATES[c], codeName(c)].filter(Boolean),
  /** And the provinces, by the names that conditions() knows: “ON”, “NSW”. */
  provinceMeans = c =>
    ['CA-' + (OLD[c] || c), 'AU-' + c]
      .filter(x => PROVINCES.has(x))
      .map(x => (x === 'AU-VIC' ? 'State of Victoria' : PROVINCES.get(x).name));
/**
 * A question with the letters of countries, states and provinces written out: “Paris, TX” is in Texas, “Munich, DE” in Germany and
 * “London, ON” in Ontario. Gives { q, either: those that can mean two places, such as CA }.
 */
function spellOut(q) {
  const either = [],
    onItem = x => M.c.nodes.some(n => n.label.includes(x));
  q = q.replace(/(\p{Lu}[\p{L}.'’-]*(?: \p{Lu}[\p{L}.'’-]*){0,3})(,? )([A-Z]{2,3})(?![\p{L}\p{N}])/gu, (all, before, gap, c) => {
    const l = codeMeans(c),
      far = provinceMeans(c),
      w = before.split(' ');
    if (!(l.length || far.length) || onItem(all)) return all;
    for (let i = 0; i < w.length; i++) {
      const town = w.slice(i).join(' '),
        fit = [...l, ...far].filter(x => lies(town, x) === true);
      if (fit.length === 1 && (gap === ', ' || !NO_CODE.test(c))) return `${before}, ${fit[0]}`;
      // “Indiana, PA” is a town that is called like a state
      if (gap === ', ' && STATES[c] && isTwin(words(town), words(STATES[c]))) {
        if (fit.length < 2) return `${before}, ${STATES[c]}`;
        // “Ontario, CA” is in California, or it is the province
        either.push(c);
        return `${before}, ${fit[0]} or ${town}, ${fit[1]}`;
      }
    }
    if (NO_CODE.test(c)) return all;
    return gap === ', ' && l.length === 1
      ? `${before}, ${l[0]}`
      : gap === ', ' && !l.length && far.length === 1
        ? `${before}, ${far[0]}`
        : all;
  });
  q = q.replace(/(?<![\p{L}\p{N}])(in|from|near) ([A-Z]{2}|NSW|QLD)(?![\p{L}\p{N}])/gu, (all, at, c) => {
    const l = codeMeans(c),
      far = l.length ? [] : provinceMeans(c);
    if (!(l.length || far.length) || NO_CODE.test(c) || onItem(all)) return all;
    if (l.length > 1) either.push(c);
    return `${at} ${[...l, ...far].join(' or ')}`;
  });
  return { q, either };
}
/** The question with the town and the country of a place on the graph, such as “München, BY, DE”, instead of its name there. */
function placeItem(s, n) {
  const [town, more] = n.label.split(','),
    land = more && landIn([n, '', n.label]);
  return land ? s.replaceAll(` ${words(n.label)} `, ` ${words(town)} ${words(land)} `) : s;
}
/** The places of a question in the words of conditions(), where one is written in several ways. */
const placeNames = s =>
  s
    .replace(/ washington(?: the)? district of columbia(?= )| (?:washington )?d ?c(?= )/g, ' district of columbia')
    .replace(/ new york new york(?= )/g, ' city of new york new york')
    .replace(/ (\p{L}+) \1(?= )/gu, (all, x) => (isLand(x) && calledCity(x) ? ` city of ${x} ${x}` : all))
    .replace(/ new york city(?= )| (?:the )?city of new york(?= )| (?:nyc|n y c)(?: new york)?(?= )/g, ' city of new york')
    .replace(
      / (?:the )?(?:state|province) of (georgia|washington|victoria)(?= )| (washington|victoria) state(?= )/g,
      (_, a, b) => ` state of ${a || b}`,
    );
/**
 * The words of the question that say something and were not used otherwise: { w: to look for, off: those that turn the meaning
 * round or compare, or: 'words' when one of the words that are no places is enough, 'all' when one of all of them is, here: those that
 * stand after “in” or “from” and so are about the item itself, spot: those that are surely places, how: for each place after “in” what
 * is asked about it, home, birth or from }. Names of countries, states and towns stay together, and so do a town with its country and
 * several places in a row: see isPlace. places: names of places on the graph.
 */
function conditions(rest, places = []) {
  const l = rest.trim().split(/ +/).filter(Boolean),
    w = [],
    off = [],
    here = new Set(),
    spot = new Set(),
    how = new Map(),
    row = [], // all words in their order, with “or”, as [word, whether it is a place]
    /** The name that begins at this word, if f() knows it, as landAt() gives it. */
    at = (i, f) => [5, 4, 3, 2, 1].map(n => ({ n, x: l.slice(i, i + n).join(' ') })).find(({ n, x }) => i + n <= l.length && f(x)),
    /** The place whose name begins at this word: { n: how many words, x: its name }. asked: it stands after “in”. */
    placeAt = (i, asked) => {
      const city = asked && cityAt(l, i);
      if (city) return city;
      const state = at(i, x => (asked ? IN_BRITAIN.test(x) : x === 'northern ireland') || STATE.test(x) || x === 'city of new york' || (x.includes(' ') && (STATE_NAMES.has(x) || PROVINCE_NAMES.has(x)))),
        land = state || landAt(l, i),
        // “Monaco di Baviera” is Munich
        longer = asked && !state && at(i, x => x.includes(' ') && !x.startsWith('the ') && isOther(x, prep));
      if (longer && longer.n > (land?.n || 0)) return longer;
      if (land) return { n: land.n, x: l.slice(i, i + land.n).join(' ').replace(/^the /, '') }; // prettier-ignore
      if (!asked || i >= l.length || EMPTY.has(l[i])) return null;
      const far = at(i, x => abroad(x) && !IN_BRITAIN.test(x) && !isGiven(capital(x)) && !isTown(x) && !places.includes(x) && !onGraph(x)); // “Deutschland”
      if (far) return { n: far.n, x: words(abroad(far.x)) };
      return (
        at(i, x => places.includes(x) || isTown(x) || (x.includes(' ') && isSomewhere(x) && x.split(' ').some(isTown)) || isOther(x, prep) || REGIONS.has(x) || STATE_NAMES.has(x) || PROVINCE_NAMES.has(x)) ||
        // a small town, where a country or state comes after it
        at(i, x => !TURNS.has(x) && !KIND.has(x) && (isSomewhere(x) || !x.includes(' ')) && !isPlace(x) && /\p{L}{3}/u.test(x) && !!nextLand(i + x.split(' ').length)) // prettier-ignore
      );
    },
    nextLand = i => (EMPTY.has(l[i]) ? null : landAt(l, i) || at(i, x => STATE_NAMES.has(x) || PROVINCE_NAMES.has(x) || STATE.test(x))); // prettier-ignore
  let prep = '', // the “in” or “from” that the words belong to
    verbs = new Set(), // what was said before it: “born”, “live”
    sits = false,
    last = null, // the places so far: { of: [[“erlangen”, “germany”], …], how, both, joined: whether “and” or “or” stands between two, apart: before which of them }
    joint = ''; // “and” or “or” since the last of them
  const rows = [];
  for (let i = 0; i < l.length; i++) {
    const x = l[i];
    // “in Norway and Sweden”, “in Norway or in Sweden”, “in Norway and which are in Sweden”
    if (/^(?:and|or)$/.test(x) && last && prep) {
      let j = i + 1;
      while (j < l.length && EMPTY.has(l[j]) && !/^(?:in|from|near|and|or)$/.test(l[j])) j++;
      const again = l[j] === prep,
        only = l.slice(i + 1, j).every(y => /^(?:the|a|an|also)$/.test(y)),
        k = again ? j + 1 + /^(?:the|both)$/.test(l[j + 1]) : j;
      // “how many in Norway and how many in Sweden” asks for two numbers
      if ((again || only) && !l.slice(i, j).includes('how') && placeAt(k, true) && (only || !last.how.has('birth'))) {
        joint = x;
        i = k - 1;
        continue;
      }
    }
    if (/^(?:in|from|near|outside)$/.test(x)) {
      // “in Erlangen in Germany” is one place, “from Norway in Sweden” are two
      if (last && x !== prep) last = null;
      prep = x;
      sits ||= x === 'near';
      if (x === 'outside') off.push(x);
      continue;
    }
    // “the state of Ohio”, “the towns of Oslo and Bergen”
    if (prep && !placeAt(i) && !cityAt(l, i) && /^(?:states?|cit(?:y|ies)|towns?|countr(?:y|ies)|provinces?|regions?)$/.test(x)) {
      const k = i + 1 + (l[i + 1] === 'of') + (l[i + 2] === 'the');
      if (l[i + 1] === 'of' ? placeAt(k, true) : last && i && last.end === i) {
        if (l[i + 1] === 'of') i = k - 1;
        continue;
      }
    }
    const place = placeAt(i, !!prep);
    if (EMPTY.has(x) && !place) {
      if (!/^(?:the|a|an|of|both)$/.test(x)) {
        prep = '';
        if (last) [last, verbs] = [null, new Set()];
      }
      if (x === 'or') row.push(['or']);
      continue;
    }
    // “Melbourne, Victoria” is in Australia
    const before = prep && last && !joint && last.of.at(-1).at(-1),
      name = !place
        ? x
        : place.x === 'victoria' &&
            before &&
            before !== 'victoria' &&
            lies(before, 'state of victoria') === true &&
            inside(before, 'Canada') !== true
          ? 'state of victoria'
          : place.x;
    if (SITS.test(x) || PLACED.test(x)) {
      if (last) [last, verbs] = [null, new Set()];
      verbs.add(x === 'born' ? 'birth' : 'home');
      sits ||= SITS.test(x);
    }
    if (place && prep) {
      const now = new Set(prep === 'from' ? ['from'] : verbs.size ? verbs : ['home']);
      if (!last || [...now].join() !== [...last.how].join())
        rows.push((last = { of: [], how: now, both: false, apart: new Set() }));
      const g = last.of.at(-1);
      if (joint) last.apart.add(last.of.length);
      if (joint || !g || !goesWith(g, name)) last.of.push([name]);
      else if (!g.includes(name) && (sizeOf(name) || !g.includes(`city of ${name}`)))
        g[sizeOf(name) < sizeOf(g[0]) ? 'unshift' : 'push'](name);
      last.joined ||= !!joint;
      last.both ||= l[i - 1] === 'both' || (/^(?:in|from|near)$/.test(l[i - 1]) && l[i - 2] === 'both');
      joint = '';
      i += place.n - 1;
      last.end = i + 1;
      if (last.of.length === 1 && last.of[0].length === 1) row.push([last, true]);
      continue;
    }
    if (last) [last, verbs] = [null, new Set()];
    if (prep && !TURNS.has(x)) {
      here.add(name);
      if (sits && !/^\d/.test(name)) spot.add(name); // “born in 1961”
    }
    if (place) {
      row.push([name, true]);
      i += place.n - 1;
    } else if (TURNS.has(x)) off.push(x);
    else if (x.length > 1 || /\d/.test(x)) row.push([x, false]);
  }
  // the places in a row, each row as one word, or as several where all of them are asked for
  const inRow = new Map(rows.map(r => [r, rowOf(r)]));
  for (const [r, names] of inRow)
    for (const x of names) {
      how.set(x, new Set([...(how.get(x) || []), ...r.how]));
      for (const y of [x, ...orsOf(x)]) {
        here.add(y);
        spot.add(y);
      }
    }
  const all = row.flatMap(([x, is]) => (typeof x === 'object' ? inRow.get(x).map(y => [y, is]) : [[x, is]]));
  let or = '';
  all.forEach(([x], i) => {
    const [a, b] = [all[i - 1], all[i + 1]];
    if (x === 'or' && a && b && or !== 'all') or = a[1] || b[1] ? 'all' : 'words';
  });
  w.push(...all.map(x => x[0]).filter(x => x !== 'or'));
  return { w: [...new Set(w)], off, or, here, spot, how };
}
/** Whether a place belongs to the one before it, with nothing but a comma between: “Erlangen, Germany”, and not “Norway, Sweden”. */
function goesWith(group, x) {
  const a = group.at(-1),
    [m, n] = [sizeOf(a), sizeOf(x)];
  if (group.includes(x)) return true;
  // “Miami, Oklahoma” is a small town, whatever the large one is called
  if (m < n)
    return m > 0 ? !!countryOf(x) && countryOf(x) === landOfArea(areaOf(a)) : n === 1 || lies(a.replace(CITY, ''), x) !== false;
  if (m > n) return group.length < 2 && (m < 2 || n !== 1 || countryOf(a) === landOfArea(areaOf(x))) && lies(x, a) === true;
  // “Georgia, USA”, “Kreuzberg, Berlin”
  return m === 2 ? a === 'georgia' && countryOf(x) === USA : m < 1 && inside(a.replace(CITY, ''), x) === true;
}
/** Whether “Indiana, Pennsylvania” is a town: a place that is called like a state or a country, in a state or province. */
function isTwin(a, b) {
  const code = b === 'georgia' ? 'GA' : areaOf(b),
    land = !code && countryOf(b);
  // “Washington, England”
  if (land && areaOf(a))
    return landOfArea(areaOf(a)) !== land && townsNamed(a).some(c => c[1] === codeOf(land)) && inside(a, b) === true;
  if (!code || !sizeOf(a) || a === b) return false;
  if (sizeOf(a) === 2) return b !== 'georgia';
  return (b === 'georgia' ? inside(a, 'GA') : lies(a, b)) === true || !!NAMESAKES.get(a)?.includes(code) || onGraph(a, code);
}
/** Whether an address on the graph is in this town of a state or province. code: which one. */
function onGraph(town, code) {
  const has = new RegExp(`(?:^|[^\\p{L}])${town.replace(/ /g, '[^\\p{L}]+')}(?!\\p{L})`, 'iu');
  return M.c.nodes.some(n =>
    [n.label, ...Object.values(n.facts)].some(v => {
      const x = has.test(fold(v)) && !isWeb(v) && endOf(v);
      return x && (code ? (x.st || x.prov) === code : x.st || x.prov) && x.town === town;
    }),
  );
}
/** Places in a row as one word, “norway|sweden”, or as several where all of them are asked for. */
function rowOf({ of, both, joined, apart }) {
  // “Delaware, Ohio” is a town, “Delaware, Ohio and Nevada” are three states. “Peru, Indiana” and “Norway, Maine” are towns too, however
  // small: nobody writes a country and then a state for two places without a word between them
  const parts = [];
  // “Boston, Virginia and Texas” are three places, where no address is in such a town
  if (joined)
    of = of.flatMap((g, i) => {
      const [a, b] = g;
      if (g.length !== 2 || sizeOf(a) || !areaOf(b) || lies(a, b) !== false || onGraph(a, areaOf(b))) return [g];
      apart = new Set([...apart].map(k => (k > i ? k + 1 : k)));
      return [[a], [b]];
    });
  of.forEach((g, i) => (i && !apart.has(i) ? parts.at(-1).push(g) : parts.push([g])));
  const pair = l => l.length === 2 && l.every(g => g.length === 1) && isTwin(l[0][0], l[1][0]),
    town = ([[a], [b]]) => [`city of ${a}`, b === 'georgia' ? 'state of georgia' : b];
  // “Indiana, Pennsylvania or Nevada, Missouri” are two towns
  if (parts.some(pair) && parts.every(l => pair(l) || (l.length === 1 && (l[0].length > 1 || !sizeOf(l[0][0])))))
    of = parts.flatMap(l => (pair(l) ? [town(l)] : l)); // prettier-ignore
  // in a longer row only what is known to be one: “Lebanon, Ohio or Cleveland, Ohio”
  else if (joined)
    of = of.flatMap((g, i) => {
      const town = (x, y, j) =>
        x?.length === 1 &&
        y &&
        !apart.has(j) &&
        sizeOf(x[0]) === 2 &&
        sizeOf(y[0]) === 1 &&
        y.length === 1 &&
        lies(x[0], y[0]) === true;
      return town(g, of[i + 1], i + 1) ? [[`city of ${g[0]}`, of[i + 1][0]]] : town(of[i - 1], g, i) ? [] : [g];
    });
  const names = of.map(g => {
    const towns = g.filter(x => !sizeOf(x)).map(x => x.replace(CITY, '')),
      us = g.some(x => countryOf(x) === USA),
      // next to Atlanta, or to the United States, Georgia is the state
      l = g.map(x => x === 'victoria' && g.includes('australia') ? 'state of victoria' : (x === 'georgia' && (us || towns.some(t => inside(t, 'GA') === true && inside(t, 'GE') !== true)) ? 'state of georgia' : x)); // prettier-ignore
    // a state says that it is in the United States
    return (l.some(x => stateOf(x)) ? l.filter(x => countryOf(x) !== USA) : l).join(', ');
  });
  return both ? names : [names.join('|')];
}
/** A place as it is written, and any other word as it was typed. */
const capital = x => x.replace(/(^| )\p{L}/gu, c => c.toUpperCase()),
  SAID = new Map([
    ['eu', 'EU'],
    ['district of columbia', 'Washington, DC'],
    ['state of georgia', 'Georgia, United States'],
    ['state of victoria', 'Victoria, Australia'],
  ]),
  placeName = x =>
    x.includes(', ')
      ? partsOf(x)
          .map(placeName)
          .map(capital)
          .join(', ')
          .replace('Georgia, United States', 'Georgia')
          .replace('Victoria, Australia, Australia', 'Victoria, Australia')
      : (
          SAID.get(x) ||
          (!CITY.test(x) && (STATES[stateOf(x)] || PROVINCES.get(provinceOf(x))?.name || countryOf(x))) ||
          (isPlace(x) ? capital(x.replace(CITY, '')) + (CITY.test(x) && calledCity(x.replace(CITY, '')) ? ' City' : '') : x)
        ).replace(/ SAR China$/, ''),
  /** A word of the question in quotation marks, and each of several places in its own. */
  quoted = x =>
    orsOf(x)
      .map(y => `“${placeName(y)}”`)
      .join(' or '),
  quote = l => l.map(quoted).join(', ');
/* “owned by Siemens” is written on a link in several ways */
const OWN_WORD = /^own(?:s|ed|ing|ers?)?$/,
  OWN = { owner: /\b(?:owns?|owned|subsidiary)$/, owned: /\bowned by$|\bpart of$/ };
/**
 * A word that joins the items asked for to the one that is named, as in “owned by Siemens AG”: Map(id -> link), or null when no link
 * of that item has it. Who does it to whom is read from the question, where the word is a verb: the map is empty when the links only
 * say it the other way round.
 */
function told(s, n, word) {
  const own = OWN_WORD.test(word),
    root = own ? 'own' : word.replace(/(?<=.{3})(?:ing|ed|s)$/, ''),
    // “related to” and “worked with” are the same from both sides
    both = /^(?:relate|associat|affiliat|involv|marr|all(?:y|ied))/.test(word) || s.includes(` ${word} with `),
    verb = !both && (own || WEAK.has(word) || word.endsWith('ed')),
    [i, k] = [` ${word} `, ` ${words(n.label)} `].map(x => s.indexOf(x)),
    by = s.slice(i + 1 + word.length).startsWith(' by '),
    // “owned by it”, “it owns”; and the other way round “own it”, “it is owned by”
    its = k < i ? !by : / by /.test(s.slice(i, k + 1)),
    out = new Map();
  let any = false;
  if (root.length < 3) return null;
  for (const e of M.c.edges) {
    if (e.c < 2 || e.gone || (e.a !== n.id && e.b !== n.id)) continue;
    // the item it starts from has it done to it. Whoever a website is “registered to” has registered it
    const done = own ? OWN.owned.test(e.label) : / by$/.test(e.label) || (/^regist/.test(word) && / to$/.test(e.label)),
      says = own
        ? done || OWN.owner.test(e.label)
        : words(e.label)
            .split(' ')
            .some(w => w.startsWith(root)),
      doer = done ? e.b : e.a;
    any ||= says;
    if (says && (!verb || its === (doer === n.id))) out.set(e.a === n.id ? e.b : e.a, e);
  }
  return any ? out : null;
}
/**
 * The items of a list that fit the conditions: { l, used: words that were found, no: words that nothing was found for, let: verbs that
 * were let go, turned: those that the links only say the other way round, may: items that fit if two letters mean the country and not a
 * US state, passing: items that only name the place in passing, open: whether one of these may be there all the same, from: words that
 * stand in the names of sources only, as [word, sources, how many items come from them], said: the words that were found, as text,
 * why(item): what the doubt is about one that may fit, by: links that say it }.
 */
function narrow(l, { w, or, here, spot, how, asked }, read = reader(), told = () => null) {
  // “registered in Norway”: the country says it all. Whoever was born in Norway need not be in Norway
  const born = [...how.values()].some(x => x.has('birth'));
  if (w.some(x => isPlace(x) || spot.has(x))) w = w.filter(x => !PLACED.test(x) && x !== 'found' && !(born && x === 'born'));
  const turned = [],
    t = read,
    by = new Map(),
    why = new Map(), // an item that may fit -> what the doubt is
    /** How sure it is that an item is in a place, for all that is asked about it: where it is, comes from or was born. */
    inIt = (n, x) =>
      Math.min(
        ...[...(how.get(x) || ['from'])].map(part =>
          inBoth({ ...t(n), ...t(n)[part] }, partsOf(x), here.has(x), (what = 'town') => why.set(n, what)),
        ),
      ),
    hit = w.flatMap(y => {
      // “Norway or Sweden”: each on its own first, so that one that nothing is known about can be named
      if (!y.includes('|')) return [one(y)];
      const l = orsOf(y).map(x => (how.set(x, how.get(y)), one(x))),
        some = l.filter(x => x[1].size),
        m = new Map();
      for (const [, k] of some) for (const [n, v] of k) m.set(n, Math.max(v, m.get(n) || 0));
      const all = some.map(x => x[0]).join('|');
      if (all) spot.add(all);
      return [...(all ? [[all, m, true]] : []), ...l.filter(x => !x[1].size)];
    }),
    good = hit.filter(([, m]) => m.size),
    fit = (g, least) => {
      const is = (n, x) => x[1].get(n) >= least,
        [places, others] = [g.filter(x => x[2]), g.filter(x => !x[2])];
      if (!g.length) return [];
      if (or === 'all') return l.filter(n => g.some(x => is(n, x)));
      return l.filter(
        n => places.every(x => is(n, x)) && (or && others.length ? others.some(x => is(n, x)) : others.every(x => is(n, x))),
      );
    };
  /** One word: [it, item -> how sure it is that it fits, whether it is a place]. */
  function one(x) {
    const place = isPlace(x) || spot.has(x),
      links = !place && told(x),
      srcs = asked.filter(a => a[1].includes(` ${x} `)).map(a => a[0]),
      // “in Oslo” is about the item, and not about one that it is linked to
      own = PARTS.has(x) || (here.has(x) && l.some(n => holds(t(n).own, x))),
      level = n => {
        if (links) return links.has(n.id) ? THERE : 0;
        if (srcs.some(a => t(n).by.has(a))) return THERE;
        if (place) return inIt(n, x);
        if (/^subdomains?$/.test(x)) return n.kind === 'domain' && regBase(n.label) !== (ascii(n.label) || n.label) ? THERE : 0;
        if (holds(t(n).own, x)) return THERE;
        if (own) return 0;
        return holds(t(n).far, x) || holds(t(n).web, x) || (!here.has(x) && holds(textOf([...t(n).by]), x)) ? THERE : 0;
      },
      m = new Map(l.map(n => [n, level(n)]).filter(v => v[1]));
    if (links) for (const n of m.keys()) by.set(n.id, links.get(n.id));
    if (links && !links.size) turned.push(x);
    return [x, m, place];
  }
  let used = good,
    out = fit(good, THERE);
  // “worked at Bayer”: when nobody has both words, the name counts and the verb does not
  if (!out.length && good.some(([x]) => WEAK.has(x))) {
    used = good.filter(([x]) => !WEAK.has(x));
    out = fit(used, THERE);
  }
  const have = new Set(out),
    rest = least => fit(used, least).filter(n => !have.has(n) && have.add(n)),
    may = rest(VAGUE),
    open = rest(PASSING),
    no = hit.filter(([x, m]) => !m.size && !turned.includes(x)).map(x => x[0]);
  return {
    l: out,
    used: used.map(x => x[0]),
    no: no.filter(x => !WEAK.has(x)),
    let: no.filter(x => WEAK.has(x)),
    turned,
    may,
    passing: [...open, ...rest(ELSEWHERE)],
    open: open.length > 0,
    from: no.flatMap(x => {
      const land = countryOf(x),
        has = land ? landFinder(land) : isPlace(x) || spot.has(x) ? t => t.t.includes(` ${x} `) : t => holds(t, x),
        srcs = new Set(),
        from = l.filter(n => [...t(n).by].filter(a => has(textOf([a])) && srcs.add(a)).length);
      return from.length ? [[x, [...srcs], from.length]] : [];
    }),
    /** The words that were found, as the answer has them. */
    said: (g => {
      const [places, others] = [g.filter(x => x[2]), g.filter(x => !x[2])].map(l => l.map(x => quoted(x[0])));
      return or === 'all'
        ? [...others, ...places].join(' or ')
        : or && others.length > 1
          ? [others.join(' or '), ...places].join(', and ')
          : g.map(x => quoted(x[0])).join(' and ');
    })(used),
    why: n => why.get(n) || (used.some(x => x[2] && orsOf(x[0]).some(o => partsOf(o).some(y => /^(?:washington|district of columbia)$/.test(y)))) ? 'capital' : ''), // prettier-ignore
    by,
  };
}
/* ---- questions with an answer of their own: what is shared, when, and what rests on a name only ---- */
/** The words that say something and were not used, as a sentence. */
const leftOver = l => (l.length ? `\nNot used, because it cannot be worked out by counting: ${quote(l)}.` : '');
const saying = (l, skip) => l.filter(x => x && !EMPTY.has(x) && !skip.has(x));
// who or what is linked most
const MOST =
  / (?:most (?:linked|connected|important|links|connections|ties)|(?:linked|connected) (?:the )?most|best connected|central|key (?:player|players|item|items)) /;
/* What an item has of a kind can also stand in its details: a company has its address there, and seldom as an item of its own. */
const ADDRESS = /^(?!.*\b(?:e ?mail|mail|web|internet|ip|mac|wallet)\b).*\baddress(?:es)?\b/i,
  IN_DETAILS = {
    phone: /\b(?:phone|telephone|mobile|tel)\b/i,
    email: /\be ?mails?\b/i,
    domain: /\b(?:websites?|homepage|site|domain)\b/i,
    country: /\b(?:country|jurisdiction|registered in|incorporated in|nationality|citizenship|flag)\b/i,
    place: /\b(?:place|location|city|town|seat|headquarters|hometown)\b/i,
    org: /\b(?:company|employer|organi[sz]ation|firm)\b/i,
  },
  /** Which links lead to the address of a company or a person. */
  SEAT = /\b(?:address|seat|located|based|office|headquart\w*|lives|registered (?:at|in))\b/i;
const bareKey = k => words(k.replace(/ \(.*\)$/, '')); // “Born (Norway (registers))”: the source
/** The word of a detail or link that says what it is: “status” in “Entity status”, and “copy” in “old copy”. */
const headOf = t =>
  words(t)
    .replace(/(?: (?:in|of|at|by|from|on|to|with|as|for))+$/, '')
    .split(' ')
    .at(-1);
const isHead = (t, w) => stem(headOf(t)) === stem(w);
/* ---- who, where and how: “Founded: 1990” has the word of “who founded it”, and names nobody ---- */
/* Who did something is called in many ways: [the word in the question, how the one is called who did it, who only had a part in it] */
const DOERS = [
  // the registrar sold the name to somebody, and a register writes down what it is told
  [/^regist/, /\bregistrants?$|^registered to$/, /\bregistrar$|^registered (?:through|with)$/],
  [/^buil[dt]/, /\b(?:ship)?builders?$|\byard$|\bshipyard$/],
  [/^ma[dk]e/, /\bmakers?$|\bmanufacturers?$/],
  [/^(?:wrote|writ)/, /\bauthors?$|\bwriters?$/],
  [/^publish/, /\bpublishers?$/, /\bauthors?$/],
  [/^s(?:old|ells?)$/, /\bsellers?$|\bvendors?$/],
  [/^(?:buys?|bought)$/, /\bbuyers?$/],
  [/^(?:runs?|ran)$/, /\boperators?$/],
  [/^(?:leads?|led)$/, /\bleaders?$/],
];
/** The names of details and links that say who does what this word says: “founder” for “founded”, “director” for “directs”. */
function doerOf(x) {
  const [, does, part] = DOERS.find(([re]) => re.test(x)) || [],
    root = x.replace(/(?:ed|ing|es|e|s)$/, '');
  return { does: does || (root.length > 2 ? new RegExp(`\\b${root}(?:er|or)s?$`) : null), part };
}
const MONTH = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi,
  // words that are written around a date or an amount, and answers such as “yes”
  FILL =
    /\b(?:about|circa|ca|before|after|since|until|from|to|in|on|at|and|or|the|early|late|mid|spring|summer|autumn|fall|winter|century|ago|years?|months?|days?|hours?|million|billion|thousand|yes|no|not|known|unknown|active|inactive)\b|(?<=\d)(?:s|st|nd|rd|th)\b/gi;
/* “at least 47”, “25 or more”, “47+”: still only a number. Without one beside them such words can belong to a name. */
const ABOUT =
  /\b(?:at (?:least|most)|(?:more|less|fewer) than|up to|nearly|almost|around|approximately|roughly|over|under|only)(?= ?\d)|(?<=\d ?)(?:or|and) (?:more|less|fewer|so)\b/gi;
/** Whether a detail is only a date, a number, an address on the web or a yes. */
const mute = v =>
  isWeb(v) || !!firstDay(v) || !/\p{L}{2}/u.test(String(v).replace(ABOUT, ' ').replace(MONTH, ' ').replace(FILL, ' '));
/** Whether a detail names somebody: neither that, nor only a place or a plain word such as “private”. */
const namesOne = (k, v) =>
  !mute(v) &&
  !/ (?:in|on|since|until)$/.test(bareKey(k)) &&
  // “Registered: privately” names nobody, and “Owner: ann example” does
  (/[\p{Lu}\p{Lo}]/u.test(String(v)) || !/(?:ed|ilt|ade|old)$/.test(headOf(bareKey(k)))) &&
  !String(v)
    .split(/[,;/()]/)
    .map(words)
    .filter(Boolean)
    .every(x => /^\d+$/.test(x) || isPlace(x) || /^[a-z]{2}(?: [a-z\d]{1,3})?$/.test(x));
/* A country does something only where the link says so: “sanctioned by” it, and not “registered in” it. */
const SOMEBODY = /^(?:person|org|account|username|asn|list)$/,
  isOne = (e, n) => {
    const o = node(e.a === n.id ? e.b : e.a);
    return !!o && (SOMEBODY.test(o.kind) || / by$/.test(e.label));
  };
/** Details and links that say who does what a word of the question says, as [text, whether it is that, the word, whether it answers]. */
function doers(n, x) {
  const { does, part } = doerOf(x),
    fits = t => (does?.test(t) ? 1 : part?.test(t) ? 0 : -1);
  return [
    ...Object.entries(n.facts).flatMap(([k, v]) =>
      fits(bareKey(k)) < 0 ? [] : [[`${k}: ${v}`, !!fits(bareKey(k)), x, namesOne(k, v)]],
    ),
    ...M.c.edges.flatMap(e => {
      if (e.c < 2 || e.gone || (e.a !== n.id && e.b !== n.id)) return [];
      const is = fits(words(e.label)),
        // “has director” leads to the one, “director of” comes from him
        one = / of$/.test(e.label) ? e.a : e.b;
      return is < 0 || one === n.id ? [] : [[line(e) + doubt(e), !!is, x, isOne(e, n)]];
    }),
  ];
}
/** Whether a detail of this name holds what was asked for. word: how the question calls it, kind: the kind of item that this word means. */
const detailIs = (word, kind) => k =>
  /^address(?:es)?$/.test(word)
    ? ADDRESS.test(bareKey(k))
    : /^numbers?$/.test(word)
      ? /\bnumber\b/.test(bareKey(k))
      : kind
        ? !!IN_DETAILS[kind]?.test(bareKey(k)) || isHead(bareKey(k), word)
        : isHead(bareKey(k), word);
/**
 * What each of some items has of one thing, as links to items of a kind and as details: Map(item -> Map(the same for all who have the
 * same -> { t: as it is written, e: the link })). role: what a link to a server must say.
 */
function havings(list, { word, kind, role }) {
  const fits = detailIs(word, kind),
    postal = /^address(?:es)?$/.test(word),
    mine = new Set(list),
    out = new Map(list.map(n => [n, new Map()])),
    put = (n, id, t, e) => {
      const m = out.get(n),
        old = m.get(id);
      if (id && !(old && (old.e?.c ?? 3) >= (e?.c ?? 3))) m.set(id, { t, e });
    };
  if (kind)
    for (const e of M.c.edges) {
      if (e.gone || (role && !(role === 'name server' ? /name server/ : /gets mail at/).test(e.label))) continue;
      const [a, b] = [node(e.a), node(e.b)];
      for (const [n, o] of [
        [a, b],
        [b, a],
      ])
        if (n && o && mine.has(n) && (o.kind === kind || (postal && o.kind === 'place' && SEAT.test(e.label))))
          // one place may be an item for one company and a detail of another
          put(n, kind === 'country' ? words(countryOf(o.label) || o.label) : words(o.label), G.nameOf(o), e);
    }
  if (!role)
    for (const n of list)
      for (const [k, v] of Object.entries(n.facts))
        if (fits(k))
          for (const x of String(v).split(/;\s+|\n/)) {
            const land = kind === 'country' && landIn([n, bareKey(k), x]);
            put(n, words(land || x), land || x.trim());
          }
  return out;
}
const SHARES = /^(?:shares?|shared|sharing|same|common)$/,
  // words around it that add nothing: “with one another”
  AROUND = new Set('with in and or other another others together same common both each else at'.split(' '));
/**
 * “Which websites share an address?”, and which do not: things that hang on one and the same thing, or have the same detail, such as
 * a registrar. rest: the question without the names of items. Null when it does not say what is shared.
 */
function sharing(rest, inQ, count) {
  const l = rest.trim().split(/ +/),
    i = l.findIndex(x => SHARES.test(x));
  // “who owns shares in Acme” asks for something else
  if (i < 0 || (/^shares?$/.test(l[i]) && /^(?:own|owns|owned|hold|holds|held|buy|bought|sell|sold|many|of)$/.test(l[i - 1])))
    return null;
  const before = l.slice(0, i),
    ks = kindsIn(` ${before.join(' ')} `),
    after = l.slice(i + 1).filter(x => !SHARES.test(x)),
    text = ` ${after.join(' ')} `,
    // these servers are websites on the graph, and only the link says what they are for
    role = / name ?servers? /.test(text) ? 'name server' : / mail servers? /.test(text) ? 'mail server' : '',
    at = after.findIndex(x => KIND.has(x)),
    kind = role ? 'domain' : at < 0 ? '' : KIND.get(after[at]),
    used = new Set([
      ...AROUND,
      ...(role ? ['name', 'nameserver', 'nameservers', 'mail', 'server', 'servers'] : at < 0 ? [] : [after[at]]),
    ]),
    not = [...before, ...after].filter(x => NOT.test(x)),
    rests = saying(after, used).filter(x => !NOT.test(x)),
    word = role || (kind ? after[at] : rests[0]),
    // what stands in front and is no kind, such as “Norwegian”, and what was not needed behind
    out = [
      ...saying(before, new Set(ks.flatMap(k => [...namesOf(k), ...(PART[k] || '').split(' ')]))).filter(x => !NOT.test(x)),
      ...before.filter(x => PARTS.has(x)),
      ...(kind ? rests : rests.slice(1)),
      ...not.slice(1), // twice not is too much for counting
      ...inQ.slice(2).map(n => n.label),
    ],
    [a, b] = inQ,
    an = t => (/^[aeiou]/i.test(t) ? 'an ' : 'a ') + t;
  // “what do A and B have in common?”
  if (!word && inQ.length > 1) {
    if (l[i] === 'same') return null; // whether A is the same as B
    const [x, y] = [a, b].map(n => new Set(ofName(n).flatMap(x => [...G.linked(x.id)]))),
      both = nodesOf([...x].filter(t => y.has(t) && !inQ.some(n => n.id === t))),
      alike = Object.entries(a.facts).filter(([k, v]) => {
        const o = Object.entries(b.facts).find(x => bareKey(x[0]) === bareKey(k));
        return o && words(String(v)) && words(String(v)) === words(String(o[1]));
      });
    return {
      t:
        (both.length
          ? `${plural(both.length, 'item is', 'items are')} linked to both ${G.nameOf(a)} and ${G.nameOf(b)}:\n${both.map(G.nameOf).join('\n')}`
          : `No item on the graph is linked to both ${G.nameOf(a)} and ${G.nameOf(b)}.`) +
        (alike.length ? `\nThese details are the same:\n${alike.map(([k, v]) => `${k}: ${v}`).join('\n')}` : '') +
        leftOver([...out, ...not.slice(0, 1)]),
      sure: !out.length && !not.length,
      show: both.map(n => n.id),
    };
  }
  if (!word) return null;
  const mine = M.c.nodes.filter(
      n =>
        inQ.includes(n) ||
        (!ks.length ? role || n.kind !== kind : ks.includes(n.kind)) ||
        // items of one name stand for each other
        inQ.some(q => ofName(q).includes(n)),
    ),
    has = havings(mine, { word, kind, role }),
    known = mine.filter(n => has.get(n).size),
    // as it is called where it stands: an IP address on the graph, the address of a company in its details
    isDetail = [...has.values()].some(m =>
      [...m.values()].some(x => !x.e || (kind === 'ip' && node(x.e.a)?.kind !== 'ip' && node(x.e.b)?.kind !== 'ip')),
    ),
    thing =
      role ||
      (kind && !(isDetail && /^(?:address(?:es)?|numbers?)$/.test(word))
        ? kind === 'phone'
          ? 'phone number'
          : kindWord(kind)
        : word.replace(/(?<=ss)es$|(?<=[^s])s$/, '')),
    who = ks.length ? ks.map(k => (k === 'person' ? 'people' : namesOf(k)[namesOf(k).length > 1 ? 1 : 0])).join(' or ') : 'items',
    nobody = l => ` It may not have been looked up.${leftOver(l)}`;
  if (!kind && !known.length) return null; // no detail of that name anywhere: perhaps another answer fits
  const by = new Map(); // what is had -> { t, on: [[item, link]] }
  for (const [n, m] of has) for (const [id, x] of m) (by.get(id) || by.set(id, { t: x.t, on: [] }).get(id)).on.push([n, x.e]);
  const groups = [...by.values()].filter(g => g.on.length > 1).sort((x, y) => y.on.length - x.on.length),
    say = ([n, e]) => G.nameOf(n) + (e ? doubt(e) : ''),
    lines = l =>
      l
        .slice(0, 20)
        .map(g => `${g.t}: ${g.on.map(say).join(', ')}`)
        .join('\n') + (l.length > 20 ? `\nand ${l.length - 20} more` : ''),
    self = a ? ofName(a) : [],
    isA = n => self.includes(n);
  // “do A and B share an address?”
  if (b) {
    const other = ofName(b),
      two = groups
        .filter(g => g.on.some(x => isA(x[0])) && g.on.some(x => other.includes(x[0])))
        .map(g => ({ ...g, on: g.on.filter(x => isA(x[0]) || other.includes(x[0])) })),
      none = [a, b].filter((n, k) => !(k ? other : self).some(x => has.get(x)?.size));
    return {
      t:
        (two.length
          ? `${G.nameOf(a)} and ${G.nameOf(b)} share ${an(thing)}:\n${lines(two)}`
          : none.length
            ? `No ${thing} is known for ${none.map(G.nameOf).join(' and ')}, so this cannot be said.`
            : `${G.nameOf(a)} and ${G.nameOf(b)} share no ${thing} on the graph.\n${[a, b].map(n => `${G.nameOf(n)}: ${[...has.get(n).values()].map(x => x.t).join('; ')}`).join('\n')}`) +
        leftOver(out),
      sure: !out.length && (two.length > 0 || !none.length),
      show: [a.id, b.id],
    };
  }
  // those that are asked about, and with whom each of them shares it: certainly or likely (2), or by a shared name only (1)
  const asked = mine.filter(n => !isA(n) || !a),
    withWhom = new Map();
  for (const g of groups)
    for (const [n, e] of g.on)
      for (const [o, f] of g.on)
        if (o !== n && (!a || isA(o)) && !ofName(n).includes(o))
          withWhom.set(n, Math.max(withWhom.get(n) || 0, Math.min(e?.c ?? 3, f?.c ?? 3) > 1 ? 2 : 1));
  const blank = asked.filter(n => !has.get(n).size),
    blankText = blank.length ? `\nFor ${num(blank.length)} of the ${num(asked.length)} no ${thing} is known: ${some(blank)}` : '',
    self0 = a && !self.some(n => has.get(n)?.size);
  if (!known.length || self0)
    return {
      t: self0
        ? `No ${thing} of ${G.nameOf(a)} is known on the graph, so this cannot be said.${nobody(out)}`
        : `No ${thing} is known for any of the ${plural(asked.length, 'item')} asked about, so this cannot be said.${nobody(out)}`,
      sure: false,
    };
  const yes = asked.filter(n => withWhom.get(n) === 2),
    maybe = asked.filter(n => withWhom.get(n) === 1),
    withA = a ? ` with ${G.nameOf(a)}` : '';
  if (not.length) {
    const alone = asked.filter(n => has.get(n).size && !withWhom.has(n));
    return {
      t:
        (alone.length
          ? `${num(alone.length)} of ${num(asked.length)} ${who} on the graph ${alone.length === 1 ? 'shares' : 'share'} no ${thing}${a ? withA : ' with another one there'}` +
            (count
              ? '.'
              : `:\n${alone
                  .slice(0, 60)
                  .map(n => `${G.nameOf(n)}: ${[...has.get(n).values()].map(x => x.t).join('; ')}`)
                  .join('\n')}${alone.length > 60 ? `\nand ${alone.length - 60} more` : ''}`)
          : `All ${who} on the graph whose ${thing} is known share it${a ? withA : ' with another one'}.`) +
        (maybe.length ? `\nFor ${num(maybe.length)} only a shared name says so, which proves nothing: ${some(maybe)}` : '') +
        blankText +
        leftOver(out),
      // whoever has none that is known may share one all the same
      sure: !out.length && !blank.length && !maybe.length,
      show: alone.map(n => n.id),
    };
  }
  const shown = a ? groups.filter(g => g.on.some(x => isA(x[0]))) : groups;
  return {
    t:
      (count
        ? `${num(yes.length)} of ${num(asked.length)} ${who} on the graph ${yes.length === 1 ? 'shares' : 'share'} ${an(thing)}${a ? withA : ' with another one'}.${maybe.length ? ` For ${num(maybe.length)} more only a shared name says so.` : ''}`
        : shown.length
          ? `${a ? `${G.nameOf(a)} shares ${an(thing)} with others` : `These ${who} on the graph share ${an(thing)}`}:\n${lines(shown)}`
          : `No ${who} on the graph share ${an(thing)}${withA}. Only what has been looked up is known here.`) +
      (ks.length && (count || !shown.length) ? blankText : '') +
      leftOver(out),
    sure: !out.length && (!count || !maybe.length),
    show: shown.flatMap(g => g.on.map(([n]) => n.id)),
  };
}
const nodesOf = ids => ids.map(node).filter(Boolean);
/* Details whose value is a date, also when it is only a year. Any other number may be anything. */
const DATED =
  /\b(?:born|died|founded|registered|since|date|expires?|closed|created|first|last|newest|oldest|updated|changed|published|reported|from|until|ended|started|dissolved|seen|listed|filed|archived|built)\b/i;
const dateIn = (k, v) => {
  const d = firstDay(v)?.from;
  return d && (DATED.test(k) || !/^\d{4}$/.test(String(v).trim())) ? d : null;
};
/* What people say for what stands in the details in other words. */
const SAYS = {
  created: 'registered founded since',
  started: 'registered founded since first',
  begin: 'registered founded since first',
  opened: 'founded since',
  made: 'founded built',
  old: 'registered founded incorporated born built created since',
  birth: 'born',
  registration: 'registered',
  creation: 'created registered founded since',
  foundation: 'founded',
  establish: 'founded registered since',
  incorporated: 'registered founded',
  death: 'died',
  expiry: 'expires',
  expire: 'expires',
  end: 'expires until closed ended',
  hacked: 'breached',
  leaked: 'breached',
  renewed: 'changed',
  updated: 'changed',
};
/** All dates of an item: [{ k: what happened, v: the date as it is written, at }], from its details and its links. */
function datesOf(n) {
  const out = Object.entries(n.facts).flatMap(([k, v]) => {
    const d = dateIn(k, v);
    return d ? [{ k, v: String(v), at: d.at }] : [];
  });
  for (const e of M.c.edges) {
    if (e.gone || (e.a !== n.id && e.b !== n.id)) continue;
    const o = node(e.a === n.id ? e.b : e.a),
      from = e.facts?.From,
      to = e.facts?.Until,
      own = o?.kind === 'event' || o?.kind === 'document' ? o.facts.Date : '',
      text =
        (own && own + (o.facts.Until ? ` until ${o.facts.Until}` : '')) || [from, to && `until ${to}`].filter(Boolean).join(' '),
      d = firstDay(own || from || to)?.from;
    if (d) out.push({ k: line(e) + doubt(e), v: String(text), at: d.at, e });
  }
  return out.sort((a, b) => a.at - b.at);
}
/* Other ways to ask when something was. “How old is it?” asks for its beginning. */
const AGE = / (?:how old|(?:what|which) age|age of|how long .*(?:exist\w*|around|online)) /,
  DAY = / (?:when|(?:what|which) (?:is the |was the )?(?:year|date|day)|(?:date|year) (?:of|when)) /,
  ASKS = /^(?:year|date|day|age|long|old|exist\w*|around|online|since)$/;
/** “When was it registered?” and “How old is it?” */
function dated(s, inQ, ks, cond) {
  const age = AGE.test(s);
  if (!age && !DAY.test(s)) return null;
  const it =
      !inQ.length && M.sel.size === 1 && / (?:it|he|she|they|this|that) /.test(s) ? [node([...M.sel][0])] : inQ.slice(0, 1),
    of = it.length ? ofName(it[0]) : ks.length ? M.c.nodes.filter(n => ks.includes(n.kind)) : [],
    want = [...(age ? ['old'] : []), ...[...cond.w, ...cond.off].filter(x => !ASKS.test(x))],
    // “old” is no word to look for: an “old copy” says nothing about the age
    fits = (x, w) =>
      [...(w === 'old' ? [] : [w]), ...(SAYS[w] || SAYS[stem(w)] || '').split(' ')].some(y => y && holds(textOf([x.k]), y)),
    // with two items, only what joins them answers it
    between = x => inQ.length < 2 || (x.e && ofName(inQ[1]).some(o => [x.e.a, x.e.b].includes(o.id))),
    say = x => `${x.k}: ${x.v}`;
  if (!of.length || (!it.length && !want.length)) return null;
  const all = of.map(n => [n, datesOf(n)]),
    found = all
      .map(([n, l]) => [n, l.filter(x => between(x) && !(age && x.e) && want.every(w => fits(x, w)))])
      .filter(x => x[1].length);
  if (found.length)
    return {
      t:
        found
          .sort((a, b) => a[1][0].at - b[1][0].at)
          .slice(0, 60)
          .map(([n, l]) => (it.length ? `${G.nameOf(n)}\n${l.map(say).join('\n')}` : `${G.nameOf(n)}, ${l.map(say).join('; ')}`))
          .join('\n') + leftOver(inQ.slice(2).map(n => n.label)),
      sure: inQ.length < 3 && (it.length > 0 || found.length === of.length),
      show: found.map(x => x[0].id),
    };
  const other = all.flatMap(x => x[1]);
  return {
    t: `${age ? `Nothing on the graph says how old ${it.length ? `${G.nameOf(it[0])} is` : 'they are'}` : `Nothing on the graph says when ${it.length ? `this happened to ${G.nameOf(it[0])}` : 'that happened'}${want.length ? ` (${quote(want)})` : ''}`}.${
      it.length && other.length
        ? ` These dates are known:\n${other.slice(0, 20).map(say).join('\n')}`
        : ' It may not have been looked up.'
    }`,
    sure: false,
    show: it.map(n => n.id),
  };
}
/* How sure links are, in the words of a question: the levels that are meant, and for “not …” all others. The words of the app come first:
   “not confirmed” is what rests on a shared name. */
const SURE = [
  [/ (?:unconfirmed|not confirmed|doubtful) /, [1]],
  [
    / (?:(?:only |just )?(?:a )?name match(?:es)?|match(?:es|ed)? by name(?: only)?|(?:share|by) (?:only )?(?:a |the |their )?(?:same )?name(?: only)?) /,
    [1],
  ],
  [/ (?:unsure|uncertain|not certain|not sure) /, [1, 2]],
  [/ likely /, [2]],
  [/ (?:certain|sure|confirmed) /, [3]],
];
/** “Which items are only name matches?” and “Which links are certain?” */
function howSure(s, ks, count, cond) {
  const [re, set_] = SURE.find(x => x[0].test(s)) || [];
  if (!re) return null;
  const left = s.replace(re, ' | '),
    // “not only name matches”, “not likely”
    not = / (?:not|no|never|without) (?:\p{L}+ )?\| /u.test(left),
    levels = not ? [1, 2, 3].filter(x => !set_.includes(x)) : set_,
    gone = new Set([...words(re.exec(s)[0]).split(' '), 'not']),
    out = [...cond.w, ...cond.off].filter(x => !gone.has(x) && !/^(?:only|just)$/.test(x));
  if (/ (?:links|link|connections|connection) /.test(s)) {
    const l = M.c.edges.filter(e => levels.includes(e.c)).sort((x, y) => x.c - y.c),
      one = l.length === 1,
      say = {
        1: one ? 'rests on a shared name only' : 'rest on a shared name only',
        2: one ? 'is likely' : 'are likely',
        3: one ? 'is certain' : 'are certain',
      },
      text =
        levels.length > 1
          ? `${one ? 'is' : 'are'} ${levels.includes(3) ? 'more than a name match' : 'not certain'}`
          : say[levels[0]];
    return {
      t: `${num(l.length)} of ${plural(M.c.edges.length, 'link')} ${text}.${
        l.length && !count
          ? '\n' +
            l
              .slice(0, 60)
              .map(e => line(e) + (levels.length > 1 ? doubt(e) : ''))
              .join('\n')
          : ''
      }${l.length > 60 && !count ? `\nand ${l.length - 60} more` : ''}${leftOver(out)}`,
      sure: !out.length,
      show: [...new Set(l.flatMap(e => [e.a, e.b]))],
    };
  }
  if (!set_.includes(1)) return null;
  const set = G.unsure(),
    of = M.c.nodes.filter(n => !ks.length || ks.includes(n.kind)),
    l = of.filter(n => set.has(n.id) === !not),
    by = n => M.c.edges.find(e => e.c === 1 && (e.a === n.id || e.b === n.id)),
    such = ks.length ? 'such item' : 'item',
    names = l
      .slice(0, 60)
      .map(n => (!not && by(n) ? line(by(n)) : G.nameOf(n)))
      .join('\n');
  return {
    t:
      (not
        ? `${num(l.length)} of ${plural(of.length, such)} ${l.length === 1 ? 'hangs' : 'hang'} on more than a shared name:\n${names}`
        : l.length
          ? `${plural(l.length, 'item hangs', 'items hang')} on a shared name only, so ${l.length === 1 ? 'it' : 'each'} may be somebody or something else:\n${names}`
          : `No ${such} on the graph hangs on a shared name only.`) +
      (l.length > 60 ? `\nand ${l.length - 60} more` : '') +
      leftOver(out),
    sure: !out.length,
    show: l.map(n => n.id),
  };
}
/** Questions about the open graph that are answered without Claude, with names that are on it. */
export function examples() {
  const l = M.c.nodes,
    top = G.byLinks(),
    out = [];
  if (l.length < 2) return out;
  if (M.c.edges.length) out.push('What has the most links?');
  const many = k => l.filter(n => n.kind === k).length;
  if (many('domain') > 1 && many('ip')) out.push('Which websites share an address?');
  for (const k of ['Registered', 'Founded', 'Born', 'First seen']) {
    const n = top.find(n => n.facts[k] && n.label.length < 40 && named(n.label).length === 1);
    if (n) {
      out.push(`When was ${n.label} ${k.toLowerCase()}?`);
      break;
    }
  }
  if (G.unsure().size) out.push('Which items are only name matches?');
  const a = top.find(n => n.label.length < 40),
    b = a && top.find(n => n !== a && n.label.length < 40 && !G.linked(a.id).has(n.id) && chain(a, n, 1));
  if (b) out.push(`How are ${a.label} and ${b.label} connected?`);
  const k = [...new Set(l.map(n => n.kind))].sort((x, y) => many(y) - many(x))[0];
  if (many(k) > 1 && namesOf(k)[1]) out.push(`Which ${namesOf(k)[1]} are there?`);
  return out.filter(q => plain(q)?.sure !== false && plain(q)).slice(0, 6);
}
/** The names of some items as the end of a sentence. */
const some = l =>
  (l.slice(0, 20).map(G.nameOf).join('; ') + (l.length > 20 ? ` and ${num(l.length - 20)} more` : '')).replace(/\.?$/, '.');
/** What is said about places that stand in the name of a source only. */
const fromText = (l, spot) =>
  l
    .map(
      ([x, srcs, n]) =>
        ` ${quote([x])} stands only in the name of ${srcs.length > 1 ? `${srcs.length} sources` : 'a source'}, ${srcs.slice(0, 3).join(', ')}${srcs.length > 3 ? ' …' : ''}, for ${num(n)} of them.` +
        (isPlace(x) || spot.has(x) ? ` That does not say where ${n === 1 ? 'this one is' : 'they are'}.` : ''),
    )
    .join('');
/** The items that name a place, but not as their own. */
const passingText = (l, said, more) =>
  l.length
    ? `\n${num(l.length)}${more ? ' more' : ''} ${l.length === 1 ? 'mentions' : 'mention'} ${said} in another way, for example in a name or a job, and that does not say that ${l.length === 1 ? 'this one is' : 'they are'} there: ${some(l)}`
    : '';
/** Whether a question asks what is in, from or near this place. */
const placed = (s, n) => [' in ', ' from ', ' near '].some(x => ['', 'the '].some(y => s.includes(`${x}${y}${words(n.label)} `)));
/* Why an item only may be in a place. */
const DOUBT = {
  '': 'What is written there can mean a US state or a country',
  province: 'The letters there can mean a state or province, or another place',
  twin: 'There is also a town of that name somewhere else, and nothing says which of them is meant',
  capital: '“Washington” can be the US state or the capital, Washington, DC',
  town: 'Only the town is written there, and not the country or state',
  part: 'It is in New York City, and nothing says in which part of it',
  land: 'The town has the name of the country or state around it, and nothing says which of them is meant',
};
/** What one item has of a kind in its details: “Address: 1 High Street”. word: how the question calls the kind. */
const detailsOf = (n, word, kind) =>
  ofName(n).flatMap(x =>
    Object.entries(x.facts)
      .filter(([k]) => detailIs(word, kind)(k))
      .map(([k, v]) => `${k}: ${v}`),
  );
/** Where one item is, in the words of its details and links. born: where it was born. */
const whereIs = (n, born) => {
  const read = reader();
  return ofName(n).flatMap(x =>
    (born ? read(x).birth : read(x).home).places
      .filter(p => (p[0] !== x || p[1]) && (landIn(p) || (placeIn(p) && !firstDay(p[2]))))
      .map(([o, k, v, rel]) => (o === x ? `${k}: ${v}` : k ? `${G.nameOf(o)}, ${k}: ${v}` : `${G.nameOf(x)} ${rel} ${v}`)),
  );
};
/**
 * What the graph says about one item: what was asked for, or everything. cond: as conditions() gives it, asked: somebody is asked for,
 * also without the word “who”, as in “which company built it”.
 */
function oneThing(s, one, cond, asked = false) {
  const has = re => re.test(s),
    l = ofName(one).slice(0, 4),
    tell = n => {
      const e = M.c.edges.filter(x => x.a === n.id || x.b === n.id);
      return [
        // not “from”: a person whom a register in Norway names need not be from Norway
        `${G.nameOf(n)} (${kindWord(n.kind)}). Source: ${G.sources(n)
          .map(x => (x === 'You' ? 'you' : x))
          .join(', ')}.`,
        ...Object.entries(n.facts).map(([k, v]) => `${k}: ${v}`),
        ...e.slice(0, 30).map(x => line(x) + doubt(x)),
        e.length > 30 && `and ${e.length - 30} more links`,
        n.note && 'Your note: ' + n.note,
      ]
        .filter(Boolean)
        .join('\n');
    };
  // “who owns it”: a question about one thing is not answered with everything that is known
  const who = asked || has(/ (?:who|whom|whose) /),
    where = has(/ where /),
    how = has(/ how /),
    said = [...cond.w, ...cond.off].filter(
      x =>
        !/^(?:knows?|known|details?|info|information|facts?|everything|happened)$/.test(x) ||
        // “who knows her” asks for a link, “what do you know about her” for everything
        (who && /^knows?$/.test(x) && !has(/ about /)),
    ),
    // “whose ship is it” asks for the owner
    want = said.length || !has(/ whose /) ? said : ['owner'],
    // a detail or link that is called that, and apart from it those that only have the word in them: “old” in “old copy”
    hits = l.flatMap(n =>
      want.flatMap(x => [
        ...(who ? doers(n, x) : []),
        ...Object.entries(n.facts)
          .filter(([k]) => holds(textOf([bareKey(k)]), x))
          .map(([k, v]) => [`${k}: ${v}`, isHead(bareKey(k), x), x, who ? namesOne(k, v) : !(where || how) || !mute(v)]),
        ...[...(told(s, n, x)?.values() || [])].map(e => [
          line(e) + doubt(e),
          isHead(e.label, x) || OWN_WORD.test(x),
          x,
          !who || isOne(e, n),
        ]),
      ]),
    ),
    called = hits.filter(x => x[1]),
    exact = called.filter(x => x[3]),
    text = h => [...new Set(h.map(x => x[0]))].slice(0, 30).join('\n'),
    unsaid = want.filter(x => !OWN_WORD.test(x) && !exact.every(h => h[2] === x || holds(textOf([h[0]]), x)));
  if (want.length && hits.length)
    return {
      t:
        (exact.length
          ? text(exact)
          : called.length
            ? `${who ? 'Nobody is named for that on the graph' : `The graph does not say ${where ? 'where' : 'how'}`}. It only says:\n${text(hits)}`
            : `Nothing on the graph says just that about ${G.nameOf(one)}. These come nearest:\n${text(hits)}`) +
        (exact.length ? leftOver(unsaid) : ''),
      sure: exact.length > 0 && !unsaid.length,
      show: l.map(n => n.id),
    };
  return {
    t: `${want.length ? `Nothing on the graph says ${quote(want)} about ${G.nameOf(one)}. What is known:\n\n` : ''}${l.map(tell).join('\n\n')}`,
    sure: !want.length,
    show: l.map(n => n.id),
  };
}
/** Answers a simple question: { t: text, sure, show: ids to select }, or null when it needs written analysis. */
export function plain(question) {
  const { q, either } = spellOut(inFull(question)),
    a = plainOne(q);
  if (!a || !either.length) return a;
  return {
    ...a,
    t: a.t + either.map(c => `\n“${c}” can mean ${codeMeans(c).join(' or ')}, so this is about both.`).join(''),
    sure: false,
  };
}
function plainOne(q) {
  const a = worked(q);
  // whatever was worked out: the opposite of what was asked for is never a full answer
  if (!a?.sure || a.turned || !M.c.nodes.length) return a;
  const left = spaced(named(q).reduce((x, n) => x.replaceAll(` ${words(n.label)} `, ' '), spaced(q)))
    .split(' ')
    .filter(x => NOT.test(x));
  return left.length ? { ...a, t: a.t + leftOver([...new Set(left)]), sure: false } : a;
}
function worked(q) {
  const s = spaced(q),
    has = re => re.test(s),
    nodes = M.c.nodes,
    hid = nodes.filter(n => n.hide).length,
    also = hid ? ` ${plural(hid, 'hidden item is', 'hidden items are')} counted too.` : '';
  if (!nodes.length) return { t: 'The graph is empty.', sure: true };
  const count = has(/ (how many|number of|count) /),
    list = has(/^ (list|show|which|name|what) /) || has(/ (list|show) (all|me|the) /),
    // a kind word that is part of an item's own name does not ask for the kind
    without = l =>
      plainly(
        l.reduce((x, n) => x.replaceAll(' ' + words(n.label) + ' ', ' '), s),
        q,
      ),
    names0 = named(q),
    ks = kindsIn(without(names0)),
    k = ks.length > 0,
    thing = has(/ (item|items|things|nodes) /),
    // “in Norway” asks where they are, also when Norway is an item itself
    most = has(MOST),
    spots =
      most || ((count || list) && (k || thing)) ? names0.filter(n => /^(?:place|country)$/.test(n.kind) && placed(s, n)) : [],
    inQ = names0.filter(n => !spots.includes(n)),
    rest = without(inQ),
    kindWords = new Set(ks.flatMap(namesOf)),
    asked = askedSources(s),
    cond = {
      ...conditions(
        placeNames(
          sourced(spots.reduce(placeItem, rest), asked)
            .split(' ')
            .filter(x => !kindWords.has(x))
            .join(' '),
        ),
        spots.map(n => words(n.label)),
      ),
      asked,
    },
    // “women” is a part of the people: which of them is hardly ever written down
    part = cond.w.filter(x => PARTS.has(x) && ks.includes(KIND.get(x)) && !/^subdomain/.test(x)),
    ofKind = k ? ` of the ${ks.length > 1 ? 'kinds' : 'kind'} ${ks.map(x => `“${kindWord(x)}”`).join(' and ')}` : '';
  const own = sharing(rest, inQ, count) || dated(s, inQ, ks, cond) || howSure(s, ks, count, cond);
  // these three know what “not” means
  if (own) return { ...own, turned: true };
  if (
    (inQ.length > 1 && !((count || list) && k)) ||
    (has(/ (connect|connected|link|linked|path|between|chain) /) && M.sel.size === 2 && !has(/ (most|many) /) && !k)
  ) {
    // of several items with one name, the ones that are joined are meant
    const pairs = inQ.length > 1 ? all2(inQ[0], inQ[1]) : [[...M.sel].map(node)],
      // one over a shared name is only given when there is no other, however long that is
      way = [2, 1].map(least => pairs.map(([a, b]) => [a, b, chain(a, b, least)]).find(x => x[2])).find(Boolean),
      [a, b, p] = way || pairs[0],
      // “is A older than B?”, “is Ann the director of Acme?”: a word counts when the chain says it
      said = textOf((p || []).map(line)),
      out = [
        ...[...cond.w, ...cond.off].filter(x => !WEAK.has(x) && !/^(?:between|chain|path|way|route)$/.test(x) && !holds(said, x)),
        ...inQ.slice(2).map(n => n.label),
      ];
    if (!p) return { t: `No chain of links joins ${G.nameOf(a)} and ${G.nameOf(b)}.${leftOver(out)}`, sure: !out.length };
    const weak = Math.min(...p.map(e => e.c)) < 2;
    return {
      t:
        `${plural(p.length, 'step')}${weak ? ', not confirmed' : ''}:\n${p.map(e => line(e) + doubt(e)).join('\n')}` +
        (weak
          ? `\nThis chain rests on a shared name, which proves nothing. No other links join ${G.nameOf(a)} and ${G.nameOf(b)}.`
          : '') +
        leftOver(out),
      sure: !weak && !out.length,
      show: [a.id, b.id],
    };
  }
  const all = k ? nodes.filter(n => ks.includes(n.kind)) : nodes;
  if (most) {
    const c = {
        ...cond,
        w: cond.w.filter(x => !/^(key|player|players|best)$/.test(x)),
        off: cond.off.filter(x => !/^(most|important|central)$/.test(x)),
      },
      { l: fit, used, no, from, passing, open } = narrow(all, c),
      l = used.length ? fit : all,
      out = [...no, ...c.off],
      // “most linked to Acme”: the links are counted for each item, and not for two
      left = [out.length && quote(out), ...inQ.map(n => `“${n.label}”`)].filter(Boolean).join(', ');
    if (!l.length)
      return {
        t: `This was not answered. There are ${plural(all.length, 'item')}${ofKind}, but nothing says that one of them fits ${quote(used)}.${passingText(passing, quote(used))}`,
        sure: false,
        show: passing.map(n => n.id),
      };
    return {
      t:
        (used.length || k
          ? `Of the ${plural(l.length, 'item')}${ofKind}${used.length ? ` that mention ${quote(used)}` : ''}:\n`
          : '') +
        G.byLinks(l)
          .slice(0, 6)
          .map((n, i) => `${i + 1}. ${G.nameOf(n)}, linked to ${plural(G.linked(n.id).size, 'item')}`)
          .join('\n') +
        (left ? `\nNot used, because it cannot be counted: ${left}.${fromText(from, c.spot)}` : '') +
        passingText(passing, quote(used), true),
      sure: !left && !part.length && !open,
    };
  }
  if (count && !k && has(/ (links|link|connections|connection|ties) /)) {
    if (inQ.length === 1) {
      const e = M.c.edges.filter(x => x.a === inQ[0].id || x.b === inQ[0].id),
        out = [...cond.w.filter(x => !WEAK.has(x)), ...cond.off];
      return {
        t: `${G.nameOf(inQ[0])} has ${plural(e.length, 'link')} to ${plural(G.linked(inQ[0].id).size, 'item')}.${out.length ? ` Not used: ${quote(out)}.` : ''}`,
        sure: !out.length,
        show: [inQ[0].id],
      };
    }
    // the name of a source is no place
    const text = (e, x) =>
        textOf([
          line(e),
          e.note,
          ...Object.entries(e.facts || {}).flat(),
          ...(cond.spot.has(x) || isPlace(x) ? [] : G.sources(e)),
        ]),
      w = cond.w.filter(
        x => !/^(certain|sure|name|match|matches)$/.test(x) && (!WEAK.has(x) || M.c.edges.some(e => holds(text(e, x), x))),
      ),
      l = w.length
        ? M.c.edges.filter(e =>
            w.every(x => {
              const t = text(e, x);
              return holds(t, x) || orsOf(x).some(o => partsOf(o).every(y => t.t.includes(` ${y} `)));
            }),
          )
        : M.c.edges,
      c = k => l.filter(e => e.c === k).length;
    return {
      t:
        `${plural(l.length, 'link')}${w.length ? ` ${l.length === 1 ? 'mentions' : 'mention'} ${quote(w)}` : ''}: ${c(3)} certain, ${c(2)} likely, ${c(1)} resting on a shared name only.` +
        (cond.off.length ? ` Not used: ${quote(cond.off)}.` : ''),
      sure: !cond.off.length && (!w.length || l.length > 0),
    };
  }
  if ((count || (list && (k || thing))) && (k || thing || (inQ.length < 1 && !cond.w.length))) {
    // each item that is named is a condition: linked to it, or, for a place, linked to it or in its text
    let l = all;
    const text = reader(),
      near = inQ.map(n => {
        const ns = ofName(n),
          land = n.kind === 'country' || n.kind === 'place',
          here = countryOf(n.label),
          says = x =>
            here ? inLand({ ...text(x), ...text(x).from }, here) === THERE : text(x).named.t.includes(` ${words(n.label)} `);
        l = l.filter(x => ns.some(o => G.linked(o.id).has(x.id)) || (land && !ns.includes(x) && says(x)));
        return `${land ? 'linked to or mentioning' : 'linked to'} ${ns.length > 1 ? `one of the ${ns.length} items called ${n.label}` : n.label}`;
      }),
      base = l.length,
      where = near.length ? ' ' + near.join(' and ') : ' on the graph',
      // “Which companies are linked?” asks for more than the companies
      bare = !near.length && !cond.w.length && has(/ (linked|connected|related|ties|tied) /) ? ['linked'] : [],
      off = [...cond.off, ...bare],
      {
        l: fit,
        used,
        no,
        let: loose,
        turned,
        may,
        passing,
        open,
        from,
        said,
        why: doubtOf,
        by,
      } = narrow(l, cond, text, v => (inQ.length === 1 ? told(s, inQ[0], v) : null)),
      names = (l, one = G.nameOf) =>
        list && l.length ? '\n' + l.slice(0, 60).map(one).join('\n') + (l.length > 60 ? `\nand ${l.length - 60} more` : '') : '';
    const nots = off.filter(x => NOT.test(x)),
      turn = nots.length === 1 && off.length === 1;
    // “which companies are not linked to Acme?”
    if (turn && near.length && !cond.w.length) {
      const self = inQ.flatMap(ofName),
        rest = all.filter(n => !l.includes(n) && !self.includes(n));
      return {
        t: `${num(rest.length)} of ${plural(all.filter(n => !self.includes(n)).length, 'item')}${ofKind} on the graph ${rest.length === 1 ? 'is' : 'are'} not ${near.join(' and ')}.${names(rest)}`,
        sure: true,
        turned: true,
        show: rest.map(n => n.id),
      };
    }
    // “which items are not linked?”
    if (turn || (nots.length === 1 && bare.length)) {
      if (!near.length && !cond.w.length && has(/ (?:linked|connected|links?|connections?|ties|tied) /)) {
        const rest = l.filter(n => !G.linked(n.id).size);
        return {
          t: `${num(rest.length)} of ${plural(base, 'item')}${ofKind}${where} ${rest.length === 1 ? 'has' : 'have'} no link to another one.${names(rest)}`,
          sure: true,
          turned: true,
          show: rest.map(n => n.id),
        };
      }
    }
    // “what is the address of Acme?” is in its details more often than an item of its own
    const asWord =
        inQ.length === 1 && ks.length === 1 && !cond.w.length && !off.length && s.split(' ').find(x => KIND.get(x) === ks[0]),
      own = asWord ? detailsOf(inQ[0], asWord, ks[0]) : [];
    if (own.length)
      return {
        t: `${G.nameOf(inQ[0])}\n${own.join('\n')}${base ? `\n${plural(base, 'item')}${ofKind}${where}.${names(l)}` : ''}`,
        sure: true,
        show: [inQ[0].id, ...l.map(n => n.id)],
      };
    if (!base && asWord && / (?:of|for|s|have|has) /.test(rest) && !has(/ (?:linked|connected|related|ties|tied) /))
      return {
        t: `The graph does not say the ${asWord} of ${G.nameOf(inQ[0])}. It may not have been looked up.`,
        sure: false,
        show: [inQ[0].id],
      };
    // “which company built Ocean Star?” asks who built it. That no company is linked to it is no answer
    if (
      inQ.length === 1 &&
      !count &&
      cond.w.length &&
      !cond.here.size &&
      !off.length &&
      !fit.length &&
      !may.length &&
      ks.length &&
      ks.every(x => x === 'person' || x === 'org') &&
      !has(/ (?:linked|connected|related|ties|tied) /)
    ) {
      const a = oneThing(s, inQ[0], cond, true);
      if (!base || a.sure) return a;
    }
    if (!base || (!cond.w.length && !off.length))
      return {
        t: `${plural(base, 'item')}${ofKind}${where}.${near.length ? '' : also}${names(l)}${leftOver(nots)}`,
        sure: !nots.length,
        show: l.map(n => n.id),
      };
    const isSpot = x => isPlace(x) || cond.spot.has(x),
      them = base === 1 ? 'it' : 'them',
      // “born in Norway”, and nothing is known about Norway: those that were born are no answer
      lost = no.some(x => cond.here.has(x) && isSpot(x)) && !used.some(isSpot);
    // “which companies are not in Norway?”: the others, and that nothing says it of them does not prove the opposite
    if (turn && !near.length && cond.w.length === 1 && used.length === 1 && !lost) {
      const no = new Set([...fit, ...may, ...passing]),
        rest = l.filter(n => !no.has(n)),
        silent = isSpot(used[0]) ? rest.filter(n => !text(n).home.lands.size) : rest,
        maybe = [...may, ...passing];
      return {
        t:
          `${num(rest.length)} of ${plural(base, 'item')}${ofKind}${where} ${rest.length === 1 ? 'does' : 'do'} not mention ${said}.${names(rest)}` +
          (silent.length
            ? `\n${isSpot(used[0]) ? `For ${num(silent.length)} of them nothing says where ${silent.length === 1 ? 'it is' : 'they are'}, so this is not certain.` : 'That nothing says it does not prove the opposite.'}`
            : '') +
          (maybe.length ? `\n${num(maybe.length)}${rest.length ? ' more' : ''} may or may not belong here: ${some(maybe)}` : ''),
        sure: !silent.length && !maybe.length && !part.length,
        turned: true,
        show: rest.map(n => n.id),
      };
    }
    // with more than one condition nobody can tell which of them “not” belongs to
    if (!used.length || lost || nots.length || (!fit.length && !may.length)) {
      const noBoth = no.filter(x => x.includes(', ')),
        noWord = no.filter(x => !x.includes(', ')),
        why = [
          passing.length > 0 && `nothing says that ${base === 1 ? 'it' : 'one of them'} is in ${quote(used.filter(isSpot))}`,
          noWord.length > 0 && `nothing about ${them} mentions ${quote(noWord)}`,
          // the town may be there, and then in another country
          noBoth.length > 0 && `nothing says that ${base === 1 ? 'it' : 'one of them'} is in ${noBoth.map(quoted).join(' or ')}`,
          // a verb alone: the links that there are do not say it
          !no.length && !used.length && loose.length > 0 && `nothing about ${them} says ${quote(loose)}`,
          !no.length && !passing.length && used.length > 1 && `none of them mentions all of ${quote(used)}`,
          turned.length > 0 && `the links say ${quote(turned)} only the other way round`,
          off.length > 0 && `${quote(off)} cannot be worked out by counting`,
        ].filter(Boolean);
      return {
        t: `This was not answered. There ${base === 1 ? 'is' : 'are'} ${plural(base, 'item')}${ofKind}${where}, but ${why.join(', and ') || 'the question cannot be worked out by counting'}.${fromText(from, cond.spot)} The details may use other words, or it may not have been looked up.${passingText(passing, said)}`,
        sure: false,
        show: passing.map(n => n.id),
      };
    }
    const left = [...no, ...turned, ...off],
      // the links themselves show which way round it is
      say = n => (by.has(n.id) ? line(by.get(n.id)) : G.nameOf(n)),
      link = used.every(x => !countryOf(x)) && fit.length > 0 && fit.every(n => by.has(n.id)),
      // the names of sources are not searched for a place
      where2 = used.every(isSpot) ? 'name, details or links' : 'name, details, links or sources',
      // the only part of a kind that can be worked out from the name
      subs = used.length === 1 && /^subdomain/.test(used[0]);
    return {
      t:
        (!fit.length && used.every(isSpot)
          ? base === 1
            ? `The only item${ofKind}${where} is not in ${said} for sure.`
            : `None of the ${plural(base, 'item')}${ofKind}${where} is in ${said} for sure.`
          : `${num(fit.length)} of ${plural(base, 'item')}${ofKind}${where} `) +
        (!fit.length && used.every(isSpot)
          ? ''
          : subs
            ? `${fit.length === 1 ? 'is a part' : 'are parts'} of another website, such as www.example.org of example.org.`
            : link && used.length === 1
              ? `${fit.length === 1 ? 'has a link that says' : 'have a link that says'} ${said}.`
              : `${fit.length === 1 ? 'mentions' : 'mention'} ${said} in the ${where2}.`) +
        (left.length
          ? ` Not used, because nothing was found for it or it cannot be searched: ${quote(left)}.${fromText(from, cond.spot)}`
          : '') +
        (part.length && !left.some(x => part.includes(x))
          ? ` The graph hardly ever says such a thing, so there may be more ${quote([part[0]])}.`
          : '') +
        (near.length ? '' : also) +
        names(fit, say) +
        Object.keys(DOUBT)
          .map(d => [DOUBT[d], may.filter(n => doubtOf(n) === d)])
          .filter(x => x[1].length)
          .map(([d, l]) => `\n${num(l.length)}${fit.length ? ' more' : ''} may belong here. ${d}: ${some(l)}`)
          .join('') +
        passingText(passing, said, fit.length + may.length > 0),
      // when some words had to be left out, or nobody can tell what is meant, this is only part of an answer
      sure: !left.length && !part.length && !may.length && !open,
      show: fit.map(n => n.id),
    };
  }
  if (inQ.length === 1 && has(/ where /) && [...cond.w, ...cond.off].every(x => PLACED.test(x) || x === 'born')) {
    const born = cond.w.includes('born'),
      l = [...new Set(whereIs(inQ[0], born))];
    return {
      t: l.length
        ? `${G.nameOf(inQ[0])}\n${l.slice(0, 20).join('\n')}`
        : `Nothing on the graph says where ${G.nameOf(inQ[0])} ${born ? 'was born' : 'is'}. It may not have been looked up.`,
      sure: l.length > 0,
      show: [inQ[0].id],
    };
  }
  return inQ.length === 1 && has(/ (what|who|whom|whose|tell|know|known|about|is|details) /) ? oneThing(s, inQ[0], cond) : null;
}
const ITEMS = 700,
  LINKS = 1500;
/** What brief() has to leave out of a large case, in words, or ''. */
export const briefCut = (c = M.c) =>
  c.nodes.length > ITEMS || c.edges.length > LINKS
    ? `This case is large: only the ${Math.min(ITEMS, c.nodes.length)} most linked of ${c.nodes.length} items and ${Math.min(LINKS, c.edges.length)} of ${c.edges.length} links are read.`
    : '';
/** The case as text for an answer by Claude. */
export function brief() {
  const c = M.c,
    top = G.byLinks().slice(0, ITEMS),
    cut = briefCut(),
    unsure = G.unsure();
  return JSON.stringify({
    case: c.name || c.id,
    objective: c.objective,
    ...(cut && { incomplete: cut }),
    items: top.map(n => ({
      id: n.id,
      kind: n.kind,
      name: G.nameOf(n),
      ...(unsure.has(n.id) && { unconfirmed: true }),
      details: Object.fromEntries(Object.entries(n.facts).map(([k, v]) => [k, short(String(v), 260)])),
      note: n.note,
      source: G.sources(n).join(', '),
      ...(n.miss && Object.keys(n.miss).length && { 'could not be checked': Object.keys(n.miss) }),
    })),
    ...(unsure.size && {
      'about unconfirmed items':
        'Items marked unconfirmed only share a name with something in this case. They may be somebody else.',
    }),
    links: [...c.edges]
      .sort((a, b) => b.c - a.c)
      .slice(0, LINKS)
      .map(e => ({
        from: called(e.a),
        link: e.label,
        to: called(e.b),
        sure: G.sureOf(e).toLowerCase(),
        source: G.sources(e).join(', '),
        ...(e.gone && { 'no longer listed': true }),
        ...(e.note && { note: e.note }),
        ...e.facts,
      })),
  });
}
