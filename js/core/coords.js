// Reads a position out of whatever people paste: numbers, degrees and minutes, map links, MGRS, UTM and plus codes.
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
  const m = /^((?:[23456789CFGHJMPQRVWX]{2}){1,3}\+[23456789CFGHJMPQRVWX]{2,7})(?:[\s,]+(.*))?$/is.exec(
    String(text ?? '').trim(),
  );
  return m && { code: m[1].toUpperCase(), town: (m[2] || '').trim() };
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
/** The short links of OpenStreetMap hold the position themselves. */
function osmGo(s) {
  const signs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_~',
    c = /(?:osm|openstreetmap)\.org\/go\/([\w~@]+)/i.exec(s)?.[1].replace(/@/g, '~');
  if (!c) return null;
  let [x, y, size] = [0, 0, 1];
  for (const k of c) {
    const v = signs.indexOf(k);
    for (let i = 5; i > 0; i -= 2) {
      size /= 2;
      x += ((v >> i) & 1) * size;
      y += ((v >> (i - 1)) & 1) * size;
    }
  }
  // the middle of the square that is left
  return ok((y + size / 2) * 180 - 90, (x + size / 2) * 360 - 180);
}
const N = '(-?\\d{1,3}(?:\\.\\d+)?)',
  FINE = '(-?\\d{1,3}\\.\\d{2,})',
  COMMA = '(?:,|%2C)(?:\\+|%20|\\s)*',
  SEP = '(?:,|%2C|\\s|\\+|%20)+',
  pair = (re, s) => {
    const m = new RegExp(re, 'i').exec(s);
    return m && [+m[1], +m[2]];
  };
