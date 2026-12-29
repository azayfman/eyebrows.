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
  copy,
  toast,
  debounce,
  spinner,
  plural,
  regionName,
  $,
} from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { GROUPS, LAYERS, MODULES, MEASURES, NOTYET } from './layers.js';
import { countries, countryAt, km, dest, findPlaces, nearestCity, sun, cities } from '../core/geo.js';
import { lineChart, countBy } from '../core/charts.js';
import { get, snap } from '../core/net.js';
import { feed } from './feed.js';
import { BOARDS } from './boards.js';

maplibregl.setWorkerUrl(new URL('../../vendor/maplibre-gl-worker.mjs', import.meta.url).href);
export { maplibregl };
export const DEM = {
  type: 'raster-dem',
  tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
  encoding: 'terrarium',
  tileSize: 256,
  maxzoom: 14,
  attribution: 'Elevation: Mapzen, AWS',
};
export const SATELLITE = {
  type: 'raster',
  tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
  tileSize: 256,
  maxzoom: 19,
  attribution: 'Imagery: Esri, Maxar, Earthstar Geographics',
};
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']];
export function baseStyle({ globe = true } = {}) {
  const V = { source: 'osm', type: 'line' },
    road = (id, cls, w, color, minzoom) => ({
      ...V,
      id,
      'source-layer': 'transportation',
      minzoom,
      filter: ['match', ['get', 'class'], cls, true, false],
      paint: {
        'line-color': color,
        'line-opacity': 0.55,
        'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 6, w / 5, 12, w, 18, w * 9],
      },
    });
  return {
    version: 8,
    projection: { type: globe ? 'globe' : 'mercator' },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sky: {
      'sky-color': '#0b1630',
      'horizon-color': '#39507f',
      'fog-color': '#0b0f1a',
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 5, 0.7, 8, 0],
    },
    sources: { sat: SATELLITE, osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }, dem: DEM },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#182238' } },
      { id: 'water', source: 'osm', 'source-layer': 'water', type: 'fill', paint: { 'fill-color': '#0c1424' } },
      {
        id: 'sat',
        source: 'sat',
        type: 'raster',
        paint: { 'raster-saturation': -0.25, 'raster-brightness-max': 0.88, 'raster-contrast': 0.06 },
      },
      {
        id: 'shade',
        source: 'dem',
        type: 'hillshade',
        layout: { visibility: 'none' },
        paint: { 'hillshade-exaggeration': 0.6, 'hillshade-shadow-color': '#000', 'hillshade-highlight-color': '#fff' },
      },
      { id: 'slot-raster', type: 'background', layout: { visibility: 'none' } },
      { id: 'slot-area', type: 'background', layout: { visibility: 'none' } },
      road('r3', ['minor', 'service', 'track'], 0.5, '#c9d2e6', 14),
      road('r2', ['secondary', 'tertiary'], 0.8, '#dfe5f2', 11),
      road('r1', ['motorway', 'trunk', 'primary'], 1.3, '#f3dfb7', 7),
      {
        ...V,
        id: 'border',
        'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: {
          'line-color': '#f2ead8',
          'line-opacity': 0.5,
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 8, 1.4],
        },
      },
      {
        ...V,
        id: 'border4',
        'source-layer': 'boundary',
        minzoom: 4,
        filter: ['==', ['get', 'admin_level'], 4],
        paint: { 'line-color': '#f2ead8', 'line-opacity': 0.28, 'line-width': 0.8, 'line-dasharray': [3, 2] },
      },
      {
        id: 'b3d',
        source: 'osm',
        'source-layer': 'building',
        type: 'fill-extrusion',
        minzoom: 13.5,
        paint: {
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], 6],
            0,
            '#38435f',
            60,
            '#55648c',
            250,
            '#8c9cc7',
          ],
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.82,
        },
      },
      { id: 'slot-line', type: 'background', layout: { visibility: 'none' } },
      {
        id: 'n-road',
        source: 'osm',
        'source-layer': 'transportation_name',
        type: 'symbol',
        minzoom: 13.5,
        layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': 11 },
        paint: { 'text-color': '#e9e4d8', 'text-halo-color': '#0b0f1a', 'text-halo-width': 1.4 },
      },
      {
        id: 'n-place',
        source: 'osm',
        'source-layer': 'place',
        type: 'symbol',
        minzoom: 4,
        filter: ['match', ['get', 'class'], ['city', 'town', 'village', 'suburb'], true, false],
        layout: {
          'text-field': NAME,
          'text-font': ['Noto Sans Regular'],
          'text-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            ['match', ['get', 'class'], 'city', 11, 9],
            12,
            ['match', ['get', 'class'], 'city', 18, 'town', 14, 11],
          ],
          'symbol-sort-key': ['get', 'rank'],
          'text-max-width': 8,
        },
        paint: { 'text-color': '#f4efe3', 'text-halo-color': '#0b0f1acc', 'text-halo-width': 1.5 },
      },
      {
        id: 'n-country',
        source: 'osm',
        'source-layer': 'place',
        type: 'symbol',
        maxzoom: 7,
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': NAME,
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 1, 9, 5, 16],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.1,
          'symbol-sort-key': ['get', 'rank'],
          'text-max-width': 7,
        },
        paint: { 'text-color': '#fffaf0', 'text-halo-color': '#0b0f1acc', 'text-halo-width': 1.6 },
      },
    ],
  };
}
const LOOKS = [
  ['sat', 'Satellite photo', true],
  ['daynight', 'Day and night', false],
  ['terrain', '3D mountains', false],
  ['shade', 'Elevation shading', false],
  ['b3d', '3D buildings', true],
  ['names', 'Place names', true],
];
const RAMP = ['#16374a', '#1c5a6b', '#248087', '#3aa79b', '#74cdb0', '#c9f2d0'];

