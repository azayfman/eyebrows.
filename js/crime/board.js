// The boards of the Crime section. "Near a place": type a place, and see what officials there have published around it. "Happening now": the
// calls of the last day from every service that publishes them live.
import { h, set, btn, link, table, num, plural, toast, ago, compact, COMPACT, whileShown } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { nearestCity } from '../core/geo.js';
import { goHere, here, onHere } from '../core/here.js';
import { placeBox } from '../core/placebox.js';
import { drawer } from '../map/draw.js';
import { GROUPS, LIVE } from './groups.js';
import { KIND, far, kindOf } from './layer.js';
import { HOURS, LONG, again as askAgain, chosen, leave, look, missing, recent, wide } from './live.js';
import {
  RADII,
  SPANS,
  again,
  calls,
  halt,
  hoursOf,
  isFull,
  isOf,
  listen,
  nearest,
  placesOf,
  now,
  oldCopies,
  older,
  reachOf,
  refresh,
  reports,
  resume,
  search,
  shown,
  strict,
} from './search.js';
import { SOURCES } from './sources.js';
import { WHY } from './tidy.js';
import { dated, there, write } from './time.js';

const EVERY = 12e4, // ms between looks at the live calls; the feeds themselves change every few minutes
  RING = 'crime-ring',
  live = p => p.s.kind === 'live',
  round = n => (n < 1 ? `${n * 1000} m` : `${n} km`),
  names = l => [...new Set(l.map(p => p.s.name))].join(', '),
  /* "a, b and c" */
  and = l => [l.slice(0, -1).join(', '), l.at(-1)].filter(Boolean).join(' and '),
  /* What the lists that know only a part are about: "wildfires and warnings of the authorities". */
  abouts = l => and([...new Set(l.map(p => p.s.about).filter(Boolean))]),
  top = (l, f) => Math.max(...l.map(f)),
  are = n => `${num(n)} ${n === 1 ? 'is' : 'are'}`,
  spanName = () => SPANS.find(s => s[0] === now.days)[1],
  colour = r => GROUPS.find(g => g[0] === r.group)[2],
  GUNS = ['guns', 'Guns and weapons', '#f0413e'],
  FIRES = ['fires', 'Fires and smoke', '#ff9a3c'],
  /* The clock of the reader, with seconds, so that one sees it move on. */
  clock = t => new Date(t).toLocaleTimeString('en-GB');

/* ---- the place in the address: #/map/crime/41.8781,-87.6298,Chicago ---- */
function inAddress() {
  const m = /^#\/map\/crime\/([^/]+)/.exec(location.hash);
  if (!m) return null;
  try {
    const [la, lo, ...name] = m[1].split(',');
    if (la === '' || lo === '' || !(Math.abs(+la) <= 90) || !(Math.abs(+lo) <= 180)) return null;
    return { lat: +la, lon: +lo, name: decodeURIComponent(name.join(',')).slice(0, 80) || 'the place in the address' };
  } catch {
    return null; // an address that cannot be read is no place
  }
}
const same = (a, b) => !!a && !!b && Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4;

/* What belongs to the section and not to one board: the dots, the ring, and looking again at the live calls. Set up once a visit. */
const visits = new WeakSet();
function visit(ctx) {
  if (visits.has(ctx.signal)) return;
  visits.add(ctx.signal);
  const { S, map, signal } = ctx,
    end = whileShown(S.el, EVERY, () => (wide.on ? look() : refresh()));
  // an address opened by hand while the section is already on screen
  addEventListener(
    'hashchange',
    () => {
      if (location.hash === '#/map/crime/now' && !wide.on) S.openBoard('now');
      // the way from Help and from the search at the top: to the box where one types a place, wherever the board was left
      if (location.hash === '#/map/crime/near') {
        const find = () => S.el.querySelector('.crimefind');
        find() ? ctx.sheet('board') : S.openBoard('near');
        setTimeout(() => find()?.scrollIntoView({ block: 'nearest' })); // after the screen went back to where it was left
      }
      const p = inAddress();
      if (p && !same(p, now.at)) S.openBoard('near', p);
    },
    { signal },
  );
  signal.addEventListener('abort', () => {
    end();
    halt();
    leave();
    wide.on = false;
    if (map.getSource(RING)) drawer(map).drop(RING);
  });
}
/* Forgets the search, for when there is nothing to look for. */
function clear({ S, map }) {
  halt();
  Object.assign(now, { at: null, parts: [], busy: false });
  dots(S, ['crime', 'crimelive']);
  if (map.getSource(RING)) drawer(map).drop(RING);
}
/* Gives the map what the search holds now. on: also when the reader has hidden the layer. */
const dots = (S, which, on) => {
  for (const id of which) if (on || S.on.has(id)) S.redraw(id);
};
async function ring(ctx) {
  await ctx.S.ready;
  if (ctx.signal.aborted || !now.at) return;
  const { lat, lon } = now.at,
    line = Array.from({ length: 73 }, (_, i) => {
      const a = (i / 36) * Math.PI,
        d = now.km / 111.2;
      return [lon + (d * Math.sin(a)) / Math.cos((lat * Math.PI) / 180), lat + d * Math.cos(a)];
    });
  drawer(ctx.map).single(
    RING,
    [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }],
    // not dashed: over mountains dashes are not drawn
    { type: 'line', paint: { 'line-color': '#fffaf0', 'line-width': 2.5, 'line-opacity': 0.85 } },
    'slot-top',
  );
}

