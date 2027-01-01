import { h, set, plural } from '../core/dom.js';
import {
  KINDS,
  M,
  bus,
  node,
  linked,
  pick,
  changed,
  moved,
  step,
  remove,
  sureOf,
  labels,
  back,
  forth,
  apartBy,
  nameOf,
} from './model.js';
import { kindWord } from './kinds.js';
import { branchOrder } from './branches.js';
import { forceSimulation, forceManyBody, forceLink, forceCollide, forceX, forceY } from '../../vendor/d3-force.js';
const PATHS = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, new Path2D(v[2])]));
const FONT = 'Plex, sans-serif',
  INK = '#f1eef6',
  GROUND = '#120e1a',
  HOT = '#cfb6ff',
  LINE = '#84779b',
  HOTFILL = '#b78ef6';
/** How the three kinds of link are drawn, on the graph, in the legend and in pictures. */
export const DASH = { 3: [], 2: [9, 5], 1: [1.5, 5] };
export const LEGEND = [
  [3, 'Certain'],
  [2, 'Likely'],
  [1, 'Name match only'],
];
/** What stands under an item. Items of one name also say what tells them apart. */
const title = (n, most = 30) => {
  const t = n.kind === 'url' ? n.facts.Title || n.label.replace(/^https?:\/\/(www\.)?/, '') : n.label,
    cut = (s, m) => (s.length > m ? s.slice(0, m - 2).trimEnd() + '…' : s),
    x = apartBy(n);
  return cut(t, most) + (x ? ` (${cut(x, 22)})` : '');
};
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
let shownOne = null; // the graph on the screen, as opposed to those that only make a picture
/**
 * The link graph: one canvas. opts.menu(node, x, y) opens the menu, opts.open(node) is a double click, opts.line(link) is a
 * press on a line. opts.begin() gives buttons for an empty graph. opts.still: only to make a picture of it, of the items in opts.only.
 */
