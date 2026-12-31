// The astronomy against numbers recorded from JPL Horizons and against published eclipse and season times. No network, no browser.
import fs from 'node:fs/promises';
import path from 'node:path';
import { checks, root } from './lib.mjs';
import { JPL } from './astro-jpl.mjs';
import * as E from '../js/astro/ephem.js';
import { events, solarEclipse, sunCovered, riseSet } from '../js/astro/events.js';
import { thin, settle, fromTle, horizons, carrier, state } from '../scripts/orbits.mjs';
const { check, done } = checks('astro-numbers'),
  read = async id => JSON.parse(await fs.readFile(path.join(root, 'data', id + '.json'), 'utf8')),
  apart = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])),
  worst = l => Math.max(...l),
  utc = s => Date.parse(s + 'Z'),
  minutes = (a, b) => Math.abs(a - b) / 6e4;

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
    'Apophis passes 38,000 km from the middle of the Earth on 13 April 2029 at 21:46',
    Math.abs(best[0] * E.AU - 38000) < 1500 && minutes(best[1], utc('2029-04-13T21:46')) < 10,
    [best[0] * E.AU, new Date(best[1]).toISOString()],
  );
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
  has('Full Moon', '2026-12-24T01:28', 2);
  has('Saturn at its best', '2026-10-04T12:30', 30);
  check(
    'the calendar covers planets, meteors and the Moon',
    ['planets', 'meteors', 'moon', 'seasons', 'eclipses'].every(k => l.some(e => e.kind === k)),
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
