import {
  h,
  set,
  btn,
  table,
  toast,
  copy,
  modal,
  menu,
  plural,
  when,
  ago,
  num,
  debounce,
  download,
  compact,
  tabs,
} from '../core/dom.js';
import { hasClaude, into, lookNote, mayLook, needKey, price } from '../core/claude.js';
import { toolbox } from '../fusion/tools.js';
import * as G from './model.js';
import { M, bus, KINDS, kindName, node } from './model.js';
import { LOOKUPS, byId, forKind } from './lookups.js';
import { graphView, DASH, LEGEND } from './graph.js';
import { lookup, running } from './jobs.js';
import { doubles, learnPlaces, words as plainWords } from './kinds.js';
import { brief, briefCut, examples, plain } from './questions.js';
import { startSide } from './startside.js';
import { itemSide, ask, askAll, askLink, askMerge, keepApart } from './itemside.js';
import { linkForm, dropLink } from './linkform.js';
import { jobBar } from './jobbar.js';
import { copyTo } from './bring.js';
import { showBin, inBin } from './bin.js';
import { branchView } from './branches.js';
import { risky } from './risky.js';
import { howto } from './howto.js';
import { showCase, viewOf } from './onmap.js';
import { openSample } from './sample.js';
// The graph tab: the graph itself, its toolbar, the list view and the questions. The two sides have files of their own.
/** Goes to the world map. A section of the map that opens lets go of what was chosen, so it is opened before anything is shown. */
const worldMap = async () => {
  location.hash = '#/map/world';
  const S = (await import('../map/map.js')).worldView();
  S.setModule('world');
  return S;
};
export const toMap = async n => {
  const way = routeOf(n);
  if (way) return wayToMap(n.label, way);
  const view = await viewOf(n),
    S = await worldMap();
  S.go({ name: n.label, sub: (view.area && n.facts.Kind) || kindName(n.kind), lat: n.lat, lon: n.lon, ...view });
};
/** Opens the part that lists all the app knows around a place. */
const aroundIt = async n => {
  location.hash = '#/investigate/around';
  (await import('./desk.js')).ask(
    'around',
    'place',
    n.label,
    n.lat != null ? { lat: n.lat, lon: n.lon, zoomTo: n.zoomTo } : undefined,
  );
};
/** Draws the way of a flight on the map: [[lon, lat], ...], the shortest line over the globe from stop to stop. */
export async function wayToMap(name, stops) {
  const [S, { shortest }] = await Promise.all([worldMap(), import('../map/measure.js')]),
    track = shortest(stops),
    [x, y] = [0, 1].map(i => track.map(p => p[i])),
    [lon, lat] = stops.at(-1);
  S.go({
    name,
    sub: 'Flight, the ring is where it lands',
    lon,
    lat,
    track,
    box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)],
  });
}
/** The stops of a flight on the graph that are linked with it, or null. */
export function routeOf(n) {
  if (n.kind !== 'flight') return null;
  const stop = rel => {
      const e = M.c.edges.find(e => e.label === rel && (e.a === n.id || e.b === n.id)),
        x = e && node(e.a === n.id ? e.b : e.a);
      return x?.lat != null && [x.lon, x.lat];
    },
    l = ['leaves from', 'stops at', 'flies to'].map(stop);
  return l[0] && l[2] ? l.filter(Boolean) : null;
}
const LAYOUTS = [
  ['organic', 'Organic'],
  ['tree', 'Tree'],
  ['branches', 'Branches'],
  ['circle', 'Circle'],
  ['kind', 'By kind'],
  ['groups', 'Groups'],
  ['list', 'List'],
];
const chosen = () => [...M.sel].map(node).filter(Boolean);
/** A short piece of line, drawn the way the graph draws a link of this certainty. */
const sample = c =>
  h(
    'svg:svg',
    { width: 30, height: 8, 'aria-hidden': 'true' },
    h('svg:line', {
      x1: 1,
      y1: 4,
      x2: 29,
      y2: 4,
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-dasharray': DASH[c].join(' ') || 'none',
      'stroke-linecap': c === 1 ? 'round' : 'butt',
    }),
  );

/* ---- words that items share ---- */
const COMMON = new Set(
  'the and for with from this that http https www com org net limited company group none yes not set active inactive true false unknown other international holding holdings registered global services europe north south east west united states kingdom'.split(
    ' ',
  ),
);
/** [{ w, l: items }] for words that stand in two to eight items which are not linked yet. */
function sharedWords() {
  const at = new Map(),
    places = new Set(M.c.nodes.filter(n => n.kind === 'country').flatMap(n => plainWords(n.label).split(' ')));
  for (const n of M.c.nodes) {
    if (n.kind === 'country') continue;
    const text = [
      n.label,
      n.note || '',
      ...Object.entries(n.facts)
        .filter(([k]) => !/score|list|short|title|country|status|type|kind|language|date|name of|registrar/i.test(k))
        .map(x => x[1]),
    ].join(' ');
    for (const w of new Set(text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.@-]{3,}/gu) || [])) {
      const t = w.replace(/[.-]+$/, '');
      if (t.length > 3 && !COMMON.has(t) && !places.has(t) && !/^[\d.-]{1,5}$/.test(t))
        (at.get(t) || at.set(t, []).get(t)).push(n);
    }
  }
  return [...at]
    .filter(([, l]) => l.length > 1 && l.length < 9 && l.slice(1).some(n => !G.linked(l[0].id).has(n.id)))
    .map(([w, l]) => ({ w, l }))
    .sort((a, b) => b.w.length - a.w.length);
}

