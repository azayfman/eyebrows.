// The route planner: ways to drive that pass fewer license plate readers.
//
// Every way is worked out by the same router (Valhalla), so their times can be compared. The router can be told to stay off certain
// spots, 50 at a time. So: take the fastest way, forbid the spots where it passes a reader, ask again, forbid the readers on that one too,
// and so on. A long drive passes more readers than fit in one question, so it is cut into parts that are each asked about on their own.
import { h, set, btn, table, plural, num, compact, link, ago } from '../core/dom.js';
import { tiles } from '../core/charts.js';
import { onePlace, notAName, compass, km } from '../core/geo.js';
import { get, snap } from '../core/net.js';
import { dist as far } from '../core/units.js';
import { reader } from './layers.js';
import { drawer } from './draw.js';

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
    directions_type: 'none',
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
    return [j.trip, ...(j.alternates || []).map(x => x.trip)].map(t => ({
      line: t.legs.flatMap(l => decode6(l.shape)),
      s: t.summary.time,
      m: t.summary.length * 1e3,
    }));
  } catch (e) {
    if (e.status === 400) return []; // it answered: no road leads there
    throw e;
  }
}
/** Ready-made ways from a second router, for when the first does not answer. It cannot keep off readers. */
const osrm = (a, b, signal) =>
  get(
    `https://router.project-osrm.org/route/v1/driving/${a.join()};${b.join()}?alternatives=3&overview=full&geometries=geojson`,
    { src: 'OSRM (routing)', ttl: 6e5, signal },
  ).then(
    j => (j.routes || []).map(r => ({ line: r.geometry.coordinates, s: r.duration, m: r.distance })),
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
const join = l => ({ line: l.flatMap(w => w.line), s: l.reduce((n, w) => n + w.s, 0), m: l.reduce((n, w) => n + w.m, 0) });
/**
 * Finds the fastest and the quietest way. a, b: [lon, lat]. tell(text) hears about the progress.
 * Gives { fast, quiet, tried, limited, early }: limited is a sentence when not everything could be asked, early is true after a stop.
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
    done = early => ({ fast, quiet: quietestOf(ways), tried: ways.length, limited, early });
  if (limited || !quietestOf(ways).counted.length) return done(false);
  /* Cuts a way into parts at spots clear of readers and looks for a quieter way on each part. */
  const inParts = async (way, parts) => {
    const cuts = [a];
    let run = 0;
    for (let j = 1; j < way.line.length && cuts.length < parts; j++) {
      run += dist(way.line[j - 1], way.line[j]);
      if (run < (way.m * cuts.length) / parts || dist(way.line[j], b) < 1500) continue;
      if (!way.counted.some(x => dist(x.at, way.line[j]) < 250)) cuts.push(way.line[j]);
    }
    cuts.push(b);
    const best = [];
    for (let i = 1; i < cuts.length; i++) {
      const where = `Part ${i} of ${cuts.length - 1} of the way`;
      tell(where + '…');
      const [w] = await valhalla(cuts[i - 1], cuts[i], [], 0, signal);
      if (!w) return;
      const say = left => tell(`${where}. Best so far: ${plural(left, 'reader')}…`);
      best.push(quietestOf(await around(cuts[i - 1], cuts[i], look(w), look, 5, { say }, signal)));
    }
    ways.push(look(join(best)));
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
      await inParts(base, Math.min(8, Math.max(2, Math.ceil(Math.max(base.counted.length / 25, Math.min(4, base.m / 1e4))))));
      if (quietestOf(ways).counted.length)
        limited =
          'There are more readers here than could all be steered around. Planning the drive in shorter parts may find a quieter way.';
    }
  } catch (e) {
    if (e.name === 'AbortError') return done(true);
    limited = `The router stopped answering (${e.message}), so this is the best way found up to then.`;
  }
  return done(false);
}

