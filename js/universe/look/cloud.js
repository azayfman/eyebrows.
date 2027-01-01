// Clouds one can fly through, and the box of noise that gives them (and the Milky Way) their fine structure.
import * as THREE from '../../../vendor/three.mjs';
import { kept, lasting } from '../kept.js';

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

/**
 * A cube of noise that repeats in every direction, 0 to 1 with .5 in the middle:
 * r: soft (4 cells and finer), g: threads, b: heaps, a: fine grain (16 cells and finer). Made once, on the graphics chip.
 */
export const noiseBox = U => kept(U, 'noise box', () => makeBox(U));
function makeBox(U) {
  const n = U.q.name === 'high' ? 128 : 64,
    t = new THREE.WebGL3DRenderTarget(n, n, n, { type: THREE.UnsignedByteType, depthBuffer: false }),
    m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { z: { value: 0 }, uMany: { value: 10 } },
      vertexShader:
        'in vec3 position; out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; precision highp int; in vec2 v; uniform float z; uniform int uMany; out vec4 o; ${TILED}
        void main(){ vec3 p = vec3(v, z);
          // all in one loop with one call each: written out ten times, the shader takes seconds to build on some computers
          float a = 0., g = 0., h = 0., f = 0., k = .55, w = 1.;
          for (int i = 0; i < uMany; i++) {
            int n = i < 4 ? 4 << i : i < 8 ? 4 << (i - 4) : 16 << (i - 8); float v = tile(p + (i > 3 && i < 8 ? .07 * a : 0.), n, uint(i) + (i < 4 ? 1u : i < 8 ? 7u : 23u));
            if (i < 4) a += v / float(1 << i); else if (i < 8) { float r = clamp(1. - abs(v) * 1.9, 0., 1.); r *= r; g += k * r * w; w = clamp(r * 1.7, 0., 1.); k *= .55; } else f += i == 8 ? v : .6 * v;
          }
          for (int i = 0; i < uMany - 7; i++) h += (i == 0 ? .62 : i == 1 ? .26 : .12) * cells(p, 5 << i, 21u + uint(i));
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
  return t.texture;
}

const TRI = lasting(new THREE.BufferGeometry());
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
  tri.material = null; // it belongs to someone else
}
/** Fills the layers from..to of a box. z: the uniform that says how deep a layer lies (0 to 1). */
export function bakeBox(U, target, material, z, from = 0, to = target.depth) {
  for (let i = from; i < to; i++) {
    z.value = (i + 0.5) / target.depth;
    paint(U, material, target, i);
  }
  U.renderer.setRenderTarget(null);
}
/** A picture file of ours as a texture with the numbers exactly as they were written. grey: only light and dark, a quarter of the room. */
export async function picture(U, path, rank, grey) {
  const b = await createImageBitmap(new Blob([await U.load(path, 'buffer', rank)]), {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    }),
    t = new THREE.Texture(b);
  if (grey) t.format = THREE.RedFormat;
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.onUpdate = () => b.close();
  return t;
}
/** For the shader: a colour from the two textures of split(). */
export const JOINED = /* glsl */ `
vec3 joined(sampler2D light, sampler2D hue, vec2 u, vec2 x, vec2 y){ float l = textureGrad(light, u, x, y).r; vec2 h = textureGrad(hue, u, x, y).rg - .50196;
  return max(vec3(l - h.y + h.x, l + h.y, l - h.y - h.x), 0.); }`;
/**
 * A large picture in little more than a third of the room: the light at full size, the colour at half of it, since the eye sees fine
 * detail in light only. It goes to the graphics chip in strips, so that nothing stutters. Gives { light, hue, w, dispose() }.
 */
