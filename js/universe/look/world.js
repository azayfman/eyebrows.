// A made-up planet or moon that fits what is measured: size, mass, temperature and the light of its star decide what it is made of,
// its name decides the rest. The ground is worked out once into the six sides of a cube (world-land.js) and drawn finer the closer one comes.
import * as THREE from '../../../vendor/three.mjs';
import { dice } from '../glsl.js';
import { between, length } from '../space.js';
import { kept, lasting } from '../kept.js';
import { SOFT, noiseBlock } from './noise-block.js';
import { AIR, airShell, airSteps, airUniforms } from './air.js';
import { BAKE, GROUND, PAINT, RING } from './world-land.js';
import { daylight, styleOf } from './world-style.js';

/* ---- the ball: a net around the point below the camera, so that its edge is round and what is close is fine ---- */
let net;
function ballNet() {
  if (net) return net;
  const n = 120,
    m = 192,
    at = [],
    idx = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) at.push(i / n, (j / m) * Math.PI * 2, 0);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const k = i * (m + 1) + j;
      idx.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2);
    }
  net = lasting(new THREE.BufferGeometry());
  net.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  net.setIndex(idx);
  return net;
}

/* ---- working out the ground ---- */
const flat = lasting(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)),
  ),
  still = new THREE.Camera(),
  // the six sides of a cube: middle, right, up
  SIDES = [
    [1, 0, 0, 0, 0, -1, 0, -1, 0],
    [-1, 0, 0, 0, 0, 1, 0, -1, 0],
    [0, 1, 0, 1, 0, 0, 0, 0, 1],
    [0, -1, 0, 1, 0, 0, 0, 0, -1],
    [0, 0, 1, 1, 0, 0, 0, -1, 0],
    [0, 0, -1, -1, 0, 0, 0, -1, 0],
  ];
/** One material of each kind is kept, so that its shader stays ready. */
const keep = (U, id, m) => kept(U, 'world ' + id, () => m) !== m && m.dispose();

function cube(size, type) {
  return new THREE.WebGLCubeRenderTarget(size, {
    type,
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    colorSpace: THREE.NoColorSpace,
  });
}
/** Fills a cube step by step: call step() once a picture until it gives true. */
function baking(U, material, size, type) {
  const target = cube(size, type),
    scene = new THREE.Scene(),
    m = new THREE.Mesh(flat, material),
    tiles = size > 512 ? 4 : size > 256 ? 2 : 1,
    total = 6 * tiles * tiles;
  m.frustumCulled = false;
  scene.add(m);
  let i = 0;
  return {
    target,
    size,
    step(n = 1) {
      const R = U.renderer,
        old = R.getRenderTarget();
      for (; n > 0 && i < total; n--, i++) {
        const side = Math.floor(i / (tiles * tiles)),
          k = i % (tiles * tiles),
          w = size / tiles;
        material.uniforms.uSide.value.fromArray(SIDES[side]);
        target.viewport.set(0, 0, size, size);
        target.scissor.set((k % tiles) * w, Math.floor(k / tiles) * w, w, w);
        target.scissorTest = true;
        target.texture.generateMipmaps = i === total - 1;
        R.setRenderTarget(target, side);
        const clear = R.autoClear;
        R.autoClear = false;
        R.render(scene, still);
        R.autoClear = clear;
      }
      R.setRenderTarget(old);
      return i >= total;
    },
  };
}

const VERTEX = /* glsl */ `#include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec3 uUp, uE1, uE2, oUp, oE1, oE2; uniform float uAlt, uR, uSink, uPx; uniform vec4 uLong; uniform samplerCube uMap;
  varying vec3 vN, vD;
  void main(){
    float far = position.x, D = 1. + uAlt, b = far * asin(1. / D), s = sin(b), t = asin(min(1., D * s)) - b;
    vec2 e = vec2(cos(position.y), sin(position.y)); float h = sin(t * .5);
    vN = oUp * cos(t) + (oE1 * e.x + oE2 * e.y) * sin(t);
    float down = uAlt + 2. * h * h;
    // up close the ground has a real shape; it only ever goes down from the size that is measured
    if (uSink > 0.) down += uSink * (1. - clamp(textureLod(uMap, vN, 0.).x, 0., 1.)) * (1. - smoothstep(.7, .97, far));
    // the last ring stands out by not quite a pixel, or dark dots show between it and the air
    float wide = sin(t); if (far > .999) { float out_ = .8 * sqrt(uAlt * (2. + uAlt)) / uPx; down -= out_; wide *= 1. + out_; }
    vec3 v = -uUp * down + (uE1 * e.x + uE2 * e.y) * wide;
    vD = -oUp * down + (oE1 * e.x + oE2 * e.y) * wide;
    v += uLong.xyz * dot(v, uLong.xyz) * uLong.w; // longer towards its star
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * (v * uR), 1.);
    #include <logdepthbuf_vertex>
  }`;

