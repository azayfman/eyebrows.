// The route planner: ways to drive that pass fewer license plate readers.
//
// Every way is worked out by the same router (Valhalla), so their times can be compared. The router can be told to stay off certain
// spots, 50 at a time. So: take the fastest way, forbid the spots where it passes a reader, ask again, forbid the readers on that one too,
// and so on. A long drive passes more readers than fit in one question, so it is cut into parts that are each asked about on their own.
import { h, set, btn, table, plural, num, link, ago, download } from '../core/dom.js';
import { onePlace, notAName, compass, km, nearestCity } from '../core/geo.js';
import { get, snap } from '../core/net.js';
import { myPosition } from '../core/position.js';
import { dist as far } from '../core/units.js';
import { reader } from './layers.js';
import { drawer } from './draw.js';
import { appleLink, choices, googleLink, gpx, guides, mixed, turnsOf, turnWords } from './ways.js';

const NEAR = 45, // a reader within this many metres of the road can belong to it
  SEES = 65, // how far a plate reader reads
  HALF = 40, // half its angle of view, with room for directions noted by eye
  M = 111320; // metres in a degree of latitude

/** Google's "polyline" coding with six decimals. Gives [lon, lat] points. */
export function decode6(s) {
  const o = [];
  let i = 0,
    a = 0,
    b = 0;
  while (i < s.length)
    for (const k of [0, 1]) {
      let r = 0,
        sh = 0,
        c;
      do {
        c = s.charCodeAt(i++) - 63;
        r |= (c & 31) << sh;
        sh += 5;
      } while (c >= 32);
      const d = r & 1 ? ~(r >> 1) : r >> 1;
      if (k) {
        b += d;
        o.push([b / 1e6, a / 1e6]);
      } else a += d;
    }
  return o;
}
/* Readers sorted into small squares, so that a road only has to be compared with those beside it. Made once for each list. */
const Q = 200, // squares in a degree
  made = new WeakMap();
function squares(rows) {
  let m = made.get(rows);
  if (m) return m;
  made.set(rows, (m = new Map()));
  for (const r of rows) {
    const k = Math.floor(r[0] * Q) + ',' + Math.floor(r[1] * Q);
    (m.get(k) || m.set(k, []).get(k)).push(r);
  }
  return m;
}
const facing = r => (Array.isArray(r[5]) && r[5].length ? r[5] : [r[2]]).filter(a => a >= 0),
  apart = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
/**
 * The readers beside a line of [lon, lat] points, all along it. counted: those that look at the road, or whose direction nobody noted.
 * away: those that stand close but look elsewhere, for example down a side street. Each is { r, at: nearest point of the line, m: metres from the start }.
 */
export function passed(line, rows) {
  const grid = squares(rows),
    found = new Map();
  let run = 0;
  for (let i = 1; i < line.length; i++) {
    const [x1, y1] = line[i - 1],
      [x2, y2] = line[i],
      cx = Math.cos((y1 * Math.PI) / 180) * M,
      dx = (x2 - x1) * cx,
      dy = (y2 - y1) * M,
      len = Math.hypot(dx, dy);
    for (let a = Math.floor(Math.min(y1, y2) * Q) - 1; a <= Math.floor(Math.max(y1, y2) * Q) + 1; a++)
      for (let b = Math.floor(Math.min(x1, x2) * Q) - 1; b <= Math.floor(Math.max(x1, x2) * Q) + 1; b++)
        for (const r of grid.get(a + ',' + b) || []) {
          // metres east and north of the start of this piece of road
          const px = (r[1] - x1) * cx,
            py = (r[0] - y1) * M,
            t = Math.max(0, Math.min(1, (px * dx + py * dy) / (len * len || 1))),
            off = Math.hypot(px - t * dx, py - t * dy);
          if (off > SEES) continue;
          const f = found.get(r) || found.set(r, { r, off: Infinity, sees: !facing(r).length }).get(r);
          if (off < f.off) Object.assign(f, { off, at: [x1 + t * (x2 - x1), y1 + t * (y2 - y1)], m: run + t * len });
          if (f.sees) continue;
          // does any bit of this piece of road lie in front of it?
          const steps = Math.max(1, Math.ceil(len / 6));
          for (let k = 0; k <= steps && !f.sees; k++) {
            const ex = (dx * k) / steps - px,
              ey = (dy * k) / steps - py,
              d = Math.hypot(ex, ey);
            if (d > 4 && d <= SEES) f.sees = facing(r).some(g => apart((Math.atan2(ex, ey) * 180) / Math.PI, g) <= HALF);
          }
        }
    run += len;
  }
  const all = [...found.values()].filter(f => f.off <= NEAR).sort((a, b) => a.m - b.m);
  return { counted: all.filter(f => f.sees), away: all.filter(f => !f.sees) };
}

