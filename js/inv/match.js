// Lays one picture over another, also when it was cut, made smaller, turned, mirrored or framed, and finds where the two differ.
// Pure sums on brightness values, so it runs anywhere: a picture is { w, k, g }, with one byte of brightness per dot.
const N = 480, // the longest side used for finding points
  PATCH = 15, // dots around a point that describe it
  BITS = 256;

/* ---- small tools ---- */
/** The same picture at f times its size (f up to 1), each dot the mean of what it covers. */
export function smaller({ w, k, g }, f) {
  if (f >= 0.999) return { w, k, g };
  const W = Math.max(1, Math.round(w * f)),
    K = Math.max(1, Math.round(k * f)),
    // first the rows, then the columns, with a share for dots that are cut through
    pass = (src, n, m, lines, at, put, out) => {
      const step = n / m;
      for (let i = 0; i < m; i++) {
        const a = i * step,
          b = Math.min(n, a + step),
          p = Math.floor(a),
          q = Math.min(n - 1, Math.ceil(b) - 1);
        for (let l = 0; l < lines; l++) {
          let s = 0;
          for (let x = p; x <= q; x++) s += src[at(x, l)] * (Math.min(b, x + 1) - Math.max(a, x));
          out[put(i, l)] = s / (b - a);
        }
      }
      return out;
    },
    t = pass(g, w, W, k, (x, l) => l * w + x, (x, l) => l * W + x, new Float32Array(W * k)); // prettier-ignore
  return {
    w: W,
    k: K,
    g: pass(
      t,
      k,
      K,
      W,
      (y, l) => y * W + l,
      (y, l) => y * W + l,
      new Float32Array(W * K),
    ),
  };
}
/** The mean of the (2r + 1) × (2r + 1) dots around each dot. */
function blur(g, w, k, r) {
  const t = new Float32Array(g.length),
    o = new Float32Array(g.length);
  for (let y = 0; y < k; y++) {
    let s = 0,
      n = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) ((s += g[y * w + x + r]), n++);
      if (x - r - 1 >= 0) ((s -= g[y * w + x - r - 1]), n--);
      if (x >= 0) t[y * w + x] = s / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0,
      n = 0;
    for (let y = -r; y < k; y++) {
      if (y + r < k) ((s += t[(y + r) * w + x]), n++);
      if (y - r - 1 >= 0) ((s -= t[(y - r - 1) * w + x]), n--);
      if (y >= 0) o[y * w + x] = s / n;
    }
  }
  return o;
}
const flip = ({ w, k, g }) => {
  const o = new Float32Array(g.length);
  for (let y = 0; y < k; y++) for (let x = 0; x < w; x++) o[y * w + x] = g[y * w + w - 1 - x];
  return { w, k, g: o };
};
const middle = l => (l.length ? Float32Array.from(l).sort()[l.length >> 1] : 0);
function chance(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/* ---- points that can be found again: corners, each described by 256 comparisons of brightness around it ---- */
const PAIRS = (() => {
  const r = chance(42),
    bell = () => Math.max(-PATCH, Math.min(PATCH, Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r()) * 6)),
    out = new Float32Array(BITS * 4);
  for (let i = 0; i < out.length; i++) out[i] = bell();
  return out;
})();
function points(pic, most = 1100) {
  // a very small picture is drawn larger first, or a point's surroundings would not fit into it
  let base = smaller(pic, Math.min(1, N / Math.max(pic.w, pic.k)));
  const up = Math.max(pic.w, pic.k) < 300 ? 2 : 1;
  if (up > 1) base = larger(base, up);
  const out = { x: [], y: [], a: [], s: [], d: [] },
    levels = [];
  for (let f = 1; levels.length < 9; f /= 1.25) {
    if (Math.min(base.w, base.k) * f < 44) break;
    levels.push(f);
  }
  const all = levels.reduce((s, f) => s + f, 0);
  for (const f of levels) {
    const p = f === 1 ? base : smaller(base, f),
      { w, k } = p,
      g = blur(blur(p.g, w, k, 1), w, k, 1),
      n = w * k,
      xx = new Float32Array(n),
      yy = new Float32Array(n),
      xy = new Float32Array(n);
    for (let y = 1; y < k - 1; y++)
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
        const dx = g[i + 1] - g[i - 1],
          dy = g[i + w] - g[i - w];
        xx[i] = dx * dx;
        yy[i] = dy * dy;
        xy[i] = dx * dy;
      }
    const [a, b, c] = [xx, yy, xy].map(q => blur(q, w, k, 2)),
      corner = new Float32Array(n);
    // how much the picture changes in its least changing direction
    for (let i = 0; i < n; i++) corner[i] = (a[i] + b[i] - Math.sqrt((a[i] - b[i]) ** 2 + 4 * c[i] * c[i])) / 2;
    const cells = 8,
      room = Math.ceil(((most * f) / all / cells / cells) * 1.6),
      lists = Array.from({ length: cells * cells }, () => []),
      E = PATCH + 3;
    for (let y = E; y < k - E; y++)
      for (let x = E, i = y * w + E; x < w - E; x++, i++) {
        const v = corner[i];
        if (
          v < 2 ||
          v < corner[i - 1] ||
          v <= corner[i + 1] ||
          v < corner[i - w] ||
          v <= corner[i + w] ||
          v < corner[i - w - 1] ||
          v <= corner[i + w + 1] ||
          v < corner[i - w + 1] ||
          v <= corner[i + w - 1]
        )
          // prettier-ignore
          continue;
        lists[Math.floor((y / k) * cells) * cells + Math.floor((x / w) * cells)].push([v, x, y]);
      }
    for (const l of lists)
      for (const [, x, y] of l.sort((p, q) => q[0] - p[0]).slice(0, room)) {
        // the direction from the point to the brighter side: turns with the picture
        let mx = 0,
          my = 0;
        for (let v = -9; v <= 9; v++)
          for (let u = -9; u <= 9; u++)
            if (u * u + v * v <= 81) {
              const q = g[(y + v) * w + x + u];
              mx += u * q;
              my += v * q;
            }
        const t = Math.atan2(my, mx),
          [co, si] = [Math.cos(t), Math.sin(t)],
          d = new Uint32Array(BITS / 32),
          see = (u, v) => {
            const X = Math.max(-E, Math.min(E, Math.round(u * co - v * si))),
              Y = Math.max(-E, Math.min(E, Math.round(u * si + v * co)));
            return g[(y + Y) * w + x + X];
          };
        for (let i = 0; i < BITS; i++)
          if (see(PAIRS[i * 4], PAIRS[i * 4 + 1]) < see(PAIRS[i * 4 + 2], PAIRS[i * 4 + 3])) d[i >> 5] |= 1 << (i & 31);
        // back to the dots of the picture that was given
        out.x.push(((x + 0.5) / w) * pic.w);
        out.y.push(((y + 0.5) / k) * pic.k);
        out.a.push(t);
        out.s.push(pic.w / w);
        out.d.push(d);
      }
  }
  return out;
}
function larger({ w, k, g }, f) {
  const W = w * f,
    K = k * f,
    o = new Float32Array(W * K);
  for (let y = 0; y < K; y++) for (let x = 0; x < W; x++) o[y * W + x] = read(g, w, k, (x + 0.5) / f - 0.5, (y + 0.5) / f - 0.5);
  return { w: W, k: K, g: o };
}
/** Brightness between dots. */
function read(g, w, k, x, y) {
  x = Math.max(0, Math.min(w - 1.001, x));
  y = Math.max(0, Math.min(k - 1.001, y));
  const a = Math.floor(x),
    b = Math.floor(y),
    u = x - a,
    v = y - b,
    i = b * w + a;
  return (g[i] * (1 - u) + (g[i + 1] ?? g[i]) * u) * (1 - v) + ((g[i + w] ?? g[i]) * (1 - u) + (g[i + w + 1] ?? g[i]) * u) * v;
}
const ones = v => {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};
/** Pairs of points that look alike and like nothing else: [[number in p, number in q]]. */
function pairs(p, q) {
  const out = [];
  for (let i = 0; i < p.d.length; i++) {
    const d = p.d[i];
    let best = 999,
      next = 999,
      at = -1;
    for (let j = 0; j < q.d.length; j++) {
      const e = q.d[j];
      let n = 0;
      for (let b = 0; b < e.length && n < next; b++) n += ones(d[b] ^ e[b]);
      if (n >= next) continue;
      if (n < best) {
        // the same corner found at the next size is no rival
        if (at < 0 || Math.hypot(q.x[j] - q.x[at], q.y[j] - q.y[at]) > 8 * q.s[j]) next = best;
        best = n;
        at = j;
      } else if (Math.hypot(q.x[j] - q.x[at], q.y[j] - q.y[at]) > 8 * q.s[j]) next = n;
    }
    if (best < 70 && best < next * 0.82) out.push([i, at]);
  }
  return out;
}

