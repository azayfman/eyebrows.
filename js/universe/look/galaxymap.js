// The disc of a galaxy seen from above, drawn once into a small picture: where its old stars are (red), its young stars (green),
// its dust (blue) and its glowing gas (alpha). Each is counted against a smooth fall outwards, so that the faint rim keeps its detail.
// look/galaxy.js gives it thickness and light. Everything follows from a few numbers and a seed: always the same for the same galaxy.
import { NOISE } from '../glsl.js';

/** The picture reaches this many radii from the middle. */
export const REACH = 1.35;

const FRAG = /* glsl */ `
${NOISE}
varying vec2 vUv;
uniform vec4 uArm;   // number of arms, tangent of their opening, direction of the first, which way round
uniform vec4 uBar;   // length, strength, how torn the arms are, how uneven everything is
uniform vec4 uRing;  // radius, width, strength, how empty the rest is
uniform vec4 uMix;   // dust, young stars, clouds of glowing gas, seed
uniform vec4 uTail;  // tails of a collision: strength, length, bend; spokes of a ring
uniform float uWild; // 1 for an irregular galaxy: no arms, a bar beside the middle, a torn outline
vec2 turn(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
// blobs in a grid of cells: x small bright ones, y wider ones
vec2 knots(vec2 p, float n, float seed, float where){
  vec2 c = floor(p * n), o = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = c + vec2(x, y); vec3 h = hash33(vec3(g, seed));
    vec2 d = p * n - g - .5 - (h.xy - .5) * .9; float on = step(1. - where * .75, h.z), s = mix(.1, .34, fract(h.z * 57.)), k = dot(d, d) / (s * s);
    o += on * vec2(exp(-k * 2.), exp(-k * .45) * .5) * (.35 + fract(h.z * 913.));
  }
  return o;
}
void main(){
  vec2 p = (vUv * 2. - 1.) * ${REACH.toFixed(2)};
  float seed = uMix.w, r0 = length(p), turnTo = uArm.w, uneven = uBar.w;
  // nothing is drawn with a compass: push everything around a little, more so outside
  vec2 w = vec2(snoise(vec3(p * 1.4, seed)), snoise(vec3(p * 1.4 + 7., seed + 5.))) * .075
         + vec2(snoise(vec3(p * 4.2, seed + 11.)), snoise(vec3(p * 4.2 + 3., seed + 17.))) * .022
         + vec2(snoise(vec3(p * 13., seed + 23.)), snoise(vec3(p * 13. + 5., seed + 29.))) * .006;
  vec2 q = p + w * uneven * smoothstep(.02, .45, r0);
  float r = max(length(q), .004), th = atan(q.y, q.x) * turnTo, lr = log(r / .3);
  // wound back by the turn of the arms: here an arm is a straight ray
  float wind = mix(lr / uArm.y, 0., uWild);
  vec2 ray = vec2(cos(th - wind), sin(th - wind));
  float start = max(uBar.x * .92, .1), in_ = smoothstep(start * .55, start * 1.25, r), out_ = 1. - smoothstep(.72, 1.16, r);

  /* arms: each has its own strength, width and place */
  float grand = 0., lane = 0., wide = 0.;
  int n = int(uArm.x + .5);
  for (int i = 0; i < 6; i++) {
    if (i >= n) break;
    vec3 h = hash33(vec3(float(i) * 3.7, seed, 1.3)), g = hash33(vec3(float(i) * 1.9, seed, 7.1));
    float odd = n > 2 ? 1. : .35, at = 6.2831853 * float(i) / float(n) + (h.x - .5) * .9 * odd * uneven + uArm.z;
    float d = th - wind * (1. + (h.y - .5) * .16 * odd) - at + .22 * snoise(vec3(r * 2.6, float(i) * 9., seed)) * uneven;
    d = mod(d + 3.14159265, 6.2831853) - 3.14159265;
    float s = mix(1., .45 + h.z * .8, odd * .8), thick = clamp(mix(.15, .22, g.x) * sqrt(1. + 1. / (uArm.y * uArm.y)), .32, 2.6 / uArm.x) * (1. + .35 * smoothstep(.3, 1., r)),
      end = 1. - smoothstep(.62 + g.y * .3, .95 + g.y * .3, r);
    grand = max(grand, s * exp(-d * d / (thick * thick * .5)) * end);
    wide += s * exp(-d * d / (thick * thick * 5.)) * end;
    float e = d + thick * .62; // dust gathers on the inner edge
    lane = max(lane, s * exp(-e * e / (thick * thick * .1)) * end);
  }
  /* torn pieces of arms, everywhere */
  float t1 = snoise(vec3(ray * 3.1, lr * 1.6 + seed)), t2 = snoise(vec3(ray * 7.3, lr * 3.4 + seed * 1.7)), t3 = snoise(vec3(ray * 17., lr * 7.5 + seed * 2.3));
  float torn = clamp(.42 + .55 * t1 + .42 * t2 + .22 * t3, 0., 1.4); torn *= torn;
  // without arms: a few large patches that are not wound up, with holes between them
  float patchy = 0., ragged = 1.; vec2 aside = vec2(0.);
  if (uWild > 0.) {
    vec2 a = hash33(vec3(seed, 5.1, 2.7)).xy - .5, u = q / max(r, .01);
    aside = normalize(a + 1e-3) * .17 * uWild;
    float big = snoise(vec3(p * 1.9 + a * 9., seed + 81.)), mid = fbm(vec3(p * 4.3 + w * 5., seed + 83.), 4);
    patchy = pow(clamp(.34 + .5 * big + .85 * mid, 0., 1.5), 1.7) * 1.15;
    float rim = .68 + .30 * snoise(vec3(u * .8, seed + 87.)) + .12 * snoise(vec3(u * 2.6, seed + 89.)) + .16 * mid;
    ragged = mix(1., 1. - smoothstep(rim * .62, rim * 1.3, length(p - aside * .6)), uWild);
    torn = mix(torn, patchy, uWild);
  }
  float rag = .62 + .5 * t2 + .28 * t3;
  float arms = mix(grand * clamp(rag, .12, 1.5), torn, uBar.z) * in_ * out_;

  /* a bar, lying along the start of the first arm */
  vec2 b = turn(p - aside, -uArm.z * turnTo); float bar = 0., barDust = 0.;
  if (uBar.x > 0.) {
    vec2 k = vec2(b.x / uBar.x, b.y / (uBar.x * .27)); float e = pow(pow(abs(k.x), 2.6) + pow(abs(k.y), 2.), .42);
    bar = uBar.y * exp(-e * e * 1.5) * 1.35 * mix(1., .55 + .6 * patchy, uWild);
    float off = b.y * sign(b.x) * turnTo + uBar.x * (.045 + .10 * abs(k.x)) * -1.;
    barDust = uBar.y * exp(-off * off / (uBar.x * uBar.x * .0016)) * smoothstep(.12, .3, abs(k.x)) * (1. - smoothstep(.8, 1.08, abs(k.x)));
  }
  /* a ring, with spokes if something flew through */
  float ring = 0.;
  if (uRing.z > 0.) {
    float x = (r - uRing.x) / uRing.y; ring = uRing.z * exp(-x * x) * (.7 + .5 * t2 + .5 * snoise(vec3(p * 7., seed + 41.)));
    ring += uTail.w * smoothstep(uRing.x, uRing.x * .35, r) * smoothstep(.1, .22, r) * pow(clamp(.5 + .75 * snoise(vec3(ray * 5., seed + 51.)), 0., 1.), 3.) * .6;
    ring = max(ring, 0.);
  }
  float quiet = 1. - uRing.w * smoothstep(.1, .24, r) * (1. - .8 * exp(-pow((r - uRing.x) / (uRing.y * 2.5), 2.)));
  /* tails thrown out by a collision */
  float tail = 0.;
  if (uTail.x > 0.) for (int i = 0; i < 2; i++) {
    vec2 a = i == 0 ? p : -p * vec2(1., .92); a = turn(a, uArm.z);
    float u = clamp(a.x / uTail.y, 0., 1.), y = a.y - uTail.z * u * u * uTail.y - .02 * snoise(vec3(a.x * 4., float(i), seed));
    float wd = mix(.10, .035, u); tail += uTail.x * exp(-y * y / (wd * wd)) * smoothstep(.0, .18, a.x) * (1. - smoothstep(.75, 1., a.x / uTail.y)) * (1. - .45 * u);
  }

  /* fine grain: threads and puffs, in the frame of the arms and in the plain one */
  float puff = fbm(vec3(p * 9., seed + 61.), 5), fine = fbm(vec3(p * 30., seed + 71.), 3), thread = ridged(uWild > 0. ? vec3(p * 5.5, seed) : vec3(ray * 6.5 + p * 3., lr * 5. + seed), 4);
  float near_ = smoothstep(.03, .2, r);

  float old = quiet * (.62 + .4 * wide * in_ * out_ * (1. - .7 * uBar.z) + .5 * arms + .12 * puff) + bar * 2.2 + ring * .7 + tail * .9;
  float cloud = smoothstep(-.45, .7, puff + .55 * fine);
  float young = uMix.y * (arms * (.25 + 1.5 * cloud * cloud) * 1.5 + .13 * out_ * quiet * (1. + 1.4 * puff) + ring * 2.1 * (.6 + smoothstep(-.3, .6, puff)) + tail * .55) * mix(1., .55, bar);
  float where = clamp(arms * arms * (.3 + cloud) + ring * .9 + tail * .2, 0., 1.) * uMix.z;
  vec2 k1 = knots(p + w * .5, 26., seed, where * .4), k2 = knots(p + w, 64., seed + 3., where * .7), k3 = knots(p, 140., seed + 9., where * .8);
  float gas = (k1.x * .9 + k1.y * .5) + (k2.x * .8 + k2.y * .3) + k3.x * .6 + uWild * uMix.z * smoothstep(.55, 1.5, patchy) * cloud * .5;
  young += uMix.y * (k1.y * .5 + k2.x * 1.1 + k3.x * 1.3 + k3.y * .3) * .8;
  float dust = uMix.x * ((mix(lane, torn * .75, uBar.z) * in_ * out_ * 1.5 + barDust * 1.3 + ring * .55) * clamp(thread * 1.7 - .35, .05, 1.6)
    + (.22 + .55 * arms) * near_ * out_ * quiet * smoothstep(.25, 1.05, thread + .35 * puff)) * (1. + .35 * fine);
  gl_FragColor = sqrt(clamp(vec4(old / 6., young / 6., dust / 4., gas / 4.) * ragged, 0., 1.));
}`;

