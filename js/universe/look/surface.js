// The ground (or the cloud tops) of a planet or moon that has been mapped: its picture in several sizes, NASA's tiles close up, heights in the
// light, made up ground below what the maps show, air, shadows of rings and moons, sea and city lights.
import * as THREE from '../../../vendor/three.mjs';
import { AIR, airShell, airSteps, airUniforms } from './air.js';
import { DETAIL, madeUp, makeGround } from './ground.js';
import { heightAt, flat, loadRelief, mapSet } from './maps.js';
import { TILED, tileWindow } from './tiles.js';
import { today } from './today.js';
import { lasting } from '../kept.js';

const VERT = `#include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 dir; uniform vec3 uAt; uniform float uR, uRound; centroid varying vec3 vN, vQ; centroid varying float vR;
  // vR: distance from the middle (of the ball made round), so that light and air do not see the flat triangles
  void main(){ vN = dir; vQ = position; vR = length((uAt + position) / uR * vec3(1., 1., uRound)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  #include <logdepthbuf_vertex>
  }`;

/** Shadows of up to four round bodies on a point: how much of the star is still seen. For fragment shaders. */
export const ECLIPSE = /* glsl */ `
uniform vec4 uBlock[4]; // middle and radius of what may stand before the star, in radii of this body
uniform float uSunR;    // how large the star looks, in radians
uniform vec3 uBlockRed; // light that the air of the first one bends into its shadow
vec3 eclipse(vec3 p, vec3 sun){
  vec3 k = vec3(1.);
  for (int i = 0; i < 4; i++) {
    if (uBlock[i].w <= 0.) break;
    vec3 v = uBlock[i].xyz - p; float d = length(v), t = dot(v, sun); if (t <= 0.) continue;
    float off = length(v - sun * t) / t, a = uBlock[i].w / d, full = min(1., (a * a) / (uSunR * uSunR));
    float c = full * (1. - smoothstep(abs(a - uSunR), a + uSunR, off));
    k *= 1. - c + (i == 0 ? uBlockRed * c * (.35 + .65 * smoothstep(.3, 1., off / max(a - uSunR, 1e-6))) : vec3(0.));
  }
  return k;
}
`;

/**
 * The Earth's clouds give way around a place that somebody wants to see. bare(n): how much of them is left over a point, and SNOW: the light
 * that the ground throws back. The map is darker than the ground in the Sun, and greener than it for the eye above the air; snow and ice
 * are bright and grey in the map already and only get lighter, or they would look like mint.
 */
export const BARE = /* glsl */ `
uniform vec4 uClear;   // direction of the place, and how far the clouds have given way, 0 to 1
uniform float uClearR; // how wide, in radii
float bare(vec3 n){ return uClear.w <= 0. ? 1. : 1. - uClear.w * (1. - smoothstep(uClearR, uClearR * 3., distance(n, uClear.xyz))); }
`;
const SNOW = /* glsl */ `
vec3 ground(vec3 c, vec3 gain){
  float top = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
  return pow(c, vec3(2.2)) * mix(gain, vec3(dot(gain, vec3(.3333))), smoothstep(.38, .62, low) * smoothstep(.22, .08, (top - low) / max(top, .01)));
}
`;

/**
 * The ground of Mars. The colours of the Viking map are stretched: its dark plains are violet and its bright slopes bluish white. Here the map
 * only says how bright the ground is, and the colour follows from that: dark brown, rust, light tan, as the rovers see it. Only the ice at the
 * poles (bright, without colour, close to a pole) stays white.
 */
const RUST = /* glsl */ `
vec3 rust(vec3 c, vec3 gain, vec3 n){
  vec3 a = pow(c, vec3(2.2)) * gain; float l = dot(a, vec3(.3, .59, .11)), top = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
  vec3 tone = mix(mix(vec3(1.48, .85, .66), vec3(1.78, .77, .42), smoothstep(.03, .15, l)), vec3(1.55, .86, .56), smoothstep(.25, .6, l));
  float ice = smoothstep(.86, .95, abs(n.z)) * smoothstep(.48, .66, low) * smoothstep(.3, .14, (top - low) / max(top, .01));
  return mix(tone * l / (1. + .8 * l), a, ice);
}
`;