/* ---- how one picture lies on the other: x' = a x + b y + c, y' = d x + e y + f, as [a, b, c, d, e, f] ---- */
const put = (t, x, y) => [t[0] * x + t[1] * y + t[2], t[3] * x + t[4] * y + t[5]];
export const inverse = ([a, b, c, d, e, f]) => {
  const n = a * e - b * d;
  return [e / n, -b / n, (b * f - c * e) / n, -d / n, a / n, (c * d - a * f) / n];
};
/** Least squares for all six numbers. */
function fit(from, to) {
  const n = from.length,
    mx = from.reduce((s, p) => s + p[0], 0) / n,
    my = from.reduce((s, p) => s + p[1], 0) / n;
  let xx = 0,
    xy = 0,
    yy = 0;
  const r = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = from[i][0] - mx,
      y = from[i][1] - my;
    xx += x * x;
    xy += x * y;
    yy += y * y;
    for (const j of [0, 1]) {
      r[j * 3] += x * to[i][j];
      r[j * 3 + 1] += y * to[i][j];
      r[j * 3 + 2] += to[i][j];
    }
  }
  const det = xx * yy - xy * xy;
  if (Math.abs(det) < 1e-6) return null;
  return [0, 1].flatMap(j => {
    const a = (r[j * 3] * yy - r[j * 3 + 1] * xy) / det,
      b = (r[j * 3 + 1] * xx - r[j * 3] * xy) / det;
    return [a, b, r[j * 3 + 2] / n - a * mx - b * my];
  });
}
/** What a layout does to a picture: its size, whether it is mirrored (left for right), then turned by so many degrees, and how unevenly it is stretched. */
export function reads(t) {
  const mirror = t[0] * t[4] - t[1] * t[3] < 0,
    [a, d] = mirror ? [-t[0], -t[3]] : [t[0], t[3]],
    sx = Math.hypot(t[0], t[3]),
    sy = Math.hypot(t[1], t[4]);
  return {
    size: Math.sqrt(sx * sy),
    turn: (Math.atan2(d, a) * 180) / Math.PI,
    mirror,
    stretch: sx / sy,
    skew: Math.abs((t[0] * t[1] + t[3] * t[4]) / (sx * sy)),
  };
}
const sane = t => {
  const r = t && reads(t);
  return r && r.size > 0.08 && r.size < 12 && r.stretch > 0.7 && r.stretch < 1.43 && r.skew < 0.15;
};
/** The layout that most pairs agree on: { t, n }, or null. p, q: points, l: pairs, near: how far off a pair may be. */
function agree(p, q, l, near) {
  if (l.length < 7) return null;
  const r = chance(7);
  let best = null,
    most = 0;
  const count = t => {
    let n = 0;
    for (const [i, j] of l) {
      const [x, y] = put(t, q.x[j], q.y[j]);
      if (Math.abs(x - p.x[i]) + Math.abs(y - p.y[i]) < near * 1.5) n++;
    }
    return n;
  };
  for (let turn = 0; turn < 1400; turn++) {
    const [i, j] = l[Math.floor(r() * l.length)],
      [m, n] = l[Math.floor(r() * l.length)],
      ux = q.x[n] - q.x[j],
      uy = q.y[n] - q.y[j],
      vx = p.x[m] - p.x[i],
      vy = p.y[m] - p.y[i],
      u = ux * ux + uy * uy;
    if (u < 400 || vx * vx + vy * vy < 25) continue;
    // size and turn from the line between two points
    const a = (ux * vx + uy * vy) / u,
      b = (ux * vy - uy * vx) / u,
      s = Math.hypot(a, b);
    if (s < 0.08 || s > 12) continue;
    // the points themselves know their size and direction as well, which sorts out most wrong pairs at once
    const own = p.a[i] - q.a[j] - Math.atan2(b, a);
    if (Math.abs(Math.atan2(Math.sin(own), Math.cos(own))) > 0.5) continue;
    const t = [a, -b, p.x[i] - a * q.x[j] + b * q.y[j], b, a, p.y[i] - b * q.x[j] - a * q.y[j]],
      c = count(t);
    if (c > most) {
      most = c;
      best = t;
    }
  }
  if (!best || most < 6) return null;
  for (const f of [2.2, 1.6, 1.2, 1, 1]) {
    const inn = l.filter(([i, j]) => {
      const [x, y] = put(best, q.x[j], q.y[j]);
      return Math.hypot(x - p.x[i], y - p.y[i]) < near * f;
    });
    if (inn.length < 6) break;
    const t = fit(
      inn.map(([, j]) => [q.x[j], q.y[j]]),
      inn.map(([i]) => [p.x[i], p.y[i]]),
    );
    if (!sane(t)) break;
    best = t;
    most = inn.length;
  }
  return sane(best) ? { t: best, n: most } : null;
}

