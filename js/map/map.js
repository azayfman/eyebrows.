import * as maplibregl from '../../vendor/maplibre-gl.mjs';
import {
  h,
  set,
  panel,
  btn,
  facts,
  link,
  num,
  ago,
  when,
  day,
  copy,
  toast,
  debounce,
  spinner,
  plural,
  compact,
  toDate,
  whileShown,
} from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { GROUPS, LAYERS, MODULES, MEASURES, NOTYET, code3 } from './layers.js';
import { countries, countryAt, dest, nearestCity, sun } from '../core/geo.js';
import { lineChart } from '../core/charts.js';
import { get, snap } from '../core/net.js';
import { feed } from './feed.js';
import { BOARDS } from './boards.js';
import { baseStyle } from './style.js';
import { drawer, collect } from './draw.js';
import { areaPanel } from './area.js';
import { measurer } from './measure.js';

maplibregl.setWorkerUrl(new URL('../../vendor/maplibre-gl-worker.mjs', import.meta.url).href);
export { maplibregl };
export { baseStyle, DEM, SATELLITE } from './style.js';

const LOOKS = [
  ['sat', 'Satellite photo', true],
  ['daynight', 'Day and night', false],
  ['terrain', '3D mountains', false],
  ['shade', 'Elevation shading', false],
  ['b3d', '3D buildings', true],
  ['names', 'Place names', true],
];
const RAMP = ['#16374a', '#1c5a6b', '#248087', '#3aa79b', '#74cdb0', '#c9f2d0'];
/* From far away the whole globe is in view, also on a phone held sideways. */
const start = () => ({
  center: [-32, 28],
  zoom: compact() ? Math.min(0.9, Math.log2(Math.max(180, innerHeight - 95) / 190)) : 1.75,
  pitch: 0,
  bearing: 0,
});
/* A date the source gives, or its own words when it is not a plain date. */
const dated = t => (isNaN(+toDate(t)) ? String(t) : day(t));

let V; // the one map view
export function worldView() {
  return (V ||= build());
}

