// A star seen close: a glowing ball with its glare. A first, simple form.
//   starBody(U, { id, r, teff, seed, kind }) gives { group, update(f, place) }; the group belongs in the near picture.
import { heat } from '../glsl.js';

let ball, square;
/** r: radius in km. teff: temperature of the surface in kelvin. kind: 'star', 'dwarf', 'giant', 'white', 'brown', 'wind'. */
export function starBody(U, { r = 695700, teff = 5772 } = {}) {
  const { THREE } = U,
    group = new THREE.Group(),
    c = new THREE.Color(...heat(teff));
  ball ??= new THREE.SphereGeometry(1, 96, 48);
  square ??= new THREE.PlaneGeometry(2, 2);
  const body = new THREE.Mesh(
      ball,
      new THREE.ShaderMaterial({
        uniforms: { c: { value: c } },
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(mat3(modelViewMatrix) * position); v = p.xyz; gl_Position = projectionMatrix * p;
          #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          uniform vec3 c; varying vec3 n, v; void main(){
          #include <logdepthbuf_fragment>
          float mu = clamp(dot(normalize(n), -normalize(v)), 0., 1.); gl_FragColor = vec4(c * 5. * (.35 + .65 * mu), 1.); }`,
      }),
    ),
    glare = new THREE.Mesh(
      square,
      new THREE.ShaderMaterial({
        uniforms: { c: { value: c } },
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 q; void main(){ q = position.xy * 6.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += q * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * p;
          #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          uniform vec3 c; varying vec2 q; void main(){
          #include <logdepthbuf_fragment>
          float d = length(q); if (d < .98 || d > 6.) discard; float e = 1. - d / 6.; gl_FragColor = vec4(c * .9 * e * e / (d * d), 1.); }`,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
  glare.renderOrder = 1;
  group.add(body, glare);
  group.scale.setScalar(r);
  return {
    group,
    update(f, place) {
      U.put(group, place);
      group.visible = (r / Math.max(r, group.position.length())) * f.px > 0.3;
    },
    dispose: () => [body, glare].forEach(m => m.material.dispose()),
  };
}
