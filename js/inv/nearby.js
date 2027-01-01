// What OpenStreetMap knows about the ground in Geoint: one kind of thing round the pin, and the spots in an area where several stand
// close together, which is how the place of a photo is found.
import { h, set, btn, link, plural, spinner, table } from '../core/dom.js';
import { km, compass } from '../core/geo.js';
import { way } from '../core/earth.js';
import * as U from '../core/units.js';
import { overpass, osmLink } from '../map/layers.js';
import { draft } from './drafts.js';
import { dist } from './geotools.js';

/* group: [what OpenStreetMap calls it, many, one]. "a|b" is one of these, "&" both of these. */
const THINGS = {
  'Watching and signals': [
    ['man_made=surveillance', 'Security cameras', 'Security camera'],
    ['man_made=communications_tower|mast', 'Radio masts', 'Radio mast'],
    ['tower:type=observation', 'Lookout towers', 'Lookout tower'],
    ['man_made=lighthouse', 'Lighthouses', 'Lighthouse'],
    ['military', 'Military sites', 'Military site'],
  ],
  'Ways and traffic': [
    ['railway=station|halt', 'Railway stations', 'Railway station'],
    ['railway=rail', 'Railway lines', 'Railway line'],
    ['railway=level_crossing', 'Level crossings', 'Level crossing'],
    ['railway=tram|tram_stop', 'Trams', 'Tram'],
    ['highway=motorway', 'Motorways', 'Motorway'],
    ['junction=roundabout', 'Roundabouts', 'Roundabout'],
    ['bridge:structure', 'Bridges', 'Bridge'],
    ['man_made=bridge', 'Large bridges', 'Large bridge'],
    ['amenity=bus_station', 'Bus stations', 'Bus station'],
    ['amenity=fuel', 'Petrol stations', 'Petrol station'],
    ['aeroway=aerodrome', 'Airfields', 'Airfield'],
    ['aeroway=helipad', 'Helicopter pads', 'Helicopter pad'],
    ['amenity=ferry_terminal', 'Ferry landings', 'Ferry landing'],
  ],
  'Tall and technical': [
    ['man_made=water_tower', 'Water towers', 'Water tower'],
    ['man_made=chimney', 'Chimneys', 'Chimney'],
    ['man_made=silo|storage_tank', 'Silos and tanks', 'Silo or tank'],
    ['man_made=crane', 'Cranes', 'Crane'],
    ['generator:source=wind', 'Wind turbines', 'Wind turbine'],
    ['power=plant', 'Power stations', 'Power station'],
    ['power=substation', 'Substations', 'Substation'],
    ['power=tower', 'Power pylons', 'Power pylon'],
    ['man_made=windmill', 'Windmills', 'Windmill'],
  ],
  Buildings: [
    ['amenity=place_of_worship', 'Places of worship', 'Place of worship'],
    ['amenity=place_of_worship&religion=christian', 'Churches', 'Church'],
    ['amenity=place_of_worship&religion=muslim', 'Mosques', 'Mosque'],
    ['historic=castle', 'Castles', 'Castle'],
    ['amenity=school', 'Schools', 'School'],
    ['amenity=hospital', 'Hospitals', 'Hospital'],
    ['tourism=hotel', 'Hotels', 'Hotel'],
    ['shop=supermarket', 'Supermarkets', 'Supermarket'],
    ['leisure=stadium', 'Stadiums', 'Stadium'],
  ],
  'Water and open ground': [
    ['waterway=river|canal', 'Rivers and canals', 'River or canal'],
    ['natural=beach', 'Beaches', 'Beach'],
    ['man_made=pier', 'Piers', 'Pier'],
    ['leisure=pitch&sport=soccer', 'Football pitches', 'Football pitch'],
    ['leisure=swimming_pool', 'Swimming pools', 'Swimming pool'],
    ['landuse=cemetery', 'Cemeteries', 'Cemetery'],
    ['landuse=quarry', 'Quarries', 'Quarry'],
    ['tourism=viewpoint', 'Viewpoints', 'Viewpoint'],
    ['historic=monument|memorial', 'Monuments', 'Monument'],
    ['amenity=fountain', 'Fountains', 'Fountain'],
  ],
};
const ALL = Object.values(THINGS).flat(),
  MOST = 500, // results asked for at once
  DARK = '#0b0910',
  POINT = { 'circle-stroke-color': DARK, 'circle-stroke-width': 2 },
  quote = s => s.replace(/[\\"]/g, '\\$&');
/** A thing as the question for OpenStreetMap: ["man_made"="water_tower"]. */
const ask = what =>
  what
    .split('&')
    .map(x => {
      const [k, v] = [x.split('=')[0], x.split('=').slice(1).join('=')];
      if (k === 'name~') return `["name"~"${quote(v.replace(/[.*+?^${}()|[\]]/g, '\\$&'))}",i]`;
      return !v ? `["${quote(k)}"]` : v.includes('|') ? `["${quote(k)}"~"^(${quote(v)})$"]` : `["${quote(k)}"="${quote(v)}"]`;
    })
    .join('');
const is = (tags, what) =>
  what.split('&').every(x => {
    const [k, v] = [x.split('=')[0], x.split('=').slice(1).join('=')];
    if (k === 'name~') return tags?.name?.toLowerCase().includes(v.toLowerCase());
    return tags?.[k] !== undefined && (!v || v.split('|').includes(tags[k]));
  });
const options = () =>
  Object.entries(THINGS).map(([group, l]) =>
    h(
      'optgroup',
      { label: group },
      l.map(([k, n]) => h('option', { value: k }, n)),
    ),
  );
const where = x => ({ x, la: x.lat ?? x.center?.lat, lo: x.lon ?? x.center?.lon });
/** Dots on the map for a list of { la, lo, name, colour }. They are called back when one is pressed. */
function dots(X, id, colour) {
  let list = [];
  const draw = async on => {
    const shapes = (on ? list : []).map((p, i) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lo, p.la] },
      properties: { i, name: p.named || '', c: p.colour || colour },
    }));
    await X.src(id, shapes, [
      { id, type: 'circle', paint: { ...POINT, 'circle-radius': 7, 'circle-color': ['coalesce', ['get', 'c'], colour] } },
    ]);
    if (!X.map().blank && X.map().getSource(id) && !X.map().getLayer(id + 'n')) X.names(id, id + 'n', '#e8dcff');
  };
  return {
    set: l => ((list = l), draw(true)),
    show: () => list.length && draw(true),
    hide: () => X.map().getSource(id) && draw(false),
    /** The dot at a pressed point of the map. */
    at(pt) {
      if (!X.map().getLayer(id)) return null;
      const f = X.map().queryRenderedFeatures(
        [
          [pt.x - 12, pt.y - 12],
          [pt.x + 12, pt.y + 12],
        ],
        { layers: [id] },
      )[0];
      return f ? list[f.properties.i] : null;
    },
  };
}
const empty = () => h('p', { class: 'fine' }, 'OpenStreetMap is made by volunteers. What nobody has entered is missing here.');