/* ---- the comparison of what lies on each other ---- */
/**
 * The share of a picture of w × k dots that lies on one of W × K, with the layout t from the first to the second, and by how many
 * dots of the second it reaches beyond the edge at most. Worked out from the corners: counting dots loses a line at each edge,
 * which is much on the small preview inside a photo.
 */
export function shared(w, k, W, K, t) {
  let l = [
    [0, 0],
    [w, 0],
    [w, k],
    [0, k],
  ].map(([x, y]) => put(t, x, y));
  const room = l => Math.abs(l.reduce((s, [x, y], i) => s + x * l[(i + 1) % l.length][1] - y * l[(i + 1) % l.length][0], 0)) / 2,
    all = room(l),
    beyond = Math.max(0, ...l.map(([x, y]) => Math.max(-x, -y, x - W, y - K)));
  // cut off along each of the four edges
  for (const [n, edge, way] of [
    [0, 0, 1],
    [0, W, -1],
    [1, 0, 1],
    [1, K, -1],
  ])
    l = l.flatMap((p, i) => {
      const q = l[(i + 1) % l.length],
        [a, b] = [(p[n] - edge) * way, (q[n] - edge) * way],
        out = a >= 0 ? [p] : [];
      if (a >= 0 !== b >= 0) out.push([0, 1].map(m => p[m] + ((q[m] - p[m]) * a) / (a - b)));
      return out;
    });
  return [all ? room(l) / all : 0, beyond];
}
/**
 * Lays b over a with the layout t (from dots of b to dots of a) and compares small squares. Gives
 * { same: share of the squares with something in them that agree, parts: [boxes in a that differ], much: share that differs,
 *   aShown, bShown: how much of each picture the other one shows,
 *   aOver, bOver: how far each reaches beyond the other, in dots of the coarser of the two }.
 */
