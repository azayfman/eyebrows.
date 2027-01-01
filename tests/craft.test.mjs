// Spacecraft: where they are, how their texts change with the calendar, and that nothing is said to be gone that is not.
import fs from 'node:fs';
import path from 'node:path';
import { checks, root } from './lib.mjs';
import * as E from '../js/astro/ephem.js';
import * as K from '../js/astro/craft.js';
import { MISSIONS } from '../scripts/missions.mjs';
const { check, done } = checks('craft');
const { data } = JSON.parse(fs.readFileSync(path.join(root, 'data/craft.json'), 'utf8')),
  by = n => data.find(c => c.n === n),
  day = t => Date.parse(t + 'Z') / 864e5 - 10957.5, // in the time that JPL counts in
  len = v => Math.hypot(...v),
  from = (id, d) =>
    id === 'sun' ? [0, 0, 0] : id === 'moon' ? E.earthAt(d).map((x, i) => x + E.moonVec(d)[i]) : E.helio(E.byId(id), d),
  /** km from a body. */
  rel = (v, id, d) => v.map((x, i) => (x - from(id, d)[i]) * E.AU);

/* ---- the file and the list belong together ---- */
check(
  'every mission has a path, in the same order',
  MISSIONS.map(m => m.id).join() === data.map(c => c.id).join(),
  MISSIONS.filter(m => !data.some(c => c.id === m.id)).map(m => m.n),
);
check('no mission is there twice', new Set(data.flatMap(c => [c.id, c.n])).size === 2 * data.length);
for (const n of [
  'Mars Reconnaissance Orbiter',
  'Mars Express',
  'MAVEN',
  'Tianwen-1',
  'Lunar Reconnaissance Orbiter',
  'Danuri',
  'IMAP',
])
  check(`${n} is there`, !!by(n));
for (const n of [
  'Aditya-L1',
  'ESCAPADE Blue',
  'Galileo',
  'MESSENGER',
  'Deep Impact',
  'Stardust',
  'Artemis II',
  'Cassini',
  'Rosetta',
])
  check(`${n} is there`, !!by(n));
check(
  'points go forward in time, and none is before the launch',
  data.every(c => c.p.every((q, i) => q.length >= 7 && (!i || q[0] > c.p[i - 1][0])) && c.p[0][0] >= K.firstDay(c) - 1),
);