/* ---- what both lists are made of ---- */
const say = text => text && h('p', { class: 'note' }, text);
/** One line. ring: a call. says: what stands under the title. */
const line = (r, { ring, color, says, open }) =>
  h(
    'li',
    h(
      'button',
      { type: 'button', class: 'item crimeitem', 'data-id': r.id, onclick: () => open(r) },
      h('i', { class: ring ? 'ringed' : '', style: { '--lc': color } }),
      h('span', { class: 't' }, r.what, r.detail && h('span', { class: 'more', lang: r.s.lang }, ` ${r.detail}`)),
      h('span', { class: 's' }, says(r).filter(Boolean).join(', ')),
    ),
  );
/* The day of a report on the calendar of its place: "Today", "Yesterday", "Monday, 28 December". */
function dayName(r) {
  if (r.only === 'month') return dated(r, r.s.tz);
  const on = t => there(t, r.s.tz).slice(0, 10),
    d = on(r.when);
  if (d === on(Date.now())) return 'Today';
  if (d === on(Date.now() - 864e5)) return 'Yesterday';
  return write(r.when, 'weekday', r.s.tz);
}
/** Lines with a heading for every day. rows: newest first. */
function byDay(rows, one) {
  let day = '';
  return rows.flatMap(r => {
    const d = dayName(r),
      new_ = d !== day && h('li', { class: 'crimeday' }, (day = d));
    return new_ ? [new_, one(r)] : one(r);
  });
}
/** Buttons of which one is pressed. l: [[value, text]]. */
function oneOf(label, l, value, on) {
  const el = h(
    'div',
    { class: 'crimewhen', role: 'group', 'aria-label': label },
    l.map(([v, t]) =>
      btn(
        t,
        () => {
          press(v);
          on(v);
        },
        'sm',
        { 'data-v': v },
      ),
    ),
  );
  const press = v => {
    for (const b of el.children) b.setAttribute('aria-pressed', b.dataset.v === String(v));
  };
  press(value);
  return el;
}
/** The kinds: the colour key, the counts and the filter in one. l: [[id, name, colour, count, ringed]]. */
function pills(el, l, only, choose) {
  const had = el.contains(document.activeElement) && document.activeElement.dataset.id;
  set(
    el,
    l.map(
      ([id, name, color, count, ringed]) =>
        (count > 0 || (id && only === id)) &&
        h(
          'button',
          {
            type: 'button',
            class: 'pill' + (ringed ? ' ringed' : ''),
            'aria-pressed': only === id,
            style: { '--lc': color },
            'data-id': id,
            onclick: () => choose(only === id ? '' : id),
          },
          color && h('i'),
          name,
          h('span', { class: 'c' }, num(count)),
        ),
    ),
  );
  // the buttons are made anew, and the keyboard keeps its place on them
  if (had != null && had !== false) el.querySelector(`[data-id="${had}"]`)?.focus();
}