function over(a, b, t) {
  const size = reads(t).size, // dots of a for one dot of b
    fa = Math.min(1, 1 / Math.max(size, 1e-6)),
    // both at the coarser of the two resolutions, or fine detail in one would count as a difference
    A = smaller(a, Math.max(fa, 8 / Math.min(a.w, a.k))),
    fb = Math.min(1, size),
    B = smaller(b, Math.max(fb, 8 / Math.min(b.w, b.k))),
    { w, k } = A,
    [ax, ay, bx, by] = [A.w / a.w, A.k / a.k, B.w / b.w, B.k / b.k],
    i = inverse(t),
    g = new Float32Array(w * k),
    ok = new Uint8Array(w * k);
  let inside = 0;
  for (let y = 0; y < k; y++)
    for (let x = 0; x < w; x++) {
      const [u, v] = put(i, (x + 0.5) / ax, (y + 0.5) / ay),
        [X, Y] = [u * bx - 0.5, v * by - 0.5],
        o = y * w + x;
      if (X < 0 || Y < 0 || X > B.w - 1 || Y > B.k - 1) continue;
      ok[o] = 1;
      inside++;
      g[o] = read(B.g, B.w, B.k, X, Y);
    }
  if (inside < 900) return null;
  // along the edge of what is shared, what lies outside would count as a difference
  const inner = blur(ok, w, k, 3);
  for (let y = 0, o = 0; y < k; y++)
    for (let x = 0; x < w; x++, o++) if (inner[o] < 0.999 || x < 3 || y < 3 || x > w - 4 || y > k - 4) ok[o] = 0;
  // sharpness differs between copies, so both are softened a little
  const p = blur(A.g, w, k, 1),
    q = g.slice();
  for (let o = 0; o < q.length; o++) if (!ok[o]) q[o] = p[o];
  const s = blur(q, w, k, 1),
    tone = brightness(p, s, ok),
    r = 6,
    pm = blur(p, w, k, r),
    sm = blur(s, w, k, r),
    cell = Math.max(w, k) < 320 ? 8 : 12,
    cw = Math.floor(w / cell) || 1,
    ck = Math.floor(k / cell) || 1,
    cells = [];
  for (let cy = 0; cy < ck; cy++)
    for (let cx = 0; cx < cw; cx++) {
      const [x0, y0] = [Math.floor((cx * w) / cw), Math.floor((cy * k) / ck)],
        [x1, y1] = [Math.floor(((cx + 1) * w) / cw), Math.floor(((cy + 1) * k) / ck)];
      let n = 0,
        ab = 0,
        aa = 0,
        bb = 0,
        off = 0,
        wide = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const o = y * w + x;
          if (!ok[o]) continue;
          n++;
          const u = p[o] - pm[o],
            v = s[o] - sm[o];
          ab += u * v;
          aa += u * u;
          bb += v * v;
          wide += tone(p[o]) - s[o];
          // a dot also agrees when its neighbour has the right brightness: the two never fit to the dot
          let [lo, hi] = [255, 0];
          for (let m = Math.max(0, y - 1); m <= Math.min(k - 1, y + 1); m++)
            for (let l = Math.max(0, x - 1); l <= Math.min(w - 1, x + 1); l++) {
              const z = tone(p[m * w + l]);
              if (z < lo) lo = z;
              if (z > hi) hi = z;
            }
          off += Math.max(0, s[o] - hi, lo - s[o]);
        }
      const full = (x1 - x0) * (y1 - y0);
      cells.push(
        n < full * 0.7
          ? null
          : {
              cx,
              cy,
              like: ab / Math.sqrt(aa * bb || 1),
              ta: Math.sqrt(aa / n),
              tb: Math.sqrt(bb / n),
              off: off / n,
              wide: Math.abs(wide / n),
            },
      );
    }
  const l = cells.filter(Boolean);
  if (l.length < 9) return null;
  const gain = Math.abs(tone.gain) || 1,
    busy = l.filter(c => Math.max(c.ta * gain, c.tb) > 2.5),
    same = busy.length ? busy.filter(c => c.like * Math.sign(tone.gain) > 0.55).length / busy.length : 0,
    base = middle(l.map(c => c.off)),
    lines = middle(l.map(c => Math.abs(c.off - base))),
    soft = middle(l.map(c => c.wide)),
    // a copy with more contrast also has larger differences
    least = 5 * Math.max(1, gain),
    odd = c =>
      c &&
      // other detail in it, or as good as none where the other has some; or another brightness than all around
      ((c.off > Math.max(least, base * 3 + lines * 4) && c.like * Math.sign(tone.gain) < 0.6) ||
        c.off > Math.max(16, base * 5 + lines * 6) ||
        c.wide > Math.max(26, soft * 6)),
    seen = new Set(),
    parts = [];
  let much = 0;
  for (let j = 0; j < cells.length; j++) {
    if (seen.has(j) || !odd(cells[j])) continue;
    const group = [],
      todo = [j];
    seen.add(j);
    while (todo.length) {
      const c = cells[todo.pop()];
      group.push(c);
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) {
          const [x, y] = [c.cx + u, c.cy + v],
            m = y * cw + x;
          if (x < 0 || y < 0 || x >= cw || y >= ck || seen.has(m) || !odd(cells[m])) continue;
          seen.add(m);
          todo.push(m);
        }
    }
    const strong = Math.max(
      ...group.map(c => Math.max(c.off / Math.max(least, base * 3 + lines * 4), c.wide / Math.max(26, soft * 6))),
    );
    // a few squares with a small difference are often only edges that do not quite fit
    if (strong < (group.length < 5 ? 3 : 1.4)) continue;
    much += group.length;
    const [x0, y0] = [Math.min(...group.map(c => c.cx)), Math.min(...group.map(c => c.cy))],
      [x1, y1] = [Math.max(...group.map(c => c.cx)) + 1, Math.max(...group.map(c => c.cy)) + 1];
    parts.push({
      x: x0 / cw,
      y: y0 / ck,
      w: (x1 - x0) / cw,
      h: (y1 - y0) / ck,
      n: group.length,
      strong,
      squares: group.map(c => [c.cx / cw, c.cy / ck, 1 / cw, 1 / ck]),
    });
  }
  const [aShown, aOver] = shared(a.w, a.k, b.w, b.k, i),
    [bShown, bOver] = shared(b.w, b.k, a.w, a.k, t);
  return {
    same,
    busy: busy.length,
    parts: parts.sort((m, n) => n.n - m.n),
    much: much / l.length,
    aShown,
    bShown,
    aOver: aOver * Math.min(1, size),
    bOver: bOver * Math.min(1, 1 / size),
    gain: tone.gain,
    rest: middle(l.map(c => c.wide)),
  };
}
/** How the brightness of a became that of b: a curve with three numbers, found so that a changed part does not bend it. */
function brightness(p, s, ok) {
  let at = [];
  for (let o = 0; o < p.length; o += Math.max(1, Math.floor(p.length / 6000))) if (ok[o]) at.push(o);
  // where a copy has run into full black or white, the curve breaks off; it is worked out from the rest
  const free = at.filter(o => s[o] > 2 && s[o] < 253 && p[o] > 1 && p[o] < 254);
  if (free.length > at.length * 0.3) at = free;
  let c = [0, 1, 0],
    f = at.map(() => 1);
  const curve = v => {
    const x = v / 255;
    return Math.max(0, Math.min(255, 255 * (c[0] + c[1] * x + c[2] * x * x)));
  };
  for (let turn = 0; turn < 8; turn++) {
    // least squares with less weight for what lies far off
    const m = [0, 0, 0, 0, 0],
      r = [0, 0, 0];
    at.forEach((o, i) => {
      const x = p[o] / 255,
        y = s[o] / 255;
      let q = f[i];
      for (let e = 0; e < 5; e++) {
        m[e] += q;
        if (e < 3) r[e] += q * y;
        q *= x;
      }
    });
    m[2] += 1e-6;
    m[4] += at.length * 2e-4; // little reason to bend when the picture has few levels
    const n = solve([
      [m[0], m[1], m[2], r[0]],
      [m[1], m[2], m[3], r[1]],
      [m[2], m[3], m[4], r[2]],
    ]);
    if (!n) break;
    c = n;
    const off = at.map(o => Math.abs(curve(p[o]) - s[o])),
      wide = Math.max(3, middle(off) * 2.5);
    f = off.map(d => 1 / (1 + (d / wide) ** 2) ** 2);
  }
  // steeper or flatter, or upside down as in a negative
  curve.gain = c[1] + c[2] * (at.reduce((t, o) => t + p[o], 0) / (at.length || 1) / 255) * 2;
  return curve;
}
function solve(m) {
  for (let i = 0; i < 3; i++) {
    let b = i;
    for (let j = i + 1; j < 3; j++) if (Math.abs(m[j][i]) > Math.abs(m[b][i])) b = j;
    [m[i], m[b]] = [m[b], m[i]];
    if (Math.abs(m[i][i]) < 1e-9) return null;
    for (let j = 0; j < 3; j++)
      if (j !== i) {
        const f = m[j][i] / m[i][i];
        for (let e = i; e < 4; e++) m[j][e] -= f * m[i][e];
      }
  }
  return m.map((r, i) => r[3] / r[i]);
}

