// The astronomy against numbers recorded from JPL Horizons and against published eclipse and season times. No network, no browser.
import fs from 'node:fs/promises';
import path from 'node:path';
import { checks, root } from './lib.mjs';
import { JPL } from './astro-jpl.mjs';
import * as E from '../js/astro/ephem.js';
import { moonAt } from '../js/astro/night.js';
import {
  SHOWER_YEAR,
  events,
  launchEvents,
  lunarEclipse,
  solarEclipse,
  sunCovered,
  riseSet,
  transit,
} from '../js/astro/events.js';
import { thin, settle, fromTle, horizons, carrier, state } from '../scripts/orbits.mjs';
const { check, done } = checks('astro-numbers'),
  read = async id => JSON.parse(await fs.readFile(path.join(root, 'data', id + '.json'), 'utf8')),
  apart = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])),
  worst = l => Math.max(...l),
  utc = s => Date.parse(s + 'Z'),
  minutes = (a, b) => Math.abs(a - b) / 6e4;

/* how bright the planets are, from JPL Horizons (APmag) */
for (const [id, ...l] of [
  ['mercury', 0.989, -0.369, 3.322, -1.295],
  ['venus', -3.913, -4.418, -4.189, -4.565],
  ['mars', -2.862, -1.244, 0.13, -0.129],
  ['jupiter', -1.719, -2.744, -2.171, -2.409],
  ['saturn', 0.115, 1.054, 1.13, 0.732],
  ['uranus', 5.78, 5.668, 5.804, 5.622],
  ['neptune', 7.714, 7.77, 7.827, 7.763],
  ['pluto', 13.928, 14.541, 14.557, 14.604],
]) {
  const off = ['2003-08-28', '2024-12-31', '2025-03-20', '2027-01-01'].map(
    (s, i) => E.bright(id, E.days(utc(s + 'T00:00'))) - l[i],
  );
  check(`${id} is as bright as JPL says`, worst(off.map(Math.abs)) < 0.1, off);
}
/* how the Moon stands over a place, from JPL Horizons: the point of it below the eye, the point below the Sun, and the lean of its north pole */
for (const [s, lat, lon, eye, sun, pole] of [
  ['2026-08-20T22:00', 40.4, -3.7, [2.55, 7.61], [83.96, 0.07], 10.54],
  ['2027-01-15T20:00', 40.4, -3.7, [-8.26, -5.8], [82.47, -0.72], -21.11],
  ['2026-08-28T04:13', 40.4, -3.7, [-5.41, -0.17], [-4.55, -0.11], -19.75],
  ['2027-02-20T20:00', -33.9, 18.4, [3.11, 0.33], [4.75, 0.33], 19.14],
]) {
  const d = E.days(utc(s)),
    K = E.sky(d, { lat, lon }),
    { Z, S, axes } = moonAt(d, K),
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    at = v => [Math.atan2(dot(v, axes[1]), dot(v, axes[0])) / E.RAD, Math.asin(dot(v, axes[2])) / E.RAD],
    look = Z.map(x => -x),
    east = cross(K.turn([0, 0, 1]), look),
    up = cross(look, east),
    lean = Math.atan2(dot(axes[2], east), dot(axes[2], up)) / E.RAD;
  check(
    `the Moon shows the right side and leans as it should (${s})`,
    apart(at(Z), eye) < 0.05 && apart(at(S), sun) < 0.05 && Math.abs(lean - pole) < 0.3,
    [at(Z), at(S), lean],
  );
}

/* planets and moons. The page says these limits, so they must hold (see ACCURACY in js/astro/objects.js) */
for (const [id, l] of Object.entries(JPL.planets)) {
  const p = E.byId(id),
    err = l.map(([d, ...v]) => E.angle(E.helio(p, d), v)),
    near = l.map(([d], i) => (Math.abs(d) < 73000 ? err[i] : 0));
  if (id === 'pluto')
    check('Pluto within 0.1° from 1800 to 2200 and 3° from 1000 to 3000', worst(near) < 0.1 && worst(err) < 3, err);
  else check(id + ' within 0.006° of JPL from 1000 to 3000', worst(err) < 0.006, err);
}
check(
  'Moon within 0.005° and 15 km of JPL',
  JPL.moon.every(
    ([d, ...v]) => E.angle(E.moonVec(d), v) < 0.005 && Math.abs(Math.hypot(...E.moonVec(d)) * E.AU - Math.hypot(...v)) < 15,
  ),
);
for (const m of E.MOONS) {
  const err = JPL.moons[m[0]].map(([d, ...v]) => E.angle(E.satellite(m, d), v));
  check(`${m[0]} within the ${m[7]}° that the page states`, worst(err) <= m[7], err);
}
for (const [id, l] of Object.entries(JPL.newYork))
  for (const [jd, az, alt] of l) {
    const d = E.days((jd - 2440587.5) * 864e5),
      [h, a] = E.sky(d, { lat: 40.7128, lon: -74.006 }).look(E.toEq(E.fromEarth(id, d)));
    check(id + ' stands where JPL says over New York', Math.abs(h - alt) < 0.01 && Math.abs(a - az) < 0.01, [h, alt, a, az]);
  }
