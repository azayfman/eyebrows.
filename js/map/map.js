// The world map: one view that all sections of the map share, with the layers of each. This file builds it from its parts, keeps the
// address of the page in step with it, and is what the rest of the app talks to.
import * as maplibregl from '../../vendor/maplibre-gl.mjs';
import { h, panel, when, num, toast, debounce, plural, compact, steady } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { fleeting, goHere, here, onHere } from '../core/here.js';
import { borders, commonName, countryAt, dest, km, nearestCity, nearTo, STREET, withWhole } from '../core/geo.js';
import { LAYERS, MODULES, MEASURES } from './layers.js';
import { SHAPES, colorsOf, shapeOf } from './marks.js';
import { hasFeed } from './feed.js';
import { baseStyle, photo, scaleBar } from './style.js';
import { chosenLooks, look } from './look.js';
import { drawer } from './draw.js';
import { usedLayer } from './layerfind.js';
import { NOW, sunWords } from './spot.js';
import { addressBar, readView, viewAddress, viewsWindow } from './views.js';
import { pictureWindow } from './picture.js';
import { WAYS } from './route.js';
import { whereAmI } from './whereami.js';
import { measurer } from './measure.js';
import { spotAsker } from './pickspot.js';
import { areaPanel } from './area.js';
import { tilter } from './tilt.js';
import { lostPictures } from './lost.js';
import { loader } from './loading.js';
import { shownButtons } from './buttons.js';
import { countryColours } from './colours.js';
import { dated, layerList } from './layerlist.js';
import { cardOf, spotOf } from './card.js';
import { groundAt } from './ground.js';
import { newsList } from './newslist.js';
import { pointer } from './pointer.js';
import { coverage } from './cover.js';
import { start, travels } from './travel.js';
import { boardSheets } from './sheets.js';

