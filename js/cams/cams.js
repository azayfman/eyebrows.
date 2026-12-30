// The screen "Cameras": type a place and watch the public cameras around it, live video first.
import { h, set, btn, panel, num, plural, fold, toast, compact } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { km } from '../core/geo.js';
import { placeBox } from '../core/placebox.js';
import { sources } from '../map/wall.js';
import { allCameras, away, mix, useful, wallOf } from './wall.js';

const KINDS = [
    ['live', 'Live video', c => c.live],
    ['video', 'Live video and short clips', c => c.video],
    ['views', 'Parks, volcanoes and sea', c => c.view],
    ['all', 'All, with pictures too', () => true],
  ],
  NEAR = 60; // km: from further away than this, it is said that nothing closer was found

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
    // where the reader saves data or asked for less movement, nothing starts by itself unless switched on here
    calm = navigator.connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let auto = pref('cams.auto', !calm),
    at = null, // { name, lat, lon } or { area }
    far = false; // the reader wants the nearest live video, however far away it is

  /* the states, cities and countries that have cameras, most live video first */
  const areas = new Map();
  for (const c of all.cams) {
    if (!c.area) continue;
    const a = areas.get(c.area) || { name: c.area, live: 0, video: 0, n: 0 };
    a.n++;
    if (c.live) a.live++;
    if (c.video) a.video++;
    areas.set(c.area, a);
  }
  const list = [...areas.values()].sort((a, b) => b.live - a.live || b.video - a.video || b.n - a.n),
    has = a =>
      a.live
        ? plural(a.live, 'camera') + ' with live video'
        : a.video
          ? plural(a.video, 'camera') + ' with short clips'
          : plural(a.n, 'camera') + ' with pictures',
    inArea = q => {
      const f = fold(q);
      return list
        .filter(a => fold(a.name).startsWith(f))
        .slice(0, 4)
        .map(a => ({ name: a.name, sub: 'All of it: ' + has(a), sure: fold(a.name) === f, pick: () => show({ area: a.name }) }));
    };

  const tiles = wallOf({
    most: () => (auto ? (compact() ? 2 : 6) : 0),
    foot: (d, x, el, k) => [
      h('p', { class: 't' }, x.live && h('span', { class: 'live' }, 'Live'), d.title),
      h('p', { class: 's' }, d.sub + away(k)),
      h(
        'div',
        { class: 'row' },
        btn(
          'Larger',
          e => {
            const big = el.classList.toggle('big');
            e.currentTarget.textContent = big ? 'Smaller' : 'Larger';
            if (big) el.scrollIntoView({ block: 'nearest' });
          },
          'sm ghost',
          { 'aria-label': `Change the size: ${d.title}` },
        ),
        btn('On the map', () => onMap(d, x), 'sm ghost', { 'aria-label': `On the map: ${d.title}` }),
      ),
    ],
  });
  async function onMap(d, x) {
    location.hash = '#/map/surveillance';
    const W = (await import('../map/map.js')).worldView();
    W.setModule('surveillance');
    W.go({ name: d.title, lat: x.la, lon: x.lo, zoom: 13 });
    W.select(d, [x.lo, x.la]);
  }

  function draw() {
    const [, , fits] = KINDS.find(k => k[0] === kind.value),
      good = all.cams.filter(useful),
      word = { live: 'live video', video: 'video', views: 'views of nature', all: '' }[kind.value],
      withWord = word && ` with ${word}`;
    set(offer);
    if (!at || at.area) {
      const here = at ? good.filter(c => c.area === at.area) : good,
        some = here.filter(fits);
      title.textContent = at ? at.area : 'From everywhere';
      tiles.show(mix(some.length ? some : here));
      out.textContent =
        (some.length
          ? plural(some.length, 'camera') + withWord
          : `No ${word} in ${at.area}: the owner does not publish any. ${only(here)}`) +
        (at
          ? '. Here is a mix. Type a city or an address to see the nearest first.'
          : '. Here is a mix. Type a place to see the nearest ones.');
      return;
    }
    const l = good.map(c => ({ x: c, k: km(c.la, c.lo, at.lat, at.lon) })).sort((a, b) => a.k - b.k),
      near = l.filter(c => c.k <= NEAR),
      some = l.filter(c => fits(c.x)),
      close = near.filter(c => fits(c.x)),
      rest = near.length - close.length;
    title.textContent = 'Near ' + at.name;
    if (close.length || !near.length || far) {
      tiles.show(some);
      out.textContent = close.length
        ? `${plural(close.length, 'camera')}${withWord} within ${NEAR} km, the nearest first.`
        : `No camera${withWord} within ${NEAR} km of ${at.name}. The nearest one is ${num(Math.round(some[0].k))} km away.`;
      if (rest)
        offer.append(
          btn(
            `Show ${plural(rest, 'more camera')} here that ${rest === 1 ? 'sends' : 'send'} pictures or clips`,
            () => {
              kind.value = 'all';
              draw();
            },
            'sm',
          ),
        );
    } else {
      // nobody streams here, but there is something to see
      tiles.show(near);
      out.textContent = `No ${word} within ${NEAR} km of ${at.name}: the owners do not publish any. ${only(near.map(c => c.x))}, the nearest first.`;
      offer.append(
        btn(
          `Show the nearest ${word} instead, ${num(Math.round(some[0].k))} km away`,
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
  const only = l =>
    'Here ' +
    (l.length === 1 ? 'is ' : 'are ') +
    plural(l.length, 'camera') +
    (l.some(c => c.video) ? ' with short clips or pictures' : ' with pictures');

  function show(p, { quiet } = {}) {
    at = p.area ? { area: p.area } : { name: p.name, lat: p.lat, lon: p.lon };
    put('cams.at', at);
    far = false;
    if (!quiet) {
      // the address holds the place, so that it can be kept or sent to somebody
      const s = at.area
        ? encodeURIComponent(at.area)
        : `${at.lat.toFixed(4)},${at.lon.toFixed(4)},${encodeURIComponent(at.name)}`;
      history.replaceState(null, '', '#/cameras/' + s);
    }
    draw();
    // on a phone the search takes up the first screen, so the cameras are brought into view
    if (quiet !== 'start' && compact()) {
      search.input.blur();
      title.scrollIntoView();
    } else el.scrollTop = 0;
  }
  const search = placeBox(p => show(p), {
      label: 'City, address or area',
      placeholder: 'City, address or area…',
      go: 'Search',
      cls: 'wide',
      more: inArea,
    }),
    me = btn('Near me', () => {
      if (!navigator.geolocation) return toast('This browser cannot tell your location. Type a place instead.');
      me.disabled = true;
      navigator.geolocation.getCurrentPosition(
        x => {
          me.disabled = false;
          show({ name: 'your location', lat: x.coords.latitude, lon: x.coords.longitude }, { quiet: true });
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
    quick = h(
      'div',
      { class: 'row picks', role: 'group', 'aria-label': 'Places with live video' },
      list
        .filter(a => a.live)
        .map(a => btn([a.name, h('small', num(a.live))], () => show({ area: a.name }), 'sm', { title: has(a) })),
      btn(
        'Everywhere',
        () => {
          at = null;
          put('cams.at', undefined);
          history.replaceState(null, '', '#/cameras');
          draw();
        },
        'sm',
      ),
    );
  const el = h(
    'div',
    { class: 'camscreen' },
    panel(
      'Find cameras by place',
      [
        h('div', { class: 'row camfind' }, search, me, kind),
        quick,
        h(
          'label',
          { class: 'ck' },
          h('input', {
            type: 'checkbox',
            checked: auto,
            onchange: e => {
              auto = e.target.checked;
              put('cams.auto', auto);
              tiles.sync();
            },
          }),
          'Start the videos that are on screen by themselves',
        ),
      ],
      { id: 'camfind' },
    ),
    title,
    out,
    offer,
    tiles.el,
    h(
      'p',
      { class: 'fine' },
      'Cities are found in a built-in list. Anything else you search for is sent to photon.komoot.io, or to nominatim.openstreetmap.org if that fails. Videos and pictures come straight from the owners of the cameras.',
    ),
    sources(all),
  );
  return {
    el,
    /* sub: what stands after #/cameras/ in the address: an area, or a place as "lat,lon,name" */
    open(sub) {
      let p = null;
      const [la, lo, ...name] = (sub || '').split(',');
      try {
        if (name.length && Math.abs(+la) <= 90 && Math.abs(+lo) <= 180)
          p = { lat: +la, lon: +lo, name: decodeURIComponent(name.join(',')).slice(0, 80) };
        else if (sub) p = areas.has(decodeURIComponent(sub)) ? { area: decodeURIComponent(sub) } : null;
      } catch {
        /* an address that cannot be read shows everything */
      }
      const same = p && at && p.area === at.area && p.name === at.name && p.lat === at.lat;
      if (p && !same) show(p, { quiet: 'start' });
      else if (!title.textContent) {
        const last = pref('cams.at', null);
        at = last?.area ? (areas.has(last.area) ? last : null) : last?.name ? last : null;
        draw();
      }
      tiles.sync();
    },
  };
}
