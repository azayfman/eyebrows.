// Lenses of gravity: what lies far behind a heavy galaxy or cluster shows as points, arcs and rings around it. That is a matter of standing
// in line with both, so these pictures lie flat on our sky and go out when one leaves the line between the Earth and the lens.
import { COMMON, NOISE, dice } from '../glsl.js';
import { MPC, fromRaDec, length } from '../space.js';
import { comoving } from './cosmos.js';

const RAD = Math.PI / 180,
  MOST = 26,
  QUASAR = [0.68, 0.83, 1],
  BLUE = [0.4, 0.62, 1],
  RED = [1, 0.46, 0.24],
  GOLD = [1, 0.74, 0.42];
/**
 * Each part: [distance from the middle in arc seconds, direction (0 north, 90 east), half its length in degrees, half its width, colour, light].
 * z: redshift of the lens. view: how far away one stops, in megaparsecs or (below 20) in radii of the galaxy. some: arcs by chance, for clusters:
 * [how many, smallest and largest distance]. Measured: the Cross and the Twin Quasar (CASTLES survey); by eye from pictures of the DESI Legacy
 * Surveys: Horseshoe, Cheshire Cat, the Dragon in Abell 370. The others have the right size only.
 */
export const LENSES = {
  EinsteinCross: {
    z: 0.0394,
    view: 1.5,
    parts: [
      [0.94, 175, 0, 0.11, QUASAR, 5],
      [0.97, 322, 0, 0.11, QUASAR, 4.4],
      [0.76, 69, 0, 0.1, QUASAR, 3],
      [0.89, 243, 0, 0.1, QUASAR, 2.7],
    ],
  },
  TwinQuasar: {
    z: 0.355,
    view: 3.4,
    parts: [
      [5.22, 344, 0, 0.2, QUASAR, 5],
      [1.04, 190, 0, 0.2, QUASAR, 4.4],
    ],
  },
  CosmicHorseshoe: {
    z: 0.4457,
    view: 3,
    parts: [
      [5.15, 270, 138, 0.27, BLUE, 0.62],
      [5.3, 45, 14, 0.36, BLUE, 0.6],
      [5.2, 138, 13, 0.36, BLUE, 0.75],
      [5.05, 286, 34, 0.14, QUASAR, 0.5],
    ],
  },
  CheshireCat: {
    z: 0.431,
    view: 3.2,
    mid: [-6.4, 2],
    parts: [
      [11.6, 300, 29, 0.26, BLUE, 0.6],
      [10.2, 180, 56, 0.26, BLUE, 0.6],
      [10.6, 128, 10, 0.34, QUASAR, 0.6],
      [2.6, 287, 0, 0.7, GOLD, 0.75],
      [2.6, 287, 0, 2.4, GOLD, 0.16],
    ],
  },
  SDP81: {
    z: 0.2999,
    view: 2,
    parts: [
      [1.6, 52, 62, 0.1, RED, 1.1],
      [1.54, 250, 30, 0.1, RED, 1],
      [1.57, 0, 180, 0.07, RED, 0.22],
    ],
  },
  NGC6505: { z: 0.0424, view: 1.5, parts: [[2.5, 0, 180, 0.1, QUASAR, 1.3]] },
  ESO325_4: {
    z: 0.034,
    view: 1.4,
    parts: [
      [2.85, 70, 34, 0.13, BLUE, 1.5],
      [2.85, 250, 40, 0.13, BLUE, 1.5],
      [2.85, 160, 16, 0.12, BLUE, 1],
    ],
  },
  // clusters: with galaxies in their middle, since the surveys saw only a few of them
  A370: { z: 0.375, view: 0.62e6, some: [15, 18, 48], parts: [[27, 181, 25, 0.8, QUASAR, 1.7]] },
  SMACS0723: {
    z: 0.39,
    view: 0.52e6,
    some: [18, 12, 38],
    parts: [
      [18, 75, 21, 0.45, RED, 1.6],
      [15, 262, 17, 0.45, RED, 1.4],
      [26, 150, 13, 0.5, QUASAR, 1.4],
    ],
  },
  A1689: { z: 0.1832, view: 0.5e6, some: [21, 24, 58], parts: [[46, 62, 13, 0.9, BLUE, 1.6]] },
  A2218: {
    z: 0.1756,
    view: 0.38e6,
    some: [15, 14, 44],
    parts: [
      [21, 120, 24, 0.6, RED, 1.4],
      [30, 135, 17, 0.6, BLUE, 1.6],
    ],
  },
  MACSJ0416: { z: 0.396, view: 0.5e6, some: [14, 12, 36], parts: [[19, 215, 19, 0.6, BLUE, 1.5]] },
};
/** Megaparsecs in the plane of the lens for one arc second. */
const scale = l => (comoving(l.z) / (1 + l.z)) * (RAD / 3600);

