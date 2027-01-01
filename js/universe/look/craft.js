// Spacecraft and satellites up close: simple models from boxes, tubes, dishes and wings, with foil, paint and solar cells drawn by
// a shader. The sizes are the real ones, in metres. x is forward, z is up (away from the Earth), solar wings lie along y.
import * as THREE from '../../../vendor/three.mjs';
import { COMMON, NOISE, dice } from '../glsl.js';
import { lasting } from '../kept.js';
import { SHADE, sunShadow } from './sunshadow.js';

/* ---------- surfaces ---------- */
const [WHITE, GOLD, SILVER, CELLS, BLACK, BACK, METAL, DISH, MIRROR, SHIELD, RADIATOR, WINDOW, BLANKET, ORANGE, CLOTH, CARBON] =
  Array.from({ length: 16 }, (_, i) => i);

/* ---------- parts ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  long = v => Math.hypot(...v),
  unit = v => {
    const n = long(v) || 1;
    return [v[0] / n, v[1] / n, v[2] / n];
  },
  /** Two directions at right angles to one. */
  beside = d => {
    const x = unit(cross(Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], d));
    return [x, cross(d, x)];
  };
function kit() {
  const pos = [],
    nor = [],
    uv = [],
    sort = [], // surface, whether it turns with the Sun, and the axis it turns about (x and z)
    index = [];
  let hinge = [0, 0, 0];
  const point = (p, n, u, v, m) => {
    pos.push(p[0], p[1], p[2]);
    nor.push(n[0], n[1], n[2]);
    uv.push(u, v);
    sort.push(m, ...hinge);
    return pos.length / 3 - 1;
  };
  const K = {
    /** Flat sheet around c with half its sides a and b (vectors). The front is where a × b points; back: surface behind. */
    sheet(c, a, b, m, back = m, thick = 0.03) {
      const n = unit(cross(a, b)),
        [la, lb] = [long(a), long(b)];
      for (const [s, mat] of [
        [1, m],
        [-1, back],
      ]) {
        const o = plus(c, n, (s * thick) / 2),
          i = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([x, y]) =>
            point(
              plus(plus(o, a, x), b, y),
              n.map(v => v * s),
              x * la + la,
              y * lb + lb,
              mat,
            ),
          );
        index.push(...(s > 0 ? [i[0], i[1], i[2], i[0], i[2], i[3]] : [i[0], i[2], i[1], i[0], i[3], i[2]]));
      }
    },
    /** Box around c with sides s, along the axes or along those given. */
    box(c, s, m, axes) {
      const [x, y, z] = (
        axes || [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ]
      ).map((a, i) => unit(a).map(v => (v * s[i]) / 2));
      const l = [x, y, z],
        mats = Array.isArray(m) ? m : [m, m, m, m, m, m]; // +x -x +y -y +z -z
      for (let k = 0; k < 3; k++)
        for (const side of [1, -1]) {
          const a = l[(k + 1) % 3],
            b = l[(k + 2) % 3],
            n = unit(l[k]).map(v => v * side),
            o = plus(c, l[k], side),
            [la, lb] = [long(a), long(b)],
            i = [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ].map(([p, q]) => point(plus(plus(o, a, p), b, q), n, p * la + la, q * lb + lb, mats[2 * k + (side < 0 ? 1 : 0)]));
          index.push(...(side > 0 ? [i[0], i[1], i[2], i[0], i[2], i[3]] : [i[0], i[2], i[1], i[0], i[3], i[2]]));
        }
    },
    /** A body turned around the line from p to q. rings: [how far along (0 to 1), radius]. */
    turned(p, q, rings, m, seg = 28, smooth = false) {
      const d = sub(q, p),
        len = long(d),
        ax = unit(d),
        [x, y] = beside(ax);
      let before = null;
      for (let k = 0; k < rings.length - 1; k++) {
        const [t0, r0] = rings[k],
          [t1, r1] = rings[k + 1],
          slope = (a, b) => {
            const h = (b[0] - a[0]) * len,
              w = a[1] - b[1],
              n = Math.hypot(h, w) || 1;
            return [h / n, w / n];
          },
          own = slope(rings[k], rings[k + 1]),
          mean = (u, v) => {
            const s = [u[0] + v[0], u[1] + v[1]],
              n = Math.hypot(...s) || 1;
            return [s[0] / n, s[1] / n];
          },
          s0 = smooth && k ? mean(slope(rings[k - 1], rings[k]), own) : own,
          s1 = smooth && k < rings.length - 2 ? mean(own, slope(rings[k + 1], rings[k + 2])) : own;
        const ring = (t, r, s) => {
          const first = pos.length / 3;
          for (let i = 0; i <= seg; i++) {
            const w = (i / seg) * 2 * Math.PI,
              e = plus(
                x.map(v => v * Math.cos(w)),
                y,
                Math.sin(w),
              );
            point(
              plus(plus(p, d, t), e, r),
              plus(
                e.map(v => v * s[0]),
                ax,
                s[1],
              ),
              (i / seg) * 2 * Math.PI * Math.max(r0, r1),
              t * len,
              m,
            );
          }
          return first;
        };
        const a = smooth && before != null ? before : ring(t0, r0, s0),
          b = ring(t1, r1, s1);
        before = b;
        for (let i = 0; i < seg; i++) index.push(a + i, a + i + 1, b + i, b + i, a + i + 1, b + i + 1);
      }
    },
    tube(p, q, r, m, seg = 28, r2 = r) {
      K.turned(
        p,
        q,
        [
          [0, 0],
          [0, r],
          [1, r2],
          [1, 0],
        ],
        m,
        seg,
      );
    },
    rod: (p, q, r, m = METAL) => K.tube(p, q, r, m, 6),
    /** One strut of a beam: so thin that four sides are enough. */
    strut: (p, q, r, m) =>
      K.turned(
        p,
        q,
        [
          [0, r],
          [1, r],
        ],
        m,
        4,
        true,
      ),
    ball(c, r, m, seg = 24) {
      const n = seg >> 1;
      K.turned(
        plus(c, [0, 0, -r]),
        plus(c, [0, 0, r]),
        Array.from({ length: n + 1 }, (_, i) => [(1 - Math.cos((i / n) * Math.PI)) / 2, r * Math.sin((i / n) * Math.PI)]),
        m,
        seg,
        true,
      );
    },
    /** A dish that looks along d. */
    dish(c, d, r, m = DISH, deep = 0.24, back = m) {
      const n = 10,
        l = unit(d).map(v => v * r * deep * 2),
        inner = Array.from({ length: n + 1 }, (_, i) => [((n - i) / n) ** 2, (r * (n - i)) / n]),
        outer = Array.from({ length: n + 1 }, (_, i) => [(i / n) ** 2 - 0.02, (r * i) / n]);
      K.turned(c, plus(c, l), outer, back, 36, true);
      K.turned(c, plus(c, l), inner, m, 36, true);
      // the small mirror in front, on three legs
      const tip = plus(c, l, 1.55),
        [x, y] = beside(unit(d));
      K.tube(tip, plus(tip, unit(d), 0.12 * r), 0.13 * r, m, 14);
      for (let i = 0; i < 3; i++) {
        const w = (i * 2 * Math.PI) / 3;
        K.rod(plus(plus(plus(c, l, 0.72), x, 0.85 * r * Math.cos(w)), y, 0.85 * r * Math.sin(w)), tip, 0.012 * r + 0.008, m);
      }
    },
    /** A beam of struts from p to q. */
    truss(p, q, w, bays, m = METAL, r = 0.05) {
      const d = sub(q, p),
        [x, y] = beside(unit(d)),
        corner = (t, i) => plus(plus(plus(p, d, t), x, (w / 2) * (i === 0 || i === 3 ? 1 : -1)), y, (w / 2) * (i < 2 ? 1 : -1));
      for (let i = 0; i < 4; i++) {
        K.strut(corner(0, i), corner(1, i), r, m);
        for (let b = 0; b < bays; b++) {
          K.strut(corner(b / bays, i), corner(b / bays, (i + 1) % 4), r * 0.7, m);
          K.strut(corner((b + (i & 1)) / bays, i), corner((b + 1 - (i & 1)) / bays, (i + 1) % 4), r * 0.6, m);
        }
      }
    },
    /** A solar wing: sheets side by side from y = from outwards, on a boom, that turns towards the Sun about its own length. */
    wing(from, to, wide, n, { x = 0, z = 0, m = CELLS, back = BACK, gap = 0.06, root = 0 } = {}) {
      const s = Math.sign(to - from),
        one = Math.abs(to - from) / n;
      hinge = [1, x, z];
      K.rod([x, root, z], [x, from, z], 0.03 + wide * 0.012);
      for (let i = 0; i < n; i++)
        K.sheet([x, from + s * one * (i + 0.5), z], [wide / 2, 0, 0], [0, one / 2 - gap / 2, 0], m, back, 0.02 + wide * 0.008);
      K.rod([x, from, z - 0.02], [x, to - s * gap, z - 0.02], 0.02 + wide * 0.008);
      hinge = [0, 0, 0];
    },
    /** One triangle of thin stuff, seen from both sides. */
    leaf(a, b, c, m) {
      const n = unit(cross(sub(b, a), sub(c, a))),
        [x, y] = beside(n);
      for (const s of [1, -1]) {
        const i = [a, b, c].map(p =>
          point(
            plus(p, n, s * 0.006),
            n.map(v => v * s),
            p[0] * x[0] + p[1] * x[1] + p[2] * x[2],
            p[0] * y[0] + p[1] * y[1] + p[2] * y[2],
            m,
          ),
        );
        index.push(...(s > 0 ? i : [i[0], i[2], i[1]]));
      }
    },
    /** A flat body with this outline (points [x, y], turning left) from z0 up to z1. */
    prism(rim, z0, z1, m) {
      rim.forEach((p, i) => {
        const q = rim[(i + 1) % rim.length],
          w = [(q[0] - p[0]) / 2, (q[1] - p[1]) / 2, 0];
        K.sheet([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (z0 + z1) / 2], w, [0, 0, (z1 - z0) / 2], m, m, 0.01);
        K.leaf([0, 0, z1], [...p, z1], [...q, z1], m);
        K.leaf([0, 0, z0], [...p, z0], [...q, z0], m);
      });
    },
    /** A round wing made of n triangles, flat in x and y. */
    fan(c, r, n, m, back) {
      const e = i => {
        const a = ((i + 0.5) / n) * 2 * Math.PI;
        return plus(c, [r * Math.cos(a), r * Math.sin(a), 0]);
      };
      for (let i = 0; i < n; i++) {
        const [a, b] = [e(i), e(i + 1)],
          up = v => plus(v, [0, 0, 0.012]),
          i3 = [c, a, b].map(p => point(up(p), [0, 0, 1], p[0], p[1], m)),
          j3 = [c, b, a].map(p => point(p, [0, 0, -1], p[0], p[1], back));
        index.push(...i3, ...j3);
        K.rod(c, a, 0.03, METAL);
        K.rod(a, b, 0.02, METAL);
      }
    },
    /** Everything that f adds turns with the Sun, about a line along y through x and z. */
    turning(x, z, f) {
      hinge = [1, x, z];
      f();
      hinge = [0, 0, 0];
    },
    done() {
      const g = new THREE.BufferGeometry();
      let r = 0;
      for (let i = 0; i < pos.length; i += 3) r = Math.max(r, Math.hypot(pos[i], pos[i + 1], pos[i + 2]));
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('sort', new THREE.Float32BufferAttribute(sort, 4));
      g.setIndex(index);
      g.userData.r = r;
      return g;
    },
  };
  return K;
}

