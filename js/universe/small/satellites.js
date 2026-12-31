// What circles the Earth: how the rows of data/orbiting.json are read, what kind of thing each is, and where it is.
// Used by the layer and by its worker.
import { json2satrec, propagate } from '../../../vendor/satellite.js';

export const EARTH = 6378.137, // km, radius at the equator
  DAY = 864e5;
const [ID, NAME, DESIGN, EPOCH, MOTION, ECC, TILT, NODE, PERI, MEAN, DRAG, LIVE] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export const ROW = { ID, NAME, DESIGN, EPOCH, MOTION, ECC, TILT, NODE, PERI, MEAN, DRAG, LIVE };
export const epochOf = row => (row[EPOCH] + 10957.5) * DAY; // milliseconds

/** The orbit in the form that SGP4 works with. */
export const orbitOf = row =>
  json2satrec({
    OBJECT_NAME: row[NAME],
    OBJECT_ID: row[DESIGN],
    EPOCH: new Date(epochOf(row)).toISOString().slice(0, 23),
    MEAN_MOTION: row[MOTION],
    ECCENTRICITY: row[ECC],
    INCLINATION: row[TILT],
    RA_OF_ASC_NODE: row[NODE],
    ARG_OF_PERICENTER: row[PERI],
    MEAN_ANOMALY: row[MEAN],
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: row[ID],
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 0,
    BSTAR: row[DRAG],
    MEAN_MOTION_DOT: 0,
    MEAN_MOTION_DDOT: 0,
  });
/**
 * From the axes of SGP4 (the Earth's equator of that date) to the ones used in space.js, as nine numbers in rows.
 * The slow turning of the Earth's axis is the simple form of IAU 1976, good to a few metres here.
 */
export function axes(t) {
  const T = (t / DAY - 10957.5) / 36525,
    k = Math.PI / 648000,
    a = (2306.2181 * T + 0.30188 * T * T) * k,
    b = (2306.2181 * T + 1.09468 * T * T) * k,
    c = (2004.3109 * T - 0.42665 * T * T) * k,
    [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)],
    // equator of the date to the equator of 2000 (the turn of the precession, backwards)
    m = [
      [cb * cc * ca - sb * sa, sb * cc * ca + cb * sa, sc * ca],
      [-cb * cc * sa - sb * ca, -sb * cc * sa + cb * ca, -sc * sa],
      [-cb * sc, -sb * sc, cc],
    ],
    e = (84381.448 / 3600) * (Math.PI / 180),
    [ce, se] = [Math.cos(e), Math.sin(e)];
  return [...m[0], ...[0, 1, 2].map(i => m[1][i] * ce + m[2][i] * se), ...[0, 1, 2].map(i => m[2][i] * ce - m[1][i] * se)];
}
/** Place (km) and speed (km a second) from the middle of the Earth into six places of out from k on. false when the orbit has ended. */
export function follow(rec, date, m, out, k = 0) {
  const s = propagate(rec, date),
    p = s?.position,
    v = s?.velocity;
  if (!p || !v || Number.isNaN(p.x)) {
    for (let i = 0; i < 6; i++) out[k + i] = 0;
    return false;
  }
  for (let i = 0; i < 3; i++) {
    const j = 3 * i;
    out[k + i] = m[j] * p.x + m[j + 1] * p.y + m[j + 2] * p.z;
    out[k + 3 + i] = m[j] * v.x + m[j + 1] * v.y + m[j + 2] * v.z;
  }
  return true;
}
/** Between two of those, h seconds apart, s from 0 to 1: exact to about a metre in a minute and some 20 metres in ten. */
export function between(a, b, k, s, h, out) {
  const s2 = s * s,
    s3 = s2 * s,
    A = 2 * s3 - 3 * s2 + 1,
    B = (s3 - 2 * s2 + s) * h,
    C = -2 * s3 + 3 * s2,
    D = (s3 - s2) * h;
  for (let i = 0; i < 3; i++) out[i] = A * a[k + i] + B * a[k + 3 + i] + C * b[k + i] + D * b[k + 3 + i];
  return out;
}

