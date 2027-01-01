// The boards of the Crime section. "Near a place": type a place, and see what officials there have published around it. "Happening now": the
// calls of the last day from every service that publishes them live.
import {
  h,
  set,
  btn,
  link,
  table,
  num,
  plural,
  toast,
  ago,
  compact,
  COMPACT,
  debounce,
  fold,
  regionName,
  whileShown,
} from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { nearestCity } from '../core/geo.js';
import { fleeting, goHere, here, onHere } from '../core/here.js';
import { keepBtn } from '../core/keep.js';
import { placeBox } from '../core/placebox.js';
import { dist, imperial } from '../core/units.js';
import { drawer } from '../map/draw.js';
import { forCase } from '../map/send.js';
import { GROUPS, LIVE } from './groups.js';
import { KIND, details, far, kindOf } from './layer.js';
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
  lateness,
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
import { compare, compared, daysSaid, hourSaid, pictures, saveTable } from './trend.js';
import { translated } from './words.js';

const EVERY = 12e4, // ms between looks at the live calls; the feeds themselves change every few minutes
  RING = 'crime-ring',
  live = p => p.s.kind === 'live',
  round = n => (imperial() ? `${+(n / 1.609344).toFixed(1)} mi` : n < 1 ? `${n * 1000} m` : `${n} km`),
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
  /* The kinds in a word, for the pills of a phone. */
  SHORT = {
    guns: 'Guns',
    fires: 'Fires',
    violence: 'Violence',
    theft: 'Theft',
    damage: 'Damage',
    vehicles: 'Traffic',
    drugs: 'Disorder',
    other: 'Other',
    live: 'Calls',
  },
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
    strayed = true;
    if (map.getSource(RING)) drawer(map).drop(RING);
  });
}
/* Whether the map has shown something else since it showed the circle: another section, or "Happening now" with its look at a continent. */
let strayed = false;
/* Brings the circle into sight, for a new search or when the reader comes back to the list of a place. */
function circle(ctx, still) {
  strayed = false;
  ctx.circle([now.at.lon, now.at.lat], now.km, still);
}
let address = '#/map/crime'; // of the place that was looked for last, never of the reader's own position
/* The reader may go on to another part of the app while this one is still loading: then nothing of it is looked for or put into the bar. */
const inCrime = () => /^#\/map\/crime(?![^/])/.test(location.hash),
  inBar = a => inCrime() && history.replaceState(null, '', a);
