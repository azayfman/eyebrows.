// Stars that nobody has catalogued: a galaxy is full of them, so they are generated, the same ones every time one comes by.
//
// Space is divided into cells. The number of a cell gives its stars: where they stand, how bright and how hot they are. Bright stars
// are rare and seen from far, faint ones are many and seen only from close by, so every step of brightness has cells of its own size
// ("shells"), as many around the camera as one can see that far. The graphics chip works all of it out from the number of a point;
// star() below does the same sums in JavaScript, for the stars one can fly to.
import * as THREE from '../../../vendor/three.mjs';
import { COMMON, HEAT, LAMP, SPOT } from '../glsl.js';
import { PC, place } from '../space.js';
import { VEIL, veilOf } from './cloud.js';

/**
 * from, to: brightness (absolute magnitude). rho: stars in a cubic parsec around the Sun. high: thickness of their layer in parsecs.
 * young: share that is as young as the arms. flat: cells are columns through the disc; without it they are cubes.
 */
const SHELLS = [
  { from: -4.5, to: -3, rho: 1e-6, high: 110, young: 0.9, flat: true },
  { from: -3, to: -2, rho: 2e-6, high: 140, young: 0.75, flat: true },
  { from: -2, to: -1, rho: 7e-6, high: 190, young: 0.5, flat: true },
  { from: -1, to: 0, rho: 3e-5, high: 250, young: 0.35, flat: true },
  { from: 0, to: 1, rho: 1.2e-4, young: 0.25 },
  { from: 1, to: 2, rho: 3.5e-4, young: 0.25 },
  { from: 2, to: 3, rho: 8e-4, young: 0.2 },
  { from: 3, to: 4.5, rho: 2.6e-3, young: 0.1 },
  { from: 4.5, to: 7, rho: 8e-3, young: 0.05 },
  { from: 7, to: 15, rho: 0.055, young: 0.02 },
];
const FILL = 0.6; // how many of the places in a cell are taken where stars are as many as around the Sun

const HASH = /* glsl */ `
uvec3 mix3(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 unit(uvec3 v){ return vec3(v >> 8u) / 16777216.; }`;
function mix3(x, y, z) {
  x = (Math.imul(x, 1664525) + 1013904223) | 0;
  y = (Math.imul(y, 1664525) + 1013904223) | 0;
  z = (Math.imul(z, 1664525) + 1013904223) | 0;
  x = (x + Math.imul(y, z)) | 0;
  y = (y + Math.imul(z, x)) | 0;
  z = (z + Math.imul(x, y)) | 0;
  x ^= x >>> 16;
  y ^= y >>> 16;
  z ^= z >>> 16;
  x = (x + Math.imul(y, z)) | 0;
  y = (y + Math.imul(z, x)) | 0;
  z = (z + Math.imul(x, y)) | 0;
  return [x, y, z];
}
const unit = v => (v >>> 8) / 16777216;

/** The temperature of a star from its brightness: young ones follow the row of blue stars, old ones are giants when they are bright. */
const TEMPER = /* glsl */ `
float temper(float m, float young, vec2 r){
  float blue = m < -2. ? mix(16000., 32000., r.y) : m < 1. ? mix(9500., 15000., r.y) : mix(7600., 9800., r.y);
  float red = m < -2. ? mix(3300., 4200., r.y) : mix(3700., 5000., r.y);
  if (m < 2.) return r.x < young ? blue : red;
  float t = clamp((m - 2.) / 12., 0., 1.); return mix(mix(7400., 5900., min(1., t * 5.)), 2700., smoothstep(.1, 1., t)) * (.94 + .12 * r.y); }`;
