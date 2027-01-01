// What each planet and large moon is like: size, axis, turning, maps, air. Sources in docs/universe/planets.md.
import * as E from '../../astro/ephem.js';

const TREK = 'https://trek.nasa.gov/tiles/',
  GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/',
  /** Levels of a map on NASA's Trek servers. */
  trek = (path, from, to, end = '.jpg') =>
    Array.from({ length: to - from + 1 }, (_, i) => ({
      url: (x, y) => `${TREK}${path}/1.0.0/default/default028mm/${from + i}/${y}/${x}${end}`,
      nx: 2 << (from + i),
      size: 256,
    })),
  /** The same from NASA's Earth service (GIBS), whose squares are 512 texels wide. */
  gibs = (path, from, to, end) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({
      url: (x, y) => `${GIBS}${path}/${from + i}/${y}/${x}${end}`,
      nx: 10 * 2 ** (from + i - 3),
      size: 512,
    })),
  /**
   * Photographs of Mars from NASA's Context Camera, pieced together at Caltech, from the address that NASA's own description of the map
   * names. Its squares are 512 texels wide; they are cut in four (cut) to fit the windows of the other maps.
   */
  ctx = (from, to) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({
      url: (x, y) => `https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX/MapServer/tile/${from + i}/${y}/${x}`,
      nx: 4 << (from + i),
      size: 256,
      cut: 2,
      grey: true,
    })),
  tint = l => Object.assign(l, { tint: true });
export const night = () => gibs('VIIRS_Black_Marble/default/2016-01-01/500m', 5, 7, '.png');

const RAD = Math.PI / 180,
  sin = x => Math.sin((x % 360) * RAD),
  cos = x => Math.cos((x % 360) * RAD);

/**
 * The axis and the turning of the bodies: right ascension and declination of the north pole, and the angle of the first meridian (degrees; T: centuries,
 * d: days from 2000). From the report of the IAU's working group on cartographic coordinates (2009 and 2015).
 */
export const AXES = {
  mercury: (T, d) => [281.0103 - 0.0328 * T, 61.4155 - 0.0049 * T, 329.5988 + 6.1385108 * d],
  venus: (T, d) => [272.76, 67.16, 160.2 - 1.4813688 * d],
  mars: (T, d) => [317.68143 - 0.1061 * T, 52.8865 - 0.0609 * T, 176.63 + 350.89198226 * d],
  jupiter: (T, d) => [268.056595 - 0.006499 * T, 64.495303 + 0.002413 * T, 284.95 + 870.536 * d],
  saturn: (T, d) => [40.589 - 0.036 * T, 83.537 - 0.004 * T, 38.9 + 810.7939024 * d],
  uranus: (T, d) => [257.311, -15.175, 203.81 - 501.1600928 * d],
  neptune: (T, d) => {
    const N = 357.85 + 52.316 * T;
    return [299.36 + 0.7 * sin(N), 43.46 - 0.51 * cos(N), 249.978 + 541.1397757 * d - 0.48 * sin(N)];
  },
  pluto: (T, d) => [132.993, -6.163, 302.695 + 56.3625225 * d],
  Charon: (T, d) => [132.993, -6.163, 122.695 + 56.3625225 * d],
  moon: (T, d) => {
    const e = [125.045 - 0.0529921 * d, 250.089 - 0.1059842 * d, 260.008 + 13.0120009 * d, 176.625 + 13.3407154 * d];
    return [
      269.9949 + 0.0031 * T - 3.8787 * sin(e[0]) - 0.1204 * sin(e[1]) + 0.07 * sin(e[2]) - 0.0172 * sin(e[3]),
      66.5392 + 0.013 * T + 1.5419 * cos(e[0]) + 0.0239 * cos(e[1]) - 0.0278 * cos(e[2]) + 0.0068 * cos(e[3]),
      38.3213 +
        13.17635815 * d -
        1.4e-12 * d * d +
        3.561 * sin(e[0]) +
        0.1208 * sin(e[1]) -
        0.0642 * sin(e[2]) +
        0.0158 * sin(e[3]) +
        0.0252 * sin(357.529 + 0.9856003 * d) -
        0.0066 * sin(311.589 + 26.4057084 * d) -
        0.0047 * sin(134.963 + 13.064993 * d),
    ];
  },
  '1 Ceres': (T, d) => [291.418, 66.764, 170.65 + 952.1532 * d],
  '4 Vesta': (T, d) => [309.031, 42.235, 285.39 + 1617.3329428 * d],
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = v => {
    const n = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / n, v[1] / n, v[2] / n];
  };
