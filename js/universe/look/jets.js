// What black holes and newborn stars blow out of a galaxy: narrow jets, wide lobes that only radio telescopes see, torn winds of glowing gas.
import { COMMON, NOISE } from '../glsl.js';

/** A few sheets that turn around their long axis to the camera. show(list): galaxies with { id, pos, r, axes, on, open, look }. */
export function jets(U, places) {
  const { THREE } = U,
    all = new THREE.Group(),
    sheet = new THREE.PlaneGeometry(2, 2),
    pool = Array.from({ length: places }, () => {
      const m = new THREE.Mesh(
        sheet,
        new THREE.ShaderMaterial({
          uniforms: {
            ...U.u,
            uAt: { value: new THREE.Vector3() },
            uAxis: { value: new THREE.Vector3() },
            uJet: { value: new THREE.Vector4() }, // kind, length, width, light
            uSeed: { value: 0 },
          },
          side: THREE.DoubleSide,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader: `uniform vec3 uAt, uAxis; uniform vec4 uJet; varying vec2 vQ; varying float vS;
            void main(){
              vec4 c = viewMatrix * vec4(uAt, 1.); vec3 a = normalize(mat3(viewMatrix) * uAxis), e = -normalize(c.xyz), s = cross(a, e); vS = smoothstep(.04, .3, length(s));
              vQ = position.xy * 1.1; vec3 p = c.xyz + a * vQ.y * uJet.y + normalize(s + 1e-5) * vQ.x * uJet.z; gl_Position = projectionMatrix * vec4(p, 1.); }`,
          fragmentShader: `${COMMON}${NOISE} uniform vec4 uJet; uniform float uSeed; varying vec2 vQ; varying float vS;
            void main(){
              float u = abs(vQ.y), side = sign(vQ.y), x = vQ.x; vec3 c;
              if (uJet.x < 1.5) { // one narrow beam with knots in it; the one that goes away from us is too faint
                if (vQ.y < 0. || u > 1.) discard;
                x += .16 * sin(u * 17. + uSeed) * u; float w = .10 + .38 * u, k = .35 + 1.1 * pow(max(0., snoise(vec3(u * 9., uSeed, 1.)) * .5 + .5), 3.) + .8 * exp(-pow((u - .38) * 16., 2.)) + .5 * exp(-pow((u - .72) * 13., 2.));
                c = vec3(.62, .74, 1.) * exp(-x * x / (w * w)) * k * (1. - smoothstep(.75, 1., u)) * smoothstep(.0, .02, u);
              } else if (uJet.x < 2.5) { // a thin beam that ends in a wide cloud
                vec3 p = vec3(x * 2.2, u * 3.4, side * 5. + uSeed); float n = fbm(p + .6 * snoise(p * .7), 5), bend = x - .22 * side * sin(u * 2.6), w = .05 + .8 * smoothstep(.2, .8, u) * sqrt(max(0., 1.02 - u));
                float lobe = exp(-pow(abs(bend) / max(w, .02), 2.4) * 1.6) * smoothstep(.12, .7, u) * (1. - smoothstep(.86, 1.04, u + .1 * n)) * (.45 + 1.1 * smoothstep(-.35, .75, n));
                float beam = exp(-bend * bend * 900.) * (1. - smoothstep(.55, .85, u)) * .8, spot = .8 * exp(-(pow((u - .9) * 9., 2.) + bend * bend * 30.));
                c = mix(vec3(.62, .22, .85), vec3(.95, .42, .62), clamp(n + .4, 0., 1.)) * lobe + vec3(.75, .6, 1.) * (beam + spot);
              } else if (uJet.x > 3.5) { // threads that hang on all sides, some in, some out, thinnest at their ends
                vec2 p = vQ; float r = length(p), th = atan(p.x, p.y); if (r > 1.) discard;
                p += .05 * vec2(snoise(vec3(p * 3., uSeed)), snoise(vec3(p * 3. + 9., uSeed)));
                float a = th + .22 * snoise(vec3(p * 1.6, uSeed + 3.));
                vec2 d = vec2(cos(a), sin(a)); // the same all along a line from the middle outwards
                float t = ridged(vec3(d * 6.5, r * 1.1 + uSeed), 3), s = ridged(vec3(d * 15., r * 2. + uSeed + 5.), 3),
                  long_ = .42 + .5 * (.5 + .5 * snoise(vec3(d * 1.7, uSeed + 7.))), knot = .55 + .9 * smoothstep(-.1, .7, fbm(vec3(p * 9., uSeed), 4));
                float on = smoothstep(.03, .14, r) * (1. - smoothstep(long_ * .6, long_, r));
                c = vec3(1., .20, .24) * (pow(max(t - .58, 0.), 1.3) * 5.5 + pow(max(s - .56, 0.), 1.3) * 3.2) * knot * on;
              } else { // a cone of torn threads
                float w = .22 + .75 * u, t = ridged(vec3(x / w * 2.4, u * 2.1 - .3 * abs(x), side * 3. + uSeed), 5), f = fbm(vec3(x * 7., u * 6., uSeed + side), 4);
                c = vec3(1., .24, .20) * exp(-pow(abs(x) / w, 2.) * 2.2) * pow(max(t - .32, 0.), 1.5) * 3.2 * (.7 + .8 * f) * smoothstep(.03, .16, u) * pow(max(0., 1. - u), 1.3);
              }
              gl_FragColor = vec4(max(c, 0.) * uJet.w * vS, 1.);
            }`,
        }),
      );
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 6;
      all.add(m);
      return m;
    });
  return {
    mesh: all,
    show(list) {
      let i = 0;
      for (const s of list) {
        if (!s.look.jet || i >= places) continue;
        const m = pool[i++],
          u = m.material.uniforms,
          [kind, long, wide, lean, light] = s.look.jet,
          [x, , z] = s.axes;
        m.visible = s.on > 0.01;
        u.uAt.value.set(...s.pos);
        u.uAxis.value.set(...z.map((v, k) => v * Math.cos(lean) + x[k] * Math.sin(lean)));
        u.uJet.value.set(kind, long * s.r, wide * s.r, light * s.on * (kind === 1 ? Math.max(0.3, s.open) : s.open));
        u.uSeed.value = s.look.mix[3];
      }
      for (; i < places; i++) pool[i].visible = false;
    },
  };
}