const FRAGMENT = /* glsl */ `#include <common>
  #include <logdepthbuf_pars_fragment>
  ${SOFT}
  float gn(vec3 x){ return soft(x).x; }
  vec4 gnd(vec3 x){ return soft(x); }
  ${PAINT}
  uniform samplerCube uMap, uSky; uniform float uRes, uRelief, uFine, uAlt, uFlow, uClouds, uSkyHigh, uDim, uAurora;
  uniform vec3 oUp, oSun, oSun2, uLight, uLight2, uCloudColour; uniform mat3 uDrift;
  varying vec3 vN, vD;
  #ifdef AIRY
  ${AIR}
  #endif
  #ifdef RINGED
  ${RING}
  #endif
  vec3 spun(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
  vec4 ground(vec3 p){
    #ifdef GAS
      // winds: the bands slide past each other. Two copies start anew in turn, so that nothing is wound up without end
      float w = wind(p.z), t = uFlow, p0 = fract(t), p1 = fract(t + .5), k = abs(2. * p0 - 1.);
      return mix(texture(uMap, spun(p, w * (p0 - .5) * .5)), texture(uMap, spun(p, w * (p1 - .5) * .5)), k);
    #else
      return texture(uMap, p);
    #endif
  }
  void main(){
    #include <logdepthbuf_fragment>
    vec3 p = normalize(vN), d = normalize(vD), sun = oSun; float foot = max(length(dFdx(p)), length(dFdy(p)));
    vec3 a = normalize(abs(p.z) < .9 ? cross(vec3(0., 0., 1.), p) : cross(vec3(1., 0., 0.), p)), b = cross(p, a);
    vec4 H = ground(p); float e = max(1.6 / uRes, foot * .7);
    #ifdef GAS
      vec3 g = vec3(0.);
    #else
      vec3 g = (a * (ground(p + a * e).x - ground(p - a * e).x) + b * (ground(p + b * e).x - ground(p - b * e).x)) / (2. * e);
    #endif
    // finer than what was worked out before: layer after layer, as long as a pixel can show it
    float f = uRes * .3, fine = 0., s = 1.; vec3 g0 = g;
    for (int i = 0; i < 14; i++) {
      float w = smoothstep(.62, .22, f * foot); if (w <= 0.) break; w *= s;
      #ifdef GAS
        vec4 n = gnd(vec3(p.xy * f * .5, p.z * f * 1.4) + uS); fine += n.x * w; s *= .72;
      #else
        vec4 n = gnd(p * f + uS); if ((i & 1) == 1) n = n.x < 0. ? -n - vec4(.22, 0., 0., 0.) : n - vec4(.22, 0., 0., 0.); // every second layer has creases, as rock and dunes have
        fine += n.x * w; H.x += n.x * w * uFine / f; g += n.yzw * w * uFine; s *= .9;
      #endif
      f *= 2.03;
    }
    fine = clamp(fine * 1.1, -1., 1.); g0 += (g - g0) * .2; g -= p * dot(g, p);
    float slope = length(g0 - p * dot(g0, p)) * .12; Ground o = paint(H, p, slope, fine);
    float smooth_ = 1. - o.wet * .96; vec3 n = normalize(p - g * uRelief * smooth_);
    float up = dot(p, sun), lit = max(dot(n, sun), 0.) * smoothstep(-.03, .08, up);
    #ifdef GAS
      lit = pow(max(up, 0.), .85); // gas has no hard ground: light goes in and comes out softly
    #endif
    vec3 star = uLight; float shade = 1.;
    #ifdef RINGED
      if (sun.z * p.z < 0. && abs(sun.z) > 1e-3) { vec3 q = p - sun * (p.z / sun.z); shade *= 1. - .93 * ringAt(length(q), foot); }
    #endif
    vec4 C = vec4(0.);
    #ifdef CLOUDY
      // the clouds float a little above the ground, so they shift against it and throw shadows
      vec3 lift = p - d * uSkyHigh / max(-dot(d, p), .12), cp = uDrift * normalize(lift);
      C = texture(uSky, cp); float tear = 0., cf = 170., cs = .5; for (int i = 0; i < 6; i++) { float w = smoothstep(.6, .2, cf * foot); if (w <= 0.) break; tear += gn(cp * cf + uS) * w * cs; cf *= 2.1; cs *= .72; }
      float cover = clamp(C.x + tear * .9 * smoothstep(0., .25, C.x) * smoothstep(1.15, .5, C.x), 0., 1.), veil = C.y * (1. + tear); 
      float under = texture(uSky, uDrift * normalize(p + (sun - p * up) * uSkyHigh * 2.2 / max(up, .22))).x; shade *= 1. - .72 * under * uClouds;
    #endif
    vec3 light = star;
    #ifdef AIRY
      light *= airSun(p, sun) / max(uStar, vec3(1e-3)) * uStar;
    #endif
    vec3 amb = star * (.0016 + .05 * smoothstep(-.12, .5, up) * float(AIRED));
    vec3 col = o.colour * (light * lit * shade + amb) + o.colour * uLight2 * max(dot(n, oSun2), 0.) + o.glow;
    if (o.wet > .01) { // the star mirrored in water
      vec3 hv = normalize(sun - d); float nh = max(dot(p, hv), 0.), r2 = o.rough * o.rough + foot * foot, fres = .02 + .98 * pow(clamp(1. + dot(d, p), 0., 1.), 5.);
      col = mix(col, star * vec3(.32, .5, .8) * .5 * smoothstep(-.1, .5, up), o.wet * fres * .5 * float(AIRED)); col += light * shade * o.wet * smoothstep(-.02, .1, up) * min(.12 * r2 / pow(nh * nh * (r2 - 1.) + 1., 2.) * (.06 + fres), 6.); }
    #ifdef CLOUDY
      float e2 = .006; vec3 t = uDrift * (sun - p * up); float tall = texture(uSky, normalize(cp + t * e2)).z - C.z;
      float cl = (.62 + .38 * clamp(1. - tall * 5., 0., 1.6)) * pow(max(up + .04, 0.), .8); vec3 white = uCloudColour * (light * cl * mix(1., .86, C.z) + amb * 1.4);
      col = mix(col, white, clamp(max(cover, veil * .55) * uClouds, 0., .97));
    #endif
    if (uAurora > 0.) { // polar lights: two rings of curtains, seen where it is dark
      vec3 m = normalize(vec3(.17, .05, 1.)) * sign(p.z); float c = acos(clamp(dot(p, m), -1., 1.)), x = atan(p.y, p.x), ti = uTime * .05;
      vec3 q = vec3(p.xy * 5., ti); float w = c - .36 - .05 * gn(q) - .025 * gn(q * 2.7), band = exp(-w * w * 900.) + .5 * exp(-(w - .05) * (w - .05) * 1600.);
      float rays = .55 + .75 * gn(vec3(p.xy * 38., ti * 3.)) + .5 * gn(vec3(p.xy * 90., ti * 6.)); 
      col += mix(vec3(.1, 1., .42), vec3(.62, .22, .9), smoothstep(.0, -.05, w)) * band * max(rays, 0.) * smoothstep(.12, -.2, up) * uAurora * .12 * (1. - .7 * C.x * uClouds); }
    #ifdef AIRY
      vec3 cam = oUp * (1. + uAlt), P = p; vec3 q = P - d * dot(P, d); float low = dot(q, q), top = sqrt(max(uAir.z * uAir.z - low, 0.));
      vec3 left, l = airAlong(q, d, max(-top, dot(cam, d)), dot(P, d), sun, left); col = col * left + l;
    #endif
    gl_FragColor = vec4(col * uDim, 1.);
  }`;

