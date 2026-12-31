// The threads of the cosmic web as a soft glow: how closely matter is packed, looked through step by step.
// The numbers come from scripts/universe/galaxies-web.py: two boxes around us and one that repeats for everything further out.
import { MPC } from '../space.js';

/** Radius in megaparsecs of all that can be seen: the oldest light comes from there. */
export const EDGE = 13880;
const SIDE = 256,
  // what the surveys found around us, and a computed universe that repeats itself. Both have the same width and the same cells
  BOXES = ['near', 'far'],
  WIDE = 800;

export function threads(U) {
  const { THREE } = U,
    maps = {},
    mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        near: { value: null },
        tile: { value: null },
        uCam: { value: new THREE.Vector3() },
        uTurn: { value: new THREE.Matrix3() },
        uView: { value: new THREE.Vector2(1, 1) },
        uReach: { value: 500 }, // how far away the threads are that glow, in megaparsecs
        uGlow: { value: 1 },
      },
      defines: { STEPS: { low: 24, medium: 30, high: 44 }[U.q.name], CELLS: SIDE.toFixed(1) },
      vertexShader: `out vec2 vQ; void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `precision highp float; precision highp sampler3D;
        uniform sampler3D near, tile; uniform vec3 uCam; uniform mat3 uTurn; uniform vec2 uView; uniform float uReach, uGlow;
        in vec2 vQ; out vec4 outC;
        const mat3 TURN = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);
        float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        /* how much a place glows (0 empty, 1 the middle of a great cluster); s: how coarse, in megaparsecs */
        float matter(vec3 p, float s){
          vec3 a = abs(p); float m = max(a.x, max(a.y, a.z)), v = 0., w = 1. - smoothstep(300., 390., m), l = max(0., log2(s * CELLS / ${WIDE}.));
          if (w < 1.) {
            v = textureLod(tile, p / ${WIDE}., l).r;
            // the same box again and again would show as a pattern: another turn of it, much larger, makes some places richer and others poorer
            v *= mix(1., .82 + 2.2 * textureLod(tile, TURN * p / 5130., max(1., l - 2.7)).r, smoothstep(300., 700., m));
          }
          if (w > 0.) v = mix(v, textureLod(near, p / ${WIDE}. + .5, l).r, w);
          return v;
        }
        void main(){
          vec3 dir = normalize(uTurn * vec3(vQ * uView, -1.));
          float b = dot(uCam, dir), c = dot(uCam, uCam) - ${(EDGE * EDGE).toFixed(1)}, h = b * b - c;
          outC = vec4(0.); if (h <= 0.) return;
          h = sqrt(h); float a = max(0., -b - h), z = -b + h, j = hash(gl_FragCoord.xy); vec3 sum = vec3(0.);
          // Threads glow in a thin layer at one distance, and faintly in a second one behind it. All of them together would be a haze.
          for (int k = 0; k < 2; k++) {
            float R = k == 0 ? uReach : uReach * 1.75, wide = R * (k == 0 ? .055 : .044), n = float(k == 0 ? STEPS : STEPS / 2), dt = wide * 4.2 / n;
            for (float i = 0.; i < n; i++) {
              float q = ((i + j) / n * 2. - 1.) * 2.1, t = a + R + wide * q; if (t > z) break;
              float e = matter(uCam + dir * t, max(dt * .3, t * .0025)); if (e < .01) continue;
              // threads are as blue as the young galaxies along them, the knots where they meet as golden as the old ones in there
              vec3 col = mix(vec3(.12, .27, .95), vec3(.44, .56, 1.), smoothstep(.1, .5, e));
              if (k == 0) col = mix(col, vec3(1.15, .76, .44), smoothstep(.33, .7, e));
              sum += col * pow(e, 1.8) * exp(-q * q) / n * (k == 0 ? 1.76 : .53);
            }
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

  /** One box of numbers for the graphics card. */
  async function box(name) {
    const b = new Uint8Array(await U.load(`galaxies/web-${name}.bin.gz`)),
      row = SIDE * SIDE;
    // what is written is the density (each layer as the difference to the last). What is looked at is how much it glows, since the
    // smaller copies for the distance are averages, and an average of light is right where one of density would hide all threads
    const glow = Uint8Array.from({ length: 256 }, (_, v) => 255 * Math.max(0, (v / 255 - 0.17) / 0.83) ** 0.85);
    for (let i = row; i < b.length; i++) b[i] += b[i - row];
    for (let i = 0; i < b.length; i++) b[i] = glow[b[i]];
    const t = new THREE.Data3DTexture(b, SIDE, SIDE, SIDE);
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
      for (const name of BOXES) await box(name);
      mat.uniforms.near.value = maps.near;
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
    /** cam: place of the camera in megaparsecs. glow: strength. reach: how far away the threads are that glow. */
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
