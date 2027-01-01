// Everything around a place: what the app itself holds near it, layer by layer, with how many, how far the nearest one is and what is
// newest. The layers are those of the map, the crimes and calls come from the sources of the Crime section.
import { h, set, panel, btn, num, ago, day, plural, toDate, toast } from '../core/dom.js';
import { borders, km as away, nearTo, STREET } from '../core/geo.js';
import { dist } from '../core/units.js';
import { fleeting, goHere, here } from '../core/here.js';
import { keepBtn } from '../core/keep.js';
import { placeBox } from '../core/placebox.js';
import { LAYERS, MODULES, nearness } from '../map/layers.js';
import { forCase } from '../map/send.js';
import { covers, ask as reports, isFull, inWords } from '../crime/search.js';
import { details } from '../crime/layer.js';
import { SOURCES } from '../crime/sources.js';
import * as G from './model.js';
import { put2graph } from './jobs.js';

/* What is looked through: [group, [layer, km around the place, how many of the nearest go to a case], ...]. Each has the distance within
   which it still says something about the place. Left out is what is only known for a whole country, such as outbreaks. */
export const REACH = [
  ['Crime and police', ['crime', 1], ['crimelive', 1], ['p_alprp', 25], ['p_drone', 25], ['p_bwc', 25], ['p_gun', 25], ['p_rtcc', 25], ['p_reg', 25], ['p_face', 25], ['p_video', 25], ['p_predict', 25], ['p_search', 25], ['p_stingray', 25], ['p_fusionc', 50]], // prettier-ignore
  ['Cameras', ['alpr', 5], ['cams', 5, 3], ['views', 25, 1], ['surv', 1], ['gone', 5]],
  ['Hazards and weather', ['gdacs', 300, 1], ['quakes', 200, 1], ['volc', 200, 1], ['usvolc', 200], ['fires', 50], ['storms', 0], ['warneu', 0], ['drought', 0]], // prettier-ignore
  ['Air and radiation', ['air', 10], ['cityair', 50], ['rad', 100]],
  ['Travel and power', ['airports', 50, 1], ['delays', 50], ['nofly', 50, 1], ['ports', 50, 1], ['choke', 200], ['trains', 25], ['ships', 25], ['plants', 25, 3]], // prettier-ignore
  ['Internet and phone', ['dcs', 25, 1], ['landings', 50, 1], ['cables', 50], ['anchors', 50], ['cells', 1]],
  ['Military and news', ['milsites', 50, 1], ['mil', 100], ['front', 50], ['gps', 0], ['harm', 50], ['gdelt', 50], ['radio', 25], ['launches', 300]], // prettier-ignore
];
const CRIME = { crime: 'crime', crimelive: 'live' },
  DAYS = 30,
  CLOSE = ['surv', 'cells', 'radio'], // from far away these only hold counts, so the part around the place is asked for
  FRESH = 5 * 6e4,
  MOST = 2000; // things near a place that are read one by one to find the newest

