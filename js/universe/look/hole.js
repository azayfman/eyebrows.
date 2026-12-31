// A black hole. Every ray of light is followed through the curved space around it (Schwarzschild's solution), so the shadow, the ring of light,
// the far side of the disc that seems to stand above it and the bent sky all come out by themselves.
//
// A ray stays in one plane through the middle, so one number is enough to follow it: u = 1 / distance, which changes with the angle p
// around the hole as u'' = 1.5 u² - u (in units of the size of the horizon). The disc is crossed at angles that are known beforehand.
import * as THREE from '../../../vendor/three.mjs';
import { NOISE, dice } from '../glsl.js';
import { PC } from '../space.js';

/** Radius of the horizon in km for a mass in suns. */
export const horizon = suns => 2.95325008 * suns;

/** A cap of the sky around the camera: x runs from the hole outwards (0 to 1), y around it. */
let cap;
function skyCap() {
  if (cap) return cap;
  const at = [],
    idx = [],
    n = 48,
    m = 40;
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) at.push((i / m) ** 1.6, (j / n) * Math.PI * 2, 0);
  for (let i = 0; i < m; i++)
    for (let j = 0; j < n; j++) {
      const k = i * (n + 1) + j;
      idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
    }
  cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  cap.setIndex(idx);
  return cap;
}