/* ---------- models ---------- */
// name: [radius in km, how it is held, what it is made of]. Held: 'earth' z up from the planet below, 'dish' z towards the Earth,
// 'sun' z away from the Sun, 'sky' x towards some place in the sky, 'loose' turning over slowly.
export const MODELS = {
  iss: [
    0.055,
    'earth',
    K => {
      const T = 5.2; // height of the long beam above the modules
      // the modules one behind the other, from the back
      K.turned(
        [-34.5, 0, 0],
        [-21.4, 0, 0],
        [
          [0, 0],
          [0, 1.5],
          [0.06, 2.05],
          [0.42, 2.05],
          [0.52, 1.45],
          [0.93, 1.45],
          [1, 1.0],
        ],
        CLOTH,
      );
      K.turned(
        [-21, 0, 0],
        [-8.6, 0, 0],
        [
          [0, 0.9],
          [0.05, 1.45],
          [0.2, 2.05],
          [0.88, 2.05],
          [1, 1.1],
        ],
        CLOTH,
      );
      K.tube([-8.6, 0, 0], [-6.9, 0, 0], 1.2, BLACK, 20, 1.6); // the cone between the Russian and the American half
      K.turned(
        [-6.9, 0, 0],
        [-1.4, 0, 0],
        [
          [0, 0],
          [0, 1.6],
          [0.1, 2.25],
          [0.9, 2.25],
          [1, 1.7],
        ],
        WHITE,
      );
      K.turned(
        [-1.2, 0, 0],
        [7.3, 0, 0],
        [
          [0, 1.6],
          [0.05, 2.2],
          [0.95, 2.2],
          [1, 1.6],
        ],
        WHITE,
      );
      K.turned(
        [7.5, 0, 0],
        [14.2, 0, 0],
        [
          [0, 1.6],
          [0.06, 2.2],
          [0.94, 2.2],
          [1, 1.5],
        ],
        WHITE,
      );
      // Columbus to the right, Kibo to the left with its porch, Tranquility and the airlock behind
      K.turned(
        [11, -2, 0],
        [11, -9, 0],
        [
          [0, 1.4],
          [0.05, 2.24],
          [0.93, 2.24],
          [1, 1.4],
          [1, 0],
        ],
        SILVER,
      );
      K.turned(
        [11, 2, 0],
        [11, 13.2, 0],
        [
          [0, 1.4],
          [0.04, 2.2],
          [0.96, 2.2],
          [1, 1.5],
          [1, 0],
        ],
        WHITE,
      );
      K.turned(
        [11, 9.6, 2],
        [11, 9.6, 6],
        [
          [0, 1.5],
          [0.05, 2.2],
          [0.93, 2.2],
          [1, 1.2],
          [1, 0],
        ],
        WHITE,
      );
      K.box([11, 16.4, -0.4], [5, 5.4, 1.4], [WHITE, WHITE, GOLD, SILVER, SILVER, WHITE]);
      for (const [x, y] of [
        [9.4, 15.2],
        [12.6, 15.4],
        [9.4, 18],
        [12.4, 17.8],
      ])
        K.box([x, y, 1.1], [1.5, 1.6, 1.7], x > 11 === y > 17 ? GOLD : SILVER);
      K.turned(
        [-4, 2, 0],
        [-4, 8.9, 0],
        [
          [0, 1.4],
          [0.05, 2.2],
          [0.95, 2.2],
          [1, 1.5],
          [1, 0],
        ],
        WHITE,
      );
      K.turned(
        [-4, 7.2, -2],
        [-4, 7.2, -3.6],
        [
          [0, 1.5],
          [0.5, 1.45],
          [1, 0.75],
          [1, 0],
        ],
        WINDOW,
        7,
      ); // the cupola with its windows
      K.turned(
        [-6, 7.4, 0],
        [-12.4, 7.4, 0],
        [
          [0, 1.3],
          [0.06, 2.2],
          [0.94, 2.2],
          [1, 1.2],
          [1, 0],
        ],
        WHITE,
      );
      K.turned(
        [-4, 9.1, 0],
        [-4, 13.2, 0],
        [
          [0, 1.2],
          [0.15, 1.6],
          [0.85, 1.6],
          [1, 1],
          [1, 0],
        ],
        WHITE,
      );
      K.turned(
        [-4, -2, 0],
        [-4, -7.6, 0],
        [
          [0, 1.2],
          [0.1, 2],
          [0.5, 2],
          [0.56, 1.1],
          [1, 1.1],
          [1, 0],
        ],
        WHITE,
      );
      for (const z of [1.7, -1.7]) for (const x of [-5.6, -2.5]) K.ball([x, -4.2, z], 0.5, WHITE, 12);
      // below and above the Russian half: Nauka with the round Prichal, Rassvet, Poisk
      K.turned(
        [-28.3, 0, -1.6],
        [-28.3, 0, -14.6],
        [
          [0, 1.2],
          [0.06, 2.1],
          [0.6, 2.1],
          [0.72, 1.5],
          [0.95, 1.4],
          [1, 0.8],
        ],
        CLOTH,
      );
      K.ball([-28.3, 0, -16.3], 1.65, CLOTH);
      K.tube([-15, 0, -1.8], [-15, 0, -7.6], 1.15, CLOTH, 20);
      K.tube([-28.3, 0, 1.7], [-28.3, 0, 5.8], 1.25, CLOTH, 20);
      soyuz(K, [-28.3, 0, 6], [0, 0, 1], [0, 1, 0]);
      soyuz(K, [-15, 0, -7.8], [0, 0, -1], [0, 1, 0]);
      soyuz(K, [-34.8, 0, 0], [-1, 0, 0], [0, 0, 1]);
      dragon(K, [14.4, 0, 0], [1, 0, 0]);
      dragon(K, [11, 0, 2.4], [0, 0, 1]);
      for (const s of [-1, 1]) {
        K.wing(s * 3.2, s * 14, 3.4, 3, { x: -31, z: 0, root: s * 1.4 });
        K.wing(s * 3.4, s * 12.6, 3.6, 3, { x: -28.3, z: -8.6, root: s * 2 });
      }
      // the long beam, its coolers and the eight great wings
      K.box([1.5, 0, 3.6], [3, 4.4, 1.4], SILVER);
      K.truss([1.5, -48, T], [1.5, 48, T], 3.6, 42, METAL, 0.09);
      for (const y of [-46, -31, -20, -10, 10, 20, 31, 46]) K.box([1.5, y, T], [2.6, 3.4, 2.4], Math.abs(y) > 25 ? GOLD : SILVER);
      for (const y of [0, 4.6, -4.6]) K.box([1.5, y, T + 0.4], [2.2, 2.2, 2.2], WHITE);
      for (const s of [-1, 1]) {
        for (const k of [-1, 0, 1])
          K.sheet([-12, s * 14 + k * 3.7, T - 1.2], [9.8, 0, -1.6], [0, 1.72, 0], RADIATOR, RADIATOR, 0.12);
        K.rod([-2.4, s * 14, T], [-0.4, s * 14, T], 0.35);
        for (const y of [32, 47.5]) K.sheet([-3.4, s * y, T - 4.6], [0.4, 0, -4.4], [0, 1.7, 0], RADIATOR, RADIATOR, 0.1);
        for (const y of [35.2, 50.6])
          K.turning(1.5, T, () => {
            K.rod([1.5, s * (y - 3), T], [1.5, s * (y + 1), T], 0.7);
            for (const e of [-1, 1]) {
              const at = [1.5 + e * 20.2, s * y, T];
              K.truss([1.5 + e * 1, s * y, T], [1.5 + e * 37, s * y, T], 0.6, 34, METAL, 0.028);
              for (const k of [-1, 1]) K.sheet(plus(at, [0, k * 3.35, 0]), [17.4, 0, 0], [0, 2.3, 0], BLANKET, ORANGE, 0.04);
              for (const o of [-17.7, 17.7]) K.box(plus(at, [o * e, 0, 0]), [0.5, 11.6, 0.35], WHITE);
              // the newer, shorter arrays that were rolled out over six of the eight
              if (y < 40 || s > 0 === e > 0) K.sheet(plus(at, [-e * 5.6, 0, 1.5]), [9.4, 0, 1.5], [0, 3, 0], CELLS, BACK, 0.04);
            }
          });
      }
      // the arm
      const arm = [
        [4, 1.6, T + 1.6],
        [6, 3, T + 8.4],
        [12.6, 4.4, T + 6],
        [14, 5, T + 3.6],
      ];
      for (let i = 0; i < 3; i++) K.rod(arm[i], arm[i + 1], 0.19, WHITE);
      for (const p of arm) K.ball(p, 0.36, WHITE, 10);
    },
  ],
  css: [
    0.0285,
    'earth',
    K => {
      K.turned(
        [-8.6, 0, 0],
        [6, 0, 0],
        [
          [0, 0],
          [0, 1.6],
          [0.04, 2.1],
          [0.42, 2.1],
          [0.52, 1.4],
          [0.94, 1.4],
          [1, 1.1],
        ],
        WHITE,
      );
      K.ball([7.4, 0, 0], 1.55, WHITE);
      for (const s of [-1, 1]) {
        // the two laboratories, left and right of the knot
        K.turned(
          [7.4, s * 1.5, 0],
          [7.4, s * 19, 0],
          [
            [0, 1],
            [0.05, 1.45],
            [0.4, 2.1],
            [0.93, 2.1],
            [1, 1.2],
            [1, 0],
          ],
          WHITE,
        );
        K.truss([7.4, s * 19, 0], [7.4, s * 22.6, 0], 1, 4, METAL, 0.05);
        K.turning(7.4, 0, () => {
          K.rod([7.4 - 2, s * 22.4, 0], [7.4 + 2, s * 22.4, 0], 0.4, WHITE);
          for (const e of [-1, 1])
            for (const k of [-1, 1])
              K.sheet([7.4 + e * 14.4, s * 22.4 + k * 1.15, 0], [12.6, 0, 0], [0, 1.05, 0], BLANKET, ORANGE, 0.04);
        });
        K.wing(s * 3, s * 12.6, 2.6, 4, { x: -1, root: s * 1.4 });
        K.dish([7.4, s * 12, 2.1], [0, 0, 1], 0.55, DISH, 0.24);
      }
      soyuz(K, [9, 0, 0], [1, 0, 0], [0, 1, 0]);
      soyuz(K, [7.4, 0, -1.6], [0, 0, -1], [0, 1, 0]);
      // a freighter behind
      K.turned(
        [-8.8, 0, 0],
        [-18.6, 0, 0],
        [
          [0, 1.2],
          [0.05, 1.68],
          [0.62, 1.68],
          [0.68, 1.4],
          [1, 1.4],
          [1, 0],
        ],
        WHITE,
      );
      for (const s of [-1, 1]) K.wing(s * 1.9, s * 8, 1.8, 3, { x: -16.6, root: s * 1.3 });
      const arm = [
        [2, 0.6, 2],
        [3.4, 1.4, 6],
        [8, 2.2, 5],
      ];
      for (let i = 0; i < 2; i++) K.rod(arm[i], arm[i + 1], 0.13, WHITE);
      for (const p of arm) K.ball(p, 0.24, WHITE, 10);
    },
  ],
  hubble: [
    0.0076,
    'sky',
    K => {
      K.turned(
        [-6.6, 0, 0],
        [6.4, 0, 0],
        [
          [0, 0],
          [0, 1.9],
          [0.01, 2.13],
          [0.3, 2.13],
          [0.31, 1.72],
          [0.98, 1.72],
          [1, 1.75],
          [1, 1.5],
          [0.75, 1.48],
          [0.745, 0],
        ],
        SILVER,
        40,
      );
      for (const x of [-6, -4.4, -2.8])
        K.turned(
          [x, 0, 0],
          [x + 0.12, 0, 0],
          [
            [0, 2.13],
            [0, 2.2],
            [1, 2.2],
            [1, 2.13],
          ],
          METAL,
          40,
        );
      for (const x of [0, 2.6, 5])
        K.turned(
          [x, 0, 0],
          [x + 0.1, 0, 0],
          [
            [0, 1.72],
            [0, 1.79],
            [1, 1.79],
            [1, 1.72],
          ],
          METAL,
          40,
        );
      // the open lid in front
      const lid = [unit([0.35, 0, 1]), [0, 1, 0]],
        mid = plus([6.5, 0, 1.75], lid[0], 1.6);
      K.tube(plus(mid, cross(...lid), -0.05), plus(mid, cross(...lid), 0.05), 1.58, SILVER, 36);
      for (const s of [-1, 1]) {
        K.wing(s * 2.7, s * 5.35, 7.1, 1, { x: -0.6, root: s * 1.7 });
        K.rod([-0.6, 0, s * 1.72], [-0.6, 0, s * 4.6], 0.05);
        K.dish([-0.6, 0, s * 4.6], [0, 0, s], 0.65, DISH, 0.2);
      }
      for (const a of [0.6, 1.4, 2.2, 3.4, 4.2, 5.2])
        K.box([-4.6, 2.12 * Math.cos(a), 2.12 * Math.sin(a)], [2.6, 0.9, 0.9], SILVER, [
          [1, 0, 0],
          [0, -Math.sin(a), Math.cos(a)],
          [0, Math.cos(a), Math.sin(a)],
        ]);
      K.tube([-7, 0, 0], [-6.6, 0, 0], 0.8, BLACK, 24);
    },
  ],
  webb: [
    0.0115,
    'sun',
    K => {
      // five sheets like a kite, a little apart, the lowest towards the Sun
      const rim = [
        [10.6, 0],
        [6.4, 5.4],
        [-0.6, 7.1],
        [-6.8, 5],
        [-10.4, 0.9],
        [-10.4, -0.9],
        [-6.8, -5],
        [-0.6, -7.1],
        [6.4, -5.4],
      ];
      for (let l = 0; l < 5; l++) {
        const k = 1 - 0.035 * l,
          z = -1.6 + 0.26 * l;
        rim.forEach((p, i) => {
          const q = rim[(i + 1) % rim.length],
            up = [p, q].map(v => Math.hypot(...v) * 0.02 * l);
          K.leaf([0, 0, z], [p[0] * k, p[1] * k, z + up[0]], [q[0] * k, q[1] * k, z + up[1]], SHIELD);
        });
      }
      for (const s of [-1, 1]) K.rod([0, 0, -1.9], [s * 10.4, 0, -1.7], 0.09, BLACK);
      K.rod([-0.6, -7, -1.7], [-0.6, 7, -1.7], 0.06, BLACK);
      K.box([0, 0, -2.5], [3, 3, 1.3], [SILVER, SILVER, SILVER, SILVER, BLACK, GOLD]);
      K.wing(-7.9, -2.2, 2.2, 5, { x: 0, z: -2.7, root: -1.5 });
      K.dish([1.2, 0.8, -3.3], [0, 0, -1], 0.35, DISH, 0.2);
      // the tower, the eighteen gold mirrors and the small one in front
      K.tube([-1.4, 0, -0.6], [-1.4, 0, 1.2], 0.55, BLACK, 12);
      K.box([-2.6, 0, 4], [2.1, 3, 3], BLACK);
      const R = 0.66,
        c = [-1, 0, 4.1];
      for (let q = -2; q <= 2; q++)
        for (let r = -2; r <= 2; r++) {
          if (Math.abs(q + r) > 2 || (!q && !r)) continue;
          const y = 1.5 * R * 1.02 * q,
            z = Math.sqrt(3) * R * 1.02 * (r + q / 2),
            bow = (y * y + z * z) / 32;
          K.turned(
            [c[0] + bow - 0.06, y, c[2] + z],
            [c[0] + bow, y, c[2] + z],
            [
              [0, 0],
              [0, R * 0.985],
              [1, R * 0.985],
              [1, 0],
            ],
            MIRROR,
            6,
          );
        }
      const tip = [c[0] + 7.2, 0, c[2]];
      K.tube(tip, plus(tip, [0.2, 0, 0]), 0.37, MIRROR, 24);
      for (const [y, z] of [
        [0, 3.5],
        [3, -2.4],
        [-3, -2.4],
      ])
        K.rod([c[0] + 0.3, y, c[2] + z], tip, 0.05, BLACK);
      K.tube([c[0], 0, c[2]], [c[0] + 1.1, 0, c[2]], 0.42, BLACK, 16, 0.3);
    },
  ],
  starlink: [
    0.0152,
    'earth',
    K => {
      K.box([0, 0, 0], [2.7, 4.1, 0.18], [METAL, METAL, METAL, METAL, SILVER, WHITE]);
      for (const [x, y] of [
        [-0.62, -1],
        [0.62, -1],
        [-0.62, 1],
        [0.62, 1],
      ])
        K.box([x, y, -0.13], [1.1, 1.7, 0.08], BACK);
      for (const s of [-1, 1]) {
        K.wing(s * 2.7, s * 15, 4, 14, { m: CELLS, root: s * 2, gap: 0.02 });
        K.box([s * 0.9, 0, 0.2], [0.35, 0.5, 0.25], BLACK);
      }
      K.dish([0, 0.2, -0.2], [0.3, 0, -1], 0.24, DISH, 0.2);
    },
  ],
  nav: [
    0.0089,
    'earth',
    K => {
      K.box([0, 0, 0], [2.4, 2, 1.9], [GOLD, GOLD, WHITE, WHITE, GOLD, SILVER]);
      for (let i = 0; i < 12; i++) {
        const a = (i / (i < 4 ? 4 : 8)) * 2 * Math.PI + (i < 4 ? 0.4 : 0),
          r = i < 4 ? 0.3 : 0.82;
        K.turned(
          [r * Math.cos(a), r * Math.sin(a), -0.95],
          [r * Math.cos(a), r * Math.sin(a), -1.75],
          [
            [0, 0.09],
            [0.9, 0.075],
            [1, 0],
          ],
          WHITE,
          10,
        );
      }
      K.tube([0.9, 0.7, 0.95], [0.9, 0.7, 1.6], 0.14, METAL, 12, 0.2);
      for (const s of [-1, 1]) K.wing(s * 1.9, s * 8.8, 2, 4, { root: s * 1 });
    },
  ],
  geo: [
    0.0176,
    'earth',
    K => {
      K.box([0, 0, 0], [2.3, 2.6, 4.6], [GOLD, GOLD, RADIATOR, RADIATOR, GOLD, SILVER]);
      for (const s of [-1, 1]) {
        K.wing(s * 3, s * 17.5, 2.7, 5, { root: s * 1.3 });
        K.rod([s * 1.15, 0, -1.6], [s * 2.6, 0, -2.1], 0.06);
        K.dish([s * 2.7, 0, -1.9], [-s * 0.34, 0, -1], 1.25, DISH, 0.16, CARBON);
      }
      K.dish([0, 0, -2.4], [0, 0, -1], 0.7, DISH, 0.2);
      K.tube([0.7, 0.8, -2.3], [0.7, 0.8, -3], 0.16, METAL, 12, 0.24);
      K.turned(
        [0, 0, 2.3],
        [0, 0, 3],
        [
          [0, 0.12],
          [0.3, 0.14],
          [1, 0.38],
          [1, 0.3],
          [0.3, 0.05],
        ],
        BLACK,
        20,
      );
    },
  ],
  watch: [
    0.0062,
    'earth',
    K => {
      K.box([0, 0, 0.3], [3.4, 1.7, 1.7], [SILVER, GOLD, RADIATOR, GOLD, GOLD, SILVER]);
      K.turned(
        [0.7, 0, -0.5],
        [0.7, 0, -1.9],
        [
          [0, 0.6],
          [1, 0.62],
          [1, 0.52],
          [0.2, 0.5],
          [0.2, 0],
        ],
        BLACK,
        28,
      );
      K.box([-0.9, 0.2, -0.8], [0.8, 0.9, 0.7], WHITE);
      K.tube([-1.7, 0, -0.5], [-1.7, 0, -1.2], 0.28, WHITE, 16);
      K.rod([1.7, 0.5, 0.9], [3, 0.6, 1.5], 0.03);
      K.wing(1.6, 6.1, 1.9, 3, { root: 0.8, x: -0.3, z: 0.3 });
      K.box([0.4, -0.95, 0.4], [1.2, 0.2, 0.9], BLACK);
    },
  ],
  scope: [
    0.0075,
    'sky',
    K => {
      K.turned(
        [-4.4, 0, 0],
        [5.4, 0, 0],
        [
          [0, 0],
          [0, 1.1],
          [0.02, 1.3],
          [0.34, 1.3],
          [0.36, 0.92],
          [1, 0.8],
          [1, 0.7],
          [0.8, 0.7],
          [0.8, 0],
        ],
        SILVER,
        32,
      );
      K.box([-2.6, 0, 0], [1.8, 2.9, 2.7], [SILVER, GOLD, GOLD, GOLD, SILVER, SILVER]);
      for (const s of [-1, 1]) K.wing(s * 2.6, s * 7.4, 2, 3, { x: -2.4, root: s * 1.3 });
      K.turned(
        [5.4, 0, 0.8],
        [6.4, 0, 1.8],
        [
          [0, 0.8],
          [0.04, 0.8],
          [0.04, 0],
        ],
        SILVER,
        24,
      );
    },
  ],
  box: [
    0.0022,
    'earth',
    K => {
      K.box([0, 0, 0], [0.9, 0.8, 1], [GOLD, SILVER, WHITE, GOLD, SILVER, WHITE]);
      K.box([0.1, 0.1, -0.56], [0.5, 0.45, 0.14], BLACK);
      K.rod([0.3, -0.3, -0.5], [0.4, -0.35, -1.1], 0.012);
      K.tube([-0.25, -0.2, 0.5], [-0.25, -0.2, 0.62], 0.12, BLACK, 14);
      for (const s of [-1, 1]) K.wing(s * 0.65, s * 2.15, 0.85, 2, { root: s * 0.4, gap: 0.03 });
    },
  ],
  cube: [
    0.00032,
    'earth',
    K => {
      K.box([0, 0, 0], [0.1, 0.1, 0.34], [CELLS, CELLS, METAL, CELLS, METAL, BLACK]);
      for (const s of [-1, 1]) K.wing(s * 0.055, s * 0.3, 0.2, 2, { root: s * 0.05, gap: 0.004 });
      for (const [x, y] of [
        [1, 1],
        [-1, -1],
      ])
        K.rod([0.04 * x, 0.04 * y, 0.17], [0.19 * x, 0.19 * y, 0.25], 0.0015);
    },
  ],
  globe: [0.0005, 'loose', K => K.ball([0, 0, 0], 0.5, METAL, 40)],
  soyuz: [0.0054, 'earth', K => soyuz(K, [3.6, 0, 0], [-1, 0, 0], [0, 1, 0])],
  dragon: [0.0045, 'earth', K => dragon(K, [4.2, 0, 0], [-1, 0, 0])],
  rocket: [
    0.0052,
    'loose',
    K => {
      K.turned(
        [-3.6, 0, 0],
        [3.8, 0, 0],
        [
          [0, 0.5],
          [0.05, 1.05],
          [0.14, 1.5],
          [0.2, 1.52],
          [0.88, 1.52],
          [0.97, 1],
          [1, 0],
        ],
        WHITE,
        40,
      );
      K.turned(
        [-1.2, 0, 0],
        [-0.4, 0, 0],
        [
          [0, 1.53],
          [0.02, 1.56],
          [0.98, 1.56],
          [1, 1.53],
        ],
        CARBON,
        40,
      );
      K.turned(
        [-3.5, 0, 0],
        [-5.1, 0, 0],
        [
          [0, 0.16],
          [0.18, 0.18],
          [0.5, 0.5],
          [1, 0.78],
          [0.97, 0.74],
          [0.5, 0.44],
          [0.18, 0.1],
        ],
        CARBON,
        32,
        true,
      );
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        K.ball([-3.1, 1.05 * Math.cos(a), 1.05 * Math.sin(a)], 0.34, i & 1 ? GOLD : METAL, 14);
      }
      K.turned(
        [3.4, 0, 0],
        [4, 0, 0],
        [
          [0, 0.9],
          [1, 0.6],
          [1, 0.52],
          [0, 0.8],
        ],
        METAL,
        32,
      );
    },
  ],
  piece: [
    0.0004,
    'loose',
    (K, rnd) => {
      // a torn plate with bent corners and a stump of what held it
      const p = Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * 2 * Math.PI + rnd() * 0.5,
          r = 0.18 + 0.22 * rnd();
        return [r * Math.cos(a), r * Math.sin(a) * 0.75, (rnd() - 0.5) * 0.18];
      });
      p.forEach((a, i) => K.leaf([0, 0, 0.03], a, p[(i + 1) % 7], i & 1 ? METAL : SILVER));
      K.rod([0.02, 0, 0], [0.1 + 0.1 * rnd(), 0.05, 0.16], 0.02);
      K.box([-0.08, 0.04, 0.05], [0.1, 0.07, 0.05], CARBON);
    },
  ],
  /* ---- those that went far ---- */
  voyager: [
    0.0125,
    'dish',
    K => {
      K.turned(
        [0, 0, -0.25],
        [0, 0, 0.22],
        [
          [0, 0],
          [0, 0.9],
          [1, 0.9],
          [1, 0],
        ],
        BLACK,
        10,
      );
      for (let i = 0; i < 10; i++) {
        const a = ((i + 0.5) / 10) * 2 * Math.PI;
        K.box([0.87 * Math.cos(a), 0.87 * Math.sin(a), -0.02], [0.03, 0.42, 0.4], i % 3 ? BLACK : WHITE, [
          [Math.cos(a), Math.sin(a), 0],
          [-Math.sin(a), Math.cos(a), 0],
          [0, 0, 1],
        ]);
      }
      // the golden record
      K.tube([0.905, 0, 0], [0.93, 0, 0], 0.15, MIRROR, 24);
      K.dish([0, 0, 0.32], [0, 0, 1], 1.83, DISH, 0.2);
      // power on one boom, instruments on the other, and a long thin one for the magnetic field
      K.truss([0.5, -0.7, -0.2], [1.1, -2.1, -0.4], 0.2, 5, METAL, 0.012);
      for (let i = 0; i < 3; i++) {
        const o = [1.15 + 0.28 * i, -2.2 - 0.58 * i, -0.42 - 0.05 * i],
          e = plus(o, unit([0.42, -0.9, -0.08]), 0.5);
        K.tube(o, e, 0.2, CARBON, 16);
      }
      K.truss([-0.5, 0.7, -0.1], [-1, 2.9, -0.2], 0.22, 8, METAL, 0.012);
      K.box([-1.05, 3.1, -0.2], [0.45, 0.4, 0.5], BLACK);
      K.tube([-0.8, 3.2, -0.45], [-0.8, 3.2, -1.2], 0.13, BLACK, 16);
      K.tube([-1.25, 3.2, -0.45], [-1.25, 3.2, -0.95], 0.09, WHITE, 16);
      K.box([-0.8, 1.9, -0.1], [0.25, 0.25, 0.25], GOLD);
      K.truss([-0.7, -0.5, 0], [-10.3, -6.7, -1.6], 0.16, 46, METAL, 0.006);
      for (const d of [
        [-0.5, 0.75, -0.6],
        [0.75, 0.5, -0.6],
      ])
        K.rod([0, 0, -0.3], plus([0, 0, -0.3], unit(d), 9.8), 0.008, METAL);
    },
  ],
  pioneer: [
    0.0035,
    'dish',
    K => {
      K.turned(
        [0, 0, -0.35],
        [0, 0, 0.05],
        [
          [0, 0],
          [0, 0.7],
          [1, 0.7],
          [1, 0],
        ],
        GOLD,
        6,
      );
      K.dish([0, 0, 0.1], [0, 0, 1], 1.37, DISH, 0.2);
      for (const a of [0.4, 2.5]) {
        const d = [Math.cos(a), Math.sin(a), 0];
        K.truss(plus([0, 0, -0.2], d, 0.6), plus([0, 0, -0.2], d, 2.6), 0.16, 6, METAL, 0.01);
        for (const s of [2.65, 3]) K.tube(plus([0, 0, -0.35], d, s), plus([0, 0, 0], d, s), 0.17, CARBON, 14);
      }
      K.rod([0, -0.6, -0.2], [0, -6.6, -0.2], 0.012);
      K.box([0, -6.6, -0.2], [0.12, 0.12, 0.12], WHITE);
    },
  ],
  newhorizons: [
    0.0021,
    'dish',
    K => {
      // a triangle in gold foil, the dish on top, the power source at one corner
      K.prism(
        [
          [1.1, -0.45],
          [1.1, 0.45],
          [-0.35, 1.3],
          [-0.9, 1.05],
          [-0.9, -1.05],
          [-0.35, -1.3],
        ],
        -0.7,
        0,
        GOLD,
      );
      K.dish([0, 0, 0.12], [0, 0, 1], 1.05, DISH, 0.2);
      K.tube([1.1, 0, -0.35], [2.2, 0, -0.35], 0.2, CARBON, 16);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 2 * Math.PI;
        K.sheet(
          [1.68, 0.26 * Math.cos(a), -0.35 + 0.26 * Math.sin(a)],
          [0.42, 0, 0],
          [0, 0.1 * Math.cos(a), 0.1 * Math.sin(a)],
          CARBON,
          CARBON,
          0.01,
        );
      }
      K.tube([-0.5, 1.2, -0.35], [-0.5, 1.55, -0.35], 0.16, BLACK, 16);
      K.box([-0.95, 0.5, -0.4], [0.2, 0.3, 0.3], SILVER);
      K.box([-0.95, -0.4, -0.35], [0.18, 0.35, 0.25], BLACK);
      for (const y of [-1, 1]) K.tube([0.2, y * 1.0, -0.7], [0.2, y * 1.0, -0.82], 0.05, METAL, 8);
    },
  ],
  parker: [
    0.0023,
    'sun',
    K => {
      // everything stands in the shadow of the white shield
      K.turned(
        [0, 0, -1.55],
        [0, 0, -1.43],
        [
          [0, 0],
          [0, 1.12],
          [0.3, 1.18],
          [1, 1.16],
          [1, 0],
        ],
        WHITE,
        48,
      );
      K.truss([0, 0, -1.43], [0, 0, -0.6], 1.2, 2, METAL, 0.02);
      K.turned(
        [0, 0, -0.6],
        [0, 0, 0.8],
        [
          [0, 0],
          [0, 0.55],
          [1, 0.55],
          [1, 0],
        ],
        SILVER,
        6,
      );
      for (let i = 0; i < 4; i++) {
        const a = ((i + 0.5) * Math.PI) / 2,
          d = [Math.cos(a), Math.sin(a), 0];
        K.sheet(
          plus([0, 0, -0.95], d, 0.66),
          [-0.42 * d[1], 0.42 * d[0], 0],
          [0.18 * d[0], 0.18 * d[1], 0.4],
          RADIATOR,
          RADIATOR,
          0.03,
        );
        K.rod(plus([0, 0, -1.3], d, 1.0), plus([0, 0, -1.9], d, 2.3), 0.012, METAL);
      }
      for (const s of [-1, 1]) K.sheet([0, s * 1.05, 0.05], [0.34, 0, 0], [0, 0.45, s * 0.5], BACK, CELLS, 0.03);
      K.dish([0.56, 0, 0.25], [1, 0, 0], 0.3, DISH, 0.2);
      K.rod([0, 0, 0.8], [0.1, 0, 2.2], 0.015, METAL);
      K.box([0.1, 0, 2.2], [0.1, 0.1, 0.1], GOLD);
    },
  ],
  juno: [
    0.0102,
    'dish',
    K => {
      K.turned(
        [0, 0, -1.1],
        [0, 0, 0.6],
        [
          [0, 0],
          [0, 1.1],
          [1, 1.1],
          [1, 0],
        ],
        GOLD,
        6,
      );
      K.box([0, 0, 0.75], [0.9, 0.9, 0.7], SILVER);
      K.dish([0, 0, 0.7], [0, 0, 1], 1.25, DISH, 0.2);
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * Math.PI) / 3,
          d = [Math.cos(a), Math.sin(a), 0],
          e = [-Math.sin(a), Math.cos(a), 0];
        K.rod(plus([0, 0, -0.2], d, 1), plus([0, 0, -0.2], d, 1.7), 0.08);
        for (let k = 0; k < (i ? 4 : 3); k++)
          K.sheet(
            plus([0, 0, -0.2], d, 2.75 + 2.14 * k),
            d.map(v => v * 1.04),
            e.map(v => v * (k ? 1.33 : 1.1)),
            CELLS,
            BACK,
            0.03,
          );
        if (!i) {
          K.box(plus([0, 0, -0.2], d, 8.4), [1.9, 0.35, 0.25], WHITE);
          for (const s of [7.9, 9.1]) K.box(plus([0, 0, 0.05], d, s), [0.22, 0.22, 0.2], GOLD);
        }
      }
      K.turned(
        [0.7, 0.7, -1.1],
        [0.7, 0.7, -1.6],
        [
          [0, 0.1],
          [1, 0.3],
          [1, 0.25],
          [0, 0.05],
        ],
        CARBON,
        16,
      );
    },
  ],
  clipper: [
    0.0153,
    'dish',
    K => {
      K.tube([0, 0, -2.6], [0, 0, 1.2], 0.85, GOLD, 24);
      K.box([0, 0, 1.5], [1.5, 1.5, 0.9], [SILVER, SILVER, GOLD, GOLD, GOLD, GOLD]);
      K.dish([0.95, 0, -0.6], [0.05, 0, 1], 0.4, DISH, 0.2);
      K.dish([0, 0, 2.05], [0, 0, 1], 1.5, DISH, 0.2);
      for (const s of [-1, 1]) {
        K.wing(s * 1.8, s * 15.2, 4.1, 5, { root: s * 0.8, z: -1.2 });
        K.rod([0, s * 5, -1.2], [8.6, s * 5, -1.2], 0.03, WHITE);
        K.rod([0, s * 5, -1.2], [-8.6, s * 5, -1.2], 0.03, WHITE);
      }
      K.rod([-0.8, 0, 1.2], [-8.8, 0, 2.4], 0.05, WHITE);
      K.turned(
        [0, 0, -2.6],
        [0, 0, -3.3],
        [
          [0, 0.12],
          [1, 0.35],
          [1, 0.3],
          [0, 0.06],
        ],
        CARBON,
        20,
      );
    },
  ],
  juice: [
    0.0136,
    'dish',
    K => {
      K.box([0, 0, 0], [2.4, 2.6, 2.8], [BLACK, CARBON, BLACK, BLACK, CARBON, BLACK]);
      K.dish([1.35, 0, 0], [0.4, 0, 1], 1.25, DISH, 0.18);
      for (const s of [-1, 1])
        K.turning(0, 0, () => {
          K.rod([0, s * 1.3, 0], [0, s * 2.6, 0], 0.08);
          for (let i = 0; i < 4; i++) K.sheet([0, s * (4 + 2.75 * i), 0], [1.2, 0, 0], [0, 1.33, 0], CELLS, BACK, 0.03);
          for (const e of [-1, 1])
            for (const k of [1, 2]) K.sheet([e * 2.48 * k, s * 6.75, 0], [1.2, 0, 0], [0, 1.33, 0], CELLS, BACK, 0.03);
        });
      K.rod([-1.2, 0.5, 1.3], [-8.5, 2, 6.5], 0.03, WHITE);
      K.rod([0.2, 0, -1.4], [8, 0, -1.6], 0.015);
      K.rod([-0.2, 0, -1.4], [-8, 0, -1.6], 0.015);
    },
  ],
  lucy: [
    0.0081,
    'dish',
    K => {
      K.box([0, 0, -0.4], [1.7, 1.5, 2], [GOLD, SILVER, GOLD, GOLD, SILVER, GOLD]);
      K.dish([0, 0, 0.72], [0, 0, 1], 1, DISH, 0.2);
      K.box([0.3, 0, -1.8], [0.9, 0.7, 0.7], [SILVER, SILVER, BLACK, SILVER, GOLD, BLACK]);
      K.tube([0.3, 0, -2.1], [0.3, 0, -2.5], 0.16, BLACK, 16);
      for (const s of [-1, 1])
        K.turning(0, 0, () => {
          K.rod([0, s * 0.7, 0], [0, s * 1.5, 0], 0.07);
          K.fan([0, s * 4.75, 0], 3.6, 10, CELLS, BACK);
        });
    },
  ],
  psyche: [
    0.0125,
    'dish',
    K => {
      K.box([0, 0, 0], [2.2, 2.4, 3.1], [GOLD, SILVER, RADIATOR, RADIATOR, GOLD, GOLD]);
      K.dish([1.35, 0, 0.4], [0.35, 0, 1], 1, DISH, 0.18);
      for (const s of [-1, 1])
        K.turning(0, 0, () => {
          K.rod([0, s * 1.2, 0], [0, s * 2.4, 0], 0.08);
          for (let i = 0; i < 3; i++) K.sheet([0, s * (3.95 + 3.05 * i), 0], [1.15, 0, 0], [0, 1.48, 0], CELLS, BACK, 0.03);
          for (const e of [-1, 1]) K.sheet([e * 2.4, s * 7, 0], [1.15, 0, 0], [0, 1.48, 0], CELLS, BACK, 0.03);
        });
      for (const s of [-1, 1])
        K.turned(
          [0.5 * s, 0, -1.55],
          [0.6 * s, 0, -1.8],
          [
            [0, 0.12],
            [1, 0.16],
            [1, 0.05],
          ],
          BLACK,
          20,
        );
      K.rod([-1.1, 0.4, 1.4], [-2.6, 0.6, 2.6], 0.03);
    },
  ],
  bepi: [
    0.0152,
    'sun',
    K => {
      // three craft on top of each other
      K.box([0, 0, -1.6], [3, 2.6, 1.7], [WHITE, WHITE, RADIATOR, RADIATOR, WHITE, SILVER]);
      K.box([0, 0, 0.2], [1.9, 1.8, 1.7], [WHITE, WHITE, RADIATOR, WHITE, WHITE, WHITE]);
      K.turned(
        [0, 0, 1.1],
        [0, 0, 2.3],
        [
          [0, 0.9],
          [1, 0.95],
          [1, 0],
        ],
        SILVER,
        8,
      );
      K.dish([1.05, 0, 0.4], [1, 0, 0.3], 0.55, DISH, 0.2, WHITE);
      for (const s of [-1, 1]) K.wing(s * 2, s * 15, 1.8, 5, { root: s * 1.3, z: -1.4 });
      K.wing(1.6, 5, 1.1, 3, { root: 0.9, z: 0.4 });
      for (const [x, y] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [-0.5, 0.5],
        [0.5, 0.5],
      ])
        K.turned(
          [x, y, -2.45],
          [x, y, -2.7],
          [
            [0, 0.1],
            [1, 0.15],
            [1, 0.04],
          ],
          BLACK,
          16,
        );
    },
  ],
  hera: [
    0.0058,
    'dish',
    K => {
      K.box([0, 0, 0], [1.7, 1.6, 1.8], [SILVER, SILVER, RADIATOR, RADIATOR, GOLD, SILVER]);
      K.dish([0, 0, 0.95], [0, 0, 1], 0.56, DISH, 0.2);
      for (const s of [-1, 1]) K.wing(s * 1.2, s * 5.75, 1.5, 3, { root: s * 0.8 });
      K.tube([0.5, 0.3, -0.9], [0.5, 0.3, -1.1], 0.12, BLACK, 16);
      K.tube([-0.3, 0.3, -0.9], [-0.3, 0.3, -1.05], 0.16, BLACK, 16);
    },
  ],
  osiris: [
    0.0036,
    'dish',
    K => {
      K.box([0, 0, -0.3], [2, 2, 1.5], [GOLD, SILVER, GOLD, GOLD, SILVER, GOLD]);
      K.dish([1.1, 0, -0.1], [0.3, 0, 1], 1.02, DISH, 0.2);
      for (const s of [-1, 1]) K.wing(s * 1.25, s * 3.35, 2, 1, { root: s * 0.9, z: 0.1 });
      const arm = [
        [-0.7, 0.4, -1.05],
        [-1.7, 0.4, -1.9],
        [-1.1, 0.4, -3],
      ];
      for (let i = 0; i < 2; i++) K.rod(arm[i], arm[i + 1], 0.035, WHITE);
      K.tube(arm[2], plus(arm[2], [0, 0, -0.16]), 0.16, METAL, 20);
      K.tube([0.5, -0.3, -1.05], [0.5, -0.3, -1.4], 0.12, BLACK, 16);
    },
  ],
  solo: [
    0.0091,
    'sun',
    K => {
      K.sheet([0, 0, -1.5], [1.55, 0, 0], [0, -1.2, 0], BLACK, SILVER, 0.3);
      K.box([0, 0, 0], [2.3, 1.8, 2.5], [SILVER, SILVER, RADIATOR, RADIATOR, GOLD, SILVER]);
      for (const s of [-1, 1]) K.wing(s * 1.6, s * 9, 1.3, 3, { root: s * 0.9, z: 0.6 });
      K.dish([1.3, 0, 0.9], [1, 0, 0.5], 0.55, DISH, 0.2);
      K.rod([0, 0, 1.25], [0.2, 0, 5.6], 0.03);
      for (const z of [3, 4.2, 5.6]) K.box([0.1, 0, z], [0.16, 0.16, 0.16], GOLD);
      for (const a of [0.8, 2.9, 5])
        K.rod([1.1 * Math.cos(a), 0.8 * Math.sin(a), -1.1], [6.4 * Math.cos(a), 6.2 * Math.sin(a), -1], 0.014);
    },
  ],
  stereo: [
    0.0034,
    'dish',
    K => {
      K.box([0, 0, 0], [1.1, 1.2, 2], [GOLD, GOLD, SILVER, SILVER, GOLD, GOLD]);
      for (const s of [-1, 1]) K.wing(s * 0.9, s * 3.25, 1.1, 2, { root: s * 0.6 });
      K.dish([0, 0, 1.05], [0, 0, 1], 0.55, DISH, 0.2);
      K.rod([0.5, 0, -0.9], [3.2, 0, -2.4], 0.02);
      K.box([-0.65, 0, 0.3], [0.3, 0.6, 0.9], SILVER);
    },
  ],
};
/** A Soyuz ship docked at p, pointing away along d, its wings along w. Progress looks nearly the same. */
function soyuz(K, p, d, w) {
  const at = t => plus(p, d, t);
  K.turned(
    p,
    at(7.2),
    [
      [0, 0.55],
      [0.03, 0.75],
      [0.07, 1.05],
      [0.2, 1.13],
      [0.31, 0.95],
      [0.34, 0.75],
      [0.37, 0.85],
      [0.62, 1.1],
      [0.64, 1.1],
      [0.96, 1.1],
      [1, 1.36],
      [1, 0.4],
    ],
    CLOTH,
    28,
    true,
  );
  K.turned(
    at(7.2),
    at(7.7),
    [
      [0, 0.2],
      [1, 0.42],
      [1, 0.34],
      [0, 0.1],
    ],
    CARBON,
    18,
  );
  const up = cross(d, w);
  for (const s of [-1, 1]) {
    K.rod(plus(at(6.2), w, s * 1), plus(at(6.2), w, s * 1.6), 0.05);
    for (let i = 0; i < 3; i++)
      K.sheet(
        plus(at(6.2), w, s * (2.15 + 1.12 * i)),
        d.map(v => v * 0.62),
        cross(up, d).map(v => v * 0.54),
        CELLS,
        BACK,
        0.03,
      );
  }
}
/** A Dragon capsule docked at p, pointing away along d. */
function dragon(K, p, d) {
  const at = t => plus(p, d, t),
    [x, y] = beside(d);
  K.turned(
    p,
    at(8.1),
    [
      [0, 0.6],
      [0.02, 0.8],
      [0.09, 1.05],
      [0.42, 1.95],
      [0.5, 2],
      [0.505, 1.85],
    ],
    WHITE,
    36,
    false,
  );
  K.turned(
    at(4.1),
    at(8.1),
    [
      [0, 1.85],
      [1, 1.85],
      [1, 1.78],
      [0.1, 1.78],
      [0.1, 0],
    ],
    WHITE,
    36,
  );
  // one half of the trunk is covered with solar cells
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * Math.PI,
      e = plus(
        x.map(v => v * Math.cos(a)),
        y,
        Math.sin(a),
      ),
      t = cross(d, e);
    K.sheet(
      plus(at(6.1), e, 1.87),
      d.map(v => v * 1.8),
      t.map(v => v * 0.31),
      CELLS,
      CELLS,
      0.02,
    );
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.78,
      e = plus(
        x.map(v => v * Math.cos(a)),
        y,
        Math.sin(a),
      );
    K.sheet(
      plus(at(7), e, 2.1),
      d.map(v => v * 0.8),
      e.map(v => v * 0.35),
      WHITE,
      WHITE,
      0.05,
    );
    K.tube(plus(at(1.2), e, 1.15), plus(at(1.6), e, 1.32), 0.14, BLACK, 10);
  }
}

