// The satellite pictures of Geoint: when the one on the map was taken, older ones of the same spot, two of them side by side,
// and the photos and radar pictures of the Sentinel satellites around any day.
import { h, set, btn, day, spinner, plural, compact } from '../core/dom.js';
import { get } from '../core/net.js';
import { dist, height, imperial } from '../core/units.js';
import { groundAt, picturesOf, pictureSource } from '../map/fresh.js';
import { maplibregl } from '../map/map.js';

const SRC = 'Esri World Imagery Wayback',
  TILES = 'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tilemap/',
  CLOSE = 17; // the size of the square that is asked about: some 300 m wide at the equator
/** The satellites and aircraft cameras by the short names in Esri's data. */
const CRAFT = [
  [/^GE0?1/, 'GeoEye-1'],
  [/^WV0?(\d)/, (_, n) => 'WorldView-' + n],
  [/^QB0?2/, 'QuickBird'],
  [/^IK0?\d/, 'IKONOS'],
  [/^(LG|WVLG)0?(\d)/, 'WorldView Legion'],
  [/^PNEO/, 'Pléiades Neo'],
  [/^PHR/, 'Pléiades'],
  [/^SPOT ?(\d)/i, (_, n) => 'SPOT ' + n],
];
const craft = s => {
  for (const [re, name] of CRAFT) if (re.test(s)) return typeof name === 'string' ? name : name(...re.exec(s));
  return '';
};
const tile = (lat, lon, z) => {
  const n = 2 ** z,
    f = (Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180;
  return [
    Math.min(n - 1, Math.floor(((lon + 180) / 360) * n)),
    Math.min(n - 1, Math.floor(((1 - Math.asinh(Math.tan(f)) / Math.PI) / 2) * n)),
  ];
};

/** Every version of the picture of the world that was ever published, the newest first: [{ id, d, tiles, about }]. */
export async function versions() {
  const j = await get('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json', {
      src: SRC,
      ttl: 864e5,
    }),
    l = Object.entries(j)
      .map(([id, v]) => ({
        id,
        d: v.itemTitle?.match(/\d{4}-\d\d-\d\d/)?.[0],
        tiles: v.itemURL?.replace('{level}', '{z}').replace('{row}', '{y}').replace('{col}', '{x}'),
        about: v.metadataLayerUrl,
      }))
      .filter(x => x.d && x.tiles)
      .sort((a, b) => b.d.localeCompare(a.d));
  if (!l.length) throw new Error('empty');
  return l;
}
/**
 * The versions that really show another picture of a spot, the newest first. The service tells for each version in which one the
 * picture was put there, so the way goes from one change to the next. seen(list) is called for each that is found.
 */
export async function changesAt(all, lat, lon, { signal, seen } = {}) {
  const out = [];
  for (const z of [CLOSE, 15, 13]) {
    const [x, y] = tile(lat, lon, z);
    for (let i = 0; i < all.length;) {
      const j = await get(`${TILES}${all[i].id}/${z}/${y}/${x}`, { src: SRC, ttl: 864e5, signal });
      if (!j.data?.[0]) break; // nothing from this close, then or before
      const since = j.select?.[0] == null ? i : all.findIndex(v => v.id === String(j.select[0])),
        at = since < i ? i : since,
        size = j.size?.[0] ?? null,
        last = out.at(-1);
      // published again, but the same picture to the last byte: the older date counts
      if (last && size !== null && last.size === size) Object.assign(last, all[at], { shown: last.shown });
      else out.push({ ...all[at], shown: all[i].d, size });
      seen?.(out);
      i = at + 1;
    }
    if (out.length) return out;
  }
  return out;
}
/**
 * When and by whom the picture of a spot was taken: { t, by, res, near, name }, or null when the service has no answer for it.
 * zoom: how close the map is, because from further away another picture is shown.
 */
export async function takenAt(v, lat, lon, zoom, { signal } = {}) {
  if (!v?.about) return null;
  const z = Math.max(10, Math.min(19, Math.round(zoom) + 1));
  for (const step of [z, ...[17, 14, 11].filter(s => s < z)]) {
    // one table for each step of closeness, the closest first
    const j = await get(
      `${v.about}/${23 - step}/query?` +
        new URLSearchParams({
          f: 'json',
          where: '1=1',
          geometry: `${lon.toFixed(5)},${lat.toFixed(5)}`,
          geometryType: 'esriGeometryPoint',
          inSR: 4326,
          spatialRel: 'esriSpatialRelIntersects',
          outFields: 'SRC_DATE2,NICE_DESC,SRC_DESC,SAMP_RES,SRC_ACC,NICE_NAME',
          returnGeometry: false,
        }),
      { src: 'Esri World Imagery Metadata', ttl: 864e5, timeout: 40000, signal },
    );
    if (j.error) throw new Error(j.error.message || 'The source has a fault right now');
    const a = j.features?.[0]?.attributes;
    if (a)
      return {
        t: a.SRC_DATE2 ?? null,
        by: craft(a.SRC_DESC || '') || [a.NICE_DESC, a.SRC_DESC].filter(x => x?.trim()).join(', '),
        res: a.SAMP_RES,
        near: a.SRC_ACC,
        name: a.NICE_NAME?.trim() || a.SRC_DESC,
      };
  }
  return null;
}
const dots = m =>
  imperial()
    ? m < 1
      ? `${Math.round(m * 39.37)} in`
      : `${+(m * 3.28084).toFixed(1)} ft`
    : m < 1
      ? `${Math.round(m * 100)} cm`
      : `${+m.toFixed(1)} m`;
/** The same as a sentence. */
export const takenWords = m =>
  !m
    ? 'Esri does not say when this picture was taken.'
    : m.t == null
      ? `Put together from pictures of many days${m.name ? ` (${m.name})` : ''}, so it has no single date.`
      : `Taken ${day(new Date(m.t).toISOString().slice(0, 10))}${m.by ? ` by ${m.by}` : ''}` +
        `${m.res ? `, ${dots(m.res)} a dot` : ''}${m.near ? `, position good to ${m.near < 1 ? 'less than ' + height(1) : 'about ' + height(m.near)}` : ''}.`;

/* ---- older pictures, on the bar above the map ---- */
/**
 * X: the desk, with { map(), pin(), ready() }. Gives { el, moved, look, taken }. moved(): the pin was set or moved. taken(f): f is
 * called with the sentence about the picture on the map, now and whenever it changes, until another f takes its place.
 */
export function olderPictures(X) {
  const el = h('div', { class: 'way' }),
    row = h('div', { class: 'row' }),
    said = h('p', { class: 'fine', role: 'status' });
  let all = null, // every version
    list = null, // those that differ at the pin, the newest first
    now = 0, // the one on the map
    beside = 0, // the one it is compared with
    stop = null,
    level = 0,
    square = '',
    words = '',
    wanted = false, // they were asked for before the list was here
    heard = null;
  const facts = new Map(), // what is known about a version at this spot
    key = v => v.id + '/' + level,
    tell = t => {
      words = t;
      heard?.(t);
    },
    ASKING = 'Asking when it was taken…';
  /** Asks when a version was taken, once for each. */
  const ask = async (v, p, signal) => {
    const k = key(v);
    if (facts.has(k)) return facts.get(k);
    const m = await takenAt(v, p.lat, p.lon, level, { signal });
    if (!signal.aborted) facts.set(k, m);
    return m;
  };
  /** The pictures on the map: one, or two side by side with the older one on the left. */
  const shown = () =>
    !list?.length ? [all?.[0]] : X.map().two ? [list[Math.max(now, beside)], list[Math.min(now, beside)]] : [list[now]];
  /** Says when they were taken, above the map and in the list beside it. Both always speak of what the map shows. */
  async function about(signal) {
    const p = X.pin(),
      l = shown(),
      wrong = new Set(); // those the source gave no answer for
    if (!p || !l[0]) return;
    const sentence = v =>
        wrong.has(v) ? 'When it was taken could not be asked.' : facts.has(key(v)) ? takenWords(facts.get(key(v))) : ASKING,
      put = () => {
        if (signal.aborted || String(shown().map(v => v?.id)) !== String(l.map(v => v.id))) return;
        const text = l
          .map((v, i) => (l.length > 1 ? ['Left: ', 'Right: '][i] : '') + sentence(v))
          .join(' ')
          .replace(/(Left|Right): (Taken|Put|Asking|When)/g, (_, where, w) => `${where}: ${w.toLowerCase()}`);
        set(
          said,
          l.length < 2 && !now && 'Newest picture. ',
          text,
          wrong.size > 0 && [' ', btn('Try again', () => about(signal), 'sm')],
        );
        tell(
          l.length > 1
            ? `Two pictures side by side. ${text}`
            : now
              ? `${text} This is an older picture, chosen above the map.`
              : text,
        );
        options();
      };
    put();
    await Promise.all(
      l.map(v =>
        ask(v, p, signal)
          .catch(() => wrong.add(v))
          .then(put),
      ),
    );
  }
  const label = v => {
      const m = facts.get(key(v)),
        d = x => new Date(facts.get(key(x))?.t ?? 0).toISOString().slice(0, 10),
        i = list.indexOf(v),
        first = i ? '' : 'Newest, ';
      if (m?.t == null) return `${first}published ${day(v.d)}`;
      // the same photo is sometimes worked on again and published once more
      const again = list.some(x => x !== v && facts.get(key(x))?.t && d(x) === d(v));
      return `${first}taken ${day(d(v))}${again ? `, published ${day(v.d)}` : ''}`;
    },
    choice = (name, at, pick) =>
      h(
        'select',
        { 'aria-label': name, onchange: e => pick(+e.target.value) },
        list.map((v, i) => h('option', { value: i, selected: i === at }, label(v))),
      );
  /** Writes the dates into the lists as they come in, without closing a list that is open. */
  const options = () => {
    X.map()?.two?.names.forEach(([el, v]) => (el.textContent = label(v)));
    for (const s of row.querySelectorAll('select')) [...s.options].forEach((o, i) => list[i] && (o.textContent = label(list[i])));
  };
  function draw() {
    if (!X.pin()) return (set(row, h('span', { class: 'note' }, 'Older satellite pictures: set a pin first.')), set(said));
    if (!list) return set(row, btn('Older satellite pictures', open, 'sm'));
    if (list.length < 2)
      return set(
        row,
        h(
          'span',
          { class: 'note' },
          list.length ? 'There is only this one picture of the spot.' : 'There is no close picture of the spot.',
        ),
      );
    const two = X.map().two;
    set(
      row,
      btn('‹ Older', () => show(now + 1), 'sm', { disabled: now >= list.length - 1 }),
      choice('Satellite picture', now, show),
      btn('Newer ›', () => show(now - 1), 'sm', { disabled: now < 1 }),
      btn(two ? 'One picture' : 'Side by side', () => compare(!two), 'sm', { 'aria-pressed': !!two }),
      two && [h('span', { class: 'note' }, 'beside'), choice('Picture on the right', beside, i => ((beside = i), compare(true)))],
      h('span', { class: 'note' }, `${plural(list.length, 'different picture')} since 2014`),
    );
  }
  /** Looks up which versions differ here. */
  async function open() {
    const p = X.pin(),
      { signal } = stop,
      was = [list?.[now], list?.[beside]],
      note = h('span', 'Looking for older pictures of this spot…');
    set(row, h('p', { class: 'note' }, h('span', { class: 'spin' }), ' ', note));
    try {
      const l = await changesAt(all, p.lat, p.lon, {
        signal,
        seen: x => (note.textContent = `Looking for older pictures of this spot, ${plural(x.length, 'picture')} so far…`),
      });
      if (signal.aborted) return;
      list = l;
      // the pin moved while older pictures were shown: those that stood here at that time
      [now, beside] = was.map(v => {
        const i = v ? l.findIndex(x => x.d <= v.shown) : 0;
        return Math.max(0, i < 0 ? l.length - 1 : i);
      });
      if (l.length < 2 && X.map().two) {
        X.map().two.end();
        X.map().two = null;
      }
      put();
      draw();
      about(signal);
      // the dates of all of them, so that the list can say them
      await Promise.all(l.map(v => ask(v, p, signal).then(options, () => 0)));
    } catch {
      if (signal.aborted) return;
      set(
        row,
        h('span', { class: 'note' }, 'Older satellite pictures are not available right now.'),
        btn('Try again', open, 'sm'),
      );
      about(signal); // what is on the map has a date all the same
    }
  }
  function show(i) {
    now = Math.max(0, Math.min(list.length - 1, i));
    put();
    draw();
    about(stop.signal);
  }
  const source = v => ({ type: 'raster', tiles: [v.tiles], tileSize: 256, maxzoom: 19, attribution: 'Esri Wayback' });
  /** Puts the chosen picture on the map. */
  async function put() {
    await X.ready();
    const map = X.map();
    if (map.blank) return;
    if (map.two) return compare(true);
    if (map.getLayer('way')) {
      map.removeLayer('way');
      map.removeSource('way');
    }
    if (!now || !list?.[now]) return;
    map.addSource('way', source(list[now]));
    map.addLayer({ id: 'way', type: 'raster', source: 'way' }, 'slot-area');
  }
  /** A second map lies over the first and is cut off at a line that can be pushed. */
  async function compare(on) {
    await X.ready();
    const map = X.map(),
      box = map.getContainer?.();
    if (!box) return;
    map.two?.end();
    map.two = null;
    if (!on) {
      await put();
      draw();
      return about(stop.signal);
    }
    if (now === beside) now = beside ? 0 : 1;
    // the older one belongs on the left
    const [left, right] = [list[Math.max(now, beside)], list[Math.min(now, beside)]];
    if (map.getLayer('way')) {
      map.removeLayer('way');
      map.removeSource('way');
    }
    if (right !== list[0]) {
      map.addSource('way', source(right));
      map.addLayer({ id: 'way', type: 'raster', source: 'way' }, 'slot-area');
    }
    const pane = h('div', { class: 'swipe' }),
      line = h('div', { class: 'swipeline' }),
      push = h('input', {
        type: 'range',
        min: 0,
        max: 100,
        step: 0.5,
        value: 50,
        class: 'swiper',
        'aria-label': 'Move the line between the two pictures',
      }),
      names = [left, right].map(v => [h('span', { class: 'tag' }, label(v)), v]),
      cut = () => {
        pane.style.clipPath = `inset(0 ${100 - push.value}% 0 0)`;
        line.style.left = push.value + '%';
      };
    push.oninput = cut;
    const all2 = h('div', { class: 'twopics' }, line, h('div', { class: 'row twonames' }, names[0][0], names[1][0]), push);
    // the picture lies under the pin, the line and its handle over everything
    map.getCanvas().after(pane);
    box.append(all2);
    cut();
    const view = () => ({ center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }),
      over = new maplibregl.Map({
        container: pane,
        style: { version: 8, sources: { way: source(left) }, layers: [{ id: 'way', type: 'raster', source: 'way' }] },
        interactive: false,
        attributionControl: false,
        ...view(),
      }),
      follow = () => over.jumpTo(view()),
      size = () => over.resize();
    map.on('move', follow);
    map.on('resize', size);
    map.two = {
      names,
      end: () => {
        map.off('move', follow);
        map.off('resize', size);
        over.remove();
        pane.remove();
        all2.remove();
      },
    };
    draw();
    about(stop.signal);
  }
  /** The pin was set or moved. */
  async function moved() {
    const p = X.pin();
    if (!p) return draw();
    const here = tile(p.lat, p.lon, CLOSE).join(),
      far = here !== square;
    if (!far && all) return;
    square = here;
    stop?.abort();
    stop = new AbortController();
    const { signal } = stop;
    facts.clear();
    level = X.map().getZoom();
    set(said);
    tell(ASKING); // the sentence about the earlier place would be wrong here
    if (!all) {
      // the same button and line as with an answer, or the map would move below the finger when it comes
      set(row, btn('Older satellite pictures', look, 'sm'));
      set(said, 'Loading the list of satellite pictures…');
      try {
        all = await versions();
      } catch {
        if (signal.aborted) return;
        square = '';
        tell('No answer from the source.');
        set(
          row,
          btn('Older satellite pictures', () => ((wanted = true), moved()), 'sm'),
        );
        return set(said, 'Older satellite pictures are not available right now. Press the button to try again.');
      }
      if (signal.aborted) return;
    }
    if (list || wanted) return look();
    draw();
    about(signal);
  }
  /** Looks for older pictures at once, as if the button had been pressed. */
  const look = () => {
    wanted = !all || !X.pin();
    if (!wanted) open();
  };
  /** From another height another picture is shown, so its date is asked again. */
  function zoomed() {
    const z = X.map().getZoom(),
      step = v => Math.max(10, Math.min(19, Math.round(v) + 1));
    if (!X.pin() || !all || step(z) === step(level)) return;
    level = z;
    about(stop.signal);
  }
  set(el, row, said);
  draw();
  return { el, moved, zoomed, look, taken: f => ((heard = f), words && f(words)) };
}

/* ---- photos and radar pictures of the Sentinel satellites ---- */
const utcTime = x => `${new Date(x.at).toISOString().slice(0, 16).replace('T', ', ')} UTC`,
  SEEN = { photo: 'Photo', radar: 'Radar' },
  GROUND = {
    clear: 'clear here',
    cloud: 'cloud here',
    thin: 'thin cloud here',
    shadow: 'cloud shadow here',
    nothing: 'nothing here',
  },
  FIRST = { photo: '2015-07-01', radar: '2014-10-10' }, // before these days there is nothing
  shortDay = (at, year) =>
    new Date(at).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      ...(year && { year: 'numeric' }),
      timeZone: 'UTC',
    });