function build() {
  const box = h('div', { class: 'canvas' }),
    hint = h('div', { class: 'hint', hidden: true }),
    notice = h('div', { class: 'mapnote', role: 'status', hidden: true }),
    voice = h('div', { class: 'vh', 'aria-live': 'polite' }),
    el = h(
      'div',
      { class: 'mapview', 'data-sheet': '' },
      box,
      h('div', { class: 'cross', 'aria-hidden': 'true' }),
      hint,
      notice,
      voice,
    );
  const map = new maplibregl.Map({
    container: box,
    style: baseStyle(),
    ...start(),
    ...pref('camera', {}),
    maxPitch: 75,
    attributionControl: { compact: true },
  });
  if (compact())
    map.once('load', () => box.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')); // folds to its (i) button on phones
  const S = {
    el,
    map,
    module: null,
    on: new Set(),
    data: {}, // layer -> what its load() gave
    viewData: {}, // layer -> what its view.load() gave for the part on screen
    state: {}, // layer -> { busy, err, viewErr, stale, at, viewAt, near, far, needs, run, viewRun, stop }
    looks: { ...Object.fromEntries(LOOKS.map(l => [l[0], l[2]])), ...pref('looks', {}) },
    measure: null,
  };
  const ready = new Promise(r => map.on('load', r)),
    D = drawer(map),
    shown = id => S.viewData[id] || S.data[id],
    say = t => {
      voice.textContent = '';
      voice.textContent = t;
    };

  /* ---- buttons on the map ---- */
  const tool = measurer(map, {
      changed: on => {
        measureBtn.setAttribute('aria-pressed', on);
        box.classList.toggle('measuring', on);
      },
    }),
    measureBtn = h('button', {
      type: 'button',
      class: 'ctl-measure',
      title: 'Measure distance and area',
      'aria-label': 'Measure distance and area',
      'aria-pressed': 'false',
      onclick: () => tool.toggle(),
    });
  el.append(tool.el);
  const locate = new maplibregl.GeolocateControl({});
  locate.on('error', e =>
    toast(
      e.code === 1 ? 'Your browser did not allow this page to read your position.' : 'Your position could not be found.',
      'bad',
    ),
  );
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(locate, 'top-right');
  map.addControl(
    { onAdd: () => h('div', { class: 'maplibregl-ctrl maplibregl-ctrl-group' }, measureBtn), onRemove: () => {} },
    'top-right',
  );
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 110 }), 'bottom-left');

  /* ---- pictures that do not arrive ---- */
  const lost = {},
    WHAT = { sat: 'the satellite photo', osm: 'roads, borders and names', dem: 'the mountains' };
  const tellLost = () => {
    const l = Object.keys(lost).filter(k => lost[k] > 3);
    notice.hidden = !l.length;
    if (l.length)
      set(
        notice,
        `Part of the map is not arriving: ${l.map(k => WHAT[k] || LAYERS[k.slice(2)]?.name || k).join('; ')}. Check your connection, or move the map to try again.`,
      );
  };
  map.on('error', e => {
    console.debug('map:', e.error?.message);
    // 404 only means that there is no picture of that spot
    if (!e.sourceId || e.error?.status === 404 || e.error?.name === 'AbortError') return;
    lost[e.sourceId] = (lost[e.sourceId] || 0) + (e.tile ? 1 : 4);
    tellLost();
  });
  map.on('sourcedata', e => {
    if (!lost[e.sourceId] || !e.tile || e.tile.state !== 'loaded') return;
    delete lost[e.sourceId];
    tellLost();
  });

  /* ---- loading ---- */
  const note = (id, st) => {
    S.state[id] = { ...S.state[id], ...st };
    rows[id]?.();
  };
  /* The next run of a layer. An answer that comes after a newer run began is thrown away. */
  const nextRun = (id, k) => {
    const n = (S.state[id]?.[k] || 0) + 1;
    note(id, { [k]: n });
    return () => S.on.has(id) && S.state[id][k] === n;
  };
  /** How long a layer may stand before it is loaded again. Copies change about once an hour, and checking for a newer one is cheap. */
  const age = id => {
    const { err } = S.state[id] || {};
    return err ? 12e4 : LAYERS[id].every || { copy: 6e5, live: 36e5 }[S.data[id]?.mode] || Infinity;
  };
  const unchanged = (a, b) =>
    a && a.type === b.type && (b.frame ? a.frame === b.frame : b.mode === 'copy' && a.updated === b.updated);
  async function refresh(id) {
    const valid = nextRun(id, 'run');
    note(id, { busy: true });
    try {
      const d = await LAYERS[id].load();
      if (!valid()) return;
      const same = unchanged(S.data[id], d);
      S.data[id] = d;
      if (!same) D.draw(id, d);
      if (S.viewData[id]) D.show('L-' + id, false);
      note(id, { busy: false, err: null, stale: null, at: Date.now() });
      follow(id);
    } catch (e) {
      if (!valid()) return;
      console.warn(id, e);
      // what is already on the map stays, with a word about it
      note(id, {
        busy: false,
        at: Date.now(),
        ...(S.data[id] ? { stale: e.message, since: S.state[id].since || S.state[id].at } : { err: e.message }),
      });
    }
    if (!S.state[id].stale) delete S.state[id].since;
  }
  async function turn(id, on, quiet) {
    if (!LAYERS[id]) return;
    on ? S.on.add(id) : S.on.delete(id);
    if (!quiet) saveOn();
    rows[id]?.();
    await ready;
    if (S.on.has(id) !== on) return; // switched back in the meantime
    if (!on) {
      S.state[id]?.stop?.abort();
      D.drop('L-' + id);
      D.drop('V-' + id);
      delete S.viewData[id];
      delete S.data[id];
      delete lost['L-' + id];
      tellLost();
      const { run, viewRun } = S.state[id] || {};
      S.state[id] = { run, viewRun };
      rows[id]?.();
    } else {
      if (LAYERS[id].load) await refresh(id);
      if (LAYERS[id].view && S.on.has(id)) await inView(id);
      D.order();
    }
    cones();
    area.draw();
  }
  /* Whether what was loaded for a smaller or larger view still covers this one. */
  const covers = (d, b) =>
    d?.whole ||
    (d?.box &&
      !d.cut &&
      !d.part &&
      b.getSouth() >= d.box[0] &&
      b.getWest() >= d.box[1] &&
      b.getNorth() <= d.box[2] &&
      b.getEast() <= d.box[3]);
  async function inView(id, again) {
    const L = LAYERS[id],
      z = map.getZoom(),
      needs = L.needs?.() || '';
    if (needs) return note(id, { needs, far: false });
    if (S.state[id]?.needs) note(id, { needs: '' });
    if (z < L.view.from || S.data[id]?.whole) {
      S.state[id]?.stop?.abort();
      D.drop('V-' + id);
      delete S.viewData[id];
      if (L.load) D.show('L-' + id, true);
      nextRun(id, 'viewRun');
      note(id, { near: false, far: !L.load, viewErr: null, ...((!L.load || S.data[id]) && { busy: false }) });
      return cones();
    }
    const b = map.getBounds();
    if (!again && covers(S.viewData[id], b)) return;
    S.state[id]?.stop?.abort(); // the last question is about a part of the map we have left
    const stop = new AbortController(),
      valid = nextRun(id, 'viewRun');
    note(id, { stop, busy: true, far: false });
    try {
      const d = await L.view.load(b, z, { signal: stop.signal });
      if (!valid()) return;
      const same = d.whole && S.viewData[id]?.whole && unchanged(S.viewData[id], d);
      S.viewData[id] = d;
      if (!same) D.draw(id, d, 'V-' + id);
      if (L.load) D.show('L-' + id, false);
      note(id, { busy: false, near: true, viewErr: null, stale: null, viewAt: Date.now() });
      follow(id);
    } catch (e) {
      if (!valid() || e.name === 'AbortError') return;
      console.warn(id, e);
      // the old part may not be the part on screen, so it is not left standing as if it were
      const keep = again && S.viewData[id];
      if (!keep) {
        D.drop('V-' + id);
        delete S.viewData[id];
        if (L.load) D.show('L-' + id, true);
      }
      note(id, { busy: false, viewAt: Date.now(), near: !!keep, ...(keep ? { stale: e.message } : { viewErr: e.message }) });
    }
    cones();
    area.draw();
  }
  let minute = Date.now();
  whileShown(el, 5000, () => {
    const now = Date.now();
    for (const id of S.on) {
      const L = LAYERS[id],
        s = S.state[id] || {};
      if (s.busy) continue;
      if (s.needs && !L.needs()) inView(id);
      else if (L.load && s.at && now - s.at > age(id)) refresh(id);
      else if (L.view && s.viewAt && now - s.viewAt > (s.viewErr ? 12e4 : L.view.every || Infinity)) inView(id, true);
    }
    if (now - minute > 6e4) {
      minute = now;
      for (const id of S.on) rows[id]?.(); // "2 minutes ago" should not stand still
      if (S.looks.daynight) night();
    }
  });

  /* ---- viewing cones for cameras that record a direction ---- */
  function cones() {
    const f = [];
    if (map.getZoom() >= 14.5) {
      const b = map.getBounds();
      for (const id of S.on) {
        const d = shown(id);
        if (!d?.dirs) continue;
        for (let i = 0; i < d.n && f.length < 1500; i++) {
          const a = d.dirs[i],
            o = [d.lon[i], d.lat[i]];
          if (!(a >= 0) || !b.contains(o)) continue;
          const ring = [o];
          for (let k = -28; k <= 28; k += 8) ring.push(dest(o[1], o[0], a + k, 0.045));
          ring.push(o);
          f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} });
        }
      }
    }
    D.single('cones', f, { type: 'fill', paint: { 'fill-color': '#ffd873', 'fill-opacity': 0.3 } }, 'n-road');
  }

  /* ---- country colours ---- */
  const legend = h('div', { class: 'legendbox', hidden: true, role: 'group', 'aria-label': 'What the country colours mean' });
  el.append(legend);
  let paint = 0; // only the newest call may draw
  async function paintCountries(id) {
    const run = ++paint;
    S.measure = id || null;
    if (pick) pick.value = id || '';
    legend.hidden = !id;
    S.choro = null;
    const M = MEASURES.find(m => m.id === id);
    if (M) set(legend, h('b', M.name), spinner());
    await ready;
    if (run !== paint) return;
    if (map.getLayer('choro')) {
      map.removeLayer('choro');
      map.removeSource('choro');
    }
    if (!M) return;
    try {
      const v = await M.load(),
        shapes = M.states ? (await snap('states')).data : await countries();
      if (run !== paint) return;
      const key = c => (M.states ? c.n : code3(c)),
        // only places that can be coloured take part in the classes
        vals = [...new Set(shapes.map(key))]
          .map(k => v.get(k))
          .filter(Number.isFinite)
          .sort((a, b) => a - b),
        // classes with about the same number of countries. Equal limits are taken once: half the world has 100% electricity
        q = [...new Set([1, 2, 3, 4, 5].map(i => vals[Math.floor((vals.length * i) / 6)]))].filter(t => t > vals[0]),
        colors = q.length ? [...q, 0].map((_, i) => RAMP[Math.round((i * (RAMP.length - 1)) / q.length)]) : [RAMP[3]],
        color = x => (Number.isFinite(x) ? colors[q.filter(t => x >= t).length] : '#00000000');
      if (!vals.length) throw new Error('No figures came with this.');
      map.addSource('choro', {
        type: 'geojson',
        data: collect(
          shapes.map((c, i) => ({
            type: 'Feature',
            geometry: { type: c.t, coordinates: c.g },
            properties: { i, c: color(v.get(key(c))) },
          })),
        ),
      });
      map.addLayer(
        {
          id: 'choro',
          type: 'fill',
          source: 'choro',
          paint: {
            'fill-color': ['get', 'c'],
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.78, 9, 0.25],
            'fill-outline-color': '#0b0f1a',
          },
        },
        'slot-area',
      );
      S.choro = { M, v, shapes, key };
      const f = M.fmt,
        words = i =>
          !q.length
            ? f(vals[0])
            : i === 0
              ? `Under ${f(q[0])}`
              : i === q.length
                ? `${f(q[i - 1])} or more`
                : `${f(q[i - 1])} to ${f(q[i])}`;
      set(
        legend,
        h('b', M.name),
        h(
          'ul',
          { class: 'classes' },
          colors.map((c, i) => h('li', h('i', { style: { background: c } }), words(i))),
        ),
        h(
          'div',
          { class: 'fine' },
          `${plural(vals.length, 'place')}, from ${f(vals[0])} to ${f(vals.at(-1))}.${v.years ? ` Figures of ${v.years}.` : ''} Uncoloured: no figure. `,
          link(M.source, M.url),
        ),
      );
    } catch (e) {
      if (run !== paint) return;
      set(
        legend,
        h('b', M.name),
        h('p', { class: 'err' }, `Could not load: ${e.message}`),
        btn('Try again', () => paintCountries(id), 'sm'),
      );
    }
  }
  const chooseMeasure = id => {
    put('measure.' + S.module, id || '');
    return paintCountries(id);
  };

  /* ---- how the map looks ---- */
  async function looks() {
    await ready;
    const L = S.looks,
      vis = (id, v) => map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none');
    vis('sat', L.sat);
    vis('shade', L.shade);
    vis('b3d', L.b3d);
    for (const i of ['n-road', 'n-place', 'n-country']) vis(i, L.names);
    map.setTerrain(L.terrain ? { source: 'dem', exaggeration: 1.3 } : null);
    night();
    put('looks', L);
  }
  function night() {
    if (!S.looks.daynight) return D.drop('night-sky');
    const s = sun(Date.now(), 0, 0),
      R = Math.PI / 180,
      dec = Math.abs(s.dec) < 0.3 ? 0.3 : s.dec,
      edge = [];
    for (let x = -180; x <= 180; x += 2) edge.push([x, Math.atan(-Math.cos((x - s.sublon) * R) / Math.tan(dec * R)) / R]);
    const pole = dec > 0 ? -89.9 : 89.9;
    for (let x = 180; x >= -180; x -= 10) edge.push([x, pole]);
    edge.push(edge[0]);
    D.single(
      'night-sky',
      [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [edge] }, properties: {} }],
      { type: 'fill', paint: { 'fill-color': '#02040c', 'fill-opacity': 0.58 } },
      'slot-line',
    );
  }

  /* ---- left: layers ---- */
  const rows = {};
  let pick;
  const saveOn = () => put('on.' + S.module, [...S.on]);
  const side = h('div', { class: 'side l' }),
    right = h('div', { class: 'side r' }),
    boardEl = h('div', { class: 'board', hidden: true });
  el.append(side, right, boardEl);
  /** What stands under a layer's name: what it is, how old it is, and what is missing from it. */
  function about(l) {
    if (!S.on.has(l.id)) return l.note || '';
    const s = S.state[l.id] || {},
      d = shown(l.id);
    if (s.needs) return s.needs;
    if (s.err || s.viewErr) return `Could not load: ${s.err || s.viewErr}`;
    if (s.far) return 'Move closer to load this.';
    return [
      s.stale && `Could not refresh (${s.stale})${s.since ? `, showing what came ${ago(s.since)}` : ''}`,
      l.note,
      d?.note !== l.note && d?.note,
      d?.asOf && `Data from ${dated(d.asOf)}`,
      d?.mode === 'copy' && d.updated && `Copy from ${ago(d.updated)}`,
      d?.part,
      d?.left > 0 && `${num(d.left)} more ${d.leftWhy || 'without a position'}`,
      d?.cut && `Only the first ${num(d.n)} are shown, move closer for the rest`,
    ]
      .filter(Boolean)
      .map(t => t.replace(/\.$/, ''))
      .join('. ');
  }
  function layerRow(l) {
    const inp = h('input', { type: 'checkbox', checked: S.on.has(l.id), onchange: () => turn(l.id, inp.checked) }),
      c = h('span', { class: 'c' }),
      sub = h('span', { class: 'sub' }),
      under = h('div', { class: 'layunder' });
    let was = '';
    rows[l.id] = () => {
      const s = S.state[l.id] || {},
        on = S.on.has(l.id),
        d = on && shown(l.id),
        err = on && (s.err || s.viewErr),
        bad = err || (on && s.stale);
      inp.checked = on;
      c.textContent = !on
        ? ''
        : err
          ? 'failed'
          : s.busy && !d
            ? 'loading'
            : !d
              ? ''
              : d.text || num(d.total ?? d.n) + (s.near && !d.whole && LAYERS[l.id].load ? ' here' : '');
      sub.className = 'sub' + (bad ? ' err' : '');
      sub.textContent = about(l);
      // buttons and colour keys are only made anew when they change, so that the keyboard does not lose its place
      const now = [on && l.key && 'key', on && s.needs && 'needs', err && 'err'].filter(Boolean).join();
      if (now !== was) {
        was = now;
        set(
          under,
          now.includes('key') &&
            h(
              'ul',
              { class: 'key', 'aria-label': 'Colours of ' + l.name },
              l.key.map(([k, t]) => h('li', h('i', { style: { background: k } }), t)),
            ),
          now.includes('needs') && btn('Open Settings', () => dispatchEvent(new Event('hb:settings')), 'sm'),
          now.includes('err') &&
            btn('Try again', () => (LAYERS[l.id].load && !S.data[l.id] ? turn(l.id, true, true) : inView(l.id, true)), 'sm', {
              'aria-label': 'Try again: ' + l.name,
            }),
        );
      }
      counts[l.group]?.();
    };
    rows[l.id]();
    return h(
      'div',
      { style: { '--lc': l.color } },
      h('label', { class: 'lay' }, inp, h('span', { class: 'n' }, l.name), c, sub),
      under,
    );
  }
  const counts = {};
  function layerPanel() {
    for (const k in rows) delete rows[k];
    for (const k in counts) delete counts[k];
    const M = MODULES[S.module];
    const grp = g => {
      const cnt = h('span', { class: 'cnt' }),
        body = h(
          'details',
          { class: 'grp', open: g.layers.some(l => S.on.has(l.id)) || M.groups.length < 4 },
          h('summary', g.name, cnt),
          g.layers.map(layerRow),
        );
      counts[g.id] = () => {
        const n = g.layers.filter(l => S.on.has(l.id)).length;
        cnt.textContent = n ? n + ' on' : '';
      };
      counts[g.id]();
      return body;
    };
    pick = h(
      'select',
      { onchange: () => chooseMeasure(pick.value), 'aria-label': 'Colour countries by' },
      h('option', { value: '' }, 'No colours'),
      MEASURES.map(m => h('option', { value: m.id }, m.name)),
    );
    pick.value = S.measure || '';
    set(
      side,
      panel(
        'Layers',
        [
          GROUPS.filter(g => M.groups.includes(g.id)).map(grp),
          h(
            'details',
            { class: 'grp', open: !!S.measure },
            h('summary', 'Countries'),
            h('p', { class: 'fine' }, 'Colour every country by one measure.'),
            pick,
            h('div', { style: { height: '9px' } }),
          ),
          h(
            'details',
            { class: 'grp' },
            h('summary', 'Map look'),
            LOOKS.map(([id, n]) => {
              const i = h('input', {
                type: 'checkbox',
                checked: S.looks[id],
                onchange: () => {
                  S.looks[id] = i.checked;
                  looks();
                },
              });
              return h('label', { class: 'lay', style: { '--lc': '#e9e4d8' } }, i, h('span', { class: 'n' }, n));
            }),
          ),
          h(
            'details',
            { class: 'grp' },
            h('summary', 'What is not here, and why'),
            NOTYET.map(([a, b]) =>
              h('p', { style: { padding: '4px 0' } }, h('b', a), h('span', { class: 'fine', style: { display: 'block' } }, b)),
            ),
          ),
        ],
        {
          id: 'layers',
          cls: 'fill',
          actions: btn(
            'Turn all off',
            () => {
              [...S.on].forEach(i => turn(i, false));
              chooseMeasure('');
            },
            'sm ghost',
            { title: 'Turn off every layer and the country colours' },
          ),
        },
      ),
    );
  }

  /* ---- right: selected, happening now, in this area ---- */
  const selB = h('div'),
    feedB = h('div'),
    area = areaPanel(S, shown, (id, d, i) => {
      const at = spotOf(d, i);
      choose({ id, d, i });
      map.easeTo({ center: at });
    });
  const selP = panel('Selected', selB, { id: 'sel', actions: btn('Clear', () => select(null), 'sm ghost') }),
    feedP = panel('Happening now', feedB, { id: 'feed', cls: 'grow2' }),
    areaP = panel('In this area', area.el, { id: 'area' });
  right.append(selP, feedP, areaP);
  const spotOf = (d, i) => [d.lon[i], d.lat[i]];
  const pin = at =>
    D.single('pin', at ? [D.point(at, {})] : [], {
      type: 'circle',
      paint: { 'circle-radius': 15, 'circle-color': '#0000', 'circle-stroke-color': '#ff8552', 'circle-stroke-width': 3 },
    });
  function trail(t) {
    const seg = [[]];
    (t || []).forEach((p, i) => {
      if (i && Math.abs(p[0] - t[i - 1][0]) > 180) seg.push([]);
      seg.at(-1).push(p);
    });
    const coordinates = seg.filter(s => s.length > 1);
    D.single(
      'track',
      coordinates.length ? [{ type: 'Feature', geometry: { type: 'MultiLineString', coordinates }, properties: {} }] : [],
      { type: 'line', paint: { 'line-color': '#d6e4ff', 'line-width': 1.6, 'line-dasharray': [2, 2] } },
    );
  }
  let stopPicture, parts; // the pieces of the panel that change while an item stays selected
  /**
   * Shows one item. at: [lon, lat]. quiet: the same item with newer facts, so nothing opens, scrolls or loses the keyboard.
   * from: { layer, key } so that a moving thing can be found again. spot: everything at the same place, to pick from.
   */
  function select(d, at, { quiet, from, spot } = {}) {
    S.sel = d;
    S.at = at;
    ready.then(() => S.sel === d && pin(at));
    if (d && quiet && parts) return parts.fill(d);
    stopPicture?.();
    stopPicture = parts = null;
    S.from = from;
    ready.then(() => S.sel === d && trail(typeof d?.track === 'function' ? d.track() : d?.track));
    if (!d) {
      set(
        selB,
        h('p', { class: 'note' }, 'Click anything on the map to see what it is. Click an empty spot for the place itself.'),
      );
      return;
    }
    selP.show();
    const title = h('h3', { class: 'seltitle' }),
      sub = h('p', { class: 'note' }),
      list = h('div'),
      extra = h('div');
    parts = {
      fill(x) {
        const p = S.at;
        title.textContent = x.title;
        sub.textContent = x.sub || '';
        set(
          list,
          facts([
            ...(x.facts || []),
            x.source && ['Source', x.source],
            x.layer && ['Source', x.layer],
            p && ['Position', p[1].toFixed(5) + ', ' + p[0].toFixed(5)],
          ]),
        );
        set(extra, x.extra);
      },
    };
    parts.fill(d);
    set(
      selB,
      title,
      sub,
      d.img && camera(d),
      d.embed &&
        h('iframe', {
          src: d.embed,
          title: d.title,
          allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
          allowfullscreen: true,
          class: 'selvideo',
        }),
      list,
      d.spark &&
        lineChart({ series: [{ name: 'Ships a day', color: 'var(--c1)', points: d.spark }], height: 120, label: 'Ships a day' }),
      d.text && h('p', { class: 'note', style: { whiteSpace: 'pre-line', margin: '6px 0' } }, d.text),
      extra,
      h(
        'div',
        { class: 'row', style: { marginTop: '9px' } },
        at && btn('Go closer', () => map.flyTo({ center: S.at, zoom: Math.max(map.getZoom() + 2, d.zoomTo || 14) }), 'sm'),
        d.board && btn('Show readings', () => S.openBoard(d.board[0], d.board[1]), 'sm'),
        btn('Look into this', () => investigate(S.sel, S.at), 'sm', { title: 'Add it to the investigation chart' }),
        at && btn('Copy position', () => copy(S.at[1].toFixed(6) + ', ' + S.at[0].toFixed(6)), 'sm'),
      ),
      d.links?.length &&
        h(
          'div',
          { class: 'col', style: { marginTop: '9px', gap: '3px' } },
          d.links.map(l => l[1] && link(l[0], l[1])),
        ),
      spot?.length > 1 && others(spot, from),
    );
    if (compact()) sheet('details');
  }
  /* Things on top of each other can only be clicked one at a time, so the rest are listed. */
  function others(spot, from) {
    const same = o => o.id === from?.layer && o.i === from.i;
    return h(
      'div',
      { class: 'atspot' },
      h('h3', `${spot.length - 1} more at this spot`),
      h(
        'ul',
        { class: 'list' },
        spot
          .filter(o => !same(o))
          .map(o => {
            const x = o.d.get(o.i);
            return h(
              'li',
              h(
                'button',
                { type: 'button', class: 'item', onclick: () => choose(o, S.at, spot) },
                h('span', { class: 't' }, x.title),
                h('span', { class: 's' }, [LAYERS[o.id].name, x.kind !== x.title && x.kind].filter(Boolean).join(', ')),
              ),
            );
          }),
      ),
    );
  }
  /** A camera's picture, looked at again every 20 seconds while it is on screen. */
  function camera(d) {
    const img = h('img', { class: 'camimg', src: fresh(d), alt: 'Picture from ' + d.title, referrerpolicy: 'no-referrer' }),
      none = h('p', { class: 'fine', hidden: true }, 'The camera is not sending a picture right now.');
    img.onerror = () => ((img.hidden = true), (none.hidden = false));
    img.onload = () => ((img.hidden = false), (none.hidden = true));
    if (d.liveImg)
      stopPicture = whileShown(selB, 20e3, () => {
        if (selB.checkVisibility?.() ?? true) img.src = fresh(d);
      });
    return h(
      'div',
      { style: { margin: '8px 0' } },
      img,
      none,
      d.liveImg && h('p', { class: 'fine' }, 'Newest picture. Checks again every 20 seconds.'),
    );
  }
  const fresh = d => (d.liveImg ? d.img + (d.img.includes('?') ? '&' : '?') + 't=' + Math.floor(Date.now() / 1e4) : d.img);
  const described = (id, d, i) => ({
    ...d.get(i),
    layer: `${d.source || LAYERS[id].name}${d.updated && d.mode === 'copy' ? ', copy from ' + ago(d.updated) : ''}`,
  });
  const choose = ({ id, d, i }, at = spotOf(d, i), spot) =>
    select(described(id, d, i), at, { from: { layer: id, i, key: d.id?.(i) }, spot });
  /* After a refresh: a satellite, ship or aircraft that is selected moves on, and the panel with it. */
  function follow(id) {
    const f = S.from,
      d = shown(id);
    if (!S.sel || f?.layer !== id || f.key == null || !d?.moves) return;
    for (let i = 0; i < d.n; i++) if (d.id(i) === f.key) return select(described(id, d, i), spotOf(d, i), { quiet: true });
    select({ ...S.sel, sub: 'Not in the newest data. This is where it was last.' }, S.at, { quiet: true });
  }
  async function investigate(d, at) {
    const m = await import('../inv/desk.js');
    const [kind, label] = d.send || ['place', d.placeName || d.title];
    await m.sendToGraph(kind, label, {
      ...(at && kind === 'place' ? { lat: at[1], lon: at[0] } : {}),
      from: 'the map',
      note: [d.title, d.sub].filter(Boolean).join('. '),
    });
    location.hash = '#/investigate/graph';
  }
  S.select = select;

  async function place(lng, lat) {
    await countries().catch(() => {});
    const c = countryAt(lat, lng),
      d = {
        title: c?.n || 'Open water',
        placeName: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        sub: 'This spot on the map',
        facts: [],
      },
      again = () => S.sel === d && select(d, [lng, lat], { quiet: true });
    const { M, v, shapes, key } = S.choro || {};
    if (M && !M.states && c) d.facts.push([M.name, v.has(key(c)) ? M.fmt(v.get(key(c))) : 'No figure']);
    if (M?.states) {
      const f = map.queryRenderedFeatures(map.project([lng, lat]), { layers: ['choro'] })[0];
      if (f) {
        const s = shapes[f.properties.i];
        d.title = s.n;
        d.facts.push([M.name, v.has(s.n) ? M.fmt(v.get(s.n)) : 'No figure']);
      }
    }
    const s = sun(Date.now(), lat, lng);
    d.facts.push(['Sun', s.alt > 0 ? `Up, ${s.alt.toFixed(0)}° high` : s.alt > -6 ? 'Twilight' : 'Night']);
    d.extra = spinner('Looking up the weather…');
    select(d, [lng, lat]);
    say(`Selected: ${d.title}.`);
    const weather = get(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&current=temperature_2m,wind_speed_10m,weather_code,precipitation&timezone=auto`,
      { src: 'Open-Meteo', ttl: 9e5 },
    ).catch(() => null);
    const near = await nearestCity(lat, lng).catch(() => null);
    if (near) {
      d.facts.unshift(['Nearest city', `${near.name}, ${near.d.toFixed(0)} km`]);
      if (near.d < 30) d.placeName = near.name;
      again();
    }
    const w = await weather;
    if (w?.current)
      d.facts.push(
        ['Weather', `${w.current.temperature_2m} °C, wind ${w.current.wind_speed_10m} km/h`],
        ['Local time', new Date(Date.now() + w.utc_offset_seconds * 1e3).toISOString().slice(11, 16)],
      );
    else d.facts.push(['Weather', 'Did not load']);
    d.extra = null;
    again();
  }

  /* ---- pointer and keyboard ---- */
  function under(pt, pad) {
    const ls = map
      .getStyle()
      .layers.filter(l => /^[LV]-/.test(l.id) && l.type !== 'raster' && !l.id.endsWith('-n'))
      .map(l => l.id);
    if (!ls.length) return [];
    const seen = new Set(),
      flat = f => (f.geometry.type === 'Point' ? 0 : 1);
    return map
      .queryRenderedFeatures(
        [
          [pt.x - pad, pt.y - pad],
          [pt.x + pad, pt.y + pad],
        ],
        { layers: ls },
      )
      .sort((a, b) => flat(a) - flat(b))
      .filter(f => {
        const k = f.layer.source + (f.properties.i ?? 'c' + f.properties.cluster_id);
        return !seen.has(k) && seen.add(k);
      });
  }
  const itemOf = f => {
    const id = f.layer.source.slice(2),
      d = f.layer.source[0] === 'V' ? S.viewData[id] : S.data[id];
    return { id, d, i: f.properties.i };
  };
  async function openCluster(f) {
    const src = map.getSource(f.layer.source),
      { cluster_id: c, point_count: n } = f.properties,
      { id, d } = itemOf(f);
    if (n <= 300 && !d?.weight) {
      // records placed in the middle of the same town never come apart, however close one moves
      const l = await src.getClusterLeaves(c, 300, 0),
        [x, y] = l[0].geometry.coordinates;
      if (l.every(p => Math.abs(p.geometry.coordinates[0] - x) < 1e-5 && Math.abs(p.geometry.coordinates[1] - y) < 1e-5)) {
        const spot = l.map(p => ({ id, d, i: p.properties.i }));
        return choose(spot[0], undefined, spot);
      }
    }
    const z = await src.getClusterExpansionZoom(c);
    map.easeTo({ center: f.geometry.coordinates, zoom: Math.max(z, map.getZoom() + 1.5) });
  }
  function press(pt, at, pad) {
    if (tool.on) return tool.click(at);
    const found = under(pt, pad),
      f = found[0];
    if (!f) return place(at.wrap().lng, at.lat);
    if (f.properties.cluster) return openCluster(f);
    const spot = found
        .filter(x => !x.properties.cluster)
        .slice(0, 60)
        .map(itemOf)
        .filter(o => o.d),
      o = spot[0];
    if (!o) return;
    choose(o, o.d.type === 'points' ? undefined : [at.lng, at.lat], spot);
    say(`Selected: ${S.sel.title}. ${S.sel.sub || ''}${spot.length > 1 ? `. ${spot.length - 1} more at this spot.` : ''}`);
  }
  map.on('click', e => press(e.point, e.lngLat, matchMedia('(pointer: coarse)').matches ? 12 : 6));
  const canvas = map.getCanvas();
  canvas.setAttribute(
    'aria-label',
    'World map. Arrow keys move it, plus and minus change the distance, Enter tells what is in the middle, N lists what is nearest to the middle.',
  );
  // an open board pushes the map's middle up, so the mark goes where Enter really asks
  const cross = el.querySelector('.cross');
  const aim = () => {
    const { x, y } = map.project(map.getCenter());
    cross.style.left = x + 'px';
    cross.style.top = y + 'px';
  };
  map.on('move', aim);
  canvas.addEventListener('focus', aim);
  canvas.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const c = map.getCenter();
    if (e.key === 'Enter') {
      e.preventDefault();
      press(map.project(c), c, 18);
    } else if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      areaP.show();
      if (compact()) sheet('details');
      area.list();
    }
  });
  let last;
  map.on('mousemove', e => {
    if (matchMedia('(hover:none)').matches || tool.on) return void (hint.hidden = true);
    const f = under(e.point, 3)[0];
    canvas.style.cursor = f ? 'pointer' : '';
    if (!f) {
      hint.hidden = true;
      last = null;
      return;
    }
    const k = f.layer.source + (f.properties.i ?? 'c' + f.properties.cluster_id);
    if (k !== last) {
      last = k;
      const { id, d, i } = itemOf(f);
      if (f.properties.cluster)
        set(
          hint,
          `${num(d?.weight ? f.properties.w : f.properties.point_count)} ${LAYERS[id].name.toLowerCase()}. Click to move closer.`,
        );
      else if (d) {
        const x = d.get(i);
        set(
          hint,
          h('b', x.title),
          x.sub && h('div', { class: 'fine' }, x.sub),
          x.liveImg && h('img', { src: fresh(x), alt: '', referrerpolicy: 'no-referrer' }),
        );
      }
    }
    hint.hidden = false;
    const r = box.getBoundingClientRect();
    hint.style.left = Math.min(e.point.x + 14, r.width - 260) + 'px';
    hint.style.top = (e.point.y > r.height * 0.6 ? e.point.y - hint.offsetHeight - 10 : e.point.y + 14) + 'px';
  });
  map.on('mouseout', () => {
    hint.hidden = true;
  });
  map.on('moveend', () => {
    const c = map.getCenter().wrap();
    put('camera', { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() });
    cones();
    area.draw();
  });
  map.on(
    'moveend',
    debounce(() => {
      for (const id of S.on) if (LAYERS[id].view) inView(id);
      if (document.activeElement === canvas) {
        const c = map.getCenter().wrap(),
          there = countryAt(c.lat, c.lng)?.n || 'open water';
        say(`Middle of the map: ${there}, ${c.lat.toFixed(1)}, ${c.lng.toFixed(1)}. ${plural(area.count(), 'item')} in view.`);
      }
    }, 600),
  );
  // Lines are counted from the finished picture
  map.on('idle', () => {
    if ([...S.on].some(id => shown(id)?.type === 'lines')) area.draw();
  });

  /* ---- happening now ---- */
  let feedFor, feedKey;
  async function showFeed() {
    const id = S.module;
    if (feedFor !== id) {
      feedFor = id;
      feedKey = null;
      set(feedB, spinner());
    }
    try {
      const { items, failed } = await feed(id);
      if (S.module !== id) return;
      const l = items.slice(0, 60),
        k = l.map(x => x.title).join() + failed,
        line = x => [
          h('span', { class: 't' }, x.title),
          h('span', { class: 's' }, [x.source, ago(x.at)].filter(Boolean).join(', ')),
        ];
      // a list somebody is walking through with the keyboard stays as it is until it has really changed
      if (k === feedKey && feedB.contains(document.activeElement)) return;
      feedKey = k;
      set(
        feedB,
        failed.length > 0 && h('p', { class: 'fine err' }, `Did not load, so missing from this list: ${failed.join(', ')}.`),
        l.length
          ? h(
              'ul',
              { class: 'list' },
              l.map(x =>
                h(
                  'li',
                  x.lat != null
                    ? h(
                        'button',
                        {
                          type: 'button',
                          class: 'item',
                          onclick: () => {
                            select({ ...x, facts: [['When', when(x.at)], ...(x.facts || [])] }, [x.lon, x.lat]);
                            map.flyTo({ center: [x.lon, x.lat], zoom: Math.max(map.getZoom(), 4.5) });
                          },
                        },
                        line(x),
                      )
                    : link(line(x), x.links?.[0]?.[1], { class: 'item' }),
                ),
              ),
            )
          : h('p', { class: 'note' }, 'Nothing new.'),
      );
    } catch (e) {
      if (S.module !== id) return;
      feedKey = null;
      set(feedB, h('p', { class: 'err' }, e.message), btn('Try again', showFeed, 'sm'));
    }
  }
  whileShown(el, 3e5, showFeed);

  /* ---- boards ---- */
  const pad = () => {
    if (!compact())
      map.easeTo({
        padding: { top: 0, left: 0, right: 0, bottom: el.classList.contains('boardopen') ? box.clientHeight * 0.44 : 0 },
        duration: 400,
      });
  };
  let visit = new AbortController(); // stops what the boards of the view just left were still doing
  S.openBoard = (tab, arg) => {
    const list = BOARDS[S.module],
      { signal } = visit;
    boardEl.hidden = !list;
    setTimeout(pad);
    el.classList.toggle('boardopen', !!list);
    boardBtn.hidden = true;
    if (!list) return;
    const full = v => {
      boardEl.classList.toggle('full', v ?? !boardEl.classList.contains('full'));
      return boardEl.classList.contains('full');
    };
    boardEl.replaceChildren(
      list({
        S,
        map,
        tab,
        arg,
        signal,
        alive: () => !signal.aborted,
        /** Moves the map from a board: a board that fills the screen makes room first. */
        go: (at, zoom) => {
          full(false);
          sheet('');
          map.flyTo({ center: at, zoom: Math.max(map.getZoom(), zoom || 0) });
        },
        sheet,
        full,
        hide: () => {
          boardEl.hidden = true;
          el.classList.remove('boardopen');
          boardBtn.hidden = false;
          pad();
        },
      }),
    );
    if (compact() && tab) sheet('board');
  };
  const boardBtn = btn('Show board', () => S.openBoard(), 'sm boardbtn', { hidden: true });
  el.append(boardBtn);

  /* ---- phone sheets ---- */
  const mt = h(
    'div',
    { class: 'mobtabs' },
    [
      ['layers', 'Layers'],
      ['', 'Map'],
      ['details', 'Details'],
      ['board', 'Board'],
    ].map(([k, n]) => h('button', { type: 'button', 'data-k': k, onclick: () => sheet(k) }, n)),
  );
  el.append(mt);
  function sheet(k) {
    el.dataset.sheet = k;
    mt.querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.k === k);
      b.hidden = b.dataset.k === 'board' && !BOARDS[S.module];
    });
    if (k === 'board' && boardEl.hidden) S.openBoard();
  }

  /* ---- printing ---- */
  // The map's canvas is emptied after every frame, so paper would get a blank box. A copy of the picture stands in for it.
  let paper;
  addEventListener('beforeprint', () => {
    if (!el.isConnected) return;
    map.redraw();
    paper?.remove();
    paper = h('canvas', { class: 'paper', width: canvas.width, height: canvas.height });
    paper.getContext('2d').drawImage(canvas, 0, 0);
    box.append(paper);
  });
  addEventListener('afterprint', () => {
    paper?.remove();
    paper = null;
  });

  /* ---- public ---- */
  S.setModule = async id => {
    if (S.module === id) return;
    visit.abort();
    visit = new AbortController();
    const { signal } = visit,
      old = [...S.on],
      M = MODULES[id],
      want = new Set(pref('on.' + id, M.on).filter(i => LAYERS[i]));
    S.module = id;
    for (const i of old) if (!want.has(i)) turn(i, false, true);
    S.on = want;
    S.measure = pref('measure.' + id, M.measure || '') || null;
    boardEl.classList.remove('full');
    if (tool.on) tool.toggle(false);
    layerPanel();
    S.openBoard();
    select(null);
    sheet('');
    showFeed();
    await ready;
    if (signal.aborted) return;
    paintCountries(S.measure);
    const fresh = [...want].filter(i => !S.data[i] && !S.viewData[i]);
    for (const i of fresh) note(i, { busy: true });
    // small files first, so that something is on the map soon; the large ones follow one after the other
    await Promise.race([
      Promise.all(fresh.filter(i => !LAYERS[i].heavy).map(i => turn(i, true, true))),
      new Promise(r => setTimeout(r, 6000)),
    ]);
    for (const i of fresh.filter(i => LAYERS[i].heavy)) if (!signal.aborted && S.on.has(i)) await turn(i, true, true);
  };
  S.toggleSides = () => el.classList.toggle('sidehid');
  S.reset = () => map.flyTo(start());
  S.go = p => {
    select({ title: p.name, sub: p.sub, facts: [p.pop && ['Population', num(p.pop)]].filter(Boolean), placeName: p.name }, [
      p.lon,
      p.lat,
    ]);
    if (p.box && p.box[2] - p.box[0] < 300)
      map.fitBounds(
        [
          [p.box[0], p.box[1]],
          [p.box[2], p.box[3]],
        ],
        { padding: 60 },
      );
    else map.flyTo({ center: [p.lon, p.lat], zoom: p.zoom || 11, pitch: p.zoom >= 14 ? 55 : 0 });
  };
  /** Loads a layer again, turning it on when it is off. For boards that change what a layer holds. */
  S.redraw = id => (S.on.has(id) ? refresh(id).then(area.draw) : turn(id, true));
  new ResizeObserver(() => requestAnimationFrame(() => map.resize())).observe(box);
  looks();
  select(null);
  return S;
}
