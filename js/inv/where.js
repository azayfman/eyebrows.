import * as G from './model.js';
import { M, node } from './model.js';
import { STATES } from '../core/geo.js';
import {
  words,
  countryOf,
  codeOf,
  codeName,
  landNames,
  longerNames,
  alsoCalled,
  isProvince,
  regionsOf,
  townsNamed,
  townsCalled,
  townsFrom,
  withS,
  isSomewhere,
  inside,
  learned,
  dateIn as firstDay,
} from './kinds.js';
import { regionsCalled, regionsNamed, regionsSaid, isInRegion, saysRegion, saysOther } from './areas.js';
import { ruledOut, townsMeant, partsOfBritain, partOfTown } from './addresses.js';
import {
  ROAD,
  STREET,
  WHERE,
  NEAR,
  LAW,
  SPOKEN,
  ONLY_NAME,
  BIRTH,
  isWeb,
  USA,
  REGIONS,
  STATE,
  CITY,
  PROVINCES,
  STATE_NAMES,
  PROVINCE_NAMES,
  stateOf,
  provinceOf,
  areaOf,
  landOfArea,
  sizeOf,
  IN_BRITAIN,
  landOf,
  abroad,
  placeIn,
  TOWN_KEY,
  BY_LAW,
  lies,
  noStreets,
  isRoadName,
  isBehindStreet,
  townsBehind,
  hasName,
  SAINTS,
  BEHIND,
  BEFORE,
  JOINED,
  AT_RIVER,
  mainTown,
  bareTown,
  isTownLine,
  countriesWith,
  sitesOf,
  PART_OF,
  areaIn,
  landsIn,
  landIn,
} from './sites.js';
// Whether an item of a case is in the place that a question asks for, and how sure that is. What its details say is read in sites.js.

export const stem = w => (w.length > 5 ? w.replace(/(?:ies|ing|ed|es|s|y)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);
/** Words of several texts, each with a space around it, and their stems. */
export function textOf(list) {
  const raw = list.filter(x => x != null && x !== '').join(' | ');
  let t, stems;
  // worked out when a question needs them: most ask for little of what an item says
  return {
    raw,
    get t() {
      return (t ??= ` ${words(raw)} `);
    },
    get stems() {
      return (stems ||= new Set(this.t.split(' ').map(stem)));
    },
  };
}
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
 * and for places, where only values count and not the names of details: name: its name, unless that is a place itself · said: that one,
 * and its description · named: everything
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
    called = !/^(?:place|country|event)$/.test(n.kind),
    said = thing ? [!called && n.label, n.note, n.facts.Described] : [],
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
  let all = null;
  /** What those of the places say for which f(words of the detail or link) is true. */
  const part = f => {
    const l = places.filter(x => f(x[3]));
    if (all && l.length === places.length) return all;
    return { ...placesOf(l), sited: l.some(([o, k]) => (k ? NEAR.test(k) : o.kind === 'place' && o !== n)) };
  };
  return {
    own: textOf(own),
    far: textOf(far),
    web: textOf([n.url, ...facts.map(x => x[1]).filter(isWeb)]),
    by,
    name: textOf(thing && called ? [n.label] : []),
    said: textOf(said),
    named: textOf(named),
    from: (all = part(() => true)),
    home: part(x => !BIRTH.test(x) && !/^(?:nation|citizen)/i.test(x)),
    birth: { ...part(x => BIRTH.test(x)), name: textOf([]), said: textOf([]) },
  };
}
/** How sure it is that an item is where its name or its description says, when nothing else does: “Bank of China” may be anywhere. */
const byName = (t, has, asked, only) =>
  t.sited ? 0 : has(t.said) || (!asked && has(t.name)) ? THERE : has(t.name) ? (only('name'), MAY) : 0;
/** What some details say about a place, as about() has it. */
const placesOf = l => ({ places: l, at: textOf(l.map(placeIn)), lands: new Set(l.flatMap(landsIn)) });
const KEPT = new WeakMap(); // item -> { was: all that about() reads for it, as text, is: what it gave }
/** Gives a function that reads each item once: f(item) -> about(). What did not change since the last question is not read again. */
export function reader() {
  const ends = new Map(),
    read = new Map(),
    places = learned();
  for (const e of M.c.edges) for (const i of [e.a, e.b]) (ends.get(i) || ends.set(i, []).get(i)).push(e);
  return n => {
    if (read.has(n)) return read.get(n);
    const l = ends.get(n.id) || [],
      was = JSON.stringify([places, n, ...l.flatMap(e => [e, node(e.a === n.id ? e.b : e.a)])]);
    if (KEPT.get(n)?.was !== was) KEPT.set(n, { was, is: about(n, l) });
    read.set(n, KEPT.get(n).is);
    return read.get(n);
  };
}
/* Countries are written by name or by two letters, and the letters of a US state can be the same: DE is Germany and Delaware.
   How sure it is that an item is in a place: */
