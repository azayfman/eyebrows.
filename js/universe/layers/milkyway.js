// The Milky Way: the band in the sky as it really looks from the Sun, and the barred spiral that it becomes when one leaves.
//
// Close to the Sun the picture is a photograph (made of the light of more than a thousand million stars that ESA's Gaia measured).
// Everywhere else it is a volume: a map of the disc seen from above gives the light of old and young stars, glowing gas and dust,
// each with its own thickness, and a ray is followed through it. On the way from one to the other the volume is corrected in every
// direction from the Sun so that it looks exactly like the photograph there; the correction fades as one gets further away.
import { noiseBox, paint, picture } from '../look/cloud.js';
import { CENTRE, PC, fromGal, place, toGal } from '../space.js';

const WIDE = 40, // kiloparsecs from edge to edge of the map of the disc
  MID = [8.178, 0, -0.0208], // the galaxy's middle from the Sun, on galactic axes, in kiloparsecs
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
const vec3 REDDEN = vec3(.74, 1., 1.38); // dust takes more of the blue light than of the red
float bend(vec3 p, float r){ return r < 9. ? 0. : .055 * pow(r - 9., 1.35) * (p.y * .954 + p.x * .3) / r; } // the disc is bent up on one side
void medium(vec3 p, float foot, out vec3 light, out float dust){
  float r = length(p.xy), z = p.z - bend(p, r), h = abs(z), n = float(textureSize(uNoise, 0).x);
  vec4 m = vec4(0.);
  if (r < 19.8 && h < 4.) { m = textureLod(uDisc, vec2(p.x, -p.y) / ${WIDE.toFixed(1)} + .5, log2(max(foot, 1e-4) * float(textureSize(uDisc, 0).x) / ${WIDE.toFixed(1)})); m *= m * vec4(3.2, 3., 2., 4.); }
  float flare = 1. + r * r * .006;
  // threads and gaps that the flat map cannot have
  float near = 1. - smoothstep(.15, .6, foot);
  vec3 q = vec3(p.xy, z * 1.5);
  vec4 a = textureLod(uNoise, q * .62, log2(max(foot * .62 * n, 1e-3))), b = textureLod(uNoise, q * 3.1 + .31, log2(max(foot * 3.1 * n, 1e-3)));
  float turb = (a.r - .5) * 2., th = mix(.36, a.g, near) * mix(.36, b.g, near) * 7.7;
  h = abs(z + turb * .05 * near);
  float thin = exp(-h / (.28 * flare)) / (.56 * flare), thick = exp(-h / (.85 * flare)) / (1.7 * flare);
  float d1 = exp(-h / (.085 * flare)) / (.17 * flare), d2 = exp(-h / (.2 * flare)) / (.4 * flare);
  light = vec3(1., .83, .64) * (m.r * .062 * (thin * .86 + thick * .14))
        + vec3(.58, .77, 1.) * (m.g * .07 * d1 * (1. + .8 * turb * near))
        + vec3(1., .26, .36) * (m.b * .12 * d1 * (1. + turb * near));
  dust = m.a * .62 * (d1 * mix(1., .25 + th, .85) * .8 + d2 * .12 * th * th);
  // the bar, thick as a peanut in its inner half, 27 degrees from the line to the Sun
  vec2 u = vec2(-p.x * .891 + p.y * .454, p.x * .454 + p.y * .891);
  float ax = abs(u.x), ay = abs(u.y), az = abs(p.z), puff = .24 + .16 * exp(-pow((ax - 1.1) / .7, 2.));
  float inner = pow(pow(ax * ax / 1.1 + ay * ay / .27, 1.5) + pow(az / puff, 3.), .3333);
  float bar = exp(-pow(ax / 4.1, 4.) - pow(ay / .55, 2.) - az / .2);
  light += vec3(1., .70, .42) * (.95 * exp(-inner * 1.55) + .105 * bar);
  float core = length(p) + .012; light += vec3(1., .78, .55) * (.012 / (core * core) * exp(-core / .12));
  // the halo: old stars far above and below
  light += vec3(1., .86, .72) * .0055 * pow(1. + length(vec3(p.xy, p.z * 1.5)) / 1.4, -3.3);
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
  vec3 L = vec3(0.), T = vec3(1.);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = o + d * t; float h = abs(p.z - bend(p, length(p.xy)));
    // short steps close to the eye, close to the dark middle of the disc and in the bulge, long ones elsewhere
    float ds = min(min((.05 + .75 * h) / (abs(d.z) + .035), .045 + .17 * t), .55 + .6 * h) * uStride;
    ds = min(ds, .16 + .2 * length(p));
    ds = min(max(ds, (t1 - t) / float(STEPS - i) * .8), t1 - t + 1e-4);
    float at = t + ds * jitter; p = o + d * at;
    vec3 e; float k; medium(p, max(at * wide, ds * .3), e, k);
    if (uTrue > 0.) e *= exp(uTrue * correction(p));
    vec3 x = max(REDDEN * (k * ds), 1e-3), through = exp(-x);
    L += T * e * ds * (1. - through) / x;
    T *= through; t += ds;
    if (t >= t1 || T.r < .004) break;
  }
  return vec4(L, dot(T, vec3(.3333)));
}`;

/** Where on the photograph a direction is: longitude 0 in the middle, growing to the left. */
const SPHERE = `vec2 sphere(vec3 d){ return vec2(.5 - atan(d.y, d.x) * .15915494309, .5 - asin(clamp(d.z, -1., 1.)) * .31830988618); }`;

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
        uEye: { value: new THREE.Vector3() },
        uWide: { value: 0.001 },
        uRay: { value: new THREE.Matrix3() },
      },
      steps = { high: 72, medium: 40, low: 26 }[U.q.name];

    /* ---- the band, as seen from the Sun ---- */
    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { a: { value: band }, b: { value: band }, k: { value: 0 }, w: { value: 1 }, toG: { value: toG }, uLight },
        vertexShader: `varying vec3 d; void main(){ d = transpose(mat3(viewMatrix)) * vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.);
          gl_Position = vec4(position.xy, 0., 1.); }`,
        fragmentShader: `uniform sampler2D a, b; uniform float k, w, uLight; uniform mat3 toG; varying vec3 d; ${SPHERE}
          void main(){ vec2 u = sphere(normalize(toG * d)), x = dFdx(u), y = dFdy(u);
            x.x -= floor(x.x + .5); y.x -= floor(y.x + .5); // no seam at longitude 180
            vec3 c = textureGrad(a, u, x, y).rgb; if (k > 0.) c = mix(c, textureGrad(b, u, x, y).rgb, k);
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
      small = buffer(4, 4),
      common = `precision highp sampler3D; uniform float uTrue, uStride; uniform sampler2D uFix; ${SPHERE}
        vec3 correction(vec3 p){ return textureLod(uFix, sphere(normalize(p + ${vec(MID)} + 1e-5)), 0.).rgb; }
        ${MEDIUM} ${MARCH.replaceAll('STEPS', steps)}`,
      volume = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: shared,
        vertexShader: QUAD,
        fragmentShader: `${common} uniform vec3 uEye; uniform mat3 uRay; uniform float uWide; in vec2 v; out vec4 o;
          float two(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
          void main(){ vec2 g = gl_FragCoord.xy; o = march(uEye, normalize(uRay * vec3(v, 1.)), two(.5 * g) * .25 + two(g) + .03125, uWide); }`,
        ...flat,
      }),
      over = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          uniforms: { a: { value: small.texture }, px: { value: new THREE.Vector2() }, w: { value: 0 } },
          vertexShader: FLAT,
          // sixteen neighbours have sixteen different starting points: their middle has no steps in it
          fragmentShader: `uniform sampler2D a; uniform vec2 px; uniform float w; varying vec2 u;
            void main(){ vec4 c = .25 * (texture2D(a, u + px * vec2(-1., -1.)) + texture2D(a, u + px * vec2(1., -1.)) + texture2D(a, u + px * vec2(-1., 1.)) + texture2D(a, u + px * vec2(1., 1.)));
              gl_FragColor = vec4(c.rgb * w, mix(1., c.a, w)); }`,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.SrcAlphaFactor,
          transparent: true,
          ...flat,
        }),
      );
    over.frustumCulled = false;
    over.renderOrder = -29;
    over.visible = false;
    group.add(over);

    /* ---- what is loaded after the first picture ---- */
    let ready = false,
      fresh = false;
    const once = (material, target) => {
      paint(U, material, target);
      material.dispose();
    };
    async function more() {
      const n = U.q.name === 'low' ? 1024 : 2048,
        sheet = await picture(U, `milkyway/disc${n}.webp`),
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
      shared.uDisc.value = t.texture;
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
      U.renderer.setRenderTarget(null);
      own.dispose();
      shared.uFix.value = fix.texture;
      ready = true;
      U.wake();
      // the sharper photograph comes last and fades in
      if (U.q.name !== 'low') {
        sky.material.uniforms.b.value = await picture(U, `milkyway/band${U.q.tex >= 8192 && !U.q.phone ? 8192 : 4096}.webp`);
        fresh = true;
        U.wake();
      }
    }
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

    const g = new THREE.Matrix4(),
      cols = new THREE.Matrix3(),
      away = [0, 0, 0];
    return {
      mid: group,
      ready: () => ready,
      update(f) {
        const s = sky.material.uniforms;
        if (fresh) {
          s.k.value = Math.min(1, s.k.value + f.dt / 1.2);
          if (s.k.value === 1) {
            s.a.value = s.b.value;
            s.k.value = 0;
            fresh = false;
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
        over.material.uniforms.w.value = w;
        shared.uTrue.value = 1 - ramp(Math.log(200), Math.log(2500), Math.log(sun));
        // half the size; a phone gets a third
        const part = high ? 2 : 3,
          bw = Math.ceil(f.w / part),
          bh = Math.ceil(f.h / part);
        if (small.width !== bw || small.height !== bh) {
          small.setSize(bw, bh);
          over.material.uniforms.px.value.set(1 / bw, 1 / bh);
        }
        // the corners of the picture as directions on galactic axes
        const tan = Math.tan((U.cam.fov * Math.PI) / 360),
          m = cols.setFromMatrix4(g.makeRotationFromQuaternion(U.cam.q)).premultiply(toG).elements,
          ray = shared.uRay.value.elements;
        for (let i = 0; i < 3; i++) {
          ray[i] = m[i] * tan * (f.w / f.h);
          ray[3 + i] = m[3 + i] * tan;
          ray[6 + i] = -m[6 + i];
        }
        shared.uEye.value.set(p[0] / 1000 - MID[0], p[1] / 1000 - MID[1], p[2] / 1000 - MID[2]);
        shared.uWide.value = (2 * tan) / bh;
        paint(U, volume, small);
        U.renderer.setRenderTarget(null);
      },
      labels(f, add) {
        U.rel(middle, away);
        const pc = Math.hypot(...away) / PC;
        if (pc > 2.5e4) add(item, pc > 3e6 ? 70 : 92, away);
      },
    };
  },
};
