// The sums of Geoint and of the camera data, against values that were worked out with other programs.
import { checks } from './lib.mjs';
import { dms, lineLength, mapLinks, ringArea, sunDay, trackFacts } from '../js/inv/geotools.js';
import { mgrs, plus, utm } from '../js/inv/grids.js';
import { listShapes } from '../js/inv/table.js';
import { daysFit, placesFit, seen, shadow, timesFit } from '../js/inv/shadows.js';
import { declination } from '../js/inv/magnetic.js';
import { cameraWords, clocks, farZone, placeWords, pointedWords, shotAt, shotTime } from '../js/inv/shot.js';
import { km, sun } from '../js/core/geo.js';
import { onward, way } from '../js/core/earth.js';
import { areaOf } from '../js/map/measure.js';
import { geoLink, notAName, parseCoords, readGeoLink } from '../js/core/coords.js';
import { moment } from '../js/crime/time.js';
import zoneOf from '../vendor/tz-lookup.js';
const { check, done } = checks('geomath');

/* ---- calculations ---- */
check(
  'seconds never read 60',
  dms(40.99999999, 'N', 'S') === '41°0′0.0″N' && dms(-0.0166666, 'E', 'W') === '0°1′0.0″W',
  dms(40.99999999, 'N', 'S'),
);
/* Positions for other programs: UTM from PROJ 9, MGRS from GeoTrans (the mgrs library), plus codes from Google's own openlocationcode. */
for (const [lat, lon, grid, square, code] of [
  [48.858222, 2.2945, '31U 448252 5411935', '31U DQ 48251 11935', '8FW4V75V+7R'],
  [0, 0, '31N 166021 0', '31N AA 66021 00000', '6FG22222+22'],
  [-33.8568, 151.2153, '56H 334901 6252289', '56H LH 34900 52288', '4RRH46V8+74'],
  [64.1466, -21.9426, '27W 454138 7113690', '27W VM 54138 13689', '99PW43W4+JX'],
  [-0.0001, -78.5, '17M 778276 9999989', '17M QV 78276 99988', '67F3XGX2+X2'],
  [60, 5, '32V 276980 6658157', '32V KM 76979 58157', '9FG72222+22'], // Bergen is in the wide zone 32
  [78, 10, '33X 384085 8663320', '33X UG 84085 63320', 'CFCG2222+22'], // and Svalbard has zones of its own
  [83.9, 20, '33X 559246 9319502', '33X WP 59245 19502', 'CGM2W222+22'],
  [-79.9, -179.9999, '1C 441295 1128062', '1C DM 41294 28062', '22G24222+22'],
]) {
  const l = [utm(lat, lon), mgrs(lat, lon), plus(lat, lon)];
  check(`${lat}, ${lon} on three grids`, l.join() === [grid, square, code].join(), l);
  check(
    `${lat}, ${lon}: what is written can be read again`,
    l.map(t => way(parseCoords(t) || [NaN, NaN], [lat, lon]).km * 1e3).every((m, i) => m < [0.8, 0.8, 11][i]),
    l.map(parseCoords),
  );
}
check('there is no zone 61', /^1P /.test(utm(10, 180)), utm(10, 180));
check('no grid at the poles, but a plus code', !utm(85, 0) && !mgrs(-81, 0) && plus(90, 0) === 'CFX2X2X2+X2', plus(90, 0));
const L = Object.fromEntries(mapLinks(52.5, 13.4));
check('Yandex gets longitude first, and a pin', /ll=13\.4\d*,52\.5\d*&pt=13\.4\d*,52\.5/.test(L.Yandex), L.Yandex);
check('Google gets latitude first, and a pin', /query=52\.5\d*,13\.4/.test(L['Google Maps']), L['Google Maps']);
check('Bing shows a pin', /sp=point\.52\.5\d*_13\.4/.test(L.Bing), L.Bing);
{
  const at = s => Date.parse(s + ':00Z'),
    near = (a, b) => Math.abs(a - b) < 3 * 6e4;
  let d = sunDay(at('2026-06-21T12:00'), 52.52, 13.4);
  check(
    'sunrise and sunset in Berlin at midsummer',
    near(d.rise, at('2026-06-21T02:43')) && near(d.set, at('2026-06-21T19:33')),
    d,
  );
  d = sunDay(at('2026-06-21T12:00'), 69.65, 18.95);
  check('Tromsø has midnight sun', !d.rise && !d.set && d.low > 0, d);
  d = sunDay(at('2026-12-21T12:00'), 69.65, 18.95);
  check('and polar night', !d.rise && !d.set && d.high < 0, d);
  d = sunDay(at('2026-06-21T00:00'), -36.8, 174.7);
  check('sunrise in New Zealand is on the day before in UTC', new Date(d.rise).toISOString().startsWith('2026-06-20T19:3'), d);
}
/* Worked out with PyEphem 4 (its own theory of the Sun): place, zone, day, time there; height and direction of the Sun then;
   sunrise, sunset and highest point in UTC on that day of the clocks there. Horizon at -50′ for the middle of the Sun, no air. */
