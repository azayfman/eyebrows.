// Where things are. Planets: JPL approximate elements (1800 to 2050). Moon: main terms of the lunar theory.
export const RAD = Math.PI / 180,
  AU = 149597870.7;
export const days = t => t / 864e5 - 10957.5; // days since J2000
export const PLANETS = [
  {
    id: 'mercury',
    n: 'Mercury',
    c: '#b9aa98',
    r: 2439.7,
    day: 58.646,
    tilt: 0.03,
    e: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    q: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    y: 87.97,
    note: 'The smallest planet and the fastest around the Sun.',
    mass: '0.055 Earths',
    temp: '−180 to 430 °C',
    moons: 0,
  },
  {
    id: 'venus',
    n: 'Venus',
    c: '#ecd29a',
    r: 6051.8,
    day: -243.02,
    tilt: 177.4,
    e: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    q: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
    y: 224.7,
    note: 'Hotter than Mercury under a thick carbon dioxide sky. Turns backwards.',
    mass: '0.815 Earths',
    temp: '465 °C',
    moons: 0,
  },
  {
    id: 'earth',
    n: 'Earth',
    c: '#69a9ff',
    r: 6371,
    day: 0.99727,
    tilt: 23.44,
    e: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
    q: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
    y: 365.256,
    note: 'Home.',
    mass: '1 Earth',
    temp: '15 °C on average',
    moons: 1,
  },
  {
    id: 'mars',
    n: 'Mars',
    c: '#e8794f',
    r: 3389.5,
    day: 1.02596,
    tilt: 25.19,
    e: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    q: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    y: 686.98,
    note: 'A cold desert with the tallest volcano known.',
    mass: '0.107 Earths',
    temp: '−63 °C on average',
    moons: 2,
  },
  {
    id: 'jupiter',
    n: 'Jupiter',
    c: '#dcb48c',
    r: 69911,
    day: 0.41354,
    tilt: 3.13,
    e: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    q: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    y: 4332.6,
    note: 'More than twice the mass of all other planets together.',
    mass: '318 Earths',
    temp: '−108 °C at the cloud tops',
    moons: 97,
  },
  {
    id: 'saturn',
    n: 'Saturn',
    c: '#ead7a4',
    r: 58232,
    day: 0.44401,
    tilt: 26.73,
    ring: [1.24, 2.27],
    e: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    q: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    y: 10759,
    note: 'Its rings are mostly water ice, and thinner than a tall building.',
    mass: '95 Earths',
    temp: '−139 °C at the cloud tops',
    moons: 274,
  },
  {
    id: 'uranus',
    n: 'Uranus',
    c: '#a4e3e6',
    r: 25362,
    day: -0.71833,
    tilt: 97.77,
    e: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    q: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    y: 30688.5,
    note: 'Lies on its side, so each pole has decades of daylight.',
    mass: '14.5 Earths',
    temp: '−197 °C',
    moons: 28,
  },
  {
    id: 'neptune',
    n: 'Neptune',
    c: '#6d8dff',
    r: 24622,
    day: 0.67125,
    tilt: 28.32,
    e: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    q: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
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
  parent: 'earth',
};
export function orbitAt(a, e, i, om, w, M) {
  // perifocal to ecliptic; angles in degrees; w is the argument of perihelion
  M = (((M % 360) + 540) % 360) - 180;
  let E = M * RAD + e * Math.sin(M * RAD);
  for (let k = 0; k < 12; k++) {
    const d = (E - e * Math.sin(E) - M * RAD) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-9) break;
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
const elements = (p, d) => {
  const T = d / 36525;
  return p.e.map((v, k) => v + p.q[k] * T);
};
export function helio(p, d) {
  const [a, e, i, L, wb, om] = elements(p, d);
  return orbitAt(a, e, i, om, wb - om, L - wb);
}
export function path(p, d, n = 180) {
  const [a, e, i, , wb, om] = elements(p, d);
  return ellipse(a, e, i, om, wb - om, n);
}
export function ellipse(a, e, i, om, w, n = 120) {
  const o = [];
  for (let k = 0; k <= n; k++) {
    const E = (k / n) * 2 * Math.PI;
    o.push(turn(a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), i, om, w));
  }
  return o;
}
export const asteroid = (o, d) =>
  orbitAt(o[2], o[1], o[3], o[4], o[5], o[6] + (0.9856076686 / Math.pow(o[2], 1.5)) * (d - (o[7] - 2451545)));
/** Moon from the centre of the Earth, ecliptic of date: longitude, latitude (degrees), distance (km) */
export function luna(d) {
  const s = x => Math.sin(x * RAD),
    c = x => Math.cos(x * RAD),
    L = 218.3164477 + 13.17639648 * d,
    D = 297.8501921 + 12.19074912 * d,
    M = 357.5291092 + 0.98560028 * d,
    m = 134.9633964 + 13.06499295 * d,
    F = 93.272095 + 13.22935024 * d;
  const lon =
    L +
    6.288774 * s(m) +
    1.274027 * s(2 * D - m) +
    0.658314 * s(2 * D) +
    0.213618 * s(2 * m) -
    0.185116 * s(M) -
    0.114332 * s(2 * F) +
    0.058793 * s(2 * D - 2 * m) +
    0.057066 * s(2 * D - M - m) +
    0.053322 * s(2 * D + m) +
    0.045758 * s(2 * D - M) -
    0.040923 * s(M - m) -
    0.03472 * s(D) -
    0.030383 * s(M + m) +
    0.015327 * s(2 * D - 2 * F);
  const lat =
    5.128122 * s(F) +
    0.280602 * s(m + F) +
    0.277693 * s(m - F) +
    0.173237 * s(2 * D - F) +
    0.055413 * s(2 * D - m + F) +
    0.046271 * s(2 * D - m - F) +
    0.032573 * s(2 * D + F);
  return {
    lon: ((lon % 360) + 360) % 360,
    lat,
    r:
      385000.56 -
      20905.355 * c(m) -
      3699.111 * c(2 * D - m) -
      2955.968 * c(2 * D) -
      569.925 * c(2 * m) +
      246.158 * c(2 * D - 2 * m) -
      152.138 * c(2 * D + m),
  };
}
export const sph = (lon, lat, r) => [
  r * Math.cos(lat * RAD) * Math.cos(lon * RAD),
  r * Math.cos(lat * RAD) * Math.sin(lon * RAD),
  r * Math.sin(lat * RAD),
];
export function moonVec(d) {
  const m = luna(d);
  return sph(m.lon - (1.397 * d) / 36525, m.lat, m.r / AU);
} // back to the J2000 equinox
export const byId = id => (id === 'sun' ? SUN : id === 'moon' ? LUNA : PLANETS.find(p => p.id === id));
export const earthAt = d => helio(PLANETS[2], d);
export function fromEarth(id, d) {
  if (id === 'moon') return moonVec(d);
  const e = earthAt(d);
  if (id === 'sun') return e.map(v => -v);
  const p = byId(id);
  let v = helio(p, d),
    g = v.map((x, i) => x - e[i]);
  v = helio(p, d - Math.hypot(...g) * 0.0057755);
  return v.map((x, i) => x - e[i]);
}
export function radec(v) {
  const e = 23.43928 * RAD,
    [x, y, z] = v,
    Y = y * Math.cos(e) - z * Math.sin(e),
    Z = y * Math.sin(e) + z * Math.cos(e);
  return [(Math.atan2(Y, x) / RAD + 360) % 360, Math.asin(Z / Math.hypot(x, Y, Z)) / RAD];
}
export const sidereal = (d, lon) => (((280.46061837 + 360.98564736629 * d + lon) % 360) + 360) % 360;
export function altaz(ra, dec, lst, lat) {
  const H = (lst - ra) * RAD,
    a = dec * RAD,
    f = lat * RAD;
  return [
    Math.asin(Math.sin(f) * Math.sin(a) + Math.cos(f) * Math.cos(a) * Math.cos(H)) / RAD,
    (Math.atan2(-Math.sin(H), Math.tan(a) * Math.cos(f) - Math.sin(f) * Math.cos(H)) / RAD + 360) % 360,
  ];
}
export const angle = (a, b) =>
  Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b)))) / RAD;
