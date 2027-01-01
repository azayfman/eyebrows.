// What surrounds a black hole farther out: the wide part of the disc, the two jets, and the gas that a star beside it loses.
import * as THREE from '../../../vendor/three.mjs';
import { dice } from '../glsl.js';
import { lasting } from '../kept.js';
import { SOFT, noiseBlock } from './noise-block.js';

const GLOW = /* glsl */ `
vec3 glowing(float k){ // colour of a glowing body without its strength
  float t = clamp(k, 900., 30000.) / 100.; vec3 c;
  c.r = t <= 66. ? 1. : clamp(1.2929362 * pow(t - 60., -.1332047592), 0., 1.);
  c.g = t <= 66. ? clamp(.39008158 * log(t) - .63184144, 0., 1.) : clamp(1.1298909 * pow(t - 60., -.0755148492), 0., 1.);
  c.b = t >= 66. ? 1. : t <= 19. ? 0. : clamp(.54320679 * log(t - 10.) - 1.19625409, 0., 1.);
  return c * c * c;
}`;
const FLAT = /* glsl */ `#include <common>
  #include <logdepthbuf_pars_vertex>`,
  END = /* glsl */ `#include <logdepthbuf_vertex>`;

const grids = new Map();
/** A strip of n by m cells: x and y from 0 to 1. */
function grid(n, m) {
  const id = n + ' ' + m;
  if (grids.has(id)) return grids.get(id);
  const at = [],
    idx = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) at.push(i / n, j / m, 0);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const k = i * (m + 1) + j;
      idx.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2);
    }
  const g = lasting(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(idx);
  grids.set(id, g);
  return g;
}
const mesh = (geometry, o, order) => {
  const m = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      ...o,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = order;
  return m;
};

/**
 * The wide, cooler part of a disc. in_: where it takes over from the disc close to the hole, out: its edge, in km. axis, a1, a2: unit vectors.
 * Gives { mesh, set(rel, light) }. rel: from the camera to the middle.
 */
export function wideDisc(U, { inner, outer, axis, a1, a2, kelvin, id }) {
  const uniforms = {
      uTime: U.u.uTime,
      uNoise: { value: noiseBlock() },
      uPx: U.u.uPx,
      rel: { value: new THREE.Vector3() },
      A: { value: a1 },
      B: { value: a2 },
      N: { value: axis },
      span: { value: new THREE.Vector4(inner, outer, Math.log(outer / inner), kelvin) },
      light: { value: 1 },
      seed: { value: dice('wide ' + id)() * 50 },
    },
    m = mesh(
      grid(56, 128),
      {
        uniforms,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        premultipliedAlpha: true,
        vertexShader: `${FLAT}
          uniform vec3 rel, A, B; uniform vec4 span; varying vec3 v; varying vec2 q; varying float vl;
          void main(){ float lr = position.x * span.z; vl = lr; float a = position.y * PI2; q = vec2(cos(a), sin(a)); v = rel + (A * q.x + B * q.y) * span.x * exp(lr);
            gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
            ${END}
            gl_Position /= max(1., length(rel)); // with trillions of km the graphics card would lose the shape of the triangles
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          ${SOFT}${GLOW}
          uniform vec4 span; uniform float uTime, light, seed, uPx; uniform vec3 N; varying vec3 v; varying vec2 q; varying float vl;
          float part(vec2 e, float l, float foot){
            float s = .5 * 1.9 * soft(vec3(e * 1.1, l * 2.1) + seed).x; l += .05 * 1.9 * soft(vec3(e * 2.3, l * 5.) + seed * 1.3).x;
            s += .36 * 1.9 * soft(vec3(e * 1.6, l * 6.) + seed * 1.7).x * smoothstep(.7, .2, foot * 6.);
            s += .28 * 1.9 * soft(vec3(e * 2.6, l * 17.) + seed * 2.1).x * smoothstep(.7, .2, foot * 17.);
            s += .2 * 1.9 * soft(vec3(e * 4.7, l * 47.) + seed * 2.9).x * smoothstep(.7, .2, foot * 47.);
            s += .12 * 1.9 * soft(vec3(e * 11., l * 130.) + seed * 3.3).x * smoothstep(.7, .2, foot * 130.);
            return s;
          }
          void main(){
            #include <logdepthbuf_fragment>
            // seen from the edge the value can run far beyond the disc between two corners
            float lr = clamp(vl, 0., span.z), x = lr / span.z, far = length(v), tilt = abs(dot(v, N)) / far, foot = max(length(vec2(dFdx(lr), dFdy(lr))), 1e-5);
            // drawn out into a spiral; the inner parts turn faster, so two copies start anew in turn
            float t = uTime / 40., p0 = fract(t), p1 = fract(t + .5), k = abs(2. * p0 - 1.), sp = 2.6 * exp(-lr * .7);
            float b0 = lr * 2.2 - sp * (p0 - .5), b1 = lr * 2.2 + 2. - sp * (p1 - .5);
            vec2 e0 = mat2(cos(b0), sin(b0), -sin(b0), cos(b0)) * q, e1 = mat2(cos(b1), sin(b1), -sin(b1), cos(b1)) * q;
            float n = mix(part(e0, lr, foot), part(e1, lr + 5., foot), k) / sqrt(k * k + (1. - k) * (1. - k));
            float body = clamp(.55 + n * 1.2, 0., 1.5), rim = smoothstep(1., .55, x + n * .12) * smoothstep(0., 1.2, lr);
            vec3 c = glowing(max(span.w * exp(-lr * .28), 2100.) * (.92 + .2 * n)) * body * body * exp(-lr * .62) * .5;
            float a = clamp((.15 + body * .75) * rim, 0., .92) * light;
            gl_FragColor = vec4(c * rim * light, a * mix(.75, 1., 1. - tilt));
          }`,
      },
      4,
    );
  return {
    mesh: m,
    set(rel, light) {
      uniforms.rel.value.set(rel[0], rel[1], rel[2]);
      uniforms.light.value = light;
      m.visible = light > 0.003;
    },
    dispose: () => m.material.dispose(),
  };
}