let V; // the one map view
export function worldView() {
  return (V ||= build());
}
export const theMap = () => V?.map;

function build() {
  const box = h('div', { class: 'canvas' }),
    hint = h('div', { class: 'hint', hidden: true });
  const el = h('div', { class: 'mapview', 'data-sheet': '' }, box, hint);
  const start = pref('camera', { center: [-32, 28], zoom: innerWidth < 860 ? 0.9 : 1.75, pitch: 0, bearing: 0 });
  const map = new maplibregl.Map({
    container: box,
    style: baseStyle(),
    ...start,
    maxPitch: 75,
    attributionControl: { compact: true },
    canvasContextAttributes: { preserveDrawingBuffer: false },
  });
  if (innerWidth < 861)
    map.once('load', () => box.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')); // folds to its (i) button on phones
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({}), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 110 }), 'bottom-left');
  map.on('error', e => console.debug('map:', e.error?.message));
  const S = {
    el,
    map,
    module: null,
    on: new Set(),
    data: {},
    viewData: {},
    state: {},
    looks: { ...Object.fromEntries(LOOKS.map(l => [l[0], l[2]])), ...pref('looks', {}) },
    measure: null,
  };
  const ready = new Promise(r => map.on('load', r));

  /* ---- drawing ---- */
  const src = (id, spec) => {
    const s = map.getSource(id);
    if (s && spec.type === 'geojson') {
      s.setData(spec.data);
      return;
    }
    if (!s) map.addSource(id, spec);
  };
  const drop = id => {
    for (const l of map.getStyle().layers.filter(l => l.source === id)) map.removeLayer(l.id);
    if (map.getSource(id)) map.removeSource(id);
  };
  const fc = d => ({
    type: 'FeatureCollection',
    features: Array.from({ length: d.n }, (_, i) => {
      const p = { i };
      if (d.colors) p.c = d.colors[i];
      if (d.size) p.s = d.size[i];
      if (d.weight) p.w = d.weight[i];
      if (d.arrows) {
        p.r = d.arrows[i][0];
        p.z = d.arrows[i][1];
      }
      return { type: 'Feature', geometry: { type: 'Point', coordinates: [d.lon[i], d.lat[i]] }, properties: p };
    }),
  });
  function icon(name, color) {
    const id = name + color;
    if (map.hasImage(id)) return id;
    const c = document.createElement('canvas');
    c.width = c.height = 44;
    const g = c.getContext('2d');
    g.translate(22, 22);
    g.lineJoin = 'round';
    g.beginPath();
    if (name === 'plane')
      for (const [x, y] of [
        [0, -17],
        [3, -6],
        [17, 3],
        [17, 7],
        [3, 3],
        [2, 12],
        [7, 16],
        [7, 18],
        [0, 16],
        [-7, 18],
        [-7, 16],
        [-2, 12],
        [-3, 3],
        [-17, 7],
        [-17, 3],
        [-3, -6],
      ])
        g.lineTo(x, y);
    else
      for (const [x, y] of [
        [0, -16],
        [8, 0],
        [2, -2],
        [2, 16],
        [-2, 16],
        [-2, -2],
        [-8, 0],
      ])
        g.lineTo(x, y);
    g.closePath();
    g.lineWidth = 4;
    g.strokeStyle = '#0b0f1a';
    g.stroke();
    g.fillStyle = color;
    g.fill();
    map.addImage(id, g.getImageData(0, 0, 44, 44), { pixelRatio: 2 });
    return id;
  }
  function draw(id, d, sid = 'L-' + id) {
    const color = LAYERS[id].color;
    if (d.type === 'raster') {
      drop(sid);
      map.addSource(sid, { type: 'raster', tiles: d.tiles, tileSize: 256, maxzoom: d.maxzoom, attribution: d.attribution });
      map.addLayer({ id: sid, type: 'raster', source: sid, paint: { 'raster-opacity': d.opacity } }, 'slot-area');
      return;
    }
    if (d.type === 'areas') {
      const had = map.getSource(sid);
      src(sid, { type: 'geojson', data: d.fc });
      if (!had) {
        map.addLayer(
          { id: sid + '-f', type: 'fill', source: sid, paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.42 } },
          'slot-line',
        );
        map.addLayer(
          { id: sid + '-l', type: 'line', source: sid, paint: { 'line-color': ['get', 'color'], 'line-width': 1.2 } },
          'slot-line',
        );
      }
      return;
    }
    if (d.type === 'lines') {
      const had = map.getSource(sid);
      src(sid, { type: 'geojson', data: d.fc });
      if (!had) {
        map.addLayer(
          {
            id: sid + '-l',
            type: 'line',
            source: sid,
            paint: {
              'line-color': ['coalesce', ['get', 'color'], color],
              'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.1, 8, 2.6],
              'line-opacity': 0.85,
            },
          },
          'n-road',
        );
        map.addLayer(
          {
            id: sid + '-hit',
            type: 'line',
            source: sid,
            paint: { 'line-color': '#000', 'line-opacity': 0.001, 'line-width': 12 },
          },
          'n-road',
        );
      }
      return;
    }
    const cluster = !d.nocluster && !d.arrows && d.n > 120,
      had = map.getSource(sid);
    if (had && S.state[sid]?.cluster === cluster) {
      had.setData(fc(d));
      return;
    }
    drop(sid);
    S.state[sid] = { cluster };
    map.addSource(sid, {
      type: 'geojson',
      data: fc(d),
      cluster,
      clusterRadius: 44,
      clusterMaxZoom: 13,
      ...(d.weight && { clusterProperties: { w: ['+', ['get', 'w']] } }),
    });
    const total = d.weight ? ['get', 'w'] : ['get', 'point_count'],
      short = [
        'case',
        ['>=', total, 1e6],
        ['concat', ['number-format', ['/', total, 1e6], { 'max-fraction-digits': 1 }], 'M'],
        ['>=', total, 1e4],
        ['concat', ['number-format', ['/', total, 1e3], { 'max-fraction-digits': 0 }], 'k'],
        ['number-format', total, {}],
      ];
    const big = d.weight ? true : ['has', 'point_count'];
    if (cluster || d.weight) {
      map.addLayer({
        id: sid + '-c',
        type: 'circle',
        source: sid,
        filter: d.weight ? ['>', ['get', 'w'], 0] : big,
        paint: {
          'circle-color': '#0b0f1ae0',
          'circle-stroke-color': color,
          'circle-stroke-width': 1.8,
          'circle-radius': ['interpolate', ['linear'], ['log10', total], 0, 9, 2, 14, 4, 20, 6, 28],
        },
      });
      map.addLayer({
        id: sid + '-n',
        type: 'symbol',
        source: sid,
        filter: d.weight ? ['>', ['get', 'w'], 0] : big,
        layout: { 'text-field': short, 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': false },
        paint: { 'text-color': '#fff' },
      });
    }
    if (d.weight) return;
    if (d.arrows) {
      map.addLayer({
        id: sid + '-p',
        type: 'symbol',
        source: sid,
        layout: {
          'icon-image': icon(d.icon || 'arrow', color),
          'icon-rotate': ['get', 'r'],
          'icon-size': ['get', 'z'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
        },
      });
      return;
    }
    const rad = d.size
      ? ['interpolate', ['linear'], ['get', 's'], 0, 3, 1, 26]
      : ['interpolate', ['linear'], ['zoom'], 1, 4, 10, 5.5, 16, 8];
    map.addLayer({
      id: sid + '-p',
      type: 'circle',
      source: sid,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': d.colors ? ['get', 'c'] : color,
        'circle-radius': rad,
        'circle-opacity': d.size ? 0.5 : 0.95,
        'circle-stroke-color': d.size ? color : '#0b0f1a',
        'circle-stroke-width': d.size ? 1.5 : 1.3,
      },
    });
  }
  const show = (sid, v) =>
    map
      .getStyle()
      .layers.filter(l => l.source === sid)
      .forEach(l => map.setLayoutProperty(l.id, 'visibility', v ? 'visible' : 'none'));

  /* ---- loading ---- */
  const say = (id, st) => {
    S.state[id] = { ...S.state[id], ...st };
    rows[id]?.();
  };
  async function turn(id, on, quiet) {
    const L = LAYERS[id];
    if (!L) return;
    on ? S.on.add(id) : S.on.delete(id);
    if (!quiet) saveOn();
    rows[id]?.();
    await ready;
    if (!on) {
      drop('L-' + id);
      drop('V-' + id);
      delete S.viewData[id];
      say(id, { busy: false });
      cones();
      area();
      return;
    }
    if (L.load) {
      say(id, { busy: true, err: null });
      try {
        const d = await L.load();
        if (!S.on.has(id)) return;
        S.data[id] = d;
        draw(id, d);
        say(id, { busy: false, n: d.total ?? d.n, mode: d.mode, updated: d.updated });
      } catch (e) {
        console.warn(id, e);
        say(id, { busy: false, err: e.message });
      }
    }
    if (L.view) await inView(id);
    order();
    area();
  }
  async function inView(id) {
    const L = LAYERS[id],
      z = map.getZoom();
    if (z < L.view.from) {
      if (S.viewData[id]) {
        drop('V-' + id);
        delete S.viewData[id];
      }
      if (L.load) show('L-' + id, true);
      say(id, { near: false, ...(!L.load && { n: null, far: true }) });
      return;
    }
    const token = (S.state[id]?.tok || 0) + 1;
    say(id, { tok: token, busy: true, far: false, err: null });
    try {
      const d = await L.view.load(map.getBounds(), z);
      if (S.state[id].tok !== token || !S.on.has(id) || map.getZoom() < L.view.from) return;
      S.viewData[id] = d;
      draw(id, d, 'V-' + id);
      if (L.load) show('L-' + id, false);
      say(id, { busy: false, near: true, nn: d.n });
      if (!L.load) say(id, { n: d.n, mode: d.mode });
    } catch (e) {
      if (S.state[id].tok === token) say(id, { busy: false, err: e.message });
    }
    cones();
    area();
  }
  function order() {
    for (const l of map.getStyle().layers)
      if (/^[LV]-.*-(p|c|n)$/.test(l.id) && LAYERS[l.id.split('-')[1]]?.group === 'cams') map.moveLayer(l.id);
  }
  setInterval(() => {
    if (!el.isConnected || document.hidden) return;
    for (const id of S.on) {
      const L = LAYERS[id],
        st = S.state[id];
      if (
        L.every &&
        !st?.busy &&
        Date.now() - (st?.updated && S.data[id]?.mode === 'live' ? st.updated : st?.at || 0) > L.every
      ) {
        say(id, { at: Date.now() });
        L.load()
          .then(d => {
            if (!S.on.has(id)) return;
            S.data[id] = d;
            draw(id, d);
            say(id, { n: d.total ?? d.n, updated: d.updated });
          })
          .catch(() => {});
      }
    }
  }, 5000);

  /* ---- viewing cones for cameras that record a direction ---- */
  function cones() {
    const f = [];
    if (map.getZoom() >= 14.5) {
      const b = map.getBounds();
      for (const id of S.on) {
        const d = S.viewData[id] || S.data[id];
        if (!d?.dirs) continue;
        for (let i = 0; i < d.n && f.length < 1500; i++) {
          const a = d.dirs[i];
          if (!(a >= 0) || !b.contains([d.lon[i], d.lat[i]])) continue;
          const o = [d.lon[i], d.lat[i]],
            ring = [o];
          for (let k = -28; k <= 28; k += 8) ring.push(dest(o[1], o[0], a + k, 0.045));
          ring.push(o);
          f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} });
        }
      }
    }
    const data = { type: 'FeatureCollection', features: f };
    if (map.getSource('cones')) map.getSource('cones').setData(data);
    else if (f.length) {
      map.addSource('cones', { type: 'geojson', data });
      map.addLayer(
        { id: 'cones', type: 'fill', source: 'cones', paint: { 'fill-color': '#ffd873', 'fill-opacity': 0.3 } },
        'n-road',
      );
    }
  }

  /* ---- country colours ---- */
  const legend = h('div', { class: 'legendbox', hidden: true });
  el.append(legend);
  async function paintCountries(id) {
    S.measure = id;
    put('measure.' + S.module, id || '');
    await ready;
    if (map.getLayer('choro')) {
      map.removeLayer('choro');
      map.removeSource('choro');
    }
    S.choro = null;
    if (pick) pick.value = id || '';
    legend.hidden = !id;
    if (!id) return;
    const M = MEASURES.find(m => m.id === id);
    set(legend, h('b', M.name), spinner());
    try {
      const v = await M.load(),
        shapes = M.states ? (await snap('states')).data : await countries();
      if (S.measure !== id) return;
      const key = c => (M.states ? c.n : c.a3),
        vals = [...v.values()].filter(Number.isFinite).sort((a, b) => a - b),
        q = [1, 2, 3, 4, 5].map(i => vals[Math.floor((vals.length * i) / 6)]);
      const col = x => (x == null ? null : RAMP[q.filter(t => x >= t).length]),
        f = shapes.map((c, i) => ({
          type: 'Feature',
          geometry: { type: c.t, coordinates: c.g },
          properties: { i, c: col(v.get(key(c))) || '#00000000' },
        }));
      map.addSource('choro', { type: 'geojson', data: { type: 'FeatureCollection', features: f } });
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
      set(
        legend,
        h('b', M.name),
        h(
          'div',
          { class: 'ramp' },
          RAMP.map(c => h('i', { style: { background: c } })),
        ),
        h(
          'div',
          { class: 'row', style: { justifyContent: 'space-between' } },
          h('span', M.fmt(vals[0])),
          h('span', M.fmt(vals.at(-1))),
        ),
        h('div', { class: 'fine' }, `${v.size} places. `, link(M.source, M.url)),
      );
    } catch (e) {
      set(legend, h('b', M.name), h('p', { class: 'err' }, e.message));
    }
  }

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
    if (!S.looks.daynight) {
      if (map.getLayer('night-sky')) {
        map.removeLayer('night-sky');
        map.removeSource('night-sky');
      }
      return;
    }
    const s = sun(Date.now(), 0, 0),
      R = Math.PI / 180,
      dec = Math.abs(s.dec) < 0.3 ? 0.3 : s.dec,
      edge = [];
    for (let x = -180; x <= 180; x += 2) edge.push([x, Math.atan(-Math.cos((x - s.sublon) * R) / Math.tan(dec * R)) / R]);
    const pole = dec > 0 ? -89.9 : 89.9;
    for (let x = 180; x >= -180; x -= 10) edge.push([x, pole]);
    edge.push(edge[0]);
    const data = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [edge] }, properties: {} };
    if (map.getSource('night-sky')) map.getSource('night-sky').setData(data);
    else {
      map.addSource('night-sky', { type: 'geojson', data });
      map.addLayer(
        { id: 'night-sky', type: 'fill', source: 'night-sky', paint: { 'fill-color': '#02040c', 'fill-opacity': 0.58 } },
        'slot-line',
      );
    }
  }
  setInterval(night, 6e4);

  /* ---- left: layers ---- */
  const rows = {};
  let pick;
  const saveOn = () => put('on.' + S.module, [...S.on]);
  const side = h('div', { class: 'side l' }),
    right = h('div', { class: 'side r' }),
    boardEl = h('div', { class: 'board', hidden: true });
  el.append(side, right, boardEl);
  function layerPanel() {
    for (const k in rows) delete rows[k];
    const M = MODULES[S.module];
    const grp = g => {
      const cnt = h('span', { class: 'cnt' }),
        upd = () => {
          const n = g.layers.filter(l => S.on.has(l.id)).length;
          cnt.textContent = n ? n + ' on' : '';
        },
        det = h(
          'details',
          { class: 'grp', open: g.layers.some(l => S.on.has(l.id)) || M.groups.length < 4 },
          h('summary', g.name, cnt),
          g.layers.map(l => {
            const inp = h('input', { type: 'checkbox', checked: S.on.has(l.id), onchange: () => turn(l.id, inp.checked) }),
              c = h('span', { class: 'c' }),
              sub = h('span', { class: 'sub' });
            rows[l.id] = () => {
              const s = S.state[l.id] || {},
                on = S.on.has(l.id);
              inp.checked = on;
              c.textContent = !on ? '' : s.busy ? '…' : s.err ? '!' : s.near ? num(s.nn) + ' here' : s.n != null ? num(s.n) : '';
              sub.className = 'sub' + (on && s.err ? ' err' : '');
              sub.textContent =
                on && s.err
                  ? s.err
                  : on && s.far
                    ? 'Move closer to load this.'
                    : [l.note?.replace(/\.$/, ''), on && s.mode === 'copy' && s.updated && 'Copy from ' + ago(s.updated)]
                        .filter(Boolean)
                        .join('. ');
              upd();
            };
            rows[l.id]();
            return h('label', { class: 'lay', style: { '--lc': l.color } }, inp, h('span', { class: 'n' }, l.name), c, sub);
          }),
        );
      upd();
      return det;
    };
    pick = h(
      'select',
      { onchange: () => paintCountries(pick.value || null), 'aria-label': 'Colour countries by' },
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
            { class: 'grp', open: !!M.measure },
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
            h('summary', 'Not connected yet'),
            NOTYET.map(([a, b]) =>
              h('p', { style: { padding: '4px 0' } }, h('b', a), h('span', { class: 'fine', style: { display: 'block' } }, b)),
            ),
          ),
        ],
        { id: 'layers', cls: 'fill', actions: btn('Turn all off', () => [...S.on].forEach(i => turn(i, false)), 'sm ghost') },
      ),
    );
  }

  /* ---- right: selected, happening now, in this area ---- */
  const selB = h('div'),
    feedB = h('div'),
    areaB = h('div');
  const selP = panel('Selected', selB, { id: 'sel', actions: btn('Clear', () => select(null), 'sm ghost') }),
    feedP = panel('Happening now', feedB, { id: 'feed', cls: 'grow2' }),
    areaP = panel('In this area', areaB, { id: 'area' });
  right.append(selP, feedP, areaP);
  let camT;
  function select(d, at) {
    clearInterval(camT);
    if (map.getLayer('track')) {
      map.removeLayer('track');
      map.removeSource('track');
    }
    S.sel = d;
    if (map.getSource('pin'))
      map
        .getSource('pin')
        .setData({
          type: 'FeatureCollection',
          features: at ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: at }, properties: {} }] : [],
        });
    if (!d) {
      set(
        selB,
        h('p', { class: 'note' }, 'Click anything on the map to see what it is. Click an empty spot for the place itself.'),
      );
      return;
    }
    if (at && !map.getSource('pin')) {
      map.addSource('pin', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: at }, properties: {} }],
        },
      });
      map.addLayer({
        id: 'pin',
        type: 'circle',
        source: 'pin',
        paint: { 'circle-radius': 15, 'circle-color': '#0000', 'circle-stroke-color': '#ff8552', 'circle-stroke-width': 3 },
      });
    }
    if (d.track) {
      const seg = [[]];
      d.track.forEach((p, i) => {
        if (i && Math.abs(p[0] - d.track[i - 1][0]) > 180) seg.push([]);
        seg.at(-1).push(p);
      });
      map.addSource('track', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'MultiLineString', coordinates: seg.filter(s => s.length > 1) },
          properties: {},
        },
      });
      map.addLayer({
        id: 'track',
        type: 'line',
        source: 'track',
        paint: { 'line-color': '#d6e4ff', 'line-width': 1.6, 'line-dasharray': [2, 2] },
      });
    }
    selP.show();
    let img;
    if (d.img) {
      img = h('img', { class: 'camimg', src: bust(d), alt: 'Picture from ' + d.title, referrerpolicy: 'no-referrer' });
      img.onerror = () => img.replaceWith(h('p', { class: 'fine' }, 'The camera is not sending a picture right now.'));
      if (d.liveImg)
        camT = setInterval(() => {
          if (!document.hidden) img.src = bust(d);
        }, 20e3);
    }
    set(
      selB,
      h('h3', { style: { fontSize: '18px', color: 'var(--text)', margin: '2px 0' } }, d.title),
      d.sub && h('p', { class: 'note' }, d.sub),
      img &&
        h(
          'div',
          { style: { margin: '8px 0' } },
          img,
          d.liveImg && h('p', { class: 'fine' }, 'Newest picture. Checks again every 20 seconds.'),
        ),
      d.embed &&
        h('iframe', {
          src: d.embed,
          title: d.title,
          allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
          allowfullscreen: true,
          style: { width: '100%', aspectRatio: '16/9', border: 0, borderRadius: '4px', margin: '8px 0' },
        }),
      facts([
        ...(d.facts || []),
        d.source && ['Source', d.source],
        d.layer && ['Source', d.layer],
        at && ['Position', at[1].toFixed(5) + ', ' + at[0].toFixed(5)],
      ]),
      d.spark &&
        lineChart({ series: [{ name: 'Ships a day', color: 'var(--c1)', points: d.spark }], height: 120, label: 'Ships a day' }),
      d.text && h('p', { class: 'note', style: { whiteSpace: 'pre-line', margin: '6px 0' } }, d.text),
      d.extra,
      h(
        'div',
        { class: 'row', style: { marginTop: '9px' } },
        at && btn('Go closer', () => map.flyTo({ center: at, zoom: Math.max(map.getZoom() + 2, d.zoomTo || 14) }), 'sm'),
        d.board && btn('Show readings', () => S.openBoard(d.board[0], d.board[1]), 'sm'),
        btn('Look into this', () => investigate(d, at), 'sm'),
        at && btn('Copy position', () => copy(at[1].toFixed(6) + ', ' + at[0].toFixed(6)), 'sm'),
      ),
      d.links?.length &&
        h(
          'div',
          { class: 'col', style: { marginTop: '9px', gap: '3px' } },
          d.links.map(l => l[1] && link(l[0], l[1])),
        ),
    );
    if (innerWidth <= 860) sheet('details');
  }
  const bust = d => (d.liveImg ? d.img + (d.img.includes('?') ? '&' : '?') + 't=' + Math.floor(Date.now() / 1e4) : d.img);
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
      };
    if (S.choro && !S.choro.M.states && c && S.choro.v.has(c.a3))
      d.facts.push([S.choro.M.name, S.choro.M.fmt(S.choro.v.get(c.a3))]);
    if (S.choro?.M.states) {
      const f = map.queryRenderedFeatures(map.project([lng, lat]), { layers: ['choro'] })[0];
      if (f) {
        const s = S.choro.shapes[f.properties.i];
        d.title = s.n;
        d.facts.push([S.choro.M.name, S.choro.v.has(s.n) ? S.choro.M.fmt(S.choro.v.get(s.n)) : 'No figure']);
      }
    }
    const s = sun(Date.now(), lat, lng);
    d.facts.push(['Sun', s.alt > 0 ? `Up, ${s.alt.toFixed(0)}° high` : s.alt > -6 ? 'Twilight' : 'Night']);
    d.extra = h('div', spinner('Looking up the weather…'));
    select(d, [lng, lat]);
    const near = await nearestCity(lat, lng).catch(() => null);
    if (S.sel !== d) return;
    if (near) {
      d.facts.unshift(['Nearest city', `${near.name}, ${near.d.toFixed(0)} km`]);
      if (near.d < 30) d.placeName = near.name;
    }
    const w = await get(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&current=temperature_2m,wind_speed_10m,weather_code,precipitation&timezone=auto`,
      { src: 'Open-Meteo', ttl: 9e5 },
    ).catch(() => null);
    if (S.sel !== d) return;
    if (w?.current)
      d.facts.push(
        ['Weather', `${w.current.temperature_2m} °C, wind ${w.current.wind_speed_10m} km/h`],
        ['Local time', new Date(Date.now() + w.utc_offset_seconds * 1e3).toISOString().slice(11, 16)],
      );
    d.extra = null;
    select(d, [lng, lat]);
  }

  /* ---- pointer ---- */
  const mine = () =>
    map
      .getStyle()
      .layers.filter(l => /^[LV]-/.test(l.id) && l.type !== 'raster' && !l.id.endsWith('-n'))
      .map(l => l.id);
  function at(pt, pad) {
    const ls = mine();
    if (!ls.length) return null;
    const f = map
      .queryRenderedFeatures(
        [
          [pt.x - pad, pt.y - pad],
          [pt.x + pad, pt.y + pad],
        ],
        { layers: ls },
      )
      .sort((a, b) => (a.geometry.type === 'Point' ? 0 : 1) - (b.geometry.type === 'Point' ? 0 : 1));
    return f[0];
  }
  const dataOf = f => {
    const [k, id] = f.layer.source.split(/-(.*)/);
    return { id, d: k === 'V' ? S.viewData[id] : S.data[id] };
  };
  map.on('click', e => {
    const f = at(e.point, 6);
    if (!f) return place(e.lngLat.wrap().lng, e.lngLat.lat);
    const { id, d } = dataOf(f);
    if (f.properties.cluster)
      return map
        .getSource(f.layer.source)
        .getClusterExpansionZoom(f.properties.cluster_id)
        .then(z => map.easeTo({ center: f.geometry.coordinates, zoom: Math.max(z, map.getZoom() + 1.5) }));
    if (!d) return;
    const i = f.properties.i,
      x = d.get(i);
    select(
      { ...x, layer: `${d.source || LAYERS[id].name}${d.updated && d.mode === 'copy' ? ', copy from ' + ago(d.updated) : ''}` },
      d.type === 'points' ? [d.lon[i], d.lat[i]] : [e.lngLat.lng, e.lngLat.lat],
    );
  });
  let last;
  map.on('mousemove', e => {
    if (matchMedia('(hover:none)').matches) return;
    const f = at(e.point, 3);
    map.getCanvas().style.cursor = f ? 'pointer' : '';
    if (!f) {
      hint.hidden = true;
      last = null;
      return;
    }
    const k = f.layer.source + (f.properties.i ?? 'c' + f.properties.cluster_id);
    if (k !== last) {
      last = k;
      const { id, d } = dataOf(f);
      if (f.properties.cluster)
        set(
          hint,
          `${num(d?.weight ? f.properties.w : f.properties.point_count)} ${LAYERS[id].name.toLowerCase()}. Click to move closer.`,
        );
      else if (d) {
        const x = d.get(f.properties.i);
        set(
          hint,
          h('b', x.title),
          x.sub && h('div', { class: 'fine' }, x.sub),
          x.liveImg && h('img', { src: bust(x), alt: '', referrerpolicy: 'no-referrer' }),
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

  /* ---- in this area ---- */
  function within() {
    const b = map.getBounds(),
      c = map.getCenter(),
      wide = map.getZoom() < 4,
      w = b.getWest(),
      e = b.getEast();
    return (la, lo) =>
      la >= b.getSouth() &&
      la <= b.getNorth() &&
      ((lo >= w && lo <= e) || lo - 360 >= w || lo + 360 <= e) &&
      (!wide || km(la, lo, c.lat, c.lng) < 8800);
  }
  const area = debounce(() => {
    if (!el.isConnected) return;
    const inside = within(),
      out = [],
      made = new Map(),
      run = new Map(),
      kinds = new Map(),
      bump = (m, k, n = 1) => k && m.set(k, (m.get(k) || 0) + n);
    let total = 0;
    S.near = [];
    for (const id of S.on) {
      const d = S.viewData[id] || S.data[id];
      if (d?.type !== 'points') continue;
      let n = 0;
      const idx = [];
      for (let i = 0; i < d.n; i++)
        if (inside(d.lat[i], d.lon[i])) {
          n += d.weight ? d.weight[i] : 1;
          if (!d.weight) idx.push(i);
        }
      const step = Math.max(1, Math.floor(idx.length / 6000));
      idx.forEach((i, k) => {
        S.near.push([d, i]);
        if (k % step) return;
        const x = d.get(i);
        bump(made, x.made, step);
        bump(run, x.run, step);
        bump(kinds, x.kind, step);
      });
      if (n) out.push([LAYERS[id], n]);
      total += n;
    }
    const top = m => [...m].sort((a, b) => b[1] - a[1]).slice(0, 5),
      list = (t, m) =>
        m.size
          ? [
              h('h3', t),
              top(m).map(([k, n]) =>
                h(
                  'div',
                  { class: 'row nowrap' },
                  h('span', { class: 'grow', style: { overflowWrap: 'anywhere' } }, k),
                  h('span', { class: 'mono' }, num(n)),
                ),
              ),
            ]
          : null;
    if (!out.length)
      return set(
        areaB,
        h(
          'p',
          { class: 'note' },
          S.on.size ? 'Nothing from the layers you have on is in view.' : 'Turn on a layer to see what is here.',
        ),
      );
    set(
      areaB,
      h(
        'div',
        { class: 'row', style: { gap: '3px 12px' } },
        out.map(([l, n]) =>
          h(
            'span',
            { class: 'row nowrap', style: { gap: '6px' } },
            h('span', { class: 'dot', style: { background: l.color } }),
            l.name,
            h('b', num(n)),
          ),
        ),
      ),
      made.size + run.size > 0 && [list('Made by', made), list('Run by', run)],
      made.size + run.size > 0 &&
        S.near.length > 6000 &&
        h('p', { class: 'fine' }, 'Makers and operators are estimated from a sample at this distance.'),
      kinds.size > 1 && list('Kinds', kinds),
      S.near.length > 0 && btn(`List the nearest ${Math.min(40, S.near.length)}`, nearest, 'sm', { style: { marginTop: '9px' } }),
    );
  }, 250);
  function nearest() {
    const c = map.getCenter(),
      l = S.near
        .map(([d, i]) => ({ d, i, k: km(c.lat, c.lng, d.lat[i], d.lon[i]) }))
        .sort((a, b) => a.k - b.k)
        .slice(0, 40);
    set(
      areaB,
      btn('Back', area, 'sm ghost'),
      h(
        'ul',
        { class: 'list' },
        l.map(o => {
          const x = o.d.get(o.i);
          return h(
            'li',
            h(
              'button',
              {
                class: 'item',
                onclick: () => {
                  const p = [o.d.lon[o.i], o.d.lat[o.i]];
                  select({ ...x, layer: o.d.source }, p);
                  map.easeTo({ center: p });
                },
              },
              h('span', { class: 't' }, x.title),
              h(
                'span',
                { class: 's' },
                `${o.k < 1 ? (o.k * 1e3).toFixed(0) + ' m' : o.k.toFixed(1) + ' km'} from the centre. ${x.sub || ''}`,
              ),
            ),
          );
        }),
      ),
    );
  }
  map.on('moveend', () => {
    const c = map.getCenter().wrap();
    put('camera', { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() });
    cones();
    area();
  });
  map.on(
    'moveend',
    debounce(() => {
      for (const id of S.on) if (LAYERS[id].view) inView(id);
    }, 600),
  );

  /* ---- boards ---- */
  const pad = () => {
    if (innerWidth > 860)
      map.easeTo({
        padding: { top: 0, left: 0, right: 0, bottom: el.classList.contains('boardopen') ? box.clientHeight * 0.44 : 0 },
        duration: 400,
      });
  };
  S.openBoard = (tab, arg) => {
    const list = BOARDS[S.module];
    boardEl.hidden = !list;
    setTimeout(pad);
    el.classList.toggle('boardopen', !!list && !S.boardHid);
    if (!list) return;
    S.boardHid = false;
    el.classList.add('boardopen');
    boardEl.replaceChildren(
      list({
        S,
        map,
        tab,
        arg,
        sheet,
        full: v => {
          boardEl.classList.toggle('full', v ?? !boardEl.classList.contains('full'));
          return boardEl.classList.contains('full');
        },
        hide: () => {
          boardEl.hidden = true;
          S.boardHid = true;
          el.classList.remove('boardopen');
          boardBtn.hidden = false;
          pad();
        },
      }),
    );
    boardBtn.hidden = true;
    if (innerWidth <= 860 && tab) sheet('board');
  };
  const boardBtn = btn('Show board', () => S.openBoard(), 'sm', {
    hidden: true,
    style: { position: 'absolute', bottom: '34px', left: '50%', transform: 'translateX(-50%)', zIndex: 4 },
  });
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

  /* ---- public ---- */
  S.setModule = async id => {
    if (S.module === id) return;
    const old = [...S.on];
    S.module = id;
    const M = MODULES[id],
      want = new Set(pref('on.' + id, M.on).filter(i => LAYERS[i]));
    S.on = new Set([...want]);
    for (const i of old) if (!want.has(i)) turn(i, false, true);
    S.on = want;
    S.measure = pref('measure.' + id, M.measure || '') || null;
    boardEl.classList.remove('full');
    S.boardHid = false;
    boardBtn.hidden = true;
    layerPanel();
    S.openBoard();
    select(null);
    sheet('');
    feedP.titleEl.textContent = 'Happening now';
    set(feedB, spinner());
    feed(id)
      .then(l => {
        if (S.module !== id) return;
        set(
          feedB,
          l.length
            ? h(
                'ul',
                { class: 'list' },
                l.slice(0, 60).map(x =>
                  h(
                    'li',
                    x.lat != null
                      ? h(
                          'button',
                          {
                            class: 'item',
                            onclick: () => {
                              select({ ...x, facts: [['When', when(x.at)], ...(x.facts || [])] }, [x.lon, x.lat]);
                              map.flyTo({ center: [x.lon, x.lat], zoom: Math.max(map.getZoom(), 4.5) });
                            },
                          },
                          h('span', { class: 't' }, x.title),
                          h('span', { class: 's' }, [x.source, ago(x.at)].filter(Boolean).join(', ')),
                        )
                      : h(
                          'a',
                          { class: 'item', href: x.links?.[0]?.[1], target: '_blank', rel: 'noopener noreferrer' },
                          h('span', { class: 't' }, x.title),
                          h('span', { class: 's' }, [x.source, ago(x.at)].filter(Boolean).join(', ')),
                        ),
                  ),
                ),
              )
            : h('p', { class: 'note' }, 'Nothing new.'),
        );
      })
      .catch(e => set(feedB, h('p', { class: 'err' }, e.message)));
    await ready;
    for (const i of want) if (!old.includes(i)) turn(i, true, true);
    paintCountries(S.measure);
  };
  S.toggleSides = () => {
    const v = el.classList.toggle('sidehid');
    return v;
  };
  S.reset = () => map.flyTo({ center: [-32, 28], zoom: innerWidth < 860 ? 0.9 : 1.75, pitch: 0, bearing: 0 });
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
  S.redraw = id => (S.on.has(id) ? turn(id, true, true) : turn(id, true));
  new ResizeObserver(() => map.resize()).observe(box);
  looks();
  select(null);
  return S;
}