/* ---------- light on it ---------- */
const POSE = `attribute vec4 sort; uniform float uTurn;
vec3 pose(vec3 p){
  if (sort.y < .5) return p;
  float c = cos(uTurn), s = sin(uTurn); vec2 q = p.xz - sort.zw;
  return vec3(c * q.x + s * q.y + sort.z, p.y, c * q.y - s * q.x + sort.w);
}`,
  VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
${POSE}
varying vec3 vN, vP; varying vec2 vQ; varying float vM;
void main(){
  vec3 p = pose(position); vN = pose(normal + vec3(sort.z, 0., sort.w) * sort.y) - vec3(sort.z, 0., sort.w) * sort.y; vP = p; vQ = uv; vM = sort.x;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
#include <logdepthbuf_vertex>
}`,
  FRAG = `#include <common>
#include <logdepthbuf_pars_fragment>
${COMMON}${NOISE}${SHADE}
uniform vec3 uSun, uLight, uEye, uGlow, uGlowDir; uniform float uFade, uGlowCos, uNight;
varying vec3 vN, vP; varying vec2 vQ; varying float vM;
// thin lines at whole numbers of x, w wide; they melt into an even tone when they get finer than a pixel
float line(float x, float w){ float f = fwidth(x), d = abs(fract(x - .5) - .5); return (1. - smoothstep(w, w + f * 1.4, d)) * min(1., 2.2 * w / max(f, 1e-6)); }
// crumpled foil: small flat faces, each looking somewhere else
vec3 crumple(vec3 p, float s, float k){
  vec3 q = p / s; q += .6 * vec3(noise(q * .7), noise(q * .7 + 9.), noise(q * .7 + 23.));
  vec3 a = hash33(floor(q)) - .5, b = hash33(floor(q * 2.3 + 7.)) - .5;
  return (a + .6 * b) * k * smoothstep(1.2, .2, fwidth(q.x) + fwidth(q.y) + fwidth(q.z));
}
void main(){
#include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(uEye - vP), a = vec3(.8), own = vec3(0.); vec2 q = vQ;
  float r = .6, k = 0., coat = 0., dirt = .5 + .5 * noise(vP * 1.7) * .7 + .15 * noise(vP * 9.);
  int m = int(vM + .5);
  if (m == 0) { a = mix(vec3(.84, .84, .82), vec3(.66, .65, .62), dirt * .5); float g = max(line(q.x / 1.15, .008), line(q.y / 1.42, .008)); a *= 1. - .38 * g; r = .55; coat = .02; }
  else if (m == 1) { a = vec3(1., .66, .27); k = 1.; r = .3; n = normalize(n + crumple(vP, .16, .55)); }
  else if (m == 2) { a = vec3(.86, .86, .88); k = .85; r = .34; n = normalize(n + crumple(vP, .22, .4)); a *= 1. - .3 * max(line(q.x / .9, .006), line(q.y / .9, .006)); }
  else if (m == 3) {
    vec2 c = q / vec2(.072, .14); float t = hash13(vec3(floor(c), 3.)) - .5;
    a = vec3(.012, .022, .075) * (1. + .5 * t) + vec3(.02, .0, .03) * hash13(vec3(floor(q / .9), 5.));
    a = mix(a, vec3(.34, .36, .4), .5 * max(line(c.x, .025), line(c.y, .015))); a = mix(a, vec3(.62), .8 * max(line(q.x / 1.02, .009), line(q.y / 1.02, .009))); r = .22; coat = .07; }
  else if (m == 4) { a = vec3(.028); r = .5; coat = .035; n = normalize(n + crumple(vP, .2, .12)); }
  else if (m == 5) { a = vec3(.42, .4, .37) * (1. - .35 * max(line(q.x / .5, .02), line(q.y / .5, .02))); r = .7; }
  else if (m == 6) { a = vec3(.6, .61, .63); k = .8; r = .42; }
  else if (m == 7) { a = vec3(.86, .86, .84) * (.95 + .05 * dirt); r = .5; coat = .03; }
  else if (m == 8) { a = vec3(1., .74, .32); k = 1.; r = .07; }
  else if (m == 9) { a = vec3(.78, .72, .84); k = .8; r = .26; n = normalize(n + .1 * vec3(noise(vP * vec3(.7, 3., 1.)), noise(vP * vec3(3., .7, 1.) + 5.), 0.)); }
  else if (m == 10) { a = vec3(.88, .89, .9) * (1. - .22 * max(line(q.x / .5, .02), line(q.y / 2.9, .008))); r = .4; coat = .04; }
  else if (m == 11) { float w = max(line(q.x / 1.3, .08), line(q.y / 1.3, .08)); a = mix(vec3(.02, .025, .03), vec3(.7), w); r = .1; coat = .06; own = vec3(1., .82, .55) * .05 * (1. - w); }
  else if (m == 12) {
    vec2 c = q / vec2(.4, .33); a = vec3(.06, .036, .05) * (1. + .35 * (hash13(vec3(floor(c), 1.)) - .5));
    a = mix(a, vec3(.36, .2, .1), .6 * max(line(c.x, .045), line(c.y, .05))); a = mix(a, vec3(.75, .5, .25), .55 * line(q.x / 4.4, .006)); r = .26; coat = .06; }
  else if (m == 13) { a = vec3(.6, .3, .09) * (1. - .35 * max(line(q.x / .4, .03), line(q.y / .4, .03))); r = .45; coat = .05; }
  else if (m == 14) { a = mix(vec3(.62, .62, .57), vec3(.45, .46, .42), dirt * .7); r = .8; n = normalize(n + crumple(vP, .3, .16)); a *= 1. - .3 * max(line(q.x / 1.4, .008), line(q.y / 1.9, .008)); }
  else { a = vec3(.075, .075, .08) * (.8 + .4 * dirt); r = .55; coat = .03; }
  if (dot(n, v) < 0.) n = normalize(n - 1.05 * dot(n, v) * v);
  vec3 face = normalize(vN), f0 = mix(vec3(coat), a, k), dull = a * (1. - k); if (dot(face, v) < 0.) face = -face;
  float nl = max(dot(n, uSun), 0.) * smoothstep(-.02, .06, dot(face, uSun)), nv = max(dot(n, v), .02);
  float lit = nl > 0. ? shade(vP, face) : 0.;
  vec3 h = normalize(uSun + v); float nh = max(dot(n, h), 0.), al = r * r, dd = nh * nh * (al * al - 1.) + 1.,
    D = al * al / (dd * dd), G = 1. / max(4. * mix(nl * nv, 1., .0) + al * (nl + nv), .02);
  vec3 F = f0 + (1. - f0) * pow(1. - max(dot(h, v), 0.), 5.);
  vec3 c = uLight * lit * (dull * nl + min(F * D * G * nl, vec3(24.)));
  // the planet below lights it too, and is mirrored in it
  vec3 R = reflect(-v, n); float w = .06 + .9 * r, seen = smoothstep(uGlowCos - w, uGlowCos + w * .7, dot(R, uGlowDir)), wide = 1. - uGlowCos;
  vec3 f = f0 + (max(vec3(1. - r), f0) - f0) * pow(1. - nv, 5.);
  float under = max(0., .5 + .5 * dot(n, uGlowDir)); under *= under;
  c += uGlow * (dull * under * min(1., wide * 1.4) + f * seen * min(1., wide * 6.));
  c += (dull + f * .6) * (.0035 + uNight * vec3(.8, .9, 1.) * (.55 + .45 * dot(n, v)) + .012 * uLight * max(0., dot(uSun, uSun) * .5 - .5 * dot(face, uSun))) + own;
  gl_FragColor = vec4(c * uFade, 1.);
}`;

const shapes = new Map(); // name and seed -> geometry, kept as long as the tab is open: they are small
function shapeOf(name, seed) {
  const key =
    name === 'piece' ? name + (Math.abs([...String(seed)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7)) % 6) : name;
  if (!shapes.has(key)) {
    const K = kit();
    MODELS[name][2](K, dice(key));
    shapes.set(key, lasting(K.done()));
  }
  return shapes.get(key);
}
/** Radius in km of a model, for the camera and for the point of light that it is from far. */
export const sizeOf = name => MODELS[name][0];

/**
 * A spacecraft that one can fly around. model: a name in MODELS. size: how much larger or smaller than the model (1).
 * update(f, place, sun, { up, along, lit, glow }): up: direction away from the planet below; along: direction of flight;
 * lit: how much of the Sun it sees (0 to 1); glow: { dir, cos, colour }, the light of the planet below. All of these can be left out.
 */
export function craftBody(U, { id = '', model = 'box', size = 1 } = {}) {
  const [, held] = MODELS[model],
    geometry = shapeOf(model, id),
    rnd = dice(id + ' craft'),
    group = new THREE.Group(),
    u = {
      ...U.u,
      uTurn: { value: 0 },
      uSun: { value: new THREE.Vector3(0, 0, 1) },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
      uEye: { value: new THREE.Vector3() },
      uGlow: { value: new THREE.Vector3() },
      uGlowDir: { value: new THREE.Vector3(0, 0, -1) },
      uGlowCos: { value: 1 },
      uFade: { value: 1 },
      uNight: { value: 0 }, // in the shadow of the Earth: the little light that eyes used to the dark would find there
    },
    shadow = sunShadow(U, geometry, { reach: geometry.userData.r, pose: POSE, u });
  Object.assign(u, shadow.uniforms);
  const mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }),
    ),
    axis = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
    start = new THREE.Quaternion().setFromEuler(new THREE.Euler(6 * rnd(), 6 * rnd(), 6 * rnd())),
    turns = 20 + 70 * rnd(), // seconds for a turn of something loose
    sky = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, (rnd() - 0.5) * 0.6).normalize(),
    [X, Y, Z, S, m, back, q] = [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Matrix4(),
      new THREE.Quaternion(),
      new THREE.Quaternion(),
    ],
    away = [0, 0, 0];
  mesh.scale.setScalar(size / 1000);
  mesh.frustumCulled = false;
  group.add(mesh);
  let shaded = -1e9;
  return {
    group,
    u,
    mesh,
    r: (geometry.userData.r * size) / 1000,
    held,
    update(f, place, sun = U.sun, { up, along, lit = 1, glow, fill = 0, face } = {}) {
      U.put(group, place);
      const { x, y, z } = group.position,
        D = Math.hypot(x, y, z);
      U.rel(sun.place, away);
      S.set(away[0] - x, away[1] - y, away[2] - z).normalize();
      if (held === 'loose') {
        mesh.quaternion.copy(start).premultiply(q.setFromAxisAngle(axis, ((f.t / 1000 / turns) % 1) * 2 * Math.PI));
      } else {
        if (held === 'sky') {
          // looks at some place in the sky, away from the Sun, with the wings where they get light
          X.copy(sky);
          if (X.dot(S) > 0.4) X.addScaledVector(S, -1.6 * X.dot(S)).normalize();
          Y.crossVectors(S, X).normalize();
          Z.crossVectors(X, Y);
        } else {
          if (held === 'sun') Z.copy(S).negate();
          else if (up) Z.set(up[0], up[1], up[2]).normalize();
          else Z.set(0, 0, 1);
          if (held === 'earth' && along) X.set(along[0], along[1], along[2]);
          else X.copy(S).cross(Z).cross(Z).negate();
          if (held === 'sun' && face) X.fromArray(face);
          else if (held === 'sun' || X.lengthSq() < 1e-9) X.crossVectors(Z, sky);
          X.addScaledVector(Z, -X.dot(Z)).normalize();
          Y.crossVectors(Z, X);
        }
        mesh.quaternion.setFromRotationMatrix(m.makeBasis(X, Y, Z));
      }
      back.copy(mesh.quaternion).invert();
      const s = u.uSun.value.copy(S).applyQuaternion(back);
      u.uTurn.value = Math.atan2(s.x, s.z);
      u.uLight.value.fromArray(sun.colour).multiplyScalar(lit);
      u.uNight.value = Math.max(0.17 * (1 - lit), fill);
      u.uEye.value
        .copy(group.position)
        .negate()
        .multiplyScalar(1000 / size)
        .applyQuaternion(back);
      if (glow) {
        u.uGlow.value.fromArray(glow.colour);
        u.uGlowDir.value.fromArray(glow.dir).applyQuaternion(back);
        u.uGlowCos.value = glow.cos;
      } else u.uGlow.value.set(0, 0, 0);
      // its own shadow is worked out only when one could see it
      const wide = (this.r / D) * f.px;
      if (wide > 12 && lit > 0 && f.now - shaded > (wide > 200 ? 0 : 200)) {
        shaded = f.now;
        shadow.draw(s, Math.min(1, (wide - 12) / 12));
      } else if (wide <= 12) shadow.draw(s, 0);
    },
    dispose() {
      shadow.dispose();
      mesh.material.dispose();
    },
  };
}
