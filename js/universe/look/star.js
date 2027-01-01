// A star seen close: its boiling surface with dark spots, loops of glowing gas over them, the thin red layer at its edge, the corona,
// and the glare in the eye, which starts as the same point of light that LAMP and SPOT draw.
//   const b = starBody(U, { id, r, teff, seed, kind, abs })   b.group belongs in the near picture
//   b.update(f, place)                                        before every picture; b.dispose() when it is not needed any more
// r: radius in km. teff: temperature of the surface in kelvin. abs: absolute brightness, worked out from both when it is not given.
// kind: 'dwarf' (an ordinary star, as the Sun), 'giant', 'super', 'white', 'core' (of a dying star), 'brown' or 'wind' (Wolf-Rayet); see starkind.js.
// spin: { days, axis } how it turns, flat: how much wider it is at the equator than from pole to pole (1 is a ball).
import { COMMON, NOISE, dice, heat } from '../glsl.js';
import { PC } from '../space.js';
import { RSUN, absOfSize, along, kindOf } from './starkind.js';
import { lasting } from '../kept.js';

const SPOTS = 14,
  REACH = 4.5; // radii: how far the corona is drawn

/**
 * What the surface of a kind is like. from: how many of the widest bubbles of gas fit into a radius, deep: their contrast, less: how
 * much weaker each finer layer is, grain: size of the finest bubbles (0: none), edge: height of the thin layer, lumps: how far from round.
 */
const LOOK = {
  dwarf: { from: 5, deep: 0.055, less: 0.93, grain: 620, edge: 1, corona: 0.6, lumps: 0 },
  giant: { from: 2.6, deep: 0.1, less: 0.7, grain: 0, edge: 2, corona: 0.5, lumps: 0.004 },
  super: { from: 1.15, deep: 0.2, less: 0.56, grain: 0, edge: 7, corona: 0.4, lumps: 0.022 },
  hot: { from: 2.2, deep: 0.022, less: 0.75, grain: 0, edge: 0.6, corona: 0.8, lumps: 0 },
  white: { from: 2, deep: 0.012, less: 0.6, grain: 0, edge: 0.35, corona: 0.25, lumps: 0 },
  core: { from: 2, deep: 0.02, less: 0.65, grain: 0, edge: 2, corona: 1, lumps: 0 },
  brown: { from: 3, deep: 0.04, less: 0.7, grain: 0, edge: 0.8, corona: 0, lumps: 0 },
  wind: { from: 1.8, deep: 0.09, less: 0.7, grain: 0, edge: 7, corona: 1.4, lumps: 0.01 },
};

const LOG_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n',
  LOG_F = '#include <common>\n#include <logdepthbuf_pars_fragment>\n',
  END_V = '\n#include <logdepthbuf_vertex>\n',
  IN_F = '\n#include <logdepthbuf_fragment>\n';

// Bubbles of hot gas with dark lanes between them. Gives about -1 (lane) to 1 (middle of a bubble)
const CELLS = /* glsl */ `
float cells(vec3 p, float t){
  vec3 i = floor(p), f = fract(p); float a = 9., b = 9.;
  for (int z = -1; z < 2; z++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec3 g = vec3(x, y, z), h = hash33(i + g), q = g + .5 + .42 * sin(t * (.6 + .8 * h.z) + 6.2832 * h) - f;
    float d = dot(q, q); if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  a = sqrt(a); b = sqrt(b);
  return smoothstep(0., .42, b - a) * 1.6 - .75 - a * .35;
}`,
  // Puffs of gas in all sizes that one can see, with soft creases between them, slowly turning over
  PUFFS = /* glsl */ `
float puffs(vec3 p, float from, float deep, float less, float px, float t){
  float s = 0., f = from, a = deep;
  vec3 w = vec3(snoise(p * from * .7 + 3.1), snoise(p * from * .7 - 7.7 + t * .06), snoise(p * from * .7 + 19.)) * (.34 / from);
  for (int i = 0; i < 7; i++) {
    float k = smoothstep(2., 6., 1. / (f * px)); if (k <= 0.) break;
    float n = snoise((p + w) * f + vec3(t * .11, -t * .07, t * .09) * (1. + float(i) * .45) + float(i) * 13.7);
    s += k * a * (sqrt(n * n + .012) * 2.1 - .78); w *= .8; f *= 2.13; a *= less;
  }
  return s;
}`,
  // the edge of a huge cool star is not quite round
  SHAPE = /* glsl */ `
uniform float uLumps, uSeed;
float bulge(vec3 n){ return uLumps > 0. ? 1. + uLumps * snoise(n * 1.5 + uSeed) + uLumps * .22 * snoise(n * 3.1 - uSeed) : 1.; }`;

