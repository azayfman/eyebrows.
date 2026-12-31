// The shape of a planet up close: a ball made of six squares, each divided further where one is near, with real heights and, below what the
// maps show, made up ones. The same made up ground is worked out here (for the shape) and in the shader (for its light), see DETAIL.
import * as THREE from '../../../vendor/three.mjs';

/* ---- made up ground ---- */
// Steps of size: the first is `top` km wide, each next one half as wide. Lattices repeat after 256 cells of the first step for the first six
// steps, and after 4 cells of the first one for the finer ones, so that a shader can count inside one period without losing digits.
export const SPLIT = 6;
const hash = (x, y, z) => {
    let n = Math.imul(x, 1597334673) ^ Math.imul(y, 3812015801) ^ Math.imul(z, 2798796415);
    n = Math.imul(n ^ (n >>> 15), 1597334673);
    n = Math.imul(n ^ (n >>> 13), 3812015801);
    return n ^ (n >>> 16);
  },
  one = (x, y, z) => (hash(x, y, z) >>> 8) / 8388607.5 - 1;
function lump(x, y, z, mask) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z),
    f = t => t * t * t * (t * (t * 6 - 15) + 10),
    u = f(x - ix),
    v = f(y - iy),
    w = f(z - iz),
    X = ix & mask,
    Y = iy & mask,
    Z = iz & mask,
    X1 = (ix + 1) & mask,
    Y1 = (iy + 1) & mask,
    Z1 = (iz + 1) & mask,
    m = (a, b, t) => a + (b - a) * t;
  return m(
    m(m(one(X, Y, Z), one(X1, Y, Z), u), m(one(X, Y1, Z), one(X1, Y1, Z), u), v),
    m(m(one(X, Y, Z1), one(X1, Y, Z1), u), m(one(X, Y1, Z1), one(X1, Y1, Z1), u), v),
    w,
  );
}
function pit(x, y, z, mask, share) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z),
    n = hash((ix & mask) + 7, (iy & mask) + 13, (iz & mask) + 29);
  if ((n & 255) / 255 > share) return 0;
  const k = 0.12 + (((n >>> 8) & 255) / 255) * 0.2,
    q = i => 0.34 + (((n >>> i) & 127) / 127) * 0.32,
    d = Math.hypot(x - ix - q(16), y - iy - q(22), z - iz - q(25)) / k;
  if (d > 1.5) return 0;
  return k * (d < 1 ? 0.45 * (d * d - 1) + 0.12 * d ** 6 : 0.12 * (1 - (d - 1) * 2) ** 2);
}
/** Height in km of the made up ground at a point (km, from the middle of the body), as fine as `cell` km. o: { top, rough, pits, share }. */
export function madeUp(x, y, z, o, cell) {
  let s = o.top,
    h = 0;
  for (let i = 0; i < 14 && s > cell; i++, s /= 2) {
    const mask = i < SPLIT ? (256 << i) - 1 : (4 << i) - 1,
      k = Math.min(1, Math.max(0, (s / cell - 1) / 1));
    h +=
      k *
      s *
      (o.rough * lump(x / s, y / s, z / s, mask) +
        (o.pits ? o.pits * pit(x / s + 0.37, y / s + 0.61, z / s + 0.17, mask, o.share) : 0));
  }
  return h;
}