export const THERE = 2, // it says so, or the question only asks who mentions it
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
export function landFinder(land) {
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
      const { t, raw } = textOf([x]);
      return has({ raw, t: t.replace(road, ' |') });
    };
  // Georgia is a US state as well, and the question does not say which one it means
  if (at && !(s.either && s.prov)) return landOfArea(at) === land || (at === 'GA' && codeOf(land) === 'GE');
  if (!says(s.text)) return s.land === land;
  const parts = s.text.split(/\s*[,(|/]\s*/).filter(Boolean),
    last = bareTown(parts.at(-1)),
    // “Port of Spain” is a town somewhere else
    isFar = x => !landNames(land).includes(words(x)) && isSomewhere(x) && inside(x, land) !== true;
  if (!s.land && (isFar(last) || (parts.some(says) && parts.every(x => !says(x) || isFar(bareTown(x)))))) return false;
  if (says(parts.at(-1)) || s.land === land) return true;
  if (s.land)
    return (
      !!PART_OF[codeOf(s.land)]?.split(' ').includes(codeOf(land)) ||
      parts.some((x, i) => i && countryOf(x) === land && inside(bareTown(parts[i - 1]), land) === true)
    );
  return !isSomewhere(last) || inside(last, land) === true;
}
/** Whether an item is in a country. asked: the question asks for its place, not only for who mentions the country. only: as in inState(). */
export function inLand(t, land, asked, only = () => {}) {
  const code = codeOf(land),
    has = landFinder(land),
    letters = code ? Math.max(0, ...t.places.map(p => codeIn(code, p))) : 0,
    named = t.lands.size ? 0 : byName(t, has, asked, only),
    there = t.places.some(p => sitesOf(p).some(s => namesLand(s, land, has))) || named === THERE,
    passing = !has(t.named) ? 0 : !asked ? THERE : t.lands.size ? ELSEWHERE : PASSING;
  if (letters === THERE || t.lands.has(land)) return THERE;
  if (code === 'GE' && (there || passing === THERE)) return MAY;
  if (code !== 'GE' && letters === MAY && !there) return code !== 'US' && inLand(t, USA, true) === THERE ? 0 : MAY;
  return there ? THERE : Math.max(named, passing);
}
/** Whether one of these names stands in the words of a text. longer: names that hold one of them and are another place. */
const standsIn = (text, names, longer = []) => {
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
    // “Washington, Olympia” is in the state
    if (i >= 0 && l[i + 1] && lies(bareTown(l[i + 1]), STATES.WA) === true) return false;
    return i >= 0 && !/\b(?:state|law|registered|incorporated|jurisdiction)\b/i.test(key) && (!i || STREET.test(l[i - 1]));
  };
/** Whether a word of a text, as textOf() gives it, is only the name of a street there, or a part of the name of a town: “Fort Wayne”. */
export function onlyStreet({ raw }, x) {
  const l = raw.split(/[,;/()|\n]|\s[-–]\s/).map(y => ` ${words(y)} `).filter(y => y.includes(` ${x} `)), // prettier-ignore
    longer = new RegExp(` (?:av|avenue|fort|ft|port|mount|mt|new|lake|north|south|east|west) ${x}(?= )`, 'g');
  return l.length > 0 && !l.some(y => isBehindStreet(y, x) || standsIn(noStreets(y.replace(longer, ' |'), x), [x]));
}
/**
 * Whether the name of a town stands only in that of another one or of a country: “Laguna” in “Laguna Woods”. “Stoke-on-Trent” is Stoke.
 * asked: all words that are asked for, as in “The Palm Jumeirah”.
 */
