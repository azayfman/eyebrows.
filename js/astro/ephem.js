// Where things are. Every position is a vector in AU on the ecliptic and equinox of the year 2000 (J2000).
// "d" is always days since 2000-01-01 12:00 on the even time scale that orbits follow (TDB), see days().
// Planets: main terms of the VSOP87 theory. Moon: main terms of ELP-2000/82. tests/astro-numbers.test.mjs holds the measured errors.
import { PLANET, MOON_LR, MOON_B } from './series.js';

export const RAD = Math.PI / 180,
  AU = 149597870.7, // km
  GM = 0.00029591220828411956; // pull of the Sun, AU³ per day²
const TAU = 2 * Math.PI;

/* ---- time ---- */
// Clock time runs behind the even time scale because the Earth slows down: [year, seconds]
const LAG = [
  [900, 2200],
  [1000, 1574],
  [1100, 1088],
  [1200, 735],
  [1300, 491],
  [1400, 321],
  [1500, 198],
  [1600, 120],
  [1700, 9],
  [1800, 14],
  [1900, -3],
  [1950, 29],
  [1970, 40],
  [1990, 57],
  [2000, 64],
  [2010, 66],
  [2020, 69],
  [2030, 69],
  [2050, 80],
  [2100, 150],
  [2200, 400],
  [2500, 1450],
  [3000, 4435],
  [3100, 5000],
];
function lag(d) {
  const y = 2000 + d / 365.25;
  let i = LAG.findIndex(x => x[0] > y);
  if (i < 1) i = i ? LAG.length - 1 : 1;
  const [a, b] = [LAG[i - 1], LAG[i]];
  return (a[1] + ((b[1] - a[1]) * Math.max(0, y - a[0])) / (b[0] - a[0])) / 86400;
}
/** Clock time (milliseconds) to d. */
export const days = t => {
  const u = t / 864e5 - 10957.5;
  return u + lag(u);
};
/** And back. */
export const time = d => (d - lag(d) + 10957.5) * 864e5;