/** Shadow of rings that lie square to the axis (z). */
export const RINGSHADE = /* glsl */ `
uniform sampler2D uRing;  // from the inner to the outer edge: colour, and how much light is held back
uniform vec3 uRingSize;   // inner and outer edge in radii, 0 or 1: whether there is a ring
float ringShade(vec3 p, vec3 sun){
  if (uRingSize.z <= 0. || abs(sun.z) < 1e-4) return 1.;
  float t = -p.z / sun.z; if (t <= 0.) return 1.;
  float r = length(p.xy + sun.xy * t), x = (r - uRingSize.x) / (uRingSize.y - uRingSize.x); if (x < 0. || x > 1.) return 1.;
  float a = texture2D(uRing, vec2(x, .5), 1.).a * smoothstep(0., .02, x) * smoothstep(1., .985, x);
  return pow(1. - min(a, .985), 1. / max(abs(sun.z) * 1.6, .35));
}
`;

const FRAG = /* glsl */ `#include <common>
#include <logdepthbuf_pars_fragment>
centroid varying vec3 vN, vQ; centroid varying float vR;
uniform float uRound;
uniform sampler2D uMap0, uMap1; uniform float uMapMix, uTexel, uPx, uTime;
uniform vec3 uAt, uEye, uSun, uLight, uNight, uShine, uShineDir, uGain; uniform float uR, uMoonlike;
uniform vec4 uTone;
#define LUMA vec3(.3, .59, .11)
#ifdef TILE_LEVELS
  vec3 tileTone(vec3 t, vec3 c){
    t = pow(t, vec3(uTone.y)) * uTone.x; float g = dot(t, LUMA);
    #ifdef TILE_GREY
      return clamp(c / max(dot(c, LUMA), .02) * clamp(g + uTone.z, 0., 1.), 0., 1.);
    #else
      return clamp(mix(vec3(g), t, uTone.w), 0., 1.);
    #endif
  }
  ${TILED}
#endif
#ifdef RELIEF
  uniform sampler2D uRelief; uniform vec2 uReach;
#endif
#ifdef DETAIL_STEPS
  uniform vec3 uFar, uNear; uniform vec3 uMadeLook;
  ${DETAIL}
#endif
${ECLIPSE}
#ifdef RINGED
  ${RINGSHADE}
#endif
#ifdef AIR_STEPS
  uniform vec3 uAirCam;
  ${AIR}
#endif
#ifdef EARTH
  uniform sampler2D uSea0, uSea1, uCity0, uCity1, uCloud0, uCloud1; uniform float uSeaMix, uCityMix, uCloudMix, uCloudTurn, uCloudHigh, uLamps;
  uniform sampler2D uMonth0, uMonth1, uCloudDay; uniform float uMonthMix, uCloudDayMix; // see today.js
  ${BARE}${SNOW}
#endif
#ifdef RUSTY
  ${RUST}
#endif
#ifdef GAS
  uniform float uFine; uniform vec4 uWind;  // how far the bands have moved: two turns of the same story, their weight, and how lively it is
  uniform vec4 uSpot;  // a storm that turns: longitude and latitude (turns), half width and half height
#endif
vec4 onMap(sampler2D t, vec2 uv, vec2 gx, vec2 gy){ return textureGrad(t, uv, gx, gy); }
// the picture now, and the one before while it still fades
#define BOTH(a, b, k) (k < 1. ? mix(onMap(a, uv, gx, gy), onMap(b, uv, gx, gy), k) : onMap(b, uv, gx, gy))
#ifdef GAS
  // winds of a giant planet: fast streams to the east and to the west side by side, and small eddies between them
  vec2 stream(vec2 uv, vec3 n, float t){
    float la = (uv.y - .5) * 6.2832, jet = sin(la * 11.) * .55 + sin(la * 19. + 1.) * .3 + exp(-la * la * 22.) * 1.1;
    vec3 q = n * vec3(9., 9., 34.); q.xy *= 1. + .15 * sin(la * 11.);
    vec4 a = lump(q, 1023), b = lump(q * 2.3 + 5., 1023);
    vec2 e = vec2(jet * .55 + a.w * .5 + b.w * .3, (lump(q * .8 + 31., 1023).w + b.x * .08) * .16);
    return uv + e * t * uWind.w * vec2(.004, .003);
  }
  vec2 storm(vec2 uv, float t){
    vec2 d = uv - uSpot.xy; d.x = fract(d.x + .5) - .5; vec2 k = d / uSpot.zw; float r = length(k); if (r > 1.6 || uSpot.z <= 0.) return uv;
    float a = t * 1.1 * (1. - smoothstep(.55, 1.6, r)) * smoothstep(0., .25, r), c = cos(a), s = sin(a); k = mat2(c, s, -s, c) * k; return uSpot.xy + k * uSpot.zw;
  }
#endif
void main(){
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), eye = uEye - vQ; float dist = length(eye); vec3 V = eye / dist, onBall = vec3(1., 1., uRound), P = normalize((uAt + vQ) * onBall) * vR / onBall;
  float ln = length(n.xy); vec2 uv = vec2(atan(n.y, n.x) * .15915494 + .5, .5 - atan(n.z, ln) * .31830989);
  vec2 gx = dFdx(uv), gy = dFdy(uv); if (abs(gx.x) > .5) gx.x -= sign(gx.x); if (abs(gy.x) > .5) gy.x -= sign(gy.x);
  vec3 east = vec3(-n.y, n.x, 0.) / max(ln, 1e-5), north = cross(n, east);
  float flat_ = dot(n, uSun), cv = max(dot(n, V), 0.), pixel = dist / uPx / sqrt(max(cv, .06)), full = 6.2831853 * uR;
  vec3 c;
  #ifdef GAS
    vec2 a = storm(stream(uv, n, uWind.x), uWind.x), b = storm(stream(uv, n, uWind.y), uWind.y);
    c = mix(mix(onMap(uMap0, a, gx, gy).rgb, onMap(uMap0, b, gx, gy).rgb, uWind.z), mix(onMap(uMap1, a, gx, gy).rgb, onMap(uMap1, b, gx, gy).rgb, uWind.z), uMapMix);
    // finer clouds than the map holds: drawn out along the bands
    float need = smoothstep(uTexel * full * 2.2, uTexel * full * .5, pixel);
    if (need > 0. && uWind.w > 0.) {
      vec3 q = vec3(n.xy, n.z * 3.2) * 90.; vec4 w0 = lump(q * .35 + uTime * .002, 1023); q += w0.xyz * .5; q.z += w0.w;
      float s = 0., k = .5; vec3 warp = vec3(0.);
      for (int i = 0; i < 6; i++) { float cell = uR / 90. / exp2(float(i)); float on = smoothstep(1.5 * pixel, 4. * pixel, cell); if (on <= 0.) break; vec4 l = lump(q + warp, 1023); s += l.w * k * on; warp += l.xyz * .12; q = q * 2. + 3.7; k *= .62; }
      float l = dot(c, LUMA); c *= 1. + s * need * uFine; c = mix(c, c * mix(vec3(1.08, .98, .9), vec3(.95, 1., 1.06), smoothstep(-.6, .6, s)), need * uFine * 2. * (1. - l * .5));
    }
  #else
    c = BOTH(uMap0, uMap1, uMapMix).rgb;
  #endif
  float seen = uTexel * full;
  #ifdef TILE_LEVELS
    gTile = uTexel; c = tiled(c, uv.x, uv.y * .5, sqrt(abs(gx.x * gy.y - gx.y * gy.x) * .5)); seen = gTile * full;
  #endif
  vec3 N = n;
  #ifdef EARTH
    float sea = BOTH(uSea0, uSea1, uSeaMix).r; sea = smoothstep(.3, .7, sea + (smoothstep(.0, .05, c.b - c.r * 1.25) - .5) * .7);
    vec3 season = BOTH(uMonth0, uMonth1, uMonthMix).rgb - .50196; season *= smoothstep(.004, .02, max(abs(season.r), max(abs(season.g), abs(season.b))));
    c = clamp(c + season * 2. * (1. - sea), 0., 1.);
  #endif
  #ifdef RELIEF
    vec2 slope = onMap(uRelief, uv, gx, gy).rg * 2. - 1.; slope *= abs(slope) * uReach.x;
    N = n - (east * slope.x + north * slope.y) * uReach.y;
  #endif
  #ifdef EARTH
    vec3 albedo = ground(c, uGain);
    // fresh snow has no colour, also where it is thin
    albedo = mix(albedo, pow(c, vec3(2.2)) * dot(uGain, vec3(.3333)), smoothstep(.02, .14, min(season.r, min(season.g, season.b))) * (1. - sea));
  #elif defined(RUSTY)
    vec3 albedo = rust(c, uGain, n);
  #else
    vec3 albedo = pow(c, vec3(2.2)) * uGain;
  #endif
  #ifdef DETAIL_STEPS
    float dry = 1.;
    #ifdef EARTH
      dry = 1. - sea;
    #endif
    if (pixel < uMade.x && dry > 0.) {
      vec4 d = detail(uFar + vQ, uNear + vQ, pixel, seen); vec3 g = d.xyz - n * dot(d.xyz, n);
      N -= g * dry * uMadeLook.x; albedo *= 1. + clamp(d.w * uMadeLook.y, -.45, .45) * dry; 
    }
  #endif
  N = normalize(N);
  float m = max(dot(N, uSun), 0.), mv = max(dot(N, V), 0.);
  float day = smoothstep(-.035 - uSunR, .012 + uSunR, flat_);
  // ground without air throws light back towards where it comes from, so that a full Moon looks flat
  float lit = mix(m, 1.35 * m / (m + mv + .04), uMoonlike) * day;
  vec3 light = eclipse(P, uSun), sky = vec3(0.);
  #ifdef RINGED
    light *= ringShade(P, uSun);
  #endif
  #ifdef AIR_STEPS
    vec3 pa = P * onBall, ca = uAirCam * onBall, sa = normalize(uSun * onBall), da = normalize(pa - ca);
    light *= airSun(pa * max(1., 1.00001 / length(pa)), sa);
    vec3 dust = 1. - exp(-(uGas * uAir.x + uHaze * uAir.y) * 1.2); sky = dust * .55 * smoothstep(-.14, .35, flat_) * (.6 + .4 * dot(N, n));
  #endif
  #ifdef EARTH
    // clouds hold back the light for the ground below them
    vec3 cs = n + (uSun - n * flat_) * uCloudHigh / max(flat_, .15); vec2 cu = vec2(atan(cs.y, cs.x) * .15915494 + .5 - uCloudTurn, .5 - atan(cs.z, length(cs.xy)) * .31830989);
    float cloud = textureLod(uCloud1, cu, 1.5).r; if (uCloudDayMix > 0.) cloud = mix(cloud, textureLod(uCloudDay, cu + vec2(uCloudTurn, 0.), 1.).r, uCloudDayMix);
    cloud *= bare(n); light *= 1. - .72 * cloud;
    vec3 water = vec3(.0015, .0075, .028) + vec3(.0, .016, .018) * smoothstep(.03, .2, c.b);
    albedo = mix(albedo, water, sea);
  #endif
  vec3 col = albedo * (uLight * (lit * light + sky * light) + uNight + uShine * max(dot(N, uShineDir), 0.));
  #ifdef EARTH
    // the Sun on the water: a wide soft spot, broken up by wind
    float wave = 0.; vec3 wn = n;
    if (pixel < 12.) { vec4 w1 = lump((uFar + vQ) / 14., 1023); vec4 w2 = lump((uFar + vQ) / 3.1 + uTime * .01, 1023); wn = normalize(n + (w1.xyz * .02 + w2.xyz * .03 * smoothstep(3., .6, pixel)) * smoothstep(12., 5., pixel)); }
    vec3 H = normalize(uSun + V); float nh = max(dot(wn, H), 0.), ro = .024, dd = nh * nh * (ro - 1.) + 1., fr = .02 + .98 * pow(1. - max(dot(V, H), 0.), 5.);
    float glint = ro / (3.1416 * dd * dd) * fr / max(4. * max(cv, .08) * 1., .3); col += uLight * light * sea * day * min(glint * max(flat_, 0.), 3.) * .9;
    col += uLight * light * sea * sky * pow(1. - cv, 4.) * .25;
    // cities at night; the picture also shows bare ground and snow by moonlight, which are no lamps
    float dark = 1. - smoothstep(-.12, .03, flat_), city = dark > 0. ? max(BOTH(uCity0, uCity1, uCityMix).r - mix(.15, .212, smoothstep(.7, .88, abs(n.z))), 0.) * 1.15 : 0.;
    col += (city * city * 3.2 + city * .45) * mix(vec3(1., .56, .24), vec3(1., .82, .58), smoothstep(.1, .8, city)) * dark * (1. - .75 * cloud) * .9 * uLamps;
  #endif
  #ifdef AIR_STEPS
    float to = dot(pa, da), low = max(dot(pa, pa) - to * to, 0.), T = uAir.z * uAir.z - low, from = max(dot(ca, da), -sqrt(max(T, 0.)));
    vec3 left, added = airAlong(pa - da * to, da, from, max(from, to), sa, left); col = col * left + added;
  #endif
  gl_FragColor = vec4(col, 1.);
}`;

