// Clusters of galaxies seen close up. At their distance the surveys have a handful of the brightest members, or none at all, so the others are
// generated: as many as go with the weight of the cluster, less those that are really known. And the hot gas of clusters that ran into each
// other, which hangs where they met while the galaxies have flown on.
import { COMMON, NOISE, dice } from '../glsl.js';
import { MPC, fromRaDec, length } from '../space.js';
import { LENSES } from './lens.js';

/**
 * Clusters that are several at once. parts: [east, north, depth in megaparsecs from the middle, share of the galaxies]. gas: [east, north, depth,
 * radius, strength]. By eye from the published maps: Bullet (Clowe 2006), El Gordo (Menanteau 2012, Jee 2014), Pandora (Merten 2011), Abell 520
 * (Jee 2014), Musket Ball (Dawson 2012), MACS J0717 (Ma 2009). The depth is a guess, nobody can measure it.
 */
export const CRASHES = {
  BulletCluster: {
    parts: [
      [0.1, 0, 0, 1],
      [-0.62, 0.02, 0.04, 0.3],
    ],
    gas: [
      [-0.06, 0.03, 0, 0.3, 0.75],
      [-0.12, -0.02, 0, 0.17, 0.9],
      [-0.33, 0.01, 0.02, 0.13, 0.5],
      [-0.42, 0.015, 0.03, 0.08, 0.9],
      [-0.46, 0.015, 0.03, 0.045, 1.6],
    ],
  },
  ElGordo: {
    parts: [
      [0.22, -0.26, 0, 0.75],
      [-0.24, 0.27, 0.05, 1],
    ],
    gas: [
      [0.16, -0.18, 0, 0.09, 1.5],
      [0.06, -0.04, 0, 0.2, 0.8],
      [-0.02, 0.14, 0.02, 0.24, 0.6],
      [-0.1, 0.02, 0.02, 0.22, 0.5],
    ],
  },
  A2744: {
    parts: [
      [0.08, -0.12, 0, 1],
      [-0.1, 0.55, 0.05, 0.45],
      [-0.55, 0.3, 0.1, 0.5],
      [-0.35, -0.1, -0.05, 0.3],
    ],
    gas: [
      [0, 0.05, 0, 0.32, 0.9],
      [0.05, 0.3, 0.03, 0.2, 0.7],
      [-0.42, 0.26, 0.08, 0.14, 1],
    ],
  },
  A520: {
    parts: [
      [0.3, 0.25, 0, 0.7],
      [-0.3, -0.3, 0.05, 0.8],
      [0.35, -0.2, 0, 0.5],
      [-0.25, 0.3, -0.05, 0.4],
    ],
    gas: [
      [0, 0, 0, 0.3, 0.9],
      [-0.14, -0.14, 0.02, 0.1, 1.2],
    ],
  },
  MusketBall: {
    parts: [
      [0.5, 0.05, 0, 1],
      [-0.5, -0.05, 0.05, 0.8],
    ],
    gas: [
      [0, 0, 0, 0.24, 1],
      [0.14, 0.03, 0, 0.16, 0.7],
    ],
  },
  MACSJ0717: {
    parts: [
      [0.1, -0.1, 0, 1],
      [0.3, -0.35, 0.1, 0.6],
      [-0.15, 0.2, -0.1, 0.6],
      [-0.45, 0.45, 0.05, 0.4],
    ],
    gas: [
      [0, 0, 0, 0.3, 0.9],
      [0.12, -0.12, 0, 0.14, 1],
    ],
  },
};

/** Whether galaxies are generated for a cluster of the list: those nearby have plenty of real ones, the lenses have a crowd of their own. */
export const filled = g => g.kind === 'galaxy-cluster' && g.d > 60 && !LENSES[g.id];
/** Its weight in units of 10^14 Suns, from its size where nobody gives one. */
const weight = g => g.mass || (g.r / 1.05) ** 3;
/** How much larger or smaller it is than a cluster of 900 trillion Suns. */
const wide = g => Math.min(1.35, Math.max(0.55, (weight(g) / 9) ** (1 / 3)));
/** Megaparsecs from which its middle fills the picture. */
export const front = g => (CRASHES[g.id] ? 1 : 0.62 * wide(g));

/** East, north and away from us at a place in the sky, on our axes. */
export function sky(at) {
  const to = at.map(v => v / length(at)),
    pole = fromRaDec(0, 90, 1),
    along = pole.reduce((s, v, k) => s + v * to[k], 0),
    up = pole.map((v, k) => v - along * to[k]),
    north = up.map(v => v / length(up));
  return [
    [north[1] * to[2] - north[2] * to[1], north[2] * to[0] - north[0] * to[2], north[0] * to[1] - north[1] * to[0]],
    north,
    to,
  ];
}

