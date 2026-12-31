// Clouds one can fly through, and the box of noise that gives them (and the Milky Way) their fine structure.
import * as THREE from '../../../vendor/three.mjs';

const TILED = /* glsl */ `
uint mixer(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; return v.x; }
vec3 lean(ivec3 c, int n, uint s){ c = ((c % n) + n) % n; uint h = mixer(uvec3(c) + s * uvec3(7919u, 104729u, 1299709u));
  float z = float(h & 0xffffu) / 32767.5 - 1., a = float(h >> 16u) * 9.587379924285257e-5, r = sqrt(max(0., 1. - z * z)); return vec3(r * cos(a), r * sin(a), z); }
// noise that repeats after n cells
float tile(vec3 p, int n, uint s){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  #define L(x,y,z) dot(lean(i + ivec3(x,y,z), n, s), f - vec3(x,y,z))
  return 1.55 * mix(mix(mix(L(0,0,0), L(1,0,0), u.x), mix(L(0,1,0), L(1,1,0), u.x), u.y), mix(mix(L(0,0,1), L(1,0,1), u.x), mix(L(0,1,1), L(1,1,1), u.x), u.y), u.z); }
float cells(vec3 p, int n, uint s){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 9.;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { ivec3 o = ivec3(x, y, z); vec3 r = vec3(o) + .5 + .45 * lean(i + o, n, s) - f; d = min(d, dot(r, r)); }
  return 1. - sqrt(d); }`;

let box;
/**
 * A cube of noise that repeats in every direction, 0 to 1 with .5 in the middle:
 * r: soft (4 cells and finer), g: threads, b: heaps, a: fine grain (16 cells and finer). Made once, on the graphics chip.
 */
export function noiseBox(U) {
  if (box) return box;
  const n = U.q.name === 'high' ? 128 : 64,
    t = new THREE.WebGL3DRenderTarget(n, n, n, { type: THREE.UnsignedByteType, depthBuffer: false }),
    m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { z: { value: 0 } },
      vertexShader:
        'in vec3 position; out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; precision highp int; in vec2 v; uniform float z; out vec4 o; ${TILED}
        void main(){ vec3 p = vec3(v, z);
          float a = tile(p, 4, 1u) + .5 * tile(p, 8, 2u) + .25 * tile(p, 16, 3u) + .125 * tile(p, 32, 4u);
          float g = 0., k = .55, w = 1.; int c = 4; for (int i = 0; i < 4; i++) { float r = 1. - abs(tile(p + .07 * a, c, uint(i) + 11u)) * 1.9; r = clamp(r, 0., 1.); r *= r; g += k * r * w; w = clamp(r * 1.7, 0., 1.); k *= .55; c *= 2; }
          float h = .62 * cells(p, 5, 21u) + .26 * cells(p, 10, 22u) + .12 * cells(p, 20, 23u);
          float f = tile(p, 16, 31u) + .6 * tile(p, 32, 32u);
          o = vec4(.5 + .42 * a, g * .95, h, .5 + .4 * f); }`,
      depthTest: false,
      depthWrite: false,
    });
  t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.RepeatWrapping;
  t.texture.minFilter = THREE.LinearMipmapLinearFilter;
  t.texture.magFilter = THREE.LinearFilter;
  t.texture.generateMipmaps = false;
  bakeBox(U, t, m, m.uniforms.z);
  // the smaller copies only once, when all layers are there
  const gl = U.renderer.getContext();
  gl.bindTexture(gl.TEXTURE_3D, U.renderer.properties.get(t.texture).__webglTexture);
  gl.generateMipmap(gl.TEXTURE_3D);
  U.renderer.resetState();
  m.dispose();
  return (box = t.texture);
}

const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const one = new THREE.Scene(),
  eye = new THREE.Camera(),
  tri = new THREE.Mesh(TRI);
tri.frustumCulled = false;
one.add(tri);

/** Draws a material over the whole of a target. */
export function paint(U, material, target, layer = 0) {
  tri.material = material;
  U.renderer.setRenderTarget(target, layer);
  U.renderer.render(one, eye);
}
/** Fills the layers from..to of a box. z: the uniform that says how deep a layer lies (0 to 1). */
export function bakeBox(U, target, material, z, from = 0, to = target.depth) {
  for (let i = from; i < to; i++) {
    z.value = (i + 0.5) / target.depth;
    paint(U, material, target, i);
  }
  U.renderer.setRenderTarget(null);
}
/** A picture file of ours as a texture with the numbers exactly as they were written. */
export async function picture(U, path) {
  const b = await createImageBitmap(new Blob([await U.load(path)]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
    t = new THREE.Texture(b);
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.onUpdate = () => b.close();
  return t;
}

const FOG = /* glsl */ `
uniform sampler2D low, was; uniform vec2 uLow, uFull, uShift; uniform mat3 uRay, uBefore; uniform vec3 uGone; uniform float n; in vec2 v; out vec4 o;
DEPTH
vec4 soft(vec2 g){ // a tent over four small pixels: hides the different starting points of neighbours
  vec4 s = vec4(0.); float k = 0.; ivec2 c = ivec2(floor(g - .5)), top = ivec2(uLow) - 1;
  for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) { ivec2 p = c + ivec2(x, y); vec2 d = abs(vec2(p) + .5 - g); float w = max(0., 2.2 - d.x) * max(0., 2.2 - d.y); s += w * texelFetch(low, clamp(p, ivec2(0), top), 0); k += w; }
  return s / k; }
