// Reads a position out of whatever people paste: numbers, degrees and minutes, map links, MGRS, UTM and plus codes.
import { linksIn, pieceOfLink, readLink, refang } from './maplink.js';
import { ibanOf, vinLike, vinOf } from './numbers.js';

const ok = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null);

/* UTM on the WGS84 ellipsoid, good to well under a metre inside a zone */
function fromUtm(zone, north, e, n) {
  const a = 6378137,
    f = 1 / 298.257223563,
    k = 0.9996,
    e2 = f * (2 - f),
    ep = e2 / (1 - e2),
    x = e - 500000,
    y = north ? n : n - 1e7,
    mu = y / k / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256)),
    q = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2)),
    p =
      mu +
      ((3 * q) / 2 - (27 * q ** 3) / 32) * Math.sin(2 * mu) +
      ((21 * q ** 2) / 16 - (55 * q ** 4) / 32) * Math.sin(4 * mu) +
      ((151 * q ** 3) / 96) * Math.sin(6 * mu) +
      ((1097 * q ** 4) / 512) * Math.sin(8 * mu),
    s = Math.sin(p),
    c = Math.cos(p),
    t = Math.tan(p) ** 2,
    C = ep * c * c,
    N = a / Math.sqrt(1 - e2 * s * s),
    R = (a * (1 - e2)) / (1 - e2 * s * s) ** 1.5,
    D = x / (N * k),
    lat =
      p -
      ((N * Math.tan(p)) / R) *
        (D ** 2 / 2 -
          ((5 + 3 * t + 10 * C - 4 * C * C - 9 * ep) * D ** 4) / 24 +
          ((61 + 90 * t + 298 * C + 45 * t * t - 252 * ep - 3 * C * C) * D ** 6) / 720),
    lon = (D - ((1 + 2 * t + C) * D ** 3) / 6 + ((5 - 2 * C + 28 * t - 3 * C * C + 8 * ep + 24 * t * t) * D ** 5) / 120) / c;
  return ok((lat * 180) / Math.PI, (lon * 180) / Math.PI + zone * 6 - 183);
}
const BANDS = 'CDEFGHJKLMNPQRSTUVWX';
function mgrs(s) {
  const m = /^(\d{1,2})\s*([C-HJ-NP-X])\s*([A-HJ-NP-Z])([A-HJ-NP-V])((?:\s*\d)*)$/i.exec(s);
  if (!m) return null;
  const zone = +m[1],
    band = m[2].toUpperCase(),
    // one run of digits: the first half counts to the east, the second to the north
    d = m[5].replace(/\s/g, ''),
    h = d.length / 2,
    parts = m[5].trim().split(/\s+/);
  if (zone < 1 || zone > 60 || d.length % 2 || d.length > 10) return null;
  // written with spaces, one of them has to stand in the middle: "993 101", not "99 3101"
  let n = 0;
  if (parts.length > 1 && !parts.some(p => (n += p.length) === h)) return null;
  return square(zone, band, m[3], m[4], d, h);
}
function square(zone, band, column, line, d, h) {
  const size = 10 ** (5 - h),
    // the middle of the square that was named
    e1 = (h ? +d.slice(0, h) * size : 0) + size / 2,
    n1 = (h ? +d.slice(h) * size : 0) + size / 2,
    col = 'ABCDEFGHJKLMNPQRSTUVWXYZ'.indexOf(column.toUpperCase()),
    set = (zone - 1) % 3,
    e100 = col - set * 8 + 1;
  if (e100 < 1 || e100 > 8) return null;
  const row = 'ABCDEFGHJKLMNPQRSTUV'.indexOf(line.toUpperCase()),
    n100 = (row - (zone % 2 ? 0 : 5) + 20) % 20,
    north = band >= 'N',
    low = (BANDS.indexOf(band) - 10) * 8, // southern edge of the band
    bandN = (low * 110574 * 0.9996 + (north ? 0 : 1e7)) / 1e5;
  let n = n100;
  while (n < bandN - 4) n += 20;
  return fromUtm(zone, north, e100 * 1e5 + e1, n * 1e5 + n1);
}
const PLUS = '23456789CFGHJMPQRVWX';
function plusCode(s) {
  const m = /^([23456789CFGHJMPQRVWX]{8})\+([23456789CFGHJMPQRVWX]{2,7})?$/i.exec(s);
  if (!m) return null;
  const d = (m[1] + (m[2] || '')).toUpperCase();
  let lat = -90,
    lon = -180,
    size = 20;
  for (let i = 0; i < Math.min(10, d.length); i += 2) {
    lat += PLUS.indexOf(d[i]) * size;
    lon += PLUS.indexOf(d[i + 1]) * size;
    if (i + 2 < Math.min(10, d.length)) size /= 20;
  }
  let h = size,
    w = size;
  for (const c of d.slice(10)) {
    h /= 5;
    w /= 4;
    lat += Math.floor(PLUS.indexOf(c) / 4) * h;
    lon += (PLUS.indexOf(c) % 4) * w;
  }
  return ok(lat + h / 2, lon + w / 2);
}
/** A plus code without its first signs, as Google Maps shows it, "V75V+8Q Paris": { code, town }, or null. */
export function shortCode(text) {
  const s = String(text ?? '').trim(),
    code = '((?:[23456789CFGHJMPQRVWX]{2}){1,3}\\+[23456789CFGHJMPQRVWX]{2,7})',
    m = new RegExp(`^${code}(?:[\\s,]+(.*))?$`, 'is').exec(s);
  if (m) return { code: m[1].toUpperCase(), town: (m[2] || '').trim() };
  const after = new RegExp(`^(.*[^\\s,])[\\s,]+${code}$`, 'is').exec(s); // “Paris V75V+8Q”
  return after && { code: after[2].toUpperCase(), town: after[1] };
}
/** The position of such a code: of all places that end in it, the one closest to lat, lon. */
export function nearestCode(code, lat, lon) {
  const gone = 8 - code.indexOf('+'), // how many signs are missing
    step = 20 ** (2 - gone / 2), // they stand for a square of so many degrees
    at = (v, low) => {
      // the first signs for the square that the town is in
      let left = v - low,
        out = '';
      for (let i = 0, size = 20; i < gone / 2; i++, size /= 20) {
        const n = Math.min(19, Math.floor(left / size + 1e-9));
        out += PLUS[n];
        left -= n * size;
      }
      return out;
    },
    [a, b] = [at(Math.max(-90, Math.min(89.999, lat)), -90), at(((((lon + 180) % 360) + 360) % 360) - 180, -180)],
    c = plusCode([...a].map((x, i) => x + b[i]).join('') + code);
  if (!c) return null;
  // the same end can be closer in the square beside it
  const by = (v, want) => (v - want > step / 2 ? v - step : want - v > step / 2 ? v + step : v),
    near = by(c[0], lat);
  return ok(Math.abs(near) < 90 ? near : c[0], turned(by(c[1], lon)));
}
const turned = lon => ((((lon + 180) % 360) + 360) % 360) - 180;
const N = '(-?\\d{1,3}(?:\\.\\d+)?)';
/* ---- directions and the names of the two numbers, also as other languages write them ---- */
/* The letter O is in none of these lists: it is west in French, Italian and Spanish, and east in German. */
const WAYS = {
    N: 'north|nord|norte|noord|norr|nördl(?:ich\\p{L}*|\\.)|n\\.\\s?Br\\.|с\\.\\s?ш\\.?',
    S: 'south|s[uü]d|sued|sur|sul|zuid|syd|südl(?:ich\\p{L}*|\\.)|s\\.\\s?Br\\.|ю\\.\\s?ш\\.?',
    E: 'east|este?|oost|ost|leste|[öø]st|östl(?:ich\\p{L}*|\\.)|[öo]\\.\\s?L\\.|в\\.\\s?д\\.?',
    W: 'west|ouest|oeste?|ovest|v[eä]st|westl(?:ich\\p{L}*|\\.)|w\\.\\s?L\\.|з\\.\\s?д\\.?',
  },
  WORDS = Object.values(WAYS).join('|'),
  letterOf = word => Object.keys(WAYS).find(k => new RegExp(`^(?:${k}|${WAYS[k]})$`, 'iu').test(word)),
  LAT_NAME = 'lat(?:itud(?:e|ine)?)?|breite(?:ngrad)?|breedte(?:graad)?',
  LON_NAME = 'lon(?:g(?:itud(?:e|ine)?)?)?|lng|länge(?:ngrad)?|lengte(?:graad)?',
  APART = "(?!\\p{L}|['’-]\\p{L})"; // “Nord-Ouest” and “O’Connell Street” are no directions
