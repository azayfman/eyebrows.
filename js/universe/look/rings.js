// Rings of planets: a thin sheet whose light is worked out like in the real ones (sunlit side, shaded side, against the light), the shadow of
// the planet on it, ever finer ringlets when one gets close, and at last the single pieces of ice.
import * as THREE from '../../../vendor/three.mjs';
import { ECLIPSE } from './surface.js';
import { dice } from '../glsl.js';
import { lasting } from '../kept.js';

/**
 * The rings that are drawn here. Saturn's come from Cassini's pictures; the others from published places, widths and densities:
 * list of [middle km, width km, opacity, softness].
 */
export const RINGS = {
  saturn: { from: 74400, to: 140600, pieces: true, gain: 1.25, pale: 0.5, file: 'core/planets-rings.png' },
  jupiter: {
    from: 92000,
    to: 226000,
    dust: 1,
    gain: 0.5,
    colour: '#c98f6a',
    list: [
      [107500, 28000, 0.004, 0.7],
      [126000, 6500, 0.02, 0.25],
      [155000, 60000, 0.0012, 0.8],
      [195000, 60000, 0.0006, 0.8],
    ],
  },
  uranus: {
    from: 36800,
    to: 51700,
    gain: 0.75,
    colour: '#8d8a88',
    list: [
      [38200, 3200, 0.004, 0.8],
      [41837, 1.6, 0.3],
      [42234, 2.2, 0.35],
      [42571, 2.4, 0.33],
      [44718, 7.5, 0.4],
      [45661, 8, 0.32],
      [47176, 2, 0.4],
      [47627, 3, 0.7],
      [48300, 6, 0.6],
      [50024, 2, 0.1],
      [51149, 58, 0.8, 0.2],
    ],
  },
  neptune: {
    from: 40800,
    to: 63100,
    dust: 0.8,
    gain: 0.8,
    colour: '#a09088',
    list: [
      [41900, 2000, 0.003, 0.6],
      [53200, 110, 0.03, 0.4],
      [55200, 4000, 0.002, 0.5],
      [57200, 90, 0.004, 0.5],
      [62932, 40, 0.06, 0.4],
    ],
    // five short arcs share one stretch of the outermost ring: middle in radians and brightness
    arcs: [
      [0.2, 0.7],
      [0.44, 1],
      [0.52, 0.9],
      [0.66, 0.6],
      [0.8, 0.35],
    ],
  },
};

const seg = 256;
let sheet = null;
/** A flat ring from 0 (inner edge) to 1 (outer edge) in position.z, direction in x and y. */
function annulus() {
  if (sheet) return sheet;
  const p = [],
    idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * 2 * Math.PI;
    p.push(Math.cos(a), Math.sin(a), 0, Math.cos(a), Math.sin(a), 1);
    if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  }
  sheet = lasting(new THREE.BufferGeometry());
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  sheet.setIndex(idx);
  return sheet;
}
const smoothNoise = /* glsl */ `
float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); vec2 h = fract(sin(vec2(i, i + 1.) * 127.1) * 43758.5453); return mix(h.x, h.y, f) * 2. - 1.; }`;

/**
 * A ring profile from a list of [middle km, width km, opacity, softness] for the rings that are thin or faint.
 * Gives a texture: colour and opacity from the inner to the outer edge.
 */