const surface = {
  vertexShader: `${LOG_V}${NOISE}${SHAPE} varying vec3 vN, vP;
    void main(){ vN = position; vec4 p = modelViewMatrix * vec4(position * bulge(position), 1.); vP = p.xyz; gl_Position = projectionMatrix * p;${END_V}}`,
  fragmentShader: `${LOG_F}${COMMON}${NOISE}${CELLS}${PUFFS}
    uniform vec3 uTint; uniform vec4 uPuff; uniform vec4 uSpot[${SPOTS}]; uniform int uSpots; uniform float uLight, uSeed, uDark, uBands, uNet, uEdgeDark, uRed;
    uniform mat3 normalMatrix; varying vec3 vN, vP;
    void main(){${IN_F}
      vec3 n = normalize(vN); float mu = clamp(dot(normalize(normalMatrix * n), -normalize(vP)), 0., 1.);
      // how much of the surface one pixel covers: a pattern that is finer than that is left out, or it would sparkle
      float px = max(length(fwidth(vN)), 1e-7), t = uTime * .22, more = puffs(n + uSeed, uPuff.x, uPuff.y, uPuff.z, px, t);
      // from close by: the bubbles in which the heat rises, bright in the middle, with dark lanes between them
      if (uPuff.w > 0.) { float k = smoothstep(3., 9., 1. / (uPuff.w * px)); if (k > 0.) more += k * .075 * cells((n + .002 * more) * uPuff.w, t * 2.); }
      // a net of slightly brighter patches and dark threads, as in light of a single colour
      if (uNet > 0.) {
        float w = snoise(n * 2.3 + uSeed * 1.7), belt = smoothstep(.75, .3, abs(n.z)), r = 1. - abs(snoise(n * 6. + .6 * w + vec3(0., 0., t * .02)));
        more += uNet * .035 * smoothstep(.5, 1., snoise(n * 9. + w)) * belt - uNet * .05 * smoothstep(.93, 1., r) * smoothstep(.1, .5, w) * belt;
      }
      // spots: a dark middle, threads of gas around it that point outwards, brighter patches near by
      float cold = 0.;
      for (int i = 0; i < uSpots; i++) {
        vec4 s = uSpot[i]; vec3 v = n - s.xyz; float d = length(v) / s.w; if (d > 3.2) continue;
        float rough = snoise(n * (2.2 / s.w) + float(i) * 3.7), thread = snoise(normalize(v + 1e-5) * 9. + float(i) + rough * .5);
        d *= 1. + .16 * rough + .08 * snoise(n * (6. / s.w));
        float core = 1. - smoothstep(.36, .5, d), skirt = 1. - smoothstep(.86, 1.06, d + .1 * thread);
        cold = max(cold, .62 * skirt + .12 * skirt * thread * smoothstep(.45, .7, d) + .38 * core);
        more += .03 * smoothstep(3.2, 1.2, d) * (1. - skirt) * (.5 + .5 * snoise(n * (3. / s.w) - uSeed)) * (1.6 - mu);
      }
      more -= uDark * cold;
      // what is too light to be a star has bands of cloud, as Jupiter has
      float cloud = 0.;
      if (uBands > 0.) {
        float w = .06 * snoise(vec3(n.xy * 3., n.z * 9.) + uSeed) + .03 * snoise(vec3(n.xy * 9., n.z * 26.) - uSeed + t * .1), l = n.z + w;
        cloud = .55 + .5 * snoise(vec3(uSeed, 3.1, l * 5.5)) + .3 * snoise(vec3(uSeed, 9., l * 15.)) + .2 * snoise(vec3(n.xy * 3. + w * 20., l * 24.));
        vec3 o = (n - normalize(vec3(cos(uSeed), sin(uSeed), .35))) * vec3(1., 1., 1.9);
        cloud = mix(cloud, .15 + .1 * sin(length(o) * 90. + uSeed), 1. - smoothstep(.07, .2, length(o)));
        cloud = clamp(cloud, 0., 1.) * uBands;
      }
      // a cooler place is darker and redder; at the edge one looks into higher, cooler gas
      float dim = 1. - mu, warm = clamp(1. + more, .4, 1.5);
      vec3 c = pow(uTint, vec3(clamp(1. + uRed * (1. / warm - 1.) + dim * dim * 1.5 * uEdgeDark, .25, 6.))) * pow(warm, 5.);
      c *= (1. - uEdgeDark * (.38 * dim + .3 * dim * dim * dim)) * (1. - .88 * cloud);
      gl_FragColor = vec4(c * uLight, 1.); }`,
};

