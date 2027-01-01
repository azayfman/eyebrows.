// What can be done with the ways the route planner found: which of them are worth showing, and how a way is carried over to the
// app that leads one on the road.
import { km } from '../core/geo.js';

const apart = (a, b) => km(a[1], a[0], b[1], b[0]) * 1e3; // metres between two [lon, lat]
/** Only the ways that are worth a look, the fastest first: each passes fewer readers than every faster one. */
export function worthwhile(ways) {
  const out = [];
  for (const w of [...ways].sort((a, b) => a.s - b.s || a.counted.length - b.counted.length))
    if (!out.length || w.counted.length < out.at(-1).counted.length) out.push(w);
  return out;
}
const STEPS = [1.15, 1.3, 1.5, 1.75, 2.5]; // how many times as long as the fastest way
/** The ways to choose from: the quietest first, the fastest last, and between them at most three that each take a good deal less time. */
export function choices(ways) {
  const l = worthwhile(ways),
    [fast, quiet] = [l[0], l.at(-1)],
    mid = [];
  for (const k of STEPS) {
    const w = l.filter(x => x.s <= fast.s * k).at(-1);
    if (w !== fast && w !== quiet && !mid.includes(w)) mid.push(w);
  }
  // too many of them help nobody: those stay that take most readers away
  while (mid.length > 3) {
    const gain = mid.map((w, i) => (mid[i - 1] || fast).counted.length - w.counted.length);
    mid.splice(gain.indexOf(Math.min(...gain)), 1);
  }
  return [quiet, ...mid.reverse(), ...(fast === quiet ? [] : [fast])];
}
/**
 * A long way in parts, with several ways to drive each part: puts one of each together so that little time takes away many readers.
 * sets: for each part its ways. Gives the worthwhile sums as [{ s, n, use: [a way of each part] }], the fastest first.
 */
export function mixed(sets) {
  let sums = [{ s: 0, n: 0, use: [] }];
  for (const set of sets) {
    const all = [];
    for (const a of sums)
      for (const w of worthwhile(set)) all.push({ s: a.s + w.s, n: a.n + w.counted.length, use: [...a.use, w] });
    all.sort((a, b) => a.s - b.s || a.n - b.n);
    sums = all.filter((x, i) => all.slice(0, i).every(y => y.n > x.n));
  }
  return sums;
}

/* ---- to the app that leads one on the road ---- */
/* How far each point of a line is from its start, in metres. */
const runs = line => {
  const r = [0];
  for (let i = 1; i < line.length; i++) r.push(r[i - 1] + apart(line[i - 1], line[i]));
  return r;
};
/* The point of a line so many metres from its start. */
function pointAt(line, run, m) {
  const k = run.findIndex(x => x >= m),
    i = k < 0 ? line.length - 1 : Math.max(1, k),
    t = (m - run[i - 1]) / (run[i] - run[i - 1] || 1);
  return line[i - 1].map((x, k) => x + (line[i][k] - x) * Math.max(0, Math.min(1, t)));
}
/* Whether a place lies on a line, give or take so many metres. Asked many times, so the pieces of the line are sorted into squares. */
function beside(line, near) {
  const Q = 500, // squares in a degree
    grid = new Map();
  for (let i = 1; i < line.length; i++) {
    const [[x1, y1], [x2, y2]] = [line[i - 1], line[i]];
    for (let a = Math.floor(Math.min(x1, x2) * Q); a <= Math.floor(Math.max(x1, x2) * Q); a++)
      for (let b = Math.floor(Math.min(y1, y2) * Q); b <= Math.floor(Math.max(y1, y2) * Q); b++) {
        const k = a + ',' + b;
        (grid.get(k) || grid.set(k, []).get(k)).push(i);
      }
  }
  return ([x, y]) => {
    const kx = 111320 * Math.cos((y * Math.PI) / 180),
      e = near / kx,
      f = near / 111320;
    for (let a = Math.floor((x - e) * Q); a <= Math.floor((x + e) * Q); a++)
      for (let b = Math.floor((y - f) * Q); b <= Math.floor((y + f) * Q); b++)
        for (const i of grid.get(a + ',' + b) || []) {
          const [px, py] = [(line[i - 1][0] - x) * kx, (line[i - 1][1] - y) * 111320],
            [dx, dy] = [(line[i][0] - line[i - 1][0]) * kx, (line[i][1] - line[i - 1][1]) * 111320],
            t = Math.max(0, Math.min(1, -(px * dx + py * dy) / (dx * dx + dy * dy || 1)));
          if (Math.hypot(px + t * dx, py + t * dy) <= near) return true;
        }
    return false;
  };
}
/**
 * A few points on a way that lead another app along it. Such an app works out its own fastest way between them, so they stand in the
 * middle of the stretches where the two differ, the longest stretches first. most: how many it takes.
 */