/**
 * A plain lit ball with the first map. Its small shader is the same for every body and ready at once, so it stands in for the few moments that
 * the real surface needs to get ready.
 */
let round = null;
function standIn({ uMap0, uMap1, uMapMix, uSun, uLight, uGain, uNight }, { earth, rusty }) {
  if (!round) {
    round = lasting(new THREE.SphereGeometry(1, 96, 48));
    round.rotateX(Math.PI / 2);
  }
  return new THREE.Mesh(
    round,
    new THREE.ShaderMaterial({
      uniforms: { uMap0, uMap1, uMapMix, uSun, uLight, uGain, uNight },
      defines: earth ? { EARTH: 1 } : rusty ? { RUSTY: 1 } : {},
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vN; void main(){ vN = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D uMap0, uMap1; uniform float uMapMix; uniform vec3 uSun, uLight, uGain, uNight; varying vec3 vN;
        #ifdef EARTH
          ${SNOW}
        #elif defined(RUSTY)
          ${RUST}
          #define ground(c, gain) rust(c, gain, n)
        #else
          #define ground(c, gain) (pow(c, vec3(2.2)) * gain)
        #endif
        void main(){
        #include <logdepthbuf_fragment>
        vec3 n = normalize(vN); vec2 uv = vec2(atan(n.y, n.x) * .15915494 + .5, .5 - asin(clamp(n.z, -1., 1.)) * .31830989);
        vec2 gx = dFdx(uv), gy = dFdy(uv); if (abs(gx.x) > .5) gx.x -= sign(gx.x); if (abs(gy.x) > .5) gy.x -= sign(gy.x);
        vec3 c = mix(textureGrad(uMap0, uv, gx, gy).rgb, textureGrad(uMap1, uv, gx, gy).rgb, uMapMix);
        gl_FragColor = vec4(ground(c, uGain) * (uLight * smoothstep(-.03, 1.03, dot(n, uSun)) + uNight), 1.); }`,
    }),
  );
}

const mod = (x, m) => ((x % m) + m) % m;

/**
 * A mapped body. o (see bodies.js): { id, a, c (half widths in km), map: { name, top }, tiles, relief: { file, step, zero }, made: { top, rough, pits,
 * share, look }, air, gain, moonlike, tone, gas, ring, earth, rusty (the colours of Mars) }.
 * Gives { group, ready(), update(s, f), ground(dir) }. s: { rel, turn (the body's axes in the world), eye, km, px, sun, light, blocks, … }, filled by planets.js.
 */
export function makeSurface(U, o) {
  const { a, c } = o,
    group = new THREE.Group(),
    map = mapSet(U, { colour: [120, 116, 110], ...o.map }),
    extra = [],
    defines = {},
    uniforms = {
      ...map.uniforms,
      uTexel: { value: 1 / 1024 },
      uPx: U.u.uPx,
      uTime: U.u.uTime,
      uAt: { value: new THREE.Vector3() },
      uEye: { value: new THREE.Vector3() },
      uSun: { value: new THREE.Vector3(1, 0, 0) },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
      uNight: { value: new THREE.Vector3(0.0022, 0.0024, 0.003) },
      uShine: { value: new THREE.Vector3() },
      uShineDir: { value: new THREE.Vector3(1, 0, 0) },
      uGain: { value: new THREE.Vector3(...[].concat(o.gain ?? 1, o.gain ?? 1, o.gain ?? 1).slice(0, 3)) },
      uR: { value: a },
      uRound: { value: a / c },
      uMoonlike: { value: o.moonlike ?? (o.air ? 0.15 : 0.6) },
      uTone: { value: new THREE.Vector4(...(o.tone || [1, 1, 0, 1])) },
      uBlock: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
      uBlockRed: { value: new THREE.Vector3() },
      uSunR: { value: 0.005 },
    };
  let shell = null,
    relief = null,
    day = null,
    asked = false,
    tiles = null,
    ok = false,
    leaving = 0;
  if (o.air) {
    Object.assign(uniforms, airUniforms({ r: a, ...o.air }), {
      uAirCam: { value: new THREE.Vector3() },
    });
    defines.AIR_STEPS = airSteps(U.q);
    shell = airShell(U, { r: a, squash: 1 - c / a, bare: true, ...o.air });
    shell.mesh.renderOrder = 2;
  }
  if (o.ring) {
    defines.RINGED = 1;
    uniforms.uRing = { value: flat([0, 0, 0]) };
    uniforms.uRingSize = { value: new THREE.Vector3(o.ring.from / a, o.ring.to / a, 0) };
  }
  if (o.gas) {
    defines.GAS = 1;
    uniforms.uFine = { value: o.gas.fine ?? 0.2 };
    uniforms.uWind = { value: new THREE.Vector4() };
    uniforms.uSpot = { value: new THREE.Vector4(...(o.gas.spot || [0, 0, 0, 0])) };
  }
  if (o.rusty) defines.RUSTY = 1;
  const made = o.made && { rough: 0.1, pits: 0, share: 0.5, look: [1, 0.5], ...o.made };
  if (made || o.gas) {
    defines.DETAIL_STEPS = U.q.name === 'high' ? 13 : U.q.name === 'medium' ? 10 : 6;
    uniforms.uMade = {
      value: made ? new THREE.Vector4(made.top, made.rough, made.pits, made.share) : new THREE.Vector4(0, 0, 0, 0),
    };
    uniforms.uMadeLook = { value: new THREE.Vector3(...(made?.look || [0, 0]), 0) };
    uniforms.uFar = { value: new THREE.Vector3() };
    uniforms.uNear = { value: new THREE.Vector3() };
  }
  if (o.relief) {
    defines.RELIEF = 1;
    uniforms.uRelief = { value: flat([128, 128, 0]) };
    uniforms.uReach = { value: new THREE.Vector2(o.relief.reach || 1, 0) };
  }
  if (o.tiles) {
    defines.TILE_LEVELS = o.tiles.length;
    if (o.tiles.tint) defines.TILE_GREY = 1;
    uniforms.uTiles = { value: null };
    uniforms.uWin = { value: o.tiles.map(() => new THREE.Vector4()) };
    uniforms.uTileSize = { value: new THREE.Vector4(1, 1, 99, 0) };
  }
  if (o.earth) {
    defines.EARTH = 1;
    extra.push(
      mapSet(U, { name: 'earth-sea', top: 4, grey: true, colour: [0, 0, 0] }, 'uSea'),
      mapSet(U, { name: 'earth-night', top: 8, grey: true, colour: [0, 0, 0] }, 'uCity'),
      mapSet(U, { name: 'earth-clouds', top: 8, grey: true, colour: [0, 0, 0] }, 'uCloud'),
    );
    extra.forEach(e => Object.assign(uniforms, e.uniforms));
    uniforms.uCloudTurn = { value: 0 };
    day = today(U, uniforms);
    uniforms.uCloudHigh = { value: 7 / a };
    uniforms.uClear = { value: new THREE.Vector4() };
    uniforms.uClearR = { value: 0.05 };
    uniforms.uLamps = { value: 1 }; // the lights of cities
  }
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, defines }),
    eye = [0, 0, 0],
    grid = made?.top || 0,
    height =
      made || o.relief
        ? (n, cell) => {
            const h = relief ? heightAt(relief, o.relief.step, n) + (o.relief.zero || 0) : 0;
            // the made up part takes over where the map of heights ends
            return cell < grid && !(o.earth && h < 0.004)
              ? h + madeUp(n[0] * a, n[1] * a, n[2] * c, made, Math.max(cell, 0.002))
              : h;
          }
        : null,
    ground = makeGround(
      U,
      {
        a,
        b: o.b,
        c,
        height,
        most: o.relief?.most || (made ? made.top * 0.2 : 0),
        finest: made ? 0.004 : o.relief ? 1 : a / 1500,
        split: height ? 3 : 1.6,
      },
      material,
      (piece, u) => {
        const q = piece.at;
        u.uAt.value.set(q[0], q[1], q[2]);
        u.uEye.value.set(eye[0] - q[0], eye[1] - q[1], eye[2] - q[2]);
        if (!u.uFar) return;
        const A = grid * 256,
          B = grid * 4;
        if (grid) {
          u.uFar.value.set(mod(q[0], A), mod(q[1], A), mod(q[2], A));
          u.uNear.value.set(mod(q[0], B), mod(q[1], B), mod(q[2], B));
        }
      },
    );
  if (shell) group.add(shell.mesh);
  const body = new THREE.Group();
  body.add(ground.group);
  group.add(body);
  let stand = standIn(uniforms, o),
    shown = 0,
    wait = 0;
  stand.scale.set(a, o.b ?? a, c);
  group.add(stand);
  /** The real surface is set up once the stand-in has been drawn: where that takes long, there is something to look at meanwhile. */
  const start = () =>
    U.renderer
      .compileAsync(ground.group, new THREE.PerspectiveCamera(), U.scenes.near)
      .catch(() => {})
      .then(() => ((ok = true), U.wake()));
  function dropTiles() {
    tiles.dispose();
    tiles = null;
    uniforms.uTiles.value = null;
    uniforms.uWin.value = o.tiles.map(() => new THREE.Vector4());
  }
  /** Heights take much room: they go when one has been away for a minute. */
  function dropRelief() {
    uniforms.uRelief.value.dispose();
    uniforms.uRelief.value = flat([128, 128, 0]);
    uniforms.uReach.value.y = 0;
    relief = null;
    asked = false;
    ground.again();
  }
  return {
    group,
    body,
    uniforms,
    material,
    /** Rings throw a shadow on the planet. texture: see rings.js. */
    shadeBy(texture) {
      uniforms.uRing.value = texture;
      uniforms.uRingSize.value.z = 1;
    },
    map,
    extra,
    ground,
    spot: ground.spot,
    /** Height of the ground in km over the smooth ball, in a direction on the map. */
    height: (n, cell = 0.01) => (height ? height(n, cell) : 0),
    /** The Earth's clouds and month, see today.js. */
    day,
    /** Something is there to look at. */
    ready: () => shown > 0,
    /** The real surface is there. */
    full: () => ok && map.ready(),
    settled: () => ok && map.settled() && !tiles?.busy(),
    tiles: () => tiles,
    relief: () => relief,
    update(s, f) {
      for (let i = 0; i < 3; i++) eye[i] = s.eye[i];
      body.position.set(s.rel[0], s.rel[1], s.rel[2]);
      body.quaternion.copy(s.turn);
      ground.group.visible = ok && map.ready();
      if (stand) {
        stand.position.copy(body.position);
        stand.quaternion.copy(s.turn);
        if (ground.group.visible) {
          group.remove(stand);
          stand.material.dispose();
          stand = null;
        } else {
          // before the first map is there, at most for a moment, the ball has its mean colour
          if (map.ready() || U.f.settle || shown || (wait += f.dt) > 0.6) shown++;
          stand.visible = shown > 0;
          if (shown === 3) start();
          U.wake(400);
        }
      }
      uniforms.uSun.value.copy(s.sun);
      uniforms.uLight.value.copy(s.light);
      uniforms.uSunR.value = s.sunR;
      for (let i = 0; i < 4; i++) uniforms.uBlock.value[i].copy(s.blocks[i]);
      uniforms.uBlockRed.value.copy(s.red);
      uniforms.uShine.value.copy(s.shine);
      uniforms.uShineDir.value.copy(s.shineDir);
      // the drawn pixels of one turn round the body, straight below
      const around = (2 * Math.PI * a * f.px) / Math.max(s.km, a * 0.002);
      map.update(around, f);
      for (const e of extra) e.update(around, f);
      day?.update(around, f, map.ready() && extra[2].ready());
      uniforms.uTexel.value = 1 / map.width();
      const close = s.px > 150;
      if (close) leaving = 0;
      else leaving += f.dt;
      if (o.relief && s.px > 60 && !asked) {
        asked = true;
        loadRelief(U, { ...o.relief, w: o.relief.w || 4096, r: a })
          .then(r => {
            relief = r;
            const t = new THREE.DataTexture(r.s, r.w, r.h, THREE.RGFormat, THREE.UnsignedByteType);
            t.wrapS = THREE.RepeatWrapping;
            t.minFilter = THREE.LinearMipmapLinearFilter;
            t.magFilter = THREE.LinearFilter;
            t.anisotropy = 4;
            t.generateMipmaps = true;
            t.needsUpdate = true;
            t.onUpdate = () => (t.image.data = null); // the graphics chip has it now
            r.s = null;
            uniforms.uRelief.value = t;
            ground.again();
            U.wake(1500);
          })
          .catch(e => console.warn('universe heights', o.id, e.message));
      }
      if (relief && leaving > U.keep(60)) dropRelief();
      // hills rise softly out of the flat picture when their map has come
      if (relief) uniforms.uReach.value.y = Math.min(o.relief.bump || 1, uniforms.uReach.value.y + f.dt * 1.2);
      if (o.tiles) {
        if (!tiles && close && around > 3000) {
          tiles = tileWindow(U, { levels: o.tiles });
          Object.assign(uniforms.uTiles, tiles.uniforms.uTiles);
          uniforms.uWin.value = tiles.uniforms.uWin.value;
          uniforms.uTileSize.value = tiles.uniforms.uTileSize.value;
        }
        if (tiles && leaving > U.keep(15)) dropTiles();
        // the finest tiles lie below, moved a little to where one looks
        if (tiles) tiles.update(s.under[0], s.under[1] / 2, 1 / around, f);
      }
      if (o.gas) {
        const t = (f.now / 1000 / 90) % 1,
          w = uniforms.uWind.value;
        w.set(t - 0.5, ((t + 0.5) % 1) - 0.5, Math.abs(t - 0.5) * 2, o.gas.live ?? 1);
      }
      if (ground.group.visible) ground.update(eye, Math.max(s.km, 1e-3), f);
      if (shell) {
        if (a !== c) shell.aim(s.pole);
        shell.update(s.rel, s.sunWorld, s.lightArray);
        uniforms.uAirCam.value.set(eye[0] / a, eye[1] / a, eye[2] / a);
        uniforms.uStar.value.copy(uniforms.uLight.value);
        shell.mesh.visible &&= ground.group.visible;
      }
    },
    /** Instead of update while the body is not in sight: gives back what is not needed. */
    rest(f) {
      group.visible = false;
      leaving += f.dt;
      map.update(0, f);
      for (const e of extra) e.update(0, f);
      if (relief && leaving > U.keep(60)) dropRelief();
      if (tiles && leaving > U.keep(15)) dropTiles();
    },
    dispose() {
      map.dispose();
      extra.forEach(e => e.dispose());
      day?.dispose();
      tiles?.dispose();
      uniforms.uRelief?.value.dispose();
      ground.dispose();
      shell?.dispose();
      material.dispose();
      stand?.material.dispose();
    },
  };
}