// JPL gives the ring tilt against the flattened globe: -7.72° there is -6.29° against the ring plane
check("Saturn's rings are open by 6.3° on 29 December 2026", Math.abs(E.ringTilt(E.days(utc('2026-12-29T00:00'))) + 6.29) < 0.02);
check('clock time and orbit time convert both ways', Math.abs(E.time(E.days(1.8e12)) - 1.8e12) < 1);

/* spacecraft and asteroids, from the files the site publishes */
const craft = (await read('craft')).data,
  rocks = (await read('asteroids')).data;
for (const [n, d, ...v] of JPL.craft) {
  const c = craft.find(c => c.n === n),
    km = c ? apart(E.follow(c.p, d), v) * E.AU : NaN;
  check(`${n} within 50,000 km of JPL`, km < 50000, km);
}
const parker = JPL.craft.find(x => x[0] === 'Parker Solar Probe');
check(
  'Parker Solar Probe reaches 0.046 AU at its closest approach',
  Math.abs(Math.hypot(...E.follow(craft.find(c => c.n === parker[0]).p, parker[1])) - 0.04587) < 1e-4,
);
for (const [n, day] of Object.entries({
  'Voyager 1': '1977-09-05',
  'Voyager 2': '1977-08-20',
  'James Webb Space Telescope': '2021-12-25',
  Hera: '2024-10-07',
}))
  check(n + ' has its real launch date', craft.find(c => c.n === n).launch === day);
for (const [n, d, ...v] of JPL.rocks) {
  const o = rocks.orbits.find(o => o[0] === n),
    au = o ? apart(E.follow(o[12], d), v) : NaN;
  check(`${n} within 0.001 AU of JPL on day ${d}`, au < 0.001, au);
}
for (const [n, d, ...v] of JPL.loose) {
  const o = rocks.orbits.find(o => o[0] === n),
    au = o ? apart(E.follow(o[12], d), v) : NaN;
  check(`${n} within 0.01 AU of JPL on day ${d}`, au < 0.01, au);
}
{
  const p = rocks.orbits.find(o => o[0].startsWith('99942 '))[12];
  let best = [9];
  for (let d = E.days(utc('2029-04-13T12:00')); d < E.days(utc('2029-04-14T12:00')); d += 0.002) {
    const k = apart(E.follow(p, d), E.earthAt(d));
    if (k < best[0]) best = [k, E.time(d)];
  }
  check(
    'Apophis passes 38,012 km from the middle of the Earth on 13 April 2029 at 21:46',
    Math.abs(best[0] * E.AU - 38012) < 60 && minutes(best[1], utc('2029-04-13T21:46')) < 5,
    [best[0] * E.AU, new Date(best[1]).toISOString()],
  );
}
// what craft have been to follows JPL's own path since 1990 (from JPL Horizons, seen from the middle of the Sun)
for (const [n, t, v] of [
  ['4 Vesta', '2011-08-01T00:00', [1.4705765, -1.6806793, -0.1281265]],
  ['4 Vesta', '2000-01-01T00:00', [-1.3583808, -1.6694347, 0.2153732]],
  ['4 Vesta', '2035-06-01T00:00', [-1.78869, 1.6555418, 0.1689936]],
  ['1 Ceres', '2015-03-06T00:00', [0.2397882, -2.8542515, -0.1338801]],
  ['433 Eros', '2001-02-12T00:00', [1.3043197, 0.5520651, 0.2655253]],
  ['101955 Bennu', '2020-10-20T00:00', [-0.5770392, -1.2189217, -0.1266345]],
  ['162173 Ryugu', '2019-02-21T00:00', [0.6390284, -1.2479736, 0.1031116]],
  ['25143 Itokawa', '2005-11-25T00:00', [-0.622856, -0.7215594, 0.009187]],
  ['65803 Didymos', '2022-09-26T00:00', [1.0444803, 0.0716072, -0.0582901]],
  ['486958 Arrokoth', '2019-01-01T00:00', [12.0448326, -41.5425676, 1.4753704]],
  ['153814 (2001 WN5)', '2028-06-26T05:23', [0.0848905, -1.0131691, -0.001404]],
]) {
  const o = rocks.orbits.find(o => o[0].startsWith(n + ' ') || o[0] === n),
    km = o ? apart(E.follow(o[12], E.days(utc(t))), v) * E.AU : NaN;
  check(`${n} within 2,000 km of JPL in ${t.slice(0, 4)}`, km < 2000, km);
}
{
  // JPL's table of passes and the path that is drawn have to tell the same: within one part in 25, closer than the Moon one in 100
  const wrong = rocks.near.flatMap(([name, when, far, , , t]) => {
    const p = rocks.orbits.find(o => o[0] === name)?.[12],
      ours = p && apart(E.follow(p, t), E.earthAt(t));
    return p && Math.abs(ours / far - 1) < (far < 0.00257 ? 0.01 : 0.04) ? [] : [[name, when, far, ours]];
  });
  check('every pass is as close on its path as JPL says', !wrong.length, wrong);
}
for (const n of [
  '1 Ceres',
  '2 Pallas',
  '4 Vesta',
  '10 Hygiea',
  '433 Eros',
  '99942 Apophis',
  '101955 Bennu',
  '136199 Eris',
  '1P/Halley',
])
  check(
    n + ' is in the list',
    rocks.orbits.some(o => o[0].startsWith(n)),
  );