/* ---- the bodies ---- */
// part: the Sun's mass divided by the planet's (with its moons). y: length of a year in days. day: one turn, in days
export const PLANETS = [
  {
    id: 'mercury',
    part: 6023600,
    n: 'Mercury',
    c: '#b9aa98',
    r: 2439.7,
    day: 58.646,
    tilt: 0.03,
    y: 87.97,
    note: 'The smallest planet and the fastest around the Sun.',
    mass: '0.055 Earths',
    temp: '−180 to 430 °C',
    moons: 0,
  },
  {
    id: 'venus',
    part: 408523.71,
    n: 'Venus',
    c: '#ecd29a',
    r: 6051.8,
    day: -243.02,
    tilt: 177.4,
    y: 224.7,
    note: 'Hotter than Mercury under a thick carbon dioxide sky. Turns backwards.',
    mass: '0.815 Earths',
    temp: '465 °C',
    moons: 0,
  },
  {
    id: 'earth',
    part: 332946.05,
    n: 'Earth',
    c: '#69a9ff',
    r: 6371,
    day: 0.99727,
    tilt: 23.44,
    y: 365.256,
    note: 'Home.',
    mass: '1 Earth',
    temp: '15 °C on average',
    moons: 1,
  },
  {
    id: 'mars',
    part: 3098708,
    n: 'Mars',
    c: '#e8794f',
    r: 3389.5,
    day: 1.02596,
    tilt: 25.19,
    y: 686.98,
    note: 'A cold desert with the tallest volcano known.',
    mass: '0.107 Earths',
    temp: '−63 °C on average',
    moons: 2,
  },
  {
    id: 'jupiter',
    part: 1047.3486,
    n: 'Jupiter',
    c: '#dcb48c',
    r: 69911,
    day: 0.41354,
    tilt: 3.13,
    y: 4332.6,
    note: 'More than twice the mass of all other planets together.',
    mass: '318 Earths',
    temp: '−108 °C at the cloud tops',
    moons: 115,
  },
  {
    id: 'saturn',
    part: 3497.898,
    n: 'Saturn',
    c: '#ead7a4',
    r: 58232,
    day: 0.44401,
    tilt: 26.73,
    ring: true,
    y: 10759,
    note: 'Its rings are mostly water ice, and thinner than a tall building.',
    mass: '95 Earths',
    temp: '−139 °C at the cloud tops',
    moons: 293,
  },
  {
    id: 'uranus',
    part: 22902.98,
    n: 'Uranus',
    c: '#a4e3e6',
    r: 25362,
    day: -0.71833,
    tilt: 97.77,
    y: 30688.5,
    note: 'Lies on its side, so each pole has decades of daylight.',
    mass: '14.5 Earths',
    temp: '−197 °C',
    moons: 29,
  },
  {
    id: 'neptune',
    part: 19412.24,
    n: 'Neptune',
    c: '#6d8dff',
    r: 24622,
    day: 0.67125,
    tilt: 28.32,
    y: 60182,
    note: 'Found by arithmetic before anyone saw it.',
    mass: '17 Earths',
    temp: '−201 °C',
    moons: 16,
  },
  {
    id: 'pluto',
    n: 'Pluto',
    c: '#cdb79f',
    r: 1188.3,
    day: -6.3872,
    tilt: 122.5,
    dwarf: true,
    e: [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
    q: [-0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482],
    y: 90560,
    note: 'A dwarf planet with nitrogen ice plains.',
    mass: '0.0022 Earths',
    temp: '−229 °C',
    moons: 5,
  },
];
export const SUN = {
  id: 'sun',
  n: 'Sun',
  c: '#ffd76b',
  r: 695700,
  note: 'A middle-aged yellow dwarf holding 99.8% of the mass around it.',
  mass: '333,000 Earths',
  temp: '5,500 °C at the surface',
};
export const LUNA = {
  id: 'moon',
  n: 'Moon',
  c: '#d6d6d2',
  r: 1737.4,
  note: 'Moves about 4 cm further away every year.',
  mass: '0.0123 Earths',
  temp: '−173 to 127 °C',
};

/* ---- orbits ---- */
/** Position on an orbit around the Sun. Angles in degrees, w is the argument of perihelion, M the mean anomaly. */
export function orbitAt(a, e, i, om, w, M) {
  M = ((((M % 360) + 540) % 360) - 180) * RAD;
  // this start keeps the search stable for very long orbits such as Halley's
  let E = M + 0.85 * e * Math.sign(M);
  for (let k = 0; k < 40; k++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-11) break;
  }
  return turn(a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), i, om, w);
}
function turn(x, y, i, om, w) {
  i *= RAD;
  om *= RAD;
  w *= RAD;
  const cw = Math.cos(w),
    sw = Math.sin(w),
    co = Math.cos(om),
    so = Math.sin(om),
    ci = Math.cos(i);
  return [
    (cw * co - sw * so * ci) * x + (-sw * co - cw * so * ci) * y,
    (cw * so + sw * co * ci) * x + (-sw * so + cw * co * ci) * y,
    sw * Math.sin(i) * x + cw * Math.sin(i) * y,
  ];
}
export function ellipse(a, e, i, om, w, n = 160) {
  const o = [];
  for (let k = 0; k <= n; k++) {
    const E = (k / n) * TAU;
    o.push(turn(a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), i, om, w));
  }
  return o;
}
/**
 * Free flight around one body: position and velocity [x, y, z, vx, vy, vz] after "dt" days under a pull of "mu".
 * Works for closed and open paths alike (universal variables, solved with Laguerre's method).
 */