/* ---- asking for ways ---- */
const pause = (ms, signal) =>
  new Promise((ok, no) => {
    const t = setTimeout(ok, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), no(new DOMException('stopped', 'AbortError'))), { once: true });
  });
let lastAsk = 0;
/** Ways from a to b ([lon, lat]) that keep off the given spots. An empty list means that there is no way. */
async function valhalla(a, b, avoid, more, signal) {
  await pause(Math.max(0, lastAsk + 1100 - Date.now()), signal); // a free service: one question a second
  lastAsk = Date.now();
  const q = {
    locations: [a, b].map(p => ({ lon: p[0], lat: p[1] })),
    costing: 'auto',
    directions_type: 'instructions',
    ...(more && { alternates: more }),
    ...(avoid.length && { exclude_locations: avoid.map(p => ({ lon: +p[0].toFixed(6), lat: +p[1].toFixed(6) })) }),
  };
  try {
    const j = await get('https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify(q)), {
      src: 'Valhalla (routing)',
      ttl: 6e5,
      timeout: 40000,
      signal,
    });
    return [j.trip, ...(j.alternates || []).map(x => x.trip)].map(t => {
      const line = t.legs.flatMap(l => decode6(l.shape));
      return {
        line,
        s: t.summary.time,
        m: t.summary.length * 1e3,
        turns: (t.legs[0].maneuvers || []).map(x => ({
          t: x.instruction.replace(/\.$/, ''),
          m: x.length * 1e3,
          at: line[x.begin_shape_index] || line.at(-1),
        })),
      };
    });
  } catch (e) {
    if (e.status === 400) return []; // it answered: no road leads there
    throw e;
  }
}
/** Ready-made ways from a second router, for when the first does not answer. It cannot keep off readers. */
const osrm = (a, b, signal) =>
  get(
    `https://router.project-osrm.org/route/v1/driving/${a.join()};${b.join()}?alternatives=3&overview=full&geometries=geojson&steps=true`,
    { src: 'OSRM (routing)', ttl: 6e5, signal },
  ).then(
    j =>
      (j.routes || []).map(r => ({
        line: r.geometry.coordinates,
        s: r.duration,
        m: r.distance,
        turns: (r.legs?.[0]?.steps || []).map(x => ({ t: turnWords(x), m: x.distance, at: x.maneuver.location })),
      })),
    e => {
      if (e.status === 400) return [];
      throw e;
    },
  );
const dist = (a, b) => km(a[1], a[0], b[1], b[0]) * 1e3,
  fewer = (a, b) => b.counted.length - a.counted.length || b.s - a.s,
  quietestOf = l => l.reduce((a, b) => (fewer(b, a) > 0 ? b : a)),
  fastestOf = l => l.reduce((a, b) => (b.s < a.s ? b : a));
