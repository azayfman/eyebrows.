// The panel "In this area": what the layers that are on hold inside the part of the map on screen.
import { h, set, btn, num, debounce, plural, compact } from '../core/dom.js';
import { km } from '../core/geo.js';
import { dist } from '../core/units.js';
import { LAYERS } from './layers.js';
import { colorsOf, rainbow, swatch } from './marks.js';
import { countNames, nameKey, runKey } from './names.js';

/**
 * S: the map view. shown(id): a layer's data as it is drawn now. pick(id, data, i): selects one item. recounted(id): called when the
 * number of a close-up layer, as seen(id) gives it, has changed. only(ids, kind): of these layers shows only this kind of things, or
 * everything again when there is no kind.
 */
export function areaPanel(S, shown, pick, recounted = () => {}, only = () => {}) {
  const { map } = S,
    el = h('div'),
    open = new Set(); // lists the reader asked to see in full
  let near = [],
    listing = 0; // how many of the nearest are shown, 0 for the overview
  /**
   * Whether a position can be seen: on the screen, not under a panel, not behind the globe. A first test by the box around the view
   * keeps most away. many: how many will be asked for. From a lot of them on, positions that lie next to each other share an answer.
   * bare: as if no panel lay over the map.
   */
  function inView(many = 0, bare = false) {
    const b = map.getBounds(),
      [w, e, s, n] = [b.getWest(), b.getEast(), b.getSouth(), b.getNorth()],
      frame = map.getContainer(),
      [W, H] = [frame.clientWidth, frame.clientHeight],
      lids = bare || compact() ? [] : S.panels(), // on a phone this very list covers the map, and closing it shows all of it
      round = map.getZoom() < 7,
      exact = (la, lo) => {
        const p = map.project([lo, la]);
        if (!(p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H)) return false;
        if (lids.some(r => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom)) return false;
        if (!round) return true;
        // on the far side of the globe the same spot of the screen shows another place
        const back = map.unproject(p);
        return km(la, lo, back.lat, back.lng) < 300;
      },
      cell = many > 2e4 ? Math.max((e - w) / 600, 1e-6) : 0,
      known = new Map();
    return (la, lo) => {
      if (la < s || la > n) return false;
      const x = w + ((((lo - w) % 360) + 360) % 360);
      if (e - w < 360 && x > e) return false;
      if (!cell) return exact(la, x);
      const [i, j] = [Math.floor((x - w) / cell), Math.floor((la - s) / cell)],
        key = i * 1e6 + j;
      if (!known.has(key)) known.set(key, exact(Math.min(n, s + (j + 0.5) * cell), w + (i + 0.5) * cell));
      return known.get(key);
    };
  }
  /* The points of a layer that are in view, how many things they stand for, and the words for that. */
  const within = (d, inside) => {
    const l = [];
    let n = 0;
    for (let i = 0; i < d.n; i++)
      if (inside(d.lat[i], d.lon[i])) {
        l.push(i);
        n += d.weight ? d.weight[i] : 1;
      }
    if (d.many) n = d.many(l);
    return { l, n, words: d.here ? d.here(l) : num(n) };
  };
  /* A layer that is loaded only for the part in view brings more than one sees: its box holds the whole slanted view, and what lies
     under the panels. What is told of it, on its button as in the list, is what this panel counts as well. */
  const inSight = new Map(),
    closeUp = id => {
      const d = S.state[id]?.near && shown(id);
      return d?.type === 'points' && !d.whole;
    };
  function keep(id, n) {
    if (inSight.get(id) === n) return;
    inSight.set(id, n);
    recounted(id);
  }
  /** Counts a close-up layer that has just come, before it is told how many there are. */
  const count = id => closeUp(id) && inSight.set(id, within(shown(id), inView(shown(id).n)).n);
  /** How many of a close-up layer are in view. Nothing for the other layers. */
  const seen = id => (closeUp(id) ? inSight.get(id) : undefined);
  /** Whether any point of a layer stands on the map as a picture of it shows it, where no panel hides a part. */
  const any = d => {
    const inside = inView(d.n, true);
    for (let i = 0; i < d.n; i++) if (inside(d.lat[i], d.lon[i])) return true;
    return false;
  };

  /* The box around each area of a layer, worked out once. */
  const boxes = new WeakMap(),
    boxesOf = d => {
      if (!boxes.has(d))
        boxes.set(
          d,
          d.fc.features.map(f => {
            const b = [180, 90, -180, -90],
              walk = c =>
                typeof c[0] === 'number'
                  ? ((b[0] = Math.min(b[0], c[0])),
                    (b[1] = Math.min(b[1], c[1])),
                    (b[2] = Math.max(b[2], c[0])),
                    (b[3] = Math.max(b[3], c[1])))
                  : c.forEach(walk);
            walk(f.geometry.coordinates);
            return b;
          }),
        );
      return boxes.get(d);
    };
  /* An area is here when its middle is in view, or when the middle of the view is inside its box. */
  function areasIn(d, inside) {
    const c = map.getCenter().wrap();
    return boxesOf(d).filter(
      ([w, s, e, n]) => inside((s + n) / 2, (w + e) / 2) || (c.lng >= w && c.lng <= e && c.lat >= s && c.lat <= n),
    ).length;
  }
  /* The part of the map between the panels, as two corners. */
  function free() {
    const { clientWidth: W, clientHeight: H } = map.getContainer(),
      c = compact() ? { top: 0, left: 0, right: 0, bottom: 0 } : S.covered();
    return [
      [c.left, c.top],
      [Math.max(c.left + 1, W - c.right), Math.max(c.top + 1, H - c.bottom)],
    ];
  }
  /* Lines have no middle worth the name: the ones drawn on screen are counted. */
  function drawn(id) {
    const ls = map
        .getStyle()
        .layers.filter(l => /^[LV]-/.test(l.source || '') && l.source.slice(2) === id && l.id.endsWith('-hit'))
        .map(l => l.id),
      seen = new Set();
    if (ls.length) for (const f of map.queryRenderedFeatures(free(), { layers: ls })) seen.add(f.properties.i);
    return seen.size;
  }
  const line = ([k, n], times) =>
    h(
      'div',
      { class: 'row nowrap' },
      h('span', { class: 'grow', style: { overflowWrap: 'anywhere' } }, k),
      h('span', { class: 'mono' }, num(n * times)),
    );
  const names = (title, all, times, one = line) => {
    if (!all.length) return null;
    const l = open.has(title) ? all : all.slice(0, 5);
    return [
      h('h3', title),
      l.map(x => one(x, times)),
      all.length > 5 &&
        btn(
          open.has(title) ? 'Show fewer' : `Show all ${num(all.length)}`,
          () => {
            open.has(title) ? open.delete(title) : open.add(title);
            now();
          },
          'sm ghost',
        ),
    ];
  };
  /* The kinds of things in view. A press on one shows only that kind, where its layer has others too. */
  function kinds(some, step) {
    const all = countNames(some, x => x.kind),
      have = new Map(), // kind -> the layers that have it, each with its colours
      many = new Map(); // layer -> its kinds
    for (const { id, kind, color } of some) {
      if (!kind) continue;
      const k = nameKey(kind);
      if (!have.has(k)) have.set(k, new Map());
      const of = have.get(k);
      (of.get(id) || of.set(id, new Set()).get(id)).add(color);
      (many.get(id) || many.set(id, new Set()).get(id)).add(k);
    }
    // in the order of the key of its layer, so that the worst comes first
    const dot = ([id, set]) =>
      set.has(undefined) ? swatch(LAYERS[id], shown(id)) : rainbow(colorsOf(LAYERS[id], shown(id)).filter(c => set.has(c)));
    const one = ([kind, n], times) => {
        const from = [...have.get(nameKey(kind))].filter(([id]) => many.get(id).size > 1);
        if (!from.length) return line([kind, n], times);
        return h(
          'button',
          {
            type: 'button',
            class: 'kind',
            title: `Show only this: ${kind}`,
            onclick: () =>
              only(
                from.map(x => x[0]),
                kind,
              ),
          },
          h('span', { class: 'dot', style: { background: dot(from[0]) } }),
          h('span', { class: 'grow' }, kind),
          h('span', { class: 'mono' }, num(n * times)),
        );
      },
      chosen = [...S.on].filter(id => shown(id)?.kind);
    return [
      all.length > 1 && names('Kinds', all, step, one),
      chosen.map(id =>
        h(
          'p',
          { class: 'note onlykind' },
          `Of ${LAYERS[id].name} only this kind is shown: ${shown(id).kind}. `,
          btn('Show all kinds', () => only([id]), 'sm'),
        ),
      ),
    ];
  }
  function now() {
    const there = el.isConnected, // on a phone this list is only there while somebody looks at it
      ids = [...S.on].filter(id => there || closeUp(id));
    if (!ids.length && !there) return;
    const inside = inView(ids.reduce((n, id) => n + (shown(id)?.type === 'points' ? shown(id).n : 0), 0)),
      out = [],
      wait = [],
      bad = [],
      far = [];
    near = [];
    for (const id of ids) {
      const d = shown(id),
        L = d?.name ? { ...LAYERS[id], name: d.name } : LAYERS[id],
        s = S.state[id] || {};
      if (S.lacks(id)) wait.push(L.name + (s.asking && s.wait ? ` (${s.wait[0].toLowerCase()}${s.wait.slice(1)})` : ''));
      if (s.err || s.viewErr) bad.push(L.name);
      if (s.far) far.push(L.name);
      if (!d || (S.lacks(id) && !S.viewData[id])) continue; // squares of the whole world say nothing about this spot
      if (d.type === 'raster' || d.type === 'tiles') out.push([L, 'on']);
      else if (d.type !== 'points') {
        const n = d.type === 'areas' ? areasIn(d, inside) : drawn(id);
        if (n) out.push([L, d.text ? 'here' : num(n)]); // the pieces of a drawing are no number of anything
      } else {
        const { l, n, words } = within(d, inside);
        if (!d.weight) for (const i of l) near.push([id, d, i]);
        if (n) out.push([L, words]);
        if (closeUp(id)) keep(id, n);
      }
    }
    if (!there) return;
    if (listing) return nearest();
    // describing a hundred thousand items takes a while, so names come from a sample then
    const step = Math.max(1, Math.floor(near.length / 6000)),
      some = near
        .filter((_, k) => k % step === 0)
        .map(([id, d, i]) => {
          const { made, run, kind } = (d.brief || d.get)(i);
          return { id, made, run, kind, color: d.colors?.[i] };
        }),
      made = countNames(some, x => x.made),
      run = countNames(some, x => x.run, '', runKey);
    set(
      el,
      h(
        'div',
        { class: 'row', style: { gap: '3px 12px' } },
        out.map(([l, n]) =>
          h(
            'span',
            { class: 'row nowrap', style: { gap: '6px' } },
            h('span', { class: 'dot', style: { background: swatch(l, shown(l.id)) } }),
            l.name,
            h('b', n),
          ),
        ),
      ),
      !out.length &&
        !wait.length &&
        (!bad.length || bad.length < S.on.size) && // of what did not load nobody knows
        h(
          'p',
          { class: 'note' },
          S.on.size ? 'Nothing from the layers you have on is in view.' : 'Turn on a layer to see what is here.',
        ),
      // other layers may well have something here; from far away "here" would be half a continent
      !out.length &&
        !wait.length &&
        map.getZoom() > 6 &&
        !S.sel?.placeName &&
        btn('See what is near here', () => S.near(), 'sm', { title: 'Looks through the other layers of this app' }),
      wait.length > 0 && h('p', { class: 'fine' }, `Still loading: ${wait.join(', ')}.`),
      bad.length > 0 && h('p', { class: 'fine err' }, `Did not load, so not counted: ${bad.join(', ')}.`),
      far.length > 0 && h('p', { class: 'fine' }, `Move closer to see: ${far.join(', ')}.`),
      kinds(some, step),
      names('Made by', made, step),
      names('Run by', run, step),
      step > 1 &&
        (made.length || run.length) > 0 &&
        h('p', { class: 'fine' }, 'Makers and operators are estimated from a sample at this distance.'),
      near.length > 0 && btn('List the nearest', () => list(), 'sm', { style: { marginTop: '9px' } }),
    );
  }
  function nearest() {
    const c = map.getCenter(),
      l = near.map(([id, d, i]) => ({ id, d, i, k: km(c.lat, c.lng, d.lat[i], d.lon[i]) })).sort((a, b) => a.k - b.k);
    set(
      el,
      btn('Back', () => ((listing = 0), now()), 'sm ghost'),
      h(
        'p',
        { class: 'fine' },
        l.length ? `${plural(l.length, 'item')} in view, nearest to the middle first.` : 'Nothing in view here.',
      ),
      h(
        'ul',
        { class: 'list' },
        l.slice(0, listing).map(o => {
          const x = o.d.get(o.i);
          return h(
            'li',
            h(
              'button',
              { type: 'button', class: 'item', onclick: () => pick(o.id, o.d, o.i) },
              h('span', { class: 't' }, x.title),
              h('span', { class: 's' }, `${dist(o.k)} from the middle. ${x.sub || ''}`),
            ),
          );
        }),
      ),
      l.length > listing && btn('Show more', () => ((listing += 40), nearest()), 'sm'),
    );
  }
  function list() {
    listing = 40;
    now();
    (el.querySelector('.item') || el.querySelector('.btn'))?.focus();
  }
  return { el, now, draw: debounce(now, 250), list, count, seen, any, items: () => near.length };
}
