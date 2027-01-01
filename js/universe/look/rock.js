// A lump of rock: an asteroid, the middle of a comet or a small moon. Its large shape is measured where a spacecraft or many years of
// watching its light gave one, and otherwise comes from a seed, the same every time. Craters, stones and dust are drawn as light and
// shadow on it, finer and finer as one comes closer. Sizes count in radii, so one shader serves a boulder and a moon of 200 km.
import * as THREE from '../../../vendor/three.mjs';
import { dice, COMMON, NOISE } from '../glsl.js';
import { kept } from '../kept.js';
import { sunShadow, SHADE } from './sunshadow.js';
import { measured, outline } from './shapes.js';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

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
/** The large shape as a function of a direction: what is left of a body of this size after billions of years of blows. */
function shape(seed, r, { form = '', axes, icy = false } = {}) {
  const rnd = dice(seed + ' shape'),
    n = lumps(seed),
    big = smooth(20, 260, r), // gravity makes large bodies rounder
    pile = 1 - smooth(0.12, 0.6, r), // small ones are heaps of stones, held together by very little
    long = form === 'long' ? 0.3 : 0,
    ax = axes
      ? axes.map(x => x / Math.cbrt(axes[0] * axes[1] * axes[2]))
      : [1, 1 - long - (0.42 - 0.36 * big) * rnd(), 1 - long - (0.46 - 0.36 * big) * (0.35 + 0.65 * rnd())],
    even = axes ? 1 : (ax[0] * ax[1] * ax[2]) ** (-1 / 3),
    dents = [];
  // craters: few large ones, many small; hardly one deeper than a fifth of its width
  for (let i = 0; i < (icy ? 26 : 70); i++) {
    const z = 2 * rnd() - 1,
      a = 2 * Math.PI * rnd(),
      q = Math.sqrt(1 - z * z);
    dents.push([q * Math.cos(a), q * Math.sin(a), z, Math.min(0.75, 0.055 / (rnd() * 0.93 + 0.07) ** 0.72), 0.55 + 0.45 * rnd()]);
  }
  const rough = (0.19 - 0.15 * big) * (icy ? 1.25 : 1),
    ridge = 0.05 * (1 - big),
    // some small ones spin so fast that stones have gathered in a ridge around the waist
    top = pile > 0.5 && rnd() < 0.3 && !axes && !form ? 0.12 : 0,
    // two lumps that met gently: every seventh or so
    two = form === 'two' || (!axes && !form && !top && r < 20 && rnd() < 0.15),
    cut = 0.62 + 0.2 * rnd(),
    neck = 0.36 + 0.16 * rnd();
  return (x, y, z) => {
    let h =
      1 +
      rough *
        (0.95 * n(x * 1.15 + 5, y * 1.15, z * 1.15) +
          0.42 * n(x * 2.5, y * 2.5 + 9, z * 2.5) +
          0.2 * n(x * 5.3, y * 5.3, z * 5.3 + 3)) +
      ridge * (0.6 - Math.abs(n(x * 3.1 + 40, y * 3.1, z * 3.1)) * 1.6) +
      0.012 * n(x * 12, y * 12 + 7, z * 12) +
      0.006 * n(x * 25, y * 25, z * 25 + 1);
    for (const [a, b, c, w, deep] of dents) {
      const d = Math.hypot(x - a, y - b, z - c) / w;
      if (d < 1.7) h += w * deep * (1 - 0.45 * big) * (d < 1 ? 0.2 * (d * d - 1) + 0.045 : 0.045 * ((1.7 - d) / 0.7) ** 2);
    }
    if (top) h *= 1 + top * Math.max(0, 1 - Math.abs(z) * 2.2) ** 1.5 - 0.07 * Math.abs(z);
    if (two) {
      // the outline of two overlapping balls, seen from the neck between them
      const s = x > 0 ? 1 : cut,
        c = 0.78 * s,
        q = Math.max(0, s * s - c * c * (1 - x * x)),
        k = x * Math.sign(x) * c + Math.sqrt(q);
      h *= Math.max(neck, k / 1.25) * (0.94 + 0.06 * Math.abs(x));
      return [x * h * 1.18, y * h * (0.82 + 0.18 * ax[1]), z * h * (0.7 + 0.3 * ax[2])];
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

// Tints: the ground, its other shade, and how: craters, stones, smooth dust, bright patches. Seen brighter than they are, as
// in every photo: the darkest reflect as little light as coal.
const KINDS = {
  dark: { a: [0.115, 0.108, 0.1], b: [0.165, 0.152, 0.136], crater: 0.9, stones: 0.7, dust: 0.35, bright: 0.1 },
  stony: { a: [0.36, 0.292, 0.222], b: [0.245, 0.2, 0.158], crater: 1, stones: 0.75, dust: 0.45, bright: 0.25 },
  metal: { a: [0.3, 0.275, 0.25], b: [0.2, 0.178, 0.16], crater: 1.1, stones: 0.4, dust: 0.2, bright: 0.5 },
  pale: { a: [0.52, 0.48, 0.43], b: [0.38, 0.345, 0.31], crater: 0.9, stones: 0.5, dust: 0.5, bright: 0.4 },
  icy: { a: [0.5, 0.485, 0.47], b: [0.3, 0.27, 0.24], crater: 0.6, stones: 0.3, dust: 0.6, bright: 0.8 },
  red: { a: [0.24, 0.142, 0.092], b: [0.165, 0.105, 0.076], crater: 0.55, stones: 0.35, dust: 0.7, bright: 0.35 },
  comet: { a: [0.098, 0.09, 0.083], b: [0.142, 0.126, 0.111], crater: 0.35, stones: 0.9, dust: 0.9, bright: 0.15 },
  crust: { a: [0.33, 0.29, 0.25], b: [0.22, 0.195, 0.172], crater: 1, stones: 0.5, dust: 0.4, bright: 0.35 }, // lava that has cooled
};
KINDS.bright = KINDS.pale;
KINDS.ice = KINDS.icy;

const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN, vP; void main(){ vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
#include <logdepthbuf_vertex>
}`,
  FRAG = `#include <common>
#include <logdepthbuf_pars_fragment>
${COMMON}${NOISE}${SHADE}
uniform vec3 uA, uB, uSun, uLight, uEye, uSeed, uWarm; uniform vec4 uKind; uniform float uFade, uPix, uFirst, uPile, uDim, uGlow; varying vec3 vN, vP;
// smooth noise and its slope: value in w
vec4 slope(vec3 x){
  vec3 i = floor(x), f = fract(x), u = f*f*f*(f*(f*6.-15.)+10.), v = 30.*f*f*(f*(f-2.)+1.);
  float a = hash13(i), b = hash13(i+vec3(1,0,0)), c = hash13(i+vec3(0,1,0)), d = hash13(i+vec3(1,1,0)),
    e = hash13(i+vec3(0,0,1)), g = hash13(i+vec3(1,0,1)), h = hash13(i+vec3(0,1,1)), k = hash13(i+vec3(1,1,1));
  float k1 = b-a, k2 = c-a, k3 = e-a, k4 = a-b-c+d, k5 = a-c-e+h, k6 = a-b-e+g, k7 = -a+b+c-d+e-g-h+k;
  return 2. * vec4(v * vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z, k2+k5*u.z+k4*u.x+k7*u.z*u.x, k3+k6*u.x+k5*u.y+k7*u.x*u.y), a+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z) - vec4(0., 0., 0., 1.);
}
// round pits, some old and soft, some young and sharp. xyz: slope of the ground, w: height; young: how fresh the ground is
vec4 pits(vec3 p, inout float young){
  vec3 b = floor(p - .5); vec4 o = vec4(0.);
  for (int i = 0; i < 8; i++) {
    vec3 c = b + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1)), h = hash33(c + uSeed); float w = .11 + .2 * h.x * h.y;
    vec3 q = p - (c + .5 + (h - .5) * .9); float d = length(q) / w; if (d > 1.6 || h.z > .82) continue;
    float age = fract(h.z * 7.13), deep = mix(.85, .3, age);
    float g = d < 1. ? 2. * .24 * d : -2. * .055 * (1.6 - d) / .36;
    o += deep * vec4(q / max(d * w, 1e-4) * g, w * (d < 1. ? .24 * (d * d - 1.) + .055 : .055 * (1.6 - d) * (1.6 - d) / .36));
    young = max(young, (1. - age * 1.5) * smoothstep(1.6, .9, d));
  }
  return o;
}
// stones that lie on the ground: slope and height as above; s: 0 where the shadow of a stone falls; t: its own tint
vec4 stones(vec3 p, vec3 n, float many, inout float s, inout float t){
  vec3 b = floor(p - .5); vec4 o = vec4(0.);
  for (int i = 0; i < 8; i++) {
    vec3 c = b + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1)), h = hash33(c + uSeed + 31.7); if (h.x > many) continue;
    float w = .07 + .26 * h.y * h.y * h.y; vec3 q = p - (c + .5 + (h.zxy - .5) * .9);
    // knobbly, not round: each is stretched its own way
    vec3 z = normalize(h - .5), qq = q + z * dot(q, z) * (h.z * .7); qq += .16 * w * sin(q.yzx * 5.5 / w + h * 9.); float d = length(qq) / w;
    if (d < 1.) { float e = pow(d, 2.6); if (w * (1. - e) > o.w) { o = vec4(-qq / max(d * w, 1e-4) * 2.1 * pow(d, 1.9), w * (1. - e)); t = h.z; s = 1.; } }
    else { vec3 a = q - n * dot(q, n); float k = -dot(q, uSun); vec3 m = q + uSun * k; if (k > 0. && o.w <= 0.) s = min(s, mix(.42, 1., smoothstep(.7, 1.15, length(m) / w))); }
  }
  return o;
}
void main(){
#include <logdepthbuf_fragment>
  vec3 N = normalize(vN), P = vP, V = normalize(uEye - vP), p = P + uSeed.zxy; float dist = length(uEye - vP);
  // how large one drawn pixel is on the ground, in radii
  float px = uPix * dist / max(.25, dot(N, V)), lit = 1., tint = .5, young = 0., high = 0.; vec3 g = vec3(0.);
  float plain = smoothstep(.05, .5, slope(p * 1.7 + 3.).w) * uKind.z, f = uFirst; // plain: where fine dust has gathered
  vec3 n0 = N;
  for (int i = 0; i < OCT; i++) {
    float see = smoothstep(.42, .12, f * px); if (see <= 0.) break;
    vec4 h = slope(p * f * 1.35 + float(i) * 5.); g += h.xyz * see * mix(.2, .07, plain) * 1.35; high += h.w * see * .3;
    float y = 0.; vec4 c = pits(p * f, y); g += c.xyz * see * uKind.x * (1. - .8 * plain) * 1.6; high += c.w * see * 2.; young = max(young, y * see * (1. - plain));
    if (i > 0 || uPile > .5) {
      float s = 1., t = .5, many = uKind.y * mix(.55, .9, uPile) * (1. - .85 * plain) * (.35 + .75 * smoothstep(-.35, .4, slope(p * f * .16 + 11.).w));
      vec4 b = stones(p * f * 1.6 + 7., N, many, s, t); lit = min(lit, mix(1., s, see));
      if (b.w > 0.) { g = mix(g, b.xyz + h.xyz * .12, see); tint = mix(tint, t, see); high += .25 * see; young *= 1. - see; }
    }
    f *= 2.35;
  }
  g -= N * dot(g, N); N = normalize(N - g * .8);
  float a = dot(N, uSun), b = max(dot(N, V), .06), sun = smoothstep(-.02, .06, dot(n0, uSun)) * max(a, 0.);
  // rough dark ground reflects like this rather than like paper: no dark edge at full light
  float l = mix(sun, 1.55 * sun / (sun + b + .02), .55), ph = dot(V, uSun);
  l *= shade(P, n0) * mix(1., lit, step(.02, a)); l *= 1. + .22 * smoothstep(.9, 1., ph); // brightest with the Sun in one's back
  // large patches of another shade, streaks of dust and single stones of their own colour
  float m = .5 + .5 * snoise(p * 1.1 + 2.) * .7 + .3 * snoise(p * 3.7) + .22 * high; vec3 col = mix(uA, uB, clamp(m, 0., 1.));
  col *= 1. + .12 * snoise(p * 9.) + .1 * snoise(p * 31.) * smoothstep(.02, .006, px); col *= mix(.8, 1.24, tint); col = mix(col, uA * 1.12, plain * .6);
  col += uWarm * uKind.w * (.6 * young * young + smoothstep(.62, .95, snoise(p * 2.3 + 60.) + .25 * high) * .55);
  float spec = uGlow * pow(max(dot(N, normalize(uSun + V)), 0.), 22.) * step(.02, a);
  gl_FragColor = vec4((col * (l + .0035) + spec * .3 * l) * uLight * uDim * uFade, 1.); }`;

/**
 * r: radius in km (of a ball of the same volume). colour: CSS colour, when known. spin: length of a turn in hours. kind: see KINDS.
 * form: 'shape:eros' for a shape a spacecraft measured, 'long', 'two' (two lumps that touch), 'egg'. axes: [a, b, c] in km for a plain one.
 * number: of an asteroid, for its outline in the catalogue of measured outlines; done: called when there is one. pole: [x, y, z] of its turning, turn: a fixed
 * position as a quaternion [x, y, z, w] instead of turning.
 * group belongs into the near picture; update(f, place, sun) puts it in place and lights it (sun: as U.sun).
 */
export function rockBody(
  U,
  { id, r, seed = id, colour, spin, kind = 'stony', form = '', shape: named, axes, pole, turn: fixed, number, done } = {},
) {
  if (named) form = 'shape:' + named;
  const rnd = dice(seed + ' look'),
    group = new THREE.Group(),
    look = KINDS[kind] || KINDS.stony,
    own = 1 + 0.24 * (rnd() - 0.5), // no two are quite the same shade
    fine = { low: 34, medium: 72, high: 112 }[U.q.name],
    u = {
      ...U.u,
      uA: { value: new THREE.Vector3(...look.a).multiplyScalar(own) },
      uB: { value: new THREE.Vector3(...look.b).multiplyScalar(own) },
      uWarm: { value: new THREE.Vector3(...look.a).multiplyScalar(1.1).addScalar(0.05) },
      uKind: { value: new THREE.Vector4(look.crater, look.stones, look.dust, look.bright) },
      uSeed: { value: new THREE.Vector3(rnd() * 60, rnd() * 60, rnd() * 60) },
      uSun: { value: new THREE.Vector3(1, 0, 0) },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
      uEye: { value: new THREE.Vector3() },
      uFade: { value: 1 },
      uDim: { value: 1 },
      uPix: { value: 0.001 },
      uFirst: { value: 3.4 }, // size of the largest pits that are drawn and not part of the shape
      uPile: { value: 1 - smooth(0.15, 0.9, r) },
      uGlow: { value: kind === 'metal' ? 1 : 0 },
    },
    axis = new THREE.Quaternion(),
    turn = new THREE.Quaternion(),
    back = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 0, 1),
    away = [0, 0, 0];
  if (colour) {
    const c = new THREE.Color(colour);
    u.uA.value.set(c.r, c.g, c.b);
    u.uB.value.set(c.r, c.g, c.b).multiplyScalar(0.72);
  }
  let hours = spin || 3 + 12 * rnd(),
    phase = 0,
    from = 0, // the day at which the phase is known
    gone = false;
  const tilt = v => axis.setFromUnitVectors(up, new THREE.Vector3(...v).normalize());
  if (pole) tilt(pole);
  else axis.setFromEuler(new THREE.Euler(rnd() * 1.4 - 0.7, rnd() * 1.4 - 0.7, 0));

  const mat = new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: VERT,
      fragmentShader: FRAG.replace('OCT', { low: '4', medium: '7', high: '9' }[U.q.name]),
    }),
    mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  let shadow = null;
  mesh.scale.setScalar(r);
  group.add(mesh);
  const wear = (pos, index) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(new THREE.BufferAttribute(index, 1));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      put(g);
    },
    put = g => {
      if (!mesh.geometry.userData.shared) mesh.geometry.dispose();
      mesh.geometry = g;
      shadow?.dispose();
      shadow = null;
      if (U.q.name !== 'low') {
        shadow = sunShadow(U, g, { reach: g.boundingSphere.center.length() + g.boundingSphere.radius });
        Object.assign(u, shadow.uniforms);
      } else
        Object.assign(u, {
          uShade: { value: null },
          uToSun: { value: new THREE.Matrix4() },
          uShadeOn: { value: new THREE.Vector2() },
        });
      mat.uniforms = u;
      mat.needsUpdate = true;
    },
    icy = kind === 'icy' || kind === 'red' || kind === 'comet',
    plain = shape(String(seed), r, { form, axes, icy });
  // something of the right size is there at once; a measured shape takes its place when it has come
  wear(...ball(form.startsWith('shape:') ? 24 : fine, plain));
  if (form.startsWith('shape:')) {
    const name = form.slice(6);
    const cache = kept(U, 'shapes', () => new Map()); // those that are loaded, shared by all who show them
    if (!cache.has(name)) cache.set(name, measured(U, name));
    cache.get(name).then(
      m => {
        if (gone) return;
        put(m.g);
        u.uFirst.value = 11; // its large craters are part of the shape
        if (m.pole && !pole && !fixed) tilt(m.pole);
        if (m.hours) hours = m.hours;
        U.wake?.(600);
      },
      () => cache.delete(name),
    );
  } else if (number && !axes)
    outline(U, number).then(o => {
      if (!o || gone) return;
      const rough = shape(String(seed), r, { axes: [1, 1, 1], icy });
      wear(
        ...ball(fine, (x, y, z) => {
          const p = rough(x, y, z),
            k = o.at(x, y, z);
          return [p[0] * k, p[1] * k, p[2] * k];
        }),
      );
      axis.set(...o.turn);
      ({ hours, phase, from } = o);
      done?.();
      U.wake?.(600);
    });

  return {
    group,
    mesh,
    u,
    update(f, place, sun = U.sun) {
      U.put(group, place);
      if (fixed) mesh.quaternion.set(...fixed);
      else
        mesh.quaternion.copy(axis).multiply(turn.setFromAxisAngle(up, phase + ((((f.d - from) * 24) / hours) % 1) * 2 * Math.PI));
      back.copy(mesh.quaternion).invert();
      U.rel(sun.place, away);
      u.uSun.value
        .set(away[0] - group.position.x, away[1] - group.position.y, away[2] - group.position.z)
        .normalize()
        .applyQuaternion(back);
      u.uLight.value.fromArray(sun.colour);
      const d = group.position.length() / r;
      u.uEye.value.copy(group.position).negate().divideScalar(r).applyQuaternion(back);
      u.uPix.value = 1 / (f.px * U.u.uDpr.value);
      shadow?.draw(u.uSun.value, smooth(24, 60, (f.px * U.u.uDpr.value) / d));
    },
    dispose() {
      gone = true;
      if (!mesh.geometry.userData.shared) mesh.geometry.dispose();
      shadow?.dispose();
      mat.dispose();
    },
  };
}
