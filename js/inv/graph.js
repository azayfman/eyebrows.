import { h, set, menu, copy } from '../core/dom.js';
import { M, KINDS, bus, node, linked, pick, changed, step, remove } from './model.js';
import { forceSimulation, forceManyBody, forceLink, forceCollide, forceX, forceY } from '../../vendor/d3-force.js';
const PATHS = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, new Path2D(v[2])]));
/** The link graph: one canvas. opts.menu(node, x, y) opens the right-click menu. */
export function graphView(opts) {
  const cv = h('canvas', { tabindex: 0, 'aria-label': 'Link graph. The List view shows the same items as a table.' }),
    g = cv.getContext('2d'),
    empty = h('div', { class: 'empty' }),
    el = h('div', { class: 'gcan' }, cv, empty);
  let W = 0,
    H = 0,
    D = 1,
    v = { x: 0, y: 0, k: 1 },
    dirty = true,
    sim = null,
    hidden = new Set(),
    hover = null,
    box = null,
    words = '';
  const shown = n => !n.hide && !hidden.has(n.kind),
    R = n => 17 + Math.min(13, Math.sqrt(deg.get(n.id) || 0) * 2.6);
  let deg = new Map();
  const count = () => {
    deg = new Map();
    for (const e of M.c.edges) {
      deg.set(e.a, (deg.get(e.a) || 0) + 1);
      deg.set(e.b, (deg.get(e.b) || 0) + 1);
    }
  };
  const at = (px, py) => {
    const [x, y] = [(px - W / 2) / v.k - v.x, (py - H / 2) / v.k - v.y];
    for (let i = M.c.nodes.length - 1; i >= 0; i--) {
      const n = M.c.nodes[i];
      if (shown(n) && Math.hypot(n.x - x, n.y - y) < R(n) + 4) return n;
    }
    return null;
  };
  function draw() {
    g.setTransform(D, 0, 0, D, 0, 0);
    g.clearRect(0, 0, W, H);
    g.translate(W / 2, H / 2);
    g.scale(v.k, v.k);
    g.translate(v.x, v.y);
    const by = new Map(M.c.nodes.map(n => [n.id, n])),
      sel = M.sel,
      near = sel.size ? new Set([...sel].flatMap(i => [...linked(i), i])) : null,
      hit = words && (n => (n.label + ' ' + Object.values(n.facts).join(' ')).toLowerCase().includes(words));
    const seen = new Map(),
      busyE = [...sel].reduce((s, i) => s + (deg.get(i) || 0), 0);
    for (const e of M.c.edges) {
      const a = by.get(e.a),
        b = by.get(e.b);
      if (!a || !b || !shown(a) || !shown(b)) continue;
      const key = [e.a, e.b].sort().join(),
        i = seen.get(key) || 0;
      seen.set(key, i + 1);
      const on = sel.has(a.id) || sel.has(b.id),
        dx = b.x - a.x,
        dy = b.y - a.y,
        d = Math.hypot(dx, dy) || 1,
        ux = dx / d,
        uy = dy / d,
        bend = i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 26 : 0,
        mx = (a.x + b.x) / 2 - uy * bend,
        my = (a.y + b.y) / 2 + ux * bend;
      g.globalAlpha = near && !on ? 0.16 : on ? 1 : 0.55;
      g.strokeStyle = on ? '#ffb08c' : '#6e7ea8';
      g.lineWidth = on ? 1.8 : 1.15;
      g.setLineDash(e.maybe ? [6, 5] : []);
      g.beginPath();
      g.moveTo(a.x + ux * R(a), a.y + uy * R(a));
      const ex = b.x - ux * (R(b) + 3),
        ey = b.y - uy * (R(b) + 3);
      g.quadraticCurveTo(mx, my, ex, ey);
      g.stroke();
      g.setLineDash([]);
      const an = Math.atan2(ey - my, ex - mx);
      g.fillStyle = g.strokeStyle;
      g.beginPath();
      g.moveTo(ex, ey);
      g.lineTo(ex - Math.cos(an - 0.4) * 8, ey - Math.sin(an - 0.4) * 8);
      g.lineTo(ex - Math.cos(an + 0.4) * 8, ey - Math.sin(an + 0.4) * 8);
      g.fill();
      if (v.k > 0.75 && ((on && busyE < 15) || (M.c.edges.length < 45 && d > 120)) && d > 66) {
        const tx = (a.x + 2 * mx + b.x) / 4,
          ty = (a.y + 2 * my + b.y) / 4;
        g.font = '10.5px Plex, sans-serif';
        const w = g.measureText(e.label).width;
        g.fillStyle = '#0d1220e6';
        g.fillRect(tx - w / 2 - 3, ty - 7, w + 6, 14);
        g.fillStyle = on ? '#ffd2bd' : '#a3abbf';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(e.label, tx, ty);
      }
    }
    const used = M.c.nodes.filter(shown).map(n => {
      const r = R(n) - 3;
      return [n.x - r, n.y - r, n.x + r, n.y + r];
    });
    g.textBaseline = 'alphabetic';
    g.textAlign = 'center';
    for (const n of [...M.c.nodes]
      .filter(shown)
      .sort((a, b) => sel.has(b.id) - sel.has(a.id) || (deg.get(b.id) || 0) - (deg.get(a.id) || 0))) {
      const r = R(n),
        K = KINDS[n.kind],
        c = n.color || K[1],
        on = sel.has(n.id);
      g.globalAlpha = (near && !near.has(n.id)) || (hit && !hit(n)) ? 0.22 : 1;
      g.beginPath();
      g.arc(n.x, n.y, r, 0, 7);
      g.fillStyle = '#121a2c';
      g.fill();
      g.lineWidth = on ? 3.4 : 2;
      g.strokeStyle = c;
      g.stroke();
      if (on) {
        g.beginPath();
        g.arc(n.x, n.y, r + 5, 0, 7);
        g.strokeStyle = '#e9e4d8';
        g.lineWidth = 1.5;
        g.stroke();
      }
      g.save();
      const s = (r * 1.08) / 24;
      g.translate(n.x - 12 * s, n.y - 12 * s);
      g.scale(s, s);
      g.fillStyle = c;
      g.fill(PATHS[n.kind], 'evenodd');
      g.restore();
      if (n.pin) {
        g.beginPath();
        g.arc(n.x + r * 0.72, n.y - r * 0.72, 4.5, 0, 7);
        g.fillStyle = '#ff8552';
        g.fill();
      }
      if (v.k > 0.42 || on || (deg.get(n.id) || 0) > 6) {
        g.font = `${on ? 600 : 500} 12px Plex, sans-serif`;
        let t = n.label;
        if (n.kind === 'url') t = n.facts.Title || t.replace(/^https?:\/\/(www\.)?/, '');
        if (t.length > 30) t = t.slice(0, 28) + '…';
        const w = g.measureText(t).width,
          b = [n.x - w / 2, n.y + r + 3, n.x + w / 2, n.y + r + 18];
        if (on || hover === n || !used.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) {
          used.push(b);
          g.lineWidth = 3.5;
          g.strokeStyle = '#0d1220';
          g.strokeText(t, n.x, n.y + r + 14);
          g.fillStyle = '#e9e4d8';
          g.fillText(t, n.x, n.y + r + 14);
        }
      }
    }
    g.globalAlpha = 1;
    if (box) {
      g.setTransform(D, 0, 0, D, 0, 0);
      g.strokeStyle = '#ff8552';
      g.fillStyle = '#ff855222';
      g.lineWidth = 1;
      g.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
      g.strokeRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
    }
  }
  const loop = () => {
    if (el.isConnected && dirty) {
      dirty = false;
      draw();
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const paint = () => {
    dirty = true;
  };
  new ResizeObserver(() => {
    const r = el.getBoundingClientRect(),
      first = !W;
    W = r.width;
    H = r.height;
    D = Math.min(2, devicePixelRatio || 1);
    cv.width = W * D;
    cv.height = H * D;
    paint();
    if (first && W) fit();
  }).observe(el);
  function fit() {
    const l = M.c.nodes.filter(shown);
    if (!l.length || !W) {
      v = { x: 0, y: 0, k: 1 };
      return paint();
    }
    const x0 = Math.min(...l.map(n => n.x)) - 60,
      x1 = Math.max(...l.map(n => n.x)) + 60,
      y0 = Math.min(...l.map(n => n.y)) - 45,
      y1 = Math.max(...l.map(n => n.y)) + 55;
    v.k = Math.max(0.12, Math.min(1.5, W / (x1 - x0), H / (y1 - y0)));
    v.x = -(x0 + x1) / 2;
    v.y = -(y0 + y1) / 2;
    paint();
  }
  /* layouts */
  let mode = 'organic',
    settle = 0;
  function organic(heat = 0.9, refit = true) {
    sim?.stop();
    const l = M.c.nodes.filter(shown),
      ids = new Set(l.map(n => n.id));
    l.forEach(n => {
      n.fx = n.pin ? n.x : null;
      n.fy = n.pin ? n.y : null;
    });
    count();
    const E = M.c.edges.filter(e => ids.has(e.a) && ids.has(e.b)).map(e => ({ source: e.a, target: e.b }));
    const q = ++settle;
    sim = forceSimulation(l)
      .alpha(heat)
      .alphaDecay(0.045)
      .force('q', forceManyBody().strength(-520).distanceMax(900))
      .force(
        'l',
        forceLink(E)
          .id(n => n.id)
          .distance(e => 85 + 6 * Math.sqrt((deg.get(e.source.id) || 1) + (deg.get(e.target.id) || 1)))
          .strength(0.32),
      )
      .force(
        'c',
        forceCollide(n => R(n) + 17),
      )
      .force('x', forceX(0).strength(0.045))
      .force('y', forceY(0).strength(0.06))
      .on('tick', () => {
        if (refit) fit();
        paint();
      })
      .on('end', () => {
        if (q === settle) tidy();
      });
  }
  const tidy = () => {
    for (const n of M.c.nodes) {
      delete n.vx;
      delete n.vy;
      delete n.fx;
      delete n.fy;
      delete n.index;
    }
  };
  function move(pos) {
    sim?.stop();
    settle++;
    tidy();
    const s = M.c.nodes.filter(n => pos.has(n.id) && !n.pin).map(n => [n, n.x, n.y, ...pos.get(n.id)]),
      t0 = performance.now(),
      slow = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 420;
    const f = t => {
      const p = Math.min(1, (t - t0) / slow),
        e = 1 - (1 - p) ** 3;
      for (const [n, a, b, c, d] of s) {
        n.x = a + (c - a) * e;
        n.y = b + (d - b) * e;
      }
      fit();
      if (p < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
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
  function layout(m) {
    mode = m;
    if (m === 'list') return;
    count();
    const l = M.c.nodes.filter(shown),
      pos = new Map();
    if (m === 'organic') return organic();
    const top = c => c.slice().sort((a, b) => M.sel.has(b) - M.sel.has(a) || (deg.get(b) || 0) - (deg.get(a) || 0));
    if (m === 'circle')
      top(l.map(n => n.id)).forEach((id, i, a) => {
        const r = Math.max(120, a.length * 9.5),
          t = (i / a.length) * 6.2832 - 1.57;
        pos.set(id, [Math.cos(t) * r, Math.sin(t) * r]);
      });
    if (m === 'kind') {
      const ks = [...new Set(l.map(n => n.kind))];
      let x = 0;
      for (const k of ks) {
        const a = l.filter(n => n.kind === k),
          cols = Math.ceil(a.length / 9);
        a.forEach((n, i) => pos.set(n.id, [x + Math.floor(i / 9) * 165, (i % 9) * 74]));
        x += cols * 165 + 40;
      }
    }
    if (m === 'tree') {
      let x0 = 0;
      for (const c of comps(l)) {
        const root = top(c)[0],
          lv = [[root]],
          s = new Set([root]);
        while (true) {
          const nx = [];
          for (const i of lv.at(-1))
            for (const k of linked(i))
              if (c.includes(k) && !s.has(k)) {
                s.add(k);
                nx.push(k);
              }
          if (!nx.length) break;
          lv.push(nx);
        }
        let y = 0,
          wmax = 0;
        for (const row of lv) {
          const per = 8;
          for (let i = 0; i < row.length; i += per) {
            const r = row.slice(i, i + per);
            r.forEach((id, j) => pos.set(id, [x0 + (j - (r.length - 1) / 2) * 135, y]));
            wmax = Math.max(wmax, r.length * 135);
            y += 84;
          }
          y += 46;
        }
        for (const row of lv) for (const id of row) pos.get(id)[0] += wmax / 2;
        x0 += wmax + 60;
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
      const G = new Map();
      for (const [i, k] of lab) (G.get(k) || G.set(k, []).get(k)).push(i);
      let x = 0,
        y = 0,
        rowh = 0;
      for (const c of [...G.values()].sort((a, b) => b.length - a.length)) {
        const o = top(c),
          r = 62 + Math.sqrt(c.length) * 42;
        if (x > 1500) {
          x = 0;
          y += rowh;
          rowh = 0;
        }
        o.forEach((id, i) => {
          const t = i * 2.39996,
            q = Math.sqrt(i) * 58;
          pos.set(id, [x + r + Math.cos(t) * q, y + r + Math.sin(t) * q]);
        });
        x += r * 2 + 50;
        rowh = Math.max(rowh, r * 2 + 50);
      }
    }
    move(pos);
  }
  let at2;
  const again = () => {
    clearTimeout(at2);
    at2 = setTimeout(() => layout(mode), 700);
  };
  /* pointer */
  let d = null;
  const P = new Map(),
    xy = e => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
  let press;
  cv.onpointerdown = e => {
    if (e.button === 2) return;
    cv.setPointerCapture(e.pointerId);
    cv.focus({ preventScroll: true });
    P.set(e.pointerId, xy(e));
    const [x, y] = xy(e),
      n = at(x, y);
    d = { x, y, n, moved: 0, box: e.shiftKey && !n, add: e.shiftKey || e.ctrlKey || e.metaKey };
    if (n)
      d.start = [...(M.sel.has(n.id) ? M.sel : new Set([n.id]))]
        .map(node)
        .filter(Boolean)
        .map(q => [q, q.x, q.y]);
    clearTimeout(press);
    if (e.pointerType === 'touch')
      press = setTimeout(() => {
        if (d && d.moved < 8) {
          const q = d.n;
          d = null;
          opts.menu(q, e.clientX, e.clientY);
        }
      }, 550);
  };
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
      const o = [...P.values()],
        was = Math.hypot(o[0][0] - o[1][0], o[0][1] - o[1][1]);
      P.set(e.pointerId, [x, y]);
      const q = [...P.values()];
      zoom(Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) / was, (q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2);
      d.moved = 99;
      return;
    }
    const l = P.get(e.pointerId) || [x, y];
    P.set(e.pointerId, [x, y]);
    d.moved += Math.abs(x - l[0]) + Math.abs(y - l[1]);
    if (d.moved < 4) return;
    if (d.box) box = [d.x, d.y, x, y];
    else if (d.n) {
      if (!d.saved) {
        step();
        sim?.stop();
        settle++;
        tidy();
        d.saved = true;
      }
      for (const [q, a, b] of d.start) {
        q.x = a + (x - d.x) / v.k;
        q.y = b + (y - d.y) / v.k;
      }
    } else {
      v.x += (x - l[0]) / v.k;
      v.y += (y - l[1]) / v.k;
      sim?.stop();
    }
    paint();
  };
  cv.onpointerup = cv.onpointercancel = e => {
    clearTimeout(press);
    P.delete(e.pointerId);
    if (!d) return;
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
        ...M.c.nodes
          .filter(n => {
            const [x, y] = S(n);
            return shown(n) && x > a && x < c && y > b && y < f;
          })
          .map(n => n.id),
      ]);
      box = null;
    } else if (d.moved < 4) {
      if (d.n) {
        if (d.add) {
          const s = new Set(M.sel);
          s.has(d.n.id) ? s.delete(d.n.id) : s.add(d.n.id);
          pick(s);
        } else pick([d.n.id]);
      } else if (!d.add) pick([]);
    } else if (d.saved) changed();
    d = null;
    paint();
  };
  cv.oncontextmenu = e => {
    e.preventDefault();
    const [x, y] = xy(e),
      n = at(x, y);
    if (n && !M.sel.has(n.id)) pick([n.id]);
    opts.menu(n, e.clientX, e.clientY);
  };
  cv.ondblclick = e => {
    const n = at(...xy(e));
    if (n) opts.open(n);
  };
  function zoom(f, x = W / 2, y = H / 2) {
    const k = Math.max(0.08, Math.min(4, v.k * f));
    v.x += (x - W / 2) * (1 / k - 1 / v.k);
    v.y += (y - H / 2) * (1 / k - 1 / v.k);
    v.k = k;
    sim?.stop();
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
  cv.onkeydown = e => {
    const c = e.ctrlKey || e.metaKey;
    if ((e.key === 'Delete' || e.key === 'Backspace') && M.sel.size) remove([...M.sel]);
    else if (c && e.key === 'a') pick(M.c.nodes.filter(shown).map(n => n.id));
    else if (e.key === 'Escape') pick([]);
    else if (e.key === '+' || e.key === '=') zoom(1.25);
    else if (e.key === '-') zoom(0.8);
    else if (e.key.startsWith('Arrow')) {
      v.x += (e.key === 'ArrowLeft') * 60 - (e.key === 'ArrowRight') * 60;
      v.y += (e.key === 'ArrowUp') * 60 - (e.key === 'ArrowDown') * 60;
      paint();
    } else return;
    e.preventDefault();
  };
  const hello = () => {
    empty.hidden = M.c.nodes.length > 0;
    set(
      empty,
      h(
        'div',
        h('p', { style: { font: '600 20px var(--head)', color: 'var(--text)' } }, 'Nothing here yet'),
        h('p', 'Add a name, a company, a website or an address,'),
        h('p', 'or start one of the step-by-step lookups.'),
      ),
    );
  };
  let n0 = M.c.nodes.length;
  bus.addEventListener('graph', () => {
    count();
    hello();
    const n = M.c.nodes.length;
    if (n > n0 && mode === 'organic') organic(n0 ? 0.45 : 0.9);
    else if (n > n0 && mode !== 'list') again();
    n0 = n;
    paint();
  });
  bus.addEventListener('sel', paint);
  bus.addEventListener('open', () => {
    n0 = M.c.nodes.length;
    count();
    hello();
    requestAnimationFrame(fit);
  });
  document.fonts?.ready.then(paint);
  count();
  hello();
  return {
    el,
    fit,
    layout,
    paint,
    zoom,
    hidden,
    mode: () => mode,
    find(w) {
      words = w.toLowerCase();
      paint();
      return w
        ? M.c.nodes.filter(n => shown(n) && (n.label + ' ' + Object.values(n.facts).join(' ')).toLowerCase().includes(words))
        : [];
    },
    show(id) {
      const n = node(id);
      if (n) {
        v.x = -n.x;
        v.y = -n.y;
        v.k = Math.max(v.k, 0.9);
        sim?.stop();
        paint();
      }
    },
    png() {
      return cv.toDataURL('image/png');
    },
    deg: id => deg.get(id) || 0,
  };
}