/** Lays b over a. Gives null when they do not show the same, else what over() found, with the layout t. */
export function lay(a, b) {
  const near = Math.max(a.w, a.k) / 150,
    good = o => o && o.same > (o.n ? 0.4 : 0.55) && o.much < 0.6;
  let best = null;
  const see = (t, n) => {
    const o = over(a, b, t);
    if (!o) return;
    o.t = t;
    o.n = n;
    // what was found first stays, unless this one fits clearly better
    if (good(o) && (!best || o.same > best.same + 0.03 || (o.same > best.same - 0.01 && o.much < best.much * 0.6))) best = o;
  };
  // the whole of one on the whole of the other
  if (Math.abs(Math.log(a.w / a.k / (b.w / b.k))) < 0.35) see([a.w / b.w, 0, 0, 0, a.k / b.k, 0], 0);
  if (best && best.same > 0.93 && !best.parts.length) return best;
  a.points ||= points(a);
  b.points ||= points(b);
  const plain = agree(a.points, b.points, pairs(a.points, b.points), near);
  if (plain) see(plain.t, plain.n);
  if (!best || best.same < 0.6) {
    const m = (b.mirrored ||= { ...flip(b) });
    m.points ||= points(m);
    const r = agree(a.points, m.points, pairs(a.points, m.points), near);
    // the layout counts from the left edge of the mirrored picture
    if (r) see([-r.t[0], r.t[1], r.t[2] + r.t[0] * b.w, -r.t[3], r.t[4], r.t[5] + r.t[3] * b.w], r.n);
  }
  if (!best) {
    // pictures with too few corners, such as a foggy view: the ways to turn and mirror a whole picture
    const [x, y] = [a.w / b.w, a.k / b.k],
      [u, v] = [a.w / b.k, a.k / b.w];
    for (const t of [
      [-x, 0, a.w, 0, y, 0],
      [x, 0, 0, 0, -y, a.k],
      [-x, 0, a.w, 0, -y, a.k],
      [0, -u, a.w, v, 0, 0],
      [0, u, 0, -v, 0, a.k],
      [0, u, 0, v, 0, 0],
      [0, -u, a.w, -v, 0, a.k],
    ])
      see(t, 0);
  }
  return best;
}