/** Gives { bar, tab, off }. bar: a line for above the map. tab(box, lat, lon, signal) fills the panel. off(lat, lon): takes a picture away that does not show this spot. */
export function newPictures(X) {
  const bar = h('div', { class: 'row picbar', role: 'status' });
  let pic = null, // the picture on the map
    rolls = {}, // and the lists it came from, by kind, the newest first
    around = ''; // the day looked for, or empty for the newest
  async function show(x) {
    const first = !pic,
      step = d => rolls[x.kind]?.[rolls[x.kind].findIndex(y => y.id === x.id) + d],
      go = (name, y) => btn(name, () => show(y), 'sm', { disabled: !y });
    pic = x;
    for (const b of X.side.querySelectorAll('[data-pic]')) b.setAttribute('aria-pressed', b.dataset.pic === x?.id);
    set(
      bar,
      x && [
        h('span', { class: 'note' }, `${SEEN[x.kind]}, ${utcTime(x)}${x.ground ? `, ${GROUND[x.ground]}` : ''}`),
        go('Older', step(1)),
        go('Newer', step(-1)),
        btn('Hide', () => show(null), 'sm', { 'aria-label': 'Hide picture' }),
      ],
    );
    if (x && first && compact()) bar.scrollIntoView({ block: 'center' }); // on a phone the list is below the map
    await X.ready();
    const map = X.map(),
      pin = X.pin();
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
  function tab(sideB, lat, lon, signal) {
    const lists = h('div'),
      date = h('input', {
        type: 'date',
        value: around,
        min: FIRST.radar,
        max: new Date().toISOString().slice(0, 10),
        'aria-label': 'Around this day',
      }),
      newest = btn(
        'Newest',
        () => {
          date.value = around = '';
          fill();
        },
        'sm',
        { hidden: !around },
      );
    /** Asks for each photo whether this spot is under a cloud, marks its button, and offers the best one. */
    async function look(list, el, best, close) {
      if (!list.length) return;
      set(best, spinner('Looking where this spot is clear…'));
      await Promise.all(
        list.map(async x => {
          x.ground = await groundAt(x, lat, lon, { signal }).catch(() => null);
          const b = !signal.aborted && x.ground && el.querySelector(`[data-pic="${CSS.escape(x.id)}"]`);
          if (!b) return;
          b.querySelector('.ground').textContent = ' ' + GROUND[x.ground];
          b.toggleAttribute('data-dull', x.ground !== 'clear');
          b.title = `${utcTime(x)}, ${Math.round(x.cloud)}% of the whole picture under cloud`;
        }),
      );
      if (signal.aborted) return;
      const clear = (close || list).filter(x => x.ground === 'clear' && list.includes(x))[0];
      set(
        best,
        clear
          ? btn(
              `Show the ${close ? 'closest' : 'newest'} clear one, ${shortDay(clear.at, !!around)}`,
              () => pic?.id !== clear.id && show(clear),
              'sm hot',
            )
          : h(
              'span',
              { class: 'note' },
              list.some(x => x.ground)
                ? 'This spot is under cloud in all of them. Radar sees through it.'
                : 'Whether this spot is clear could not be asked.',
            ),
      );
    }
    const box = kind => {
      const el = h('div', { class: 'row skypics' }),
        load = async () => {
          if (around && around < FIRST[kind])
            return set(el, h('span', { class: 'note' }, `The first ones are from ${day(FIRST[kind])}.`));
          set(el, spinner(around ? `Asking for pictures around ${day(around)}…` : 'Asking for the newest pictures…'));
          let l;
          try {
            l = await picturesOf(
              kind,
              lat,
              lon,
              around ? { signal, around: Date.parse(around), days: 30, most: 100 } : { signal },
            );
          } catch (e) {
            if (!signal.aborted)
              set(el, h('span', { class: 'err' }, `No pictures: ${e.message}. `), btn('Try again', load, 'sm'));
            return;
          }
          // neighbouring pictures of the same flight overlap, so one of each flight is enough
          const seen = new Set(),
            noon = Date.parse(around) + 432e5;
          let one = l.filter(x => {
            const t = Math.round(x.at / 6e5);
            return !seen.has(t) && seen.add(t);
          });
          const close = around && [...one].sort((a, b) => Math.abs(a.at - noon) - Math.abs(b.at - noon));
          // around a day: those nearest to it, still in the order in which they were taken
          if (around) one = one.filter(x => close.indexOf(x) < 16);
          rolls[kind] = one.slice(0, 16);
          const best = h('div', { class: 'row', style: { width: '100%' }, role: 'status' });
          set(
            el,
            kind === 'photo' && one.length > 0 && best,
            one.length
              ? rolls[kind].map(x =>
                  btn(
                    [
                      shortDay(x.at, !!around),
                      // whether this spot is covered comes a moment later and then takes the place of the share
                      x.cloud != null && h('small', { class: 'ground' }, ` ${Math.round(x.cloud)}% cloud`),
                      x === close?.[0] && h('small', ' closest'),
                    ],
                    () => show(pic?.id === x.id ? null : x),
                    'sm',
                    { 'data-pic': x.id, 'data-dull': x.cloud > 60, 'aria-pressed': pic?.id === x.id, title: utcTime(x) },
                  ),
                )
              : h(
                  'span',
                  { class: 'note' },
                  around ? `None of this spot within 30 days of ${day(around)}.` : 'None of this spot in the last 60 days.',
                ),
          );
          if (kind === 'photo') look(rolls.photo, el, best, close);
        };
      load();
      return el;
    };
    const fill = () => {
      newest.hidden = !around;
      set(
        lists,
        h('h3', 'Photos'),
        box('photo'),
        h(
          'p',
          { class: 'fine' },
          `“Clear here” and “cloud here” are about the pinned spot, as the makers of the photos found it, for a dot ${height(20)} wide. A share of clouds is that of the whole picture, about ${dist(110)} wide.`,
        ),
        h('h3', 'Radar'),
        box('radar'),
        h(
          'p',
          { class: 'fine' },
          'Radar also sees at night and through clouds. Water is dark; ships, bridges and buildings shine. ' +
            `One dot is ${height(10)} wide in both kinds, so ships, large buildings and new building sites show, but no cars or people.`,
        ),
      );
    };
    set(
      sideB,
      h(
        'form',
        {
          class: 'row skyday',
          onsubmit: e => {
            e.preventDefault();
            around = date.value;
            fill();
          },
        },
        h('label', { class: 'f' }, 'Around this day (any since 2015)', date),
        btn('Show', null, 'sm hot', { type: 'submit' }),
        newest,
      ),
      lists,
    );
    fill();
  }
  return {
    bar,
    tab,
    off: (lat, lon) => pic && !(lon >= pic.box[0] && lat >= pic.box[1] && lon <= pic.box[2] && lat <= pic.box[3]) && show(null),
    /** Looks around another day from now on, for a photo that was opened here. */
    day: d => (around = d || ''),
  };
}