/** Axes [x (first meridian on the equator), y, z (north pole)] of a body on the axes of the ecliptic of 2000. */
export function axesFrom([ra, dec, w]) {
  const z = E.dir(ra, dec),
    q = [-sin(ra), cos(ra), 0],
    m = cross(z, q),
    x = q.map((v, i) => v * cos(w) + m[i] * sin(w));
  return [x, cross(z, x), z].map(v => E.toEcl(v));
}
/** The Earth, from the clock: with the slow turning of its axis. */
function earthAxes(d) {
  const s = E.sky(d, { lat: 0, lon: 0 }),
    e = [s.turn([1, 0, 0]), s.turn([0, 1, 0]), s.turn([0, 0, 1])],
    row = i => E.toEcl([e[0][i], e[1][i], e[2][i]]);
  return [row(2), row(0), row(1)];
}
/** A moon that always shows its planet the same side. to: vector to the planet, move: a later vector minus an earlier one, north: pole of the planet. */
export function lockedAxes(to, move, north) {
  const x = unit(to);
  let z = unit(cross(move, x)); // the moon's own movement is square to the way to the planet
  if (z[0] * north[0] + z[1] * north[1] + z[2] * north[2] < 0) z = z.map(v => -v);
  return [x, cross(z, x), z];
}
/** Where the Great Red Spot is: it wanders against the magnetic field of Jupiter, by which longitudes are counted. Longitude to the east, in degrees. */
export const redSpot = d => {
  // west longitude in System II, from the reports of observers: 66 degrees at the start of 2025, and about 19.5 more every year
  const second = 66 + ((d - 9132) / 365.25) * 19.5,
    third = second + (284.95 - 43.3) + (870.536 - 870.27) * d;
  return -third;
};
/**
 * Axes of a body's map, null for one that this file does not know. Some maps have longitude 180 in their middle (shift). Jupiter's map is turned so that its spot (47.8 degrees west on the map) lies where it is.
 */
export function axesOf(id, d) {
  if (id === 'earth') return earthAxes(d);
  if (!AXES[id]) return null;
  const [ra, dec, w] = AXES[id](d / 36525, d);
  return axesFrom([ra, dec, w + (id === 'jupiter' ? redSpot(d) + 47.8 : LOOK[id]?.shift || 0)]);
}

/** Two directions square to a pole, the first where that plane crosses the equator of the sky, and the pole. */
export function frameOf(z) {
  const x = cross(E.toEcl([0, 0, 1]), z),
    n = Math.hypot(...x);
  for (let i = 0; i < 3; i++) x[i] /= n;
  return [x, cross(z, x), z];
}
/** The years, as days since 2000, for which the orbits of the small moons are fitted to JPL Horizons: 2006 to 2047. */
export const MOON_YEARS = [2250, 17450];
/**
 * Where a small moon is: gives a function of the day that returns km from its planet. row: a row of planets-moons.json, made by
 * scripts/universe/planets.mjs: an ellipse that turns slowly and whose plane turns slowly, with a few slow swings back and forth.
 */
export function moonPath([, up, a, e, w, ma, inc, node, per, dw, dn, frame, epoch, , , ...swings]) {
  const f = frame && frameOf(frame === 1 ? axesOf(up, 0)[2] : E.toEcl(E.dir(...frame)));
  return d => {
    const t = d - epoch;
    let m = ma + (360 / per) * t;
    for (let k = 0; k < swings.length; k += 3) {
      const x = 2 * Math.PI * swings[k + 2] * t;
      m += swings[k] * Math.sin(x) + swings[k + 1] * Math.cos(x);
    }
    const v = E.orbitAt(a, e, inc, node + dn * t, w + dw * t, m);
    return f ? [0, 1, 2].map(i => f[0][i] * v[0] + f[1][i] * v[1] + f[2][i] * v[2]) : v;
  };
}

