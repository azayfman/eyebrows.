// A quiet ring round every star that is known to have planets. Off until somebody wants to see where they all are.
import { PC } from '../space.js';

/** systems: rows with `at` (parsecs) and `mild` (whether one of its planets may be mild). */
export const marks = systems => ({
  id: 'hosts',
  name: 'Marks on stars with known planets',
  on: false,
  make(U) {
    const { THREE } = U,
      geo = new THREE.BufferGeometry(),
      cam = new THREE.Vector3(),
      m = new THREE.ShaderMaterial({
        uniforms: { uDpr: U.u.uDpr, uCam: { value: cam } },
        vertexShader: `uniform vec3 uCam; uniform float uDpr; attribute float mild; varying vec4 c; varying float s;
          void main(){ vec3 v = position - uCam; float d = length(v), near_ = smoothstep(3000., 5., d);
            s = uDpr * mix(5., 15., near_); gl_PointSize = s;
            c = vec4(mix(vec3(.62, .5, .95), vec3(.35, .9, .6), mild), mix(.07, .26, near_) * smoothstep(.02, .1, d));
            gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.); }`,
        fragmentShader: `varying vec4 c; varying float s;
          void main(){ float r = length(gl_PointCoord - .5) * s, k = s * .5 - 1.6; gl_FragColor = vec4(c.rgb * c.a * smoothstep(1.3, .3, abs(r - k)), 1.); }`,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
      mid = new THREE.Points(geo, m);
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        systems.flatMap(s => s.at),
        3,
      ),
    );
    geo.setAttribute(
      'mild',
      new THREE.Float32BufferAttribute(
        systems.map(s => (s.mild ? 1 : 0)),
        1,
      ),
    );
    mid.frustumCulled = false;
    return {
      mid,
      update() {
        const { a, p } = U.cam.at;
        cam.set(a.at[0] + p[0] / PC, a.at[1] + p[1] / PC, a.at[2] + p[2] / PC);
      },
    };
  },
});
