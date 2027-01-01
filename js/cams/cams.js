// The screen "Cameras": type a place and watch the public cameras around it, live video first.
import { h, set, btn, panel, num, plural, fold, toast, compact } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { km, localPlaces } from '../core/geo.js';
import { goHere, here, onHere } from '../core/here.js';
import { keepBtn } from '../core/keep.js';
import { placeBox } from '../core/placebox.js';
import { dist } from '../core/units.js';
import { sources } from '../map/wall.js';
import { bigView, kept } from './big.js';
import { near } from './camera.js';
import { LONG, allCameras, away, idle, mine, mix, named, star, wallOf } from './wall.js';

const KINDS = [
    ['live', 'Live video', c => c.live],
    ['video', 'Live video and short clips', c => c.video],
    ['views', 'Parks, volcanoes and sea', c => c.view],
    ['all', 'All, with pictures too', () => true],
  ],
  NEAR = 60, // km: from further away than this, it is said that nothing closer was found
  REST = 10 * 60e3; // videos that started by themselves stop when nothing was touched for this long

export async function cameras() {
  const all = await allCameras(),
    out = h('p', { class: 'note', role: 'status' }),
    offer = h('div', { class: 'row' }),
    title = h('h2', { class: 'camhead' }),
    kind = h(
      'select',
      { 'aria-label': 'Which cameras', onchange: () => (put('cams.kind', kind.value), (far = false), draw()) },
      KINDS.map(([v, t]) => h('option', { value: v, selected: v === pref('cams.kind', 'live') }, t)),
    ),
    fitting = () => KINDS.find(k => k[0] === kind.value)[2],
    // On a phone, which may be paying for its data, and where the reader saves data or asked for less movement, nothing starts by
    // itself unless switched on here
    calm =
      compact() ||
      matchMedia('(pointer: coarse)').matches ||
      navigator.connection?.saveData ||
      matchMedia('(prefers-reduced-motion: reduce)').matches,
    most = () => (compact() ? 2 : 6);
  let auto = pref('cams.auto', !calm),
    at = null, // { name, lat, lon }, { area }, { text } or { mine }
    far = false, // the reader wants the nearest live video, however far away it is
    resting = false; // nothing was touched for a long time, so the videos stopped

  /* The states, cities and countries that have cameras, and the larger lands these belong to */
  const areas = new Map(),
    lands = new Map();
  for (const c of all.cams)
    for (const [m, name, land] of [
      [areas, c.area, c.land],
      [lands, c.land],
    ]) {
      if (!name) continue;
      const a = m.get(name) || { name, land, live: 0, video: 0, views: 0, all: 0 };
      a.all++;
      if (c.live) a.live++;
      if (c.video) a.video++;
      if (c.view) a.views++;
      m.set(name, a);
    }
  const known = name => areas.has(name) || lands.has(name),
    within = name => (areas.has(name) ? c => c.area === name : c => c.land === name),
    byCount = l => l.filter(a => a[kind.value]).sort((a, b) => b[kind.value] - a[kind.value] || (a.name < b.name ? -1 : 1)),
    has = a =>
      a.live
        ? plural(a.live, 'camera') + ' with live video'
        : a.video
          ? plural(a.video, 'camera') + ' with short clips'
          : plural(a.all, 'camera') + ' with pictures';

  /* What the search knows besides places: areas, parks and volcanoes, roads, and the names of single cameras */
  const parks = new Map();
  for (const c of all.cams) if (c.view && c.r[7]) parks.set(c.r[7], (parks.get(c.r[7]) || 0) + 1);
  function more(q) {
    const f = fold(q),
      starts = name => fold(name).startsWith(f) || fold(name).includes(' ' + f),
      whole = [...areas.values(), ...[...lands.values()].filter(l => !areas.has(l.name))]
        .filter(a => fold(a.name).startsWith(f))
        .sort((a, b) => b.live - a.live || b.all - a.all)
        .slice(0, 4)
        .map(a => ({ name: a.name, sub: 'All of it: ' + has(a), sure: fold(a.name) === f, pick: () => show({ area: a.name }) }));
    if (q.length < 3) return whole;
    const park = [...parks]
        .filter(([name]) => starts(name))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, n]) => ({ name, sub: plural(n, 'camera'), pick: () => show({ text: name }) })),
      hits = all.cams.filter(named(q)),
      road = /^[a-z]{1,3}[ -]?\d{1,4}[a-z]?$/i.test(q),
      group = { name: `“${q}”`, sub: `${plural(hits.length, 'camera')} with this in the name`, pick: () => show({ text: q }) };
    return [
      ...whole,
      ...park,
      ...(hits.length ? [{ ...group, sure: road, last: !road }] : []),
      ...(hits.length > 1 && hits.length < 7
        ? hits.map(c => ({ name: c.r[0], sub: 'One camera', last: true, pick: () => show({ text: c.r[0] }) }))
        : []),
    ];
  }

  let covered = false; // one camera fills the screen, so those behind it rest
  const large = x => {
    const l = tiles.all();
    covered = true;
    tiles.pause();
    bigView(
      l,
      l.findIndex(t => t.x === x),
      { onMap },
    ).addEventListener('close', () => {
      covered = false;
      tiles.sync();
    });
  };
  const tiles = wallOf({
    most: () => (auto && !resting && !covered ? most() : 0),
    foot: (d, x, el, k) => {
      const where = h('p', { class: 's' }, d.sub + away(k));
      near(x).then(t => t && where.append(`, ${t}`));
      return [
        h(
          'div',
          { class: 'row nowrap' },
          h('p', { class: 't grow' }, x.live && h('span', { class: 'live' }, 'Live'), d.title),
          star(x, d.title),
        ),
        where,
        h(
          'div',
          { class: 'row' },
          btn(
            'Larger',
            e => {
              // on a phone the tile is as wide as the screen already
              if (compact()) return large(x);
              const big = el.classList.toggle('big');
              e.currentTarget.textContent = big ? 'Smaller' : 'Larger';
              if (big) el.scrollIntoView({ block: 'nearest' });
            },
            'sm ghost',
            { 'aria-label': `Change the size: ${d.title}` },
          ),
          btn('Whole screen', () => large(x), 'sm ghost whole', { 'aria-label': `Whole screen: ${d.title}` }),
          btn('On the map', () => onMap(d, x), 'sm ghost', { 'aria-label': `On the map: ${d.title}` }),
          keepBtn(() => kept(d, x), { cls: 'sm ghost' }),
        ),
      ];
    },
    onpicture: large,
  });
  async function onMap(d, x) {
    location.hash = '#/map/surveillance';
    const W = (await import('../map/map.js')).worldView();
    W.setModule('surveillance');
    W.go({ name: d.title, lat: x.la, lon: x.lo, zoom: 13 });
    W.select(d, [x.lo, x.la]);
  }

  const words = { live: 'live video', video: 'video', views: 'views of nature', all: '' };
  /** A button that shows what the chosen kind leaves out. */
  const offerRest = (n, where) =>
    n > 0 &&
    offer.append(
      btn(
        `Show ${plural(n, 'more camera')} ${where} that ${n === 1 ? 'sends' : 'send'} pictures or clips`,
        () => {
          kind.value = 'all';
          draw();
        },
        'sm',
      ),
    );
  function draw() {
    const fits = fitting(),
      word = words[kind.value],
      withWord = word && ` with ${word}`;
    set(offer);
    choices();
    if (at?.mine) {
      const { cams, lost } = mine.find(all.cams);
      title.textContent = 'My cameras';
      tiles.show(cams.map(x => ({ x })));
      out.textContent = cams.length
        ? 'In the order in which you added them. They are kept in this browser.'
        : lost.length
          ? ''
          : 'None yet. Press the star on a camera, and it is kept here.';
      if (lost.length)
        out.textContent += ` Not in today’s list, because ${lost.length === 1 ? 'it shows' : 'they show'} nothing right now: ${lost.join(', ')}.`;
      return;
    }
    if (!at || at.area || at.text) {
      const pool = at?.area ? all.cams.filter(within(at.area)) : at ? all.cams.filter(named(at.text)) : all.cams,
        some = pool.filter(fits),
        text = at?.text && `“${at.text}”`;
      title.textContent = !at ? 'From everywhere' : at.area || text;
      tiles.show(mix(some.length ? some : pool));
      if (!pool.length) {
        out.textContent = text
          ? `No camera has ${text} in its name. Type a city or an address to see the nearest ones.`
          : 'No camera here right now.';
        return;
      }
      if (text)
        out.textContent = some.length
          ? `${plural(some.length, 'camera')} with ${word && word + ' and '}${text} in the name.`
          : `No ${word} from the cameras with ${text} in the name. ${only(pool)}.`;
      else
        out.textContent =
          (some.length ? plural(some.length, 'camera') + withWord : `No ${word} in ${at.area} in these lists. ${only(pool)}`) +
          (at
            ? '. Here is a mix. Type a city or an address to see the nearest first.'
            : '. Here is a mix. Type a place to see the nearest ones.');
      if (at && some.length) offerRest(pool.length - some.length, text ? 'with this name' : 'here');
      return;
    }
    const l = all.cams.map(c => ({ x: c, k: km(c.la, c.lo, at.lat, at.lon) })).sort((a, b) => a.k - b.k),
      close = l.filter(c => c.k <= NEAR),
      some = l.filter(c => fits(c.x)),
      good = close.filter(c => fits(c.x));
    title.textContent = 'Near ' + at.name;
    if (good.length || !close.length || far) {
      tiles.show(some);
      out.textContent = good.length
        ? `${plural(good.length, 'camera')}${withWord} within ${dist(NEAR)}, the nearest first.`
        : `No camera${withWord} within ${dist(NEAR)} of ${at.name}. The nearest one is ${dist(some[0].k)} away.`;
      offerRest(close.length - good.length, 'here');
    } else {
      // nobody streams here, but there is something to see
      tiles.show(close);
      out.textContent = `No ${word} within ${dist(NEAR)} of ${at.name} in these lists. ${only(close.map(c => c.x))}, the nearest first.`;
      offer.append(
        btn(
          `Show the nearest ${word} instead, ${dist(some[0].k)} away`,
          () => {
            far = true;
            draw();
          },
          'sm',
        ),
      );
    }
  }
  /* What there is instead, in words */
  const only = l => {
    const kinds = [
      [c => c.live, 'live video'],
      [c => c.video && !c.live, 'short clips'],
      [c => c.r[3], 'pictures'],
    ]
      .filter(([f]) => l.some(f))
      .map(k => k[1]);
    return `Here ${l.length === 1 ? 'is' : 'are'} ${plural(l.length, 'camera')} with ${kinds.join(kinds.length > 2 ? ', ' : ' or ') || 'a page of their own'}`;
  };

  /* The buttons for places. The first row has the largest groups, the second the areas of the chosen one. The numbers follow the kind. */
  const groups = h('div', { class: 'row picks', role: 'group', 'aria-label': 'Groups of cameras' }),
    places = h('div', { class: 'row picks', role: 'group', 'aria-label': 'States, cities and countries' });
  const choice = (name, n, on, go, tip) =>
    btn([name, n != null && h('small', num(n))], go, 'sm', { 'aria-pressed': !!on, title: tip });
  function choices() {
    const land = at?.area && (lands.has(at.area) ? at.area : areas.get(at.area)?.land),
      held = [groups.scrollLeft, places.scrollLeft],
      some = byCount([...areas.values()].filter(a => !land || a.land === land));
    set(
      groups,
      choice('Everywhere', all.cams.filter(fitting()).length, !at, () => show(null)),
      choice('★ My cameras', mine.list().length, at?.mine, () => show({ mine: true }), 'The cameras you gave a star'),
      byCount([...lands.values()]).map(a => choice(a.name, a[kind.value], land === a.name, () => show({ area: a.name }))),
    );
    set(
      places,
      // a group that is only one area needs no second row
      (some.length > 1 || some[0]?.name !== land) &&
        some.map(a => choice(a.name, a[kind.value], at?.area === a.name, () => show({ area: a.name }), has(a))),
    );
    [groups.scrollLeft, places.scrollLeft] = held;
  }

  /* London is an area with cameras here, and a park a name they carry. Both are places for the other parts of the app; a state is not. */
  async function share({ area, text }) {
    const l = all.cams.filter(area ? within(area) : c => c.view && c.r[7] === text),
      round = p => l.every(c => km(c.la, c.lo, p.lat, p.lon) < NEAR),
      mid = l[l.length >> 1],
      p = area
        ? (await localPlaces(area).catch(() => [])).find(x => x.same && !x.country && !x.area && round(x))
        : mid && { name: text, lat: mid.la, lon: mid.lo };
    if (p && round(p) && (area ? at?.area === area : at?.text === text)) goHere({ name: p.name, lat: p.lat, lon: p.lon }, 'cams');
  }
  /** p: { name, lat, lon }, { area }, { text }, { mine } or null for everywhere. quiet: the reader did not type or press this just now. */
  function show(p, { quiet, secret } = {}) {
    at = !p
      ? null
      : p.area
        ? { area: p.area }
        : p.text
          ? { text: p.text }
          : p.mine
            ? { mine: true }
            : { name: p.name, lat: p.lat, lon: p.lon };
    put('cams.at', at || undefined);
    far = false;
    if (!quiet) wake();
    if (!quiet && at?.name) goHere({ ...at, own: secret }, 'cams');
    if (!quiet && (at?.area || at?.text)) share(at);
    if (!quiet && !secret) {
      // the address holds the place, so that it can be kept or sent to somebody
      const s = !at
        ? ''
        : '/' +
          (at.area
            ? encodeURIComponent(at.area)
            : at.text
              ? 'find:' + encodeURIComponent(at.text)
              : at.mine
                ? 'mine'
                : `${at.lat.toFixed(4)},${at.lon.toFixed(4)},${encodeURIComponent(at.name)}`);
      history.replaceState(null, '', '#/cameras' + s);
    }
    draw();
    // on a phone the search takes up the first screen, so the cameras are brought into view
    if (quiet) el.scrollTop = 0;
    else if (compact()) {
      search.input.blur();
      title.scrollIntoView();
    } else el.scrollTop = 0;
  }
  const search = placeBox(p => show(p), {
      label: 'City, address, park or road',
      placeholder: 'City, address, park or road…',
      go: 'Search',
      cls: 'wide',
      more,
    }),
    me = btn('Near me', () => {
      if (!navigator.geolocation) return toast('This browser cannot tell your location. Type a place instead.');
      me.disabled = true;
      navigator.geolocation.getCurrentPosition(
        x => {
          me.disabled = false;
          show({ name: 'your location', lat: x.coords.latitude, lon: x.coords.longitude }, { secret: true });
        },
        e => {
          me.disabled = false;
          toast(
            e.code === 1
              ? 'The browser did not allow it. Allow location for this page in its settings, or type a place.'
              : 'Your location could not be found. Type a place instead.',
          );
        },
        { maximumAge: 6e5, timeout: 15e3 },
      );
    }),
    // the place that was looked at in another part of the app
    same = btn('', () => show(here(), { secret: here().own }), '', { hidden: true });
  function offerHere() {
    const p = here();
    same.hidden = !p?.name || p.by === 'cams' || (at?.lat === p.lat && at?.lon === p.lon);
    same.textContent = p ? 'Near ' + (p.own ? 'your location' : p.name) : '';
  }

  /* When nobody has touched anything for a long time, the videos stop: they would go on loading all night. */
  const rest = h('div', { class: 'row rest', role: 'status', hidden: true });
  const wake = () => {
    if (!resting) return;
    resting = false;
    rest.hidden = true;
    tiles.sync();
  };
  setInterval(() => {
    if (!el.isConnected || !tiles.playing()) return;
    const all = idle() > LONG; // also those that were started by hand
    if (!all && (resting || !auto || idle() < REST)) return;
    resting = true;
    if (all) tiles.pause();
    else tiles.sync();
    set(
      rest,
      h(
        'p',
        { class: 'note' },
        `The videos stopped because nothing was touched for ${all ? 'an hour' : '10 minutes'}. They would go on using data.`,
      ),
      btn('Go on', wake, 'sm hot'),
    );
    rest.hidden = false;
  }, 5000);

  const el = h(
    'div',
    { class: 'camscreen' },
    panel(
      'Find cameras by place',
      [
        h('div', { class: 'row camfind' }, search, me, same, kind),
        groups,
        places,
        h(
          'div',
          h(
            'label',
            { class: 'ck' },
            h('input', {
              type: 'checkbox',
              checked: auto,
              onchange: e => {
                auto = e.target.checked;
                put('cams.auto', auto);
                wake();
                tiles.sync();
              },
            }),
            'Start the videos that are on screen by themselves',
          ),
          h(
            'p',
            { class: 'fine' },
            compact()
              ? 'At most two at a time. That can use 2 GB of data in an hour, so on a phone it is switched off at first.'
              : 'At most six at a time. That can use 8 GB of data in an hour, depending on the cameras.',
          ),
        ),
      ],
      { id: 'camfind' },
    ),
    title,
    out,
    offer,
    rest,
    tiles.el,
    h(
      'p',
      { class: 'fine' },
      'Cities are found in a built-in list. Anything else you search for is sent to photon.komoot.io, or to nominatim.openstreetmap.org if that fails. Videos and pictures come straight from the owners of the cameras.',
    ),
    sources(all),
  );
  mine.on(choices);
  onHere(offerHere);
  addEventListener('hb:units', () => title.textContent && draw());
  return {
    el,
    /* sub: what stands after #/cameras/ in the address: an area, "find:" and a name, "mine", or a place as "lat,lon,name" */
    open(sub) {
      let p = null;
      const [la, lo, ...name] = (sub || '').split(',');
      try {
        if (name.length && Math.abs(+la) <= 90 && Math.abs(+lo) <= 180)
          p = { lat: +la, lon: +lo, name: decodeURIComponent(name.join(',')).slice(0, 80) };
        else if (sub === 'mine') p = { mine: true };
        else if (sub) {
          const text = decodeURIComponent(sub);
          p = text.startsWith('find:') ? { text: text.slice(5, 85) } : known(text) ? { area: text } : null;
        }
      } catch {
        /* an address that cannot be read shows everything */
      }
      const equal =
        p && at && p.area === at.area && p.text === at.text && p.mine === at.mine && p.name === at.name && p.lat === at.lat;
      if (p && !equal) show(p, { quiet: true });
      else if (!title.textContent) {
        const last = pref('cams.at', null);
        at = last?.area ? (known(last.area) ? last : null) : last?.name || last?.text || last?.mine ? last : null;
        draw();
      }
      wake();
      offerHere();
      tiles.sync();
    },
  };
}