/* ---- distances ---- */
/** km from a place to a shape: 0 inside an area. Shapes here are small or close, so the ground is taken as flat around the place. */
export function gap(g, lat, lon) {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180),
    flat = ([x, y]) => [(((x - lon + 540) % 360) - 180) * kx, (y - lat) * 110.57];
  let best = Infinity;
  /* Whether the place is inside is counted along its own meridian up to the north pole: an odd number of edges on that way means yes.
     Along its parallel the way would go round the whole earth, and an area on the other side, at the date line, would be crossed once. */
  const line = l => {
      // every step of a band round the whole earth lies on the edge of the map
      const band = l.every(p => Math.abs(p[0]) === 180);
      let inside = false,
        turn = 0, // degrees that the line goes round the earth
        [ax, ay] = flat(l[0]);
      best = Math.min(best, Math.hypot(ax, ay));
      for (let i = 1; i < l.length; i++) {
        const [bx, by] = flat(l[i]),
          step = l[i][0] - l[i - 1][0],
          dx = bx - ax,
          dy = by - ay,
          t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        if (Math.abs(step) === 360 && (band || Math.abs(l[i][1]) > 89.9)) {
          // from edge to edge of the map, as along the pole: every meridian is crossed
          turn += step;
          if (by > 0) inside = !inside;
        } else {
          turn += ((((step + 180) % 360) + 360) % 360) - 180;
          // a step over the other side of the earth is no line over this side
          if (Math.abs(dx) < 180 * kx) {
            best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
            if (ax > 0 !== bx > 0 && ay - (ax * dy) / dx > 0) inside = !inside;
          }
        }
        [ax, ay] = [bx, by];
      }
      // round the north pole the way ends inside of the area
      return Math.abs(turn) > 180 && l.reduce((n, p) => n + p[1], 0) > 0 ? !inside : inside;
    },
    area = rings => {
      // in a hole of the area is outside of it
      if (rings.map(line).filter(Boolean).length % 2) best = 0;
    };
  if (!g) return best;
  if (g.type === 'GeometryCollection') return Math.min(...g.geometries.map(x => gap(x, lat, lon)));
  if (g.type === 'Point') line([g.coordinates]);
  if (g.type === 'LineString') line(g.coordinates);
  if (g.type === 'MultiLineString') g.coordinates.forEach(line);
  if (g.type === 'Polygon') area(g.coordinates);
  if (g.type === 'MultiPolygon') g.coordinates.forEach(area);
  return best;
}
/** The items of a layer within so many km of a place, the nearest first: [{ k, i }]. */
export function within(d, { lat, lon }, r) {
  const l = [];
  if (d.type === 'points') {
    const la = r / 110 + 0.01;
    for (let i = 0; i < d.n; i++) {
      if (Math.abs(d.lat[i] - lat) > la) continue;
      const k = away(lat, lon, d.lat[i], d.lon[i]);
      if (k <= r) l.push({ k, i });
    }
  } else {
    // one thing can be drawn in several pieces
    const best = new Map();
    for (const f of d.fc?.features || []) {
      const k = gap(f.geometry, lat, lon),
        i = f.properties.i;
      if (k <= r && !(best.get(i) <= k)) best.set(i, k);
    }
    for (const [i, k] of best) l.push({ k, i });
  }
  return l.sort((a, b) => a.k - b.k);
}
const square = ({ lat, lon }, r) => {
  const a = r / 110.57,
    o = a / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  return [lon - o, Math.max(-85, lat - a), lon + o, Math.min(85, lat + a)];
};
/* What a layer asks of the part of the map in view. */
const view = b => ({
  getWest: () => b[0],
  getSouth: () => b[1],
  getEast: () => b[2],
  getNorth: () => b[3],
  getCenter() {
    const c = { lng: (b[0] + b[2]) / 2, lat: (b[1] + b[3]) / 2, wrap: () => c };
    return c;
  },
});

