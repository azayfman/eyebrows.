// Soft noise that is worked out once and then only looked up: a block of 64 x 64 x 64 that goes on without a seam in every direction.
// One look costs far less than working the noise out for each pixel, and shaders that use it are built in a moment.
import * as THREE from '../../../vendor/three.mjs';
import { dice } from '../glsl.js';
import { lasting } from '../kept.js';

const N = 64, // samples along a side
  CELLS = 8; // waves along a side
let block = null;

/** Works it out slab by slab, so that a page can do other things in between. x: value (about -0.6 to 0.6), y, z, w: its slope, in 16 bits each. */
export function* slabs() {
  const rnd = dice('noise block'),
    dirs = new Float32Array(CELLS ** 3 * 3),
    out = new Uint16Array(N ** 3 * 4),
    half = THREE.DataUtils.toHalfFloat,
    step = CELLS / N,
    per = N / CELLS;
  for (let i = 0; i < dirs.length; i += 3) {
    // directions evenly spread over a ball
    const z = rnd() * 2 - 1,
      a = rnd() * 6.2832,
      s = Math.sqrt(1 - z * z);
    dirs[i] = Math.cos(a) * s;
    dirs[i + 1] = Math.sin(a) * s;
    dirs[i + 2] = z;
  }
  const f = [],
    u = [],
    du = [];
  for (let i = 0; i < per; i++) {
    const w = i * step;
    f.push(w);
    u.push(w * w * w * (w * (w * 6 - 15) + 10));
    du.push(30 * w * w * (w * (w - 2) + 1));
  }
  const at = (x, y, z) => ((z % CELLS) * CELLS * CELLS + (y % CELLS) * CELLS + (x % CELLS)) * 3;
  for (let cz = 0; cz < CELLS; cz++) {
    for (let cy = 0; cy < CELLS; cy++)
      for (let cx = 0; cx < CELLS; cx++) {
        const c = [];
        for (let k = 0; k < 8; k++) c.push(at(cx + (k & 1), cy + ((k >> 1) & 1), cz + (k >> 2)));
        for (let k = 0; k < per; k++)
          for (let j = 0; j < per; j++)
            for (let i = 0; i < per; i++) {
              let v = 0,
                gx = 0,
                gy = 0,
                gz = 0;
              for (let q = 0; q < 8; q++) {
                const a = q & 1,
                  b = (q >> 1) & 1,
                  e = q >> 2,
                  X = dirs[c[q]],
                  Y = dirs[c[q] + 1],
                  Z = dirs[c[q] + 2],
                  d = X * (f[i] - a) + Y * (f[j] - b) + Z * (f[k] - e),
                  wx = a ? u[i] : 1 - u[i],
                  wy = b ? u[j] : 1 - u[j],
                  wz = e ? u[k] : 1 - u[k],
                  w = wx * wy * wz;
                v += d * w;
                gx += X * w + d * (a ? du[i] : -du[i]) * wy * wz;
                gy += Y * w + d * (b ? du[j] : -du[j]) * wx * wz;
                gz += Z * w + d * (e ? du[k] : -du[k]) * wx * wy;
              }
              const o = (((cz * per + k) * N + cy * per + j) * N + cx * per + i) * 4;
              out[o] = half(v);
              out[o + 1] = half(gx);
              out[o + 2] = half(gy);
              out[o + 3] = half(gz);
            }
      }
    yield out;
  }
}
/** The block as a texture for `uniform highp sampler3D uNoise`. */
export function noiseBlock() {
  if (block) return block;
  let data;
  for (const d of (work ??= slabs())) data = d;
  block = lasting(new THREE.Data3DTexture(data ?? last, N, N, N));
  block.format = THREE.RGBAFormat;
  block.type = THREE.HalfFloatType;
  block.minFilter = block.magFilter = THREE.LinearFilter;
  block.wrapS = block.wrapT = block.wrapR = THREE.RepeatWrapping;
  block.needsUpdate = true;
  return block;
}
let work = null,
  last = null;
/** Makes it ready while nothing waits for it. */
export async function warmNoise() {
  if (block || work) return;
  work = slabs();
  for (let i = 0; i < CELLS && !block; i++) {
    await new Promise(r => setTimeout(r, 30));
    if (!block) last = work.next().value ?? last;
  }
  noiseBlock();
}

/** soft(p): value and slope at a point, waves about 1 wide. soft(p).x goes from about -0.7 to 0.7. */
export const SOFT = /* glsl */ `
uniform highp sampler3D uNoise;
vec4 soft(vec3 x){ return textureLod(uNoise, (x + .0625) * .125, 0.); }
`;