export function coast(s, dt, mu = GM) {
  const [x, y, z, u, v, w] = s,
    r0 = Math.hypot(x, y, z),
    q = Math.sqrt(mu),
    rv = (x * u + y * v + z * w) / q,
    al = 2 / r0 - (u * u + v * v + w * w) / mu;
  if (al > 0) {
    const P = TAU / (q * al ** 1.5);
    dt -= Math.round(dt / P) * P;
  }
  // a start close to the answer: from the size of a closed path, or from the far part of an open one
  const start =
    al > 0
      ? q * dt * al
      : (() => {
          const k = Math.sqrt(-1 / al),
            sign = Math.sign(dt) || 1,
            x = (-2 * al * Math.abs(dt) * q) / (sign * rv + k * (1 - r0 * al));
          // all but a parabola: close to the start the time grows with X, far from it with its cube. Too large a step would overflow,
          // as it did for sungrazers like ISON
          return x > 1 ? sign * k * Math.log(x) : sign * Math.min((q * Math.abs(dt)) / r0, Math.cbrt(6 * q * Math.abs(dt)));
        })();
  let X = start,
    C,
    S,
    r;
  for (let k = 0; k < 60; k++) {
    const p = al * X * X;
    if (p > 1e-3) {
      const k = Math.sqrt(p);
      C = (1 - Math.cos(k)) / p;
      S = (k - Math.sin(k)) / k ** 3;
    } else if (p < -1e-3) {
      const k = Math.sqrt(-p);
      C = (Math.cosh(k) - 1) / -p;
      S = (Math.sinh(k) - k) / k ** 3;
    } else {
      C = 0.5 - p / 24 + (p * p) / 720;
      S = 1 / 6 - p / 120 + (p * p) / 5040;
    }
    const F = rv * X * X * C + (1 - al * r0) * X ** 3 * S + r0 * X - q * dt,
      G = (1 - al * r0) * X * (1 - p * S) + rv * (1 - p * C);
    r = rv * X * (1 - p * S) + (1 - al * r0) * X * X * C + r0;
    const step = (5 * F) / (r + Math.sign(r) * Math.sqrt(Math.abs(16 * r * r - 20 * F * G)));
    X -= step;
    if (Math.abs(step) < 1e-12 * (1 + Math.abs(X))) break;
  }
  const p = al * X * X,
    f = 1 - (X * X * C) / r0,
    g = dt - (X ** 3 * S) / q,
    a = [f * x + g * u, f * y + g * v, f * z + g * w],
    R = Math.hypot(...a),
    df = (q / (R * r0)) * X * (p * S - 1),
    dg = 1 - (X * X * C) / R;
  return [...a, df * x + dg * u, df * y + dg * v, df * z + dg * w];
}

/* ---- planets and Moon ---- */
const terms = Object.fromEntries(
    Object.entries(PLANET).map(([id, p]) => [
      id,
      Object.values(p).map(s => s.split('|').map(x => Float64Array.from(x.trim().split(/\s+/), Number))),
    ]),
  ),
  sum = (powers, t) => {
    let v = 0;
    for (let k = powers.length - 1; k >= 0; k--) {
      const l = powers[k];
      let s = 0;
      for (let i = 0; i < l.length; i += 3) s += l[i] * Math.cos(l[i + 1] + l[i + 2] * t);
      v = v * t + s;
    }
    return v * 1e-8;
  };
export const sph = (lon, lat, r) => [
  r * Math.cos(lat * RAD) * Math.cos(lon * RAD),
  r * Math.cos(lat * RAD) * Math.sin(lon * RAD),
  r * Math.sin(lat * RAD),
];
const elements = (p, d) => p.e.map((v, k) => v + (p.q[k] * d) / 36525);
const last = new Map(); // one picture asks for the same planet at the same moment many times
/** A planet seen from the Sun. */
export function helio(p, d) {
  const was = last.get(p.id);
  if (was?.d === d) return was.v;
  let v;
  if (terms[p.id]) {
    const [L, B, R] = terms[p.id].map(x => sum(x, d / 365250));
    v = sph(L / RAD, B / RAD, R);
  } else {
    const [a, e, i, L, wb, om] = elements(p, d);
    v = orbitAt(a, e, i, om, wb - om, L - wb);
  }
  last.set(p.id, { d, v });
  return v;
}
/** One lap of a planet, half before and half after d, as [d, position]. */
export function path(p, d, n = 240) {
  const o = [];
  for (let k = -n / 2; k <= n / 2; k++) {
    const t = d + (k / n) * p.y;
    o.push([t, helio(p, t)]);
  }
  return o;
}
const numbers = s => Float64Array.from(s.split(/\s+/), Number),
  LR = numbers(MOON_LR),
  LB = numbers(MOON_B);