/** The patches of sky that telescopes watched for days: filled with galaxies of all kinds, as their pictures are. */
export const FIELDS = ['HDF', 'HUDF', 'COSMOSField'];

/** Galaxies in the middle of such a cluster or patch: [[place from its middle in Mpc on our axes, brightness, colour, radius in kpc]], the same ones every time. */
export function members(id) {
  const rnd = dice('members ' + id),
    normal = () => rnd() + rnd() + rnd() + rnd() - 2;
  if (FIELDS.includes(id))
    return Array.from({ length: 900 }, () => {
      const mv = -17.2 + 1.5 * Math.log(1 - rnd() * 0.985);
      return [[normal() * 0.45, normal() * 0.45, normal() * 0.45], mv, 0.04 + 0.9 * rnd() ** 1.4, 9 * 10 ** (-0.15 * (mv + 20))];
    });
  return Array.from({ length: 170 }, (_, i) => {
    const far = i < 2 ? 0.05 * i : 0.13 * Math.sqrt((1 - rnd() * 0.965) ** -1.25 - 1) + 0.02,
      v = [normal(), normal() * 0.75, normal()],
      n = far / (length(v) || 1),
      mv = i < 2 ? -24 + i * 0.4 : -18.6 + 1.1 * Math.log(1 - rnd() * 0.98);
    return [v.map(x => x * n), mv, rnd() < 0.86 ? 0.74 + rnd() * 0.12 : 0.2 + rnd() * 0.2, 9 * 10 ** (-0.16 * (mv + 20.5))];
  });
}