/** Two beams along the axis. start, end: in km from the middle. Gives { mesh, set(rel, light) }. */
export function jets(U, { start, end, wide, axis, a1, a2, id, colour = [0.5, 0.68, 1], speed = 0.8 }) {
  const uniforms = {
      uTime: U.u.uTime,
      uNoise: { value: noiseBlock() },
      rel: { value: new THREE.Vector3() },
      A: { value: a1 },
      B: { value: a2 },
      N: { value: axis },
      span: { value: new THREE.Vector4(start, Math.log(end / start), wide, speed) },
      light: { value: 1 },
      seed: { value: dice('jet ' + id)() * 50 },
      c: { value: new THREE.Vector3(...colour) },
    },
    // x: along one beam from 0 to 0.5 and along the other from 0.5 to 1
    m = mesh(
      grid(140, 28),
      {
        uniforms,
        vertexShader: `${FLAT}
          uniform vec3 rel, A, B, N; uniform vec4 span; varying vec3 v, n; varying float l, a, side;
          void main(){ side = position.x < .5 ? 1. : -1.; float x = abs(position.x - .5) * 2.; l = x * span.y; a = position.y * PI2;
            float z = span.x * exp(l), w = span.z * span.x * exp(l * .66) * (1. + .25 * sin(l * 2.1)); vec3 o = A * cos(a) + B * sin(a);
            v = rel + N * side * z + o * w; n = normalize(o - N * side * w * .72 / z);
            gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
            ${END}
            gl_Position /= max(1., length(rel)); // with trillions of km the graphics card would lose the shape of the triangles
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          ${SOFT}
          uniform vec4 span; uniform float uTime, light, seed; uniform vec3 N, c; varying vec3 v, n; varying float l, a, side;
          void main(){
            #include <logdepthbuf_fragment>
            vec3 d = normalize(v); float x = l / span.y, face = abs(dot(d, normalize(n)));
            // what comes towards us at nearly the speed of light is much brighter than what flies away
            float mu = -dot(d, N) * side, D = sqrt(1. - span.w * span.w) / (1. - span.w * mu), beam = clamp(pow(D, 2.2), .1, 3.2);
            vec2 q = vec2(cos(a), sin(a)); float t = uTime * .22;
            float s = .5 * 1.9 * soft(vec3(q * .8, l * 1.3 - t) + seed * side).x + .35 * 1.9 * soft(vec3(q * 1.5, l * 4.1 - t * 2.3) + seed).x + .2 * 1.9 * soft(vec3(q * 3., l * 11. - t * 5.) + seed).x;
            float knots = .55 + .9 * s, core = pow(face, 2.2);
            float lit = max(knots, 0.) * core * smoothstep(0., .08, x) * pow(max(1. - x, 0.), 1.3) * mix(1., .28, x);
            gl_FragColor = vec4(mix(c, vec3(1., .93, .88), .55 * core * (1. - x)) * lit * beam * light * .42, 1.);
          }`,
      },
      5,
    );
  uniforms.span.value.z = wide;
  return {
    mesh: m,
    set(rel, light) {
      uniforms.rel.value.set(rel[0], rel[1], rel[2]);
      uniforms.light.value = light;
      m.visible = light > 0.003;
    },
    dispose: () => m.material.dispose(),
  };
}