// Everything outside the edge: the thin glowing layer, gas that is thrown up, the corona or the wind.
const outside = {
  vertexShader: `${LOG_V} uniform float uSize; varying vec3 vP;
    void main(){ vec3 c = (modelViewMatrix * vec4(0., 0., 0., 1.)).xyz, w = normalize(c), u = normalize(cross(abs(w.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), w)), v = cross(w, u);
      vec4 p = vec4(c + (u * position.x + v * position.y) * uSize, 1.); vP = p.xyz; gl_Position = projectionMatrix * p;${END_V}}`,
  fragmentShader: `${LOG_F}${COMMON}${NOISE}${SHAPE}
    uniform vec3 uMid, uTint, uRim; uniform mat3 uTurn; uniform float uR, uEdge, uCorona, uLight, uWind, uShare, uActive, uFlat; varying vec3 vP;
    void main(){${IN_F}
      vec3 ray = normalize(vP); float along = dot(uMid, ray); if (along <= 0.) discard;
      vec3 near = ray * along - uMid; float b = length(near) / uR; // how close the line of sight passes to the middle
      vec3 n = uTurn * (near / (b * uR)); float top = bulge(n);
      if (uFlat > 1.) { // the outline of a flattened ball
        vec3 way = uTurn * ray; float up2 = 1. - way.z * way.z, q2 = way.z * way.z + up2 / (uFlat * uFlat), s2 = n.z * n.z / max(up2, 1e-5); top /= sqrt(1. - s2 + s2 / q2); }
      float h = b / top - 1.; if (h < -.012 || b > ${REACH.toFixed(1)}) discard;
      float px = max(fwidth(b), 1e-7), up = max(h, 0.), t = uTime;
      // the thin layer: never thinner than a pixel
      float thin = max(.0045 * uEdge, px * .9), jag = 1. + .5 * snoise(n * 60. + vec3(0., 0., t * .12)) * smoothstep(.02, .004, px);
      vec3 c = uRim * uLight * .5 * exp(-up / (thin * jag)) * min(1., .0045 * uEdge / px + .25);
      // gas that hangs over the edge in clouds and flames
      if (uActive > 0. && up < .5) {
        float where = smoothstep(.15, .8, snoise(n * 2.6 + uSeed * 2.3 + t * .003)), tall = .012 + .05 * where;
        vec3 q = n * 21. + uSeed + vec3(0., 0., t * .02); q += .5 * vec3(snoise(q * .6 + t * .02), snoise(q * .6 + 9.), snoise(q * .6 - 9. - t * .015));
        float g = snoise(q + n * up * 60. - t * .03) * .6 + snoise(q * 2.3 + n * up * 120. - t * .05) * .4;
        c += uRim * uLight * uActive * where * smoothstep(-.1, .9, g) * exp(-up / tall) * smoothstep(0., .008, up) * .8;
      }
      // the corona: long soft rays that follow the direction outwards
      if (uCorona > 0.) {
        vec3 d = n * 2.2 + uSeed; float s = log(max(b, 1.)), way = uWind > 0. ? t * .16 : t * .004;
        float rays = .55 + .55 * snoise(d + vec3(s * .5 - way)) + .38 * snoise(n * 6.5 - uSeed + vec3(s * .8 - way * 1.4)) + .2 * snoise(n * 17. + vec3(s * 1.1 - way * 2.));
        rays = mix(1., .3 + .7 * smoothstep(-.4, 1.5, rays) * 1.5, smoothstep(1., 1.5, b));
        float fall = pow(b, -mix(4.2, 2.3, uWind)) * (1. - smoothstep(1.6, ${REACH.toFixed(1)}, b));
        c += mix(uTint, vec3(1.), .25 * (1. - uWind)) * uLight * uCorona * .16 * rays * fall;
        // a star with a strong wind: knots of gas on their way out
        if (uWind > 0.) { float k = snoise(n * 9. + vec3(s * 2.6 - t * .16) + uSeed) + .5 * snoise(n * 22. + vec3(s * 5. - t * .3)); c += uTint * uLight * .16 * smoothstep(0., 1.3, k) * fall * smoothstep(1., 1.25, b); }
      }
      gl_FragColor = vec4(c * uShare, 1.); }`,
};

