import { h, set, btn, modal, link, $, toast, zoneName, compact, swapIn, rollBack } from './core/dom.js';
import { get as pref, put, secret, vault, room, persist } from './core/store.js';
import { placeBox } from './core/placebox.js';
import { MODULES } from './map/layers.js';

const top = $('#top'),
  view = $('#view');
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

/* go to a place */
const gf = placeBox(
  p => {
    if (!location.hash.startsWith('#/map') && location.hash !== '') location.hash = '#/map/world';
    import('./map/map.js').then(m => m.worldView().go(p));
  },
  { label: 'Go to a place', placeholder: compact() ? 'Place…' : 'Go to a place…' },
);
const sideBtn = btn(
    'Hide panels',
    async () => {
      const m = await import('./map/map.js');
      sideBtn.textContent = m.worldView().toggleSides() ? 'Show panels' : 'Hide panels';
    },
    'ghost sm hide-s',
  ),
  resetBtn = btn('Reset map', async () => (await import('./map/map.js')).worldView().reset(), 'ghost sm hide-s');
top.append(
  h(
    'a',
    { class: 'logo', href: '#/map/world', 'aria-label': 'Highbrow, world map' },
    mark(),
    h('span', h('b', 'Highbrow'), date),
  ),
  mods,
  nav,
  h('div', { class: 'topright' }, sideBtn, resetBtn, gf, btn('Settings', settings, 'sm')),
);
$('#skip').addEventListener('click', e => {
  e.preventDefault(); // the address holds the screen, so the link must not change it
  view.focus();
});