export function guides(way, fast, most) {
  const run = runs(way.line),
    total = run.at(-1),
    step = Math.max(40, total / 1500),
    on = way === fast ? () => true : beside(fast.line, 15),
    gaps = [];
  let from = null;
  for (let m = 0; m <= total; m += step) {
    const off = !on(pointAt(way.line, run, m));
    if (off) from ??= m;
    if ((!off || m + step > total) && from !== null) {
      if (m - from > 150) gaps.push([from, m]);
      from = null;
    }
  }
  // a long stretch gets several points
  const l = gaps.map(g => ({ g, n: 1 }));
  l.sort((a, b) => b.g[1] - b.g[0] - (a.g[1] - a.g[0])).splice(most);
  const share = x => (x.g[1] - x.g[0]) / (x.n + 1);
  for (let left = most - l.length; left > 0 && l.length; left--) {
    const x = l.reduce((a, b) => (share(b) > share(a) ? b : a));
    if (share(x) < 1500) break;
    x.n++;
  }
  return l
    .flatMap(({ g: [a, b], n }) => Array.from({ length: n }, (_, i) => a + ((b - a) * (i + 1)) / (n + 1)))
    .sort((a, b) => a - b)
    .map(m => pointAt(way.line, run, m));
}
const at = p => `${p[1].toFixed(6)},${p[0].toFixed(6)}`;
/** A link that opens the way in Google Maps, led over the given points. */
export const googleLink = (a, b, over) =>
  'https://www.google.com/maps/dir/?' +
  new URLSearchParams({
    api: 1,
    origin: at(a),
    destination: at(b),
    travelmode: 'driving',
    ...(over.length && { waypoints: over.map(at).join('|') }),
  });
/** The same for Apple Maps. */
export const appleLink = (a, b, over) =>
  'https://maps.apple.com/directions?' +
  new URLSearchParams([['source', at(a)], ...over.map(p => ['waypoint', at(p)]), ['destination', at(b)], ['mode', 'driving']]);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); // prettier-ignore
/** The whole way as a GPX file, for apps and devices that follow a line exactly. names: [start, end]. */
export const gpx = (way, names) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Highbrow" xmlns="http://www.topografix.com/GPX/1/1">
${[way.line[0], way.line.at(-1)].map((p, i) => `<wpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}"><name>${esc(names[i])}</name></wpt>`).join('\n')}
<trk><name>${esc(names.join(' to '))}</name><trkseg>
${way.line.map(p => `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}"/>`).join('\n')}
</trkseg></trk>
</gpx>
`;

/* ---- turns ---- */
const SIDE = { left: 'left', right: 'right', 'slight left': 'slightly left', 'slight right': 'slightly right', 'sharp left': 'sharp left', 'sharp right': 'sharp right', straight: 'straight on', uturn: 'back' }; // prettier-ignore
const nth = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
/** The words for one turn of the second router, which sends none of its own. */
export function turnWords({ maneuver: { type, modifier, exit }, name, ref, destinations }) {
  const onto = name || ref ? ` onto ${name || ref}` : '',
    to = destinations ? ` toward ${destinations.split(':').at(-1).trim()}` : '',
    way = SIDE[modifier] || 'on';
  if (type === 'depart') return `Start${name || ref ? ` on ${name || ref}` : ''}`;
  if (type === 'arrive') return 'You have arrived';
  if (/^(roundabout|rotary)$/.test(type)) return `Enter the roundabout${exit ? ` and take the ${nth(exit)} exit` : ''}${onto}`;
  if (/^exit /.test(type)) return `Leave the roundabout${onto}`;
  if (type === 'merge') return `Merge${onto}${to}`;
  if (type === 'fork')
    return `Keep ${/left/.test(modifier) ? 'left' : /right/.test(modifier) ? 'right' : 'straight on'}${onto}${to}`;
  if (type === 'on ramp') return `Take the ramp${to || onto}`;
  if (type === 'off ramp') return `Take the exit${to || onto}`;
  if (modifier === 'uturn') return 'Turn around' + onto;
  if (/^(new name|notification|continue)$/.test(type) && /^(straight|undefined)$/.test(String(modifier)))
    return 'Continue' + onto;
  return `Turn ${way}${onto}${to}`;
}
/** The turns of a way made of several parts: nobody arrives or starts where two parts meet. */
export function turnsOf(parts) {
  const out = [];
  parts.forEach((l, i) =>
    l.forEach((t, k) => {
      // the road goes on, so the way to the next turn is only longer
      if (i && !k && out.length) out[out.length - 1] = { ...out.at(-1), m: out.at(-1).m + t.m };
      else if (i === parts.length - 1 || k < l.length - 1) out.push(t);
    }),
  );
  return out;
}