// Loops of gas along lines of magnetism, between the spots of a pair. a, b: the two feet (directions); a.w: height, b.w: lean;
// look: thickness, a number of its own, seconds that it lives, strength
const loops = {
  vertexShader: `${LOG_V}${COMMON}
    attribute vec4 a, b, look; uniform float uR; varying vec3 vK; varying float vA;
    vec3 at(float s){ float k = a.w * sin(s * PI); vec3 side = normalize(cross(a.xyz, b.xyz) + 1e-5); return normalize(mix(a.xyz, b.xyz, .5 - .5 * cos(s * PI))) * (.998 + k) + side * k * b.w * .6; }
    void main(){ float s = position.x; vec3 way = at(min(1., s + .02)) - at(max(0., s - .02));
      vec4 v = modelViewMatrix * vec4(at(s), 1.); vec3 w = normalize(cross(normalize(mat3(modelViewMatrix) * way), normalize(v.xyz)));
      float thick = look.x * uR, least = 1.1 * length(v.xyz) / uPx, life = fract(uTime / look.z + look.y);
      vA = min(1., thick / least) * smoothstep(0., .25, life) * smoothstep(1., .6, life) * look.w;
      v.xyz += w * position.y * max(thick, least); vK = vec3(position.xy, look.y); gl_Position = projectionMatrix * v;${END_V}}`,
  fragmentShader: `${LOG_F}${COMMON}${NOISE} uniform vec3 uTint, uRim; uniform float uLight, uShare; varying vec3 vK; varying float vA;
    void main(){${IN_F}
      float e = 1. - vK.y * vK.y, run = .6 + .5 * noise(vec3(vK.x * 9. - uTime * .5, vK.z * 91., vK.y * 1.5)) + .25 * noise(vec3(vK.x * 31. - uTime * .9, vK.z * 57., 0.));
      gl_FragColor = vec4(mix(uRim, uTint, .35 + 1.4 * vK.x * (1. - vK.x)) * uLight * uShare * vA * e * e * run * (.16 + .4 * pow(abs(vK.x * 2. - 1.), 3.)), 1.); }`,
};