/* ---- places: km from the body, from JPL Horizons ---- */
for (const [n, t, id, real, off] of [
  ['Artemis II', '2026-04-04T00:00', 'earth', [-94435, -182320, -17328], 100],
  ['Artemis II', '2026-04-06T23:01', 'moon', [-2535, -7883, -145], 100],
  ['Artemis I', '2022-11-21T13:00', 'moon', [-1547, 1041, 163], 150],
  ['Galileo', '1995-12-07T00:00', 'jupiter', [1191422, 642993, -63260], 20000],
  ['Mariner 2', '1962-12-14T20:00', 'venus', [30595, -6457, -26494], 5000],
  ['Hayabusa2', '2026-07-05T09:00', 'sun', [-52208008, -109048255, 1929346], 5000],
  ['SOHO', '2020-06-01T00:00', 'earth', [1102680, 1168041, -39310], 5000],
  ['MESSENGER', '2008-01-14T19:00', 'sun', [52339851, 2720714, -4580824], 50000],
  ['ESCAPADE Blue', '2027-05-01T00:00', 'sun', [-216638667, -9738451, 4509685], 50000],
]) {
  const d = day(t),
    v = rel(K.craftAt(by(n), d), id, d),
    km = len(v.map((x, i) => x - real[i]));
  check(`${n} on ${t.slice(0, 10)} is where JPL has it`, km < off, Math.round(km));
}
/* a craft that spends months beside an asteroid on its way is drawn beside it, not where its path and that of the asteroid are rough */
{
  const rocks = JSON.parse(fs.readFileSync(path.join(root, 'data/asteroids.json'), 'utf8')).data.orbits,
    at = (n, d) => E.follow(rocks.find(o => o[0].startsWith(n + ' '))[12], d),
    km = (a, b) => len(a.map((x, i) => (x - b[i]) * E.AU));
  for (const [n, body, came, during, left] of [
    ['Dawn', '4', '2011-07-16T00:00', '2011-08-01T00:00', '2012-09-05T00:00'],
    ['OSIRIS-APEX', '101955', '2018-12-03T00:00', '2020-10-20T00:00', '2021-05-10T00:00'],
    ['Hayabusa2', '162173', '2018-06-27T00:00', '2019-02-21T00:00', '2019-11-13T00:00'],
  ]) {
    const c = by(n),
      d = day(during);
    check(
      `${n} is at ${body} on ${during.slice(0, 10)}`,
      K.hostOn(c, d) === body && K.how(c, d) === 'there' && km(K.craftAt(c, d, at), at(body, d)) < 1,
    );
    // where the measured path is taken over it is close by, so nothing jumps
    const gap = [day(came) - 1, day(left) + 1].map(d => Math.round(km(K.craftAt(c, d, at), at(body, d))));
    check(`${n} is close by a day before and a day after`, Math.max(...gap) < 120000 && K.how(c, day(left) + 1) !== 'there', gap);
  }
}
/* the numbers of an orbit as they were on 31 December 2026, and the craft some laps earlier */
for (const [n, t, orbit, real] of [
  [
    'Mars Reconnaissance Orbiter',
    '2026-12-31T21:00',
    [3653.8, 0.00811, 91.46, 349.968, 230.641, 9861.42806, 0.0779063, 0.0076, 0.4744, 9861.4378],
    [3524, -605, -834],
  ],
  [
    'Lunar Reconnaissance Orbiter',
    '2026-12-30T21:00',
    [1828.1, 0.01067, 82.598, 11.936, 66.741, 9861.44369, 0.0811502, -0.4831, -0.1753, 9861.4379],
    [1761, 397, 188],
  ],
  [
    'Hope',
    '2026-12-20T10:00',
    [35134.6, 0.3397, 39.804, 120.181, 236.643, 9861.84861, 2.314249, 0.0046, -0.0022, 9861.4379],
    [-558, -29383, 12715],
  ],
  [
    'BepiColombo',
    '2026-12-30T10:00',
    [7938.3, 0.61875, 96.262, 77.906, 2.767, 9861.39433, 0.346556, 0.0152, -0.0002, 9861.4376],
    [-2510, -8797, -5562],
  ],
]) {
  const km = len(K.lap(orbit, day(t)).map((x, i) => x - real[i]));
  check(`${n} goes round as JPL has it`, km < 120, Math.round(km));
  const c = by(n);
  check(
    `${n} has kept its orbit`,
    Math.abs(c.orbit[0] / orbit[0] - 1) < 0.1 &&
      Math.abs(c.orbit[2] - orbit[2]) < 8 &&
      Math.abs(c.orbit[6] / orbit[6] - 1) < 0.15,
    c.orbit,
  );
}
check(
  'an orbit in words',
  /^[\d.,]+ to [\d.,]+ km above the ground, once around in 1 h 5\d min$/.test(K.lapText(by('Mars Reconnaissance Orbiter'))),
  K.lapText(by('Mars Reconnaissance Orbiter')),
);
for (const c of data.filter(c => c.orbit)) {
  const r = c.then === 'moon' ? E.LUNA.r : E.byId(c.then).r,
    d = c.orbit[9],
    km = len(rel(K.craftAt(c, d), c.then, d));
  check(`${c.n} is above the ground of ${c.then}`, km > r && km < 1e6, Math.round(km - r));
}

