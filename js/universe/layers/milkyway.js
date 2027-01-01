// The Milky Way: the band in the sky as it really looks from the Sun, and the barred spiral that it becomes when one leaves.
//
// Close to the Sun the picture is a photograph (made of the light of more than a thousand million stars that ESA's Gaia measured).
// Everywhere else it is a volume: a map of the disc seen from above gives the light of old and young stars, glowing gas and dust,
// each with its own thickness, and a ray is followed through it. Generated stars (look/swarm.js) stand in it wherever one goes. On the way from one to the other the volume is corrected in every
// direction from the Sun so that it looks exactly like the photograph there; the correction fades as one gets further away.
import { JOINED, RAY, fog, noiseBox, paint, picture, split } from '../look/cloud.js';
import { FACTS, PARTS, linesOf } from '../look/parts.js';
import { strokes } from '../look/stroke.js';
import { swarm } from '../look/swarm.js';
import { CENTRE, PC, fromGal, place, toGal } from '../space.js';

const WIDE = 40, // kiloparsecs from edge to edge of the map of the disc
  MID = toGal(CENTRE).map(v => v / 1000), // the galaxy's middle from the Sun, on galactic axes, in kiloparsecs
  TOP = [5, 6, 2, 6], // the largest values in the four parts of that map: old stars, young stars, gas, dust
  BAND = 0.55, // the brightest value in the photograph
  vec = v => `vec3(${v.map(x => x.toFixed(5)).join(', ')})`,
  QUAD = 'out vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
  FLAT = 'varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
  ramp = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

/** Light and dust at a place p (kiloparsecs from the middle of the galaxy, on galactic axes). foot: how blurred, in kpc. */
const MEDIUM = /* glsl */ `
uniform sampler2D uDisc; uniform sampler3D uNoise;
const vec4 TOP = vec4(${TOP.map(v => v.toFixed(1)).join(', ')});
const vec3 REDDEN = vec3(.74, 1., 1.38); // dust takes more of the blue light than of the red
float bend(vec3 p, float r){ return r < 9. ? 0. : .055 * pow(r - 9., 1.35) * (p.y * .954 + p.x * .3) / r; } // the disc is bent up on one side
void medium(vec3 p, float foot, out vec3 light, out float dust){
  float r = length(p.xy), z = p.z - bend(p, r), h = abs(z), n = float(textureSize(uNoise, 0).x);
  vec4 m = vec4(0.);
  if (r < 19.8 && h < 4.) { m = textureLod(uDisc, vec2(p.x, -p.y) / ${WIDE.toFixed(1)} + .5, log2(max(foot, 1e-4) * float(textureSize(uDisc, 0).x) / ${WIDE.toFixed(1)})); m *= m * TOP; }
  float flare = 1. + r * r * .006;
  // threads and gaps that the flat map cannot have
  float near = 1. - smoothstep(.15, .6, foot);
  vec3 q = vec3(p.xy, z * 1.5);
  vec4 a = textureLod(uNoise, q * .62, log2(max(foot * .62 * n, 1e-3))), b = textureLod(uNoise, q * 3.1 + .31, log2(max(foot * 3.1 * n, 1e-3)));
  float turb = (a.r - .5) * 2., th = mix(.36, a.g, near) * mix(.36, b.g, near) * 7.7;
  h = abs(z + turb * .05 * near);
  float thin = exp(-h / (.28 * flare)) / (.56 * flare), thick = exp(-h / (.85 * flare)) / (1.7 * flare);
  float d1 = exp(-h / (.085 * flare)) / (.17 * flare), d2 = exp(-h / (.2 * flare)) / (.4 * flare);
  light = vec3(1., .80, .58) * (m.r * .066 * (thin * .86 + thick * .14))
        + vec3(.58, .77, 1.) * (m.g * .15 * d1 * (1. + .8 * turb * near))
        + vec3(1., .26, .36) * (m.b * .3 * d1 * (1. + turb * near));
  dust = m.a * 1.0 * (d1 * mix(1., .25 + th, .85) * .8 + d2 * .12 * th * th);
  // the bar, thick as a peanut in its inner half, 27 degrees from the line to the Sun
  vec2 u = vec2(-p.x * .891 + p.y * .454, p.x * .454 + p.y * .891);
  float ax = abs(u.x), ay = abs(u.y), az = abs(p.z), puff = .24 + .16 * exp(-pow((ax - 1.1) / .7, 2.));
  float inner = pow(pow(ax * ax / 1.1 + ay * ay / .27, 1.5) + pow(az / puff, 3.), .3333);
  float bar = exp(-pow(ax / 4.1, 4.) - pow(ay / .55, 2.) - az / .2);
  light += vec3(1., .70, .42) * (1.7 * exp(-inner * 1.6) + .30 * bar);
  float core = length(p) + .012; light += vec3(1., .78, .55) * (.012 / (core * core) * exp(-core / .12));
  // the halo: old stars far above and below
  light += vec3(1., .86, .72) * .0055 * pow(1. + length(vec3(p.xy, p.z * 1.5)) / 1.4, -3.3) * (1. - smoothstep(1.8, 3.5, az)) * (1. - smoothstep(14., 19., r));
}`;