// The glare: what a camera adds to a strong light. Its size follows the brightness that reaches us.
const glare = {
  vertexShader: `${LOG_V}${COMMON} uniform float uWide; varying vec2 vQ;
    void main(){ vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); vQ = position.xy * uWide * .5; p.xy += vQ * -p.z / uPx; gl_Position = projectionMatrix * p;${END_V}
      // all corners are equally far away: so this changes nothing but the size of the numbers, which got too big for some renderers
      if (gl_Position.w > 0.) gl_Position /= gl_Position.w; }`,
  fragmentShader: `${LOG_F}${COMMON}${NOISE} uniform vec3 uTint; uniform float uWide, uPeak, uRho, uShare, uRays, uFall, uSoft; varying vec2 vQ;
    void main(){${IN_F}
      float x = length(vQ), r = max(x - uRho, 0.) / max(uWide * .5 - uRho, 1.); if (r >= 1.) discard; r *= r;
      float s = .4 * pow(min(uWide, 60. * uDpr), .4), e = 1. - r, small = 1. - smoothstep(1.5, 5., uRho / uDpr),
        mid = exp(-x * x / (2. * s * s)) * small, halo = .075 * e * e / (1. + uFall * r);
      halo *= mix(smoothstep(uRho * uSoft, uRho, x), 1., small); // not over a surface that can be seen
      // a few long, very soft rays, as in an eye
      if (uRays > 0.) { vec2 d = vQ / max(x, 1e-3); halo *= 1. + uRays * (noise(vec3(d * 7., 1.)) * .6 + noise(vec3(d * 19., 5.)) * .4) * smoothstep(0., .12, r); }
      gl_FragColor = vec4((mix(uTint, vec3(1.), .35 * mid) * mid + uTint * halo) * uPeak * uShare, 1.); }`,
};

/** The band of a loop: from 0 to 1 along it, -1 and 1 across. */
function strip(THREE, list) {
  const N = 28,
    g = new THREE.InstancedBufferGeometry(),
    p = [],
    ix = [];
  for (let i = 0; i <= N; i++) {
    p.push(i / N, -1, 0, i / N, 1, 0);
    if (i < N) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  g.setIndex(ix);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  for (const [i, name] of ['a', 'b', 'look'].entries())
    g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(l => l[i])), 4));
  g.instanceCount = list.length;
  return g;
}
const dir = (lat, lon) => [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];

/** Spots in pairs along two belts, and the loops between them. */
function activity(rnd, teff) {
  const spots = [],
    arcs = [],
    // cool small stars have far larger spots, some near the poles
    cool = Math.max(0, Math.min(1, (5200 - teff) / 1800)),
    pairs = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < pairs; i++) {
    const lat = (rnd() < 0.5 ? -1 : 1) * (0.14 + 0.4 * rnd() + cool * 0.6 * rnd()),
      lon = rnd() * 6.283,
      size = (0.016 + 0.026 * rnd()) * (1 + cool * 1.6),
      gap = size * (2.6 + 2.2 * rnd()),
      a = dir(lat, lon),
      b = dir(lat * 1.06, lon + gap / Math.cos(lat)),
      about = v => v + (rnd() - 0.5) * 1.6 * size,
      many = 14 + Math.floor(rnd() * 12);
    spots.push([...a, size], [...b, size * (0.45 + 0.4 * rnd())]);
    if (rnd() < 0.6) spots.push([...dir(lat + size * (rnd() - 0.4) * 3, lon + gap * 0.5), size * 0.28]);
    for (let j = 0; j < many; j++) {
      const thick = j < 2 ? 0.004 + 0.004 * rnd() : 0.0007 + 0.0012 * rnd();
      arcs.push([
        [...a.map(about), Math.min(0.2, gap * (0.2 + 0.6 * rnd() ** 1.5))],
        [...b.map(about), (rnd() - 0.5) * 1.6],
        [thick * (1 + cool * 0.6), rnd(), 25 + 45 * rnd(), j < 2 ? 0.75 : 1],
      ]);
    }
  }
  return { spots: spots.slice(0, SPOTS), arcs };
}

