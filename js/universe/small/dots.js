// A few hundred points of light whose places are worked out one by one in JavaScript: named asteroids, comets, spacecraft.
import * as THREE from '../../../vendor/three.mjs';
import { SPOT } from '../glsl.js';
import * as E from '../../astro/ephem.js';

const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 c; varying vec3 vC; void main(){ vC = c.rgb; gl_PointSize = c.a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
if (c.a <= 0.) gl_Position = vec4(2., 2., 2., 1.);
#include <logdepthbuf_vertex>
}`,
  FRAG = `#include <common>
#include <logdepthbuf_pars_fragment>
${SPOT} varying vec3 vC; void main(){
#include <logdepthbuf_fragment>
gl_FragColor = vec4(vC * spot(gl_PointCoord), 1.); }`;

/** lamp() of glsl.js in JavaScript: [width in drawn pixels, strength]. */
export function lamp(U, m, out = [0, 0]) {
  const f = 10 ** (0.4 * (U.u.uFaint.value - m));
  if (f < 0.02) out[0] = out[1] = 0;
  else {
    const g = Math.log2(1 + f),
      t = Math.min(1, (f - 0.02) / 0.04);
    out[0] = U.u.uDpr.value * Math.min(44, 2.6 + 0.105 * g * g);
    out[1] = Math.min(0.62 * Math.log2(1 + 0.32 * f), 9) * t * t * (3 - 2 * t);
  }
  return out;
}
/** Brightness (magnitude) of a body that the Sun lights. H: its catalogue brightness. AU from the Sun and from the camera, cosine of the angle between them. */
export function sunlit(H, r, d, cos) {
  const t = Math.sqrt(Math.max(0, (1 - cos) / Math.max(1e-6, 1 + cos))); // tangent of half the angle
  return H + 5 * Math.log10(Math.max(1e-12, r * d)) + 1.0857 * Math.min(12, 3.33 * t ** 0.63 * (1 - 0.35 * Math.min(1, t)));
}

/**
 * 0 close to a planet, 1 out in open space. Near a planet the sky stays as one would see it; the marks of small far things
 * come out on the way into open space. cam: AU from the Sun.
 */
export function openness(cam, d) {
  let open = 1e9;
  for (const p of E.PLANETS) {
    const v = E.helio(p, d);
    open = Math.min(open, Math.hypot(v[0] - cam[0], v[1] - cam[1], v[2] - cam[2]) / (p.r / 6371) ** 0.6);
  }
  const t = Math.min(1, Math.max(0, (open - 0.012) / 0.338));
  return t * t * (3 - 2 * t);
}

/**
 * While one looks at something small from close by, the names of far small things are only in the way: 0 when "far" (km) is no longer
 * its neighbourhood, otherwise 1.
 */
export function alone(f, far, near = 2e6) {
  const { km, item } = f.room || {};
  if (!(item?.r < 1500)) return 1;
  const t = Math.min(1, Math.max(0, (Math.log10((km + item.r) / item.r) - 1.6) / 1.2)); // 40 to 600 radii away
  return far < near ? 1 : t;
}

export function dots(U, n) {
  const g = new THREE.BufferGeometry(),
    at = new THREE.BufferAttribute(new Float32Array(n * 3), 3),
    c = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
  at.setUsage(THREE.DynamicDrawUsage);
  c.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', at);
  g.setAttribute('c', c);
  const mesh = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  let k = 0;
  return {
    mesh,
    clear: () => (k = 0),
    /** v: km from the camera. rgb: colour. wide: drawn pixels. */
    add(v, rgb, wide, strong) {
      if (k >= n || wide <= 0 || strong <= 0) return;
      at.array.set(v, k * 3);
      c.array[k * 4] = rgb[0] * strong;
      c.array[k * 4 + 1] = rgb[1] * strong;
      c.array[k * 4 + 2] = rgb[2] * strong;
      c.array[k * 4 + 3] = wide;
      k++;
    },
    done() {
      g.setDrawRange(0, k);
      mesh.visible = k > 0;
      at.needsUpdate = c.needsUpdate = true;
    },
  };
}