const MARCH = /* glsl */ `
/** o: the eye, in kpc from the galaxy's middle. d: the way it looks. Gives the light, and in a how much of what lies behind comes through. */
vec4 march(vec3 o, vec3 d, float jitter, float wide){
  const float R = 19.8, H = 3.6;
  // where the ray enters and leaves the round slab that holds the disc
  float dz = abs(d.z) < 1e-5 ? 1e-5 : d.z, za = (-H - o.z) / dz, zb = (H - o.z) / dz, a = max(dot(d.xy, d.xy), 1e-9), b = dot(o.xy, d.xy), q = b * b - a * (dot(o.xy, o.xy) - R * R);
  if (q <= 0.) return vec4(0., 0., 0., 1.);
  q = sqrt(q);
  float t0 = max(max(min(za, zb), (-b - q) / a), 0.), t1 = min(max(za, zb), (-b + q) / a), t = t0;
  if (t1 <= t0) return vec4(0., 0., 0., 1.);
  float side = length(d.xy); // a step straight down does not blur the map
  vec3 L = vec3(0.), T = vec3(1.);
  // deep in the disc the sky has to be as dark as ours: the photograph, taken at the Sun, says how bright a sky at such a height is
  vec3 deep = uInside > 0. ? textureLod(uDeep, vec2(asin(min(1., abs(d.z))) / 1.5707963, .5), 0.).rgb * uInside : vec3(0.);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = o + d * t; float h = abs(p.z - bend(p, length(p.xy)));
    // short steps close to the eye, close to the dark middle of the disc and in the bulge, long ones elsewhere
    float ds = min(min((.05 + .75 * h) / (abs(d.z) + .035), .045 + .17 * t), .55 + .6 * h) * uStride;
    ds = min(ds, .16 + .2 * length(p));
    ds = min(max(ds, (t1 - t) / float(STEPS - i) * .8), t1 - t + 1e-4);
    float at = t + ds * jitter; p = o + d * at;
    vec3 e; float k; medium(p, max(at * wide * .5, ds * .3 * side), e, k);
    // the stars close to the eye are drawn one by one: they must not also glow as fog
    e *= (.06 + .94 * smoothstep(.15, 1.5, at)) * uCore;
    e *= exp(uTrue > 0. ? mix(deep, correction(p), uTrue) : deep);
    vec3 x = max(REDDEN * (k * ds), 1e-3), through = exp(-x);
    L += T * e * ds * (1. - through) / x;
    T *= through; t += ds;
    if (t >= t1 || T.r < .004) break;
  }
  return vec4(L, dot(T, vec3(.3333)));
}`;