/** The same for shaders: detail(q1, q2, pixel, seen, …) gives how the ground slopes (xyz) and how high it is, in parts of the step (w). */
export const DETAIL = /* glsl */ `
uniform vec4 uMade; // widest step in km, roughness, depth of pits, share of cells with a pit
uint hash3(ivec3 p){ uvec3 q = uvec3(p) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = q.x ^ q.y ^ q.z; n = (n ^ (n >> 15)) * 1597334673u; n = (n ^ (n >> 13)) * 3812015801u; return n ^ (n >> 16); }
float one3(ivec3 p){ return float(hash3(p) >> 8) / 8388607.5 - 1.; }
vec4 lump(vec3 x, int mask){
  ivec3 i = ivec3(floor(x)), a = i & mask, b = (i + 1) & mask; vec3 f = fract(x), u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
  float a0 = one3(a), b0 = one3(ivec3(b.x, a.yz)), c0 = one3(ivec3(a.x, b.y, a.z)), d0 = one3(ivec3(b.xy, a.z)),
    e0 = one3(ivec3(a.xy, b.z)), f0 = one3(ivec3(b.x, a.y, b.z)), g0 = one3(ivec3(a.x, b.yz)), h0 = one3(b);
  float k1 = b0-a0, k2 = c0-a0, k3 = e0-a0, k4 = a0-b0-c0+d0, k5 = a0-c0-e0+g0, k6 = a0-b0-e0+f0, k7 = -a0+b0+c0-d0+e0-f0-g0+h0;
  return vec4(du * vec3(k1 + k4*u.y + k6*u.z + k7*u.y*u.z, k2 + k5*u.z + k4*u.x + k7*u.z*u.x, k3 + k6*u.x + k5*u.y + k7*u.x*u.y),
    a0 + k1*u.x + k2*u.y + k3*u.z + k4*u.x*u.y + k5*u.y*u.z + k6*u.z*u.x + k7*u.x*u.y*u.z);
}
vec4 pit(vec3 x, int mask, float share){
  ivec3 i = ivec3(floor(x)); uint n = hash3((i & mask) + ivec3(7, 13, 29)); if (float(n & 255u) / 255. > share) return vec4(0.);
  float k = .12 + float((n >> 8) & 255u) / 255. * .2; vec3 c = .34 + vec3(uvec3(n >> 16, n >> 22, n >> 25) & 127u) / 127. * .32, v = (fract(x) - c) / k; float d = length(v);
  if (d > 1.5) return vec4(0.);
  float h = d < 1. ? .45 * (d*d - 1.) + .12 * d*d*d*d*d*d : .12 * (3. - 2. * d) * (3. - 2. * d), g = d < 1. ? .9 * d + .72 * d*d*d*d*d : -.48 * (3. - 2. * d);
  return vec4(v / max(d, 1e-4) * g, h * k);
}
// q1, q2: the point in km inside the long and the short period. pixel: km that a drawn pixel covers. seen: km of a texel of the map, below which detail is needed
vec4 detail(vec3 q1, vec3 q2, float pixel, float seen){
  vec4 sum = vec4(0.); float s = uMade.x, total = 0.;
  for (int i = 0; i < DETAIL_STEPS; i++, s *= .5) {
    float k = smoothstep(1.6 * pixel, 4. * pixel, s) * (1. - smoothstep(3. * seen, 9. * seen, s)); if (s < 1.6 * pixel) break; if (k <= 0.) continue;
    int mask = i < ${SPLIT} ? (256 << i) - 1 : (4 << i) - 1; vec3 q = (i < ${SPLIT} ? q1 : q2) / s;
    vec4 a = lump(q, mask) * uMade.y; // a pit is a small part of its cell: it shows only once it is some pixels wide, or it would be a dot
    float wide = smoothstep(8. * pixel, 20. * pixel, s) * uMade.z; if (wide > 0.) a += pit(q + vec3(.37, .61, .17), mask, uMade.w) * wide * .8;
    sum += a * k; total += k;
  }
  sum.w /= max(1., sqrt(total)) * max(uMade.y, .02); return sum;
}
`;

/* ---- the ball ---- */
const FACES = [
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [-1, 0, 0],
    [0, -1, 0],
    [0, 0, 1],
  ],
  [
    [0, 1, 0],
    [-1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [0, 1, 0],
    [-1, 0, 0],
  ],
  [
    [0, 0, -1],
    [0, 1, 0],
    [1, 0, 0],
  ],
];
const shapes = new Map();
/** Triangles of a square of n by n fields with a hem that hangs down, so that no gaps show between fine and coarse neighbours. */
function triangles(n) {
  if (shapes.has(n)) return shapes.get(n);
  const m = n + 3,
    at = (x, y) => y * m + x,
    list = [];
  for (let y = 0; y < n + 2; y++)
    for (let x = 0; x < n + 2; x++) {
      const [a, b, c, d] = [at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)];
      list.push(a, b, d, a, d, c);
    }
  const index = new THREE.BufferAttribute(new Uint16Array(list), 1);
  shapes.set(n, index);
  return index;
}

/**
 * o: { a, b, c: half widths of the ball in km (b: the other one at the equator, where a body is egg-shaped), height(n) -> km above it for a direction on the map [x, y, z],
 * finest: smallest distance between two corners in km, or 0 for a smooth ball, most: highest ground in km }.
 * Gives { group, update(eye, f), spot(n) }. eye: the camera in km from the middle, on the axes of the body. material: for all pieces.
 */
