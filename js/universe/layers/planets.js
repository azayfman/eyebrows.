// The Sun, the planets and the large moons. A first version: plain balls in the right places.
import * as E from '../../astro/ephem.js';
import { SOL, length, place } from '../space.js';
import { airShell } from '../look/air.js';

const AIRS = {
  earth: { height: 68, thick: 0.265, haze: 0.03, hazeHeight: 1.4, dim: [0.004, 0.012, 0.0005] },
  mars: {
    height: 88,
    colour: [0.9, 0.7, 0.5],
    thick: 0.02,
    haze: 0.3,
    hazeColour: [1, 0.72, 0.48],
    hazeHeight: 11,
    dimHaze: [0.02, 0.12, 0.3],
  },
};

export default {
  id: 'planets',
  name: 'Planets and moons',
  make(U) {
    const { THREE } = U,
      near = new THREE.Group(),
      ball = new THREE.SphereGeometry(1, U.q.seg, U.q.seg / 2),
      km = v =>
        place(
          SOL,
          v.map(x => x * E.AU),
        ),
      list = [
        { id: 'sun', name: 'The Sun', kind: 'star', r: E.SUN.r || 695700, at: () => place(SOL), c: '#ffd9a0', rank: 100 },
        ...E.PLANETS.map(p => ({
          id: p.id,
          name: p.n,
          kind: 'planet',
          r: p.r,
          at: d => km(E.helio(p, d)),
          c: p.c || '#8899aa',
          rank: 90,
        })),
        {
          id: 'moon',
          name: 'The Moon',
          kind: 'moon',
          r: 1737.4,
          at: d => km(E.earthAt(d).map((v, i) => v + E.moonVec(d)[i])),
          c: '#aaaaaa',
          rank: 80,
        },
        ...E.MOONS.map(m => ({
          id: m[0],
          name: m[0],
          kind: 'moon',
          r: m[2],
          at: d => km(E.helio(E.byId(m[1]), d).map((v, i) => v + E.satellite(m, d)[i])),
          c: '#b0a898',
          rank: 60,
        })),
      ];
    U.items.kind('planet', 'Planets', 10);
    U.items.kind('moon', 'Moons', 20);
    U.items.add(list);
    for (const x of list) {
      const sun = x.id === 'sun';
      x.mesh = new THREE.Mesh(
        ball,
        new THREE.ShaderMaterial({
          uniforms: { c: { value: new THREE.Color(x.c) }, l: { value: new THREE.Vector3() } },
          vertexShader: `#include <common>
            #include <logdepthbuf_pars_vertex>
            varying vec3 n; void main(){ n = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            #include <logdepthbuf_vertex>
            }`,
          fragmentShader: `#include <common>
            #include <logdepthbuf_pars_fragment>
            uniform vec3 c, l; varying vec3 n; void main(){
            #include <logdepthbuf_fragment>
            gl_FragColor = vec4(${sun ? 'c * 6.' : 'c * (max(dot(normalize(n), l), 0.) + .004)'}, 1.); }`,
        }),
      );
      x.mesh.scale.setScalar(x.r);
      if (AIRS[x.id]) near.add((x.air = airShell(U, { r: x.r, ...AIRS[x.id] })).mesh);
      near.add(x.mesh);
    }
    return {
      near,
      update(f) {
        let best = { km: 1e24, item: null };
        for (const x of list) {
          const pl = x.at(f.d);
          U.put(x.mesh, pl);
          const n = length(pl.p) || 1;
          x.mesh.material.uniforms.l.value.set(-pl.p[0] / n, -pl.p[1] / n, -pl.p[2] / n);
          x.air?.update(U.rel(pl), x.mesh.material.uniforms.l.value.toArray());
          const km = Math.max(1, x.mesh.position.length() - x.r);
          x.mesh.visible = (x.r / (km + x.r)) * f.px > 0.3;
          // a small moon slows one down only when one goes there or is close to it
          if (km < best.km && (x.kind !== 'moon' || U.chosen === x || U.target === x || km < x.r * 200)) best = { km, item: x };
        }
        this.best = best;
      },
      room() {
        return this.best;
      },
    };
  },
};
