// What one sees of the movement itself: a very fine dust at ordinary speeds, and at extreme speed the lights around, drawn out into long lines.
// The lights fill a box around the camera that repeats without end. When a fast flight begins they take the places and colours of the
// stars that can be seen at that moment, so the lines grow out of the very stars that were points before.
// post.js draws out the rest of the picture in the same direction. The reasons are in docs/universe/flight.md.
import { COMMON, HEAT, dice } from '../glsl.js';

const VERT = /* glsl */ `
${COMMON}${HEAT}
uniform vec3 uShift;   // how far one has flown through the box, 0 to 1
uniform vec3 uDir;     // direction of flight on the axes of space
uniform float uLong;   // length of a line, in halves of the box
uniform float uDust, uLight; // strength of the dust and of the lights
attribute vec3 base;
attribute vec3 look;   // temperature in kelvin, brightness 0 to 1, chance 0 to 1
varying vec3 vC;
varying vec3 vS;       // along and across in pixels, half the width in pixels
varying float vL;      // length in pixels
void main(){
  vec3 p = (fract(base - uShift) - .5) * 2.;
  float far = length(p), lane = length(p - uDir * dot(p, uDir)), cosine = dot(p, uDir) / max(far, 1e-4);
  // soft at the edge of the box, and nothing right beside the way: it would be a bar across the picture
  float fade = smoothstep(1., .7, far) * smoothstep(.03, .11, lane);
  float dust = uDust * step(look.z, .3) * smoothstep(.62, .2, far) * smoothstep(.04, .12, far);
  // the light ahead turns bluer and the light behind redder, as it does at high speed
  float k = look.x * (1. + .42 * uWarp * cosine);
  vec3 hue = heat(clamp(k, 2400., 26000.));
  vec3 head = mat3(viewMatrix) * p, tail = mat3(viewMatrix) * (p + uDir * uLong * (.55 + .9 * look.z + .6 * look.y * look.y));
  float a = -head.z, b = -tail.z, near = .035;
  gl_Position = vec4(2., 2., 2., 1.); vC = vec3(0.); vS = vec3(0.); vL = 0.;
  if (max(a, b) <= near || fade * uLight + dust <= .0005) return;
  if (a < near) head = mix(head, tail, (near - a) / (b - a)); else if (b < near) tail = mix(tail, head, (near - b) / (a - b));
  vec4 h4 = projectionMatrix * vec4(head, 1.), t4 = projectionMatrix * vec4(tail, 1.);
  vec2 h = h4.xy / h4.w * uRes * .5, t = t4.xy / t4.w * uRes * .5, along = h - t;
  // a line that leaves the picture need not be drawn for thousands of pixels beyond it
  float len = length(along); vec2 n = len > .01 ? along / len : vec2(1., 0.);
  float most = length(uRes) * 1.2; if (len > most) { h = t + n * most; len = most; }
  // only a few are thick, and the shorter a line the finer it is, so that in the end it is a point again and never a dash;
  // finer than half a pixel cannot be drawn, so from there on it gets fainter instead
  float fine = uDpr * mix(.5, 1.05, pow(look.y, 6.)) * (1. + .3 * uWarp * smoothstep(.9, .15, far)) * mix(.35, 1., smoothstep(2., 90., len / uDpr));
  float wide = max(fine, .5 * uDpr), faint = fine / wide;
  float edge = wide * 2.2 + 1.;
  vec2 at = position.x < .5 ? t - n * edge : h + n * edge;
  at += vec2(-n.y, n.x) * position.y * edge;
  gl_Position = vec4(at / (uRes * .5), 0., 1.);
  vS = vec3(position.x < .5 ? -edge : len + edge, position.y * edge, wide);
  vL = len;
  // drawn out over a line the same light is fainter, but not by as much as it would really be: one wants to see it
  float thin = pow(wide * 2. / (wide * 2. + len), .3);
  vC = mix(hue, vec3(1.), .12) * fade * uLight * faint * (.17 + 1.5 * look.y * look.y) * thin * (1. + .5 * uWarp * (1. - far)) + vec3(.62, .66, .74) * dust * (.35 + .65 * look.y);
}`,
  FRAG = /* glsl */ `
varying vec3 vC, vS; varying float vL;
void main(){
  float over = max(max(-vS.x, vS.x - vL), 0.), v = clamp(vS.x / max(vL, .001), 0., 1.);
  float d = length(vec2(over, vS.y)) / (vS.z * mix(1., mix(.45, 1., sqrt(v)), smoothstep(2., 40., vL))), tip = mix(1., pow(v, 1.4) * (1. - .35 * smoothstep(.86, 1., v)), smoothstep(2., 14., vL));
  gl_FragColor = vec4(vC * exp(-d * d * 1.35) * tip, 1.);
}`;