export function near(ctx, wish) {
  const { S } = ctx,
    head = h('p', { class: 'crimesum', role: 'status' }),
    words = h('div', { class: 'col crimesay' }),
    kinds = h('div', { class: 'row crimekinds', role: 'group', 'aria-label': 'Show only one kind' }),
    liveBox = h('section', { 'aria-label': KIND.live }),
    list = h('section', { 'aria-label': KIND.crime }),
    from = h('section', { 'aria-label': 'Who publishes this' }),
    lists = h('div', { class: 'crimelists' }, liveBox, list),
    out = h('div', { class: 'col' });
  /* On a computer the lists stand beside the map, where they are in sight; on a phone, or with the panels hidden, on the board. */
  let where = '';
  function arrange() {
    const beside = !compact() && !S.el.classList.contains('sidehid');
    ctx.aside(`Near ${now.at.name}`, beside && reports().length + calls().length > 0 && lists);
    // moved only when it has to be, so that nobody loses the place in the list
    if (where !== (where = beside ? 'beside' : 'here')) set(out, words, kinds, !beside && lists, from);
  }
  let most = { crime: 40, live: 6 }, // lines shown before "Show more"
    bring = false; // on a phone the search fills the sheet, so the results are brought into view once they are there

  /* ---- what to look for ---- */
  function go(at, { keep } = {}) {
    // a whole country has a middle, but nobody wants the crimes there
    if (at.country) return country(at);
    most = { crime: 40, live: 6 };
    now.only = where = '';
    // the address holds the place, so that it can be kept or sent to somebody; never the reader's own position
    history.replaceState(
      null,
      '',
      '#/map/crime' + (keep === false ? '' : `/${at.lat.toFixed(4)},${at.lon.toFixed(4)},${encodeURIComponent(at.name)}`),
    );
    start({ at: { name: at.name, lat: at.lat, lon: at.lon } });
    goHere({ ...at, own: keep === false }, 'crime');
    ctx.circle([at.lon, at.lat], now.km);
    if (compact()) {
      ctx.sheet('board');
      box.input.blur();
      bring = true;
    }
  }
  /* where the reader is: the publishers are asked about a spot within some hundred metres, not about the reader's door */
  const goOwn = (lat, lon) => go({ name: 'your location', lat: +lat.toFixed(3), lon: +lon.toFixed(3) }, { keep: false });
  function start(next) {
    search(next);
    dots(S, ['crime', 'crimelive'], true);
    ring(ctx);
    if (S.sel) S.select(null);
  }
  function country(at) {
    clear(ctx);
    ctx.aside();
    set(head);
    const [w, s, e, n] = at.box || [0, 0, 0, 0],
      // by its code: the square around France holds half of Catalonia
      inIt = x => (at.cc ? x.land === at.cc : x.lat >= s && x.lat <= n && x.lon >= w && x.lon <= e),
      full = placesOf(x => isFull(x) && inIt(x)),
      part = placesOf(x => !isFull(x) && inIt(x)).filter(x => !full.some(f => f.area === x.area));
    set(
      out,
      h('p', { role: 'status' }, `${at.name} is a whole country. Type a city or an address in it.`),
      full.length
        ? [
            h('p', { class: 'note' }, 'Open data about crimes or calls to the police is known for:'),
            places(full.map(s => ({ s }))),
          ]
        : h('p', { class: 'note' }, `No open data about crimes in ${at.name} is known to this page.`),
      part.length > 0 && [
        h('p', { class: 'note' }, `Lists that know only of ${abouts(part.map(s => ({ s })))}:`),
        places(part.map(s => ({ s }))),
      ],
    );
  }
  const places = l =>
    h(
      'div',
      { class: 'row' },
      l.map(({ s, k }) =>
        btn(
          [s.area, k != null && h('small', `${num(Math.round(k))} km`)],
          () => go({ name: s.area, lat: s.lat, lon: s.lon }),
          'sm',
        ),
      ),
    );

  const box = placeBox(p => go(p), {
      label: 'City, address or area',
      placeholder: 'City, address or area…',
      go: 'Search',
      cls: 'wide',
    }),
    me = btn('Near me', () => {
      if (!navigator.geolocation) return toast('This browser cannot tell your location. Type a place instead.');
      me.disabled = true;
      navigator.geolocation.getCurrentPosition(
        x => {
          me.disabled = false;
          goOwn(x.coords.latitude, x.coords.longitude);
        },
        e => {
          me.disabled = false;
          toast(
            e.code === 1
              ? 'The browser did not allow it. Allow location for this page in its settings, or type a place.'
              : 'Your location could not be found. Type a place instead.',
            'bad',
          );
        },
        { maximumAge: 6e5, timeout: 15e3 },
      );
    }),
    middle = btn('Use the middle of the map', async () => {
      const c = ctx.map.getCenter().wrap(),
        city = await nearestCity(c.lat, c.lng).catch(() => null);
      go({
        name: city && city.d < 25 ? `the middle of the map, near ${city.name}` : 'the middle of the map',
        lat: c.lat,
        lon: c.lng,
      });
    }),
    choice = (label, l, value, on) =>
      h(
        'select',
        { 'aria-label': label, title: label, onchange: e => on(e.target.value) },
        l.map(([v, t]) => h('option', { value: v, selected: v === value }, t)),
      ),
    /* another circle or another time */
    change = (key, v) => {
      put('crime.' + key, (now[key] = v));
      if (!now.at) return;
      start({});
      if (key === 'km') ctx.circle([now.at.lon, now.at.lat], now.km);
    };
  // kept from the last visit, as long as they are still among the choices
  let order = pref('crime.order') === 'near' ? 'near' : 'new';
  if (!now.at) {
    now.km = RADII.find(r => r === pref('crime.km', 1)) || 1;
    now.days = SPANS.find(s => s[0] === pref('crime.days', 30))?.[0] || 30;
  }

  /* ---- what was found ---- */
  const waiting = () => now.parts.filter(p => p.busy && !p.at && !p.err);
  function draw() {
    if (!now.at) return;
    arrange();
    const all = reports(),
      ringing = calls(),
      parts = now.parts.filter(p => !live(p)),
      feeds = now.parts.filter(live),
      wait = waiting(),
      bad = now.parts.filter(p => p.err),
      // The feeds that the sentence about calls is about. One without any calls only counts when there is nothing else to tell: a
      // neighbouring town that was not called says nothing about this place.
      heard = feeds.filter(p => p.rows.length || (!ringing.length && !all.length && p.at)),
      // only lists of wildfires, warnings or crashes reach the place: that is no coverage
      bare = !now.busy && !now.parts.some(p => isFull(p.s)),
      place = `within ${round(now.km)} of ${now.at.name}`,
      // what is older than the time chosen is only shown when somebody asks for it
      kept = strict() ? parts.filter(p => p.older && !p.busy && !p.err) : [];
    /* one paragraph that says it all. It is read out when it changes, so it is left alone when it does not. */
    const l = now.busy
      ? [`Looking up who publishes reports for ${now.at.name}…`]
      : bare
        ? [
            h('b', `This page knows no official open data about crimes for ${now.at.name}.`),
            heard.length > 0 && [' There is only this: ', rung(heard, ringing, place)],
            bad.length > 0 && ` ${names(bad)} did not answer. `,
            wait.length > 0 && ` Still waiting for ${names(wait)}…`,
          ]
        : [
            all.length > 0 && [h('b', counted(all)), ` ${place}, ${dates(all)}. `],
            !all.length && kept.length > 0 && `No reported crimes from the last ${spanName()} are out yet ${place}. `,
            !all.length &&
              !kept.length &&
              parts.some(p => p.at) &&
              `No reported crimes ${place} in what ${names(parts.filter(p => p.at))} published. The place may lie at the edge of the area. `,
            heard.length > 0 && rung(heard, ringing, place, all.length > 0),
            bad.length > 0 && `${names(bad)} did not answer. `,
            wait.length > 0 && `Still waiting for ${names(wait)}…`,
          ];
    const text = h('p', l).textContent;
    if (text !== head.textContent) set(head, l);
    set(
      words,
      bare && nobody(),
      bad.map(p =>
        h(
          'p',
          { class: 'err' },
          `${p.s.name}: ${p.err}. ${p.at ? 'What it sent before may be out of date' : `Its ${live(p) ? 'calls' : 'reports'} are missing here`}. `,
          retry(p),
        ),
      ),
      now.parts
        .filter(p => p.partly && !p.err)
        .map(p =>
          h(
            'p',
            { class: 'err' },
            `${p.s.name}: a part of its answer did not arrive, so ${live(p) ? 'calls' : 'reports'} are missing here. `,
            retry(p),
          ),
        ),
      say(oldCopies(now.parts)),
      kept.length > 0 &&
        h(
          'p',
          { class: 'note' },
          kept.map(p =>
            now.days <= p.s.lag || p.s.coarse === 'month'
              ? `${p.s.name} publishes its reports ${p.s.late}. `
              : `${p.s.name} has nothing from the last ${spanName()} inside this circle. `,
          ),
          btn('Show the newest there is', older, 'sm'),
        ),
      parts.filter(p => p.moved && p.rows.length).map(p => h('p', { class: 'note' }, moved(p))),
      now.parts
        .filter(p => p.cut)
        .map(p =>
          h(
            'p',
            { class: 'note' },
            `${p.s.name} has more than this. Only the newest ${num(p.rows.length)} are shown; choose a smaller circle or a shorter time to see all.`,
          ),
        ),
      !now.busy &&
        !bare &&
        !parts.length &&
        h('p', { class: 'note' }, 'No list of reported crimes is known for this place, only emergency calls.'),
    );
    drawKinds(all, ringing);
    drawList(liveBox, 'live', ringing, feeds);
    drawList(list, 'crime', all, parts);
    drawFrom();
    if (bring && !now.busy && (!now.parts.length || wait.length < now.parts.length)) {
      bring = false;
      requestAnimationFrame(() => head.scrollIntoView({ block: 'start' }));
    }
  }
  /*
   * How many calls there were. Lists that know only of wildfires or crashes are called what they are: when they have nothing, that does not
   * mean that nobody has called for help.
   */
  function rung(heard, ringing, place, short) {
    const only = !heard.some(p => isFull(p.s)),
      n = ringing.length,
      reach = top(heard, p => reachOf(p.s));
    return [
      n ? h('b', plural(n, only ? 'report' : 'emergency call')) : only ? 'Nothing' : 'No emergency calls',
      only && ` about ${abouts(heard)}`,
      ` in the last ${top(heard, p => hoursOf(p.s))} hours`,
      heard.some(p => reachOf(p.s) > now.km)
        ? ` within ${reach} km. `
        : short
          ? '. '
          : ` ${place}${n ? '' : ` in what ${names(heard)} published`}. `,
    ];
  }
  const retry = p => btn('Try again', () => again(p), 'sm', { 'aria-label': `Try again: ${p.s.name}`, disabled: p.busy });
  /* A call is not a crime, so the two are not counted under the wrong name. */
  const counted = l => {
    const n = l.filter(r => r.s.calls).length;
    return !n
      ? plural(l.length, 'reported crime')
      : n < l.length
        ? `${plural(l.length - n, 'reported crime')} and ${plural(n, 'call to the police', 'calls to the police')}`
        : plural(n, 'call to the police', 'calls to the police');
  };
  const dates = l => {
    const a = l.reduce((x, y) => (y.when < x.when ? y : x)),
      b = l.reduce((x, y) => (y.when > x.when ? y : x)),
      [x, y] = [a, b].map(r => dated({ ...r, only: r.only || 'day' }, r.s.tz));
    return x === y ? `all from ${x}` : `from ${x} to ${y}`;
  };
  const moved = p =>
    p.moved === 'quiet'
      ? `${p.s.name} has nothing from the last ${spanName()} inside this circle. Shown are its newest reports here, ${dates(p.rows)}.`
      : p.s.coarse === 'month'
        ? `${p.s.name} publishes once a month, about ${Math.round(p.s.lag / 30)} months late. Shown is the newest there is, ${dates(p.rows)}.`
        : `Nothing from the last ${spanName()} is out yet, because ${p.s.name} publishes its reports ${p.s.late}. Shown is the newest there is, ${dates(p.rows)}.`;
  const nobody = () => [
    h(
      'p',
      { class: 'note' },
      'That is no sign of a safe place. It only means that no reports were found for it in a form this page can read. The nearest places with open data:',
    ),
    places(nearest(now.at)),
  ];
  function drawKinds(all, ringing) {
    const n = {},
      both = [...all, ...ringing];
    for (const r of all) for (const g of r.groups) n[g] = (n[g] || 0) + 1;
    pills(
      kinds,
      [
        ['', 'All', '', both.length],
        [...GUNS, both.filter(r => r.guns).length],
        [...FIRES, both.filter(r => r.fires).length],
        ...GROUPS.map(g => [...g.slice(0, 3), n[g[0]] || 0]),
        ['live', KIND.live, LIVE, ringing.length, true],
      ],
      now.only,
      id => {
        now.only = id;
        most = { crime: 40, live: 6 };
        dots(S, ['crime', 'crimelive']);
        draw();
      },
    );
  }
  const drawn = {}; // what the two lists show now
  function drawList(el, which, all, parts) {
    const rows = shown(which),
      byDate = which === 'live' || order === 'new',
      looks = [
        now.only,
        now.at,
        order,
        most[which],
        rows.length,
        all.length,
        ...parts.map(p => p.at),
        ...rows.slice(0, most[which]),
      ];
    // left alone when nothing in it has changed, so that no press on a line is lost
    if (drawn[which]?.length === looks.length && looks.every((x, i) => x === drawn[which][i])) return;
    drawn[which] = looks;
    if (!byDate) rows.sort((a, b) => a.k - b.k || b.when - a.when);
    const had = el.contains(document.activeElement) && document.activeElement.dataset.id;
    if (!rows.length)
      return set(
        el,
        which === 'crime' && all.length > 0 && now.only !== 'live' && h('p', { class: 'note' }, 'None of this kind here.'),
      );
    const quick = parts.filter(p => !p.s.hours),
      slow = parts.filter(p => p.s.hours && p.rows.length);
    set(
      el,
      h('h3', which === 'crime' ? KIND.crime : slow.length ? 'Calls of the last two days' : 'Latest emergency calls'),
      which === 'live' &&
        h(
          'p',
          { class: 'fine' },
          quick.length > 0 &&
            `${slow.length ? `${names(quick)}: calls` : 'Calls'} of the last 24 hours, looked up at ${clock(top(quick, p => p.at || 0))} your time and again every ${top(quick, p => p.s.every || EVERY / 6e4)} minutes. `,
          slow.map(p => `${p.s.name} publishes its calls ${p.s.late}. `),
        ),
      h(
        'ul',
        { class: 'list' },
        (which === 'crime' && byDate ? byDay : (l, f) => l.map(f))(rows.slice(0, most[which]), r =>
          line(r, {
            ring: which === 'live',
            color: which === 'live' ? LIVE : colour(r),
            open,
            says: r => [dated(r, r.s.tz), `${far(r.k)} away`, r.where, r.n && `${r.n} offences`],
          }),
        ),
      ),
      rows.length > most[which] &&
        btn(
          `Show more, ${num(rows.length - most[which])} left`,
          () => {
            const at = most[which];
            most[which] += 100;
            draw();
            el.querySelectorAll('.item')[at]?.focus();
          },
          'sm',
        ),
    );
    if (had) [...el.querySelectorAll('.item')].find(b => b.dataset.id === had)?.focus({ preventScroll: true });
  }
  async function open(r) {
    ctx.go([r.lon, r.lat], 16);
    await S.choose(r.s.kind === 'live' ? 'crimelive' : 'crime', r);
  }
  /* "12 daily work, such as patrols; 3 about somebody's health" */
  const reasons = p => {
    const l = WHY.filter(([k]) => p.why[k]);
    return l.map(([k, t]) => (l.length > 1 ? `${num(p.why[k])} ${t}` : t)).join('; ');
  };
  function drawFrom() {
    // of a neighbouring town that had nothing to say, only the name is of interest
    const nothing = p => p.at && !p.busy && !p.err && !p.rows.length && !p.lost && !p.kept,
      heard = now.parts.some(p => p.rows.length) ? now.parts.filter(p => !nothing(p)) : now.parts,
      others = now.parts.filter(p => !heard.includes(p));
    set(
      from,
      now.parts.length > 0 && [
        h('h3', 'Who publishes this'),
        h(
          'ul',
          { class: 'list' },
          heard.map(p =>
            h(
              'li',
              link(p.s.name, p.s.page),
              h(
                'div',
                { class: 's note' },
                `${kindOf(p.s)} for ${p.s.area}, published ${p.s.late}. `,
                p.busy && !p.at
                  ? 'Still answering…'
                  : p.err
                    ? 'Did not answer.'
                    : `${plural(p.rows.length, 'report')} ${reachOf(p.s) > now.km ? `within ${reachOf(p.s)} km, because a smaller circle would seldom hold any` : 'in this circle'}. `,
                p.lost > 0 && `${are(p.lost)} missing for want of a usable position or date. `,
                p.kept > 0 && `${are(p.kept)} left out here: ${reasons(p)}. `,
                p.rows.some(r => r.n) &&
                  'Several offences of one incident are one line and one dot here, named after the gravest of them. ',
                p.s.exact && 'Its addresses are rounded to the block here. ',
                p.s.note,
              ),
            ),
          ),
        ),
        others.length > 0 &&
          h(
            'p',
            { class: 's note' },
            `Also asked, because their area is near, but they have nothing in this circle: ${names(others)}.`,
          ),
      ],
      now.parts.length > 0 &&
        h(
          'p',
          { class: 'fine' },
          'These are reports, not convictions, and many things are never reported. Places are rounded to a block or street. How many dots there are says how much is reported and published, not how safe a street is: no dots does not mean safe.',
          h('br'),
          'This is no emergency service. In danger, call the emergency number of the place you are in.',
          h('br'),
          'The place you look for is sent to the publishers named here. Large cities are found in a built-in list; to find anything else, small towns too, what you type is sent to photon.komoot.io, or to nominatim.openstreetmap.org if that fails.',
        ),
    );
  }

  /* ---- put together ---- */
  visit(ctx);
  if (wide.on) {
    leave();
    wide.on = false;
    ctx.aside();
    dots(S, ['crime', 'crimelive', 'crimeareas']);
    if (!now.at) history.replaceState(null, '', '#/map/crime');
  }
  listen(p => {
    dots(S, p ? [live(p) ? 'crimelive' : 'crime'] : ['crime', 'crimelive']);
    draw();
  });
  /* a button for the place that was looked at in another part of the app since then */
  const there = h('span', { class: 'row' }),
    offer = () => {
      const p = here(),
        other = p && p.by !== 'crime' && !same(p, now.at);
      there.hidden = !other;
      // on a phone the board is left with the results in sight and the search above them, so it stands under their first line
      (compact() ? head : me).after(there);
      set(there, other && btn('Near ' + (p.own ? 'your location' : p.name), () => (p.own ? goOwn(p.lat, p.lon) : go(p))));
    };
  // all through the visit, also while the map is out of the page: this board is still here when the reader comes back
  ctx.signal.addEventListener('abort', onHere(offer));
  const el = h(
    'div',
    { class: 'crimeboard' },
    h('div', { class: 'row crimefind' }, box, me, middle),
    h(
      'div',
      { class: 'row' },
      oneOf('How far back', SPANS, now.days, v => change('days', v)),
      choice(
        'How far around',
        RADII.map(r => [r, `Within ${round(r)}`]),
        now.km,
        v => change('km', +v),
      ),
      choice(
        'Order of the list',
        [
          ['new', 'Newest first'],
          ['near', 'Closest first'],
        ],
        order,
        v => {
          put('crime.order', (order = v));
          if (now.at) draw();
        },
      ),
      head,
    ),
    out,
  );
  /* a phone was turned, a window made smaller, or the panels were hidden */
  const turned = () => {
    offer();
    if (el.isConnected && now.at) draw();
  };
  matchMedia(COMPACT).addEventListener('change', turned, { signal: ctx.signal });
  addEventListener('hb:sides', turned, { signal: ctx.signal });
  offer();
  // a visit without a place begins with the one that was looked at in another part of the app
  const elsewhere = () => {
      const p = here();
      return !now.at && p && !p.own ? p : null;
    },
    first = wish || inAddress() || elsewhere();
  // so does one that goes on after the reader was there and has not had a place yet
  const returned = () => el.isConnected && here()?.by !== 'crime' && elsewhere() && go(elsewhere());
  addEventListener('hb:shown', returned, { signal: ctx.signal });
  if (first && !same(first, now.at)) go(first);
  else if (now.at) {
    ring(ctx);
    resume();
    draw();
  } else
    set(
      out,
      h(
        'p',
        { class: 'note' },
        `Type a place to see the crimes and emergency calls that its police or city has published. ${plural(placesOf(isFull).length, 'area')} have such data today; everywhere else this page says so instead of showing an empty map.`,
      ),
      h(
        'div',
        btn('See what is happening now, everywhere', () => S.openBoard('now')),
      ),
    );
  return el;
}

