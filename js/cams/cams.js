// The screen "Cameras": type a place and watch the public cameras around it, live video first.
import { h, set, btn, panel, num, plural, fold, toast, compact } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { km, localPlaces } from '../core/geo.js';
import { goHere, here, onHere } from '../core/here.js';
import { keepBtn } from '../core/keep.js';
import { placeBox } from '../core/placebox.js';
import { dist } from '../core/units.js';
import { sources } from '../map/wall.js';
import { bigView, kept, ownLink } from './big.js';
import { near } from './camera.js';
import { LONG, allCameras, away, idle, mine, mix, named, star, wallOf } from './wall.js';

const KINDS = [
    ['live', 'Live video', c => c.live],
    ['video', 'Live video and short clips', c => c.video],
    ['views', 'Parks, volcanoes and sea', c => c.view],
    ['all', 'All, with pictures too', () => true],
  ],
  NEAR = 60, // km: from further away than this, it is said that nothing closer was found
  REST = 10 * 60e3, // videos that started by themselves stop when nothing was touched for this long
  OWN = 'your location';
/** The address of what is shown. Where the reader is never stands in it. */
const addressOf = p =>
  '#/cameras' +
  (!p
    ? ''
    : p.area
      ? '/' + encodeURIComponent(p.area)
      : p.text
        ? '/find:' + encodeURIComponent(p.text)
        : p.mine
          ? '/mine'
          : p.own
            ? '/near'
            : `/${p.lat.toFixed(4)},${p.lon.toFixed(4)},${encodeURIComponent(p.name)}`);