for (const [name, lat, lon, zone, day, at, alt, az, rise, set, top] of [
  [
    'Paris',
    48.8583,
    2.2945,
    'Europe/Paris',
    '2026-06-21',
    '15:30',
    58.161,
    225.786,
    '06-21T03:47:10',
    '06-21T19:58:06',
    '06-21T11:52:38',
  ],
  [
    'Sydney',
    -33.8568,
    151.2153,
    'Australia/Sydney',
    '2026-12-21',
    '09:00',
    38.515,
    94.48,
    '12-20T18:40:39',
    '12-21T09:05:20',
    '12-21T01:52:59',
  ],
  [
    'Kathmandu',
    27.7172,
    85.324,
    'Asia/Kathmandu',
    '2019-03-10',
    '16:45',
    17.523,
    255.456,
    '03-10T00:34:27',
    '03-10T12:24:10',
    '03-10T06:29:06',
  ],
  // the clocks change that day
  [
    'New York',
    40.7128,
    -74.006,
    'America/New_York',
    '2026-03-08',
    '12:00',
    42.072,
    157.336,
    '03-08T11:18:52',
    '03-08T22:55:10',
    '03-08T17:06:42',
  ],
  // the Sun sets just after midnight and rises again
  [
    'Reykjavik',
    64.1466,
    -21.9426,
    'Atlantic/Reykjavik',
    '2026-06-21',
    '20:00',
    17.763,
    287.252,
    '06-21T02:55:12',
    '06-21T00:03:46',
    '06-21T13:29:36',
  ],
  [
    'Singapore',
    1.3521,
    103.8198,
    'Asia/Singapore',
    '2014-09-23',
    '18:00',
    14.275,
    269.53,
    '09-22T22:53:58',
    '09-23T11:00:26',
    '09-23T04:57:12',
  ],
  [
    'Ushuaia',
    -54.8019,
    -68.303,
    'America/Argentina/Ushuaia',
    '2026-06-21',
    '13:00',
    11.397,
    8.201,
    '06-21T12:58:51',
    '06-21T20:11:16',
    '06-21T16:35:04',
  ],
]) {
  const next = new Date(Date.parse(day) + 864e5).toISOString().slice(0, 10),
    t = moment(`${day}T${at}`, zone),
    s = sun(t, lat, lon),
    d = sunDay(t, lat, lon, [moment(day, zone), moment(next, zone)]),
    off = (a, b) => Math.abs(a - Date.parse(`${day.slice(0, 5)}${b}Z`)) / 6e4;
  check(`the Sun over ${name} stands where it should`, Math.abs(s.alt - alt) < 0.02 && Math.abs(s.az - az) < 0.03, s);
  check(
    `sunrise, sunset and noon in ${name} are right to a good minute`,
    off(d.rise, rise) < 1.2 && off(d.set, set) < 1.2 && off(d.top, top) < 1.2,
    d,
  );
  // Ushuaia lies at the border of Chile, where the small map of zones is off; on the screen Open-Meteo corrects that
  if (name !== 'Ushuaia')
    check(`the time zone of ${name} is found without asking anybody`, zoneOf(lat, lon) === zone, zoneOf(lat, lon));
}
{
  // two kilometres north in 20 minutes, 30 m up and 10 m down, with a metre of noise
  const at = i => Date.parse('2026-05-01T10:00:00Z') + i * 6e4,
    l = Array.from({ length: 21 }, (_, i) => [
      2,
      48 + (i * 0.1) / 111.195,
      i < 16 ? 100 + i * 2 + (i % 2) : 131 - (i - 15) * 2,
      at(i),
    ]),
    f = trackFacts([l]);
  check(
    'a track gives its speed, heights and climb',
    f.from === at(0) &&
      f.to === at(20) &&
      f.seconds === 1200 &&
      Math.abs(f.speed - 6) < 0.02 &&
      Math.abs(f.top - 6) < 0.02 &&
      f.low === 100 &&
      f.high === 131 &&
      Math.abs(f.up - 30) < 3 &&
      Math.abs(f.down - 10) < 3,
    f,
  );
  check('a track that only knows zeros has no heights', trackFacts([[[1, 1, 0, null], [1, 2, 0, null]]]) === null); // prettier-ignore
}
check('directions', Math.round(way([0, 0], [0, 1]).az) === 90 && Math.round(way([0, 179.5], [0, -179.5]).az) === 90);
/* Measured on the real, flattened Earth. Kilometres and degrees from GeographicLib 2 (Karney's method, exact to some nanometres). */
for (const [what, a, b, far, az] of [
  ['50 km to the north at the equator', [0, 30], [0.45218464425437727, 30], 50, 0],
  ['the Eiffel Tower to the Arc de Triomphe', [48.8583, 2.2945], [48.8738, 2.295], 1.724101, 1.21899],
  ['New York to London', [40.7128, -74.006], [51.5074, -0.1278], 5585.233579, 51.24123],
  ['Sydney to Buenos Aires', [-33.8568, 151.2153], [-34.6037, -58.3816], 11824.892277, 155.00926],
  ['13 metres in Berlin', [52.52, 13.405], [52.5201, 13.4051], 0.013035, 31.38324],
  ['Tokyo to San Francisco', [35.68, 139.77], [37.77, -122.42], 8284.643673, 54.41004],
  ['a place almost opposite', [0, 0], [0.5, 179.7], 19944.127421, 15.55688],
]) {
  const w = way(a, b),
    end = onward(a, az, far);
  check(
    `${what}: length and direction`,
    Math.abs(w.km - far) < 1e-6 && Math.abs(((w.az - az + 540) % 360) - 180) < (far < 1 ? 0.005 : 1e-4),
    w,
  );
  check(`${what}: and back from them to the place`, way(end, b).km < (far > 19e3 ? 0.05 : 0.002), end);
}
check('from pole to pole', Math.abs(way([90, 0], [-90, 0]).km - 20003.931459) < 1e-6, way([90, 0], [-90, 0]));
check('a place to itself', way([10, 10], [10, 10]).km === 0);
check('the way over the date line', Math.abs(lineLength([[179.5, 0], [-179.5, 0]]) - 111.319491) < 1e-6); // prettier-ignore
/* Areas: with the shortest ways as sides from GeographicLib; with sides that are straight on a flat map from PROJ (an equal-area map,
   each side in 4,000 pieces). */