/* Links with a latitude before the longitude, the surest ones first. */
const LINKS = [
  `!3d${N}!4d${N}`, // the pin in a Google Maps place link; the @ part is only the middle of the view
  `[?&]coordinate=${N}${COMMA}${N}`, // what an iPhone shares from Apple Maps
  `[?&](?:q|query|ll|sll|center|destination|daddr|cbll|viewpoint|cp|latlng|to|pin)=(?:loc:|geo:|ll\\.)?${N}(?:,|%2C|~|\\s|\\+|%20)+${N}(?![\\d.])`,
  `[?&]mlat=${N}&mlon=${N}`,
  `[?&]sp=point\\.${N}_${N}`,
  `/(?:search|dir|place)/(?:loc:)?${N}${COMMA}${N}`,
  `@${N},${N}`,
  `#(?:.*&)?map=[\\d.]+/${N}/${N}`,
  `#(?:.*&)?view=${N}${COMMA}${N}`, // Zoom Earth
  `[?&]map=${N}${COMMA}${N}`, // Here
  `#[\\d.]+/${FINE}/${FINE}`, // many maps: how close, latitude, longitude
  `[/?#=]${FINE}${COMMA}${FINE}(?![\\d.])`, // SunCalc, Satellites.pro, Flightradar24, Windy
];
function fromLink(s) {
  // these write longitude first
  if (/yandex\./i.test(s)) {
    const at = pair(`[?&](?:pt|whatshere(?:\\[|%5B)point(?:\\]|%5D))=${N}${SEP}${N}`, s) || pair(`[?&]ll=${N}${SEP}${N}`, s);
    return at && ok(at[1], at[0]);
  }
  if (/\/\/(?:www\.)?2gis\./i.test(s)) {
    const at = pair(`[/=]${FINE}(?:,|%2C)${FINE}`, s);
    return at && ok(at[1], at[0]);
  }
  const go = osmGo(s);
  if (go) return go;
  const wiki = /geohack[^?]*\?.*?params=([\d._]+_[NS]_[\d._]+_[EW])/i.exec(s);
  if (wiki) return parseCoords(wiki[1].replace(/_/g, ' '));
  if (!new RegExp(LINKS[0]).test(s)) {
    // a position in degrees as the name of the place is more exact than the middle of the view behind it
    const name = (/\/maps\/(?:place|search)\/([^/?#]+)/i.exec(s) || /[?&](?:q|query|destination)=([^&#]+)/i.exec(s))?.[1];
    let at = null;
    if (name)
      try {
        at = parseCoords(decodeURIComponent(name.replace(/\+/g, ' ')));
      } catch {
        // a broken address
      }
    if (at) return at;
  }
  for (const re of LINKS) {
    const at = pair(re, s);
    if (at) return ok(...at);
  }
  // latitude and longitude as two parts of the address, in any order
  const one = names => new RegExp(`[?&#/](?:${names})[=:]${N}(?![\\d.])`, 'i').exec(s)?.[1],
    [lat, lon] = [one('lat|latitude|centery'), one('lon|lng|long|longitude|centerx')];
  return lat !== undefined && lon !== undefined ? ok(+lat, +lon) : null;
}
const HOST = '(?:[a-z\\d-]+\\.)+',
  BARE = new RegExp(`^${HOST}[a-z]{2,}(?::\\d+)?[/?#]\\S*$|^${HOST}(?:com|org|net|gl|app|earth|pro|io|link)$`, 'i');
/** What is a link in a text, or ''. People often paste the name of the place along with it. */
const linkIn = s => /\b[a-z][a-z\d+.-]*:\/\/\S+/i.exec(s)?.[0] || (BARE.test(s) ? s : '');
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
/* Degrees, minutes and seconds run together, as notices to pilots and sailors write them: 485130N0021740E, N4851E00217. */
function runTogether(s) {
  const part = '(\\d{4}|\\d{6}(?:\\.\\d+)?)',
    long = '(\\d{5}|\\d{7}(?:\\.\\d+)?)',
    m =
      new RegExp(`^${part}([NS])[\\s,/]*${long}([EW])(?:\\d{3})?$`, 'i').exec(s) ||
      new RegExp(`^([NS])${part}[\\s,/]*([EW])${long}$`, 'i').exec(s);
  if (!m) return null;
  const [a, A, b, B] = /\d/.test(m[1]) ? m.slice(1) : [m[2], m[1], m[4], m[3]],
    deg = (v, n, letter) => {
      const [d, min, sec] = [+v.slice(0, n), +v.slice(n, n + 2), +(v.slice(n + 2) || 0)];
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
  const t = new RegExp(`^\\{.*"lat(?:itude)?"\\s*:\\s*${N}.*"(?:lon|lng|longitude)"\\s*:\\s*${N}`, 's').exec(s);
  return t && ok(+t[1], +t[2]);
}
const DASH = /[\u2010-\u2015\u2212\ufe58\ufe63\uff0d]/g;
/** [latitude, longitude], or null when the text is not a position. */
export function parseCoords(text) {
  let s = String(text ?? '').trim();
  if (!s) return null;
  if (/^geo:/i.test(s)) {
    const m = new RegExp(`^geo:${N},${N}`, 'i').exec(s);
    return m && ok(+m[1], +m[2]);
  }
  const link = linkIn(s);
  if (link) return fromLink(link);
  const code = plusCode(s) || mgrs(s) || runTogether(s) || fromCode(s);
  if (code) return code;
  // UTM, with the letter of its band or, as it is written here, with the half of the Earth
  let m =
    /^(?:utm|zone|\s)*(\d{1,2})\s*([C-HJ-NP-X])\s+(\d{6}(?:\.\d+)?)\s*(?:m?E)?[\s,]+(\d{1,7}(?:\.\d+)?)\s*(?:m?N)?$/i.exec(s) ||
    /^(?:utm|\s)*zone\s*(\d{1,2}),?\s*(north|south)[,\s]+(\d{6}(?:\.\d+)?)\s*m?\s*east[,\s]+(\d{1,7}(?:\.\d+)?)\s*m?\s*north$/i.exec(
      s,
    );
  if (m && +m[1] >= 1 && +m[1] <= 60)
    return fromUtm(+m[1], m[2].length > 1 ? /^n/i.test(m[2]) : m[2].toUpperCase() >= 'N', +m[3], +m[4]);
  // ISO 6709, as videos hold it: +48.8577+002.2950+035/
  m = /^([+-]\d{1,2}\.\d+)([+-]\d{1,3}\.\d+)(?:[+-][\d.]+)?(?:CRS\w*)?\/?$/.exec(s);
  if (m) return ok(+m[1], +m[2]);
  s = s
    .replace(/^[([]\s*|\s*[)\]]$/g, '')
    .replace(/\b(?:lat(?:itude)?|lon(?:g(?:itude)?)?|lng)\b\s*[:=]?\s*/gi, ' ')
    .replace(DASH, '-')
    // what some programs make of a minus: "40.7128, – 74.0060"
    .replace(/(^|[,;/])(\s*)-\s+(?=\d)/g, '$1$2-')
    .trim();
  // decimal commas, as in "51,5074; -0,1278"
  if (/^-?\d+,\d+\s*[;\s]\s*-?\d+,\d+$/.test(s)) s = s.replace(/(\d),(\d)/g, '$1.$2');
  const both = (a, b) => {
    const x = half(a),
      y = half(b);
    if (!x || !y) return null;
    const flip = /[EW]/.test(x.L) || /[NS]/.test(y.L);
    if (flip && (/[NS]/.test(x.L) || /[EW]/.test(y.L))) return null;
    return flip ? ok(y.v, x.v) : ok(x.v, y.v);
  };
  m = s.split(/\s*[,;/]\s*/);
  if (m.length === 2) return both(m[0], m[1]);
  if (m.length > 2) return null;
  // letters show where one half ends: "N 40° 42′ 46″ W 74° 0′ 21″", "40.7128° N 74.006° W"
  m = /^([NSEW][^NSEW]+?)\s*([NSEW][^NSEW]+)$/i.exec(s) || /^([^NSEW]+[NSEW])\s*([^NSEW]+[NSEW])$/i.exec(s);
  if (m) return both(m[1], m[2]);
  // two plain numbers need decimals: "12 34" is more likely something else
  m = /^([+-]?\d{1,2}\.\d+)°?\s+([+-]?\d{1,3}\.\d+)°?$/.exec(s);
  return m ? ok(+m[1], +m[2]) : null;
}

/* Numbers that are the names of places all the same: postcodes. */
const POST = /^\d{3,6}$|^\d{3} \d{2}$|^\d{3}-\d{4}$|^\d{5}-\d{3,4}$|^\d{2}-\d{3}$/;
/**
 * Why a text is no place name to look for, as a sentence for the reader, or '' when it can be one. Links and mistyped positions never
 * go to a search service: they could not be found there, and they can say more than somebody wants to tell it.
 */
export function notAName(text) {
  const s = String(text ?? '').trim();
  if (!s || parseCoords(s)) return '';
  const link = linkIn(s);
  if (link) {
    if (
      /^(?:[a-z]+:\/\/)?(?:maps\.app\.goo\.gl|goo\.gl|g\.co|maps\.apple(?!\.)|her\.is|share\.here\.com|w3w\.co|bit\.ly|t\.co|tinyurl\.com|yandex\.\w+\/maps\/-)/i.test(
        link,
      )
    )
      return 'This short link hides its position. Open it in the browser, then copy the long address from there and paste it here. The name of the place works too.';
    return 'There is no position in this link that can be read here. Type the coordinates or the name of the place instead.';
  }
  if (/^\/{0,3}\p{Ll}{4,}\.\p{Ll}{3,}\.\p{Ll}{3,}$/u.test(s))
    return 'These look like three words of what3words, which only its own site can turn into a place. Open them there and copy the coordinates.';
  if (/^\S+@\S+\.\S+$/.test(s)) return 'This is an e-mail address, not a place.';
  const short = shortCode(s);
  if (short) return short.town ? '' : `This short code needs its town, such as “${short.code} Paris”.`;
  if (/^[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]*$/i.test(s))
    return 'This plus code is not complete. It looks like 8FW4V75V+8Q, or like V75V+8Q with a town.';
  if (/^\d{1,2}\s*[C-HJ-NP-X]\s*[A-HJ-NP-Z][A-HJ-NP-V](?:\s*\d)+$/i.test(s))
    return 'This looks like a grid reference (MGRS), but its digits cannot be split in two halves of one length. Check whether one is missing.';
  // what is left without the words and letters that stand in a position
  const bare = s
    .replace(
      /\b(?:lat(?:itude)?|lon(?:g(?:itude)?)?|lng|deg(?:rees)?|min(?:utes)?|sec(?:onds)?|utm|zone|north|south|east|west|POINT|m)\b/gi,
      ' ',
    )
    .replace(/(?<!\p{L})[NSEW](?!\p{L})/giu, ' ');
  if (!/\d/.test(bare) || /\p{L}/u.test(bare) || POST.test(s) || /^[NSEW]\d{1,2}$/i.test(s)) return '';
  const l = (s.replace(DASH, '-').match(/-?\d+(?:\.\d+)?/g) || []).map(Number),
    plain = l.length === 2 && !/[NSEW]/i.test(s);
  if (l.length < 2) return 'A position needs two numbers, latitude and then longitude, such as 48.8583, 2.2945.';
  if (plain && Math.abs(l[0]) > 90 && Math.abs(l[0]) <= 180 && Math.abs(l[1]) <= 90)
    return `Latitude goes from -90 to 90 and comes first, so ${l[0]} cannot be one. Perhaps the two numbers are the wrong way round.`;
  if (plain && Math.abs(l[0]) > 90) return 'Latitude goes from -90 to 90 and comes first, then longitude, from -180 to 180.';
  if (plain && Math.abs(l[1]) > 180) return `Longitude goes from -180 to 180, so ${l[1]} cannot be one. Latitude comes first.`;
  return 'These numbers cannot be read as a position. Write it like 48.8583, 2.2945, latitude first, or like 48°51′30″N 2°17′40″E.';
}

/* ---- a link that opens Geoint at a place ---- */
/**
 * The address of Geoint with a pin at a place. Other parts of the app only need this link. at: a time in ms, or the clock time
 * there as it stands in a photo ("2026-05-01T13:04:05", without a zone). dir: where the camera pointed, in degrees. mag: that
 * was counted from magnetic north. name: what the place or the photo is called. tab: the part of Geoint that is open; it stands only
 * in an address that Geoint wrote itself, and there name is the place and from the photo the time came with. older: it looks for the
 * older satellite pictures at once.
 */
export function geoLink({ lat, lon, at, dir, mag, name, tab, from, older }) {
  const more = new URLSearchParams();
  if (at != null && at !== '') more.set('t', typeof at === 'number' ? new Date(at).toISOString().slice(0, 19) + 'Z' : at);
  if (Number.isFinite(dir)) more.set('dir', Math.round(dir * 10) / 10);
  if (mag) more.set('mag', 1);
  if (name) more.set('name', String(name).slice(0, 80));
  if (from) more.set('from', String(from).slice(0, 80));
  if (tab) more.set('tab', tab);
  if (older) more.set('older', 1);
  return `#/investigate/geoint/${(+lat).toFixed(6)},${(+lon).toFixed(6)}${more.size ? '/' + more : ''}`;
}
/** What such an address says, or null: { lat, lon, at, dir, mag, name, tab, from, older }. */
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
  };
}