export function onlyLonger({ raw }, x, asked) {
  const size = x.split(' ').length,
    isLonger = y =>
      ` ${y} `.includes(` ${x} `) &&
      (townsNamed(y).length > 0 || !!countryOf(y)) &&
      !y.split(' ').every(z => z === 'the' || x.split(' ').includes(z) || asked.includes(z)) &&
      !(y.startsWith(`${x} `) && JOINED.test(y.slice(x.length))),
    cells = raw.split(/[,;/()|\n]|\s[-–]\s/).map(words).filter(y => ` ${y} `.includes(` ${x} `)), // prettier-ignore
    inOther = cell => {
      const l = cell.split(' '),
        behind = isBehindStreet(` ${cell} `, x); // “15 Church Street East Hastings”
      return l.some(
        (_, i) =>
          (!behind || l.slice(i, i + size).join(' ') === x) &&
          [1, 2, 3].some(n => i + size + n <= l.length && isLonger(l.slice(i, i + size + n).join(' '))),
      );
    };
  return isSomewhere(x) && cells.length > 0 && cells.every(inOther);
}
const BOTH = /\b(?:and|or)\b|[&+]/;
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
        // “Cerro Colorado, Peru” is a town somewhere else
        isFar = x => !names.includes(words(x)) && isSomewhere(x) && lies(x, us ? STATES[code] : names[0]) !== true,
        named = has(textOf([s.text])) && s.text.split(/\s*[,(|/]\s*/).some(x => has(textOf([x])) && !isFar(bareTown(x)));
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
  const named = other || (t.lands.size && !t.lands.has(land)) ? 0 : byName(t, has, asked, only);
  if (named) return named;
  return !has(t.named) ? 0 : !asked ? THERE : other || (t.lands.size && !t.lands.has(land)) ? ELSEWHERE : PASSING;
}
/** Whether people say “City” behind the name of a town to tell it from what lies around it: “New York City”, “Quebec City”. */
export const calledCity = x => {
  const land = provinceOf(x) ? landOfArea(provinceOf(x)) : countryOf(x);
  return x === 'new york' || (!stateOf(x) && townsNamed(x).some(c => (land ? codeOf(land) === c[1] : isProvince(x))));
};
export const isLand = x => sizeOf(x) > 0 || isProvince(x),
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
    ].some(x => all.includes(` ${x} `) && !BEHIND.test(` ${all.split(` ${x} `)[1]}`)) ||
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
    const own = x.own ?? x.text, // “Country: Luxembourg” is not the town
      text =
        x.prov || x.st ? own.replace(/(?<=\p{L}{3}) (?=[A-Z]{2,3}(?: [A-Z\d]{3} ?[A-Z\d]{3}| \d{4,5})?(?:,|$))/gu, ', ') : own, // “Québec QC G1R 4S9”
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
      // “Saltillo, Coah. 25240, México” and “Monterrey, N.L., México”
      letters = i > 0 && /^(?:[A-Z]{2,4}|\p{L}{2,5}\.|(?:\p{Lu}\. ?){2,3})$/u.test(before),
      zip = digits(cells[i]) || digits(alone) || (letters && CAPITAL_ZIP[land] && digits(cells[i - 1])),
      // “Av. Juárez 45 Puebla, Mexico”
      known =
        before &&
        (isSomewhere(before) ||
          isProvince(before) ||
          regionsSaid(words(before)).some(r => country && r.cc === codeOf(country)) ||
          (!state && isTownLine(cells[i - 1])) ||
          townsBehind(cells[i - 1]).some(y => words(y) !== land));
    if (known) return 0;
    if (land === 'quebec' && x.zip) return /^G[1-3]/.test(x.zip) ? THERE : 0;
    // “L-1855 Luxembourg”, “5020 Salzburg”: a country or region has no postcode
    if (country && zip) return !CAPITAL_ZIP[land] || CAPITAL_ZIP[land].test(zip) ? THERE : 0;
    if (!state && /\d/.test(cells[i])) return THERE;
    if (!before) return country || (parts.length > 1 && !areaOf(land)) ? (only('land'), MAY) : THERE;
    if (letters && i > 1 && isSomewhere(bareTown(cells[i - 2]))) return 0;
    return STREET.test(cells[i - 1]) ? THERE : (only('land'), MAY);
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
  const codes = lands.map(x => codeOf(landOf(x) || '')).filter(Boolean),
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
          [full, whole] = (kept[i] ||= [words(mainTown(bareTown(y))), words(y)]),
          plain = e.names.has(full) ? full : full.replace(/ \p{L}$/u, ''), // “København V”
          [, own = plain] = /^(.{4,}) \d{1,2}$/.exec(whole) || [], // “Praha 1”
          said = e.names.has(plain) ? plain : e.names.has(own) ? own : '';
        if (
          said &&
          (said.length > 6 || alsoCalled(said).includes(e)) &&
          rest.every(
            z =>
              // “Praha 8, Karlín”
              (/ \d{1,2}$/.test(y) && (at || i) && !isSomewhere(bareTown(z))) ||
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
/** The parts of an address between its commas, without state and postcode: [{ raw, all: in words, town: the same without other numbers }]. */
const cellsOf = s =>
  (s.cells ||= (s.own ?? s.text)
    .split(/\s*[,;/()|]\s*|\s+[-–]\s+/)
    // “Roma” in “Roma QLD 4455”, and not “Dubai” in “Dubai Marina”
    .map(
      x =>
        s.left.findLast(
          y =>
            y &&
            x.startsWith(y) &&
            (/^(?: [A-Z]{2,4})?(?: [A-Z\d-]*\d[A-Z\d-]*)*$/.test(x.slice(y.length)) ||
              isAround(words(x.slice(y.length)).split(' '))),
        ) || x,
    ) // prettier-ignore
    .map(raw => {
      // “King’s Lynn” as “Kings Lynn”. “San Juan de” is what is left of “San Juan de Puerto Rico”
      const x = raw.replace(/(?<=\p{L})['’‘ʼ`](?=s(?!\p{L}))/giu, '');
      return { raw, all: ` ${words(x)} `, town: words(bareTown(x)).replace(/^the | del?$/g, '') };
    })
    .filter(x => x.all.trim()));
/** “Saint Helier”, “St. Pölten” and “Sankt Pölten”: the word is written in several ways. */
const HOLY = /^(?:st|saint|sankt|sint|ste|sainte)(?= )/;
/** The Spanish, Italian and Portuguese speaking countries, where a street may be called “Lima 5” and nothing more. */
const SHORT_STREETS = /^(?:ES|IT|PT|BR|MX|AR|CO|CL|PE|VE|EC|BO|PY|UY|CU|DO|GT|HN|SV|NI|CR|PA|PR)$/;
const people = l => Math.max(0, ...l.map(c => c[5]));
/**
 * How sure it is that one detail has the town of this name in its address. A street of that name does not count, and neither does a town with
 * a longer name: “Miami Beach” is not Miami. only: as in inState(). lands: what the question names with it.
 */
function hasTown(p, asks, only = () => {}, lands = []) {
  if (!placeIn(p)) return 0;
  const name = withS(asks);
  // “Kingston upon Thames”, “Rue de Rivoli”: what is asked for stands there in full
  if (name.includes(' ') && !rowsOf(name).length && (hasName(p, asks) || hasName(p, name))) return THERE;
  const end = HOLY.test(name) && name.replace(HOLY, ''),
    saint = SAINTS.test(name),
    withLand = saint && lands.some(x => countryOf(x)), // “Santiago, Spain”
    isLonger = rest => (saint ? JOINED : AT_RIVER).test(` ${rest}`);
  // the list has “Zürich (Kreis 11)”, and “Donostia / San Sebastián”, which is not the one de los Reyes
  const two = rowsOf(name).filter(c => /[(/]/.test(c[0])),
    isFull = all => two.some(c => all.includes(` ${words(c[0])} `)) || all.split(` ${name} `).slice(1).some(rest => !isLonger(rest)); // prettier-ignore
  if (two.length && sitesOf(p).some(s => isFull(` ${words(s.own ?? s.text)} `))) return THERE;
  let level = 0,
    why = 'longer';
  for (const s of sitesOf(p)) {
    const cells = cellsOf(s);
    cells.forEach((c, i) => {
      const said = [name, asks].find(x => c.all.includes(` ${x} `)); // “R.S. Pora” has no apostrophe
      if (said) level = Math.max(level, inCell(s, c, i, said));
      else if (end && c.all.includes(`${end} `)) {
        const [, written] = new RegExp(` ((?:st|saint|sankt|sint|ste|sainte)${end}) `).exec(c.all) || [],
          there = written ? inCell(s, c, i, written) : 0;
        // “St. Petersburg, FL” is not Saint Petersburg
        if (there === THERE && !isSame(s, written)) why = 'twin';
        level = Math.max(level, why === 'twin' ? Math.min(there, MAY) : there);
      }
    });
    // a place on the graph is called “Lyon, France”, and the question names it
    const goesOn = (i, rest) => cells[i] && [cells[i].town, cells[i].all.trim()].some(x => x === rest || (x.startsWith(`${rest} `) && isAround(x.slice(rest.length + 1).split(' '))) || (rest.startsWith(`${x} `) && goesOn(i + 1, rest.slice(x.length + 1)))); // prettier-ignore
    if (!level && name.includes(' ') && cells.some((_, i) => i < cells.length - 1 && [name, asks].some(x => goesOn(i, x))))
      level = THERE;
  }
  if (level === MAY) only(why);
  return level;
  /** A test for the towns of the list: whether one is in the country and state that an address says. */
  function isThere(s) {
    const at = s.st || s.prov ? landOfArea(s.st || s.prov) : s.land || landIn(p);
    return x => (!at || x[1] === codeOf(at)) && (!s.st || x[2] === s.st);
  }
  /** The towns of that name in the countries and states that the question names with it. */
  function asked() {
    return inLands(rowsOf(name));
  }
  /** Those of these towns that are in the countries and states of the question. */
  function inLands(l) {
    return lands.filter(x => sizeOf(x)).reduce((l, x) => l.filter(within(x)), l);
  }
  /** Whether a saint's town that is written in another way is the one that is asked for. */
  function isSame(s, written) {
    const mine = asked();
    return !mine.length || mine.some(isThere(s)) || people(mine) < people(rowsOf(written).filter(isThere(s))) * 10;
  }
  /** Whether a name with a number behind it is a street: “San Juan 300, 5000 Córdoba”, “Orizaba 20, CDMX”. Not “La Plata 1900, Buenos Aires”. */
  function isHouse(s, i, name) {
    const cells = cellsOf(s),
      [, number] = /^\D+ (\d{1,4})\p{L}?$/u.exec(cells[i].raw) || [],
      mine = rowsOf(name);
    if (!number || cells.slice(0, i).some(x => /\p{L}/u.test(x.raw) && /\d/.test(x.raw))) return false;
    return cells.slice(i + 1).some(x => {
      if (sizeOf(x.town) || x.all.includes(` ${name} `)) return false;
      const rows = rowsOf({ cdmx: 'mexico city', caba: 'buenos aires' }[x.town] || x.town),
        both = mine.filter(c => rows.some(r => r[1] === c[1])),
        near = both.some(c => rows.some(r => Math.abs(r[3] - c[3]) < 0.6 && Math.abs(r[4] - c[4]) < 0.9)),
        around = number.length > 3 && regionsOf(x.town).some(r => mine.some(c => isInRegion(c, r)));
      if (!rows.length || around || (near && (number.length > 3 || people(both) > people(rows)))) return false;
      // “Praha 4, Chodov”
      return !(number.length < 3 && both.some(c => !SHORT_STREETS.test(c[1])) && people(both) > people(rows) * 10);
    });
  }
  function inCell(s, c, i, name) {
    if (c.all === ` ${name} `) return THERE; // “Sector 3, Bucharest”
    if (isHouse(s, i, name)) return ELSEWHERE;
    if (c.town === name) return THERE;
    const mine = rowsOf(name),
      all = c.all.replace(/(?<=\p{L}) (?=(?:ro|gil|daero) )/gu, ''), // “142 Teheran-ro” is in Seoul
      isOwn = name.includes(' ') && !mine.length;
    if (!standsIn(isOwn && isRoadName(name) ? all : noStreets(all, name), [name])) return 0;
    const l = c.town.split(' '),
      n = name.split(' ').length,
      k = l.findIndex((_, j) => l.slice(j, j + n).join(' ') === name);
    if (k < 0) return THERE; // a part of the name is letters in front of a postcode
    const front = ` ${l.slice(0, k).join(' ')} `,
      back = isAround(l.slice(k + n)) ? '  ' : ` ${l.slice(k + n).join(' ')} `,
      road = isBehindStreet(c.all, name),
      far = mine.some(x => x[5] > 1e6) ? 0.3 : 0.15, // “Dubai Marina”
      // the longer names that are written there: “East Orange”, “5 Main St New York”
      longer = [0, 1, 2, 3].flatMap(a => [0, 1, 2, 3, ...(saint ? [4] : [])].flatMap(b => (a + b && a <= k && k + n + b <= l.length ? rowsOf(l.slice(k - a, k + n + b).join(' ')) : []))).filter(isThere(s)); // prettier-ignore
    if (longer.length) {
      // “Frankfurt am Main” is what the list calls it, and “Anyang-si” says that Anyang is a town
      if (
        back === ' si ' ||
        longer.some(
          x =>
            // but not the one an der Oder
            (mine.includes(x) && !mine.some(y => y[1] === x[1] && y[5] > x[5] * 3)) ||
            words(x[0]).replace(/^the /, '') === name ||
            (!front.trim() && townsCalled(name).includes(x) && x[5] >= people(mine)),
        )
      )
        return THERE;
      const isAsked = withLand && inLands(longer).length > 0;
      if (isShort(longer) || (isAsked && !front.trim() && !back.trim())) return THERE; // “Santiago, Cuba”
      const near = longer.some(x =>
        mine.filter(isThere(s)).some(y => y !== x && Math.abs(x[3] - y[3]) < far && Math.abs(x[4] - y[4]) < far * 1.6),
      );
      // “New Delhi” and “Hamburg-Nord”, but not “East Orange” for sure
      if (near && (/ new $/.test(front) || !/^(?:US|CA|AU|NZ|GB|IE|ZA)$/.test(longer[0][1]))) return THERE;
      // “San Miguel, Argentina” can be the one de Tucumán, and “Santiago” is not short for the one in Cuba
      const isOther = x => longer.some(y => y[1] === x[1] && (!saint || y[5] < x[5] * 10));
      if (JOINED.test(back) && (isAsked || (!withLand && people(longer) * 3 > people(mine) && !mine.some(isOther)))) return MAY;
      return near && / (?:north|south|east|west) $/.test(front) ? MAY : ELSEWHERE;
    }
    if (isOwn) return !back.trim() || isRoadName(name) || isShort() ? THERE : MAY;
    // “5 Main St Springfield, VT”, which is too small for the list
    if (!back.trim() && (road || (/\d/.test(c.all.split(` ${name} `)[0]) && !BEFORE.test(front)))) return THERE;
    // “Detroit Lakes, MN”: no town of that name is there. “Kingston upon Thames” is called just Kingston by many
    if (isShort()) return THERE;
    if (mine.length && !mine.some(isThere(s)))
      return !front.trim() && (withLand ? JOINED : AT_RIVER).test(back) ? MAY : ELSEWHERE;
    // “Zürich City” is the middle of it, and “Nevada City” a town. “South London”, “Paris La Défense”, and “West Milwaukee” is no part of it
    const large = n => mine.some(x => x[1] !== 'US' && x[5] > n && isThere(s)(x));
    if (/^ (?:city|cent(?:er|re|ro|rum)) $/.test(back)) return large(1e5) ? THERE : MAY;
    if (large(2e5) && (/^ (?:north|south|east|west|greater) $/.test(front) ? !back.trim() : !front.trim() && /^ (?:la|le|les) /.test(back) && !saint)) return THERE; // prettier-ignore
    // “Toluca de Lerdo, México” is Toluca in full, and “Rio das Flores” not Rio
    const inFull = s.land && large(1e5) && !mine.some(x => words(x[0]).startsWith(`${name} `));
    return BEHIND.test(back) ||
      (BEFORE.test(front) && !road) ||
      (saint && back.trim()) ||
      (JOINED.test(back) && !inFull && !c.raw.includes('-'))
      ? MAY
      : THERE;
    /**
     * Whether the name is short for the one that is written: “Newcastle” for Newcastle upon Tyne, as no larger town of that country begins so,
     * and “León, Mexico” for León de los Aldama, as it is by far the largest. “San Miguel” is not enough for the one de Tucumán, but
     * “Santiago, Spain” is for the one de Compostela, and “San Benedetto” for the one del Tronto, as no other is in the list.
     */
    function isShort(l = []) {
      const river = AT_RIVER.test(back),
        at = s.st || s.prov ? landOfArea(s.st || s.prov) : s.land || landIn(p),
        cc = l[0]?.[1] || (at && codeOf(at)),
        // Kingston upon Hull is called Hull
        other = townsCalled(back.trim().split(' ').at(-1)),
        isIts = x => l.some(y => y[0] === x[0] && y[3] === x[3]);
      if (front.trim() || l.some(x => other.includes(x))) return false;
      const like = townsFrom(name).filter(x => !cc || x[1] === cc);
      if (river) return people(like) <= people(l);
      if (!l.length || !JOINED.test(back) || (saint && !(withLand ? inLands(l).length : townsFrom(name).every(isIts))))
        return false;
      // Cagayan de Oro is far from the province of Cagayan
      if (regionsNamed(name).some(r => r.cc === cc && !l.some(x => isInRegion(x, r)))) return false; // prettier-ignore
      const others = [...like, ...asked()].filter(x => !isIts(x));
      // “Aparecida” is a town of its own, and not the one de Goiânia
      return people(others) * (withLand ? 1 : 10) <= people(l) && !others.some(x => x[1] === cc && words(x[0]) === name);
    }
  }
}
/** Whether the words behind a town are only what lies around it: “Lyon France”, “Berlin in Germany”, “San Juan de Puerto Rico”. */
function isAround(l) {
  const x = l.join(' ').replace(/^(?:in|en|em|na|de|del|della) /, '');
  return !!x && (sizeOf(x) > 0 || !!abroad(x) || (x === l.join(' ') && isProvince(x)));
}
/** The towns of the list that are called just so, in any language. */
const rowsOf = name => [...townsNamed(name), ...alsoCalled(name).flatMap(e => e.towns())];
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
function inTown(t, name, city, asked, only, lands) {
  const has = x => standsIn(noStreets(x.t, name), [name]);
  if (REGIONS.has(name)) return has(t.named) ? PASSING : 0;
  if (city || sizeOf(name.replace(/ city$/, '')) > 0) {
    const here = Math.max(0, ...t.places.map(p => townIn(p, name, only, t)));
    // “Dorval, Quebec” does not mention Quebec City
    const called = x => standsIn(x.t, [`${name.replace(/ city$/, '')} city`]);
    return here || byName(t, called, asked, only) || (called(t.named) ? PASSING : 0);
  }
  // Victoria is a town in Canada and a state in Australia
  if (name === 'victoria' && inState(t, 'AU-VIC', true) === THERE) return THERE;
  const there = Math.max(0, ...t.places.map(p => hasTown(p, name, only, lands)));
  if (there >= MAY) return there;
  const part = BOROUGH.test(name) ? Math.max(0, ...t.places.map(p => boroughIn(p, name, only))) : 0,
    level =
      part ||
      Math.max(0, ...t.places.map(p => calledIn(p, name, lands, only))) ||
      (!t.lands.size || [...t.lands].some(x => inside(name, x) === true) ? byName(t, has, asked, only) : 0);
  // who lives in New York has nothing to do with York
  return level || there || (has(t.named) ? PASSING : 0);
}
/** The part of an address that says the town: [the town, the part, the postcode], or null. “1052 Budapest, Váci utca 19” begins with it. */
function townPart(x) {
  const all = x.left.length ? x.left : [x.town],
    // “Rīga, LV-1050”, and not “Rua Augusta, 120, Lisboa”
    isHouse = (y, i) =>
      /^\d{1,4}\p{L}?$/u.test(y) && !isSomewhere(bareTown(all[i - 1])) && isSomewhere(bareTown(all[i + 1] || '')),
    zip = x.zip || all.find((y, i) => i && !bareTown(y) && !isHouse(y, i)) || '',
    // “64000 Monterrey, N.L.” ends with the letters of a province
    region = (y, i) =>
      i > 0 &&
      (/^(?:\p{Lu}\p{L}{1,4}\.|(?:\p{Lu}\.){2,3})$/u.test(y) ||
        (/^\p{Lu}\p{Ll}{1,2}$/u.test(y) && !isSomewhere(y) && !alsoCalled(words(y)).length && isSomewhere(bareTown(all[i - 1])))),
    cells = all.filter((y, i) => bareTown(y) && !region(y, i)),
    is = y => {
      const town = mainTown(bareTown(y || '').replace(/ (?:\d{1,2}|\p{Lu})$/u, '')), // “Praha 1”, “København V”
        isStreet = town && STREET.test(y) && !isSomewhere(town) && !alsoCalled(words(town)).length,
        behind = isStreet && townsBehind(y)[0]; // “5 Main St Houston”
      return behind ? [behind, behind, zip] : town && !isStreet ? [town, y, zip] : null;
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
/* Here a town can have the name of a small one in Spain or Portugal that is in no list: “Trujillo”, “Medellín”. */
const COPIED = { ES: 'MX AR CO CL PE VE EC BO PY UY CU DO GT HN SV NI CR PA PR PH', PT: 'BR' };
/** A test for the towns of the list: whether one lies in this place, which is a country, a state, a region or a part of Britain. */
const within = place => {
  const code = areaOf(place),
    cc = codeOf(landOf(place) || ''),
    regions = cc ? [] : regionsCalled(place);
  return c =>
    regions.length
      ? regions.some(r => isInRegion(c, r))
      : c[1] === cc &&
        (code in STATES
          ? c[2] === code
          : code
            ? lies(c[0], PROVINCES.get(code).name) === true
            : !IN_BRITAIN.test(place) || partOfTown(c) === place);
};
/** The same as meansTown(), worked out once for every address. */
const townsOf = x => (x.means === undefined ? (x.means = meansTown(x)) : x.means);
/** Whether all towns that an address can mean lie in one place. */
function onlyIn(x, place) {
  const l = townsOf(x)?.l.filter(c => !x.land || codeOf(x.land) === c[1]) || [],
    old = Object.keys(COPIED).find(c => l.length && COPIED[c].includes(l[0][1]));
  return (
    l.length > 0 &&
    !townsOf(x).odd &&
    l.every(within(place)) &&
    (!old ||
      l.some(c => c[5] > 1e6 && !(c[1] === 'PE' && /^\d{5} /.test(x.left.at(-1)))) ||
      ruledOut(x.text, x.left.at(-1) || x.text, codeName(old), x.zip))
  );
}
/** How sure it is that an address is in a place by its town alone. isHere: as within() gives it, at: the country that the address says. */
function bySite(x, isHere, at) {
  if (!townsOf(x)) return 0;
  const { town, own, l, form, odd } = townsOf(x),
    here = l.filter(isHere),
    people = Math.max(0, ...here.map(c => c[5])),
    others = l.filter(c => !here.includes(c) && (!at || c[1] === codeOf(at))),
    most = Math.max(0, ...others.map(c => c[5]));
  // “Punjab” is a province of two countries, and “Genève” a town that is a canton as well
  if (!here.length || (own.length && !own.includes(here[0][1]) && !here.some(c => c[6]))) return 0;
  const very = [here, others].map(l => l.some(c => c[6]));
  if (odd && !very[0]) return 0;
  if (people >= most * 10 && (people >= 5e4 || form) && (very[0] || !very[1])) return MAY;
  // Petrópolis is called just so, and St Petersburg only in some language
  return (very[0] === very[1] ? people * 10 >= most : very[0] || isKnownAs(town, people, most)) ? VAGUE : 0;
}
/** An item in “10117 Berlin” may be in Germany, and one in “Chicago” in Illinois, also when nobody has written that down. */
function byTown(t, place, only) {
  const code = areaOf(place),
    land = landOf(place),
    isHere = within(place),
    // “City: Hamilton” and “Province: ON” belong together
    regions = code ? t.places.flatMap(sitesOf).map(x => x.st || x.prov).filter(Boolean) : []; // prettier-ignore
  let level = 0;
  for (const p of t.places)
    for (const x of sitesOf(p)) {
      const at = x.land || landIn(p);
      if (x.st || x.prov || x.either || x.may.length || x.lands.length) continue;
      if ((at && (at !== land || place === land)) || (TOWN_KEY.test(p[1]) && regions.length && !regions.includes(code))) continue;
      level = Math.max(level, bySite(x, isHere, at));
    }
  if (level) only(level === MAY ? undefined : 'twin');
  return level;
}
/** The same for any place of one name. */
function inPlace(t, x, asked, only, lands) {
  if (IN_BRITAIN.test(x)) return inBritain(t, x, asked, only);
  const code = !CITY.test(x) && areaOf(x),
    land = code ? landOfArea(code) : countryOf(x),
    regions =
      land || CITY.test(x) ? [] : regionsCalled(x).filter(r => lands.every(y => !countryOf(y) || codeOf(countryOf(y)) === r.cc));
  if (regions.length) {
    const level = inRegion(t, x, regions, asked, only, lands);
    // Kent is also a town in the United States, and Limburg one an der Lahn
    const isHere = c => lands.every(y => !countryOf(y) || codeOf(countryOf(y)) === c[1]),
      isTown = townsNamed(x).length || alsoCalled(x).length || townsFrom(x).some(c => AT_RIVER.test(words(c[0]).slice(x.length)) && isHere(c)); // prettier-ignore
    return isTown ? Math.max(level, placeSaid(t, x, code, asked, only, lands)) : level;
  }
  const level = placeSaid(t, x, code, asked, only, lands);
  return level >= MAY || !asked || !land || CITY.test(x) || (!code && t.lands.size) ? level : Math.max(level, byTown(t, x, only));
}
/** A part of an address without the country at its end: “Zhejiang Province P.R. China”. */
const noLand = y => {
  const l = y.split(' '),
    n = [3, 2, 1].find(n => n < l.length && countryOf(l.slice(-n).join(' ')));
  return n ? l.slice(0, -n).join(' ') : y;
};
/** The same for a region inside a country: “Hauptstr. 5, 83022 Rosenheim, Bayern” is in Bavaria, and “80331 München” lies there. */
function inRegion(t, x, regions, asked, only, lands) {
  const has = s => standsIn(noStreets(s.t, x), [x]);
  let level = 0,
    other = t.lands.size > 0;
  for (const p of t.places)
    for (const s of placeIn(p) ? sitesOf(p) : []) {
      const at = s.st || s.prov ? landOfArea(s.st || s.prov) : s.land || landIn(p),
        mine = at ? regions.filter(r => r.cc === codeOf(at)) : regions,
        parts = s.text.split(/\s*[,;/()|]\s*/),
        cells = parts.map(y => words(bareTown(y))).filter(Boolean),
        l = townsOf(s)?.l || [],
        isHere = c => mine.some(r => isInRegion(c, r)),
        // “Toscana 5, 00187 Roma” is a street, and “Bahia, Cícero Dantas” is turned round
        first = cells.length < 2 || (/^[^\d,]+,/.test(s.text) && (!l.length || l.some(isHere))) ? 0 : 1;
      if (cells.some((y, i) => i >= first && mine.some(r => saysRegion(y, r, at) || saysRegion(noLand(y), r, at)))) return THERE;
      other ||= l.length > 0 || !!at;
      // “Cali, Valle, Colombia”, where the list has only the one in Honduras
      if (!mine.length && lands.every(y => y === x) && parts.some((y, i) => i && words(y) === x)) return THERE;
      // “70173 Stuttgart, Baden-Württemberg”, and not “C/ Colón 41, David, Panama”: a street, town or country can have the name of a region
      const named = y => countryOf(y) || (l.length && y === words(townsOf(s).town)),
        isOther = y => !named(y) && mine.every(r => saysOther(y, r));
      if (mine.length && parts.some((y, i) => i && !/\d/.test(y) && isOther(words(y)))) continue;
      // “Oaxaca de Juárez” is the capital of Oaxaca, and “Jinhua Zhejiang Province China” has no commas
      if (
        l.length &&
        l.every(isHere) &&
        standsIn(noStreets(` ${[words(townsOf(s).town), ...cells.slice(first)].join(' | ')} `, x), [x])
      )
        return THERE;
      if (mine.length && !s.either && (at || !s.may.length)) level = Math.max(level, bySite(s, isHere, at));
    }
  if (level) return (only('region'), level);
  return byName(t, has, asked, only) || (!has(t.named) ? 0 : !asked ? THERE : other ? ELSEWHERE : PASSING);
}
/** The same for England, Scotland, Wales or Northern Ireland. “5 Queen Street, Glasgow G1 3DN” is in Scotland, and not in England. */
function inBritain(t, x, asked, only) {
  const land = landOf(x),
    parts = [],
    has = s => standsIn(s.t, [x], ['new south wales', 'new england']);
  for (const p of t.places)
    for (const s of placeIn(p) ? sitesOf(p) : []) {
      const at = s.st || s.prov ? landOfArea(s.st || s.prov) : s.land || landIn(p),
        l = at && at !== land ? [] : partsOfBritain(s.text);
      // a town whose namesakes in the United Kingdom are all in one part of it: “Cardiff, UK”
      if (!l.length && at === land && townsOf(s)?.l.some(c => c[1] === 'GB' && c[5] >= 5e4))
        l.push(
          ...new Set(
            townsOf(s)
              .l.filter(c => c[1] === 'GB')
              .map(partOfTown),
          ),
        );
      if (l.length) parts.push(l);
    }
  if (parts.some(l => l.length === 1 && l[0] === x)) return THERE;
  if (parts.some(l => l.includes(x))) return (only('britain'), MAY);
  if (parts.length) return 0;
  const level = asked ? byTown(t, x, only) : 0;
  if (level) return level;
  // the country and nothing more, or a town that nobody knows
  if (t.lands.has(land) && asked)
    return t.places.some(p => sitesOf(p).some(s => townsOf(s)?.l.some(c => c[1] === 'GB'))) ? 0 : (only('britain'), MAY);
  return byName(t, has, asked, only) || (!has(t.named) ? 0 : !asked ? THERE : t.lands.size ? ELSEWHERE : PASSING);
}
function placeSaid(t, x, code, asked, only, lands) {
  if (!code)
    return countryOf(x) ? inLand(t, countryOf(x), asked, only) : inTown(t, x.replace(CITY, ''), CITY.test(x), asked, only, lands);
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
export function inBoth(t, group, asked, only = () => {}) {
  const isRegion = (x, i) => {
      const n = !sizeOf(x) && !CITY.test(x) ? regionsCalled(x).length : 0;
      return n > 0 && (i ? n === regionsNamed(x).length : !townsNamed(x).length); // “Rafah, Gaza” is not in Mozambique
    },
    region = group.some(isRegion),
    towns = group.filter((x, i) => !sizeOf(x) && !isRegion(x, i)),
    // who is in Bavaria is in Germany
    lands = group.filter(x => !towns.includes(x) && !(region && countryOf(x))),
    level = (t, l) => Math.min(...l.map(x => inPlace(t, x, asked, only, group))),
    known = towns.length > 0 && lands.every(x => lies(towns.at(-1).replace(CITY, ''), x) === true),
    /* “New York, New York”: the town and what it lies in have one name */
    twin = x => lands.some(y => y.replace(STATE, '') === x.replace(CITY, '').replace(/ city$/, '')),
    /* “Quebec City, Canada”: the town, and not all of Quebec */
    called = x => {
      const a = x.replace(CITY, '').replace(/ city$/, '');
      return a !== x && isLand(a) && !countryOf(a) && calledCity(a) && lands.every(y => lies(a, y) === true);
    },
    /** How sure it is that one detail has the town. */
    inIt = (p, x) => {
      const name = x.replace(CITY, '');
      if (twin(x) || called(x)) return townIn(p, name, only, t);
      const level = hasTown(p, name, only, lands);
      return level >= MAY ? level : (BOROUGH.test(x) && boroughIn(p, x, only)) || calledIn(p, name, lands, only);
    },
    sure = new Map(t.places.map(p => [p, Math.min(THERE, ...towns.map(x => inIt(p, x)))])),
    at = towns.length ? t.places.filter(p => sure.get(p)) : [];
  if (group.length < 2 || !at.length) {
    const both = level(t, [...towns, ...lands]),
      [town, region] = towns;
    if (both || towns.length !== 2 || group.length !== 2) return both;
    // “Mymensingh, Dhaka”: that is the region here, and only the town is written
    const there = regionsNamed(region).filter(r => townsNamed(town).some(c => isInRegion(c, r))),
      fits = p => !landsIn(p).length || landsIn(p).some(l => there.some(r => r.cc === codeOf(l)));
    return there.length && t.places.some(p => fits(p) && hasTown(p, town) >= MAY) ? (only(), MAY) : 0;
  }
  return Math.max(...at.map(p => Math.min(sure.get(p), said(p))));
  /** What a few details say, as if the item had no others. */
  function around(l) {
    const at = placesOf(l);
    return { ...at, named: at.at, name: textOf([]), said: textOf([]), sited: true };
  }
  /** The same for one detail in which the town stands. */
  function said(p) {
    const land = landIn(p),
      area = areaIn(p),
      one = around([p]),
      here = level(one, lands),
      // “Sukhumi, Georgia” is what the question says too, whatever it means
      isSame = s => {
        const l = cellsOf(s).slice(-group.length);
        return l.length === group.length && l.every((c, i) => c.town === withS(group[i]) || (!i && c.all.endsWith(` ${withS(group[i])} `) && isBehindStreet(c.all, withS(group[i])))); // prettier-ignore
      };
    if (here === THERE || sitesOf(p).some(isSame)) return THERE;
    // the same place is in another country or state
    if (
      here < VAGUE &&
      lands.some(x => (areaOf(x) ? (land && land !== landOf(x)) || (area && area !== areaOf(x)) : land || area))
    )
      return 0;
    // no other town of that name fits: “Torstraße 105, 10119 Berlin”
    if (lands.every(x => sitesOf(p).every(s => onlyIn(s, x)))) return THERE;
    // “Registered in: Norway”. Another address, “Dallas, Texas”, says nothing about this one in “Paris”
    const rest = t.places.filter(q => (q[1] ? !NEAR.test(q[1]) : q[0].kind !== 'place'));
    if (known && rest.length && level(around(rest), lands) === THERE) return THERE;
    if (!known && t.lands.size) return 0;
    // “Torstraße 105, 10119 Berlin” is in none of the towns of that name in the United States
    const not = lands.map(landOf).filter(Boolean);
    if (sitesOf(p).every(x => not.some(l => ruledOut(x.text, x.left.at(-1) || x.text, l, x.zip)))) return 0;
    only();
    return MAY;
  }
}
