// A made-up planet or moon that fits what is measured. A first version: a ball with patterns; the real one follows.
import { NOISE, dice } from '../glsl.js';
import { between, length } from '../space.js';

/**
 * o: { id, r (km), type, teq (kelvin), seed }.
 * Gives { group, update(f, place, sun) }: put group into the near picture and call update before every picture.
 * sun: { place, colour } of the star that lights it, U.sun without it.
 */
export function worldBody(U, o) {
  const { THREE } = U,
    rnd = dice(o.seed || o.id),
    colour = (h, s, l) => new THREE.Color().setHSL(h, s, l),
    warm = 0.03 + 0.09 * rnd(),
    m = new THREE.ShaderMaterial({
      uniforms: {
        a: { value: colour(warm, 0.35, 0.3 + 0.15 * rnd()) },
        b: { value: colour(warm + 0.03, 0.25, 0.55) },
        l: { value: new THREE.Vector3(0, 0, 1) },
        lc: { value: new THREE.Color(1, 1, 1) },
        s: { value: new THREE.Vector3(rnd() * 50, rnd() * 50, rnd() * 50) },
      },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 n; void main(){ n = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        ${NOISE}
        uniform vec3 a, b, l, lc, s; varying vec3 n; void main(){
        #include <logdepthbuf_fragment>
        vec3 p = normalize(n); float k = fbm(p * 2.2 + s, 6);
        gl_FragColor = vec4(mix(a, b, smoothstep(-.3, .4, k)) * lc * (max(dot(p, l), 0.) + .003), 1.); }`,
    }),
    ball = new THREE.Mesh(new THREE.SphereGeometry(1, U.q.seg, U.q.seg / 2), m),
    group = new THREE.Group(),
    to = [0, 0, 0];
  ball.scale.setScalar(o.r);
  group.add(ball);
  return {
    group,
    update(f, place, sun = U.sun) {
      U.put(group, place);
      between(place, sun.place, to);
      const n = length(to) || 1;
      m.uniforms.l.value.set(to[0] / n, to[1] / n, to[2] / n);
      if (sun.colour) m.uniforms.lc.value.setRGB(...sun.colour);
    },
    dispose() {
      ball.geometry.dispose();
      m.dispose();
    },
  };
}
