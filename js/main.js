import { h, set, btn, modal, link, $, toast, day, debounce, num } from './core/dom.js';
import { get as pref, put, secret } from './core/store.js';
import { hasRelay } from './core/net.js';
import { findPlaces } from './core/geo.js';
import { MODULES } from './map/layers.js';

const top = $('#top'),
  view = $('#view');
const areas = [
  ...Object.entries(MODULES).map(([id, m]) => ['#/map/' + id, m.name, id === 'world']),
  ['sep'],
  ['#/astro', 'Astro', true],
  ['#/investigate', 'Investigate', true],
  ['#/fusion', 'Fusion Center', true],
];
const mark = () =>
  h(
    'svg:svg',
    { viewBox: '0 0 32 32', 'aria-hidden': 'true' },
    h('svg:path', {
      class: 'brow',
      d: 'M4 13Q16 1 28 9',
      fill: 'none',
      stroke: '#ff8552',
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
    }),
    h('svg:circle', { cx: 16, cy: 21, r: 7, fill: '#e9e4d8' }),
    h('svg:circle', { cx: 18, cy: 20, r: 2.6, fill: '#0b0f1a' }),
  );
const date = h('small');
const tick = () => {
  date.textContent =
    new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) +
    '  ' +
    new Date().toTimeString().slice(0, 5);
};
tick();
setInterval(tick, 2e4);
const nav = h(
  'nav',
  { class: 'nav', 'aria-label': 'Main' },
  areas.map(a => (a[0] === 'sep' ? h('span', { class: 'sep' }) : h('a', { href: a[0], class: a[2] ? 'area' : '' }, a[1]))),
);

/* go to a place */
const gi = h('input', { type: 'search', placeholder: 'Go to a place…', 'aria-label': 'Go to a place', autocomplete: 'off' }),
  sg = h('div', { class: 'sugg', hidden: true });