/** Moon from the centre of the Earth on the ecliptic of that date: longitude and latitude (degrees), distance (km). */
export function luna(d) {
  const T = d / 36525,
    L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T + T ** 3 / 538841,
    D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T + T ** 3 / 545868,
    M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T,
    m = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T + T ** 3 / 69699,
    F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T,
    e = 1 - 0.002516 * T - 0.0000074 * T * T,
    A1 = 119.75 + 131.849 * T,
    s = x => Math.sin((x % 360) * RAD);
  let lon = 3958 * s(A1) + 1962 * s(L - F) + 318 * s(53.09 + 479264.29 * T),
    r = 385000560,
    lat = -2235 * s(L) + 382 * s(313.45 + 481266.484 * T) + 175 * s(A1 - F) + 175 * s(A1 + F) + 127 * s(L - m) - 115 * s(L + m);
  for (let i = 0; i < LR.length; i += 6) {
    const a = ((LR[i] * D + LR[i + 1] * M + LR[i + 2] * m + LR[i + 3] * F) % 360) * RAD,
      k = e ** Math.abs(LR[i + 1]);
    lon += LR[i + 4] * k * Math.sin(a);
    r += LR[i + 5] * k * Math.cos(a);
  }
  for (let i = 0; i < LB.length; i += 5)
    lat += LB[i + 4] * e ** Math.abs(LB[i + 1]) * s(LB[i] * D + LB[i + 1] * M + LB[i + 2] * m + LB[i + 3] * F);
  return { lon: (((L + lon * 1e-6) % 360) + 360) % 360, lat: lat * 1e-6, r: r / 1000 };
}

/* ---- frames ---- */
const OB = 84381.406 / 3600; // tilt of the Earth's axis in 2000
/** Ecliptic to equator, both of the year 2000 unless another tilt is given. */
export const toEq = ([x, y, z], tilt = OB) => {
  const c = Math.cos(tilt * RAD),
    s = Math.sin(tilt * RAD);
  return [x, y * c - z * s, y * s + z * c];
};
export const toEcl = (v, tilt = OB) => toEq(v, -tilt);
const mul = (m, [x, y, z]) => m.map(r => r[0] * x + r[1] * y + r[2] * z),
  flip = m => m[0].map((_, i) => m.map(r => r[i]));
