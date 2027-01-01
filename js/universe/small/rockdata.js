// The asteroid files of scripts/universe/small.mjs, unpacked, and where an asteroid is. Used by the layer and by its worker.
export const RAD = Math.PI / 180,
  GM = 0.00029591220828411956; // pull of the Sun, AU³ per day²
const TAU = 2 * Math.PI,
  TURN = TAU / 2 ** 24;
export const CLASSES = ['IEO', 'ATE', 'APO', 'AMO', 'MCA', 'IMB', 'MBA', 'OMB', 'TJN', 'CEN', 'TNO', 'AST'];
/** Numbers of the bodies that layers/planets.js shows, dwarf planets and other very large ones, with their names there. Left out among the asteroids. */
export const LARGE = new Map(
  Object.entries({
    1: '1 Ceres',
    4: '4 Vesta',
    28978: 'ixion',
    50000: 'quaoar',
    55565: '2002-aw197',
    90377: 'sedna',
    90482: 'orcus',
    120347: 'salacia',
    134340: 'pluto',
    136108: 'haumea',
    136199: 'eris',
    136472: 'makemake',
    174567: 'varda',
    208996: '2003-az84',
    225088: 'gonggong',
    307261: '2002-ms4',
    532037: '2013-fy27',
  }),
);

/** One file as columns. p and q: directions in the plane of the orbit, to the point closest to the Sun and square to it. */
export function unpack(buffer) {
  const v = new DataView(buffer),
    b = new Uint8Array(buffer),
    n = v.getUint32(4, true),
    epoch = v.getFloat64(8, true),
    out = {
      n,
      epoch,
      a: new Float32Array(buffer.slice(16, 16 + 4 * n)),
      code: new Uint32Array(buffer.slice(16 + 4 * n, 16 + 8 * n)),
      m: new Float64Array(n), // mean anomaly on the day "epoch"
      e: new Float32Array(n),
      p: new Float32Array(3 * n),
      q: new Float32Array(3 * n),
      H: new Float32Array(n),
      size: new Uint16Array(buffer.slice(16 + 25 * n, 16 + 27 * n)),
      spin: new Uint16Array(buffer.slice(16 + 27 * n, 16 + 29 * n)),
      albedo: b.slice(16 + 29 * n, 16 + 30 * n),
      sort: b.slice(16 + 30 * n, 16 + 31 * n),
    },
    at = k => 16 + (8 + 3 * k) * n,
    [M, W, O, I, E] = [0, 1, 2, 3, 4].map(at),
    H = 16 + 23 * n,
    read = o => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const w = read(W + j) * TURN,
      o = read(O + j) * TURN,
      t = (read(I + j) / (2 ** 24 - 1)) * Math.PI,
      cw = Math.cos(w),
      sw = Math.sin(w),
      co = Math.cos(o),
      so = Math.sin(o),
      ct = Math.cos(t),
      st = Math.sin(t);
    out.m[i] = read(M + j) * TURN;
    out.e[i] = read(E + j) / (2 ** 24 - 1);
    out.H[i] = v.getUint16(H + 2 * i, true) / 100 - 5;
    out.p[j] = cw * co - sw * so * ct;
    out.p[j + 1] = cw * so + sw * co * ct;
    out.p[j + 2] = sw * st;
    out.q[j] = -sw * co - cw * so * ct;
    out.q[j + 1] = -sw * so + cw * co * ct;
    out.q[j + 2] = cw * st;
  }
  return out;
}
/** The same columns from rows of data/asteroids.json: [name, e, a, i, node, perihelion, anomaly, epoch (Julian day), H, km, moid, class]. */
export function columns(rows, codeOf) {
  const n = rows.length,
    epoch = n ? rows[0][7] - 2451545 : 0,
    f = {
      n,
      epoch,
      code: Uint32Array.from(rows, codeOf),
      m: new Float64Array(n),
      p: new Float32Array(3 * n),
      q: new Float32Array(3 * n),
    };
  Object.assign(f, {
    a: Float32Array.from(rows, r => r[2]),
    e: Float32Array.from(rows, r => r[1]),
    H: Float32Array.from(rows, r => r[8] ?? 25),
    size: Uint16Array.from(rows, r => (r[9] ? Math.round(3000 * Math.log2(r[9] * 1000)) : 0)),
    spin: new Uint16Array(n),
    albedo: new Uint8Array(n),
    sort: Uint8Array.from(rows, r => (CLASSES.indexOf(r[11]) + 12) % 12),
  });
  rows.forEach(([, , a, i, node, peri, m, jd], k) => {
    const [cw, co, ct] = [peri, node, i].map(x => Math.cos(x * RAD)),
      [sw, so, st] = [peri, node, i].map(x => Math.sin(x * RAD));
    f.m[k] = m * RAD + Math.sqrt(GM / a ** 3) * (epoch - (jd - 2451545));
    f.p.set([cw * co - sw * so * ct, cw * so + sw * co * ct, sw * st], 3 * k);
    f.q.set([-sw * co - cw * so * ct, -sw * so + cw * co * ct, cw * st], 3 * k);
  });
  return f;
}
/** Eccentric anomaly from the mean anomaly, for closed orbits. */
export function kepler(m, e) {
  m -= Math.round(m / TAU) * TAU;
  let E = m + e * Math.sin(m) * (1 + e * Math.cos(m));
  if (e > 0.6) E = m + 0.85 * e * Math.sign(m);
  for (let k = 0; k < 24; k++) {
    const s = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
    E -= s;
    if (s < 1e-10 && s > -1e-10) break;
  }
  return E;
}
/** Where number i of a file is on day d, in AU from the Sun. out is filled and returned. */
export function placeOf(f, i, d, out = [0, 0, 0]) {
  const a = f.a[i],
    e = f.e[i],
    E = kepler(f.m[i] + Math.sqrt(GM / (a * a * a)) * (d - f.epoch), e),
    x = a * (Math.cos(E) - e),
    y = a * Math.sqrt(1 - e * e) * Math.sin(E),
    j = 3 * i;
  for (let k = 0; k < 3; k++) out[k] = f.p[j + k] * x + f.q[j + k] * y;
  return out;
}
/** Kilometres across: measured, or else worked out from the brightness and a usual darkness of the surface. */
export const sizeOf = (f, i) => (f.size[i] ? 2 ** (f.size[i] / 3000) / 1000 : guess(f.H[i], f.albedo[i] / 250 || usual(f, i)));
export const guess = (H, albedo) => (1329 / Math.sqrt(albedo)) * 10 ** (-H / 5);
/** What the surface is like where nobody has measured it: more dark ones the further out. The same every time. */
export function typeOf(f, i) {
  const t = (f.sort[i] >> 4) & 7;
  if (t) return t;
  const c = f.sort[i] & 15,
    g = f.albedo[i] / 250,
    dice = ((Math.imul(f.code[i], 2654435761) >>> 0) / 2 ** 32 + 0.5 * f.a[i]) % 1;
  if (c >= 9 && c < 11) return 7; // icy and reddish, beyond Jupiter
  if (c === 8) return dice < 0.8 ? 4 : 1;
  if (g) return g < 0.1 ? (dice < 0.9 ? 1 : 4) : g > 0.42 ? 6 : g > 0.3 && f.a[i] < 2.5 && dice < 0.4 ? 5 : dice < 0.12 ? 3 : 2;
  const dark = c < 5 ? 0.3 : Math.min(0.85, Math.max(0.25, (f.a[i] - 2) * 0.62));
  return dice < dark ? 1 : dice < dark + 0.05 ? 3 : 2;
}
const LIGHT = [0.14, 0.06, 0.22, 0.15, 0.05, 0.35, 0.45, 0.09];
const usual = (f, i) => LIGHT[typeOf(f, i)];
/** The name for people of a code() from scripts/universe/small.mjs: "433", "2026 XO9", "2040 P-L". */
export function decode(c) {
  if (c < 2 ** 31) return String(c);
  const half = (c >> 15) & 31,
    n = c & 1023;
  if (half > 25) return `${c & 32767} ${['P-L', 'T-1', 'T-2', 'T-3'][half - 26]}`;
  return `${1800 + ((c >> 20) & 2047)} ${String.fromCharCode(65 + half)}${String.fromCharCode(65 + ((c >> 10) & 31))}${n || ''}`;
}
/** And back. 0 for something that is not such a name. */
export function encode(s) {
  if (/^\d+$/.test(s)) return +s;
  let m = s.match(/^(\d{4}) ?([A-Z])([A-Z])(\d*)$/i);
  if (m) {
    const l = k => m[k].toUpperCase().charCodeAt(0) - 65;
    return ((1 << 31) | ((m[1] - 1800) << 20) | (l(2) << 15) | (l(3) << 10) | +(m[4] || 0)) >>> 0;
  }
  m = s.match(/^(\d{4}) (P-L|T-[123])$/i);
  return m ? ((1 << 31) | ((/P/i.test(m[2]) ? 26 : 26 + +m[2][2]) << 15) | +m[1]) >>> 0 : 0;
}