/**
 * The generated galaxies of a cluster: [[place from its middle in Mpc on our axes, brightness, colour, radius in kpc]], always the same ones.
 * have: how many real ones are there already. heart: whether one of those is the giant in its middle.
 */
export function crowd(g, have = 0, heart = false) {
  const rnd = dice('members ' + g.id),
    bell = () => rnd() + rnd() + rnd() + rnd() - 2,
    axes = sky(g.at),
    all = Math.min(330, Math.max(40, Math.round(170 * (weight(g) / 9) ** 0.75))),
    parts = CRASHES[g.id]?.parts || [[0, 0, 0, 1]],
    sum = parts.reduce((s, p) => s + p[3], 0),
    out = [];
  parts.forEach(([e, n, deep, share], j) => {
    const mid = [0, 1, 2].map(k => e * axes[0][k] + n * axes[1][k] + deep * axes[2][k]),
      size = wide(g) * (share / Math.max(1, sum - 0.5)) ** (1 / 3),
      many = Math.round((Math.max(0, all - have) * share) / sum);
    for (let i = j || !heart ? 0 : 2; i < many + 2; i++) {
      const giant = i < 2,
        far = giant ? 0.05 * i : (0.13 * Math.sqrt((1 - rnd() * 0.965) ** -1.25 - 1) + 0.02) * size,
        v = [bell(), bell() * 0.75, bell()],
        l = far / (length(v) || 1),
        mv = giant ? -24 + i * 0.6 + (1 - share) : -18.6 + 1.1 * Math.log(1 - rnd() * 0.98);
      out.push([
        v.map((x, k) => mid[k] + x * l),
        mv,
        giant || rnd() < 0.86 ? 0.74 + rnd() * 0.12 : 0.2 + rnd() * 0.2,
        9 * 10 ** (-0.16 * (mv + 20.5)),
      ]);
    }
  });
  return out;
}

const MOST = 6;
/** The hot gas between them: soft clouds that stand in space, so they can be looked at from every side. */
export function gas(U) {
  const { THREE } = U,
    g = new THREE.InstancedBufferGeometry(),
    at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3),
    k = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2),
    mat = new THREE.ShaderMaterial({
      uniforms: { ...U.u, uOn: { value: 0 } },
      vertexShader: `attribute vec3 at; attribute vec2 k; varying vec2 vP; varying vec3 vS; varying float vK;
        void main(){
          vP = position.xy * 2.6; float d = length(at);
          // a cloud that one is inside of is no picture any more
          vK = k.y * smoothstep(.9, 2.2, d / k.x); vS = vec3(vP, 0.) + vec3(k.x * 91., k.y * 37., 0.);
          vec4 v = viewMatrix * vec4(at, 1.); v.xy += vP * k.x; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `${COMMON}${NOISE} uniform float uOn; varying vec2 vP; varying vec3 vS; varying float vK;
        void main(){
          float r = dot(vP, vP), lump = 1. + .5 * snoise(vS * .8) + .3 * snoise(vS * 1.9) + .16 * snoise(vS * 4.1);
          float f = (exp(-r * 1.1) - .0006) * smoothstep(6.7, 4., r) * lump;
          gl_FragColor = vec4(mix(vec3(.66, .12, .42), vec3(1., .46, .66), clamp(f, 0., 1.)) * max(f, 0.) * vK * uOn, 1.); }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
    mesh = new THREE.Mesh(g, mat);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('at', at);
  g.setAttribute('k', k);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    /** g: the cluster in whose neighbourhood one is, its item, and how much the eye sees. */
    show(g_, item, f, open) {
      const list = g_ && CRASHES[g_.id]?.gas;
      mesh.visible = !!list && open > 0.02;
      if (!mesh.visible) return;
      const rel = U.rel(item.at(f.d)).map(v => v / MPC),
        s = sky(g_.at);
      list.forEach(([e, n, deep, r, light], i) => {
        at.setXYZ(i, ...rel.map((v, j) => v + e * s[0][j] + n * s[1][j] + deep * s[2][j]));
        k.setXY(i, r, light);
      });
      g.instanceCount = list.length;
      at.needsUpdate = k.needsUpdate = true;
      const px = (0.6 / Math.max(1e-6, length(rel))) * f.px;
      mat.uniforms.uOn.value = 0.15 * open * THREE.MathUtils.smoothstep(px, 6, 40);
    },
  };
}
