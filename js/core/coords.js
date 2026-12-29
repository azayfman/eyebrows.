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
  const m = /^(\d{1,2})\s*([C-HJ-NP-X])\s*([A-HJ-NP-Z])([A-HJ-NP-V])\s*(\d{1,5})?\s*(\d{1,5})?$/i.exec(s);
  if (!m) return null;
  const zone = +m[1],
    band = m[2].toUpperCase();
  let d = (m[5] || '') + (m[6] || '');
  if (zone < 1 || zone > 60 || d.length % 2 || (m[6] && m[5].length !== m[6].length)) return null;
  const h = d.length / 2,
    size = 10 ** (5 - h),
    // the middle of the square that was named
    e1 = (h ? +d.slice(0, h) * size : 0) + size / 2,
    n1 = (h ? +d.slice(h) * size : 0) + size / 2,
    col = 'ABCDEFGHJKLMNPQRSTUVWXYZ'.indexOf(m[3].toUpperCase()),
    set = (zone - 1) % 3,
    e100 = col - set * 8 + 1;
  if (e100 < 1 || e100 > 8) return null;
  const row = 'ABCDEFGHJKLMNPQRSTUV'.indexOf(m[4].toUpperCase()),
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