/* “40 degrees 42 minutes north” with the signs for it. */
const signs = s =>
  s
    .replace(/(\d)\s*(?:deg(?:rees?)?|degrés?|grad(?:i|os?|en|er)?|graus?|градус\p{L}*)(?!\p{L})\.?/giu, '$1°')
    .replace(/([°º]\s*\d{1,2}(?:\.\d+)?)\s*(?:min(?:ut(?:es?|en|os?|i))?)(?!\p{L})\.?/giu, '$1′')
    .replace(/(′\s*\d{1,2}(?:\.\d+)?)\s*(?:sec(?:ond(?:e?s?|i))?|segundos?|sekunden)(?!\p{L})\.?/giu, '$1″');
/* Directions as their letters. In front of the numbers only when both have one: “Gare de l’Est 48.8768, 2.3591” is the name of a place. */
const BEHIND = new RegExp(`([\\d°º'’′"”″])(\\s*)(?:\\(\\s*(${WORDS}|[NSEW])\\s*\\)|(${WORDS})${APART})`, 'giu'),
  FRONT = new RegExp(`(?<!\\p{L})(${WORDS}|[NSEW])\\s*[:=]?\\s*(?=[+-]?\\d)`, 'giu');
function letters(s) {
  // the corner “12 North, 34 West” is an address
  if (!/\d[.,]\d|[°º]/.test(s)) return s;
  const t = s.replace(BEHIND, (_, a, gap, b, c) => a + gap + letterOf(b || c));
  return t.match(FRONT)?.length === 2 ? t.replace(FRONT, (_, a) => letterOf(a) + ' ') : t;
}
/**
 * Which of two numbers is the longitude, as the words lat and lon beside them say it: 'lat' or 'lon' comes first, '' when there are no such
 * words, null when they leave it open.
 */
