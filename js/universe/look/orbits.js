// Orbits as fine soft lines. Each line is counted from where its body is now, so that it goes exactly through it; far along the orbit a
// few kilometres do not matter.
import * as THREE from '../../../vendor/three.mjs';

const VERT = `#include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 next; attribute float side; uniform vec2 uRes; uniform float uDpr, uWide; varying float vSide, vW; varying vec3 vP;
  void main(){
    vec4 a = modelViewMatrix * vec4(position, 1.), b = modelViewMatrix * vec4(next, 1.); vP = position;
    // both ends in front of the camera, or the direction on the screen would turn round
    vec4 A = projectionMatrix * a; float n = 1e-3; vec4 a2 = a, b2 = b; if (a2.z > -n) a2 = mix(a, b, clamp((a.z + n) / (a.z - b.z), 0., 1.)); if (b2.z > -n) b2 = mix(b, a, clamp((b.z + n) / (b.z - a.z), 0., 1.));
    vec4 p = projectionMatrix * a2, q = projectionMatrix * b2; vec2 d = (q.xy / q.w - p.xy / p.w) * uRes; float l = length(d); d = l > 1e-6 ? d / l : vec2(1., 0.);
    float w = uWide * uDpr + 1.; A = p; A.xy += vec2(-d.y, d.x) * side * w / uRes * p.w; vSide = side * w; vW = w; gl_Position = A;
  #include <logdepthbuf_vertex>
  }`,
  FRAG = `#include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uColour; uniform float uAlpha, uClear, uSize; varying float vSide, vW; varying vec3 vP;
  void main(){
    #include <logdepthbuf_fragment>
    float e = 1. - smoothstep(vW - 1.6, vW, abs(vSide)), d = length(vP), a = uAlpha * e;
    // nothing right at the body, and a little fainter on the far side of the orbit
    a *= smoothstep(uClear, uClear * 4., d) * (.35 + .65 * exp(-d / uSize * 1.1)); if (a < .002) discard;
    gl_FragColor = vec4(uColour * a, 1.);
  }`;

export function makeOrbits(U) {
  const group = new THREE.Group(),
    N = U.q.name === 'low' ? 160 : 320;
  return {
    group,
    N,
    /** colour: '#rrggbb'. Gives a line; set(points) takes N + 1 places [x, y, z] in km from where the body is. */
    line(colour, r) {
      const g = new THREE.BufferGeometry(),
        n = (N + 1) * 2,
        pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3),
        next = new THREE.BufferAttribute(new Float32Array(n * 3), 3),
        side = new Float32Array(n),
        idx = [];
      for (let i = 0; i <= N; i++) {
        side[i * 2] = 1;
        side[i * 2 + 1] = -1;
        if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
      }
      g.setAttribute('position', pos);
      g.setAttribute('next', next);
      g.setAttribute('side', new THREE.BufferAttribute(side, 1));
      g.setIndex(idx);
      const c = new THREE.Color(colour),
        u = {
          uRes: U.u.uRes,
          uDpr: U.u.uDpr,
          uWide: { value: 0.55 },
          uColour: { value: new THREE.Vector3(c.r, c.g, c.b) },
          uAlpha: { value: 0 },
          uClear: { value: r },
          uSize: { value: 1 },
        },
        mesh = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            uniforms: u,
            vertexShader: VERT,
            fragmentShader: FRAG,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      mesh.visible = false;
      group.add(mesh);
      return {
        mesh,
        u,
        set(points, size) {
          for (let i = 0; i <= N; i++) {
            const p = points[i],
              // the direction of the line at a corner: to the next one (at the end: as before)
              q = i < N ? points[i + 1] : [2 * p[0] - points[i - 1][0], 2 * p[1] - points[i - 1][1], 2 * p[2] - points[i - 1][2]];
            for (const k of [0, 1]) {
              pos.setXYZ(i * 2 + k, p[0], p[1], p[2]);
              next.setXYZ(i * 2 + k, q[0], q[1], q[2]);
            }
          }
          pos.needsUpdate = next.needsUpdate = true;
          u.uSize.value = size;
        },
      };
    },
  };
}
/** Steps along an orbit from -1/2 to 1/2 of a lap, close together where the body is now. */
export const laps = N =>
  Array.from({ length: N + 1 }, (_, i) => {
    const t = (i / N) * 2 - 1;
    return 0.5 * (Math.abs(t) ** 2.2 * 0.85 + Math.abs(t) * 0.15) * Math.sign(t);
  });