check('no asteroid with an empty brightness counts as brightness 0', !rocks.orbits.some(o => o[8] === 0));
check(
  'everything that passes close by has an orbit',
  rocks.near.every(x => rocks.orbits.some(o => o[0] === x[0])),
  rocks.near.filter(x => !rocks.orbits.some(o => o[0] === x[0])).map(x => x[0]),
);

/* satellites */
{
  const f = await read('sats'),
    made = Date.parse(f.updated),
    old = f.data.filter(o => made - utc(o.EPOCH.replace(/Z$/, '')) > 10 * 864e5);
  check('no satellite has an orbit more than ten days older than the copy', !old.length, old.length);
  check('all five groups of satellites are there', new Set(f.data.map(o => o.kind)).size === 5);
  // the ISS as a two-line orbit and as CelesTrak's JSON must give the same numbers
  const o = fromTle(
    '0 ISS (ZARYA)',
    '1 25544U 98067A   26362.66832040  .00006687  00000-0  12486-3 0  9995',
    '2 25544  51.6325  57.4853 0006473 177.5750 182.5272 15.50035822601902',
  );
  check(
    'a two-line orbit is read correctly',
    o.NORAD_CAT_ID === 25544 &&
      o.OBJECT_ID === '1998-067A' &&
      o.EPOCH.startsWith('2026-12-28T16:02:22') &&
      o.MEAN_MOTION === 15.50035822 &&
      o.ECCENTRICITY === 0.0006473 &&
      Math.abs(o.BSTAR - 0.00012486) < 1e-12 &&
      o.MEAN_ANOMALY === 182.5272,
    o,
  );
}

