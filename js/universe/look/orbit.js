// A fine line along an orbit. It is worked out around the planet itself, so it goes exactly through it, however large the orbit is.
import * as THREE from '../../../vendor/three.mjs';
import { lasting } from '../kept.js';

let strip;
/** Points along the whole orbit, close together near the planet (x: -1 to 1, y: side of the ribbon). */
function ribbon(n = 720) {
  if (strip) return strip;
  const at = [],
    idx = [];
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * 2 - 1;
    at.push(x, -1, 0, x, 1, 0);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  strip = lasting(new THREE.BufferGeometry());
  strip.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  strip.setIndex(idx);
  return strip;
}

/** colour: [r, g, b]. Gives { mesh, set(rel, P, Q, E, light) }: see set. */
export function orbitLine(U, colour) {
  const uniforms = {
      uPx: U.u.uPx,
      uDpr: U.u.uDpr,
      rel: { value: new THREE.Vector3() },
      P: { value: new THREE.Vector3() },
      Q: { value: new THREE.Vector3() },
      E0: { value: 0 },
      c: { value: new THREE.Vector4(...colour, 0) },
    },
    mesh = new THREE.Mesh(
      ribbon(),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          uniform float uPx, uDpr, E0; uniform vec3 rel, P, Q; varying vec3 v; varying float w;
          // from the planet to the point that is further on by e: written so that small steps stay exact
          vec3 along(float e){ float s = sin(e * .5), m = E0 + e * .5; return rel - 2. * s * sin(m) * P + 2. * s * cos(m) * Q; }
          void main(){
            float x = position.x, e = PI * (x * x * x * .85 + x * .15); vec3 p = along(e), t = along(e + (x > 0. ? -1e-3 : 1e-3)) - p;
            float far = length(p), wide = .75 * uDpr + .5; vec3 side = cross(normalize(t), p / far); side /= max(length(side), 1e-12);
            w = position.y * wide; p += side * (x > 0. ? -1. : 1.) * w * far / uPx;
            // bright just behind the planet, faint before it: shows the way it goes
            v = vec3(x, far, .28 + .72 * (x < 0. ? pow(1. + x, 1.6) : 0.));
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
            #include <logdepthbuf_vertex>
            gl_Position /= max(1., far); // far too large numbers would tear the line apart
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          uniform float uDpr, uPx; uniform vec4 c; uniform vec3 P; varying vec3 v; varying float w;
          void main(){
            #include <logdepthbuf_fragment>
            float edge = clamp(.75 * uDpr + .5 - abs(w), 0., 1.), size = length(P);
            // a line right before one's eyes would be a bar across the picture
            float near = smoothstep(.004, .06, v.y / size);
            gl_FragColor = vec4(c.rgb * c.a * v.z * edge * near, 1.); }`,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        side: THREE.DoubleSide,
      }),
    );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    /** rel: km from the camera to the planet. P, Q: half axes of the ellipse in km. E: where the planet is on it (eccentric anomaly). light: 0 to 1. */
    set(rel, P, Q, E, light) {
      mesh.visible = light > 0.004;
      if (!mesh.visible) return;
      uniforms.rel.value.set(rel[0], rel[1], rel[2]);
      uniforms.P.value.set(P[0], P[1], P[2]);
      uniforms.Q.value.set(Q[0], Q[1], Q[2]);
      uniforms.E0.value = E;
      uniforms.c.value.w = light;
    },
    dispose: () => mesh.material.dispose(),
  };
}
