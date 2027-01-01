// Public cameras side by side: the list of them all, and a wall of tiles that plays their live video.
import { h, set, btn, fold, toast } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { snap } from '../core/net.js';
import { sun } from '../core/geo.js';
import { frugal } from '../core/saver.js';
import { dist } from '../core/units.js';
import { roadCam, viewCam } from '../map/layers.js';
import { camera, isChannel, isLive, watchable } from './camera.js';

/**
 * Every camera: { cams: [{ r, by, area, land, la, lo, make, video, live, view }], updated, late }. area is the state, city or country
 * it stands in, land the group of that. A few can only be watched on the page of their owner; useful() tells them apart.
 */
export async function allCameras() {
  const lists = await Promise.allSettled([snap('cams'), snap('views')]);
  if (lists.every(l => l.status === 'rejected')) throw lists[0].reason;
  const [roads, views] = lists.map(l => l.value),
    of = (s, make, view) =>
      (s?.data.rows || [])
        .filter(r => r[3] || r[5] || (view && r[6]))
        .map(r => {
          const video = !!r[5] && (view || !r[6]), // r[6] of a road camera: the stream was off when it was last asked
            i = view ? r[8] : r[4];
          return {
            r,
            by: s.data.by,
            area: s.data.in?.[i] || '',
            land: s.data.land?.[i] || '',
            la: r[1],
            lo: r[2],
            make: (by, r) => make(by, r, s.data.pace),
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
/** Whether a camera has all these words in its name, its owner's or its park's. The name of a road is found however it is written. */
export const named = text => {
  const roads = [],
    rest = fold(text)
      .replace(/\binterstate\s+(?=\d)/g, 'i-')
      // "I-5" must find "I 5" and "I5", but not "I-55"
      .replace(/(?<=^|\s)([a-z]{1,3})[ -]?0*(\d{1,4}[a-z]?)(?=\s|$)/g, (_, kind, n) => {
        roads.push(new RegExp(`(^|[^a-z0-9])${kind}[ -]?0*${n}([^a-z0-9]|$)`));
        return '';
      }),
    want = rest.split(/\s+/).filter(Boolean);
  return c => {
    if (!words.has(c)) words.set(c, fold([c.r[0], c.by[c.r[4]], c.view && c.r[7]].filter(Boolean).join(' ')));
    const has = words.get(c);
    return roads.every(r => r.test(has)) && want.every(w => has.includes(w));
  };
};

/* ---- the reader's own choice, kept in this browser ---- */
const MINE = 'cams.mine', // [[picture, video, name, owner, latitude, longitude], ...], in the order in which they were added
  heard = new Set(),
  noted = c => [c.r[3] || '', c.r[5] || '', c.r[0], c.by[c.r[4]], c.la, c.lo],
  /* The address of a picture or video can change, and so can a name, but hardly both at once */
  same = (m, c) =>
    (m[0] && m[0] === c.r[3]) ||
    (m[1] && m[1] === c.r[5]) ||
    (m[2] === c.r[0] && Math.abs(m[4] - c.la) < 0.01 && Math.abs(m[5] - c.lo) < 0.01);
export const mine = {
  list: () => pref(MINE, []).filter(Array.isArray),
  has: c => mine.list().some(m => same(m, c)),
  /** Adds the camera or takes it away. Gives false when the browser would not keep it. */
  turn(c) {
    const l = mine.list(),
      left = l.filter(m => !same(m, c)),
      ok = put(MINE, left.length < l.length ? left : [...l, noted(c)]);
    for (const f of heard) f();
    return ok;
  },
  /** { cams, lost }: the chosen cameras that are in the list, in the reader's order, and the names of those that are not. */
  find(cams) {
    const lost = [],
      found = mine.list().flatMap(m => {
        const c = cams.find(c => same(m, c));
        if (!c) lost.push(m[2]);
        return c || [];
      });
    return { cams: found, lost };
  },
  /** f() runs whenever a camera was added or taken away. */
  on: f => heard.add(f),
};
/** The star that keeps a camera. */
export function star(c, title) {
  const b = btn(
      '',
      () => {
        if (!mine.turn(c)) toast('This browser would not keep it. It may have no room left.', 'bad');
        // the same camera can have a second star, over the whole screen and in the wall
        for (const s of document.querySelectorAll('.star')) s.draw();
      },
      'sm ghost star',
    ),
    draw = () => {
      const on = mine.has(c);
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', `${on ? 'Take away from' : 'Add to'} my cameras: ${title}`);
      b.title = on ? 'One of my cameras' : 'Add to my cameras';
      b.textContent = on ? '★' : '☆';
    };
  b.draw = draw;
  draw();
  return b;
}

/* When somebody last touched the page, for videos that must not go on for nobody */
let touched = Date.now();
for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'])
  addEventListener(e, () => (touched = Date.now()), { capture: true, passive: true });
/** For how many milliseconds nobody has touched anything. */
export const idle = () => Date.now() - touched;
/** Even a video that was started by hand ends after this long without a touch. */
export const LONG = 60 * 60e3;

/**
 * Cameras from everywhere, as wallOf().show() takes them: one of each owner in turn, and where it is day. Those with video come first,
 * or with still those with a picture, for a wall where no video starts by itself. There the videos of YouTube come after
 * all others: nobody can take a picture out of its player, so their tiles stay empty until they are pressed.
 */
export function mix(some, { still = false } = {}) {
  const now = Date.now(),
    groups = new Map();
  for (const x of some) {
    const name = x.by[x.r[4]];
    if (!groups.has(name)) groups.set(name, []);
    // whole numbers count: 0 is best, by day and with a video or a picture; a camera that is only seen on its own page comes last
    groups.get(name).push({
      x,
      n:
        Math.random() +
        (sun(now, x.la, x.lo).alt > 3 ? 0 : 2) +
        (still ? (x.r[3] ? 0 : 3) : x.video ? 0 : 1) +
        (useful(x) ? 0 : 6),
    });
  }
  const each = [...groups.values()].map(g => g.sort((a, b) => a.n - b.n)).sort((a, b) => Math.floor(a[0].n) - Math.floor(b[0].n));
  const rounds = Math.max(0, ...each.map(g => g.length));
  const all = Array.from({ length: rounds }, (_, i) => each.map(g => g[i]).filter(Boolean)).flat(),
    blank = o => still && o.x.view && !o.x.r[3];
  return [...all.filter(o => !blank(o)), ...all.filter(blank)];
}
export const away = k => (k == null ? '' : `, ${dist(k)} away`);

/**
 * A wall of tiles. show([{ x: camera, k: distance or nothing }], n) fills it, step at a time, with n at first.
 * foot(details, camera, tile element, distance): what stands under the picture, one element or several.
 * onpicture(camera): what pressing a still picture does.
 * most(): how many live videos may start by themselves; they do so while their tile is on screen.
 * A tile on screen without a picture takes one out of its video, unless data is to be saved.
 */
export function wallOf({ foot, step = 12, most = () => 0, onpicture }) {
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
  /* A few at a time, and only what is looked at: every one is some seconds of video. */
  let peeking = 0;
  const peeks = () => {
    if (frugal() || document.hidden || !el.isConnected) return;
    for (const t of tiles) {
      if (peeking >= 3) return;
      if (!t.seen) continue;
      const p = t.cam.peek();
      if (!p) continue;
      peeking++;
      p.finally(() => {
        peeking--;
        peeks();
      });
    }
  };
  const eye = new IntersectionObserver(
    es => {
      for (const e of es) {
        const t = tiles.find(t => t.el === e.target);
        if (t) t.seen = e.isIntersecting;
      }
      sync();
      peeks();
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
  function add(n = step) {
    for (const { x, k } of list.splice(0, n)) {
      const d = x.make(x.by, x.r),
        t = { x, k, self: false, starts: x.video && !x.view, el: h('article', { class: 'tile' }) };
      t.cam = camera(d, {
        words: false,
        ended: failed => {
          t.off = true;
          t.self = false;
          t.el.classList.toggle('dark', failed); // it is not live now, whatever the list says
          sync();
        },
      });
      // a picture that does not come: then the video is asked for one
      t.cam.addEventListener('error', () => setTimeout(peeks), true);
      if (onpicture)
        t.cam.addEventListener('click', e => e.target.matches('img.camimg, canvas.camimg') && !t.cam.playing() && onpicture(x));
      t.el.append(t.cam, ...[foot(d, x, t.el, k)].flat());
      tiles.push(t);
      grid.append(t.el);
      eye.observe(t.el);
    }
    set(more, list.length > 0 && btn('Show more', () => add(), 'sm'));
  }
  return {
    el,
    sync,
    show(l, n) {
      drop();
      set(grid);
      list = [...l];
      add(n);
    },
    /** How many tiles there are now. */
    count: () => tiles.length,
    /** The cameras that are in the wall now or would follow after "Show more", in their order. */
    all: () => [...tiles.map(({ x, k }) => ({ x, k })), ...list],
    playing: () => tiles.some(t => t.cam.playing()),
    /** Ends every video, also those started by hand. */
    pause() {
      for (const t of tiles) t.cam.pause();
    },
    end() {
      drop();
      document.removeEventListener('visibilitychange', sync);
      eye.disconnect();
    },
  };
}