/* ---------- what it is ---------- */
// id, name for lists, brightness 1,000 km away, radius in km, colour when shown by kind, look (see look/craft.js), what it is
export const KINDS = [
  ['station', 'Space stations and visitors', 2, 0.006, '#ffffff', 'capsule', 'A visitor to a space station, or a part of one.'],
  [
    'starlink',
    'Starlink',
    5.6,
    0.0075,
    '#6db7ff',
    'starlink',
    'One of the thousands of flat satellites that carry the internet connections of SpaceX.',
  ],
  [
    'fleet',
    'Other internet and phone fleets',
    6.5,
    0.003,
    '#59e0c5',
    'box',
    'Part of a fleet that carries internet or telephone connections.',
  ],
  [
    'nav',
    'Navigation',
    7,
    0.0085,
    '#8dff8a',
    'nav',
    'A navigation satellite. Phones and cars work out where they are from the time signals of at least four of them.',
  ],
  ['weather', 'Weather', 5.5, 0.004, '#ffe06b', 'watch', 'A weather satellite.'],
  ['science', 'Science and telescopes', 5.5, 0.004, '#ff9ae8', 'watch', 'A satellite for science.'],
  [
    'earth',
    'Watching the Earth',
    6.5,
    0.0025,
    '#ffb45c',
    'watch',
    'A satellite that photographs or measures the ground, the sea or the air.',
  ],
  [
    'geo',
    'Television and relay, high ring',
    5,
    0.016,
    '#c9a6ff',
    'geo',
    'A satellite on the ring 35,786 km above the equator. It goes round once a day and so stays above the same spot.',
  ],
  ['working', 'Other working satellites', 7, 0.0015, '#b9d2e6', 'box', 'A working satellite.'],
  [
    'silent',
    'Silent satellites',
    6,
    0.002,
    '#8c94a8',
    'box',
    'A satellite that no longer works. It keeps circling until the thin air brings it down, which can take centuries.',
  ],
  [
    'rocket',
    'Spent rockets',
    5,
    0.0045,
    '#ff8f7a',
    'rocket',
    'The empty upper part of a rocket, left in orbit after it had delivered its load.',
  ],
  [
    'debris',
    'Pieces',
    9.5,
    0.0002,
    '#a2705f',
    'piece',
    'A piece of something that broke up. Even a small one hits harder than a rifle bullet, because it moves at several kilometres a second.',
  ],
];
const INDEX = Object.fromEntries(KINDS.map((k, i) => [k[0], i])),
  starts = words => new RegExp('^(' + words.trim().replace(/\s*,\s*/g, '|') + ')'),
  TESTS = [
    ['debris', /\bDEB\b|COOLANT|WESTFORD|FRAGMENT| OBJECT [A-Z]+$|^OBJECT /],
    ['rocket', /\bR\/B|TRANSTAGE|\bAKM\b|\bPKM\b|FREGAT|BREEZE|\bYZ-1/],
    [
      'station',
      starts('ISS, CSS, POISK, PROGRESS, SOYUZ-MS, CREW DRAGON, DRAGON, CYGNUS, TIANZHOU, SHENZHOU, SZ-, HTV, STARLINER, HAVEN'),
    ],
    ['starlink', /^STARLINK/],
    ['nav', /^(NAVSTAR|GPS|GALILEO|GSAT0|BEIDOU|QZS|IRNSS|NVS|ETALON|CENTISPACE|XONA|PULSAR-)|GLONASS|\(\d{3}K?\)$/],
    [
      'weather',
      starts(
        'NOAA, GOES, EWS-G, METEOSAT, METOP, HIMAWARI, FENGYUN, METEOR-M, DMSP, ELEKTRO, INSAT-3D, ARKTIKA, TIANMU, YUNHAI, SUOMI, CYGFM, COSMIC, TOMORROW, WSF-M, GEO-KOMPSAT, ARCTIC WEATHER, TROPICS, LEMUR',
      ),
    ],
    [
      'science',
      starts(
        'HST, CXO, XMM, POLAR$, SWAS, TIMED, SORCE, MOST, SCISAT, HINODE, FGRST, SDO$, NUSTAR, NEOSSAT, BRITE, IRIS$, HISAKI, SWARM, MMS , ASTROSAT, DAMPE, HXMT, IXPE, SMILE, THEMIS, SWIFT, TESS, CHEOPS, EINSTEIN PROBE, SVOM, XRISM, LAGEOS, LARES, AJISAI, STARLETTE, STELLA, GRACE, ICESAT, EARTHCARE, BIOMASS, AURA, AQUA, TERRA$, OCO, CRYOSAT, SWOT, PACE, NISAR, SMAP, SMOS, GPM, ARASE, PROBA, AEOLUS, CASSIOPE, ZHANGHENG, QUESS, MICIUS, ASO-S, SPHEREX, PUNCH, CLUSTER, INTEGRAL, FLEX, AGILE, ODIN, CORIOLIS',
      ),
    ],
    [
      'earth',
      starts(
        'LANDSAT, SENTINEL, JASON, FLOCK, SKYSAT, PELICAN, TANAGER, ICEYE, CAPELLA, UMBRA, JILIN, GAOFEN, YAOGAN, WORLDVIEW, LEGION, GEOEYE, PLEIADES, SPOT, CARTOSAT, RESOURCESAT, RISAT, EOS-, KOMPSAT, ARIRANG, NUSAT, GLOBAL-, BLACKSKY, ALOS, RADARSAT, RCM, COSMO, CSG, SAOCOM, TERRASAR, TANDEM, PAZ, ZIYUAN, HAIYANG, HJ-, HUANJING, SUPERVIEW, PIESAT, GRUS, QPS, STRIX, GHGSAT, KANOPUS, RESURS, CBERS, DUBAISAT, KHALIFASAT, GOSAT, GCOM, IRIDE, FOREST, FIRESAT, HAWK, TIANHUI, SHIJIAN, OCEANSAT, EAGLET, CO3D, ENMAP, PRISMA',
      ),
    ],
    [
      'fleet',
      starts(
        'ONEWEB, KUIPER, AMAZON, QIANFAN, HULIANWANG, IRIDIUM, GLOBALSTAR, ORBCOMM, GEESAT, RASSVET, GONETS, KINEIS, TIANQI, CONNECTA, BLUEWALKER, BLUEBIRD, SPACEBEE, ASTROCAST, O3B, LYNK, SDA, PRAETORIAN, SATELIOT, HEAD-',
      ),
    ],
  ];
/** Which of KINDS a row belongs to. */
export function kindOf(row) {
  const n = row[NAME];
  for (const [k, re] of TESTS) {
    if (!re.test(n)) continue;
    if (row[LIVE] || k === 'debris' || k === 'rocket' || k === 'station') return INDEX[k];
    break;
  }
  if (!row[LIVE]) return INDEX.silent;
  return row[MOTION] > 0.9 && row[MOTION] < 1.1 ? INDEX.geo : INDEX.working;
}
