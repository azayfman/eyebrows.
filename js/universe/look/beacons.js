// Quasars seen from afar: one point of light each. Up close another layer draws the disc, the jets and the hole.
import { MPC } from '../space.js';
import { COMMON, LAMP, SPOT } from '../glsl.js';

const IDS =
  'TON618 OJ287 3C273 3C48 3C279 H1413+117 S5_0014+81 APM08279+5255 H1821+643 PG1302-102 J0529-4351 J2157-3602 J0100+2802 J1342+0928 J0313-1806 J1007+2115 J1120+0641'.split(
    ' ',
  );

/** draw(f, open): open is how much of the far world the eye sees. A quasar without an item is left out. */
export function beacons(U) {
  const { THREE } = U,
    g = new THREE.BufferGeometry(),
    at = new THREE.BufferAttribute(new Float32Array(IDS.length * 3), 3),
    got = [],
    mesh = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...U.u, uOpen: { value: 0 } },
        vertexShader: `${COMMON}${LAMP} uniform float uOpen; varying float vK;
          void main(){
            // a thousand times as bright as a galaxy, so it is a star at any distance. It goes out where the disc itself takes over
            float d = length(position); vK = uOpen * clamp(2.4 * pow(1. + d / 60., -.3), .35, 2.4) * smoothstep(1e-5, 1e-4, d) * steady(d * 1e6);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            gl_PointSize = uDpr * (3. + 9. / (1. + d / 25.)); if (vK < .003) gl_Position = vec4(2., 2., 2., 1.);
          }`,
        fragmentShader: `${SPOT} varying float vK; void main(){ gl_FragColor = vec4(vec3(.74, .86, 1.) * vK * spot(gl_PointCoord), 1.); }`,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    ),
    rel = [0, 0, 0];
  g.setAttribute('position', at);
  g.setDrawRange(0, 0);
  mesh.frustumCulled = false;
  let looked = -1e9;
  return {
    mesh,
    draw(f, open) {
      if (got.length < IDS.length && f.now - looked > 2000) {
        looked = f.now;
        got.length = 0;
        got.push(...IDS.map(id => U.items.find(id)).filter(Boolean));
        g.setDrawRange(0, got.length);
      }
      mesh.material.uniforms.uOpen.value = open;
      mesh.visible = open > 0.01 && got.length > 0;
      if (!mesh.visible) return;
      got.forEach((it, i) => {
        U.rel(it.at(f.d), rel);
        at.setXYZ(i, rel[0] / MPC, rel[1] / MPC, rel[2] / MPC);
      });
      at.needsUpdate = true;
    },
  };
}