/* Away from "Happening now": its calls leave the map, and the address names the place again. */
function narrow({ S, aside }) {
  if (!wide.on) return;
  leave();
  wide.on = false;
  aside();
  dots(S, ['crime', 'crimelive', 'crimeareas']);
  inBar(address);
}
/* Forgets the search, for when there is nothing to look for. */
function clear({ S, map, circle }) {
  halt();
  circle();
  address = '#/map/crime';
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
/*
 * Like set(), but leaves everything alone when it would look the same. The board is drawn with every answer that comes in, and a button
 * that is made anew under a finger loses the press. about: what the buttons act on; with other things they are made anew all the same.
 */
const acts = new WeakMap();
function renew(box, about, ...kids) {
  const next = h('div', kids),
    was = acts.get(box);
  acts.set(box, about);
  if (was?.length === about.length && about.every((x, i) => x === was[i]) && box.innerHTML === next.innerHTML) return;
  box.replaceChildren(...next.childNodes);
}
/** One line. ring: a call. says: what stands under the title. near: the name of the place it was looked for around. */
const line = (r, { ring, color, says, open, near }) =>
  h(
    'li',
    { class: 'crimeline' },
    h(
      'button',
      { type: 'button', class: 'item crimeitem', 'data-id': r.id, onclick: () => open(r) },
      h('i', { class: ring ? 'ringed' : '', style: { '--lc': color } }),
      h('span', { class: 't' }, r.what, r.detail && h('span', { class: 'more', lang: r.s.lang }, ` ${r.detail}`)),
      h('span', { class: 's' }, says(r).filter(Boolean).join(', ')),
    ),
    h(
      'span',
      { class: 'acts' },
      r.s.lang && r.detail && link('Translate', translated(r), { class: 'btn sm ghost' }),
      keepBtn(() => forCase({ ...details(r, near), by: r.s.name }, [r.lon, r.lat]), {
        label: ['Save', h('span', { class: 'vh' }, ` to case: ${r.what}`)],
        cls: 'sm ghost',
      }),
    ),
  );
/**
 * One line about everything that did not work, so that it does not push the calls off a phone; the rest stands in the list of publishers.
 * ask(p): asks one again. name(p): what a publisher is called.
 */
function trouble(parts, ask, name = p => p.s.name) {
  const bad = parts.filter(p => p.err),
    half = parts.filter(p => p.partly && !p.err),
    slow = parts.filter(p => p.rests && !p.err),
    all = [...bad, ...half, ...slow];
  if (!all.length) return null;
  const [p] = all,
    few = l => {
      const n = [...new Set(l.map(name))];
      return n.length > 4 ? `${n.slice(0, 3).join(', ')} and ${n.length - 3} more` : n.join(', ');
    },
    what = live(p) ? 'calls' : 'reports';
  return h(
    'p',
    { class: bad.length + half.length ? 'err' : 'note' },
    parts.length > 1 && all.length > 1
      ? [
          bad.length > 0 && `${num(bad.length)} of ${num(parts.length)} services did not answer (${few(bad)}). `,
          half.length > 0 &&
            `${num(half.length)} sent only a part of ${half.length === 1 ? 'its' : 'their'} answer (${few(half)}). `,
          slow.length > 0 &&
            `${num(slow.length)} ${slow.length === 1 ? 'was' : 'were'} slow twice and ${slow.length === 1 ? 'is' : 'are'} not asked again by itself (${few(slow)}). `,
          'Something is missing here. ',
        ]
      : p.err
        ? [
            // on a phone only that something is missing; why it is stands in the list of publishers
            `${p.s.name}${compact() ? '' : `: ${p.err}`}. ${p.at ? 'What it sent before may be out of date' : `Its ${what} are missing here`}. `,
            p.rests && 'It was slow twice, so it is not asked again by itself. ',
          ]
        : p.partly
          ? `${p.s.name}: a part of its answer did not arrive, so ${what} are missing here. `
          : `${p.s.name} was slow twice, so it is not asked again by itself. `,
    btn('Try again', () => all.forEach(ask), 'sm', {
      'aria-label': `Try again: ${[...new Set(all.map(p => p.s.name))].join(', ')}`,
      disabled: all.every(p => p.busy),
    }),
  );
}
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
  const had = el.contains(document.activeElement) && document.activeElement.dataset.id,
    small = compact(),
    at = el.scrollLeft;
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
            'aria-label': small && SHORT[id] ? `${name}, ${num(count)}` : null,
            style: { '--lc': color },
            'data-id': id,
            onclick: () => choose(only === id ? '' : id),
          },
          color && h('i'),
          (small && SHORT[id]) || name,
          h('span', { class: 'c' }, num(count)),
        ),
    ),
  );
  // the buttons are made anew; the row stays where it was pushed to, and the keyboard keeps its place on them
  el.scrollLeft = at;
  if (had != null && had !== false) el.querySelector(`[data-id="${had}"]`)?.focus({ preventScroll: true });
}
/** The short time under the heading of its day: "21:34", or nothing where only the day is published. */
const timeOnly = r => !r.only && write(r.when, 'clock', r.s.tz);