/* settings */
const mb = n => (n < 1e6 ? 'less than 1 MB' : n < 1e9 ? Math.round(n / 1e6) + ' MB' : (n / 1e9).toFixed(1) + ' GB');
export function settings() {
  // While the keys are locked their boxes cannot be filled in: what is in the lock is not known, so saving would throw it away.
  const locked = vault.locked(),
    shut = locked && { disabled: true, placeholder: 'Locked. Unlock your keys above to see or change it.' },
    field = (label, el) => h('label', { class: 'f', style: { margin: '8px 0' } }, label, el),
    key = h('input', { type: 'password', value: secret.get('claude'), placeholder: 'sk-ant-…', autocomplete: 'off', ...shut }),
    sh = h('input', { type: 'password', value: secret.get('shodan'), autocomplete: 'off', ...shut }),
    rel = h('input', {
      value: pref('relay', ''),
      placeholder: 'https://your-relay.example.workers.dev',
      inputmode: 'url',
      autocomplete: 'off',
    }),
    relKey = h('input', { type: 'password', value: secret.get('relay'), autocomplete: 'off', ...shut }),
    pass = h('input', { type: 'password', autocomplete: 'new-password' }),
    how = h(
      'select',
      { 'aria-label': 'Where to keep the keys', disabled: locked },
      h('option', { value: 'tab' }, 'Forget them when this tab closes'),
      h('option', { value: 'pass' }, 'Keep them, locked with a passphrase'),
      h('option', { value: 'open' }, 'Keep them without a lock'),
    ),
    passF = field('Passphrase. It cannot be recovered; if you forget it, enter the keys again.', pass),
    risk = h(
      'p',
      { class: 'err' },
      'Any other page on ',
      location.host,
      ' could read keys kept without a lock. On GitHub Pages that means every site of the same account.',
    ),
    relayMsg = h('p', { class: 'note', role: 'status' }),
    roomMsg = h('p', { class: 'note' }, '…');
  how.value = vault.exists() ? 'pass' : secret.anyKept() ? 'open' : 'tab';
  const showHow = () => {
    passF.hidden = locked || how.value !== 'pass';
    risk.hidden = how.value !== 'open';
  };
  how.onchange = showHow;
  showHow();
  if (vault.exists() && !vault.locked()) pass.placeholder = 'Leave empty to keep the one you have';

  const cleanRelay = () => rel.value.trim().replace(/\/+$/, '');
  const testRelay = async () => {
    const u = cleanRelay();
    if (!/^https:\/\/[^\s/]+/.test(u)) return set(relayMsg, 'The relay address must start with https://');
    set(relayMsg, 'Asking the relay…');
    try {
      const r = await fetch(u + '/?ping', {
          headers: relKey.value.trim() ? { 'X-Relay-Key': relKey.value.trim() } : {},
          signal: AbortSignal.timeout(15000),
        }),
        t = (await r.text()).slice(0, 300);
      set(
        relayMsg,
        r.ok && t.includes('ok')
          ? 'The relay works.'
          : r.headers.get('X-Relay')
            ? 'The relay answered: ' + t
            : 'Something answers there, but it is not this relay.',
      );
    } catch {
      set(relayMsg, 'No answer. Check the address, and that the worker is deployed with the current relay/worker.js.');
    }
  };
  const save = async () => {
    const v = { claude: key.value.trim(), shodan: sh.value.trim(), relay: relKey.value.trim() },
      u = cleanRelay();
    // everything is checked before anything is stored
    if (u && !/^https:\/\/[^\s/]+/.test(u)) {
      rel.focus();
      return toast('The relay address must start with https://', 'bad');
    }
    const some = Object.values(v).some(Boolean),
      newPass =
        how.value === 'pass' &&
        some &&
        (pass.value || !vault.exists() || Object.entries(v).some(([k, x]) => x !== secret.get(k)));
    if (newPass && pass.value.length < 8) {
      pass.focus();
      return toast(
        vault.exists()
          ? 'The keys changed. Enter the passphrase to lock them again, at least 8 characters.'
          : 'Choose a passphrase of at least 8 characters.',
        'bad',
      );
    }
    let ok = put('relay', u || undefined);
    if (vault.locked()) {
      // only the address can have changed; the lock and what is in it stay as they are
      if (!ok) return toast('This browser refused to store the settings.', 'bad');
      dispatchEvent(new Event('hb:keys'));
      d.close();
      return toast('Saved. Your keys stay locked.');
    }
    for (const [k, x] of Object.entries(v)) ok = secret.set(k, x, how.value === 'open') && ok;
    if (newPass) ok = (await vault.close(pass.value)) && ok;
    else if (how.value !== 'pass' || !some) vault.drop();
    if (!ok)
      return toast(
        'This browser refused to store the settings. They may be gone when the page closes. Private windows and blocked site data cause this.',
        'bad',
      );
    dispatchEvent(new Event('hb:keys'));
    d.close();
    toast('Saved');
  };
  const unlock = h(
    'form',
    {
      class: 'row',
      style: { margin: '10px 0' },
      onsubmit: async e => {
        e.preventDefault();
        if (await vault.open(e.target.elements[0].value)) {
          dispatchEvent(new Event('hb:keys'));
          d.close();
          toast('Keys unlocked for this tab');
          settings(); // now they can be seen and changed
        } else toast('That passphrase does not fit.', 'bad');
      },
    },
    h(
      'label',
      { class: 'f grow' },
      'Your keys are locked. Passphrase',
      h('input', { type: 'password', autocomplete: 'current-password' }),
    ),
    btn('Unlock', null, 'hot', { type: 'submit' }),
  );
  const d = modal(
    'Settings',
    h('p', { class: 'note' }, 'Everything works without these. Each one adds something.'),
    locked && unlock,
    h('h3', 'Claude'),
    h(
      'p',
      { class: 'note' },
      'Written analysis, questions about a graph, and the analyst in the Fusion Center. Needs your own API key from ',
      link('the Claude Console', 'https://platform.claude.com/settings/keys'),
      '. You pay for what you use. Questions, and the graph or feed they are about, are sent to Anthropic.',
    ),
    field('Claude API key', key),
    h('h3', 'Relay'),
    h(
      'p',
      { class: 'note' },
      'Some free sources refuse web pages from other sites: live aircraft, three months of world news, certificate history. A small relay you run yourself fixes that. The file ',
      link('relay/worker.js', 'https://github.com/azayfman/eyebrows./blob/main/relay/worker.js', { class: 'mono' }),
      ' explains how to set one up on a free Cloudflare account.',
    ),
    field('Relay address', rel),
    field('Relay password, if you set one', relKey),
    h('div', { class: 'row' }, btn('Test the relay', testRelay, 'sm'), relayMsg),
    h('h3', 'Shodan'),
    h('p', { class: 'note' }, 'Optional. Turns on the full Shodan record for an internet address.'),
    field('Shodan key', sh),
    h('h3', 'Keeping the keys'),
    how,
    passF,
    risk,
    h(
      'div',
      { class: 'row', style: { marginTop: '14px' } },
      btn('Save', save, 'hot'),
      btn('Remove all keys', () => {
        if (vault.locked() && !confirm('Your keys are locked. Remove them for good?')) return;
        for (const k of ['claude', 'shodan', 'relay']) secret.set(k);
        vault.drop();
        key.value = sh.value = relKey.value = '';
        dispatchEvent(new Event('hb:keys'));
        toast('Keys removed. The relay address stays until you clear it.');
        if (locked) {
          d.close();
          settings();
        }
      }),
    ),
    h('h3', 'Space on this device'),
    roomMsg,
  );
  const showRoom = async () => {
    const r = await room();
    if (!r) return set(roomMsg, 'This browser does not say how much space the site uses.');
    set(
      roomMsg,
      `Cases, evidence and stored copies use ${mb(r.usage)}. `,
      r.kept
        ? 'The browser has agreed to keep them.'
        : 'The browser has not promised to keep them, and may delete them when space runs low. Safari can do so after a week without a visit, unless Highbrow is on the home screen (Share, then Add to Home Screen). Export what matters. ',
      !r.kept &&
        btn(
          'Ask it to keep them',
          async () => {
            toast((await persist(true)) ? 'The browser agreed to keep them' : 'The browser said no. Export what matters.');
            showRoom();
          },
          'sm',
        ),
    );
  };
  showRoom();
}
addEventListener('hb:settings', settings);

