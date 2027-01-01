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
import { frugal, saving, setSaving } from '../core/saver.js';
import { geoLink } from '../core/coords.js';
import { fleeting, goHere, here, onHere } from '../core/here.js';
import { GROUPS, LAYERS, MODULES, MEASURES, NOTYET, code3 } from './layers.js';
import { SHAPES, colorsOf, shapeOf, shapes, signOf, swatch } from './marks.js';
import { borders, commonName, countries, countryAt, dest, km, nearestCity, seaAt, STATES } from '../core/geo.js';
import { lineChart } from '../core/charts.js';
import { dist, imperial } from '../core/units.js';
import { snap } from '../core/net.js';
import { feed, hasFeed } from './feed.js';
import { BOARDS } from './boards.js';
import { baseStyle, photo, scaleBar } from './style.js';
import { LOOKS, chosenLooks, look } from './look.js';
import { drawer, collect, groupWords } from './draw.js';
import { areaPanel } from './area.js';
import { measurer } from './measure.js';
import { ahead, lean } from './near.js';
import { onlyKind } from './only.js';
import { flownOn } from './aloft.js';
import { player } from './play.js';
import { bestSide, boxOf, boxOn, isWide, zoomOn } from './side.js';
import { buttonRoom, FILL, globeZoom, onGlobe, sizeAt } from './room.js';
import { strip } from './strip.js';
import { latelyUsed, layerFinder, usedLayer } from './layerfind.js';
import { NOW, hasDate, nearHere, photoWords, sunWords, weatherOf } from './spot.js';
import { addressBar, readView, viewAddress, viewsWindow } from './views.js';
import { pictureWindow } from './picture.js';
import { spotAsker } from './pickspot.js';
import { WAYS } from './route.js';
import { whereAmI } from './whereami.js';
import { keep, keepBtn } from '../core/keep.js';
import { camera, fresh } from '../cams/camera.js';

maplibregl.setWorkerUrl(new URL('../../vendor/maplibre-gl-worker.mjs', import.meta.url).href);
// One worker is the library's choice outside Safari. More of them unpack streets, buildings and mountains side by side.
maplibregl.setWorkerCount(Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)));
maplibregl.setMaxParallelImageRequests(24);
maplibregl.addProtocol('photo', photo);
export { maplibregl };
export { baseStyle, DEM, SATELLITE, scaleBar } from './style.js';

/* Colours for the countries, from little to much. Neither holds a colour of the sea. The second is for what nobody wants much of. */
const RAMP = ['#4a2a72', '#7340a6', '#a05cd0', '#c788e6', '#e4b7f0', '#fdeefb'],
  FIRE = ['#5b2018', '#93331b', '#cb521c', '#ee8430', '#fbbd5c', '#fff0b3'],
  rampOf = M => (M?.warm ? FIRE : RAMP);
/* While the countries are coloured the photo is grey and dark from far away, so that nothing but the countries has a colour. */
const DIM = {
  'raster-saturation': ['interpolate', ['linear'], ['zoom'], 5, -0.9, 10, 0.05],
  'raster-brightness-max': ['interpolate', ['linear'], ['zoom'], 5, 0.34, 10, 1],
};
/* The whole globe over the Atlantic. Its zoom is only about right: it is worked out anew as soon as the map has its size, see wholeZoom(). */
const start = () => ({
  center: [-32, 28],
  zoom: globeZoom(FILL * Math.min(innerWidth - (compact() ? 0 : 600), innerHeight - 180), 28, 1.5 * innerHeight),
  pitch: 0,
  bearing: 0,
});
/* A date the source gives, or its own words when it is not a plain date. */
const dated = t => (isNaN(+toDate(t)) ? String(t) : day(t));

/* "$705 a person" and "$806 a person" as "$705 to $806 a person": what both end with is said once. */
const bare = (a, b) => {
    const end = / .+$/.exec(a)?.[0];
    return end && b.endsWith(end) ? a.slice(0, -end.length) : a;
  },
  range = (a, b) => `${bare(a, b)} to ${b}`;

let V; // the one map view
export function worldView() {
  return (V ||= build());
}