export function drawnRings({ from, to, list, colour, n = 8192 }) {
  const a = new Float32Array(n);
  for (const [mid, wide, opacity, soft = 0] of list) {
    const x = ((mid - from) / (to - from)) * n,
      w = Math.max(((wide / (to - from)) * n) / 2, 0.01),
      e = Math.max(1, soft ? w * soft : 1);
    for (let i = Math.max(0, Math.floor(x - w - e * 3)); i <= Math.min(n - 1, x + w + e * 3); i++) {
      // the share of this step that the ring covers, so that a ring of less than a step keeps its light
      const over = soft
        ? Math.exp(-(Math.max(0, Math.abs(i + 0.5 - x) - w * (1 - soft)) ** 2) / (e * e))
        : Math.max(0, Math.min(i + 1, x + w) - Math.max(i, x - w));
      a[i] = 1 - (1 - a[i]) * (1 - opacity * over);
    }
  }
  const b = new Uint8Array(n * 4),
    c = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));
  for (let i = 0; i < n; i++) b.set([...c, Math.round(a[i] * 255)], i * 4);
  return ringTexture(new THREE.DataTexture(b, n, 1));
}
function ringTexture(t) {
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
export async function loadRings(U, file) {
  const bitmap = await createImageBitmap(new Blob([await U.load(file)]), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  return ringTexture(new THREE.Texture(bitmap));
}

/**
 * o: { from, to (km), a, c (half widths of the planet), dust (0 pieces of ice, 1 fine dust that shines against the light), gain, arcs: [[longitude, width]…],
 * pieces: whether single pieces show close up }.
 * Gives { group, setTexture(t), update(s, f) } with the same s as a surface.
 */
export function makeRings(U, o) {
  const { from, to, a, c } = o,
    group = new THREE.Group(),
    uniforms = {
      ...U.u,
      uRing: { value: null },
      uSize: { value: new THREE.Vector2(from, to) },
      uGrow: { value: 1 / Math.cos(Math.PI / seg) },
      uEye: { value: new THREE.Vector3() },
      uSun: { value: new THREE.Vector3(1, 0, 0) },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
      uPlanet: { value: new THREE.Vector2(a, a / c) },
      uDust: { value: o.dust || 0 },
      uGain: { value: o.gain || 1 },
      uPale: { value: o.pale || 0 },
      uBlock: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
      uBlockRed: { value: new THREE.Vector3() },
      uSunR: { value: 0.001 },
      uFade: { value: 0 },
      uArc: { value: [0, 1, 2, 3, 4].map(i => new THREE.Vector2(...(o.arcs?.[i] || [0, 0]))) },
    },
    LIGHT = /* glsl */ `
      uniform vec2 uPlanet; uniform vec3 uSun, uLight; ${ECLIPSE}
      // how much of the Sun a point of the ring sees past the planet
      float past(vec3 p){
        vec3 k = vec3(1., 1., uPlanet.y), q = p * k / uPlanet.x, s = normalize(uSun * k); float t = dot(q, s); if (t >= 0.) return 1.;
        float d = length(q - s * t), w = max(-t * uSunR, .0025); return smoothstep(1. - w, 1. + w, d);
      }`,
    mesh = new THREE.Mesh(
      annulus(),
      new THREE.ShaderMaterial({
        uniforms,
        defines: o.arcs ? { ARCS: 1 } : {},
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          uniform vec2 uSize; uniform float uGrow; varying vec3 vP;
          void main(){ vP = vec3(position.xy * (position.z > .5 ? uSize.y * uGrow : uSize.x), 0.); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.);
          #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          uniform sampler2D uRing; uniform vec2 uSize, uArc[5]; uniform vec3 uEye; uniform float uDust, uGain, uPale, uFade, uPx; varying vec3 vP;
          ${LIGHT}${smoothNoise}
          void main(){
            #include <logdepthbuf_fragment>
            float r = length(vP.xy), x = (r - uSize.x) / (uSize.y - uSize.x); if (x <= 0. || x >= 1.) discard;
            vec3 e = uEye - vP; float dist = length(e); vec3 V = e / dist; float mu = max(abs(V.z), .012), m0 = max(abs(uSun.z), .004);
            // km that a drawn pixel covers across the ring
            float px = max(fwidth(r), 1e-4), step_ = (uSize.y - uSize.x) / 4096.;
            vec4 t = textureLod(uRing, vec2(x, .5), max(0., log2(px / (uSize.y - uSize.x) * float(textureSize(uRing, 0).x))));
            float a = t.a; vec3 c = pow(t.rgb, vec3(2.2)); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * vec3(1.06, 1., .9), uPale);
            #ifndef ARCS
            if (uDust < .5 && px < step_ * 2.) {
              // finer ringlets than the picture shows
              float n = 0., k = .5, s = step_ * 1.5; for (int i = 0; i < 7; i++) { float on = smoothstep(px, px * 3., s); if (on <= 0.) break; n += n1(r / s) * k * on; k *= .72; s *= .42; }
              a = clamp(a * (1. + n * .45), 0., .985); c *= 1. + n * .16;
            }
            #endif
            #ifdef ARCS
              float lon = atan(vP.y, vP.x), arc = 0.; for (int i = 0; i < 5; i++) { float d = abs(mod(lon - uArc[i].x + PI, PI2) - PI); arc = max(arc, uArc[i].y * smoothstep(.035, .012, d)); }
              if (x > .955) a *= .35 + arc * 4.;
            #endif
            float tau = -log(1. - min(a, .985)), ph = dot(V, uSun); bool lit = V.z * uSun.z > 0.;
            // light thrown back by the sunlit side, and light that comes through to the other one
            float back = m0 / (m0 + mu) * (1. - exp(-tau * (1. / mu + 1. / m0)));
            float through = abs(m0 - mu) < .002 ? tau / m0 * exp(-tau / m0) : m0 / (m0 - mu) * (exp(-tau / m0) - exp(-tau / mu));
            float ice = .75 + .5 * smoothstep(-.2, 1., ph) + .35 * exp((ph - 1.) * 90.), dust = .25 + 2.6 * pow(max(-ph, 0.), 6.) + 9. * exp((-ph - 1.) * 30.);
            float light = (lit ? back : through) * mix(ice, dust, uDust) * 1.35 * uGain, sun = past(vP);
            vec3 col = c * uLight * light * sun * eclipse(vP / uPlanet.x, uSun);
            // a little light from the planet itself
            col += c * a * .012 * smoothstep(1.5, 0., x) * (1. - uDust);
            float op = 1. - exp(-tau / mu), near = smoothstep(.15, 2.5, dist) * uFade;
            gl_FragColor = vec4(col * near, op * near * (1. - uDust * .85));
          }`,
      }),
    );
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  group.add(mesh);
  mesh.visible = false;

  /* ---- single pieces ---- */
  let ice = null;
  const at = { r: 0, a: 0 };
  function makeIce() {
    const rnd = dice('ice'),
      g = new THREE.InstancedBufferGeometry(),
      base = new THREE.IcosahedronGeometry(1, 2),
      p = base.attributes.position,
      n = Math.round((U.q.name === 'high' ? 9000 : U.q.name === 'medium' ? 3500 : 1200) / 2) * 2,
      A = new Float32Array(n * 4),
      B = new Float32Array(n * 4);
    // a lump with soft dents instead of a ball
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i),
        k = 1 + 0.2 * Math.sin(v.x * 3.1 + 1) * Math.cos(v.y * 2.7) + 0.14 * Math.sin(v.z * 5.3 + v.x * 4);
      p.setXYZ(i, v.x * k, v.y * k * 0.85, v.z * k * 0.7);
    }
    base.computeVertexNormals();
    g.setAttribute('position', p);
    g.setAttribute('normal', base.attributes.normal);
    g.index = base.index;
    for (let i = 0; i < n; i++) {
      const big = i % 2;
      A.set([rnd(), rnd(), (rnd() + rnd() + rnd() - 1.5) * 1.3, big], i * 4);
      // many small ones, few large ones
      B.set([(big ? 0.9 : 0.16) * Math.min(7, (1 - rnd()) ** -0.62), rnd(), rnd() * 6.28, rnd() * 6.28], i * 4);
    }
    g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4));
    g.setAttribute('b', new THREE.InstancedBufferAttribute(B, 4));
    g.instanceCount = n;
    ice = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: {
          uSun: uniforms.uSun,
          uLight: uniforms.uLight,
          uShade: { value: 1 },
          uDense: { value: 0 },
          uTone: { value: new THREE.Vector3(0.8, 0.75, 0.66) },
          uOff: { value: [new THREE.Vector3(), new THREE.Vector3()] },
          uTime: U.u.uTime,
        },
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          attribute vec4 a, b; uniform vec3 uOff[2]; uniform float uDense, uTime; varying vec3 vN, vD; varying float vK;
          mat3 spin(vec3 u, float t){ float c = cos(t), s = sin(t); vec3 k = u * (1. - c); return mat3(k.x*u.x + c, k.x*u.y + s*u.z, k.x*u.z - s*u.y, k.y*u.x - s*u.z, k.y*u.y + c, k.y*u.z + s*u.x, k.z*u.x + s*u.y, k.z*u.y - s*u.x, k.z*u.z + c); }
          void main(){
            float L = a.w > .5 ? 2.4 : .36; vec3 o = a.w > .5 ? uOff[1] : uOff[0];
            vec3 at = vec3((fract(a.xy - o.xy / L) - .5) * L, a.z * .016 - o.z);
            float far = length(at.xy) / (L * .5), size = b.x * .001 * smoothstep(1., .75, far) * step(b.y, uDense);
            mat3 m = spin(normalize(vec3(cos(b.z), sin(b.z), sin(b.w * 3.))), b.w + uTime * .05 * (b.y - .5));
            vN = m * normal; vK = .75 + .5 * fract(b.w * 7.3); vD = at + m * position * size;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(vD, 1.); if (size <= 0.) gl_Position = vec4(0., 0., 9., 1.);
          #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          uniform vec3 uSun, uLight, uTone; uniform float uShade; varying vec3 vN, vD; varying float vK;
          void main(){
            #include <logdepthbuf_fragment>
            vec3 n = normalize(vN), v = normalize(-vD); float m = max(dot(n, uSun), 0.), w = max(dot(n, v), 0.);
            // ice lets some light through
            float s = m * .85 + .16 * pow(max(dot(v, -uSun), 0.), 3.) * (1. - w) + .05; gl_FragColor = vec4(uTone * vK * uLight * s * uShade + uTone * .006, 1.);
          }`,
      }),
    );
    ice.frustumCulled = false;
    group.add(ice);
  }
  let profile = null;
  return {
    group,
    uniforms,
    from,
    to,
    setTexture(t, image) {
      uniforms.uRing.value = t;
      if (image) profile = image;
      mesh.visible = true;
      U.wake(1500);
    },
    texture: () => uniforms.uRing.value,
    /** How much light the ring holds back at a distance from the middle (km), for what is close to it. */
    dense(r) {
      const x = (r - from) / (to - from);
      return x <= 0 || x >= 1 ? 0 : profile ? profile[Math.floor(x * (profile.length - 1))] / 255 : 0.5;
    },
    update(s, f) {
      group.position.set(s.rel[0], s.rel[1], s.rel[2]);
      group.quaternion.copy(s.turn);
      uniforms.uEye.value.set(s.eye[0], s.eye[1], s.eye[2]);
      uniforms.uSun.value.copy(s.sun);
      uniforms.uLight.value.copy(s.light);
      uniforms.uSunR.value = s.sunR;
      if (mesh.visible) uniforms.uFade.value = Math.min(1, uniforms.uFade.value + f.dt * 1.2);
      if (!o.pieces) return;
      const [x, y, z] = s.eye,
        r = Math.hypot(x, y),
        d = Math.abs(z) < 3 ? this.dense(r) : 0;
      if (d > 0.02 && !ice) makeIce();
      if (!ice) return;
      ice.visible = d > 0.02;
      if (!ice.visible) return;
      ice.position.set(x, y, z);
      U.stir(12); // each piece turns
      const u = ice.material.uniforms;
      u.uDense.value = d * Math.min(1, Math.max(0, 3 - Math.abs(z)));
      for (const [i, L] of [0.36, 2.4].entries()) u.uOff.value[i].set(x % L, y % L, z);
      // in the shadow of the planet it is dark
      const [sx, sy, sz] = s.sun.toArray(),
        t = x * sx + y * sy + z * sz;
      u.uShade.value = t < 0 && Math.hypot(x - sx * t, y - sy * t, (z - sz * t) * (a / c)) < a ? 0.012 : 1;
      at.r = r;
    },
    dispose() {
      mesh.material.dispose();
      uniforms.uRing.value?.dispose();
      ice?.geometry.dispose();
      ice?.material.dispose();
    },
  };
}