export function graphTab() {
  let whole = false; // the graph fills the screen
  const V = graphView({
      menu: around,
      open: closer,
      line: linkForm,
      begin: () =>
        h(
          'div',
          { class: 'begin' },
          btn('Look up a company', () => el.ask('company')),
          btn('Look up a website', () => el.ask('quick')),
          btn('Open an example case', () => openSample(), 'hot'),
          btn('What do the buttons do?', () => howto(openSample), 'ghost'),
        ),
    }),
    ALL = LOOKUPS;
  /* ---- what can be done with items ---- */
  const act = {
    linked: s => G.pick(new Set(s.flatMap(n => [n.id, ...G.linked(n.id)]))),
    pin(s) {
      const all = s.every(n => n.pin);
      G.step(`${all ? 'unpinning' : 'pinning'} ${G.labels(s)}`);
      for (const n of s) n.pin = !all;
      G.changed();
    },
    watch(s) {
      const on = !s.every(n => M.c.targets.includes(n.id)),
        ids = new Set(s.map(n => n.id));
      G.step(`${on ? 'watching' : 'no longer watching'} ${G.labels(s)}`);
      M.c.targets = [...M.c.targets.filter(t => !ids.has(t)), ...(on ? ids : [])];
      G.changed();
      toast(
        on
          ? `Watching ${G.labels(s)}. The Case desk shows what changes${M.c.auto ? '' : ', and can check by itself'}.`
          : `No longer watching ${G.labels(s)}.`,
      );
    },
    hide(s) {
      G.step(`hiding ${G.labels(s)}`);
      for (const n of s) n.hide = true;
      G.pick([]);
      G.changed();
    },
    only(s) {
      const k = new Set(s.map(n => n.id));
      G.step('hiding the rest');
      for (const n of M.c.nodes)
        if (k.has(n.id)) delete n.hide;
        else n.hide = true;
      G.changed();
    },
    colour(s, c) {
      G.step(`the colour of ${G.labels(s)}`);
      for (const n of s)
        if (c) n.color = c;
        else delete n.color;
      G.changed();
    },
    kind(n, k) {
      const l = G.clean(k, n.label) || n.label,
        other = G.find(k, l, n.facts, n.lat != null && [n.lat, n.lon]);
      G.step(`the kind of “${n.label}”`);
      G.rename(n, l, k);
      G.changed();
      if (other && other !== n) askMerge([n, other]);
    },
    map: toMap,
    /** Looks for the position of a place or an address, and shows it when there is one answer. */
    async locate(n) {
      const c = M.c;
      await lookup([n], ['where']);
      const m = c === M.c && node(n.id);
      if (m?.lat != null) return toMap(m);
      const e = m && M.c.edges.find(e => e.a === m.id && e.label === 'may be');
      toast(
        e
          ? 'Several places fit. Choose the right one under “Selected”.'
          : `No place was found for “${n.label}”. Try it with the town and the country.`,
      );
    },
    way: routeOf,
    around: aroundIt,
    unlink: dropLink,
    /** These are not n. What came along with them only, such as the board of that other company, goes too. */
    refuse(n, l) {
      const out = new Set(l.map(o => o.id)),
        mine = q => q.note || q.pin || q.color || q.by === 'You' || G.sources(q).includes('You') || M.c.targets.includes(q.id);
      for (const i of l.flatMap(o => [...G.linked(o.id)])) {
        const q = node(i);
        if (q !== n && !mine(q) && [...G.linked(i)].every(k => out.has(k))) out.add(i);
      }
      G.remove([...out], { refuse: true });
      G.pick([n.id]);
    },
  };
  function unhide() {
    if (M.c.nodes.some(n => n.hide)) {
      G.step('showing hidden items');
      for (const n of M.c.nodes) delete n.hide;
    }
    G.showKinds([]);
    G.changed();
    V.refresh();
    chips();
    list();
  }
  /** Double click: goes closer, with the details beside it. It asks nobody anything: a name only leaves here when a lookup is chosen. */
  function closer(n) {
    G.pick([n.id]);
    V.near(n.id);
  }
  function around(n, x, y) {
    if (!n)
      return menu(x, y, [
        { t: 'Fit everything', run: V.fit },
        { t: 'Select all', run: () => G.pick(V.visible().map(q => q.id)) },
        { t: 'Show all places on the map', run: () => onMap() },
        { t: 'Show hidden items', run: unhide },
        { t: 'Bin', s: inBin() ? String(inBin()) : 'Empty', run: showBin },
        { t: 'Save as picture', run: picture },
      ]);
    // the item that was pressed counts, not what happened to be selected before
    if (!M.sel.has(n.id) && !V.several()) G.pick([n.id]);
    const s = M.sel.has(n.id) ? chosen() : [n],
      many = s.length > 1,
      fit = forKind(n.kind).filter(l => s.some(q => l.kinds.includes(q.kind) && l.fits(q)));
    const head = { head: many ? `${s.length} items` : G.nameOf(n) };
    menu(x, y, [
      head,
      fit.length > 0 && { t: 'Look up…', s: num(fit.length), run: () => lookMenu() },
      { t: 'Select linked', run: () => act.linked(s) },
      { t: V.several() ? 'Stop selecting several' : 'Select several', run: () => several(!V.several()) },
      { t: s.every(q => q.pin) ? 'Unpin' : 'Pin in place', run: () => act.pin(s) },
      many && { t: 'Link…', run: () => askLink(s) },
      many && { t: 'Merge…', run: () => askMerge(s) },
      { t: 'Copy', run: () => copy(s.map(q => q.label).join('\n')) },
      !many &&
        /^https?:/i.test(n.url) &&
        !risky()(n.url) && { t: 'Open source page', run: () => open(n.url, '_blank', 'noopener') },
      !many && (n.lat != null || routeOf(n)) && { t: 'Show on the map', run: () => toMap(n) },
      many && s.some(q => q.lat != null) && { t: 'Show on the map', run: () => onMap(s) },
      !many && n.kind === 'place' && { t: 'Everything around it', run: () => aroundIt(n) },
      { t: s.every(q => M.c.targets.includes(q.id)) ? 'Stop watching' : 'Watch in this case', run: () => act.watch(s) },
      { t: 'Copy to another case…', run: () => copyTo(s) },
      { t: many ? 'Hide items' : 'Hide item', run: () => act.hide(s) },
      { t: 'Delete', run: () => G.remove(s.map(q => q.id)) },
    ]);
    /** The lookups have a menu of their own, or what can be done with the item itself would stand below them, out of sight. */
    function lookMenu() {
      menu(x, y, [
        head,
        ...fit.map(l => ({
          t: l.name,
          s: s.some(q => running(q, l.id))
            ? 'Running'
            : s.every(q => q.miss?.[l.id])
              ? 'Not complete'
              : s.every(q => q.done?.[l.id])
                ? 'Done'
                : l.src,
          run: () =>
            ask(
              s.filter(q => l.kinds.includes(q.kind) && l.fits(q) && !running(q, l.id)),
              l.id,
            ),
        })),
        {
          t: 'Run several…',
          run: () =>
            askAll(
              s,
              ALL.filter(l => s.some(q => l.kinds.includes(q.kind))),
            ),
        },
      ]);
    }
  }
  async function picture() {
    try {
      download(M.c.id + '.png', await V.picture(), 'image/png');
    } catch (e) {
      toast(e.message, 'bad');
    }
  }

  /* ---- toolbar ---- */
  const layB = LAYOUTS.map(([id, n]) => btn(n, () => lay(id), 'sm')),
    listV = h('div', { class: 'wrap listv', hidden: true }),
    brV = branchView({
      visible: V.visible,
      found: () => (fi.value.trim() ? new Set(V.find(fi.value.trim()).map(n => n.id)) : null),
      sample,
      lookup: byId,
      ask: (n, id) => lookup([n], [id]),
    }),
    // on a phone the arrangements are one button with a menu, so that the picture gets their room
    layM = btn(
      '',
      () => {
        const r = layM.getBoundingClientRect();
        menu(
          r.left,
          r.bottom + 4,
          LAYOUTS.map(([id, t]) => ({ t, s: V.mode() === id ? 'Now' : '', run: () => lay(id) })),
        );
      },
      'sm laym',
      { 'aria-haspopup': 'menu' },
    ),
    full = btn('Full screen', () => fill(!whole), 'sm fullb', { 'aria-pressed': 'false' }),
    markLayout = () => {
      const m = V.mode();
      layB.forEach((b, i) => b.setAttribute('aria-pressed', LAYOUTS[i][0] === m));
      layM.textContent = `${LAYOUTS.find(x => x[0] === m)?.[1] || 'Arrange'} ▾`;
      layM.setAttribute('aria-label', `Arrange: ${LAYOUTS.find(x => x[0] === m)?.[1]}`);
      listV.hidden = m !== 'list';
      brV.el.hidden = m !== 'branches';
      V.el.hidden = m === 'list' || m === 'branches';
      brV.draw();
    };
  function lay(id) {
    if (id !== 'list' && id !== 'branches') V.el.hidden = false;
    V.layout(id);
    markLayout();
    if (id === 'list') list();
    else V.wake();
  }
  /** The graph over the whole screen, and back. */
  function fill(on) {
    whole = on;
    el.classList.toggle('full', on);
    document.documentElement.classList.toggle('graphfull', on);
    full.setAttribute('aria-pressed', on);
    full.textContent = on ? 'Leave full screen' : 'Full screen';
    drawSel();
    // the picture gets its new size first
    requestAnimationFrame(() => requestAnimationFrame(V.fit));
  }
  addEventListener('hashchange', () => whole && !/^#\/investigate\/graph/.test(location.hash) && fill(false));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.defaultPrevented && whole && !document.querySelector('dialog[open], .menu')) fill(false);
  });
  const un = btn('Undo', () => G.back(), 'sm'),
    re = btn('Redo', () => G.forth(), 'sm'),
    sv = btn('Select several', () => several(!V.several()), 'sm', { title: 'Each press on an item adds it or takes it away' }),
    fi = h('input', { type: 'search', placeholder: 'Find', 'aria-label': 'Find on the graph' }),
    found = h('span', { class: 'fine', 'aria-live': 'polite' });
  function several(on) {
    V.several(on);
    sv.setAttribute('aria-pressed', on);
    drawSel();
  }
  sv.setAttribute('aria-pressed', false);
  const search = () => {
    const q = fi.value.trim(),
      l = V.find(q);
    found.textContent = q ? plural(l.length, 'match', 'matches') : '';
    if (V.mode() === 'list') list();
    else if (V.mode() === 'branches') brV.draw();
    else if (l.length === 1) V.show(l[0].id);
    return l;
  };
  fi.oninput = debounce(search, 120);
  fi.onkeydown = e => {
    if (e.key !== 'Enter') return;
    const l = search();
    if (!l.length) return;
    G.pick(l.map(n => n.id));
    if (!V.el.hidden) V.show(l[0].id);
  };
  const mapB = btn('On the map', () => onMap(), 'sm', { title: 'All places of this case, with the links between them' });
  /** Shows the whole case on the world map, or as far as the items in s reach. */
  async function onMap(s) {
    if (!(await showCase(s && new Set(s.map(n => n.id)))))
      toast('Nothing here has a position yet. Press “Find it on the map” on a place, or save something from the map.');
  }
  const bar = h(
    'div',
    { class: 'gbar', role: 'toolbar', 'aria-label': 'Graph' },
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Arrange' }, layB),
    layM,
    btn('Fit', V.fit, 'sm', { title: 'Show everything' }),
    full,
    un,
    re,
    sv,
    btn('Link words', linkWords, 'sm', { title: 'Find items that share the same words or details' }),
    btn('Claude analysis', analyse, 'sm hot'),
    mapB,
    btn('How it works', () => howto(openSample), 'sm', { title: 'What each button does' }),
    h('span', { class: 'grow' }),
    found,
    fi,
  );
  // arrow keys move along the toolbar, as in the tabs
  bar.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key],
      l = [...bar.querySelectorAll('button:not(:disabled)')],
      i = l.indexOf(e.target);
    if (!d || i < 0) return;
    e.preventDefault();
    l[(i + d + l.length) % l.length].focus();
  });
  const drawUndo = () => {
    un.disabled = !G.canUndo();
    re.disabled = !G.canRedo();
    un.title = G.canUndo() ? `Undo ${G.nextUndo()}` : 'Nothing to undo';
    re.title = G.canRedo() ? `Redo ${G.nextRedo()}` : 'Nothing to redo';
  };

  /* ---- the selection, for when several items are chosen ---- */
  const selB = h('div', { class: 'selbar', role: 'group', 'aria-label': 'Selection', hidden: true }),
    drawSel = () => {
      const s = chosen(),
        small = whole || compact(),
        on = V.several() || s.length > 1 || (small && s.length > 0);
      selB.hidden = !on;
      // it lies over the picture, which must not move under the finger
      selB.classList.toggle('over', on && s.length === 1 && !V.several());
      if (!on) return;
      // in full screen and on a phone the panels are out of sight, so what was pressed is named here
      if (small && s.length === 1 && !V.several())
        return set(
          selB,
          h('b', { class: 'grow', 'aria-live': 'polite' }, G.nameOf(s[0])),
          btn(
            'Details',
            () => {
              fill(false);
              details();
            },
            'sm hot',
          ),
          btn('Close', () => G.pick([]), 'sm'),
        );
      const had = selB.contains(document.activeElement) && document.activeElement.textContent;
      set(
        selB,
        h('b', { 'aria-live': 'polite' }, `${num(s.length)} selected`),
        btn('All', () => G.pick(V.visible().map(n => n.id)), 'sm', { 'aria-label': 'Select all' }),
        btn('None', () => G.pick([]), 'sm', { disabled: !s.length, 'aria-label': 'Select none' }),
        btn('Link', () => askLink(chosen()), 'sm', { disabled: s.length < 2 }),
        btn('Merge', () => askMerge(chosen()), 'sm', { disabled: s.length < 2 }),
        s.some(n => n.lat != null) && btn('On the map', () => onMap(chosen()), 'sm'),
        btn(s.length > 1 ? 'Hide items' : 'Hide item', () => act.hide(chosen()), 'sm', { disabled: !s.length }),
        btn('Delete', () => G.remove([...M.sel]), 'sm bad', { disabled: !s.length }),
        (compact() || whole) &&
          btn(
            'Details',
            () => {
              if (whole) fill(false);
              details();
            },
            'sm',
            { disabled: !s.length },
          ),
        V.several() && btn('Done', () => several(false), 'sm hot'),
      );
      if (had) [...selB.querySelectorAll('button')].find(b => b.textContent === had)?.focus();
    };

  /* ---- the list ---- */
  let ticks = new Map();
  function list() {
    if (listV.hidden) return;
    const q = fi.value.trim(),
      hit = q && new Set(V.find(q).map(n => n.id)),
      l = G.byLinks(V.visible()).filter(n => !hit || hit.has(n.id)),
      away = M.c.nodes.length - V.visible().length,
      // sorting, the length of the list and the place of the keyboard stay when a lookup adds rows
      th = [...listV.querySelectorAll('th')],
      by = th.findIndex(t => t.getAttribute('aria-sort')),
      dir = th[by]?.getAttribute('aria-sort'),
      len = Math.max(400, listV.querySelectorAll('tbody tr').length),
      at = listV.contains(document.activeElement) && document.activeElement.closest('[data-id]')?.dataset.id,
      top = listV.scrollTop;
    ticks = new Map();
    const tick = n => {
      const i = h('input', {
        type: 'checkbox',
        checked: M.sel.has(n.id),
        'aria-label': `Select ${G.nameOf(n)}`,
        onclick: e => e.stopPropagation(),
        onchange: () => {
          const s = new Set(M.sel);
          i.checked ? s.add(n.id) : s.delete(n.id);
          G.pick(s);
        },
      });
      ticks.set(n.id, i);
      return h('label', { 'data-id': n.id }, i); // a larger mark to press on a phone
    };
    set(
      listV,
      h(
        'div',
        { class: 'row' },
        btn('Select all shown', () => G.pick(l.map(n => n.id)), 'sm', { disabled: !l.length }),
        btn('Select none', () => G.pick([]), 'sm'),
        h(
          'span',
          { class: 'fine' },
          `${plural(l.length, 'item')}${q ? ` with “${q}”` : ''}.${away ? ` ${plural(away, 'item is', 'items are')} hidden.` : ''}`,
        ),
        away > 0 && btn('Show hidden', unhide, 'sm'),
      ),
      l.length
        ? table(
            [
              { t: '', f: tick },
              { t: 'Item', head: true, f: n => G.nameOf(n), sort: n => n.label },
              { t: 'Kind', f: n => kindName(n.kind), sort: n => kindName(n.kind) },
              { t: 'Links', n: 1, f: n => G.linked(n.id).size, sort: n => G.linked(n.id).size },
              { t: 'Surest link', f: n => sureOf(n), sort: n => best(n) },
              { t: 'Source', f: n => G.sources(n).join(', '), sort: n => n.by },
              { t: 'Added', f: n => ago(n.at), sort: n => n.at },
              {
                t: 'Details',
                f: n =>
                  Object.entries(n.facts)
                    .slice(0, 2)
                    .map(([a, b]) => `${a}: ${String(b).slice(0, 60)}`)
                    .join('. ') + (Object.keys(n.facts).length > 2 ? ` and ${Object.keys(n.facts).length - 2} more` : ''),
              },
            ],
            l,
            { onpick: n => G.pick([n.id]), max: len, label: 'Items', cards: true },
          )
        : h('p', { class: 'note' }, q ? 'No item fits these words.' : 'Nothing is on the graph yet.'),
    );
    const b = by > 0 && listV.querySelectorAll('th')[by]?.querySelector('button');
    for (let i = 0; b && i < 2 && b.closest('th').getAttribute('aria-sort') !== dir; i++) b.click();
    listV.scrollTop = top;
    if (at) ticks.get(at)?.focus({ preventScroll: true });
  }
  const best = n => Math.max(0, ...M.c.edges.filter(e => e.a === n.id || e.b === n.id).map(e => e.c)),
    sureOf = n => (best(n) ? G.sureName(best(n)) : 'No link');

  /* ---- kinds, legend and possible duplicates ---- */
  const chipB = h('div', { class: 'chips', 'data-clear': '' }),
    dupB = h('span');
  let pairs = [];
  function chips() {
    const c = new Map();
    for (const n of M.c.nodes) c.set(n.kind, (c.get(n.kind) || 0) + 1);
    const hid = M.c.nodes.filter(n => n.hide).length,
      had = chipB.contains(document.activeElement) && document.activeElement.dataset.k;
    set(
      chipB,
      [...c]
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) =>
          h(
            'button',
            {
              type: 'button',
              class: 'chip',
              'data-k': k,
              'aria-pressed': !V.hidden.has(k),
              title: V.hidden.has(k) ? 'Show these again' : 'Hide these',
              onclick: () => {
                G.showKinds(V.hidden.has(k) ? M.c.kindsOff.filter(x => x !== k) : [...M.c.kindsOff, k]);
                V.refresh();
                chips();
                list();
                brV.draw();
              },
            },
            h('span', { class: 'dot', style: { background: KINDS[k][1] } }),
            KINDS[k][0],
            h('b', n),
          ),
        ),
      hid > 0 && btn(`Show ${hid} hidden`, unhide, 'sm'),
      dupB,
      inBin() > 0 && btn(`Bin (${num(inBin())})`, showBin, 'sm', { title: 'What was deleted or refused, to put it back' }),
      h('span', { class: 'grow' }),
      h(
        'span',
        { class: 'legend' },
        LEGEND.map(([k, t]) => h('span', sample(k), t)),
      ),
      h('span', { class: 'fine' }, `${plural(M.c.nodes.length, 'item')}, ${plural(M.c.edges.length, 'link')}`),
    );
    if (had) chipB.querySelector(`[data-k="${had}"]`)?.focus();
  }
  const seek = debounce(() => {
    pairs = doubles(M.c.nodes, M.c.apart);
    set(dupB, pairs.length > 0 && btn(plural(pairs.length, 'possible duplicate'), showPairs, 'sm'));
  }, 500);
  function showPairs() {
    const box = h('ul', { class: 'list' }),
      d = modal(
        'Possible duplicates',
        h('p', { class: 'note' }, 'These may be the same thing twice. Nothing is joined until you say so.'),
        box,
      );
    const draw = () => {
      pairs = doubles(M.c.nodes, M.c.apart);
      if (!pairs.length) return d.close();
      set(
        box,
        pairs.slice(0, 60).map(([a, b, why]) =>
          h(
            'li',
            h('b', G.nameOf(a)),
            h('span', { class: 'fine' }, ` ${kindName(a.kind)}  `),
            'and ',
            h('b', G.nameOf(b)),
            h('span', { class: 'fine' }, ` ${kindName(b.kind)}. ${why}.`),
            h(
              'div',
              { class: 'row', style: { marginTop: '4px' } },
              btn('Join…', () => askMerge([a, b], draw), 'sm'),
              btn(
                'Not the same',
                () => {
                  keepApart(a, b);
                  draw();
                },
                'sm ghost',
              ),
            ),
          ),
        ),
        pairs.length > 60 && h('li', { class: 'fine' }, `and ${pairs.length - 60} more, shown when these are done`),
      );
      if (!d.contains(document.activeElement)) box.querySelector('button')?.focus();
    };
    draw();
  }
  function linkWords() {
    const l = sharedWords();
    if (!l.length) return toast('No two unlinked items share an unusual word.');
    const rows = l.slice(0, 200).map(x => ({ ...x, on: h('input', { type: 'checkbox' }) })),
      count = () => {
        const n = rows.filter(r => r.on.checked).length;
        go.disabled = !n;
        go.textContent = n ? `Link the items of ${plural(n, 'word')}` : 'Choose words first';
      },
      go = btn(
        '',
        () => {
          let k = 0;
          G.step('the links by shared words');
          for (const { w, l, on } of rows)
            if (on.checked)
              for (const n of l.slice(1))
                if (!G.linked(l[0].id).has(n.id) && G.connect(l[0], n, `share “${w}”`, { c: 1, by: 'Link words' })) k++;
          G.changed();
          G.log(`Link words added ${plural(k, 'link')} by shared words`);
          d.close();
          toast(`${plural(k, 'link')} added as dotted lines. A shared word alone proves nothing.`);
        },
        'hot',
      ),
      d = modal(
        'Items that share a word',
        h(
          'p',
          { class: 'note' },
          `Choose the words that mean something.${l.length > 200 ? ` The 200 longest of ${l.length} words are listed.` : ''}`,
        ),
        h(
          'div',
          { class: 'asklist' },
          rows.map(r =>
            h(
              'label',
              { class: 'ck' },
              r.on,
              h('span', h('b', r.w), h('span', { class: 'fine' }, '  ' + r.l.map(n => n.label.slice(0, 40)).join(', '))),
            ),
          ),
        ),
        h(
          'div',
          { class: 'row' },
          go,
          btn('Cancel', () => d.close()),
        ),
      );
    rows.forEach(r => (r.on.onchange = count));
    count();
  }

  /* ---- questions ---- */
  const qi = h('input', {
      placeholder: 'Ask about this graph: how are A and B connected?',
      'aria-label': 'Ask about this graph',
      onfocus: () => learnPlaces(),
    }),
    qa = h('div', { class: 'qa', hidden: true, 'aria-live': 'polite', 'data-clear': '' }),
    qhead = t =>
      h(
        'div',
        { class: 'row nowrap' },
        h('b', { class: 'grow' }, t),
        btn('Close', () => (qa.hidden = true), 'sm ghost'),
      ),
    who = x => (x.by === 'Claude' ? 'Written by Claude' : 'Counted on the graph'),
    tries = () =>
      h(
        'div',
        { class: 'row tries' },
        examples().map(q => btn(q, () => answer(q), 'sm')),
      );
  // an answer that has to be scrolled gets room at its end, where the round button lies over it on a phone
  new MutationObserver(() => qa.classList.toggle('long', qa.scrollHeight > qa.clientHeight + 1)).observe(qa, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  /* an empty field shows what can be asked; that goes away again by itself */
  let trying = false;
  const showTries = () => {
    if (!qa.hidden || qi.value || !examples().length) return;
    trying = true;
    qa.hidden = false;
    set(qa, qhead('Questions that are answered without Claude'), tries());
  };
  qi.addEventListener('focus', showTries);
  qi.addEventListener('blur', () =>
    setTimeout(() => {
      if (trying && !qa.contains(document.activeElement) && document.activeElement !== qi) qa.hidden = !(trying = false);
    }, 200),
  );
  async function answer(q) {
    trying = false;
    await learnPlaces(600); // so that London in “people in London” is a town
    const b = h('div'),
      c = M.c;
    qa.hidden = false;
    set(qa, qhead(q), b);
    // on a phone it stands above the field and the tabs below change their height, so it could end up outside the screen
    if (compact()) requestAnimationFrame(() => qa.scrollIntoView({ block: 'nearest' }));
    const a = plain(q);
    if (a?.show?.length) G.pick(a.show);
    if (a && (a.sure || !hasClaude())) {
      set(
        b,
        h('p', { class: 'answer' }, a.t),
        h(
          'p',
          { class: 'fine' },
          a.sure === false
            ? 'Counted on the graph, without Claude. This is not a full answer: a Claude key in Settings lets free questions be answered.'
            : 'Counted on the graph, without Claude.',
        ),
      );
      return G.answer(q, a.t, 'Highbrow');
    }
    if (!hasClaude())
      return set(
        b,
        needKey(
          'This question needs a Claude key. Without one, questions like these are answered: who is most linked, how two items are connected, what they share, when something happened, what is known about an item, and how many there are of a kind.',
        ),
        tries(),
      );
    // it costs something, so that is said first and done only when wanted
    const cut = briefCut(),
      data = brief();
    set(
      b,
      a && [
        h('p', { class: 'answer' }, a.t),
        h('p', { class: 'fine' }, 'Counted on the graph, without Claude. This is not a full answer.'),
      ],
      h(
        'div',
        { class: 'row' },
        btn(
          `Ask Claude, ${price(data.length)}`,
          async () => {
            const letGo = G.hold(c), // opening the case again meanwhile must give this very copy
              t = await into(b, { task: q, data, tools: mayLook() && toolbox() }).finally(letGo);
            if (cut) b.append(h('p', { class: 'fine warn' }, cut));
            // the answer belongs to the case it was asked in, also when another one is open by now
            if (t) G.within(c, () => G.answer(q, t + (cut ? `\n\n${cut}` : ''), 'Claude'));
          },
          'sm',
        ),
      ),
      h('p', { class: 'fine' }, `It reads what is on this graph, with your own key. ${lookNote(data.length)}`),
    );
  }
  const askBar = h(
    'form',
    {
      class: 'ask',
      'data-clear': '',
      onsubmit: e => {
        e.preventDefault();
        const q = qi.value.trim();
        if (!q) return qi.focus();
        qi.value = '';
        answer(q);
      },
    },
    qi,
    btn('Ask', null, 'hot', { type: 'submit' }),
    btn(
      'Question log',
      () => {
        trying = false;
        qa.hidden = false;
        set(
          qa,
          qhead('Question log'),
          M.c.qa.length
            ? h(
                'ul',
                { class: 'list' },
                M.c.qa.map(x =>
                  h('li', h('b', x.q), h('p', { class: 'fine' }, `${when(x.t)}. ${who(x)}`), h('p', { class: 'answer' }, x.a)),
                ),
              )
            : h('p', { class: 'note' }, 'No questions yet.'),
        );
      },
      'ghost',
    ),
  );
  async function analyse() {
    if (!M.c.nodes.length) return toast('The graph is empty');
    if (!hasClaude())
      return modal(
        'Claude analysis',
        needKey(
          'Reads the whole graph and writes what stands out, what is weak, and what to look up next. It uses your own Claude API key.',
        ),
      );
    const c = M.c,
      cut = briefCut(),
      data = brief(),
      stop = new AbortController(),
      b = h('div'),
      go = new Promise(ok =>
        set(
          b,
          h(
            'div',
            { class: 'row' },
            btn(`Start, ${price(data.length)}`, () => ok(true), 'hot'),
          ),
          h('p', { class: 'fine' }, lookNote(data.length)),
        ),
      ),
      d = modal(
        'Claude analysis',
        h(
          'p',
          { class: 'note' },
          cut || `Reads the ${plural(M.c.nodes.length, 'item')} on this graph. They go to Anthropic with your own key.`,
        ),
        b,
      );
    d.addEventListener('close', () => stop.abort());
    await go;
    const t = await into(b, {
      task: 'Analyse this link graph. Sections: What stands out, How the main items are connected, Weak or uncertain points, What to look up next (name lookups a public source could answer). Links marked “name match only” prove nothing by themselves: say so where they matter. Keep it under 450 words.',
      data,
      signal: stop.signal,
      tools: mayLook() && toolbox(),
    });
    if (!t) return;
    G.within(c, () => G.answer('Claude analysis', t, 'Claude'));
    d.querySelector('.in').append(
      h(
        'div',
        { class: 'row', style: { marginTop: '10px' } },
        btn('Copy', () => copy(t), 'sm'),
        btn(
          'Use as case summary',
          () => {
            G.within(c, () => {
              G.step('the summary by Claude');
              c.summary = t;
              G.touch();
            });
            toast('Saved to the case');
          },
          'sm',
        ),
      ),
    );
  }

  const left = startSide(V),
    right = itemSide(V, act);
  /* ---- on a phone: one part at a time under the graph ---- */
  const under = [...left.children, ...right.children],
    sheet = tabs(
      [
        ['sel', 'Selected'],
        ['look', 'Lookups'],
        ['log', 'Log'],
        ['add', 'Add'],
        ['cases', 'Cases'],
      ],
      '',
      id => show(id),
      { 'aria-label': 'Under the graph' },
    );
  sheet.classList.add('sheet');
  const plus = h(
    'button',
    {
      type: 'button',
      class: 'plus',
      'aria-label': 'Add to the graph',
      onclick: () => {
        show('add');
        sheet.scrollIntoView({ block: 'start' });
        left.querySelector('textarea').focus({ preventScroll: true });
      },
    },
    h('span', { 'aria-hidden': 'true' }, '+'),
  );
  let tab = '';
  function show(id) {
    tab = id;
    sheet.pick(id);
    plus.hidden = id === 'add';
    for (const p of under) {
      const on = p.dataset.tab === id;
      p.classList.toggle('up', on);
      if (on && compact()) p.show(); // its tab is its heading there, so it cannot be folded up
    }
    for (const s of [left, right])
      s.classList.toggle(
        'up',
        [...s.children].some(p => p.dataset.tab === id),
      );
  }
  /** Brings the details into view, for small screens where they are below the graph. */
  function details() {
    show('sel');
    right.firstChild.show();
    (compact() ? sheet : right.firstChild).scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  show(M.c.nodes.length ? 'sel' : 'add');
  let wait = 0;
  const all = () => {
    wait = 0;
    chips();
    seek();
    list();
    brV.draw();
    drawUndo();
    drawSel();
  };
  bus.addEventListener('graph', () => {
    // many results in a row are drawn once
    wait ||= setTimeout(all, 40);
    drawUndo();
  });
  bus.addEventListener('case', drawUndo);
  bus.addEventListener('undo', drawUndo);
  bus.addEventListener('arranged', markLayout);
  // a step-by-step search arranges what it finds as it comes in
  bus.addEventListener('arrange', () => {
    V.layout(M.c.layout, { quiet: true });
    markLayout();
  });
  bus.addEventListener('sel', () => {
    // what was chosen shows its details, or its lookups when these are on screen
    if (M.sel.size && tab !== 'look' && !left.isAdding()) show('sel');
    for (const [id, i] of ticks) i.checked = M.sel.has(id);
    brV.mark();
    drawSel();
  });
  bus.addEventListener('open', () => {
    fi.value = '';
    found.textContent = '';
    qa.hidden = true;
    markLayout();
    all();
    show(M.c.nodes.length ? 'sel' : 'add');
    // on a phone the list of cases is far below the graph of the one that was opened
    if (compact()) el.scrollTop = 0;
  });
  markLayout();
  all();
  const el = h(
    'div',
    { class: 'desk graph' },
    left,
    h('div', { class: 'gwrap' }, bar, jobBar(), h('div', { class: 'selhold' }, selB), V.el, listV, brV.el, chipB, qa, askBar),
    sheet,
    right,
    plus,
  );
  el.shown = () => V.seen();
  el.ask = recipe => {
    const d = el.querySelector(`[data-recipe="${recipe}"]`);
    if (!d) return;
    show('add');
    d.closest('.panel').show?.();
    d.open = true;
    d.scrollIntoView({ block: 'nearest' });
    d.querySelector('input').focus();
  };
  return el;
}
