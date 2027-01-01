// A position written for other programs: UTM, military grid reference (MGRS) and plus code. js/core/coords.js reads them.
const R = Math.PI / 180,
  // the flattened Earth and the map of each zone, as series in n: J. Krüger 1912, with the numbers of C. F. F. Karney 2011
  F = 1 / 298.257223563,
  N = F / (2 - F),
  ROUND = (6378137 / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64),
  E = Math.sqrt(F * (2 - F)),
  SERIES = [
    N / 2 - (2 * N ** 2) / 3 + (5 * N ** 3) / 16 + (41 * N ** 4) / 180,
    (13 * N ** 2) / 48 - (3 * N ** 3) / 5 + (557 * N ** 4) / 1440,
    (61 * N ** 3) / 240 - (103 * N ** 4) / 140,
    (49561 * N ** 4) / 161280,
  ],
  BANDS = 'CDEFGHJKLMNPQRSTUVWX',
  COLUMNS = 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  LINES = 'ABCDEFGHJKLMNPQRSTUV',
  turned = lon => ((((lon + 180) % 360) + 360) % 360) - 180;
/** { zone, band, e, n } in metres on the UTM grid, or null near the poles, where that grid is not defined. */
function onGrid(lat, lon) {
  if (!(lat >= -80 && lat <= 84)) return null;
  lon = turned(lon);
  let zone = Math.floor((lon + 180) / 6) + 1;
  // southern Norway and Svalbard have zones of their own width
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) zone = 32;
  if (lat >= 72 && lon >= 0 && lon < 42) zone = lon < 9 ? 31 : lon < 21 ? 33 : lon < 33 ? 35 : 37;
  const s = Math.sin(lat * R),
    l = (lon - (zone * 6 - 183)) * R,
    t = Math.sinh(Math.atanh(s) - E * Math.atanh(E * s)),
    x = Math.atan2(t, Math.cos(l)),
    y = Math.atanh(Math.sin(l) / Math.hypot(1, t));
  let [e, n] = [y, x];
  SERIES.forEach((a, i) => {
    const k = 2 * (i + 1);
    e += a * Math.cos(k * x) * Math.sinh(k * y);
    n += a * Math.sin(k * x) * Math.cosh(k * y);
  });
  return {
    zone,
    band: BANDS[Math.min(19, Math.floor((lat + 80) / 8))],
    e: 0.9996 * ROUND * e + 5e5,
    n: 0.9996 * ROUND * n + (lat < 0 ? 1e7 : 0),
  };
}
/** "31U 448252 5411935": zone with its letter, metres to the east and to the north. '' near the poles. */
export function utm(lat, lon) {
  const g = onGrid(lat, lon);
  return g ? `${g.zone}${g.band} ${g.e.toFixed(0)} ${g.n.toFixed(0)}` : '';
}
/** "31U DQ 48251 11935", the square of one metre that the place lies in. '' near the poles. */
export function mgrs(lat, lon) {
  const g = onGrid(lat, lon);
  if (!g) return '';
  const part = v => String(Math.floor(v) % 1e5).padStart(5, '0'),
    column = COLUMNS[((g.zone - 1) % 3) * 8 + Math.floor(g.e / 1e5) - 1],
    line = LINES[(Math.floor(g.n / 1e5) + (g.zone % 2 ? 0 : 5)) % 20];
  return `${g.zone}${g.band} ${column}${line} ${part(g.e)} ${part(g.n)}`;
}
const PLUS = '23456789CFGHJMPQRVWX';
/** "8FW4V75V+8Q": a square of an eight-thousandth of a degree, 14 metres high. */
export function plus(lat, lon) {
  // counted in the smallest steps of such codes, as their makers do, so that no rounding moves a place on an edge
  const steps = (v, top, fine) => Math.min(Math.floor(Math.floor(+(v * 8000 * fine).toFixed(6)) / fine), top * 8000 - 1);
  let [y, x] = [steps(Math.max(0, lat + 90), 180, 3125), steps(turned(lon) + 180, 360, 1024)],
    out = '';
  for (let i = 0; i < 5; i++) {
    out = PLUS[y % 20] + PLUS[x % 20] + out;
    [y, x] = [Math.floor(y / 20), Math.floor(x / 20)];
  }
  return `${out.slice(0, 8)}+${out.slice(8)}`;
}