// The same picture from a photograph (scripts/universe/galaxies-looks.py), with grain that is finer than any photograph of it.
const PHOTO = /* glsl */ `
${NOISE}
varying vec2 vUv;
uniform sampler2D sheet; uniform float seed, n;
void main(){
  vec2 a = clamp(vUv, 1. / n, 1. - 1. / n) * .5, p = (vUv * 2. - 1.) * ${REACH.toFixed(2)};
  vec4 m = vec4(texture2D(sheet, a).r, texture2D(sheet, a + vec2(.5, 0.)).r, texture2D(sheet, a + vec2(0., .5)).r, texture2D(sheet, a + .5).r);
  float f = fbm(vec3(p * 24., seed), 5), t = ridged(vec3(p * 13., seed + 9.), 4);
  gl_FragColor = m * vec4(1. + .06 * f, max(.3, 1. + .42 * f), .62 + .75 * t, max(.2, 1. + .8 * f));
}`;

/** Draws maps on the graphics chip: map(look, size, photo) gives a render target, to be thrown away with dispose(). photo: a texture, or none. */
export function mapMaker(U) {
  const { THREE } = U;
  const draw = (material, size) => {
    const t = new THREE.WebGLRenderTarget(size, size, {
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
      }),
      was = U.renderer.getRenderTarget();
    U.post.run(material, t);
    U.renderer.setRenderTarget(was);
    return t;
  };
  let run = null,
    print = null;
  return function map(s, size, photo) {
    if (photo) {
      print ??= U.post.flat(PHOTO, { sheet: { value: null }, seed: { value: 0 }, n: { value: 1 } });
      print.uniforms.sheet.value = photo;
      print.uniforms.seed.value = s.mix[3];
      print.uniforms.n.value = photo.userData.n;
      return draw(print, size);
    }
    run ??= U.post.flat(FRAG, {
      uArm: { value: new THREE.Vector4() },
      uBar: { value: new THREE.Vector4() },
      uRing: { value: new THREE.Vector4() },
      uMix: { value: new THREE.Vector4() },
      uTail: { value: new THREE.Vector4() },
      uWild: { value: 0 },
    });
    const u = run.uniforms;
    u.uArm.value.set(...s.arm);
    u.uBar.value.set(...s.bar);
    u.uRing.value.set(...s.ring);
    u.uMix.value.set(...s.mix);
    u.uTail.value.set(...s.tail);
    u.uWild.value = s.wild;
    return draw(run, size);
  };
}