const ringNet = lasting(new THREE.RingGeometry(1, 2, 256, 1));

/**
 * o: { id, r (km), long: how much longer than high, type, teq (kelvin), seed, g: what guess() said, note, pole: axis of its orbit,
 * days: its year, star }.
 * Gives { group, ready, update(f, place, sun, sun2) }: put group into the near picture and call update before every picture.
 * sun: { place, colour, lum, teff } of the star that lights it, U.sun without it. sun2: a second one.
 */
export function worldBody(U, o) {
  const S = styleOf(o),
    rnd = dice('body ' + (o.seed || o.id)),
    R = U.renderer,
    r = o.r,
    group = new THREE.Group(),
    half =
      R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float')
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType,
    v3 = v => new THREE.Vector3(...v),
    v4 = v => new THREE.Vector4(...v),
    storms = Array.from({ length: 8 }, () => new THREE.Vector4()),
    twist = new Array(8).fill(0),
    locked = !!o.g?.locked,
    long = (o.long || 1) - 1, // the air is worked out for a ball: one that is pulled long goes without it
    wideAir =
      S.air && !long
        ? { ...S.air, r, height: S.air.height * r, hazeHeight: S.air.hazeHeight ? S.air.hazeHeight * r : undefined }
        : null;
  if (wideAir?.layers) wideAir.layers = [wideAir.layers[0], wideAir.layers[1] * r, wideAir.layers[2] * r];
  for (let i = 0; i < S.storms; i++) {
    const lat = (rnd() < 0.5 ? -1 : 1) * (0.18 + rnd() * 0.75),
      lon = rnd() * Math.PI * 2,
      c = Math.cos(lat),
      size = S.gas ? (i ? 0.03 + 0.06 * rnd() : 0.1 + 0.09 * rnd()) : 0.13 + 0.16 * rnd();
    storms[i].set(Math.cos(lon) * c, Math.sin(lon) * c, Math.sin(lat), size);
    twist[i] = Math.sign(lat) * (S.gas ? 3 : 2.2 + 1.6 * rnd());
  }
  const shape = {
      uNoise: { value: noiseBlock() },
      uS: { value: v3(S.seed) },
      uForm: { value: v4(S.form) },
      uBands: { value: v4(S.bands) },
      uStorm: { value: storms },
      uTwist: { value: twist },
      uCloud: { value: v4(S.cloud || [0, 1, 0, 1]) },
      uSide: { value: new THREE.Matrix3() },
    },
    kinds = { TYPE: S.pattern, ...(S.gas ? { GAS: 1 } : {}), ...(S.type === 'eye' ? { EYE: 1 } : {}) },
    bake = clouds =>
      new THREE.ShaderMaterial({
        uniforms: { ...shape, uSide: { value: new THREE.Matrix3() } },
        defines: { ...kinds, ...(clouds ? { SKY: 1 } : {}) },
        vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `${GROUND}${BAKE} uniform mat3 uSide; varying vec2 q;
          void main(){ vec3 p = normalize(uSide[0] + uSide[1] * q.x + uSide[2] * q.y);
          #ifdef SKY
            gl_FragColor = sky(p);
          #else
            gl_FragColor = land(p);
          #endif
          }`,
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
      }),
    makers = [bake(false), S.cloud ? bake(true) : null],
    uniforms = {
      ...shape,
      ...(wideAir ? airUniforms(wideAir) : {}),
      uTime: U.u.uTime,
      uC: { value: S.colours.map(v3) },
      uHeat: { value: v4(S.heat) },
      uMap: { value: null },
      uSky: { value: null },
      uRes: { value: 64 },
      uRelief: { value: S.relief },
      uFine: { value: 2.2 * (S.form[1] || 1) * S.detail },
      uSink: { value: 0 },
      uAlt: { value: 1 },
      uR: { value: r },
      uLong: { value: new THREE.Vector4() },
      uPx: U.u.uPx,
      uFlow: { value: 0 },
      uClouds: { value: 1 },
      uSkyHigh: { value: 0.0016 },
      uDim: { value: 1 },
      uAurora: { value: S.aurora },
      uDrift: { value: new THREE.Matrix3() },
      uUp: { value: new THREE.Vector3() },
      uE1: { value: new THREE.Vector3() },
      uE2: { value: new THREE.Vector3() },
      oUp: { value: new THREE.Vector3() },
      oE1: { value: new THREE.Vector3() },
      oE2: { value: new THREE.Vector3() },
      oSun: { value: new THREE.Vector3(1, 0, 0) },
      oSun2: { value: new THREE.Vector3(1, 0, 0) },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
      uLight2: { value: new THREE.Vector3() },
      uCloudColour: { value: v3(S.cloudColour) },
      uRing: {
        value: S.ring
          ? new THREE.Vector4(S.ring.inner, S.ring.outer, S.ring.dense, (S.ring.seed ?? rnd()) * 40)
          : new THREE.Vector4(),
      },
    },
    ball = new THREE.Mesh(
      ballNet(),
      new THREE.ShaderMaterial({
        uniforms,
        defines: {
          ...kinds,
          AIR_STEPS: Math.max(5, airSteps(U.q) - 2),
          AIRED: wideAir ? 1 : 0,
          ...(wideAir ? { AIRY: 1 } : {}),
          ...(S.cloud ? { CLOUDY: 1 } : {}),
          ...(S.ring ? { RINGED: 1 } : {}),
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
      }),
    ),
    shell = wideAir && airShell(U, { ...wideAir, bare: true }),
    id = JSON.stringify(ball.material.defines);
  ball.frustumCulled = false;
  group.add(ball);
  if (shell) group.add(shell.mesh);

  /* ---- how it stands in space ---- */
  const pole = v3(o.pole || [0, 0, 1]).normalize(),
    lean = v3([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5])
      .cross(pole)
      .normalize(),
    Z = pole.clone().applyAxisAngle(lean, (S.tilt * Math.PI) / 180),
    X0 = new THREE.Vector3().crossVectors(new THREE.Vector3(0.3, 0.9, 0.1), Z).normalize(),
    X = X0.clone(),
    Y = new THREE.Vector3(),
    turn0 = rnd() * 6.283;
  const into = (v, out) => out.set(v.dot(X), v.dot(Y), v.dot(Z));

  let rings = null;
  if (S.ring) {
    const [ca, cb] = S.ring.colours || [
      [0.8, 0.72, 0.6],
      [0.62, 0.58, 0.55],
    ];
    rings = new THREE.Mesh(
      ringNet,
      new THREE.ShaderMaterial({
        uniforms: {
          uRing: uniforms.uRing,
          uR: uniforms.uR,
          uNoise: shape.uNoise,
          uS: shape.uS,
          rel: { value: new THREE.Vector3() },
          A: { value: X0 },
          B: { value: new THREE.Vector3().crossVectors(Z, X0) },
          N: { value: Z },
          sun: { value: new THREE.Vector3() },
          uLight: uniforms.uLight,
          ca: { value: v3(ca) },
          cb: { value: v3(cb) },
        },
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          uniform vec4 uRing; uniform float uR; uniform vec3 rel, A, B; varying vec3 q, v;
          void main(){ float r = length(position.xy); vec2 e = position.xy / r; q = (A * e.x + B * e.y) * mix(uRing.x * .99, uRing.y * 1.01, r - 1.); v = rel + q * uR;
            gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          ${SOFT} float gn(vec3 x){ return soft(x).x; }
          ${RING} uniform vec3 N, sun, uLight, ca, cb; varying vec3 q, v;
          void main(){
            #include <logdepthbuf_fragment>
            float r = length(q), foot = fwidth(r) / (uRing.y - uRing.x), a = ringAt(r, foot); if (a <= 0.) discard;
            vec3 d = normalize(v); float side = dot(sun, N) * dot(-d, N), thin = abs(dot(d, N)), hide = 1. - pow(1. - min(a, .985), 1. / max(thin, .12));
            float along = dot(q, sun), off = length(q - sun * along), shadow = along < 0. ? smoothstep(.985, 1.012, off) : 1.;
            // lit from behind, the dust glows where the ring is thin
            float ahead = pow(max(dot(d, sun), 0.), 6.), face = side > 0. ? .55 + .45 * abs(dot(sun, N)) : (.16 + 1.2 * ahead) * (1. - .75 * a);
            vec3 c = mix(ca, cb, clamp(.5 + .7 * gn(vec3((r - uRing.x) / (uRing.y - uRing.x) * 9., uRing.w, 8.)), 0., 1.));
            gl_FragColor = vec4(c * uLight * face * shadow, hide);
          }`,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      }),
    );
    rings.frustumCulled = false;
    rings.renderOrder = 6;
    group.add(rings);
  }
  /** Gas that leaves the planet. to: 0 what the star blows away from it, 1 what falls to the star from the end that it pulls out. */
  const plume = (k, to) => {
    const tail = new THREE.Mesh(
      ballNet(),
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: U.u.uTime,
          uR: uniforms.uR,
          rel: { value: new THREE.Vector3() },
          D: { value: new THREE.Vector3() },
          B: { value: new THREE.Vector3() },
          k: { value: k },
          to: { value: to },
          uLong: uniforms.uLong,
          uNoise: shape.uNoise,
          uS: shape.uS,
        },
        // a long cone away from the star, bent back along the orbit; or a thin one towards it, bent ahead
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          uniform vec3 rel, D, B; uniform vec4 uLong; uniform float uR, to; varying vec3 v, n; varying vec2 w;
          void main(){ float x = position.x, z = mix(26. * x * x, .55 * (1. + uLong.w) + 15. * pow(x, 1.4), to); vec3 T = cross(D, B), o = B * cos(position.y) + T * sin(position.y); w = vec2(x, position.y);
            float wide = mix(1.02 + 3.4 * pow(x, 1.2), .1 + .5 * exp(-x * 7.), to); vec3 mid = D * z - B * z * z * .012; v = rel + (mid + o * wide * max(to, smoothstep(-.02, .06, x + .02))) * uR; n = o;
            gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          ${SOFT} float gn(vec3 x){ return soft(x).x; }
          uniform float uTime, k, to; uniform vec3 uS; varying vec3 v, n; varying vec2 w;
          void main(){
            #include <logdepthbuf_fragment>
            float face = pow(abs(dot(normalize(v), normalize(n))), 2.2), s = .6 + .8 * gn(vec3(cos(w.y) * 1.6, sin(w.y) * 1.6, w.x * 9. - uTime * .12) + uS) + .5 * gn(vec3(cos(w.y) * 4., sin(w.y) * 4., w.x * 26. - uTime * .3) + uS);
            gl_FragColor = vec4(mix(mix(vec3(1., .72, .52), vec3(.55, .62, 1.), smoothstep(0., .7, w.x)) * pow(1. - w.x, 2.4) * .13, vec3(1., .58, .34) * pow(1. - w.x, 1.2) * .5, to) * face * max(s, 0.) * smoothstep(0., mix(.1, .3, to), w.x) * k, 1.);
          }`,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      }),
    );
    tail.frustumCulled = false;
    tail.renderOrder = 7;
    group.add(tail);
    return tail;
  };
  const tails = [S.tail && plume(S.tail, 0), S.stream && plume(S.stream, 1)].filter(Boolean);

  /* ---- working out the ground, coarse first ---- */
  const most = U.q.bake || (U.q.name === 'high' ? 1024 : U.q.name === 'medium' ? 512 : 256);
  let now = [null, null], // cubes in use: ground, clouds
    job = null, // cubes in the making
    want = 64,
    compiled = false;
  ball.visible = false;
  const compile = async () => {
    const old = R.getRenderTarget(),
      s = new THREE.Scene(),
      dim = cube(4, half);
    s.add(...makers.filter(Boolean).map(m => new THREE.Mesh(flat, m)));
    R.setRenderTarget(dim);
    try {
      const all = [R.compileAsync(s, still), R.compileAsync(group, new THREE.PerspectiveCamera(), U.scenes.near)];
      R.setRenderTarget(old);
      await Promise.all(all);
    } catch {
      R.setRenderTarget(old);
    }
    dim.dispose();
    compiled = true;
    U.wake();
  };
  compile();
  function work(px) {
    if (!compiled) return;
    want = Math.min(most, px < 26 ? 64 : px < 170 ? 256 : px < 420 ? 512 : 1024);
    if (!job && (!now[0] || now[0].size < want)) {
      const size = now[0] || want <= 64 ? want : 64; // something at once, then the fine one
      job = [baking(U, makers[0], size, half), makers[1] && baking(U, makers[1], Math.min(size, 512), THREE.UnsignedByteType)];
    }
    if (!job) return;
    U.wake(400);
    const all = job[0].size <= 64 ? 99 : 1;
    if (!job[0].step(all) || (job[1] && !job[1].step(all))) return;
    for (const c of now) c?.target.dispose();
    now = job;
    job = null;
    uniforms.uMap.value = now[0].target.texture;
    uniforms.uSky.value = now[1]?.target.texture || null;
    uniforms.uRes.value = now[0].size;
    ball.visible = true;
  }

  const rel = [0, 0, 0],
    to = [0, 0, 0],
    up = uniforms.uUp.value,
    E1 = uniforms.uE1.value,
    E2 = uniforms.uE2.value,
    L = new THREE.Vector3(),
    L2 = new THREE.Vector3();
  return {
    group,
    style: S,
    get ready() {
      return ball.visible;
    },
    /** Whether the ground is as fine as it gets at this distance, and how fine that is. */
    get done() {
      return ball.visible && !job && now[0].size >= want;
    },
    get size() {
      return now[0]?.size || 0;
    },
    update(f, place, sun = U.sun, sun2) {
      U.rel(place, rel);
      const far = length(rel),
        px = (r / Math.max(far, r)) * f.px;
      work(px);
      if (!ball.visible) {
        if (shell) shell.mesh.visible = false;
        if (rings) rings.visible = false;
        for (const t of tails) t.visible = false;
        return;
      }
      between(place, sun.place, to);
      let n = length(to) || 1;
      L.set(to[0] / n, to[1] / n, to[2] / n);
      up.set(-rel[0], -rel[1], -rel[2]);
      // one that is pulled long is worked out as a ball in a space that is pulled with it
      if (long) up.addScaledVector(L, -up.dot(L) * (long / (1 + long)));
      const off = up.length();
      up.divideScalar(off);
      uniforms.uLong.value.set(L.x, L.y, L.z, long);
      E1.set(0, 0, 1);
      if (Math.abs(up.z) > 0.9) E1.set(1, 0, 0);
      E1.cross(up).normalize();
      E2.crossVectors(up, E1);
      // which way it is turned: the same side to the star for ever, or once round in its day
      if (locked) {
        X.copy(L).addScaledVector(Z, -L.dot(Z)).normalize();
        Y.crossVectors(Z, X);
      } else {
        const a = turn0 + ((f.d / S.day) % 1) * 2 * Math.PI;
        Y.crossVectors(Z, X0);
        X.copy(X0).multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a));
        Y.crossVectors(Z, X);
      }
      into(up, uniforms.oUp.value);
      into(E1, uniforms.oE1.value);
      into(E2, uniforms.oE2.value);
      into(L, uniforms.oSun.value);
      const alt = Math.max(off / r - 1, 1e-6),
        c = daylight(sun.teff || 5772).map(v => v * 0.85); // as bright as the planets of the Sun
      uniforms.uLight.value.set(c[0], c[1], c[2]);
      uniforms.uStar?.value.copy(uniforms.uLight.value);
      if (sun2) {
        between(place, sun2.place, to);
        const n2 = length(to),
          k = 0.85 * Math.min(1, ((sun2.lum || 0) / (sun.lum || 1)) * (n / n2) ** 2),
          c2 = daylight(sun2.teff);
        into(L2.set(to[0] / n2, to[1] / n2, to[2] / n2), uniforms.oSun2.value);
        uniforms.uLight2.value.set(c2[0] * k, c2[1] * k, c2[2] * k);
      }
      uniforms.uAlt.value = alt;
      uniforms.uSink.value = S.gas ? 0 : 0.0011 * Math.min(1, Math.max(0, (0.25 - alt) / 0.2));
      uniforms.uFlow.value = (f.now / 90000) % 1;
      // below the clouds there are none: they thin out while one comes down through them
      uniforms.uClouds.value = Math.min(1, Math.max(0, (alt / uniforms.uSkyHigh.value - 1.6) / 3));
      const w = f.now / 5e6;
      uniforms.uDrift.value.set(Math.cos(w), -Math.sin(w), 0, Math.sin(w), Math.cos(w), 0, 0, 0, 1);
      if (shell) shell.update(rel, [L.x, L.y, L.z], c);
      if (rings) {
        rings.visible = true;
        rings.material.uniforms.rel.value.set(rel[0], rel[1], rel[2]);
        rings.material.uniforms.sun.value.copy(L);
      }
      for (const t of tails) {
        const u = t.material.uniforms;
        t.visible = px > 3;
        u.rel.value.set(rel[0], rel[1], rel[2]);
        u.D.value.copy(L).multiplyScalar(u.to.value ? 1 : -1);
        u.B.value.crossVectors(Z, L).normalize();
      }
      if (px > 30 && (S.gas || S.aurora || S.type === 'lava' || tails.length)) U.stir(12);
    },
    dispose() {
      for (const c of [...now, ...(job || [])]) c?.target.dispose();
      keep(U, id, ball.material);
      keep(U, 'bake ' + JSON.stringify(makers[0].defines), makers[0]);
      if (makers[1]) keep(U, 'sky ' + JSON.stringify(makers[1].defines), makers[1]);
      shell?.dispose();
      if (rings) keep(U, 'rings', rings.material);
      for (const t of tails) keep(U, 'tail', t.material);
    },
  };
}
