// The board "Watch cameras": the public cameras nearest to the middle of the map, side by side.
import { h, set, btn, link, num, ago, plural, fold, debounce } from '../core/dom.js';
import { snap } from '../core/net.js';
import { get as pref, put } from '../core/store.js';
import { km, sun } from '../core/geo.js';
import { roadCam, viewCam } from './layers.js';
import { camera, watchable } from './camera.js';

const SHOW = [
    ['all', 'All cameras'],
    ['video', 'Only with video'],
    ['views', 'Parks, volcanoes and sea'],
  ],
  STEP = 12,
  FAR = 5; // from further out than this zoom, "near the middle of the map" means nothing

export async function wall(ctx) {
  const lists = await Promise.allSettled([snap('cams'), snap('views')]);
  if (lists.every(l => l.status === 'rejected')) throw lists[0].reason;
  const [roads, views] = lists.map(l => l.value),
    all = [
      ...(roads?.data.rows || []).map(r => ({ r, by: roads.data.by, make: roadCam, video: !!r[5] })),
      ...(views?.data.rows || []).map(r => ({ r, by: views.data.by, make: viewCam, video: !!r[5], view: true })),
    ].filter(c => c.r[3] || c.r[5]);
  const { map } = ctx,
    grid = h('div', { class: 'wall' }),
    found = h('p', { class: 'note', role: 'status' }),
    more = h('div'),
    kind = h(
      'select',
      { 'aria-label': 'Which cameras', style: { width: 'auto' }, onchange: () => (put('wall', kind.value), start()) },
      SHOW.map(([v, t]) => h('option', { value: v, selected: v === pref('wall', 'all') }, t)),
    ),
    q = h('input', {
      type: 'search',
      placeholder: 'Name, park or road',
      'aria-label': 'Search the cameras by name',
      style: { maxWidth: '240px' },
      oninput: debounce(() => start(), 250),
    }),
    here = btn('Show the ones near the map’s middle', () => start(), 'sm', { hidden: true });
  let tiles = [],
    list = [],
    shown = 0,
    mixed = false;
  const words = new Map(), // camera -> its searchable text, worked out when first needed
    text = c => {
      if (!words.has(c)) words.set(c, fold([c.r[0], c.by[c.r[4]], c.r[7]].filter(Boolean).join(' ')));
      return words.get(c);
    };
  /** Cameras from everywhere: one of each owner in turn, those with video first, and where it is day right now. */
  function mix(some) {
    const now = Date.now(),
      groups = new Map();
    for (const x of some) {
      const name = x.by[x.r[4]];
      if (!groups.has(name)) groups.set(name, []);
      // whole numbers count: 0 is best, 3 is a camera without video at night
      const n = Math.random() + (sun(now, x.r[1], x.r[2]).alt > 3 ? 0 : 2) + (x.video ? 0 : 1);
      groups.get(name).push({ x, n });
    }
    const each = [...groups.values()]
      .map(g => g.sort((a, b) => a.n - b.n))
      .sort((a, b) => Math.floor(a[0].n) - Math.floor(b[0].n));
    const rounds = Math.max(0, ...each.map(g => g.length));
    return Array.from({ length: rounds }, (_, i) => each.map(g => g[i]).filter(Boolean)).flat();
  }
  const drop = () => {
    for (const t of tiles) t.cam.stop();
    tiles = [];
  };
  function start() {
    const c = map.getCenter().wrap(),
      want = fold(q.value.trim()).split(/\s+/).filter(Boolean);
    drop();
    set(grid);
    here.hidden = true;
    shown = 0;
    const some = all.filter(
      x =>
        (x.r[3] || !x.view || watchable({ yt: x.r[5] })) &&
        (kind.value === 'all' || (kind.value === 'video' ? x.video : x.view)) &&
        want.every(w => text(x).includes(w)),
    );
    mixed = map.getZoom() < FAR && !want.length;
    list = mixed ? mix(some) : some.map(x => ({ x, k: km(x.r[1], x.r[2], c.lat, c.lng) })).sort((a, b) => a.k - b.k);
    add();
  }
  function add() {
    for (const { x, k } of list.slice(shown, shown + STEP)) {
      const d = x.make(x.by, x.r),
        cam = camera(d, { every: 30e3, words: false }),
        el = h(
          'article',
          { class: 'tile' },
          cam,
          h(
            'button',
            {
              type: 'button',
              class: 'item',
              title: 'Show it on the map',
              onclick: () => {
                ctx.go([x.r[2], x.r[1]], 13);
                ctx.S.select(d, [x.r[2], x.r[1]]);
              },
            },
            h('span', { class: 't' }, d.title),
            h('span', { class: 's' }, mixed ? d.sub : `${d.sub}, ${k < 10 ? k.toFixed(1) : num(Math.round(k))} km away`),
          ),
        );
      tiles.push({ cam, el });
      grid.append(el);
    }
    shown = Math.min(list.length, shown + STEP);
    found.textContent = !list.length
      ? 'No camera has these words.'
      : plural(list.length, 'camera') +
        (mixed
          ? '. Here is a mix from everywhere. Move closer on the map to see the ones near a place.'
          : ', the nearest to the middle of the map first.');
    set(more, shown < list.length && btn('Show more', add, 'sm'));
  }
  const moved = debounce(() => {
    if (!grid.isConnected) return end(); // another tab of the board was opened
    if (!(grid.checkVisibility?.() ?? true)) return;
    if (mixed && map.getZoom() < FAR) return;
    // whoever is watching a video keeps it
    if (tiles.some(t => t.cam.playing())) here.hidden = false;
    else start();
  }, 900);
  function end() {
    map.off('moveend', moved);
    drop();
  }
  map.on('moveend', moved);
  ctx.signal.addEventListener('abort', end);
  start();
  const late = [...new Set([...(roads?.late || []), ...(views?.late || [])])];
  return h(
    'div',
    { class: 'col' },
    h('div', { class: 'row' }, kind, q, here),
    found,
    grid,
    more,
    h(
      'p',
      { class: 'fine' },
      `Only cameras that their owners publish for everyone: road authorities, cities, parks, volcano observatories and ocean buoys. List copied ${ago((roads || views).updated)}. `,
      late.length ? `No newer list from ${late.join(', ')}. ` : '',
      link('Where they come from', 'https://github.com/azayfman/eyebrows./blob/main/docs/SOURCES.md'),
    ),
  );
}