/** The slow turning of the Earth's axis: a matrix from the equator of 2000 to the equator of the date (IAU 2006). */
function precession(d) {
  const T = d / 36525,
    k = RAD / 3600,
    a = (2.650545 + 2306.083227 * T + 0.2988499 * T * T + 0.01801828 * T ** 3) * k,
    b = (-2.650545 + 2306.077181 * T + 1.0927348 * T * T + 0.01826837 * T ** 3) * k,
    c = (2004.191903 * T - 0.4294934 * T * T - 0.04182264 * T ** 3) * k,
    [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [
    [cb * cc * ca - sb * sa, -cb * cc * sa - sb * ca, -cb * sc],
    [sb * cc * ca + cb * sa, -sb * cc * sa + cb * ca, -sb * sc],
    [sc * ca, -sc * sa, cc],
  ];
}
const tiltAt = d => OB - (46.836769 * (d / 36525) + 0.0001831 * (d / 36525) ** 2 - 0.0020034 * (d / 36525) ** 3) / 3600;
/** Moon from the centre of the Earth. */
export function moonVec(d) {
  const m = luna(d);
  return toEcl(mul(flip(precession(d)), toEq(sph(m.lon, m.lat, m.r / AU), tiltAt(d))));
}
/** Longitude on the ecliptic of the date, with the small nodding of the Earth's axis: what the seasons are defined by. */
export function lonOfDate(v, d) {
  const [x, y] = toEcl(mul(precession(d), toEq(v)), tiltAt(d)),
    T = d / 36525,
    node = (125.04 - 1934.136 * T) * RAD,
    sun = (280.47 + 36000.77 * T) * RAD;
  return Math.atan2(y, x) / RAD - (17.2 * Math.sin(node) + 1.32 * Math.sin(2 * sun)) / 3600;
}
export const byId = id => (id === 'sun' ? SUN : id === 'moon' ? LUNA : PLANETS.find(p => p.id === id));
export const earthAt = d => helio(PLANETS[2], d);
const LIGHT = 0.0057755183; // days that light needs for 1 AU
/** Sun, Moon or planet from the centre of the Earth, where it is seen: light has been on its way for a while. */
export function fromEarth(id, d) {
  if (id === 'moon') return moonVec(d);
  const p = byId(id),
    at = t => {
      const e = earthAt(t);
      return id === 'sun' ? e.map(v => -v) : helio(p, t).map((x, i) => x - e[i]);
    };
  // moving both back by the light's time also covers the Earth's own movement (aberration)
  return at(d - Math.hypot(...at(d)) * LIGHT);
}
/** Right ascension and declination to a direction on the equator of 2000. */
export const dir = (ra, dec) => sph(ra, dec, 1);
/** Turn of the Earth: the right ascension that is due south at this longitude. */
export const sidereal = (d, lon) => {
  const u = d - lag(d),
    T = d / 36525;
  return (((280.46061837 + 360.98564736629 * u + 0.000387933 * T * T + lon) % 360) + 360) % 360;
};
/** Bending of light near the horizon: how much higher something looks, in degrees. h: true height. */
export const lift = h => {
  const f = x => 1.02 / Math.tan((x + 10.3 / (x + 5.11)) * RAD) / 60;
  return h > -1 ? f(h) : h > -5 ? (f(-1) * (h + 5)) / 4 : 0;
};
/**
 * The sky over a place. turn(v) gives [east, north, up] for a direction on the equator of 2000;
 * look(v, far) gives [height, direction] in degrees for a vector in AU from the centre of the Earth (far: a direction only, for stars).
 */
export function sky(d, { lat, lon }) {
  const back = flip(precession(d)),
    th = sidereal(d, lon) * RAD,
    f = lat * RAD,
    [ct, st, cf, sf] = [Math.cos(th), Math.sin(th), Math.cos(f), Math.sin(f)],
    E = mul(back, [-st, ct, 0]),
    N = mul(back, [-sf * ct, -sf * st, cf]),
    U = mul(back, [cf * ct, cf * st, sf]),
    // where on the slightly flattened Earth the place is
    C = 6378.137 / Math.sqrt(cf * cf + 0.99330562 * sf * sf) / AU,
    here = mul(back, [C * cf * ct, C * cf * st, C * 0.99330562 * sf]),
    turn = v => [
      E[0] * v[0] + E[1] * v[1] + E[2] * v[2],
      N[0] * v[0] + N[1] * v[1] + N[2] * v[2],
      U[0] * v[0] + U[1] * v[1] + U[2] * v[2],
    ];
  return {
    turn,
    here,
    look(v, far) {
      const [x, y, z] = turn(far ? v : v.map((c, i) => c - here[i])),
        h = Math.atan2(z, Math.hypot(x, y)) / RAD;
      return [h + lift(h), (Math.atan2(x, y) / RAD + 360) % 360];
    },
  };
}
export const angle = (a, b) => {
  const x = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return Math.atan2(Math.hypot(...x), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / RAD;
};
/** The next day after d on which the Moon is this many degrees ahead of the Sun: 0 is New Moon, 180 is Full Moon. */
export function nextPhase(d, a) {
  const day = 360 / 29.530589,
    off = t => ((((a - moonPhase(t).a) % 360) + 540) % 360) - 180;
  let t = d + ((((a - moonPhase(d).a) % 360) + 360) % 360) / day;
  for (let k = 0; k < 6; k++) t += off(t) / day;
  return t > d ? t : nextPhase(d + 2, a);
}
export function moonPhase(d) {
  const s = fromEarth('sun', d),
    m = moonVec(d),
    a = ((((Math.atan2(m[1], m[0]) - Math.atan2(s[1], s[0])) / RAD) % 360) + 360) % 360;
  return {
    a,
    lit: (1 - Math.cos(angle(s, m) * RAD)) / 2,
    name:
      a < 7 || a > 353
        ? 'New Moon'
        : a < 83
          ? 'Waxing crescent'
          : a < 97
            ? 'First quarter'
            : a < 173
              ? 'Waxing gibbous'
              : a < 187
                ? 'Full Moon'
                : a < 263
                  ? 'Waning gibbous'
                  : a < 277
                    ? 'Last quarter'
                    : 'Waning crescent',
  };
}
/** Saturn's north pole. The rings lie square to it. */
export const RING = toEcl(dir(40.589, 83.537));
/** How far the rings are open as seen from the Earth, in degrees. Above 0 we see their north side, at 0 they are edge on. */
export const ringTilt = d =>
  90 -
  angle(
    fromEarth('saturn', d).map(x => -x),
    RING,
  );
/** Brightness 1 AU from Sun and Earth, by the angle between them in degrees (Mallama and Hilton 2018, what the almanacs use). */
const SHINE = {
  mercury: a => -0.613 + a * (0.06328 + a * (-1.6336e-3 + a * (3.3644e-5 + a * (-3.4265e-7 + a * (1.6893e-9 - a * 3.0334e-12))))),
  venus: a =>
    a < 163.7
      ? -4.384 + a * (-1.044e-3 + a * (3.687e-4 + a * (-2.814e-6 + a * 8.938e-9)))
      : 236.05828 + a * (-2.81914 + a * 8.39034e-3),
  mars: a => (a <= 50 ? -1.601 + a * (0.02267 - a * 1.302e-4) : -0.367 + a * (-0.02573 + a * 3.445e-4)),
  jupiter: a => -9.395 + a * (-3.7e-4 + a * 6.16e-4),
  saturn(a, d) {
    const open = Math.sin(Math.abs(ringTilt(d)) * RAD); // the rings are a large part of its light
    return -8.914 - 1.825 * open + 0.026 * a - 0.378 * open * Math.exp(-2.25 * a);
  },
  uranus: a => -7.15 + a * (6.587e-3 + a * 1.045e-4),
  // it became brighter between 1980 and 2000
  neptune: (a, d) => -6.89 - 0.11 * Math.max(0, Math.min(1, (d + 7305) / 7305)),
  pluto: a => -1.01 + 0.03 * a,
};
/** Magnitude of a planet as seen from the Earth: the smaller, the brighter. */
export function bright(id, d) {
  const v = fromEarth(id, d),
    s = helio(byId(id), d),
    far = Math.hypot(...v),
    sun = Math.hypot(...s);
  return SHINE[id](angle(v, s), d) + 5 * Math.log10(far * sun);
}

/* ---- paths of spacecraft and asteroids ---- */
/**
 * p: list of [d, x, y, z, vx, vy, vz, c], from the Sun. c says whose pull the piece that starts there follows: 0 the Sun, 1 to 8 a planet.
 * Between two points the free flight around that body is worked out, plus a small smooth correction so that it meets the next point exactly.
 * scripts/build-data.mjs chooses the points so that the result stays close to JPL's own path.
 */
const pieces = new WeakMap();
function around(c, d) {
  if (!c) return [0, 0, 0, 0, 0, 0];
  const p = PLANETS[c - 1],
    a = helio(p, d - 0.02),
    b = helio(p, d + 0.02);
  return [...helio(p, d), ...a.map((x, i) => (b[i] - x) / 0.04)];
}
function piece(p, k) {
  const [t0, ...a] = p[k],
    [t1, ...b] = p[k + 1],
    c = a[6] || 0,
    mu = c ? GM / PLANETS[c - 1].part : GM,
    from = around(c, t0).map((x, i) => a[i] - x),
    to = around(c, t1).map((x, i) => b[i] - x),
    end = coast(from, t1 - t0, mu);
  return { k, c, mu, t0, h: t1 - t0, from, off: to.map((x, i) => x - end[i]) };
}
export function follow(p, d) {
  let a = 0,
    b = p.length - 1;
  if (d < p[0][0] || d > p[b][0]) {
    // outside the known part: free flight around the Sun from the nearest point
    const q = d < p[0][0] ? p[0] : p[b];
    return coast(q.slice(1, 7), d - q[0]).slice(0, 3);
  }
  while (b - a > 1) {
    const m = (a + b) >> 1;
    p[m][0] <= d ? (a = m) : (b = m);
  }
  let q = pieces.get(p);
  if (q?.k !== a) pieces.set(p, (q = piece(p, a)));
  const s = (d - q.t0) / q.h,
    v = coast(q.from, d - q.t0, q.mu),
    c = around(q.c, d),
    A = s * s * (3 - 2 * s),
    B = q.h * s * s * (s - 1);
  return [0, 1, 2].map(i => c[i] + v[i] + A * q.off[i] + B * q.off[i + 3]);
}

/* ---- moons of other planets ---- */
// Circular orbits fitted to JPL Horizons over 2006 to 2047: name, planet, radius km, distance km, period days, two directions in the
// plane of the orbit (the first is where the moon is at FIT), and the largest error found along the orbit in those years, in degrees.
const FIT = 9858.5;
export function satellite(m, d) {
  const a = ((d - FIT) / m[4]) * TAU,
    c = (Math.cos(a) * m[3]) / AU,
    s = (Math.sin(a) * m[3]) / AU;
  return m[5].map((u, i) => u * c + m[6][i] * s);
}
export const MOONS = [
  ['Phobos', 'mars', 11, 9371, 0.318910052, [0.3579, -0.9029, -0.2359], [0.8223, 0.4208, -0.3843], 3],
  ['Deimos', 'mars', 6, 23455, 1.26244097, [0.7726, -0.5025, -0.3879], [0.4767, 0.8627, -0.1693], 3],
  ['Io', 'jupiter', 1822, 421583, 1.76913769, [-0.97, -0.2428, -0.0229], [0.2435, -0.9692, -0.0311], 1],
  ['Europa', 'jupiter', 1561, 671901, 3.55118123, [-0.2502, -0.9647, -0.0393], [0.9707, -0.2508, 0.0037], 2],
  ['Ganymede', 'jupiter', 2634, 1070364, 7.15455363, [-0.9602, -0.2783, -0.0252], [0.2783, -0.9599, -0.0328], 1],
  ['Callisto', 'jupiter', 2410, 1882096, 16.6890374, [0.9246, -0.3815, 0.0004], [0.3793, 0.9244, 0.0341], 1],
  ['Enceladus', 'saturn', 252, 238055, 1.37021811, [-0.2498, -0.8473, 0.4681], [0.9646, -0.2613, 0.0434], 1],
  ['Tethys', 'saturn', 531, 294619, 1.88780283, [0.8107, 0.4856, -0.3303], [-0.5788, 0.7437, -0.3311], 2],
  ['Dione', 'saturn', 561, 377370, 2.73691569, [0.8136, -0.544, 0.2061], [0.5748, 0.7004, -0.4227], 1],
  ['Rhea', 'saturn', 764, 527125, 4.5175027, [0.296, -0.858, 0.4196], [0.9515, 0.2249, -0.2101], 1],
  ['Titan', 'saturn', 2575, 1221782, 15.9453644, [-0.593, -0.6878, 0.4136], [0.8028, -0.562, 0.2097], 4],
  ['Iapetus', 'saturn', 735, 3545455, 79.3299359, [0.7465, -0.6977, 0.0081], [0.6464, 0.6746, -0.2898], 7],
  ['Miranda', 'uranus', 236, 129638, 1.41347925, [0.9498, -0.2459, -0.1977], [-0.2248, -0.0977, -0.9687], 6],
  ['Ariel', 'uranus', 579, 190923, 2.52037925, [-0.8858, 0.2482, 0.3921], [0.413, 0.036, 0.91], 1],
  ['Umbriel', 'uranus', 585, 265972, 4.14417726, [0.8887, -0.2473, -0.3868], [-0.4076, -0.0377, -0.9121], 1],
  ['Titania', 'uranus', 788, 436281, 8.70586819, [-0.472, 0.2226, 0.8532], [0.8557, -0.117, 0.5039], 1],
  ['Oberon', 'uranus', 761, 583440, 13.4632359, [-0.1624, 0.1732, 0.9712], [0.964, -0.1825, 0.1941], 1],
  ['Triton', 'neptune', 1353, 354594, 5.87684353, [0.4943, -0.4033, -0.7706], [-0.6892, -0.7211, -0.0652], 4],
  ['Charon', 'pluto', 606, 19596, 6.38722205, [0.2312, 0.6833, 0.6925], [0.6977, 0.3797, -0.6075], 1],
];
