// A line that is always as thin as a thread on the screen: orbits and paths. Every point has its own strength, so ends can fade.
import * as THREE from '../../../vendor/three.mjs';
import { COMMON } from '../glsl.js';
import { lasting } from '../kept.js';

const QUAD = lasting(new THREE.BufferGeometry());
QUAD.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
QUAD.setIndex([0, 1, 2, 2, 1, 3]);

const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
${COMMON}
uniform float uWide; attribute vec3 a, b; attribute float s, t; varying float vSide, vS;
void main(){
  vec4 p = modelViewMatrix * vec4(a, 1.), q = modelViewMatrix * vec4(b, 1.);
  // what lies behind the camera is cut off, or the line would jump across the picture
  float n = -1e-4;
  if (p.z > n && q.z > n) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (p.z > n) p = mix(q, p, (q.z - n) / (q.z - p.z)); else if (q.z > n) q = mix(p, q, (p.z - n) / (p.z - q.z));
  vec4 P = projectionMatrix * p, Q = projectionMatrix * q;
  vec2 d = (Q.xy / Q.w - P.xy / P.w) * uRes; d = dot(d, d) > 1e-12 ? normalize(d) : vec2(1., 0.);
  float w = uWide * uDpr * .5 + 1.; // half the width in pixels, with a margin for a soft edge
  gl_Position = mix(P, Q, position.x);
  gl_Position.xy += vec2(-d.y, d.x) * position.y * 2. * w / uRes * gl_Position.w;
  vSide = position.y * w; vS = mix(s, t, position.x);
#include <logdepthbuf_vertex>
}`,
  FRAG = `#include <common>
#include <logdepthbuf_pars_fragment>
${COMMON}
uniform float uWide, uShow; uniform vec3 uCol; varying float vSide, vS;
void main(){
#include <logdepthbuf_fragment>
  float k = 1. - smoothstep(uWide * uDpr * .5 - .5, uWide * uDpr * .5 + .5, abs(vSide));
  gl_FragColor = vec4(uCol * (k * vS * uShow), 1.);
}`;

/** n: how many points at most. width in CSS pixels. Points are in km from where the mesh stands. */
export function thread(U, { n, colour = '#8fa3c8', width = 1.1 } = {}) {
  const g = new THREE.InstancedBufferGeometry(),
    two = new Float32Array(n * 8), // each piece holds its two ends
    buf = new THREE.InstancedInterleavedBuffer(two, 8, 1);
  g.index = QUAD.index;
  g.setAttribute('position', QUAD.attributes.position);
  buf.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('a', new THREE.InterleavedBufferAttribute(buf, 3, 0));
  g.setAttribute('s', new THREE.InterleavedBufferAttribute(buf, 1, 3));
  g.setAttribute('b', new THREE.InterleavedBufferAttribute(buf, 3, 4));
  g.setAttribute('t', new THREE.InterleavedBufferAttribute(buf, 1, 7));
  g.instanceCount = 0;
  const u = { ...U.u, uCol: { value: new THREE.Color(colour) }, uWide: { value: width }, uShow: { value: 1 } },
    mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: VERT,
        fragmentShader: FRAG,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    u,
    /** count points; put(i, out) fills out with x, y, z and the strength from 0 to 1. */
    draw(count, put) {
      const o = [0, 0, 0, 0];
      for (let i = 0; i < count; i++) {
        put(i, o);
        if (i < count - 1) two.set(o, i * 8);
        if (i) two.set(o, i * 8 - 4);
      }
      g.instanceCount = Math.max(0, count - 1);
      buf.needsUpdate = true;
      mesh.visible = count > 1;
    },
    hide: () => (mesh.visible = false),
    dispose() {
      g.dispose();
      mesh.material.dispose();
    },
  };
}
