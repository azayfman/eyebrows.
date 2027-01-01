// Astro: the solar system, the night sky from a place, and pictures of deep space.
import {
  COMPACT,
  add,
  btn,
  compact,
  day,
  facts,
  h,
  link,
  nextId,
  num,
  panel,
  set,
  spinner,
  table,
  tabs,
  toDate,
  toast,
  when,
  whileShown,
  zoneName,
} from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { findPlaces, notAName } from '../core/geo.js';
import { goHere, here, onHere } from '../core/here.js';
import { read } from './address.js';
import { cometEvents, lapOf } from './comets.js';
import { story } from './craft.js';
import * as E from './ephem.js';
import { events, launchEvents, riseSet, sunCovered } from './events.js';
import { local, plain, told } from './lengths.js';
import * as O from './objects.js';
import { pictures, skyPicture } from './pictures.js';
import { RANGE, view } from './view.js';

const DAY = 864e5,
  D = O.D,
  SPEEDS = [
    [1, 'Real time'],
    [60, '1 min a second'],
    [600, '10 min a second'],
    [3600, '1 hour a second'],
    [86400, '1 day a second'],
    [604800, '1 week a second'],
    [2629800, '1 month a second'],
    [31557600, '1 year a second'],
  ],
  LISTS = {
    solar: [
      ['planets', 'Planets'],
      ['craft', 'Missions'],
      ['asteroids', 'Asteroids'],
      ['comets', 'Comets'],
      ['saved', 'Saved'],
    ],
    sky: [
      ['bodies', 'Planets'],
      ['comets', 'Comets'],
      ['stars', 'Stars'],
      ['deep', 'Deep sky'],
      ['saved', 'Saved'],
    ],
    deep: [
      ['deep', 'Deep sky'],
      ['saved', 'Saved'],
    ],
    universe: [], // has lists of its own
  },
  NEEDS = { craft: 'craft', asteroids: 'asteroids', comets: 'comets', bodies: 'sats', stars: 'sky', deep: 'sky' }, // the file behind each list
  TITLE = { solar: 'Solar system', universe: 'Universe', sky: 'Night sky', deep: 'Deep space' },
  HINT = {
    solar:
      'Picture of the solar system. Arrow keys turn it, plus and minus zoom, Home shows all of it, Escape clears the selection.',
    sky: 'Picture of the night sky. Arrow keys look around, plus and minus zoom, Home looks south, Escape clears the selection.',
  },
  ALSO = ' Everything in the picture can also be chosen from the lists beside it.';
/** A distance: kilometres near the Earth, and AU further out, where told() in lengths.js puts the kilometres or miles beside it. */
const au = v => (v < 0.02 ? `${num(+(v * E.AU).toPrecision(4))} km` : `${v.toFixed(3)} AU`);
const light = v => {
  const min = v * 8.316746;
  return min < 1.5
    ? (min * 60).toFixed(1) + ' seconds'
    : min < 90
      ? min.toFixed(0) + ' minutes'
      : (min / 60).toFixed(1) + ' hours';
};
const DIRECTION = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'],
  towards = z => DIRECTION[Math.round(z / 45) % 8];
