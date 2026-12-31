// What happens to the finished picture: long lines of light at extreme speed, glow around bright things,
// an eye that gets used to dark and bright, and the step from light to screen colours. See docs/universe/flight.md.
import * as THREE from '../../vendor/three.mjs';

const QUAD = new THREE.BufferGeometry();
QUAD.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
  flat = (fragmentShader, uniforms) =>
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

export function makePost(U, type) {
  const scene = new THREE.Scene(),
    cam = new THREE.Camera(),
    tri = new THREE.Mesh(QUAD),
    target = (w, h) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, generateMipmaps: false });
  tri.frustumCulled = false;
  scene.add(tri);
  const run = (material, to) => {
    tri.material = material;
    U.renderer.setRenderTarget(to);
    U.renderer.render(scene, cam);
  };
  const tex = () => ({ value: null }),
    vec = () => ({ value: new THREE.Vector2() }),
    copy = flat('uniform sampler2D a; varying vec2 vUv; void main(){ gl_FragColor = texture2D(a, vUv); }', { a: tex() }),
    // Half the size each time. The first step keeps only what is bright enough to glow, and notes in alpha how light everything is.
    // Single bright pixels count less there, or tiny stars would make the glow flicker while one flies.
    down = flat(
      `uniform sampler2D a; uniform vec2 px; uniform float cut; varying vec2 vUv;
       vec4 s(vec2 o){ return min(texture2D(a, vUv + o * px), 40.); }
       vec4 four(vec4 p, vec4 q, vec4 r, vec4 t){
         if (cut == 0.) return (p + q + r + t) * .25;
         vec4 m = vec4(max(p.r, max(p.g, p.b)), max(q.r, max(q.g, q.b)), max(r.r, max(r.g, r.b)), max(t.r, max(t.g, t.b))), k = 1. / (1. + m);
         return (p * k.x + q * k.y + r * k.z + t * k.w) / dot(k, vec4(1.)); }
       void main(){
         vec4 mid = s(vec2(0)), n = s(vec2(0,2)), e = s(vec2(2,0)), z = s(vec2(0,-2)), w = s(vec2(-2,0));
         vec4 c = four(s(vec2(-1,-1)), s(vec2(1,-1)), s(vec2(-1,1)), s(vec2(1,1))) * .5
           + (four(mid, n, w, s(vec2(-2,2))) + four(mid, n, e, s(vec2(2,2))) + four(mid, z, w, s(vec2(-2,-2))) + four(mid, z, e, s(vec2(2,-2)))) * .125;
         float l = max(c.r, max(c.g, c.b));
         gl_FragColor = cut > 0. ? vec4(c.rgb * smoothstep(cut, cut * 3., l), min(l, 8.)) : c; }`,
      { a: tex(), px: vec(), cut: { value: 0 } },
    ),
    up = flat(
      `uniform sampler2D a, b; uniform vec2 px; uniform float k; varying vec2 vUv;
       vec3 s(vec2 o){ return texture2D(b, vUv + o * px).rgb; }
       void main(){ vec3 c = s(vec2(0)) * .25 + (s(vec2(-1,0)) + s(vec2(1,0)) + s(vec2(0,-1)) + s(vec2(0,1))) * .125 + (s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * .0625;
         gl_FragColor = vec4(texture2D(a, vUv).rgb + c * k, 1.); }`,
      { a: tex(), b: tex(), px: vec(), k: { value: 0.8 } },
    ),
    // One pixel that remembers how wide the pupil is: opens slowly in the dark, closes quicker in the light
    eye = flat(
      `uniform sampler2D a, was; uniform vec2 k; varying vec2 vUv;
       void main(){ float l = 0., n = 0.;
         for (int y = 0; y < 5; y++) for (int x = 0; x < 7; x++) { vec2 p = (vec2(x, y) + .5) / vec2(7., 5.), q = p - .5; float g = 1. - dot(q, q); l += texture2D(a, p).a * g; n += g; }
         float to = clamp(1.3 / (1. + l / n / .9), .25, 1.3) * .5, old = texture2D(was, vec2(.5)).r;
         gl_FragColor = vec4(old + (to - old) * (to < old ? k.x : k.y)); }`,
      { a: tex(), was: tex(), k: { value: new THREE.Vector2(1, 1) } },
    ),
    end = flat(
      `uniform sampler2D a, b, pupil, held; uniform float glow, light, uTime, hold; uniform vec2 uRes; varying vec2 vUv;
       float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
       // From light to the screen. Dark parts sink a little so that black stays black, the middle stays as it is, and what is brighter
       // than the screen can show bends softly. All three colours move together, so nothing changes its hue; only glare goes to white.
       vec3 film(vec3 c){
         float l = max(c.r, max(c.g, c.b)); if (l <= 0.) return vec3(0.);
         float d = l * (l + .003) / (l + .009), s = d < .6 ? d : 1. - .16 / (d - .2);
         c *= s / l; return mix(c, vec3(s), 1. - 1. / (1. + .11 * max(d - s, 0.))); }
       vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
       void main(){
         vec3 c = texture2D(a, vUv).rgb + texture2D(b, vUv).rgb * glow;
         vec2 v = (vUv - .5) * vec2(min(uRes.x / uRes.y, 1.4), min(uRes.y / uRes.x, 1.4)) / 1.2;
         c = srgb(film(c * light * texture2D(pupil, vec2(.5)).r * 2. * (1. - .3 * smoothstep(.12, 1., dot(v, v) * 2.))));
         if (hold > 0.) c = mix(c, texture2D(held, vUv).rgb, hold);
         vec2 q = gl_FragCoord.xy + fract(uTime) * 61.7;
         gl_FragColor = vec4(c + (h(q) + h(q + 17.3) - 1.) / 255., 1.); }`,
      {
        a: tex(),
        b: tex(),
        pupil: tex(),
        held: tex(),
        hold: { value: 0 },
        glow: { value: 0.09 },
        light: { value: 1 },
        uTime: U.u.uTime,
        uRes: U.u.uRes,
      },
    );
  let mips = [],
    pupils = [target(1, 1), target(1, 1)],
    fresh = true, // the eye takes the light of the next picture at once
    then = 0,
    held = null,
    fade = null; // { from, ms } while an old picture goes over into the new one
  const post = {
    /** For others that draw over the whole picture (a lens around a black hole, for example). */
    flat,
    run,
    end,
    copy(from, to) {
      copy.uniforms.a.value = from;
      run(copy, to);
    },
    size(w, h) {
      mips.flat().forEach(t => t.dispose());
      mips = [];
      for (let i = 0; i < 7 && w > 8 && h > 8; i++) {
        w = Math.max(1, w >> 1);
        h = Math.max(1, h >> 1);
        mips.push([target(w, h), target(w, h)]);
      }
    },
    /** After a jump: the eye is used to the new light at once. */
    settle: () => (fresh = true),
    /** Keeps the picture as it is on screen now; the next ones appear through it within so many milliseconds. */
    through(ms = 500) {
      const s = U.renderer.getDrawingBufferSize(new THREE.Vector2());
      if (!end.uniforms.a.value) return;
      if (held?.width !== s.x || held?.height !== s.y) {
        held?.dispose();
        held = new THREE.WebGLRenderTarget(s.x, s.y, { depthBuffer: false });
      }
      end.uniforms.hold.value = 0;
      run(end, held);
      end.uniforms.held.value = held.texture;
      fade = { from: performance.now(), ms };
      U.wake(ms + 200);
    },
    /** main: the finished picture in light, not yet in screen colours. */
    show(main) {
      const now = performance.now(),
        dt = Math.min(1, (now - then) / 1000);
      then = now;
      let from = main;
      mips.forEach(([d], i) => {
        down.uniforms.a.value = from.texture;
        down.uniforms.px.value.set(1 / from.width, 1 / from.height);
        down.uniforms.cut.value = i ? 0 : 0.55;
        run(down, d);
        from = d;
      });
      let last = mips.at(-1)?.[0];
      if (last) {
        eye.uniforms.a.value = last.texture;
        eye.uniforms.was.value = pupils[0].texture;
        eye.uniforms.k.value.set(fresh ? 1 : 1 - Math.exp(-dt / 0.45), fresh ? 1 : 1 - Math.exp(-dt / 1.5));
        run(eye, pupils[1]);
        pupils.reverse();
        fresh = false;
      }
      for (let i = mips.length - 2; i >= 0; i--) {
        up.uniforms.a.value = mips[i][0].texture;
        up.uniforms.b.value = last.texture;
        up.uniforms.px.value.set(1 / last.width, 1 / last.height);
        run(up, mips[i][1]);
        last = mips[i][1];
      }
      const u = end.uniforms;
      u.a.value = main.texture;
      u.b.value = last?.texture || main.texture;
      u.pupil.value = pupils[0].texture;
      u.hold.value = 0;
      if (fade) {
        const t = (now - fade.from) / fade.ms;
        if (t >= 1) fade = null;
        else u.hold.value = 1 - t * t * (3 - 2 * t);
      }
      run(end, null);
    },
    dispose() {
      [...mips.flat(), ...pupils, held].forEach(t => t?.dispose());
      [copy, down, up, eye, end].forEach(m => m.dispose());
    },
  };
  return post;
}
