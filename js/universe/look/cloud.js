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