for (const [what, ring, short, flat] of [
  [
    'one degree at the equator',
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    12308.778361,
    12308.463894,
  ],
  [
    'the size of Colorado',
    [
      [-109.05, 37],
      [-102.05, 37],
      [-102.05, 41],
      [-109.05, 41],
    ],
    269154.549884,
    269216.890279,
  ],
  [
    'a part of Paris',
    [
      [2.2945, 48.8583],
      [2.295, 48.8738],
      [2.3376, 48.8606],
    ],
    2.720907,
    0,
  ],
  [
    'an eighth of the globe',
    [
      [0, 0],
      [90, 0],
      [0, 90],
    ],
    63758202.716,
    40529108.141,
  ],
  [
    'a large one over the equator',
    [
      [10, -60],
      [50, 20],
      [-20, 70],
    ],
    0,
    41319619.865,
  ],
  [
    'north of 60°',
    [
      [0, 60],
      [90, 60],
      [180, 60],
      [-90, 60],
    ],
    0,
    34415850.515,
  ],
]) {
  // prettier-ignore
  if (short) check(`${what}: the area inside the shortest ways`, Math.abs(areaOf(ring) / short - 1) < 1e-6, areaOf(ring));
  if (flat) check(`${what}: the area as a file has it`, Math.abs(ringArea(ring) / flat - 1) < 1e-6, ringArea(ring));
}

/* ---- shadows ---- */
/* The true height of the middle of the Sun, and the one at which it is seen through the air at 10 °C and 1010 hPa: from pvlib, which
   follows the Solar Position Algorithm of the US National Renewable Energy Laboratory. */