export function near(ctx, wish) {
  const { S } = ctx,
    head = h('p', { class: 'crimesum', role: 'status' }),
    words = h('div', { class: 'col crimesay' }),
    kinds = h('div', { class: 'row crimekinds', role: 'group', 'aria-label': 'Show only one kind' }),
    liveBox = h('section', { 'aria-label': KIND.live }),
    list = h('section', { 'aria-label': KIND.crime }),
    charts = h('div', { class: 'col' }),
    from = h('section', { 'aria-label': 'Who publishes this' }),
    lists = h('div', { class: 'crimelists' }, liveBox, list),
    out = h('div', { class: 'col' });
  /* On a computer the lists stand beside the map, where they are in sight; on a phone, or with the panels hidden, on the board. */
  let where = '';
  function arrange() {
    const beside = !compact() && !S.el.classList.contains('sidehid');
    ctx.aside(`Near ${now.at.name}`, beside && reports().length + calls().length > 0 && lists);
    // moved only when it has to be, so that nobody loses the place in the list
    if (where !== (where = beside ? 'beside' : 'here')) set(out, kinds, words, sieve, !beside && lists, trend, from);
  }
  /* A word to look for in the list, what else is chosen, and the list as a file. */
  const word = h('input', {
      type: 'search',
      placeholder: 'Only with this word',
      'aria-label': 'Show only reports with this word',
      oninput: debounce(() => pick('word', word.value.trim()), 250),
    }),
    picked = h('span', { class: 'row crimepicked', role: 'status' }),
    sieve = h(
      'div',
      { class: 'row crimesieve' },
      word,
      btn(
        'Save as a table',
        () => {
          const n = saveTable();
          toast(`${plural(n, 'line')} saved as a file for a table program.`);
        },
        'sm',
      ),
      picked,
    ),
    /* the pictures of the days and hours; on a phone they wait behind their title, so that the reports come first */
    trend = h(
      'details',
      {
        class: 'crimetrend',
        open: pref('crime.trend', !compact()),
        ontoggle: () => {
          if (trend.open !== pref('crime.trend', !compact())) put('crime.trend', trend.open);
          drawTrend();
        },
      },
      h('summary', 'How many, and when'),
      charts,
    );
  function pick(what, v) {
    if (now[what] === v) return;
    now[what] = v;
    most = { crime: 40, live: 6 };
    dots(S, ['crime', 'crimelive']);
    draw();
  }
  let most = { crime: 40, live: 6 }, // lines shown before "Show more"
    bring = false; // on a phone the search fills the sheet, so the results are brought into view once they are there
  addEventListener(
    'hashchange',
    () => {
      bring = false; // whoever has gone on meanwhile, such as back to the box for another place, is not taken to results that come late
      offer();
    },
    { signal: ctx.signal },
  );

  /* ---- what to look for ---- */
  function go(at, { keep } = {}) {
    if (ctx.signal.aborted) return; // the answer about the place came when another section of the map was open
    // a whole country has a middle, but nobody wants the crimes there
    if (at.country) return country(at);
    most = { crime: 40, live: 6 };
    now.only = now.word = now.day = now.hour = word.value = where = '';
    // the address holds the place, so that it can be kept or sent to somebody; never the reader's own position
    address = '#/map/crime';
    if (keep !== false)
      address += `/${at.lat.toFixed(4)},${at.lon.toFixed(4)}${/^the (middle|place) /.test(at.name) ? '' : `,${encodeURIComponent(at.name)}`}`;
    inBar(address);
    start({ at: { name: at.name, lat: at.lat, lon: at.lon } });
    // another part, and a case, know no middle of this map and no address: there the position is its name
    goHere({ ...at, own: keep === false, ...(fleeting(at.name) && keep !== false && { name: '' }) }, 'crime');
    if (compact()) {
      ctx.sheet('board'); // first, because the circle is fitted into what the sheet leaves free
      box.input.blur();
      bring = true;
    }
    circle(ctx);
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
        btn([s.area, k != null && h('small', dist(k, 0))], () => go({ name: s.area, lat: s.lat, lon: s.lon }), 'sm'),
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
        name: city && city.d < 25 ? `a spot near ${city.name}` : 'the middle of the map',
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
      now.day = ''; // the bar that was pressed may not be there any more
      if (!now.at) return;
      start({});
      if (key === 'km') circle(ctx);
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
    renew(
      words,
      [now.at, ...now.parts],
      bare && nobody(),
      trouble(now.parts, again),
      say(oldCopies(now.parts)),
      kept.length > 0 &&
        h(
          'p',
          { class: 'note' },
          kept.map(p =>
            now.days <= p.s.lag || p.s.coarse === 'month'
              ? `${p.s.name} publishes its reports with a delay: ${lateness(p, '')}. `
              : `${p.s.name} has nothing from the last ${spanName()} inside this circle. `,
          ),
          btn('Show the newest there is', older, 'sm'),
        ),
      parts.filter(p => p.moved && p.rows.length).map(p => h('p', { class: 'note' }, moved(p))),
      // a list that goes back less far than asked would look like a quiet place
      say(
        parts
          .filter(p => p.s.holds < now.days && p.at)
          .map(p => `The list of ${p.s.name} goes back only ${p.s.holds} days, so this is not all of the ${spanName()}.`)
          .join(' '),
      ),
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
    drawPicked(all.length + ringing.length);
    drawTrend();
    drawFrom();
    if (bring && !now.busy && (!now.parts.length || wait.length < now.parts.length)) {
      bring = false;
      requestAnimationFrame(() => head.scrollIntoView({ block: 'start' }));
    }
  }
  /*
   * How many calls there were. Lists that know only of wildfires or crashes are called what they are: when they have nothing, that does not
   * mean that nobody has called for help. Lists that are asked about a larger circle get a sentence of their own, or their circle would
   * seem to hold for all.
   */
  const rung = (heard, ringing, place, short) =>
    [...new Set(heard.map(p => reachOf(p.s)))]
      .sort((a, b) => a - b)
      .map(reach => {
        const l = heard.filter(p => reachOf(p.s) === reach);
        return within(reach, l, ringing.filter(r => l.some(p => p.s === r.s)).length, place, short);
      });
  function within(reach, heard, n, place, short) {
    const only = !heard.some(p => isFull(p.s));
    return [
      n ? h('b', plural(n, only ? 'report' : 'emergency call')) : only ? 'Nothing' : 'No emergency calls',
      only && ` about ${abouts(heard)}`,
      ` in the last ${top(heard, p => hoursOf(p.s))} hours`,
      reach > now.km ? ` within ${round(reach)}. ` : short ? '. ' : ` ${place}${n ? '' : ` in what ${names(heard)} published`}. `,
    ];
  }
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
        : `Nothing from the last ${spanName()} is out yet, because ${p.s.name} publishes its reports with a delay. Shown is the newest there is, ${dates(p.rows)}.`;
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
        pick('only', id);
      },
    );
  }
  /* What is chosen besides the kind, each with a way to take it back, and how many are left. */
  function drawPicked(all) {
    sieve.hidden = trend.hidden = !all;
    const left = shown('crime').length + shown('live').length,
      off = (what, text) =>
        btn([text, ' ', h('span', { 'aria-hidden': 'true' }, '×')], () => pick(what, ''), 'sm', {
          'aria-label': `Show all again, not only ${text}`,
        }),
      l = [now.day && off('day', daysSaid(now.day)), now.hour && off('hour', hourSaid(now.hour))],
      key = [now.day, now.hour, now.word, left, all].join();
    if (picked.dataset.k === key) return;
    picked.dataset.k = key;
    set(picked, l, (now.day || now.hour || now.word) && h('span', { class: 'note' }, `${num(left)} of ${num(all)}`));
  }
  let shownTrend = [], // what the pictures show now
    versus = null; // the comparison with the time before, and what it was made for
  function drawTrend() {
    if (!now.at) return;
    const wait = waiting().length > 0,
      looks = [
        now.at,
        now.km,
        now.days,
        now.only,
        now.word,
        now.day,
        now.hour,
        wait,
        versus?.text,
        ...now.parts.map(p => p.rows),
      ];
    if (!trend.open || (shownTrend.length === looks.length && looks.every((x, i) => x === shownTrend[i]))) return;
    shownTrend = looks;
    const key = [now.at.lat, now.at.lon, now.km, now.days, now.only, now.word, now.hour].join('|'),
      el = document.activeElement,
      was = charts.contains(el) &&
        el.dataset.k && [[...charts.querySelectorAll('.crimebars')].indexOf(el.parentNode), el.dataset.k];
    if (versus?.key !== key) versus = null;
    const images = pictures(pick);
    set(
      charts,
      images || h('p', { class: 'note' }, 'There are no reports with a date to draw.'),
      images &&
        h(
          'p',
          { class: 'note', role: 'status' },
          versus?.text ||
            btn(
              `Compare with the ${spanName()} before`,
              async e => {
                const b = e.currentTarget,
                  { signal } = ctx;
                b.disabled = true;
                b.textContent = 'Comparing…';
                const text = await compare(signal).then(compared, () => null);
                if (signal.aborted) return;
                versus = { key, text: h('span', text || 'The time before could not be looked up.') };
                drawTrend();
              },
              'sm',
              { disabled: wait },
            ),
        ),
    );
    if (was) charts.querySelectorAll('.crimebars')[was[0]]?.querySelector(`[data-k="${was[1]}"]`)?.focus({ preventScroll: true });
  }
  const drawn = {}; // what the two lists show now
  function drawList(el, which, all, parts) {
    const rows = shown(which),
      byDate = order === 'new',
      looks = [
        now.only,
        now.word,
        now.day,
        now.hour,
        now.at,
        imperial(),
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
        which === 'crime' &&
          all.length > 0 &&
          now.only !== 'live' &&
          h(
            'p',
            { class: 'note' },
            now.word || now.day || now.hour ? 'Nothing here fits what you chose.' : 'None of this kind here.',
          ),
      );
    const quick = parts.filter(p => !p.s.hours),
      slow = parts.filter(p => p.s.hours && p.rows.length);
    set(
      el,
      h(
        'h3',
        which === 'crime'
          ? KIND.crime
          : slow.length
            ? 'Calls of the last two days'
            : byDate
              ? 'Latest emergency calls'
              : KIND.live,
      ),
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
        (byDate ? byDay : (l, f) => l.map(f))(rows.slice(0, most[which]), r =>
          line(r, {
            ring: which === 'live',
            color: which === 'live' ? LIVE : colour(r),
            open,
            near: now.at.name,
            says: r => [
              byDate ? timeOnly(r) : dated(r, r.s.tz),
              `${far(r.k)} away`,
              r.where,
              r.n && `${r.n} offences`,
              r.calls && `${r.calls} calls`,
            ],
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
      others = now.parts.filter(p => !heard.includes(p)),
      several = now.parts.filter(p => p.err).length > 1,
      retry = p => btn('Try again', () => again(p), 'sm', { 'aria-label': `Try again: ${p.s.name}`, disabled: p.busy });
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
                `${kindOf(p.s)} for ${p.s.area}, ${lateness(p)}. `,
                p.busy && !p.at
                  ? 'Still answering…'
                  : p.err
                    ? [`${p.err}. `, several && retry(p)]
                    : `${plural(p.rows.length, 'report')} ${reachOf(p.s) > now.km ? `within ${round(reachOf(p.s))}, because a smaller circle would seldom hold any` : 'in this circle'}. `,
                p.s.holds < 90 && `This list goes back only ${p.s.holds} days. `,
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
          'Times are on the clock of the place. This is no emergency service. In danger, call the emergency number of the place you are in.',
          h('br'),
          'The place you look for is sent to the publishers named here. Large cities are found in a built-in list; to find anything else, small towns too, what you type is sent to photon.komoot.io, or to nominatim.openstreetmap.org if that fails.',
        ),
    );
  }

  /* ---- put together ---- */
  visit(ctx);
  narrow(ctx);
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
      // on a phone the board is left with the results in sight and the search above them, so it stands under their first line, unless
      // the reader was led to the search
      (compact() && location.hash !== '#/map/crime/near' ? head : me).after(there);
      set(there, other && btn('Near ' + (p.own ? 'your location' : p.name), () => (p.own ? goOwn(p.lat, p.lon) : go(p))));
    };
  // all through the visit, also while the map is out of the page: this board is still here when the reader comes back
  ctx.signal.addEventListener('abort', onHere(offer));
  const around = choice(
    'How far around',
    RADII.map(r => [r, `Within ${round(r)}`]),
    now.km,
    v => change('km', +v),
  );
  // kilometres or miles, chosen anew in Settings
  addEventListener(
    'hb:units',
    () => {
      for (const o of around.options) o.textContent = `Within ${round(+o.value)}`;
      if (now.at) draw();
    },
    { signal: ctx.signal },
  );
  const el = h(
    'div',
    { class: 'crimeboard' },
    h('div', { class: 'row crimefind' }, box, me, middle),
    h(
      'div',
      { class: 'row' },
      oneOf('How far back', SPANS, now.days, v => change('days', v)),
      around,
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
    first = wish || inAddress() || elsewhere(),
    since = Date.now(),
    away = !(S.el.isConnected && inCrime());
  let late = away && first && !same(first, now.at) ? first : null; // it waits until the reader comes back
  // so does one that goes on after the reader was there and has not had a place yet
  const returned = () => {
    if (!el.isConnected) return;
    const p = here(),
      chosen = p?.by !== 'crime' && p?.at > since, // something newer, meanwhile
      next = inAddress() || (!chosen && late) || (p?.by !== 'crime' && elsewhere());
    late = null;
    if (next && !same(next, now.at)) go(next);
  };
  addEventListener('hb:shown', returned, { signal: ctx.signal });
  if (first && !away && !same(first, now.at)) go(first);
  else if (now.at) {
    ring(ctx);
    if (strayed) circle(ctx, true);
    resume();
    draw();
  } else
    set(
      out,
      h(
        'p',
        { class: 'note' },
        `Type a place to see the crimes and emergency calls that its police or city has published. ${plural(placesOf().length, 'place')} have such data today, see Covered places; everywhere else this page says so instead of showing an empty map.`,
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
    notes = h('div', { class: 'col' }), // what need not be read before the calls
    list = h('section', { 'aria-label': 'Happening now' }),
    from = h('section', { 'aria-label': 'Who publishes this' }),
    out = h('div', { class: 'col' });
  let where = '',
    most = 40,
    drawn = [],
    due = 0,
    patience = 0;
  const newest = p => p.rows[0].when;
  function arrange() {
    const beside = !compact() && !S.el.classList.contains('sidehid');
    ctx.aside('Happening now', beside && list);
    if (where !== (where = beside ? 'beside' : 'here')) set(out, kinds, words, !beside && list, notes, from);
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
        // a phone has room for the calls only when this is short; the buttons below hold the same numbers
        !compact() && nightly > 0 && `${num(nightly)} of them come from lists that are renewed only once a day. `,
        !compact() && guns + fires > 0 && `${num(guns)} about guns or weapons, ${num(fires)} about fires or smoke. `,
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
    renew(
      words,
      parts,
      trouble(parts, askAgain, p => p.s.area),
    );
    set(
      notes,
      daily.length > 0 &&
        h(
          'p',
          { class: 'note' },
          `Renewed only once a day, so nothing newer is known there: ${daily.map(p => `${p.s.area}, ${p.s.about || 'police calls'} (newest ${ago(newest(p))})`).join('; ')}.`,
        ),
      say(oldCopies(parts)),
    );
    drawRows(rows);
    renew(
      from,
      parts,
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
              `${p.s.area}, published ${p.s.late}. ${p.busy && !p.at ? 'Still answering…' : p.err ? `${p.err}. ` : `${p.rows.length ? `${plural(p.rows.length, 'call')}, the newest ${ago(newest(p))}` : 'No calls in the last 24 hours'}. `}`,
              p.err &&
                bad.length > 1 &&
                btn('Try again', () => askAgain(p), 'sm', { 'aria-label': `Try again: ${p.s.name}`, disabled: p.busy }),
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
        rows.slice(0, most).map(r =>
          line(r, {
            ring: true,
            color: colour(r),
            open,
            says: r => [ago(r.when), !r.only && `${timeOnly(r)} there`, r.s.area, r.where, r.calls && `${r.calls} calls`],
          }),
        ),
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
  strayed = true;
  ctx.circle();
  inBar('#/map/crime/now');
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
  // Most of these services are in the United States. On a phone all of it lies above the board: from north to south it takes up
  // 34 pixels at zoom 0, and twice as many with every step.
  const afar = () => {
    if (!compact()) return 2.7;
    const { top, bottom } = S.covered();
    return Math.min(1.7, Math.log2(Math.max(60, (map.getContainer().clientHeight - top - bottom) * 0.94) / 34));
  };
  S.ready.then(() => wide.on && ctx.look([-95, 39.5], afar));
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
  narrow(ctx); // its dots are what the list is about
  const open = s => ctx.S.openBoard('near', { name: s.area, lat: s.lat, lon: s.lon }),
    terms = s => (s.terms[1] ? link(s.terms[0], s.terms[1]) : s.terms[0]),
    land = s => regionName(s.land || s.cc),
    sorted = [...SOURCES].sort((a, b) => a.area.localeCompare(b.area) || a.kind.localeCompare(b.kind)),
    lands = [...new Set(sorted.map(land))].sort(),
    places = placesOf().length,
    words = new Map(sorted.map(s => [s, fold([s.area, land(s), kindOf(s), s.name].join(' '))])),
    out = h('div', { class: 'col' }),
    found = h('p', { class: 'note', role: 'status' }),
    find = h('input', {
      type: 'search',
      placeholder: 'Find a place',
      'aria-label': 'Find a covered place',
      oninput: debounce(() => draw(), 150),
    });
  /* On a phone a table would cut off its last columns, so every list is a card there, under the name of its country. */
  const cards = l =>
      lands.map(c => {
        const here = l.filter(s => land(s) === c);
        return (
          here.length > 0 &&
          h(
            'section',
            { 'aria-label': c },
            h('h3', `${c}, ${plural(here.length, 'list')}`),
            h(
              'ul',
              { class: 'list crimeplaces' },
              here.map(s =>
                h(
                  'li',
                  h(
                    'button',
                    { type: 'button', class: 'item', onclick: () => open(s) },
                    h('span', { class: 't' }, s.area),
                    h('span', { class: 's' }, `${kindOf(s)}, published ${s.late}, by ${s.name}`),
                  ),
                  h(
                    'div',
                    { class: 'row' },
                    link('Data', s.page, { class: 'btn sm', 'aria-label': `Data: ${s.name}` }),
                    s.terms[1]
                      ? link(['Terms: ', s.terms[0]], s.terms[1], { class: 'btn sm' })
                      : h('span', { class: 'fine' }, `Terms: ${s.terms[0]}`),
                  ),
                ),
              ),
            ),
          )
        );
      }),
    rows = l =>
      table(
        [
          { t: 'Place', f: s => s.area, sort: s => s.area },
          { t: 'Country', f: land, sort: land },
          { t: 'What', f: kindOf, sort: kindOf },
          { t: 'Published by', f: s => s.name, sort: s => s.name },
          { t: 'How late', f: s => s.late, sort: s => s.lag * 24 + (s.hours || 0) },
          { t: 'Data and terms', f: s => [link('Data', s.page), ', ', terms(s)] },
        ],
        l,
        { label: 'Places with open data', onpick: open },
      );
  function draw() {
    const q = fold(find.value.trim()).split(/\s+/),
      l = sorted.filter(s => q.every(w => words.get(s).includes(w)));
    set(
      found,
      l.length === sorted.length
        ? `${plural(places, 'place')} in ${plural(lands.length, 'country', 'countries')}, with ${num(sorted.length)} lists: some places publish both crimes and calls, and ${num(sorted.filter(s => s.reach > 3000).length)} lists are about a whole country.`
        : l.length
          ? `${plural(l.length, 'list')} found.`
          : 'No covered place has this in its name. Most places publish nothing that this page can read.',
    );
    set(out, l.length > 0 && (compact() ? cards(l) : rows(l)));
  }
  matchMedia(COMPACT).addEventListener('change', draw, { signal: ctx.signal });
  draw();
  return h(
    'div',
    { class: 'crimeboard' },
    h(
      'p',
      { class: 'note' },
      'Official open data that this page can read by itself. Many places publish only yearly totals, or a map that other pages may not read. Where it says “Only”, nothing about crimes is known, only that kind of emergency.',
    ),
    h('div', { class: 'row' }, find, found),
    out,
  );
}
