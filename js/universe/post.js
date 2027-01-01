// What happens to the finished picture: long lines of light at extreme speed, glow around bright things,
// an eye that gets used to dark and bright, and the step from light to screen colours. See docs/universe/flight.md.
import * as THREE from '../../vendor/three.mjs';
import { CENTRE, parsecs } from './space.js';
import { lasting } from './kept.js';
import { smooth } from './route.js';

const QUAD = lasting(new THREE.BufferGeometry());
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
    // Extreme speed, in steps. First the points of light are taken out of the picture, without what glows evenly around them.
    // Only the very core of a star: a bright one is a disc of several pixels, and that would be drawn out into a bar.
    dots = flat(
      `uniform sampler2D a; uniform vec2 px; varying vec2 vUv;
       vec3 s(vec2 o){ return min(texture2D(a, vUv + o * px).rgb, 5.); }
       void main(){ vec3 c = (s(vec2(-.5,-.5)) + s(vec2(.5,-.5)) + s(vec2(-.5,.5)) + s(vec2(.5,.5))) * .25,
         m = max(max(max(s(vec2(3,0)), s(vec2(-3,0))), max(s(vec2(0,3)), s(vec2(0,-3)))), max(max(s(vec2(2.1,2.1)), s(vec2(-2.1,2.1))), max(s(vec2(2.1,-2.1)), s(vec2(-2.1,-2.1)))));
         gl_FragColor = vec4(max(c - m * .9, 0.), 1.); }`,
      { a: tex(), px: vec() },
    ),
    // The rest of the picture (the Milky Way, thousands of faint stars) is drawn out as well, small and soft.
    shrink = flat(
      `uniform sampler2D a; uniform vec2 px; varying vec2 vUv; vec3 s(vec2 o){ return min(texture2D(a, vUv + o * px).rgb, 3.); }
       void main(){ gl_FragColor = vec4((s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * .25, 1.); }`,
      { a: tex(), px: vec() },
    ),
    // Then they are drawn out three times, each time ten times as far, which is as good as a thousand samples and shows no steps.
    // A pixel looks for lights along the way that they came: from there on the flow leads everything away from the point one flies to.
    // The way is counted so that three moves after each other add up exactly.
    along = flat(
      `uniform sampler2D a; uniform vec3 uFlow; uniform vec2 lens; uniform float far, fall, cut, rim; varying vec2 vUv;
       void main(){ vec2 p = (vUv * 2. - 1.) * lens; vec3 c = vec3(0.); float n = 0.;
         for (int i = 0; i < 10; i++) { float t = float(i) / 10., z = t * far, w = 1. - fall * t * (1.6 - .6 * t);
           float s = abs(uFlow.z) < 1e-3 ? z : (exp(uFlow.z * z) - 1.) / uFlow.z;
           vec2 q = (p - s * uFlow.xy) / max(1. + s * uFlow.z, .05) / lens * .5 + .5, in_ = step(abs(q - .5), vec2(.5));
           vec3 l = texture2D(a, q).rgb; float b = max(l.r, max(l.g, l.b));
           if (cut > 0.) l *= smoothstep(cut * .35, cut * 1.6, b);
           c += l * w * mix(in_.x * in_.y, 1., rim); n += w; }
         gl_FragColor = vec4(c / n, 1.); }`,
      { a: tex(), uFlow: U.u.uFlow, lens: vec(), far: { value: 0 }, fall: { value: 0 }, cut: { value: 0 }, rim: { value: 0 } },
    ),
    // At last the picture and the lines come together. A line keeps more light than it really would, or one could not see it.
    join = flat(
      `uniform sampler2D a, soft, c; uniform vec3 uFlow; uniform vec2 lens, uRes; uniform float far, uWarp, uDpr; varying vec2 vUv;
       void main(){ vec2 p = (vUv * 2. - 1.) * lens; vec3 pic = texture2D(a, vUv).rgb, line = texture2D(c, vUv).rgb;
         float s = abs(uFlow.z) < 1e-3 ? far : (exp(uFlow.z * far) - 1.) / uFlow.z;
         float l = length((p - s * uFlow.xy) / max(1. + s * uFlow.z, .05) - p) / lens.y * uRes.y * .5 / uDpr;
         float ahead = dot(normalize(vec3(p, -1.)), uFlow);
         line *= pow(max(l / 2.5, 1.), .66) * mix(vec3(1.), ahead > 0. ? vec3(.8, .94, 1.22) : vec3(1.24, .95, .76), abs(ahead) * uWarp * .7) * (1. - .45 * smoothstep(.5, 1., uWarp));
         // a short line is as wide as the star it comes from, so it would be a dash: below some 60 pixels the star itself stays instead
         // where one flies to all is calm: there only what is bright stays a point, or the faint stars would stand as a ball of grain
         float grain = smoothstep(.35, .9, uWarp) * (1. - smoothstep(.25, .8, max(pic.r, max(pic.g, pic.b))));
         pic = mix(pic, texture2D(soft, vUv).rgb, max(smoothstep(5., 60., l) * smoothstep(.05, .5, uWarp), grain * .85));
         gl_FragColor = vec4(pic * (1. - .5 * uWarp) + line * smoothstep(5., 85., l), 1.); }`,
      {
        a: tex(),
        soft: tex(),
        c: tex(),
        uFlow: U.u.uFlow,
        uRes: U.u.uRes,
        uWarp: U.u.uWarp,
        uDpr: U.u.uDpr,
        lens: vec(),
        far: { value: 0 },
      },
    ),
    // One pixel that remembers how wide the pupil is: opens slowly in the dark, closes quicker in the light.
    // Out between the galaxies, where there are no stars around, it opens much wider. Not inside of one, however dark it is there:
    // the faint glow of the Milky Way would become a grey haze.
    eye = flat(
      `uniform sampler2D a, was; uniform vec2 k; uniform float open; varying vec2 vUv;
       void main(){ float l = 0., n = 0.;
         for (int y = 0; y < 5; y++) for (int x = 0; x < 7; x++) { vec2 p = (vec2(x, y) + .5) / vec2(7., 5.), q = p - .5; float g = 1. - dot(q, q); l += texture2D(a, p).a * g; n += g; }
         l /= n; float to = max(1.3 / (1. + l / .9), .25) * (1. + 1.2 * open * (1. - smoothstep(.001, .012, l))) * .5, old = texture2D(was, vec2(.5)).r;
         gl_FragColor = vec4(old + (to - old) * (to < old ? k.x : k.y)); }`,
      { a: tex(), was: tex(), open: { value: 0 }, k: { value: new THREE.Vector2(1, 1) } },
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
    lines = null, // the targets for extreme speed, made when they are needed for the first time
    full = [2, 2],
    eyeAt = null, // the camera for the lights around
    pupils = [target(1, 1), target(1, 1)],
    fresh = true, // the eye takes the light of the next picture at once
    held = null,
    fade = null; // { from, ms } while an old picture goes over into the new one
  /** Draws the lights of a picture out into lines, away from the point one flies to. */
  function rush(main, warp) {
    // on large pictures and on phones the lines are worked out at half the size, which cannot be seen in something so soft
    const half = U.q.name !== 'high' || full[0] * full[1] > 2.6e6 ? 0.5 : 1,
      lw = Math.max(2, Math.round(full[0] * half)),
      lh = Math.max(2, Math.round(full[1] * half));
    lines ??= [
      target(lw, lh),
      target(lw, lh),
      target(lw, lh),
      target(...full),
      ...[1, 2].map(() => target(full[0] >> 2 || 1, full[1] >> 2 || 1)),
    ];
    const [d, x, y, out, p, q] = lines,
      t = Math.tan((U.cam.fov * Math.PI) / 360),
      far = 0.55 * warp ** 1.6;
    dots.uniforms.a.value = main.texture;
    dots.uniforms.px.value.set(1 / full[0], 1 / full[1]).multiplyScalar(Math.max(1, U.u.uDpr.value));
    run(dots, d);
    shrink.uniforms.a.value = main.texture;
    shrink.uniforms.px.value.set(1 / full[0], 1 / full[1]);
    run(shrink, p);
    for (const m of [along, join]) m.uniforms.lens.value.set((t * full[0]) / full[1], t);
    // to and fro between two targets, each time ten times as far. Only what is bright enough grows a line of its own.
    const pull = (from, one, two, cut) => {
      [far / 100, far / 10, far].forEach((s, i) => {
        const u = along.uniforms,
          to = i % 2 ? two : one;
        u.a.value = from.texture;
        u.far.value = s;
        u.fall.value = i === 2 ? 1 : 0;
        u.cut.value = i ? 0 : cut;
        run(along, to);
        from = to;
      });
      return from.texture;
    };
    join.uniforms.c.value = pull(d, x, y, 0.5);
    along.uniforms.rim.value = 1; // here the edge of the picture must not get dark
    join.uniforms.soft.value = pull(p, q, p, 0);
    along.uniforms.rim.value = 0;
    join.uniforms.a.value = main.texture;
    join.uniforms.far.value = far;
    run(join, out);
    // the lights right around the camera (layers/streaks.js) are lines already
    if (post.lights?.visible) {
      const c = (eyeAt ??= new THREE.PerspectiveCamera(55, 1, 0.01, 10));
      c.fov = U.cam.fov;
      c.aspect = full[0] / full[1];
      c.quaternion.copy(U.cam.q);
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      U.renderer.setRenderTarget(out);
      U.renderer.render(post.lights, c);
    }
    return out;
  }
  /** How far one is out in the dark between the galaxies: 0 inside of one, 1 far from all. */
  function outside() {
    const at = parsecs(U.cam.at),
      room = U.f?.room,
      g = room?.item?.kind === 'galaxy' ? smooth(0.1, 1, room.km / room.item.r) : 1;
    return smooth(4e4, 1.2e5, Math.hypot(...at.map((v, i) => v - CENTRE[i]))) * g;
  }
  const post = {
    /** For others that draw over the whole picture (a lens around a black hole, for example). */
    flat,
    run,
    end,
    /** A scene of lights that is drawn over the picture at extreme speed; see layers/streaks.js. */
    lights: null,
    copy(from, to) {
      copy.uniforms.a.value = from;
      run(copy, to);
    },
    size(w, h) {
      mips.flat().forEach(t => t.dispose());
      mips = [];
      lines?.forEach(t => t.dispose());
      lines = null;
      full = [w, h];
      for (let i = 0; i < 7 && w > 8 && h > 8; i++) {
        w = Math.max(1, w >> 1);
        h = Math.max(1, h >> 1);
        mips.push([target(w, h), target(w, h)]);
      }
    },
    /** For tests: how wide the pupil is now, 1 is the ordinary one. */
    pupil() {
      const b = new Uint16Array(4);
      U.renderer.readRenderTargetPixels(pupils[0], 0, 0, 1, 1, b);
      return THREE.DataUtils.fromHalfFloat(b[0]) * 2;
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
      // what it is drawn into must not be read at the same time, or nothing is drawn and the picture of the jump before would be shown
      end.uniforms.held.value = null;
      run(end, held);
      end.uniforms.held.value = held.texture;
      fade = { from: performance.now(), ms };
      U.wake(ms + 200);
    },
    /**
     * Builds the shaders of extreme speed ahead, in the background where the browser can, or the first fast flight would stop for a
     * moment just when it gets going.
     */
    warm() {
      const r = U.renderer,
        was = r.getRenderTarget(),
        small = target(1, 1),
        build = (what, from) => r.compileAsync?.(what, from)?.catch?.(() => {});
      r.setRenderTarget(small); // for light, not for the screen: that makes another shader
      for (const m of [dots, shrink, along, join]) {
        tri.material = m;
        build(scene, cam);
      }
      if (post.lights) build(post.lights, cam);
      r.setRenderTarget(was);
      small.dispose();
    },
    /** main: the finished picture in light, not yet in screen colours. */
    show(main) {
      const now = performance.now(),
        dt = U.f?.dt ?? 1; // the same clock as the flight
      const warp = U.u.uWarp.value;
      if (warp > 0.004) main = rush(main, warp);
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
        eye.uniforms.open.value = outside();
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
      [...mips.flat(), ...pupils, ...(lines || []), held].forEach(t => t?.dispose());
      [copy, down, up, dots, shrink, along, join, eye, end].forEach(m => m.dispose());
    },
  };
  return post;
}