/** Light of the disc: used in the bent picture close to the hole and by the flat disc farther out, so that one goes over into the other. */
const DISC = /* glsl */ `
uniform float uTime;
uniform vec4 uDisc;    // inner edge, outer edge (in horizons), temperature that the hottest part seems to have, light
uniform vec2 uThick;   // for a thick cloud: its height, how fast it turns (1: as fast as is needed to stay up)
uniform vec3 uN, uA1, uA2; // axis of the disc and two directions in it
uniform vec4 uGrain;   // seed, how rough, speed of turning, how solid
vec3 glowing(float k){ // colour of a glowing body without its strength, more vivid than heat() so that the parts of a disc differ
  float t = clamp(k, 900., 30000.) / 100.; vec3 c;
  c.r = t <= 66. ? 1. : clamp(1.2929362 * pow(t - 60., -.1332047592), 0., 1.);
  c.g = t <= 66. ? clamp(.39008158 * log(t) - .63184144, 0., 1.) : clamp(1.1298909 * pow(t - 60., -.0755148492), 0., 1.);
  c.b = t >= 66. ? 1. : t <= 19. ? 0. : clamp(.54320679 * log(t - 10.) - 1.19625409, 0., 1.);
  return c * c * c;
}
float seen(float foot, float grain){ return smoothstep(.7, .2, foot * grain); } // streaks finer than a pixel are left out
float swirl(float lr, float a, float foot){ // gas drawn out into streaks along the way it flows. foot: how much of lr one pixel covers
  vec2 q = vec2(cos(a), sin(a)); vec3 o = vec3(uGrain.x); float w, s = .34 * snoise(vec3(q * 1.1, lr * 3.) + o);
  lr += .035 * snoise(vec3(q * 2.3, lr * 6.) + o * 1.3); // the streaks sway a little
  if ((w = seen(foot, 11.)) > 0.) s += w * .34 * snoise(vec3(q * 1.7, lr * 11.) + o * 1.7);
  if ((w = seen(foot, 29.)) > 0.) s += w * .27 * snoise(vec3(q * 2.9, lr * 29.) + o * 2.3);
  if ((w = seen(foot, 71.)) > 0.) s += w * .20 * snoise(vec3(q * 5.3, lr * 71.) + o * 3.1);
  if ((w = seen(foot, 163.)) > 0.) s += w * .14 * snoise(vec3(q * 9.7, lr * 163.) + o * 4.7);
  if ((w = seen(foot, 380.)) > 0.) s += w * .10 * snoise(vec3(q * 21., lr * 380.) + o * 5.9);
  if ((w = seen(foot, 900.)) > 0.) s += w * .07 * snoise(vec3(q * 47., lr * 900.) + o * 6.7);
  return s;
}
// r: distance from the middle, a: angle on the disc, g: how much the light gains or loses on its way (motion and gravity). rgb: light, a: how solid
vec4 discAt(float r, float a, float g, float foot){
  float x = uDisc.x / r; if (x >= 1.) return vec4(0.);
  float speed = uGrain.z * pow(min(3. / r, 1.6), 1.5), lr = log(r), span = 26., t = uTime / span;
  // the inner gas turns faster than the outer and would be wound up without end: two copies start anew in turn and hide each other's start
  float p0 = fract(t), p1 = fract(t + .5), k = abs(2. * p0 - 1.);
  float n0 = swirl(lr, a - speed * (p0 - .5) * span, foot), n1 = swirl(lr + 7.3, a - speed * (p1 - .5) * span, foot);
  float n = mix(n0, n1, k) / sqrt(k * k + (1. - k) * (1. - k)), rough = uGrain.y, edge = smoothstep(uDisc.y, uDisc.y * .4, r);
  float body = clamp(.6 + rough * n * 1.35, 0., 1.5), T = pow(x, .75) * pow(max(1. - sqrt(x), 0.), .25) / .488; // 1 where it is hottest
  float lit = pow(T * g, 3.) * (.12 + body * body * 1.35) * edge, dull = .05 * pow(x, .16) * smoothstep(.5, .12, x) * body * body * edge; // light from inside that falls on the outer parts
  vec3 c = glowing(uDisc.z * pow(T, .8) * g * (.9 + .2 * rough * n)) * lit + glowing(uDisc.z * .5) * dull;
  return vec4(c * uDisc.w, clamp((.3 + body) * edge * uGrain.w * smoothstep(1., .93, x), 0., 1.));
}
#ifdef THICK
uniform highp sampler3D uGrit; // noise that has been worked out before
// thin gas that is hotter than hot, in a thick cloud down to the horizon. at: direction from the middle. rgb: light on a length of 1, a: how much it hides
float gritAt(float turn, float lr, float z, float i){
  return 1.5 * textureLod(uGrit, vec3(turn, lr * .42 + i * .3, z * .1 + uGrain.x), 0.).x + .9 * textureLod(uGrit, vec3(turn * 3., lr * 1.1, z * .3 + .5), 0.).x - 1.2;
}
vec4 cloudAt(float r, vec3 at, float g){
  float z = dot(at, uN) / uThick.x, dens = exp(-z * z) * smoothstep(uDisc.y, uDisc.y * .3, r);
  float speed = uGrain.z * pow(min(3. / r, 1.6), 1.5), lr = log(r), t = uTime / 22., a = atan(dot(at, uA2), dot(at, uA1)) * .15915494 - lr * .25 + uGrain.x;
  float p0 = fract(t), p1 = fract(t + .5), k = abs(2. * p0 - 1.), s = speed * 22. * .15915494;
  float n = mix(gritAt(a - s * (p0 - .5), lr, z, 0.), gritAt(a + .37 - s * (p1 - .5), lr, z, 1.), k);
  n = clamp(.72 + uGrain.y * n / sqrt(k * k + (1. - k) * (1. - k)), .05, 2.4);
  float lit = dens * n * n * pow(3. / r, 2.4) * .3;
  return vec4(glowing(uDisc.z * mix(1., g, .7) * (.9 + .14 * n)) * pow(g, 3.) * uDisc.w * lit, lit * uGrain.w);
}
#endif
`;

