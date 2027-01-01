// Air around a ball: light from the star that is scattered on its way, with the blue rim, the orange of dusk and haze.
// Two ways to use it: airShell() draws the air around any ball; the AIR functions let a surface work out the air in front of itself.
import * as THREE from '../../../vendor/three.mjs';
import { lasting } from '../kept.js';

/**
 * Shader functions. All lengths are in radii of the ball, seen from its middle, and squashed so that a flattened planet is a ball too.
 *   vec3 airSun(vec3 p, vec3 sun): what is left of the star's light at a point
 *   vec3 airAlong(vec3 p, vec3 dir, float a, float b, vec3 sun, out vec3 left): light added between a and b on the line p + s * dir,
 *     and what is left of the light from behind. p must be the point of the line that is closest to the middle.
 * 1 is a white surface with the star straight above and no air.
 */
export const AIR = /* glsl */ `
#ifndef STEEP_STEPS
#define STEEP_STEPS (AIR_STEPS > 8 ? 4 : 3)
#endif
uniform vec4 uAir;     // thickness (scale height) of the gas and of the haze, top of the air, how much haze throws light forward
uniform vec3 uGas;     // scattering by the gas at the ground, for a length of one radius
uniform vec3 uGasDim;  // light that the gas swallows (ozone, methane)
uniform vec3 uHaze;    // scattering by haze
uniform vec3 uHazeDim; // light that haze swallows
uniform vec4 uLayers;  // thin layers: how strong, how many in one radius, height of the top one, glow of the whole air at night
uniform vec3 uStar;    // light of the star
// the way through the air from a point to infinity (Chapman's function, after Schueler 2012). x: radius of the ball / h, h: height / scale height
float airPath(float x, float h, float c){
  float q = sqrt(max(x + h, 1e-4));
  if (c >= 0.) return q / (q * c + 1.) * exp(-h);
  float x0 = sqrt(max(1. - c * c, 0.)) * (x + h), e = min(x - x0, 60.);
  return max(2. * sqrt(x0) * exp(e) - q / (1. - q * c) * exp(-h), 0.);
}
vec2 airDepth(vec3 p, vec3 sun){
  float r = length(p), c = dot(p, sun) / r, h = max(r - 1., 0.);
  return vec2(airPath(1. / uAir.x, h / uAir.x, c) * uAir.x, airPath(1. / uAir.y, h / uAir.y, c) * uAir.y);
}
vec3 airSun(vec3 p, vec3 sun){ vec2 o = airDepth(p, sun); return exp(-min(o.x * (uGas + uGasDim) + o.y * (uHaze + uHazeDim), 50.)); }
void airStep(vec3 q, float l, float dg, float dh, vec3 sun, float pg, float ph, vec3 more0, inout vec3 sum, inout vec3 od){
  vec3 dimming = dg * (uGas + uGasDim) + dh * (uHaze + uHazeDim), half_ = dimming * l * .5;
  vec3 sunlight = airSun(q, sun), tr = exp(-(od + half_));
  // light that has been scattered more than once comes from all sides and reaches a little further round the ball
  vec3 more = more0 * smoothstep(-.16, .5, dot(q, sun) / length(q)), gas = dg * uGas, haze = dh * uHaze;
  sum += tr * l * (gas * (pg * sunlight + more) + haze * (ph * sunlight + more) + (gas + haze) * uLayers.w);
  od += dimming * l;
}
vec3 airAlong(vec3 p, vec3 dir, float a, float b, vec3 sun, out vec3 left){
  left = vec3(1.);
  if (b <= a) return vec3(0.);
  float low = length(p), mu = dot(dir, sun), g = uAir.w, g2 = g * g;
  float layer = 1. + uLayers.x * (sin((low - 1.) * uLayers.y) * .6 + sin((low - 1.) * uLayers.y * 2.7 + 1.) * .4) * smoothstep(uLayers.z, uLayers.z * .5, low - 1.) * smoothstep(.995, 1.003, low);
  // the haze throws light forward, and a little back
  float pg = .1875 * (1. + mu * mu), ph = .25 * (.92 * (1. - g2) / pow(max(1. + g2 - 2. * g * mu, 1e-4), 1.5) + .08 * (1. - .2) / pow(1.25 + mu, 1.5));
  vec3 sum = vec3(0.), od = vec3(0.), sum2 = vec3(0.), od2 = vec3(0.), more0 = (1. - exp(-(uGas * uAir.x + uHaze * uAir.y) * 1.6)) * .24 * exp(-uGasDim * uAir.x * 2.);
  // steeply through the air: a few steps that each hold the same share of the gas. Along the edge: many, close together where it is low.
  float flat_ = a * b > 0. ? smoothstep(.86, .93, low) : 1.;
  if (flat_ < 1.) {
    float e0 = exp(-max(length(vec2(low, a)) - 1., 0.) / uAir.x), e1 = exp(-max(length(vec2(low, b)) - 1., 0.) / uAir.x), de = (e1 - e0) / float(STEEP_STEPS), way = sign(a + b);
    for (int i = 0; i < STEEP_STEPS; i++) {
      float dg = e0 + de * (float(i) + .5), h = -uAir.x * log(max(dg, 1e-6)), r = 1. + h, s = sqrt(max(r * r - low * low, 1e-6)), l = abs(de) * uAir.x * r / s / max(dg, 1e-6);
      airStep(p + dir * s * way, l, dg, exp(-h / uAir.y) * layer, sun, pg, ph, more0, sum, od);
    }
  }
  if (flat_ > 0.) {
    float k = sqrt(uAir.x) * .8, va = asinh(a / k), vb = asinh(b / k), dv = (vb - va) / float(AIR_STEPS), s0 = a;
    for (int i = 0; i < AIR_STEPS; i++) {
      float s1 = i == AIR_STEPS - 1 ? b : k * sinh(va + dv * float(i + 1)), l = s1 - s0, s = .5 * (s0 + s1); s0 = s1;
      vec3 q = p + dir * s; float h = max(length(q) - 1., 0.);
      airStep(q, l, exp(-h / uAir.x), exp(-h / uAir.y) * layer, sun, pg, ph, more0, sum2, od2);
    }
    sum = mix(sum, sum2, flat_); od = mix(od, od2, flat_);
  }
  left = exp(-min(od, 50.));
  return sum * uStar;
}
`;

