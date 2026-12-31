// The stars. A first version from the small list of bright stars, all of them placed on a far shell.
import { COMMON, HEAT, LAMP, SPOT, kelvin } from '../glsl.js';
import { fromRaDec } from '../space.js';
import { snap } from '../../core/net.js';

export default {
  id: 'stars',
  name: 'Stars',
  async make(U) {
    const { THREE } = U,
      { data } = await snap('sky'),
      at = [],
      as = [];
    for (const s of data.stars) {
      at.push(...fromRaDec(s[0], s[1], 200));
      as.push(s[2], kelvin(+s[3] || 0.5));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('a', new THREE.Float32BufferAttribute(as, 2));
    const m = new THREE.ShaderMaterial({
        uniforms: { ...U.u },
        vertexShader: `${COMMON}${LAMP}${HEAT} attribute vec2 a; varying vec3 c;
          void main(){ vec2 l = lamp(a.x); c = heat(a.y) * l.y; gl_PointSize = l.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `${SPOT} varying vec3 c; void main(){ gl_FragColor = vec4(c * spot(gl_PointCoord), 1.); }`,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
      p = new THREE.Points(g, m);
    p.frustumCulled = false;
    return { mid: p };
  },
};