const inCams = () => /^#\/cameras(?![^/])/.test(location.hash);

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
    at = null, // { name, lat, lon, own }, { area }, { text } or { mine }
    picked = pref('cams.at', null)?.t || 0, // when something was last chosen here
    chosen = false, // the reader chose that here; otherwise it is everywhere, or the place from another part of the app
    again = null, // how the list was left, when Back brings it once more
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
      near(d).then(t => t && where.append(`, ${t}`));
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
          btn('Full screen', () => large(x), 'sm ghost whole', { 'aria-label': `Full screen: ${d.title}` }),
          btn('On the map', () => onMap(d, x), 'sm ghost', { 'aria-label': `On the map: ${d.title}` }),
          keepBtn(() => kept(d, x), { cls: 'sm ghost' }),
          ownLink(d),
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

  /* How the list of each place was left, by its address: the going back in the browser finds it like that. */
  const left = new Map();
  function leave() {
    if (!title.textContent) return;
    const a = addressOf(at);
    left.delete(a);
    left.set(a, { kind: kind.value, far, list: tiles.all(), n: tiles.count(), top: el.scrollTop });
    if (left.size > 10) left.delete(left.keys().next().value);
  }
  /** Fills the wall. A list that was left is the same again, also where it was a mix. */
  const fill = l => tiles.show(again && !at?.mine ? again.list : l, again?.n);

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
      fill(cams.map(x => ({ x })));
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
      fill(mix(some.length ? some : pool, { still: !auto }));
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
      fill(some);
      out.textContent = good.length
        ? `${plural(good.length, 'camera')}${withWord} within ${dist(NEAR)}, the nearest first.`
        : `No camera${withWord} within ${dist(NEAR)} of ${at.name}. The nearest one is ${dist(some[0].k)} away.`;
      offerRest(close.length - good.length, 'here');
    } else {
      // nobody streams here, but there is something to see
      fill(close);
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
    return `Here ${l.length === 1 ? 'is' : 'are'} ${plural(l.length, 'camera')} with ${kinds.join(kinds.length > 2 ? ', ' : ' or ') || (l.length === 1 ? 'a page of its own' : 'a page of their own')}`;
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
  /**
   * p: { name, lat, lon, own }, { area }, { text }, { mine } or null for everywhere. quiet: the reader did not type or press this just
   * now. lent: it comes from another part of the app.
   */
  function show(p, { quiet, lent } = {}) {
    leave();
    at = !p
      ? null
      : p.area
        ? { area: p.area }
        : p.text
          ? { text: p.text }
          : p.mine
            ? { mine: true }
            : { name: p.own ? OWN : p.name, lat: p.lat, lon: p.lon, ...(p.own && { own: true }) };
    chosen = !lent;
    if (!quiet) picked = Date.now();
    if (!lent) put('cams.at', at ? { ...at, t: picked } : undefined);
    const was = quiet && left.get(addressOf(at));
    again = was?.kind === kind.value ? was : null;
    far = !!again?.far;
    if (!quiet) wake();
    if (!quiet && at?.name) goHere(at, 'cams');
    if (!quiet && (at?.area || at?.text)) share(at);
    // the address holds the place, so that it can be kept or sent to somebody, and each new one is a step for going back
    // but whoever has gone on to another part of the app, while the place was still being looked up, is not fetched back
    if (!quiet && inCams() && location.hash !== addressOf(at)) location.hash = addressOf(at);
    draw();
    // on a phone the search takes up the first screen, so the cameras are brought into view
    if (quiet) {
      el.scrollTop = again?.top || 0;
      again = null;
    } else if (compact()) {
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
          show({ own: true, lat: x.coords.latitude, lon: x.coords.longitude });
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
    // the place that was looked at in another part of the app since then
    same = btn('', () => show(here()), '', { hidden: true }),
    newer = h('div', { class: 'row camoffer' });
  /*
   * It stands with the search. The list comes back as far down as it was left, on a phone always below the search, and then it stands
   * under the title, and floats over the cameras until the reader goes on with these.
   */
  let from = null; // how far down the list was when it began to float
  function offerHere() {
    const p = here();
    same.hidden = !p || p.by === 'cams' || p.at < picked || (at?.lat === p.lat && at?.lon === p.lon);
    same.textContent = p ? 'Near ' + (p.own ? OWN : p.name) : '';
    const low = !same.hidden && el.isConnected && me.getBoundingClientRect().top < el.getBoundingClientRect().top;
    from = low ? el.scrollTop : null;
    newer.classList.toggle('floats', low);
    set(newer, low && same);
    if (!low) me.after(same);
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
        h('div', { class: 'row camfind' }, search, me, kind),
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
              ? 'At most two at a time. That can use 2 GB of data in an hour, so on a phone it is switched off at first. Until then a camera that only sends video shows one picture out of it.'
              : 'At most six at a time. That can use 8 GB of data in an hour, depending on the cameras.',
          ),
        ),
      ],
      { id: 'camfind' },
    ),
    title,
    newer,
    out,
    offer,
    rest,
    tiles.el,
    h(
      'p',
      { class: 'fine' },
      'Large cities are found in a built-in list. Anything else you search for, small towns too, is sent to photon.komoot.io, or to nominatim.openstreetmap.org if that fails. Videos and pictures come straight from the owners of the cameras.',
    ),
    sources(all),
  );
  mine.on(choices);
  onHere(offerHere);
  el.addEventListener(
    'scroll',
    () => {
      if (from == null || Math.abs(el.scrollTop - from) < el.clientHeight) return;
      from = null;
      newer.classList.remove('floats');
    },
    { passive: true },
  );
  addEventListener('hb:units', () => title.textContent && draw());
  return {
    el,
    /* sub: what stands after #/cameras/ in the address: an area, "find:" and a name, "mine", "near", or a place as "lat,lon,name" */
    open(sub) {
      const first = !title.textContent,
        last = first && pref('cams.at', null),
        [la, lo, ...name] = (sub || '').split(',');
      let p; // stays undefined when the address names nothing that is known
      try {
        if (name.length && Math.abs(+la) <= 90 && Math.abs(+lo) <= 180)
          p = { lat: +la, lon: +lo, name: decodeURIComponent(name.join(',')).slice(0, 80) };
        else if (sub === 'mine') p = { mine: true };
        else if (sub === 'near') p = [at, last, here()].find(x => x?.own);
        else if (sub) {
          const text = decodeURIComponent(sub);
          if (text.startsWith('find:')) p = { text: text.slice(5, 85) };
          else if (known(text)) p = { area: text };
        } else if (chosen && history.state?.cams === 'everywhere') p = null; // noted below
      } catch {
        /* an address that cannot be read shows what is there already, or everything */
      }
      if (p !== undefined) {
        if (first || addressOf(p) !== addressOf(at)) show(p, { quiet: true });
      } else {
        if (first && (last?.area ? known(last.area) : last?.name || last?.text || last?.mine))
          show({ ...last, own: last.own || last.name === OWN }, { quiet: true });
        // who has chosen nothing here yet begins with the place from another part of the app; where the reader is waits for a press
        const h = here();
        if (!chosen && h && !h.own && h.by !== 'cams') {
          if (addressOf(h) !== addressOf(at)) show(h, { quiet: true, lent: true });
        } else if (!title.textContent) draw();
      }
      // the bare address means "go on here", so this step of the history is given the address of what it shows
      if (at ? location.hash !== addressOf(at) : sub || !history.state)
        history.replaceState(at ? null : { cams: 'everywhere' }, '', addressOf(at));
      wake();
      offerHere();
      tiles.sync();
    },
  };
}
