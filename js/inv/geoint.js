import {
  h,
  set,
  panel,
  btn,
  tabs,
  facts,
  link,
  num,
  copy,
  toast,
  pickFile,
  spinner,
  table,
  when,
  plural,
  compact,
  regionName,
} from '../core/dom.js';
import { get, health } from '../core/net.js';
import { parseCoords, onePlace, km, sun, compass, nearestCity } from '../core/geo.js';
import { overpass, osmLink } from '../map/layers.js';
import { maplibregl, baseStyle } from '../map/map.js';
import { picturesOf, pictureSource } from '../map/fresh.js';
import * as G from './model.js';
import {
  area,
  bearing,
  dist,
  dms,
  heading,
  lineLength,
  mapLinks,
  readShapes,
  ringArea,
  shadowTimes,
  sunDay,
  sunLine,
  utm,
} from './geotools.js';
// Geoint: one spot, its Sun and shadows, what is near it, tracks from files, and measuring.
const FIND = [
  ['man_made=surveillance', 'Security cameras', 'Security camera'],
  ['man_made=communications_tower', 'Radio masts', 'Radio mast'],
  ['aeroway=aerodrome', 'Airfields', 'Airfield'],
  ['military', 'Military sites', 'Military site'],
  ['power=substation', 'Substations', 'Substation'],
  ['amenity=place_of_worship', 'Places of worship', 'Place of worship'],
  ['railway=station', 'Railway stations', 'Railway station'],
  ['bridge:structure', 'Bridges', 'Bridge'],
  ['man_made=water_tower', 'Water towers', 'Water tower'],
  ['amenity=fuel', 'Petrol stations', 'Petrol station'],
  ['tourism=viewpoint', 'Viewpoints', 'Viewpoint'],
  ['historic=monument', 'Monuments', 'Monument'],
];
const SEARCHES = ['Photon (OpenStreetMap search)', 'Nominatim (OpenStreetMap search)'],
  MOST = 500, // results asked for at once
  POINT = { 'circle-stroke-color': '#0d0e0f', 'circle-stroke-width': 2 };