/* the tools that make the files */
{
  const circle = Array.from({ length: 400 }, (_, i) => [i, ...E.helio(E.byId('mars'), i), 0, 0, 0]);
  circle.forEach((r, i) => {
    const a = E.helio(E.byId('mars'), i - 0.01),
      b = E.helio(E.byId('mars'), i + 0.01);
    for (let k = 0; k < 3; k++) r[4 + k] = (b[k] - a[k]) / 0.02;
  });
  const away = circle.map(r => [r[0], ...r.slice(1, 4).map((x, i) => x + [0, 0, 0.05][i]), ...r.slice(4)]),
    few = thin(away, 2e-5);
  check(
    'a path is stored with few points and stays exact between them',
    few.length < 80 && away.every(r => apart(E.follow(few, r[0]), r.slice(1, 4)) < 2.1e-5),
    few.length,
  );
  check('a craft that stays at a planet is handed over to it', settle(circle).then === 'mars' && settle(circle).rows.length < 5);
  // JPL ends its answer earlier than asked: the request is repeated up to the last day it knows
  const asked = [],
    rows = await horizons(
      async u => {
        const stop = /STOP_TIME='([^']+)'/.exec(u)[1];
        asked.push(stop);
        return stop > '2030-03-01'
          ? { error: 'No ephemeris for target "X" after A.D. 2030-MAR-01 00:01:09.1839 TDB' }
          : { result: '$$SOE\n2462000.5, A.D., 1,2,3,4,5,6,\n2462001.5, A.D., 1,2,3,4,5,6,\n$$EOE' };
      },
      '-1',
      [[utc('2029-01-01T00:00'), utc('2056-01-01T00:00'), '1d']],
    );
  check(
    'a path that JPL ends early is asked for again up to that day',
    asked.join() === '2056-01-01,2030-03-01' && rows.length === 2,
    asked,
  );
  // Eros for ten years from its published orbit
  const eros = rocks.orbits.find(o => o[0].startsWith('433 ')),
    [, d, ...v] = JPL.rocks.find(x => x[0].startsWith('433 ') && x[1] > 12000),
    s = state(eros.slice(1, 7)),
    path = carrier(9500, 13500)(eros[7] - 2451545, s),
    i = path.findIndex(r => r[0] > d),
    au = apart(E.follow([path[i - 1], path[i]], d), v);
  check('following the pull of the planets keeps Eros right for ten years', au < 1e-4, au);
}