export function makeGround(U, o, material, each) {
  const { a, b = a, c, height } = o,
    N = U.q.seg >= 160 ? 32 : 24,
    group = new THREE.Group(),
    free = [],
    roots = [],
    index = triangles(N),
    /** The point of the ground for a direction on the map: the direction is square to the smooth ball there, as on a map of the Earth. */
    spot = (n, h) => {
      const k = 1 / Math.sqrt(a * a * n[0] * n[0] + b * b * n[1] * n[1] + c * c * n[2] * n[2]);
      return [n[0] * (a * a * k + h), n[1] * (b * b * k + h), n[2] * (c * c * k + h)];
    },
    toward = (face, s, t) => {
      const [A, B, C] = FACES[face],
        u = Math.tan((s * Math.PI) / 4),
        v = Math.tan((t * Math.PI) / 4),
        l = 1 / Math.sqrt(1 + u * u + v * v);
      return [(A[0] + B[0] * u + C[0] * v) * l, (A[1] + B[1] * u + C[1] * v) * l, (A[2] + B[2] * u + C[2] * v) * l];
    };
  class Piece {
    constructor(face, level, x, y, up) {
      Object.assign(this, { face, level, x, y, up, kids: null, mesh: null });
      const w = 2 / 2 ** level;
      this.s = -1 + x * w;
      this.t = -1 + y * w;
      this.w = w;
      const n = toward(face, this.s + w / 2, this.t + w / 2);
      this.n = n;
      this.at = spot(n, 0);
      this.size = (a * Math.PI) / 2 / 2 ** level;
    }
    build() {
      const m = N + 3,
        g = new THREE.BufferGeometry(),
        pos = new Float32Array(m * m * 3),
        dir = new Float32Array(m * m * 3),
        cell = this.size / N,
        // what is seen through has no hem: it would show as a bright seam
        hem = o.sheer ? 0 : Math.max(this.size * 0.012, cell * 0.6) + (this.level < 3 ? a * 1e-4 : 0);
      let i = 0,
        far = 0;
      for (let y = -1; y <= N + 1; y++)
        for (let x = -1; x <= N + 1; x++) {
          const u = Math.min(N, Math.max(0, x)),
            v = Math.min(N, Math.max(0, y)),
            n = toward(this.face, this.s + (u / N) * this.w, this.t + (v / N) * this.w),
            h = (height ? height(n, cell) : 0) - (u === x && v === y ? 0 : hem),
            p = spot(n, h);
          for (let k = 0; k < 3; k++) {
            pos[i + k] = p[k] - this.at[k];
            dir[i + k] = n[k];
          }
          far = Math.max(far, Math.hypot(pos[i], pos[i + 1], pos[i + 2]));
          i += 3;
        }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('dir', new THREE.BufferAttribute(dir, 3));
      g.setIndex(index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), far);
      this.far = far;
      const mesh = free.pop() || new THREE.Mesh();
      mesh.geometry = g;
      mesh.material = material;
      mesh.position.set(...this.at);
      mesh.piece = this;
      mesh.visible = false;
      mesh.onBeforeRender = () => {
        each(this, material.uniforms);
        material.uniformsNeedUpdate = true;
      };
      group.add(mesh);
      this.mesh = mesh;
      made--;
    }
    drop() {
      if (this.kids) this.kids.forEach(k => k.drop());
      this.kids = null;
      if (!this.mesh) return;
      group.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.geometry = null;
      free.push(this.mesh);
      this.mesh = null;
    }
    hide() {
      if (this.mesh) this.mesh.visible = false;
      this.kids?.forEach(k => k.hide());
    }
    /** Shows this piece or its parts. Gives whether the whole of its place is covered. */
    show(eye, reach, low) {
      const dx = eye[0] - this.at[0],
        dy = eye[1] - this.at[1],
        dz = eye[2] - this.at[2],
        away = Math.hypot(dx, dy, dz),
        near = Math.max(low, away - this.size * 0.72);
      // behind the horizon: not drawn, and not divided further
      const over =
        this.level > 1 && dx * this.n[0] + dy * this.n[1] + dz * this.n[2] < -this.size * 0.8 - o.most * 2 && away > reach;
      const more = !over && this.size / N > o.finest && near < this.size * o.split;
      if (more) {
        if (!this.kids)
          this.kids = [0, 1, 2, 3].map(
            i => new Piece(this.face, this.level + 1, this.x * 2 + (i & 1), this.y * 2 + (i >> 1), this),
          );
        let all = true;
        for (const k of this.kids)
          if (!k.mesh) {
            if (made > 0) k.build();
            else all = false;
          }
        if (all) {
          if (this.mesh) this.mesh.visible = false;
          for (const k of this.kids) k.show(eye, reach, low);
          this.idle = 0;
          return;
        }
        waiting = true;
      } else if (this.kids && ++this.idle > 90) {
        this.kids.forEach(k => k.drop());
        this.kids = null;
      }
      this.kids?.forEach(k => k.hide());
      if (this.mesh) this.mesh.visible = !over;
    }
  }
  let made = 6,
    waiting = false;
  for (let i = 0; i < 6; i++) {
    const p = new Piece(i, 0, 0, 0, null);
    p.build();
    roots.push(p);
  }
  return {
    group,
    spot,
    /** eye: see above. low: km to the closest ground. */
    update(eye, low, f) {
      made = f.settle ? 1e9 : U.q.name === 'high' ? 4 : 2;
      waiting = false;
      // how far the horizon is, with some room for mountains
      const r = Math.min(a, b, c),
        reach = Math.sqrt(Math.max(0, (r + low) ** 2 - r * r)) + Math.sqrt(2 * r * (o.most + 0.01));
      for (const p of roots) p.show(eye, reach, low);
      if (waiting) U.wake(300);
      return !waiting;
    },
    /** Works the shape out anew, after better heights have come. */
    again() {
      made = 1e9;
      for (const p of roots) {
        p.drop();
        p.build();
      }
    },
    count: () => group.children.filter(m => m.visible).length,
    dispose() {
      roots.forEach(p => p.drop());
    },
  };
}