/* ---- on screen ---- */
let draft = { a: '', b: '' };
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
        },
      }),
    A = field('From', 'a'),
    B = field('To', 'b'),
    out = h('div', { 'aria-live': 'polite' }),
    used = h('div'),
    go = btn('Find the quietest way', null, 'hot', { type: 'submit' }),
    halt = btn('Stop', () => stop?.abort(), '', { hidden: true }),
    { map } = ctx,
    D = drawer(map);
  let stop;
  const wipe = () => IDS.forEach(i => map.getSource(i) && D.drop(i));
  ctx.signal.addEventListener('abort', () => (stop?.abort(), wipe()), { once: true });
  const lineOf = w => [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: w.line } }];
  function draw(fast, quiet, a, b) {
    wipe();
    const layout = { 'line-cap': 'round', 'line-join': 'round' };
    if (fast !== quiet)
      D.single(IDS[0], lineOf(fast), {
        type: 'line',
        layout: { 'line-join': 'round' },
        paint: { 'line-color': '#e9e4f2', 'line-width': 3.5, 'line-dasharray': [1.6, 1.4] },
      });
    D.single(IDS[1], lineOf(quiet), { type: 'line', layout, paint: { 'line-color': '#06281b', 'line-width': 9 } });
    D.single(IDS[2], lineOf(quiet), { type: 'line', layout, paint: { 'line-color': '#57e0a5', 'line-width': 5.5 } });
    D.single(
      IDS[3],
      quiet.counted.map(c => D.point([c.r[1], c.r[0]], {})),
      {
        type: 'circle',
        paint: { 'circle-radius': 7, 'circle-color': '#ff6b57', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
      },
    );
    D.single(IDS[4], [D.point(a, { t: 'A' }), D.point(b, { t: 'B' })], {
      type: 'symbol',
      layout: { 'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': 20, 'text-allow-overlap': true },
      paint: { 'text-color': '#fff', 'text-halo-color': '#0b0910', 'text-halo-width': 3 },
    });
    const box = [...quiet.line, ...fast.line].reduce(
      (q, c) => [Math.min(q[0], c[0]), Math.min(q[1], c[1]), Math.max(q[2], c[0]), Math.max(q[3], c[1])],
      [180, 90, -180, -90],
    );
    // the panels and the board lie over the map, so the way is fitted into what is left
    const { clientWidth: w, clientHeight: t } = map.getContainer(),
      board = out.closest('.board')?.offsetHeight || 0;
    map.fitBounds(
      [
        [box[0], box[1]],
        [box[2], box[3]],
      ],
      {
        padding: compact()
          ? { left: 34, right: 60, top: 40, bottom: Math.min(board + 80, t - 130) }
          : {
              left: Math.min(330, w * 0.27),
              right: Math.min(400, w * 0.32),
              top: 60,
              bottom: map.getPadding().bottom > 0 ? 60 : Math.min(board + 60, t * 0.55),
            },
      },
    );
  }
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
    const text = draft[k].trim(),
      p = draft[k + 'At'] || (await onePlace(text));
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
      draw(x.fast, x.quiet, a, b);
      set(out, result(x, s));
      if (compact()) out.scrollIntoView({ block: 'nearest' });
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
  const minutes = s => (s < 5400 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
  function result({ fast, quiet, tried, limited, early }, s) {
    const tile = (name, w, how) => [plural(w.counted.length, 'reader'), `${name}: ${minutes(w.s)}, ${far(w.m / 1e3, 1)}. ${how}`],
      n = quiet.counted.length,
      blank = quiet.counted.filter(c => !facing(c.r).length).length,
      extra = Math.round((quiet.s - fast.s) / 60);
    return [
      tiles(
        [tile('Quietest way', quiet, 'Solid green'), quiet !== fast && tile('Fastest way', fast, 'Dashed white')].filter(Boolean),
      ),
      h(
        'p',
        { class: 'note', style: { margin: '8px 0' } },
        quiet !== fast
          ? `${plural(fast.counted.length - n, 'reader')} fewer for ${extra > 0 ? plural(extra, 'more minute') : 'no more time'}.`
          : n
            ? `No way with fewer known readers was found. ${plural(tried, 'way')} compared.`
            : 'The fastest way already passes no known reader.',
        blank > 0 && ` For ${num(blank)} of those left nobody noted which way they face, so they are counted to be safe.`,
        quiet.away.length > 0 && ` ${plural(quiet.away.length, 'more reader')} close by, facing another road, so not counted.`,
      ),
      early && h('p', { class: 'err' }, 'You stopped the search, so there may be a quieter way.'),
      limited && h('p', { class: 'err' }, limited),
      n > 0 &&
        table(
          [
            { t: 'Still on the way', f: c => reader(s.data, c.r).sub },
            { t: 'Run by', f: c => reader(s.data, c.r).run || 'Not recorded' },
            { t: 'Faces', f: c => facing(c.r).map(compass).join(', ') || 'Not recorded' },
            { t: 'After', n: 1, f: c => far(c.m / 1e3, 1), sort: c => c.m },
          ],
          quiet.counted,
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
  return h(
    'div',
    { class: 'cols2' },
    h(
      'div',
      { class: 'col' },
      h(
        'form',
        {
          class: 'col routeform',
          onsubmit: e => {
            e.preventDefault();
            run();
          },
        },
        h('label', h('span', 'From (A)'), A),
        h('label', h('span', 'To (B)'), B),
        h(
          'div',
          { class: 'row' },
          go,
          halt,
          btn(
            'Clear',
            () => {
              stop?.abort();
              stop = null;
              wipe();
              set(out);
              set(used);
              go.disabled = false;
              halt.hidden = true;
            },
            'ghost',
            { title: 'Take the ways off the map' },
          ),
        ),
      ),
      used,
      h(
        'p',
        { class: 'fine' },
        'Compares ways to drive and picks the one that passes the fewest plate readers that volunteers have entered in OpenStreetMap (',
        link('DeFlock', 'https://deflock.me/'),
        ' shows the same ones). Readers nobody has mapped, police cars and moved cameras are not on it, so this lowers the count and does not promise zero. The two places are sent to public map services to work out the way.',
      ),
    ),
    out,
  );
}