/* ---- asking ---- */
const kept = new Map(); // layer -> { at, data }: the same for every place, so it is fetched once
function layer(id) {
  const had = kept.get(id);
  if (had && Date.now() - had.at < FRESH) return had.data;
  const L = LAYERS[id],
    // the plate readers hold the whole world one by one only in what is drawn from close up
    data = id === 'alpr' ? L.view.load() : L.load();
  kept.set(id, { at: Date.now(), data });
  data.catch(() => kept.delete(id));
  return data;
}
const dateOf = d => [d.at, d.on].map(t => +toDate(t ?? '')).find(t => t > 0) || 0;
/** One layer around a place: { id, name, km, n, near: [{ k, d, pos }], newest, next, cut, asOf, note, source }. */
async function part(id, at, r, signal) {
  const L = LAYERS[id],
    close = CLOSE.includes(id),
    d = close ? await L.view.load(view(square(at, r)), 14, { signal }) : await layer(id),
    l = within(d, at, r || 0.001);
  let newest = 0,
    next = Infinity;
  const now = Date.now();
  for (const x of l.slice(0, MOST)) {
    const t = dateOf(d.get(x.i));
    if (t > now) next = Math.min(next, t);
    else newest = Math.max(newest, t);
  }
  return {
    n: l.length,
    near: l.slice(0, 8).map(({ k, i }) => {
      const x = d.get(i);
      return { k, d: { ...x, zoomTo: nearness(id, d, i, x) }, pos: d.type === 'points' && [d.lon[i], d.lat[i]] };
    }),
    newest,
    next: next < Infinity && next,
    cut: d.cut && close,
    asOf: d.mode === 'copy' && (d.asOf || d.updated),
    part: d.part,
    source: d.source,
  };
}
/** The crimes or the emergency calls around a place, from every publisher that looks after it. */
async function crimes(which, at, r, signal) {
  await borders().catch(() => {});
  const use = SOURCES.filter(s => (s.kind === 'live') === (which === 'live') && covers(s, at, r));
  if (!use.length) return { n: 0, near: [], none: true };
  const live = which === 'live',
    errs = [],
    got = (
      await Promise.all(
        use.map(async s => {
          const days = live ? (s.hours ? 2 : 1) : s.coarse === 'month' ? DAYS : DAYS + s.lag,
            km = Math.max(r, s.wide || 0); // where little happens, a small circle would seldom hold anything
          try {
            const g = await reports(s, signal, days, { at, km });
            return { ...g, km, rows: g.rows.map(x => ({ ...x, km })) };
          } catch (e) {
            if (signal?.aborted) throw e;
            errs.push(`${s.name}: ${inWords(e, s)}`);
            return null;
          }
        }),
      )
    ).filter(Boolean);
  if (!got.length) throw new Error(errs[0]);
  const all = got.flatMap(g => g.rows),
    newest = Math.max(0, ...all.map(x => x.when)),
    // every publisher is some days late, so the month is counted back from the newest report
    rows = live ? all : all.filter(x => x.when > newest - DAYS * 864e5);
  rows.sort((a, b) => b.when - a.when);
  return {
    n: rows.length,
    circles: [...new Set((rows.length ? rows : got).map(x => x.km))].sort((a, b) => a - b),
    newest,
    nearK: Math.min(...rows.map(x => x.k)),
    near: rows.slice(0, 8).map(x => ({ k: x.k, d: details(x, at.name), pos: [x.lon, x.lat] })),
    byDate: true,
    span: live ? 'in the last day or two' : newest ? `in the ${DAYS} days up to ${day(newest)}` : `in ${DAYS} days`,
    cut: got.some(g => g.cut),
    part: errs.join('. '),
    only: !use.some(isFull) && [...new Set(use.map(s => s.about))].join(', '),
    source: [...new Set(use.map(s => s.name))].join(', '),
  };
}
const all = () =>
  REACH.flatMap(([group, ...l]) => l.map(([id, km, pick = 0]) => ({ id, km, pick, group, name: LAYERS[id].name })));
/**
 * Goes through the layers, a few at a time, small files first. tell(row) is called as each one is done: n and near, or err.
 * ids: only those. wide: how many times as far as usual. Gives all rows.
 */
export async function look(at, { ids, wide = 1, signal, tell = () => {} } = {}) {
  const rows = all()
      .filter(r => !ids || ids.includes(r.id))
      .map(r => ({ ...r, km: r.km * wide })),
    slow = r => (r.id === 'surv' ? 2 : LAYERS[r.id].heavy ? 1 : 0),
    todo = [...rows].sort((a, b) => slow(a) - slow(b));
  const next = async () => {
    for (let r; (r = todo.shift());) {
      if (signal?.aborted) return;
      await read(r, at, signal);
      if (!signal?.aborted) tell(r);
    }
  };
  await Promise.all(Array.from({ length: 6 }, next));
  signal?.throwIfAborted();
  return rows;
}
async function read(r, at, signal) {
  delete r.err;
  try {
    Object.assign(r, await (CRIME[r.id] ? crimes(CRIME[r.id], at, r.km, signal) : part(r.id, at, r.km, signal)));
  } catch (e) {
    if (e.name !== 'AbortError') console.warn(r.id, e);
    r.err = inWords(e, { id: r.id });
  }
}
/** How far around the place a row was counted. Some publishers of crimes and calls are asked about a wider circle than others. */
export const circleWords = (r, f = dist) => {
  const [a, b] = r.circles?.length ? [r.circles[0], r.circles.at(-1)] : [r.km, r.km];
  return !b ? 'at this place' : a === b ? `within ${f(b)}` : `within ${f(a)}, or ${f(b)} where little happens`;
};
/* The name a number gets in a case. Kilometres, whatever is shown on screen: a case must not change with a setting. */
const factName = r => `${r.name} ${r.km ? circleWords(r, k => `${k} km`) : 'here'}${r.id === 'crime' ? `, ${DAYS} days` : ''}`;
/** What goes to a case from some rows, in the form lookups give: the numbers, and the nearest ones of what is worth an item. */
export async function found(rows, each = r => r.pick) {
  const items = [],
    facts = {},
    from = {};
  for (const r of rows) {
    if (!r.n) continue;
    facts[factName(r)] = num(r.n) + (r.cut ? ' or more' : '');
    from[factName(r)] = r.source || r.name;
    for (const x of r.near.slice(0, each(r))) items.push(await item(r, x));
  }
  return { facts, from, items };
}
/* A shape, such as a no-fly zone, often has only the name of its town, and would be taken for the town itself. */
const parcel = (r, x) =>
  forCase(
    { ...x.d, ...(!x.pos && x.d.kind && { title: `${x.d.kind}: ${x.d.title}` }), by: r.source, layer: r.name },
    x.d.pos || x.pos || null,
  );