const tap = () => (matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click');

export function geoTab() {
  const mapB = h('div', { class: 'gmap' }),
    bar = h('div', { class: 'gbar' }),
    sideB = h('div'),
    said = h('div', { class: 'gsaid', role: 'status' }),
    q = h('input', {
      placeholder: 'Coordinates, map link or place',
      'aria-label': 'Coordinates, map link or place',
      enterkeyhint: 'search',
    });
  let map,
    ready, // fulfilled when layers can be added
    pin = null,
    marker,
    tab = 'spot',
    imports = 0,
    asked = 0, // counts place searches, so that a slow one cannot move the pin later
    stop = null, // ends the questions about an earlier pin
    sunAt = null, // the time picked under Sun and shadow, kept when the pin moves
    onClick = null, // set while measuring
    pic = null, // the satellite picture picked under New pictures
    rolls = {}; // and the lists it came from, by kind, the newest first
  const picBar = h('div', { class: 'row', role: 'status' });
  const files = []; // imported files on the map

  const fc = features => ({ type: 'FeatureCollection', features }),
    shape = (type, coordinates, properties = {}) => ({ type: 'Feature', geometry: { type, coordinates }, properties }),
    src = async (id, features, layers) => {
      await ready;
      if (map.getSource(id)) return map.getSource(id).setData(fc(features));
      if (!layers) return;
      map.addSource(id, { type: 'geojson', data: fc(features) });
      layers.forEach(l => map.addLayer({ source: id, ...l }));
    };

  /* ---- finding a place ---- */
  async function search(e) {
    e.preventDefault();
    const text = q.value.trim(),
      me = ++asked,
      from = Date.now();
    if (!text) return q.focus();
    const c = parseCoords(text);
    if (c) {
      set(said);
      return goTo({ lat: c[0], lon: c[1], zoom: 16 });
    }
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
        goTo(x);
        set(
          said,
          h(
            'p',
            { class: 'note' },
            'Shown: ',
            h('b', full(x)),
            '.',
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
  }
  function goTo(r) {
    drop(r.lat, r.lon);
    map.flyTo({ center: [r.lon, r.lat], zoom: r.zoom || 14 });
  }
  function drop(lat, lon) {
    if (!map) init();
    pin = { lat, lon };
    if (pic && !(lon >= pic.box[0] && lat >= pic.box[1] && lon <= pic.box[2] && lat <= pic.box[3])) showPic(null);
    marker?.remove();
    if (map.blank) return side();
    marker = new maplibregl.Marker({ color: '#dfe4e8', draggable: true }).setLngLat([lon, lat]).addTo(map);
    marker.on('dragend', () => {
      const p = marker.getLngLat().wrap();
      drop(p.lat, p.lng);
    });
    side();
  }

  /** Stands in where the browser cannot draw a map, so that everything beside it goes on working. */
  const noMap = () => ({
    ...Object.fromEntries(
      'flyTo fitBounds resize once on addControl getSource getLayer addSource addLayer removeLayer removeSource'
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
    map.addControl(new maplibregl.ScaleControl({}), 'bottom-left');
    map.on('click', e => {
      const p = e.lngLat.wrap();
      if (onClick) onClick(p.lat, p.lng);
      else drop(p.lat, p.lng);
    });
    set(bar, wayback(), measure(), picBar);
  }
  /** Older satellite pictures, picked with a slider. */
  function wayback() {
    const box = h('div', { class: 'row grow way' });
    const load = async () => {
      set(box, h('span', { class: 'note' }, 'Loading the dates of older satellite pictures…'));
      let way;
      try {
        const j = await get('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json', {
          src: 'Esri World Imagery Wayback',
          ttl: 864e5,
        });
        way = Object.values(j)
          .map(v => ({
            d: v.itemTitle?.match(/\d{4}-\d\d-\d\d/)?.[0],
            u: v.itemURL?.replace('{level}', '{z}').replace('{row}', '{y}').replace('{col}', '{x}'),
          }))
          .filter(x => x.d && x.u)
          .sort((a, b) => a.d.localeCompare(b.d));
        if (!way.length) throw new Error('empty');
      } catch {
        return set(
          box,
          h('span', { class: 'note' }, 'Older satellite pictures are not available right now.'),
          btn('Try again', load, 'sm'),
        );
      }
      const l = h('b', { class: 'mono' }, 'Newest'),
        r = h('input', {
          type: 'range',
          min: 0,
          max: way.length,
          value: way.length,
          'aria-label': 'Date of the satellite picture',
        });
      let t;
      r.oninput = () => {
        const w = way[r.value];
        l.textContent = w ? w.d : 'Newest';
        r.setAttribute('aria-valuetext', l.textContent);
        clearTimeout(t);
        t = setTimeout(async () => {
          await ready;
          if (map.getLayer('way')) {
            map.removeLayer('way');
            map.removeSource('way');
          }
          if (w) {
            map.addSource('way', { type: 'raster', tiles: [w.u], tileSize: 256, maxzoom: 19, attribution: 'Esri Wayback' });
            map.addLayer({ id: 'way', type: 'raster', source: 'way' }, 'slot-area');
          }
        }, 250);
      };
      set(
        box,
        h(
          'span',
          { class: 'note', title: 'The day a picture was published. It was often taken months or years before.' },
          'Satellite picture published',
        ),
        r,
        l,
      );
    };
    load();
    return box;
  }
  function measure() {
    let pts = [];
    const out = h('div', { class: 'gmeas', role: 'status' }),
      undo = btn('Undo', () => (pts.pop(), draw()), 'sm', { hidden: true }),
      mb = btn(
        'Measure',
        () => {
          onClick = onClick ? null : (lat, lon) => (pts.push([lon, lat]), draw());
          pts = [];
          mb.setAttribute('aria-pressed', !!onClick);
          mb.textContent = onClick ? 'Stop measuring' : 'Measure';
          draw();
        },
        'sm',
        { 'aria-pressed': false },
      );
    const leg = i => [lineLength([pts[i - 1], pts[i]]), bearing([pts[i - 1][1], pts[i - 1][0]], [pts[i][1], pts[i][0]])];
    function draw() {
      undo.hidden = !pts.length;
      const legs = pts.slice(1).map((_, i) => leg(i + 1));
      set(
        out,
        onClick &&
          pts.length < 2 &&
          h('span', { class: 'note' }, `${tap()} ${pts.length ? 'the next point' : 'the first point'} on the map.`),
        legs.length > 0 && [
          h('b', `${legs.length > 1 ? 'Total ' : ''}${dist(lineLength(pts))}`),
          h('span', `, ${legs.length > 1 ? 'last part ' + dist(legs.at(-1)[0]) + ' ' : ''}towards ${heading(legs.at(-1)[1])}`),
          pts.length > 2 && h('span', `, area inside ${area(ringArea(pts))}`),
          legs.length > 1 &&
            h(
              'details',
              h('summary', 'Each part'),
              h(
                'ol',
                legs.map(([d, b]) => h('li', `${dist(d)} towards ${heading(b)}`)),
              ),
            ),
        ],
      );
      src(
        'ruler',
        [...(pts.length > 1 ? [shape('LineString', pts)] : []), ...pts.map(p => shape('Point', p))],
        [
          { id: 'ruler', type: 'line', paint: { 'line-color': '#ffd873', 'line-width': 3 } },
          {
            id: 'rulerp',
            type: 'circle',
            filter: ['==', ['geometry-type'], 'Point'],
            paint: { ...POINT, 'circle-color': '#ffd873', 'circle-radius': 5 },
          },
        ],
      );
    }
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
      src('sun', []);
      src('found', []);
    }
    if (tab === 'more') return more();
    if (!pin) return set(sideB, h('p', { class: 'note', style: { padding: '10px 0' } }, 'Drop a pin first.'));
    ({ spot, sun: sunTab, find, sky })[tab](pin.lat, pin.lon, stop.signal);
  }
  function spot(lat, lon, signal) {
    const at = `${lat.toFixed(6)}, ${lon.toFixed(6)}`,
      cell = () => h('span', '…'),
      [height, addr, city] = [cell(), cell(), cell()];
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
        ['Coordinates', at],
        ['Degrees', `${dms(lat, 'N', 'S')} ${dms(lon, 'E', 'W')}`],
        ['UTM', utm(lat, lon) || 'Not defined this close to a pole'],
        ['Address', addr],
        ['Nearest city', city],
        ['Height', height],
      ]),
      h(
        'div',
        { class: 'row' },
        btn('Copy', () => copy(at), 'sm'),
        btn(
          'Add to graph',
          () => addG(name || at, { lat, lon, facts: { Coordinates: at, Address: name && addr.textContent }, by: 'Geoint' }),
          'sm hot',
        ),
      ),
      h('h3', 'Same spot elsewhere'),
      h(
        'div',
        { class: 'row', style: { gap: '4px 12px' } },
        mapLinks(lat, lon).map(([a, b]) => link(a, b)),
      ),
    );
    ask(city, async () => {
      const c = await nearestCity(lat, lon);
      return c
        ? `${c.name}, ${regionName(c.cc) || c.cc}, ${c.d < 1 ? 'less than 1' : num(Math.round(c.d))} km away`
        : 'None in the built-in list';
    });
    ask(height, async () => {
      const j = await get(`https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}`, {
          src: 'Open-Meteo',
          ttl: 36e5,
          signal,
        }),
        m = j.elevation?.[0];
      return m == null || isNaN(m) ? 'Not known here' : `About ${num(Math.round(m))} m above sea level`;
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

  /* ---- pictures of the last weeks ---- */
  const taken = x => `${new Date(x.at).toISOString().slice(0, 16).replace('T', ', ')} UTC`,
    SEEN = { photo: 'Photo', radar: 'Radar' };
  async function showPic(x) {
    const first = !pic,
      step = d => rolls[x.kind]?.[rolls[x.kind].findIndex(y => y.id === x.id) + d],
      go = (name, y) => btn(name, () => showPic(y), 'sm', { disabled: !y });
    pic = x;
    for (const b of sideB.querySelectorAll('[data-pic]')) b.setAttribute('aria-pressed', b.dataset.pic === x?.id);
    set(
      picBar,
      x && [
        h('span', { class: 'note' }, `${SEEN[x.kind]}, ${taken(x)}`),
        go('Older', step(1)),
        go('Newer', step(-1)),
        btn('Hide', () => showPic(null), 'sm', { 'aria-label': 'Hide picture' }),
      ],
    );
    if (x && first && compact()) picBar.scrollIntoView({ block: 'center' }); // on a phone the list is below the map
    await ready;
    if (pic !== x) return;
    if (map.getLayer('sky')) {
      map.removeLayer('sky');
      map.removeSource('sky');
    }
    if (!x) return;
    map.addSource('sky', pictureSource(x));
    map.addLayer({ id: 'sky', type: 'raster', source: 'sky' }, 'slot-area');
    if (first && pin) map.flyTo({ center: [pin.lon, pin.lat], zoom: 12.5 }); // closer up there is nothing more to see
  }
  function sky(lat, lon, signal) {
    const box = kind => {
      const el = h('div', { class: 'row skypics' }),
        load = async () => {
          set(el, spinner('Asking for the newest pictures…'));
          let l;
          try {
            l = await picturesOf(kind, lat, lon, { signal });
          } catch (e) {
            if (!signal.aborted)
              set(el, h('span', { class: 'err' }, `No pictures: ${e.message}. `), btn('Try again', load, 'sm'));
            return;
          }
          // neighbouring pictures of the same flight overlap, so one of each flight is enough
          const seen = new Set(),
            one = l.filter(x => {
              const t = Math.round(x.at / 6e5);
              return !seen.has(t) && seen.add(t);
            });
          rolls[kind] = one.slice(0, 16);
          set(
            el,
            one.length
              ? rolls[kind].map(x =>
                  btn(
                    [
                      new Date(x.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
                      x.cloud != null && h('small', ` ${Math.round(x.cloud)}% cloud`),
                    ],
                    () => showPic(pic?.id === x.id ? null : x),
                    'sm',
                    { 'data-pic': x.id, 'data-dull': x.cloud > 60, 'aria-pressed': pic?.id === x.id, title: taken(x) },
                  ),
                )
              : h('span', { class: 'note' }, 'None of this spot in the last 60 days.'),
          );
        };
      load();
      return el;
    };
    set(
      sideB,
      h('h3', 'Photos'),
      box('photo'),
      h(
        'p',
        { class: 'fine' },
        'The share of clouds is that of the whole picture, about 110 km wide. This spot can still be clear.',
      ),
      h('h3', 'Radar'),
      box('radar'),
      h(
        'p',
        { class: 'fine' },
        'Radar also sees at night and through clouds. Water is dark; ships, bridges and buildings shine. ' +
          'One dot is 10 metres wide in both kinds, so ships, large buildings and new building sites show, but no cars or people.',
      ),
    );
  }

  const NORTH = h(
    'p',
    { class: 'fine' },
    'Directions count from true north. A compass or a phone may count from magnetic north, which can be many degrees off. ',
    link('Look up the difference', 'https://www.ngdc.noaa.gov/geomag/calculators/magcalc.shtml'),
  );
  function sunTab(lat, lon) {
    const d = h('input', {
        type: 'datetime-local',
        value: new Date(sunAt ?? Date.now()).toISOString().slice(0, 16),
        'aria-label': 'Date and time in UTC',
      }),
      o = h('div', { role: 'status' }),
      so = h('div', { role: 'status' }),
      dir = h('input', {
        type: 'number',
        min: 0,
        max: 360,
        step: 'any',
        placeholder: 'Direction, 0 to 360°',
        'aria-label': 'Direction the shadow points in degrees',
      }),
      len = h('input', {
        type: 'number',
        min: 0,
        step: 'any',
        placeholder: 'For example 1.5',
        'aria-label': 'Shadow length divided by the height of the object',
      }),
      day2 = h('input', {
        type: 'date',
        value: new Date(sunAt ?? Date.now()).toISOString().slice(0, 10),
        'aria-label': 'Date at the place',
      });
    const go = () => {
      const t = Date.parse(d.value + 'Z');
      if (isNaN(t)) {
        src('sun', []);
        return set(o, h('p', { class: 'note' }, 'Choose a date and a time.'));
      }
      sunAt = t;
      const s = sun(t, lat, lon),
        up = s.alt > 0,
        y = sunDay(t, lat, lon),
        at = m => when(m, 'UTC'),
        never =
          y.low > -0.833
            ? 'None, the Sun stays up all day'
            : y.high <= -0.833
              ? 'None, the Sun stays down all day'
              : 'None on this day';
      set(
        o,
        facts([
          ['Sun height', `${s.alt.toFixed(1)}°${up ? '' : ', below the horizon'}`],
          ['Sun direction', `${s.az.toFixed(1)}° (${compass(s.az)})`],
          [
            'Shadow points',
            up ? `${((s.az + 180) % 360).toFixed(1)}° (${compass((s.az + 180) % 360)})` : 'No shadow, the Sun is down',
          ],
          up && ['Shadow length', `${(1 / Math.tan((s.alt * Math.PI) / 180)).toFixed(2)} × the height`],
          ['Sunrise', y.rise ? at(y.rise) : never],
          ['Highest', `${at(y.top)}, ${y.high.toFixed(0)}°`],
          ['Sunset', y.set ? at(y.set) : never],
        ]),
        up && h('p', { class: 'fine' }, 'On the map: the yellow line points to the Sun, the dark one along the shadow.'),
      );
      const k = Math.max(0.02, 40000 / 2 ** map.getZoom() / 6);
      src(
        'sun',
        up
          ? [
              shape('LineString', sunLine(lat, lon, s.az, k), { c: '#ffd873' }),
              shape('LineString', sunLine(lat, lon, s.az + 180, k), { c: '#0d0e0f' }),
            ]
          : [],
        [{ id: 'sun', type: 'line', paint: { 'line-color': ['get', 'c'], 'line-width': 5 } }],
      );
    };
    const solve = e => {
      e.preventDefault();
      const a = dir.value === '' ? null : +dir.value,
        b = len.value === '' ? null : +len.value,
        no = t => set(so, h('p', { class: 'err' }, t));
      if (isNaN(Date.parse(day2.value))) return no('Choose the date first.');
      if (a === null && b === null) return no('Give a direction, a length, or both.');
      if (a !== null && !(a >= 0 && a <= 360)) return no('The direction must be between 0 and 360 degrees.');
      if (b !== null && !(b > 0)) return no('The length must be more than 0.');
      const l = shadowTimes({ day: day2.value, lat, lon, dir: a, len: b });
      set(
        so,
        l.length
          ? l.map(r =>
              h(
                'p',
                h('b', r[0] === r[1] ? `About ${when(r[0], 'UTC')}` : `Between ${when(r[0], 'UTC')} and ${when(r[1], 'UTC')}`),
              ),
            )
          : h('p', { class: 'note' }, 'No time that day fits. Check the date or the measurements.'),
        h('p', { class: 'fine' }, 'Fits within 2.5° and 8% of the length. Assumes level ground and an upright object.'),
      );
    };
    d.onchange = go;
    set(
      sideB,
      h('label', { class: 'f', style: { marginTop: '8px' } }, 'Date and time (UTC)', d),
      o,
      NORTH,
      h('h3', 'What time was it? Work it out from a shadow'),
      h(
        'form',
        { class: 'col', novalidate: true, onsubmit: solve },
        h('label', { class: 'f' }, 'Date at the place', day2),
        h('label', { class: 'f' }, 'Direction the shadow points', dir),
        h('label', { class: 'f' }, 'Shadow length ÷ height of the object', len),
        btn('Work out the time', null, 'hot', { type: 'submit' }),
      ),
      so,
    );
    go();
  }

  function find(lat, lon, signal) {
    const sl = h(
        'select',
        { 'aria-label': 'What to find' },
        FIND.map(([k, n]) => h('option', { value: k }, n)),
      ),
      r = h(
        'select',
        { 'aria-label': 'How far', style: { width: 'auto' } },
        [0.5, 1, 3, 10, 25].map(x => h('option', { value: x, selected: x === 3 }, `${x} km`)),
      ),
      o = h('div', { role: 'status' });
    let turn = 0;
    const go = async e => {
      e?.preventDefault();
      const me = ++turn,
        far = +r.value,
        [key, , one] = FIND[sl.selectedIndex],
        [k, v] = key.split('='),
        gone = () => me !== turn || signal.aborted;
      set(o, spinner('Asking OpenStreetMap…'));
      let l,
        near = far;
      try {
        // the answer comes in no useful order, so a full page may lack the closest: ask again for a smaller circle
        for (; ; near /= 3) {
          l = await overpass(
            `[out:json][timeout:25];nwr["${k}"${v ? `="${v}"` : ''}](around:${Math.round(near * 1e3)},${lat},${lon});out center tags ${MOST};`,
            { signal },
          );
          if (gone()) return;
          if (l.length < MOST || near < far / 20) break;
        }
      } catch {
        if (!gone())
          set(
            o,
            h('p', { class: 'err' }, 'OpenStreetMap did not answer, so nothing was checked. '),
            btn('Try again', () => go(), 'sm'),
          );
        return;
      }
      const list = l
        .map(x => ({ x, la: x.lat ?? x.center?.lat, lo: x.lon ?? x.center?.lon }))
        .filter(p => p.la != null)
        .map(p => ({
          ...p,
          n: p.x.tags?.['name:en'] || p.x.tags?.name || one,
          d: km(lat, lon, p.la, p.lo),
          b: bearing([lat, lon], [p.la, p.lo]),
        }))
        .sort((a, b) => a.d - b.d);
      src(
        'found',
        list.map(p => shape('Point', [p.lo, p.la])),
        [{ id: 'found', type: 'circle', paint: { ...POINT, 'circle-radius': 7, 'circle-color': '#57e0a5' } }],
      );
      set(
        o,
        h(
          'p',
          { class: 'note' },
          `${plural(list.length, 'result')} within ${near < 1 ? Math.round(near * 1e3) + ' m' : +near.toFixed(1) + ' km'}.`,
        ),
        near < far && h('p', { class: 'note' }, `There are too many within ${far} km, so only the closest are shown.`),
        (l.partial || l.length >= MOST) &&
          h('p', { class: 'err' }, 'The answer is not complete. Some results, also close ones, may be missing.'),
        !list.length &&
          h('p', { class: 'fine' }, 'OpenStreetMap is made by volunteers. What nobody has entered is missing here.'),
        list.length > 0 &&
          table(
            [
              { t: 'Name', f: p => p.n },
              { t: 'Away', n: 1, f: p => dist(p.d) },
              { t: 'Direction', f: p => compass(p.b) },
              { t: '', f: p => link('OSM', osmLink(p.x)) },
            ],
            list,
            { onpick: p => map.flyTo({ center: [p.lo, p.la], zoom: 17 }), label: 'Results nearby' },
          ),
        l.server && h('p', { class: 'fine' }, `Answered by ${l.server}.`),
      );
    };
    set(
      sideB,
      h(
        'form',
        { class: 'row nowrap', style: { marginTop: '8px' }, onsubmit: go },
        sl,
        r,
        btn('Find', null, 'hot', { type: 'submit' }),
      ),
      o,
    );
  }

  /* ---- files with tracks and places ---- */
  function more() {
    const list = h('div');
    const draw = () =>
      set(
        list,
        files.map(f =>
          h(
            'div',
            { style: { marginTop: '10px' } },
            h('b', { class: 'name' }, f.name),
            facts([
              ['Shapes', num(f.features.length)],
              ['Points', num(f.points)],
              f.length > 0 && ['Length', dist(f.length)],
              f.area > 0 && ['Area', area(f.area)],
            ]),
            f.lost > 0 &&
              h('p', { class: 'note' }, `${plural(f.lost, 'point')} left out, because the numbers are not a position.`),
            h(
              'div',
              { class: 'row' },
              btn('Show', () => fit(f), 'sm', { 'aria-label': `Show ${f.name} on the map` }),
              btn('Add its places to the graph', () => toGraph(f), 'sm'),
              btn('Remove', () => drop1(f), 'sm bad', { 'aria-label': `Remove ${f.name} from the map` }),
            ),
          ),
        ),
      );
    const fit = f => map.fitBounds(f.box, { padding: 50, maxZoom: 16 }),
      drop1 = f => {
        ['f', 'l', 'p'].forEach(x => map.removeLayer(f.id + x));
        map.removeSource(f.id);
        files.splice(files.indexOf(f), 1);
        draw();
      },
      toGraph = f => {
        const pts = f.features.filter(x => x.geometry.type === 'Point'),
          first = f.features.find(x => x.geometry.type !== 'Point'),
          line = first?.geometry.coordinates.flat(first.geometry.type.startsWith('Multi') ? 1 : 0),
          ends = !pts.length && first?.geometry.type.endsWith('LineString'),
          all = pts.length
            ? pts.map((x, i) => [x.properties.name || `${f.name} ${i + 1}`, x.geometry.coordinates])
            : ends
              ? [
                  ['Start of ' + f.name, line[0]],
                  ['End of ' + f.name, line.at(-1)],
                ]
              : // an area: its middle
                [[first.properties.name || f.name, [(f.box[0][0] + f.box[1][0]) / 2, (f.box[0][1] + f.box[1][1]) / 2]]],
          some = all.slice(0, 100);
        G.step();
        some.forEach(([n, c]) => G.add('place', n, { lat: c[1], lon: c[0], by: f.name }));
        G.changed();
        toast(
          some.length < all.length
            ? `The first 100 of ${num(all.length)} places were added to the graph.`
            : `${plural(some.length, 'place')} added to the graph`,
        );
      };
    const choose = async () => {
      const f = await pickFile('.gpx,.kml,.kmz,.geojson,.json');
      if (!f) return;
      try {
        const g = { ...(await readShapes(f)), name: f.name, id: 'imp' + imports++ };
        await ready;
        map.addSource(g.id, { type: 'geojson', data: fc(g.features) });
        map.addLayer({
          id: g.id + 'f',
          type: 'fill',
          source: g.id,
          filter: ['==', ['geometry-type'], 'Polygon'],
          paint: { 'fill-color': '#ff9ecb', 'fill-opacity': 0.18 },
        });
        map.addLayer({ id: g.id + 'l', type: 'line', source: g.id, paint: { 'line-color': '#ff9ecb', 'line-width': 3.5 } });
        map.addLayer({
          id: g.id + 'p',
          type: 'circle',
          source: g.id,
          filter: ['==', ['geometry-type'], 'Point'],
          paint: { ...POINT, 'circle-color': '#ff9ecb', 'circle-radius': 6 },
        });
        files.push(g);
        fit(g);
        draw();
      } catch (e) {
        toast(`“${f.name}”: ${e.message}`, 'bad');
      }
    };
    set(
      sideB,
      h(
        'div',
        { class: 'col', style: { marginTop: '10px' } },
        h(
          'p',
          { class: 'note' },
          'Show a track or a set of places from a GPX, KML, KMZ or GeoJSON file. The file stays on this device.',
        ),
        btn('Choose a file', choose, 'hot'),
      ),
      list,
    );
    draw();
  }

  const left = panel(
    'Geoint',
    [
      h('p', { class: 'fine', style: { margin: '0 0 6px' } }, `${tap()} the map to drop a pin, or search above it.`),
      h(
        'div',
        { class: 'row', style: { marginBottom: '6px' } },
        btn(
          'Pin the middle of the map',
          () => {
            const c = map.getCenter().wrap();
            drop(c.lat, c.lng);
          },
          'sm',
        ),
      ),
      tabs(
        [
          ['spot', 'Spot'],
          ['sun', 'Sun and shadow'],
          ['find', 'Nearby'],
          ['sky', 'New pictures'],
          ['more', 'Import'],
        ],
        tab,
        x => {
          tab = x;
          side();
        },
      ),
      sideB,
      h(
        'details',
        { class: 'grp', style: { marginTop: '10px' } },
        h('summary', 'What is sent, and to whom'),
        h(
          'p',
          { class: 'fine' },
          'Coordinates and map links you type are read on this device. A place name goes to a search service (photon.komoot.io, and nominatim.openstreetmap.org if the first fails), except well-known cities and countries. ' +
            'When you drop a pin, its position goes to Open-Meteo for the height and to nominatim.openstreetmap.org for the address. Nearby sends it to a public OpenStreetMap server, and New pictures to Microsoft’s Planetary Computer. ' +
            'The map pictures come from Esri, OpenFreeMap and Amazon, so they can tell which area you look at.',
        ),
      ),
    ],
    { hide: false },
  );
  left.classList.add('fill');
  const el = h(
    'div',
    { class: 'desk two' },
    h('div', { class: 'stack' }, left),
    h(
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
    ),
  );
  el.shown = () => {
    if (map) return map.resize();
    requestAnimationFrame(() => {
      if (!map) init();
      side();
    });
  };
  el.drop = drop;
  return el;
}
