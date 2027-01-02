import { h, set, btn, $, toast, zoneName, compact, plural, swapIn, rollBack, menu, sure } from './core/dom.js';
import { get as pref, put, guard, caseLock, IDLE } from './core/store.js';
import * as update from './core/update.js';
import { MODULES } from './map/layers.js';
import { sameMap } from './map/views.js';

const top = $('#top'),
  view = $('#view');
// before anything else can use a key that should no longer be open
guard(elsewhere => {
  dispatchEvent(new Event('hb:keys'));
  toast(elsewhere ? 'Your keys were locked in another tab.' : `Your keys were locked again after ${IDLE} hours without a touch.`);
});
const areas = [
  ['#/map/world', 'Map', 'map'], // only shown where the map's own sections sit on a second line
  ['#/cameras', 'Cameras', 'cameras'],
  ['#/astro', 'Astro', 'astro'],
  ['#/investigate', 'Investigate', 'investigate'],
  ['#/fusion', 'Fusion Center', 'fusion'],
];
/** The eye of the name: a brow of amethyst over it. */
const mark = () =>
  h(
    'svg:svg',
    { viewBox: '0 0 32 32', 'aria-hidden': 'true' },
    h(
      'svg:linearGradient',
      { id: 'gembrow' },
      [
        [0, '#e3d0ff'],
        [0.5, '#b78ef6'],
        [1, '#7a45c4'],
      ].map(([offset, c]) => h('svg:stop', { offset, 'stop-color': c })),
    ),
    h('svg:path', {
      class: 'brow',
      d: 'M4 13Q16 1 28 9',
      fill: 'none',
      stroke: 'url(#gembrow)',
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
    }),
    h('svg:circle', { cx: 16, cy: 21, r: 7, fill: '#f1eef6' }),
    h('svg:circle', { cx: 18, cy: 20, r: 2.6, fill: '#1a1128' }),
  );
const date = h('small');
const tick = () => {
  const d = new Date();
  date.textContent =
    d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) +
    '  ' +
    d.toTimeString().slice(0, 5);
  date.title = 'Your own clock, ' + zoneName();
};
tick();
setInterval(tick, 2e4);
const mods = h(
    'nav',
    { class: 'nav mods', 'aria-label': 'Map sections' },
    Object.entries(MODULES).map(([id, m]) => h('a', { href: '#/map/' + id }, m.name)),
  ),
  nav = h(
    'nav',
    { class: 'nav areas', 'aria-label': 'Main' },
    areas.map(([href, name, id]) => h('a', { href, class: 'area ' + id }, name)),
  );

/* On a phone held sideways the row of sections has no room: there this button stands in for it, and opens them as a list. */
const secB = btn(
  '',
  () => {
    const { left, bottom } = secB.getBoundingClientRect();
    menu(
      left,
      bottom + 4,
      Object.entries(MODULES).map(([id, m]) => ({ t: m.name, run: () => (location.hash = '#/map/' + id) })),
    );
  },
  'secs',
  { 'aria-haspopup': 'menu', title: 'Sections of the map' },
);

/* One search for everything. What it knows arrives when somebody first goes to it: see find.js. */
const what = h('input', {
    type: 'search',
    placeholder: compact() ? 'Find…' : 'Find anything…',
    title:
      'Places, screens, map layers, planets, websites, companies and more. The key / leads here. What the app does not know itself goes to OpenStreetMap (photon.komoot.io or nominatim.openstreetmap.org) when you press Go.',
    'aria-label': 'Find anything',
    autocomplete: 'off',
    enterkeyhint: 'go',
    onfocus: () => finder().catch(() => {}),
    oninput: () => finder().then(f => f.type(), lost),
  }),
  hits = h('div', { class: 'sugg', hidden: true }),
  search = h(
    'form',
    {
      class: 'goto top',
      role: 'search',
      onclick: e => e.target === search && what.focus(), // a finger may land just beside the box
      onsubmit: e => {
        e.preventDefault();
        finder().then(f => f.enter(), lost);
      },
    },
    what,
    btn('Go', null, '', { type: 'submit' }),
    hits,
  );
let found;
const finder = () =>
  (found ||= import('./find.js').then(
    m => m.finder(search, what, hits, show),
    e => {
      found = null;
      throw e;
    },
  ));
/** Goes to an address and waits until its screen is there. */
const show = hash =>
  new Promise(r => {
    const there = location.hash === hash;
    // the Universe writes into the address what one is at, but one may have flown on since: then it has to be asked
    if (there && shown[was] === hash && !hash.startsWith('#/astro/universe/')) return r();
    addEventListener('hb:shown', r, { once: true });
    if (!there) return (location.hash = hash);
    history.replaceState(null, '', hash); // no longer the mark of the Universe that one is there already
    go();
  });
