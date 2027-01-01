import { h, set, panel, btn, tabs, facts, link, copy, toast, spinner, compact, regionName } from '../core/dom.js';
import { get, health } from '../core/net.js';
import {
  parseCoords,
  eitherWay,
  notAName,
  onePlace,
  km,
  dest,
  nearestCity,
  nearTo,
  viewFor,
  withThe,
  withWhole,
} from '../core/geo.js';
import { geoLink, readGeoLink } from '../core/coords.js';
import { goHere, here } from '../core/here.js';
import * as U from '../core/units.js';
import { maplibregl, baseStyle, scaleBar } from '../map/map.js';
import { areaOf, leg, lengths, movable, shapesOf } from '../map/measure.js';
import * as G from './model.js';
import { area, dist, dms, heading, mapLinks } from './geotools.js';
import { mgrs, plus, utm } from './grids.js';
import { importedFiles } from './geofiles.js';
import { newPictures, olderPictures } from './geosat.js';
import { nearTool, spotTool } from './nearby.js';
import { sunTool } from './geosun.js';
import { streetTool } from './streets.js';
// Geoint: one spot, its Sun and shadows, what is near it, satellite pictures of it, tracks from files, and measuring.
// The Sun is in geosun.js, the satellite pictures in geosat.js, what OpenStreetMap knows in nearby.js, the files in geofiles.js, and the
// sums in geotools.js and shadows.js.
const TABS = [
  ['spot', 'Spot'],
  ['sun', 'Sun and shadow'],
  ['find', 'Nearby'],
  ['spots', 'Find a spot'],
  ['sky', 'New pictures'],
  ['more', 'Import'],
];
const SEARCHES = ['Photon (OpenStreetMap search)', 'Nominatim (OpenStreetMap search)'],
  DARK = '#0b0910',
  POINT = { 'circle-stroke-color': DARK, 'circle-stroke-width': 2 };
