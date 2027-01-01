// How a galaxy looks. From far it is a point, then a soft shape with its true tilt, size and colour (the "speck" here).
// The same few numbers describe it at every distance, so that nothing changes when one stage takes over from the next.
import { COMMON, LAMP, SPOT, dice } from '../glsl.js';
import { fromEq } from '../space.js';
import { picture } from './cloud.js';
import { REACH, mapMaker } from './galaxymap.js';

const RAD = Math.PI / 180;

/* ---- the numbers of a galaxy in a file: one byte each ---- */
export const code = {
  mag: m => Math.max(0, Math.min(255, Math.round((-5 - m) / 0.085))),
  colour: c => Math.max(0, Math.min(255, Math.round((c / 1.2) * 255))),
  size: r => Math.max(0, Math.min(255, Math.round(Math.log2(Math.max(0.02, r) / 0.02) * 18))),
};
export const decode = { mag: b => -5 - b * 0.085, colour: b => (b / 255) * 1.2, size: b => 0.02 * 2 ** (b / 18) };
/** What a galaxy is, in one byte: kind * 32 + flatness (0 to 31). */
export const KIND = { ball: 0, lens: 1, spiral: 2, barred: 3, loose: 4, quasar: 5, faint: 6 };
/** t: type from -5 to 10. mv: brightness. Small balls (dwarfs) have no bright middle. */
export const kindOf = (t, bar, mv = -20) =>
  t == null ? 2 : t <= -3 ? (mv > -14.5 ? 6 : 0) : t <= 0 ? 1 : t >= 9 ? 4 : bar ? 3 : 2;
/** Light of a patch of a galaxy against that of a usual one, tamed, from its brightness and radius (thousands of parsecs). The same sum as in SPECK. */
export const patch = (mv, r) => Math.min(2, Math.max(0.004, (10 ** (-0.4 * (mv + 21)) * (15 / r) ** 2) ** 0.5));

/**
 * How a galaxy lies in space, from what is seen of it: ra, dec (degrees), inc (tilt: 0 from above, 90 from the side), pa (direction of
 * its long side from north to east), side: 1 when the half of the short side towards pa + 90 is nearer to us, otherwise -1.
 * Gives its axes on ours: x along the long side, z out of the disc.
 */
