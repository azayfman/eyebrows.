// The panel "In this area": what the layers that are on hold inside the part of the map on screen.
import { h, set, btn, num, debounce, plural } from '../core/dom.js';
import { km } from '../core/geo.js';
import { LAYERS } from './layers.js';
import { countNames } from './names.js';

/** S: the map view. shown(id): a layer's data as it is drawn now. pick(id, data, i): selects one item. */
export function areaPanel(S, shown, pick) {
  const { map } = S,
    el = h('div'),
    open = new Set(); // lists the reader asked to see in full
  let near = [],
    listing = 0; // how many of the nearest are shown, 0 for the overview
  /** Whether a position is in view. Works across the date line, and keeps the far side of the globe out. */
  function inView() {
    const b = map.getBounds(),
      c = map.getCenter(),
      [w, e, s, n] = [b.getWest(), b.getEast(), b.getSouth(), b.getNorth()],
      far = map.getZoom() < 4;
    return (la, lo) => {
      if (la < s || la > n) return false;
      const x = w + ((((lo - w) % 360) + 360) % 360);
      return (e - w >= 360 || x <= e) && (!far || km(la, lo, c.lat, c.lng) < 8800);
    };
  }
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
  /* Lines have no middle worth the name: the ones drawn on screen are counted. */
  function drawn(id) {
    const ls = map
        .getStyle()
        .layers.filter(l => /^[LV]-/.test(l.source || '') && l.source.slice(2) === id && l.id.endsWith('-hit'))
        .map(l => l.id),
      seen = new Set();
    if (ls.length) for (const f of map.queryRenderedFeatures({ layers: ls })) seen.add(f.properties.i);
    return seen.size;
  }
  const names = (title, all, times) => {
    if (!all.length) return null;
    const l = open.has(title) ? all : all.slice(0, 5);
    return [
      h('h3', title),
      l.map(([k, n]) =>
        h(
          'div',
          { class: 'row nowrap' },
          h('span', { class: 'grow', style: { overflowWrap: 'anywhere' } }, k),
          h('span', { class: 'mono' }, num(n * times)),
        ),
      ),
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
  function now() {
    if (!el.isConnected) return;
    const inside = inView(),
      out = [],
      wait = [],
      bad = [],
      far = [];
    near = [];
    for (const id of S.on) {
      const d = shown(id),
        L = LAYERS[id],
        s = S.state[id] || {};
      if (s.busy && !d) wait.push(L.name);
      if (s.err || s.viewErr) bad.push(L.name);
      if (s.far) far.push(L.name);
      if (!d) continue;
      if (d.type === 'raster' || d.type === 'tiles') out.push([L, 'on']);
      else if (d.type !== 'points') {
        const n = d.type === 'areas' ? areasIn(d, inside) : drawn(id);
        if (n) out.push([L, num(n)]);
      } else {
        const here = [];
        let n = 0;
        for (let i = 0; i < d.n; i++)
          if (inside(d.lat[i], d.lon[i])) {
            here.push(i);
            n += d.weight ? d.weight[i] : 1;
            if (!d.weight) near.push([id, d, i]);
          }
        if (n) out.push([L, d.here ? d.here(here) : num(n)]);
      }
    }
    if (listing) return nearest();
    // describing a hundred thousand items takes a while, so names come from a sample then
    const step = Math.max(1, Math.floor(near.length / 6000)),
      some = near.filter((_, k) => k % step === 0).map(([, d, i]) => (d.brief || d.get)(i)),
      made = countNames(some, x => x.made),
      run = countNames(some, x => x.run),
      kinds = countNames(some, x => x.kind);
    set(
      el,
      h(
        'div',
        { class: 'row', style: { gap: '3px 12px' } },
        out.map(([l, n]) =>
          h(
            'span',
            { class: 'row nowrap', style: { gap: '6px' } },
            h('span', { class: 'dot', style: { background: l.color } }),
            l.name,
            h('b', n),
          ),
        ),
      ),
      !out.length &&
        !wait.length &&
        h(
          'p',
          { class: 'note' },
          S.on.size ? 'Nothing from the layers you have on is in view.' : 'Turn on a layer to see what is here.',
        ),
      wait.length > 0 && h('p', { class: 'fine' }, `Still loading: ${wait.join(', ')}.`),
      bad.length > 0 && h('p', { class: 'fine err' }, `Did not load, so not counted: ${bad.join(', ')}.`),
      far.length > 0 && h('p', { class: 'fine' }, `Move closer to see: ${far.join(', ')}.`),
      names('Made by', made, step),
      names('Run by', run, step),
      step > 1 &&
        (made.length || run.length) > 0 &&
        h('p', { class: 'fine' }, 'Makers and operators are estimated from a sample at this distance.'),
      kinds.length > 1 && names('Kinds', kinds, step),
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
              h(
                'span',
                { class: 's' },
                `${o.k < 1 ? (o.k * 1e3).toFixed(0) + ' m' : o.k < 100 ? o.k.toFixed(1) + ' km' : num(Math.round(o.k)) + ' km'} from the middle. ${x.sub || ''}`,
              ),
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
  return { el, now, draw: debounce(now, 250), list, count: () => near.length };
}