/** Gas that flows from a star to the disc of a hole beside it. Everything counts from the hole; star: vector to it, in km. */
export function stream(U, { outer, starR, kelvin, id }) {
  const uniforms = {
      uTime: U.u.uTime,
      uNoise: { value: noiseBlock() },
      rel: { value: new THREE.Vector3() },
      S: { value: new THREE.Vector3() },
      T: { value: new THREE.Vector3() }, // the way the star moves
      size: { value: new THREE.Vector4(outer, starR, kelvin, dice('stream ' + id)() * 40) },
      light: { value: 1 },
    },
    m = mesh(
      grid(120, 10),
      {
        uniforms,
        vertexShader: `${FLAT}
          uniform vec3 rel, S, T; uniform vec4 size; varying vec3 v; varying vec2 p;
          vec3 way(float x){ // from the side of the star that faces the hole, falling behind as it goes, and once round the edge of the disc
            float a = length(S), r0 = a - size.y * 1.02, r = mix(r0, size.x * .8, pow(min(x / .62, 1.), 1.25)); r *= mix(1., .62, max(x - .62, 0.) / .38);
            float turn = 1.05 * pow(min(x / .62, 1.), 2.2) + 3.6 * max(x - .62, 0.) / .38;
            return (S / a * cos(turn) + T * sin(turn)) * r; }
          void main(){ float x = position.x; vec3 at = way(x), on = normalize(way(x + .004) - at), c = rel + at;
            float w = mix(size.y * .42, size.x * .17, smoothstep(0., .3, x)) * mix(1., .55, smoothstep(.6, 1., x));
            vec3 across = normalize(cross(on, normalize(c))); p = vec2(x, position.y * 2. - 1.); v = c + across * p.y * w;
            gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
            ${END}
            gl_Position /= max(1., length(rel)); // with trillions of km the graphics card would lose the shape of the triangles
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          ${SOFT}${GLOW}
          uniform vec4 size; uniform float uTime, light; varying vec3 v; varying vec2 p;
          void main(){
            #include <logdepthbuf_fragment>
            float t = uTime * .12, n = .5 * 1.9 * soft(vec3(p.x * 7. - t, p.y * 1.4, size.w)).x + .3 * 1.9 * soft(vec3(p.x * 19. - t * 2.2, p.y * 3.6, size.w + 3.)).x + .2 * 1.9 * soft(vec3(p.x * 45. - t * 4., p.y * 8., size.w + 7.)).x;
            float soft = pow(max(1. - p.y * p.y, 0.), 1.6 + n), lit = max(.5 + n * .9, 0.) * soft * smoothstep(0., .1, p.x) * smoothstep(1., .7, p.x);
            gl_FragColor = vec4(glowing(size.z * mix(1., .8, p.x)) * lit * light * .7, 1.);
          }`,
      },
      3,
    );
  return {
    mesh: m,
    set(rel, S, T, light) {
      uniforms.rel.value.set(rel[0], rel[1], rel[2]);
      uniforms.S.value.set(S[0], S[1], S[2]);
      uniforms.T.value.set(T[0], T[1], T[2]);
      uniforms.light.value = light;
      m.visible = light > 0.003;
    },
    dispose: () => m.material.dispose(),
  };
}