function temper(m, young, a, b) {
  const l = (x, y) => x + (y - x) * b;
  if (m < 2)
    return a < young
      ? m < -2
        ? l(16000, 32000)
        : m < 1
          ? l(9500, 15000)
          : l(7600, 9800)
      : m < -2
        ? l(3300, 4200)
        : l(3700, 5000);
  const t = Math.min(1, (m - 2) / 12),
    s = Math.min(1, Math.max(0, (t - 0.1) / 0.9)),
    warm = 7400 - 1500 * Math.min(1, t * 5);
  return (warm + (2700 - warm) * s * s * (3 - 2 * s)) * (0.94 + 0.12 * b);
}

/**
 * The stars of one galaxy.
 * id: goes into the ids of its stars. anchor: its middle. axes: THREE.Matrix3 from its axes (x and y in the disc, z up) to ours.
 * wide: radius of the disc in parsecs. density: GLSL "vec2 stars(vec3 p)", p in parsecs from the middle on the galaxy's axes: how many
 * old and young stars there are, compared with the surroundings of the Sun. It may read textures given in uniforms.
 * dens(x, y, z): the same in JavaScript, as [old, young]. dim: GLSL "float dim(vec3 eye, vec3 p)", magnitudes lost in dust (optional).
 * idle(eye, shell): true while nothing of a shell could be seen (optional).
 * hide: GLSL "bool hide(vec3 p, float m)" and gone(x, y, z, m) in JavaScript: true for a star that a catalogue has (optional).
 * Gives { mid, update(f), nearest(n), find(id) }.
 */