/** show(cam, f, open): cam is the camera's place in megaparsecs from the Sun. The closest lens is drawn. */
export function lenses(U) {
  const { THREE } = U,
    a = Array.from({ length: MOST }, () => new THREE.Vector4()),
    c = Array.from({ length: MOST }, () => new THREE.Vector4()),
    mat = new THREE.ShaderMaterial({
      uniforms: {
        uA: { value: a },
        uC: { value: c },
        uN: { value: 0 },
        uAt: { value: new THREE.Vector3() },
        uEast: { value: new THREE.Vector3() },
        uNorth: { value: new THREE.Vector3() },
        uOn: { value: 0 },
        uWide: { value: 1 },
      },
      vertexShader: `uniform vec3 uAt, uEast, uNorth; uniform float uWide; varying vec2 vP;
        void main(){ vP = position.xy * uWide; gl_Position = projectionMatrix * viewMatrix * vec4(uAt + uEast * vP.x + uNorth * vP.y, 1.); }`,
      fragmentShader: `${COMMON}${NOISE} uniform vec4 uA[${MOST}], uC[${MOST}]; uniform int uN; uniform float uOn; varying vec2 vP;
        void main(){
          vec3 sum = vec3(0.); float pa = atan(vP.x, vP.y);
          for (int i = 0; i < uN; i++) {
            vec4 k = uA[i]; float off = mod(pa - k.y + 9.42477796, 6.28318531) - 3.14159265, on = clamp(off, -k.z, k.z), at = k.y + on;
            vec2 q = k.x * vec2(sin(at), cos(at)), v = vP - q; float d2 = dot(v, v) / (k.w * k.w); if (d2 > 60.) continue;
            // arcs are thinner towards their ends and lumpy, since they are whole galaxies drawn out
            float end = k.z > 0. && k.z < 3. ? on / k.z : 0., lump = k.z > 0. ? .8 + .5 * snoise(vec3(q / k.w * .28, float(i) * 3.7)) + .35 * snoise(vec3(v / k.w * 1.3 + q * 3., float(i))) : 1.;
            sum += uC[i].rgb * uC[i].a * max(lump, .15) * (1. - .75 * end * end) * (exp(-d2 / (1. - .5 * end * end)) + .05 * exp(-d2 * .16) + (k.z == 0. ? .05 / (.3 + d2) : 0.)) * smoothstep(60., 6., d2);
          }
          gl_FragColor = vec4(sum * uOn, 1.);
        }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat),
    list = [];
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 7;
  let shown = null;

  /** Everything about one lens that does not change, or null as long as nobody knows where it is. */
  function ready(id, f) {
    const item = U.items.find(id),
      pl = item?.at(f.d);
    if (!pl) return null;
    const l = LENSES[id],
      at = pl.a.at.map(v => v / 1e6),
      to = at.map(v => v / length(at)),
      pole = fromRaDec(0, 90, 1),
      along = pole.reduce((s, v, k) => s + v * to[k], 0),
      up = pole.map((v, k) => v - along * to[k]),
      north = up.map(v => v / length(up)),
      // seen from the Earth east is on the left when north is above
      east = [north[1] * to[2] - north[2] * to[1], north[2] * to[0] - north[0] * to[2], north[0] * to[1] - north[1] * to[0]],
      rnd = dice('arcs ' + id),
      parts = [...l.parts];
    for (let i = 0; i < (l.some?.[0] || 0); i++) {
      const [, least, most] = l.some;
      parts.push([
        least + (most - least) * Math.sqrt(rnd()),
        rnd() * 360,
        2 + 9 * rnd() ** 2,
        (0.3 + 0.35 * rnd()) * (most / 40),
        rnd() < 0.68 ? BLUE : rnd() < 0.6 ? RED : QUASAR,
        0.6 + 0.7 * rnd(),
      ]);
    }
    return {
      item,
      at,
      to,
      north,
      east,
      parts,
      unit: scale(l),
      wide: Math.max(...parts.map(p => p[0] + p[3] * 5)),
      mid: l.mid || [0, 0],
    };
  }
  return {
    mesh,
    show(cam, f, open) {
      if (list.length < Object.keys(LENSES).length && f.now - (list.asked || -1e9) > 2000) {
        list.asked = f.now;
        for (const id in LENSES) {
          if (list.some(l => l.id === id)) continue;
          const l = ready(id, f);
          if (l) list.push(Object.assign(l, { id }));
        }
      }
      let best = null;
      for (const l of list) {
        const rough = Math.hypot(l.at[0] - cam[0], l.at[1] - cam[1], l.at[2] - cam[2]),
          size = (l.wide * l.unit) / rough;
        if (size * f.px > 4 && (!best || size > best.size)) best = { l, size };
      }
      mesh.visible = false;
      if (!best) return;
      const { l } = best,
        rel = U.rel(l.item.at(f.d)).map(v => v / MPC),
        d = length(rel),
        in_ = (rel[0] * l.to[0] + rel[1] * l.to[1] + rel[2] * l.to[2]) / d,
        size = l.wide * l.unit,
        on =
          THREE.MathUtils.smoothstep(in_, Math.cos(17 * RAD), Math.cos(6 * RAD)) *
          THREE.MathUtils.smoothstep(best.size * f.px, 4, 14) *
          THREE.MathUtils.smoothstep(d / size, 0.5, 1.2);
      if (on < 0.005) return;
      const u = mat.uniforms;
      if (shown !== l) {
        shown = l;
        l.parts.slice(0, MOST).forEach(([r, pa, half, w, rgb, light], i) => {
          a[i].set(r, pa * RAD, half * RAD, w);
          c[i].set(...rgb, light);
        });
        u.uN.value = Math.min(MOST, l.parts.length);
      }
      mesh.visible = true;
      u.uOn.value = on * Math.max(0.3, open);
      u.uAt.value.set(...rel.map((v, k) => v + (l.east[k] * l.mid[0] + l.north[k] * l.mid[1]) * l.unit));
      u.uEast.value.set(...l.east.map(v => v * l.unit));
      u.uNorth.value.set(...l.north.map(v => v * l.unit));
      u.uWide.value = l.wide;
    },
  };
}