const vec = (v, d = 0) => new THREE.Vector3(...(Array.isArray(v) ? v : [v ?? d, v ?? d, v ?? d]));

/**
 * The uniforms for AIR. r: radius of the ball in km. height: how high the air can be seen, in km.
 * colour: what the gas scatters most ([r, g, b], 0 to 1). thick: how much of the light the gas scatters from top to bottom (the Earth: 0.27).
 * haze, hazeColour, hazeHeight, forward: the same for dust and droplets. dim: colour that the gas swallows, dimHaze: that the haze swallows.
 * layers: [strength, km between layers, height of the top one]. night: glow on the dark side.
 */
export function airUniforms({
  r,
  height,
  colour = [0.17, 0.41, 1],
  thick = 0.27,
  haze = 0.04,
  hazeColour = [1, 1, 1],
  hazeHeight,
  forward = 0.76,
  dim = [0, 0, 0],
  dimHaze = [0, 0, 0],
  layers,
  night = 0,
}) {
  const H = height / 8 / r,
    h = (hazeHeight ?? height / 40) / r;
  return {
    uAir: { value: new THREE.Vector4(H, h, 1 + height / r, forward) },
    uGas: { value: vec(colour).multiplyScalar(thick / H) },
    uGasDim: { value: vec(dim).multiplyScalar(1 / H) },
    uHaze: { value: vec(hazeColour).multiplyScalar(haze / h) },
    uHazeDim: { value: vec(dimHaze).multiplyScalar(haze / h) },
    uLayers: {
      value: new THREE.Vector4(layers?.[0] || 0, layers ? (r / layers[1]) * 6.283 : 0, layers ? layers[2] / r : 1, night),
    },
    uStar: { value: new THREE.Vector3(1, 1, 1) },
  };
}
/** How many samples a line of sight gets at a level of detail. */
export const airSteps = q => (q.steps > 50 ? 12 : q.steps > 30 ? 9 : 6);

const balls = new Map(),
  ball = n => balls.get(n) || balls.set(n, lasting(new THREE.SphereGeometry(1, n, n / 2))).get(n);