const ROCK = { top: 8, rough: 0.055, pits: 1, share: 0.45, look: [1, 0.55] },
  ICE = { top: 6, rough: 0.05, pits: 0.7, share: 0.3, look: [0.9, 0.35] };
/** a, c: half width at the equator and at the poles in km. See makeSurface for the rest. */
export const LOOK = {
  mercury: {
    a: 2439.7,
    map: { name: 'mercury', top: 4, colour: [126, 118, 110] },
    tiles: tint(trek('Mercury/EQ/Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m', 5, 7)),
    relief: { file: 'mercury-h2.bin.gz', w: 2048, step: 8, most: 5, reach: 1 },
    tone: [1.35, 1, 0, 1],
    made: ROCK,
    moonlike: 0.6,
  },
  venus: {
    a: 6051.8,
    map: { name: 'venus', top: 4, colour: [225, 205, 165] },
    gas: { live: 0.35, fine: 0.05 },
    gain: [1.5, 1.36, 1.05],
    air: {
      height: 130,
      colour: [0.9, 0.8, 0.6],
      thick: 0.06,
      haze: 0.3,
      hazeColour: [1, 0.93, 0.78],
      hazeHeight: 5,
      dimHaze: [0, 0.02, 0.1],
    },
  },
  earth: {
    a: 6378.137,
    c: 6356.752,
    map: { name: 'earth', top: 8, colour: [34, 52, 76] },
    tiles: gibs('BlueMarble_NextGeneration/default/2004-12-01/500m', 5, 7, '.jpeg'),
    relief: { file: 'earth-h4.bin.gz', step: 4, most: 8.8, reach: 1 },
    made: { top: 4, rough: 0.05, look: [1, 0.5] },
    air: { height: 68, thick: 0.15, haze: 0.012, hazeHeight: 1.4, dim: [0.004, 0.012, 0.0005] },
    // the map is darker than the ground in the Sun, and the air takes green and blue away
    gain: [1.2, 1.5, 1.25],
    earth: true,
  },
  moon: {
    a: 1737.4,
    map: { name: 'moon', top: 8, colour: [118, 114, 108] },
    tiles: tint(trek('Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02', 5, 8)),
    relief: { file: 'moon-h4.bin.gz', step: 4, most: 10.6, reach: 1 },
    made: { ...ROCK, top: 6 },
    tone: [1.367, 0.4, -0.145, 1],
    gain: [0.66, 0.65, 0.64],
    moonlike: 0.75,
  },
  mars: {
    a: 3396.19,
    c: 3376.2,
    map: { name: 'mars', top: 8, colour: [168, 112, 76] },
    tiles: [...trek('Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m', 5, 7), ...ctx(8, 11)],
    gain: [1.75, 1.65, 1.5],
    rusty: true,
    relief: { file: 'mars-h4.bin.gz', step: 4, most: 21, reach: 1 },
    made: { top: 5, rough: 0.06, pits: 0.6, share: 0.2, look: [1, 0.45] },
    air: {
      height: 88,
      colour: [0.9, 0.7, 0.5],
      thick: 0.02,
      haze: 0.07,
      hazeColour: [1, 0.72, 0.48],
      hazeHeight: 11,
      dimHaze: [0.01, 0.05, 0.1],
    },
  },
  jupiter: {
    a: 71492,
    c: 66854,
    map: { name: 'jupiter', top: 4, colour: [186, 164, 140] },
    gas: { live: 1, spot: [0.3672, 0.6092, 0.026, 0.026], fine: 0.22 },
    air: {
      height: 900,
      colour: [0.75, 0.85, 1],
      thick: 0.1,
      haze: 0.12,
      hazeColour: [1, 0.94, 0.84],
      hazeHeight: 60,
      dimHaze: [0.02, 0.05, 0.12],
    },
    moonlike: 0,
  },
  saturn: {
    a: 60268,
    c: 54364,
    map: { name: 'saturn', top: 4, colour: [214, 192, 150] },
    gas: { live: 0.8, fine: 0.09 },
    ring: { from: 74400, to: 140600 },
    air: {
      height: 1400,
      colour: [0.8, 0.85, 1],
      thick: 0.1,
      haze: 0.25,
      hazeColour: [1, 0.93, 0.78],
      hazeHeight: 110,
      dimHaze: [0.02, 0.06, 0.16],
    },
    moonlike: 0,
  },
  uranus: {
    a: 25559,
    c: 24973,
    map: { name: 'uranus', top: 2, colour: [168, 214, 220] },
    gas: { live: 0.5, fine: 0.035 },
    ring: { from: 36800, to: 51700 },
    air: {
      height: 700,
      colour: [0.55, 0.85, 1],
      thick: 0.25,
      haze: 0.2,
      hazeColour: [0.8, 1, 1],
      hazeHeight: 60,
      dimHaze: [0.12, 0.02, 0.01],
    },
    moonlike: 0,
  },
  neptune: {
    a: 24764,
    c: 24341,
    map: { name: 'neptune', top: 2, colour: [92, 130, 214] },
    gas: { live: 1, fine: 0.09 },
    ring: { from: 40800, to: 63100 },
    air: {
      height: 500,
      colour: [0.4, 0.7, 1],
      thick: 0.25,
      haze: 0.12,
      hazeColour: [0.75, 0.9, 1],
      hazeHeight: 50,
      dimHaze: [0.12, 0.03, 0.01],
    },
    moonlike: 0,
  },
  pluto: {
    shift: 180,
    a: 1188.3,
    map: { name: 'pluto', top: 8, colour: [186, 160, 132] },
    relief: { file: 'pluto-h2.bin.gz', w: 2048, step: 16, most: 6, reach: 1 },
    made: ICE,
    moonlike: 0.35,
    air: {
      height: 260,
      colour: [0.35, 0.6, 1],
      thick: 0.004,
      haze: 0.012,
      hazeColour: [0.45, 0.68, 1],
      hazeHeight: 45,
      forward: 0.65,
      layers: [0.45, 14, 220],
    },
  },
  Charon: {
    shift: 180,
    a: 606,
    map: { name: 'charon', top: 4, colour: [140, 134, 128] },
    relief: { file: 'charon-h2.bin.gz', w: 2048, step: 16, most: 7, reach: 1 },
    made: ICE,
  },
  Io: {
    a: 1821.6,
    map: { name: 'io', top: 8, colour: [190, 166, 104] },
    made: { top: 5, rough: 0.05, pits: 0, look: [1, 0.5] },
    moonlike: 0.35,
  },
  Europa: {
    shift: 180,
    a: 1560.8,
    map: { name: 'europa', top: 8, colour: [196, 178, 158] },
    made: { top: 3, rough: 0.06, pits: 0.1, share: 0.05, look: [1, 0.3] },
    moonlike: 0.3,
  },
  Ganymede: { shift: 180, a: 2631.2, map: { name: 'ganymede', top: 8, colour: [138, 128, 116] }, made: ICE, moonlike: 0.4 },
  Callisto: { shift: 180, a: 2410.3, map: { name: 'callisto', top: 8, colour: [96, 86, 74] }, made: ROCK, moonlike: 0.5 },
  Titan: {
    shift: 180,
    a: 2574.7,
    map: { name: 'titan', top: 4, colour: [168, 120, 62] },
    made: { top: 6, rough: 0.05, look: [0.8, 0.4] },
    moonlike: 0,
    air: {
      height: 480,
      colour: [0.35, 0.55, 1],
      thick: 0.09,
      haze: 1.7,
      hazeColour: [1, 0.58, 0.17],
      hazeHeight: 48,
      forward: 0.55,
      dimHaze: [0.02, 0.24, 0.6],
      layers: [0.25, 90, 420],
    },
  },
  Triton: {
    a: 1353.4,
    map: { name: 'triton', top: 4, colour: [206, 190, 176] },
    made: { top: 4, rough: 0.05, pits: 0.15, share: 0.1, look: [0.9, 0.3] },
    moonlike: 0.35,
    air: { height: 60, colour: [0.5, 0.7, 1], thick: 0.002, haze: 0.006, hazeColour: [0.7, 0.85, 1], hazeHeight: 9 },
  },
  ...icy({
    Mimas: ['Mimas/EQ/MI_170630_DLR_basemap', 198.2, 4, 'jpg', 1.3, 0.9, [160, 158, 154]],
    Enceladus: ['Enceladus/EQ/Enceladus_Cassini_mosaic_global_110m', 252.1, 5, 'jpg', 1.55, 0.72, [226, 234, 240]],
    Tethys: ['Tethys/EQ/TE_131203_DLR_basemap', 531.1, 4, 'jpg', 1.55, 0.8, [182, 178, 170]],
    Dione: ['Dione/EQ/DI_120723_DLR_basemap', 561.4, 5, 'png', 1.3, 0.85, [170, 164, 156]],
    Rhea: ['Rhea/EQ/RH_120803_DLR_basemap', 763.8, 4, 'jpg', 1.3, 0.85, [168, 160, 150]],
    Iapetus: ['Iapetus/EQ/IA_080529_DLR_basemap', 734.5, 4, 'jpg', 1.55, 1.9, [110, 92, 74]],
  }),
};
/** Moons of Saturn that Cassini has mapped: path on Trek, radius, finest level, ending, and the gain and gamma that the built-in map was made with. */
function icy(list) {
  return Object.fromEntries(
    Object.entries(list).map(([id, [path, a, to, end, gain, gamma, colour]]) => [
      id,
      {
        a,
        map: { name: id.toLowerCase(), top: 4, colour },
        tiles: tint(trek(path, 4, to, '.' + end)),
        tone: [gain, gamma, 0, 1],
        made: ICE,
        moonlike: 0.4,
      },
    ]),
  );
}
const mapped = (name, a, colour, more) => ({ a, map: { name, top: 4, colour }, moonlike: 0.5, made: ROCK, ...more });
LOOK['1 Ceres'] = mapped('ceres', 482.1, [104, 101, 97], {
  c: 445.9,
  relief: { file: 'ceres-h2.bin.gz', w: 2048, step: 8, most: 9.6, reach: 1 },
});
LOOK['4 Vesta'] = mapped('vesta', 280.9, [150, 143, 133], {
  c: 226.2,
  relief: { file: 'vesta-h2.bin.gz', w: 2048, step: 16, most: 24, reach: 1.4 },
});
/** Bodies without a clear picture: maps that fit what is known of them, made by planets.py. [name of the files, half width, colour, what else] */
for (const [id, name, a, colour, more] of [
  ['Miranda', 'miranda', 235.8, [162, 160, 155], { made: ICE }],
  ['Ariel', 'ariel', 578.9, [178, 174, 168], { made: ICE }],
  ['Umbriel', 'umbriel', 584.7, [100, 99, 99], { made: ICE }],
  ['Titania', 'titania', 788.9, [146, 138, 130], { made: ICE }],
  ['Oberon', 'oberon', 761.4, [130, 119, 110], { made: ICE }],
  ['eris', 'eris', 1163, [240, 236, 228], { made: ICE, moonlike: 0.35 }],
  ['haumea', 'haumea', 1161, [215, 218, 221], { b: 852, c: 513, made: ICE, moonlike: 0.35 }],
  ['makemake', 'makemake', 720, [206, 168, 134], { c: 700, made: ICE, moonlike: 0.35 }],
  ['gonggong', 'gonggong', 615, [138, 78, 60], {}],
  ['quaoar', 'quaoar', 580, [138, 104, 88], { c: 500 }],
  ['sedna', 'sedna', 498, [155, 80, 55], {}],
  ['orcus', 'orcus', 455, [168, 166, 162], { made: ICE }],
  ['salacia', 'salacia', 423, [90, 83, 78], {}],
  ['2002-ms4', '2002-ms4', 398, [117, 102, 90], {}],
  ['2002-aw197', '2002-aw197', 384, [123, 92, 72], {}],
  ['varda', 'varda', 370, [122, 91, 76], {}],
  ['2013-fy27', '2013-fy27', 370, [136, 125, 115], {}],
  ['2003-az84', '2003-az84', 386, [108, 103, 98], {}],
  ['ixion', 'ixion', 355, [116, 85, 70], {}],
  ['Vanth', 'vanth', 221, [120, 111, 104], {}],
])
  LOOK[id] = {
    ...mapped(name, a, colour, more),
    map: { name, top: 2, core: false, colour },
    relief: { file: name + '-h1.bin.gz', w: 1024, step: 24, most: 5, reach: 1 },
    guess: true,
  };
for (const o of Object.values(LOOK)) {
  o.b ??= o.a;
  o.c ??= o.a;
}