const goTo = p => {
  sg.hidden = true;
  gi.value = p.name;
  if (!location.hash.startsWith('#/map') && location.hash !== '') location.hash = '#/map/world';
  import('./map/map.js').then(m => m.worldView().go(p));
};
const list = l => {
  set(
    sg,
    l.length
      ? l.map(p =>
          h('button', { type: 'button', onclick: () => goTo(p) }, p.name, p.sub && h('span', { class: 'fine' }, '  ' + p.sub)),
        )
      : h('p', { class: 'note', style: { padding: '6px' } }, 'No place found.'),
  );
  sg.hidden = false;
};
let n = 0;
const suggest = debounce(async () => {
  const q = gi.value.trim(),
    me = ++n;
  if (q.length < 2) {
    sg.hidden = true;
    return;
  }
  const l = await findPlaces(q, { online: false });
  if (me === n) l.length ? list(l) : (sg.hidden = true);
}, 180);
gi.addEventListener('input', suggest);
document.addEventListener('pointerdown', e => {
  if (!gf.contains(e.target)) sg.hidden = true;
});
gi.addEventListener('keydown', e => {
  if (e.key === 'Escape') sg.hidden = true;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    sg.querySelector('button')?.focus();
  }
});
const gf = h(
  'form',
  {
    class: 'goto',
    role: 'search',
    onsubmit: async e => {
      e.preventDefault();
      n++;
      const q = gi.value.trim();
      if (!q) return;
      const l = await findPlaces(q);
      l.length === 1 || (l[0] && l[0].name.toLowerCase() === q.toLowerCase() && l[0].pop > 3e5) ? goTo(l[0]) : list(l);
    },
  },
  gi,
  btn('Go', null, '', { type: 'submit' }),
  sg,
);
const sideBtn = btn(
    'Hide layers',
    async () => {
      const m = await import('./map/map.js');
      sideBtn.textContent = m.worldView().toggleSides() ? 'Show layers' : 'Hide layers';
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
  nav,
  h('div', { class: 'topright' }, sideBtn, gf, resetBtn, btn('Settings', settings, 'sm')),
);

/* settings */
export function settings() {
  const keep = h('input', { type: 'checkbox', checked: secret.kept('claude') }),
    key = h('input', { type: 'password', value: secret.get('claude'), placeholder: 'sk-ant-…', autocomplete: 'off' }),
    rel = h('input', { value: pref('relay', ''), placeholder: 'https://your-relay.example.workers.dev' }),
    sh = h('input', { type: 'password', value: secret.get('shodan'), autocomplete: 'off' });
  const d = modal(
    'Settings',
    h('p', { class: 'note' }, 'Everything works without these. Each one adds something. They stay in this browser.'),
    h('h3', 'Claude'),
    h(
      'p',
      { class: 'note' },
      'Written analysis, questions about a graph, and the analyst in the Fusion Center. Needs your own API key from ',
      link('the Claude Console', 'https://platform.claude.com/settings/keys'),
      '. You pay for what you use. Questions, and the graph or feed they are about, are sent to Anthropic.',
    ),
    h('label', { class: 'f', style: { margin: '8px 0' } }, 'API key', key),
    h('label', { class: 'ck' }, keep, 'Keep the keys on this device. Leave off on a shared computer.'),
    h('h3', 'Relay'),
    h(
      'p',
      { class: 'note' },
      'Some free sources refuse web pages from other sites: live aircraft, three months of world news, certificate history. A small relay you run yourself fixes that. The file ',
      h('span', { class: 'mono' }, 'relay/worker.js'),
      ' in the repository sets one up on a free Cloudflare account.',
    ),
    h('label', { class: 'f', style: { margin: '8px 0' } }, 'Relay address', rel),
    h('h3', 'Shodan'),
    h('p', { class: 'note' }, 'Optional. Turns on the full Shodan record for an address.'),
    h('label', { class: 'f', style: { margin: '8px 0' } }, 'Shodan key', sh),
    h(
      'div',
      { class: 'row', style: { marginTop: '14px' } },
      btn(
        'Save',
        () => {
          secret.set('claude', key.value.trim(), keep.checked);
          secret.set('shodan', sh.value.trim(), keep.checked);
          const r = rel.value.trim();
          if (r && !/^https:\/\//.test(r)) return toast('The relay address must start with https://');
          put('relay', r || undefined);
          d.close();
          toast('Saved');
        },
        'hot',
      ),
      btn('Remove all keys', () => {
        secret.set('claude');
        secret.set('shodan');
        key.value = sh.value = '';
        toast('Keys removed');
      }),
    ),
  );
}
addEventListener('hb:settings', settings);

/* routes: each view is built once and kept */
const views = {};
let cur;
async function build(area) {
  if (area === 'map') {
    const m = await import('./map/map.js');
    const w = m.worldView();
    return { el: w.el, open: s => w.setModule(MODULES[s] ? s : 'world') };
  }
  if (area === 'astro') return (await import('./astro/astro.js')).astro();
  if (area === 'investigate') return (await import('./inv/desk.js')).desk();
  return (await import('./fusion/fusion.js')).fusion();
}
async function go() {
  const [, area = 'map', sub = ''] = (location.hash || '#/map/world').split('/');
  const a = ['map', 'astro', 'investigate', 'fusion'].includes(area) ? area : 'map';
  const token = (cur = Symbol());
  nav.querySelectorAll('a').forEach(l => {
    const on =
      a === 'map' ? l.getAttribute('href') === '#/map/' + (MODULES[sub] ? sub : 'world') : l.getAttribute('href') === '#/' + a;
    on ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current');
    if (on && innerWidth <= 860) l.scrollIntoView({ inline: 'center', block: 'nearest' });
  });
  sideBtn.hidden = resetBtn.hidden = a !== 'map';
  if (!views[a]) set(view, h('p', { class: 'boot' }, 'Loading…'));
  try {
    const v = await (views[a] ||= build(a));
    if (cur !== token) return;
    if (v.el.parentNode !== view) view.replaceChildren(v.el);
    document.title =
      (a === 'map' ? MODULES[sub]?.name || 'World' : { astro: 'Astro', investigate: 'Investigate', fusion: 'Fusion Center' }[a]) +
      ' · Highbrow';
    await v.open?.(sub);
  } catch (e) {
    console.error(e);
    delete views[a];
    set(
      view,
      h(
        'div',
        { class: 'boot', style: { textAlign: 'center' } },
        h('p', 'This part could not start: ' + e.message),
        a === 'map' &&
          h('p', { class: 'note' }, 'The globe needs WebGL. Check that hardware acceleration is on in your browser.'),
      ),
    );
  }
}
addEventListener('hashchange', go);
go();
