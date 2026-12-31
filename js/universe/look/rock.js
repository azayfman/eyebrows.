// A lump of rock: an asteroid, the middle of a comet or a small moon. The shape comes from a seed and is the same every time.
// Sizes inside the shape count in radii, so one shader serves a boulder and a moon of 200 km.
import * as THREE from '../../../vendor/three.mjs';
import { dice } from '../glsl.js';

/** Smooth noise for shapes, -1 to 1, the same for the same seed. */
function lumps(seed) {
  const rnd = dice(seed),
    p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1));
    [p[i], p[k]] = [p[k], p[i]];
  }
  const v = p.map(x => x / 127.5 - 1),
    at = (x, y, z) => v[p[(p[x & 255] + y) & 255] ^ (z & 255)],
    s = t => t * t * t * (t * (t * 6 - 15) + 10),
    mix = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z),
      a = s(x - i),
      b = s(y - j),
      c = s(z - k);
    return mix(
      mix(mix(at(i, j, k), at(i + 1, j, k), a), mix(at(i, j + 1, k), at(i + 1, j + 1, k), a), b),
      mix(mix(at(i, j, k + 1), at(i + 1, j, k + 1), a), mix(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), a), b),
      c,
    );
  };
}
function shape(seed, r) {
  const rnd = dice(seed + ' shape'),
    n = lumps(seed),
    big = Math.min(1, Math.max(0, (Math.log10(r) - 1.3) / 1.2)), // gravity makes large bodies rounder
    ax = [1, 1 - (0.45 - 0.38 * big) * rnd(), 1 - (0.5 - 0.38 * big) * (0.3 + 0.7 * rnd())],
    even = (ax[0] * ax[1] * ax[2]) ** (-1 / 3),
    dents = Array.from({ length: 46 }, () => {
      const z = 2 * rnd() - 1,
        a = 2 * Math.PI * rnd(),
        q = Math.sqrt(1 - z * z),
        w = 0.05 + 0.5 * rnd() ** 3.2;
      return [q * Math.cos(a), q * Math.sin(a), z, w];
    }),
    rough = 0.3 - 0.22 * big;
  return (x, y, z) => {
    let h =
      1 +
      rough *
        (0.75 * n(x * 1.6 + 5, y * 1.6, z * 1.6) + 0.36 * n(x * 3.4, y * 3.4 + 9, z * 3.4) + 0.12 * n(x * 8, y * 8, z * 8 + 3));
    for (const [a, b, c, w] of dents) {
      const d = Math.hypot(x - a, y - b, z - c) / w;
      if (d < 1.6) h += w * 0.3 * (d < 1 ? (d * d - 1) * 0.75 + 0.18 : 0.18 * ((1.6 - d) / 0.6) ** 2);
    }
    return [x * ax[0] * even * h, y * ax[1] * even * h, z * ax[2] * even * h];
  };
}
/** A ball made of the six sides of a cube, so that no pole shows. at(direction) gives the point on the surface. */
function ball(n, at) {
  const pos = new Float32Array(6 * (n + 1) ** 2 * 3),
    index = new Uint32Array(6 * n * n * 6);
  let o = 0,
    q = 0;
  for (let f = 0; f < 6; f++) {
    const base = o / 3,
      k = f >> 1,
      s = f & 1 ? 1 : -1;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const u = Math.tan(((i / n) * 2 - 1) * (Math.PI / 4)),
          v = Math.tan(((j / n) * 2 - 1) * (Math.PI / 4)),
          l = Math.sqrt(1 + u * u + v * v),
          d = [0, 0, 0];
        d[k] = s / l;
        d[(k + 1) % 3] = u / l;
        d[(k + 2) % 3] = v / l;
        const p = at(d[0], d[1], d[2]);
        pos[o++] = p[0];
        pos[o++] = p[1];
        pos[o++] = p[2];
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const a = base + i * (n + 1) + j,
          b = a + n + 1;
        index.set(s > 0 ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1], q);
        q += 6;
      }
  }
  return [pos, index];
}

const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN, vP; void main(){ vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
#include <logdepthbuf_vertex>
}`,
  FRAG = `#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCol, uSun, uLight, uEye; uniform float uFade; varying vec3 vN, vP;
void main(){
#include <logdepthbuf_fragment>
vec3 n = normalize(vN); float a = max(dot(n, uSun), 0.), b = max(dot(n, normalize(uEye - vP)), .05);
// rough dark ground reflects like this rather than like paper: no dark edge at full light
float l = mix(a, 1.6 * a / (a + b + .02), .5);
gl_FragColor = vec4(uCol * uLight * (l + .003) * uFade, 1.); }`;

/**
 * r: radius in km (of a ball of the same volume). colour: CSS colour. spin: length of a turn in hours.
 * group belongs into the near picture; update(f, place, sun) puts it in place and lights it (sun: as U.sun).
 */
export function rockBody(U, { id, r, seed = id, colour = '#8f8579', spin } = {}) {
  const rnd = dice(seed + ' look'),
    group = new THREE.Group(),
    g = new THREE.BufferGeometry(),
    [pos, index] = ball(U.q.name === 'low' ? 32 : 56, shape(String(seed), r)),
    u = {
      uCol: { value: new THREE.Color(colour) },
      uSun: { value: new THREE.Vector3() },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
      uEye: { value: new THREE.Vector3() },
      uFade: { value: 1 },
    },
    hours = spin || 3 + 12 * rnd(),
    axis = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 1.4 - 0.7, rnd() * 1.4 - 0.7, 0)),
    turn = new THREE.Quaternion(),
    back = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 0, 1),
    away = [0, 0, 0];
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG }));
  mesh.scale.setScalar(r);
  group.add(mesh);
  return {
    group,
    u,
    update(f, place, sun = U.sun) {
      U.put(group, place);
      mesh.quaternion.copy(axis).multiply(turn.setFromAxisAngle(up, (((f.d * 24) / hours) % 1) * 2 * Math.PI));
      back.copy(mesh.quaternion).invert();
      U.rel(sun.place, away);
      u.uSun.value
        .set(away[0] - group.position.x, away[1] - group.position.y, away[2] - group.position.z)
        .normalize()
        .applyQuaternion(back);
      u.uLight.value.fromArray(sun.colour);
      u.uEye.value.copy(group.position).negate().divideScalar(r).applyQuaternion(back);
    },
    dispose() {
      g.dispose();
      mesh.material.dispose();
    },
  };
}