function order(s) {
  const t = s
    .replace(/\p{L}*?(lat|lon|lng|long)(lat|lon|lng|long)(?!\p{L})/giu, ' $1 $2 ') // fromLonLat(…)
    .replace(new RegExp(`(?<!\\p{L})(?:(${LAT_NAME})|${LON_NAME})(?!\\p{L})`, 'giu'), (_, lat) => (lat ? '⊤' : '⊥'))
    .replace(/[+-]?\d[\d.\s°º'’′"”″]*/g, 'n')
    .replace(/[;/]/g, ',')
    .replace(/[^⊤⊥n,]/g, '');
  if (!/[⊤⊥]/.test(t)) return '';
  const lon = /^⊥|^n⊥,|,⊤n|n⊤$|n⊥,?⊤$/.test(t),
    lat = /^⊤|^n⊤,|,⊥n|n⊥$|n⊤,?⊥$/.test(t);
  return lon === lat ? null : lon ? 'lon' : 'lat';
}
/** One half of a position written with degrees, minutes and seconds, or with a compass letter. */
function half(s) {
  const m =
    /^([NSEW])?\s*([+-]?)(\d{1,3}(?:\.\d+)?)\s*(?:°|º|deg|d|\s|$)?\s*(?:(\d{1,2}(?:\.\d+)?)\s*(?:['’′‘]|min|m|\s|$)?\s*(?:(\d{1,2}(?:\.\d+)?)\s*(?:["”″“]|''|’’|′′|sec|s)?)?)?\s*([NSEW])?$/i.exec(
      s.trim(),
    );
  if (!m || (m[1] && m[6])) return null;
  const [min, sec] = [+(m[4] || 0), +(m[5] || 0)],
    L = (m[1] || m[6] || '').toUpperCase();
  if (min >= 60 || sec >= 60 || (m[4] && m[3].includes('.')) || (m[5] && m[4].includes('.'))) return null;
  if (L && m[2] === '-') return null;
  return { v: (+m[3] + min / 60 + sec / 3600) * (m[2] === '-' || /[SW]/.test(L) ? -1 : 1), L };
}
/** A position out of its two halves. Letters can tell that the longitude stands first, or else lonFirst. */
function pairOf(a, b, lonFirst = false) {
  const [x, y] = [half(a), half(b)];
  if (!x || !y) return null;
  const flip = x.L || y.L ? /[EW]/.test(x.L) || /[NS]/.test(y.L) : lonFirst;
  if (flip && (/[NS]/.test(x.L) || /[EW]/.test(y.L))) return null;
  return flip ? ok(y.v, x.v) : ok(x.v, y.v);
}
/* Degrees, minutes and seconds run together, as notices to pilots and sailors and satellite receivers write them: 485130N0021740E,
   N4851E00217, 4851.50N 00217.67E. */
const RUN = ['(?:\\d{6}|\\d{4})(?:\\.\\d+)?', '(?:\\d{7}|\\d{5})(?:\\.\\d+)?'];
function runTogether(s) {
  const m =
    new RegExp(`^(${RUN[0]})([NS])[\\s,/-]*(${RUN[1]})([EW])(?:\\d{3})?$`, 'i').exec(s) ||
    new RegExp(`^([NS])(${RUN[0]})[\\s,/-]*([EW])(${RUN[1]})$`, 'i').exec(s);
  if (!m) return null;
  const [a, A, b, B] = /\d/.test(m[1]) ? m.slice(1) : [m[2], m[1], m[4], m[3]],
    deg = (v, n, letter) => {
      const fine = v.split('.')[0].length > n + 2, // seconds too
        [d, min, sec] = [+v.slice(0, n), +v.slice(n, fine ? n + 2 : undefined), fine ? +v.slice(n + 2) : 0];
      return min >= 60 || sec >= 60 ? NaN : (d + min / 60 + sec / 3600) * (/[SW]/i.test(letter) ? -1 : 1);
    };
  return ok(deg(a, 2, A), deg(b, 3, B));
}
/* As programs write it: POINT(2.29 48.85) and "coordinates": [2.29, 48.85] have the longitude first. */
function fromCode(s) {
  const m =
    new RegExp(`^(?:SRID=\\d+;)?\\s*POINT\\s*(?:Z|M|ZM)?\\s*\\(\\s*${N}\\s+${N}(?:\\s+-?[\\d.]+)*\\s*\\)$`, 'i').exec(s) ||
    new RegExp(`^\\{.*"coordinates"\\s*:\\s*\\[\\s*${N}\\s*,\\s*${N}\\s*[,\\]]`, 's').exec(s);
  if (m) return ok(+m[2], +m[1]);
  const part = names => new RegExp(`^\\{.*"(?:${names})"\\s*:\\s*"?${N}[",\\s}]`, 's').exec(s)?.[1],
    [lat, lon] = [part('lat|latitude'), part('lon|lng|long|longitude')];
  return lat && lon ? ok(+lat, +lon) : null;
}
/* UTM with the letter of its band. Many programs write N or S for the half of the Earth instead, which shows when the band does not fit. */
function utm(zone, letter, e, n) {
  const i = BANDS.indexOf(letter),
    at = fromUtm(zone, letter >= 'N', e, n),
    low = (i - 10) * 8;
  if (at && at[0] > low - 0.5 && at[0] < low + (letter === 'X' ? 12 : 8) + 0.5) return at;
  return letter === 'N' ? at : letter === 'S' ? fromUtm(zone, false, e, n) : null;
}
/* Numbers that say themselves which is which: “lon: 2.2945, lat: 48.8584”, “2.2945 lon, 48.8584 lat”, “Lon/Lat: 2.2945, 48.8584”. */
const LAT = `(?<!\\p{L})(?:${LAT_NAME})(?!\\p{L})\\.?`,
  LON = `(?<!\\p{L})(?:${LON_NAME})(?!\\p{L})\\.?`;
function labelled(s) {
  const is = '\\s*[:=]?\\s*',
    and = '[\\s,;/&|]*',
    dot = x => x.trim().replace(/^([+-]?\d+),(\d+)(?=\D*$)/, '$1.$2'), // decimal commas
    at = (re, x, y) => {
      const m = new RegExp(`^${re}$`, 'iu').exec(s);
      return m && pairOf(dot(m[x]), dot(m[y]));
    };
  return (
    at(`${LAT}${is}(.+?)${and}${LON}${is}(.+)`, 1, 2) ||
    at(`${LON}${is}(.+?)${and}${LAT}${is}(.+)`, 2, 1) ||
    at(`(.+?)\\s*${LAT}${and}(.+?)\\s*${LON}`, 1, 2) ||
    at(`(.+?)\\s*${LON}${and}(.+?)\\s*${LAT}`, 2, 1) ||
    at(`\\(?${LAT}[\\s/,]+${LON}[\\s:=.)]*\\(?(-?\\d[\\d.]*)[\\s,;]+(-?\\d[\\d.]*)\\)?`, 1, 2) ||
    at(`\\(?${LON}[\\s/,]+${LAT}[\\s:=.)]*\\(?(-?\\d[\\d.]*)[\\s,;]+(-?\\d[\\d.]*)\\)?`, 2, 1)
  );
}
const DASH = /[\u2010-\u2015\u2212\ufe58\ufe63\uff0d]/g;
/* A decimal comma in front of a direction, as in “40,7128° N, 74,0060° W”, or behind one. */
const COMMAS = [/(\d),(\d+\s*[°º]?\s*[NSEW])(?!\p{L})/giu, /((?<!\p{L})[NSEW]\s*\d+),(\d)/giu];
/** A text that is a position and nothing else. lonFirst: what stands beside it says that the longitude comes first. */
function position(text, lonFirst = false) {
  let s = text.trim();
  const code = plusCode(s) || mgrs(s) || runTogether(s) || fromCode(s);
  if (code) return code;
  // UTM, with a letter or, as it is written here, with the half of the Earth
  let m =
    /^(?:utm|zone|\s)*(\d{1,2})\s*([C-HJ-NP-X])\s+(\d{6}(?:\.\d+)?)\s*(?:m?E)?[\s,]+(\d{1,7}(?:\.\d+)?)\s*(?:m?N)?$/i.exec(s) ||
    /^(?:utm|\s)*zone\s*(\d{1,2}),?\s*(north|south)[,\s]+(\d{6}(?:\.\d+)?)\s*m?\s*east[,\s]+(\d{1,7}(?:\.\d+)?)\s*m?\s*north$/i.exec(
      s,
    );
  if (m && +m[1] >= 1 && +m[1] <= 60)
    return m[2].length > 1 ? fromUtm(+m[1], /^n/i.test(m[2]), +m[3], +m[4]) : utm(+m[1], m[2].toUpperCase(), +m[3], +m[4]);
  // ISO 6709, as videos hold it: +48.8577+002.2950+035/
  m = /^([+-]\d{1,2}\.\d+)([+-]\d{1,3}\.\d+)(?:[+-][\d.]+)?(?:CRS\w*)?\/?$/.exec(s);
  if (m) return ok(+m[1], +m[2]);
  s = letters(s.replace(DASH, '-'))
    .replace(/^[([]\s*|\s*[)\]]$/g, '')
    // what some programs make of a minus: "40.7128, – 74.0060"
    .replace(/(^|[,;/])(\s*)-\s+(?=\d)/g, '$1$2-')
    .trim();
  const at = labelled(s);
  if (at) return at;
  const first = order(s);
  if (first === null && !/(?<!\p{L})[NSEW](?!\p{L})/iu.test(s)) return null;
  lonFirst ||= first === 'lon';
  s = s
    .replace(new RegExp(`${LAT}\\s*[:=]?\\s*`, 'giu'), ' ')
    .replace(new RegExp(`${LON}\\s*[:=]?\\s*`, 'giu'), ' ')
    .trim();
  for (const re of COMMAS) if (s.match(re)?.length === 2) s = s.replace(re, '$1.$2');
  // decimal commas, as in "51,5074; -0,1278"
  if (/^-?\d+,\d+(?:\s*[;\s]\s*|,\s+)-?\d+,\d+$/.test(s)) s = s.replace(/(\d),(\d)/g, '$1.$2');
  m = s.split(/\s*[,;/]\s*/);
  if (m.length === 2) return pairOf(m[0], m[1], lonFirst);
  if (m.length > 2) return null;
  // letters show where one half ends: "N 40° 42′ 46″ W 74° 0′ 21″", "40.7128° N 74.006° W"
  m = /^([NSEW][^NSEW]+?)\s*([NSEW][^NSEW]+)$/i.exec(s) || /^([^NSEW]+[NSEW])\s*([^NSEW]+[NSEW])$/i.exec(s);
  if (m) return pairOf(m[1], m[2]);
  // two plain numbers need decimals: "12 34" is more likely something else
  m = /^([+-]?\d{1,3}\.\d+°?)\s+([+-]?\d{1,3}\.\d+°?)$/.exec(s);
  return m ? pairOf(m[1], m[2], lonFirst) : null;
}
/* What people and programs write in front of a position. The minus after it belongs to the number. */
const LABEL =
  /^(?:(?:gps|geo|psn|posn?|position|coords?|co-?ordinates?|location|loc|pin|mgrs|usng|wgs[\s-]?84)(?![\p{L}\d])[\s:=.]*)+/iu;
const END = '(?![\\p{L}\\d]|[.,-]\\d)',
  OPEN = '(?<![\\p{L}\\d.,+-])',
  GAP = '[\\s,;/]+',
  MINUTES = `\\d{1,3}\\s*[°º]\\s*\\d{1,2}(?:\\.\\d+)?\\s*['’′‘](?:\\s*\\d{1,2}(?:\\.\\d+)?\\s*(?:["”″“]|''|’’|′′)?)?`,
  decimal = (n, mark = '\\.') => `(?!0\\d)\\d{1,3}${mark}\\d{${n},}\\s*[°º]?`,
  /* A direction belongs to its number: left out, “74.0060 Ouest” would be read as 74 degrees east. */
  toward = which => `\\s*(?:\\(\\s*(?:${which})\\s*\\)|(?:${which})${APART})`,
  ANY_WAY = `${WORDS}|[NSEWO]`,
  // behind a minus, which says it already, a word or an O is the beginning of a name: “-8.6291 O Porto”
  one = (n, mark) =>
    `(?:-${decimal(n, mark)}(?:\\s*[NSEW](?!\\p{L}))?|(?:${MINUTES}|\\+?${decimal(n, mark)})(?:${toward(ANY_WAY)})?)`,
  /* With a direction at both of them, numbers with fewer digits leave no doubt either. Those with the latitude first are tried first, for
     “Key West 24.55 N, 81.78 W” and “N 40.71 W 74.01 North Bergen”. */
  few = `(?:${MINUTES}|\\d{1,3}[.,]\\d+\\s*[°º]?|\\d{1,3}\\s*[°º])`,
  [UP, SIDE] = [`${WAYS.N}|${WAYS.S}|[NS]`, `${WAYS.E}|${WAYS.W}|[EWO]`],
  before = which => `(?:${which})\\s*[:=]?\\s*${few}`,
  behind = which => few + toward(which),
  DIRECTED = [
    [UP, SIDE],
    [SIDE, UP],
  ]
    .flatMap(([a, b]) => [
      `(?<![\\p{L}\\d]|\\d[.,]\\d+\\s*[°º]?\\s*)${before(a)}${GAP}${before(b)}${END}`,
      `${OPEN}${behind(a)}${GAP}${behind(b)}${END}`,
    ])
    .map(x => new RegExp(x, 'iu')),
  PAIRS = [
    `${OPEN}(?:${one(3)}${GAP}${one(3)}|${one(2)}\\s*[,;/]\\s*${one(2)})${END}`,
    `${OPEN}${one(4, ',')}(?:\\s*[;\\s]\\s*|,\\s+)${one(4, ',')}${END}`,
  ].map(x => new RegExp(x, 'iu')),
  NAMED = [
    [LAT, LON],
    [LON, LAT],
  ].map(([a, b]) => {
    const is = `[\\s"'=:]*([+-]?(?:(?:${ANY_WAY})\\s*)?(?:${MINUTES}|\\d{1,3}(?:\\.\\d+)?\\s*[°º]?)(?:${toward(ANY_WAY)})?)`;
    return new RegExp(`(?<![\\d°º]\\s*)${a}${is}[\\s"',;/&|]*${b}${is}${END}`, 'iu');
  }),
  CODES = [
    /(?<![A-Z\d])[23456789CFGHJMPQRVWX]{8}\+[23456789CFGHJMPQRVWX]{2,7}(?![A-Z\d])/i,
    new RegExp(`(?<![\\p{L}\\d])(?:${RUN[0]}[NS][\\s,/-]*${RUN[1]}[EW]|[NS]${RUN[0]}[\\s,/-]*[EW]${RUN[1]})${END}`, 'iu'),
    // capitals only: small letters beside digits are mostly something else
    /(?<![\p{L}\d])\d{1,2}[C-HJ-NP-X]\s?[A-HJ-NP-Z][A-HJ-NP-V]\s?(?:\d{10}|\d{8}|\d{6}|\d{5}\s\d{5}|\d{4}\s\d{4}|\d{3}\s\d{3})(?![\p{L}\d])/u,
    /(?<![\p{L}\d])\d{1,2}\s?[C-HJ-NP-X]\s+\d{6}(?:\.\d+)?\s*(?:m?E)?[\s,]+\d{5,7}(?:\.\d+)?(?:\s*m?N)?(?![\p{L}\d])/u,
  ];
const LAST = new RegExp(`(${ANY_WAY})\\s*\\)?$`, 'iu'), // the direction at the end of a pair
  /* What can say “west” behind it all the same: “, W”, “de longitude ouest”, and the letters for east and west in other languages. */
  LATER = new RegExp(`^[\\s,;(]*(?:de\\s+)?(?:(${LON_NAME})\\.?\\s+(?:de\\s+)?)?(${WAYS.W}|[WO])${APART}`, 'iu'),
  OTHER = /^\s*([VZLBØÖЗВ])(?![\p{L}'’-])/u,
  // “Terminal E 48.8584, 2.2945”, or nothing but “West” in front
  AHEAD = new RegExp(`(?:(?<!\\p{L})([SEWO])|^\\P{L}*(${WORDS}))\\s*[:=]?\\s*$`, 'iu'),
  doubt = word =>
    /^O$/i.test(word)
      ? 'The letter O means west in French, Italian and Spanish, but east in German. Write W or E instead.'
      : `“${word}” beside the numbers can be a direction or a part of a name. Write N, S, E or W behind each number, or the two numbers alone.`;
/**
 * A position with the name of the place beside it, “Eiffel Tower 48.8584, 2.2945”, as { at }. Only one that leaves no doubt: whatever
 * stands beside the numbers and can change what they mean is looked at. why: a sentence for the reader when that leaves it open.
 */
function along(text) {
  const s = signs(text.replace(DASH, '-'));
  let m;
  const around = re => {
      m = re.exec(s);
      return m && [m[0], s.slice(0, m.index), s.slice(m.index + m[0].length)];
    },
    // another position, or a third number, which could be a height: lists with heights often have the longitude first
    crowded = ([, lead, after]) =>
      /\d\.\d{3}/.test(lead + after) || /^\s*[,;]?\s*[+-]?\d{1,4}(?:\.\d+)?\s*(?:[,;]|$)/.test(after);
  for (const re of CODES) {
    const l = around(re);
    if (l) return { at: crowded(l) ? null : position(l[0]) };
  }
  for (const re of [...NAMED, ...DIRECTED]) {
    const l = around(re);
    if (!l || !/\d[.,]\d|[°º]/.test(l[0])) continue;
    if (crowded(l)) return {};
    const [, a, b] = m; // what stands behind the words lat and lon, in the order of the text
    if (/(?<!\p{L})O(?!\p{L})/iu.test(a ? a + b : l[0])) return { why: doubt('O') };
    return { at: position(!a ? l[0] : re === NAMED[0] ? `lat ${a}; lon ${b}` : `lat ${b}; lon ${a}`) };
  }
  for (const re of PAIRS) {
    const l = around(re);
    if (!l) continue;
    if (crowded(l)) return {};
    const [pair, lead, after] = l,
      end = LAST.exec(pair),
      word = end?.[1] || '',
      first = end ? pair.slice(0, end.index) : pair, // without that direction
      both = /\p{L}/u.test(first),
      signed = /^-|[\s,;/]-/.test(pair); // who writes a minus means no direction by what stands behind it
    let it = pair;
    if (/^O$/i.test(word)) return { why: doubt(word) };
    if (word && !both) {
      const way = letterOf(word);
      if (word.length > 1 && /^[\s,]*\p{L}/u.test(after) && way !== 'E') {
        // “52.52, 13.405 West Berlin” is in the east, and “40.71, 74.01 West New York” in the west
        if (way === 'W' && !signed) return { why: doubt(word) };
        it = first;
      } else if (/[NS]/.test(way)) return { why: doubt(word) };
    }
    if (!word && !signed) {
      const x = LATER.exec(after),
        y = OTHER.exec(after) || (!both && AHEAD.exec(lead));
      if (x && (x[1] || /^[\s.)]*$/.test(after.slice(x[0].length)))) return { why: doubt(x[2]) };
      if (y) return { why: doubt(y[1] || y[2]) };
    }
    return { at: position(it, longitudeFirst(lead, after)) };
  }
  return {};
}
/** Whether the words or the code around two numbers say that the longitude comes first: “lon/lat 2.2945 48.8584”, POINT(2.2945 48.8584). */
function longitudeFirst(before, after) {
  if (/(?:POINT\s*(?:Z|M|ZM)?\s*\(|<coordinates>|"+coordinates"+\s*:\s*\[)\s*$/i.test(before)) return true;
  const name = `(?:${LAT_NAME}|${LON_NAME})`,
    lead =
      new RegExp(
        `(?:(?<!\\p{L})${name}|\\p{L}*(?:lat|lng|lon|long)(?=${name}))(?:[^\\p{L}\\d]*(?:(?:and|und|et|y|e)\\s+)?${name})?[^\\p{L}\\d]*$`,
        'iu',
      ).exec(before)?.[0] || '',
    tail = new RegExp(`^[^\\p{L}\\d]*${name}(?:[^\\p{L}\\d]*${name})?(?!\\p{L})`, 'iu').exec(after)?.[0] || '';
  // “Ha Long 20.9101, 107.1839” is a bay
  if (/^long\W*$/i.test(lead) && !tail) return false;
  return order(`${lead} 1, 1 ${tail}`) === 'lon';
}
/* A line or an area as programs for maps write it has many positions, the longitude first: “LINESTRING (2.29 48.85, 2.3 48.86)”. */
const SHAPE =
  /(?<![\p{L}\d])(?:LINESTRING|POLYGON|MULTI(?:POINT|LINESTRING|POLYGON))\s*(?:ZM|Z|M)?\s*\(\s*[(\d.+-]|"+coordinates"+\s*:\s*\[\s*\[/iu;
const LONGEST = 5000; // signs; the address of a map is long, a whole document is not looked through
/** What a link in a text says, see readLink() in maplink.js: { at }, { two }, { short }, { shifted }, or null. rest: what is beside it. */
function inLink(s) {
  const { links, rest } = linksIn(s);
  if (links.length) {
    const l = links.map(readLink),
      best = l.find(x => x?.at) || l.find(x => x?.two) || l.find(x => x?.shifted) || l.find(x => x?.short);
    return { ...best, link: true, rest };
  }
  const piece = pieceOfLink(s),
    r = piece && readLink(piece);
  return r && (r.at || r.two) ? { ...r, rest: '' } : null;
}
/**
 * [latitude, longitude], or null when the text holds no position, or one that can be read in two ways (see eitherWay). alone: it has to
 * be a position and nothing else, without a name beside it.
 */
export function parseCoords(text, { alone = false } = {}) {
  const s = String(text ?? '').trim();
  if (!s || s.length > LONGEST) return null;
  // what Android sends: geo:48.8584,2.2945?z=17, or geo:0,0?q=48.8584,2.2945(Eiffel Tower)
  const geo = new RegExp(`^geo:\\s*${N}\\s*,\\s*${N}`, 'i').exec(s);
  if (geo) {
    const q = new RegExp(`[?&]q=(?:loc:)?${N}(?:,|%2C)\\s*${N}`, 'i').exec(s);
    if (q) return ok(+q[1], +q[2]);
    return !+geo[1] && !+geo[2] && /[?&]q=/i.test(s) ? null : ok(+geo[1], +geo[2]);
  }
  const l = inLink(s);
  if (l) return l.at || (l.rest && !l.two ? parseCoords(l.rest) : null);
  if (SHAPE.test(s)) return null;
  if (s.length > 1000) return fromCode(s);
  const t = signs(s),
    bare = t.replace(LABEL, '');
  return position(t) || (bare !== t && position(bare)) || (alone ? null : along(s).at || null);
}
/**
 * A link whose two numbers can be read both ways, because its site is not known here: [[48.8584, 2.2945], [2.2945, 48.8584]], the way
 * most sites write it first. Else null.
 */
export function eitherWay(text) {
  const s = String(text ?? '').trim(),
    two = s.length <= LONGEST && inLink(s)?.two;
  return two ? [two, [two[1], two[0]]] : null;
}

/* Numbers that are the names of places all the same: postcodes. */
const POST = /^\d{3,6}$|^\d{3} \d{2}$|^\d{3}-\d{4}$|^\d{5}-\d{3,4}$|^\d{2}-\d{3}$/,
  /* Words that stand in a position, also in other languages. */
  PARTS =
    /(?<![\p{L}\d])(?:geo|gps|psn|posn?|position|coords?|co-?ordinates?|lat(?:itude)?|lon(?:g(?:itude)?)?|lng|deg(?:rees)?|min(?:utes)?|sec(?:onds)?|utm|mgrs|zone|north|south|east|west|nord|s[uü]d|ost|est|ouest|oeste|norte|sur|este|ovest|point|m)(?![\p{L}\d])/giu;
const GRID = /(?<![\p{L}\d])\d{1,2}[C-HJ-NP-X]\s?[A-HJ-NP-Z]{2}\s?\d{2,6}\s?\d{2,6}(?![\p{L}\d])/u,
  UTM = /(?<![\p{L}\d])\d{1,2}\s?[C-HJ-NP-X]\s+\d{6}(?:\.\d+)?\D{1,4}\d{5,7}(?!\d)/u,
  BESIDE = new RegExp(`(?<![\\p{L}\\d.,+-])${one(2)}[\\s,;/]+${one(2)}${END}`, 'iu');
/**
 * Whether a text that is not a position looks like one with a slip in it. Two numbers with four decimals, or two with fewer side by side,
 * or minutes, are never an address; “Av. Paulista, 1.578, 01.310-200 São Paulo” is one. Else there must be no word at all:
 * “4x.85, 2.29” is a position with a slip, “Hauptstr. 12.5” and “I-81 @ 0.5” are not.
 */
function slip(s) {
  if (/\d[.,]\d{4,}[^]*\D\d{1,3}[.,]\d{4,}/.test(s) || BESIDE.test(s)) return true;
  if (/\d\s*[°º]\s*\d{1,2}(?:[.,]\d+)?\s*['’′‘]/.test(s)) return true;
  if (/(?<![\p{L}\d])\d{4,6}(?:\.\d+)?[NS][\s,/-]*\d{4,7}(?:\.\d+)?[EWO](?!\p{L})/iu.test(s)) return true;
  if (GRID.test(s) || UTM.test(s)) return true;
  const t = s.replace(PARTS, ' '),
    word =
      /\p{L}{3}|(?<!\p{L})\p{L}{1,2}-\d/u.test(t) || t.split(/[\s,;/()[\]]+/).some(x => /\p{L}{2}/u.test(x) && !/\d/.test(x));
  return !word && /^geo:|\d\p{L}{0,2}\.\p{L}?\d|\d,\d{2,}(?![\p{L}\d])|\d\s*[°º]/iu.test(s);
}
/**
 * Why a text is no place name to look for, as a sentence for the reader, or '' when it can be one. Links and mistyped positions never
 * go to a search service: they could not be found there, and they can say more than somebody wants to tell it.
 */
export function notAName(text) {
  const s = String(text ?? '').trim();
  if (!s || parseCoords(s)) return '';
  if (s.length > 1000) return 'This text is too long for the name of a place.';
  const two = eitherWay(s),
    link = inLink(s);
  if (!link && SHAPE.test(s)) return 'This is a line or an area and no single place. Import in Geolocation shows it on the map.';
  if (two) {
    const [a, b] = two.map(x => x.join(', '));
    return `This link holds ${a.replace(', ', ' and ')}, but does not say which of them is the latitude. Type it as ${a} or as ${b}, the latitude first.`;
  }
  if (
    /\/{3}\p{L}{2,}\.\p{L}{2,}\.\p{L}{2,}|^\/{0,2}\p{Ll}{4,}\.\p{Ll}{3,}\.\p{Ll}{3,}$|(?:what3words\.com|w3w\.co)\/\p{L}{2,}\./u.test(
      s,
    )
  )
    return 'These look like three words of what3words, which only its own site can turn into a place. Open them there and copy the coordinates.';
  if (link?.shifted)
    return 'Maps made in China show every position up to 700 metres away from where it is, so this link is not read. Type the name of the place instead.';
  if (link?.short)
    return 'This short link hides its position. Open it in the browser, then copy the long address from there and paste it here. The name of the place works too.';
  if (link || /^geo:\s*0[.0]*,\s*0|^(?:javascript|data|tel|sms|facetime|urn|about|blob):/i.test(s))
    return 'There is no position in this link that can be read here. Type the coordinates or the name of the place instead.';
  if (/[^\s@<>(]+@(?:[\p{L}\d-]+\.)+\p{L}{2,}(?![\p{L}\d])/u.test(refang(s))) return 'This is an e-mail address, not a place.';
  if (/^(?:[a-z]:\\|[\\/~]+[^\\/\s]+[\\/])/i.test(s)) return 'This is where a file is kept, not a place on the map.';
  const short = shortCode(s);
  if (short) return short.town ? '' : `This short code needs its town, such as “${short.code} Paris”.`;
  if (
    /(?<![\p{L}\d])(?=[A-Z]*\d)[A-Z\d]{2,8}\+[A-Z\d]{0,7}(?![\p{L}\d+])|^(?=.*\d)(?=.*[A-Z])[23456789CFGHJMPQRVWX]{8}$/u.test(
      s,
    ) ||
    /^[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]*$/i.test(s)
  )
    return 'This plus code cannot be read. One looks like 8FW4V75V+8Q, or like V75V+8Q with a town. A 0, a 1 or the letter O never stands in it.';
  if (GRID.test(s) || /^\d{1,2}\s*[C-HJ-NP-X]\s*[A-HJ-NP-Z][A-HJ-NP-V](?:\s*\d)+$/i.test(s.replace(LABEL, '')))
    return 'This looks like a grid reference (MGRS), but its digits cannot be split in two halves of one length. Check whether one is missing.';
  if (UTM.test(s))
    return 'This looks like a UTM position, but its letter and its numbers do not belong together. Check them, or type latitude and longitude.';
  if (vinOf(s) || vinLike(s) || /^V\.?I\.?N\b\W.*(?<![A-Z\d])(?=[A-Z]*\d+[A-Z])[A-Z\d]{8}/i.test(s))
    return 'This looks like the number of a vehicle, not like the name of a place. It can be looked up in Investigate.';
  if (ibanOf(s)) return 'This is the number of a bank account, not the name of a place. It can be looked up in Investigate.';
  // the name of an account, the fingerprint of a file: no town or street is written like that
  if (!slip(s) && /^(?=(?:\D*\d){4})(?=.*[A-Z])[A-Z\d]{12,}$/i.test(s))
    return 'So many letters and digits in one word are no name of a place. It can be a username or a number of something: look it up in Investigate.';
  const open = along(s).why;
  if (open) return open;
  // what is left without the words and letters that stand in a position
  const t = s.replace(LABEL, ''),
    bare = t.replace(PARTS, ' ').replace(/(?<!\p{L})[NSEW](?!\p{L})/giu, ' ');
  if (!/\d/.test(bare) || POST.test(s) || /^[NSEW]\d{1,2}$/i.test(s) || (/\p{L}/u.test(bare) && !slip(s))) return '';
  const wrong = /(?<![\p{L}\d.,])[\d.,]*\d?[.,]?\p{L}{1,2}[.,]?\d[\d.,]*(?![\p{L}])/u.exec(bare)?.[0];
  if (wrong && /\d\p{L}|\p{L}[.,]?\d/u.test(wrong) && !/\p{L}{3}/u.test(bare))
    return `There is a letter among the digits of “${wrong.replace(/^[.,]+|[.,]+$/g, '')}”. Write a position like 48.8583, 2.2945, latitude first.`;
  if (/[°º'’′"”″\d]\s*O(?!\p{L})/u.test(bare) && !/\p{L}{2}/u.test(bare)) return doubt('O');
  const l = (bare.replace(DASH, '-').match(/-?\d+(?:\.\d+)?/g) || []).map(Number),
    plain = l.length === 2 && !/(?<!\p{L})[NSEW](?!\p{L})/iu.test(t);
  if (l.length < 2 && /\p{L}/u.test(s) && !/\d[.,]\d|[°º]|\d{4}/.test(s)) return ''; // “E 14”, “Zone 1”
  if (l.length < 2) return 'A position needs two numbers, latitude and then longitude, such as 48.8583, 2.2945.';
  const high = /(\d+(?:\.\d+)?)\s*[°º]?\s*[NS](?!\p{L})|(?<!\p{L})[NS]\s*(\d+(?:\.\d+)?)/iu.exec(t),
    north = +(high?.[1] ?? high?.[2] ?? 0);
  if (l.length === 2 && north > 90 && north < 1000) return `Latitude goes from -90 to 90, so ${north} cannot be one.`;
  if (plain && Math.abs(l[0]) > 90 && Math.abs(l[0]) <= 180 && Math.abs(l[1]) <= 90)
    return `Latitude goes from -90 to 90 and comes first, so ${l[0]} cannot be one. Perhaps the two numbers are the wrong way round.`;
  if (plain && Math.abs(l[0]) > 90) return 'Latitude goes from -90 to 90 and comes first, then longitude, from -180 to 180.';
  if (plain && Math.abs(l[1]) > 180) return `Longitude goes from -180 to 180, so ${l[1]} cannot be one. Latitude comes first.`;
  return 'These numbers cannot be read as a position. Write it like 48.8583, 2.2945, latitude first, or like 48°51′30″N 2°17′40″E.';
}

/* ---- a link that opens Geoint at a place ---- */
const SPOT = 15; // STREET in geo.js, which needs this file first
/**
 * The address of Geoint with a pin at a place. Other parts of the app only need this link. at: a time in ms, or the clock time
 * there as it stands in a photo ("2026-05-01T13:04:05", without a zone). dir: where the camera pointed, in degrees. mag: that
 * was counted from magnetic north. name: what the place or the photo is called. tab: the part of Geoint that is open; it stands only
 * in an address that Geoint wrote itself, and there name is the place and from the photo the time came with. older: it looks for the
 * older satellite pictures at once. near: how near one has to come to see what stands there, as zoomTo in js/map/layers.js, where that is
 * more than one spot: a town, or a country of which this is only the middle.
 */
export function geoLink({ lat, lon, at, dir, mag, name, tab, from, older, near }) {
  const more = new URLSearchParams();
  if (at != null && at !== '') more.set('t', typeof at === 'number' ? new Date(at).toISOString().slice(0, 19) + 'Z' : at);
  if (Number.isFinite(dir)) more.set('dir', Math.round(dir * 10) / 10);
  if (mag) more.set('mag', 1);
  if (name) more.set('name', String(name).slice(0, 80));
  if (from) more.set('from', String(from).slice(0, 80));
  if (tab) more.set('tab', tab);
  if (older) more.set('older', 1);
  if (near < SPOT) more.set('near', Math.round(near * 10) / 10);
  return `#/investigate/geoint/${(+lat).toFixed(6)},${(+lon).toFixed(6)}${more.size ? '/' + more : ''}`;
}
/** What such an address says, or null: { lat, lon, at, dir, mag, name, tab, from, older, near }. */
export function readGeoLink(hash) {
  const m = /^#\/investigate\/geoint\/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:\/(.*))?$/.exec(hash),
    at = m && ok(+m[1], +m[2]);
  if (!at) return null;
  const q = new URLSearchParams(m[3] || ''),
    t = q.get('t') || '',
    dir = q.get('dir');
  return {
    lat: at[0],
    lon: at[1],
    at: /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?Z?$/.test(t) && !isNaN(Date.parse(t)) ? (t.endsWith('Z') ? Date.parse(t) : t) : null,
    dir: dir !== null && +dir >= 0 && +dir <= 360 ? +dir : null,
    mag: q.has('mag'),
    name: (q.get('name') || '').slice(0, 80),
    tab: (q.get('tab') || '').slice(0, 20),
    from: (q.get('from') || '').slice(0, 80),
    older: q.has('older'),
    near: /^\d\d?(\.\d+)?$/.test(q.get('near')) && +q.get('near') < SPOT ? +q.get('near') : undefined,
  };
}