async function item(r, x) {
  const o = await parcel(r, x);
  return {
    kind: o.kind,
    label: o.label,
    rel: 'near',
    c: 3,
    by: o.from,
    url: o.url,
    facts: o.facts,
    at: o.lat != null ? [o.lat, o.lon] : undefined,
    zoomTo: o.zoomTo,
    about: { Distance: x.k ? dist(x.k) : 'Right here' },
  };
}

/* ---- the tab ---- */
const MODES = [
  [0.4, 'Close by'],
  [1, 'Usual'],
  [3, 'Wider'],
];
/** Opens the map at the place, with this layer switched on. Where the reader is never stands in an address: Crime offers it then. */
async function show(r, at) {
  if (CRIME[r.id] && at.own) return void (location.hash = '#/map/crime');
  if (CRIME[r.id])
    return void (location.hash = `#/map/crime/${at.lat.toFixed(4)},${at.lon.toFixed(4)},${encodeURIComponent(at.name)}`);
  const open = new Promise(go => addEventListener('hb:shown', go, { once: true }));
  location.hash = '#/map/' + (MODULES.world.groups.includes(LAYERS[r.id].group) ? 'world' : LAYERS[r.id].group);
  const { worldView } = await import('../map/map.js');
  await open;
  const S = worldView();
  S.go({
    ...at,
    zoomTo: at.zoomTo ?? STREET,
    box: square(at, Math.max(1, Math.min(r.km || 25, r.near.at(-1)?.k * 1.2 || r.km))),
  });
  S.show(r.id);
}
/** The tab "Around a place". */
export function aroundTab() {
  let at = null,
    rows = [],
    wide = 1,
    stop = new AbortController(),
    busy = false;
  const open = new Set(), // layers whose nearest ones are shown
    out = h('div', { class: 'around' }),
    said = h('p', { class: 'note', role: 'status' }),
    start = h('div', { class: 'tries' }),
    how = h(
      'select',
      {
        onchange: () => {
          wide = +how.value;
          if (at) go(at);
        },
      },
      MODES.map(([x, t]) => h('option', { value: x, selected: x === wide }, t)),
    ),
    box = placeBox(go, { label: 'Town, address or coordinates', go: 'Look around', cls: 'full' });
  async function go(p) {
    if (p.country) return void (said.textContent = `${p.name} is a whole country. Type a town or an address in it.`);
    stop.abort();
    const { signal } = (stop = new AbortController());
    // the publishers are asked about a spot within some hundred metres of the reader, not about the door, as in Crime
    const near = x => (p.own ? +x.toFixed(3) : x);
    at = {
      name: p.name,
      sub: p.sub,
      lat: near(p.lat),
      lon: near(p.lon),
      own: p.own,
      zoomTo: p.zoomTo ?? (p.zoom ? nearTo(p) : undefined),
    };
    goHere(at, 'around');
    offer();
    rows = [];
    busy = true;
    draw();
    try {
      await look(at, {
        wide,
        signal,
        tell: r => {
          rows.push(r);
          draw();
        },
      });
    } catch {
      return; // another place was chosen
    }
    busy = false;
    draw();
  }
  async function again(r) {
    r.busy = true;
    draw();
    await read(r, at, stop.signal);
    r.busy = false;
    draw();
  }
  const placed = o => {
    let label = [at.name, at.sub].filter(Boolean).join(', ');
    if (/^-?\d/.test(at.name)) label = at.name;
    if (fleeting(at.name)) label = `${at.lat.toFixed(5)}, ${at.lon.toFixed(5)}`;
    return G.add('place', label, { lat: at.lat, lon: at.lon, zoomTo: at.zoomTo, by: 'You', ...o });
  };
  /** Puts the place into the case with what these rows say about it. */
  async function save(l, each) {
    const r = await found(l, each);
    await G.start();
    G.step(`adding what is around “${at.name}”`);
    const n = placed(),
      o = put2graph(n, r, { id: 'around', src: 'The layers of the map' }, { asked: true });
    G.changed();
    G.pick([n.id, ...o.map(x => x.id)]);
    toast(
      `Saved to your case: ${at.name}, with ${plural(Object.keys(r.facts).length, 'number')}${o.length ? ` and ${plural(o.length, 'item')}` : ''}.`,
    );
  }
  const nearest = r => {
      const k = r.nearK ?? r.near[0]?.k;
      return k == null ? '' : k < 0.02 ? 'Right here' : dist(k);
    },
    newest = r =>
      r.next && !r.newest ? `Next: ${day(r.next)}` : r.newest ? ago(r.newest) : r.asOf ? h('span', { class: 'fine' }, `List of ${day(r.asOf)}`) : ''; // prettier-ignore
  const one = (r, x) =>
    h(
      'div',
      { class: 'hit' },
      h(
        'div',
        { class: 'grow' },
        h('div', { class: 'name' }, x.d.title),
        h('p', { class: 'fine' }, [x.k < 0.02 ? 'Right here' : dist(x.k), x.d.sub].filter(Boolean).join(' · ')),
      ),
      h(
        'div',
        { class: 'does' },
        keepBtn(() => parcel(r, x), { label: 'Add' }),
      ),
    );
  function line(r) {
    const on = open.has(r.id),
      id = 'around-' + r.id;
    return [
      h(
        'tr',
        h(
          'th',
          { scope: 'row' },
          h(
            'button',
            {
              type: 'button',
              class: 'more',
              'aria-expanded': String(on),
              'aria-controls': id,
              'data-id': r.id,
              onclick: () => {
                on ? open.delete(r.id) : open.add(r.id);
                draw();
              },
            },
            r.name,
          ),
        ),
        h('td', h('b', num(r.n) + (r.cut ? ' or more' : '')), ' ', h('span', { class: 'fine' }, circleWords(r))),
        h('td', { 'data-t': 'Nearest' }, nearest(r), !r.byDate && h('p', { class: 'fine' }, r.near[0].d.title)),
        h('td', { 'data-t': 'Newest' }, newest(r)),
        h(
          'td',
          { class: 'does' },
          btn('Show on the map', () => show(r, at), 'sm'),
          btn('Add', () => save([r], () => 3), 'sm', {
            title: 'Puts the place into your case, with this number and the three nearest',
          }),
        ),
      ),
      on &&
        h(
          'tr',
          { class: 'nearby', id },
          h(
            'td',
            { colspan: 5 },
            r.near.map(x => one(r, x)),
            h(
              'p',
              { class: 'fine' },
              [
                r.n > r.near.length && `The ${r.near.length} ${r.byDate ? 'newest' : 'nearest'} of ${num(r.n)}.`,
                r.span && `Counted ${r.span}.`,
                r.only && `The source knows only of ${r.only}.`,
                r.source && `Source: ${r.source}.`,
                r.part && `Not complete: ${r.part}.`,
              ]
                .filter(Boolean)
                .join(' '),
            ),
          ),
        ),
    ];
  }
  const total = all().length;
  function draw() {
    if (!at) return;
    const focus = document.activeElement?.dataset?.id, // the button that was pressed is drawn anew
      has = rows.filter(r => !r.err && r.n),
      bad = rows.filter(r => r.err),
      none = rows.filter(r => !r.err && !r.n);
    said.textContent = busy
      ? `Looking around ${at.name}: ${rows.length} of ${total} lists read…`
      : `${plural(has.length, 'list')} of ${total} know something around ${at.name}.`;
    set(
      out,
      has.length > 0 &&
        h(
          'table',
          h(
            'thead',
            h('tr', ['What', 'How many', 'Nearest', 'Newest', ''].map(t => h('th', { scope: 'col' }, t || h('span', { class: 'sr' }, 'Actions')))), // prettier-ignore
          ),
          REACH.map(([group, ...l]) => {
            const of = l.map(([id]) => has.find(r => r.id === id)).filter(Boolean);
            return (
              of.length > 0 &&
              h('tbody', h('tr', { class: 'of' }, h('th', { colspan: 5, scope: 'rowgroup' }, group)), of.map(line))
            );
          }),
        ),
      bad.length > 0 &&
        h(
          'div',
          { class: 'noanswer' },
          bad.map(
            r =>
            h('div', { class: 'row' }, h('span', { class: 'grow' }, h('b', r.name), ` did not answer. ${r.err}`), btn(r.busy ? 'Asking…' : 'Try again', () => again(r), 'sm', { disabled: r.busy })), // prettier-ignore
          ),
        ),
      !busy &&
        h(
          'p',
          { class: 'note' },
          [
            none.some(r => r.none) && 'No police or fire service here is known to publish its reports as open data.',
            none.length > none.filter(r => r.none).length &&
              `Nothing near by in: ${none.filter(r => !r.none).map(r => `${r.name} (${[r.circles ? dist(r.circles.at(-1)) : r.km ? dist(r.km) : 'here', r.only && `only ${r.only} are published`].filter(Boolean).join(', ')})`).join(', ')}.`, // prettier-ignore
            'Many of these lists are kept by volunteers or cover only some countries, so none found does not mean there are none. What is only known for a whole country, such as outbreaks, is on the map.',
          ]
            .filter(Boolean)
            .join(' '),
        ),
    );
    if (focus) out.querySelector(`[data-id="${focus}"]`)?.focus({ preventScroll: true });
    saveAll.hidden = busy || !has.length;
  }
  addEventListener('hb:units', draw);
  const saveAll = btn('Save all numbers to case', () => save(rows.filter(r => !r.err)), 'sm', { hidden: true });
  /* a button for the place that was looked at in another part of the app, also when that was after the last look around here */
  const offer = () => {
    const p = here(),
      name = p?.own ? 'your location' : p?.name,
      shown = at && p && (p.by === 'around' || (at.lat === p.lat && at.lon === p.lon));
    set(start, p && !shown && btn(`Start at ${name}`, () => go({ ...p, name }), 'sm'));
  };
  const el = h(
    'div',
    { class: 'desk two' },
    h(
      'div',
      { class: 'stack' },
      panel(
        'Around a place',
        h(
          'div',
          { class: 'col' },
          h(
            'p',
            { class: 'note' },
            'What Highbrow itself knows around a place: crimes and calls, cameras, earthquakes and weather, flight bans, power plants, military sites and more.',
          ),
          box,
          start,
          h('label', { class: 'row' }, h('span', { class: 'fine' }, 'How far to look'), how),
        ),
        { hide: false },
      ),
    ),
    h('div', { class: 'stack' }, panel('What is there', h('div', { class: 'col' }, said, saveAll, out), { hide: false })),
  );
  said.textContent = 'Nothing looked up yet. Type a place.';
  /** Looks around a place: pos is { lat, lon } when that is known. Without a text the cursor waits in the box. */
  el.ask = (kind, text, pos) => {
    if (pos) {
      box.input.value = text;
      return go({ name: text, ...pos });
    }
    box.input.value = text;
    text ? box.requestSubmit() : box.input.focus();
  };
  el.shown = offer;
  return el;
}
