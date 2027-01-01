// The threads of the cosmic web as a soft glow: how closely matter is packed, looked through step by step.
// The numbers come from scripts/universe/galaxies-web.py: two boxes around us and one that repeats for everything further out.
import { MPC } from '../space.js';
import { hidden } from './cloud.js';
import { CHOSEN } from './galaxy.js';

/** Radius in megaparsecs of all that can be seen: the oldest light comes from there. */
export const EDGE = 13880;
// numbers along the side of a box, and how much weaker the threads would get by it: a phone and those who save data get smaller boxes
const BOX = { 256: 1, 192: 0.9, 128: 0.76 },
  sideOf = q => (q.save || q.name === 'low' ? 128 : q.phone ? 192 : 256),
  SEEN = 0.002, // a weaker glow than this cannot be seen, so it is not drawn
  // what the surveys found around us, and a computed universe that repeats itself. Both have the same width and the same cells
  BOXES = ['near', 'far'],
  WIDE = 800;

export function threads(U) {
  const { THREE } = U,
    SIDE = sideOf(U.q),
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
        uReach: { value: 900 }, // how far away the threads are that glow, in megaparsecs
        uThick: { value: 27 }, // how thick the layer of them is
        uGlow: { value: 1 },
        uSpot: { value: new THREE.Vector4(0, 0, 0, 1) }, // the chosen wall or void: its middle from the camera, its radius
        uOnly: { value: new THREE.Vector2() }, // how much only that one is shown, and whether it is a void
      },
      defines: { STEPS: { low: 22, medium: 28, high: 44 }[U.q.name], CELLS: SIDE.toFixed(1), WEAK: BOX[SIDE].toFixed(2) },
      vertexShader: `out vec2 vQ; void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `precision highp float; precision highp sampler3D;
        uniform sampler3D near, tile; uniform vec3 uCam; uniform mat3 uTurn; uniform vec2 uView, uOnly; uniform float uReach, uThick, uGlow; uniform vec4 uSpot;
        in vec2 vQ; out vec4 outC;
        const mat3 TURN = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);
        ${CHOSEN}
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
          // Threads glow in one thin layer, all at the same distance. All of them together would be a haze.
          float wide = uThick, n = float(STEPS), dt = wide * 4.2 / n;
          for (float i = 0.; i < n; i++) {
            float q = ((i + j) / n * 2. - 1.) * 2.1, t = a + uReach + wide * q; if (t > z) break;
            vec3 p = uCam + dir * t; float s_ = max(dt * .3, t * .0025), e = matter(p, s_);
            // what is denser than its surroundings: that leaves the ridges and takes the patches away
            if (e > .01) e = min(1., (e - .8 * matter(p, s_ * 3.2 + 7.)) / (.56 * WEAK)); if (e < .01) continue;
            // threads are as blue as the young galaxies along them, the knots where they meet as golden as the old ones in there
            vec3 col = mix(mix(vec3(.12, .27, .95), vec3(.44, .56, 1.), smoothstep(.1, .5, e)), vec3(1.15, .76, .44), smoothstep(.33, .7, e));
            // far out the threads are made up and know nothing of the voids: inside a chosen one there are none
            if (uOnly.x > 0.) { e *= mix(1., mix(.12 - .09 * uOnly.y, 1.15, chosen(dir * t, uSpot, uOnly.y)), uOnly.x) * mix(1., smoothstep(.5, 1.05, distance(dir * t, uSpot.xyz) / uSpot.w), uOnly.x * uOnly.y); }
            sum += col * pow(e, 1.4) * exp(-q * q) * 2.1 / n;
          }
          outC = vec4(sum * uGlow, 1.);
        }`,
    }),
    show = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        a: { value: null },
        one: { value: new THREE.Vector2() },
        uTurn: mat.uniforms.uTurn,
        uView: mat.uniforms.uView,
        uPixel: { value: 0.001 }, // width of a pixel of the screen, as an angle
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `uniform sampler2D a; uniform vec2 one, uView; uniform mat3 uTurn; uniform float uPixel; varying vec2 vUv;
        vec3 hash(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
        // galaxies on the threads: at most one in each small cube of the sky, more of them where the threads are bright
        float glitter(vec3 dir, float n, float seed, float m){
          vec3 q = dir * n, c = floor(q), h = hash(c + seed); if (h.x > m) return 0.;
          vec3 v = c + .25 + .5 * hash(c + seed + 71.) - q; v -= dir * dot(v, dir);
          return (.25 + 1.4 * pow(h.y, 4.)) * exp(-1.1 * dot(v, v) / pow(max(uPixel, .0009) * n, 2.));
        }
        void main(){
          // nine looks around each place take the grain out that the uneven steps leave
          vec3 c = vec3(0.);
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); c += texture2D(a, vUv + o * one).rgb * exp(-.55 * dot(o, o)); }
          c /= 4.61; float m = max(c.r, max(c.g, c.b)); vec3 dir = normalize(uTurn * vec3((vUv * 2. - 1.) * uView, -1.));
          float g = m < .003 ? 0. : (glitter(dir, 210., 0., min(.9, m * 7.)) + 2.4 * glitter(dir, 87., 9., min(.9, m * 3.))) * min(1., .12 + m * 3.);
          gl_FragColor = vec4(c * .5 + g * (vec3(.26, .30, .35) + .35 * c / max(m, 1e-3)), 1.);
        }`,
    }),
    sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), show),
    last = new Float64Array(14);
  sheet.frustumCulled = false;
  sheet.renderOrder = -10;
  sheet.visible = false;
  sheet.userData.side = () => hidden(sheet);
  let target = null,
    asked = false,
    ready = 0,
    since = 0;
  // the boxes stay for long: getting them again costs megabytes
  const used = U.passing(20 * 60e3, () => {
    for (const name of BOXES) maps[name]?.dispose();
    target?.dispose();
    target = null;
    mat.uniforms.near.value = mat.uniforms.tile.value = null;
    last.fill(NaN);
    asked = false;
    ready = 0;
  });

  /** One box of numbers for the graphics card. */
  async function box(name) {
    const b = new Uint8Array(await U.load(`galaxies/web-${name}${SIDE < 256 ? '-' + SIDE : ''}.bin.gz`, 'buffer', 'later')),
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
    t.image.data = null; // it lies on the graphics chip now, and nobody else needs it
  }
  async function load() {
    asked = true;
    used();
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
    /** cam: place of the camera in megaparsecs. glow: strength. only: the chosen wall or void, see focus in galaxies.js. */
    draw(f, cam, glow, only) {
      if (glow > SEEN * 0.6 && !asked) load();
      if (!ready || glow <= SEEN) {
        sheet.visible = false;
        since = f.now;
        return;
      }
      const come = Math.min(1, 0.02 + (f.now - since) / 1500);
      if (come < 1) U.wake(200);
      sheet.visible = true;
      used();
      const share = { low: 0.42, medium: 0.45, high: 0.5 }[U.q.name],
        w = Math.max(2, Math.round(f.w * share)),
        h = Math.max(2, Math.round(f.h * share)),
        u = mat.uniforms,
        q = U.cam.q,
        now = [cam[0], cam[1], cam[2], q.x, q.y, q.z, q.w, w, h, glow * come, f.h, U.cam.fov, only.on, only.on && only.r];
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
      show.uniforms.uPixel.value = (2 * t) / f.h;
      u.uGlow.value = glow * come;
      // the threads that glow are the ones where the chosen thing is, instead of those far behind it
      const d = Math.max(1, Math.hypot(...only.at));
      u.uReach.value = only.on ? 900 * (d / 900) ** only.on : 900;
      u.uThick.value = 27 * ((only.r * 0.5) / 27) ** only.on;
      u.uSpot.value.set(...only.at, only.r);
      u.uOnly.value.set(only.on, only.hollow);
      U.post.run(mat, target);
    },
    /** Distance in kilometres. */
    edge: EDGE * MPC,
  };
}