export function graphView(opts) {
  const say = h('p', { class: 'sr', 'aria-live': 'polite' }),
    help = h(
      'p',
      { class: 'sr', id: 'ghelp' },
      'Arrow keys move from item to item. Enter selects, Space adds to the selection, the menu key or M opens what can be done. Shift with arrow keys moves the view, plus and minus zoom, F fits everything. The List view shows the same items as a table.',
    ),
    cv = h('canvas', {
      tabindex: 0,
      role: 'application',
      'aria-roledescription': 'link graph',
      'aria-label': 'Link graph',
      'aria-describedby': 'ghelp',
    }),
    g = cv.getContext('2d'),
    empty = h('div', { class: 'empty' }),
    el = h('div', { class: 'gcan' }, cv, empty, say, help),
    hidden = new Set(opts.everyKind ? [] : M.c.kindsOff); // kinds switched off
  let W = 0,
    H = 0,
    D = 1,
    v = { x: 0, y: 0, k: 1 },
    own = false, // the person chose this view, so it is not moved for new items
    sim = null,
    paused = false,
    hover = null,
    cur = null, // id of the item the keyboard is on
    box = null,
    keys = false, // the graph is used by keyboard
    several = false, // taps add to the selection
    rough = false, // many items are moving: dots only, so that the page keeps answering
    hits = null, // items that fit the search
    deg = new Map(),
    order = [],
    lines = [],
    names = new Map(), // what stands under each item
    settling = null, // ids of the items that are still looking for their place
    arrive = null; // ends that at once
  const live = !opts.still,
    on = (type, f) => live && bus.addEventListener(type, f);
  let apart = null; // for a picture: the items as they are drawn there
  const shown = n => !n.hide && (opts.only ? opts.only.has(n.id) : !hidden.has(n.kind)),
    R = n => 17 + Math.min(13, Math.sqrt(deg.get(n.id) || 0) * 2.6),
    visible = () => (live ? M.c.nodes.filter(shown) : (apart ||= M.c.nodes.filter(shown).map(n => ({ ...n }))));

  /* ---- what is drawn, worked out once after every change ---- */
  function prepare() {
    deg = new Map();
    for (const e of M.c.edges) {
      deg.set(e.a, (deg.get(e.a) || 0) + 1);
      deg.set(e.b, (deg.get(e.b) || 0) + 1);
    }
    names.clear();
    order = visible().sort((a, b) => (deg.get(b.id) || 0) - (deg.get(a.id) || 0));
    const pairs = new Map(),
      by = new Map(order.map(n => [n.id, n]));
    lines = [];
    for (const e of M.c.edges) {
      const a = by.get(e.a),
        b = by.get(e.b);
      if (!a || !b) continue;
      const key = e.a < e.b ? e.a + e.b : e.b + e.a,
        i = pairs.get(key) || 0;
      pairs.set(key, i + 1);
      // several links between the same two items fan out
      lines.push({ e, a, b, bend: i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 26 * (e.a < e.b ? 1 : -1) : 0 });
    }
  }
  const nameUnder = (n, plain) => {
    // a narrow screen has room for more names when they are shorter
    const most = plain ? 34 : W < 500 ? 22 : 30,
      k = most + n.id;
    let t = names.get(k);
    if (t == null) names.set(k, (t = title(n, most)));
    return t;
  };
  const widths = new Map();
  const widthOf = (c, t, font) => {
    const k = font + t;
    let w = widths.get(k);
    if (w == null) {
      if (widths.size > 8000) widths.clear();
      c.font = font;
      widths.set(k, (w = c.measureText(t).width));
    }
    return w;
  };
  /** Draws the graph into any canvas. s: { W, H, D, v }. plain: no selection, for pictures: an array that gets the items whose name
      found no room. They have a number instead. */
  function draw(c, { W, H, D, v, u = 1, names = Infinity }, plain) {
    const sel = plain ? new Set() : M.sel,
      near = sel.size && sel.size < order.length ? new Set([...sel].flatMap(i => [...linked(i), i])) : null,
      // the part of the graph that is on screen, with room for names and curves
      x0 = -W / 2 / v.k - v.x - 80,
      x1 = W / 2 / v.k - v.x + 80,
      y0 = -H / 2 / v.k - v.y - 60,
      y1 = H / 2 / v.k - v.y + 60,
      inside = n => n.x > x0 && n.x < x1 && n.y > y0 && n.y < y1,
      far = v.k < 0.33 || (rough && !plain), // items are dots here: no icons, arrows or curves
      // lines and arrows never get thinner on the screen than this, however much is shown at once
      wide = Math.max(1, 0.75 / v.k),
      dashed = !far || (!rough && lines.length < 1500),
      dot = n => Math.max(R(n), 2.6 / v.k);
    c.setTransform(D, 0, 0, D, 0, 0);
    c.clearRect(0, 0, W, H);
    c.translate(W / 2, H / 2);
    c.scale(v.k, v.k);
    c.translate(v.x, v.y);
    c.lineCap = 'round';
    /* links, those of the same look in one stroke */
    const looks = new Map(),
      named = [],
      worded = plain ? 10.5 * u : Math.max(10.5, 11 / v.k), // the size of the words on links: at least 11 px on the screen
      busy = [...sel].reduce((s, i) => s + (deg.get(i) || 0), 0);
    for (const l of lines) {
      const { e, a, b } = l;
      if ((a.x < x0 && b.x < x0) || (a.x > x1 && b.x > x1) || (a.y < y0 && b.y < y0) || (a.y > y1 && b.y > y1)) continue;
      const on = sel.has(a.id) || sel.has(b.id),
        k = (e.gone ? 'g' : on ? 'o' : near ? 'n' : 'x') + e.c;
      (looks.get(k) || looks.set(k, []).get(k)).push(l);
    }
    for (const [k, l] of [...looks].sort((a, b) => (a[0][0] === 'o') - (b[0][0] === 'o'))) {
      const on = k[0] === 'o',
        heads = [];
      c.globalAlpha = { o: 1, n: 0.16, g: 0.25, x: far && lines.length > 1500 ? 0.4 : 0.62 }[k[0]];
      c.strokeStyle = c.fillStyle = on ? HOT : LINE;
      c.lineWidth = (on ? 1.9 : k[1] === '1' ? 1.6 : 1.2) * wide;
      c.setLineDash(dashed ? DASH[k[1]].map(x => x * wide) : []);
      c.beginPath();
      for (const x of l) {
        const { a, b, bend } = x;
        if (far) {
          c.moveTo(a.x, a.y);
          c.lineTo(b.x, b.y);
          continue;
        }
        const dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy) || 1,
          ux = dx / d,
          uy = dy / d,
          mx = (a.x + b.x) / 2 - uy * bend,
          my = (a.y + b.y) / 2 + ux * bend,
          ex = b.x - ux * (R(b) + 3),
          ey = b.y - uy * (R(b) + 3);
        c.moveTo(a.x + ux * R(a), a.y + uy * R(a));
        c.quadraticCurveTo(mx, my, ex, ey);
        heads.push(ex, ey, Math.atan2(ey - my, ex - mx));
        if (v.k > 0.75 && d > 6.3 * worded && ((on && busy < 15) || (lines.length < 45 && d > 120)))
          named.push([x.e, (a.x + 2 * mx + b.x) / 4, (a.y + 2 * my + b.y) / 4, on]);
      }
      c.stroke();
      c.setLineDash([]);
      c.beginPath();
      for (let i = 0; i < heads.length; i += 3) {
        const [x, y, t] = [heads[i], heads[i + 1], heads[i + 2]];
        c.moveTo(x, y);
        const a = 8 * Math.min(1.6, wide);
        c.lineTo(x - Math.cos(t - 0.4) * a, y - Math.sin(t - 0.4) * a);
        c.lineTo(x - Math.cos(t + 0.4) * a, y - Math.sin(t + 0.4) * a);
      }
      c.fill();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const words = []; // where words stand on links: two on top of each other could not be read
    for (const [e, x, y, on] of named.sort((a, b) => b[3] - a[3])) {
      const font = worded.toFixed(2) + 'px ' + FONT,
        t = (e.gone ? e.label + ' (no longer listed)' : e.label) + (e.checked ? ' ✓' : ''),
        w = widthOf(c, t, font);
      if (words.some(q => Math.abs(q[0] - x) < (q[2] + w) / 2 + 4 && Math.abs(q[1] - y) < worded * 1.3)) continue;
      words.push([x, y, w]);
      c.globalAlpha = near && !on ? 0.16 : 1;
      c.font = font;
      c.fillStyle = '#120e1ae6';
      c.fillRect(x - w / 2 - 3, y - worded * 0.67, w + 6, worded * 1.33);
      c.fillStyle = on ? '#ffffff' : '#c4bcd1';
      c.fillText(t, x, y);
    }
    /* items */
    const here = order.filter(inside),
      faint = n => (near && !near.has(n.id)) || (!plain && hits && !hits.has(n.id));
    if (far) {
      const m = new Map();
      for (const n of here) {
        const k = (faint(n) ? '0' : '1') + (n.color || KINDS[n.kind][1]);
        (m.get(k) || m.set(k, []).get(k)).push(n);
      }
      for (const [k, l] of m) {
        c.globalAlpha = k[0] === '0' ? 0.2 : 1;
        c.fillStyle = k.slice(1);
        c.beginPath();
        for (const n of l) {
          c.moveTo(n.x + dot(n), n.y);
          c.arc(n.x, n.y, dot(n), 0, 7);
        }
        c.fill();
      }
    } else
      // the main items come last, so that no small one covers them
      for (const n of [...here].reverse()) {
        const r = R(n),
          col = n.color || KINDS[n.kind][1],
          s = (r * 1.08) / 24;
        c.globalAlpha = faint(n) ? 0.22 : 1;
        c.beginPath();
        c.arc(n.x, n.y, r, 0, 7);
        c.fillStyle = '#1e1829';
        c.fill();
        c.lineWidth = sel.has(n.id) ? 3.4 : 2;
        c.strokeStyle = col;
        c.stroke();
        c.save();
        c.translate(n.x - 12 * s, n.y - 12 * s);
        c.scale(s, s);
        c.fillStyle = col;
        c.fill(PATHS[n.kind], 'evenodd');
        c.restore();
        if (n.pin) {
          c.beginPath();
          c.arc(n.x + r * 0.72, n.y - r * 0.72, 4.5, 0, 7);
          c.fillStyle = HOTFILL;
          c.fill();
        }
      }
    c.globalAlpha = 1;
    const ring = (n, d, col, dash) => {
      c.beginPath();
      c.arc(n.x, n.y, R(n) + d, 0, 7);
      c.setLineDash(dash);
      c.strokeStyle = col;
      c.lineWidth = Math.max(1.5, 1.5 / v.k);
      c.stroke();
      c.setLineDash([]);
    };
    for (const n of here) if (sel.has(n.id)) ring(n, 5, INK, []);
    const at = !plain && keys && document.activeElement === cv && node(cur);
    if (at && shown(at)) ring(at, 10, HOTFILL, [5, 4]);
    /* Names, always large enough to read: 12 px on the screen, 11 on a phone. The most linked come first, and as many are
       written as fit. A grid of taken squares keeps this quick on large graphs. */
    const size = plain ? 12 * u : Math.max(12, (W < 500 ? 11 : 12) / v.k),
      z = size / 12,
      CELL = 48 * z,
      taken = new Map(),
      cells = b => {
        const l = [];
        for (let i = Math.floor(b[0] / CELL); i <= Math.floor(b[2] / CELL); i++)
          for (let j = Math.floor(b[1] / CELL); j <= Math.floor(b[3] / CELL); j++) l.push(i * 100003 + j);
        return l;
      },
      free = (b, dots) =>
        !cells(b).some(k => taken.get(k)?.some(q => !(dots && q[4]) && b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])),
      // what is on screen
      [left, right] = [-W / 2 / v.k - v.x + 3 / v.k, W / 2 / v.k - v.x - 3 / v.k],
      [top, low] = [-H / 2 / v.k - v.y + 2 / v.k, H / 2 / v.k - v.y - 2 / v.k],
      hubs = new Set(here.slice(0, 12).filter(n => (deg.get(n.id) || 0) > 3)),
      take = b => cells(b).forEach(k => (taken.get(k) || taken.set(k, []).get(k)).push(b)),
      first = n => (sel.has(n.id) ? 4 : 0) + (n === hover ? 2 : 0) + (near?.has(n.id) || (!plain && hits?.has(n.id)) ? 1 : 0),
      write = here.filter(n => !rough || plain || first(n) > 1).sort((a, b) => first(b) - first(a));
    if (write.length)
      for (const n of here) {
        const r = dot(n) - 3;
        take([n.x - r, n.y - r, n.x + r, n.y + r, !hubs.has(n)]);
      }
    c.textBaseline = 'alphabetic';
    for (const n of write) {
      const on = sel.has(n.id),
        weight = on ? 600 : 500,
        t = nameUnder(n, plain),
        w = widthOf(c, t, `${weight} 12px ${FONT}`) * z,
        r = dot(n),
        // under the item, or else over it or beside it. x and y: the middle of the name and its upper edge
        // a name at the edge moves inwards, so that all of it can be read
        mid = Math.max(left + w / 2, Math.min(right - w / 2, n.x)),
        places = [
          [mid, n.y + r + 3],
          [mid, n.y - r - 3 - 15 * z],
          [n.x + r + 4 * z + w / 2, n.y - 7.5 * z],
          [n.x - r - 4 * z - w / 2, n.y - 7.5 * z],
        ].filter(([x, y]) => x - w / 2 >= left - 1 && x + w / 2 <= right + 1 && y >= top && y + 15 * z <= low),
        box = ([x, y]) => [x - w / 2, y, x + w / 2, y + 15 * z],
        /* Further away, where there is still room: a thin line leads there. */
        away = () => {
          for (let d = 20; d <= (hubs.has(n) ? 110 : 56); d += 18)
            for (let i = 0; i < 8; i++) {
              const a = Math.PI * (0.5 + i / 4),
                x = n.x + Math.cos(a) * (r + d * z + (w / 2) * Math.abs(Math.cos(a))),
                y = n.y + Math.sin(a) * (r + d * z) - 7.5 * z;
              if (x - w / 2 < left || x + w / 2 > right || y < top || y + 15 * z > low || !free(box([x, y]))) continue;
              return [x, y, true];
            }
        },
        at =
          places.find(p => free(box(p))) ||
          ((plain || hubs.has(n)) && away()) ||
          // the main items are named even where that covers the dots of small ones
          (hubs.has(n) && (places.find(p => free(box(p), true)) || places[0])) ||
          ((on || n === hover) && (places[0] || [n.x, n.y + r + 3]));
      if (!at) {
        plain?.push(n);
        continue;
      }
      take(box(at));
      if (at[2]) {
        const [x, y] = [Math.max(at[0] - w / 2, Math.min(at[0] + w / 2, n.x)), at[1] + (at[1] > n.y ? 0 : 15 * z)],
          q = r / (Math.hypot(x - n.x, y - n.y) || 1);
        c.globalAlpha = faint(n) ? 0.15 : 0.5;
        c.beginPath();
        c.moveTo(n.x + (x - n.x) * q, n.y + (y - n.y) * q);
        c.lineTo(x, y);
        c.strokeStyle = INK;
        c.lineWidth = z * 0.8;
        c.stroke();
      }
      c.globalAlpha = faint(n) ? 0.22 : 1;
      c.font = `${weight} ${size.toFixed(2)}px ${FONT}`;
      c.lineWidth = 3.5 * z;
      c.strokeStyle = GROUND;
      c.strokeText(t, at[0], at[1] + 11 * z);
      c.fillStyle = INK;
      c.fillText(t, at[0], at[1] + 11 * z);
    }
    c.globalAlpha = 1;
    // a number on the item itself; what it stands for is written below the picture
    plain?.slice(0, names).forEach((n, i) => {
      const t = String(i + 1),
        s = 9.5 * u,
        r = dot(n),
        w = widthOf(c, t, `600 9.5px ${FONT}`) * (s / 9.5) + s * 0.7;
      c.fillStyle = INK;
      c.fillRect(n.x - w / 2, n.y + r - s * 1.15, w, s * 1.25);
      c.fillStyle = GROUND;
      c.font = `600 ${s.toFixed(2)}px ${FONT}`;
      c.fillText(t, n.x, n.y + r - s * 0.18);
    });
    if (box && !plain) {
      c.setTransform(D, 0, 0, D, 0, 0);
      c.strokeStyle = HOTFILL;
      c.fillStyle = '#b78ef622';
      c.lineWidth = 1;
      c.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
      c.strokeRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
    }
  }
  /* ---- drawing only when something changed, and never while nobody can see it ---- */
  let raf = 0;
  const awake = () => el.isConnected && !document.hidden && W > 0;
  const paint = () => {
    if (raf || !awake()) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (awake()) draw(g, { W, H, D, v });
    });
  };
  const wake = () => {
    if (paused && sim && awake()) {
      paused = false;
      sim.restart();
    }
    paint();
  };
  if (live) document.addEventListener('visibilitychange', wake);
  let fitting = true; // no size yet
  const sized = new ResizeObserver(() => {
    const r = el.getBoundingClientRect();
    W = r.width;
    H = r.height;
    if (!W) return;
    D = Math.min(2, devicePixelRatio || 1);
    cv.width = W * D;
    cv.height = H * D;
    // as long as the person has not chosen a view, all of it stays in the picture
    if (fitting || !own) fit();
    wake();
  });
  if (live) sized.observe(el);
  /** The edges of the graph. u: with room for the whole name under each item, for pictures, and how large it is written. */
  const edges = (l, u) => {
    // names at the rim move inwards where they are long for the picture
    const xs = u ? l.map(n => n.x) : [],
      room = u ? Math.max(200, 0.12 * (Math.max(...xs) - Math.min(...xs))) : 0;
    let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const n of l) {
      const w = u ? Math.max(0, Math.min(room, (widthOf(g, nameUnder(n, true), `500 12px ${FONT}`) / 2) * u) - 48) : 0;
      a = Math.min(a, n.x - w);
      b = Math.min(b, n.y);
      c = Math.max(c, n.x + w);
      d = Math.max(d, n.y);
    }
    return [a - 60, b - 45, c + 60, d + 40 + 15 * (u || 1)];
  };
  function fit() {
    own = false;
    fitting = !W;
    const l = visible();
    if (!l.length || !W) {
      v = { x: 0, y: 0, k: 1 };
      return paint();
    }
    const [x0, y0, x1, y1] = edges(l);
    v = { x: -(x0 + x1) / 2, y: -(y0 + y1) / 2, k: Math.max(0.04, Math.min(1.5, W / (x1 - x0), H / (y1 - y0))) };
    paint();
  }

  /* ---- layouts ---- */
  let mode = 'organic',
    under = 'organic', // the arrangement that the list view stands in front of
    turn = 0;
  const halt = () => {
    sim?.stop();
    if (!live) return;
    settling = arrive = null;
    paused = rough = false;
    turn++;
    // what the simulation leaves behind on the items
    for (const n of M.c.nodes) for (const k of ['vx', 'vy', 'fx', 'fy', 'index']) delete n[k];
  };
  /* Items on one and the same spot push each other apart so hard that they fly out of sight, as in a file from elsewhere that has no
     places. A few of them begin in a spiral. When it is most of the graph, each begins around the item it is linked to, like the
     branches of a tree seen from above. */
  function unstack(l) {
    const spots = new Set(),
      by = new Map(l.map(n => [n.id, n])),
      on = [];
    for (const n of l) {
      const at = Math.round(n.x / 4) + '|' + Math.round(n.y / 4);
      if (spots.has(at) && !n.pin) on.push(n);
      spots.add(at);
    }
    const spiral = (i, r) => [Math.cos(i * 2.39996) * r * Math.sqrt(i), Math.sin(i * 2.39996) * r * Math.sqrt(i)];
    if (on.length < l.length / 2)
      return on.forEach((n, i) => {
        const [x, y] = spiral(i + 1, 46);
        n.x += x;
        n.y += y;
      });
    let used = 0; // the room that the groups of linked items before this one take
    comps(l).forEach((c, k) => {
      const root = c.reduce((a, b) => ((deg.get(b) || 0) > (deg.get(a) || 0) ? b : a)),
        level = new Map([[root, 0]]),
        kids = new Map(),
        ends = new Map();
      for (const i of level.keys())
        for (const o of linked(i))
          if (by.has(o) && !level.has(o)) {
            level.set(o, level.get(i) + 1);
            (kids.get(i) || kids.set(i, []).get(i)).push(o);
          }
      for (const i of [...level.keys()].reverse()) ends.set(i, (kids.get(i) || []).reduce((n, o) => n + ends.get(o), 0) || 1);
      // about as wide as the items need in the end
      const deep = Math.max(1, ...new Set(level.values())),
        step = Math.max(90, (50 * Math.sqrt(c.length)) / deep),
        reach = c.length > 1 ? step * deep : 45,
        [dx, dy] = k ? spiral(k, 1).map(x => (x / Math.sqrt(k)) * (Math.sqrt(used) + reach)) : [0, 0],
        from = new Map([[root, 0]]);
      for (const i of level.keys()) {
        const turn = k + (from.get(i) + ends.get(i) / 2) * (6.28319 / ends.get(root)) + level.get(i) * 0.2, // a chain is not a straight line
          n = by.get(i);
        if (!n.pin) [n.x, n.y] = [dx + Math.cos(turn) * level.get(i) * step, dy + Math.sin(turn) * level.get(i) * step];
        let at = from.get(i);
        for (const o of kids.get(i) || []) {
          from.set(o, at);
          at += ends.get(o);
        }
      }
      used += c.length * 4500;
    });
  }
  /** Lets items find their places. only: ids that may move; everything else stays where it is. */
  function organic(only) {
    // results that come in quickly must not stop the ones before them halfway, on top of each other
    if (only && settling && !M.c.hand) only = new Set([...settling, ...only]);
    halt();
    prepare();
    const l = visible(),
      ids = new Set(l.map(n => n.id)),
      big = l.length > 800,
      huge = l.length > 2500,
      q = turn,
      refit = !only || !own;
    if (!l.length) return;
    settling = only || ids;
    rough = big;
    unstack(l);
    for (const n of l)
      if (n.pin || (only && !only.has(n.id))) {
        n.fx = n.x;
        n.fy = n.y;
      }
    sim = forceSimulation(l)
      .alpha(only ? 0.5 : 0.9)
      .alphaDecay(huge ? 0.13 : big ? 0.07 : 0.045)
      .force(
        'q',
        forceManyBody()
          .strength(-520)
          .distanceMax(900)
          .theta(big ? 1.4 : 0.9),
      )
      .force(
        'l',
        forceLink(M.c.edges.filter(e => ids.has(e.a) && ids.has(e.b)).map(e => ({ source: e.a, target: e.b })))
          .id(n => n.id)
          .distance(e => 85 + 6 * Math.sqrt((deg.get(e.source.id) || 1) + (deg.get(e.target.id) || 1)))
          .strength(0.32),
      )
      .force(
        'c',
        forceCollide(n => R(n) + 17),
      )
      .force('x', forceX(0).strength(0.045))
      .force('y', forceY(0).strength(0.06));
    /* What is still squeezed between others when all have come to rest is pushed free. */
    const free = () => {
      const close = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < R(a) + R(b) + 6;
      if (big || !l.some((a, i) => l.some((b, j) => j < i && close(a, b)))) return;
      for (const f of 'qlxy') sim.force(f, null);
      sim.force('c').iterations(4);
      sim.tick(60);
    };
    const over = () => {
      if (q !== turn) return;
      free();
      halt();
      if (!live) return;
      if (refit && !own) fit();
      moved();
      paint();
    };
    const at1 = () => {
      sim.stop();
      for (let i = huge ? 30 : big ? 60 : 160; i > 0 && sim.alpha() >= sim.alphaMin(); i--) sim.tick();
      over();
    };
    if (still() || !live) return at1();
    arrive = at1;
    const see = refit && (() => !own && fit());
    let last = 0;
    sim
      .on('tick', () => {
        if (!awake()) {
          // nobody is looking: go on when somebody is
          sim.stop();
          paused = true;
          return;
        }
        // a slow device draws fewer pictures, but does not take longer to come to rest
        const now = performance.now(),
          late = last ? Math.round((now - last) / 17) - 1 : 0;
        last = now;
        if (late > 0) sim.tick(Math.min(3, late));
        see && see();
        paint();
      })
      .on('end', over);
  }
  /* ---- items that nobody has given a place yet ---- */
  /** Whether many items lie on top of each other, for graphs so large that not every pair is measured. */
  const crowded = l => {
    const grid = new Map();
    let k = 0;
    for (const n of l) {
      const q = Math.round(n.x / 30) + '|' + Math.round(n.y / 30);
      if (grid.has(q)) k++;
      grid.set(q, n);
    }
    return k > l.length / 20;
  };
  /** The items that lie on others. After an arrangement there are none, so these never had one. */
  const squeezed = l => {
    if (l.length > 800) return crowded(l) ? l : [];
    return l.filter((a, i) => !a.pin && l.some((b, j) => i !== j && Math.hypot(a.x - b.x, a.y - b.y) < R(a) + R(b)));
  };
  /**
   * What was added while the graph was not there to arrange it gets its place now. In a case that the person arranged by hand only what
   * is new may move.
   */
  function settle() {
    if (mode === 'list') return;
    prepare();
    const l = visible(),
      ids = new Set(l.filter(n => M.fresh.has(n.id)).map(n => n.id)),
      known = ids.size;
    if (!M.c.hand) for (const n of squeezed(l)) ids.add(n.id);
    if (live) for (const n of l) M.fresh.delete(n.id); // one of a kind that is switched off gets its place when it is shown again
    // where new ones are not all that lie on each other, the whole graph was never arranged
    if (ids.size) place(ids, !M.c.hand && ids.size > known && ids.size > l.length / 5);
  }
  /** Finds a place for these items. all: everything may move. */
  function place(ids, all) {
    if (!M.c.hand && (mode === 'branches' || (all && mode !== 'organic'))) layout(mode, { quiet: true });
    // the first few items are arranged as a whole; later ones find a place between those that are there
    else if (!M.c.hand && mode === 'organic' && (all || M.c.nodes.length - ids.size < 4)) organic();
    else organic(ids);
  }
  function glide(pos) {
    halt();
    const s = (live ? M.c.nodes : visible()).filter(n => pos.has(n.id) && !n.pin).map(n => [n, n.x, n.y, ...pos.get(n.id)]),
      q = turn,
      t0 = performance.now(),
      put = p => {
        const e = 1 - (1 - p) ** 3;
        for (const [n, a, b, c, d] of s) {
          n.x = a + (c - a) * e;
          n.y = b + (d - b) * e;
        }
        fit();
      };
    const f = t => {
      if (q !== turn) return;
      const p = still() || !awake() ? 1 : Math.min(1, (t - t0) / 420);
      put(p);
      if (p < 1) requestAnimationFrame(f);
      else if (live) moved();
    };
    // a page in the background gets no frames, so the end is reached there at once
    awake() ? requestAnimationFrame(f) : f(t0 + 1e4);
  }
  const comps = l => {
    const left = new Set(l.map(n => n.id)),
      out = [];
    while (left.size) {
      const s = [left.values().next().value],
        c = [];
      left.delete(s[0]);
      while (s.length) {
        const i = s.pop();
        c.push(i);
        for (const k of linked(i)) if (left.delete(k)) s.push(k);
      }
      out.push(c);
    }
    return out.sort((a, b) => b.length - a.length);
  };
  /** Arranges everything. Items stay there until the person moves them or asks for another arrangement. */
  function layout(m, { quiet } = {}) {
    if (m === 'list') {
      if (mode !== 'list') under = mode;
      M.c.layout = mode = m;
      return moved();
    }
    prepare();
    const l = visible(),
      pos = new Map();
    if (mode === 'list') M.c.layout = under;
    if (l.length && !quiet) step('the new arrangement', { move: true });
    M.c.layout = mode = m;
    M.c.hand = false;
    if (m === 'organic') return organic();
    const top = c => c.slice().sort((a, b) => M.sel.has(b) - M.sel.has(a) || (deg.get(b) || 0) - (deg.get(a) || 0));
    if (m === 'circle')
      top(l.map(n => n.id)).forEach((id, i, a) => {
        const r = Math.max(120, a.length * 9.5),
          t = (i / a.length) * 6.2832 - 1.57;
        pos.set(id, [Math.cos(t) * r, Math.sin(t) * r]);
      });
    if (m === 'kind') {
      let x = 0;
      const rows = Math.max(9, Math.ceil(Math.sqrt(l.length)));
      for (const k of new Set(l.map(n => n.kind))) {
        const a = l.filter(n => n.kind === k);
        a.forEach((n, i) => pos.set(n.id, [x + Math.floor(i / rows) * 165, (i % rows) * 74]));
        x += Math.ceil(a.length / rows) * 165 + 40;
      }
    }
    // the Branches view stands in front of the tree, so that pictures of the graph show the same
    if (m === 'tree' || m === 'branches') {
      let x0 = 0;
      for (const c of comps(l)) {
        const root = top(c)[0],
          left = new Set(c),
          lv = [[root]];
        let last = lv[0];
        left.delete(root);
        while (true) {
          const nx = [],
            rows = [[]]; // of one level
          for (const i of last) {
            const kids = [...linked(i)].filter(k => left.delete(k));
            nx.push(...kids);
            if (kids.length < 9) {
              rows.at(-1).push(...kids);
              continue;
            }
            // many items below one: those of one kind of link stand together and begin a row of their own
            const by = [],
              mine = new Set(kids);
            for (const [k, [branch]] of branchOrder(M.c, node(i))) if (mine.has(k)) (by[branch] ||= []).push(k);
            rows.push(...by.filter(Boolean), []);
          }
          if (!nx.length) break;
          lv.push(...rows.filter(r => r.length));
          last = nx;
        }
        let y = 0,
          wide = 0;
        for (const row of lv) {
          // rows about as long as the view is wide, so that the names can be read
          const per = Math.max(4, Math.ceil(Math.sqrt((row.length * (W / H || 1.6) * 84) / 165)));
          for (let i = 0; i < row.length; i += per) {
            const r = row.slice(i, i + per);
            r.forEach((id, j) => pos.set(id, [x0 + (j - (r.length - 1) / 2) * 165, y]));
            wide = Math.max(wide, r.length * 165);
            y += 84;
          }
          y += 46;
        }
        for (const id of c) pos.get(id)[0] += wide / 2;
        x0 += wide + 60;
      }
    }
    if (m === 'groups') {
      const lab = new Map(l.map(n => [n.id, n.id]));
      for (let k = 0; k < 12; k++)
        for (const n of l) {
          const c = new Map();
          for (const i of linked(n.id))
            if (lab.has(i)) c.set(lab.get(i), (c.get(lab.get(i)) || 0) + 1 + (deg.get(i) || 0) * 0.01);
          if (c.size) lab.set(n.id, [...c].sort((a, b) => b[1] - a[1])[0][0]);
        }
      const sets = new Map();
      for (const [i, k] of lab) (sets.get(k) || sets.set(k, []).get(k)).push(i);
      let x = 0,
        y = 0,
        rowh = 0;
      for (const c of [...sets.values()].sort((a, b) => b.length - a.length)) {
        const r = 62 + Math.sqrt(c.length) * 42;
        if (x > 1500 + Math.sqrt(l.length) * 40) {
          x = 0;
          y += rowh;
          rowh = 0;
        }
        top(c).forEach((id, i) => {
          const t = i * 2.39996,
            q = Math.sqrt(i) * 58;
          pos.set(id, [x + r + Math.cos(t) * q, y + r + Math.sin(t) * q]);
        });
        x += r * 2 + 50;
        rowh = Math.max(rowh, r * 2 + 50);
      }
    }
    glide(pos);
  }

  /** The marks for the keyboard are only there for who uses it. */
  const byKeys = on => {
    keys = on;
    el.classList.toggle('keys', on);
  };
  /* ---- pointer ---- */
  const at = (px, py) => {
    const x = (px - W / 2) / v.k - v.x,
      y = (py - H / 2) / v.k - v.y,
      reach = Math.max(4, 3 / v.k) + (coarse ? 8 : 0) / v.k;
    let best = null,
      near = Infinity;
    for (const n of order) {
      const d = Math.hypot(n.x - x, n.y - y) - R(n);
      if (d < reach && d < near) {
        near = d;
        best = n;
      }
    }
    return best;
  };
  /** The link whose line runs here. Not from afar, where one press would mean many. */
  const lineAt = (px, py) => {
    if (v.k < 0.33 || rough) return null;
    const x = (px - W / 2) / v.k - v.x,
      y = (py - H / 2) / v.k - v.y,
      reach = (coarse ? 11 : 6) / v.k;
    let best = null,
      near = reach;
    for (const { e, a, b, bend } of lines) {
      if (x < Math.min(a.x, b.x) - 30 - reach || x > Math.max(a.x, b.x) + 30 + reach) continue;
      if (y < Math.min(a.y, b.y) - 30 - reach || y > Math.max(a.y, b.y) + 30 + reach) continue;
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1,
        mx = (a.x + b.x) / 2 - ((b.y - a.y) / l) * bend,
        my = (a.y + b.y) / 2 + ((b.x - a.x) / l) * bend;
      let [px, py] = [a.x, a.y];
      for (let i = 1, k = bend ? 12 : 1; i <= k; i++) {
        const t = i / k,
          qx = (1 - t) ** 2 * a.x + 2 * t * (1 - t) * mx + t * t * b.x,
          qy = (1 - t) ** 2 * a.y + 2 * t * (1 - t) * my + t * t * b.y,
          ll = (qx - px) ** 2 + (qy - py) ** 2 || 1,
          u = Math.max(0, Math.min(1, ((x - px) * (qx - px) + (y - py) * (qy - py)) / ll)),
          far = Math.hypot(px + u * (qx - px) - x, py + u * (qy - py) - y);
        if (far < near) {
          near = far;
          best = e;
        }
        [px, py] = [qx, qy];
      }
    }
    return best;
  };
  let d = null, // the press that is going on
    press,
    over = null, // the link under the pointer
    held = false, // a menu was opened by holding the finger down
    coarse = false;
  const P = new Map(),
    xy = e => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
  cv.onpointerdown = e => {
    if (e.button === 2) return;
    coarse = e.pointerType === 'touch';
    cv.setPointerCapture(e.pointerId);
    cv.focus({ preventScroll: true });
    byKeys(false);
    P.set(e.pointerId, xy(e));
    const [x, y] = xy(e),
      n = at(x, y),
      more = e.shiftKey || e.ctrlKey || e.metaKey || several;
    clearTimeout(press);
    if (P.size > 1) {
      // a second finger: this is a pinch, not a selection
      d = { moved: 99, pinch: true };
      box = null;
      return;
    }
    d = { x, y, n, moved: 0, box: (e.shiftKey || several) && !n, add: more };
    if (n)
      d.start = [...(M.sel.has(n.id) ? M.sel : [n.id])]
        .map(node)
        .filter(Boolean)
        .map(q => [q, q.x, q.y]);
    if (coarse)
      press = setTimeout(() => {
        if (d && d.moved < 8) {
          const q = d.n;
          d = null;
          held = true;
          opts.menu(q, e.clientX, e.clientY);
        }
      }, 550);
  };
  // letting go must not press the entry of the menu that has opened under the finger
  cv.addEventListener('touchend', e => {
    if (held) e.preventDefault();
    held = false;
  });
  cv.onpointermove = e => {
    const [x, y] = xy(e);
    if (!d) {
      const n = at(x, y),
        e2 = n ? null : lineAt(x, y);
      if (n !== hover || e2 !== over) {
        cv.style.cursor = n || e2 ? 'pointer' : '';
        cv.title = n
          ? `${nameOf(n)}, ${kindWord(n.kind)}`
          : e2
            ? `${nameOf(node(e2.a))}: ${e2.label} ${nameOf(node(e2.b))}. Press to change this link.`
            : '';
        over = e2;
        if (n !== hover) {
          hover = n;
          paint();
        }
      }
      return;
    }
    if (P.size === 2) {
      const mid = l => [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2],
        gap = l => Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]),
        was = [...P.values()];
      P.set(e.pointerId, [x, y]);
      const is = [...P.values()],
        [a, b] = [mid(was), mid(is)];
      zoom(gap(is) / (gap(was) || 1), ...b);
      v.x += (b[0] - a[0]) / v.k;
      v.y += (b[1] - a[1]) / v.k;
      return;
    }
    if (d.pinch) return P.set(e.pointerId, [x, y]);
    const l = P.get(e.pointerId) || [x, y];
    P.set(e.pointerId, [x, y]);
    d.moved += Math.abs(x - l[0]) + Math.abs(y - l[1]);
    if (d.moved < (coarse ? 8 : 4)) return;
    if (d.box) box = [d.x, d.y, x, y];
    else if (d.n) {
      if (!d.saved) {
        halt();
        step('moving ' + labels(d.start.map(q => q[0])), { move: true });
        d.saved = true;
      }
      for (const [q, a, b] of d.start) {
        q.x = a + (x - d.x) / v.k;
        q.y = b + (y - d.y) / v.k;
      }
    } else {
      own = true;
      v.x += (x - l[0]) / v.k;
      v.y += (y - l[1]) / v.k;
    }
    paint();
  };
  const toggle = id => {
    const s = new Set(M.sel);
    s.has(id) ? s.delete(id) : s.add(id);
    pick(s);
  };
  cv.onpointerup = cv.onpointercancel = e => {
    clearTimeout(press);
    P.delete(e.pointerId);
    if (!d) return;
    if (d.pinch) {
      if (!P.size) d = null;
      return;
    }
    if (d.box && box) {
      const [a, b, c, f] = [
          Math.min(box[0], box[2]),
          Math.min(box[1], box[3]),
          Math.max(box[0], box[2]),
          Math.max(box[1], box[3]),
        ],
        S = n => [(n.x + v.x) * v.k + W / 2, (n.y + v.y) * v.k + H / 2];
      pick([
        ...M.sel,
        ...order
          .filter(n => {
            const [x, y] = S(n);
            return x > a && x < c && y > b && y < f;
          })
          .map(n => n.id),
      ]);
      box = null;
    } else if (d.saved) {
      // the person arranged this by hand: new items must leave it alone
      M.c.hand = true;
      changed();
    } else if (d.moved < (coarse ? 8 : 4) && e.type === 'pointerup') {
      if (d.n) {
        cur = d.n.id;
        d.add ? toggle(d.n.id) : pick([d.n.id]);
      } else if (!d.add) {
        const e2 = lineAt(d.x, d.y);
        e2 ? opts.line?.(e2) : pick([]);
      }
    }
    d = null;
    paint();
  };
  cv.oncontextmenu = e => {
    e.preventDefault();
    if (!e.clientX && !e.clientY) return; // the menu key, handled below
    if (coarse) return; // a long press, handled above
    const n = at(...xy(e));
    if (n && !M.sel.has(n.id)) pick([n.id]);
    opts.menu(n, e.clientX, e.clientY);
  };
  cv.ondblclick = e => {
    const n = at(...xy(e));
    if (n && !several) opts.open(n);
  };
  function zoom(f, x = W / 2, y = H / 2) {
    const k = Math.max(0.04, Math.min(4, v.k * f));
    v.x += (x - W / 2) * (1 / k - 1 / v.k);
    v.y += (y - H / 2) * (1 / k - 1 / v.k);
    v.k = k;
    own = true;
    paint();
  }
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.0016), ...xy(e));
    },
    { passive: false },
  );

  /* ---- keyboard ---- */
  const tell = () => {
    const n = node(cur);
    say.textContent = n
      ? `${title(n, 80)}, ${KINDS[n.kind][0]}, ${plural(linked(n.id).size, 'linked item')}${M.sel.has(n.id) ? ', selected' : ''}`
      : '';
  };
  /** Moves the keyboard to the nearest item in a direction. */
  function go(dx, dy) {
    const from = node(cur);
    if (!from || !shown(from)) {
      const mid = { x: -v.x, y: -v.y };
      cur = (
        node([...M.sel][0]) ||
        [...order].sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y))[0]
      )?.id;
    } else {
      let best = null,
        least = Infinity;
      for (const n of order) {
        const x = n.x - from.x,
          y = n.y - from.y,
          along = x * dx + y * dy,
          aside = Math.abs(x * dy - y * dx),
          far = along + aside * 2.2;
        if (n !== from && along > 1 && far < least) {
          least = far;
          best = n;
        }
      }
      if (best) cur = best.id;
    }
    const n = node(cur);
    if (n) {
      // keep it in view
      const x = (n.x + v.x) * v.k,
        y = (n.y + v.y) * v.k;
      if (Math.abs(x) > W / 2 - 50 || Math.abs(y) > H / 2 - 50) {
        v.x = -n.x;
        v.y = -n.y;
        own = true;
      }
    }
    tell();
    paint();
  }
  const ARROW = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  cv.onkeydown = e => {
    byKeys(true);
    const c = e.ctrlKey || e.metaKey,
      k = e.key.toLowerCase(),
      n = node(cur);
    if ((e.key === 'Delete' || e.key === 'Backspace') && M.sel.size) remove([...M.sel]);
    else if (c && k === 'a') pick(order.map(n => n.id));
    else if (c && k === 'z' && !e.shiftKey) back();
    else if (c && (k === 'y' || k === 'z')) forth();
    else if (c || e.altKey) return;
    else if (e.key === 'Escape' && M.sel.size) pick([]);
    else if (e.key === '+' || e.key === '=') zoom(1.25);
    else if (e.key === '-') zoom(0.8);
    else if (k === 'f' || e.key === 'Home') fit();
    else if (ARROW[e.key] && e.shiftKey) {
      v.x -= (ARROW[e.key][0] * 60) / v.k;
      v.y -= (ARROW[e.key][1] * 60) / v.k;
      own = true;
      paint();
    } else if (ARROW[e.key]) go(...ARROW[e.key]);
    else if (e.key === 'Enter' && n) {
      pick([n.id]);
      tell();
    } else if (e.key === ' ' && n) {
      toggle(n.id);
      tell();
    } else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey) || k === 'm') {
      const r = cv.getBoundingClientRect(),
        q = n && shown(n) ? n : node([...M.sel][0]);
      opts.menu(q || null, r.left + (q ? (q.x + v.x) * v.k : 0) + W / 2, r.top + (q ? (q.y + v.y) * v.k : 0) + H / 2);
    } else return;
    e.preventDefault();
  };
  cv.onfocus = () => {
    byKeys(true);
    if (cur && node(cur)) tell();
    paint();
  };
  cv.onblur = paint;

  const hello = () => {
    empty.hidden = M.c.nodes.length > 0;
    set(
      empty,
      h(
        'div',
        h('p', { class: 'big' }, 'Nothing here yet'),
        h('p', 'Add a name, a company, a website or a place, or begin with one of these:'),
        opts.begin?.(),
      ),
    );
  };
  let placed = new Set(M.c.nodes.map(n => n.id));
  const kindsOff = () => {
    hidden.clear();
    for (const k of M.c.kindsOff) hidden.add(k);
  };
  on('graph', ({ far }) => {
    kindsOff();
    prepare();
    hello();
    const fresh = M.c.nodes.filter(n => shown(n) && !placed.has(n.id)),
      unseen = M.c.nodes.filter(n => !shown(n) && !placed.has(n.id));
    placed = new Set(M.c.nodes.map(n => n.id));
    // the list has no places, and what comes from another tab was arranged there
    if (mode !== 'list') {
      for (const id of placed) M.fresh.delete(id);
      if (!far) for (const n of unseen) M.fresh.add(n.id);
      if (fresh.length && !far) place(new Set(fresh.map(n => n.id)));
    }
    paint();
  });
  on('sel', () => {
    if (M.sel.size === 1) cur = [...M.sel][0];
    paint();
  });
  // a step back also brings the name of the arrangement back
  on('arranged', () => {
    halt();
    if (mode === 'list') {
      if (M.c.layout !== 'list') under = M.c.layout;
      M.c.layout = 'list';
    } else if (M.c.layout !== 'list') mode = M.c.layout;
    else M.c.layout = mode;
  });
  const opened = () => {
    halt();
    placed = new Set(M.c.nodes.map(n => n.id));
    mode = M.c.layout;
    under = 'organic';
    cur = null;
    hits = null;
    kindsOff();
    prepare();
    hello();
    fitting = true;
    // a file from elsewhere may have no positions at all
    const [a, b, c, d] = edges(M.c.nodes);
    if ((M.loose.delete(M.c.id) && !M.c.hand) || (M.c.nodes.length > 1 && c - a < 122 && d - b < 102))
      layout(M.c.layout, { quiet: true });
    else settle();
    requestAnimationFrame(fit);
  };
  on('open', opened);
  document.fonts?.ready.then(() => {
    widths.clear();
    paint();
  });
  if (live) opened();
  const view = {
    el,
    fit,
    layout,
    paint,
    wake,
    /** The graph is looked at again: what came meanwhile, also from another tab, has its place or gets one. */
    seen() {
      if (!settling) settle();
      wake();
    },
    /** Nobody waits for the items to get to their places: they are there now. */
    arrive: () => arrive?.(),
    zoom,
    hidden,
    shown,
    visible,
    /** Kinds or items were hidden or shown again. */
    refresh() {
      kindsOff();
      prepare();
      if (!settling) settle();
      paint();
    },
    mode: () => mode,
    several(on) {
      if (on != null) several = on;
      return several;
    },
    /** Marks the items that contain the words and gives them. */
    find(w) {
      const q = w.toLowerCase(),
        l = q
          ? order.filter(n => (n.label + ' ' + Object.values(n.facts).join(' ') + ' ' + (n.note || '')).toLowerCase().includes(q))
          : [];
      hits = q ? new Set(l.map(n => n.id)) : null;
      paint();
      return l;
    },
    /** Goes closer to one item: as near as it takes to read its neighbours, and nearer with each further call. */
    near(id) {
      const n = node(id);
      if (!n) return;
      v = { x: -n.x, y: -n.y, k: Math.min(4, Math.max(1.2, v.k * 1.6)) };
      own = true;
      paint();
    },
    show(id) {
      const n = node(id);
      if (!n) return;
      v = { x: -n.x, y: -n.y, k: Math.max(v.k, 0.9) };
      cur = id;
      own = true;
      paint();
    },
    picture,
    deg: id => deg.get(id) || 0,
    sure: sureOf,
  };
  if (live) shownOne = view;
  return view;
  /** The whole graph as a picture, with a ground and a legend, whatever part is on screen. most: its longer side in pixels (browsers
      refuse much larger ones than this), big: its words are this much larger, for a picture that is shown smaller than it is. */
  async function picture(most = 7000, big = 1, names = Infinity) {
    prepare();
    const l = visible();
    if (!l.length) throw new Error('There is nothing on the graph to save.');
    // a few chosen ones may lie far from each other, and others were never arranged
    if (live) arrive?.();
    else if (opts.only && !M.c.hand) organic();
    else {
      if (M.c.layout !== 'list') mode = M.c.layout;
      settle();
    }
    let k = 1, // how many pixels one step of the graph gets
      u = 1, // how much larger all writing is, so that it can be read in a picture that is made smaller
      rest = [],
      area;
    const COL = 290,
      FOOT = 46,
      cols = () => Math.max(1, Math.floor((area.w / u - 36) / COL)),
      listed = () => Math.min(rest.length, names),
      // the room for the title, the legend and the list of numbers
      below = () => (FOOT + (rest.length ? 30 + Math.ceil(listed() / cols() + (rest.length > names)) * 17 : 0)) * u,
      paintOn = c => {
        rest = [];
        const { x0, y0, x1, y1, w, t } = area,
          v = { x: -(x0 + x1) / 2, y: -(y0 + y1) / 2, k };
        draw(c.getContext('2d'), { W: w * k, H: t * k, D: 1, v, u, names }, rest);
      };
    // a smaller picture has larger words for its size, which need more room, and a longer list
    for (let i = 0, max = 2; i < 12; i++) {
      const [x0, y0, x1, y1] = edges(l, u);
      area = { x0, y0, x1, y1, w: Math.max(620, x1 - x0), t: y1 - y0 };
      k = Math.min(max, most / Math.max(area.w, area.t));
      u = Math.max(1, big / k);
      paintOn(h('canvas', { width: 1, height: 1 }));
      const [w, t] = [area.w * k, (area.t + below()) * k];
      if (i > 2 && w * t < 16e6 && t < 8000) break;
      if (i > 2) max = k * 0.85; // iPhones refuse a picture with more than 16 million points
    }
    const pen = h('canvas', { width: Math.ceil(area.w * k), height: Math.ceil(area.t * k) });
    paintOn(pen);
    const c = h('canvas', { width: pen.width, height: Math.ceil((area.t + below()) * k) }),
      q = c.getContext('2d');
    q.drawImage(pen, 0, 0);
    q.setTransform(k * u, 0, 0, k * u, 0, area.t * k);
    q.fillStyle = INK;
    q.textAlign = 'left';
    q.textBaseline = 'middle';
    q.font = '600 13px ' + FONT;
    const left = M.c.nodes.length - l.length,
      wide = area.w / u;
    q.fillText(
      `${M.c.name || M.c.id}. ${plural(l.length, 'item')}, ${plural(lines.length, 'link')}${left ? (opts.only ? ` of ${M.c.nodes.length} items` : `, ${left} hidden`) : ''}`.slice(
        0,
        90,
      ),
      18,
      14,
      wide - 36,
    );
    q.font = '12px ' + FONT;
    let x = 18;
    for (const [s, name] of LEGEND) {
      q.strokeStyle = LINE;
      q.lineWidth = 1.8;
      q.setLineDash(DASH[s]);
      q.beginPath();
      q.moveTo(x, 33);
      q.lineTo(x + 34, 33);
      q.stroke();
      q.setLineDash([]);
      q.fillText(name, x + 41, 33);
      x += 60 + q.measureText(name).width;
    }
    const rows = Math.ceil(listed() / cols()),
      y = i => FOOT + 16 + i * 17;
    rest.slice(0, names).forEach((n, i) => {
      const at = 18 + Math.floor(i / rows) * COL;
      q.fillText(i + 1, at, y(i % rows));
      q.fillText(title(n, 38), at + 30, y(i % rows));
    });
    if (rest.length > names)
      q.fillText(`There was no room for the names of ${plural(rest.length - names, 'more item')}.`, 18, y(rows), wide - 36);
    // the ground goes in behind everything
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.globalCompositeOperation = 'destination-over';
    q.fillStyle = GROUND;
    q.fillRect(0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/png'));
    if (!b) throw new Error('This graph is too large for one picture. Hide part of it and try again.');
    return b;
  }
}
/**
 * The graph as a picture for the report, also when the Graph has not been opened yet. only: a Set of the items to show. The items of the
 * case stay where they are. everyKind: with the kinds that are switched off.
 */
export const graphPicture = ({ only, everyKind, most = 1640, big = 2, names = 40 } = {}) => {
  shownOne?.arrive(); // what came while nobody was looking at the graph is still on its way
  return graphView({ still: true, only, everyKind }).picture(most, big, names);
};
