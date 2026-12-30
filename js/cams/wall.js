// Public cameras side by side: the list of them all, and a wall of tiles that plays their live video.
import { h, set, btn, fold, num } from '../core/dom.js';
import { snap } from '../core/net.js';
import { sun } from '../core/geo.js';
import { roadCam, viewCam } from '../map/layers.js';
import { camera, isChannel, isLive, watchable } from './camera.js';

/** Every camera that shows something: { cams: [{ r, by, area, la, lo, make, video, live, view }], updated, late }. */
export async function allCameras() {
  const lists = await Promise.allSettled([snap('cams'), snap('views')]);
  if (lists.every(l => l.status === 'rejected')) throw lists[0].reason;
  const [roads, views] = lists.map(l => l.value),
    of = (s, make, view) =>
      (s?.data.rows || [])
        .filter(r => r[3] || r[5])
        .map(r => {
          const video = !!r[5] && (view || !r[6]); // r[6] of a road camera: the stream was off when it was last asked
          return {
            r,
            by: s.data.by,
            area: s.data.in?.[r[4]] || '', // the state, city or country this owner looks after
            la: r[1],
            lo: r[2],
            make,
            view,
            video,
            live: video && (isLive(r[5]) || isChannel(r[5])),
          };
        });
  return {
    cams: [...of(roads, roadCam, false), ...of(views, viewCam, true)],
    updated: (roads || views).updated,
    late: [...new Set([...(roads?.late || []), ...(views?.late || [])])],
  };
}
/** Leaves out park cameras whose video has turned out to be gone and that send no picture. */
export const useful = c => c.r[3] || !c.view || watchable({ yt: c.r[5] });
const words = new WeakMap(); // camera -> its searchable text, worked out when first needed
/** Whether a camera has all these words in its name, its owner's or its park's. */
export const named = text => {
  const want = fold(text.trim()).split(/\s+/).filter(Boolean);
  return c => {
    if (!words.has(c)) words.set(c, fold([c.r[0], c.by[c.r[4]], c.r[7]].filter(Boolean).join(' ')));
    return want.every(w => words.get(c).includes(w));
  };
};
/** Cameras from everywhere: one of each owner in turn, those with video first, and where it is day right now. */
export function mix(some) {
  const now = Date.now(),
    groups = new Map();
  for (const x of some) {
    const name = x.by[x.r[4]];
    if (!groups.has(name)) groups.set(name, []);
    // whole numbers count: 0 is best, 3 is a camera without video at night
    groups.get(name).push({ x, n: Math.random() + (sun(now, x.la, x.lo).alt > 3 ? 0 : 2) + (x.video ? 0 : 1) });
  }
  const each = [...groups.values()].map(g => g.sort((a, b) => a.n - b.n)).sort((a, b) => Math.floor(a[0].n) - Math.floor(b[0].n));
  const rounds = Math.max(0, ...each.map(g => g.length));
  return Array.from({ length: rounds }, (_, i) => each.map(g => g[i]).filter(Boolean)).flat();
}
export const away = k => (k == null ? '' : `, ${k < 10 ? k.toFixed(1) : num(Math.round(k))} km away`);

/**
 * A wall of tiles. show([{ x: camera, k: distance or nothing }]) fills it, step at a time.
 * foot(details, camera, tile element, distance): what stands under the picture, one element or several.
 * most(): how many live videos may start by themselves; they do so while their tile is on screen.
 */
export function wallOf({ foot, step = 12, every = 30e3, most = () => 0 }) {
  const grid = h('div', { class: 'wall' }),
    more = h('div'),
    el = h('div', { class: 'col' }, grid, more);
  let tiles = [],
    list = []; // what is still to come
  /* Starts what is on screen and stops what has left it. What the reader stopped, or what failed, is left alone. */
  const sync = () => {
    const room = document.hidden || !el.isConnected ? 0 : most();
    let on = 0;
    for (const t of tiles) {
      if (t.self && (!t.seen || !room)) {
        t.self = false;
        t.cam.pause();
      }
      if (t.cam.playing()) on++;
    }
    for (const t of tiles)
      if (on < room && t.starts && t.seen && !t.off && !t.cam.playing()) {
        t.self = true;
        t.cam.play();
        on++;
      }
  };
  const eye = new IntersectionObserver(
    es => {
      for (const e of es) {
        const t = tiles.find(t => t.el === e.target);
        if (t) t.seen = e.isIntersecting;
      }
      sync();
    },
    { threshold: 0.4 },
  );
  document.addEventListener('visibilitychange', sync);
  const drop = () => {
    for (const t of tiles) {
      eye.unobserve(t.el);
      t.cam.stop();
    }
    tiles = [];
  };
  function add() {
    for (const { x, k } of list.splice(0, step)) {
      const d = x.make(x.by, x.r),
        t = { self: false, starts: x.video && !x.view, el: h('article', { class: 'tile' }) };
      t.cam = camera(d, {
        every,
        words: false,
        ended: () => {
          t.off = true;
          t.self = false;
          sync();
        },
      });
      t.el.append(t.cam, ...[foot(d, x, t.el, k)].flat());
      tiles.push(t);
      grid.append(t.el);
      eye.observe(t.el);
    }
    set(more, list.length > 0 && btn('Show more', add, 'sm'));
  }
  return {
    el,
    sync,
    show(l) {
      drop();
      set(grid);
      list = [...l];
      add();
    },
    playing: () => tiles.some(t => t.cam.playing()),
    end() {
      drop();
      document.removeEventListener('visibilitychange', sync);
      eye.disconnect();
    },
  };
}