export async function split(U, path, rank) {
  const how = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' },
    all = await createImageBitmap(new Blob([await U.load(path, 'buffer', rank)]), how),
    [w, h] = [all.width, all.height],
    room = (format, k) =>
      new THREE.WebGLRenderTarget(w / k, h / k, {
        format,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        wrapS: THREE.RepeatWrapping,
        anisotropy: 4,
      }),
    parts = [
      [room(THREE.RedFormat, 1), 1, 'vec4(dot(c, vec3(.25, .5, .25)))'],
      [room(THREE.RGFormat, 2), 2, 'vec4((c.r - c.b) * .5 + .50196, dot(c, vec3(-.25, .5, -.25)) + .50196, 0., 1.)'],
    ].map(([target, k, sum]) => ({
      target,
      k,
      m: new THREE.ShaderMaterial({
        uniforms: { a: { value: null } },
        vertexShader: 'varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `uniform sampler2D a; varying vec2 u; void main(){ vec3 c = texture2D(a, u).rgb; gl_FragColor = ${sum}; }`,
        depthTest: false,
        depthWrite: false,
      }),
    })),
    high = 512;
  for (let y = 0; y < h; y += high) {
    const b = await createImageBitmap(all, 0, y, w, high, how),
      t = new THREE.Texture(b);
    t.flipY = t.generateMipmaps = false;
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    await new Promise(r => setTimeout(r, 12));
    if (U.life.signal.aborted) break;
    for (const { target, k, m } of parts) {
      target.texture.generateMipmaps = y + high >= h;
      for (const box of [target.viewport, target.scissor]) box.set(0, y / k, w / k, high / k);
      target.scissorTest = true;
      m.uniforms.a.value = t;
      paint(U, m, target);
    }
    U.renderer.setRenderTarget(null);
    t.dispose();
    b.close();
  }
  all.close();
  for (const { m } of parts) m.dispose();
  const [light, hue] = parts.map(p => p.target);
  return { light: light.texture, hue: hue.texture, w, dispose: () => (light.dispose(), hue.dispose()) };
}

const FOG = /* glsl */ `
uniform sampler2D low, was; uniform vec2 uLow, uFull, uShift; uniform mat3 uRay, uBefore; uniform vec3 uGone; uniform float n; in vec2 v; out vec4 o;
DEPTH
vec4 soft(vec2 g){ // neighbours start their rays at sixteen different points, in squares of 4 by 4: this mean over such a square, moved smoothly, has nothing left of them
  vec2 h = g - 1., c = floor(h), f = h - c; vec4 s = vec4(0.);
  vec3 X = vec3(c.x - .5 + 1. / (2. - f.x), c.x + 2., c.x + 3.5), Y = vec3(c.y - .5 + 1. / (2. - f.y), c.y + 2., c.y + 3.5), kx = vec3(2. - f.x, 2., f.x), ky = vec3(2. - f.y, 2., f.y);
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) s += kx[x] * ky[y] * texture(low, vec2(X[x], Y[y]) / uLow);
  return s / 16.; }
void main(){
  vec2 u = v * .5 + .5, g = u * uLow - uShift; // where this pixel lies among the small ones, whose middles are shifted a little in every picture
  vec4 even = soft(g);
  if (n < .5) { o = even; return; }
  vec3 d = uRay * vec3(v, 1.); float len = length(d); d /= len;
  vec3 b = transpose(uBefore) * (d * depth(d) + uGone); // the same place, seen by the camera of the last picture
  vec2 e = b.xy / b.z / vec2(dot(uBefore[0], uBefore[0]), dot(uBefore[1], uBefore[1])), at = e * .5 + .5;
  float moved = length((e - v) * uFull * .5);
  if (b.z <= 0. || max(abs(e.x), abs(e.y)) > 1.) { o = even; return; }
  ivec2 c = ivec2(floor(g)), top = ivec2(uLow) - 1; vec4 now = texelFetch(low, clamp(c, ivec2(0), top), 0);
  vec4 old = texture(was, at), seen = old;
  if (moved > .02) { // the old picture may not differ from what is around the new pixel
    vec4 a = now, z = now, s = texelFetch(low, clamp(c + ivec2(1, 0), ivec2(0), top), 0); a = min(a, s); z = max(z, s);
    s = texelFetch(low, clamp(c - ivec2(1, 0), ivec2(0), top), 0); a = min(a, s); z = max(z, s); s = texelFetch(low, clamp(c + ivec2(0, 1), ivec2(0), top), 0); a = min(a, s); z = max(z, s);
    s = texelFetch(low, clamp(c - ivec2(0, 1), ivec2(0), top), 0); a = min(a, s); z = max(z, s); vec4 slack = (z - a) * .5 + .002; seen = clamp(old, a - slack, z + slack); }
  float still = 1. - smoothstep(.02, .6, moved);
  old = mix(seen, old, still);
  // a small pixel says most about the pixel that lies in its middle
  vec2 off = (g - floor(g) - .5) * uFull / uLow; float w = exp(-dot(off, off) * 1.1);
  now = mix(even, now, clamp((n - 6.) / 26., 0., 1.)); w = mix(1., w, clamp((n - 6.) / 26., 0., 1.)); // the first pictures are soft, the later ones make it sharp
  float many = mix(min(n, 10.), n, still) * .42;
  o = mix(mix(old, even, (1. - still) * .12), now, w / (w + many)); }`;