/** Parts of the app that can start at the pin: [words, address, what to do there], or with an address that takes the place itself. */
const ELSEWHERE = [
  [
    'World map',
    '#/map/world',
    // all of a country, and a town as it is shown when it is searched there
    async ({ near, ...p }) => {
      const [{ worldView }, place] = await Promise.all([import('../map/map.js'), withWhole(p)]);
      const S = worldView();
      S.setModule('world'); // opening it later would let go of the place
      S.go({ zoomTo: near, ...place, zoom: viewFor(near, 13) });
    },
  ],
  ['Crimes', '#/map/crime'],
  ['Cameras', '#/cameras'],
  ['Night sky', '#/astro/sky'],
  [
    'What is there',
    '#/investigate/around',
    async ({ near, ...p }) =>
      (await import('./desk.js')).ask('around', 'place', p.name, {
        ...(near !== undefined && { zoomTo: near }),
        ...(await withWhole(p)),
      }),
  ],
];
const tap = () => (matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click');

export function geoTab() {
  const mapB = h('div', { class: 'gmap' }),
    bar = h('div', { class: 'gbar' }),
    sideB = h('div'),
    said = h('div', { class: 'gsaid', role: 'status' }),
    inside = h('div', { class: 'gfound', role: 'status' }), // the same in the panel, on a phone, where the search is out of sight by then
    q = h('input', {
      placeholder: 'Coordinates, map link or place',
      'aria-label': 'Coordinates, map link or place',
      enterkeyhint: 'search',
    });
  let map,
    ready, // fulfilled when layers can be added
    pin = null,
    marker,
    pinAt = 0, // when it was set
    tab = 'spot',
    mine = null, // the address this desk wrote itself; null until it has read the one it was opened with
    big = false, // the reader wants a large map on a phone
    big0 = null, // the same before something was drawn, for which the map is large
    asked = 0, // counts place searches, so that a slow one cannot move the pin later
    stop = null, // ends the questions about an earlier pin
    onClick = null, // set while something is measured or drawn
    measuring = false,
    stopMeasuring = () => {},
    bubble = null; // the little window that names what was pressed
  const held = [], // each tells whether a point that can be moved is at this spot of the map
    hint = h('div', { class: 'ghint', role: 'status', hidden: true }); // over the map, while something is drawn
  /** What the other parts of this desk need to know. */
  const X = {
      side: sideB,
      map: () => map,
      ready: () => ready,
      pin: () => pin,
      tab: () => tab,
      zoom: () => map.getZoom(),
      size: () => [mapB.clientWidth || 600, mapB.clientHeight || 400],
      place: (lat, lon) => placed(lat, lon),
      src: (...a) => src(...a),
      fit,
      ring,
      /** Flies to a position and opens a small window there. */
      go(at, zoom, ...content) {
        tell(at, ...content);
        map.flyTo({ center: [at[0], at[1]], zoom, offset: room() });
        X.look();
      },
      changed: () => write(),
      movable: f => held.push(f),
      measuring: () => measuring,
      /** The next presses on the map go to f(lat, lon) and not to the pin. text says what to press. Without f it is over. */
      press(f, text, stop) {
        if (f) stopMeasuring();
        onClick = f;
        over(f && [h('span', text), btn('Stop', stop, 'sm')]);
      },
      /** A place that was worked out, chosen by the reader. */
      goTo(r) {
        share(r);
        goTo(r);
      },
      /** Back to the pin after something large was shown. */
      back: () => pin && map.flyTo({ center: [pin.lon, pin.lat], zoom: viewFor(pin.near, 14) }),
      /** Paints pieces of the map: where a shadow could have been. */
      area(cells) {
        if (!map) return;
        if (cells.length || map.getSource('area'))
          src(
            'area',
            cells.length
              ? [
                  shape(
                    'MultiPolygon',
                    cells.map(c => [c]),
                  ),
                ]
              : [],
            [{ id: 'area', type: 'fill', paint: { 'fill-color': '#b98cff', 'fill-opacity': 0.5, 'fill-antialias': false } }],
            'slot-area', // the names stay readable
          );
        if (!cells.length) return;
        const [x, y] = [0, 1].map(i => cells.flat().map(p => p[i]));
        fit([
          [Math.min(...x), Math.max(Math.min(...y), -75)],
          [Math.max(...x), Math.min(Math.max(...y), 80)],
        ]);
        X.look();
      },
      draw: features =>
        src('sun', features, [
          // the dark line of the shadow would be lost on trees and water, the yellow one on roofs
          {
            id: 'sun-edge',
            type: 'line',
            paint: { 'line-color': ['match', ['get', 'c'], DARK, '#f4f1fb', DARK], 'line-width': 8, 'line-opacity': 0.75 },
          },
          { id: 'sun', type: 'line', paint: { 'line-color': ['get', 'c'], 'line-width': 5 } },
        ]),
      /** On a phone the map stands above the panel: brings it back into view after something was put on it. */
      look() {
        const [a, b] = [mapB, el].map(x => x.getBoundingClientRect());
        if (compact() && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) < a.height * 0.7)
          mapB.scrollIntoView({ block: 'center' });
      },
      tell,
      names,
    },
    older = olderPictures(X),
    news = newPictures(X),
    sunny = sunTool(X),
    near = nearTool(X),
    spots = spotTool(X),
    streets = streetTool(X),
    imported = importedFiles(X);

  const fc = features => ({ type: 'FeatureCollection', features }),
    shape = (type, coordinates, properties = {}) => ({ type: 'Feature', geometry: { type, coordinates }, properties }),
    /** Shows these shapes. layers: how they look, for the first time. under: below this layer of the map. */
    src = async (id, features, layers, under) => {
      await ready;
      if (map.getSource(id)) return map.getSource(id).setData(fc(features));
      if (!layers) return;
      map.addSource(id, { type: 'geojson', data: fc(features) });
      layers.forEach(l => map.addLayer({ source: id, ...l }, map.getLayer(under) ? under : undefined));
    };

  /** Brings a box [[west, south], [east, north]] into view, not closer than that zoom. */
  function fit(box, maxZoom = 12) {
    map.fitBounds(box, { padding: Math.min(...X.size()) > 260 ? 50 : 24, maxZoom });
  }
  /** A thin circle round a place, so many km wide, or none. */
  function ring(lat, lon, far) {
    if (!map || (lat === undefined && !map.getSource('ring'))) return;
    src(
      'ring',
      lat === undefined
        ? []
        : [
            shape(
              'LineString',
              Array.from({ length: 73 }, (_, i) => dest(lat, lon, i * 5, far)),
            ),
          ],
      [
        {
          id: 'ring',
          type: 'line',
          paint: { 'line-color': '#e6d9ff', 'line-width': 1.5, 'line-opacity': 0.8, 'line-dasharray': [3, 2] },
        },
      ],
    );
  }
  /** How far below the middle of a small map a dot has to lie, so that its window fits above it. */
  const room = () => [0, compact() && mapB.clientHeight < 300 ? mapB.clientHeight * 0.33 : 0];
  /** A small window at a position that names what is there. Without a position it goes away. */
  function tell(at, ...content) {
    bubble?.remove();
    bubble = null;
    if (!at || map.blank) return;
    bubble = new maplibregl.Popup({ maxWidth: '260px', offset: 9, className: 'gname' })
      .setLngLat([at[0], at[1]])
      .setDOMContent(h('div', content))
      .addTo(map);
    if (room()[1]) map.easeTo({ center: [at[0], at[1]], offset: room() });
  }
  /** Writes the names of the dots of a source beside them. */
  function names(source, id, colour) {
    map.addLayer({
      id,
      type: 'symbol',
      source,
      filter: ['all', ['==', ['geometry-type'], 'Point'], ['!=', ['coalesce', ['get', 'name'], ''], '']],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 13,
        'text-variable-anchor': ['left', 'right', 'bottom', 'top'],
        'text-radial-offset': 0.8,
        'text-max-width': 11,
      },
      paint: { 'text-color': colour, 'text-halo-color': DARK, 'text-halo-width': 1.6 },
    });
  }

  /* ---- a phone: the map above, the panel below ---- */
  const wide = btn('', () => ((big = !big), sizes()), 'sm bigger');
  /** Something is drawn on the map: these things stand over it meanwhile, and on a phone it is large. Without them it is over. */
  function over(content) {
    set(hint, content);
    hint.hidden = !content;
    if (content) big0 ??= big;
    big = !!content || (big0 ?? big);
    if (!content) big0 = null;
    sizes();
    wrap.classList.toggle('drawing', !!content);
    if (content) X.look();
  }
  /** The map is small while the panel is read, and stays in sight above it. */
  function sizes() {
    const low = !big && !!(pin || tab === 'sun');
    if (low !== wrap.classList.contains('low')) {
      wrap.classList.toggle('low', low);
      map?.resize(); // before it flies anywhere, or the flight would end beside the middle
    }
    wide.textContent = big ? 'Smaller map' : 'Larger map';
    wide.hidden = !pin && tab !== 'sun';
  }
  /** What was found is above the map, or on a phone in the panel, because the search has scrolled away by then. */
  function say(...l) {
    set(compact() ? said : inside);
    set(compact() ? inside : said, ...l);
  }
  /** Brings the answer into view on a phone: the keyboard goes, and the map and the start of the panel fill the screen. */
  function reveal() {
    if (!compact()) return;
    document.activeElement?.blur();
    big = false;
    sizes();
    el.scrollTop += mapB.getBoundingClientRect().top - el.getBoundingClientRect().top;
  }

  /* ---- finding a place ---- */
  async function search(e) {
    e.preventDefault();
    const text = q.value.trim(),
      me = ++asked,
      from = Date.now();
    if (!text) return q.focus();
    say();
    const c = parseCoords(text);
    if (c) {
      // called as it is when coordinates are typed in another part
      const at = { lat: c[0], lon: c[1], name: c.map(x => x.toFixed(5)).join(', ') };
      share(at);
      goTo({ ...at, zoom: 16 });
      return reveal();
    }
    const why = notAName(text);
    if (why && !eitherWay(text)) return set(said, h('p', { class: 'err' }, why));
    set(said, spinner('Looking for the place…'));
    const r = await onePlace(text).catch(() => null);
    if (me !== asked) return;
    // the built-in list of cities still answers when both search services fail; then say so
    const failed = SEARCHES.every(s => health.get(s)?.error && health.get(s).at >= from);
    if (!r)
      return set(
        said,
        h(
          'p',
          { class: 'err' },
          failed
            ? 'The place search gave no answer, and the built-in list of cities does not have this name. Try again later, or type coordinates.'
            : `No place called “${text.slice(0, 80)}” was found. Check the spelling, add the country, or type coordinates.`,
        ),
      );
    const full = x => [x.name, x.sub].filter(Boolean).join(', '),
      use = (x, others) => {
        const near = nearTo(x);
        if (near) share(x); // the middle of a country is no place where another part of the app could start
        goTo({ ...x, near });
        say(
          h(
            'p',
            { class: 'note' },
            'Shown: ',
            h('b', full(x)),
            '.',
            r.why && ' ' + r.why,
            failed && ' The place search gave no answer, so only the built-in list of cities was used.',
          ),
          others.length > 0 &&
            h(
              'div',
              { class: 'row' },
              h('span', { class: 'note' }, 'Meant another one?'),
              others.map(o => btn(full(o), () => use(o, [x, ...others.filter(y => y !== o)]), 'sm')),
            ),
        );
      };
    use(r, r.others || []);
    reveal();
  }
  /**
   * The reader chose this spot for the pin, so the other parts of the app can start there too. A spot without a name, such as one
   * pressed on the map, is called after the closest city: "your pin 12 km from Oslo".
   */
  function share({ lat, lon, name, own }) {
    goHere({ lat, lon, own, name: name || 'your pin' }, 'geoint');
    if (name) return;
    nearestCity(lat, lon).then(
      c => {
        const p = here();
        // by now another part may have taken it, or the pin is somewhere else
        if (c && p?.by === 'geoint' && p.lat === lat && p.lon === lon)
          goHere({ lat, lon, name: `your pin ${c.d < 1 ? 'in' : U.dist(c.d) + ' from'} ${c.name}` }, 'geoint');
      },
      () => {}, // without the list of cities the first name stays
    );
  }
  /** Opens another part of the app at the pin. */
  function onward(hash, then) {
    const { lat, lon, name, own, near } = pin,
      p = here(),
      // the pin is the place of the app already, and there it has the name that was found for it
      to = p?.by === 'geoint' && p.lat === lat && p.lon === lon ? p : { lat, lon, own, name: name || 'your pin' };
    goHere(to, 'geoint');
    const place = { lat, lon, own: to.own, name: to.name, near };
    // where the reader is stands in no address; those parts then offer it with a button
    location.hash = then || to.own ? hash : `${hash}/${lat.toFixed(4)},${lon.toFixed(4)},${encodeURIComponent(to.name)}`;
    then?.(place);
  }
  function goTo(r) {
    drop(r.lat, r.lon, r);
    map.flyTo({ center: [r.lon, r.lat], zoom: r.zoom || viewFor(r.near, 14) });
  }
  function drop(lat, lon, { name, own, near } = {}) {
    if (!map) init();
    pin = { lat, lon, name, own, near };
    pinAt = Date.now();
    tell(null);
    news.off(lat, lon);
    marker?.remove();
    sizes();
    if (map.blank) return side();
    marker = new maplibregl.Marker({ color: '#8c52d4', draggable: true }).setLngLat([lon, lat]).addTo(map);
    marker.on('dragend', () => {
      const p = marker.getLngLat().wrap();
      placed(p.lat, p.lng);
    });
    older.moved();
    side();
  }
  /** The reader put the pin there by hand. */
  function placed(lat, lon) {
    say();
    share({ lat, lon });
    drop(lat, lon);
  }
  /**
   * What to start with: a place that came with the address (a photo, an item of the graph, a place on the world map), or one
   * that was chosen elsewhere in the app after the pin was set here.
   */
  function arrive() {
    const l = location.hash === mine ? null : readGeoLink(location.hash),
      h1 = here(),
      was = pin && { ...pin };
    mine = location.hash;
    if (l) {
      // an address this desk wrote names the tab; one from a photo, the graph or the world map does not
      const photo = !l.tab && (l.at !== null || l.dir !== null);
      if (l.near !== 0) share(photo ? { ...l, name: '' } : l); // the name of a photo is none of a place
      if (photo || l.at !== null || l.dir !== null) sunny.take({ ...l, name: photo ? l.name || 'the photo' : l.from });
      if (photo) news.day(typeof l.at === 'number' ? new Date(l.at).toISOString().slice(0, 10) : l.at?.slice(0, 10));
      tab = photo ? 'sun' : TABS.some(([id]) => id === l.tab) ? l.tab : tab;
      pick.pick(tab);
      goTo({ ...l, name: photo ? '' : l.name, zoom: viewFor(l.near, 16) });
      if (l.older) older.look();
      // what was said about the spot before is over in any case
      say(!l.tab && h('p', { class: 'note' }, 'Shown: ', h('b', l.name || `${l.lat.toFixed(5)}, ${l.lon.toFixed(5)}`), '.'));
      return compact() && requestAnimationFrame(reveal);
    }
    // what was chosen here before counts only after a reload, when there is no pin yet
    if (!h1 || (pin && (h1.by === 'geoint' || h1.at <= pinAt))) return write();
    if (pin && km(pin.lat, pin.lon, h1.lat, h1.lon) < 0.05) return write(); // it is the pin that was used in another part
    goTo(h1);
    if (h1.by === 'geoint') return;
    say(
      h('p', { class: 'note' }, 'Shown: ', h('b', h1.name), ', from another part of the app.'),
      was &&
        h(
          'div',
          { class: 'row' },
          btn('Back to the earlier pin', () => (say(), share(was), goTo(was)), 'sm'),
        ),
    );
  }
  /** The address that shows the same again. Where the reader is stands in no address; it comes back from the memory of the app. */
  const addressOf = p => {
    const { name: from, ...sun } = sunny.state(),
      name = parseCoords(p.name || '', { alone: true }) ? '' : p.name; // a position says nothing that is not there already
    return geoLink({ ...p, ...sun, name, from, tab });
  };
  /** Keeps the pin, the tab and the time in the address, so that a reload shows them again and the address can be passed on. */
  function write() {
    // any other address belongs to Back, Forward or a link that was just pressed, and is about to be opened
    if (location.hash !== mine || !/^#\/investigate\/geoint(\/|$)/.test(mine)) return;
    const l = pin && !pin.own ? addressOf(pin) : '#/investigate/geoint';
    if (l !== mine) history.replaceState(history.state, '', l);
    mine = location.hash;
  }

  /** Stands in where the browser cannot draw a map, so that everything beside it goes on working. */
  const noMap = () => ({
    ...Object.fromEntries(
      'flyTo fitBounds resize once on off addControl getSource getLayer addSource addLayer removeLayer removeSource'
        .split(' ')
        .map(k => [k, () => undefined]),
    ),
    blank: true,
    getZoom: () => 14,
    getCenter: () => ({ wrap: () => ({ lat: pin?.lat ?? 0, lng: pin?.lon ?? 0 }) }),
  });
  /* ---- the map ---- */
  function init() {
    const st = baseStyle({ globe: false });
    st.layers = st.layers.filter(l => l.id !== 'b3d');
    try {
      map = new maplibregl.Map({
        container: mapB,
        style: st,
        center: [10, 30],
        zoom: 1.6,
        attributionControl: { compact: true },
      });
    } catch {
      map = noMap();
      ready = Promise.resolve();
      return set(
        mapB,
        h(
          'p',
          { class: 'boot note' },
          'This browser cannot draw the map, because it has no WebGL. Check that hardware acceleration is on. Searching for a place and everything beside the map still work.',
        ),
      );
    }
    ready = new Promise(ok => map.once('style.load', ok));
    if (compact())
      map.once('load', () => mapB.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
    map.addControl(new maplibregl.NavigationControl({}), 'top-right');
    scaleBar(map);
    map.on('click', e => {
      const p = e.lngLat.wrap();
      if (held.some(f => f(e.point))) return;
      if (onClick) return onClick(p.lat, p.lng);
      // a dot says what it is; only the bare map takes the pin
      if (near.hit(e.point) || spots.hit(e.point) || streets.hit(e.point) || imported.hit(e.point, p)) return;
      placed(p.lat, p.lng);
    });
    map.on('zoomend', older.zoomed);
    map.on('zoom', sunny.zoomed);
    for (const id of ['found', 'spots', 'streetdots']) {
      map.on('mouseenter', id, () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', id, () => (map.getCanvas().style.cursor = ''));
    }
    set(bar, older.el, streets.bar, measure(), news.bar);
    mapB.append(hint);
  }
  function measure() {
    let pts = [],
      on = false;
    const out = h('div', { class: 'gmeas', role: 'status' }),
      undo = btn('Undo', () => (pts.pop(), draw()), 'sm', { hidden: true }),
      mb = btn(
        'Measure',
        () => {
          on = !on;
          if (on) sunny.still();
          measuring = on;
          onClick = on ? (lat, lon) => (pts.push([lon, lat]), draw()) : null;
          pts = [];
          mb.setAttribute('aria-pressed', on);
          // on a phone the length stands over the map, like what to press: a bar that grows would push the map away from the finger
          const phone = on && compact();
          mb.textContent = on && !phone ? 'Stop measuring' : 'Measure';
          over(
            phone && [
              out,
              h(
                'div',
                { class: 'row' },
                undo,
                btn('Stop', () => mb.click(), 'sm'),
              ),
            ],
          );
          if (!phone) mb.after(undo, out);
          wrap.classList.toggle('drawing', on); // the pin does not lie in the way
          draw();
        },
        'sm',
        { 'aria-pressed': false },
      );
    function draw() {
      undo.hidden = !pts.length;
      const legs = pts.slice(1).map((b, i) => leg(pts[i], b)),
        total = legs.reduce((s, l) => s + l.km, 0);
      set(
        out,
        on &&
          pts.length < 2 &&
          h('span', { class: 'note' }, `${tap()} ${pts.length ? 'the next point' : 'the first point'} on the map.`),
        legs.length > 0 && [
          h('b', `${legs.length > 1 ? 'Total ' : ''}${dist(total)}`),
          h('span', `, ${legs.length > 1 ? 'last part ' + dist(legs.at(-1).km) + ' ' : ''}towards ${heading(legs.at(-1).az)}`),
          pts.length > 2 && h('span', `, area inside ${area(areaOf(pts))}`),
          legs.length > 1 &&
            h(
              'details',
              h('summary', 'Each part'),
              h(
                'ol',
                legs.map(l => h('li', `${dist(l.km)} towards ${heading(l.az)}`)),
              ),
            ),
        ],
      );
      // along the shortest way, as it is measured, which is a curve on this flat map
      src('ruler', shapesOf(pts, dist).features, [
        {
          id: 'rulera',
          type: 'fill',
          filter: ['==', ['get', 'k'], 'a'],
          paint: { 'fill-color': '#ffd873', 'fill-opacity': 0.14 },
        },
        { id: 'ruler', type: 'line', filter: ['==', ['get', 'k'], 'l'], paint: { 'line-color': '#ffd873', 'line-width': 3 } },
        {
          id: 'rulerp',
          type: 'circle',
          filter: ['==', ['get', 'k'], 'p'],
          paint: { ...POINT, 'circle-color': '#ffd873', 'circle-radius': 5 },
        },
        lengths('rulert', '#ffe9ae'),
      ]);
    }
    held.push(movable(map, () => on && pts, draw));
    stopMeasuring = () => on && mb.click();
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && onClick && mapB.isConnected && !document.querySelector('dialog[open]'))
        on ? mb.click() : sunny.still();
    });
    return [mb, undo, out];
  }

  /* ---- the panel ---- */
  const addG = (label, o) => {
    G.step();
    const n = G.add('place', label, o);
    G.changed();
    G.pick([n.id]);
    toast('Added to the graph');
  };
  function side() {
    stop?.abort();
    stop = new AbortController();
    if (map) {
      // these belong to the pin and the tab they were made for
      tab === 'sun' ? sunny.off() : sunny.hide();
      if (tab !== 'find') near.hide();
      if (tab !== 'spots') spots.hide();
    }
    write();
    sizes();
    if (tab === 'more') return imported.tab(sideB);
    if (tab === 'spots') return spots.tab(sideB);
    if (!pin && tab === 'sun') return sunny.tab(sideB, null, null, stop.signal);
    if (!pin) return set(sideB, h('p', { class: 'note', style: { padding: '10px 0' } }, 'Drop a pin first.'));
    ({
      spot,
      sun: (...a) => sunny.tab(sideB, ...a),
      find: () => near.tab(sideB),
      sky: (...a) => news.tab(sideB, ...a),
    })[tab](pin.lat, pin.lon, stop.signal);
  }
  function spot(lat, lon, signal) {
    const at = `${lat.toFixed(6)}, ${lon.toFixed(6)}`,
      /** A line that a press copies. */
      own = text =>
        text && h('button', { type: 'button', class: 'copyline', title: 'Copy this line', onclick: () => copy(text) }, text),
      cell = () => h('span', '…'),
      [high, addr, city, shot] = [cell(), cell(), cell(), cell()];
    let name = null; // only a real address becomes the name on the graph, never an error text
    /** Fills a cell, or says that the source failed and offers another try. */
    const ask = async (c, f) => {
      c.textContent = '…';
      let v;
      try {
        v = await f();
      } catch {
        if (!signal.aborted)
          set(
            c,
            'No answer from the source. ',
            btn('Try again', () => ask(c, f), 'sm'),
          );
        return;
      }
      if (!signal.aborted) c.textContent = v;
    };
    set(
      sideB,
      facts([
        ['Coordinates', own(at)],
        ['Degrees', own(`${dms(lat, 'N', 'S')} ${dms(lon, 'E', 'W')}`)],
        ['UTM', own(utm(lat, lon)) || 'Not defined this close to a pole'],
        ['MGRS', own(mgrs(lat, lon))],
        ['Plus code', own(plus(lat, lon))],
        ['Address', addr],
        ['Nearest city', city],
        ['Height', high],
        !map.blank && ['Satellite picture', shot],
      ]),
      h('p', { class: 'fine', style: { margin: '6px 0' } }, `${tap()} one of the first five lines to copy it.`),
      h(
        'div',
        { class: 'row' },
        btn(
          'Add to graph',
          () => addG(name || at, { lat, lon, facts: { Coordinates: at, Address: name && addr.textContent }, by: 'Geolocation' }),
          'sm hot',
        ),
      ),
      h('h3', 'Same spot elsewhere'),
      h(
        'div',
        { class: 'row', style: { gap: '4px 12px' } },
        mapLinks(lat, lon).map(([a, b]) => link(a, b)),
      ),
      !map.blank && streets.near(lat, lon, signal),
      h('h3', 'This place in the rest of Highbrow'),
      h(
        'div',
        { class: 'row' },
        ELSEWHERE.map(([t, hash, then]) => btn(t, () => onward(hash, then), 'sm')),
      ),
    );
    ask(city, async () => {
      const c = await nearestCity(lat, lon);
      return c
        ? `${c.name}, ${regionName(c.cc) || c.cc}. Its middle is ${c.d < 1 ? `less than ${U.dist(1)}` : U.dist(c.d)} away${c.over ? `, across the border: this spot is in ${withThe(regionName(c.over) || c.over)}` : ''}`
        : 'None in the built-in list';
    });
    older.taken(t => !signal.aborted && (shot.textContent = t));
    ask(high, async () => {
      const j = await get(`https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}`, {
          src: 'Open-Meteo',
          ttl: 36e5,
          signal,
        }),
        m = j.elevation?.[0];
      return m == null || isNaN(m) ? 'Not known here' : `About ${U.height(m)} above sea level`;
    });
    ask(addr, async () => {
      const j = await get(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`,
        {
          src: 'Nominatim (OpenStreetMap search)',
          ttl: 36e5,
          signal,
        },
      );
      if (!j.display_name) return 'No address here';
      if (!signal.aborted) name = j.display_name.split(',').slice(0, 2).join(',');
      return j.display_name;
    });
  }

  let pick; // the row of tabs
  const left = panel(
    'Geolocation',
    [
      h('p', { class: 'fine', style: { margin: '0 0 6px' } }, `${tap()} the map to drop a pin, or search above it.`),
      h(
        'div',
        { class: 'row', style: { marginBottom: '6px' } },
        btn(
          'Pin the middle of the map',
          () => {
            const c = map.getCenter().wrap();
            placed(c.lat, c.lng);
          },
          'sm',
        ),
      ),
      inside,
      (pick = tabs(
        TABS,
        tab,
        x => {
          tab = x;
          side();
        },
        { class: 'tabs all' },
      )),
      sideB,
      h(
        'details',
        { class: 'grp', style: { marginTop: '10px' } },
        h('summary', 'What is sent, and to whom'),
        h(
          'p',
          { class: 'fine' },
          'Coordinates and map links you type are read on this device. Those that cannot be read are sent to nobody. A place name goes to a search service (photon.komoot.io, and nominatim.openstreetmap.org if the first fails), except well-known cities and countries. ' +
            'When you drop a pin, or open this with a place chosen elsewhere in the app, its position goes to Open-Meteo for the height and the time zone, to nominatim.openstreetmap.org for the address, and to Esri (arcgis.com) for the day its satellite picture was taken. Sun and shadow asks Open-Meteo for the weather on that day, with the position cut to about 1 km. ' +
            'Nearby and Find a spot send the place or the part of the map to a public OpenStreetMap server, New pictures to Microsoft’s Planetary Computer, and the street photos to Panoramax, each only when you use them. The pin and the time stand in the address of this page, which stays on this device unless you pass it on. ' +
            'Photos and files stay on this device. ' +
            'The map pictures come from Esri, OpenFreeMap and Amazon, so they can tell which area you look at.',
        ),
      ),
    ],
    { hide: false },
  );
  left.classList.add('fill');
  const wrap = h(
      'div',
      { class: 'gwrap geo' },
      h(
        'div',
        { class: 'gfind' },
        h('form', { class: 'row nowrap', onsubmit: search }, q, btn('Go', null, 'hot', { type: 'submit' })),
        said,
      ),
      bar,
      mapB,
      wide,
    ),
    el = h('div', { class: 'desk two roomy' }, h('div', { class: 'stack' }, left), wrap);
  sizes();
  // on a phone the map alone stays in sight: what stands above it scrolls away
  const above = new ResizeObserver(() => wrap.style.setProperty('--above', mapB.offsetTop + 'px'));
  [bar, wrap.firstChild].forEach(x => above.observe(x));
  el.shown = () => {
    if (map) {
      map.resize();
      return arrive();
    }
    requestAnimationFrame(() => {
      if (!map) init();
      older.moved();
      side();
      arrive();
    });
  };
  // miles or kilometres
  addEventListener('hb:units', () => el.isConnected && side());
  return el;
}