addEventListener('keydown', e => {
  const k = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k';
  if (e.defaultPrevented || (!k && (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey))) return;
  if ((!k && e.target.closest?.('input, select, textarea, [contenteditable]')) || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  what.focus();
  what.select();
});
addEventListener('keydown', e => {
  if (e.key !== '?' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  // the Universe has a card of its own for this key, and hears of it after this
  if (!e.target.closest?.('input, select, textarea, [contenteditable]')) setTimeout(() => e.defaultPrevented || help());
});
const sideBtn = btn('Hide panels', async () => (await import('./map/map.js')).worldView().toggleSides(), 'ghost sm hide-s'),
  resetBtn = btn('Reset map', async () => (await import('./map/map.js')).worldView().reset(), 'ghost sm hide-s', {
    title: 'The whole globe, the panels and the usual layers of this section',
  });
/* a small light on Settings as long as a newer version waits, because the message about it can be closed */
const setB = btn('Settings', () => settings(), 'sm');
addEventListener('hb:update', () => {
  setB.classList.toggle('news', update.waiting());
  setB.title = update.waiting() ? 'A newer version of Highbrow is ready' : '';
});
const helpB = btn([h('span', 'Help'), h('i', { 'aria-hidden': 'true' }, '?')], () => help(), 'sm helpb', {
  'aria-label': 'Help',
});
top.append(
  h(
    'a',
    { class: 'logo', href: '#/map/world', 'aria-label': 'Highbrow, world map' },
    mark(),
    h('span', h('b', 'Highbrow'), date),
  ),
  mods,
  secB,
  nav,
  h('div', { class: 'topright' }, sideBtn, resetBtn, search, helpB, setB),
);
sure();
$('#skip').addEventListener('click', e => {
  e.preventDefault(); // the address holds the screen, so the link must not change it
  view.focus();
});

/* windows that are loaded when they are first asked for */
const lost = () => toast('This part did not arrive. Check the connection and try again.', 'bad'),
  settings = at => import('./settings.js').then(m => m.show(at), lost);
addEventListener('hb:settings', e => settings(e.detail));
const help = () => import('./help.js').then(m => m.show(show), lost);
addEventListener('hb:help', help);
/* The first look: one small card, once, when the first screen can be used. Not over an open window, and not in the Universe, which
   has a welcome of its own and no free corner: then it waits for another screen or for the next visit. */
function greet() {
  if (pref('met')) return;
  const wait = setInterval(() => {
    if (document.querySelector('dialog[open], #view .astro.whole')) return;
    clearInterval(wait);
    put('met', Date.now());
    import('./help.js').then(
      m => m.welcome(show),
      () => put('met'), // next time then
    );
  }, 2500);
}
/* somebody with cases or lists of their own hears now and then that they are in no file yet. The words are in js/inv/copies.js. */
setTimeout(() => {
  if (Date.now() - pref('copy.told', 0) < 3 * 864e5 || !pref('copy.days', 14)) return;
  if (pref('case') || ['fus.words', 'cams.mine', 'astro.saved'].some(k => pref(k)?.length))
    import('./inv/copies.js').then(m => m.remind()).catch(() => {});
}, 25000);

/* The reader's watch words. The Fusion Center looks for them itself while it is on screen; on every other screen they are looked for
   here, every 15 minutes, unless the browser was told to save data. How many matches nobody has seen yet stands on its button. */
const count = (area, n, words) => {
  const a = nav.querySelector('.' + area);
  a.querySelector('.count')?.remove();
  n ? a.setAttribute('aria-label', words) : a.removeAttribute('aria-label');
  if (n) a.append(h('b', { class: 'count' }, n > 99 ? '99+' : n));
};
const alerts = () => {
  const l = pref('fus.told')?.new,
    n = pref('fus.words')?.length && Array.isArray(l) ? l.length : 0;
  count('fusion', n, `Fusion Center, ${plural(n, 'new alert')}`);
};
/* the same for watched items of the cases: how many changed and were not looked at yet (js/inv/watch.js) */
const changes = () => {
  const n = Object.values(pref('watch.new') || {}).reduce((k, l) => k + (l?.length || 0), 0);
  count('investigate', n, `Investigate, ${plural(n, 'watched item')} changed`);
};
addEventListener('hb:alerts', alerts);
addEventListener('hb:watched', changes);
addEventListener('storage', e => {
  if (e.key === 'hb.fus.told') alerts(); // seen in another tab
  if (e.key === 'hb.watch.new') changes();
});
alerts();
changes();
let looking = false;
const watchWords = async () => {
  if (
    looking ||
    document.hidden ||
    !navigator.onLine ||
    navigator.connection?.saveData ||
    document.body.dataset.area === 'fusion'
  )
    return;
  if (!pref('fus.words')?.length || Date.now() - (pref('fus.told')?.at || 0) < 15 * 6e4) return;
  looking = true;
  await import('./fusion/watch.js').then(m => m.look()).catch(() => {});
  looking = false;
};
/* Cases whose watched items are due are checked on every screen too. Investigate does it itself while it is open. */
let round = false;
const watchCases = async () => {
  if (
    round ||
    document.hidden ||
    !navigator.onLine ||
    navigator.connection?.saveData ||
    document.body.dataset.area === 'investigate'
  )
    return;
  // without a case there is nothing to look at, and locked cases are left alone
  if (Date.now() < pref('watch.next', pref('case') ? 0 : Infinity) || (await caseLock.closed())) return;
  round = true;
  await import('./inv/watch.js').then(m => m.checkDue()).catch(() => {});
  round = false;
};
const look = () => watchWords().then(watchCases);
setTimeout(() => {
  look();
  setInterval(look, 6e4);
  document.addEventListener('visibilitychange', look);
}, 20000); // the first screen comes first

/* the loading screen of index.html: says what is being done until the first screen can be used, and never comes back */
let cover = $('#loading'),
  usable;
const firstScreen = new Promise(r => (usable = r)),
  FETCH = 'Fetching the newest data',
  step = text => cover?.querySelector('ul').append(h('li', text)),
  uncover = () => {
    const c = cover;
    cover = null;
    usable();
    if (!c) return;
    greet();
    c.classList.add('done'); // it fades, and the screen below can be used from this moment on
    setTimeout(() => c.remove(), 300);
  };

// a button that needs the cases, and a reader who did not open them
addEventListener('unhandledrejection', e => {
  if (e.reason?.name !== 'Locked') return;
  e.preventDefault();
  toast(e.reason.message, 'bad');
});

/* routes: each view is built once and kept */
const views = {};
let cur;
async function build(area) {
  if (area === 'map') {
    // the map's servers are greeted while the map itself is still loading
    for (const u of ['server.arcgisonline.com', 'services.arcgisonline.com', 'tiles.openfreemap.org', 'tiles.mapterhorn.com'])
      document.head.append(h('link', { rel: 'preconnect', href: 'https://' + u, crossOrigin: 'anonymous' }));
    const m = await import('./map/map.js');
    const w = m.worldView();
    const sides = () => (sideBtn.textContent = w.sidesOff ? 'Show panels' : 'Hide panels');
    sides();
    addEventListener('hb:sides', sides);
    return { el: w.el, open: s => w.open(MODULES[s] ? s : 'world'), drawn: w.drawn };
  }
  if (area === 'astro') return (await import('./astro/astro.js')).astro();
  if (area === 'investigate') return (await import('./inv/desk.js')).desk();
  // these two read their data before they show anything
  const m = await (area === 'cameras' ? import('./cams/cams.js') : import('./fusion/fusion.js'));
  step(FETCH);
  return area === 'cameras' ? m.cameras() : m.fusion();
}
// opened, here or in Settings: the question makes room for Investigate
addEventListener('hb:cases', () => document.body.dataset.area === 'investigate' && !views.investigate && go());
const AREAS = ['map', 'cameras', 'astro', 'investigate', 'fusion'],
  NAMES = { cameras: 'Cameras', astro: 'Astro', investigate: 'Investigate', fusion: 'Fusion Center' };
const shown = {}; // screen -> the address it had when it was last seen
let was;
/** Shows the screen of the current address. say: a message for when that screen is there. */
async function go(say) {
  const parts = (location.hash || '#/map/world').split('/'),
    [, area = 'map', sub = ''] = parts;
  let a = area;
  if (!AREAS.includes(a) || (a === 'map' && sub && !Object.hasOwn(MODULES, sub))) {
    history.replaceState(null, '', '#/map/world');
    return go('There is no screen at that address. This is the world map.');
  }
  const mod = a === 'map' ? sub || 'world' : '',
    token = (cur = Symbol());
  const mark = (el, f) =>
    el.querySelectorAll('a').forEach(l => {
      const on = f(l);
      on ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current');
      // only this strip may move, never the page
      if (on && el.scrollWidth > el.clientWidth) el.scrollLeft = l.offsetLeft - (el.clientWidth - l.offsetWidth) / 2;
    });
  document.body.dataset.area = a;
  mark(mods, l => l.getAttribute('href') === '#/map/' + mod);
  mark(nav, l => l.classList.contains(a));
  sideBtn.hidden = resetBtn.hidden = a !== 'map';
  const name = a === 'map' ? MODULES[mod].name : NAMES[a];
  secB.textContent = a === 'map' ? name : '';
  document.title = name + ' · Highbrow';
  $('#where').textContent = a === 'map' && mod !== 'world' ? `${name}, map section` : a === 'map' ? 'World map' : name;
  if (!views[a]) {
    swapIn(view, h('p', { class: 'boot' }, 'Loading…'));
    step(a === 'map' ? 'Building the map' : `Opening ${a === 'fusion' ? 'the ' : ''}${name}`);
  }
  try {
    if (a === 'investigate' && !views[a] && (await caseLock.closed())) {
      // nothing of it is built before the cases are open
      const s = (await import('./caselock.js')).screen();
      if (cur !== token) return;
      swapIn(view, s.el);
      window.highbrowStarted = true;
      was = a;
      uncover();
      if (!document.querySelector('dialog[open]')) s.focus();
      return;
    }
    const v = await (views[a] ||= build(a));
    if (cur !== token) return;
    if (v.el.parentNode !== view) {
      view.classList.toggle('glides', !cover); // a screen fades in, but not under the loading screen
      swapIn(view, v.el);
    }
    // not before, or a slow phone would show it only while loading; nor after open(), which waits for the map's layers
    if (say) toast(say);
    window.highbrowStarted = true;
    // after moving to another part, the keyboard and screen readers continue there
    if (was && was !== a && !document.querySelector('dialog[open]')) view.focus({ preventScroll: true });
    was = a;
    // the same tab of it as before: it goes on where the reader left it
    const back = shown[a] === location.hash || (a === 'map' && sameMap(shown[a], location.hash));
    shown[a] = location.hash;
    const opened = v.open?.(sub);
    shown[a] = location.hash; // a screen may have put into it what it shows
    dispatchEvent(new Event('hb:shown'));
    if (v.drawn) {
      // opening the map starts its data, but the globe can be used as soon as it is drawn, however slow the sources are
      step(FETCH);
      v.drawn.then(uncover);
    }
    await opened;
    uncover();
    if (cur === token && back) rollBack(v.el);
  } catch (e) {
    console.error(e);
    cover?.remove(); // at once, so that it never hides the message
    delete views[a];
    window.highbrowStarted = true;
    const gl = a === 'map' && /webgl|context/i.test(e.message),
      net = /import|fetch|load|reached|offline/i.test(e.message);
    set(
      view,
      h(
        'div',
        { class: 'boot' },
        h('p', `${name} could not start.`),
        h(
          'p',
          { class: 'note' },
          gl
            ? 'The globe needs WebGL. Check that hardware acceleration is on in your browser.'
            : net
              ? 'A part of it did not arrive. Check the connection and try again.'
              : 'Something went wrong inside the app: ' + e.message,
        ),
        btn('Try again', () => go()),
      ),
    );
  }
}

/* Back first closes an open window and leaves the screen behind it alone. Any other way to a new address closes them all.
   Browsers without the Navigation interface cannot tell the two apart; there the window closes and the screen follows. */
const nth = () => window.navigation?.currentEntry?.index ?? null;
let entry = nth(),
  returning = 0;
addEventListener('hb:entry', () => (entry = nth())); // the map noted a place to come back to
addEventListener('hashchange', () => {
  const now = nth(),
    windows = [...document.querySelectorAll('dialog[open]')];
  document.querySelectorAll('.menu').forEach(m => m.shut?.(false));
  if (returning && now === entry) {
    returning = clearTimeout(returning);
    return; // we are back on the screen that was never left
  }
  if (windows.length && entry != null && now < entry) {
    windows.at(-1).close();
    returning = setTimeout(() => (returning = 0), 1500);
    return history.go(entry - now);
  }
  windows.forEach(d => d.close());
  entry = now;
  remember();
  // another tab went over to a newer version: this screen must not be put together from the files of two
  if (update.outdated()) return update.useNew();
  go();
});

/* Opened without an address, the app goes on where it was left within the last day. A screen that never came up the last time
   (it may be too much for this device) is not tried again by itself. */
function remember(tried) {
  put('last', { hash: location.hash, at: Date.now(), ...(tried && { tried }) });
}
document.addEventListener('visibilitychange', () => document.hidden && window.highbrowStarted && remember());
addEventListener('pagehide', () => window.highbrowStarted && remember());
if (location.hash.length < 2) {
  const last = pref('last');
  if (last && !last.tried && Date.now() - last.at < 864e5 && /^#\/\w/.test(last.hash)) {
    // the mark says that the Universe wrote this address itself: it goes on at exactly the same picture (see universe.js)
    history.replaceState(last.hash.startsWith('#/astro/universe/') ? { universe: 1 } : null, '', last.hash);
    remember(true);
    setTimeout(() => window.highbrowStarted && !document.hidden && remember(), 15000);
  }
}
go();

/* works offline, and says when a newer version is ready */
addEventListener('offline', () =>
  toast('You are offline. What is stored here is shown, with its age. Live layers and lookups will not answer.'),
);
update.start(firstScreen);
