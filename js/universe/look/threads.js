// The threads of the cosmic web as a soft glow: how closely matter is packed, looked through step by step.
// The numbers come from scripts/universe/galaxies-web.py: two boxes around us and one that repeats for everything further out.
import { MPC } from '../space.js';

/** Radius in megaparsecs of all that can be seen: the oldest light comes from there. */
export const EDGE = 13880;
const SIDE = 256,
  BOXES = [
    ['near', 512],
    ['wide', 2048],
    ['far', 800],
  ];

export function threads(U) {
  const { THREE } = U,
    fine = U.q.lots >= 1,
    n = fine ? SIDE : SIDE / 2,
    maps = {},
    mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        near: { value: null },
        wide: { value: null },
        tile: { value: null },
        uCam: { value: new THREE.Vector3() },
        uTurn: { value: new THREE.Matrix3() },
        uView: { value: new THREE.Vector2(1, 1) },
        uReach: { value: 200 }, // how deep one looks, in megaparsecs
        uGlow: { value: 1 },
        uSeed: { value: 0 },
      },
      defines: { STEPS: { low: 28, medium: 44, high: 88 }[U.q.name], CELLS: n.toFixed(1) },
      vertexShader: `out vec2 vQ; void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `precision highp float; precision highp sampler3D;
        uniform sampler3D near, wide, tile; uniform vec3 uCam; uniform mat3 uTurn; uniform vec2 uView; uniform float uReach, uGlow, uSeed;
        in vec2 vQ; out vec4 outC;
        const mat3 TURN = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);
        float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        /* how much a place glows (0 empty, 1 the middle of a great cluster); s: how coarse, in megaparsecs */
        float matter(vec3 p, float s){
          vec3 a = abs(p); float m = max(a.x, max(a.y, a.z)), v = 0., w = 1. - smoothstep(760., 1000., m), k = 1. - smoothstep(190., 250., m);
          if (w < 1.) {
            float l = max(0., log2(s * CELLS / ${BOXES[2][1]}.));
            v = textureLod(tile, p / ${BOXES[2][1]}., l).r;
            // the same box again and again would show as a pattern: another turn of it, much larger, makes some places richer and others poorer
            v *= .7 + 4. * textureLod(tile, TURN * p / 5130., max(1., l - 2.7)).r;
          }
          if (w > 0.) {
            float u = textureLod(wide, p / ${BOXES[1][1]}. + .5, max(0., log2(s * CELLS / ${BOXES[1][1]}.))).r;
            if (k > 0.) u = mix(u, textureLod(near, p / ${BOXES[0][1]}. + .5, max(0., log2(s * CELLS / ${BOXES[0][1]}.))).r, k);
            v = mix(v, u, w);
          }
          return v;
        }
        /* a thread seen from close by is itself made of thinner ones */
        float finer(vec3 p, float s, float t){
          float f = 1. - smoothstep(60., 420., t); if (f <= 0.) return 1.;
          return mix(1., .28 + 3.4 * textureLod(tile, TURN * p / 97., max(0., log2(s * CELLS / 97.))).r + 2.2 * textureLod(tile, p.zxy / 236., max(0., log2(s * CELLS / 236.))).r, f);
        }
        void main(){
          vec3 dir = normalize(uTurn * vec3(vQ * uView, -1.));
          float b = dot(uCam, dir), c = dot(uCam, uCam) - ${(EDGE * EDGE).toFixed(1)}, h = b * b - c;
          outC = vec4(0.); if (h <= 0.) return;
          h = sqrt(h); float a = max(0., -b - h), z = min(a + uReach * 5., -b + h); if (z <= a) return;
          float j = hash(gl_FragCoord.xy + uSeed), was = a, clear = 1.; vec3 sum = vec3(0.);
          for (int i = 0; i < STEPS; i++) {
            float x = (float(i) + j) / float(STEPS), t = a + (z - a) * x * (.25 + .75 * x), dt = t - was; was = t;
            float s = max(dt * .28, t * .0025), e = matter(uCam + dir * t, s); if (e < .004) continue;
            e *= finer(uCam + dir * t, s, t - a);
            // thin veils are blue, threads are violet, the knots where they meet are as golden as the old galaxies in them
            vec3 col = mix(mix(vec3(.13, .27, 1.), vec3(.60, .38, .95), smoothstep(.04, .3, e)), vec3(1., .78, .62), smoothstep(.3, .8, e));
            float g = pow(e, mix(1.9, 1.15, smoothstep(8., 90., s))) * 2.6 * dt / uReach, from = a > 0. ? 1. : smoothstep(.02, .4, t / uReach);
            sum += col * g * clear * exp(-(t - a) / uReach) * from;
            clear *= exp(-g * 2.2);
          }
          outC = vec4(sum * uGlow, 1.);
        }`,
    }),
    show = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      uniforms: { a: { value: null }, one: { value: new THREE.Vector2() } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`,
      // four looks around each place take the grain out that the uneven steps leave
      fragmentShader: `uniform sampler2D a; uniform vec2 one; varying vec2 vUv;
        void main(){ vec3 c = vec3(0.);
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); c += texture2D(a, vUv + o * one).rgb * exp(-.55 * dot(o, o)); }
          gl_FragColor = vec4(c / 4.61, 1.); }`,
    }),
    sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), show),
    last = new Float64Array(12);
  sheet.frustumCulled = false;
  sheet.renderOrder = -10;
  sheet.visible = false;
  let target = null,
    asked = false,
    ready = 0,
    since = 0;

  /** One box of numbers for the graphics card. Smaller machines get every second number of it. */
  async function box(name) {
    const b = new Uint8Array(await U.load(`galaxies/web-${name}.bin.gz`)),
      row = SIDE * SIDE;
    // what is written is the density (each layer as the difference to the last). What is looked at is how much it glows, since the
    // smaller copies for the distance are averages, and an average of light is right where one of density would hide all threads
    const glow = Uint8Array.from({ length: 256 }, (_, v) => 255 * Math.max(0, (v / 255 - 0.17) / 0.83) ** 0.85);
    for (let i = row; i < b.length; i++) b[i] += b[i - row];
    for (let i = 0; i < b.length; i++) b[i] = glow[b[i]];
    let d = b;
    if (!fine) {
      d = new Uint8Array(n * n * n);
      for (let z = 0, i = 0; z < n; z++)
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++, i++) {
            const o = (z * row + y * SIDE + x) * 2;
            d[i] =
              (b[o] +
                b[o + 1] +
                b[o + SIDE] +
                b[o + SIDE + 1] +
                b[o + row] +
                b[o + row + 1] +
                b[o + row + SIDE] +
                b[o + row + SIDE + 1]) >>
              3;
          }
    }
    const t = new THREE.Data3DTexture(d, n, n, n);
    t.format = THREE.RedFormat;
    t.type = THREE.UnsignedByteType;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = name === 'far' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = true;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    maps[name] = t;
    U.renderer.initTexture(t);
  }
  async function load() {
    asked = true;
    try {
      for (const [name] of BOXES) await box(name);
      mat.uniforms.near.value = maps.near;
      mat.uniforms.wide.value = maps.wide;
      mat.uniforms.tile.value = maps.far;
      ready = 1;
      since = performance.now();
      U.wake();
    } catch {
      setTimeout(() => (asked = false), 20000);
    }
  }
  return {
    mesh: sheet,
    /** cam: place of the camera in megaparsecs. glow: strength. reach: how deep one looks. */
    draw(f, cam, glow, reach) {
      if (glow > 0 && !asked) load();
      if (!ready || glow <= 0.002) {
        sheet.visible = false;
        since = f.now;
        return;
      }
      const come = Math.min(1, 0.02 + (f.now - since) / 1500);
      if (come < 1) U.wake(200);
      sheet.visible = true;
      const share = U.q.name === 'high' ? 0.4 : 0.3,
        w = Math.max(2, Math.round(f.w * share)),
        h = Math.max(2, Math.round(f.h * share)),
        u = mat.uniforms,
        q = U.cam.q,
        now = [cam[0], cam[1], cam[2], q.x, q.y, q.z, q.w, w, h, glow * come, reach, U.cam.fov];
      // standing still, the last picture is as good as a new one
      if (now.every((v, i) => Math.abs(v - last[i]) <= 1e-7 * Math.abs(v))) return;
      last.set(now);
      if (!target || target.width !== w || target.height !== h) {
        target?.dispose();
        target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
        show.uniforms.a.value = target.texture;
        show.uniforms.one.value.set(1 / w, 1 / h);
      }
      const t = Math.tan((U.cam.fov * Math.PI) / 360);
      u.uCam.value.set(cam[0], cam[1], cam[2]);
      u.uTurn.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
      u.uView.value.set((t * f.w) / f.h, t);
      u.uReach.value = reach;
      u.uGlow.value = glow * come;
      U.post.run(mat, target);
    },
    /** Distance in kilometres. */
    edge: EDGE * MPC,
  };
}
