// The route planner's sums: which ways are worth showing, and how a way is handed to an app that leads one on the road.
import { checks } from './lib.mjs';
import { appleLink, choices, googleLink, gpx, guides, mixed, turnsOf, turnWords } from '../js/map/ways.js';
const { check, done } = checks('map ways');
const w = (s, n) => ({ s, counted: Array(n).fill(0) }),
  said = l => l.map(x => `${x.s}:${x.counted.length}`).join(' ');

/* ---- which ways ---- */
check(
  'between the quietest and the fastest way stand those that save readers for less time',
  said(choices([w(100, 20), w(110, 12), w(125, 8), w(140, 5), w(170, 3), w(300, 0), w(120, 15)])) ===
    '300:0 140:5 125:8 110:12 100:20',
  said(choices([w(100, 20), w(110, 12), w(125, 8), w(140, 5), w(170, 3), w(300, 0), w(120, 15)])),
);
check('a slower way that passes as many readers is none to choose', said(choices([w(100, 2), w(120, 2), w(130, 4)])) === '100:2');
check('two ways are both shown', said(choices([w(100, 2), w(900, 0)])) === '900:0 100:2');
const sums = mixed([
  [w(10, 5), w(20, 0)],
  [w(10, 5), w(12, 4), w(30, 0)],
]);
check(
  'parts are put together so that little time takes away many readers',
  sums.map(x => `${x.s}:${x.n}`).join(' ') === '20:10 22:9 30:5 32:4 50:0' && sums[2].use.map(x => x.s).join() === '20,10',
  sums.map(x => [x.s, x.n, x.use.map(u => u.s)]),
);

/* ---- to another app ---- */
/* The fast way goes straight along latitude 30; the quiet one leaves it twice, far the second time. */
const line = l => ({ line: l }),
  fast = line([
    [0, 30],
    [0.5, 30],
  ]),
  quiet = line([
    [0, 30],
    [0.05, 30],
    [0.05, 30.01],
    [0.07, 30.01],
    [0.07, 30],
    [0.2, 30],
    [0.2, 30.1],
    [0.4, 30.1],
    [0.4, 30],
    [0.5, 30],
  ]),
  over = guides(quiet, fast, 9);
check('points lead over the quiet way', over.length > 2 && over.length <= 9, over);
check(
  'they all lie where the two ways differ',
  over.every(p => p[1] > 30.0002),
  over,
);
check(
  'they stand in the order of the drive',
  over.every((p, i) => !i || p[0] >= over[i - 1][0]),
  over,
);
check('both detours have one', over.some(p => p[0] < 0.1) && over.some(p => p[0] > 0.15), over);
check(
  'when few are allowed, the longest detour has them',
  guides(quiet, fast, 1).length === 1 && guides(quiet, fast, 1)[0][0] > 0.15,
  guides(quiet, fast, 1),
);
check('the fastest way needs few points to hold it', guides(fast, fast, 3).length <= 3);
check(
  'a road beside the fastest way within 15 metres is the same road',
  !guides(line([[0, 30.00005], [0.5, 30.00005]]), fast, 9).length, // prettier-ignore
);
const g = new URL(googleLink([-97.5, 30.25], [-97.75, 30.5], [[-97.6, 30.3], [-97.7, 30.4]])); // prettier-ignore
check(
  'the link to Google Maps has latitude first, and the points between',
  g.searchParams.get('origin') === '30.250000,-97.500000' &&
    g.searchParams.get('destination') === '30.500000,-97.750000' &&
    g.searchParams.get('waypoints') === '30.300000,-97.600000|30.400000,-97.700000' &&
    g.searchParams.get('travelmode') === 'driving',
  g.href,
);
check('without points it has none', !googleLink([1, 2], [3, 4], []).includes('waypoints'));
const a = new URL(appleLink([-97.5, 30.25], [-97.75, 30.5], [[-97.6, 30.3], [-97.7, 30.4]])); // prettier-ignore
check(
  'and so does the one to Apple Maps',
  a.searchParams.get('source') === '30.250000,-97.500000' &&
    a.searchParams.getAll('waypoint').join(' ') === '30.300000,-97.600000 30.400000,-97.700000' &&
    a.searchParams.get('destination') === '30.500000,-97.750000',
  a.href,
);
const file = gpx(quiet, ['Here & there', '<B>']);
check(
  'the file holds the whole line and the names of both ends',
  (file.match(/<trkpt /g) || []).length === quiet.line.length && /Here &amp; there/.test(file) && /&lt;B&gt;/.test(file),
  file,
);

/* ---- turns ---- */
const say = (type, modifier, more = {}) =>
  turnWords({ maneuver: { type, modifier, exit: more.exit }, name: more.name || '', ref: more.ref, destinations: more.to });
check('a turn', say('turn', 'left', { name: 'Main Street' }) === 'Turn left onto Main Street', say('turn', 'left', { name: 'Main Street' })); // prettier-ignore
check('a roundabout', say('roundabout', 'right', { exit: 2, name: 'B 5' }) === 'Enter the roundabout and take the 2nd exit onto B 5', say('roundabout', 'right', { exit: 2, name: 'B 5' })); // prettier-ignore
check('a ramp', say('on ramp', 'slight right', { to: 'I 35 South: Austin' }) === 'Take the ramp toward Austin', say('on ramp', 'slight right', { to: 'I 35 South: Austin' })); // prettier-ignore
check('a road that only changes its name', say('new name', 'straight', { name: 'A 1' }) === 'Continue onto A 1', say('new name', 'straight', { name: 'A 1' })); // prettier-ignore
const turns = turnsOf([
  [{ t: 'Start', m: 100 }, { t: 'Left', m: 200 }, { t: 'You have arrived', m: 0 }],
  [{ t: 'Start', m: 50 }, { t: 'Right', m: 30 }, { t: 'You have arrived', m: 0 }],
]); // prettier-ignore
check(
  'nobody arrives or starts where two parts of a way meet',
  turns.map(t => `${t.t} ${t.m}`).join(', ') === 'Start 100, Left 250, Right 30, You have arrived 0',
  turns,
);
done();
