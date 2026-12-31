// Shapes of asteroids and comets for scripts/universe/small.mjs: reads the models that space missions and radar made, and makes them light.

/** NASA's binary form (NAIF DSK, type 2) to { v: [x, y, z, …] in km, t: [a, b, c, …] }. */
export function readDsk(b) {
  if (b.toString('latin1', 0, 7) !== 'DAS/DSK') throw new Error('not a DSK file');
  const little = b.toString('latin1', 84, 92).startsWith('LTL') || b.readInt32LE(76) < 1e6,
    i32 = o => (little ? b.readInt32LE(o) : b.readInt32BE(o)),
    f64 = o => (little ? b.readDoubleLE(o) : b.readDoubleBE(o));
  // the file is a chain of blocks for text, numbers and whole numbers; a directory says which is which
  const ints = [],
    dbls = [];
  const head = [68, 72, 76, 80].map(i32); // reserved and comment records at the front
  let dir = 2 + head[0] + head[2];
  while (dir > 0) {
    const o = (dir - 1) * 1024,
      next = i32(o + 4);
    let type = i32(o + 32),
      rec = dir + 1;
    for (let k = 9; k < 256; k++) {
      const n = i32(o + 4 * k);
      if (!n) break;
      if (k > 9) type = n > 0 ? (type % 3) + 1 : ((type + 1) % 3) + 1; // text, numbers, whole numbers, and round again
      for (let r = 0; r < Math.abs(n); r++, rec++) (type === 2 ? dbls : type === 3 ? ints : []).push((rec - 1) * 1024);
    }
    dir = next;
  }
  const int = k => i32(ints[Math.floor((k - 1) / 256)] + 4 * ((k - 1) % 256)),
    dbl = k => f64(dbls[Math.floor((k - 1) / 128)] + 8 * ((k - 1) % 128)),
    first = int(2), // where the first piece is described
    ib = int(first + 2),
    db = int(first + 4),
    nv = int(ib + 1),
    np = int(ib + 2),
    skip = [int(ib + 8), int(ib + 9), int(ib + 10)];
  void skip;
  const v = new Float64Array(3 * nv),
    t = new Uint32Array(3 * np);
  for (let k = 0; k < 3 * nv; k++) v[k] = dbl(db + 35 + k);
  for (let k = 0; k < 3 * np; k++) t[k] = int(ib + 11 + k) - 1;
  return { v, t };
}
/** Wavefront OBJ, or the plain list of corners and faces that DAMIT uses. */
export function readObj(text) {
  const v = [],
    t = [];
  for (const l of text.split('\n')) {
    const p = l.trim().split(/\s+/);
    if (p[0] === 'v') v.push(+p[1], +p[2], +p[3]);
    else if (p[0] === 'f') t.push(...p.slice(1, 4).map(x => parseInt(x, 10) - 1));
  }
  return { v: Float64Array.from(v), t: Uint32Array.from(t) };
}
/** Joins corners at the same place, which some files repeat along seams. */
export function weld({ v, t }, eps) {
  const at = new Map(),
    to = new Uint32Array(v.length / 3),
    out = [];
  for (let i = 0; i < to.length; i++) {
    const k = [0, 1, 2].map(j => Math.round(v[3 * i + j] / eps)).join();
    if (!at.has(k)) {
      at.set(k, out.length / 3);
      out.push(v[3 * i], v[3 * i + 1], v[3 * i + 2]);
    }
    to[i] = at.get(k);
  }
  const f = [];
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [to[t[i]], to[t[i + 1]], to[t[i + 2]]];
    if (a !== b && b !== c && a !== c) f.push(a, b, c);
  }
  return { v: Float64Array.from(out), t: Uint32Array.from(f) };
}
/**
 * Fewer triangles, with as little change as possible: again and again the edge goes whose loss moves the surface least
 * (Garland and Heckbert's measure). Gives back at most "want" triangles.
 */