void main(){
  vec2 u = v * .5 + .5, g = u * uLow - uShift; // where this pixel lies among the small ones, whose middles are shifted a little in every picture
  vec4 even = soft(g);
  if (n < .5) { o = even; return; }
  vec3 d = uRay * vec3(v, 1.); float len = length(d); d /= len;
  vec3 b = transpose(uBefore) * (d * depth(d) + uGone); // the same place, seen by the camera of the last picture
  vec2 e = b.xy / b.z / vec2(dot(uBefore[0], uBefore[0]), dot(uBefore[1], uBefore[1])), at = e * .5 + .5;
  float moved = length((e - v) * uFull * .5);
  if (b.z <= 0. || max(abs(e.x), abs(e.y)) > 1.) { o = even; return; }
  ivec2 c = ivec2(floor(g)), top = ivec2(uLow) - 1; vec4 now = texelFetch(low, clamp(c, ivec2(0), top), 0), a = now, z = now;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec4 s = texelFetch(low, clamp(c + ivec2(x, y), ivec2(0), top), 0); a = min(a, s); z = max(z, s); }
  vec4 old = texture(was, at), slack = (z - a) * .35 + .002;
  float still = 1. - smoothstep(.02, .6, moved);
  old = mix(clamp(old, a - slack, z + slack), old, still);
  // a small pixel says most about the pixel that lies in its middle
  vec2 off = (g - floor(g) - .5) * uFull / uLow; float w = exp(-dot(off, off) * 1.1);
  float many = mix(min(n, 10.), n, still) * .42;
  o = mix(mix(old, even, (1. - still) * .12), now, w / (w + many)); }`;

/**
 * Draws something soft and costly small and makes it sharp again: every picture looks through slightly other points, and all of them
 * are added up while the camera stands still, or carried along while it moves.
 * part: how many times smaller (2 or 3). order: renderOrder of the result in the mid picture. depth: GLSL "float depth(vec3 d)", how far away
 * what one sees in a direction (length 1, axes as in uRay) is; uniforms: what that needs.
 * Each picture: start(f, moved) gives { uRay, uJitter, uFrame } filled for this picture; then draw into .low; then finish(w).
 */
export function fog(U, { part = 2, order = 0, depth = 'float depth(vec3 d){ return 1e6; }', uniforms = {}, turn = null }) {
  const make = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }),
    low = make(),
    full = [make(), make()],
    uRay = { value: new THREE.Matrix3() },
    uShift = { value: new THREE.Vector2() },
    uFrame = { value: 0 },
    uLow = { value: new THREE.Vector2() },
    uFull = { value: new THREE.Vector2() },
    before = new THREE.Matrix3(),
    m4 = new THREE.Matrix4(),
    blend = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        ...uniforms,
        low: { value: low.texture },
        was: { value: null },
        uBefore: { value: before },
        uGone: { value: new THREE.Vector3() },
        n: { value: 0 },
        uRay,
        uShift,
        uLow,
        uFull,
      },
      vertexShader: 'out vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: FOG.replace('DEPTH', depth),
      depthTest: false,
      depthWrite: false,
    }),
    over = new THREE.Mesh(
      TRI,
      new THREE.ShaderMaterial({
        uniforms: { a: { value: null }, w: { value: 1 } },
        vertexShader: 'varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader:
          'uniform sampler2D a; uniform float w; varying vec2 u; void main(){ vec4 c = texture2D(a, u); gl_FragColor = vec4(max(c.rgb, 0.) * w, mix(1., clamp(c.a, 0., 1.), w)); }',
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.SrcAlphaFactor,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
  over.frustumCulled = false;
  over.renderOrder = order;
  over.visible = false;
  let n = 0,
    frame = 0,
    flip = 0;
  const halton = (i, b) => {
    let f = 1,
      r = 0;
    while (i > 0) {
      f /= b;
      r += f * (i % b);
      i = Math.floor(i / b);
    }
    return r;
  };
  return {
    mesh: over,
    low,
    uniforms: { uRay, uShift, uFrame, uLow },
    /** Forgets the pictures so far. */
    reset: () => (n = 0),
    /**
     * gone: how far the camera has moved since the last picture, in the unit of depth and on the axes of uRay. near: the closest depth that counts.
     * Gives false when nothing has changed and enough pictures have been added up: then there is nothing to draw.
     */
    start(f, gone, near) {
      const bw = Math.ceil(f.w / part),
        bh = Math.ceil(f.h / part);
      if (full[0].width !== f.w || full[0].height !== f.h || low.width !== bw) {
        low.setSize(bw, bh);
        full.forEach(t => t.setSize(f.w, f.h));
        uLow.value.set(bw, bh);
        uFull.value.set(f.w, f.h);
        n = 0;
      }
      before.copy(uRay.value);
      const tan = Math.tan((U.cam.fov * Math.PI) / 360),
        ray = uRay.value;
      ray.setFromMatrix4(m4.makeRotationFromQuaternion(U.cam.q));
      if (turn) ray.premultiply(turn);
      const e = ray.elements;
      let off = 0;
      for (let i = 0; i < 3; i++) {
        e[i] *= (tan * f.w) / f.h;
        e[3 + i] *= tan;
        e[6 + i] = -e[6 + i];
        off = Math.max(off, ...[0, 3, 6].map(j => Math.abs(e[i + j] - before.elements[i + j])));
      }
      const go = Math.hypot(gone[0], gone[1], gone[2]);
      if (off > 0.5 || go > near * 0.3) n = 0;
      else if (off < 1e-7 && go < near * 1e-6) {
        if (n > 80) return false;
      } else n = Math.min(n, 12);
      blend.uniforms.uGone.value.set(gone[0], gone[1], gone[2]);
      frame++;
      uShift.value.set(halton(1 + (frame % 32), 2) - 0.5, halton(1 + (frame % 32), 3) - 0.5);
      uFrame.value = (frame * 0.61803398875) % 1;
      return true;
    },
    finish() {
      blend.uniforms.was.value = full[flip].texture;
      blend.uniforms.n.value = n;
      flip = 1 - flip;
      paint(U, blend, full[flip]);
      over.material.uniforms.a.value = full[flip].texture;
      n++;
      U.renderer.setRenderTarget(null);
    },
  };
}
/** For a shader that draws into .low of a fog: the direction of a pixel (v: -1 to 1 over the picture), and where its first step starts (0 to 1). */
export const RAY = /* glsl */ `
uniform mat3 uRay; uniform vec2 uShift, uLow; uniform float uFrame;
float two(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
vec3 ray(){ vec2 v = (gl_FragCoord.xy + uShift) / uLow * 2. - 1.; return normalize(uRay * vec3(v, 1.)); }
float first(){ return fract(two(.5 * gl_FragCoord.xy) * .25 + two(gl_FragCoord.xy) + .03125 + uFrame); }`;

/* ---- clouds ---- */

// Tools for shapes. p is in units of the cloud's radius; one box of noise covers one unit of what is handed in.
const KIT = /* glsl */ `
uniform sampler3D uNoise; uniform vec3 uSeed; uniform vec4 uStars[4]; uniform vec4 uA, uB, uC;
float S(vec3 p){ return textureLod(uNoise, p + uSeed, 0.).r * 2. - 1.; }  // soft, -1 to 1
float T(vec3 p){ return textureLod(uNoise, p + uSeed, 0.).g; }            // threads, 0 to 1
float H(vec3 p){ return textureLod(uNoise, p + uSeed, 0.).b; }            // heaps, 0 to 1
float F(vec3 p){ return textureLod(uNoise, p + uSeed, 0.).a * 2. - 1.; }  // fine grain, -1 to 1
vec3 warp(vec3 p, float k){ return vec3(S(p), S(p.yzx + .37), S(p.zxy + .71)) * k; }
mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float bump(float x, float w){ x /= w; return exp(-x * x); }
float stick(vec3 p, vec3 a, vec3 b){ vec3 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); } // distance to a line from a to b
`;

// The light of up to four stars on its way through the cloud. What it gives: the glow of each place, and how much dust lies there.
const LIGHT = /* glsl */ `
uniform sampler3D uShape; uniform vec4 uHot; uniform vec3 uTint[4]; uniform vec3 uCold, uWarm, uTeal, uOwnA, uOwnB; uniform float uEat, uGlow, uDust, uShine, uTop;
vec4 lit(vec3 p){
  vec4 s = textureLod(uShape, p * .5 + .5, 0.); s.rgb *= s.rgb;
  vec3 e = mix(uOwnA, uOwnB, s.a) * s.b * 2.;
  float far = 0., tint = 0.; vec3 blue = vec3(0.);
  for (int i = 0; i < 4; i++) {
    if (uStars[i].w <= 0.) continue;
    vec3 v = uStars[i].xyz - p; float d = length(v), sum = 0.; const int N = 22;
    for (int k = 0; k < N; k++) { vec4 q = textureLod(uShape, (p + v * (float(k) + .5) / float(N)) * .5 + .5, 0.); sum += q.r * q.r * .55 + q.g * q.g; }
    float f = uStars[i].w / (d * d + .012) * exp(-sum / float(N) * d * uEat);
    // hot light makes the gas glow; every light is thrown back by dust
    far += f * uHot[i]; blue += f * uTint[i] * (1. - uHot[i] * .75);
  }
  // a lit wall shines as brightly as the light that reaches it, up to what its gas can turn into light
  float part = far / (far + .06 + s.r * .9), g = s.r * (.12 + s.r) * far / (1. + .30 * far);
  part += .10 * S(p * .55 + .3) + .06 * S(p * 1.7);
  vec3 hue = mix(uCold, uWarm, smoothstep(.06, .50, part)); hue = mix(hue, uTeal, smoothstep(.58, .98, part));
  e += hue * g * uGlow + blue * (s.g * .8 + s.r * .2) * uShine;
  return vec4(sqrt(e / (e + uTop)), sqrt(clamp(s.g * uDust, 0., 1.)));
}`;

const VOLUME = 'out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
  PALETTE = {
    cold: [0.85, 0.09, 0.07], // sulphur and nitrogen where the light just arrives
    warm: [1, 0.24, 0.3], // hydrogen
    teal: [0.36, 0.86, 0.82], // oxygen close to hot stars
    blue: [0.42, 0.62, 1], // starlight thrown back by dust
    ownA: [1, 0.2, 0.16], // shock fronts: hydrogen
    ownB: [0.25, 0.85, 0.8], // and oxygen
  };

/**
 * A cloud as a box of numbers, worked out a few layers at a time so that nothing stutters.
 * shape: GLSL "vec4 shape(vec3 p)" with p from -1 to 1: x: gas, y: dust, z: light of its own (shock fronts), w: hue of that light, 0 to 1 each.
 * It has to fade out before length(p) = 1. stars: [[x, y, z, power, hot 0..1]], at most 4. a, b, c: numbers for the shape. For the rest see below.
 * step(n) works out n more layers and says whether all is there.
 */
export function cloudBox(U, { shape, stars = [], seed = 0, a = [0, 0, 0, 0], b = [0, 0, 0, 0], c = [0, 0, 0, 0], size, ...o }) {
  const n = size || { high: 128, medium: 80, low: 56 }[U.q.name],
    target = () => {
      const t = new THREE.WebGL3DRenderTarget(n, n, n, { type: THREE.UnsignedByteType, depthBuffer: false });
      t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
      t.texture.generateMipmaps = false;
      return t;
    },
    v4 = (l, d = 0) => new THREE.Vector4(...[0, 1, 2, 3].map(i => l[i] ?? d)),
    col = k => ({ value: new THREE.Vector3(...(o[k] || PALETTE[k])) }),
    rnd = i => ((Math.sin(seed * 127.1 + i * 311.7) * 43758.5453) % 1) + 1,
    uniforms = {
      z: { value: 0 },
      uNoise: { value: noiseBox(U) },
      uSeed: { value: new THREE.Vector3(rnd(1), rnd(2), rnd(3)) },
      uStars: { value: [0, 1, 2, 3].map(i => v4(stars[i] || [])) },
      uHot: { value: v4([0, 1, 2, 3].map(i => stars[i]?.[4] ?? 1)) },
      uA: { value: v4(a) },
      uB: { value: v4(b) },
      uC: { value: v4(c) },
      uShape: { value: null },
      uCold: col('cold'),
      uWarm: col('warm'),
      uTeal: col('teal'),
      uTint: { value: [0, 1, 2, 3].map(i => new THREE.Vector3(...(o.tints?.[i] || o.blue || PALETTE.blue))) },
      uOwnA: col('ownA'),
      uOwnB: col('ownB'),
      uEat: { value: o.eat ?? 9 }, // how fast gas and dust swallow the light of the stars
      uGlow: { value: o.glow ?? 6 }, // light of lit gas
      uShine: { value: o.shine ?? 0.6 }, // starlight thrown back
      uDust: { value: o.dust ?? 1 },
      uTop: { value: 4 },
    },
    make = body =>
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: VOLUME,
        fragmentShader: `precision highp sampler3D; in vec2 v; uniform float z; out vec4 o; ${KIT} ${body}`,
        depthTest: false,
        depthWrite: false,
      }),
    first = make(
      `${shape} void main(){ vec3 p = vec3(v, z) * 2. - 1.; vec4 s = clamp(shape(p), 0., 1.) * (1. - smoothstep(.88, .985, length(p))); o = vec4(sqrt(s.xyz), s.w); }`,
    ),
    second = make(`${LIGHT} void main(){ o = lit(vec3(v, z) * 2. - 1.); }`),
    raw = target(),
    done = target();
  uniforms.uShape.value = raw.texture;
  let at = 0;
  return {
    texture: done.texture,
    get ready() {
      return at >= 2 * n;
    },
    layers: 2 * n,
    step(k = 8) {
      while (k > 0 && at < 2 * n) {
        const now = at < n,
          from = at % n,
          to = Math.min(n, from + k);
        bakeBox(U, now ? raw : done, now ? first : second, uniforms.z, from, to);
        k -= to - from;
        at += to - from;
        if (at === 2 * n) {
          raw.dispose();
          first.dispose();
          second.dispose();
        }
      }
      return at >= 2 * n;
    },
    dispose() {
      raw.dispose();
      done.dispose();
      first.dispose();
      second.dispose();
    },
  };
}

const THROUGH = /* glsl */ `
uniform sampler3D uBox, uNoise; uniform mat3 uAxes; uniform vec3 uAt; uniform float uGain, uThick, uFade, uGrain;
out vec4 o;
void main(){
  o = vec4(0., 0., 0., 1.);
  vec3 d = uAxes * ray(), e = -uAt; float b = dot(e, d); vec3 q = e - d * b; float h = 1. - dot(q, q); // d and the eye on the cloud's axes
  if (h <= 0.) return;
  h = sqrt(h); float t0 = max(0., -b - h), t1 = -b + h; if (t1 <= 0.) return;
  float j = first(), len = t1 - t0; vec3 L = vec3(0.); float T = 1.;
  // from inside, the first steps are short: what is close fills most of the picture
  float bow = t0 > 0. ? 1. : 1.7, last = 0.;
  for (int i = 0; i < STEPS; i++) {
    float u = (float(i) + 1.) / float(STEPS), to = len * pow(u, bow), ds = to - last, t = t0 + last + ds * j; last = to;
    vec3 p = e + d * t;
    // the box has only so many points: finer threads come from noise, the more of them the closer one looks
    vec4 n1 = textureLod(uNoise, p * 1.9, 0.); float near = 1. / (1. + t * 1.6);
    vec3 off = (n1.rab - .5) * .075;
    if (near > .12) { vec4 n2 = textureLod(uNoise, p * 7.3 + n1.r * .2, 0.); off += (n2.rab - .5) * .03; n1.g = mix(n1.g, n1.g * n2.g * 2.6, near); }
    vec4 c = textureLod(uBox, (p + off) * .5 + .5, 0.); c *= c;
    vec3 g = min(c.rgb, vec3(.985)); g = g / (1. - g) * 4.; // see uTop
    float f = mix(1., .22 + 3.2 * n1.g * n1.g + .5 * n1.g, uGrain); g *= f; float k = c.a * uThick * mix(1., f, .7);
    float x = max(k * ds, 1e-4), w = exp(-x); L += T * g * ds * (1. - w) / x; T *= w;
    if (T < .01) break;
  }
  o = vec4(L * uGain * uFade, mix(1., T, uFade));
}`;

/** Draws clouds into the small picture of a fog. add() for each cloud; draw() takes those with a place, back to front. */
export function cloudRoom(U, mist) {
  const cube = new THREE.BoxGeometry(2, 2, 2),
    scene = new THREE.Scene(),
    list = new Set();
  return {
    /** box: from cloudBox. axes: THREE.Matrix3 whose rows are the cloud's axes on ours. gain: light. thick: how much the dust hides. */
    add(box, { axes, gain = 1, thick = 6, grain = 0.7 }) {
      const uniforms = {
          ...mist.uniforms,
          uBox: { value: box.texture },
          uNoise: { value: noiseBox(U) },
          uAxes: { value: axes },
          uAt: { value: new THREE.Vector3() },
          uGain: { value: gain },
          uThick: { value: thick },
          uGrain: { value: grain },
          uFade: { value: 0 },
          uView: { value: new THREE.Matrix3() },
          uSpan: { value: new THREE.Vector2() },
        },
        m = new THREE.Mesh(
          cube,
          new THREE.ShaderMaterial({
            glslVersion: THREE.GLSL3,
            uniforms,
            // the cube around the cloud; depth plays no part, so nothing is cut off close to the eye
            vertexShader: `uniform mat3 uAxes, uView; uniform vec3 uAt; uniform vec2 uSpan;
              void main(){ vec3 p = uView * (transpose(uAxes) * (uAt + position * 1.01)); gl_Position = vec4(p.xy / uSpan, 0., -p.z); }`,
            fragmentShader: `precision highp sampler3D; ${RAY} ${THROUGH.replaceAll('STEPS', U.q.steps)}`,
            side: THREE.BackSide,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.SrcAlphaFactor,
            depthTest: false,
            depthWrite: false,
            transparent: true,
          }),
        );
      m.frustumCulled = false;
      scene.add(m);
      const c = {
        fade: 0,
        /** at: from the camera to the middle, on our axes, in radii of the cloud. */
        place(at) {
          uniforms.uAt.value.set(at[0], at[1], at[2]);
          c.away = uniforms.uAt.value.length();
          uniforms.uAt.value.applyMatrix3(axes);
          m.renderOrder = -c.away * c.r;
        },
        r: 1,
        mesh: m,
        uniforms,
        remove() {
          scene.remove(m);
          m.material.dispose();
          list.delete(c);
        },
      };
      list.add(c);
      return c;
    },
    draw() {
      const m4 = new THREE.Matrix4().makeRotationFromQuaternion(U.cam.q),
        view = new THREE.Matrix3().setFromMatrix4(m4).transpose(),
        tan = Math.tan((U.cam.fov * Math.PI) / 360);
      for (const c of list) {
        c.mesh.visible = c.fade > 0;
        c.uniforms.uFade.value = c.fade;
        c.uniforms.uView.value.copy(view);
        c.uniforms.uSpan.value.set((tan * U.f.w) / U.f.h, tan);
      }
      U.renderer.setRenderTarget(mist.low);
      U.renderer.setClearColor(0x000000, 1);
      U.renderer.clear(true, false, false);
      U.renderer.render(scene, eye);
    },
  };
}