/* the loading screen of index.html: says what is being done until the first screen can be used, and never comes back */
let cover = $('#loading');
const FETCH = 'Fetching the newest data',
  step = text => cover?.querySelector('ul').append(h('li', text)),
  uncover = () => {
    const c = cover;
    cover = null;
    if (!c) return;
    c.classList.add('done'); // it fades, and the screen below can be used from this moment on
    setTimeout(() => c.remove(), 300);
  };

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
    if (w.sidesOff) sideBtn.textContent = 'Show panels';
    return { el: w.el, open: s => w.setModule(MODULES[s] ? s : 'world'), drawn: w.drawn };
  }
  if (area === 'astro') return (await import('./astro/astro.js')).astro();
  if (area === 'investigate') return (await import('./inv/desk.js')).desk();
  // these two read their data before they show anything
  const m = await (area === 'cameras' ? import('./cams/cams.js') : import('./fusion/fusion.js'));
  step(FETCH);
  return area === 'cameras' ? m.cameras() : m.fusion();
}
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
  document.title = name + ' · Highbrow';
  $('#where').textContent = a === 'map' && mod !== 'world' ? `${name}, map section` : a === 'map' ? 'World map' : name;
  if (!views[a]) {
    swapIn(view, h('p', { class: 'boot' }, 'Loading…'));
    step(a === 'map' ? 'Building the map' : `Opening ${a === 'fusion' ? 'the ' : ''}${name}`);
  }
  try {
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
    const back = shown[a] === location.hash;
    shown[a] = location.hash;
    const opened = v.open?.(sub);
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
    history.replaceState(null, '', last.hash);
    remember(true);
    setTimeout(() => window.highbrowStarted && !document.hidden && remember(), 15000);
  }
}
go();

/* works offline, and says when a newer version is ready */
addEventListener('offline', () => toast('You are offline. Stored copies are shown; live layers and lookups will not answer.'));
if ('serviceWorker' in navigator && (location.protocol === 'https:' || pref('sw-test')))
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js'),
        hadOne = !!navigator.serviceWorker.controller;
      const offer = w => {
        if (!hadOne || !w) return;
        const use = async () => {
          const { M, flush } = await import('./inv/model.js').catch(() => ({}));
          if (M) await flush();
          navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
          w.postMessage('switch');
        };
        // straight after opening nothing can be lost, so the switch happens by itself
        if (performance.now() < 5000) return use();
        toast(h('span', 'A newer version of Highbrow is ready. ', btn('Reload', use, 'sm')), 'stay');
      };
      if (reg.waiting) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => w.state === 'installed' && offer(w));
      });
      // once this visit has settled, the data it loaded and the larger libraries are stored too
      navigator.serviceWorker.ready.then(r =>
        setTimeout(
          () => {
            r.active?.postMessage({
              had: performance
                .getEntriesByType('resource')
                .map(x => x.name)
                .filter(u => u.includes('/data/')),
            });
            r.active?.postMessage('later');
          },
          pref('sw-test') ? 1500 : 12000,
        ),
      );
      setInterval(() => document.hidden || reg.update().catch(() => {}), 36e5);
    } catch {
      /* the site works without it */
    }
  });