for (const [where, lat, lon, at, alt, apparent] of [
  ['Paris, just after sunrise', 48.8583, 2.2945, '2026-06-21T03:48', -0.726, -0.1285],
  ['Paris, a little later', 48.8583, 2.2945, '2026-06-21T04:05', 1.5168, 1.8325],
  ['Paris in the afternoon', 48.8583, 2.2945, '2026-06-21T13:30', 58.1606, 58.171],
  ['Sydney at sunset', -33.8568, 151.2153, '2026-12-21T09:00', 0.138, 0.5997],
  ['Quito in the morning', -0.18, -78.47, '2026-03-20T11:30', 2.1671, 2.4376],
  ['Ushuaia in winter', -54.8019, -68.303, '2026-06-21T13:20', 1.3494, 1.6787],
]) {
  const s = sun(Date.parse(at + 'Z'), lat, lon);
  check(
    `${where}: the height of the Sun, true and as the air shows it`,
    Math.abs(s.alt - alt) < 0.02 && Math.abs(seen(s.alt) - apparent) < 0.02,
    [s.alt, seen(s.alt)],
  );
}
check('the air cannot lift a Sun that is far below the horizon', seen(-4) === -4);
// 1 ÷ tan(1.8325°); without the air it would be 37.8 times
check('a long shadow is as long as the Sun that is seen makes it', Math.abs(shadow(1.5168) - 31.26) < 0.4, shadow(1.5168));
/* A shadow's direction and length at a moment, worked out with pvlib, and the moment it has to give back. */
const DAYLONG = 864e5,
  SHADOWS = [
    ['Paris', 48.8583, 2.2945, '2026-06-21T13:30', 45.8, 0.62],
    ['Sydney', -33.8568, 151.2153, '2026-12-21T22:00', 274.5, 1.26],
    ['Nairobi', -1.29, 36.82, '2023-03-05T15:00', 84.1, 5.05],
    ['New York', 40.7128, -74.006, '2026-10-01T18:00', 25.7, 1.08],
    ['Helsinki', 60.17, 24.94, '2020-02-10T09:00', 336.5, 4.32],
  ];
for (const [where, lat, lon, when, dir, len] of SHADOWS) {
  const t = Date.parse(when + 'Z'),
    l = timesFit({ from: t - DAYLONG / 2, to: t + DAYLONG / 2, lat, lon, dir, len });
  check(
    `a shadow in ${where} gives its time back`,
    l.length === 1 && l[0][0] <= t && t <= l[0][1] && l[0][1] - l[0][0] < 60 * 6e4,
    l,
  );
  const { cells, middles } = placesFit({ t, dir, len });
  check(
    `and the moment gives ${where} back`,
    cells.length > 0 &&
      middles.some(m => km(...m, lat, lon) < 60) &&
      // a second stretch is as good: for Helsinki one beside the South Pole, where all directions lie close together
      middles.every(m => {
        const s = sun(t, ...m);
        return Math.abs(((s.az + 180 - dir + 540) % 360) - 180) < 2.6 && Math.abs(shadow(s.alt) / len - 1) < 0.09;
      }),
    middles.map(m => [m, km(...m, lat, lon)]),
  );
}
{
  const t = Date.parse('2026-06-21T13:30Z'),
    ring = placesFit({ t, len: 0.62 }),
    s = sun(t, 0, 0),
    // each piece of the ring is as far from the spot below the Sun as the height of the Sun says
    far = ring.cells.flat().map(([lon, lat]) => 90 - km(lat, lon, s.dec, s.sublon) / 111.19);
  check(
    'a length alone gives a ring round the spot below the Sun',
    ring.cells.length > 300 && Math.min(...far) > 55.5 && Math.max(...far) < 61,
    [ring.cells.length, Math.min(...far), Math.max(...far)],
  );
}
/* The days of 2026 on which pvlib gives a shadow of that length (within 8%) at that time. */
for (const [where, lat, lon, hour, len, days] of [
  ['Paris', 48.8583, 2.2945, '12:00', 1.2, '2026-03-12/2026-03-22 2026-09-20/2026-10-01'],
  // over the New Year in one piece
  ['Paris', 48.8583, 2.2945, '12:00', 3, '2026-11-27/2026-01-13'],
  ['Reykjavik', 64.1466, -21.9426, '13:30', 8, '2026-01-23/2026-01-27 2026-11-14/2026-11-18'],
]) {
  const l = daysFit({ year: 2026, at: d => Date.parse(`${d}T${hour}Z`), lat, lon, len });
  check(`a shadow ${len} times as long in ${where} at ${hour} gives the days`, l.map(r => r.join('/')).join(' ') === days, l);
}