/* Tries again and again to get around the readers met so far. Gives every way it found; `full` when no more spots could be named. */
async function around(a, b, first, look, rounds, state, signal) {
  const all = [first],
    spots = new Map(),
    meet = w => {
      const n = spots.size;
      for (const c of w.counted)
        // nothing can be done about a reader at the very start or end
        if (spots.size < 50 && dist(c.at, a) > 90 && dist(c.at, b) > 90) spots.set(c.at.map(x => x.toFixed(4)).join(), c.at);
      return spots.size > n;
    };
  let go = meet(first);
  for (let i = 0; go && i < rounds; i++) {
    state.say(quietestOf(all).counted.length);
    const [w] = await valhalla(a, b, [...spots.values()], 0, signal);
    if (!w) break; // with these spots closed there is no way left
    all.push(look(w));
    if (!all.at(-1).counted.length) break;
    go = meet(all.at(-1));
  }
  return Object.assign(all, { full: spots.size >= 50 });
}
const join = l => ({
  line: l.flatMap(w => w.line),
  s: l.reduce((n, w) => n + w.s, 0),
  m: l.reduce((n, w) => n + w.m, 0),
  turns: turnsOf(l.map(w => w.turns || [])),
});
/**
 * Finds the fastest and the quietest way, and ways between the two. a, b: [lon, lat]. tell(text) hears about the progress.
 * Gives { fast, quiet, pick, tried, limited, early }: pick are the ways to choose from, see choices(); limited is a sentence when not
 * everything could be asked, early is true after a stop.
 */
export async function quietest(a, b, rows, { tell = () => {}, signal } = {}) {
  const look = w => ({ ...w, ...passed(w.line, rows) });
  let ways,
    limited = '';
  tell('Finding the fastest way…');
  try {
    ways = (await valhalla(a, b, [], 2, signal)).map(look);
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    ways = (await osrm(a, b, signal)).map(look);
    limited =
      'The router that can steer around readers did not answer, so only ready-made ways were compared. There may be a quieter one: try again later.';
  }
  if (!ways.length)
    throw new Error(
      'No way to drive between these two places was found. They may not be joined by road, or lie more than about ' +
        far(1500) +
        ' apart.',
    );
  const fast = fastestOf(ways),
    done = early => {
      const pick = choices(ways);
      return { fast, quiet: pick[0], pick, tried: ways.length, limited, early };
    };
  if (limited || !quietestOf(ways).counted.length) return done(false);
  /* Cuts a way into parts at spots clear of readers and looks for quieter ways on each part, then puts them together: a way round on
     one part and the fast road on the next is what lies between the two extremes. */
  const inParts = async (way, parts, rounds) => {
    const cuts = [a];
    let run = 0;
    for (let j = 1; j < way.line.length && cuts.length < parts; j++) {
      run += dist(way.line[j - 1], way.line[j]);
      if (run < (way.m * cuts.length) / parts || dist(way.line[j], b) < 1500) continue;
      if (!way.counted.some(x => dist(x.at, way.line[j]) < 250)) cuts.push(way.line[j]);
    }
    cuts.push(b);
    const sets = [];
    for (let i = 1; i < cuts.length; i++) {
      const where = `Part ${i} of ${cuts.length - 1} of the way`;
      tell(where + '…');
      const [w] = await valhalla(cuts[i - 1], cuts[i], [], 0, signal);
      if (!w) return;
      const say = left => tell(`${where}. Best so far: ${plural(left, 'reader')}…`);
      sets.push(await around(cuts[i - 1], cuts[i], look(w), look, rounds, { say }, signal));
    }
    const sums = mixed(sets).map(x => ({ ...x, counted: { length: x.n } }));
    ways.push(...choices(sums).map(x => look(join(x.use))));
  };
  try {
    const n = fast.counted.length;
    let full = n > 40;
    if (!full) {
      const say = left => tell(`Looking for a way around. Best so far: ${plural(left, 'reader')}…`),
        found = await around(a, b, fast, look, 6, { say }, signal);
      ways.push(...found.slice(1));
      full = found.full;
    }
    // more readers than can be named in one question: a long drive, or a town full of them
    if (full && quietestOf(ways).counted.length > 2 && dist(a, b) > 5000) {
      const base = quietestOf(ways);
      await inParts(base, Math.min(8, Math.max(2, Math.ceil(Math.max(base.counted.length / 25, Math.min(4, base.m / 1e4))))), 5);
      if (quietestOf(ways).counted.length)
        limited =
          'There are more readers here than could all be steered around. Planning the drive in shorter parts may find a quieter way.';
    }
    // the quietest way takes much longer: then ways round only some of the readers are worth a look too
    const quiet = quietestOf(ways);
    if (quiet.s > fast.s * 1.2 && n > 2 && dist(a, b) > 15000 && choices(ways).length < 4) {
      tell('Looking for something in between…');
      await inParts(fast, Math.min(4, Math.max(2, Math.round(fast.m / 6e4))), 2);
    }
  } catch (e) {
    if (e.name === 'AbortError') return done(true);
    limited = `The router stopped answering (${e.message}), so this is the best way found up to then.`;
  }
  return done(false);
}