const LENS = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE}${DISC}
uniform float uD;         // distance of the camera in horizons
uniform float uCap;       // angle of the cap
uniform vec3 uX, uE1, uE2; // from the hole to the camera, and two directions across
uniform sampler2D uSeen;  // the picture so far
uniform samplerCube uSky; // the sky all around, coarse, for light from outside the picture
uniform mat4 uProj; uniform mat3 uView; uniform float uSkyOn, uSkySize, uPx, uFade, uGain, uStepP;
varying vec2 vQ;
vec3 sky(vec3 d, vec3 straight){
  // where much sky is squeezed into one pixel, a smaller copy of the picture is used, so that stars do not glitter
  float squeeze = min(length(fwidth(d)), 1.);
  vec3 far = textureLod(uSky, d, clamp(log2(squeeze * uSkySize), 0., 6.)).rgb * uSkyOn; vec3 v = uView * d;
  if (v.z > -.01) return far;
  vec4 c = uProj * vec4(v, 1.); vec2 uv = c.xy / c.w; float in_ = smoothstep(1.04, mix(1., .55, smoothstep(.96, .5, dot(d, straight))), max(abs(uv.x), abs(uv.y))); // no visible border between the two
  return in_ <= 0. ? far : mix(far, textureLod(uSeen, uv * .5 + .5, clamp(log2(squeeze * uPx), 0., 6.)).rgb, in_);
}
float bend(float u){ return u * (1.5 * u - 1.); }
void main(){
  #include <logdepthbuf_fragment>
  float pixel = max(length(dFdx(vQ)), length(dFdy(vQ))), al = length(vQ), sa = sin(al), ca = cos(al); vec2 e = vQ / max(al, 1e-6);
  vec3 X = uX, Y = uE1 * e.x + uE2 * e.y, straight = -X * ca + Y * sa;
  float u0 = 1. / uD, f0 = sqrt(max(1. - u0, 1e-7)), b = sa * uD / f0; // b: how far beside the middle the ray would pass
  float XN = dot(X, uN), YN = dot(Y, uN), bz = -b * dot(cross(X, Y), uN);
  vec3 light = vec3(0.); float left = 1.;
  bool disc = uDisc.w > 0.;
  vec3 d = straight; bool lost = false;
  if (b > 60. && uD > 60. && uDisc.y < 55.) {
    // far out a formula is exact enough
    float t = (1. + ca) / b + 2.945 / (b * b) * (.5 + .5 * ca), w = smoothstep(uCap, uCap * .55, al);
    d = -X * cos(al - t * w) + Y * sin(al - t * w);
  } else {
    float u = u0, v = u0 * f0 * ca / max(sa, 1e-5), p = 0., h = uStepP, flat_ = max(length(vec2(XN, YN)), 1e-4), base = atan(-XN, YN);
    float turnAt = base <= 0. ? base + PI : base;
    bool out_ = false; float end = 0.;
    for (int i = 0; i < STEPS; i++) {
      // near the axis of the ray the angle hardly changes while the distance does: small steps there
      float k = min(h, .35 * max(u, .02) / max(abs(v), 1e-4)); k = max(k, h * .02);
      float a1 = bend(u), u2 = u + v * k * .5, v2 = v + a1 * k * .5, a2 = bend(u2), u3 = u + v2 * k * .5, v3 = v + a2 * k * .5, a3 = bend(u3), u4 = u + v3 * k, v4 = v + a3 * k;
      float un = u + k * (v + 2. * v2 + 2. * v3 + v4) / 6., vn = v + k * (a1 + 2. * a2 + 2. * a3 + bend(u4)) / 6.;
      float pn = p + k;
#ifdef THICK
      if (un > 0.) {
        float um = .5 * (u + un), r = 1. / um, pm = p + .5 * k, dr = 1. / max(u, 1e-4) - 1. / max(un, 1e-4), ds = min(sqrt(dr * dr + r * r * k * k), 1.6 * r);
        if (r < uDisc.y && um < 1.) {
          float om = .70710678 * pow(um, 1.5) * uThick.y, g = sqrt(max(1. - um - om * om * r * r, .004)) / max(1. - om * bz, .05) / f0;
          vec4 c = cloudAt(r, X * cos(pm) + Y * sin(pm), min(g, 2.6));
          light += left * c.rgb * ds; left *= exp(-c.a * ds);
        }
      }
#else
      if (disc && turnAt <= pn) {
        float s = clamp((turnAt - p) / k, 0., 1.), s2 = s * s, s3 = s2 * s;
        float uc = (2. * s3 - 3. * s2 + 1.) * u + (s3 - 2. * s2 + s) * k * v + (3. * s2 - 2. * s3) * un + (s3 - s2) * k * vn;
        if (uc > 0. && uc < 1.) {
          float r = 1. / uc;
          if (r > uDisc.x && r < uDisc.y) {
            // light from gas that comes towards us is brighter and bluer, and gravity takes some of it away
            float om = .70710678 * pow(uc, 1.5), g = sqrt(max(1. - uc - om * om * r * r, .02)) / max(1. - om * bz, .05) / f0;
            vec3 at = X * cos(turnAt) + Y * sin(turnAt);
            // how much of the disc a pixel covers: more where the ray only grazes it, much more in the second and third picture of the disc
            float slope = -(s * vn + (1. - s) * v) / uc, foot = pixel * uD / r * sqrt(1. + slope * slope) / flat_ * (turnAt > PI ? 25. : 1.);
            vec4 c = discAt(r, atan(dot(at, uA2), dot(at, uA1)), min(g, 3.), foot);
            // seen from the edge the gas is thicker
            c.a = 1. - pow(1. - min(c.a, .995), 1. + .8 * (1. - flat_));
            light += left * c.rgb; left *= 1. - c.a;
          }
        }
        turnAt += PI;
      }
#endif
      u = un; v = vn;
      if (u <= 0.) { end = p + k * clamp(1. + u / max(-v * k, 1e-9), 0., 1.); out_ = true; break; }
      p = pn;
      if (u >= 1. || left < .01) { lost = true; break; }
    }
    if (out_) d = X * cos(end) + Y * sin(end);
    else lost = true;
  }
  if (!lost) light += left * sky(d, straight) * uGain;
  gl_FragColor = vec4(light * uFade, 1.);
}
`;

/** A block of soft noise that goes on without a seam in every direction. */
let grit = null;
function gritBlock() {
  if (grit) return grit;
  const n = 48,
    data = new Uint8Array(n ** 3),
    rnd = dice('grit');
  for (const [cells, share] of [
    [6, 0.6],
    [16, 0.4],
  ]) {
    const v = Float32Array.from({ length: cells ** 3 }, rnd),
      at = (x, y, z) => v[((z % cells) * cells + (y % cells)) * cells + (x % cells)],
      side = Array.from({ length: n }, (_, i) => {
        const x = (i / n) * cells,
          c = Math.floor(x),
          t = x - c;
        return [c, t * t * (3 - 2 * t)];
      }),
      mix = (a, b, t) => a + (b - a) * t;
    let i = 0;
    for (const [z, tz] of side)
      for (const [y, ty] of side)
        for (const [x, tx] of side) {
          const face = q => mix(mix(at(x, y, q), at(x + 1, y, q), tx), mix(at(x, y + 1, q), at(x + 1, y + 1, q), tx), ty);
          data[i++] += 255 * share * mix(face(z), face(z + 1), tz);
        }
  }
  grit = new THREE.Data3DTexture(data, n, n, n);
  grit.format = THREE.RedFormat;
  grit.minFilter = grit.magFilter = THREE.LinearFilter;
  grit.wrapS = grit.wrapT = grit.wrapR = THREE.RepeatWrapping;
  grit.unpackAlignment = 1;
  grit.needsUpdate = true;
  return grit;
}

const kept = new Map();
/** Shared by all holes: the picture so far, and a small picture of the whole sky for light that comes from outside the frame. */
let shared = null;
function around(U) {
  if (shared) return shared;
  const type =
      U.renderer.extensions.has('EXT_color_buffer_float') || U.renderer.extensions.has('EXT_color_buffer_half_float')
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType,
    size = U.q.name === 'low' ? 256 : 512,
    cube = new THREE.WebGLCubeRenderTarget(size, {
      type,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    }),
    faces = [
      [
        [0, 1, 0],
        [1, 0, 0],
      ],
      [
        [0, 1, 0],
        [-1, 0, 0],
      ],
      [
        [0, 0, -1],
        [0, 1, 0],
      ],
      [
        [0, 0, 1],
        [0, -1, 0],
      ],
      [
        [0, 1, 0],
        [0, 0, 1],
      ],
      [
        [0, 1, 0],
        [0, 0, -1],
      ],
    ],
    cams = [
      [U.scenes.far, new THREE.PerspectiveCamera(-90, 1, 1e-9, 1e6)],
      [U.scenes.mid, new THREE.PerspectiveCamera(-90, 1, 1e-10, 1e9)],
    ],
    from = [NaN, 0, 0];
  let seen = null,
    next = 0,
    done = 0,
    drawn = -1;
  return (shared = {
    cube,
    size,
    get ready() {
      return Math.min(1, done / 6);
    },
    /** One side of the sky. Called before a picture, while a hole is near. */
    turn(f) {
      const c = U.cam.at,
        x = c.a.at.map((v, i) => v + c.p[i] / PC);
      // far from where the sky was taken: all sides anew
      if (!(Math.hypot(x[0] - from[0], x[1] - from[1], x[2] - from[2]) < 0.05)) {
        x.forEach((v, i) => (from[i] = v));
        done = 0;
      } else if (done >= 6 && f.now - drawn < 400) return;
      drawn = f.now;
      const { uPx, uDpr, uRes, uWarp, uFaint } = U.u,
        old = [uPx.value, uDpr.value, uWarp?.value],
        w = uRes.value.x,
        h = uRes.value.y,
        [up, to] = faces[next];
      uPx.value = size / 2;
      uDpr.value = Math.max(0.9, (old[1] * size) / 2 / old[0]);
      if (uWarp) uWarp.value = 0;
      uFaint.value -= 1.5; // its pixels are larger: with as many faint stars it would be brighter than the picture
      uRes.value.set(size, size);
      U.renderer.setRenderTarget(cube, next);
      U.renderer.setClearColor(0x000000, 1);
      U.renderer.clear(true, false, false);
      for (const [scene, cam] of cams) {
        cam.up.set(...up);
        cam.lookAt(...to);
        cam.updateMatrixWorld();
        U.renderer.render(scene, cam);
      }
      U.renderer.setRenderTarget(null);
      [uPx.value, uDpr.value] = old;
      if (uWarp) uWarp.value = old[2];
      uFaint.value += 1.5;
      uRes.value.set(w, h);
      next = (next + 1) % 6;
      done++;
    },
    /** Copies what has been drawn so far, also from a picture with several samples in a pixel. */
    grab(renderer) {
      const main = renderer.getRenderTarget(),
        gl = renderer.getContext(),
        { width, height } = main;
      if (!seen || seen.width !== width || seen.height !== height) {
        seen?.dispose();
        seen = new THREE.WebGLRenderTarget(width, height, {
          type,
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
        });
        renderer.initRenderTarget(seen);
      }
      const a = renderer.properties.get(main),
        b = renderer.properties.get(seen),
        src = a.__webglMultisampledFramebuffer || a.__webglFramebuffer;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.__webglFramebuffer);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, src);
      const tex = renderer.properties.get(seen.texture).__webglTexture;
      renderer.state.activeTexture(gl.TEXTURE0);
      renderer.state.bindTexture(gl.TEXTURE_2D, tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      return seen.texture;
    },
  });
}

const basis = n => {
  const z = new THREE.Vector3(...n).normalize(),
    x = Math.abs(z.z) < 0.9 ? new THREE.Vector3(0, 0, 1).cross(z).normalize() : new THREE.Vector3(1, 0, 0).cross(z).normalize();
  return [z, x, new THREE.Vector3().crossVectors(z, x)];
};

/**
 * o: { id, suns, axis: [x, y, z] of the disc, disc: { inner, outer, kelvin, light, rough, speed, solid, thick } or nothing for a quiet hole }.
 * Gives { group, r, update(f, place), fade }.
 */
export function holeBody(U, o) {
  const r = horizon(o.suns),
    rnd = dice('hole ' + o.id),
    A = around(U),
    d = o.disc,
    thick = !!d?.thick,
    [N, A1, A2] = basis(o.axis || [rnd() - 0.5, rnd() - 0.5, rnd() + 0.2]),
    group = new THREE.Group(),
    uniforms = {
      uTime: U.u.uTime,
      uD: { value: 100 },
      uCap: { value: 1 },
      uX: { value: new THREE.Vector3() },
      uE1: { value: new THREE.Vector3() },
      uE2: { value: new THREE.Vector3() },
      uN: { value: N },
      uA1: { value: A1 },
      uA2: { value: A2 },
      uDisc: { value: new THREE.Vector4(d?.inner ?? 3, d?.outer ?? 0, d?.kelvin ?? 5200, d ? (d.light ?? 1) : 0) },
      uThick: { value: new THREE.Vector2(d?.high ?? 0.42, 0.72) },
      uGrain: { value: new THREE.Vector4(rnd() * 60, d?.rough ?? 1, d?.speed ?? 0.42, d?.solid ?? 0.9) },
      uSeen: { value: null },
      ...(thick ? { uGrit: { value: gritBlock() } } : {}),
      uSky: { value: A.cube.texture },
      uSkyOn: { value: 0 },
      uSkySize: { value: A.size * 0.64 },
      uPx: U.u.uPx,
      uProj: { value: new THREE.Matrix4() },
      uView: { value: new THREE.Matrix3() },
      uFade: { value: 1 },
      uGain: { value: 1 },
      uStepP: { value: 0.15 },
      uSize: { value: r },
    },
    steps = U.q.steps > 50 ? 110 : U.q.steps > 30 ? 72 : 48,
    lens = new THREE.Mesh(
      skyCap(),
      new THREE.ShaderMaterial({
        uniforms,
        defines: { STEPS: steps, ...(thick ? { THICK: 1 } : {}) },
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          uniform float uCap, uD, uSize; uniform vec3 uX, uE1, uE2; varying vec2 vQ;
          void main(){ float t = position.x * uCap; vec2 e = vec2(cos(position.y), sin(position.y)); vQ = e * t;
            vec3 p = (-uX * cos(t) + (uE1 * e.x + uE2 * e.y) * sin(t)) * uD * uSize;
            gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.);
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: LENS,
        transparent: true,
        blending: THREE.NoBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      }),
    );
  uniforms.uStepP.value = 11 / steps;
  lens.frustumCulled = false;
  lens.renderOrder = 10; // after everything that it bends
  lens.onBeforeRender = (renderer, scene, camera) => {
    uniforms.uSeen.value = A.grab(renderer);
    uniforms.uProj.value.copy(camera.projectionMatrix);
    uniforms.uView.value.setFromMatrix4(camera.matrixWorldInverse);
  };
  group.add(lens);
  const rel = [0, 0, 0],
    X = uniforms.uX.value,
    E1 = uniforms.uE1.value,
    E2 = uniforms.uE2.value;
  return {
    group,
    r,
    axis: N,
    uniforms,
    /** Makes the shader ready without holding up the picture. */
    async compile() {
      const R = U.renderer,
        old = R.getRenderTarget();
      R.setRenderTarget(A.cube); // light, not screen colours, as in the real picture
      try {
        const done = R.compileAsync(group, new THREE.PerspectiveCamera(), U.scenes.near);
        R.setRenderTarget(old);
        await done;
      } catch {
        R.setRenderTarget(old); // it will be made when it is first drawn
      }
    },
    /** 0: all is black, 1: as it is. */
    set fade(v) {
      uniforms.uFade.value = v;
    },
    update(f, place) {
      U.rel(place, rel);
      const km = Math.hypot(rel[0], rel[1], rel[2]),
        D = Math.max(km / r, 1.00001),
        ring = Math.sqrt(2 / D), // where a star right behind it would be seen as a ring
        cap = Math.min(Math.PI, Math.max(ring * 6.5, d ? (d.outer * 1.25) / D : 0));
      group.visible = ring * f.px > 1.2 || uniforms.uFade.value < 1;
      if (!group.visible) return;
      X.set(-rel[0] / km, -rel[1] / km, -rel[2] / km);
      E1.set(0, 0, 1);
      if (Math.abs(X.z) > 0.9) E1.set(1, 0, 0);
      E1.cross(X).normalize();
      E2.crossVectors(X, E1);
      uniforms.uD.value = D;
      uniforms.uCap.value = cap > 1.35 || uniforms.uFade.value < 1 ? Math.PI : cap;
      uniforms.uGain.value = Math.min(6, (1 - 1 / D) ** -0.75);
      if (ring * f.px > 12) A.turn(f);
      uniforms.uSkyOn.value = A.ready;
      U.wake(200);
    },
    dispose() {
      // the first of each kind stays, so that its shader need not be made again
      if (kept.has(thick)) lens.material.dispose();
      else kept.set(thick, lens.material);
    },
  };
}