/**
 * Air around a ball, to be laid over it after it is drawn. o: see airUniforms. squash: flattening (Saturn: 0.098), pole: its axis.
 * bare: only beside the ball, for surfaces that work out the air in front of themselves.
 * Gives { mesh, uniforms, update(rel, sun, star), aim(pole) }. rel: km from the camera to the middle. sun: unit vector to the star. star: its light, [1, 1, 1] is full.
 */
export function airShell(U, o) {
  const { r, squash = 0, pole = [0, 0, 1], bare = false } = o,
    uniforms = {
      ...airUniforms(o),
      uCam: { value: new THREE.Vector3() },
      uSun: { value: new THREE.Vector3(1, 0, 0) },
      uRound: { value: new THREE.Matrix3() },
      uR: { value: r },
    },
    top = uniforms.uAir.value.z,
    seg = U.q.seg,
    mesh = new THREE.Mesh(
      ball(seg),
      new THREE.ShaderMaterial({
        uniforms,
        defines: { AIR_STEPS: airSteps(U.q), ...(bare ? { BARE: 1 } : {}) },
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 0.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          ${AIR} uniform vec3 uCam, uSun; uniform mat3 uRound; uniform float uR; varying vec3 vP;
          void main(){
            vec3 P = uRound * (vP / uR), c = uRound * uCam, d = normalize(P - c), sun = normalize(uRound * uSun);
            vec3 p = P - d * dot(P, d); float low = dot(p, p), T = uAir.z * uAir.z - low; if (T <= 0.) discard;
            float e = sqrt(T), at = dot(c, d), a = max(-e, at), b = e; bool hit = low < 1. && at < 0.;
            float edge = fwidth(low);
            #ifdef BARE
              // the last pixel before the edge as well, or dark dots show where the triangles of the ground end a little earlier
              if (hit && at < -sqrt(1. - low) && (low < 1. - edge * .7 || uHaze.r * uAir.y > .3)) discard;
            #endif
            if (hit) b = min(b, -sqrt(max(1. - low, 0.)));
            vec3 left, l = airAlong(p, d, a, b, sun, left);
            gl_FragColor = vec4(l, 1. - dot(left, vec3(.3, .5, .2)));
            // over the ball: as deep as where the air begins, so that a moon in front of it stays in front
            float w = vFragDepth - 1.; if (hit) w *= clamp((a - at) / max(e - at, 1e-6), 0., 1.);
            gl_FragDepth = log2(1. + max(w, 0.)) * logDepthBufFC * .5;
          }`,
      }),
    ),
    axis = new THREE.Vector3(...pole).normalize();
  mesh.renderOrder = 5;
  // the ball of triangles has to enclose the round one, and a flattened planet needs a flattened shell
  const grow = (top * r * 1.0005) / Math.cos(Math.PI / (seg / 2)),
    s = 1 / (1 - squash) - 1,
    up = new THREE.Vector3(0, 1, 0);
  mesh.scale.set(grow, grow * (1 - squash), grow);
  /** Sets the axis of a flattened ball. */
  const aim = e => {
    axis.set(e[0], e[1], e[2]);
    mesh.quaternion.setFromUnitVectors(up, axis);
    uniforms.uRound.value.set(...[0, 1, 2].flatMap(i => [0, 1, 2].map(j => (i === j ? 1 : 0) + s * e[i] * e[j])));
  };
  aim(axis.toArray());
  return {
    mesh,
    uniforms,
    aim,
    update(rel, sun, star) {
      mesh.position.set(rel[0], rel[1], rel[2]);
      uniforms.uCam.value.set(-rel[0] / r, -rel[1] / r, -rel[2] / r);
      uniforms.uSun.value.set(sun[0], sun[1], sun[2]);
      if (star) uniforms.uStar.value.set(star[0], star[1], star[2]);
      const px = U.f ? U.f.px * ((uniforms.uAir.value.z - 1) * r) : 1e9;
      mesh.visible = px > 0.2 * Math.hypot(rel[0], rel[1], rel[2]); // thinner than a fifth of a pixel: nothing to see
    },
    dispose: () => mesh.material.dispose(),
  };
}