export function swarm(
  U,
  { id, anchor, axes, wide = 16000, density, uniforms = {}, dens, dim, hide, gone, idle, name = 'this galaxy' },
) {
  const mid = new THREE.Group(),
    limit = { high: 7.8, medium: 7, low: 6 }[U.q.name], // the faintest stars that are drawn for themselves
    back = axes.clone().transpose(),
    reach = m => 10 ** ((limit + 5 - m) / 5), // from how far a star of this brightness is still seen
    shared = {
      ...U.u,
      ...uniforms,
      toUs: { value: axes },
      uEyePc: { value: new THREE.Vector3() },
      ...veilOf(U),
      uNear: { value: 0 },
      uLimit: { value: limit },
      uCrowd: { value: 0 },
    },
    shells = [{ from: -9, to: -4.5, rho: 1.6e-7, high: 95, young: 0.95, flat: true, whole: true }, ...SHELLS].map((s, k) => {
      const r = reach(s.from),
        size = s.whole ? wide / 16 : r / 4,
        cells = [],
        n = s.whole ? 16 : 5,
        nz = s.flat ? 0 : n;
      for (let z = -nz; z <= nz; z++)
        for (let y = -n; y <= n; y++)
          for (let x = -n; x <= n; x++) {
            // the nearest corner of the cell must be within reach, wherever in its own cell the camera is
            const d = Math.hypot(...[x, y, z].map(v => Math.max(0, Math.abs(v) - 1)));
            if (s.whole ? Math.hypot(x + 0.5, y + 0.5) < 16.8 && x < 16 && y < 16 : d < 4) cells.push([x, y, z]);
          }
      const many = s.flat ? s.rho * 2 * s.high * size * size : s.rho * size ** 3,
        per = Math.max(3, Math.round((many / FILL) * (s.whole ? { high: 1, medium: 0.6, low: 0.35 }[U.q.name] : 1)));
      return { ...s, k, size, cells, per, r };
    });
  for (const s of shells) {
    // a cell for each instance would mean many small draws; so every point carries the number of its cell
    const w = Math.ceil(Math.sqrt(s.cells.length)),
      list = new Int32Array(w * w * 4);
    s.cells.forEach((c, i) => list.set(c, i * 4));
    const t = new THREE.DataTexture(list, w, w, THREE.RGBAIntegerFormat, THREE.IntType);
    t.internalFormat = 'RGBA32I';
    t.needsUpdate = true;
    const g = new THREE.BufferGeometry(),
      count = s.cells.length * s.per;
    g.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(count * 3), 3)); // only says how many points there are
    s.uniforms = {
      ...shared,
      uCells: { value: t },
      uBase: { value: new THREE.Vector3() },
      uPart: { value: new THREE.Vector3() },
    };
    s.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: s.uniforms,
        vertexShader: `precision highp isampler2D; precision highp sampler3D;
          ${COMMON}${LAMP}${HEAT}${HASH}${TEMPER}${VEIL}
          uniform isampler2D uCells; uniform vec3 uBase, uPart, uEyePc; uniform mat3 toUs; uniform float uNear, uLimit, uCrowd; varying vec3 vC;
          ${density}
          ${dim || 'float dim(vec3 eye, vec3 p){ return 0.; }'}
          ${hide || 'bool hide(vec3 p, float m){ return false; }'}
          void main(){
            gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vC = vec3(0.);
            int c = gl_VertexID / ${s.per}, i = gl_VertexID - c * ${s.per}, w = textureSize(uCells, 0).x;
            ivec3 at = texelFetch(uCells, ivec2(c % w, c / w), 0).xyz, cell = at + ivec3(uBase);
            uvec3 h = mix3(uvec3(cell + 32768) + uvec3(0u, ${s.k << 20}u, uint(i) << 16u)); vec3 r = unit(h); h = mix3(h); vec3 q = unit(h), k = unit(mix3(h));
            float m = ${s.from.toFixed(1)} + ${(s.to - s.from).toFixed(1)} * ${s.whole ? 'pow(r.z, .42)' : 'pow(r.z, .7)'};
            vec3 p = (vec3(at) - uPart + r) * ${s.size.toFixed(6)}; // from the camera
            ${s.flat ? `float up = (q.z < .5 ? -1. : 1.) * ${s.high.toFixed(1)} * -log(1. - .985 * fract(q.z * 2.)); p.z = up - uEyePc.z;` : 'p.z = (float(at.z) - uPart.z + k.z) * ' + s.size.toFixed(6) + ';'}
            float d = length(p); if (d < uNear) return;
            float b = m + 5. * log2(max(d, 1e-6)) * .30103 - 5.; ${s.whole ? '// from far away one sees whole groups of such stars as one light\n b -= 4. * smoothstep(2000., 40000., d);' : ''} if (b > uLimit + ${s.whole ? '4.' : '.8'}) return;
            vec3 g = p + uEyePc; vec2 n = stars(g); float young = n.y * ${s.young.toFixed(2)}, old = n.x * ${(1 - s.young).toFixed(2)};
            if (q.x > (young + old) * ${s.flat ? `${FILL} * exp(min(abs(up) / ${s.high.toFixed(1)}, 6.))` : FILL.toFixed(2)}) return;
            if (hide(g, m)) return;
            b += dim(uEyePc, g); ${s.whole ? '' : 'b += 3. * smoothstep(uLimit - .8, uLimit + .8, b) - uCrowd * smoothstep(2., 20., d);'}
            vec2 l = lamp(b); l.y *= steady(d); if (l.y <= 0.) return;
            vec4 to = projectionMatrix * vec4(mat3(viewMatrix) * (toUs * p), 1.); l.y *= veil(to, d);
            vC = heat(temper(m, young / max(young + old, 1e-6), k.xy)) * l.y; gl_PointSize = l.x; gl_Position = to;
          }`,
        fragmentShader: `${SPOT} varying vec3 vC; void main(){ gl_FragColor = vec4(vC * spot(gl_PointCoord), 1.); }`,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    s.points.frustumCulled = false;
    s.points.renderOrder = -10;
    mid.add(s.points);
  }

  /** One star, by shell, cell and number: its place in parsecs from the middle on the galaxy's axes, or null where none is. */
  function star(k, x, y, z, i) {
    const s = shells[k];
    if (!s || i >= s.per) return null;
    const h = mix3(x + 32768, (y + 32768 + (k << 20)) | 0, (z + 32768 + (i << 16)) | 0),
      r = h.map(unit),
      h2 = mix3(...h),
      q = h2.map(unit),
      e = mix3(...h2).map(unit),
      m = s.from + (s.to - s.from) * r[2] ** (s.whole ? 0.42 : 0.7),
      px = (x + r[0]) * s.size,
      py = (y + r[1]) * s.size,
      up = (q[2] < 0.5 ? -1 : 1) * (s.high || 0) * -Math.log(1 - 0.985 * ((q[2] * 2) % 1)),
      pz = s.flat ? up : (z + e[2]) * s.size,
      [o, yo] = dens(px, py, pz),
      young = yo * s.young,
      old = o * (1 - s.young);
    if (q[0] > (young + old) * FILL * (s.flat ? Math.exp(Math.min(Math.abs(up) / s.high, 6)) : 1) || gone?.(px, py, pz, m))
      return null;
    const teff = temper(m, young / Math.max(young + old, 1e-6), e[0], e[1]),
      t = Math.log10(teff) - 4,
      whole = m - 8.499 * t ** 4 + 13.421 * t ** 3 - 8.131 * t * t - 3.901 * t - 0.438, // with the light that eyes do not see (Reed 1998)
      lum = 10 ** (0.4 * (4.74 - whole));
    return { p: [px, py, pz], m, teff, lum, r: 695700 * Math.sqrt(lum) * (5772 / teff) ** 2, seed: h[0] >>> 0 };
  }

  const to = axes.elements,
    ours = p => [0, 1, 2].map(i => to[i] * p[0] + to[3 + i] * p[1] + to[6 + i] * p[2] + anchor.at[i]),
    made = new Map(); // items that somebody asked for, so that one star stays one object
  function item(key, s) {
    if (made.has(key)) return made.get(key);
    const at = place(U.anchor(key, ours(s.p))),
      size = s.r / 695700,
      kind = s.teff > 9500 ? 'blue' : s.teff > 7300 ? 'white' : s.teff > 5300 ? 'yellow' : s.teff > 3900 ? 'orange' : 'red',
      it = {
        id: key,
        name: `Star ${(s.seed % 46656).toString(36).toUpperCase().padStart(3, '0')}-${((s.seed >>> 16) % 1296).toString(36).toUpperCase().padStart(2, '0')}`,
        kind: 'star',
        rank: 5,
        at: () => at,
        r: s.r,
        seed: s.seed,
        teff: s.teff,
        m: s.m,
        text: `A ${kind} star that no catalogue has.`,
        facts: [
          ['Temperature', `about ${(Math.round((s.teff - 273) / 100) * 100).toLocaleString('en-US')} °C`],
          ['Size', `${size >= 10 ? Math.round(size) : size.toPrecision(2)} times the Sun`],
          [
            'Light',
            `${+s.lum.toPrecision(2) >= 100 ? Math.round(+s.lum.toPrecision(2)).toLocaleString('en-US') : +s.lum.toPrecision(2)} times the Sun`,
          ],
        ],
        made: `This star is generated. Only a small part of the stars in ${name} is catalogued; as many as are known to be here, of the kinds that are known to be here, fill the rest.`,
      };
    if (made.size > 4000) made.clear();
    made.set(key, it);
    return it;
  }
  const eye = [0, 0, 0],
    list = [];
  let when = 0;
  return {
    mid,
    count: shells.reduce((n, s) => n + s.cells.length * s.per, 0),
    /** eye: where the camera is, in parsecs from the galaxy's middle on its axes. */
    update() {
      const p = [0, 1, 2].map(i => U.cam.at.a.at[i] - anchor.at[i] + U.cam.at.p[i] / PC),
        b = back.elements;
      for (let i = 0; i < 3; i++) eye[i] = b[i] * p[0] + b[3 + i] * p[1] + b[6 + i] * p[2];
      const far = Math.hypot(...eye);
      mid.visible = far < wide * 60;
      if (!mid.visible) return;
      shared.uEyePc.value.set(...eye);
      // the sixteen closest are drawn by look/starfield.js, up to the distance it gives in nearStars
      shared.uNear.value = Math.min(U.nearStars || 0, (list[Math.min(15, list.length - 1)]?.d || 0) * 1.0005);
      // No more stars than there are places in the cells can be drawn. Where it is more crowded, close to the middle, each stands for several
      const [old, young] = dens(...eye);
      shared.uCrowd.value = Math.min(2.6, Math.max(0, 1.5 * Math.log2(Math.max(1e-6, (0.75 * old + 0.25 * young) * FILL))));
      for (const s of shells) {
        s.points.visible = s.whole || (Math.hypot(eye[0], eye[1]) < wide * 1.3 + s.r && Math.abs(eye[2]) < 1500 + s.r);
        if (idle?.(eye, s)) s.points.visible = false;
        if (!s.points.visible) continue;
        for (let i = 0; i < 3; i++) {
          const c = s.whole ? 0 : Math.floor(eye[i] / s.size);
          s.uniforms.uBase.value.setComponent(i, s.flat && i === 2 ? 0 : c);
          s.uniforms.uPart.value.setComponent(i, eye[i] / s.size - c);
        }
      }
    },
    /** The closest n stars, each { id, place, km, m, teff, r, lum, seed, item }. Worked out at most four times a second. */
    nearest(n = 16) {
      const now = performance.now();
      if (now - when > 250 || !list.length) {
        when = now;
        list.length = 0;
        // the faint and many first: then the bright ones have to be looked at only when they could be closer
        for (const s of shells.toReversed()) {
          if (s.whole || !s.points.visible || !mid.visible) continue;
          const c = eye.map((v, i) => (s.flat && i === 2 ? 0 : Math.floor(v / s.size))),
            part = eye.map((v, i) => v / s.size - c[i]);
          // a neighbouring cell counts only when the camera is close to it and nothing closer is known
          const worst = list.length >= n ? list[n - 1].d : Infinity,
            side = (v, i) => (v === 0 || (i === 2 && s.flat) ? 0 : v < 0 ? part[i] : 1 - part[i]) * s.size,
            z = s.flat ? [0] : [-1, 0, 1];
          for (const dz of z)
            for (let dy = -1; dy < 2; dy++)
              for (let dx = -1; dx < 2; dx++) {
                if (Math.hypot(side(dx, 0), side(dy, 1), side(dz, 2)) > Math.min(worst, s.size * 0.5)) continue;
                for (let i = 0; i < s.per; i++) {
                  const t = star(s.k, c[0] + dx, c[1] + dy, c[2] + dz, i);
                  if (t)
                    list.push({
                      ...t,
                      d: Math.hypot(t.p[0] - eye[0], t.p[1] - eye[1], t.p[2] - eye[2]),
                      id: `gen:${id}:${s.k}:${c[0] + dx}:${c[1] + dy}:${c[2] + dz}:${i}`,
                    });
                }
              }
          list.sort((a, b) => a.d - b.d).splice(64);
        }
        for (const t of list.slice(0, n)) {
          t.item = item(t.id, t);
          t.place = t.item.at();
        }
      }
      for (const t of list.slice(0, n)) if (t.place) t.km = U.away(t.place);
      return list.slice(0, n).filter(t => t.place);
    },
    /** The item of a star by its id, or null. */
    find(key) {
      const w = String(key).split(':');
      if (w[0] !== 'gen' || w[1] !== id || w.length !== 7) return null;
      if (made.has(key)) return made.get(key);
      const s = star(...w.slice(2).map(Number));
      return s ? item(key, s) : null;
    },
    dispose() {
      for (const s of shells) {
        s.points.geometry.dispose();
        s.points.material.dispose();
        s.uniforms.uCells.value.dispose();
      }
    },
  };
}