export function reduce({ v, t }, want) {
  const nv = v.length / 3,
    pos = Float64Array.from(v),
    tri = Int32Array.from(t),
    Q = new Float64Array(10 * nv),
    of = Array.from({ length: nv }, () => []), // triangles at a corner
    dead = new Uint8Array(nv),
    stamp = new Uint32Array(nv);
  let left = t.length / 3;
  const plane = i => {
    const [a, b, c] = [3 * tri[i], 3 * tri[i + 1], 3 * tri[i + 2]],
      ux = pos[b] - pos[a],
      uy = pos[b + 1] - pos[a + 1],
      uz = pos[b + 2] - pos[a + 2],
      wx = pos[c] - pos[a],
      wy = pos[c + 1] - pos[a + 1],
      wz = pos[c + 2] - pos[a + 2],
      n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx],
      l = Math.hypot(...n) || 1e-30;
    return [n[0] / l, n[1] / l, n[2] / l, -(n[0] * pos[a] + n[1] * pos[a + 1] + n[2] * pos[a + 2]) / l, l / 2];
  };
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c, d, w] = plane(i),
      q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let k = 0; k < 3; k++) {
      of[tri[i + k]].push(i);
      for (let j = 0; j < 10; j++) Q[10 * tri[i + k] + j] += q[j] * w;
    }
  }
  const cost = (q, x, y, z) =>
    q[0] * x * x +
    2 * q[1] * x * y +
    2 * q[2] * x * z +
    2 * q[3] * x +
    q[4] * y * y +
    2 * q[5] * y * z +
    2 * q[6] * y +
    q[7] * z * z +
    2 * q[8] * z +
    q[9];
  // a heap of edges, cheapest first
  const heap = [];
  const push = e => {
      heap.push(e);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    },
    pop = () => {
      const top = heap[0],
        last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[i], heap[c]] = [heap[c], heap[i]];
          i = c;
        }
      }
      return top;
    },
    q = new Float64Array(10);
  const edge = (a, b) => {
    for (let j = 0; j < 10; j++) q[j] = Q[10 * a + j] + Q[10 * b + j];
    const A = [pos[3 * a], pos[3 * a + 1], pos[3 * a + 2]],
      B = [pos[3 * b], pos[3 * b + 1], pos[3 * b + 2]],
      M = [0, 1, 2].map(k => (A[k] + B[k]) / 2),
      // the best place solves three equations; when they do not decide, an end or the middle is taken
      det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]),
      size = q[0] + q[4] + q[7],
      tries = [A, B, M];
    if (Math.abs(det) > 1e-7 * size ** 3) {
      const [x, y, z] = [-q[3], -q[6], -q[8]],
        P = [
          (x * (q[4] * q[7] - q[5] * q[5]) - q[1] * (y * q[7] - q[5] * z) + q[2] * (y * q[5] - q[4] * z)) / det,
          (q[0] * (y * q[7] - z * q[5]) - x * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * z - y * q[2])) / det,
          (q[0] * (q[4] * z - y * q[5]) - q[1] * (q[1] * z - y * q[2]) + x * (q[1] * q[5] - q[4] * q[2])) / det,
        ];
      if (Math.hypot(P[0] - M[0], P[1] - M[1], P[2] - M[2]) < 1.5 * Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]))
        tries.push(P);
    }
    let best = null,
      low = Infinity;
    for (const p of tries) {
      const c = cost(q, ...p);
      if (c < low) [low, best] = [c, p];
    }
    // a touch of length keeps the triangles of flat ground even
    const l2 = (A[0] - B[0]) ** 2 + (A[1] - B[1]) ** 2 + (A[2] - B[2]) ** 2;
    push([Math.max(0, low) + 1e-5 * l2 * l2, a, b, best, stamp[a], stamp[b]]);
  };
  for (let i = 0; i < tri.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [tri[i + k], tri[i + ((k + 1) % 3)]];
      if (a < b) edge(a, b);
    }
  while (left > want && heap.length) {
    const [, a, b, p, sa, sb] = pop();
    if (dead[a] || dead[b] || stamp[a] !== sa || stamp[b] !== sb) continue;
    // not when a triangle would turn over
    let bad = false;
    for (const [c, other] of [
      [a, b],
      [b, a],
    ])
      for (const i of of[c]) {
        if (tri[i] < 0 || [tri[i], tri[i + 1], tri[i + 2]].includes(other)) continue;
        const n0 = plane(i),
          keep = [pos[3 * c], pos[3 * c + 1], pos[3 * c + 2]];
        pos.set(p, 3 * c);
        const n1 = plane(i);
        pos.set(keep, 3 * c);
        if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0.3) bad = true;
      }
    if (bad) continue;
    pos.set(p, 3 * a);
    for (let j = 0; j < 10; j++) Q[10 * a + j] += Q[10 * b + j];
    dead[b] = 1;
    for (const i of of[b]) {
      if (tri[i] < 0) continue;
      const k = [0, 1, 2].find(j => tri[i + j] === b);
      if ([tri[i], tri[i + 1], tri[i + 2]].includes(a)) {
        tri[i] = -1;
        left--;
      } else {
        tri[i + k] = a;
        of[a].push(i);
      }
    }
    of[a] = of[a].filter(i => tri[i] >= 0);
    stamp[a]++;
    const seen = new Set();
    for (const i of of[a]) for (let k = 0; k < 3; k++) if (tri[i + k] !== a) seen.add(tri[i + k]);
    for (const c of seen) edge(a, c);
  }
  const name = new Map(),
    ov = [],
    ot = [];
  for (let i = 0; i < tri.length; i += 3)
    if (tri[i] >= 0)
      for (let k = 0; k < 3; k++) {
        const a = tri[i + k];
        if (!name.has(a)) {
          name.set(a, ov.length / 3);
          ov.push(pos[3 * a], pos[3 * a + 1], pos[3 * a + 2]);
        }
        ot.push(name.get(a));
      }
  return { v: Float64Array.from(ov), t: Uint32Array.from(ot) };
}
/** Volume, and the middle of it. */
export function middle({ v, t }) {
  let vol = 0;
  const m = [0, 0, 0];
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [3 * t[i], 3 * t[i + 1], 3 * t[i + 2]],
      w =
        (v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) -
          v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) +
          v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c])) /
        6;
    vol += w;
    for (let k = 0; k < 3; k++) m[k] += (w * (v[a + k] + v[b + k] + v[c + k])) / 4;
  }
  return { vol, m: m.map(x => x / vol) };
}
/**
 * 'MESH', corners, triangles, km for a step (f32), then the corners as steps from the middle (i16) and the triangles,
 * each number as the difference from the one before, which packs well.
 */
export function packMesh({ v, t }) {
  const nv = v.length / 3,
    top = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0) / 32000,
    b = Buffer.alloc(16 + 6 * nv + 4 * t.length);
  b.write('MESH');
  b.writeUInt32LE(nv, 4);
  b.writeUInt32LE(t.length / 3, 8);
  b.writeFloatLE(top, 12);
  // column by column, for the same reason
  for (let k = 0, o = 16; k < 3; k++) for (let i = 0; i < nv; i++, o += 2) b.writeInt16LE(Math.round(v[3 * i + k] / top), o);
  let was = 0;
  const n = t.length,
    d = i => {
      const x = t[i] - was;
      was = t[i];
      return (x << 1) ^ (x >> 31);
    },
    planes = Array.from({ length: n }, (_, i) => d(i));
  for (let p = 0, o = 16 + 6 * nv; p < 4; p++) for (let i = 0; i < n; i++, o++) b[o] = (planes[i] >>> (8 * p)) & 255;
  return b;
}