let ball, square;
export function starBody(U, { id = '', r = RSUN, teff = 5772, seed = id, kind, abs, spin, flat = 1 } = {}) {
  const { THREE } = U,
    rnd = dice('look ' + seed);
  abs ??= absOfSize(r / RSUN, teff);
  if (!LOOK[kind]) kind = kindOf(abs, teff);
  if (kind === 'faint') kind = 'dwarf';
  if (teff > 7300 && !['white', 'core', 'wind', 'brown'].includes(kind)) kind = 'hot';
  const look = LOOK[kind],
    like = kind === 'dwarf',
    top = heat(teff),
    most = Math.max(...top),
    glow = new THREE.Vector3(...top.map(v => Math.max(0.012, v / most) ** 1.3)),
    // Through a filter that dims it the Sun looks golden, not white. How much of that a star gets depends on its heat
    gold = along(
      [
        [2600, 0],
        [5000, 1],
        [6000, 1],
        [7600, 0],
      ],
      teff,
    ),
    pale = Math.min(0.45, Math.max(0, (teff - 12000) / 60000)),
    tint = new THREE.Vector3(
      ...top.map((v, i) => Math.max(0.012, v / most) ** (1.2 + gold * [0, 2, 4.6][i]) * (1 - pale) + pale),
    ),
    // the thin layer glows in the red light of hydrogen
    rim = ['hot', 'white', 'core'].includes(kind) ? tint : new THREE.Vector3(1, 0.32, 0.22).lerp(tint, like ? 0.3 : 0.6),
    { spots, arcs } = like && teff < 6900 ? activity(rnd, teff) : { spots: [], arcs: [] },
    share = { value: 1 },
    light = { value: 3 },
    uSeed = { value: rnd() * 90 },
    uLumps = { value: look.lumps },
    uR = { value: r },
    group = new THREE.Group(), // turns with the star
    days =
      spin?.days ||
      { dwarf: 12 + rnd() * 30, hot: 0.8 + rnd() * 2, brown: 0.2 + rnd() * 0.3, white: 1 + rnd() }[kind] ||
      200 + rnd() * 900,
    axis = new THREE.Vector3(...(spin?.axis || [rnd() - 0.5, rnd() - 0.5, 0.4 + rnd()])).normalize(),
    Z = new THREE.Vector3(0, 0, 1),
    lean = new THREE.Quaternion().setFromUnitVectors(Z, axis),
    turn = new THREE.Quaternion();
  if (!ball) {
    ball = lasting(new THREE.SphereGeometry(1, Math.max(96, U.q.seg), Math.max(48, U.q.seg / 2)));
    ball.rotateX(Math.PI / 2);
    square = lasting(new THREE.PlaneGeometry(2, 2));
  }
  const make = (code, own, extra) =>
      new THREE.ShaderMaterial({
        ...code,
        uniforms: {
          ...U.u,
          uLight: light,
          uShare: share,
          uSeed,
          uLumps,
          uR,
          uTint: { value: tint },
          uRim: { value: rim },
          ...Object.fromEntries(Object.entries(own).map(([k, value]) => [k, { value }])),
        },
        ...extra,
      }),
    add = { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true },
    body = new THREE.Mesh(
      ball,
      make(surface, {
        uPuff: new THREE.Vector4(look.from, look.deep, look.less, look.grain),
        uSpot: Array.from({ length: SPOTS }, (_, i) => new THREE.Vector4(...(spots[i] || [0, 0, 1, 1e-3]))),
        uSpots: spots.length,
        uDark: teff < 4200 ? 0.2 : 0.3,
        uBands: +(kind === 'brown'),
        uNet: +like,
        uRed: 3.4 + gold * 3,
        uEdgeDark: { white: 0.35, hot: 0.6 }[kind] || 1,
      }),
    ),
    air = new THREE.Mesh(
      square,
      make(
        outside,
        {
          uMid: new THREE.Vector3(),
          uTurn: new THREE.Matrix3(),
          uSize: r,
          uEdge: look.edge,
          uFlat: flat,
          uCorona: look.corona,
          uWind: +(kind === 'wind'),
          uActive: like ? 1 : kind === 'giant' ? 0.35 : 0,
        },
        { ...add, side: THREE.DoubleSide },
      ),
    ),
    shine = new THREE.Mesh(
      square,
      make(
        glare,
        { uWide: 1, uPeak: 1, uRho: 0, uRays: 0, uFall: 14, uSoft: (look.lumps ? 0.88 : 0.95) / flat, uTint: glow },
        add,
      ),
    ),
    arches = arcs.length ? new THREE.Mesh(strip(THREE, arcs), make(loops, {}, { ...add, side: THREE.DoubleSide })) : null,
    parts = [body, air, shine, ...(arches ? [arches] : [])];
  body.scale.set(r, r, r / flat);
  arches?.scale.setScalar(r);
  air.renderOrder = 1;
  if (arches) arches.renderOrder = 2;
  shine.renderOrder = 3;
  for (const p of parts) p.frustumCulled = false;
  group.add(...parts);
  const m4 = new THREE.Matrix4(),
    dark = kind === 'brown' ? Math.min(1, (teff / 2200) ** 2 * 0.6 + 0.08) : 1;
  return {
    group,
    /** by: how much of its light is drawn here; the rest is still a point elsewhere. */
    update(f, place, by = 1) {
      U.put(group, place);
      const d = Math.max(r * 1.0001, group.position.length()),
        dpr = U.u.uDpr.value,
        rho = (r / Math.sqrt(d * d - r * r)) * f.px, // radius of the disc in pixels
        near = Math.min(1, Math.max(0, (rho / dpr - 6) / 110)),
        mag = abs + 5 * Math.log10(d / PC) - 5;
      group.quaternion.copy(lean).multiply(turn.setFromAxisAngle(Z, ((f.d / days) % 1) * 2 * Math.PI));
      // from afar it dazzles; close by the eye has adapted, and the surface can be seen
      light.value = (6 * (1 - near) ** 2 + 1 + gold * 0.35 + (['white', 'core', 'wind'].includes(kind) ? 0.8 : 0)) * dark;
      share.value = by;
      body.visible = rho > 0.5 * dpr;
      if (rho > 30 * dpr) U.stir(12); // its surface boils
      air.visible = rho > 1.5 * dpr;
      if (arches) arches.visible = rho > 45 * dpr;
      if (air.visible) {
        const u = air.material.uniforms,
          far = Math.min(0.98, (r * REACH) / d);
        turn.copy(U.cam.q).conjugate();
        u.uMid.value.copy(group.position).applyQuaternion(turn);
        u.uTurn.value.setFromMatrix4(m4.makeRotationFromQuaternion(turn.copy(group.quaternion).conjugate().multiply(U.cam.q)));
        u.uSize.value = (r * REACH) / Math.sqrt(1 - far * far);
      }
      // the same as LAMP up to a certain light, and wider from there
      const g = Math.log2(1 + 10 ** (0.4 * (U.u.uFaint.value - mag))),
        over = Math.max(0, -8 - mag),
        u = shine.material.uniforms,
        wide = Math.min(2.6 + 0.16 * g * g, 60) * Math.exp(over * 0.1) * dpr;
      u.uRho.value = rho;
      u.uWide.value = Math.max(wide, 2 * rho + Math.min(rho * 1.6, 500 * dpr));
      u.uPeak.value = (Math.min(0.9 * Math.log2(1 + 0.1 * 2 ** Math.min(g, 40)), 9) + over * 0.35) * (1 - near * 0.82) * dark;
      u.uRays.value = Math.min(0.55, Math.max(0, (-14 - mag) / 16)) * (1 - near);
      u.uFall.value = 14 + over * 5 + near * 30;
      shine.visible = u.uPeak.value > 0.004;
    },
    dispose() {
      for (const p of parts) p.material.dispose();
      arches?.geometry.dispose();
    },
  };
}