export default {
  id: 'streaks',
  name: 'Light streaks',
  async make(U) {
    const { THREE } = U,
      n = Math.round({ low: 1600, medium: 2800, high: 4800 }[U.q.name]),
      rnd = dice('lights'),
      base = new Float32Array(n * 3).map(rnd),
      look = new Float32Array(n * 3),
      g = new THREE.InstancedBufferGeometry(),
      shift = [0, 0, 0],
      u = {
        ...U.u,
        uShift: { value: new THREE.Vector3() },
        uDir: { value: new THREE.Vector3(0, 0, -1) },
        uLong: { value: 0 },
        uDust: { value: 0 },
        uLight: { value: 0 },
      };
    /** Many faint and few bright ones, in the colours that stars have. */
    const roll = i => {
      const r = rnd();
      look[i * 3] = r < 0.5 ? 3300 + 2600 * rnd() : r < 0.85 ? 5800 + 3200 * rnd() : 9000 + 9000 * rnd();
      look[i * 3 + 1] = rnd() ** 2.8;
      look[i * 3 + 2] = rnd();
    };
    for (let i = 0; i < n; i++) roll(i);
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    const at = new THREE.InstancedBufferAttribute(base, 3),
      as = new THREE.InstancedBufferAttribute(look, 3);
    g.setAttribute('base', at);
    g.setAttribute('look', as);
    g.instanceCount = n;
    const material = new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: VERT,
        fragmentShader: FRAG,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        side: THREE.DoubleSide,
      }),
      // the dust belongs to the picture; the lines come over it at the end, when the rest has been drawn out (see post.js)
      near = new THREE.Mesh(g, material),
      over = new THREE.Scene(),
      lines = new THREE.Mesh(g, material);
    near.frustumCulled = lines.frustumCulled = false;
    near.renderOrder = 1e6;
    over.add(lines);
    U.post.lights = over;
    /** Puts the lights where the stars of this moment are seen, each at a chance distance. */
    function settle() {
      // the rest stays evenly spread, so that no side of the picture is empty
      const most = Math.round(n * 0.4),
        got = U.layers.get('stars')?.lights?.(most);
      if (!got?.n) return;
      const m = Math.min(most, got.n);
      for (let i = 0; i < m; i++) {
        const r = 0.12 + 0.8 * Math.cbrt(rnd());
        for (let k = 0; k < 3; k++) base[i * 3 + k] = ((((got.dir[i * 3 + k] * r) / 2 + 0.5 + shift[k]) % 1) + 1) % 1;
        look[i * 3] = got.teff[i] || 5800;
        look[i * 3 + 1] = Math.max(0.04, 1 - (i / m) ** 0.35); // the brightest come first;
      }
      at.needsUpdate = as.needsUpdate = true;
    }
    let was = 0,
      pictures = 0;
    return {
      near,
      always: true, // so that switching it off can be noticed
      update(f) {
        if (++pictures === 20) U.post.warm?.(); // when the tab has opened and before anyone can be fast
        const { dir, rush, warp, kms } = U.fly.move,
          shown = U.layers.get('streaks')?.shown !== false,
          k = Math.min(1, rush);
        over.visible = shown && warp > 0;
        near.visible = shown && !warp && kms > 0 && k > 0.04;
        if (!over.visible && !near.visible) return void (was = 0);
        if (warp > 0.001 && was <= 0.001) settle();
        was = warp;
        const rate = 0.3 * k * (1 - warp) + 0.95 * warp; // boxes a second: what the eye can follow, not the real speed
        for (let i = 0; i < 3; i++) shift[i] = (((shift[i] + (dir[i] * rate * f.dt) / 2) % 1) + 1) % 1;
        u.uShift.value.fromArray(shift);
        u.uDir.value.fromArray(dir);
        u.uLong.value = 0.03 * k + 0.85 * warp ** 1.8;
        u.uLight.value = Math.min(1, warp * 1.9) ** 1.5;
        u.uDust.value = 0.3 * Math.min(1, Math.max(0, (rush - 0.04) * 2.2)) * (1 - Math.min(1, warp * 4));
      },
    };
  },
};