export function axes(ra, dec, inc, pa, side = 1) {
  const a = ra * RAD,
    b = dec * RAD,
    p = pa * RAD,
    i = inc * RAD,
    d = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)],
    n = [-Math.sin(b) * Math.cos(a), -Math.sin(b) * Math.sin(a), Math.cos(b)],
    e = [-Math.sin(a), Math.cos(a), 0],
    x = n.map((v, k) => v * Math.cos(p) + e[k] * Math.sin(p)),
    m = n.map((v, k) => -v * Math.sin(p) + e[k] * Math.cos(p)),
    // the near half of the disc is nearer to us than the middle, so the axis leans away from it
    z = d.map((v, k) => -v * Math.cos(i) + side * m[k] * Math.sin(i)),
    y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return [x, y, z].map(fromEq);
}
/** A direction in two bytes and back (octahedron). */
export function pack(n) {
  const s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]);
  let x = n[0] / s,
    y = n[1] / s;
  if (n[2] < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  return [Math.round(x * 127) + 128, Math.round(y * 127) + 128];
}
export function unpack(a, b) {
  let x = (a - 128) / 127,
    y = (b - 128) / 127;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

/**
 * For the shader: what is chosen stands out from the rest, 1 to 0. p: a place, spot: middle and radius of a wall or void, both from the
 * camera; kind: 1 for a void. Of a void only a slice across it is shown, or what lies in front of it and behind it would hide that it is empty.
 */
export const CHOSEN = /* glsl */ `
float chosen(vec3 p, vec4 spot, float kind){ vec3 v = p - spot.xyz; float far = length(spot.xyz), deep = dot(v, spot.xyz) / max(far * spot.w, 1e-6);
  return (1. - smoothstep(mix(1., 1.3, kind), mix(1.3, 2.1, kind), length(v) / spot.w)) * mix(1., exp(-deep * deep * 9.), kind * smoothstep(1.2, 2.4, far / spot.w)); }`;
/** Colour of a galaxy's light from its measured colour (green minus red): blue where stars are young, golden where they are old. */
export const TINT = /* glsl */ `
vec3 tint(float c){
  vec3 a = vec3(.46, .64, 1.), b = vec3(.96, .90, .86), d = vec3(1., .72, .42);
  return c < .55 ? mix(a, b, smoothstep(.12, .55, c)) : mix(b, d, smoothstep(.55, .95, c));
}`;

/**
 * Galaxies as points and small soft shapes: one draw for thousands. Attributes: p (place in the box of its piece, four 16-bit numbers),
 * a (brightness, colour, size, kind), b (axis in two bytes, chance, 0). uHalf: half the width of the box in megaparsecs.
 */
export function specks(U, extra) {
  const { THREE } = U;
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U.u,
      uHalf: { value: 1 },
      uMore: { value: 1 }, // light for those that are left out in the distance
      uHide: { value: Array.from({ length: 8 }, () => new THREE.Vector2(-1, 0)) },
      ...extra,
    },
    vertexShader: `${COMMON}${LAMP}${TINT}${CHOSEN}
      uniform float uHalf, uMore, uOpen, uReach; uniform vec2 uHide[8]; uniform vec4 uSpot; uniform vec2 uOnly;
      attribute vec4 p, a, b; varying vec3 vC; varying vec4 vN; varying vec3 vK;
      vec3 axis(vec2 e){ e = (e - 128.) / 127.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.); return normalize(n); }
      void main(){
        vec4 at = modelViewMatrix * vec4(p.xyz * (uHalf / 32767.), 1.);
        float d = length(at.xyz), r = 2e-5 * exp2(a.z / 18.), D = r / d * uPx, M = -5. - a.x * .085;
        // how much light a patch of it sends out, see patch() above
        float sb = clamp(sqrt(pow(10., -.4 * (M + 21.)) * pow(1.5e-2 / r, 2.)), .004, 2.);
        // smaller than a pixel it loses light with distance, more slowly than in truth, so that the far ones still show as a fine dust
        float gain = pow(uReach / 150., .75), x = D / (1.1 * uDpr), y = x * gain, k = sb * mix(1.6 * y / (1. + y), 1., smoothstep(.5, 1.6, x)) / (1. + pow(d / uReach, 1.7) * step(x, 1.));
        k *= uOpen * uMore;
        // a wall or a void is chosen: what does not belong to it steps back
        if (uOnly.x > 0.) { k *= mix(1., mix(.05, 1.25 + .6 * uOnly.y, chosen(at.xyz, vec4((viewMatrix * vec4(uSpot.xyz, 1.)).xyz, uSpot.w), uOnly.y)), uOnly.x); }
        for (int i = 0; i < 8; i++) if (uHide[i].x == float(gl_VertexID)) k *= uHide[i].y;
        k *= steady(d * 1e6);
        if (k < 2e-4) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
        float kind = floor(a.w / 32.), flat_ = (a.w - kind * 32.) / 31.;
        vec3 n = mat3(viewMatrix) * axis(b.xy), v = -at.xyz / d;
        // seen from off the middle of the picture: turn the axis into the plane of the sky there
        float c = dot(n, v); vec3 s = n - c * v; vec2 m = s.xy; float l = length(m);
        vN = vec4(l > 1e-4 ? m / l : vec2(0., 1.), sqrt(c * c + flat_ * flat_ * (1. - c * c)), smoothstep(.7, 2.6, x));
        vK = vec3(kind, flat_, b.z / 255.);
        vC = tint(a.y / 255. * 1.2) * k;
        // the brighter, the wider its glow: so one sees at once what is close and what is far
        gl_PointSize = min(max(uDpr * (1.6 + min(1.05 * log2(1. + 4. * sb * y * y), 5.)), 2.7 * D), 400.);
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `${SPOT} varying vec3 vC; varying vec4 vN; varying vec3 vK;
      void main(){
        float point = spot(gl_PointCoord) * 1.2, shape = 0.;
        if (vN.w > 0.) {
          vec2 q = (gl_PointCoord - .5) * vec2(2.7, -2.7);
          float u = dot(q, vN.xy) / vN.z, w = dot(q, vec2(-vN.y, vN.x)), r = sqrt(u * u + w * w), c = length(q);
          float edge = 1. - smoothstep(.95, 1.32, c);
          shape = vK.x > 5.5 ? .55 * exp(-r * r * 3.2) : vK.x < .5 ? .95 / (1. + r * r * 60.) + .3 * exp(-r * 4.) :
            .42 * exp(-r * 3.4) + (vK.x < 1.5 ? .7 : vK.x > 3.5 ? .05 : .45) / (1. + dot(q, q) * mix(160., 90., vN.z));
          shape *= edge;
        }
        gl_FragColor = vec4(vC * mix(point, shape, vN.w), 1.);
      }`,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
}

/* ---- seen close ---- */
const SPIRAL = [
  // for the types Sa to Sm: share of the ball in the middle, its size, opening of the arms in degrees, how torn, dust, young stars, gas
  [0.55, 0.13, 9, 0.12, 0.7, 0.5, 0.25],
  [0.48, 0.115, 12, 0.15, 0.9, 0.7, 0.4],
  [0.38, 0.1, 15, 0.2, 1, 0.9, 0.6],
  [0.27, 0.085, 18, 0.28, 1, 1.05, 0.8],
  [0.17, 0.07, 22, 0.38, 0.9, 1.2, 1],
  [0.1, 0.06, 26, 0.5, 0.75, 1.3, 1],
  [0.06, 0.055, 30, 0.62, 0.55, 1.35, 1],
  [0.03, 0.05, 34, 0.75, 0.4, 1.4, 1],
  [0.02, 0.05, 38, 0.85, 0.3, 1.4, 1],
];
/**
 * The numbers that make the picture of a galaxy, from its name, type (-5 to 10), bar (0 to 2) and colour. more: what is known better.
 * Lengths are counted in the radius of the galaxy.
 */
export function lookOf(id, t, bar, c, light = 1, more = {}) {
  const rnd = dice('look ' + id),
    seed = rnd() * 90,
    s = {
      arm: [2, 0.3, rnd() * Math.PI * 2, rnd() < 0.5 ? 1 : -1],
      bar: [0, 0, 0.3, 1],
      ring: [0.5, 0.06, 0, 0],
      mix: [0, 0, 0, seed],
      tail: [0, 1, 0.5, 0],
      wild: 0, // 1 for irregular galaxies, which have no arms and a torn outline
      disc: 0.55, // light of the disc in its middle
      ball: 0.4, // light of the ball
      core: 0.1, // its size
      flat: 0.7,
      thick: 0.028,
      colour: c,
      light, // of everything
    };
  if (t == null) t = c > 0.7 ? -2 : 4;
  if (t <= -3) Object.assign(s, { disc: 0, ball: light < 0.2 ? 0.6 : 1, core: light < 0.2 ? 0.34 : 0.085 });
  else if (t <= 0) {
    Object.assign(s, { disc: 0.42, ball: 0.62, core: 0.115, flat: 0.75, thick: 0.04 });
    s.mix = [0.12 + rnd() * 0.35 * (t === 0 ? 2 : 1), 0.06, 0.02, seed];
    s.bar = [bar ? 0.25 : 0, bar ? 0.6 : 0, 0.5, 0.4];
    if (rnd() < 0.4) s.ring = [0.45 + rnd() * 0.25, 0.09, 0.22, 0];
  } else {
    const k = SPIRAL[Math.min(8, Math.max(0, Math.round(t) - 1))],
      grand = rnd() < (bar ? 0.7 : 0.5) - (t > 5 ? 0.25 : 0),
      loose = t >= 9;
    s.ball = k[0] * (0.85 + rnd() * 0.3);
    s.core = k[1] * (0.85 + rnd() * 0.3);
    s.arm[0] = loose ? 1 + Math.floor(rnd() * 2) : grand ? 2 : 3 + Math.floor(rnd() * 3);
    s.arm[1] = Math.tan((k[2] * (0.85 + rnd() * 0.35) * Math.PI) / 180);
    s.bar = [
      bar ? (0.17 + 0.09 * bar) * (0.85 + rnd() * 0.5) : 0,
      bar ? 0.4 + 0.3 * bar : 0,
      Math.min(0.95, k[3] * (grand ? 0.6 : 1.5)),
      loose ? 2.4 : 0.8 + rnd() * 0.5,
    ];
    s.mix = [k[4], k[5], k[6], seed];
    if (loose) {
      Object.assign(s, { disc: 0.5, thick: 0.07, wild: 1, ball: 0 });
      s.bar = [0.26 + rnd() * 0.2, 0.55 + rnd() * 0.4, 0.95, 1.8];
    }
    if (!loose && rnd() < 0.16) s.ring = [Math.max(s.bar[0], 0.3 + rnd() * 0.2), 0.05, 0.5, 0];
  }
  for (const [k, v] of Object.entries(more)) s[k] = Array.isArray(v) && s[k] ? s[k].map((x, i) => v[i] ?? x) : v;
  return s;
}

const VOLUME = /* glsl */ `
  uniform vec3 uEye;          // the camera, in radii of the galaxy on its own axes
  uniform mat3 uAxes;         // from our axes to its own
  uniform sampler2D uMap; uniform float uTexel;
  uniform vec4 uBody;         // light of the disc, light of the ball, size of the ball, its flatness
  uniform vec4 uForm;         // thickness, light of everything, dust, how much shows
  uniform vec3 uOld, uCore, uYoung;
  varying vec3 vDir;
  // light between two points of the ray that is spread like 1 / cosh(z / h)^2 across the disc, counted per length of the ray
  float slab(float z0, float z1, float len, float h){ float d = z1 - z0; return abs(d) < h * .02 ? len / pow(cosh(clamp((z0 + z1) * .5 / h, -20., 20.)), 2.) : len * h * (tanh(clamp(z1 / h, -20., 20.)) - tanh(clamp(z0 / h, -20., 20.))) / d; }
`;
const MARCH = /* glsl */ `
  void main(){
    vec3 v = normalize(uAxes * vDir), o = uEye;
    // the ray stays inside a flat ball around the galaxy
    vec3 k = vec3(1.) / vec3(${REACH.toFixed(2)}, ${REACH.toFixed(2)}, TALL), a = o * k, b = v * k;
    float A = dot(b, b), B = dot(a, b), C = dot(a, a) - 1., D = B * B - A * C;
    if (D <= 0.) discard;
    D = sqrt(D); float t0 = max(0., (-B - D) / A), t1 = (-B + D) / A;
    if (t1 <= t0) discard;
    // the ball in the middle: its light along a piece of the ray can be written down (Hubble's old formula, once narrow and once wide)
    vec3 q = vec3(1., 1., 1. / uBody.w), bo = o * q, bv = v * q; float bA = dot(bv, bv), bB = dot(bo, bv) / bA, bC = dot(bo, bo);
    float s2 = uBody.z * uBody.z, h2 = max(bC / bA - bB * bB, 0.), K = h2 + s2 / bA, K2 = h2 + s2 * 14. / bA, norm = pow(bA, -1.5) * s2 * .5;
    #define BALL(t) norm * ((t + bB) / (K * sqrt(K + (t + bB) * (t + bB))) + 1.6 * (t + bB) / (K2 * sqrt(K2 + (t + bB) * (t + bB))))
    vec3 light = vec3(0.), left = vec3(1.), core = uCore * uBody.y;
    float ta = t0, fa = BALL(ta);
    #ifdef DISC
    // the disc: only where the ray is inside it, in steps that are short against its thickness
    float hs = uForm.x, hy = uForm.x * .42, top = hs * 4.5, d0 = t0, d1 = t1;
    if (abs(v.z) > 1e-5) { float x = (-top - o.z) / v.z, y = (top - o.z) / v.z; d0 = max(d0, min(x, y)); d1 = min(d1, max(x, y)); }
    else if (abs(o.z) > top) d1 = d0 - 1.;
    if (d1 > d0) {
      float f0 = BALL(d0); light += core * (f0 - fa); fa = f0; ta = d0;
      // steps lie closest together where the dust is: at the crossing of the disc, or seen from the side at the point next to the middle
      float side_ = smoothstep(.04, .22, abs(v.z)), tm = clamp(mix(-dot(o, v), -o.z / (abs(v.z) < 1e-4 ? 1e-4 : v.z), side_), d0, d1), power = mix(1.35, 1.8, side_);
      float g0 = pow((tm - d0) / (d1 - d0), 1. / power), g1 = pow((d1 - tm) / (d1 - d0), 1. / power);
      int n = int(clamp(9. + (d1 - d0) / (hs * 1.5), 12., float(STEPS)));
      float jitter = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) * .9;
      float za = o.z + v.z * ta, lod0 = log2(uPixel / uTexel) - .35;
      for (int i = 0; i < n; i++) {
        float e = mix(-g0, g1, (float(i) + 1. + jitter) / float(n)), tb = i == n - 1 ? d1 : clamp(tm + sign(e) * pow(abs(e), power) * (d1 - d0), ta, d1),
          len = tb - ta, zb = o.z + v.z * tb, fb = BALL(tb), ts = (ta + tb) * .5;
        vec3 glow = core * (fb - fa), dark = vec3(0.);
        vec2 p = o.xy + v.xy * ts; float r = length(p);
        if (r < ${REACH.toFixed(2)}) {
          vec4 m = textureLod(uMap, p * ${(0.5 / REACH).toFixed(5)} + .5, max(0., lod0 + log2(max(ts, 1e-4)))); m *= m * vec4(6., 6., 4., 4.);
          float rim = 1. - smoothstep(.9, ${REACH.toFixed(2)}, r), so = slab(za, zb, len, hs) / hs, sy = slab(za, zb, len, hy) / hy;
          glow += rim * uBody.x * (uOld * m.r * exp(-r * 3.6) * so * .5 + (uYoung * m.g * exp(-r * 1.9) + vec3(1.2, .30, .36) * (.62 * m.a * (1. - smoothstep(.8, 1.05, r))) * exp(-r * 1.1)) * sy * mix(.24, .46, smoothstep(.12, .5, r)));
          dark = vec3(.62, 1., 1.48) * (m.b * rim * exp(-r * 1.4) * sy * 1.5);
        }
        vec3 gone = exp(-dark);
        light += left * glow * mix(vec3(1.), (1. - gone) / max(dark, vec3(1e-4)), step(vec3(1e-3), dark));
        left *= gone; ta = tb; za = zb; fa = fb;
        if (left.g < .004) break;
      }
      ta = d1; fa = BALL(d1);
    }
    #endif
    light += left * core * (BALL(t1) - fa);
    // towards its edge everything ends softly
    vec3 c = a + b * max(0., -B / A); float end = pow(1. - smoothstep(.1, 1., dot(c, c)), 1.5), on = uForm.w;
    // the eye of the camera pales colours: they get some of their strength back here
    light = max(vec3(0.), mix(vec3(dot(light, vec3(.3, .55, .15))), light, 1.4));
    gl_FragColor = vec4(light * uForm.y * on * end, mix(1., dot(left, vec3(.3, .5, .2)), on * end));
  }`;

/** Single bright stars and star clusters of a galaxy: the same grains for all, set where its map is bright. Up close layers of real density take over. */
const GRAINS = /* glsl */ `
  attribute vec4 u; // four numbers by chance
  uniform sampler2D uMap; uniform vec3 uEye; uniform mat3 uAxes; uniform vec4 uBody, uForm; uniform vec3 uOld, uYoung; uniform float uR, uGlow;
  varying vec3 vC;
  void main(){
    float h = fract(u.w * 913.7), g = fract(u.z * 577.3), r, big = pow(max(u.w, 1e-4), -.75); vec3 p; vec3 c; float k = 1.;
    gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vC = vec3(0.);
    #ifdef DISC
    if (h < .82) {
      r = -.27 * log(max(u.x * g, 1e-5)); float t = u.y * 6.2831853, z = uForm.x * .5 * atanh(clamp(u.z * 2. - 1., -.995, .995));
      if (r > 1.28) return;
      p = vec3(r * cos(t), r * sin(t), z);
      vec4 m = textureLod(uMap, p.xy * ${(0.5 / REACH).toFixed(5)} + .5, 0.); m *= m * vec4(6., 6., 4., 4.);
      float on = m.g * (.35 + .65 * smoothstep(0., .5, r)); if (fract(u.x * 7919.) * 2.6 > on) return;
      c = mix(uYoung, vec3(.8, .88, 1.), g * .8); if (g > .93) c = vec3(1., .5, .28); if (m.a > .5 && r < .95 && u.y * 97. - floor(u.y * 97.) < .22) c = vec3(1., .46, .5);
      // dust between it and the camera
      vec3 to = normalize(uEye - p); float front = .5 * (1. - sign(to.z) * tanh(z / (uForm.x * .42)));
      k = exp(-m.b * exp(-r * 1.4) * 3. * front / max(abs(to.z), .12)) * (.6 + min(m.g, 2.)) * (1. - smoothstep(.95, 1.28, r));
    } else
    #endif
    {
      // old stars and globular clusters all around
      r = uBody.z * 1.5 * sqrt(pow(max(1. - u.x * .985, 1e-4), -1.) - 1.); if (r > 1.15) return;
      float z = u.y * 2. - 1., t = u.z * 6.2831853; p = vec3(sqrt(1. - z * z) * vec2(cos(t), sin(t)), z * uBody.w) * r; c = uOld; k = .55 * min(1., uBody.y * 2.) * (1. - smoothstep(.7, 1.15, r)); big = min(big, 6.);
    }
    vec3 d = p - uEye; float l = length(d); vec4 at = projectionMatrix * vec4(mat3(viewMatrix) * ((d * uAxes) * uR), 1.);
    float f = k * big * uGlow / (l * l) * smoothstep(.01, .06, l) * steady(l * uR * 1e6);
    if (f < .004) return;
    vC = c * min(f, 1.6); gl_PointSize = uDpr * (1.5 + .5 * clamp(log2(1. + f), 0., 3.)); gl_Position = at;
  }`;

/**
 * Galaxies seen close: at most a few at a time. show(list): [{ id, look, axes, eye (camera in radii on its axes), pos (Mpc from the camera),
 * r (Mpc), px (radius in pixels), on (0 to 1) }], nearest last. They are drawn into a picture of their own, coarser when they fill the screen.
 */
export function closeups(U, places = 6) {
  const { THREE } = U,
    map = mapMaker(U),
    steps = U.q.name === 'high' ? 44 : U.q.name === 'medium' ? 30 : 20,
    ball = new THREE.IcosahedronGeometry(1.03, 3),
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(55, 1, 1e-9, 1e6),
    size = U.q.name === 'high' ? 1024 : 512,
    keep = new Map(), // id -> { tex, mesh, last }
    photos = new Map(), // of galaxies whose disc is known from photographs
    // the same colours as TINT
    rgb = c => {
      const mix = (a, b, x) => a.map((v, i) => v + (b[i] - v) * x),
        s = (a, b, x) => ((x = Math.min(1, Math.max(0, (x - a) / (b - a)))), x * x * (3 - 2 * x)),
        [a, b, d] = [
          [0.46, 0.64, 1],
          [0.96, 0.9, 0.86],
          [1, 0.72, 0.42],
        ];
      return new THREE.Vector3(...(c < 0.55 ? mix(a, b, s(0.12, 0.55, c)) : mix(b, d, s(0.55, 0.95, c))));
    },
    many = U.q.name === 'high' ? 160000 : U.q.name === 'medium' ? 70000 : 26000,
    grains = new THREE.BufferGeometry(),
    dots = new THREE.Group(),
    make = s => {
      const disc = s.look.disc > 0,
        tex = disc ? map(s.look, size, photos.get(s.id)?.sheet) : null,
        tall = disc ? 0.6 : REACH,
        m = new THREE.ShaderMaterial({
          defines: { STEPS: disc ? steps : 10, TALL: tall.toFixed(2), ...(disc ? { DISC: 1 } : {}) },
          uniforms: {
            uPixel: { value: 0.001 },
            uEye: { value: new THREE.Vector3() },
            uAxes: { value: new THREE.Matrix3() },
            uMap: { value: tex?.texture || null },
            uTexel: { value: (2 * REACH) / size },
            uBody: { value: new THREE.Vector4(s.look.disc, s.look.ball, s.look.core, s.look.flat) },
            uForm: { value: new THREE.Vector4(s.look.thick, s.look.light, 1, 0) },
            uOld: { value: rgb(s.look.colour + 0.08) },
            uCore: { value: rgb(s.look.colour + 0.2) },
            uYoung: { value: new THREE.Vector3(0.36, 0.58, 1.1) },
          },
          vertexShader:
            'varying vec3 vDir; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vDir = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `uniform float uPixel; ${VOLUME} ${MARCH}`,
          side: THREE.BackSide,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.SrcAlphaFactor,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.SrcAlphaFactor,
        }),
        mesh = new THREE.Mesh(ball, m);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      const u = m.uniforms,
        dot = new THREE.Points(
          grains,
          new THREE.ShaderMaterial({
            defines: disc ? { DISC: 1 } : {},
            uniforms: {
              ...U.u,
              uMap: u.uMap,
              uEye: u.uEye,
              uAxes: u.uAxes,
              uBody: u.uBody,
              uForm: u.uForm,
              uOld: u.uOld,
              uYoung: u.uYoung,
              uR: { value: 1 },
              uGlow: { value: 0 },
            },
            vertexShader: `${COMMON}${LAMP}${GRAINS}`,
            fragmentShader: `${SPOT} varying vec3 vC; void main(){ gl_FragColor = vec4(vC * spot(gl_PointCoord), 1.); }`,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthTest: false,
            depthWrite: false,
          }),
        );
      dot.frustumCulled = false;
      dot.renderOrder = 6;
      dots.add(dot);
      return { tex, mesh, dot, tall, last: 0 };
    },
    quad = U.post.flat(
      'uniform sampler2D a; uniform vec2 part; varying vec2 vUv; void main(){ gl_FragColor = texture2D(a, vUv * part); }',
      { a: { value: null }, part: { value: new THREE.Vector2(1, 1) } },
    ),
    g = new THREE.BufferGeometry(),
    sheet = new THREE.Mesh(g, quad);
  Object.assign(quad, {
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.SrcAlphaFactor,
  });
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  U.load('galaxies/look/index.json?v=2', 'json').then(
    l => Object.entries(l).forEach(([id, by]) => photos.set(id, { by })),
    () => {},
  );
  const rnd = dice('grains'),
    list4 = new Uint16Array(many * 4).map(() => rnd() * 65535);
  grains.setAttribute('position', new THREE.BufferAttribute(list4, 4, true));
  grains.setAttribute('u', grains.attributes.position);
  sheet.frustumCulled = false;
  sheet.renderOrder = 5;
  sheet.visible = false;
  let made = 0,
    target = null,
    side = null;
  /** For hole.js: the whole galaxies as this camera sees them, small, in the place of the picture on the screen. */
  sheet.userData.side = eye => {
    side ||= new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, depthBuffer: false });
    const { a, part } = quad.uniforms,
      old = [a.value, part.value.clone()];
    cam.quaternion.copy(eye.quaternion);
    cam.projectionMatrix.copy(eye.projectionMatrix);
    cam.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
    for (const k of keep.values()) k.mesh.material.uniforms.uPixel.value = 2 / side.width;
    U.renderer.setRenderTarget(side);
    U.renderer.setClearColor(0x000000, 1);
    U.renderer.clear(true, false, false);
    U.renderer.render(scene, cam);
    a.value = side.texture;
    part.value.set(1, 1);
    return () => {
      a.value = old[0];
      part.value.copy(old[1]);
    };
  };
  return {
    mesh: sheet,
    dots,
    /** Who took the photograph from which the arms of a galaxy come, if there is one. */
    photo: id => photos.get(id)?.by,
    /** Whether the map of a galaxy is ready. Makes at most one in a picture. */
    ready(s) {
      if (keep.has(s.id)) return true;
      // a famous one waits for its photograph, but not for ever
      const p = photos.get(s.id);
      if (p && !p.sheet && !p.gone) {
        p.since ||= performance.now();
        p.coming ??= picture(U, `galaxies/look/${s.id}.webp`).then(
          t => {
            t.userData.n = t.image.width / 2; // the bitmap itself is gone once the graphics chip has it
            p.sheet = t;
            U.wake();
          },
          () => (p.gone = true),
        );
        if (performance.now() - p.since < 8000) return false;
      }
      if (made) return false;
      made = 1;
      keep.set(s.id, make(s));
      if (p?.sheet) {
        // its map is made; should it be needed once more, the photograph comes again
        p.sheet.dispose();
        p.sheet = p.coming = p.since = null;
      }
      return true;
    },
    show(list, f) {
      made = 0;
      for (const k of keep.values()) k.mesh.visible = k.dot.visible = false;
      let area = 0;
      list.forEach((s, i) => {
        const k = keep.get(s.id);
        if (!k) return;
        k.last = f.now;
        const m = k.mesh,
          u = m.material.uniforms,
          [x, y, z] = s.axes,
          T = REACH * s.r,
          H = k.tall * s.r;
        m.visible = true;
        m.renderOrder = i;
        // prettier-ignore
        m.matrix.set(
          x[0] * T, y[0] * T, z[0] * H, s.pos[0],
          x[1] * T, y[1] * T, z[1] * H, s.pos[1],
          x[2] * T, y[2] * T, z[2] * H, s.pos[2], 0, 0, 0, 1);
        m.matrixWorldNeedsUpdate = true;
        u.uEye.value.set(s.eye[0], s.eye[1], s.eye[2]);
        u.uAxes.value.set(x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]);
        u.uForm.value.w = s.on;
        u.uForm.value.y = s.look.light * s.open;
        // grains show from some hundred pixels on; the larger the galaxy on the screen, the more of them and the brighter each
        const css = s.px / U.u.uDpr.value,
          show = THREE.MathUtils.smoothstep(css, 60, 260);
        if (show > 0) {
          k.dot.visible = true;
          k.dot.material.uniforms.uR.value = s.r;
          k.dot.material.uniforms.uGlow.value = 0.16 * show * s.on * s.open * Math.max(0.12, Math.min(1.2, s.look.light));
          grains.setDrawRange(0, Math.round(many * Math.min(1, 0.15 + css / 500)));
        }
        area += Math.min(f.w * f.h, 4 * (REACH * s.px) ** 2);
      });
      sheet.visible = area > 0;
      // what has not been seen for long makes room
      const short = U.memory.tight;
      if (short || keep.size > places + 4)
        for (const [id, k] of keep)
          if (f.now - k.last > U.keep(20000) && (short || keep.size > places + 2)) {
            k.tex?.dispose();
            k.mesh.material.dispose();
            k.dot.material.dispose();
            scene.remove(k.mesh);
            dots.remove(k.dot);
            keep.delete(id);
          }
      if (!area) return;
      // the more of the screen they fill, the coarser: soft light does not show it, and the stars on top stay sharp
      const most = U.q.name === 'high' ? 9e5 : U.q.name === 'medium' ? 4e5 : 2e5,
        sharp = Math.max(0.34, Math.min(1, Math.sqrt(most / area))),
        w = Math.max(2, Math.round(f.w * sharp)),
        h = Math.max(2, Math.round(f.h * sharp));
      if (!target || target.width !== f.w || target.height !== f.h) {
        target?.dispose();
        target = new THREE.WebGLRenderTarget(f.w, f.h, { type: THREE.HalfFloatType, depthBuffer: false });
        quad.uniforms.a.value = target.texture;
      }
      cam.fov = U.cam.fov;
      cam.aspect = f.w / f.h;
      cam.quaternion.copy(U.cam.q);
      cam.updateProjectionMatrix();
      for (const s of list) if (keep.has(s.id)) keep.get(s.id).mesh.material.uniforms.uPixel.value = 1 / (f.px * sharp);
      quad.uniforms.part.value.set(w / f.w, h / f.h);
      const R = U.renderer,
        was = R.getRenderTarget();
      target.viewport.set(0, 0, w, h);
      target.scissor.set(0, 0, w, h);
      target.scissorTest = true;
      R.setRenderTarget(target);
      R.setClearColor(0x000000, 1);
      R.clear(true, false, false);
      R.render(scene, cam);
      R.setRenderTarget(was);
    },
    map: id => keep.get(id)?.tex?.texture || null,
  };
}
