// How a galaxy looks. From far it is a point, then a soft shape with its true tilt, size and colour (the "speck" here).
// The same few numbers describe it at every distance, so that nothing changes when one stage takes over from the next.
import { COMMON, SPOT } from '../glsl.js';
import { fromEq } from '../space.js';

const RAD = Math.PI / 180;

/* ---- the numbers of a galaxy in a file: one byte each ---- */
export const code = {
  mag: m => Math.max(0, Math.min(255, Math.round((-5 - m) / 0.085))),
  colour: c => Math.max(0, Math.min(255, Math.round((c / 1.2) * 255))),
  size: r => Math.max(0, Math.min(255, Math.round(Math.log2(Math.max(0.02, r) / 0.02) * 18))),
};
export const decode = { mag: b => -5 - b * 0.085, colour: b => (b / 255) * 1.2, size: b => 0.02 * 2 ** (b / 18) };
/** What a galaxy is, in one byte: kind * 32 + flatness (0 to 31). */
export const KIND = { ball: 0, lens: 1, spiral: 2, barred: 3, loose: 4 };
export const kindOf = (t, bar) => (t == null ? 2 : t <= -3 ? 0 : t <= 0 ? 1 : t >= 9 ? 4 : bar ? 3 : 2);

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
      uHide: { value: Array.from({ length: 8 }, () => new THREE.Vector2(-1, 0)) },
      ...extra,
    },
    vertexShader: `${COMMON}${TINT}
      uniform float uHalf, uStep, uOpen, uReach; uniform vec2 uHide[8];
      attribute vec4 p, a, b; varying vec3 vC; varying vec4 vN; varying vec3 vK;
      vec3 axis(vec2 e){ e = (e - 128.) / 127.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.); return normalize(n); }
      void main(){
        vec4 at = modelViewMatrix * vec4(p.xyz * (uHalf / 32767.), 1.);
        float d = length(at.xyz), r = 2e-5 * exp2(a.z / 18.), D = r / d * uPx, M = -5. - a.x * .085;
        // how much light a patch of it sends out, tamed: the dimmest dwarfs stay visible, the densest balls do not glare
        float sb = clamp(pow(pow(10., -.4 * (M + 21.)) * pow(1.5e-2 / r, 2.), .45), .12, 2.2);
        // smaller than a pixel it loses light with distance, more slowly than in truth so that the far ones still show
        float x = D / (1.1 * uDpr), far = d / uReach, small = min(1., x), k = sb * mix(pow(small, 1.25), 1., smoothstep(.6, 1.6, x)) / (1. + far * far);
        k *= uOpen;
        for (int i = 0; i < 8; i++) if (uHide[i].x == float(gl_VertexID)) k *= uHide[i].y;
        k *= smoothstep(1.5, 8., d * 1e6 / max(uStep, 1e-30));
        if (k < 2e-4) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
        float kind = floor(a.w / 32.), flat_ = (a.w - kind * 32.) / 31.;
        vec3 n = mat3(viewMatrix) * axis(b.xy), v = -at.xyz / d;
        // seen from off the middle of the picture: turn the axis into the plane of the sky there
        float c = dot(n, v); vec3 s = n - c * v; vec2 m = s.xy; float l = length(m);
        vN = vec4(l > 1e-4 ? m / l : vec2(0., 1.), sqrt(c * c + flat_ * flat_ * (1. - c * c)), smoothstep(.7, 2.6, x));
        vK = vec3(kind, flat_, b.z / 255.);
        vC = tint(a.y / 255. * 1.2) * k;
        gl_PointSize = min(max(1.7 * uDpr, 2.7 * D), 400.);
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `${SPOT} varying vec3 vC; varying vec4 vN; varying vec3 vK;
      void main(){
        float point = spot(gl_PointCoord) * 1.2, shape = 0.;
        if (vN.w > 0.) {
          vec2 q = (gl_PointCoord - .5) * vec2(2.7, -2.7);
          float u = dot(q, vN.xy) / vN.z, w = dot(q, vec2(-vN.y, vN.x)), r = sqrt(u * u + w * w), c = length(q);
          float edge = 1. - smoothstep(.95, 1.32, c);
          shape = vK.x < .5 ? .95 / (1. + r * r * 60.) + .3 * exp(-r * 4.) :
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