/** Where on the photograph a direction is: longitude 0 in the middle, growing to the left. */
const SPHERE = `vec2 sphere(vec3 d){ return vec2(.5 - atan(d.y, d.x) * .15915494309, .5 - asin(clamp(d.z, -1., 1.)) * .31830988618); }`;

// How many stars there are at a place, compared with the surroundings of the Sun; p in parsecs from the middle. The same in JavaScript below
const STARS = /* glsl */ `
uniform sampler2D uCount; uniform vec2 uUsual; uniform float uStars;
vec4 flatMap(vec2 p){ vec4 m = textureLod(uCount, vec2(p.x, -p.y) / ${(WIDE * 1000).toFixed(1)} + .5, 0.); return m * m * vec4(${TOP.map(v => v.toFixed(1)).join(', ')}); }
vec2 stars(vec3 p){
  vec4 m = flatMap(p.xy); float h = abs(p.z), r = length(p), ax = -p.x * .891 + p.y * .454, ay = p.x * .454 + p.y * .891;
  float bulge = 9. * exp(-1.4 * length(vec3(ax / 1050., ay / 520., p.z / 330.))), halo = .0016 * pow(max(r, 500.) / 8178., -3.4);
  return vec2(m.r / uUsual.x * (.86 * exp(-h / 280.) + .14 * exp(-h / 850.)) + bulge + halo, m.g / uUsual.y * exp(-h / 85.)); }
// what the catalogue of real stars has is not generated a second time: everything that looks bright enough from the Sun
bool hide(vec3 p, float m){ return m + 1.50515 * log2(max(dot(p + ${vec(MID.map(v => v * 1000))}, p + ${vec(MID.map(v => v * 1000))}), 1e-4)) - 5. < uStars; }
float dim(vec3 eye, vec3 p){ float a = 0.; vec3 d = p - eye; for (int i = 0; i < 3; i++) { vec3 q = eye + d * (float(i) + .5) / 3.; a += flatMap(q.xy).a * exp(-abs(q.z) / 95.); } return min(a * length(d) * .0021, 7.); }`;