maplibregl.setWorkerUrl(new URL('../../vendor/maplibre-gl-worker.mjs', import.meta.url).href);
// One worker is the library's choice outside Safari. More of them unpack streets, buildings and mountains side by side.
maplibregl.setWorkerCount(Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)));
maplibregl.setMaxParallelImageRequests(24);
maplibregl.addProtocol('photo', photo);
export { maplibregl };
export { baseStyle, DEM, SATELLITE, scaleBar } from './style.js';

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
  const tilt = tilter(),
    map = new maplibregl.Map({
      container: box,
      style: baseStyle(),
      ...start(),
      ...lastView,
      ...tilt.first(lastView.zoom),
      maxPitch: 80,
      fadeDuration: 120,
      maxTileCacheZoomLevels: 8,
      pixelRatio: Math.min(devicePixelRatio || 1, 2), // more dots than that cost time and cannot be seen
      canvasContextAttributes: { antialias: devicePixelRatio < 2 },
      transformCameraUpdate: tilt.camera,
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
    choro: null, // what the countries are coloured by: { M: the measure, v: its figures, shapes, key, classes }
    sel: null, // what is chosen, at: where, from: { layer, key, i } when a layer has it
  };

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
          none = d.type === 'points' && !P.area.any(d), // that there is none is worth knowing as well, but not the names of 35 sources
          source = d.mode !== 'yours' && !(none && d.source?.length > 90) && d.source;
        return {
          name: [P.buttons.nameOf(id), d.kind].filter(Boolean).join(', only: '),
          color: colors.length < 2 ? colors[0] : colors.find(c => !key.some(k => k[0] === c)), // the others stand in the key
          from: d.told?.() || [none && 'none known here', source, t && (d.mode === 'copy' ? `as of ${t}` : t)].filter(Boolean).join(', '), // prettier-ignore
          key: (none ? [] : key).map(([c, t]) => [c, typeof t === 'function' ? t() : t, SHAPES[shapeOf(LAYERS[id], c)]]),
        };
      }),
      S.choro?.classes && { name: S.choro.M.name, color: S.choro.classes[0][0], from: S.choro.M.source, key: S.choro.classes },
      map.getSource('route-quiet') && { name: 'Planned way', color: '#57e0a5', from: 'worked out from OpenStreetMap', key: WAYS },
      P.tool.words() && { name: 'Measured line', color: '#ffffff', from: P.tool.words() },
    ].filter(Boolean),
    missing: [
      ...[...S.on].flatMap(id => {
        const s = S.state[id] || {},
          why = s.needs ? 'it needs a key' : s.err || s.viewErr ? 'it did not load' : s.far ? 'only from closer' : P.load.lacks(id) ? 'it was still loading' : ''; // prettier-ignore
        return why ? [`${P.buttons.nameOf(id)} (${why})`] : [];
      }),
      ...P.lost.names(),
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
  let spoke = 0; // when something was last said to people who hear the page

  /* The parts of the view. Each has a file of its own and reaches the others through this, as in P.travel.fly(). What they all look at, the
     layers that are on, their data and what is chosen, stands in S. */
  const P = { box, says, D, ready, settled, shown, say, bar, tilt, stayWhole, showViews };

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
  Object.assign(P, { tool, asker });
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
      onclick: () => P.travel.wholeGlobe(map.getCenter().wrap()),
    }),
  );
  map.addControl(
    whereAmI(D, ready, {
      type: () => document.querySelector('#top input[type=search]')?.focus(),
      found: ({ lat, lon, accuracy }) => S.go({ lat, lon, own: true, name: 'your location', zoom: accuracy > 3000 ? 10 : 13 }),
    }),
    'top-right',
  );
  P.look = look(S, D, { ready, flat: tilt.flat, changed: () => P.list.draw() });
  tilt.join(map, P.look.blocks);
  map.addControl(
    {
      onAdd: () => h('div', { class: 'maplibregl-ctrl maplibregl-ctrl-group' }, tilt.button, measureBtn, viewBtn),
      onRemove: () => {},
    },
    'top-right',
  );
  scaleBar(map, 110);

  /* ---- layers, country colours, and the panels beside the map ---- */
  P.lost = lostPictures(map, notice);
  P.load = loader(S, P);
  P.buttons = shownButtons(S, P);
  /* ---- viewing cones for cameras that record a direction ---- */
  P.cones = () => {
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
  };
  P.colours = countryColours(S, P);
  P.left = h('div', { class: 'side l' });
  P.right = h('div', { class: 'side r' });
  steady(P.right);
  P.board = h('div', { class: 'board', hidden: true });
  el.append(P.left, P.right, P.board);
  P.list = layerList(S, P);
  P.card = cardOf(S, P);
  P.ground = groundAt(S, P);
  P.news = newsList(S, P);
  P.area = areaPanel(
    S,
    shown,
    (id, d, i) => {
      P.card.choose({ id, d, i });
      map.easeTo({ center: spotOf(d, i) });
    },
    id => {
      P.list.row(id);
      P.buttons.update();
    },
    P.load.showKind,
  );
  P.areaPanel = panel('In this area', P.area.el, { id: 'area' });
  P.aside = panel('Reports', null, { id: 'aside', cls: 'grow2' }); // a board may put a list of its own here
  P.aside.hidden = true;
  P.right.append(P.card.panel, P.news.panel, P.aside, P.areaPanel);
  pointer(S, P, hint);

  /* ---- when the map has moved ---- */
  let moved = 0; // when the reader last moved the map: a sheet that opens over it moves it too, and does not talk over what was chosen
  map.on('move', e => e.originalEvent && (moved = performance.now()));
  map.on('moveend', () => {
    const c = map.getCenter().wrap();
    put('camera', {
      center: [c.lng, c.lat],
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
      ...(atHome() && { own: home }),
      ...(P.travel.isWhole() && { whole: true }),
    });
    bar.soon();
    P.card.photoDate();
    P.cones();
    P.area.draw();
  });
  map.on(
    'moveend',
    debounce(async () => {
      for (const id of S.on) if (LAYERS[id].view) P.load.inView(id);
      const unsaid = () => document.activeElement === map.getCanvas() && spoke < moved; // what was selected in the meantime matters more
      if (unsaid()) await borders().catch(() => {});
      if (unsaid()) {
        const c = map.getCenter().wrap(),
          there = P.ground.named(c.lng, c.lat).title;
        say(`Middle of the map: ${there}, ${c.lat.toFixed(1)}, ${c.lng.toFixed(1)}. ${plural(P.area.items(), 'item')} in view.`);
      }
    }, 300),
  );
  // Lines are counted from the finished picture
  map.on('idle', () => {
    if ([...S.on].some(id => shown(id)?.type === 'lines')) P.area.draw();
  });

  /* ---- moving it, the board, and the sheets of a phone ---- */
  P.cover = coverage(S, P);
  P.travel = travels(S, P);
  P.sheets = boardSheets(S, P);

  /* ---- printing ---- */
  // The map's canvas is emptied after every frame, so paper would get a blank box. A copy of the picture stands in for it.
  let paper;
  addEventListener('beforeprint', () => {
    if (!el.isConnected) return;
    const canvas = map.getCanvas();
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
    const signal = P.sheets.visit(),
      old = [...S.on],
      M = MODULES[id],
      want = new Set(pref('on.' + id, M.on).filter(i => LAYERS[i]));
    S.module = id;
    for (const i of old) if (!want.has(i)) P.load.turn(i, false, true);
    S.on = want;
    P.buttons.begin(want);
    S.measure = pref('measure.' + id, M.measure || '') || null;
    P.board.classList.remove('full');
    P.travel.shows(null);
    if (tool.on) tool.toggle(false);
    asker.end();
    P.list.draw();
    P.sheets.open();
    P.card.select(null);
    P.sheets.sheet(M.sheet || '');
    P.news.panel.hidden = !hasFeed(id);
    P.aside.hidden = true;
    if (!P.news.panel.hidden) P.news.show();
    await ready;
    if (signal.aborted) return;
    P.colours.paint(S.measure);
    const fresh = [...want].filter(i => !S.data[i] && !S.viewData[i]);
    // what only comes for a part of the map asks for it by itself, as soon as the map stands
    for (const i of fresh) P.load.comes(i);
    // small files first, so that something is on the map soon; the large ones follow one after the other
    await Promise.race([
      Promise.all(fresh.filter(i => !LAYERS[i].heavy).map(i => P.load.turn(i, true, true))),
      new Promise(r => setTimeout(r, 6000)),
    ]);
    for (const i of fresh.filter(i => LAYERS[i].heavy)) if (!signal.aborted && S.on.has(i)) await P.load.turn(i, true, true);
  };
  /** For other screens that show a place on the map: [longitude, latitude], zoom. Somebody pressed a button there, so the address follows. */
  S.fly = (...a) => {
    bar.used();
    return P.travel.fly(...a);
  };
  /** The same for [west, south, east, north]. */
  S.fit = b => {
    bar.used();
    return P.travel.fit(b);
  };
  /** The same for places that can be far apart, [{ lat, lon }]. Gives those that are behind the globe then. */
  S.fitAll = l => {
    bar.used();
    return P.travel.fitAll(l);
  };
  /** Settles once things can be drawn on the map. */
  S.ready = ready;
  S.toggleSides = () => {
    const off = (S.sidesOff = el.classList.toggle('sidehid'));
    put('sidehid', off);
    dispatchEvent(new Event('hb:sides')); // a board that keeps a list there takes it back, and the button at the top has other words
    requestAnimationFrame(P.travel.pad); // there is more or less room for the whole globe now
    return off;
  };
  S.sidesOff = pref('sidehid', false);
  el.classList.toggle('sidehid', S.sidesOff);
  /** "Reset map": the whole globe with what this section shows at first, whatever was hidden or added since. */
  S.reset = () => {
    const back = P.travel.thisView();
    P.travel.wholeGlobe();
    P.buttons.usual(back);
  };
  S.go = (p, still) => {
    if (!still) {
      bar.leap();
      if (p.own) home = [p.lon, p.lat];
      if (!p.country && !p.area && !p.track) goHere(p, 'map');
    }
    P.board.classList.remove('full'); // or it would cover the place
    if (compact()) P.sheets.sheet('item');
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
        zoomTo: p.zoomTo ?? nearTo(p),
        track: p.track, // a line to draw, such as the way of a flight
      };
    P.card.select(d, [p.lon, p.lat]);
    if (spot) P.card.enrich(d, p.lat, p.lon);
    if (still) return;
    // an ocean is as wide as half the globe, and then its middle is better in sight than one of its corners
    if (p.box && p.box[2] - p.box[0] < (p.area ? 100 : 170)) P.travel.fit(p.box);
    else P.travel.fly([p.lon, p.lat], p.box ? Math.min(p.zoom || 2, 2.2) : p.zoom || 11);
  };
  /* Chooses what an address names as soon as its layer has it. */
  async function findItem({ item, place: at }) {
    const cut = item.indexOf('~'),
      [id, key] = [item.slice(0, cut), item.slice(cut + 1)],
      [la, lo] = key[0] === '@' ? key.slice(1).split(',').map(Number) : [],
      signal = P.sheets.signal();
    for (let n = 0; n < 75; n++) {
      const d = shown(id),
        is = k => (la == null ? String(d.id?.(k)) === key : Math.abs(d.lat?.[k] - la) < 2e-5 && Math.abs(d.lon[k] - lo) < 2e-5);
      let i = d?.get ? 0 : -1;
      while (i >= 0 && !is(i)) i = i + 1 < d.n ? i + 1 : -1;
      if (i >= 0) return P.card.choose({ id, d, i }, spotOf(d, i) || (at ? [at.lon, at.lat] : undefined));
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
      if (other) P.buttons.keepAway(null);
      P.buttons.setLayers(on, by);
    }
    const going = S.setModule(id);
    if (v.view) P.travel.see(v.view);
    P.card.select(null);
    const p = v.place;
    if (v.item) findItem(v);
    else if (p?.name) {
      const [name, ...within] = p.name.split(', ');
      if (p.wide === 'area') within.unshift('Area');
      // the address does not say whether it is a house or a park, so closer begins where the reader stands
      const zoomTo = p.wide ? 0 : Math.min(STREET, v.view?.zoom ?? STREET);
      S.go({ ...p, name, sub: within.join(', '), country: p.wide === 'country', area: p.wide === 'area', zoomTo }, true);
    } else if (p) P.ground.place(p.lon, p.lat);
    // Back to where the reader is, which only this browser knows
    else if (!v.view && home && history.state?.own != null) {
      const at = { lat: home[1], lon: home[0], zoom: history.state.own, bearing: 0 };
      P.travel.see(at);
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
    if (!p) return P.buttons.line.offer();
    // a country is seen from far away, so it is the one that is chosen that tells
    const chosen = S.sel && S.at?.[0] === p.lon && S.at[1] === p.lat;
    if (chosen || /^(map|crime)$/.test(p.by) || (map.getZoom() > 8 && map.getBounds().contains([p.lon, p.lat]))) had = p.at;
    const { lat, lon, own } = p,
      name = own ? 'your location' : p.name;
    P.buttons.line.offer(p.at > had && S.module !== 'crime' && `Show ${name}`, async () => {
      S.go(own ? { lat, lon, own, name } : await withWhole({ lat, lon, name }));
      offerHere();
      P.card.panel.querySelector('button').focus({ preventScroll: true }); // the button that was pressed is gone
    });
  }
  onHere(offerHere);
  map.on('moveend', offerHere);
  addEventListener('hb:shown', () => (offerHere(), P.travel.shown())); // also when another section of the map opens
  /** Loads a layer again, turning it on when it is off. For boards that change what a layer holds. */
  S.redraw = async id => {
    await ready;
    return S.on.has(id) ? P.load.refresh(id).then(P.area.draw) : P.load.turn(id, true);
  };
  /** Switches on a layer, or a colour for the countries, that was chosen outside the map, and shows its line among the layers. */
  S.show = async id => {
    bar.used();
    const L = LAYERS[id],
      name = L?.name || MEASURES.find(m => m.id === id)?.name;
    if (!name) return;
    if (L) usedLayer(id);
    const going = L ? P.load.turn(id, true) : P.colours.choose(id);
    const line = P.list.line(id),
      group = line?.closest('details');
    if (group) group.open = true;
    if (!compact()) line?.scrollIntoView({ block: 'nearest' });
    line?.classList.add('found');
    setTimeout(() => line?.classList.remove('found'), 2600);
    toast(`“${name}” is on the map. Switch it off under Layers.`);
    await going;
  };
  // kilometres or miles, chosen anew in Settings: what is on the screen is written again, where it stands
  addEventListener('hb:units', () => {
    P.list.draw();
    P.colours.paint(S.measure);
    P.area.now();
    P.news.units();
    if (S.sel?.place) S.go(S.sel.place, true);
    else if (S.sel?.placeName) P.ground.place(...S.at, P.card.around()?.looked());
    else P.card.again();
  });
  /** Chooses the item of a layer that was made from this row, as if its dot had been pressed. */
  S.choose = async (id, row) => {
    let d;
    const find = () => {
      d = shown(id);
      return d ? d.rows.indexOf(row) : -1;
    };
    if (find() < 0 && S.kind[id]) P.load.showKind([id]); // it may be of another kind than the one that is shown
    if (find() < 0) await S.redraw(id); // a list may be a moment ahead of the map
    const i = find();
    if (i >= 0) P.card.choose({ id, d, i });
  };

  /** Chooses one thing: see js/map/card.js. */
  S.select = P.card.select;
  /** Opens the board of this section, or one of its tabs. */
  S.openBoard = P.sheets.open;
  /** Whether an answer is still to come without which one cannot say what a layer has here. */
  S.lacks = P.load.lacks;
  /** Chooses the middle of the map and looks what this app has around it. */
  S.near = () => {
    const c = map.getCenter().wrap();
    P.ground.place(c.lng, c.lat, true);
  };
  new ResizeObserver(() =>
    requestAnimationFrame(() => {
      map.resize();
      P.travel.resized();
      if (box.clientWidth) sized();
    }),
  ).observe(box);
  // the board of a phone grows while results come in, and the buttons at the top come later than the map. What the map shows with the
  // board stays in the part that is free
  const freed = new ResizeObserver(
    () => compact() && (el.dataset.sheet === 'board' || P.travel.beside()) && requestAnimationFrame(P.travel.pad),
  );
  freed.observe(P.board);
  freed.observe(P.right);
  freed.observe(P.buttons.line.el);
  P.look.show();
  P.card.select(null);
  return S;
}