/* ---- on screen ---- */
let draft = { a: '', b: '' }; // what stands in the two fields, and as aAt and bAt the places that were chosen for it
const MINE = 'My position';
/* Times as they stand on the screen, in whole minutes, so that the difference of two of them is the one a reader would work out. */
const mins = s => Math.round(s / 60),
  span = m => (m < 90 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
/** What the lines and dots of a route mean. */
export const WAYS = [
  ['#57e0a5', 'The chosen way'],
  ['#e9e4f2', 'The fastest way'],
  ['#ff6b57', 'Plate reader on it'],
];
const IDS = ['route-fast', 'route-edge', 'route-quiet', 'route-hits', 'route-ends'];
/** The tab "Quiet route". ctx: what map.js gives every board. */
export function routePlanner(ctx) {
  const field = (label, k) =>
      h('input', {
        value: draft[k],
        placeholder: 'Address, place or coordinates',
        'aria-label': label,
        oninput: e => {
          draft[k] = e.target.value;
          delete draft[k + 'At']; // a place picked from the list belongs to the old text
          if (!stop) mark();
        },
      }),
    A = field('From', 'a'),
    B = field('To', 'b'),
    /* One end with the two ways to fill it in without typing. */
    end = (title, k, box) => {
      const mine = btn(
          MINE,
          async () => {
            const x = await myPosition({ button: mine, type: () => (box.focus(), box.select()) });
            if (x && !ctx.signal.aborted) put(k, { ...x, name: MINE, own: true });
          },
          'sm',
          { 'aria-label': `${MINE}: ${k.toUpperCase()}` },
        ),
        pick = btn(
          'Pick on the map',
          async () => {
            const at = await ctx.ask(title);
            if (at === false || ctx.signal.aborted) return;
            pick.focus({ preventScroll: true });
            if (!at) return;
            put(k, { ...at, name: `${at.lat.toFixed(5)}, ${at.lon.toFixed(5)}` });
            const city = await nearestCity(at.lat, at.lon).catch(() => null),
              there = draft[k + 'At'];
            if (city?.d < 60 && there?.lat === at.lat && there.lon === at.lon) there.sub = `near ${city.name}`;
          },
          'sm',
          { 'aria-label': `Pick on the map: ${k.toUpperCase()}` },
        );
      return h('div', h('label', h('span', title), box), h('div', { class: 'row' }, mine, pick));
    },
    out = h('div', { 'aria-live': 'polite' }),
    used = h('div'),
    go = btn('Find the quietest way', null, 'hot', { type: 'submit' }),
    halt = btn('Stop', () => stop?.abort(), '', { hidden: true }),
    swap = btn('Swap A and B', () => {
      draft = { a: draft.b, b: draft.a, aAt: draft.bAt, bAt: draft.aAt };
      [A.value, B.value] = [draft.a, draft.b];
      // the answer on the screen was for the other direction, where the times and the readers are not the same
      if (stop) run();
      else mark();
    }),
    { map } = ctx,
    D = drawer(map);
  let stop, // the search that runs or ran last; nothing when there is none and no answer either
    again = null, // writes the answer anew
    able = false; // things can be drawn
  /* A place that was chosen and not typed. */
  const put = (k, p) => {
    draft[k] = p.name;
    draft[k + 'At'] = p;
    (k === 'a' ? A : B).value = p.name;
    if (stop) clear(); // what stood there was between other places
    mark();
  };
  /* A and B on the map, as soon as it is known where they are. */
  const mark = (l = [draft.aAt, draft.bAt]) => {
    if (!able || ctx.signal.aborted) return;
    const ends = l.map((p, i) => p && D.point([p.lon, p.lat], { t: 'AB'[i] })).filter(Boolean);
    D.single(IDS[4], ends, {
      type: 'symbol',
      layout: { 'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': 20, 'text-allow-overlap': true },
      paint: { 'text-color': '#fff', 'text-halo-color': '#0b0910', 'text-halo-width': 3 },
    });
  };
  ctx.S.ready.then(() => {
    able = true;
    mark();
  });
  const wipe = () => IDS.forEach(i => map.getSource(i) && D.drop(i)),
    clear = () => {
      stop?.abort();
      stop = again = null;
      wipe();
      set(out);
      set(used);
      go.disabled = false;
      halt.hidden = true;
    };
  ctx.signal.addEventListener('abort', () => (stop?.abort(), wipe()), { once: true });
  addEventListener('hb:units', () => again?.(), { signal: ctx.signal });
  const lineOf = w => [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: w.line } }];
  function draw(fast, way, ends) {
    wipe();
    const layout = { 'line-cap': 'round', 'line-join': 'round' };
    if (fast !== way)
      D.single(IDS[0], lineOf(fast), {
        type: 'line',
        layout: { 'line-join': 'round' },
        paint: { 'line-color': '#e9e4f2', 'line-width': 3.5, 'line-dasharray': [1.6, 1.4] },
      });
    D.single(IDS[1], lineOf(way), { type: 'line', layout, paint: { 'line-color': '#06281b', 'line-width': 9 } });
    D.single(IDS[2], lineOf(way), { type: 'line', layout, paint: { 'line-color': '#57e0a5', 'line-width': 5.5 } });
    D.single(
      IDS[3],
      way.counted.map(c => D.point([c.r[1], c.r[0]], {})),
      {
        type: 'circle',
        paint: { 'circle-radius': 7, 'circle-color': '#ff6b57', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
      },
    );
    mark(ends);
  }
  /* All ways to choose from in one view, between the panels. */
  const fit = ways =>
    ctx.S.fit(
      ways
        .flatMap(w => w.line)
        .reduce(
          (q, c) => [Math.min(q[0], c[0]), Math.min(q[1], c[1]), Math.max(q[2], c[0]), Math.max(q[3], c[1])],
          [180, 90, -180, -90],
        ),
    );
  /* Which place was taken for each text, and the others it could have been. */
  function places(p, q) {
    const say = (letter, k, x) =>
      h(
        'p',
        { class: 'note' },
        h('b', `${letter}: ${x.name}`),
        x.sub && `, ${x.sub}`,
        x.unsure && [
          '. Not sure this is the one you mean. Or: ',
          x.others.map((o, i) => [
            i ? ' ' : '',
            btn(
              [o.name, o.sub].filter(Boolean).join(', '),
              () => {
                draft[k + 'At'] = { ...o, unsure: false };
                run();
              },
              'sm',
              { title: 'Use this place and look again' },
            ),
          ]),
        ],
      );
    set(used, say('A', 'a', p), say('B', 'b', q));
  }
  async function find(k, letter) {
    const text = draft[k].trim();
    if (!draft[k + 'At'] && text.toLowerCase() === MINE.toLowerCase()) {
      const x = await myPosition();
      if (!x) throw new Error(`Type a place for ${letter}, or pick it on the map.`);
      draft[k + 'At'] = { ...x, name: MINE, own: true };
    }
    const p = draft[k + 'At'] || (await onePlace(text));
    if (!p)
      throw new Error(
        notAName(text)
          ? `${letter}: ${notAName(text)}`
          : `Nothing was found for ${letter}, “${text}”. Add the city or the country, or paste coordinates.`,
      );
    return p;
  }
  async function run() {
    if (!draft.a.trim() || !draft.b.trim()) return set(out, h('p', { class: 'err' }, 'Fill in both places.'));
    stop?.abort();
    const me = (stop = new AbortController()),
      { signal } = me,
      text = h('span', 'Looking up the two places…');
    go.disabled = true;
    halt.hidden = false;
    again = null;
    set(used);
    set(out, h('p', { class: 'note' }, h('span', { class: 'spin' }), ' ', text));
    try {
      const [p, q] = await Promise.all([find('a', 'A'), find('b', 'B')]);
      if (signal.aborted) throw new DOMException('stopped', 'AbortError');
      places(p, q);
      const a = [p.lon, p.lat],
        b = [q.lon, q.lat];
      if (dist(a, b) < 50) throw new Error('Both texts lead to the same place.');
      text.textContent = 'Loading the list of readers…';
      const s = await snap('alpr').catch(() => {
        throw new Error('The list of plate readers did not load, so ways cannot be compared. Try again.');
      });
      const x = await quietest(a, b, s.data.rows, { tell: t => (text.textContent = t), signal });
      if (stop !== me || ctx.signal.aborted) return;
      const shown = h('div'),
        // the two ends by the names the reader knows them by
        ends = [p, q].map(o => o.name),
        show = w => {
          draw(x.fast, w, [p, q]);
          again = () => set(shown, result(x, s, w, show, ends));
          again();
        };
      show(x.quiet);
      set(out, shown);
      // the answer may be longer than the board, so its top goes to the top of it
      out.scrollIntoView({ block: 'start' });
      requestAnimationFrame(() => fit(x.pick));
    } catch (e) {
      if (stop !== me || ctx.signal.aborted) return;
      set(out, h('p', { class: 'err' }, e.name === 'AbortError' ? 'Stopped before a way was found.' : e.message));
    } finally {
      if (stop === me) {
        go.disabled = false;
        halt.hidden = true;
      }
    }
  }
  /* The way as another app drives it, and as a list of turns. */
  function takeAlong({ fast }, w, ends) {
    // Google takes nine points between start and end, in the browser of a phone three
    const over = guides(w, fast, matchMedia('(pointer: coarse)').matches ? 3 : 9),
      [a, b] = [w.line[0], w.line.at(-1)],
      name = ends.map(t => t.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 30)).join('-to-');
    return [
      h(
        'div',
        { class: 'row', role: 'group', 'aria-label': 'Take this way along' },
        link('Open in Google Maps', googleLink(a, b, over), { class: 'btn sm' }),
        link('Open in Apple Maps', appleLink(a, b, over), { class: 'btn sm' }),
        btn('Save as GPX file', () => download(`${name}.gpx`, gpx(w, ends), 'application/gpx+xml'), 'sm', {
          title: 'The whole way as a line, for navigation apps and devices that open such files',
        }),
      ),
      h(
        'p',
        { class: 'fine' },
        over.length
          ? `Google and Apple are led over ${plural(over.length, 'point')} of this way and work out the rest themselves, so compare with the green line before you drive. The GPX file holds all of it.`
          : 'Google and Apple work out the way themselves and may choose another one. The GPX file holds this one.',
      ),
      w.turns?.length > 1 &&
        h(
          'details',
          { class: 'grp' },
          h('summary', 'Turn by turn', h('span', { class: 'cnt' }, num(w.turns.length))),
          h(
            'ol',
            { class: 'turns' },
            w.turns.map(t =>
              h(
                'li',
                h(
                  'button',
                  { type: 'button', class: 'item', title: 'Show this turn on the map', onclick: () => ctx.go(t.at, 16.5) },
                  h('span', { class: 't' }, t.t),
                  t.m >= 10 && h('span', { class: 's' }, `then ${far(t.m / 1e3, t.m < 1e4 ? 1 : 0)}`),
                ),
              ),
            ),
          ),
        ),
    ];
  }
  /* w: the way that is chosen and drawn. show(way): chooses another one. */
  function result(x, s, w, show, ends) {
    const { fast, quiet, pick, tried, limited, early } = x,
      n = w.counted.length,
      blank = w.counted.filter(c => !facing(c.r).length).length,
      more = mins(w.s) - mins(fast.s),
      tile = o => {
        const name = o === quiet ? 'Quietest way' : o === fast ? 'Fastest way' : 'In between';
        return h(
          'button',
          {
            type: 'button',
            class: 'tile',
            'aria-pressed': String(o === w),
            onclick: e => {
              const i = pick.indexOf(o),
                box = e.currentTarget.closest('.ways').parentNode;
              show(o);
              box.querySelectorAll('.ways .tile')[i]?.focus({ preventScroll: true });
            },
          },
          h('b', plural(o.counted.length, 'reader')),
          h('span', `${name}: ${span(mins(o.s))}, ${far(o.m / 1e3, 1)}`),
        );
      };
    return [
      h('div', { class: 'tiles ways', role: 'group', 'aria-label': 'Ways to choose from' }, pick.map(tile)),
      h(
        'p',
        { class: 'note', style: { margin: '8px 0' } },
        w !== fast
          ? `${plural(fast.counted.length - n, 'reader')} fewer than on the fastest way, for ${more > 0 ? `${span(more)} more` : 'no more time'}. `
          : quiet !== fast
            ? 'This is the fastest way. '
            : n
              ? `No way with fewer known readers was found. ${plural(tried, 'way')} compared. `
              : 'The fastest way already passes no known reader. ',
        pick.length > 1 && `The chosen way is green on the map${w !== fast ? ', the fastest one dashed white' : ''}.`,
        blank > 0 && ` For ${num(blank)} of those left nobody noted which way they face, so they are counted to be safe.`,
        w.away.length > 0 && ` ${plural(w.away.length, 'more reader')} close by, facing another road, so not counted.`,
      ),
      early && h('p', { class: 'err' }, 'You stopped the search, so there may be a quieter way.'),
      limited && h('p', { class: 'err' }, limited),
      takeAlong(x, w, ends),
      n > 0 &&
        table(
          [
            { t: 'Still on the way', f: c => reader(s.data, c.r).sub },
            { t: 'Run by', f: c => reader(s.data, c.r).run || 'Not recorded' },
            { t: 'Faces', f: c => facing(c.r).map(compass).join(', ') || 'Not recorded' },
            { t: 'After', n: 1, f: c => far(c.m / 1e3, 1), sort: c => c.m },
          ],
          w.counted,
          {
            max: 60,
            label: 'Readers still on the way',
            onpick: c => {
              const at = [c.r[1], c.r[0]];
              ctx.S.select(reader(s.data, c.r), at);
              ctx.go(at, 16);
            },
          },
        ),
      h('p', { class: 'fine' }, `Readers from OpenStreetMap, copied ${ago(s.updated)}. Times are without traffic.`),
    ];
  }
  const plan = h(
    'div',
    { class: 'plan' },
    h(
      'div',
      { class: 'col ask' },
      h(
        'form',
        {
          class: 'col routeform',
          onsubmit: e => {
            e.preventDefault();
            run();
          },
        },
        h('div', { class: 'ends' }, end('From (A)', 'a', A), end('To (B)', 'b', B)),
        h('div', { class: 'row' }, go, halt, swap, btn('Clear', clear, 'ghost', { title: 'Take the ways off the map' })),
      ),
      used,
    ),
    out,
    h(
      'p',
      { class: 'fine about' },
      'Compares ways to drive and picks the one that passes the fewest plate readers that volunteers have entered in OpenStreetMap (',
      link('DeFlock', 'https://deflock.me/'),
      ' shows the same ones). Readers nobody has mapped, police cars and moved cameras are not on it, so this lowers the count and does not promise zero. The two places are sent to public map services to work out the way.',
    ),
  );
  return h('div', { class: 'planner' }, plan); // as wide as its board, which decides how it is laid out
}