/** The tab with the calls of the last hours, from everywhere. */
export function happening(ctx) {
  const { S, map } = ctx,
    head = h('p', { class: 'crimesum', role: 'status' }),
    kinds = h('div', { class: 'row crimekinds', role: 'group', 'aria-label': 'Show only one kind' }),
    words = h('div', { class: 'col crimesay' }),
    list = h('section', { 'aria-label': 'Happening now' }),
    from = h('section', { 'aria-label': 'Who publishes this' }),
    out = h('div', { class: 'col' });
  let where = '',
    most = 40,
    drawn = [],
    due = 0,
    patience = 0;
  const retry = p => btn('Try again', () => askAgain(p), 'sm', { 'aria-label': `Try again: ${p.s.name}`, disabled: p.busy }),
    newest = p => p.rows[0].when;
  function arrange() {
    const beside = !compact() && !S.el.classList.contains('sidehid');
    ctx.aside('Happening now', beside && list);
    if (where !== (where = beside ? 'beside' : 'here')) set(out, words, kinds, !beside && list, from);
  }
  function draw() {
    arrange();
    const all = recent(),
      rows = chosen(),
      { parts } = wide,
      wait = parts.filter(p => p.busy && !p.at && !p.err),
      late = missing(),
      bad = parts.filter(p => p.err),
      // a list that is renewed once a night has nothing from this hour, and that says nothing about its city
      daily = parts.filter(p => p.s.daily && p.rows.length),
      nightly = all.filter(r => r.s.daily).length,
      areas = l => and([...new Set(l.map(p => p.s.area))]),
      guns = all.filter(r => r.guns).length,
      fires = all.filter(r => r.fires).length,
      span = wide.hours === 1 ? 'hour' : `${wide.hours} hours`,
      l = [
        h('b', plural(all.length, 'emergency call')),
        ` in the last ${span} from ${plural(new Set(all.map(r => r.s.id)).size, 'service')}. `,
        nightly > 0 && `${num(nightly)} of them come from lists that are renewed only once a day. `,
        guns + fires > 0 && `${num(guns)} about guns or weapons, ${num(fires)} about fires or smoke. `,
        wait.length > 0 &&
          (late.length === wait.length && wait.length < 5
            ? `Complete except for ${areas(late)}, which ${late.length === 1 ? 'has' : 'have'} not answered yet.`
            : `Still waiting for ${num(wait.length)} more…`),
      ];
    // the names of those that take long come once they have taken long
    clearTimeout(patience);
    if (wait.length > late.length)
      patience = setTimeout(
        () => wide.on && el.isConnected && draw(),
        LONG - Date.now() + 100 + Math.max(...wait.map(p => p.tried)),
      );
    const text = h('p', l).textContent;
    if (text !== head.textContent) set(head, l);
    pills(
      kinds,
      [
        ['', 'All', '', all.length],
        [...GUNS, guns, true],
        [...FIRES, fires, true],
        ...GROUPS.map(g => [...g.slice(0, 3), all.filter(r => isOf(r, g[0])).length, true]),
      ],
      wide.only,
      id => {
        wide.only = id;
        most = 40;
        dots(S, ['crimelive']);
        draw();
      },
    );
    set(
      words,
      bad.map(p =>
        h(
          'p',
          { class: 'err' },
          `${p.s.name}: ${p.err}. ${p.at ? 'What it sent before may be out of date. ' : 'Its calls are missing here. '}`,
          p.rests && 'It was slow twice, so it is not asked again by itself. ',
          retry(p),
        ),
      ),
      parts
        .filter(p => p.partly && !p.err)
        .map(p =>
          h('p', { class: 'err' }, `${p.s.name}: a part of its answer did not arrive, so calls are missing here. `, retry(p)),
        ),
      parts
        .filter(p => p.rests && !p.err)
        .map(p => h('p', { class: 'note' }, `${p.s.name} was slow twice, so it is not asked again by itself. `, retry(p))),
      daily.length > 0 &&
        h(
          'p',
          { class: 'note' },
          `Renewed only once a day, so nothing newer is known there: ${daily.map(p => `${p.s.area}, ${p.s.about || 'police calls'} (newest ${ago(newest(p))})`).join('; ')}.`,
        ),
      say(oldCopies(parts)),
    );
    drawRows(rows);
    set(
      from,
      h('h3', 'Who publishes this'),
      h(
        'ul',
        { class: 'list' },
        parts.map(p =>
          h(
            'li',
            link(p.s.name, p.s.page),
            h(
              'div',
              { class: 's note' },
              `${p.s.area}, published ${p.s.late}. ${p.busy && !p.at ? 'Still answering…' : p.err ? 'Did not answer.' : `${p.rows.length ? `${plural(p.rows.length, 'call')}, the newest ${ago(newest(p))}` : 'No calls in the last 24 hours'}. `}`,
              p.s.note,
            ),
          ),
        ),
      ),
      h(
        'p',
        { class: 'fine' },
        'Only services that publish their calls live are here, so this is a handful of cities, states and countries and not the whole world. Somebody called for help, and it may have turned out to be something else. Calls about somebody’s health are left out. Places are rounded.',
        h('br'),
        'This is no emergency service. In danger, call the emergency number of the place you are in.',
      ),
    );
  }
  function drawRows(rows) {
    const looks = [wide.only, wide.hours, most, rows.length, ...rows.slice(0, most)];
    if (drawn.length === looks.length && looks.every((x, i) => x === drawn[i])) return;
    drawn = looks;
    const had = list.contains(document.activeElement) && document.activeElement.dataset.id;
    set(
      list,
      !rows.length && !wide.parts.some(p => p.busy) && h('p', { class: 'note' }, 'Nothing of this kind in this time.'),
      h(
        'ul',
        { class: 'list' },
        rows
          .slice(0, most)
          .map(r => line(r, { ring: true, color: colour(r), open, says: r => [ago(r.when), r.s.area, r.where] })),
      ),
      rows.length > most &&
        btn(
          `Show more, ${num(rows.length - most)} left`,
          () => {
            const at = most;
            most += 100;
            draw();
            list.querySelectorAll('.item')[at]?.focus();
          },
          'sm',
        ),
    );
    if (had) [...list.querySelectorAll('.item')].find(b => b.dataset.id === had)?.focus({ preventScroll: true });
  }
  async function open(r) {
    ctx.go([r.lon, r.lat], r.s.spot ? 11 : 14);
    await S.choose('crimelive', r);
  }

  visit(ctx);
  halt();
  listen(() => {});
  wide.on = true;
  history.replaceState(null, '', '#/map/crime/now');
  if (S.sel) S.select(null);
  if (map.getSource(RING)) drawer(map).drop(RING);
  dots(S, ['crime', 'crimelive'], true);
  dots(S, ['crimeareas']);
  // the answers come one by one; the map is drawn anew twice a second at most
  look(() => {
    if (!wide.on) return;
    draw();
    clearTimeout(due);
    due = setTimeout(() => wide.on && dots(S, ['crimelive']), 500);
  });
  draw();
  // most of these services are in North America
  S.ready.then(() => {
    const up = compact() ? map.getContainer().clientHeight * -0.22 : 0; // the sheet covers the lower part
    if (wide.on) map.flyTo({ center: [-95, 38], zoom: compact() ? 1.7 : 2.7, offset: [0, up], duration: 1200 });
  });
  const turned = () => wide.on && el.isConnected && draw();
  matchMedia(COMPACT).addEventListener('change', turned, { signal: ctx.signal });
  addEventListener('hb:sides', turned, { signal: ctx.signal });
  const el = h(
    'div',
    { class: 'crimeboard' },
    h(
      'div',
      { class: 'row' },
      oneOf('How far back', HOURS, wide.hours, v => {
        wide.hours = v;
        most = 40;
        dots(S, ['crimelive']);
        draw();
      }),
      head,
    ),
    out,
  );
  return el;
}

/** The tab with every place that has open data. */
export function areas(ctx) {
  visit(ctx);
  return h(
    'div',
    { class: 'col' },
    h(
      'p',
      { class: 'note' },
      'Official open data that this page can read by itself. Many places publish only yearly totals, or a map that other pages may not read. Where it says “Only”, nothing about crimes is known, only that kind of emergency.',
    ),
    table(
      [
        { t: 'Place', f: s => s.area, sort: s => s.area },
        { t: 'What', f: kindOf, sort: kindOf },
        { t: 'Published by', f: s => s.name, sort: s => s.name },
        { t: 'How late', f: s => s.late, sort: s => s.lag * 24 + (s.hours || 0) },
        { t: 'Data and terms', f: s => [link('Data', s.page), ', ', s.terms[1] ? link(s.terms[0], s.terms[1]) : s.terms[0]] },
      ],
      [...SOURCES].sort((a, b) => a.area.localeCompare(b.area) || a.kind.localeCompare(b.kind)),
      { label: 'Places with open data', onpick: s => ctx.S.openBoard('near', { name: s.area, lat: s.lat, lon: s.lon }) },
    ),
  );
}