export default {
  id: 'milkyway',
  name: 'Milky Way',
  async make(U) {
    const { THREE } = U,
      high = U.q.name === 'high',
      band = await picture(U, 'core/milkyway-band.webp'),
      toG = new THREE.Matrix3().set(...fromGal([1, 0, 0]), ...fromGal([0, 1, 0]), ...fromGal([0, 0, 1])), // our axes to galactic ones
      group = new THREE.Group(),
      uLight = { value: 1.9 }, // light units for the numbers in the photograph
      flat = { depthTest: false, depthWrite: false },
      shared = {
        uDisc: { value: null },
        uNoise: { value: null },
        uStride: { value: high ? 0.62 : 0.95 },
        uTrue: { value: 0 },
        uFix: { value: null },
        uDeep: { value: null },
        uInside: { value: 0 },
        uCore: { value: 1 },
        uEye: { value: new THREE.Vector3() },
        uWide: { value: 0.001 },
      },
      steps = { high: 72, medium: 40, low: 26 }[U.q.name];

    /* ---- the band, as seen from the Sun ---- */
    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: {
          a: { value: band },
          light: { value: null },
          hue: { value: null },
          k: { value: 0 },
          w: { value: 1 },
          toG: { value: toG },
          uLight,
        },
        vertexShader: `varying vec3 d; void main(){ d = transpose(mat3(viewMatrix)) * vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.);
          gl_Position = vec4(position.xy, 0., 1.); }`,
        fragmentShader: `uniform sampler2D a, light, hue; uniform float k, w, uLight; uniform mat3 toG; varying vec3 d; ${SPHERE} ${JOINED}
          void main(){ vec2 u = sphere(normalize(toG * d)), x = dFdx(u), y = dFdy(u);
            x.x -= floor(x.x + .5); y.x -= floor(y.x + .5); // no seam at longitude 180
            vec3 c = k < 1. ? textureGrad(a, u, x, y).rgb : vec3(0.); if (k > 0.) c = mix(c, joined(light, hue, u, x, y), k);
            gl_FragColor = vec4(c * c * (${BAND} * uLight * w), 1.); }`,
        blending: THREE.AdditiveBlending,
        transparent: true,
        ...flat,
      }),
    );
    sky.frustumCulled = false;
    sky.renderOrder = -30;
    group.add(sky);

    /* ---- the volume, drawn small and laid over the picture ---- */
    const buffer = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }),
      common = `precision highp sampler3D; uniform float uTrue, uStride, uInside, uCore; uniform sampler2D uFix, uDeep; ${SPHERE}
        vec3 correction(vec3 p){ return textureLod(uFix, sphere(normalize(p + ${vec(MID)} + 1e-5)), 0.).rgb; }
        ${MEDIUM} ${MARCH.replaceAll('STEPS', steps)}`,
      mist = fog(U, {
        part: high ? 2 : 3,
        order: -29,
        turn: toG,
        uniforms: { uEye: shared.uEye },
        draw(target) {
          const old = shared.uWide.value;
          shared.uWide.value = 2 / target.height;
          paint(U, volume, target);
          shared.uWide.value = old;
        },
        // what one sees lies in the disc, or, when one looks along it, some way off
        depth: `uniform vec3 uEye; float depth(vec3 d){ float t = abs(d.z) < 1e-4 ? 1e4 : -uEye.z / d.z, e = length(uEye); return t > 0. ? min(t, e + 8.) : e + 8.; }`,
      }),
      volume = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: Object.assign(shared, mist.uniforms),
        vertexShader: QUAD,
        fragmentShader: `${common} ${RAY} uniform vec3 uEye; uniform float uWide; out vec4 o; void main(){ o = march(uEye, ray(), first(), uWide); }`,
        ...flat,
      }),
      over = mist.mesh;
    group.add(over);

    /* ---- what is loaded after the first picture ---- */
    let ready = false,
      photo = null, // the sharper photograph, see split()
      disc = null, // what shared.uDisc shows
      fresh = false;
    const once = (material, target) => {
      paint(U, material, target);
      material.dispose();
    };
    async function more() {
      const n = U.q.name === 'low' ? 1024 : 2048,
        sheet = await picture(U, `milkyway/disc${n}.webp`, 'soon'),
        t = new THREE.WebGLRenderTarget(n, n, {
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
        });
      sheet.generateMipmaps = false;
      sheet.minFilter = THREE.LinearFilter;
      // four grey pictures in one file become the four colours of one
      once(
        new THREE.ShaderMaterial({
          uniforms: { a: { value: sheet } },
          vertexShader: FLAT,
          fragmentShader: `uniform sampler2D a; varying vec2 u; void main(){ vec2 q = clamp(u, vec2(${0.5 / n}), vec2(${1 - 0.5 / n})) * .5;
            gl_FragColor = vec4(texture2D(a, q).r, texture2D(a, q + vec2(.5, 0.)).r, texture2D(a, q + vec2(0., .5)).r, texture2D(a, q + .5).r); }`,
          ...flat,
        }),
        t,
      );
      sheet.dispose();
      disc = t;
      shared.uDisc.value = t.texture;
      people(t.texture);
      shared.uNoise.value = noiseBox(U);
      // how much the volume differs from the photograph, seen from the Sun: the logarithm of one over the other
      const wide = high ? 1024 : 512,
        fix = buffer(wide, wide / 2),
        own = buffer(wide, wide / 2);
      fix.texture.wrapS = THREE.RepeatWrapping;
      once(
        new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          uniforms: shared,
          vertexShader: QUAD,
          fragmentShader: `${common} in vec2 v; out vec4 o; void main(){ float l = -v.x * 3.14159265, b = -v.y * 1.57079633; vec3 d = vec3(cos(b) * cos(l), cos(b) * sin(l), sin(b));
            o = vec4(0.); for (int i = 0; i < 2; i++) o += .5 * march(-${vec(MID)}, d, (float(i) + .5) / 2., .006); }`,
          ...flat,
        }),
        own,
      );
      once(
        new THREE.ShaderMaterial({
          uniforms: { a: { value: own.texture }, b: { value: band }, uLight },
          vertexShader: FLAT,
          fragmentShader: `uniform sampler2D a, b; uniform float uLight; varying vec2 u;
            void main(){ vec3 c = textureLod(b, u, 1.).rgb; c = c * c * (${BAND} * uLight) + 2e-4; gl_FragColor = vec4(clamp(log(c / (texture2D(a, u).rgb + 2e-4)), -6., 3.), 1.); }`,
          ...flat,
        }),
        fix,
      );
      // the same as an average over all longitudes, for every height above the disc
      const deep = buffer(24, 1);
      once(
        new THREE.ShaderMaterial({
          uniforms: { a: { value: own.texture }, b: { value: band }, uLight },
          vertexShader: FLAT,
          fragmentShader: `uniform sampler2D a, b; uniform float uLight; varying vec2 u;
            void main(){ vec3 A = vec3(1e-3), B = vec3(1e-3); float h = u.x * .5;
              for (int i = 0; i < 48; i++) for (int k = 0; k < 2; k++) { vec2 q = vec2((float(i) + .5) / 48., k == 0 ? .5 + h : .5 - h); vec3 c = textureLod(b, q, 4.).rgb; A += c * c * ${BAND} * uLight; B += texture2D(a, q).rgb; }
              gl_FragColor = vec4(clamp(log(A / B), -4., .5), 1.); }`,
          ...flat,
        }),
        deep,
      );
      shared.uDeep.value = deep.texture;
      U.renderer.setRenderTarget(null);
      own.dispose();
      shared.uFix.value = fix.texture;
      ready = true;
      U.wake();
      // the sharper photograph comes last and fades in
      if (U.q.name !== 'low') await sharpen(U.f);
    }
    /** The photograph as wide as this screen can show it: so many of its dots lie all around the sky. */
    const wide = f => (U.q.tex >= 8192 && !U.q.phone && 2 * Math.PI * f.px > 4700 ? 8192 : 4096);
    async function sharpen(f) {
      const s = sky.material.uniforms,
        old = photo;
      photo = { w: 1e9 }; // only one at a time
      try {
        photo = await split(U, `milkyway/band${wide(f)}.webp`, 'soon');
      } catch (e) {
        if ((photo = old)) photo.w = 1e9; // the one that is there will do
        throw e;
      }
      s.light.value = photo.light;
      s.hue.value = photo.hue;
      old?.dispose();
      fresh = s.k.value < 1;
      U.wake();
    }
    /* ---- the generated stars ---- */
    let field = null;
    function people(disc) {
      // a small copy of the map, read back, so that JavaScript counts with the same numbers
      const n = 256,
        t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false }),
        data = new Uint8Array(n * n * 4);
      once(
        new THREE.ShaderMaterial({
          uniforms: { a: { value: disc } },
          vertexShader: FLAT,
          fragmentShader: `uniform sampler2D a; varying vec2 u; void main(){ gl_FragColor = textureLod(a, u, log2(float(textureSize(a, 0).x) / ${n}.)); }`,
          ...flat,
        }),
        t,
      );
      U.renderer.readRenderTargetPixels(t, 0, 0, n, n, data);
      U.renderer.setRenderTarget(null);
      t.dispose();
      const count = new THREE.DataTexture(data, n, n);
      count.minFilter = count.magFilter = THREE.LinearFilter;
      count.needsUpdate = true;
      const read = (x, y, c) => {
          const u = Math.min(n - 1.001, Math.max(0, (x / (WIDE * 1000) + 0.5) * n - 0.5)),
            v = Math.min(n - 1.001, Math.max(0, (0.5 - y / (WIDE * 1000)) * n - 0.5)),
            i = Math.floor(u),
            j = Math.floor(v),
            a = (k, l) => data[((j + l) * n + i + k) * 4 + c] / 255,
            s = u - i,
            w = v - j,
            m = (a(0, 0) * (1 - s) + a(1, 0) * s) * (1 - w) + (a(0, 1) * (1 - s) + a(1, 1) * s) * w;
          return m * m * TOP[c];
        },
        usual = [0, 1].map(c => {
          let s = 0;
          for (let i = 0; i < 360; i++) s += read(8178 * Math.cos(i / 57.3), 8178 * Math.sin(i / 57.3), c) / 360;
          return s;
        }),
        uStars = { value: 9 },
        m1 = MID.map(v => v * 1000),
        fromSun = (x, y, z) => Math.hypot(x + m1[0], y + m1[1], z + m1[2]);
      field = swarm(U, {
        id: 'mw',
        name: 'the Milky Way',
        anchor: U.anchor('milkyway', CENTRE),
        axes: toG.clone().transpose(),
        uniforms: { uCount: { value: count }, uUsual: { value: new THREE.Vector2(...usual) }, uStars },
        density: STARS,
        dim: ' ',
        hide: ' ',
        dens(x, y, z) {
          const h = Math.abs(z),
            ax = -x * 0.891 + y * 0.454,
            ay = x * 0.454 + y * 0.891,
            bulge = 9 * Math.exp(-1.4 * Math.hypot(ax / 1050, ay / 520, z / 330)),
            halo = 0.0016 * (Math.max(Math.hypot(x, y, z), 500) / 8178) ** -3.4;
          return [
            (read(x, y, 0) / usual[0]) * (0.86 * Math.exp(-h / 280) + 0.14 * Math.exp(-h / 850)) + bulge + halo,
            (read(x, y, 1) / usual[1]) * Math.exp(-h / 85),
          ];
        },
        gone: (x, y, z, m) => m + 5 * Math.log10(Math.max(0.01, fromSun(x, y, z))) - 5 < uStars.value,
        // close to the Sun all that can be seen is in the catalogue
        idle(e, s) {
          uStars.value = U.starLimit || 9;
          const seen = m => 10 ** ((uStars.value + 5 - m) / 5);
          return !s.whole && fromSun(...e) < seen(s.to) - s.r * 10 ** ((s.from - s.to) / 5);
        },
      });
      group.add(field.mid);
      U.items.source({ find: id => field.find(id) });
      U.wake();
    }
    /** Four files with twice as many points across, fetched when one is on the way out and the device can show them. */
    let finer = high && U.q.tex >= 4096 ? 0 : 2; // 0: not yet, 1: under way, 2: done or not wanted
    async function fine() {
      finer = 1;
      const t = new THREE.WebGLRenderTarget(4096, 4096, {
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
        }),
        m = new THREE.ShaderMaterial({
          uniforms: { a: { value: null }, to: { value: new THREE.Vector4() } },
          vertexShader: FLAT,
          fragmentShader:
            'uniform sampler2D a; uniform vec4 to; varying vec2 u; void main(){ gl_FragColor = to * texture2D(a, u).r; }',
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
          transparent: true,
          ...flat,
        });
      let i = 0;
      for (const part of ['old', 'young', 'gas', 'dust']) {
        const a = await picture(U, `milkyway/disc-${part}.webp`);
        a.generateMipmaps = false;
        a.minFilter = THREE.LinearFilter;
        m.uniforms.a.value = a;
        m.uniforms.to.value.set(0, 0, 0, 0).setComponent(i++, 1);
        if (i === 1) {
          U.renderer.setRenderTarget(t);
          U.renderer.setClearColor(0, 0);
          U.renderer.clear(true, false, false);
        }
        paint(U, m, t);
        U.renderer.setRenderTarget(null);
        a.dispose();
        await new Promise(r => setTimeout(r, 60)); // one large picture at a time, so that the flight does not stutter
      }
      m.dispose();
      change(t);
      finer = 2;
      U.wake();
    }
    function change(to) {
      shared.uDisc.value = to.texture;
      disc.dispose();
      disc = to;
    }
    /** It takes 90 MB. Who has been at home again for a while has the half as fine one. */
    const outside = U.passing(300e3, () => {
      const n = 2048,
        t = new THREE.WebGLRenderTarget(n, n, {
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
        });
      if (finer !== 2 || disc.width <= n) return;
      once(
        new THREE.ShaderMaterial({
          uniforms: { a: { value: disc.texture } },
          vertexShader: FLAT,
          fragmentShader: 'uniform sampler2D a; varying vec2 u; void main(){ gl_FragColor = textureLod(a, u, 1.); }',
          ...flat,
        }),
        t,
      );
      U.renderer.setRenderTarget(null);
      change(t);
      finer = 0;
    });
    U.later = [...(U.later || []), more().catch(e => console.error('universe milky way', e))];

    /* ---- the item ---- */
    const middle = place(U.anchor('milkyway', CENTRE)),
      item = {
        id: 'milkyway',
        name: 'Milky Way',
        also: ['Our galaxy', 'The Galaxy', 'Via Lactea'],
        kind: 'galaxy',
        rank: 96,
        at: () => middle,
        r: 16000 * PC,
        view: 42000 * PC,
        from: fromGal([-0.62, -0.25, 0.74]),
        up: fromGal([0, 0, 1]),
        colour: '#e8dcc6',
        text: 'Our own galaxy: a disc with a bar in its middle and arms around it, with 100 to 400 thousand million stars. The Sun is about half way out.',
        facts: [
          ['Width', 'about 100,000 light years'],
          ['Stars', '100 to 400 thousand million'],
          ['From the Sun to the middle', '26,700 light years'],
          ['One turn at the Sun', 'about 230 million years'],
        ],
        made: 'Nobody has seen the Milky Way from outside. The bar and the arms lie where they are measured; the far side and the fine detail are generated.',
        links: [['NASA', 'https://science.nasa.gov/resource/the-milky-way-galaxy/']],
      };
    U.items.kind('galaxy', 'Galaxies', 60);
    U.items.add(item);
    U.items.kind('part', 'Parts of the Milky Way', 55);
    const parts = PARTS.map(p => {
        const [id, name, also, mid, r, rank, text, lines, view] = p,
          at = fromGal(mid.map((v, k) => v + MID[k] * 1000)),
          pl = place(U.anchor('milkyway:' + id, at));
        let drawn = null;
        return {
          id: 'milkyway:' + id,
          name,
          also,
          kind: 'part',
          rank,
          at: () => pl,
          r: r * PC,
          // on a phone held upright the picture is narrow
          get view() {
            return (view || r * 3.2) * PC * (U.w < U.h ? 1.75 : 1);
          },
          from:
            id === 'wave'
              ? fromGal([-0.86, 0.43, 0.28])
              : ['fermi', 'magstream', 'sagstream'].includes(id)
                ? fromGal([-0.35, -0.9, 0.22])
                : item.from,
          up: item.up,
          colour: '#d8c8ff',
          text,
          facts: FACTS[id],
          // it has no edge that one could see: it keeps its outline and its name while it is chosen
          area: lines ? 'line' : 'ball',
          get lines() {
            return (drawn ??= linesOf(p));
          },
          made: lines
            ? 'The bright line shows where it runs. It is drawn only for this, in space there is no line.'
            : 'The ring shows how large it is. In space there is no ring, and it has no sharp edge.',
          pc: r,
          rel: [0, 0, 0],
        };
      }),
      line = strokes(U);
    group.add(line.mesh);
    let shown = null, // the part whose line is drawn, and how much of it
      on = 0;
    U.items.add(parts);

    const away = [0, 0, 0];
    return {
      fog: mist, // for measuring
      mid: group,
      ready: () => ready,
      /** The generated stars closest to the camera, for the stars part: it gives them their bodies. */
      closest: n => (field ? field.nearest(n) : []),
      field: () => field,
      update(f) {
        const s = sky.material.uniforms;
        field?.update();
        // the chosen part gets its line, and all the rest of the galaxy steps back
        const want = parts.find(p => p === U.chosen) || null,
          goal = want && (!shown || shown === want) ? 1 : 0;
        if (want && !on) shown = want;
        on += (goal - on) * Math.min(1, f.dt * 4);
        if (Math.abs(goal - on) < 0.01) on = goal;
        else U.wake(200);
        if (!on) {
          if (shown && shown !== want) U.wake(200); // now it is the turn of the next one
          shown = null;
        }
        line.draw(shown?.at(), shown?.lines, on, PC, (shown?.view || 1) / PC);
        if (photo?.w < wide(f) && sky.visible) sharpen(f).catch(e => console.warn('universe band', e.message));
        if (fresh) {
          s.k.value = Math.min(1, s.k.value + f.dt / 1.2);
          if (s.k.value === 1) {
            fresh = false;
            s.a.value = null;
            band.dispose();
          }
          U.wake(200);
        }
        const at = U.cam.at,
          p = toGal([0, 1, 2].map(i => at.a.at[i] + at.p[i] / PC)),
          sun = Math.max(1e-9, Math.hypot(...p)), // parsecs from the Sun
          // the photograph is right as long as nothing in it could have moved: a few parsecs
          w = ready ? ramp(6, 60, sun) : 0;
        s.w.value = 1 - w;
        sky.visible = w < 1;
        over.visible = w > 0;
        if (!over.visible) return;
        over.material.uniforms.w.value = w * (1 - 0.5 * on);
        if (sun > 300) outside();
        if (!finer && sun > 300) U.finer = fine().catch(e => console.error('universe milky way', e));
        shared.uTrue.value = 1 - ramp(Math.log(200), Math.log(2500), Math.log(sun));
        const up = Math.abs(p[2] / 1000 - MID[2]),
          out = Math.hypot(p[0] / 1000 - MID[0], p[1] / 1000);
        shared.uInside.value = (1 - ramp(0.5, 3, up)) * (1 - ramp(13, 19, out));
        // and the closer to the crowded middle one is, the more of its light comes from single stars
        shared.uCore.value = 0.32 + 0.68 * ramp(0.4, 4.5, Math.hypot(out, up));
        const e = shared.uEye.value,
          gone = [p[0] / 1000 - MID[0] - e.x, p[1] / 1000 - MID[1] - e.y, p[2] / 1000 - MID[2] - e.z];
        e.set(p[0] / 1000 - MID[0], p[1] / 1000 - MID[1], p[2] / 1000 - MID[2]);
        // close to the disc a small step moves the picture more
        if (!mist.start(f, gone, Math.max(0.02, Math.abs(e.z), Math.hypot(e.x, e.y) - 16))) return;
        shared.uWide.value = (2 * Math.tan((U.cam.fov * Math.PI) / 360)) / mist.low.height;
        paint(U, volume, mist.low);
        mist.finish();
      },
      /** How much of the line of the chosen part is drawn, 0 to 1. */
      line: () => (line.mesh.visible ? on : 0),
      labels(f, add) {
        U.rel(middle, away);
        const pc = Math.hypot(...away) / PC;
        if (pc > 2.5e4) add(item, pc > 3e6 ? 70 : 92, away);
        // the parts have names only while one sees them as a whole, neither from inside nor from very far away
        if (pc < 1.2e5)
          for (const p of parts) {
            U.rel(p.at(), p.rel);
            const d = Math.hypot(p.rel[0], p.rel[1], p.rel[2]) / PC,
              w = p.rank * Math.min(1, Math.max(0, (d / p.pc - 0.9) * 1.2)) * Math.min(1, Math.max(0, 1.6 - d / (p.pc * 18)));
            if (w > 8) add(p, w, p.rel);
          }
      },
    };
  },
};
