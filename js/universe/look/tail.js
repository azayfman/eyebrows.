// The glow of a comet: the round cloud of gas and dust around it, a straight blue tail of charged gas away from the Sun and a wide,
// curved, pale one of dust that stays behind on the orbit. Drawn as light along each ray, so that one can fly through it.
import * as THREE from '../../../vendor/three.mjs';
import { COMMON, NOISE } from '../glsl.js';
import { lasting } from '../kept.js';

const BOX = lasting(new THREE.BoxGeometry(1, 1, 1));
// the box in lengths of the tail: x away from the Sun, y behind on the orbit
const LOW = [-0.14, -0.2, -0.16],
  HIGH = [1.12, 0.78, 0.16];

const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
#include <logdepthbuf_vertex>
}`,
  FRAG = `#include <common>
#include <logdepthbuf_pars_fragment>
${COMMON}${NOISE}
uniform vec3 uEye, uLow, uHigh, uDust, uGas; uniform vec4 uHead; uniform float uFade, uBlue, uPale, uSeed, uNear, uCore; uniform vec3 uLight;
varying vec3 vP;
// narrow rays of gas that waver a little on their way out
float gas(vec3 p){
  float x = p.x; if (x < -.004) return 0.;
  float w = .0035 + .034 * pow(x, .8); vec2 q = p.yz - vec2(.03 * x * x + .006 * x * sin(9. * x + uSeed), .004 * x * sin(13. * x + 2. * uSeed));
  float r2 = dot(q, q) / (w * w); if (r2 > 9.) return 0.;
  vec2 c = q / w; float rays = .45 + .55 * smoothstep(-.35, .75, snoise(vec3(c * 1.5, x * 1.6 + uSeed)));
  rays *= .65 + .5 * smoothstep(-.6, .8, snoise(vec3(c * .9 + 7., x * 5.5 - uTime * .006 + uSeed)));
  return exp(-r2) * rays * exp(-3.1 * x) * smoothstep(1.08, .55, x) * .0035 / (w * w) * smoothstep(-.004, .01, x);
}
// dust: each size of grain follows its own curve, all together a fan
float dust(vec3 p){
  float x = p.x; if (x < .0005) return 0.;
  float s = p.y / pow(x, 1.45), th = .006 + .055 * x + .02 * max(p.y, 0.);
  float z = p.z / th; if (z * z > 9.) return 0.;
  float fan = smoothstep(-.12, .16, s) * exp(-1.9 * max(s, 0.)) * smoothstep(1.9, .9, s);
  float far = length(p.xy);
  // faint stripes, each left by a day of stronger activity
  float day = atan(p.y, x) * 11., stripe = 1. + .34 * snoise(vec3(day * 1.7, far * .8, uSeed)) * smoothstep(.05, .35, far) + .16 * snoise(vec3(day * 5., far * 1.1, uSeed + 4.)) * smoothstep(.1, .4, far);
  return exp(-z * z) * fan * stripe * exp(-3.6 * far) * smoothstep(1.02, .45, x) * .034 / (th * (.05 + 1.3 * pow(x, 1.1)));
}
void main(){
#include <logdepthbuf_fragment>
  vec3 o = uEye, d = normalize(vP - o), a = (uLow - o) / d, b = (uHigh - o) / d, lo = min(a, b), hi = max(a, b);
  float t0 = max(0., max(lo.x, max(lo.y, lo.z))), t1 = min(hi.x, min(hi.y, hi.z));
  if (t1 <= t0) discard;
  // the round cloud needs no steps: its light along a ray is known exactly
  float tc = -dot(o, d); vec3 c = o + d * tc; float b2 = dot(c, c) + uCore * uCore, R = uHead.w, bb = sqrt(b2), be = sqrt(b2 + R * R);
  float col = (1.5708 + atan(tc / bb)) / bb - (1.5708 + atan(tc / be)) / be;
  vec3 out_ = normalize(c + 1e-9), side = normalize(vec3(-1., .12, 0.));
  float lean = .5 + .5 * dot(out_, side), jet = smoothstep(.1, .9, snoise(out_ * 1.7 + uSeed)) * lean;
  float head = col * R * (.55 + .5 * lean + .8 * jet);
  head = 2.6 * head / (head + 26.) * smoothstep(0., 1.2, head); // bright in the middle, but never a flat white disc
  vec3 light = (mix(uHead.rgb, uDust, .5 + .5 * smoothstep(.2, 1.6, head)) * head * .62) * uNear;
  // the tails, step by step: short steps near the head, where they are narrow
  float span = t1 - t0, j = hash13(vec3(gl_FragCoord.xy, mod(floor(uTime * 24.), 16.))), g = 0., u = 0.;
  const int N = STEPS;
  float mid = clamp(tc, t0, t1), A = mid - t0, B = t1 - mid;
  for (int i = 0; i < N; i++) {
    float f = (float(i) + j) / float(N) * 2. - 1., m = abs(f), t = f < 0. ? mid - A * m * m : mid + B * m * m, w = 2. * m * (f < 0. ? A : B) * 2. / float(N);
    vec3 p = o + d * t; g += gas(p) * w; u += dust(p) * w;
  }
  light += uGas * g * uBlue + uDust * u * uPale;
  gl_FragColor = vec4(light * uLight * uFade, 1.);
}`;

/**
 * update(f, place, { long, wide, core, away, back, blue, pale, fade, light }): long: length of the tails in km; wide: of the round cloud;
 * core: radius of the comet itself; away: unit vector from the Sun; back: unit vector against the motion, at right angles to it.
 */
export function cometGlow(U, { seed = 1 } = {}) {
  const u = {
      ...U.u,
      uEye: { value: new THREE.Vector3() },
      uLow: { value: new THREE.Vector3(...LOW) },
      uHigh: { value: new THREE.Vector3(...HIGH) },
      uDust: { value: new THREE.Vector3(1, 0.9, 0.74) },
      uGas: { value: new THREE.Vector3(0.3, 0.55, 1) },
      uHead: { value: new THREE.Vector4(0.62, 1, 0.8, 0.02) },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
      uFade: { value: 1 },
      uBlue: { value: 1 },
      uPale: { value: 1 },
      uNear: { value: 1 },
      uCore: { value: 1e-6 },
      uSeed: { value: seed },
    },
    g = BOX.clone(),
    p = g.attributes.position,
    mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: VERT,
        fragmentShader: FRAG.replace('STEPS', String(U.q.steps)),
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    ),
    [X, Y, Z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    m = new THREE.Matrix4(),
    back = new THREE.Quaternion();
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...[p.getX(i), p.getY(i), p.getZ(i)].map((v, k) => (v > 0 ? HIGH[k] : LOW[k])));
  mesh.frustumCulled = false;
  return {
    mesh,
    u,
    update(f, place, { long, wide, core, away, behind, blue, pale, fade, light }) {
      U.put(mesh, place);
      X.fromArray(away);
      Y.fromArray(behind);
      Z.crossVectors(X, Y);
      mesh.quaternion.setFromRotationMatrix(m.makeBasis(X, Y, Z));
      mesh.scale.setScalar(long);
      u.uEye.value.copy(mesh.position).negate().applyQuaternion(back.copy(mesh.quaternion).invert()).divideScalar(long);
      const D = u.uEye.value.length() * long;
      u.uHead.value.w = wide / long;
      u.uCore.value = (Math.max(core, D * 1e-4) * 0.8) / long;
      u.uBlue.value = blue;
      u.uPale.value = pale;
      u.uFade.value = fade;
      u.uLight.value.fromArray(light);
      // close to the comet itself the cloud is thin, so that one sees the ground
      const t = Math.min(1, Math.max(0, Math.log10(D / (60 * core)) / Math.log10(wide / (60 * core) + 2)));
      u.uNear.value = 0.02 + 0.98 * t ** 3.4;
    },
    dispose() {
      g.dispose();
      mesh.material.dispose();
    },
  };
}