/** The time of day of a moment given as d (see ephem.js), on this device's clock. */
const hour = d => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(E.time(d));
/** The value of a date and time field for a moment, on this device's clock. */
const field = t => {
  const d = new Date(t),
    p = (n, k = 2) => String(n).padStart(k, '0');
  return `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
/** A date field as a moment, or null with a message when it cannot be used. */
function readDate(v, tell = toast) {
  const year = +/^(\d+)-/.exec(v)?.[1];
  if (!year) return (tell('Fill in the whole date first.'), null);
  const t = toDate(v).getTime();
  if (year > 3000 || year < 1000 || !(t >= RANGE[0] && t <= RANGE[1])) return (tell('Choose a year from 1000 to 3000.'), null);
  return t;
}

/** A small clock face. */
const sign = () =>
  h(
    'svg:svg',
    { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'timesign' },
    h('svg:path', {
      d: 'M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 0 1 0-17M12 7.5V12l3.2 2',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.7,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
  );
const GREENWICH = { name: 'Greenwich', lat: 51.48, lon: 0 };
/** The place in an address such as #/astro/sky/41.8781,-87.6298,Chicago, or null. The address then forgets it, so that Back does not set it again. */
function inAddress() {
  const [la, lo, ...name] = (location.hash.split('/')[3] || '').split(',');
  if (!la || !lo || !(Math.abs(+la) <= 90) || !(Math.abs(+lo) <= 180)) return null;
  history.replaceState(null, '', location.hash.split('/').slice(0, 3).join('/'));
  try {
    return { lat: +la, lon: +lo, name: decodeURIComponent(name.join(',')).slice(0, 80) || `${la}, ${lo}` };
  } catch {
    return null;
  }
}
/** The place that somebody looks at in another part of the app, or null. */
const elsewhere = () =>
  here() ? { name: here().own ? 'My location' : here().name, lat: here().lat, lon: here().lon, own: here().own } : null;

export async function astro() {
  const S = {
    mode: pref('astro.mode', 'solar'),
    t: Date.now(),
    live: true, // follows the clock
    rate: 1,
    play: true,
    sel: null,
    focus: 'sun',
    yaw: 0.6,
    pitch: 0.62,
    zoom: 1,
    pan: [0, 0],
    easy: pref('astro.easy', true),
    show: {
      orbits: true,
      names: true,
      moons: true,
      pluto: true,
      craft: true,
      paths: false,
      rocks: false,
      comets: true,
      ...pref('astro.show', {}),
    },
    tab: 'planets',
    az: 180,
    alt: 28,
    fov: 95,
    // one's own place, or what one looks at on the map, until a place has been chosen here
    place: pref('home', null) || elsewhere() || GREENWICH,
    sky: { way: true, lines: true, names: true, deep: true, comets: true, stations: true, grid: false, ...pref('astro.sky', {}) },
  };
  if (!LISTS[S.mode]) S.mode = 'solar';
  const pic = view(S, {
    onpick: id => select(id),
    onend: () => {
      toast('The calendar here runs from the year 1000 to 3000.');
      sync();
      refresh();
    },
  });

  /* ---- frame of the page ---- */
  const bar = h('div', { class: 'viewtabs', role: 'group', 'aria-label': 'What to look at' }),
    notice = h('div', { class: 'skynote', role: 'status', hidden: true }),
    deep = h('div', { class: 'gall', hidden: true }),
    tools = h('div', { class: 'skytools', role: 'group', 'aria-label': 'Time' }),
    stage = h('div', { class: 'stage' }, pic.cv, deep),
    box = h('div', { class: 'sky' }, bar, notice, stage, tools),
    left = h('div', { class: 'col' }),
    selB = h('div'),
    dateB = h('div'),
    selP = panel('Selected', selB, { id: 'asel', cls: 'chosen' }),
    dateP = panel('Dates', dateB, { id: 'adates', cls: 'dates' }),
    right = h('div', { class: 'col scrollcol' }, selP, dateP),
    el = h('div', { class: 'astro' }, left, box, right);

  /* ---- time ---- */
  const small = matchMedia(COMPACT),
    clock = h('span', { class: 'mono clock' }),
    pace = h('span', { class: 'fine pace' }), // only when it is not simply now
    controls = h('div', { class: 'timeparts', id: nextId() }),
    /** Shows the date, and folds the controls away. In the universe they are folded until somebody wants them. */
    headB = btn(
      [sign(), h('span', { class: 'timeword' }, 'Time'), clock, pace],
      () => {
        put('astro.time', { ...pref('astro.time', {}), [S.mode === 'universe' ? 'universe' : 'else']: !!controls.hidden });
        fold();
      },
      'sm timehead',
      { 'aria-controls': controls.id, title: 'Show or hide the time controls' },
    ),
    playB = btn(
      'Pause',
      () => {
        S.play = !S.play;
        S.live = false;
        sync();
      },
      'sm',
    ),
    run = () => {
      S.live = false;
      S.play = true;
      sync();
    },
    speed = h(
      'select',
      {
        'aria-label': 'Speed',
        onchange: () => {
          S.rate = Math.sign(S.rate) * speed.value;
          run();
        },
      },
      SPEEDS.map(([v, n]) => h('option', { value: v }, n)),
    ),
    backB = btn(
      'Run time backwards',
      () => {
        S.rate = -S.rate;
        if (Math.abs(S.rate) === 1) S.rate *= 86400; // a clock running backwards in real time shows nothing
        run();
      },
      'sm',
    ),
    range = h('input', {
      type: 'range',
      min: -3653,
      max: 3653,
      step: 1,
      'aria-label': 'Move up to ten years either way',
      oninput: () => setT(Date.now() + range.value * DAY),
    }),
    pickDate = h('input', {
      type: 'datetime-local',
      'aria-label': 'Date and time to show',
      min: '1000-01-02T00:00',
      max: '3000-12-30T00:00',
    }),
    nowB = btn(
      'Now',
      () => {
        Object.assign(S, { live: true, play: true, rate: 1, t: Date.now() });
        written = pickDate.value;
        sync();
        refresh();
      },
      'sm',
    );
  /** An hour, a day or a month on or back. A month later is the same day of the month, or its last one. */
  const step = (what, by) => {
    const x = new Date(S.t);
    if (what === 'hour') return setT(S.t + by * 36e5);
    if (what === 'day') return setT(x.setDate(x.getDate() + by));
    const n = x.getDate();
    x.setDate(1);
    x.setMonth(x.getMonth() + by);
    setT(x.setDate(Math.min(n, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())));
  };
  const stepB = (what, by, short) =>
    btn(`${by < 0 ? '−' : '+'}1 ${short}`, () => step(what, by), 'sm', {
      'aria-label': `One ${what} ${by < 0 ? 'back' : 'on'}`,
    });
  add(tools, [headB, nowB, controls]);
  add(controls, [
    h(
      'div',
      { class: 'steps', role: 'group', 'aria-label': 'Step by step' },
      stepB('month', -1, 'month'),
      stepB('day', -1, 'day'),
      stepB('hour', -1, 'hour'),
      stepB('hour', 1, 'hour'),
      stepB('day', 1, 'day'),
      stepB('month', 1, 'month'),
    ),
    playB,
    speed,
    backB,
    h('span', { class: 'slide' }, h('span', { class: 'fine' }, '−10 y'), range, h('span', { class: 'fine' }, '+10 y')),
    h(
      'form',
      {
        class: 'row nowrap',
        novalidate: true, // the message below says more than the browser's own
        onsubmit: e => {
          e.preventDefault();
          const t = readDate(pickDate.value);
          if (t == null) return;
          pickDate.blur();
          setT(t);
        },
      },
      pickDate,
      btn('Go to date', null, 'sm', { type: 'submit' }),
    ),
  ]);
  /**
   * On a phone the controls stand in a panel inside the picture of the universe, because what is below the picture is outside of the
   * screen there. box: that panel, or nothing to have them back in the bar.
   */
  function seat(box) {
    if (box) {
      controls.hidden = false;
      set(box, h('p', { class: 'utimenow' }, clock, pace, nowB), controls);
    } else if (!tools.contains(controls)) {
      add(headB, [clock, pace]);
      add(tools, [nowB, controls]);
    }
    tools.hidden = S.mode === 'deep' || (S.mode === 'universe' && small.matches);
    fold();
  }
  small.addEventListener('change', () => seat(small.matches && controls.closest('.ubody')));
  function fold() {
    const open = pref('astro.time', {})[S.mode === 'universe' ? 'universe' : 'else'] ?? S.mode !== 'universe';
    controls.hidden = !open && tools.contains(controls); // in a panel of the universe they are never folded
    headB.setAttribute('aria-expanded', open);
    showTime();
  }
  // What the date field held when it was last filled in here. Anything else has been typed: it stays until it is used, also while the
  // press on the button is still on its way.
  let written = '';
  /** The controls show the state. They are never rebuilt, so the keyboard stays where it is. */
  function sync() {
    playB.textContent = S.play ? 'Pause' : 'Play';
    backB.setAttribute('aria-pressed', S.rate < 0);
    nowB.setAttribute('aria-pressed', S.live);
    speed.value = Math.abs(S.rate);
    showTime();
    pic.redraw();
  }
  function showTime() {
    clock.textContent = when(S.t, true);
    nowB.setAttribute('aria-pressed', S.live); // a tour of the universe can set another time
    nowB.hidden = S.live && !!controls.hidden;
    const how = S.live
      ? ''
      : !S.play
        ? 'Stopped'
        : SPEEDS.find(x => x[0] === Math.abs(S.rate))?.[1] + (S.rate < 0 ? ', backwards' : '');
    if (pace.textContent !== how) pace.textContent = how;
    const off = (S.t - Date.now()) / DAY;
    if (Math.abs(range.value - off) >= 0.5) range.value = off;
    range.setAttribute('aria-valuetext', day(S.t));
    if (document.activeElement === pickDate || (pickDate.value && pickDate.value !== written)) return;
    pickDate.value = field(S.t);
    written = pickDate.value;
  }
  addEventListener('hb:shown', () => showFacts()); // the units may have been chosen on another screen
  function setT(t) {
    S.t = Math.max(RANGE[0], Math.min(RANGE[1], +t));
    S.live = false;
    written = pickDate.value;
    sync();
    refresh();
  }
  /** Everything outside the picture that depends on the time. Slower than the picture, which matters while a slider is moved. */
  let last = 0,
    late;
  function refresh() {
    clearTimeout(late);
    const wait = last + 200 - Date.now();
    if (wait > 0) return void (late = setTimeout(refresh, wait));
    last = Date.now();
    showFacts();
    showUp();
    showCompare();
    showEvents();
    showNear();
    showPasses();
    freshComets();
  }
  // kilometres or miles: chosen in Settings while this stands there
  addEventListener('hb:units', () => {
    fill(true);
    showCompare();
    eventKey = '';
    showEvents(true);
    showNear(true);
    sayNote(); // only the words: a button beside them may have the keyboard
    showFacts();
  });
  let shownAt = 0;
  whileShown(el, 250, () => {
    if (!S.play) return;
    // the picture draws itself while time runs fast; the clock and the lists must go on even when it is scrolled away
    pic.tick();
    const now = Date.now();
    if (S.live && now - shownAt < 1000) return;
    if (S.live) pic.redraw();
    showTime();
    if (now - shownAt < 1000 || S.mode === 'universe') return;
    shownAt = now;
    refresh();
  });

  /* ---- top buttons ---- */
  const modeB = Object.entries(TITLE).map(([id, n]) => [id, btn(n, () => mode(id), 'sm')]),
    solarOnly = [btn('Overview', pic.overview, 'sm'), btn('From above', pic.above, 'sm')],
    zoomB = [
      btn('+', () => pic.zoom(1.4), 'sm', { 'aria-label': 'Closer' }),
      btn('−', () => pic.zoom(1 / 1.4), 'sm', { 'aria-label': 'Further' }),
    ],
    fullB =
      document.fullscreenEnabled &&
      btn('Full screen', () => (document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen()), 'sm fullb');
  if (fullB)
    document.addEventListener('fullscreenchange', () => {
      fullB.textContent = document.fullscreenElement === box ? 'Leave full screen' : 'Full screen';
    });
  add(bar, [modeB.map(b => b[1]), h('span', { class: 'grow' }), solarOnly, zoomB, fullB]);
  function mode(m) {
    S.mode = m;
    put('astro.mode', m);
    // an address of another tab would lead there when the page is loaded again, and a press on the same link would do nothing
    if (opened && /^#\/astro\/\w/.test(location.hash) && location.hash.split('/')[2] !== m)
      history.replaceState(null, '', '#/astro/' + m);
    modeB.forEach(([id, b]) => b.setAttribute('aria-pressed', id === m));
    solarOnly.forEach(b => (b.hidden = m !== 'solar'));
    zoomB.forEach(b => (b.hidden = m === 'deep' || m === 'universe'));
    deep.hidden = m !== 'deep';
    pic.cv.hidden = m === 'deep' || m === 'universe';
    seat(m === 'universe' && controls.closest('.ubody'));
    if (HINT[m]) pic.cv.setAttribute('aria-label', HINT[m] + ALSO);
    // the universe fills the screen and has lists of its own
    el.classList.toggle('whole', m === 'universe');
    if (m !== 'universe') {
      sideBar();
      refresh(); // the time may have moved on in the universe
    }
    if (m === 'deep') gallery();
    if (m === 'sky' && !D.ready.sats && !wait.sats) fetchFile('sats');
    space(m === 'universe');
    pic.redraw();
  }
  /* ---- the universe: loaded when it is opened for the first time ---- */
  let opened = false, // an address has been asked for; until then it must not be touched
    uni,
    wanted,
    onLeave; // called when one leaves the universe
  async function space(yes) {
    if (!yes) onLeave?.();
    if (uni) {
      const u = await uni.catch(() => null);
      if (u) {
        u.el.hidden = !(yes && S.mode === 'universe');
        u.play(!u.el.hidden);
        // an address that the universe wrote itself, come back to or loaded again, leads to where one was and not to the thing anew
        if (wanted && !u.el.hidden) u.open(wanted, !!history.state?.universe);
        wanted = null;
        return;
      }
      stage.querySelector('.universe')?.remove();
      uni = null;
    }
    if (!yes) return;
    const wait = h('div', { class: 'universe' }, h('div', { class: 'uwait' }, spinner('Opening the universe…')));
    stage.append(wait);
    uni = import('../universe/universe.js').then(m =>
      m.universe(S, { say: toast, tick: pic.tick, time: seat, back: (id, to = 'solar') => (mode(to), select(id), go(id)) }),
    );
    try {
      const u = await uni;
      wait.replaceWith(u.el);
      return space(S.mode === 'universe');
    } catch (e) {
      console.error(e);
      set(
        wait,
        h(
          'div',
          { class: 'uwait' },
          h(
            'p',
            { class: 'note' },
            /webgl|context/i.test(e.message)
              ? 'This browser cannot draw in 3D right now. Another tab may use too much of it, or it is switched off. '
              : `The universe could not be opened: ${e.message} `,
            btn('Try again', () => space(S.mode === 'universe'), 'sm'),
          ),
        ),
      );
    }
  }

  /** Shows an event of the calendar in the universe. t: its moment. */
  async function watch(e, t) {
    wanted = null;
    setT(t);
    mode('universe');
    toPicture();
    const [u, W] = await Promise.all([uni.catch(() => null), import('../universe/watch.js')]).catch(() => []);
    if (!W) return toast('This part could not be loaded. Look at your connection and try again.');
    if (u && S.mode === 'universe') W.watch(u, e, E.days(t), () => (sync(), refresh()));
  }
  const watchB = (e, t, what, words = 'Watch in the Universe') =>
    btn(words, () => watch(e, t), 'sm', { 'aria-label': `Watch in the Universe: ${what}`, title: 'Watch in the Universe' });

  /* ---- files ---- */
  const wait = {};
  function fetchFile(id) {
    wait[id] = true;
    tell();
    return O.load(id).then(() => {
      wait[id] = false;
      tell();
      fill();
      if (id === 'sky' && !deep.hidden) gallery();
      if (id === 'asteroids') showNear();
      if (id === 'sats') showPasses();
      if (id === 'comets' || id === 'launches') {
        parts.clear(); // the calendar was made without them
        showEvents();
      }
      if (S.sel) showFacts();
      pic.redraw();
    });
  }
  const again = id => btn('Try again', () => fetchFile(id), 'sm'),
    problem = id => [`${O.FILES[id]} could not be loaded: ${D.failed[id]} `, again(id)];
  /** What is missing, above the picture. The rest goes on working. */
  function tell() {
    const l = Object.keys(D.failed).filter(id => id !== 'launches'); // the calendar says that one where it belongs
    notice.hidden = !l.length;
    set(
      notice,
      l.map(id => h('p', problem(id))),
    );
  }

  /* ---- left: lists ---- */
  const saved = () => pref('astro.saved', []),
    search = h('input', {
      type: 'search',
      placeholder: 'Search this list',
      'aria-label': 'Search this list',
      oninput: () => fill(),
    }),
    list = h('ul', { class: 'list' }),
    under = h('div');
  let up = []; // [id, element] whose "Up now" text follows the time
  const height = (id, d = E.days(S.t)) => {
    const s = O.seen(id, d);
    return s && E.sky(d, S.place).look(s.v, s.far);
  };
  const upText = id => {
    const a = height(id),
      s = id.startsWith('sat:') && O.find(id);
    if (s) {
      const q = D.passes.look(s.x, E.days(S.t), S.place);
      if (!q) return O.about(id, E.days(S.t));
      if (q.high > 0 && !q.lit) return `${q.high.toFixed(0)}° high, but in the shadow of the Earth`;
      if (q.high > 0 && q.dark > -5) return `${q.high.toFixed(0)}° high, but the sky is too bright`;
    }
    return a && (a[0] > 0 ? `Up now, ${a[0].toFixed(0)}° high in the ${towards(a[1])}` : 'Below the horizon');
  };
  function showUp() {
    for (const [id, x, more] of up) {
      const t = [upText(id), more].filter(Boolean).join('. ');
      if (x.textContent !== t) x.textContent = t;
    }
  }
  /** Rows of the open list: [id, name, text, more words to find it by]. */
  function rows(words) {
    const P = E.PLANETS;
    if (S.tab === 'planets')
      return [E.SUN, ...P.slice(0, 3), E.LUNA, ...P.slice(3)]
        .map(p => [p.id, p.n, p.dwarf ? 'Dwarf planet' : p.note])
        .concat(words ? E.MOONS.map(m => [m[0], m[0], 'Moon of ' + E.byId(m[1]).n]) : []);
    if (S.tab === 'craft')
      return D.craft.map(c => [c.id, c.n, local(`${c.who}. ${c.note}`), [c.launch, ...(c.also || [])].join(' ')]);
    if (S.tab === 'asteroids')
      return D.rocks.orbits.map(o => [
        o[0],
        o[0],
        [O.rockKind(o), o[9] && local(`${num(+(+o[9]).toPrecision(3))} km across`)].filter(Boolean).join(', '),
      ]);
    if (S.tab === 'bodies')
      return [
        ...[E.SUN, E.LUNA, ...P.filter(p => p.id !== 'earth')].map(p => [p.id, p.n, null]),
        ...D.stations.map(s => [s.id, s.n, null]),
      ];
    if (S.tab === 'comets') {
      const d = E.days(S.t),
        now = O.brightComets(d).map(([c]) => c),
        more = words ? D.comets : O.famousComets();
      return [...now, ...more.filter(c => !now.includes(c))].map(c => [
        c.id,
        c.id,
        now.includes(c) ? O.cometLight(c.id, d) : O.cometText(c.id) || 'Comet',
        O.cometNames(c.id),
      ]);
    }
    if (S.tab === 'stars')
      return D.sky.stars
        .filter(x => x[4])
        .map(x => ['star:' + x[6], x[4], `Magnitude ${x[2]}${x[7] ? ', ' + x[7] : ''}`, constellation(x[5])]);
    if (S.tab === 'deep')
      return [
        ...O.EXTRA.map(x => [x[0], x[0], x[5], x[1]]),
        ...D.sky.messier.map(m => [
          m[0],
          m[2] ? `${m[2]} (${m[0]})` : m[0],
          O.KIND[m[3]] || 'Deep-sky object',
          `${m[1]} Messier ${m[0].slice(1)}`,
        ]),
      ];
    // what was saved in the universe and is known only there keeps the name it had, and opens there
    const called = pref('universe.called', {});
    return saved().map(i => (O.find(i) || !called[i] ? [i, O.nameOf(i), ''] : [i, called[i], 'In the universe']));
  }
  const constellation = c => {
    const n = D.sky.names.find(n => n[0] === c);
    return n ? (n[5] === n[1] || !n[5] ? n[1] : `${n[5]} (${n[1]})`) : '';
  };
  let shown = 100;
  function fill(keep) {
    if (!keep) shown = 100;
    const words = search.value.trim(),
      need = NEEDS[S.tab],
      all = rows(words).filter(r => !words || O.matches(words, ...r.slice(1).filter(Boolean)));
    up = [];
    set(
      list,
      all.slice(0, shown).map(([id, t, s]) => {
        const sub = h('span', { class: 's' }, s);
        if (S.tab === 'bodies') up.push([id, sub, id === 'pluto' && 'Needs a telescope']);
        if (S.tab === 'comets' && S.mode === 'sky') up.push([id, sub, s]);
        return h(
          'li',
          h(
            'button',
            {
              type: 'button',
              class: 'item',
              'data-id': id,
              onclick: () => {
                if (S.tab === 'saved' && !O.find(id) && pref('universe.called', {})[id])
                  return (location.hash = '#/astro/universe/' + encodeURIComponent(id));
                select(id);
                if (S.mode === 'deep') return showPanelOnPhone();
                go(id);
                toPicture();
              },
            },
            h('span', { class: 't' }, t),
            sub,
          ),
        );
      }),
    );
    showUp();
    const info = need && D.ready[need];
    set(
      under,
      need && wait[need] && spinner(`${O.FILES[need]}: loading…`),
      need && D.failed[need] && h('p', { class: 'err' }, problem(need)),
      all.length > shown &&
        btn(`Show ${Math.min(200, all.length - shown)} more of ${num(all.length)}`, () => ((shown += 200), fill(true)), 'sm'),
      !all.length &&
        !(need && (wait[need] || D.failed[need])) &&
        h(
          'p',
          { class: 'note' },
          words ? `Nothing in this list matches “${words}”.` : 'Select something and press Save to keep it here.',
        ),
      info &&
        S.tab !== 'deep' &&
        S.tab !== 'stars' &&
        h('p', { class: 'fine' }, `From ${info.source}, copied on ${day(info.updated)}. ${info.note || ''}`),
      info?.late?.length > 0 && h('p', { class: 'fine' }, `From an older copy: ${info.late.join(', ')}.`),
    );
  }
  /** Other comets are bright on another day, so the open list follows the time. */
  let cometDay = '';
  function freshComets() {
    if (S.tab !== 'comets') return;
    const key = O.brightComets(E.days(S.t))
      .map(([c, m]) => c.id + m.toFixed(0))
      .join();
    if (key === cometDay || list.matches(':hover, :focus-within')) return;
    cometDay = key;
    fill(true);
  }
  const tick = (o, k, n, key) => {
    const i = h('input', {
      type: 'checkbox',
      checked: o[k],
      onchange: () => {
        o[k] = i.checked;
        put(key, o);
        pic.redraw();
      },
    });
    return h('label', { class: 'ck' }, i, n);
  };
  function sideBar() {
    const T = LISTS[S.mode];
    if (!T.some(t => t[0] === S.tab)) S.tab = T[0][0];
    search.value = '';
    const p = panel(TITLE[S.mode], [search, list, under], { hide: false, cls: 'picklist' });
    p.insertBefore(
      tabs(
        T,
        S.tab,
        id => {
          S.tab = id;
          search.value = '';
          fill();
          p.body.scrollTop = 0;
        },
        { of: list, 'aria-label': 'Lists' },
      ),
      p.body,
    );
    set(left, p, S.mode === 'solar' ? showPanel() : S.mode === 'sky' ? placePanel() : null);
    fill();
  }
  function showPanel() {
    const b = [
        [true, 'Easy to see'],
        [false, 'True scale'],
      ].map(([v, n]) =>
        btn(
          n,
          () => {
            S.easy = v;
            put('astro.easy', v);
            mark();
            pic.overview();
          },
          'sm',
        ),
      ),
      mark = () => b.forEach((x, i) => x.setAttribute('aria-pressed', S.easy === !i));
    mark();
    return panel(
      'Show',
      [
        h('div', { class: 'row' }, b),
        h('p', { class: 'fine' }, 'Easy to see pulls far planets in and draws bodies larger than they are.'),
        [
          ['orbits', 'Orbits'],
          ['names', 'Names'],
          ['moons', 'Moons'],
          ['pluto', 'Pluto'],
          ['craft', 'Spacecraft'],
          ['paths', 'Where they have been'],
          ['comets', 'Bright comets'],
          ['rocks', 'Asteroids'],
        ].map(([k, n]) => tick(S.show, k, n, 'astro.show')),
      ],
      { id: 'ashow', cls: 'options' },
    );
  }

  /* ---- left: the place ---- */
  const offerB = h('span');
  function setPlace(p) {
    S.place = { name: p.name, lat: p.lat, lon: p.lon, ...(p.own && { own: true }) };
    put('home', S.place);
    goHere(S.place, 'astro'); // onHere below shows it
  }
  function newPlace() {
    refresh();
    showEvents(true);
    showPasses(true);
    pic.redraw();
    const i = left.querySelector('#astroplace');
    if (i && i !== document.activeElement) i.value = S.place.name;
  }
  /** A button for the place one looks at in another part of the app, when that is another one: "Use Chicago". */
  function useThat() {
    const x = elsewhere();
    return (
      x &&
      Math.hypot(x.lat - S.place.lat, x.lon - S.place.lon) > 0.05 &&
      btn(`Use ${x.own ? 'my location' : x.name}`, () => setPlace(x), 'sm')
    );
  }
  onHere(() => {
    if (!pref('home', null)) S.place = elsewhere() || S.place;
    newPlace();
  });
  function placePanel() {
    const p = h('input', { value: S.place.name, 'aria-label': 'Town or address', id: 'astroplace' }),
      out = h('div', { role: 'status' }),
      use = x => {
        setPlace(x);
        p.value = x.name;
        set(out);
      },
      choose = (l, more) =>
        set(
          out,
          h('p', { class: 'note' }, 'Which one?'),
          h(
            'ul',
            { class: 'list' },
            l.map(x =>
              h(
                'li',
                h(
                  'button',
                  { type: 'button', class: 'item', onclick: () => use(x) },
                  h('span', { class: 't' }, x.name),
                  h('span', { class: 's' }, x.sub),
                ),
              ),
            ),
          ),
          more,
        ),
      outside = async q => {
        set(out, spinner('Searching…'));
        const l = await findPlaces(q).catch(() => []);
        if (l[0]?.sure || l.length === 1) use(l[0]);
        else if (l.length) choose(l);
        else
          set(
            out,
            h(
              'p',
              { class: 'err' },
              notAName(q) ||
                `“${q}” is not in the built-in list, and the search on the internet found nothing or could not be reached. Try a larger town nearby.`,
            ),
          );
      },
      find = async e => {
        e.preventDefault();
        const q = p.value.trim();
        if (!q) return set(out, h('p', { class: 'note' }, 'Type a town, an address or coordinates.'));
        // the built-in list answers first; the text only goes out when that list does not have the name, or only a small town of it
        const l = await findPlaces(q, { online: false }).catch(() => []);
        if (l[0]?.sure && !l[0].small) return use(l[0]);
        if (l[0]?.same && !l[0].sure)
          return choose(
            l,
            btn(`Look up “${q}” on the internet`, () => outside(q), 'sm'),
          );
        if (q === S.place.name) return set(out); // "My location" and "your pin 12 km from Oslo" are in no list
        outside(q);
      };
    return panel(
      'Your sky',
      [
        h('form', { class: 'row nowrap', onsubmit: find }, p, btn('Set place', null, '', { type: 'submit' })),
        out,
        h(
          'div',
          { class: 'row' },
          offerB,
          btn(
            'Use my location',
            () => {
              if (!navigator.geolocation) return toast('This browser cannot tell your location. Type a place instead.');
              navigator.geolocation.getCurrentPosition(
                x => use({ name: 'My location', lat: x.coords.latitude, lon: x.coords.longitude, own: true }),
                e =>
                  toast(
                    e.code === 1
                      ? 'The browser did not allow it. Allow location for this page in its settings, or type a place.'
                      : 'Your location could not be found. Type a place instead.',
                  ),
              );
            },
            'sm',
          ),
        ),
        h(
          'p',
          { class: 'fine' },
          'Your place is kept in this browser. Large cities and countries are found in a built-in list. Anything else you type here, small towns too, is sent to photon.komoot.io, or to nominatim.openstreetmap.org if that fails, to look it up.',
        ),
        [
          ['way', 'Milky Way'],
          ['lines', 'Constellation lines'],
          ['names', 'Names'],
          ['deep', 'Deep-sky objects'],
          ['comets', 'Bright comets'],
          ['stations', 'Space stations'],
          ['grid', 'Height and direction grid'],
        ].map(([k, n]) => tick(S.sky, k, n, 'astro.sky')),
      ],
      { id: 'asky', cls: 'options' },
    );
  }

  /* ---- going to things ---- */
  /** Turns the picture to something, or says why that is not possible. */
  function go(id) {
    const o = O.find(id),
      d = E.days(S.t);
    if (!o) return toast('This one is not in the lists any more.');
    const fixed = ['star', 'messier', 'extra'].includes(o.type);
    if (!fixed && !O.where(id, d)) {
      const why = O.about(id, d);
      return toast(why ? why + '.' : `Nobody knows where ${O.nameOf(id)} is on this date.`);
    }
    // the Earth is not in its own sky, and stars and space stations are not in the picture of the solar system
    if (S.mode !== 'solar' && id === 'earth') mode('solar');
    else if (S.mode === 'deep' || ((fixed || o.type === 'station') && S.mode === 'solar')) mode('sky');
    if (S.mode === 'solar') {
      if (id === 'pluto') S.show.pluto = true;
      return pic.aim(id);
    }
    if (pic.aim(id) < 0) toast(O.shortName(id) + ' is below the horizon at this time.');
  }
  /** On a phone the picture and the panel below it are far from the lists, so the page moves there. */
  function toPicture() {
    if (compact())
      box.scrollIntoView({
        block: 'start',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
  }

  const showPanelOnPhone = () => compact() && selP.scrollIntoView({ block: 'start' });

  /* ---- right: what is selected ---- */
  let factsB = h('div'),
    aboutB = h('p', { class: 'note', hidden: true }),
    noteB = h('p', { class: 'note' }),
    sayNote = () => {}, // writes the sentence about it, in the units of the reader
    sub = 'facts';
  function select(id) {
    if (id === S.sel && id) return selP.show();
    S.sel = id;
    sub = 'facts';
    detail();
    if (id) selP.show();
    pic.redraw();
  }
  function detail() {
    const id = S.sel,
      o = O.find(id);
    if (!o) return set(selB, h('p', { class: 'note' }, 'Click a planet, a spacecraft or a star, or pick one from the list.'));
    factsB = h('div');
    aboutB = h('p', { class: 'note', hidden: true });
    noteB = h('p', { class: 'note' });
    const { type, x } = o,
      note =
        (type === 'craft' ? story(x) : x.note) ||
        (['rock', 'comet'].includes(type) && O.cometText(id)) ||
        (type === 'extra'
          ? x[5]
          : type === 'sat'
            ? 'Moon of ' + E.byId(x[1]).n
            : type === 'messier'
              ? O.KIND[x[3]] || 'Deep-sky object'
              : type === 'star'
                ? 'Star'
                : type === 'comet'
                  ? 'Comet'
                  : O.rockKind(x)),
      isSaved = () => saved().includes(id),
      saveB = btn(
        isSaved() ? 'Saved' : 'Save',
        () => {
          const l = saved();
          put('astro.saved', isSaved() ? l.filter(y => y !== id) : [...l, id]);
          saveB.textContent = isSaved() ? 'Saved' : 'Save';
          saveB.setAttribute('aria-pressed', isSaved());
          if (S.tab === 'saved') fill();
        },
        'sm',
        { 'aria-pressed': isSaved() },
      ),
      body = h('div'),
      links = h(
        'p',
        { class: 'row' },
        type === 'craft' && link('Search NASA for this mission', 'https://science.nasa.gov/?s=' + encodeURIComponent(x.n)),
        ['rock', 'comet'].includes(type) &&
          link('JPL record', 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=' + encodeURIComponent(O.jplName(id))),
      ),
      open = t => {
        sub = t;
        if (t === 'pics') pictures(body, id, () => S.sel === id && sub === 'pics');
        else set(body, factsB, links);
      };
    sayNote = () => (noteB.textContent = local(note));
    sayNote();
    set(
      selB,
      h('h3', { class: 'big' }, O.nameOf(id)),
      noteB,
      aboutB,
      h(
        'div',
        { class: 'row' },
        btn('Go to it', () => (go(id), toPicture()), 'sm hot'),
        saveB,
        btn('Back to the list', () => left.firstChild.scrollIntoView({ block: 'start' }), 'sm phoneonly'),
      ),
      tabs(
        [
          ['facts', 'Facts'],
          ['pics', 'Pictures'],
        ],
        sub,
        open,
        { of: body, 'aria-label': 'About ' + O.nameOf(id) },
      ),
      body,
    );
    open(sub);
    showFacts();
  }
  let rise = {};
  /** Rise, highest point and set in the next 24 hours. Worked out again when ten minutes have passed. */
  function risings(id, d) {
    const key = [id, Math.floor(S.t / 6e5), S.place.lat, S.place.lon].join();
    if (rise.key === key) return rise.v;
    const far = O.seen(id, d).far;
    rise = {
      key,
      v: riseSet(t => O.seen(id, t).v, d, S.place, { far, edge: id === 'sun' ? 0.2667 : id === 'moon' ? 0.26 : 0 }),
    };
    return rise.v;
  }
  function showFacts() {
    const id = S.sel,
      o = O.find(id),
      d = E.days(S.t);
    if (!o || !factsB.isConnected) return;
    const { type, x } = o,
      f = [],
      v = O.where(id, d),
      about = O.about(id, d),
      why = about !== o?.x.over && about, // what became of it stands above already
      seen = ['rock', 'comet'].includes(type) && O.cometVisit(id, d);
    aboutB.hidden = !why;
    aboutB.textContent = why && why + '.';
    if (type === 'moon') {
      const p = E.moonPhase(d);
      f.push(['Phase', `${p.name}, ${(p.lit * 100).toFixed(0)}% lit`]);
    }
    if (['sun', 'moon', 'planet'].includes(type))
      f.push(
        ['Radius', num(Math.round(x.r)) + ' km'],
        ['Mass', x.mass],
        ['Temperature', x.temp],
        x.day && [
          'Turns once in',
          Math.abs(x.day) < 3 ? (Math.abs(x.day) * 24).toFixed(1) + ' hours' : Math.abs(x.day).toFixed(1) + ' days',
        ],
        type === 'planet' && ['Axis leans by', `${x.tilt.toFixed(1)}°${x.tilt > 90 ? ', so it turns backwards' : ''}`],
        x.y && ['Goes round in', x.y < 800 ? x.y.toFixed(0) + ' days' : (x.y / 365.25).toFixed(1) + ' years'],
        x.moons != null && ['Known moons', O.moonCount(x)],
        type === 'planet' && id !== 'earth' && ['Brightness', O.planetLight(id, d)],
      );
    if (id === 'saturn') {
      const a = E.ringTilt(d);
      f.push([
        'Rings',
        Math.abs(a) < 0.5
          ? 'Edge on, hardly visible'
          : `Open by ${Math.abs(a).toFixed(1)}°, seen from the ${a > 0 ? 'north' : 'south'}`,
      ]);
    }
    if (type === 'sat')
      f.push(
        ['Radius', num(x[2]) + ' km'],
        ['Distance from ' + E.byId(x[1]).n, num(Math.round(x[3])) + ' km on average'],
        ['Goes round in', Math.abs(x[4]).toFixed(2) + ' days'],
      );
    if (type === 'craft') {
      f.push(['Launched', day(x.launch)], ['Run by', x.who]);
      if (v) f.push(['Close to', O.company(x, d)]);
    }
    if (type === 'station') {
      const v = D.passes.stationAt(x, d);
      if (v) {
        const next = coming.list.find(p => p.s === x && E.time(p.to.d) > S.t),
          far = Math.hypot(...v),
          fast = Math.hypot(...D.passes.stationAt(x, d + 1 / 86400).map((c, i) => c - v[i]));
        f.push(
          ['Above the ground', `About ${num(Math.round(far * E.AU - 6371))} km`],
          ['Speed', `${(fast * E.AU).toFixed(1)} km a second`],
          ['Goes round in', `${((2 * Math.PI) / x.rec.no).toFixed(0)} minutes`],
          [`From ${S.place.name}`, upText(id)],
          [
            'Next pass you can see',
            next
              ? `${when(E.time(next.from.d), true)}. ${passText(next)}`
              : coming.list.length || coming.done
                ? 'None in the next ten days'
                : '',
          ],
        );
      }
    }
    if (seen)
      f.push(
        ['Brightness', O.cometLight(id, d) || 'Not measured'],
        ['Closest to the Sun', `${seen.exact ? '' : 'About '}${day(E.time(seen.t))}, ${seen.q.toFixed(2)} AU`],
      );
    if (type === 'comet')
      f.push(
        ['Size', x.km ? `${num(+(+x.km).toPrecision(2))} km across` : 'Not measured'],
        [
          'Goes round in',
          lapOf(x, d) < 4e6 ? `${num(+(lapOf(x, d) / 365.25).toPrecision(3))} years` : 'So long that it may never come back',
        ],
      );
    if (type === 'rock')
      f.push(
        ['Size', x[9] ? `${num(+(+x[9]).toPrecision(3))} km across` : 'Not measured'],
        ['Goes round in', `${num(+(x[2] ** 1.5).toPrecision(3))} years`],
        x[10] != null && ["Its path comes to the Earth's within", au(+x[10])],
        !seen && ['Brightness (H, lower is brighter)', x[8]],
      );
    if (type === 'messier')
      f.push(
        ['Also called', [x[0], x[1]].filter(Boolean).join(', ')],
        ['Magnitude', x[4]],
        ['Size in the sky', `${x[5]} arc minutes`],
      );
    if (type === 'extra') f.push(['Also called', x[1]]);
    if (type === 'star') {
      const c = x[3];
      f.push(
        ['Also called', x[7]],
        ['Magnitude', x[2]],
        c != null && ['Colour', c < 0 ? 'Blue-white' : c < 0.4 ? 'White' : c < 0.9 ? 'Yellow-white' : c < 1.4 ? 'Orange' : 'Red'],
        ['Constellation', constellation(x[5])],
      );
    }
    if (v && id !== 'sun' && type !== 'station') f.push(['From the Sun', au(Math.hypot(...v))]);
    if (v && id !== 'earth' && type !== 'station') {
      const e = E.earthAt(d),
        k = Math.hypot(...v.map((c, i) => c - e[i]));
      // at the Earth itself, as on the day of its start, there is nothing to tell
      if (k * E.AU > 7000) f.push(['From Earth', au(k)], ['Light takes', light(k)]);
    }
    const at = type !== 'station' && height(id, d);
    if (at) {
      const r = risings(id, d),
        t = x => x && when(E.time(x), true);
      f.push(
        [
          `From ${S.place.name}`,
          at[0] > 0 ? `${at[0].toFixed(0)}° high in the ${towards(at[1])} (${at[1].toFixed(0)}°)` : 'Below the horizon',
        ],
        r.always
          ? ['Rises and sets', 'Stays up for the next 24 hours']
          : r.never
            ? ['Rises and sets', 'Stays below the horizon for the next 24 hours']
            : null,
        ['Next rises', t(r.rise)],
        !r.never && ['Next highest', r.top && `${t(r.top)}, ${r.high.toFixed(0)}° high`],
        ['Next sets', t(r.set)],
      );
    }
    f.push(['How exact', O.exact(id, d)]);
    if (S.t < Date.UTC(1582, 9, 15)) f.push(['Calendar', "Today's calendar, carried back. Old books use another one"]);
    set(factsB, facts(told(f)));
  }

  /* ---- right: dates ---- */
  const KINDS = {
      eclipses: 'Eclipses and transits',
      moon: 'Moon phases and supermoons',
      beside: 'The Moon beside planets and stars',
      planets: 'Planets',
      comets: 'Comets',
      meteors: 'Meteor showers',
      launches: 'Rocket launches',
      seasons: 'Seasons, and how far the Sun is',
    },
    whereB = h('p', { class: 'fine' }),
    eventB = h('ul', { class: 'list' }),
    moreB = h('div'),
    passB = h('div', { hidden: true }),
    nearB = h('div'),
    cmpB = h('div', { role: 'status' }),
    other = h('input', { type: 'date', min: '1000-01-02', max: '3000-12-30', oninput: () => showCompare() }),
    kind = h('select', { 'aria-label': 'Which events', onchange: () => ((many = 12), showEvents(true)) }, [
      h('option', { value: '' }, 'All events'),
      Object.entries(KINDS).map(([v, n]) => h('option', { value: v }, n)),
    ]);
  let many = 12;
  set(
    dateB,
    passB,
    h('h3', 'Coming up'),
    whereB,
    kind,
    eventB,
    moreB,
    nearB,
    h('h3', 'Compare with another date'),
    h('label', { class: 'f' }, 'Second date', other),
    cmpB,
  );
  function showCompare() {
    if (!other.value) return set(cmpB);
    let wrong = '';
    const t = readDate(other.value, m => (wrong = m));
    if (t == null) return set(cmpB, h('p', { class: 'note' }, wrong));
    const col = (t, d = E.days(t)) => ({
      t: day(t),
      n: 1,
      f: p => plain(Math.hypot(...E.fromEarth(p.id, d)).toFixed(2) + ' AU'),
    });
    set(
      cmpB,
      table([{ t: 'From Earth', f: p => p.n }, col(S.t), col(t)], [E.SUN, ...E.PLANETS.filter(p => p.id !== 'earth')], {
        label: 'Distances from the Earth on two dates',
      }),
    );
  }
  // events are worked out two months at a time, between pictures so that nothing stands still, and kept
  const PART = 61 * DAY,
    parts = new Map(),
    /** The events after a moment, or the number of the first part that has to be worked out before they are known. */
    eventsFrom = (t, n, want) => {
      const out = [];
      // the rarest kinds that can be chosen come about twice a year: eclipses, and comets while their orbits are known.
      // Launches are known for a few weeks
      const reach = { comets: 60, launches: 4 }[want] || 180;
      for (let k = Math.floor(t / PART); k < t / PART + reach && k * PART < RANGE[1]; k++) {
        if (!parts.has(k)) return k;
        out.push(...parts.get(k).filter(e => e.t > t && (want ? e.kind === want : !e.minor)));
        if (out.length > n) break;
      }
      return out;
    };
  /** What an eclipse looks like from the chosen place, and when it begins and ends there. */
  function eclipseText(e) {
    const p = S.place.name;
    if (e.id === 'sun') {
      const c = sunCovered(e.ecl, S.place),
        i = c.inner;
      if (!c.share) return `Not visible from ${p}`;
      const long = i && Math.max(10, Math.round((i.to - i.from) * 8640) * 10), // seconds; the shape of the Moon's edge makes more than that a guess
        what = i
          ? `${i.ring ? 'a ring' : 'total'} for about ${[long >= 60 && `${Math.floor(long / 60)} min`, long % 60 && `${long % 60} s`].filter(Boolean).join(' ')}, from ${hour(i.from)} to ${hour(i.to)}`
          : `${Math.max(1, Math.min(99, c.share * 100)).toFixed(0)}% of the Sun's width covered`;
      return `From ${p}: ${what}. ${c.late ? `Already going on at sunrise, ${hour(c.from)}` : `Begins ${hour(c.from)}`}, most at ${hour(c.t)}, ${c.soon ? `still going on at sunset, ${hour(c.to)}` : `ends ${hour(c.to)}`}.`;
    }
    const upAt = [e.ecl.from, e.ecl.t, e.ecl.to].filter(Boolean).filter(d => height('moon', d)[0] > 0).length,
      hidden =
        e.ecl.type !== 'faint'
          ? ''
          : e.ecl.shade < 0.6
            ? 'The shade is too weak to be seen. '
            : 'Only a slight shade on the Moon. ',
      span = `${{ total: 'Total', partial: 'In the dark shadow', faint: 'In the shade' }[e.ecl.type]} from ${hour(e.ecl.from)} to ${hour(e.ecl.to)}. `;
    return (
      hidden + span + (upAt === 0 ? `Below the horizon in ${p}` : `The Moon is up in ${p}${upAt === 3 ? '' : ' for part of it'}`)
    );
  }
  /** When a planet crosses the Sun, and whether the Sun is up then. */
  function crossText({ cross: c }) {
    const up = [c.from, c.t, c.to].filter(d => height('sun', d)[0] > 0).length,
      p = S.place.name;
    return `From ${hour(c.from)} to ${hour(c.to)}. The Sun is ${up ? '' : 'not '}up in ${p}${up && up < 3 ? ' for part of it' : ''}. Only for a telescope with a filter made for the Sun.`;
  }
  let eventKey = '',
    working = 0;
  function showEvents(force) {
    const l = eventsFrom(S.t - 36e5, many, kind.value);
    if (!Array.isArray(l)) {
      if (force) {
        eventKey = '';
        // "Show more" keeps what is there
        if (many === 12) set(eventB, h('li', spinner('Working out the dates…')));
        set(moreB, many > 12 && spinner('Working out the dates…'));
      }
      working ||= setTimeout(() => {
        working = 0;
        const [a, b] = [l * PART, (l + 1) * PART - 1];
        parts.set(
          l,
          [...events(a, b), ...cometEvents(D.comets, a, b), ...launchEvents(D.launches, a, b)].sort((x, y) => x.t - y.t),
        );
        showEvents();
      });
      return;
    }
    // while time runs, a list that is being used must not move under the finger
    const key = [l[0]?.t, l[0]?.title, many, kind.value, S.place.name, elsewhere()?.name].join();
    if (key === eventKey || (eventKey && !force && eventB.matches(':hover, :focus-within') && S.play && !S.live)) return;
    eventKey = key;
    set(
      whereB,
      `Rise, set and eclipses are for ${S.place.name}. Times are on this device's clock, ${zoneName(S.t)}. `,
      btn('Change place', toPlace, 'sm'),
      ' ',
      useThat(),
    );
    set(offerB, useThat());
    set(
      eventB,
      l.slice(0, many).map(e =>
        h(
          'li',
          h(
            'button',
            {
              type: 'button',
              class: 'item',
              onclick: () => {
                setT(e.ecl && e.id === 'sun' ? E.time(sunCovered(e.ecl, S.place).t ?? e.ecl.t) : e.t);
                if (e.id) {
                  select(e.id);
                  if (S.mode === 'sky') go(e.id);
                }
                toPicture();
              },
            },
            h('span', { class: 't' }, e.title),
            h('span', { class: 's' }, e.rough ? day(e.date || e.t) : when(e.t, true)),
            (e.note || e.ecl || e.cross) &&
              h('span', { class: 's' }, e.ecl ? eclipseText(e) : e.cross ? crossText(e) : local(e.note)),
          ),
          // these are worth seeing from out there
          (e.ecl || e.pair || e.kind === 'comets') && watchB(e, e.t, e.title),
        ),
      ),
      !l.length && h('li', h('p', { class: 'note' }, nothing())),
    );
    set(moreB, l.length > many && btn('Show more', () => ((many += 25), showEvents(true)), 'sm'));
  }
  /** Why the list is empty. */
  const nothing = () =>
    kind.value !== 'launches'
      ? 'Nothing of this kind is known after the date shown.'
      : D.failed.launches
        ? problem('launches')
        : !D.ready.launches
          ? 'The list of launches is on its way.'
          : `Launches are only known for the next weeks. This list is from ${day(D.ready.launches.updated)}.`;
  /* ---- when the space stations can be seen ---- */
  const coming = { key: '', from: 0, list: [], done: false };
  let many2 = 5;
  const passText = p => {
    const { from, top, to } = p,
      deg = x => `${x.high.toFixed(0)}° high in the ${towards(x.to)}`;
    return (
      (from.high > 12 ? `Appears ${deg(from)}` : `Rises in the ${towards(from.to)}`) +
      (top.high > Math.max(from.high, to.high) + 2 ? `, highest ${deg(top)}` : '') +
      (p.fades || to.high > 12 ? `, fades ${deg(to)}` : `, sets in the ${towards(to.to)}`) +
      `. ${D.passes.bright(p.mag)}`
    );
  };
  /** Which passes can be seen from the chosen place in the next ten days. Worked out one station after the other. */
  function showPasses(force) {
    passB.hidden = S.mode !== 'sky';
    if (S.mode !== 'sky') return;
    const head = h('h3', `Space stations over ${S.place.name}`);
    if (!D.stations.length)
      return set(
        passB,
        head,
        D.failed.sats
          ? h('p', { class: 'err' }, problem('sats'))
          : D.ready.sats
            ? h('p', { class: 'note' }, 'Their orbits are missing in the copy.')
            : spinner(),
      );
    const place = [S.place.lat, S.place.lon, D.ready.sats.updated].join();
    if (coming.key !== place || S.t < coming.from || S.t > coming.from + DAY) {
      const run = (coming.run = {}),
        found = [];
      Object.assign(coming, { key: place, from: S.t, done: false });
      if (force || !coming.list.length) set(passB, head, spinner('Working out the passes…'));
      coming.list = [];
      coming.shown = '';
      const next = i => {
        if (coming.run !== run) return; // the place or the time is another one by now
        if (i < D.stations.length) {
          found.push(...D.passes.passes(D.stations[i], E.days(coming.from) - 0.005, S.place, 11));
          return setTimeout(next, 0, i + 1);
        }
        coming.list = found.sort((a, b) => a.from.d - b.from.d);
        coming.done = true;
        showPasses();
        if (O.find(S.sel)?.type === 'station') showFacts();
      };
      setTimeout(next, 0, 0);
      return;
    }
    if (!coming.done) return;
    const l = coming.list.filter(p => E.time(p.to.d) > S.t && E.time(p.from.d) < S.t + 10 * DAY),
      key = [l[0]?.from.d, l.length, many2, S.place.name].join();
    if (key === coming.shown || (coming.shown && passB.matches(':hover, :focus-within') && S.play && !S.live)) return;
    coming.shown = key;
    const beyond = O.about(D.stations[0].id, E.days(S.t));
    set(
      passB,
      head,
      beyond
        ? h('p', { class: 'note' }, `${beyond}. Press Now to see the next passes.`)
        : h(
            'p',
            { class: 'fine' },
            'When you can see them without a telescope in the next ten days: they move like a slow, steady star.',
          ),
      l.length
        ? h(
            'ul',
            { class: 'list' },
            l.slice(0, many2).map(p =>
              h(
                'li',
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'item',
                    onclick: () => {
                      setT(E.time(p.top.d));
                      select(p.s.id);
                      go(p.s.id);
                      toPicture();
                    },
                  },
                  h('span', { class: 't' }, p.s.n),
                  h(
                    'span',
                    { class: 's' },
                    `${when(E.time(p.from.d), true)}, for ${Math.max(1, Math.round((p.to.d - p.from.d) * 1440))} min`,
                  ),
                  h('span', { class: 's' }, passText(p)),
                ),
              ),
            ),
          )
        : !beyond &&
            h(
              'p',
              { class: 'note' },
              `None of the ${D.stations.length} can be seen from ${S.place.name}. They have to be in the sunlight while it is dark there, which comes and goes over some weeks.`,
            ),
      l.length > many2 && btn('Show more', () => ((many2 += 20), showPasses()), 'sm'),
    );
  }
  function toPlace() {
    mode('sky');
    const i = left.querySelector('#astroplace');
    i?.closest('.panel').show();
    i?.focus();
    i?.select();
  }
  let nearKey = '';
  function showNear(force) {
    const info = D.ready.asteroids,
      l = D.rocks.near.filter(x => E.time(x[5]) > S.t - 36e5),
      key = [l[0]?.[5], info?.updated, D.failed.asteroids].join();
    if (key === nearKey && !force) return;
    nearKey = key;
    const first = info && Date.parse(info.updated);
    set(
      nearB,
      h('h3', 'Asteroids passing close by'),
      D.failed.asteroids
        ? h('p', { class: 'err' }, problem('asteroids'))
        : !info
          ? spinner()
          : [
              h(
                'p',
                { class: 'fine' },
                `Everything known that comes within 7.5 million km until ${day(first + 60 * DAY)}, and after that the larger ones that come within 3 million km until ${day(first + 3650 * DAY)}. From JPL, copied on ${day(first)}. Most sizes are worked out from the brightness, because nobody knows how dark the ground there is.`,
              ),
              S.t < first - 2 * DAY && h('p', { class: 'note' }, 'The list has nothing before that day.'),
              l.length
                ? table(
                    [
                      {
                        t: 'Name and size',
                        f: x => [
                          x[0],
                          h('small', local(O.sizeOf(x))),
                          O.find(x[0]) && watchB({ pass: x[0], km: x[2] * E.AU }, E.time(x[5]), x[0], 'Watch'),
                        ],
                      },
                      { t: `When (${zoneName(E.time(l[0][5]))})`, f: x => when(E.time(x[5])) },
                      {
                        t: 'Distance and speed',
                        n: 1,
                        f: x => {
                          const moons = (x[2] * E.AU) / 384400;
                          return [
                            `${moons.toFixed(moons < 1 ? 2 : 1)}\u00a0×\u00a0Moon`,
                            h('small', local(`${x[3].toFixed(1)} km/s`)),
                            moons < 1 && h('span', { class: 'tag warn' }, 'Closer than the Moon'),
                          ];
                        },
                      },
                    ],
                    l,
                    {
                      max: 8,
                      label: 'Asteroids passing close by',
                      onpick: x => {
                        setT(E.time(x[5]));
                        if (O.find(x[0])) {
                          select(x[0]);
                          go(x[0]);
                          toPicture();
                        } else toast('The path of this one is not in the copy, so it cannot be drawn.');
                      },
                    },
                  )
                : h('p', { class: 'note' }, 'The list ends before the date shown.'),
            ],
    );
  }

  /* ---- deep space ---- */
  let tiles = -1;
  function gallery() {
    const all = [...O.EXTRA.map(x => [x[0], x[0]]), ...D.sky.messier.map(m => [m[0], m[2] ? `${m[2]} (${m[0]})` : m[0]])];
    if (tiles === all.length) return;
    tiles = all.length;
    set(
      deep,
      all.map(([id, n]) =>
        h(
          'button',
          { type: 'button', class: 'item', onclick: () => (select(id), showPanelOnPhone()) },
          skyPicture(O.find(id), { w: 300, tall: 225, lazy: true, small: true }),
          h('span', { class: 't' }, n),
        ),
      ),
    );
  }

  mode(S.mode);
  sync();
  detail();
  showNear();
  // the dates take a moment, so the picture comes first
  set(eventB, h('li', spinner('Working out the dates…')));
  setTimeout(() => showEvents(true), 60);
  // the comets are a larger file and nothing waits for them; the space stations are only needed for the night sky
  if (saved().some(i => i.startsWith('sat:'))) fetchFile('sats');
  setTimeout(async () => {
    // when it is the universe that opens, it has the line for itself until its first picture stands
    if (S.mode === 'universe' && uni)
      await Promise.race([
        uni.then(u => u.U?.ready).catch(() => {}),
        new Promise(r => (onLeave = r)),
        new Promise(r => setTimeout(r, 30e3)),
      ]);
    Promise.all(['sky', 'craft', 'asteroids', 'launches'].map(fetchFile)).then(() => fetchFile('comets'));
  });
  return {
    el,
    /** sub: "solar", "sky", "deep" or "universe", and "universe/saturn" to be at something in it. "sky/41.88,-87.63,Chicago" also sets the place. */
    open(sub) {
      opened = true;
      if (sub === 'universe') {
        const to = read(location.hash);
        wanted = to?.id;
        if (to?.t != null && to.t >= RANGE[0] && to.t <= RANGE[1] && Math.abs(to.t - S.t) >= 6e4) setT(to.t);
        if (S.mode !== 'universe' || wanted) mode('universe');
      } else if (Object.hasOwn(TITLE, sub)) {
        if (S.mode !== sub) mode(sub);
        const p = inAddress();
        if (p) setPlace(p);
      }
      pic.redraw();
    },
  };
}