export function moonPhase(d) {
  const v = fromEarth('sun', d),
    s = (Math.atan2(v[1], v[0]) / RAD + 360) % 360,
    m = moonVec(d),
    a = (((Math.atan2(m[1], m[0]) / RAD - s) % 360) + 360) % 360;
  return {
    a,
    lit: (1 - Math.cos(a * RAD)) / 2,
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
/** Dates worth knowing in the next year. */
export function events(t0, span = 370) {
  const out = [],
    d0 = days(t0),
    lon = (id, d) => {
      const v = fromEarth(id, d);
      return Math.atan2(v[1], v[0]) / RAD;
    },
    wrap = x => (((x % 360) + 540) % 360) - 180,
    tod = (d, t, id) => out.push({ t: (d + 10957.5) * 864e5, title: t, id });
  const cross = (f, step, hit) => {
    let a = f(d0);
    for (let d = d0 + step; d < d0 + span; d += step) {
      const b = f(d);
      if (a <= 0 && b > 0 && b - a < 90) {
        let lo = d - step,
          hi = d;
        for (let k = 0; k < 24; k++) {
          const m = (lo + hi) / 2;
          f(m) > 0 ? (hi = m) : (lo = m);
        }
        hit(hi);
      }
      a = b;
    }
  };
  [
    ['New Moon', 0],
    ['First quarter Moon', 90],
    ['Full Moon', 180],
    ['Last quarter Moon', 270],
  ].forEach(([n, a]) =>
    cross(
      d => wrap(lon('moon', d) - lon('sun', d) - a),
      1,
      d => tod(d, n, 'moon'),
    ),
  );
  [
    ['March equinox', 0],
    ['June solstice', 90],
    ['September equinox', 180],
    ['December solstice', 270],
  ].forEach(([n, a]) =>
    cross(
      d => wrap(lon('sun', d) + (1.397 * d) / 36525 - a),
      3,
      d => tod(d, n, 'earth'),
    ),
  );
  for (const p of ['mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'])
    cross(
      d => -wrap(lon(p, d) - lon('sun', d) - 180),
      3,
      d => tod(d, byId(p).n + ' opposite the Sun, at its best', p),
    );
  for (const p of ['mercury', 'venus']) {
    const f = d => angle(fromEarth(p, d), fromEarth('sun', d));
    for (let d = d0 + 1; d < d0 + span; d++)
      if (f(d) > f(d - 1) && f(d) >= f(d + 1))
        tod(
          d,
          `${byId(p).n} furthest from the Sun (${f(d).toFixed(0)}°, ${wrap(lon(p, d) - lon('sun', d)) > 0 ? 'evening' : 'morning'} sky)`,
          p,
        );
  }
  return out.sort((a, b) => a.t - b.t);
}
// Larger moons on circular orbits: name, planet, radius km, distance km, period days, and two unit vectors fitted to JPL Horizons on 29 Dec 2026.
const FIT = 9858.5;
export function satellite(m, d) {
  const a = ((d - FIT) / m[4]) * 2 * Math.PI,
    c = (Math.cos(a) * m[3]) / AU,
    s = (Math.sin(a) * m[3]) / AU;
  return m[5].map((u, i) => u * c + m[6][i] * s);
}
export const MOONS = [
  ['Phobos', 'mars', 11, 9411, 0.31891023, [0.3373, -0.9181, -0.2082], [0.8363, 0.3937, -0.3815]],
  ['Deimos', 'mars', 6, 23462, 1.2624407, [0.7776, -0.5034, -0.3767], [0.4818, 0.862, -0.1574]],
  ['Io', 'jupiter', 1822, 422741, 1.769137786, [-0.9715, -0.2361, -0.0225], [0.2367, -0.9711, -0.0318]],
  ['Europa', 'jupiter', 1561, 674124, 3.551181041, [-0.2352, -0.9714, -0.0337], [0.9717, -0.2357, 0.0123]],
  ['Ganymede', 'jupiter', 2634, 1072478, 7.15455296, [-0.9613, -0.2743, -0.0246], [0.275, -0.9609, -0.0327]],
  ['Callisto', 'jupiter', 2410, 1871170, 16.6890184, [0.9215, -0.3884, 0.0002], [0.3882, 0.9209, 0.0341]],
  ['Enceladus', 'saturn', 252, 238873, 1.370218, [-0.2626, -0.8441, 0.4676], [0.9611, -0.2716, 0.0494]],
  ['Tethys', 'saturn', 531, 294688, 1.887802, [0.8008, 0.4994, -0.3306], [-0.5949, 0.7269, -0.343]],
  ['Dione', 'saturn', 561, 377938, 2.736915, [0.8124, -0.5451, 0.207], [0.5768, 0.6995, -0.4218]],
  ['Rhea', 'saturn', 764, 526786, 4.518212, [0.2945, -0.8556, 0.4256], [0.9521, 0.2242, -0.2082]],
  ['Titan', 'saturn', 2575, 1237739, 15.945421, [-0.6337, -0.6601, 0.4034], [0.7685, -0.5966, 0.2312]],
  ['Iapetus', 'saturn', 735, 3506438, 79.3215, [0.6718, -0.7399, 0.0351], [0.7154, 0.6359, -0.2897]],
  ['Miranda', 'uranus', 236, 129952, 1.413479, [0.9306, -0.3089, -0.1963], [-0.2275, -0.0678, -0.9714]],
  ['Ariel', 'uranus', 579, 191020, 2.520379, [-0.8857, 0.2481, 0.3924], [0.4132, 0.0359, 0.9099]],
  ['Umbriel', 'uranus', 585, 266727, 4.144177, [0.8866, -0.2471, -0.391], [-0.4118, -0.0367, -0.9106]],
  ['Titania', 'uranus', 788, 436874, 8.705872, [-0.4721, 0.2224, 0.853], [0.8557, -0.1171, 0.5041]],
  ['Oberon', 'uranus', 761, 584124, 13.463239, [-0.1648, 0.1739, 0.9709], [0.9635, -0.1821, 0.1962]],
  ['Triton', 'neptune', 1353, 354800, 5.876854, [0.492, -0.4008, -0.7728], [-0.6919, -0.7188, -0.0678]],
  ['Charon', 'pluto', 606, 19593, 6.387221, [0.2311, 0.6832, 0.6927], [0.6977, 0.3798, -0.6074]],
];