/** Leaves a sheet that only fits the screen out of the sky that black holes bend. */
export const hidden = mesh => {
  mesh.visible = false;
  return () => (mesh.visible = true);
};

/**
 * Draws something soft and costly small and makes it sharp again: every picture looks through slightly other points, and all of them
 * are added up while the camera stands still, or carried along while it moves.
 * part: how many times smaller (2 or 3). order: renderOrder of the result in the mid picture. depth: GLSL "float depth(vec3 d)", how far away
 * what one sees in a direction (length 1, axes as in uRay) is; uniforms: what that needs.
 * Each picture: start(f, moved) gives { uRay, uJitter, uFrame } filled for this picture; then draw into .low; then finish(w).
 * draw(target, camera): the same for another camera, without this the fog is not seen in the sky that black holes bend.
 */
export function fog(
  U,
  { part = 2, order = 0, depth = 'float depth(vec3 d){ return 1e6; }', uniforms = {}, turn = null, draw = null },
) {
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
        uniforms: { a: { value: null }, w: { value: 1 }, lod: { value: 0 } },
        vertexShader: 'varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader:
          'uniform sampler2D a; uniform float w, lod; varying vec2 u; void main(){ vec4 c = textureLod(a, u, lod); gl_FragColor = vec4(max(c.rgb, 0.) * w, mix(1., clamp(c.a, 0., 1.), w)); }',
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
  let side = null; // one side of the sky, small
  /** For hole.js: puts what this camera sees in the place of the picture on the screen, until the function it gives is called. */
  over.userData.side = cam => {
    if (!draw) return hidden(over);
    side ||= new THREE.WebGLRenderTarget(128, 128, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    const old = [uRay.value.clone(), uShift.value.clone(), uLow.value.clone()],
      a = over.material.uniforms.a.value,
      ray = uRay.value.setFromMatrix4(cam.matrixWorld);
    if (turn) ray.premultiply(turn);
    const e = ray.elements;
    for (let i = 0; i < 3; i++) {
      e[i] /= cam.projectionMatrix.elements[0];
      e[3 + i] /= cam.projectionMatrix.elements[5];
      e[6 + i] = -e[6 + i];
    }
    uShift.value.set(0, 0);
    uLow.value.set(side.width, side.height);
    draw(side, cam);
    over.material.uniforms.a.value = side.texture;
    over.material.uniforms.lod.value = 1; // softer: here nothing smooths the grain away
    return () => {
      uRay.value.copy(old[0]);
      uShift.value.copy(old[1]);
      uLow.value.copy(old[2]);
      over.material.uniforms.a.value = a;
      over.material.uniforms.lod.value = 0;
    };
  };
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
    /** What was drawn last, in full size. */
    get full() {
      return full[flip].texture;
    },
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
float S(vec3 p){ return textureLod(uNoise, p + uSeed, 0.).r * 3.4 - 1.75; }  // soft, -1 to 1
float T(vec3 p){ return min(1., textureLod(uNoise, p + uSeed, 0.).g * 1.35); }            // threads, 0 to 1
float H(vec3 p){ return clamp(textureLod(uNoise, p + uSeed, 0.).b * 2.2 - .58, 0., 1.); }            // heaps, 0 to 1
float F(vec3 p){ return textureLod(uNoise, p + uSeed, 0.).a * 3.4 - 1.75; }  // fine grain, -1 to 1
vec3 warp(vec3 p, float k){ return vec3(S(p), S(p.yzx + .37), S(p.zxy + .71)) * k; }
mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float net(vec3 p){ float a = S(p) + .30 * S(p * 2.7 + .2), b = S(p + .47) + .30 * S(p * 2.7 + .6); return .62 * exp(-22. * a * a) + .62 * exp(-22. * b * b); } // long threads that cross
float bump(float x, float w){ x /= w; return exp(-x * x); }
float stick(vec3 p, vec3 a, vec3 b){ vec3 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); } // distance to a line from a to b
`;

// The light of up to four stars on its way through the cloud. What it gives: the glow of each place, and how much dust lies there.
const LIGHT = /* glsl */ `
uniform sampler3D uShape; uniform int uCount, uWay; uniform vec4 uHot; uniform vec3 uTint[4]; uniform vec3 uCold, uWarm, uTeal, uOwnA, uOwnB; uniform float uEat, uGlow, uDust, uShine, uTop;
vec4 lit(vec3 p){
  vec4 s = textureLod(uShape, p * .5 + .5, 0.); s.rgb *= s.rgb;
  vec3 e = mix(uOwnA, uOwnB, s.a) * s.b * 2.;
  float far = 0., tint = 0.; vec3 blue = vec3(0.);
  for (int i = 0; i < uCount; i++) {
    vec3 v = uStars[i].xyz - p; float d = length(v), sum = 0.; int N = uWay;
    for (int k = 0; k < N; k++) { vec4 q = textureLod(uShape, (p + v * (float(k) + .5) / float(N)) * .5 + .5, 0.); sum += q.r * q.r * .55 + q.g * q.g; }
    float f = uStars[i].w / (d * d + .012) * exp(-sum / float(N) * d * uEat);
    // hot light makes the gas glow; every light is thrown back by dust
    far += f * uHot[i]; blue += f * uTint[i] * (1. - uHot[i] * .75);
  }
  // a lit wall shines as brightly as the light that reaches it, up to what its gas can turn into light
  float part = far / (far + .06 + s.r * .9), g = s.r * (.06 + 1.1 * s.r) * far / (1. + .45 * far);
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
 * fine: how many times more points than usual, for a shape with small parts.
 * step(n) works out n more layers and says whether all is there.
 */
export function cloudBox(U, { shape, stars = [], seed = 0, a = [0, 0, 0, 0], b = [0, 0, 0, 0], c = [0, 0, 0, 0], points, ...o }) {
  const n = points || Math.min(160, Math.round({ high: 128, medium: 80, low: 56 }[U.q.name] * (o.fine || 1))),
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
      uCount: { value: Math.min(4, stars.length) },
      uWay: { value: U.q.name === 'high' ? 20 : 14 }, // looks on the way to each star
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
  const ready = build(U, raw, new THREE.Mesh(TRI, first), new THREE.Mesh(TRI, second));
  return {
    texture: done.texture,
    get ready() {
      return at >= 2 * n;
    },
    layers: 2 * n,
    step(k = 8) {
      if (!ready()) return false;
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
uniform sampler3D uBox, uNoise; uniform mat3 uAxes; uniform vec3 uAt; uniform vec3 uSeed; uniform float uGain, uThick, uFade, uGrain, uNet; uniform int uSteps;
out vec4 o;
void main(){
  o = vec4(0., 0., 0., 1.);
  vec3 d = uAxes * ray(), e = -uAt; float b = dot(e, d); vec3 q = e - d * b; float h = 1. - dot(q, q); // d and the eye on the cloud's axes
  if (h <= 0.) return;
  h = sqrt(h); float t0 = max(0., -b - h), t1 = -b + h; if (t1 <= 0.) return;
  float j = first(), len = t1 - t0; vec3 L = vec3(0.), T = vec3(1.);
  // from inside, the first steps are short: what is close fills most of the picture
  float bow = t0 > 0. ? 1. : 1.7, last = 0.;
  for (int i = 0; i < uSteps; i++) {
    float u = (float(i) + 1.) / float(uSteps), to = len * pow(u, bow), ds = to - last, t = t0 + last + ds * j; last = to;
    vec3 p = e + d * t;
    // the box has only so many points: finer threads come from the noise. One look at it gives four sizes; a second one only where there is power to spare
    vec4 n1 = textureLod(uNoise, p * 1.7 + uSeed, 0.);
#ifdef FINE
    vec4 n2 = textureLod(uNoise, p * 5.3 + n1.r * .2 + uSeed.zxy, 0.);
#else
    vec4 n2 = vec4(n1.a, clamp(n1.g * .6 + n1.a * .8 - .3, 0., 1.), n1.br);
#endif
    float thread = n1.g * .62 + n2.g * .38;
    vec4 c = textureLod(uBox, (p + (n1.rab - .5) * .06 + (n2.rab - .5) * .022) * .5 + .5, 0.); c *= c;
    vec3 g = min(c.rgb, vec3(.985)); g = g / (1. - g) * 4.; // see uTop
    // threads eat into the soft shapes from the box, most at their thin edges, so that rims are crisp and torn
    float f = smoothstep(.05, .75, thread); g *= mix(1., .12 + 2.1 * f * f, uGrain);
    // shock fronts: where the noise crosses its middle there is a wrinkled sheet, and a sheet seen on edge is a long thin thread
    if (uNet > 0.) { float a = n1.r - .54, b = n2.r - .54, h = n1.a - .5; g *= mix(1., .10 + 2.6 * exp(-700. * a * a) + 1.3 * exp(-420. * b * b) + 1.1 * exp(-500. * h * h), uNet); }
    float k = max(0., c.a - (1. - f) * .30 * uGrain * (1.2 - c.a)) * uThick * mix(1., .5 + 1.1 * f, uGrain);
    // dust swallows blue light more than red: what lies behind it looks brown
    vec3 x = max(k * ds * vec3(.80, 1., 1.24), 1e-4), w = exp(-x); L += T * g * ds * (1. - w) / x; T *= w;
    if (T.r < .01) break;
  }
  o = vec4(L * uGain * uFade, mix(1., dot(T, vec3(.35, .45, .2)), uFade));
}`;

/**
 * Stars behind a dark cloud: in a vertex shader multiply the light of a star with veil(gl_Position, pc), pc being its distance in parsecs.
 * Takes the uniforms of veilOf(U). One cloud at a time, the one that fills most of the picture.
 */
export const VEIL = /* glsl */ `
uniform sampler2D uVeil; uniform vec3 uVeilAt; // distance of the middle and radius of the cloud in parsecs; how much it counts, 0 to 1
uniform float uVeilOnly; // 1: a small cloud was chosen, and the stars that do not belong to it step back
float veil(vec4 at, float pc){
  float to = (pc - uVeilAt.x) / max(uVeilAt.y, 1e-6), in_ = smoothstep(0., .7, to) * uVeilAt.z, k = mix(1., .03, uVeilOnly * uVeilAt.z * smoothstep(.8, 1.3, abs(to)));
  return in_ <= 0. ? k : k * pow(clamp(textureLod(uVeil, at.xy / at.w * .5 + .5, 0.).a, .002, 1.), 1.7 * in_); // more than in truth, or the brightest stars would still shine through the darkest cloud
}`;
const CLEAR = lasting(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1));
CLEAR.needsUpdate = true;
export function veilOf(U) {
  return (U.veil ??= { uVeil: { value: CLEAR }, uVeilAt: { value: new THREE.Vector3() }, uVeilOnly: { value: 0 } });
}

// Steps through a cloud that fills the picture. At medium that is 52 looks at textures for a pixel of a third of the size; the picture gets
// its fineness from adding up many of them while one stands still
const STEPS = { high: 40, medium: 26, low: 18 };

/**
 * Has shaders built in the background, so that nothing freezes: gives a function that says whether they are ready.
 * Materials must be drawn into a render target later, as here, or they would be built a second time.
 */
function build(U, target, ...meshes) {
  const s = new THREE.Scene(),
    was = U.renderer.getRenderTarget();
  let ready = false;
  s.add(...meshes);
  U.renderer.setRenderTarget(target);
  const done = () => (ready = true);
  U.renderer.compileAsync(s, eye).then(done, done);
  U.renderer.setRenderTarget(was);
  return () => ready;
}

/** Draws clouds into the small picture of a fog. add() for each cloud; draw() takes those with a place, back to front. */
export function cloudRoom(U, mist) {
  const cube = new THREE.BoxGeometry(2, 2, 2),
    scene = new THREE.Scene(),
    list = new Set();
  return {
    /** box: from cloudBox. axes: THREE.Matrix3 whose rows are the cloud's axes on ours. gain: light. thick: how much the dust hides. grain, net: how much fine threads and long threads show, 0 to 1. */
    add(box, { axes, gain = 1, thick = 6, grain = 0.7, net = 0, seed = 0 }) {
      const uniforms = {
          ...mist.uniforms,
          uBox: { value: box.texture },
          uNoise: { value: noiseBox(U) },
          uAxes: { value: axes },
          uAt: { value: new THREE.Vector3() },
          uGain: { value: gain },
          uThick: { value: thick },
          uGrain: { value: grain },
          uNet: { value: net },
          uFade: { value: 0 },
          uSteps: { value: STEPS[U.q.name] },
          uSeed: { value: new THREE.Vector3(seed * 0.137, seed * 0.271, seed * 0.419) },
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
            fragmentShader: `precision highp sampler3D; ${RAY} ${U.q.name === 'high' ? '\n#define FINE' : ''}
${THROUGH}`,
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
      const ready = build(U, mist.low, m.clone()),
        c = {
          fade: 0,
          get ready() {
            return ready();
          },
          first: true,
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
    /** cam: another camera than that of the picture, for one side of the sky. */
    draw(target = mist.low, cam = null) {
      const m4 = cam ? cam.matrixWorld : new THREE.Matrix4().makeRotationFromQuaternion(U.cam.q),
        view = new THREE.Matrix3().setFromMatrix4(m4).transpose(),
        tan = Math.tan((U.cam.fov * Math.PI) / 360);
      for (const c of list) {
        c.mesh.visible = c.fade > 0;
        c.uniforms.uFade.value = c.fade;
        // a cloud that is small on the screen, or one of several, needs fewer steps
        c.uniforms.uSteps.value =
          c.steps || Math.max(8, Math.round(STEPS[U.q.name] * Math.min(1, 0.45 + 1.1 / c.away) * (c.first ? 1 : 0.6)));
        c.uniforms.uView.value.copy(view);
        if (cam) c.uniforms.uSpan.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]);
        else c.uniforms.uSpan.value.set((tan * U.f.w) / U.f.h, tan);
      }
      U.renderer.setRenderTarget(target);
      U.renderer.setClearColor(0x000000, 1);
      U.renderer.clear(true, false, false);
      U.renderer.render(scene, eye);
    },
  };
}
