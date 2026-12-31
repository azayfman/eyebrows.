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
function plusCode(s) {
  const m = /^([23456789CFGHJMPQRVWX]{8})\+([23456789CFGHJMPQRVWX]{2,7})?$/i.exec(s);
  if (!m) return null;
  const A = '23456789CFGHJMPQRVWX',
    d = (m[1] + (m[2] || '')).toUpperCase();
  let lat = -90,
    lon = -180,
    size = 20;
  for (let i = 0; i < Math.min(10, d.length); i += 2) {
    lat += A.indexOf(d[i]) * size;
    lon += A.indexOf(d[i + 1]) * size;
    if (i + 2 < Math.min(10, d.length)) size /= 20;
  }
  let h = size,
    w = size;
  for (const c of d.slice(10)) {
    h /= 5;
    w /= 4;
    lat += Math.floor(A.indexOf(c) / 4) * h;
    lon += (A.indexOf(c) % 4) * w;
  }
  return ok(lat + h / 2, lon + w / 2);
}
const N = '(-?\\d{1,3}(?:\\.\\d+)?)',
  SEP = '(?:,|%2C|\\s|\\+|%20)+';
function fromLink(s) {
  if (/yandex\./i.test(s)) {
    // Yandex writes longitude first
    const m =
      new RegExp(`[?&](?:pt|whatshere(?:\\[|%5B)point(?:\\]|%5D))=${N}${SEP}${N}`, 'i').exec(s) ||
      new RegExp(`[?&]ll=${N}${SEP}${N}`, 'i').exec(s);
    return m && ok(+m[2], +m[1]);
  }
  for (const re of [
    `!3d${N}!4d${N}`, // the pin in a Google Maps place link; the @ part is only the middle of the view
    `[?&](?:q|query|ll|sll|center|destination|daddr|cbll|viewpoint|cp|sspn_)=(?:loc:|geo:)?${N}(?:,|%2C|~|\\s|\\+|%20)+${N}(?![\\d.])`,
    `[?&]mlat=${N}&mlon=${N}`,
    `[?&]lat(?:itude)?=${N}&(?:lon|lng|long|longitude)=${N}`,
    `/(?:search|dir|place)/(?:loc:)?${N}(?:,|%2C)(?:\\+|%20|\\s)*${N}`,
    `@${N},${N}`,
    `#map=[\\d.]+/${N}/${N}`,
    `[?&]sp=point\\.${N}_${N}`,
  ]) {
    const m = new RegExp(re, 'i').exec(s);
    if (m) return ok(+m[1], +m[2]);
  }
  return null;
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
/** [latitude, longitude], or null when the text is not a position. */
export function parseCoords(text) {
  let s = String(text ?? '').trim();
  if (!s) return null;
  if (/^geo:/i.test(s)) {
    const m = new RegExp(`^geo:${N},${N}`, 'i').exec(s);
    return m && ok(+m[1], +m[2]);
  }
  if (/^https?:|[a-z]\.[a-z]{2,}\//i.test(s)) return fromLink(s);
  const code = plusCode(s) || mgrs(s);
  if (code) return code;
  let m = /^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d{6}(?:\.\d+)?)\s*(?:m?E)?[\s,]+(\d{1,7}(?:\.\d+)?)\s*(?:m?N)?$/i.exec(s);
  if (m && +m[1] >= 1 && +m[1] <= 60) return fromUtm(+m[1], m[2].toUpperCase() >= 'N', +m[3], +m[4]);
  s = s
    .replace(/^[([]\s*|\s*[)\]]$/g, '')
    .replace(/\b(?:lat(?:itude)?|lon(?:g(?:itude)?)?|lng)\b\s*[:=]?\s*/gi, ' ')
    .replace(/\u2212/g, '-')
    .trim();
  // decimal commas, as in "51,5074; -0,1278"
  if (/^-?\d+,\d+\s*[;\s]\s*-?\d+,\d+$/.test(s)) s = s.replace(/(\d),(\d)/g, '$1.$2');
  const pair = (a, b) => {
    const x = half(a),
      y = half(b);
    if (!x || !y) return null;
    const flip = /[EW]/.test(x.L) || /[NS]/.test(y.L);
    if (flip && (/[NS]/.test(x.L) || /[EW]/.test(y.L))) return null;
    return flip ? ok(y.v, x.v) : ok(x.v, y.v);
  };
  m = s.split(/\s*[,;/]\s*/);
  if (m.length === 2) return pair(m[0], m[1]);
  if (m.length > 2) return null;
  // letters show where one half ends: "N 40° 42′ 46″ W 74° 0′ 21″", "40.7128° N 74.006° W"
  m = /^([NSEW][^NSEW]+?)\s*([NSEW][^NSEW]+)$/i.exec(s) || /^([^NSEW]+[NSEW])\s*([^NSEW]+[NSEW])$/i.exec(s);
  if (m) return pair(m[1], m[2]);
  // two plain numbers need decimals: "12 34" is more likely something else
  m = /^([+-]?\d{1,2}\.\d+)°?\s+([+-]?\d{1,3}\.\d+)°?$/.exec(s);
  return m ? ok(+m[1], +m[2]) : null;
}

/* ---- a link that opens Geoint at a place ---- */
/**
 * The address of Geoint with a pin at a place. Other parts of the app only need this link. at: a time in ms, or the clock time
 * there as it stands in a photo ("2026-05-01T13:04:05", without a zone). dir: where the camera pointed, in degrees. mag: that
 * was counted from magnetic north. name: what the place or the photo is called.
 */
export function geoLink({ lat, lon, at, dir, mag, name }) {
  const more = new URLSearchParams();
  if (at != null && at !== '') more.set('t', typeof at === 'number' ? new Date(at).toISOString().slice(0, 19) + 'Z' : at);
  if (Number.isFinite(dir)) more.set('dir', Math.round(dir * 10) / 10);
  if (mag) more.set('mag', 1);
  if (name) more.set('name', String(name).slice(0, 80));
  return `#/investigate/geoint/${(+lat).toFixed(6)},${(+lon).toFixed(6)}${more.size ? '/' + more : ''}`;
}
/** What such an address says, or null: { lat, lon, at, dir, mag, name }. */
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
  };
}