/* ---- after the end of the path ---- */
for (const [n, t, a, b] of [
  ['SOHO', '2027-02-15T00:00', 1.2e6, 1.9e6],
  ['SOHO', '2031-06-01T00:00', 1.2e6, 1.9e6],
  ['Euclid', '2033-01-01T00:00', 1.1e6, 2e6],
  ['James Webb Space Telescope', '2035-01-01T00:00', 0.9e6, 2.1e6],
]) {
  const d = day(t),
    km = len(rel(K.craftAt(by(n), d), 'earth', d));
  check(`${n} stays beside the Earth after its path ends`, km > a && km < b, Math.round(km));
  if (d > by(n).p.at(-1)[0])
    check(
      'and the page says that this is an estimate',
      /ends on .* estimate/.test(K.outside(by(n), d, '')),
      K.outside(by(n), d, ''),
    );
}
const late = day('2027-06-01T00:00');
for (const c of data) {
  const v = K.craftAt(c, late, () => [1, 0, 0]);
  check(
    `${c.n}: a place in June 2027, or what became of it`,
    v ? len(v) < 1000 : /\bon \d+ \w+ \d{4}|in \w+ \d{4}/.test(c.over),
    [v, c.over],
  );
}
check(
  'nobody is told that a craft no longer exists',
  !/no longer exists/.test(fs.readFileSync(path.join(root, 'js/universe/layers/craft.js'), 'utf8')),
);
check('Cassini is gone after its last day', K.craftAt(by('Cassini'), day('2018-01-01T00:00')) === null);
check('and the page says why', K.outside(by('Cassini'), day('2018-01-01T00:00')) === by('Cassini').over);
/* between the launch and the first point of JPL's path */
{
  const c = by('JUICE'),
    d = K.firstDay(c) + 0.3,
    h = by('Hayabusa');
  check(
    'on the day of its launch a craft stands at the Earth, and the page says so',
    K.how(c, d) === 'start' &&
      len(rel(K.craftAt(c, d), 'earth', d)) < 1 &&
      /begins on .* shown at the Earth/.test(K.outside(c, d, '')),
    K.outside(c, d, ''),
  );
  check(
    'but not for the years that are missing in the path of Hayabusa',
    K.craftAt(h, day('2005-11-20T00:00')) === null && /begins on 27 Jan 2009/.test(K.outside(h, day('2005-11-20T00:00'), '')),
    K.outside(h, day('2005-11-20T00:00'), ''),
  );
}
check('nothing flies before its launch', K.craftAt(by('JUICE'), day('2020-01-01T00:00')) === null);
check(
  'MESSENGER circled Mercury until 2015',
  !!K.craftAt(by('MESSENGER'), day('2013-01-01T00:00')) && !K.craftAt(by('MESSENGER'), late),
);

/* ---- texts and the calendar ---- */
const told = (n, t) => K.story(by(n), Date.parse(t));
check(
  'BepiColombo has arrived',
  /Went into orbit around Mercury on 21 November 2026/.test(told('BepiColombo', '2026-12-31')),
  told('BepiColombo', '2026-12-31'),
);
check('so has Hera', /Arrived at Didymos on 11 November 2026/.test(told('Hera', '2026-12-31')), told('Hera', '2026-12-31'));
check('Hayabusa2 has passed Torifune', /Flew past the asteroid Torifune on 5 July 2026/.test(told('Hayabusa2', '2026-12-31')));
check(
  'before that day it was due',
  /Due to go into orbit around Mercury on 21 November 2026/.test(told('BepiColombo', '2026-11-01')),
);
check(
  'JUICE is due at Jupiter',
  /Due to arrive at Jupiter in July 2031/.test(told('JUICE', '2031-07-20')),
  told('JUICE', '2031-07-20'),
);
check('and all July', /Due to arrive at Jupiter/.test(told('JUICE', '2031-07-31')));
check(
  'then it has arrived, as far as one can know',
  /Arrived at Jupiter in July 2031, if all went to plan/.test(told('JUICE', '2031-08-01')),
  told('JUICE', '2031-08-01'),
);
check(
  'in 2040 nothing is due any more',
  data.every(c => !/\b(Due to|Planned)\b/i.test(K.story(c, Date.UTC(2040, 0, 1)))),
);
check(
  'no fixed text names a plan',
  MISSIONS.every(m => !/\b(planned|due|will arrive|expected|next)\b/i.test(m.note)),
  MISSIONS.filter(m => /\b(planned|due|will arrive|expected|next)\b/i.test(m.note)).map(m => m.n),
);
done();
