// The threads between real galaxies: the shortest tree that joins neighbours, short side branches cut off, the rest smoothed.
// That is a common way to trace the cosmic web. node scripts/universe/galaxies-threads.mjs <download folder>
// Reads places.f32 (from "galaxies.mjs <folder> places"), writes threads-near.f32 and threads-wide.f32: x, y, z (Mpc), weight.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dl = process.argv[2],
  all = new Float32Array(readFileSync(join(dl, 'places.f32')).buffer);
let seed = 7;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** half: half the width of the box. gap: usual distance between the galaxies that are used, so that threads fit the box's cells. */
function threads(name, half, gap) {
  // too many close to each other would make knots of hair: thin them out where they are dense
  const C = 40,
    n = Math.ceil((2 * half) / C),
    count = new Float32Array(n ** 3),
    cell = i => {
      const [x, y, z] = [0, 1, 2].map(k => Math.floor((all[i * 4 + k] + half) / C));
      return x < 0 || y < 0 || z < 0 || x >= n || y >= n || z >= n ? -1 : (x * n + y) * n + z;
    };
  for (let i = 0; i < all.length / 4; i++) {
    const c = all[i * 4 + 3] < 4 ? cell(i) : -1;
    if (c >= 0) count[c]++;
  }
  const P = [];
  for (let i = 0; i < all.length / 4; i++) {
    const c = all[i * 4 + 3] < 4 ? cell(i) : -1;
    if (c >= 0 && rnd() < (C ** 3 / gap ** 3 / count[c]) * 1.0) P.push(all[i * 4], all[i * 4 + 1], all[i * 4 + 2]);
  }
  const N = P.length / 3,
    G = gap * 1.6,
    m = Math.ceil((2 * half) / G),
    first = new Int32Array(m ** 3).fill(-1),
    next = new Int32Array(N),
    at = i => [0, 1, 2].map(k => Math.min(m - 1, Math.floor((P[i * 3 + k] + half) / G)));
  for (let i = 0; i < N; i++) {
    const [x, y, z] = at(i),
      c = (x * m + y) * m + z;
    next[i] = first[c];
    first[c] = i;
  }
  // the closest neighbours of each
  const E = [];
  for (let i = 0; i < N; i++) {
    const [x, y, z] = at(i),
      got = [];
    for (let a = Math.max(0, x - 2); a <= Math.min(m - 1, x + 2); a++)
      for (let b = Math.max(0, y - 2); b <= Math.min(m - 1, y + 2); b++)
        for (let c = Math.max(0, z - 2); c <= Math.min(m - 1, z + 2); c++)
          for (let j = first[(a * m + b) * m + c]; j >= 0; j = next[j]) {
            if (j === i) continue;
            const d = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
            if (got.length < 7 || d < got[6][0]) {
              got.push([d, j]);
              got.sort((p, q) => p[0] - q[0]);
              if (got.length > 7) got.pop();
            }
          }
    for (const [d, j] of got)
      if (i < j || !got.length) E.push([d, i, j]);
      else E.push([d, j, i]);
  }
  E.sort((a, b) => a[0] - b[0]);
  const up = Int32Array.from({ length: N }, (_, i) => i),
    top = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    },
    links = Array.from({ length: N }, () => []);
  let kept = 0;
  for (const [d, i, j] of E) {
    if (d > gap * 2.4) break;
    const a = top(i),
      b = top(j);
    if (a === b) continue;
    up[a] = b;
    links[i].push(j);
    links[j].push(i);
    kept++;
  }
  // cut the hair: ends that stand out by fewer than three galaxies
  const cut = (i, j) => {
    links[i].splice(links[i].indexOf(j), 1);
    links[j].splice(links[j].indexOf(i), 1);
  };
  for (let round = 0; round < 3; round++) {
    const ends = [];
    for (let i = 0; i < N; i++) if (links[i].length === 1 && links[links[i][0]].length > 2) ends.push(i);
    for (const i of ends) if (links[i].length === 1 && links[links[i][0]].length > 2) cut(i, links[i][0]);
    if (round < 2)
      for (let i = 0; i < N; i++)
        if (links[i].length === 1 && links[links[i][0]].length === 2 && links[links[i][0]].some(j => links[j].length > 2))
          cut(i, links[i][0]);
  }
  // smooth the zigzag
  let Q = Float32Array.from(P);
  for (let round = 0; round < 4; round++) {
    const R = Q.slice();
    for (let i = 0; i < N; i++)
      if (links[i].length > 1)
        for (let k = 0; k < 3; k++) {
          let s = 0;
          for (const j of links[i]) s += Q[j * 3 + k];
          R[i * 3 + k] = 0.5 * Q[i * 3 + k] + (0.5 * s) / links[i].length;
        }
    Q = R;
  }
  const out = [],
    fine = (half / 128) * 0.45;
  for (let i = 0; i < N; i++)
    for (const j of links[i]) {
      if (j < i) continue;
      const d = Math.hypot(Q[i * 3] - Q[j * 3], Q[i * 3 + 1] - Q[j * 3 + 1], Q[i * 3 + 2] - Q[j * 3 + 2]),
        steps = Math.max(1, Math.ceil(d / fine));
      // where galaxies stand close together a thread carries more
      for (let s = 0; s < steps; s++) {
        const u = (s + 0.5) / steps;
        for (let k = 0; k < 3; k++) out.push(Q[i * 3 + k] * (1 - u) + Q[j * 3 + k] * u);
        out.push(((d + 0.3) / steps) * Math.min(4, (gap / (d + 0.25 * gap)) ** 0.35));
      }
    }
  writeFileSync(join(dl, `threads-${name}.f32`), Buffer.from(Float32Array.from(out).buffer));
  console.log(name, N, 'galaxies,', kept, 'links,', out.length / 4, 'pieces of thread');
}
threads('near', 256, 7);
threads('wide', 1024, 17);