/* ---- magnetic north ---- */
/* From ppigrf 2 (IGRF-14); the World Magnetic Model gives the same to 0.1° for the years it covers. */
for (const [where, lat, lon, day, d] of [
  ['London', 51.5074, -0.1278, '2008-07-01', -1.94],
  ['Sydney', -33.8568, 151.2153, '2012-01-15', 12.53],
  ['New York', 40.7128, -74.006, '2016-10-03', -12.9],
  ['Reykjavik', 64.1466, -21.9426, '2019-05-05', -13.28],
  ['Ushuaia', -54.8019, -68.303, '2021-03-03', 12.11],
  ['Singapore', 1.35, 103.82, '2023-09-09', 0.17],
  ['Tokyo', 35.68, 139.69, '2026-01-01', -7.9],
  ['Buenos Aires', -34.6, -58.4, '2027-06-30', -10.34],
  ['Svalbard', 78.22, 15.63, '2024-06-01', 11.86],
  ['Honolulu', 21.31, -157.86, '2014-12-31', 9.6],
]) {
  const got = declination(lat, lon, Date.parse(day));
  check(`a compass in ${where} in ${day.slice(0, 4)}`, Math.abs(got - d) < 0.06, got);
}
/* From the World Magnetic Model 2025 itself (pygeomag 1.1). Both models are about as far from the truth as from each other. */
for (const [where, lat, lon, t, d] of [
  ['Paris', 48.8583, 2.2945, 2026, 2.03],
  ['Cape Town', -33.9249, 18.4241, 2026, -26.74],
  ['Anchorage', 61.2181, -149.9003, 2027, 13.78],
  ['Seattle', 47.6062, -122.3321, 2028, 14.66],
  ['Auckland', -36.8485, 174.7633, 2029, 20.5],
  ['Delhi', 28.6139, 77.209, 2026, 1.32],
]) {
  const got = declination(lat, lon, Date.UTC(t, 6, 2));
  check(`a compass in ${where} in ${t}, by the World Magnetic Model`, Math.abs(got - d) < 0.1, [got, d]);
}
check('beside the magnetic pole a compass says nothing', declination(82, -110, Date.parse('2016-01-01')) === null);

/* ---- what a photo says ---- */
{
  const PHOTO = {
      Make: 'Apple',
      Model: 'iPhone 15 Pro',
      DateTimeOriginal: '2026:05:01 13:04:07',
      OffsetTimeOriginal: '+10:00',
      latitude: -33.8568,
      longitude: 151.2153,
      GPSImgDirection: 123.45,
      GPSImgDirectionRef: 'Magnetic North',
      GPSHPositioningError: 4.732,
      GPSAltitude: 35.12,
      GPSAltitudeRef: new Uint8Array([0]),
      GPSTimeStamp: [3, 4, 5],
      GPSDateStamp: '2026:05:01',
    },
    with_ = more => {
      const ex = { ...PHOTO, ...more },
        shot = shotTime(ex);
      return { ex, shot, ...clocks(ex, shot), far: farZone(ex, shot) };
    };
  const a = with_({});
  check(
    'the direction of a photo from magnetic and from true north', // 12.69° east in Sydney then, by ppigrf
    pointedWords(a.ex, a.shot.t) === '123° from magnetic north, about 136° from true north there',
    pointedWords(a.ex, a.shot.t),
  );
  check(
    'one that counts from true north is not turned',
    pointedWords({ ...PHOTO, GPSImgDirectionRef: 'True North' }) === '123° from true north',
  );
  check(
    'and one that does not say from which has only its number',
    pointedWords({ ...PHOTO, GPSImgDirectionRef: undefined }) === '123°',
  );
  check(
    'a place with its height and how exact it is',
    placeWords(a.ex) === '-33.856800, 151.215300, 35 m above sea level, good to about 5 m',
    placeWords(a.ex),
  );
  check('a place below the sea', /35 m below sea level/.test(placeWords({ ...PHOTO, GPSAltitudeRef: new Uint8Array([1]) })));
  check('and one without either', placeWords({ latitude: 1, longitude: 2 }) === '1.000000, 2.000000');
  check('the satellite time fits the clock', a.said === '1 May 2026, 03:04 UTC, fits the camera’s clock' && !a.warn && !a.far, a);
  const late = with_({ DateTimeOriginal: '2026:05:01 15:20:07' });
  check('a clock that is wrong is said', /does not fit/.test(late.said) && /are 2 hours 16 minutes apart\./.test(late.warn), [
    late.said,
    late.warn,
  ]);
  const home = with_({ OffsetTimeOriginal: undefined, DateTimeOriginal: '2026:05:01 05:04:07' });
  check(
    'a clock without a zone gets the one that explains the satellite time',
    /, UTC\+2 by the satellite clock$/.test(shotAt(home.shot)) && /fits/.test(home.said) && !home.warn,
    [shotAt(home.shot), home.said],
  );
  check(
    'and a zone from another part of the world is mentioned',
    /was set to UTC\+2, but at this position clocks show about UTC\+10/.test(home.far),
    home.far,
  );
  const india = with_({ OffsetTimeOriginal: undefined, DateTimeOriginal: '2026:05:01 08:38:07' });
  check('also half an hour off', /UTC\+5:30/.test(shotAt(india.shot)) && /to 4 minutes/.test(india.said), india.said);
  const odd = with_({ OffsetTimeOriginal: undefined, DateTimeOriginal: '2026:05:01 15:20:07' });
  check(
    'what no time zone explains is a wrong clock',
    odd.shot.z === null && /12 hours 16 minutes apart, which no time zone explains/.test(odd.warn),
    odd,
  );
  const years = with_({ OffsetTimeOriginal: undefined, DateTimeOriginal: '2019:01:01 00:04:07' });
  check('so are years', /2,677 days apart/.test(years.warn), years.warn);
  check(
    'without a day only the time is compared',
    with_({ GPSDateStamp: undefined }).said === '03:04 UTC, fits the camera’s clock',
  );
  check('without satellites nothing is said', !with_({ GPSTimeStamp: undefined }).said);
  check(
    'a maker is not named twice',
    cameraWords({ Make: 'Canon', Model: 'Canon EOS R5' }) === 'Canon EOS R5' && cameraWords(PHOTO) === 'Apple iPhone 15 Pro',
  );
}