/** One kind of thing round the pin. The choice, the list and the dots stay when the pin moves: they belong to the place that was searched. */
export function nearTool(X) {
  const sl = h('select', { 'aria-label': 'What to find', style: { flex: '1 1 100%' } }, options()),
    r = h(
      'select',
      { 'aria-label': 'How far', class: 'far' },
      [0.5, 1, 3, 10, 25].map(x => h('option', { value: x, selected: x === 3 }, U.dist(x))),
    ),
    o = h('div', { role: 'status' }),
    moved = h('div', { role: 'status' }),
    found = dots(X, 'found', '#57e0a5');
  draft('geoint|near', { sl, r });
  let turn = 0,
    from = null, // where the search was made
    stop = null;
  const card = p => [
    h('b', p.n),
    p.n !== p.kind && h('div', { class: 'fine' }, p.kind),
    h('div', `${dist(p.d)} ${compass(p.b)} of the pin that was searched`),
    h(
      'div',
      { class: 'row', style: { marginTop: '6px' } },
      btn('Put the pin here', () => X.place(p.la, p.lo), 'sm'),
      link('OSM', osmLink(p.x)),
    ),
  ];
  const show = p => {
    X.go([p.lo, p.la], Math.max(17, X.zoom()), card(p));
  };
  /** The circle that was searched, and a view that holds what was found. */
  function frame(list, near) {
    const box = [
      [from.lon, from.lat],
      [from.lon, from.lat],
    ];
    for (const p of list) {
      box[0] = [Math.min(box[0][0], p.lo), Math.min(box[0][1], p.la)];
      box[1] = [Math.max(box[1][0], p.lo), Math.max(box[1][1], p.la)];
    }
    X.ring(from.lat, from.lon, near);
    if (list.length) X.fit(box, 17);
  }
  const go = async e => {
    e?.preventDefault();
    const me = ++turn,
      { lat, lon } = X.pin(),
      far = +r.value,
      [key, , one] = ALL[sl.selectedIndex];
    stop?.abort();
    stop = new AbortController();
    const { signal } = stop,
      gone = () => me !== turn;
    set(moved);
    set(o, spinner('Asking OpenStreetMap…'));
    let l,
      near = far;
    try {
      // the answer comes in no useful order, so a full page may lack the closest: ask again for a smaller circle
      for (; ; near /= 3) {
        l = await overpass(
          `[out:json][timeout:25];nwr${ask(key)}(around:${Math.round(near * 1e3)},${lat},${lon});out center tags ${MOST};`,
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
    from = { lat, lon };
    const list = l
      .map(where)
      .filter(p => p.la != null)
      .map(p => {
        const named = p.x.tags?.['name:en'] || p.x.tags?.name,
          to = way([lat, lon], [p.la, p.lo]);
        return { ...p, named, n: named || one, kind: one, d: to.km, b: to.az };
      })
      .sort((a, b) => a.d - b.d);
    found.set(list);
    if (X.tab() !== 'find') hide();
    else frame(list, near);
    set(
      o,
      h('p', { class: 'note' }, `${plural(list.length, 'result')} within ${U.dist(near, near === far ? undefined : 1)}.`),
      near < far && h('p', { class: 'note' }, `There are too many within ${U.dist(far)}, so only the closest are shown.`),
      (l.partial || l.length >= MOST) &&
        h('p', { class: 'err' }, 'The answer is not complete. Some results, also close ones, may be missing.'),
      !list.length && empty(),
      list.length > 0 &&
        table(
          [
            { t: 'Name', f: p => p.n },
            { t: 'Away', n: 1, f: p => dist(p.d) },
            { t: 'Direction', f: p => compass(p.b) },
            { t: '', f: p => link('OSM', osmLink(p.x)) },
          ],
          list,
          { onpick: show, label: 'Results nearby' },
        ),
      l.server && h('p', { class: 'fine' }, `Answered by ${l.server}.`),
    );
    stale();
  };
  /** Says that the list is about another place than the pin. */
  function stale() {
    const pin = X.pin(),
      d = from && pin ? way([from.lat, from.lon], [pin.lat, pin.lon]).km : 0;
    set(
      moved,
      d > 0.002 &&
        h(
          'p',
          { class: 'note' },
          `These are around the earlier pin, ${dist(d)} from here. `,
          btn('Search around the new pin', () => go(), 'sm'),
        ),
    );
  }
  const form = h(
    'form',
    { class: 'row', style: { marginTop: '8px' }, onsubmit: go },
    sl,
    h('label', { class: 'row nowrap', style: { flex: 1 } }, 'within', r),
    btn('Find', null, 'hot', { type: 'submit' }),
  );
  function hide() {
    found.hide();
    X.ring();
  }
  return {
    tab(sideB) {
      if (!form.isConnected) set(sideB, form, moved, o);
      stale();
      found.show();
    },
    hide,
    /** A press on one of the dots names it. */
    hit(pt) {
      const p = X.tab() === 'find' && found.at(pt);
      if (p) X.tell([p.lo, p.la], card(p));
      return !!p;
    },
  };
}

const LARGEST = 62000; // km²: a square of some 250 km. More than that takes the free servers too long.
/** The spots in the part of the map that is in sight where two or three things stand close together. */
export function spotTool(X) {
  const pick = (label, value, none) => {
      const free = h('input', {
          placeholder: 'shop=bakery, or a name',
          'aria-label': label + ', in your own words',
          autocapitalize: 'off',
          hidden: true,
        }),
        sl = h(
          'select',
          { 'aria-label': label },
          none && h('option', { value: '' }, 'Nothing more'),
          options(),
          h('option', { value: '?' }, 'Something else…'),
        );
      sl.value = value;
      draft('geoint|spots|' + label, { sl, free });
      free.hidden = sl.value !== '?';
      sl.onchange = () => {
        free.hidden = sl.value !== '?';
        if (!free.hidden) free.focus();
      };
      return {
        el: h('div', { class: 'col' }, h('label', { class: 'f' }, label, sl), free),
        /** { what, one } or null when nothing is chosen, or a sentence about what is wrong. */
        read() {
          if (!sl.value) return null;
          if (sl.value !== '?') return { what: sl.value, one: ALL.find(x => x[0] === sl.value)[2] };
          const t = free.value.trim();
          if (!t) return `Write what the ${label.toLowerCase()} is, or choose one from the list.`;
          if (/^[a-z_:]+\s*=\s*[^=&]+$/.test(t)) return { what: t.replace(/\s*=\s*/, '='), one: t };
          return t.length < 3 ? 'A name needs at least 3 letters.' : { what: 'name~=' + t.replace(/&/g, ' '), one: `“${t}”` };
        },
      };
    },
    things = [
      pick('First thing', 'man_made=water_tower'),
      pick('Second thing', 'railway=station|halt'),
      pick('Third thing', '', true),
    ],
    r = h(
      'select',
      { 'aria-label': 'How close together' },
      [0.05, 0.1, 0.2, 0.3, 0.5, 1, 2].map(x => h('option', { value: x, selected: x === 0.3 }, U.dist(x))),
    ),
    o = h('div', { role: 'status' }),
    found = dots(X, 'spots', '#b98cff');
  draft('geoint|spots|far', { r });
  let turn = 0,
    stop = null,
    list = [],
    now = -1;
  const count = h('b'),
    step = by => show((now + by + list.length) % list.length),
    steps = h(
      'div',
      { class: 'row' },
      btn('‹ Before', () => step(-1), 'sm'),
      count,
      btn('Next ›', () => step(1), 'sm hot'),
    ),
    said = p => p.with.map(w => `${w.n}${w.d <= +r.value * 1.05 ? ` ${dist(w.d)} ${compass(w.b)}` : ' close by'}`).join(', '),
    card = p => [
      h('b', p.n),
      p.n !== p.kind && h('div', { class: 'fine' }, p.kind),
      h('div', said(p)),
      h(
        'div',
        { class: 'row', style: { marginTop: '6px' } },
        btn('Put the pin here', () => X.place(p.la, p.lo), 'sm'),
        link('OSM', osmLink(p.x)),
      ),
    ];
  /** Goes to one of them on the satellite photo. */
  function show(i) {
    now = i;
    const p = list[i];
    count.textContent = `${i + 1} of ${list.length}`;
    X.go([p.lo, p.la], p.with.some(w => w.d > 0.25) ? 16 : 17, card(p));
    o.querySelectorAll('tr.pick').forEach((t, k) => t.classList.toggle('on', k === i));
  }
  const go = async e => {
    e?.preventDefault();
    const me = ++turn,
      wanted = things.map(t => t.read()),
      no = (...x) => set(o, h('p', { class: 'err' }, x)),
      wrong = wanted.find(x => typeof x === 'string');
    stop?.abort();
    if (wrong) return no(wrong);
    if (X.map().blank) return no('This needs the map, which this browser cannot draw.');
    const [a, ...others] = wanted.filter(Boolean),
      b = X.map().getBounds(),
      tall = (b.getNorth() - b.getSouth()) * 111.2,
      wide = (b.getEast() - b.getWest()) * 111.2 * Math.cos((((b.getNorth() + b.getSouth()) / 2) * Math.PI) / 180);
    if (new Set([a, ...others].map(x => x.what)).size < others.length + 1) return no('Choose different things.');
    if (tall * wide > LARGEST)
      return no(
        `The map shows ${U.area(tall * wide)}, which is too much for one question. Move closer, until it shows less than ${U.area(LARGEST)}: a region, not a country.`,
      );
    stop = new AbortController();
    const close = Math.round(+r.value * 1e3),
      near = others.map((_, i) => `(around.o${i}:${close})`).join(''),
      q =
        `[out:json][timeout:25][bbox:${[b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(x => x.toFixed(5))}];` +
        // the others are looked for only round the first, which is less work than all of them in the area
        `nwr${ask(a.what)}->.z;` +
        others.map((x, i) => `nwr${ask(x.what)}(around.z:${close})->.o${i};`).join('') +
        `nwr.z${near}->.a;.a out center tags ${MOST};` +
        others.map((_, i) => `nwr.o${i}(around.a:${close});out center tags ${MOST};`).join('');
    set(o, spinner('Asking OpenStreetMap…'));
    let l;
    try {
      l = await overpass(q, { signal: stop.signal });
    } catch {
      if (me === turn)
        set(
          o,
          h('p', { class: 'err' }, 'OpenStreetMap did not answer, so nothing was checked. A smaller area is easier for it. '),
          btn('Try again', () => go(), 'sm'),
        );
      return;
    }
    if (me !== turn) return;
    const all = [...new Map(l.map(x => [x.type + x.id, where(x)])).values()].filter(p => p.la != null),
      called = (p, one) => p.x.tags?.['name:en'] || p.x.tags?.name || one;
    list = all
      .filter(p => is(p.x.tags, a.what))
      .map(p => ({
        ...p,
        named: p.x.tags?.['name:en'] || p.x.tags?.name,
        n: called(p, a.one),
        kind: a.one,
        // the closest of each other thing. A long one, such as a railway line, is measured to its middle, so it can seem far away.
        with: others.map(w => {
          const c = all
              .filter(x => x.x !== p.x && is(x.x.tags, w.what))
              .map(x => ({ ...x, d: km(p.la, p.lo, x.la, x.lo) }))
              .sort((x, y) => x.d - y.d)[0],
            to = c && way([p.la, p.lo], [c.la, c.lo]);
          return c ? { ...c, n: w.one, d: to.km, b: to.az } : { n: w.one, d: Infinity };
        }),
      }))
      .sort((x, y) => Math.max(...x.with.map(w => w.d)) - Math.max(...y.with.map(w => w.d)));
    now = -1;
    const partners = list.flatMap(p => p.with).filter(w => w.x && w.d <= +r.value * 1.05);
    found.set([
      ...[...new Map(partners.map(w => [w.x.type + w.x.id, { ...w, colour: '#57e0a5', named: '', n: called(w, w.n) }])).values()],
      ...list,
    ]);
    if (X.tab() !== 'spots') found.hide();
    const what = [a, ...others].map(x => x.one.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()));
    set(
      o,
      h(
        'p',
        { class: 'note' },
        list.length
          ? `${plural(list.length, 'spot')} on this part of the map: ${what[0]}, with ${what.slice(1).join(' and ')} within ${U.dist(+r.value)}.`
          : 'No such spot on this part of the map. Move the map, or let the things stand further apart.',
      ),
      (l.partial || list.length >= MOST) &&
        h('p', { class: 'err' }, 'The answer is not complete. A smaller area gives all of them.'),
      !list.length && empty(),
      list.length > 1 && steps,
      list.length > 0 &&
        table(
          [
            { t: 'Spot', f: p => [p.n, h('div', { class: 'fine' }, said(p))] },
            { t: '', f: p => link('OSM', osmLink(p.x)) },
          ],
          list,
          { onpick: p => show(list.indexOf(p)), label: 'Spots that fit' },
        ),
      l.server && h('p', { class: 'fine' }, `Answered by ${l.server}.`),
    );
    if (list.length) show(0);
  };
  const form = h(
    'form',
    { class: 'col', style: { marginTop: '8px' }, novalidate: true, onsubmit: go },
    h(
      'p',
      { class: 'note' },
      'Where was a photo taken? Choose what can be seen in it. Every spot on this part of the map where these things stand close together is found.',
    ),
    things.map(t => t.el),
    h('label', { class: 'f' }, 'Within', r),
    btn('Find the spots', null, 'hot', { type: 'submit' }),
  );
  return {
    tab(sideB) {
      if (!form.isConnected) set(sideB, form, o);
      found.show();
    },
    hide: () => found.hide(),
    hit(pt) {
      const p = X.tab() === 'spots' && found.at(pt);
      if (!p) return false;
      if (p.with) show(list.indexOf(p));
      else
        X.tell(
          [p.lo, p.la],
          h('b', p.n),
          h(
            'div',
            { class: 'row', style: { marginTop: '6px' } },
            btn('Put the pin here', () => X.place(p.la, p.lo), 'sm'),
            link('OSM', osmLink(p.x)),
          ),
        );
      return true;
    },
  };
}