/* ---- small previews between black bars ---- */
/**
 * How many lines at each side of a preview are black: { l, t, r, b }. Cameras put a preview of another shape between black bars, in
 * the middle. Saving as JPEG leaves traces of a bright picture in the bar beside it, so the mean of a line counts and not its
 * brightest dot. d: red, green, blue and one more for each dot, so that white is 765 and the black of videos 48.
 */
export function bars({ width: w, height: k, data: d }) {
  const line = (m, at) => {
      let [sum, top] = [0, 0];
      for (let i = 0; i < m; i++) {
        const o = at(i) * 4,
          v = d[o] + d[o + 1] + d[o + 2];
        sum += v;
        if (v > top) top = v;
      }
      return [sum / m, top];
    },
    lines = (n, m, at) => {
      // the outermost line tells how dark this black is
      const [edge] = line(m, i => at(0, i));
      if (edge >= 60) return 0;
      for (let j = 0; j < n; j++) {
        const [mean, top] = line(m, i => at(j, i));
        if (mean >= edge + 45 || top >= edge + 150) return j;
      }
      return n;
    };
  return {
    l: lines(w, k, (x, y) => y * w + x),
    t: lines(k, w, (y, x) => y * w + x),
    r: lines(w, k, (x, y) => y * w + w - 1 - x),
    b: lines(k, w, (y, x) => (k - 1 - y) * w + x),
  };
}
/** The part of a preview w × k that has the given shape (width by height) and only black around it, as [x, y, w, k], or null. */
export function framed(w, k, { l, t, r, b }, shape) {
  const fit = (all, mine, before, after) => {
      const free = all - mine;
      // the line where bar and picture meet can be half of each
      if (before + after + 1.5 < free) return null;
      return [Math.round(Math.min(Math.max(free / 2, free - after), before)), Math.round(mine)];
    },
    x = fit(w, Math.min(w, k * shape), l, r),
    y = fit(k, Math.min(k, w / shape), t, b);
  return x && y && [x[0], y[0], x[1], y[1]];
}
