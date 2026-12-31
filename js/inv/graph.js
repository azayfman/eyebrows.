import { h, set, plural } from '../core/dom.js';
import { KINDS, M, bus, node, linked, pick, changed, moved, step, remove, sureOf, labels, back, forth } from './model.js';
import { forceSimulation, forceManyBody, forceLink, forceCollide, forceX, forceY } from '../../vendor/d3-force.js';
const PATHS = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, new Path2D(v[2])]));
const FONT = 'Plex, sans-serif',
  INK = '#eceae6',
  GROUND = '#0f1011',
  HOT = '#f1f5f8',
  LINE = '#858d94',
  HOTFILL = '#a9cbe2';
/** How the three kinds of link are drawn, on the graph, in the legend and in pictures. */
export const DASH = { 3: [], 2: [9, 5], 1: [1.5, 5] };
export const LEGEND = [
  [3, 'Certain'],
  [2, 'Likely'],
  [1, 'Name match only'],
];
const title = n => {
  const t = n.kind === 'url' ? n.facts.Title || n.label.replace(/^https?:\/\/(www\.)?/, '') : n.label;
  return t.length > 30 ? t.slice(0, 28) + '…' : t;
};
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
/**
 * The link graph: one canvas. opts.menu(node, x, y) opens the menu, opts.open(node) is a double click, opts.saw(text) hears
 * what a screen reader is told.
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
    hidden = new Set(); // kinds switched off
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
    lines = [];
  const shown = n => !n.hide && !hidden.has(n.kind),
    R = n => 17 + Math.min(13, Math.sqrt(deg.get(n.id) || 0) * 2.6),
    visible = () => M.c.nodes.filter(shown);

  /* ---- what is drawn, worked out once after every change ---- */
  function prepare() {
    deg = new Map();
    for (const e of M.c.edges) {
      deg.set(e.a, (deg.get(e.a) || 0) + 1);
      deg.set(e.b, (deg.get(e.b) || 0) + 1);
    }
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
  /** Draws the graph into any canvas. s: { W, H, D, v }. plain: no selection, for pictures. */
  function draw(c, { W, H, D, v }, plain) {
    const sel = plain ? new Set() : M.sel,
      near = sel.size && sel.size < order.length ? new Set([...sel].flatMap(i => [...linked(i), i])) : null,
      // the part of the graph that is on screen, with room for names and curves
      x0 = -W / 2 / v.k - v.x - 80,
      x1 = W / 2 / v.k - v.x + 80,
      y0 = -H / 2 / v.k - v.y - 60,
      y1 = H / 2 / v.k - v.y + 60,
      inside = n => n.x > x0 && n.x < x1 && n.y > y0 && n.y < y1,
      far = v.k < 0.33 || (rough && !plain); // items are dots here: no icons, arrows or curves
    c.setTransform(D, 0, 0, D, 0, 0);
    c.clearRect(0, 0, W, H);
    c.translate(W / 2, H / 2);
    c.scale(v.k, v.k);
    c.translate(v.x, v.y);
    c.lineCap = 'round';
    /* links, those of the same look in one stroke */
    const looks = new Map(),
      named = [],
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
      c.globalAlpha = { o: 1, n: 0.16, g: 0.25, x: far ? 0.4 : 0.6 }[k[0]];
      c.strokeStyle = c.fillStyle = on ? HOT : LINE;
      c.lineWidth = on ? 1.9 : k[1] === '1' ? 1.6 : 1.2;
      c.setLineDash(far ? [] : DASH[k[1]]);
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
        if (v.k > 0.75 && d > 66 && ((on && busy < 15) || (lines.length < 45 && d > 120)))
          named.push([x.e, (a.x + 2 * mx + b.x) / 4, (a.y + 2 * my + b.y) / 4, on]);
      }
      c.stroke();
      c.setLineDash([]);
      c.beginPath();
      for (let i = 0; i < heads.length; i += 3) {
        const [x, y, t] = [heads[i], heads[i + 1], heads[i + 2]];
        c.moveTo(x, y);
        c.lineTo(x - Math.cos(t - 0.4) * 8, y - Math.sin(t - 0.4) * 8);
        c.lineTo(x - Math.cos(t + 0.4) * 8, y - Math.sin(t + 0.4) * 8);
      }
      c.fill();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [e, x, y, on] of named) {
      const font = '10.5px ' + FONT,
        t = e.gone ? e.label + ' (no longer listed)' : e.label,
        w = widthOf(c, t, font);
      c.globalAlpha = near && !on ? 0.16 : 1;
      c.font = font;
      c.fillStyle = '#0f1011e6';
      c.fillRect(x - w / 2 - 3, y - 7, w + 6, 14);
      c.fillStyle = on ? '#ffffff' : '#b9bdc1';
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
          c.moveTo(n.x + R(n), n.y);
          c.arc(n.x, n.y, R(n), 0, 7);
        }
        c.fill();
      }
    } else
      for (const n of here) {
        const r = R(n),
          col = n.color || KINDS[n.kind][1],
          s = (r * 1.08) / 24;
        c.globalAlpha = faint(n) ? 0.22 : 1;
        c.beginPath();
        c.arc(n.x, n.y, r, 0, 7);
        c.fillStyle = '#1d1f21';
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
    /* names, the most linked first; a grid of taken squares keeps this quick on large graphs */
    const CELL = 48,
      taken = new Map(),
      cells = b => {
        const l = [];
        for (let i = Math.floor(b[0] / CELL); i <= Math.floor(b[2] / CELL); i++)
          for (let j = Math.floor(b[1] / CELL); j <= Math.floor(b[3] / CELL); j++) l.push(i * 100003 + j);
        return l;
      },
      free = b => !cells(b).some(k => taken.get(k)?.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])),
      take = b => cells(b).forEach(k => (taken.get(k) || taken.set(k, []).get(k)).push(b));
    const named2 = here.filter(n => sel.has(n.id) || n === hover || (!rough && (v.k > 0.42 || (deg.get(n.id) || 0) > 6)));
    if (named2.length)
      for (const n of here) {
        const r = R(n) - 3;
        take([n.x - r, n.y - r, n.x + r, n.y + r]);
      }
    c.textBaseline = 'alphabetic';
    const z = v.k < 0.42 ? 0.42 / v.k : 1; // names of a few items stay readable from afar
    for (const n of named2.sort((a, b) => sel.has(b.id) - sel.has(a.id))) {
      const on = sel.has(n.id),
        font = `${on ? 600 : 500} ${12 * z}px ${FONT}`,
        t = title(n),
        w = widthOf(c, t, font),
        y = n.y + R(n),
        b = [n.x - w / 2, y + 3, n.x + w / 2, y + 18 * z];
      if (!on && hover !== n && !free(b)) continue;
      take(b);
      c.globalAlpha = faint(n) ? 0.22 : 1;
      c.font = font;
      c.lineWidth = 3.5 * z;
      c.strokeStyle = GROUND;
      c.strokeText(t, n.x, y + 14 * z);
      c.fillStyle = INK;
      c.fillText(t, n.x, y + 14 * z);
    }
    c.globalAlpha = 1;
    if (box && !plain) {
      c.setTransform(D, 0, 0, D, 0, 0);
      c.strokeStyle = HOTFILL;
      c.fillStyle = '#a9cbe222';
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
  document.addEventListener('visibilitychange', wake);
  let fitting = true; // no size yet
  new ResizeObserver(() => {
    const r = el.getBoundingClientRect();
    W = r.width;
    H = r.height;
    if (!W) return;
    D = Math.min(2, devicePixelRatio || 1);
    cv.width = W * D;
    cv.height = H * D;
    if (fitting) fit();
    wake();
  }).observe(el);
  const edges = l => {
    let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const n of l) {
      a = Math.min(a, n.x);
      b = Math.min(b, n.y);
      c = Math.max(c, n.x);
      d = Math.max(d, n.y);
    }
    return [a - 60, b - 45, c + 60, d + 55];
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
    turn = 0;
  const halt = () => {
    sim?.stop();
    paused = rough = false;
    turn++;
    // what the simulation leaves behind on the items
    for (const n of M.c.nodes) for (const k of ['vx', 'vy', 'fx', 'fy', 'index']) delete n[k];
  };
  /** Lets items find their places. only: ids that may move; everything else stays where it is. */
  function organic(only) {
    halt();
    prepare();
    const l = visible(),
      ids = new Set(l.map(n => n.id)),
      big = l.length > 800,
      huge = l.length > 2500,
      q = turn,
      refit = !only || !own;
    if (!l.length) return;
    rough = big;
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
    const over = () => {
      if (q !== turn) return;
      halt();
      if (refit && !own) fit();
      moved();
      paint();
    };
    if (still()) {
      sim.stop();
      sim.tick(huge ? 30 : big ? 60 : 160);
      return over();
    }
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
  function glide(pos) {
    halt();
    const s = M.c.nodes.filter(n => pos.has(n.id) && !n.pin).map(n => [n, n.x, n.y, ...pos.get(n.id)]),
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
      else moved();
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
    mode = m;
    M.c.layout = m;
    if (m === 'list') return moved();
    prepare();
    const l = visible(),
      pos = new Map();
    if (l.length && !quiet) step('the new arrangement', { move: true });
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
    if (m === 'tree') {
      let x0 = 0;
      for (const c of comps(l)) {
        const root = top(c)[0],
          left = new Set(c),
          lv = [[root]];
        left.delete(root);
        while (true) {
          const nx = [];
          for (const i of lv.at(-1)) for (const k of linked(i)) if (left.delete(k)) nx.push(k);
          if (!nx.length) break;
          lv.push(nx);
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
      reach = 4 + (coarse ? 8 : 0) / v.k;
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
  let d = null, // the press that is going on
    press,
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
      const n = at(x, y);
      if (n !== hover) {
        hover = n;
        cv.style.cursor = n ? 'pointer' : '';
        cv.title = n ? `${n.label} (${KINDS[n.kind][0]})` : '';
        paint();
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
      } else if (!d.add) pick([]);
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
      ? `${title(n)}, ${KINDS[n.kind][0]}, ${plural(linked(n.id).size, 'linked item')}${M.sel.has(n.id) ? ', selected' : ''}`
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
        h('p', 'Add a name, a company, a website or an address,'),
        h('p', 'or start one of the step-by-step lookups.'),
      ),
    );
  };
  let placed = new Set(M.c.nodes.map(n => n.id));
  bus.addEventListener('graph', () => {
    prepare();
    hello();
    const fresh = M.c.nodes.filter(n => !placed.has(n.id)),
      old = M.c.nodes.length - fresh.length;
    placed = new Set(M.c.nodes.map(n => n.id));
    // the first few items are arranged as a whole; later ones find a place between those that are there
    if (fresh.length && mode !== 'list') {
      if (mode === 'organic' && !M.c.hand && old < 4) organic();
      else organic(new Set(fresh.map(n => n.id)));
    }
    paint();
  });
  bus.addEventListener('sel', () => {
    if (M.sel.size === 1) cur = [...M.sel][0];
    paint();
  });
  const opened = () => {
    halt();
    placed = new Set(M.c.nodes.map(n => n.id));
    mode = M.c.layout;
    cur = null;
    hits = null;
    prepare();
    hello();
    fitting = true;
    // a file from elsewhere may have no positions at all
    const [a, b, c, d] = edges(M.c.nodes);
    if (M.c.nodes.length > 1 && c - a < 122 && d - b < 102) organic();
    requestAnimationFrame(fit);
  };
  bus.addEventListener('open', opened);
  document.fonts?.ready.then(() => {
    widths.clear();
    paint();
  });
  opened();
  return {
    el,
    fit,
    layout,
    paint,
    wake,
    zoom,
    hidden,
    shown,
    visible,
    /** Kinds or items were hidden or shown again. */
    refresh() {
      prepare();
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
    show(id) {
      const n = node(id);
      if (!n) return;
      v = { x: -n.x, y: -n.y, k: Math.max(v.k, 0.9) };
      cur = id;
      own = true;
      paint();
    },
    /** The whole graph as a picture, with a ground and a legend, whatever part is on screen. */
    async picture() {
      prepare();
      const l = visible();
      if (!l.length) throw new Error('There is nothing on the graph to save.');
      const [x0, y0, x1, y1] = edges(l),
        w = Math.max(620, x1 - x0),
        t = y1 - y0,
        k = Math.min(2, 7000 / Math.max(w, t)), // browsers refuse much larger pictures
        foot = 46,
        c = h('canvas', { width: Math.ceil(w * k), height: Math.ceil((t + foot) * k) }),
        q = c.getContext('2d');
      draw(q, { W: w * k, H: t * k, D: 1, v: { x: -(x0 + x1) / 2, y: -(y0 + y1) / 2, k } }, true);
      q.setTransform(k, 0, 0, k, 0, 0);
      q.fillStyle = INK;
      q.textAlign = 'left';
      q.textBaseline = 'middle';
      q.font = '600 13px ' + FONT;
      const left = M.c.nodes.length - l.length;
      q.fillText(
        `${M.c.name || M.c.id}. ${plural(l.length, 'item')}, ${plural(lines.length, 'link')}${left ? `, ${left} hidden` : ''}`.slice(
          0,
          90,
        ),
        18,
        t + 14,
      );
      q.font = '12px ' + FONT;
      let x = 18;
      for (const [s, name] of LEGEND) {
        q.strokeStyle = LINE;
        q.lineWidth = 1.8;
        q.setLineDash(DASH[s]);
        q.beginPath();
        q.moveTo(x, t + 33);
        q.lineTo(x + 34, t + 33);
        q.stroke();
        q.setLineDash([]);
        q.fillText(name, x + 41, t + 33);
        x += 60 + q.measureText(name).width;
      }
      // the ground goes in behind everything
      q.setTransform(1, 0, 0, 1, 0, 0);
      q.globalCompositeOperation = 'destination-over';
      q.fillStyle = GROUND;
      q.fillRect(0, 0, c.width, c.height);
      const b = await new Promise(ok => c.toBlob(ok, 'image/png'));
      if (!b) throw new Error('This graph is too large for one picture. Hide part of it and try again.');
      return b;
    },
    deg: id => deg.get(id) || 0,
    sure: sureOf,
  };
}