function build() {
  const box = h('div', { class: 'canvas' }),
    hint = h('div', { class: 'hint', hidden: true }),
    notice = h('div', { class: 'mapnote', role: 'status', hidden: true }),
    says = h('div', { class: 'says' }, notice), // below each other, however many lines one of them has
    voice = h('div', { class: 'vh', 'aria-live': 'polite' }),
    el = h(
      'div',
      { class: 'mapview', 'data-sheet': '' },
      box,
      h('div', { class: 'cross', 'aria-hidden': 'true' }),
      hint,
      says,
      voice,
    );
  const { own: wasHome, whole: wasWhole, ...lastView } = pref('camera', {}),
    asked = readView(location.hash)?.view, // the address may say where to begin
    stayWhole = asked ? wasWhole && Math.abs(asked.zoom - lastView.zoom) < 0.06 : wasWhole || lastView.zoom == null;
  if (asked) Object.assign(lastView, { center: [asked.lon, asked.lat], zoom: asked.zoom, bearing: asked.bearing });
  // 'auto': the map leans over as one gets closer. 'flat': the 3D button is off. 'hand': it stays as somebody just tilted it.
  let tilt = pref('flat', false) ? 'flat' : 'auto',
    least = 0; // the 3D button pressed from far away leans it at least this much
  const leanAt = z => (tilt === 'auto' ? Math.max(least, lean(z)) : tilt === 'flat' ? 0 : map.getPitch());
  const map = new maplibregl.Map({
    container: box,
    style: baseStyle(),
    ...start(),
    ...lastView,
    ...(tilt === 'auto' && lastView.zoom && { pitch: lean(lastView.zoom) }),
    maxPitch: 80,
    fadeDuration: 120,
    maxTileCacheZoomLevels: 8,
    pixelRatio: Math.min(devicePixelRatio || 1, 2), // more dots than that cost time and cannot be seen
    canvasContextAttributes: { antialias: devicePixelRatio < 2 },
    transformCameraUpdate: c => (tilt === 'auto' ? { pitch: Math.max(least, lean(c.zoom)) } : {}),
    attributionControl: { compact: true },
  });
  /* The credits begin open. They fold to their (i) button at the first movement or after some seconds, on a phone at once. */
  const fold = () => {
    clearTimeout(folding);
    const c = box.querySelector('.maplibregl-ctrl-attrib');
    if (!c?.classList.contains('maplibregl-compact')) return void (folding = setTimeout(fold, 500)); // nothing to credit yet
    map.off('movestart', fold);
    c.classList.remove('maplibregl-compact-show');
  };
  let folding;
  map.once('style.load', () => {
    if (compact()) map.once('load', fold);
    else folding = setTimeout(fold, 7000);
    map.on('movestart', fold);
  });
  const rows = {}; // layer -> brings its line in the list up to date
  const S = {
    el,
    map,
    drawn: new Promise(r => map.once('style.load', () => map.once('render', r))), // the globe is there, though perhaps still without its photo
    module: null,
    on: new Set(),
    data: {}, // layer -> what its load() gave
    viewData: {}, // layer -> what its view.load() gave for the part on screen
    kind: {}, // layer -> the one kind of its things that is shown, when somebody chose one
    // layer -> { busy, asking, blank, wait, err, viewErr, stale, at, viewAt, near, far, needs, run, viewRun, stop }. busy: what it has of the
    // whole world is on its way. asking: so is what it has in the part in view, and which part; blank: of which nothing is here yet; got: the
    // part that the last answer was about
    state: {},
    looks: chosenLooks(),
    measure: null,
  };
  const soon = ahead(map, () => S.looks, leanAt);

  /* ---- the address of the page: see js/map/views.js ---- */
  let home = wasHome || null; // [lon, lat] of the reader, once the map has been asked to go there
  const centre = () => {
      const c = map.getCenter().wrap();
      return { lat: c.lat, lon: c.lng };
    },
    atHome = ({ lat, lon } = centre()) => !!home && km(lat, lon, home[1], home[0]) < 30,
    bar = addressBar(
      () => el.isConnected && S.module !== 'crime' && S.module,
      to => (to || !map.isMoving() ? viewNow({ to }) : { on: [...S.on], by: S.measure || '', moving: true }),
    );
  /* What is chosen, as far as an address can name it. What belongs to the reader's own case stays out. */
  function chosenNow() {
    const d = S.sel,
      f = S.from,
      at = S.at && { lat: S.at[1], lon: S.at[0] };
    if (!d || d.mine || d.track) return {};
    if (f) {
      const data = shown(f.layer);
      if (!data || data.mode === 'yours') return {};
      return {
        item: `${f.layer}~${f.key ?? (at ? `@${at.lat.toFixed(5)},${at.lon.toFixed(5)}` : '')}`,
        ...(!data.lon && at && { place: at }), // where somebody pressed on an area or a line
      };
    }
    const wide = d.place?.country ? 'country' : d.place?.area ? 'area' : '';
    return d.placeName && at ? { place: { ...at, name: d.place ? d.placeName : '', wide } } : {};
  }
  /* This view for an address, or the one the map sets out for (to). Where the reader is goes into one only when it is asked for (all). */
  function viewNow({ all, to } = {}) {
    const view = to || { ...centre(), zoom: map.getZoom(), bearing: map.getBearing() };
    return {
      on: [...S.on],
      by: S.measure || '',
      ...(all || !atHome(view) ? { view, ...chosenNow() } : { own: +view.zoom.toFixed(1) }),
    };
  }
  for (const k of ['pointerdown', 'keydown', 'wheel']) el.addEventListener(k, bar.used, { capture: true, passive: true });
  /* What to call what the map shows. */
  async function viewName() {
    const c = map.getCenter().wrap(),
      z = map.getZoom(),
      city = z > 7 && (await nearestCity(c.lat, c.lng).catch(() => null)),
      land = z > 3 && (await borders().catch(() => {}), countryAt(c.lat, c.lng));
    return city && city.d < 60 ? `Near ${city.name}` : land ? commonName(land, c.lng) : MODULES[S.module].name;
  }
  async function showViews() {
    const crime = S.module === 'crime', // it has addresses of its own, which never say where the reader is
      near = await viewName(),
      name = S.sel?.title || near,
      address = crime ? location.hash : viewAddress(S.module, viewNow({ all: true }));
    viewsWindow({
      address,
      name,
      mine: !crime && atHome(),
      open: hash => (location.hash = hash),
      picture: () => pictureWindow(map, () => portrait(S.sel?.mine ? near : name, address), atHome()),
    });
  }
  /* What a picture of the map says about it: see picture.js. */
  const portrait = (title, link) => ({
    title,
    link,
    layers: [
      ...[...S.on].filter(shown).map(id => {
        const d = shown(id),
          t = d.asOf ? dated(d.asOf) : d.updated ? when(d.updated) : '',
          key = d.key || LAYERS[id].key || [],
          colors = colorsOf(LAYERS[id], d),
          none = d.type === 'points' && !area.any(d), // that there is none is worth knowing as well, but not the names of 35 sources
          source = d.mode !== 'yours' && !(none && d.source?.length > 90) && d.source;
        return {
          name: [nameOf(id), d.kind].filter(Boolean).join(', only: '),
          color: colors.length < 2 ? colors[0] : colors.find(c => !key.some(k => k[0] === c)), // the others stand in the key
          from: d.told?.() || [none && 'none known here', source, t && (d.mode === 'copy' ? `as of ${t}` : t)].filter(Boolean).join(', '), // prettier-ignore
          key: (none ? [] : key).map(([c, t]) => [c, typeof t === 'function' ? t() : t, SHAPES[shapeOf(LAYERS[id], c)]]),
        };
      }),
      S.choro?.classes && { name: S.choro.M.name, color: S.choro.classes[0][0], from: S.choro.M.source, key: S.choro.classes },
      map.getSource('route-quiet') && { name: 'Planned way', color: '#57e0a5', from: 'worked out from OpenStreetMap', key: WAYS },
      tool.words() && { name: 'Measured line', color: '#ffffff', from: tool.words() },
    ].filter(Boolean),
    missing: [
      ...[...S.on].flatMap(id => {
        const s = S.state[id] || {},
          why = s.needs ? 'it needs a key' : s.err || s.viewErr ? 'it did not load' : s.far ? 'only from closer' : lacks(id) ? 'it was still loading' : ''; // prettier-ignore
        return why ? [`${nameOf(id)} (${why})`] : [];
      }),
      ...Object.keys(lost).filter(k => lost[k] > 3).map(k => WHAT[k] || LAYERS[k.slice(2)]?.name || k), // prettier-ignore
    ],
  });
  // Things can be drawn as soon as the map knows its style. Its 'load' comes later, after every photo in view: too long to wait.
  // The map is built before it stands on the page, with a size of its own. What is in view is asked for when it has the real one.
  let sized;
  const settled = new Promise(r => (sized = () => (map.isMoving() ? map.once('moveend', r) : r()))),
    ready = new Promise(r => map.once('style.load', r)),
    D = drawer(map),
    shown = id => S.viewData[id] || S.data[id],
    say = t => {
      voice.textContent = '';
      voice.textContent = t;
      spoke = performance.now();
    };
  let spoke = 0, // when something was last said to people who hear the page
    moved = 0; // when the reader last moved the map: a sheet that opens over it moves it too, and does not talk over what was chosen

  /* ---- buttons on the map ---- */
  const tool = measurer(map, {
      changed: on => {
        if (on) asker.end();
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
  const asker = spotAsker(map, on => {
    if (on && tool.on) tool.toggle(false);
    box.classList.toggle('measuring', on);
  });
  says.append(tool.el, asker.el);
  const viewBtn = h('button', {
    type: 'button',
    class: 'ctl-view',
    title: 'This view: link, picture and saved views',
    'aria-label': 'This view: link, picture and saved views',
    onclick: showViews,
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  // it stays over the place that is in the middle. "Reset map" at the top, which a phone has no room for, goes to the Atlantic
  box.querySelector('.maplibregl-ctrl-zoom-out').after(
    h('button', {
      type: 'button',
      class: 'ctl-globe',
      title: 'The whole globe',
      'aria-label': 'The whole globe',
      onclick: () => S.wholeGlobe(map.getCenter().wrap()),
    }),
  );
  map.addControl(
    whereAmI(D, ready, {
      type: () => document.querySelector('#top input[type=search]')?.focus(),
      found: ({ lat, lon, accuracy }) => S.go({ lat, lon, own: true, name: 'your location', zoom: accuracy > 3000 ? 10 : 13 }),
    }),
    'top-right',
  );
  const tiltBtn = h(
    'button',
    { type: 'button', class: 'ctl-3d', title: 'See it in 3D', 'aria-label': '3D view', onclick: () => stand(map.getPitch() < 5) },
    '3D',
  );
  /* Leans the map over, or lays it flat. It moves there first; only then does the distance decide again. */
  function stand(up) {
    const z = map.getZoom();
    tilt = 'hand';
    least = up && lean(z) < 30 ? 45 : 0;
    put('flat', !up);
    map.easeTo({ pitch: up ? Math.max(least, lean(z)) : 0, duration: 500 });
    map.once('moveend', () => (tilt = up ? 'auto' : 'flat'));
  }
  map.on('pitchstart', e => {
    if (e.originalEvent) tilt = 'hand';
  });
  let leaning,
    flat = false; // it lies flat, seen from straight above
  const looks = look(S, D, { ready, flat: () => flat, changed: () => layerPanel() });
  const showLean = () => {
    const p = map.getPitch();
    if (p === leaning) return;
    leaning = p;
    tiltBtn.setAttribute('aria-pressed', p >= 5);
    tiltBtn.title = p >= 5 ? 'Lay it flat: the photo from straight above, without buildings' : 'See it in 3D';
    if (flat !== p < 5) {
      flat = p < 5;
      looks.blocks();
    }
    map.fire('pitch'); // the library says so only when it leaned the map itself, and the compass waits for it
  };
  map.on('move', showLean);
  showLean();
  map.addControl(
    {
      onAdd: () => h('div', { class: 'maplibregl-ctrl maplibregl-ctrl-group' }, tiltBtn, measureBtn, viewBtn),
      onRemove: () => {},
    },
    'top-right',
  );
  scaleBar(map, 110);

  /* ---- pictures that do not arrive ---- */
  const lost = {},
    WHAT = { sat: 'the satellite photo', osm: 'roads, borders and names', dem: 'the mountains', relief: 'the elevation shading' };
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
    if (!e.sourceId || e.sourceId.startsWith('P-') || e.error?.status === 404 || e.error?.name === 'AbortError') return;
    // one lost square is no news, unless it is so large that it covers the screen
    lost[e.sourceId] = (lost[e.sourceId] || 0) + (e.tile && map.getZoom() - e.tile.tileID.canonical.z < 1 ? 1 : 4);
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
    chips();
  };
  /* The next run of a layer. An answer that comes after a newer run began is thrown away. */
  const nextRun = (id, k) => {
    const n = (S.state[id]?.[k] || 0) + 1;
    note(id, { [k]: n });
    return () => S.on.has(id) && S.state[id][k] === n;
  };
  /** How long a layer may stand before it is loaded again. Copies change once an hour at best, and checking for a newer one is cheap. */
  const age = id => {
    const { err } = S.state[id] || {};
    return err ? 12e4 : LAYERS[id].every || { copy: 6e5, live: 36e5 }[S.data[id]?.mode] || Infinity;
  };
  const unchanged = (a, b) =>
    a &&
    a.type === b.type &&
    a.kind === b.kind &&
    !a.less === !b.less &&
    (b.frame ? a.frame === b.frame : b.mode === 'copy' && a.updated === b.updated);
  /** Whether an answer is still to come without which one cannot say what a layer has here. */
  const lacks = id => {
    const s = S.state[id] || {};
    return !!(s.asking && s.blank) || (!!s.busy && !shown(id));
  };
  S.lacks = lacks;
  /* Then its button and its row do not show a number, unless some of it is in view already. */
  const unread = id => lacks(id) && !(S.viewData[id] && howMany(S.viewData[id], id));
  /** What of a layer's data is shown: the one kind that somebody chose, and nothing that another layer on the map shows already. */
  function narrowed(id, d) {
    const all = d.all || d,
      twin = all.twin && S.on.has(all.twin.of) && S.data[all.twin.of] ? all.twin.is : null;
    // the counts of a square say nothing about kinds, so those stay as they are
    return (S.kind[id] || twin) && all.type === 'points' && !all.weight ? onlyKind(all, S.kind[id], twin) : all;
  }
  /* Draws what is loaded of a layer again, after what is to be shown of it has changed. */
  function renarrow(id) {
    for (const [of, sid] of [
      [S.data, 'L-'],
      [S.viewData, 'V-'],
    ]) {
      if (!of[id]) continue;
      of[id] = narrowed(id, of[id]);
      D.draw(id, of[id], sid + id);
    }
    if (S.viewData[id]) D.show('L-' + id, false);
    rows[id]?.();
    chips();
  }
  /* After a layer came or went: those that leave something to it. */
  function twins(id) {
    for (const k of S.on) {
      const d = S.data[k]?.all || S.data[k];
      if (d?.twin?.of === id && !!S.data[k].less !== !!(S.on.has(id) && S.data[id])) renarrow(k);
    }
  }
  /** Of these layers shows only one kind of things, or everything again. */
  function showKind(ids, kind) {
    for (const id of ids) {
      if (kind) S.kind[id] = kind;
      else delete S.kind[id];
      renarrow(id);
    }
    cones();
    area.now();
  }
  async function refresh(id) {
    const valid = nextRun(id, 'run');
    note(id, { busy: true });
    try {
      const all = await LAYERS[id].load();
      if (!valid()) return;
      const d = narrowed(id, all),
        same = unchanged(S.data[id], d);
      S.data[id] = d;
      if (!same) {
        D.draw(id, d);
        film.renew(id, d);
      }
      if (S.viewData[id]) D.show('L-' + id, false);
      note(id, { busy: false, err: null, stale: null, at: Date.now() });
      twins(id);
      follow(id);
      area.draw();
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
    if (on) shownHere.add(id);
    if (on && !quiet) put('hidden.' + S.module, (away = null));
    rows[id]?.();
    chips();
    around?.again();
    await ready;
    if (S.on.has(id) !== on) return; // switched back in the meantime
    if (!on) {
      S.state[id]?.stop?.abort();
      film.stop(id);
      D.drop('L-' + id);
      D.drop('V-' + id);
      delete S.viewData[id];
      delete S.data[id];
      delete S.kind[id];
      delete lost['L-' + id];
      tellLost();
      const { run, viewRun } = S.state[id] || {};
      S.state[id] = { run, viewRun };
      rows[id]?.();
      twins(id);
      if (S.from?.layer === id) select(null); // what was chosen from it is gone too
    } else {
      if (LAYERS[id].load) await refresh(id);
      if (LAYERS[id].view && S.on.has(id)) await inView(id);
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
    await settled;
    if (!S.on.has(id)) return;
    const L = LAYERS[id],
      z = map.getZoom(),
      needs = L.needs?.() || '';
    if (needs) return note(id, { needs, far: false, asking: '' });
    if (S.state[id]?.needs) note(id, { needs: '' });
    if (z < L.view.from || S.data[id]?.whole) {
      S.state[id]?.stop?.abort();
      D.drop('V-' + id);
      delete S.viewData[id];
      if (L.load) D.show('L-' + id, true);
      nextRun(id, 'viewRun');
      note(id, { asking: '', near: false, far: !L.load, viewErr: null });
      return cones();
    }
    const b = map.getBounds(),
      part = [b.toArray(), map.getPitch()].join(); // in short which part of the map this is about
    if (S.state[id]?.asking === part) return; // the answer is on its way
    const had = covers(S.viewData[id], b);
    if (!again && had && !S.state[id]?.asking) return;
    S.state[id]?.stop?.abort(); // the last question is about a part of the map we have left
    const valid = nextRun(id, 'viewRun');
    if (!again && had) return note(id, { asking: '' });
    const stop = new AbortController(),
      tell = st => valid() && (note(id, st), area.draw()); // what is in view says so too
    // far out an answer never reaches the edges of the screen. What came for this very part is still here while it is asked for again
    tell({ stop, asking: part, blank: !had && !(S.viewData[id] && S.state[id]?.got === part), far: false, wait: '' });
    try {
      const all = await L.view.load(b, z, { signal: stop.signal, say: wait => tell({ wait }) });
      if (!valid()) return;
      const d = narrowed(id, all),
        old = S.viewData[id],
        same = old && (d.frame || (d.whole && old.whole)) && unchanged(old, d);
      S.viewData[id] = d;
      if (!same) D.draw(id, d, 'V-' + id);
      if (L.load) D.show('L-' + id, false);
      S.state[id].near = true;
      area.count(id);
      note(id, { asking: '', got: part, near: true, viewErr: null, stale: null, viewAt: Date.now() });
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
      note(id, {
        asking: '',
        viewAt: Date.now(),
        near: !!keep,
        ...(keep ? { stale: e.message } : { viewErr: e.message }),
      });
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
      if (s.busy || s.asking) continue;
      if (s.needs && !L.needs()) inView(id);
      else if (L.load && s.at && now - s.at > age(id)) refresh(id);
      else if (L.view && s.viewAt && now - s.viewAt > (s.viewErr ? 12e4 : L.view.every || Infinity)) inView(id, true);
    }
    if (now - minute > 6e4) {
      minute = now;
      for (const id of S.on) rows[id]?.(); // "2 minutes ago" should not stand still
      if (S.looks.daynight) looks.night();
    }
  });

  /* Aircraft fly on between two answers. From far away a few seconds of that are less than a pixel. */
  let flown = 0;
  whileShown(el, 1000, () => {
    if (!map.isMoving()) D.words();
    const now = Date.now(),
      z = map.getZoom();
    if (now - flown < (z > 9 ? 900 : z > 6 ? 2900 : 9900) || map.isMoving()) return;
    flown = now;
    for (const id of S.on) {
      const near = S.viewData[id],
        d = near || S.data[id];
      if (!d?.course) continue;
      d.course.forEach((c, i) => c && ([d.lat[i], d.lon[i]] = flownOn(c, now)));
      D.draw(id, d, (near ? 'V-' : 'L-') + id);
      const f = S.from,
        i = S.sel && f?.layer === id ? d.lat.findIndex((_, i) => d.id(i) === f.key) : -1;
      if (i >= 0 && d.course[i]) {
        pin((S.at = spotOf(d, i)));
        flight(S.sel);
      }
    }
  });

  /* Of the whole world all there are; of what is only loaded from close up, those in view. */
  const howMany = (d, id) => area.seen(id) ?? d.total ?? d.n;

  /* ---- what is shown, as buttons on the map ---- */
  const shownHere = new Set(), // everything that was on since this section was opened, so that it can be brought back
    line = strip({
      turn: (id, on) => (id === 'choro' ? chooseMeasure(on ? lastMeasure : '') : turn(id, on)),
      all: () => pressAll(),
    }),
    /* The button for everything: hides it, brings it back, or begins again with the usual layers where nothing is left. */
    nothing = () => !away && !S.on.size && !S.measure && MODULES[S.module]?.on.length > 0,
    pressAll = () => (away ? bringBack() : nothing() ? usual() : hideAll()),
    allWords = () => (away ? 'Show again' : nothing() ? 'Usual layers' : 'Hide all');
  el.append(line.el);
  const film = player(
      map,
      () => chips(),
      l =>
        toast(
          l.length > 3
            ? `${l.length} pictures of the last two hours are not there. They are left out.`
            : `There is no picture of ${l.map(clockAt).join(' and ')}, so it is left out.`,
        ),
    ),
    clockAt = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  let away = null, // what "Hide all" took away
    lastMeasure;
  // how many, or the words that say more than a number; "on" is what the button itself says
  const nameOf = id => shown(id)?.name || LAYERS[id].name, // some are called after what is in them
    pillText = (d, id) => (d.text === 'on' ? '' : d.text || howMany(d, id));
  function chips() {
    const M = MEASURES.find(m => m.id === (S.measure || lastMeasure)),
      l = Object.keys(LAYERS)
        .filter(id => shownHere.has(id))
        .map(id => {
          const s = S.state[id] || {},
            d = shown(id);
          return {
            id,
            name: nameOf(id),
            ...signOf(LAYERS[id], d),
            on: S.on.has(id),
            // of areas and lines only what says more than the number of pieces they are drawn with
            text: s.err || s.viewErr ? 'failed' : unread(id) ? '…' : d?.type === 'points' ? pillText(d, id) : (/areas|lines/.test(d?.type) && d.text) || '', // prettier-ignore
          };
        });
    for (let i = l.length; i--;) {
      const { id, on } = l[i],
        d = on && shown(id);
      if (!d?.frames?.length) continue;
      const run = film.at(id);
      l.splice(i + 1, 0, {
        id: id + '>play',
        name: !run ? 'Play the last 2 hours' : run.going ? clockAt(run.t) + (run.of ? `, loading ${run.have} of ${run.of}` : '') : `Loading ${run.have} of ${run.of}…`, // prettier-ignore
        says: run ? `Stop: ${LAYERS[id].name}` : `Play the last 2 hours: ${LAYERS[id].name}`,
        icon: run ? '■' : '▶',
        on: true,
        act: () => film.press(id, shown(id)),
      });
    }
    if (M) l.push({ id: 'choro', name: M.name, color: rampOf(M)[3], on: !!S.measure });
    line.update(l, away && [...away.on, away.measure ? 'choro' : ''], allWords());
    lately.update();
    if (offBtn) offBtn.textContent = allWords();
  }
  function hideAll() {
    away = { on: [...S.on], measure: S.measure || '' };
    [...S.on].forEach(i => turn(i, false));
    chooseMeasure('');
    put('hidden.' + S.module, away);
    chips();
  }
  /* Has just these layers on, and this colour for the countries. */
  function setLayers(on, by) {
    const was = [...S.on];
    for (const i of was) if (!on.includes(i)) turn(i, false);
    for (const i of on) if (!was.includes(i)) turn(i, true);
    if ((S.measure || '') !== by) chooseMeasure(by, true);
  }
  const keepAway = a => put('hidden.' + S.module, (away = a));
  /* What this section shows at first: its usual layers, and the panels beside the map. Somebody may have spent some time on choosing
     others, so there is a way back. back(): to what the map showed. */
  function usual(back) {
    const { on, measure = '' } = MODULES[S.module],
      was = { on: [...S.on], by: S.measure || '', away },
      layers = on.length !== was.on.length || on.some(i => !was.on.includes(i)) || was.by !== measure,
      panels = el.classList.contains('sidehid');
    if (layers) {
      keepAway(null);
      setLayers(on, measure);
    }
    if (panels) S.toggleSides();
    const what = [layers && 'the usual layers', panels && 'the panels'].filter(Boolean).join(' and ');
    if (!what) return;
    toast(`${what[0].toUpperCase()}${what.slice(1)} are back.`, null, {
      t: 'Undo',
      run: () => {
        if (panels) S.toggleSides();
        if (layers) {
          setLayers(was.on, was.by);
          keepAway(was.away);
          chips();
        }
        back?.();
      },
    });
  }
  function bringBack() {
    const { on, measure } = away;
    put('hidden.' + S.module, (away = null));
    on.filter(i => LAYERS[i]).forEach(i => turn(i, true));
    chooseMeasure(measure);
  }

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
    D.single('cones', f, { type: 'fill', paint: { 'fill-color': '#ffd873', 'fill-opacity': 0.3 } }, 'slot-top');
  }

  /* ---- country colours ---- */
  const legend = h('div', { class: 'legendbox', hidden: true, role: 'group', 'aria-label': 'What the country colours mean' });
  el.append(legend);
  let unfolded = null; // what the reader chose: the whole key, or only a strip with both ends
  /* On a small map the key is only a strip of its colours until somebody presses it. */
  function foldLegend() {
    const c = covered(),
      small = compact() || (box.clientWidth - c.left - c.right) * (box.clientHeight - padding().bottom) < 42e4,
      open = unfolded ?? !small;
    legend.classList.toggle('folded', !open);
    const b = legend.querySelector('.keystrip');
    b?.setAttribute('aria-expanded', open);
    if (b) b.title = open ? 'Fold this key' : 'Show the whole key';
  }
  let paint = 0; // only the newest call may draw
  const clear = baseStyle().layers.find(l => l.id === 'sat').paint,
    dim = on => {
      for (const k in DIM) map.setPaintProperty('sat', k, on ? DIM[k] : clear[k]);
    };
  /* Stripes over a country whose figure is an old one. */
  function stripes() {
    if (map.hasImage('stripes')) return;
    const N = 16,
      px = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) if (((i % N) + Math.floor(i / N)) % N < 5) px.set([11, 9, 16, 200], i * 4);
    map.addImage('stripes', { width: N, height: N, data: px }, { pixelRatio: 2 });
  }
  async function paintCountries(id) {
    const run = ++paint;
    S.measure = id || null;
    if (id) lastMeasure = id;
    chips();
    if (pick) pick.value = id || '';
    legend.hidden = !id;
    S.choro = null;
    const M = MEASURES.find(m => m.id === id);
    if (M) set(legend, h('b', M.name), spinner());
    await ready;
    if (run !== paint) return;
    for (const l of ['choro-old', 'choro']) if (map.getLayer(l)) map.removeLayer(l);
    if (map.getSource('choro')) map.removeSource('choro');
    if (!M) return dim(false);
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
        ramp = rampOf(M),
        colors = q.length ? [...q, 0].map((_, i) => ramp[Math.round((i * (ramp.length - 1)) / q.length)]) : [ramp[3]],
        color = x => (Number.isFinite(x) ? colors[q.filter(t => x >= t).length] : '#00000000');
      if (!vals.length) throw new Error('No figures came with this.');
      map.addSource('choro', {
        type: 'geojson',
        data: collect(
          shapes.map((c, i) => ({
            type: 'Feature',
            geometry: { type: c.t, coordinates: c.g },
            properties: { i, c: color(v.get(key(c))), old: !!v.old?.(key(c)) },
          })),
        ),
      });
      stripes();
      const layer = (id, more, paint) =>
        map.addLayer({ id, type: 'fill', source: 'choro', ...more, paint: { 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.94, 9, 0.25], ...paint } }, 'slot-area'); // prettier-ignore
      layer('choro', {}, { 'fill-color': ['get', 'c'], 'fill-outline-color': '#0b0910' });
      layer('choro-old', { filter: ['get', 'old'] }, { 'fill-pattern': 'stripes' });
      dim(true);
      S.choro = { M, v, shapes, key };
      const f = M.fmt,
        aged = shapes.map(key).filter(k => v.old?.(k)).map(k => v.of.get(k)), // prettier-ignore
        span = l => (Math.min(...l) < Math.max(...l) ? `${Math.min(...l)} to ${Math.max(...l)}` : `${l[0]}`),
        words = i =>
          !q.length
            ? f(vals[0])
            : i === 0
              ? `Under ${f(q[0])}`
              : i === q.length
                ? `${f(q[i - 1])} or more`
                : range(f(q[i - 1]), f(q[i]));
      set(
        legend,
        h(
          'button',
          {
            type: 'button',
            class: 'keystrip',
            onclick: () => {
              unfolded = legend.classList.contains('folded');
              foldLegend();
            },
          },
          h('b', M.name),
          h(
            'span',
            { class: 'ends' },
            h('span', bare(f(vals[0]), f(vals.at(-1)))),
            h('i', { class: 'ramp' }, colors.map(c => h('i', { style: { background: c } }))), // prettier-ignore
            h('span', f(vals.at(-1))),
          ),
        ),
        h(
          'ul',
          { class: 'classes' },
          colors.map((c, i) => h('li', h('i', { style: { background: c } }), words(i))),
        ),
        h(
          'div',
          { class: 'fine' },
          `${plural(vals.length, 'place')}, from ${range(f(vals[0]), f(vals.at(-1)))}.${v.years ? ` Figures of ${v.years}.` : ''} `,
          aged.length > 0 && [
            h('i', { class: 'striped', style: { '--lc': ramp[3] } }),
            ` Striped: ${plural(aged.length, 'older figure')}, of ${span(aged)}. `,
          ],
          v.gone?.size
            ? `Uncoloured: no figure, or only one from ${span([...v.gone.values()].map(x => x[1]))}. `
            : 'Uncoloured: no figure. ',
          M.note && M.note + ' ',
          link(M.source, M.url),
        ),
        M.states && wayBtn,
      );
      S.choro.classes = colors.map((c, i) => [c, words(i)]);
      foldLegend();
      way();
    } catch (e) {
      if (run !== paint) return;
      dim(false);
      set(
        legend,
        h('b', M.name),
        h('p', { class: 'err' }, `Could not load: ${e.message}`),
        btn('Try again', () => paintCountries(id), 'sm'),
      );
    }
  }
  /* still: an address chose it, which also says where the map is. */
  const chooseMeasure = (id, still) => {
    put('measure.' + S.module, id || '');
    bar.now();
    const painted = paintCountries(id);
    if (!still && MEASURES.find(m => m.id === id)?.states && !statesSeen()) toStates();
    return painted;
  };
  /* A measure of the states of the US says nothing where none of them is on the screen. Then its key leads there. */
  const LOWER48 = [-125, 24, -66.5, 49.5],
    statesSeen = () => {
      const c = covered(),
        [w, t] = [box.clientWidth, box.clientHeight],
        p = map.project([-96, 38.5]), // Kansas, and the globe must not turn it away
        back = map.unproject(p);
      return (
        !w ||
        (p.x > c.left && p.x < w - c.right && p.y > c.top && p.y < t - c.bottom && km(38.5, -96, back.lat, back.lng) < 300) ||
        (c => c.lng > LOWER48[0] && c.lng < LOWER48[2] && c.lat > LOWER48[1] && c.lat < LOWER48[3])(map.getCenter().wrap())
      );
    },
    toStates = () => {
      bar.leap();
      fit(LOWER48);
    },
    wayBtn = btn('Show the United States', toStates, 'sm way', { hidden: true }),
    way = () => (wayBtn.hidden = !S.choro?.M.states || statesSeen());
  map.on('moveend', way);

  /* ---- left: layers ---- */
  let pick, offBtn;
  /* A word of advice when so many layers lie on each other that little can be read. */
  const crowd = h('p', { class: 'fine crowd', role: 'status', hidden: true });
  const crowded = () => {
    const n = [...S.on].filter(id => LAYERS[id].type === 'points' || shown(id)?.type === 'points').length;
    crowd.hidden = n < 6;
    crowd.textContent = `${n} layers of dots are on. With fewer of them, or from closer, the map is easier to read.`;
  };
  const saver = h('input', { type: 'checkbox', checked: saving(), onchange: () => setSaving(saver.checked) }),
    saverRow = h(
      'label',
      { class: 'lay', style: { '--lc': '#b78ef6' } },
      saver,
      h('span', { class: 'n' }, 'Save data'),
      h('span'),
      h('span', { class: 'sub' }, 'Loads only the photos you look at, none ahead'),
    );
  addEventListener('hb:saver', () => (saver.checked = saving())); // it can be changed in Settings too
  const saveOn = () => {
    put('on.' + S.module, [...S.on]);
    bar.now();
  };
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
    if (s.asking && s.wait) return s.wait;
    if (s.err || s.viewErr) return `Could not load: ${s.err || s.viewErr}`;
    if (s.far) return 'Move closer to load this.';
    return (
      [
        s.stale && `Could not refresh (${s.stale})${s.since ? `, showing what came ${ago(s.since)}` : ''}`,
        d?.aged && `Could not refresh, showing what came ${ago(d.aged)}`,
        l.note,
        d?.note !== l.note && (typeof d?.note === 'function' ? d.note() : d?.note),
        d?.asOf && `Data from ${dated(d.asOf)}`,
        d?.mode === 'copy' && d.updated && !d.aged && `Copy from ${ago(d.updated)}`,
        d?.kind && `Only this kind is shown: ${d.kind}`,
        d?.less && d.twin.words(d.all.n - onlyKind(d.all, '', d.twin.is).n),
        d?.part,
        d?.left > 0 && `${num(d.left)} more ${[d.leftWhy || 'without a position'].flat().at(d.left === 1 ? 0 : -1)}`,
        d?.cut && `Only the first ${num(d.n)} are shown, move closer for the rest`,
      ]
        .filter(Boolean)
        .flatMap(t => t.replace(/\.$/, '').split('. '))
        // what the layer says of itself and what its copy says can be the same
        .filter((t, i, l) => l.findIndex(x => x.toLowerCase() === t.toLowerCase()) === i)
        .join('. ')
    );
  }
  /* A choice to show only a part of a layer, such as strong fires. */
  function onlyBox(l) {
    const [words, name] = l.only,
      i = h('input', {
        type: 'checkbox',
        checked: !!pref(name),
        onchange: () => {
          put(name, i.checked || undefined);
          refresh(l.id);
        },
      });
    return h('label', { class: 'only' }, i, words);
  }
  function layerRow(l) {
    const inp = h('input', {
        type: 'checkbox',
        checked: S.on.has(l.id),
        onchange: () => {
          if (inp.checked) usedLayer(l.id);
          turn(l.id, inp.checked);
        },
      }),
      name = h('span', { class: 'n' }, l.name),
      c = h('span', { class: 'c' }),
      sub = h('span', { class: 'sub' }),
      under = h('div', { class: 'layunder' }),
      line = h('div', h('label', { class: 'lay' }, inp, name, c, sub), under);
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
          : unread(l.id)
            ? 'loading'
            : !d
              ? ''
              : d.text || num(howMany(d, l.id)) + (s.near && !d.whole && LAYERS[l.id].load ? ' here' : '');
      name.textContent = nameOf(l.id);
      // the colours that are on the map now
      const sign = swatch(l, d || undefined);
      line.style.setProperty('--lc', /^#/.test(sign) ? sign : l.color);
      /^#/.test(sign) ? line.style.removeProperty('--lm') : line.style.setProperty('--lm', sign);
      sub.className = 'sub' + (bad ? ' err' : '');
      sub.textContent = about(l);
      // buttons and colour keys are only made anew when they change, so that the keyboard does not lose its place
      const key = d?.key || l.key,
        now = [on && l.only && 'only', on && key && 'key' + key.map(k => k[0]), on && s.needs && 'needs', err && 'err']
          .filter(Boolean)
          .join();
      if (now !== was) {
        was = now;
        set(
          under,
          now.includes('only') && onlyBox(l),
          now.includes('key') &&
            h(
              'ul',
              { class: 'key', 'aria-label': 'Colours of ' + l.name },
              key.map(([k, t], i) => h('li', h('i', signIn(l, k, i)), typeof t === 'function' ? t() : t)),
            ),
          now.includes('needs') && btn('Open Settings', () => dispatchEvent(new Event('hb:settings')), 'sm'),
          now.includes('err') &&
            btn('Try again', () => (LAYERS[l.id].load && !S.data[l.id] ? turn(l.id, true, true) : inView(l.id, true)), 'sm', {
              'aria-label': 'Try again: ' + l.name,
            }),
        );
      }
      counts[l.group]?.();
      crowded();
    };
    rows[l.id]();
    return (rows[l.id].line = line);
  }
  /* A colour in the key under a layer, in the shape that its things have on the map. */
  function signIn(l, color, line) {
    const mark = line < (l.marks?.length || 0) && shapeOf(l, color);
    if (mark === 'stripes') return { class: 'striped', style: { '--lc': color } };
    return mark ? { class: 'shape', style: { background: shapes([[mark, color]]) } } : { style: { background: color } };
  }
  const counts = {};
  let lately = latelyUsed(() => false, {});
  function layerPanel() {
    for (const k in rows) delete rows[k];
    for (const k in counts) delete counts[k];
    const M = MODULES[S.module],
      groups = [];
    lately = latelyUsed(id => M.groups.includes(LAYERS[id].group) || S.module === 'world', {
      turn: (id, on) => {
        if (on) usedLayer(id);
        turn(id, on);
      },
      isOn: id => S.on.has(id),
    });
    const grp = g => {
      const cnt = h('span', { class: 'cnt' }),
        body = h(
          'details',
          { class: 'grp', open: g.layers.some(l => S.on.has(l.id)) || M.groups.length < 4 },
          h('summary', g.name, cnt),
          g.layers.map(layerRow),
        );
      groups.push({ el: body, name: g.name, rows: g.layers.map(l => ({ id: l.id, el: rows[l.id].line })) });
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
      [false, true].map(us =>
        h(
          'optgroup',
          { label: us ? 'The states of the US' : 'The countries' },
          MEASURES.filter(m => !!m.states === us).map(m => h('option', { value: m.id }, m.name)),
        ),
      ),
    );
    pick.value = S.measure || '';
    /* What fits the words in the box beside the layers of this section: measures for the countries, and layers of other sections. */
    const elsewhere = new Map(), // a layer of another section -> its line
      besides = (fits, inText) => {
        const m = MEASURES.filter(x => inText(`${x.name} countries`)),
          l = GROUPS.filter(g => !M.groups.includes(g.id) && g.id !== 'crime').flatMap(g =>
            g.layers.filter(x => fits(x.id, g.name)),
          );
        return [
          m.length > 0 && [
            h('h3', 'Colour the countries by'),
            m.map(x => btn(x.name, () => chooseMeasure(S.measure === x.id ? '' : x.id), 'sm')),
          ],
          l.length > 0 && [
            h('h3', 'In other sections'),
            l.map(x => {
              if (!elsewhere.has(x.id)) elsewhere.set(x.id, layerRow(x));
              return elsewhere.get(x.id);
            }),
          ],
        ];
      };
    const all = GROUPS.filter(g => M.groups.includes(g.id)).map(grp);
    set(
      side,
      panel(
        'Layers',
        [
          layerFinder(groups, besides),
          lately.el,
          crowd,
          all,
          h(
            'details',
            { class: 'grp', open: !!S.measure },
            h('summary', 'Countries'),
            h('p', { class: 'fine' }, 'Colours the countries, or the states of the US, by one measure.'),
            pick,
            h('div', { style: { height: '9px' } }),
          ),
          h(
            'details',
            { class: 'grp' },
            h('summary', 'Map look'),
            LOOKS.map(([id, n, , more]) => {
              const i = h('input', {
                type: 'checkbox',
                checked: S.looks[id],
                onchange: () => looks.choose(id, i.checked),
              });
              return h(
                'label',
                { class: 'lay', style: { '--lc': '#b78ef6' } },
                i,
                h('span', { class: 'n' }, n),
                more && h('span'),
                more && h('span', { class: 'sub' }, more),
              );
            }),
            saverRow,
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
          actions: (offBtn = btn(allWords(), pressAll, 'sm ghost', {
            title: 'Every layer and the country colours',
          })),
        },
      ),
    );
  }

  /* ---- right: selected, news and alerts, in this area ---- */
  const selB = h('div'),
    feedB = h('div'),
    area = areaPanel(
      S,
      shown,
      (id, d, i) => {
        const at = spotOf(d, i);
        choose({ id, d, i });
        map.easeTo({ center: at });
      },
      id => {
        rows[id]?.();
        chips();
      },
      showKind,
    );
  const selP = panel('Selected', selB, {
      actions: btn('Close', () => select(null), 'sm ghost', {
        title: 'Closes this and lets go of what was chosen. Escape does the same.',
      }),
      hide: false,
    }),
    feedP = panel('News and alerts', feedB, { id: 'feed', cls: 'grow2' }),
    areaP = panel('In this area', area.el, { id: 'area' }),
    asideB = h('div'),
    asideP = panel('Reports', asideB, { id: 'aside', cls: 'grow2' }); // a board may put a list of its own here
  asideP.hidden = true;
  right.append(selP, feedP, asideP, areaP);
  const spotOf = (d, i) => (d.spot ? d.spot(i) : d.lon && [d.lon[i], d.lat[i]]); // areas and lines have none
  const pin = at =>
    D.single('pin', at ? [D.point(at, {})] : [], {
      type: 'circle',
      paint: { 'circle-radius': 15, 'circle-color': '#0000', 'circle-stroke-color': '#c99bff', 'circle-stroke-width': 3 },
    });
  /* A line in pieces that do not cross the edge of the map. */
  const cut = t => {
    const seg = [[]];
    (t || []).forEach((p, i) => {
      if (i && Math.abs(p[0] - t[i - 1][0]) > 180) seg.push([]);
      seg.at(-1).push(p);
    });
    return seg.filter(s => s.length > 1);
  };
  function trail(t) {
    const coordinates = cut(t);
    D.single(
      'track',
      coordinates.length ? [{ type: 'Feature', geometry: { type: 'MultiLineString', coordinates }, properties: {} }] : [],
      { type: 'line', paint: { 'line-color': '#e6d9ff', 'line-width': 1.6, 'line-dasharray': [2, 2] } },
    );
  }
  /* An aircraft: where it was heard so far, up to where it is now, and dashed where its flight usually goes. */
  function flight(d) {
    const { seen = [], usual = [] } = d?.way?.() || {},
      shape = l => cut(l).map(s => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: s }, properties: {} })),
      paint = { 'line-color': '#f4ecff', 'line-opacity': 0.9 };
    D.single('usual', shape(usual), { type: 'line', paint: { ...paint, 'line-width': 1.4, 'line-dasharray': [3, 3] } });
    D.single('flown', shape(seen.length && S.at ? [...seen, S.at] : []), {
      type: 'line',
      paint: { ...paint, 'line-width': 2.6 },
    });
  }
  /* The whole of a long thing, such as a cable, in a light line with a dark edge. */
  function light(l) {
    const f = l?.length ? [{ type: 'Feature', geometry: { type: 'MultiLineString', coordinates: l }, properties: {} }] : [],
      layout = { 'line-cap': 'round', 'line-join': 'round' };
    D.single('lit-edge', f, { type: 'line', layout, paint: { 'line-color': '#1b0f2e', 'line-width': 8, 'line-opacity': 0.8 } });
    D.single('lit', f, { type: 'line', layout, paint: { 'line-color': '#f4ecff', 'line-width': 3.6 } });
  }
  /* Moves until all of it is in view, or as much as one side of the Earth shows. */
  function whole(l) {
    const rest = fitAll(l);
    if (rest.length)
      toast('The rest of it lies on the other side of the Earth.', null, { t: 'Show that part', run: () => whole(rest) });
  }
  /** Where the chosen thing is, as { lat, lon, name, own }. */
  const spotNow = name => {
      const [lon, lat] = S.sel.pos || S.at;
      return { lat, lon, name, own: S.sel.mine };
    },
    /* Where the reader is never stands in an address. Then the other part begins with the shared place or offers it. */
    lead = (p, hash, whole) => {
      goHere(p, 'map');
      location.hash = p.own ? hash : whole;
    },
    onward = (label, hash) =>
      btn(
        label,
        () => {
          const p = spotNow(S.sel.here || S.sel.placeName);
          lead(p, hash, `${hash}/${p.lat.toFixed(4)},${p.lon.toFixed(4)},${encodeURIComponent(p.name)}`);
        },
        'sm',
      ),
    geoint = (name, label = 'Open in Geolocation', older) =>
      btn(label, () => lead(spotNow(name), '#/investigate/geoint', geoLink({ ...spotNow(name), older })), 'sm', {
        title: older ? 'How this place looked in earlier years' : 'Older satellite pictures, Sun and shadow, and what is near it',
      });
  /* A layer with things near the chosen place, pressed in the list of what is near. Crimes have a section of their own. */
  async function putOn(r, place) {
    if (/^crime/.test(r.id))
      return lead(
        place,
        '#/map/crime',
        `#/map/crime/${place.lat.toFixed(4)},${place.lon.toFixed(4)},${encodeURIComponent(place.name)}`,
      );
    if (S.on.has(r.id)) return turn(r.id, false);
    // so far out that the nearest ones are on the screen
    const k = Math.max(1, (r.near.slice(0, 3).at(-1)?.k || 0) * 1.25),
      up = k / 110.57,
      side = up / Math.max(0.1, Math.cos((place.lat * Math.PI) / 180)),
      b = map.getBounds(),
      far = r.near[0] && !(b.contains([place.lon - side, place.lat - up]) && b.contains([place.lon + side, place.lat + up]));
    if (far) fit([place.lon - side, place.lat - up, place.lon + side, place.lat + up]);
    await S.show(r.id);
  }
  /* The photo under a chosen place: when it was taken. Another one is shown from another height, so it is asked for again then. */
  async function photoDate(d = S.sel) {
    const z = map.getZoom(),
      step = Math.round(z);
    if (!d?.photo || d !== S.sel || !S.at || d.photo.step === step) return;
    const near = hasDate(z) && S.looks.sat;
    d.photo = { ...d.photo, step, words: near ? d.photo.words || 'Asking when it was taken…' : '' };
    select(d, S.at, { quiet: true });
    if (!near) return;
    const words = await photoWords(S.at[1], S.at[0], z).catch(() => 'When it was taken could not be asked');
    if (S.sel !== d || d.photo.step !== step) return;
    d.photo = { ...d.photo, words };
    select(d, S.at, { quiet: true });
  }
  /* Weather, clock and the date of the photo for a place whose card is open. Where the reader is goes to these sources only when a
     button is pressed for it. */
  async function enrich(d, lat, lon) {
    const again = () => S.sel === d && select(d, S.at, { quiet: true }),
      ask = async () => {
        d.extra = spinner('Looking up the weather…');
        d.photo = {};
        again();
        await new Promise(r => setTimeout(r, 400)); // who only came past it, or pressed twice to get closer, does not ask for it
        if (S.sel !== d) return;
        photoDate(d);
        d.facts.push(...(await weatherOf(lat, lon)));
        d.extra = null;
        again();
      };
    if (!d.mine) return ask();
    d.extra = btn('Weather and date of the photo', ask, 'sm', { title: 'Asks Open-Meteo and Esri about this place' });
    again();
  }
  /* How far a thing can have moved since it was seen. Around the poles a circle is no circle on the map, so none is drawn there. */
  function reach(at, km) {
    const ok = at && km && Math.abs(at[1]) + km / 111 < 85,
      ring = Array.from({ length: 73 }, (_, i) => dest(at?.[1], at?.[0], i * 5, km)),
      f = ok ? [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} }] : [];
    D.single('reach', f, { type: 'fill', paint: { 'fill-color': '#e6d9ff', 'fill-opacity': 0.09 } }, 'slot-area');
    D.single(
      'reach-l',
      f,
      { type: 'line', paint: { 'line-color': '#e6d9ff', 'line-width': 1, 'line-opacity': 0.5, 'line-dasharray': [3, 3] } },
      'slot-area',
    );
  }
  let stopPicture,
    asking = null, // the spot that was pressed last, as long as its card is not there yet
    parts, // the pieces of the panel that change while an item stays selected
    around; // the list of what is near a place
  /**
   * Shows one item. at: [lon, lat]. quiet: the same item with newer facts, so nothing opens, scrolls or loses the keyboard.
   * from: { layer, key } so that a moving thing can be found again. spot: everything at the same place, to pick from.
   */
  function select(d, at, { quiet, from, spot } = {}) {
    const again = quiet || (d && d.title === S.sel?.title && String(at) === String(S.at)); // the same one, written anew
    S.sel = d;
    S.at = at;
    ready.then(() => S.sel === d && (pin(at), flight(d)));
    if (d && quiet && parts) return parts.fill(d);
    asking = null;
    stopPicture?.();
    around?.stop();
    stopPicture = parts = around = null;
    S.from = from;
    bar.soon();
    ready.then(() => S.sel === d && trail(typeof d?.track === 'function' ? d.track() : d?.track));
    ready.then(() => S.sel === d && (reach(at, d?.reach), light(d?.lit)));
    selP.hidden = !d;
    el.classList.toggle('chosen', !!d);
    if (!d) {
      set(selB);
      if (el.dataset.sheet === 'item') sheet('');
      return;
    }
    const title = h('h3', { class: 'seltitle' }),
      sub = h('p', { class: 'note' }),
      list = h('div'),
      extra = h('div');
    parts = {
      fill(x) {
        const p = x.pos || S.at;
        title.textContent = x.title;
        sub.textContent = x.sub || '';
        set(
          list,
          facts([
            ...(x.facts || []),
            x.photo?.words && ['Satellite photo', x.photo.words],
            ['Source', x.source || x.layer],
            p && ['Position', p[1].toFixed(5) + ', ' + p[0].toFixed(5)],
          ]),
        );
        set(extra, x.extra);
      },
    };
    parts.fill(d);
    // what came from a copy may be a few days old: the rest arrives when its source answers
    d.newest?.().then(
      x => S.sel === d && select({ ...d, ...x, newest: null }, S.at, { quiet: true }),
      () => {},
    );
    const isPlace = at && d.placeName && d.here !== false; // the middle of a country or a sea is no place one looks at
    const picture = d.own ? d.own() : (d.img || d.video || d.yt) && camera(d);
    stopPicture = picture?.stop;
    if (!frugal()) picture?.peek?.(); // a camera that only sends video shows a picture out of it
    set(
      selB,
      title,
      sub,
      // it came from another part: the way back stands where it is seen first
      d.back &&
        h(
          'div',
          { class: 'row', style: { margin: '8px 0' } },
          btn(d.back[0], () => (location.hash = d.back[1]), 'sm'),
        ),
      d.others?.length > 0 && namesakes(d),
      // what is around it comes first: who asks for a place wants to know that, and the rest of the card is long
      (around =
        (isPlace &&
          nearHere(spotNow(d.here || d.placeName), {
            auto: d.look,
            show: r => putOn(r, spotNow(S.sel.here || S.sel.placeName)),
            isOn: id => S.on.has(id),
          })) ||
        null)?.el,
      picture,
      d.embed &&
        h('iframe', {
          src: d.embed,
          title: d.title,
          allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
          allowfullscreen: true,
          class: 'selvideo',
          referrerpolicy: 'strict-origin-when-cross-origin', // YouTube refuses pages that do not say who they are
        }),
      list,
      d.spark &&
        lineChart({ series: [{ name: 'Ships a day', color: 'var(--c1)', points: d.spark }], height: 120, label: 'Ships a day' }),
      d.text && h('p', { class: 'note', style: { whiteSpace: 'pre-line', margin: '6px 0' } }, d.text),
      extra,
      h(
        'div',
        { class: 'row', style: { marginTop: '9px' } },
        // down to the street only where there is something at an address. Of a country or a storm two steps nearer say more
        at && btn('Go closer', () => leave(() => fly(S.at, Math.min(19, Math.max(map.getZoom() + 2, d.zoomTo ?? 15)))), 'sm'),
        d.board && btn(d.board[2] || 'Show readings', () => S.openBoard(d.board[0], d.board[1]), 'sm'),
        // what is from the open case is there already
        d.inCase
          ? btn('Show on the graph', () => onGraph(d.inCase), 'sm')
          : [
              keepBtn(parcel),
              btn('Save and open the graph', investigate, 'sm', { title: 'Adds it to the open investigation and goes there' }),
            ],
        btn('What you saved', async () => (await import('../inv/savedlist.js')).showSaved(), 'sm ghost', {
          title: 'The list of all you saved from the map and other parts, with your notes',
        }),
        d.lit?.length > 0 &&
          btn('See all of it', () => leave(() => whole(d.lit.flat().map(([lon, lat]) => ({ lat, lon })))), 'sm'),
        at &&
          btn(
            'Copy position',
            () => {
              const [x, y] = S.sel.pos || S.at;
              copy(y.toFixed(6) + ', ' + x.toFixed(6));
            },
            'sm',
          ),
        // on a phone this card covers the button on the map that does the same
        at &&
          !d.inCase &&
          S.module !== 'crime' &&
          btn('Link to this', showViews, 'sm', {
            title: 'An address that opens the map here with this chosen, and your saved views',
          }),
        at && !isPlace && geoint(d.title),
      ),
      // for a place: straight on to what the other parts of the app know about it
      isPlace &&
        h(
          'div',
          { class: 'row', style: { marginTop: '9px' }, role: 'group', 'aria-label': 'More about this place' },
          h('span', { class: 'fine' }, 'More about this place:'),
          onward('Crimes', '#/map/crime'),
          onward('Cameras', '#/cameras'),
          onward('Night sky', '#/astro/sky'),
          geoint(d.placeName),
          geoint(d.placeName, 'Older photos', true),
        ),
      d.links?.length &&
        h(
          'div',
          { class: 'col', style: { marginTop: '9px', gap: '3px' } },
          d.links.map(l => l[1] && link(l[0], l[1])),
        ),
      d.members && parted(d.members),
      others(spot, from, d.members),
    );
    if (!again) selP.body.scrollTop = right.scrollTop = 0; // the next thing begins at its name, however far the last one was read
    if (!compact()) return;
    if (el.dataset.sheet !== 'details') sheet('item');
    // the card lies over the lower part of the map, so the map moves until the spot is in the middle of what is left
    if (at && !trip) ready.then(() => S.sel === d && !trip && map.easeTo({ center: at, padding: padding(), duration: 350 }));
  }
  /* After a search the reader may have meant another place of this name. Two stand there at once, so that a phone keeps its room. */
  function namesakes(d) {
    const line = all =>
      set(
        el,
        h('span', { class: 'note' }, 'Meant another one?'),
        (all ? d.others : d.others.slice(0, 2)).map(o =>
          btn(
            o.name === d.title && o.sub ? o.sub : [o.name, o.sub].filter(Boolean).join(', '),
            () => S.go({ ...o, others: [{ ...d.place, others: null }, ...d.others.filter(x => x !== o)] }),
            'sm',
          ),
        ),
        !all && d.others.length > 2 && btn(`${d.others.length - 2} more`, () => line(true), 'ghost sm'),
      );
    const el = h('div', { class: 'row namesakes', role: 'group', 'aria-label': 'Other places of this name' });
    line(d.others.length < 4);
    return el;
  }
  /* What belongs to the chosen thing, such as the cables of a landing point. A press goes there. */
  function parted({ title, l }) {
    const few = 8,
      list = h('ul', { class: 'list' }),
      draw = n =>
        set(
          list,
          l
            .slice(0, n)
            .map(x =>
              h(
                'li',
                h(
                  'button',
                  { type: 'button', class: 'item', onclick: () => select(...x.open()) },
                  h('span', { class: 't' }, x.title),
                  x.sub && h('span', { class: 's' }, x.sub),
                ),
              ),
            ),
          l.length > n &&
            h(
              'li',
              btn(`Show all ${l.length}`, () => draw(l.length), 'sm ghost'),
            ),
        );
    draw(l.length > few + 2 ? few : l.length);
    return h('div', { class: 'atspot' }, h('h3', title), list);
  }
  /* Things on top of each other can only be clicked one at a time, so the rest are listed, without those that are listed already. */
  function others(spot, from, members) {
    const listed = new Set(members?.l.map(x => x.title)),
      rest = (spot || [])
        .filter(o => !(o.id === from?.layer && o.i === from.i))
        .map(o => ({ o, x: o.d.get(o.i) }))
        .filter(({ x }) => !listed.has(x.title));
    if (!rest.length) return null;
    return h(
      'div',
      { class: 'atspot' },
      h('h3', `${rest.length} more at this spot`),
      h(
        'ul',
        { class: 'list' },
        rest.map(({ o, x }) =>
          h(
            'li',
            h(
              'button',
              { type: 'button', class: 'item', onclick: () => choose(o, S.at, spot) },
              h('span', { class: 't' }, x.title),
              h('span', { class: 's' }, x.brief || [LAYERS[o.id].name, x.kind !== x.title && x.kind].filter(Boolean).join(', ')),
            ),
          ),
        ),
      ),
    );
  }
  const described = (id, d, i) => {
    const x = d.get(i);
    return {
      ...x,
      // for a case: who published it, and when a moving thing was there. A layer of many publishers names them all: then it is the one
      // who runs this very thing
      by:
        x.source ||
        (x.run && d.source?.includes(x.run) ? x.run : d.mode === 'yours' ? '' : d.source) ||
        x.layer ||
        LAYERS[id].name,
      home: d.url,
      moves: d.moves,
      moment: x.seen || (d.moves && ((d.mode === 'copy' && d.asOf) || d.updated)),
      zoomTo: x.zoomTo ?? LAYERS[id].zoomTo ?? (d.type === 'points' ? undefined : 0),
      layer: x.layer || `${d.source || LAYERS[id].name}${d.updated && d.mode === 'copy' ? ', copy from ' + ago(d.updated) : ''}`,
    };
  };
  /* Everything the publisher put at the same point is added to what was found under the pointer. */
  const atSpot = ({ id, d, i }, spot = []) => {
    const more = d.same?.(i).filter(k => !spot.some(o => o.id === id && o.i === k)) || [];
    return [...spot, ...more.map(i => ({ id, d, i }))];
  };
  const choose = (o, at = spotOf(o.d, o.i), spot) => {
    const { id, d, i } = o;
    select(described(id, d, i), at, { from: { layer: id, i, key: d.id?.(i) }, spot: atSpot(o, spot) });
  };
  /* After a refresh: a satellite, ship or aircraft that is selected moves on, and the panel with it. */
  function follow(id) {
    const f = S.from,
      d = shown(id);
    if (!S.sel || f?.layer !== id || f.key == null || !d?.moves) return;
    for (let i = 0; i < d.n; i++) if (d.id(i) === f.key) return select(described(id, d, i), spotOf(d, i), { quiet: true });
    select({ ...S.sel, sub: 'Not in the newest data. This is where it was last.' }, S.at, { quiet: true });
  }
  const parcel = async () => (await import('./send.js')).forCase(S.sel, S.at);
  async function investigate() {
    if (await keep(parcel)) location.hash = '#/investigate/graph';
  }
  async function onGraph(id) {
    (await import('../inv/model.js')).pick([id]);
    location.hash = '#/investigate/graph';
  }
  S.select = select;
  // kilometres or miles, chosen anew in Settings: what is on the screen is written again, where it stands
  addEventListener('hb:units', () => {
    const { layer, i } = S.from || {},
      d = layer && shown(layer);
    layerPanel();
    paintCountries(S.measure);
    area.now();
    if (news) {
      news.items = news.items.map(x => ({ ...x, ...x.anew?.() }));
      paintFeed();
    }
    if (S.sel?.place) S.go(S.sel.place, true);
    else if (S.sel?.placeName) place(...S.at);
    else if (S.sel && d && i < d.n) select(described(layer, d, i), S.at, { quiet: true });
  });
  /** Chooses the item of a layer that was made from this row, as if its dot had been pressed. */
  S.choose = async (id, row) => {
    let d;
    const find = () => {
      d = shown(id);
      return d ? d.rows.indexOf(row) : -1;
    };
    if (find() < 0 && S.kind[id]) showKind([id]); // it may be of another kind than the one that is shown
    if (find() < 0) await S.redraw(id); // a list may be a moment ahead of the map
    const i = find();
    if (i >= 0) choose({ id, d, i });
  };

  /* What the squares of the map have at a spot: 'sea', 'water' for a lake or a river, 'land', or nothing while they are on their way.
     fine: from close enough that small islands are in them. */
  function ground(lng, lat) {
    const at = map.project([lng, lat]),
      { clientWidth: w, clientHeight: h } = map.getCanvas();
    if (!map.isSourceLoaded('osm') || at.x < 0 || at.y < 0 || at.x > w || at.y > h) return {};
    const [f] = map.queryRenderedFeatures(at, { layers: ['water'] });
    return { on: !f ? 'land' : f.properties.class === 'ocean' ? 'sea' : 'water', fine: map.getZoom() >= 10 };
  }
  /* The name of a spot: { title, c: its country, if it is land or a lake of one, coast: [the nearest one, its distance] out at sea }. */
  function named(lng, lat) {
    const c = countryAt(lat, lng),
      { on, fine } = ground(lng, lat);
    // the outlines are some kilometres off and count the water along the coast to the country: the squares of the map know it better
    if (c && !(fine && on === 'sea')) return { title: commonName(c, lng), c };
    const sea = seaAt(lat, lng, on === 'water' ? 'Water' : 'Sea'),
      far =
        sea.km < 10
          ? `less than ${dist(10, 0)}`
          : `about ${dist(sea.km < 100 ? 5 * Math.round(sea.km / 5) : 10 * Math.round(sea.km / 10), 0)}`;
    return {
      // a rock that no list has: no country is made up for it
      title: on !== 'land' ? sea.name : sea.km > 25 ? 'A small island' : fine ? sea.name.replace(/^Sea/, 'Land') : sea.name,
      say: c?.say,
      coast: sea.coast && `${sea.coast[0].toUpperCase()}${sea.coast.slice(1)}, ${far}`,
    };
  }

  async function place(lng, lat, look) {
    const me = (asking = {});
    await borders().catch(() => {});
    if (me !== asking) return; // something else was chosen meanwhile
    const { title, c, coast, say: why = c?.say } = named(lng, lat),
      d = {
        title,
        placeName: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        sub: 'This spot on the map',
        by: 'A spot chosen on the map',
        zoomTo: 0, // a finger on a map of the whole Earth does not mean one street
        facts: [],
        look,
      },
      again = () => S.sel === d && select(d, [lng, lat], { quiet: true });
    const { M, v, shapes, key } = S.choro || {};
    if (coast) d.facts.push(['Nearest coast', coast]);
    if (why) d.facts.push([c?.shared ? 'Border' : 'Disputed', why]);
    /* A figure with the year it is from, where the countries have different ones. */
    const figure = k => {
      const [last, year] = v.gone?.get(k) || [];
      return v.has(k)
        ? M.fmt(v.get(k)) + (v.of ? ` (${v.of.get(k)})` : /^\d{4}$/.test(v.years) ? ` (${v.years})` : '')
        : year
          ? `No newer figure than ${year}, when it was ${M.fmt(last)}`
          : 'No figure';
    };
    if (M && !M.states && c && c.a2 !== '-99') d.facts.push([M.name, figure(key(c))]);
    if (M?.states) {
      const f = map.queryRenderedFeatures(map.project([lng, lat]), { layers: ['choro'] })[0];
      if (f) {
        const s = shapes[f.properties.i];
        d.title = s.n;
        d.facts.push([M.name, figure(s.n)]);
      }
    }
    d.facts.push(['Sun', sunWords(lat, lng), NOW]);
    select(d, [lng, lat]);
    say(`Selected: ${d.title}.`);
    enrich(d, lat, lng);
    // pressed before the squares of the map were there
    if (!ground(lng, lat).on) map.once('idle', () => S.sel === d && named(lng, lat).title !== title && place(lng, lat, look));
    const near = await nearestCity(lat, lng).catch(() => null);
    if (near) {
      // one across the border says so, and out at sea every one
      const over = !c || (c.a2 !== '-99' && near.cc !== c.a2) ? ` (${commonName(near.cc)})` : '';
      d.facts.unshift(['Nearest city', `${near.name}${over}, ${dist(near.d, 0)}`]);
      if (near.d < 30) {
        const land = near.cc === 'US' ? STATES[near.st] : commonName(near.cc);
        d.here = near.name;
        d.placeName = `Near ${[near.name, land].filter(Boolean).join(', ')} (${d.placeName})`;
      }
      again();
    }
  }

  /** Chooses the middle of the map and looks what this app has around it. */
  S.near = () => {
    const c = map.getCenter().wrap();
    place(c.lng, c.lat, true);
  };

  /* ---- pointer and keyboard ---- */
  function under(pt, pad) {
    const ls = map
      .getStyle()
      .layers.filter(l => /^[LV]-/.test(l.id) && !/^(raster|heatmap)$/.test(l.type))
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
      .filter(f => f.properties.part !== 'rim') // the edge of what is known is no thing
      .sort((a, b) => flat(a) - flat(b))
      .filter(f => !seen.has(keyOf(f)) && seen.add(keyOf(f)));
  }
  const keyOf = f => f.layer.source.replace('~', '') + (f.properties.i ?? f.properties.id ?? 'c' + f.properties.cluster_id);
  const itemOf = f => {
    const id = f.layer.source.slice(2).replace('~', ''), // the path of a storm belongs to the storm
      d = f.layer.source[0] === 'V' ? S.viewData[id] : S.data[id];
    return { id, d, i: d?.take ? d.take(f) : f.properties.i };
  };
  async function openCluster(f) {
    const src = map.getSource(f.layer.source),
      { cluster_id: c, point_count: n } = f.properties,
      { id, d } = itemOf(f);
    if (n <= 1500 && !d?.weight) {
      // records placed in the middle of the same town never come apart, however close one moves
      const l = await src.getClusterLeaves(c, n, 0),
        [x, y] = l[0].geometry.coordinates;
      if (l.every(p => Math.abs(p.geometry.coordinates[0] - x) < 1e-5 && Math.abs(p.geometry.coordinates[1] - y) < 1e-5)) {
        const spot = l.map(p => ({ id, d, i: p.properties.i }));
        return choose(spot[0], undefined, spot);
      }
    }
    // a town that was one group from far away comes apart with one press
    if (d?.group) {
      const l = (await src.getClusterLeaves(c, n, 0)).map(p => p.geometry.coordinates),
        side = k => [Math.min(...l.map(p => p[k])), Math.max(...l.map(p => p[k]))],
        [[w, e], [s, t]] = [side(0), side(1)],
        zoom = d.group + 1.2,
        across = ((e - w) * 512 * 2 ** zoom) / 360;
      if (across < box.clientWidth && t - s < ((e - w) * box.clientHeight) / box.clientWidth + 1)
        return fly([(w + e) / 2, (s + t) / 2], zoom);
    }
    const z = await src.getClusterExpansionZoom(c);
    map.easeTo({ center: f.geometry.coordinates, zoom: Math.max(z, map.getZoom() + 1.5) });
  }
  // how many pixels the eye is away from the middle of a map of this height
  const eyeAt = t => t / 2 / Math.tan((map.getVerticalFieldOfView() / 2) * (Math.PI / 180));
  /* Whether a spot of the screen is beside the globe: the way back from the place there leads somewhere else, and nothing is in sight. */
  function offGlobe(pt, at) {
    const back = map.project(at),
      { left = 0, right = 0, top = 0, bottom = 0 } = map.getPadding(),
      { clientWidth: w, clientHeight: t } = box,
      view = { zoom: map.getZoom(), lat: map.getCenter().lat, pitch: map.getPitch(), eye: eyeAt(t) };
    return (
      !(Math.hypot(back.x - pt.x, back.y - pt.y) <= 3) &&
      !onGlobe(pt.x - (w + left - right) / 2, pt.y - (t + top - bottom) / 2, view)
    );
  }
  /* Two presses at once only bring the map closer. So a press on the bare map waits for a moment whether another one follows, before it
     is taken for a question. What lies under the pointer is chosen at once. */
  const WAIT = 250;
  let first = null, // the last press, if it was on the bare map: { t, timer, done }
    onGroup = false; // the last press was on a group, and the map is on its way into it
  /* keys: pressed with the keyboard, which has Escape to let go and always asks about the middle */
  function press(pt, at, pad, keys) {
    if (tool.on) return tool.click(at, pt);
    const beside = offGlobe(pt, at);
    if (asker.on) return beside || asker.click(at);
    const found = under(pt, pad),
      f = found[0];
    onGroup = !!f?.properties.cluster;
    first = null;
    if (!f) {
      if (keys) return place(at.wrap().lng, at.lat);
      const mine = (first = { done: false });
      mine.timer = setTimeout(() => {
        mine.done = true;
        // beside the globe, or a second press while something is chosen: that lets go of it
        S.sel || beside ? select(null) : place(at.wrap().lng, at.lat);
      }, WAIT);
      return;
    }
    if (onGroup) return openCluster(f);
    const spot = found
        .filter(x => !x.properties.cluster)
        .slice(0, 60)
        .map(itemOf)
        .filter(o => o.d),
      o = spot[0];
    if (!o) return;
    if (!keys && S.from?.layer === o.id && S.from.i === o.i) return select(null);
    choose(o, spotOf(o.d, o.i) || [at.lng, at.lat], spot);
    say(`Selected: ${S.sel.title}. ${S.sel.sub || ''}${spot.length > 1 ? `. ${spot.length - 1} more at this spot.` : ''}`);
  }
  map.on('click', e => {
    if (e.originalEvent.detail > 1) return; // the second press of a double click
    press(e.point, e.lngLat, matchMedia('(pointer: coarse)').matches ? 12 : 6);
    if (first) first.t = e.originalEvent.timeStamp;
  });
  // a finger's second press never comes as a click: then the map only says that it starts to move closer
  map.on('zoomstart', e => {
    const { type, timeStamp: t } = e.originalEvent || {};
    if (!first || !(type === 'dblclick' || (type === 'touchend' && t - first.t < 800))) return;
    clearTimeout(first.timer);
    if (first.done) select(null); // the two came so slowly that the first one was answered already
    first = null;
  });
  map.on('dblclick', e => onGroup && e.preventDefault());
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
      press(map.project(c), c, 18, true);
    } else if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      areaP.show();
      if (compact()) sheet('details');
      area.list();
    }
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !(S.sel || tool.on || asker.on) || !el.isConnected || document.querySelector('dialog[open]'))
      return;
    if (!el.contains(e.target) && e.target !== document.body) return;
    // the ruler first: with it on the map nothing can be chosen
    tool.on ? tool.toggle(false) : asker.on ? asker.end() : select(null);
  });
  let last;
  map.on('mousemove', e => {
    if (matchMedia('(hover:none)').matches || tool.on || asker.on) return void (hint.hidden = true);
    const f = under(e.point, 3)[0];
    canvas.style.cursor = f ? 'pointer' : '';
    if (!f) {
      hint.hidden = true;
      last = null;
      return;
    }
    const k = keyOf(f);
    if (k !== last) {
      last = k;
      const { id, d, i } = itemOf(f);
      if (f.properties.cluster) set(hint, `${groupWords(id, d, f.properties)}. Click to move closer.`);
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
  map.on('move', e => e.originalEvent && (moved = performance.now()));
  map.on('moveend', () => {
    const c = map.getCenter().wrap();
    put('camera', {
      center: [c.lng, c.lat],
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
      ...(atHome() && { own: home }),
      ...(isWhole() && { whole: true }),
    });
    bar.soon();
    photoDate();
    cones();
    area.draw();
  });
  map.on(
    'moveend',
    debounce(async () => {
      for (const id of S.on) if (LAYERS[id].view) inView(id);
      const unsaid = () => document.activeElement === canvas && spoke < moved; // what was selected in the meantime matters more
      if (unsaid()) await borders().catch(() => {});
      if (unsaid()) {
        const c = map.getCenter().wrap(),
          there = named(c.lng, c.lat).title;
        say(`Middle of the map: ${there}, ${c.lat.toFixed(1)}, ${c.lng.toFixed(1)}. ${plural(area.items(), 'item')} in view.`);
      }
    }, 300),
  );
  // Lines are counted from the finished picture
  map.on('idle', () => {
    if ([...S.on].some(id => shown(id)?.type === 'lines')) area.draw();
  });

  /* ---- news and alerts ---- */
  let feedFor, feedKey, news;
  const units = () => (imperial() ? 'miles' : 'km'),
    newsItem = x => ({ zoomTo: 0, ...x, news: units(), facts: x.facts?.[0]?.[0] === 'When' ? x.facts : [['When', when(x.at)], ...(x.facts || [])] }); // prettier-ignore
  function paintFeed() {
    const { items, failed, old } = news;
    const sel = S.sel?.news && items.find(x => x.at === S.sel.at && x.lat === S.sel.lat && x.lon === S.sel.lon);
    if (sel && S.sel.news !== units()) select(newsItem(sel), S.at, { quiet: true });
    const l = items.slice(0, 60),
      k = l.map(x => x.title).join() + failed + old,
      line = x => [
        h('span', { class: 't' }, x.title),
        h('span', { class: 's' }, [x.why, x.source, x.said || ago(x.at)].filter(Boolean).join(', ')),
      ];
    // a list somebody is walking through with the keyboard stays as it is until it has really changed
    if (k === feedKey && feedB.contains(document.activeElement)) return;
    feedKey = k;
    set(
      feedB,
      failed.length > 0 && h('p', { class: 'fine err' }, `Did not load, so missing from this list: ${failed.join(', ')}.`),
      old.length > 0 &&
        h('p', { class: 'fine err' }, `No answer now, so an older one from this device is shown: ${old.join('; ')}.`),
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
                          bar.leap();
                          select(newsItem(x), [x.lon, x.lat]);
                          fly([x.lon, x.lat], Math.max(map.getZoom(), 4.5));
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
  }
  async function showFeed() {
    const id = S.module;
    if (feedFor !== id) {
      feedFor = id;
      feedKey = news = null;
      set(feedB, spinner());
    }
    try {
      const got = await feed(id);
      if (S.module !== id) return;
      news = got;
      paintFeed();
    } catch (e) {
      if (S.module !== id) return;
      feedKey = news = null;
      set(feedB, h('p', { class: 'err' }, e.message), btn('Try again', showFeed, 'sm'));
    }
  }
  whileShown(el, 3e5, () => feedP.hidden || showFeed());

  /* ---- boards ---- */
  /* Whether something lies over the map at this moment, and where: { left, top, right, bottom } on the map's own picture. */
  const over = node => {
    const b = box.getBoundingClientRect(),
      r = node.getBoundingClientRect(),
      frame = node.closest('.side, .board') || node,
      // what has been scrolled out of its column covers nothing
      c = frame.getBoundingClientRect(),
      // a card that is still sliding in counts where it will stand
      { e: dx, f: dy } = new DOMMatrixReadOnly(getComputedStyle(frame).transform),
      o = {
        left: Math.max(0, Math.max(r.left, c.left) - b.left - dx),
        top: Math.max(0, Math.max(r.top, c.top) - b.top - dy),
        right: Math.min(b.width, Math.min(r.right, c.right) - b.left - dx),
        bottom: Math.min(b.height, Math.min(r.bottom, c.bottom) - b.top - dy),
      };
    return o.right - o.left > 1 && o.bottom - o.top > 1 && o;
  };
  /** The panels and boards that lie over the map now. */
  const panels = () => [...side.children, ...right.children, boardEl].map(over).filter(Boolean);
  /* How much of each side is covered: on a computer by the columns and the board, on a phone by the card or list that is open. */
  function covered() {
    const w = box.clientWidth,
      t = box.clientHeight,
      c = { top: line.el.hidden ? 0 : 48, left: 0, right: 0, bottom: 0 };
    for (const o of panels()) {
      if (o.right - o.left > w * 0.6 || (o.top > t * 0.3 && o.right < w - 40 && o.left > 40))
        c.bottom = Math.max(c.bottom, t - o.top);
      else if (o.left > w / 2) c.right = Math.max(c.right, w - o.left);
      else c.left = Math.max(c.left, o.right);
    }
    return c;
  }
  Object.assign(S, { panels, covered });
  /* The map's own buttons stand clear of all that, and of the credits and the ruler. */
  const credits = box.querySelector('.maplibregl-ctrl-attrib'),
    setButtons = buttonRoom(el, box, () => [...panels(), ...[credits, says].map(over).filter(Boolean)]);
  let tidying = 0;
  const tidy = () =>
      (tidying ||= requestAnimationFrame(() => {
        tidying = 0;
        el.style.setProperty('--credits', Math.max(24, credits.offsetHeight) + 'px');
        setButtons();
      })),
    sizes = new ResizeObserver(tidy); // a card grows while its words come in
  for (const x of [side, right, selP, boardEl, credits, says, ...box.querySelector('.maplibregl-ctrl-top-right').children])
    sizes.observe(x);
  const NONE = { top: 0, left: 0, right: 0, bottom: 0 },
    share = () => parseFloat(getComputedStyle(el).getPropertyValue('--board')) / 100 || 0.46;
  /* The whole globe as large as fits between the panels and the board. It stays whole when a board opens or the window changes, until
     the reader comes closer. */
  const sizeNow = () => sizeAt(map.getZoom(), map.getCenter().lat);
  let fitted = stayWhole ? sizeNow() : null, // how large it was when it was made to fit
    placed = false; // whether the map has had its real size yet
  const wholeZoom = (p, lat = map.getCenter().lat) => {
      const c = covered(),
        [w, t] = [box.clientWidth, box.clientHeight],
        // what is open on a phone comes and goes, so the globe does not change its size with it
        room = compact() ? Math.min(w, t - c.top) : Math.min(w - c.left - c.right, t - c.top - p.bottom);
      return globeZoom(Math.max(150, room * FILL), lat, eyeAt(t));
    },
    isWhole = () => fitted != null && Math.abs(sizeNow() - fitted) < 0.05;
  /* The room the map keeps free, so that its middle is the middle of what can be seen. */
  const padding = () => {
      const t = box.clientHeight;
      // the board takes up to this much of the height, see --board in css/map.css
      if (!compact()) return { ...NONE, bottom: el.classList.contains('boardopen') ? t * (share() - 0.02) : 0 };
      const list = el.dataset.sheet === 'board';
      if (!list && (!S.sel || !/item|details/.test(el.dataset.sheet))) return NONE;
      const c = covered();
      if (list && !round && !peeps(c)) return NONE; // nobody sees where the middle is
      return { ...c, bottom: Math.min(c.bottom, t * (list ? 0.75 : 0.62)) };
    },
    /* Whether a phone shows some of the map beside or above what covers it. Most boards fill its screen. */
    peeps = (c = covered()) => box.clientHeight - c.bottom > 80,
    // on a phone the map stays where it is when a list grows a little, but a flight that has only begun can still aim better
    alike = (a, b) => Object.keys(b).every(k => Math.abs((a[k] || 0) - b[k]) <= (!compact() ? 1 : trip ? 4 : 24)),
    pad = () => {
      if (!box.clientWidth) return;
      const p = padding(),
        now = (trip && making) || map.getPadding(),
        to = !trip && !map.isMoving() && isWhole() ? wholeZoom(p) : null,
        zoom = to != null && Math.abs(to - map.getZoom()) > 0.04 && to;
      foldLegend();
      tidy();
      if (zoom === false && alike(now, p)) return;
      // the circle of a board is fitted anew when there is more or less room for it, unless the reader has moved the map since
      if (round && compact() && /^(board)?$/.test(el.dataset.sheet)) return circled();
      // making room must not end a flight: the flight starts again and makes room on its way. Only the card of a phone waits for its end
      if (trip && (!compact() || el.dataset.sheet === 'board')) trip();
      else if (map.isMoving()) map.once('moveend', () => setTimeout(pad));
      else {
        if (zoom !== false) fitted = sizeAt(zoom, map.getCenter().lat);
        map.easeTo({ padding: p, duration: !placed ? 0 : compact() ? 250 : 400, ...(zoom !== false && { zoom }) });
      }
      placed = true;
    };
  // the circle that a board shows, { at, km }, or what it looks at, { at, zoom() }, as long as nothing else has moved the map: also while the board is hidden for a while
  let round = null,
    making = null, // on a phone, the room that the flight under way makes
    before = null; // leads back to what the map showed with the list of a board, after one of its lines was opened
  /* The map shows something else now, maybe a circle, and there is no way back to what it showed. */
  const shows = c => {
    round = c;
    before = null;
  };
  /* Moves to a thing, or closer to it. On a phone the list gives way to its card, and what the map showed comes back with the list.
     view: the way back where the board shows no circle. */
  const leave = (move, view) => {
    const c = round,
      back = before || (c ? () => circled(c) : view);
    shows(null);
    move();
    before = back;
  };
  /* The way back to what the map shows now, or to where it is flying. */
  const thisView = () => {
    if (trip) {
      const { run } = trip;
      return () => travel(run);
    }
    const { lng, lat } = map.getCenter(),
      [zoom, bearing] = [map.getZoom(), map.getBearing()];
    return () => fly([lng, lat], zoom, null, { bearing });
  };
  /* Shows that circle as large as fits. On a phone the board covers most of the map, so it goes into the strip that stays in sight. */
  function circled(c = round) {
    shows(c);
    if (!compact()) map.setPadding(padding());
    const zoom = () => {
      const { clientWidth: w, clientHeight: t } = box,
        p = padding(),
        room = compact()
          ? Math.max(90, Math.min((w - p.left - p.right) * 0.88, (t - p.top - p.bottom) * (p.bottom ? 0.92 : 0.8)))
          : Math.max(180, Math.min(w - 700, t * 0.7)), // the panels cover the rest, and the map leans
        across = room / (2 * c.km * 1e3); // pixels in a metre
      return Math.log2((across * 40075016 * Math.cos((c.at[1] * Math.PI) / 180)) / 512);
    };
    fly(c.at, c.zoom || zoom, c);
  }
  map.on('movestart', e => {
    if (e.originalEvent) shows(null);
  });
  /* The address follows at once, before the map is there. */
  const goingTo = (at, zoom, bearing = map.getBearing()) => {
    const { lat, lng } = maplibregl.LngLat.convert(at).wrap();
    bar.going({ lat, lon: lng, zoom: Math.min(zoom, map.getMaxZoom()), bearing });
  };
  /* Close to the ground the map is flat: it turns into a globe between step 12 and 11. */
  const isPlane = () => map.getZoom() > 11;
  /** Shows a box, [west, south, east, north], as large as fits between the panels. */
  function fit(b) {
    // the flat map does not know how a large part of the Earth looks on the globe, and would leave some of it under a panel
    if (isPlane() && isWide(b)) return facing((room, eye) => boxOn(b, room, eye), compact() ? 14 : 40);
    if (tilt === 'hand') tilt = 'auto';
    shows(null);
    travel(() => {
      const p = padding(),
        c = covered(),
        w = box.clientWidth,
        t = box.clientHeight,
        edge = compact() ? 14 : Math.min(40, w * 0.05),
        few = compact() ? 80 : 120, // pixels that are enough
        // on a phone a strip above the sheet is all there is, and it holds the whole of it
        most = compact() ? Math.max(t * 0.62, t - c.top - few) : t * 0.62,
        room = { top: c.top, left: c.left, right: c.right, bottom: Math.min(most, Math.max(c.bottom, p.bottom)) };
      // a small window whose panels leave hardly any room: then what lies under them counts too
      if (w - room.left - room.right < 200) room.left = room.right = 0;
      if (t - room.top - room.bottom < few) room.top = 0;
      if (compact()) making = room;
      else map.setPadding(p);
      const corners = [
          [b[0], b[1]],
          [b[2], b[3]],
        ],
        how = {
          padding: Object.fromEntries(Object.keys(room).map(k => [k, room[k] - (compact() ? 0 : p[k]) + edge])),
          absolutePadding: compact(), // there the map keeps this room free from then on
          maxZoom: 16,
          pitch: 0,
          duration: 1600,
        },
        to = map.cameraForBounds(corners, how);
      takeOff(() => map.fitBounds(corners, how));
      if (to) goingTo(to.center, to.zoom, 0);
    });
  }
  /* Shows places that can be far apart, [{ lat, lon }], as large as they fit between the panels. Gives those that are behind the globe
     then, because no side of it shows them all. */
  function fitAll(places) {
    const { at, reach, seen, behind } = bestSide(places),
      most = behind.length ? 4 : 16; // it says that this is not all
    if (reach < 12 && !behind.length) fit(boxOf(seen));
    else
      facing(
        (room, eye) => ({ at, zoom: Math.min(zoomOn(seen, at, room, eye), most) }),
        compact() ? 26 : 60, // with a little room for the names
        parseInt(el.style.getPropertyValue('--ctls')) || 46, // the buttons of the map itself stand in this much of the right side
      );
    return behind;
  }
  /* Turns the globe to one of its sides. how(room, eye): gives { at, zoom }, see zoomOn(). edge: pixels to keep free all around, right:
     and some more there. */
  function facing(how, edge, right = 0) {
    if (tilt === 'hand') tilt = 'auto';
    shows(null);
    travel(() => {
      const p = padding(),
        c = covered(),
        [w, t] = [box.clientWidth, box.clientHeight],
        [x, y] = [(w + p.left - p.right) / 2, (t + p.top - p.bottom) / 2], // where the middle of the globe stands
        room = {
          left: x - c.left,
          right: w - c.right - right - x,
          top: y - c.top,
          bottom: t - Math.max(c.bottom, p.bottom) - y,
        },
        air = compact() ? edge : Math.min(edge, w * 0.05),
        free = Object.fromEntries(Object.entries(room).map(([k, n]) => [k, Math.max(70, n - air)])),
        eye = t / 2 / Math.tan((map.getVerticalFieldOfView() / 2) * (Math.PI / 180)),
        { at, zoom } = how(free, eye),
        center = [at.lon, at.lat];
      if (compact()) making = p;
      takeOff(() => map.flyTo({ center, zoom, bearing: 0, padding: p, duration: 1600 }));
      goingTo(center, zoom, 0);
    });
  }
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
        go: (at, zoom) =>
          leave(() => {
            full(false);
            sheet('');
            if (el.getBoundingClientRect().top < 0) scrollTo(0, 0); // a long board can have pushed the map off the screen
            bar.leap();
            fly(at, Math.max(map.getZoom(), zoom || 0));
          }, thisView()),
        /** Shows a place while the board stays as it is: in the middle of what it leaves free. zoom: as in fly(). */
        /** zoom: a number, or a function that says it. Then a phone asks it again when there is more or less room, like for a circle. */
        look: (at, zoom) => (compact() && typeof zoom === 'function' ? circled({ at, zoom }) : fly(at, zoom)),
        /** Shows a circle around a place, as large as fits. still: a board that fills the screen stays as it is. Nothing: lets go of it. */
        circle: (at, km, still) => {
          if (!at) return shows(null);
          if (!still) full(false);
          circled({ at, km });
        },
        /** Puts something beside the map, under a title of its own. Nothing: takes it away. */
        aside: (title, node) => {
          if (signal.aborted) return;
          asideP.hidden = !node;
          asideP.titleEl.textContent = title || '';
          if (node && node.parentNode !== asideB) set(asideB, node);
        },
        /** Asks for a spot on the map, in the middle of whatever the board does: { lat, lon }, or null. what: what it is for. */
        ask: async what => {
          full(false);
          if (compact()) sheet('');
          const at = await asker.ask(what);
          if (!signal.aborted && compact() && !el.dataset.sheet) sheet('board');
          return at;
        },
        sheet,
        full,
        /** Whether the board covers the map on a phone. */
        tall: v => boardEl.classList.toggle('tall', v),
        hide: () => {
          boardEl.hidden = true;
          el.classList.remove('boardopen');
          boardBtn.hidden = false;
          pad();
        },
      }),
    );
    if (compact() && tab) {
      before = null; // this is another list
      sheet('board');
    }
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
    const was = el.dataset.sheet;
    el.dataset.sheet = k;
    mt.querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.k === k);
      b.hidden = b.dataset.k === 'board' && !BOARDS[S.module];
    });
    if (k === 'board' && boardEl.hidden) S.openBoard();
    if (!compact()) return;
    if (k) asker.end(); // the map is covered now
    if (k !== 'board' || was === k || !box.clientWidth) return pad();
    // back at the list: the map shows again what it showed with it
    const back = (peeps() && before) || (round && circled);
    before = null;
    back ? back() : pad();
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
    shownHere.clear();
    away = pref('hidden.' + id, null);
    for (const i of [...want, ...(away?.on || [])]) if (LAYERS[i]) shownHere.add(i);
    lastMeasure = away?.measure || '';
    S.measure = pref('measure.' + id, M.measure || '') || null;
    boardEl.classList.remove('full');
    shows(null);
    if (tool.on) tool.toggle(false);
    asker.end();
    layerPanel();
    S.openBoard();
    select(null);
    sheet(M.sheet || '');
    feedP.hidden = !hasFeed(id);
    asideP.hidden = true;
    if (!feedP.hidden) showFeed();
    await ready;
    if (signal.aborted) return;
    paintCountries(S.measure);
    const fresh = [...want].filter(i => !S.data[i] && !S.viewData[i]);
    // what only comes for a part of the map asks for it by itself, as soon as the map stands
    for (const i of fresh) note(i, LAYERS[i].load ? { busy: true } : { asking: 'soon', blank: true });
    // small files first, so that something is on the map soon; the large ones follow one after the other
    await Promise.race([
      Promise.all(fresh.filter(i => !LAYERS[i].heavy).map(i => turn(i, true, true))),
      new Promise(r => setTimeout(r, 6000)),
    ]);
    for (const i of fresh.filter(i => LAYERS[i].heavy)) if (!signal.aborted && S.on.has(i)) await turn(i, true, true);
  };
  /* The flight under way, so that it can be started again. A map whose screen is not shown yet, as right after it was built, has
     no size: a flight would lead to the wrong place or end when the size comes. And until its style is there it does not know that the
     Earth is round. So a flight waits for both. */
  let trip = null,
    held = false, // it waits
    styled = false,
    starting = false;
  map.once('style.load', () => {
    styled = true;
    if (held) trip?.();
  });
  function travel(run) {
    trip = () => {
      held = !box.clientWidth || !styled;
      if (held) return;
      starting = true;
      making = null;
      // shown again just now, the map still has the size it had while it was hidden, and would find no way to fit anything in
      const { clientWidth: w, clientHeight: t } = map.getCanvas();
      if (w !== box.clientWidth || t !== box.clientHeight) map.resize();
      run();
      starting = false;
      if (!map.isMoving()) trip = null; // it was there already, or the reader asked for less movement
    };
    trip.run = run;
    trip();
    // a list that is still being put together covers less than it will: what counts is how much it covers once it has been painted
    if (compact() && el.dataset.sheet === 'board') requestAnimationFrame(() => setTimeout(pad));
  }
  map.on('moveend', () => {
    if (!held && !starting) trip = null; // it has arrived, or somebody has taken hold of the map
  });
  /* Sets out: go() starts the flight. Up close the map is flat, and there it would bend the goal to what a flat map can show: who leaves
     a street to see the Earth from the north would arrive over the equator. So the limits of the flat map are off during such a flight. */
  function takeOff(go) {
    map.stop();
    if (!isPlane()) return go();
    map.setTransformConstrain((center, zoom) => ({ center, zoom }));
    map.once('moveend', () => map.setTransformConstrain(null)); // it has arrived, or somebody has taken hold of the map
    go();
    // who asked for less movement is there already, as well as the flat map could tell. Now it is a globe, and can do it exactly
    if (!map.isMoving() && !isPlane()) go();
  }
  /** A short flight. What will be on screen at the end is fetched at the start. zoom: a number, or a function that says it when the
   *  flight begins. circle: the one it goes to, see circled(). */
  function fly([lon, lat], zoom = map.getZoom(), circle = null, more = {}) {
    // every way from a pole leads to the south, and the map would stop somewhere beside it
    const at = [lon, Math.max(-89.9, Math.min(89.9, lat))];
    if (tilt === 'hand') tilt = 'auto';
    shows(circle);
    const to = () => (typeof zoom === 'function' ? zoom() : zoom);
    soon.go(at, to());
    travel(() => {
      const p = padding(),
        z = to(),
        from = map.getCenter(),
        far = Math.hypot(((at[0] - from.lng + 540) % 360) - 180, at[1] - from.lat);
      if (compact()) making = p;
      const how = {
        center: at,
        zoom: z,
        padding: p,
        duration: Math.min(2400, 700 + 90 * Math.abs(z - map.getZoom()) + 8 * far),
        ...more,
      };
      takeOff(() => map.flyTo(how));
    });
    goingTo(at, to(), more.bearing);
  }
  /** For other screens that show a place on the map: [longitude, latitude], zoom. Somebody pressed a button there, so the address follows. */
  S.fly = (...a) => {
    bar.used();
    return fly(...a);
  };
  /** The same for [west, south, east, north]. */
  S.fit = b => {
    bar.used();
    return fit(b);
  };
  /** The same for places that can be far apart, [{ lat, lon }]. Gives those that are behind the globe then. */
  S.fitAll = l => {
    bar.used();
    return fitAll(l);
  };
  /** Settles once things can be drawn on the map. */
  S.ready = ready;
  S.toggleSides = () => {
    const off = (S.sidesOff = el.classList.toggle('sidehid'));
    put('sidehid', off);
    dispatchEvent(new Event('hb:sides')); // a board that keeps a list there takes it back, and the button at the top has other words
    requestAnimationFrame(pad); // there is more or less room for the whole globe now
    return off;
  };
  S.sidesOff = pref('sidehid', false);
  el.classList.toggle('sidehid', S.sidesOff);
  /** "Reset map": the whole globe with what this section shows at first, whatever was hidden or added since. */
  S.reset = () => {
    const back = thisView();
    S.wholeGlobe();
    usual(back);
  };
  /** The whole globe, over the Atlantic or over another place, { lng, lat }. */
  S.wholeGlobe = over => {
    bar.leap();
    least = 0;
    shows(null);
    if (tilt === 'hand') tilt = 'auto';
    travel(() => {
      const p = padding(),
        to = { ...start(), ...(over && { center: [over.lng, Math.max(-60, Math.min(60, over.lat))] }) },
        lat = to.center[1];
      to.zoom = wholeZoom(p, lat);
      if (compact()) making = p;
      fitted = sizeAt(to.zoom, lat);
      takeOff(() => map.flyTo({ ...to, padding: p, duration: 1500 }));
      goingTo(to.center, to.zoom, 0);
    });
  };
  S.go = (p, still) => {
    if (!still) {
      bar.leap();
      if (p.own) home = [p.lon, p.lat];
      if (!p.country && !p.area && !p.track) goHere(p, 'map');
    }
    boardEl.classList.remove('full'); // or it would cover the place
    if (compact()) sheet('item');
    // "Paris" alone could be the one in France or the one in Texas, so a case gets the longer name
    const [kind, ...within] = (p.sub || '').split(', '),
      round = (p.area ? within : [kind, ...within]).join(', '),
      spot = !p.country && !p.area && !p.track,
      land = p.country && /^[A-Z]{2}$/.test(p.cc) && commonName(p.cc),
      d = {
        title: land || (fleeting(p.name) ? p.name.replace('your', 'Your') : p.name),
        sub: p.sub,
        kind: p.area ? kind : '',
        facts: [p.pop && ['Population', num(p.pop)], spot && ['Sun', sunWords(p.lat, p.lon), NOW]].filter(Boolean),
        placeName: p.track ? '' : round && !p.country && !round.startsWith(p.name) ? `${p.name}, ${round}` : p.name,
        send: p.country && ['country', p.name],
        here: spot && p.name,
        look: true,
        by: p.by,
        others: p.others,
        place: p,
        mine: p.own,
        zoomTo: p.country || p.area ? 0 : undefined,
        track: p.track, // a line to draw, such as the way of a flight
      };
    select(d, [p.lon, p.lat]);
    if (spot) enrich(d, p.lat, p.lon);
    if (still) return;
    // an ocean is as wide as half the globe, and then its middle is better in sight than one of its corners
    if (p.box && p.box[2] - p.box[0] < (p.area ? 110 : 170)) fit(p.box);
    else fly([p.lon, p.lat], p.box ? Math.min(p.zoom || 2, 2.2) : p.zoom || 11);
  };
  /* Goes to a view that an address describes, unless the map shows it already. */
  function see({ lat, lon, zoom, bearing }) {
    const c = map.getCenter(),
      turned = Math.abs(((((map.getBearing() - bearing) % 360) + 540) % 360) - 180);
    if (Math.abs(zoom - map.getZoom()) < 0.06 && km(c.lat, c.lng, lat, lon) < 400 / 2 ** zoom && turned < 1) return;
    fly([lon, lat], zoom, null, { bearing });
  }
  /* Chooses what an address names as soon as its layer has it. */
  async function findItem({ item, place: at }) {
    const cut = item.indexOf('~'),
      [id, key] = [item.slice(0, cut), item.slice(cut + 1)],
      [la, lo] = key[0] === '@' ? key.slice(1).split(',').map(Number) : [],
      { signal } = visit;
    for (let n = 0; n < 75; n++) {
      const d = shown(id),
        is = k => (la == null ? String(d.id?.(k)) === key : Math.abs(d.lat?.[k] - la) < 2e-5 && Math.abs(d.lon[k] - lo) < 2e-5);
      let i = d?.get ? 0 : -1;
      while (i >= 0 && !is(i)) i = i + 1 < d.n ? i + 1 : -1;
      if (i >= 0) return choose({ id, d, i }, spotOf(d, i) || (at ? [at.lon, at.lat] : undefined));
      if (d && n > 10 && !S.state[id]?.busy && !S.state[id]?.asking) break;
      await new Promise(r => setTimeout(r, 400));
      if (signal.aborted || S.sel || !S.on.has(id)) return; // the reader went on
    }
    toast('What was chosen in this view is not on the map now.');
  }
  /** Opens a section of the map with all that the address says: where it is, the layers that are on and what is chosen. */
  S.open = id => {
    const v = readView(location.hash);
    if (bar.opened() && S.module === id) return; // the map itself has written it
    if (!v || v.module !== id) {
      const going = S.setModule(id);
      bar.soon();
      return going;
    }
    if (S.module === id && location.hash === viewAddress(id, viewNow())) return; // it is all there, as when one comes back from Cameras
    if (id === 'crime') history.replaceState(history.state, '', '#/map/crime'); // it has addresses of its own
    const on = id !== 'crime' && v.on?.filter(i => LAYERS[i]),
      by = MEASURES.some(m => m.id === v.by) ? v.by : '',
      was = S.module === id ? [...S.on] : pref('on.' + id, MODULES[id].on),
      other = on && (on.length !== was.length || on.some(i => !was.includes(i)));
    if (other) put('hidden.' + id, null);
    if (on && S.module !== id) {
      put('on.' + id, on);
      put('measure.' + id, by);
    } else if (on) {
      if (other) away = null;
      setLayers(on, by);
    }
    const going = S.setModule(id);
    if (v.view) see(v.view);
    select(null);
    const p = v.place;
    if (v.item) findItem(v);
    else if (p?.name) {
      const [name, ...within] = p.name.split(', ');
      if (p.wide === 'area') within.unshift('Area');
      S.go({ ...p, name, sub: within.join(', '), country: p.wide === 'country', area: p.wide === 'area' }, true);
    } else if (p) place(p.lon, p.lat);
    // Back to where the reader is, which only this browser knows
    else if (!v.view && home && history.state?.own != null) {
      const at = { lat: home[1], lon: home[0], zoom: history.state.own, bearing: 0 };
      see(at);
      S.go({ ...at, own: true, name: 'your location' }, true);
    }
    return going;
  };
  /* A place that was chosen in another part of the app gets a button here. The map does not fly there by itself: who comes for the
     earthquakes of the world would find himself over one town. Crime offers it on its own board. */
  let had = 0; // the newest of these places that the map has shown
  function offerHere() {
    const p = here();
    if (!el.isConnected) return;
    if (!p) return line.offer();
    if (/^(map|crime)$/.test(p.by) || (map.getZoom() > 8 && map.getBounds().contains([p.lon, p.lat]))) had = p.at;
    const { lat, lon, own } = p,
      name = own ? 'your location' : p.name;
    line.offer(p.at > had && S.module !== 'crime' && `Show ${name}`, () => {
      S.go({ lat, lon, own, name });
      selP.querySelector('button').focus({ preventScroll: true }); // the button that was pressed is gone
    });
  }
  onHere(offerHere);
  map.on('moveend', offerHere);
  addEventListener('hb:shown', offerHere); // also when another section of the map opens
  /** Loads a layer again, turning it on when it is off. For boards that change what a layer holds. */
  S.redraw = async id => {
    await ready;
    return S.on.has(id) ? refresh(id).then(area.draw) : turn(id, true);
  };
  /** Switches on a layer, or a colour for the countries, that was chosen outside the map, and shows its line among the layers. */
  S.show = async id => {
    bar.used();
    const L = LAYERS[id],
      name = L?.name || MEASURES.find(m => m.id === id)?.name;
    if (!name) return;
    if (L) usedLayer(id);
    const going = L ? turn(id, true) : chooseMeasure(id);
    const line = L ? rows[id]?.line : pick,
      group = line?.closest('details');
    if (group) group.open = true;
    if (!compact()) line?.scrollIntoView({ block: 'nearest' });
    line?.classList.add('found');
    setTimeout(() => line?.classList.remove('found'), 2600);
    toast(`“${name}” is on the map. Switch it off under Layers.`);
    await going;
  };
  new ResizeObserver(() =>
    requestAnimationFrame(() => {
      map.resize();
      held ? trip?.() : pad();
      if (box.clientWidth) sized();
    }),
  ).observe(box);
  // the board of a phone grows while results come in, and the buttons at the top come later than the map. What the map shows with the
  // board stays in the part that is free
  const freed = new ResizeObserver(() => compact() && el.dataset.sheet === 'board' && requestAnimationFrame(pad));
  freed.observe(boardEl);
  freed.observe(line.el);
  looks.show();
  select(null);
  return S;
}