/* dates */
{
  const l = events(utc('2026-07-01T00:00'), utc('2028-12-31T23:59')),
    has = (title, at, within = 3) => {
      const e = l.filter(e => e.title === title).sort((a, b) => minutes(a.t, utc(at)) - minutes(b.t, utc(at)))[0];
      check(`${title} at ${at}`, e && minutes(e.t, utc(at)) <= within, e && new Date(e.t).toISOString());
      return e;
    };
  // times from NASA's eclipse catalogue and the almanac
  has('Total eclipse of the Sun', '2026-08-12T17:46');
  has('Partial eclipse of the Moon', '2026-08-28T04:13');
  has('Ring-shaped eclipse of the Sun', '2027-02-06T16:00');
  has('Total eclipse of the Sun', '2027-08-02T10:07');
  has('Partial eclipse of the Moon', '2028-01-12T04:13');
  has('Total eclipse of the Moon', '2028-12-31T16:52');
  has('March equinox', '2027-03-20T20:25', 2);
  has('December solstice', '2026-12-21T20:50', 2);
  has('Full Moon, a supermoon', '2026-12-24T01:28', 2);
  has('Full Moon', '2027-02-20T23:24', 2);
  // NASA's catalogue: a penumbral eclipse with a depth of 0.0014, and one that is easier to see
  has('Faint eclipse of the Moon', '2027-07-18T16:03');
  has('Faint eclipse of the Moon', '2027-08-17T07:14');
  has('Saturn at its best', '2026-10-04T12:30', 30);
  check(
    'the calendar covers planets, meteors and the Moon',
    ['planets', 'meteors', 'moon', 'seasons', 'eclipses'].every(k => l.some(e => e.kind === k)),
  );
  /* how deep, and how long (minutes), from NASA's catalogue of eclipses */
  for (const [day, type, umbra, shade, long] of [
    ['2027-02-20T23:13', 'faint', 0, 0.9266, 241],
    ['2027-07-18T16:03', 'faint', 0, 0.0014, 11.8],
    ['2027-08-17T07:14', 'faint', 0, 0.5456, 218.6],
    ['2028-12-31T16:52', 'total', 1, 2.2742, 71.3],
  ]) {
    const e = lunarEclipse(E.days(utc(day)));
    check(
      `the eclipse of the Moon on ${day.slice(0, 10)} is as deep and as long as NASA says`,
      e?.type === type && e.share === umbra && Math.abs(e.shade - shade) < 0.003 && Math.abs((e.to - e.from) * 1440 - long) < 4,
      e && [e, (e.to - e.from) * 1440],
    );
  }
  check('no eclipse of the Moon is made up', lunarEclipse(E.days(utc('2027-06-19T00:45'))) === null);

  /* Mercury and Venus before the Sun: first touch, middle and last touch, from NASA's pages about these transits */
  for (const [id, day, from, mid, to] of [
    ['mercury', '2019-11-11', '12:35:27', '15:19:48', '18:04:14'],
    ['mercury', '2032-11-13', '06:41:02', '08:54:11', '11:07:12'],
    ['venus', '2012-06-06', '-01:50:22', '01:29:36', '04:49:35'],
  ]) {
    const c = transit(id, E.days(utc(`${day}T12:00`))),
      at = x => utc(`${day}T00:00`) + (x[0] === '-' ? -1 : 1) * x.replace('-', '').split(':').reduce((a, v) => a * 60 + +v, 0) * 1000, // prettier-ignore
      off = c && [c.from, c.t, c.to].map((d, i) => (E.time(d) - at([from, mid, to][i])) / 1000);
    check(
      `${id} crosses the Sun on ${day} on time`,
      off?.every(x => Math.abs(x) < 120),
      off,
    );
  }
  check('most of the time Mercury passes above or below the Sun', transit('mercury', E.days(utc('2026-11-04T12:00'))) === null);
  const later = events(utc('2029-01-01T00:00'), utc('2040-01-01T00:00')).filter(e => e.cross);
  check(
    'the calendar has the next transits',
    later.map(e => `${e.title} ${new Date(e.t).toISOString().slice(0, 10)}`).join() ===
      'Mercury crosses the Sun 2032-11-13,Mercury crosses the Sun 2039-11-07',
    later,
  );

  /* the Earth closest to the Sun and furthest from it: JPL Horizons has 147,104,593 km on 3 January and 152,100,481 km on 5 July 2027 */
  const ends = l.filter(e => /^The Earth is/.test(e.title) && /2027/.test(new Date(e.t).toISOString()));
  check(
    'the Earth closest to the Sun and furthest from it',
    ends.length === 2 &&
      /closest/.test(ends[0].title) &&
      minutes(ends[0].t, utc('2027-01-03T02:30')) < 300 &&
      /147\.1 million km/.test(ends[0].note) &&
      /furthest/.test(ends[1].title) &&
      minutes(ends[1].t, utc('2027-07-05T05:05')) < 300 &&
      /152\.1 million km/.test(ends[1].note) &&
      ends.every(e => e.rough),
    ends,
  );

  /* the Moon beside others: the least angles between them, from the middle of the Earth, from JPL Horizons */
  const side = l.filter(e => e.kind === 'beside' && /2027/.test(new Date(e.t).toISOString())),
    meets = (name, at, words) => {
      const e = side
        .filter(e => e.title === `The Moon beside ${name}`)
        .sort((a, b) => minutes(a.t, utc(at)) - minutes(b.t, utc(at)))[0];
      check(`the Moon beside ${name} at ${at}`, e && minutes(e.t, utc(at)) < 12 && words.test(e.note), e);
    };
  meets('Antares', '2027-01-04T17:14', /About 0\.3° apart\. In some places on the Earth the Moon covers it/);
  meets('Spica', '2027-01-28T06:25', /About 3° apart\. Best before dawn/);
  meets('Jupiter', '2027-02-20T04:57', /About 1° apart.*covers it\. Up nearly all night/);
  meets('Mars', '2027-02-20T19:43', /About 5° apart\. Up nearly/);
  meets('Regulus', '2027-03-20T05:45', /About 1° apart\. Up nearly all night/);
  meets('Venus', '2027-11-30T13:38', /About 0\.9° apart.*Best in the evening/);
  check(
    'every month has some, and they only come up when one asks for them',
    side.length > 60 && side.length < 140 && side.every(e => e.minor),
    side.length,
  );

  /* meteors: the numbers of the International Meteor Organization for 2027 */
  check('the list of meteor showers names the year of its calendar', SHOWER_YEAR >= 2027);
  for (const [name, at, words] of [
    ['Quadrantid', '2027-01-04T03:25', /^80 or more an hour/],
    ['Arietid', '2027-06-08T01:30', /^Up to 30 an hour.*by day/],
    ['Perseid', '2027-08-13T08:00', /^110 or more an hour/],
    ['Draconid', '2027-10-09T07:00', /^Up to 5 an hour/],
    ['Southern Taurid', '2027-11-06T01:00', /^Up to 7 an hour/],
    ['Northern Taurid', '2027-11-13T00:30', /^Up to 5 an hour/],
    ['Leonid', '2027-11-18T06:00', /^15 or more an hour/],
  ]) {
    const e = has(`${name} meteors at their peak`, at, 60);
    check(`${name} meteors: how many`, words.test(e?.note), e?.note);
  }

  /* rocket launches */
  const rockets = launchEvents(
    [
      ['A: one', '2027-01-07T23:59Z', 'minute', 'Cape Canaveral'],
      ['B: two', '2027-01-29T00:00Z', 'day', ''],
      ['C: three', '2027-03-02T10:00Z', 'hour', 'Kourou'],
    ],
    utc('2027-01-01T00:00'),
    utc('2027-02-01T00:00'),
  );
  check(
    'launches come into the calendar, and one without an hour has only its day',
    rockets.length === 2 &&
      rockets[0].title === 'Launch: A: one' &&
      /From Cape Canaveral/.test(rockets[0].note) &&
      !rockets[0].rough &&
      rockets[1].rough &&
      rockets[1].date === '2027-01-29',
    rockets,
  );
  const spain = sunCovered(solarEclipse(E.days(utc('2026-08-12T17:37'))), { lat: 42.34, lon: -3.7 }),
    york = sunCovered(solarEclipse(E.days(utc('2027-08-02T10:05'))), { lat: 40.71, lon: -74.01 });
  check(
    'the August 2026 eclipse is total in Burgos',
    spain.share === 1 && minutes(E.time(spain.t), utc('2026-08-12T18:29')) < 4,
    spain,
  );
  check('the August 2027 eclipse is not seen in New York', !york.share);
  // the middle of a total eclipse is its best moment, not its end. Dallas: from the US Naval Observatory;
  // the others: the same sums in steps of one second
  for (const [n, day, lat, lon, begin, inner, most, over, end] of [
    ['Dallas', '2024-04-08T18:21', 32.7767, -96.797, '17:23:15', '18:40:38', '18:42:33', '18:44:30', '20:02:36'],
    ['Luxor', '2027-08-02T10:05', 25.687, 32.64, '08:40:14', '10:02:00', '10:05:13', '10:08:24', '11:26:28'],
    ['Sydney', '2028-07-22T03:02', -33.868, 151.209, '02:40:54', '03:59:41', '04:01:36', '04:03:33', '05:14:46'],
  ]) {
    const c = sunCovered(solarEclipse(E.days(utc(day))), { lat, lon }),
      off = [c.from, c.inner?.from, c.t, c.inner?.to, c.to].map(
        (d, i) => (E.time(d) - utc(`${day.slice(0, 10)}T${[begin, inner, most, over, end][i]}`)) / 1000,
      );
    check(
      `the total eclipse in ${n} begins, is at its best and ends on time`,
      c.share === 1 && off.every(x => Math.abs(x) < 12),
      off,
    );
  }
  const ring = sunCovered(solarEclipse(E.days(utc('2027-02-06T15:56'))), { lat: -38, lon: -57.55 }),
    evening = sunCovered(solarEclipse(E.days(utc('2026-08-12T17:37'))), { lat: 39.57, lon: 2.65 }),
    london = sunCovered(solarEclipse(E.days(utc('2026-08-12T17:37'))), { lat: 51.5074, lon: -0.1278 });
  check(
    'a ring-shaped eclipse is one, for its seven and a half minutes',
    ring.inner?.ring && Math.abs((ring.inner.to - ring.inner.from) * 1440 - 7.5) < 0.3,
    ring,
  );
  check(
    'the Sun sets over Mallorca during the eclipse of 2026',
    evening.soon && !evening.late && minutes(E.time(evening.to), utc('2026-08-12T18:49')) < 3,
    evening,
  );
  check(
    'a partial eclipse has no dark middle',
    !london.inner && Math.abs(london.share - 0.926) < 0.01 && minutes(E.time(london.t), utc('2026-08-12T18:13')) < 1,
    london,
  );
  // US Naval Observatory times for New York on 1 July 2026: 05:28 and 20:31 (UTC-4)
  const sun = riseSet(
    d => E.toEq(E.fromEarth('sun', d)),
    E.days(utc('2026-07-01T04:00')),
    { lat: 40.7128, lon: -74.006 },
    { edge: 0.267 },
  );
  check(
    'sunrise and sunset in New York',
    minutes(E.time(sun.rise), utc('2026-07-01T09:28')) < 2 && minutes(E.time(sun.set), utc('2026-07-02T00:31')) < 2,
    [E.time(sun.rise), E.time(sun.set)].map(t => new Date(t).toISOString()),
  );
  const north = riseSet(
    d => E.toEq(E.fromEarth('sun', d)),
    E.days(utc('2026-06-21T00:00')),
    { lat: 78, lon: 15 },
    { edge: 0.267 },
  );
  check('the Sun does not set in Svalbard in June', north.always && !north.set);
}
done();