/* ---- places from a list ---- */
{
  const said = t => {
    const r = listShapes(t);
    return r.features
      .map(({ geometry: { type, coordinates: c }, properties: p }) =>
        (type === 'Point' ? [+c[1].toFixed(4), +c[0].toFixed(4), p.name, p.desc, p.time] : [type, c.flat(3).join(), p.name])
          .filter(Boolean)
          .join(' '),
      )
      .concat(r.without ? `without ${r.without}` : [])
      .join('; ');
  };
  for (const [what, list, want] of [
    [
      'commas, with a cell in quotation marks',
      'lat,lon,name\r\n48.8583,2.2945,Tower\r\n51.5,-0.12,"Example, ""The"" Bridge"\r\n',
      '48.8583 2.2945 Tower; 51.5 -0.12 Example, "The" Bridge',
    ],
    ['semicolons and decimal commas', 'sep=;\nName;Breitengrad;Längengrad\nTurm;48,8583;2,2945', '48.8583 2.2945 Turm'],
    [
      'copied from a spreadsheet, with a time and an empty row',
      'Place\tLatitude\tLongitude\tTime\nA hut\t1.5\t2.5\t2026-05-01T10:00:00Z\n\t\t\t\nA farm\t3\t4\t01/05/2026',
      '1.5 2.5 A hut 2026-05-01T10:00:00Z; 3 4 A farm Time: 01/05/2026',
    ],
    ['one column for both', 'Title,Coordinates\nA,"48.8583, 2.2945"\nB,"51.5,-0.12"', '48.8583 2.2945 A; 51.5 -0.12 B'],
    ['WKT, longitude first', 'WKT,name\n"POINT (2.2945 48.8583)",Tower', '48.8583 2.2945 Tower'],
    [
      'x and y, as programs for maps write them',
      'X,Y,name\n13.4,52.5,Berlin\n13.05,52.4,Potsdam',
      '52.5 13.4 Berlin; 52.4 13.05 Potsdam',
    ],
    [
      'lines and areas in WKT, longitude first',
      'WKT,name\n"LINESTRING (2.2945 48.8584, 2.3 48.86)",Way\n"MULTILINESTRING Z ((2.2945 48.8584 35, 2.3 48.86 36))",Ways\n"POLYGON ((2 48, 3 48, 3 49, 2 48))",Park\n"POINT (2.2945 48.8583)",Tower',
      'LineString 2.2945,48.8584,2.3,48.86 Way; MultiLineString 2.2945,48.8584,35,2.3,48.86,36 Ways; Polygon 2,48,3,48,3,49,2,48 Park; 48.8583 2.2945 Tower',
    ],
    ['one by itself, without quotation marks', 'LINESTRING(2.2945 48.8584, 2.3 48.86)', 'LineString 2.2945,48.8584,2.3,48.86'],
    [
      'as a database writes it',
      'id;the_geom\n1;SRID=4326;LINESTRING M (2.2945 48.8584 0, 2.3 48.86 1)',
      'LineString 2.2945,48.8584,2.3,48.86',
    ],
    [
      'GeoJSON in a cell',
      'name,geojson\nWay,"{""type"":""LineString"",""coordinates"":[[2.2945,48.8584],[2.3,48.86]]}"',
      'LineString 2.2945,48.8584,2.3,48.86 Way',
    ],
    [
      'a line that is cut off gives no place',
      'WKT,name\n"LINESTRING (2.2945 48.8584, 2.3",Way\n"POINT (2.2945 48.8583)",Tower',
      '48.8583 2.2945 Tower; without 1',
    ],
    [
      'a point that is no shape',
      '48.8583, 2.2945 the meeting point (2 km north) of all',
      '48.8583 2.2945 the meeting point (2 km north) of all',
    ],
    [
      'the directions in columns of their own',
      'lat,ns,lon,ew,name\n40.7128,N,74.0060,W,New York\n33.8568,S,151.2153,E,Sydney',
      '40.7128 -74.006 New York; -33.8568 151.2153 Sydney',
    ],
    [
      'also without names of columns',
      'New York,N,40.7128,W,74.0060\nSydney,S,33.8568,E,151.2153',
      '40.7128 -74.006 New York; -33.8568 151.2153 Sydney',
    ],
    [
      'as programs for photos write them',
      'file,GPSLatitude,GPSLatitudeRef,GPSLongitude,GPSLongitudeRef\na.jpg,"33 deg 51\' 24.5""",South,"151 deg 12\' 55""",East',
      '-33.8568 151.2153 a.jpg',
    ],
    ['O for west beside E', 'latitude,longitude,ns,eo\n48.8,2.3,N,E\n40.7,74,N,O', '48.8 2.3; 40.7 -74'],
    ['the wind is no direction of a place', 'lat,lon,wind,name\n48.5,2.5,N,A\n49.5,3.5,S,B', '48.5 2.5 A; 49.5 3.5 B'],
    [
      'degrees, minutes and seconds in columns of their own',
      'name,lat_deg,lat_min,lat_sec,lat_dir,lon_deg,lon_min,lon_sec,lon_dir\nNew York,40,42,46,N,74,0,21.6,W\nSydney,33,51,24.5,S,151,12,55,E',
      '40.7128 -74.006 New York; -33.8568 151.2153 Sydney',
    ],
    [
      'the direction of a road is none of a position',
      'road,lat,lon,direction\nA2 km 12,52.3100,11.5000,E\nA2 km 14,52.3200,11.5300,W',
      '52.31 11.5 A2 km 12; 52.32 11.53 A2 km 14',
    ],
    [
      'nor is that of a station',
      'station,lat,lon,dir\nA1 north,52.3,10.5,N\nA1 south,52.3,10.5,S',
      '52.3 10.5 A1 north; 52.3 10.5 A1 south',
    ],
    ['nor are two such columns', 'lat,lon,direction,wind\n52.3,10.5,W,S\n52.4,10.6,E,N', '52.3 10.5; 52.4 10.6'],
    ['but it is beside both numbers', 'lat,dir,lon,dir,name\n33.45,S,70.66,W,Santiago', '-33.45 -70.66 Santiago'],
    ['or between them', 'lat,dir,lon,name\n33.8568,S,151.2153,Opera', '-33.8568 151.2153 Opera'],
    ['or by its name', 'name,lat,lon,hemisphere\nOpera,33.8568,151.2153,S', '-33.8568 151.2153 Opera'],
    ['a number below zero keeps its side', 'name,lat,lon,ew\nA,40.7,-74,E\nB,40.8,-74.1,W', '40.7 -74 A; 40.8 -74.1 B'],
    [
      'short names of columns',
      'City,LatD,LatM,LatS,NS,lond,lonm,lons,ew\nYoungstown,41,5,59,N,80,39,0,W',
      '41.0997 -80.65 Youngstown',
    ],
    ['a box is its middle', 'name,lat_min,lat_max,lon_min,lon_max\nA,48,49,2,3', '48.5 2.5 A'],
    [
      'but for a row that has its own position',
      'name,lat,lon,min_lat,max_lat,min_lon,max_lon\nFrance,46.6034,1.8883,41.3,51.1,-5.1,9.6\nUnited States,39.7837,-100.4459,-14.8,71.6,-180,180\nA,,,48,49,2,3',
      '46.6034 1.8883 France; 39.7837 -100.4459 United States; 48.5 2.5 A',
    ],
    ['a box over the date line', 'name,minlat,minlon,maxlat,maxlon\nFiji,-20,177,-16,-178', '-18 179.5 Fiji'],
    ['minutes beside degrees that say it all', 'name,lat,lon,lat_min,lon_min\nA,52.5,13.4,30,24', '52.5 13.4 A'],
    ['x and y with other words around', 'OID;POINT_Y;POINT_X;Title\n1;52,5;13,4;Berlin', '52.5 13.4 Berlin'],
    ['degrees and minutes', 'lat,lon\n"48°51\'30""N","2°17\'40""E"\n48.85 N,2.29 W', '48.8583 2.2944; 48.85 -2.29'],
    ['no names of columns', 'Tower,48.8583,2.2945\nBridge,51.5055,-0.0754', '48.8583 2.2945 Tower; 51.5055 -0.0754 Bridge'],
    [
      'the longitude first, as numbers above 90 show',
      '151.2153,-33.8568,Opera\n2.2945,48.8583,Tower',
      '-33.8568 151.2153 Opera; 48.8583 2.2945 Tower',
    ],
    [
      'any lines',
      '48.8583, 2.2945 Eiffel Tower\nTower Bridge: 51.5055, -0.0754\n31U DQ 48251 11943 (spot)\nhello there',
      '48.8583 2.2945 Eiffel Tower; 51.5055 -0.0754 Tower Bridge; 48.8583 2.2945 spot; without 1',
    ],
    ['a letter is no list', 'Dear reader,\nthis is a letter, with commas, and more.\nIt has no places.', 'without 3'],
    [
      'the items of a case, as this app writes them',
      '"ID","Kind","Name","Latitude","Longitude","Note"\n"1","Place","Tower","48.8583","2.2945",""\n"2","Website","example.com","","","\'-"',
      '48.8583 2.2945 Tower; without 1',
    ],
  ])
    check(`a list: ${what}`, said(list) === want, said(list));
  {
    const aside = t => listShapes(t).aside;
    check(
      'a column with a direction that was left out is named',
      aside('road,lat,lon,direction\nA,52.31,11.5,E\nB,52.32,11.53,W') === 'direction' &&
        aside('lat,lon,lat_dir,lon_dir\n33.4,70.6,S,W') === '' &&
        aside('lat,lon,class\n33.4,70.6,S') === '',
    );
  }
  let why = '';
  try {
    listShapes('lat,ns,lon,eo\n48.8,N,2.3,O');
  } catch (e) {
    why = e.message;
  }
  check('the letter O alone is not guessed', /The letter O means west in French.*Write W or E/.test(why), why);
  const line = 'LINESTRING (2.2945 48.8584, 2.3 48.86)';
  check(
    'a line is no single position in the search, and the reader is told where it goes',
    parseCoords(line) === null &&
      /a line or an area.*Import/.test(notAName(line)) &&
      parseCoords('POINT (2.3 48.86)')?.join() === '48.86,2.3',
    [parseCoords(line), notAName(line)],
  );
}

/* ---- the address ---- */
{
  const link = geoLink({ lat: 48.8583, lon: 2.2945, name: 'Eiffel Tower', tab: 'sun', at: Date.parse('2026-06-21T13:30Z'), dir: 60, mag: true, from: 'IMG_7.jpg' }), // prettier-ignore
    back = readGeoLink(link);
  check(
    'an address of Geoint keeps the place, the tab, the time and the photo',
    back.tab === 'sun' && back.name === 'Eiffel Tower' && back.from === 'IMG_7.jpg' && back.dir === 60 && back.mag && back.at === Date.parse('2026-06-21T13:30Z'), // prettier-ignore
    [link, back],
  );
}
done();
