// The first galaxies: small heaps of young star clouds in glowing gas. Telescopes see a few pixels of them, so all of it is generated.
import { COMMON, NOISE, dice } from '../glsl.js';

const MOST = 26,
  YOUNG = [0.42, 0.62, 1],
  HOT = [0.8, 0.9, 1],
  GAS = [1, 0.36, 0.58];
/** What is known of single ones. big: large clumps as [place in radii, size, light], gas: how much, star: one star that outshines the rest. */
const KNOWN = {
  // three clumps, one far brighter
  CR7: {
    big: [
      [[0.05, 0.1, 0], 0.17, 2.2],
      [[-0.5, -0.28, 0.1], 0.12, 1],
      [[-0.42, 0.42, -0.1], 0.12, 0.9],
    ],
    gas: 1,
  },
  // three galaxies in a row in one giant cloud
  Himiko: {
    big: [
      [[-0.5, 0.06, 0], 0.13, 1.4],
      [[0.02, -0.04, 0.05], 0.13, 1.4],
      [[0.5, 0.05, -0.05], 0.12, 1.2],
    ],
    gas: 2.2,
  },
  'MACS0647-JD': {
    big: [
      [[-0.34, 0.05, 0], 0.2, 1.8],
      [[0.42, -0.1, 0.1], 0.13, 1.1],
    ],
    gas: 1,
  },
  EGSY8p7: {
    big: [
      [[-0.4, 0.1, 0], 0.15, 1.3],
      [[0.05, 0, 0], 0.18, 1.7],
      [[0.44, -0.12, 0], 0.13, 1.1],
    ],
    gas: 1.2,
  },
  'GN-z11': { big: [[[0, 0, 0], 0.13, 3]], gas: 0.7 },
  GHZ2: { big: [[[0, 0, 0], 0.15, 2.6]], gas: 1.3 },
  UHZ1: { big: [[[0, 0, 0], 0.12, 2.2]], gas: 0.9 },
  Earendel: {
    big: [
      [[-0.35, 0.2, 0], 0.14, 0.7],
      [[0.45, -0.25, 0.1], 0.16, 0.7],
    ],
    gas: 0.6,
    star: 26,
  },
};
/** The parts of one galaxy: [[place in radii, size, colour, light]]. */
export function clumps(id) {
  const rnd = dice('first ' + id),
    normal = () => rnd() + rnd() + rnd() + rnd() - 2,
    k = KNOWN[id] || {},
    spot = wide => [normal() * wide, normal() * wide * 0.8, normal() * wide * 0.55],
    mix = (a, b, x) => a.map((v, i) => v + (b[i] - v) * x),
    out = [];
  const big = k.big || [
    [spot(0.12), 0.2, 1.6 + rnd()],
    ...Array.from({ length: 3 + Math.floor(rnd() * 3) }, () => [spot(0.62), 0.1 + rnd() * 0.13, 0.6 + rnd()]),
  ];
  for (const [at, size, light] of big) {
    out.push([at, size, mix(YOUNG, HOT, rnd() * 0.5), light * 0.6]);
    out.push([at.map(v => v + normal() * size * 0.4), size * 0.36, HOT, light * 1.5]);
  }
  for (let i = 0; i < 3; i++) out.push([spot(0.3), 0.42 + rnd() * 0.3, GAS, 0.15 * (k.gas ?? 1)]);
  out.push([spot(0.15), 0.6, YOUNG, 0.13]);
  if (k.star) out.push([[0, 0, 0], 0.011, [0.6, 0.78, 1], k.star]);
  while (out.length < MOST) {
    const near = big[Math.floor(rnd() * big.length)][0],
      loose = rnd() < 0.4;
    out.push([
      loose ? spot(0.75) : near.map(v => v + normal() * 0.24),
      0.018 + 0.03 * rnd() ** 2,
      rnd() < 0.3 ? GAS : HOT,
      0.9 + 1.8 * rnd() ** 2,
    ]);
  }
  return out;
}

/** show(list): galaxies as closeups gets them; the largest with look.first is drawn. */
export function firsts(U) {
  const { THREE } = U,
    b = Array.from({ length: MOST }, () => new THREE.Vector4()),
    c = Array.from({ length: MOST }, () => new THREE.Vector4()),
    mat = new THREE.ShaderMaterial({
      uniforms: { uB: { value: b }, uC: { value: c }, uAt: { value: new THREE.Vector3() }, uR: { value: 1 }, uOn: { value: 0 } },
      vertexShader: `uniform vec3 uAt; uniform float uR; varying vec3 vDir;
        void main(){
          // a sheet that faces the camera and holds all of it. From inside there is light on every side: then it stands before the eye, wherever that looks
          float d = length(uAt); vec3 z = d > uR * 1.5 ? uAt / d : -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), x = normalize(cross(abs(z.z) > .9 ? vec3(0., 1., 0.) : vec3(0., 0., 1.), z)), y = cross(z, x);
          float far_ = d > uR * 1.5 ? d : uR * .6; vec3 at = z * far_ + (x * position.x + y * position.y) * 2.1 * uR;
          vDir = at; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
        }`,
      fragmentShader: `${COMMON}${NOISE} uniform vec4 uB[${MOST}], uC[${MOST}]; uniform vec3 uAt; uniform float uR, uOn; varying vec3 vDir;
        void main(){
          vec3 v = normalize(vDir), o = -uAt / uR, sum = vec3(0.); vec3 p = o + v * max(0., -dot(o, v));
          // torn by winds of its young stars
          vec3 torn = vec3(fbm(p * 2.6, 4), fbm(p * 2.6 + 17., 4), 0.); float veil = clamp(.75 + .9 * fbm(p * 3.4 + 31., 5), .05, 2.);
          for (int i = 0; i < ${MOST}; i++) {
            float s = uB[i].w, t = dot(uB[i].xyz - o, v); vec3 q = o + v * t - uB[i].xyz; q.xy += torn.xy * min(s * .9, .16) * step(.05, s);
            // how much of this heap lies in front of the camera. A small one goes out before the camera is in it, or it would be a glare everywhere
            float ahead = smoothstep(-s, s, t), d2 = dot(q, q) / (s * s); if (s < .09) ahead *= smoothstep(1., 5., distance(uB[i].xyz, o) / s);
            sum += uC[i].rgb * uC[i].a * ahead * exp(-d2) * (s > .3 ? veil : s > .09 ? .35 + .8 * veil * veil : 1.);
          }
          gl_FragColor = vec4(sum * uOn * smoothstep(2.1, 1.3, length(p)), 1.);
        }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 6;
  let shown = null;
  return {
    mesh,
    show(list) {
      const s = list.findLast(l => l.look.first);
      mesh.visible = !!s && s.on > 0.01;
      if (!mesh.visible) return;
      if (shown !== s.id) {
        shown = s.id;
        clumps(s.id).forEach(([at, size, rgb, light], i) => {
          b[i].set(...at, size);
          c[i].set(...rgb, light);
        });
      }
      const u = mat.uniforms;
      u.uAt.value.set(...s.pos);
      u.uR.value = s.r;
      // from inside it is a glow on the whole sky, and must leave the night dark
      const inside = 1 - THREE.MathUtils.smoothstep(Math.hypot(...s.pos) / s.r, 0.5, 1.6);
      u.uOn.value = 0.9 * s.on * Math.max(0.3, s.open) * (1 - 0.72 * inside);
    },
  };
}
