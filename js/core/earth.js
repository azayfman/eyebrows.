// Lengths, directions and areas on the real, flattened Earth (WGS 84), for everything that is measured. A perfect ball, which km() in
// geo.js takes for it, is up to half a per cent off: 280 m on 50 km. Lengths and directions after T. Vincenty, "Direct and inverse
// solutions of geodesics on the ellipsoid", Survey Review 23 (1975); areas on the ball that has the same surface as the Earth.
const A = 6378.137, // km from the centre to the equator
  F = 1 / 298.257223563, // and how much less it is to the poles
  B = A * (1 - F),
  E2 = F * (2 - F),
  E = Math.sqrt(E2),
  R = Math.PI / 180,
  { sin, cos, tan, atan, atan2, sqrt, abs } = Math,
  turned = d => ((d % 360) + 360) % 360;
/* The latitude on a ball around the Earth that the sums are done on. */
const reduced = lat => atan((1 - F) * tan(lat * R));
/* The three series of Vincenty for a way that leaves the equator at an angle with the squared cosine c2. */
function series(c2) {
  const u = (c2 * (A * A - B * B)) / (B * B);
  return [
    1 + (u / 16384) * (4096 + u * (-768 + u * (320 - 175 * u))),
    (u / 1024) * (256 + u * (-128 + u * (74 - 47 * u))),
    (F / 16) * c2 * (4 + F * (4 - 3 * c2)),
  ];
}
const more = (b, s, m, c) => b * s * (m + (b / 4) * (c * (2 * m * m - 1) - (b / 6) * m * (4 * s * s - 3) * (4 * m * m - 3)));
/* { km, az }, or null for two places nearly opposite each other, where the sums do not settle. */
function direct(la, lo, lb, lp) {
  const [u, v] = [reduced(la), reduced(lb)],
    [su, cu, sv, cv] = [sin(u), cos(u), sin(v), cos(v)],
    L = (turned(lp - lo + 180) - 180) * R;
  let l = L;
  for (let i = 0; i < 100; i++) {
    const [x, y] = [cv * sin(l), cu * sv - su * cv * cos(l)],
      s = Math.hypot(x, y),
      c = su * sv + cu * cv * cos(l);
    if (!s) return c > 0 ? { km: 0, az: 0 } : null;
    const w = atan2(s, c),
      sa = (cu * cv * sin(l)) / s,
      c2 = 1 - sa * sa,
      m = c2 > 1e-14 ? c - (2 * su * sv) / c2 : 0, // along the equator there is no middle to count from
      [a, b, k] = series(c2),
      was = l;
    l = L + (1 - k) * F * sa * (w + k * s * (m + k * c * (2 * m * m - 1)));
    if (abs(l) > Math.PI) return null;
    if (abs(l - was) < 1e-12) return { km: B * a * (w - more(b, s, m, c)), az: turned(atan2(x, y) / R) };
  }
  return null;
}
/** The shortest way from a to b, both [lat, lon]: { km, az }, az in degrees from true north where it begins. */
export function way(a, b) {
  if (![...a, ...b].every(Number.isFinite)) return { km: NaN, az: NaN };
  const d = direct(...a, ...b);
  if (d) return d;
  // Nearly opposite: every way there crosses the circle of places that are 90 degrees off. Where it does so is found by trying.
  const over = az => {
    const mid = onward(a, az, 1e4),
      [p, q] = [direct(...a, ...mid), direct(...mid, ...b)];
    return { km: p.km + q.km, az };
  };
  let best = { km: Infinity };
  for (let az = 0; az < 360; az += 5) {
    const t = over(az);
    if (t.km < best.km) best = t;
  }
  for (let step = 5; step > 1e-7; step /= 2)
    for (const s of [-step, step]) {
      const t = over(best.az + s);
      if (t.km < best.km) best = t;
    }
  return { km: best.km, az: turned(best.az) };
}
/** Where one arrives who leaves a [lat, lon] towards az (degrees from true north) and goes so many km straight on: [lat, lon]. */
export function onward([lat, lon], az, km) {
  const u = reduced(lat),
    [su, cu, sz, cz] = [sin(u), cos(u), sin(az * R), cos(az * R)],
    first = atan2(tan(u), cz),
    sa = cu * sz,
    c2 = 1 - sa * sa,
    [a, b, k] = series(c2),
    even = km / (B * a);
  let w = even,
    m;
  for (let i = 0; i < 100; i++) {
    m = cos(2 * first + w);
    const was = w;
    w = even + more(b, sin(w), m, cos(w));
    if (abs(w - was) < 1e-13) break;
  }
  const [s, c] = [sin(w), cos(w)],
    l = atan2(s * sz, cu * c - su * s * cz);
  return [
    atan2(su * c + cu * s * cz, (1 - F) * Math.hypot(sa, su * s - cu * c * cz)) / R,
    lon + (l - (1 - k) * F * sa * (w + k * s * (m + k * c * (2 * m * m - 1)))) / R,
  ];
}
/* The surface from the equator up to a latitude, as a part of all up to the pole. */
const q = s => s / (1 - E2 * s * s) + Math.atanh(E * s) / E,
  ALL = q(1);
/** The sine of the latitude on the ball that has the same surface as the Earth. Its radius is EVEN. */
export const evenSin = lat => q(sin(lat * R)) / ALL;
export const EVEN = A * sqrt(((1 - E2) * ALL) / 2);
