// The Earth's clouds as a layer of their own over the ground, and the polar lights.
import * as THREE from '../../../vendor/three.mjs';
import { AIR, airSteps } from './air.js';
import { DETAIL, makeGround } from './ground.js';
import { BARE, ECLIPSE } from './surface.js';

const mod = (x, m) => ((x % m) + m) % m;

/** surface: the Earth's (see surface.js); the clouds share its maps, light and air. high: km above the sea. */
export function makeClouds(U, surface, { a, c, high = 7 }) {
  const S = surface.uniforms,
    A = a + high,
    C = c + high,
    uniforms = {
      ...Object.fromEntries(
        [
          'uCloud0',
          'uCloud1',
          'uCloudMix',
          'uCloudTurn',
          'uCloudDay',
          'uCloudDayMix',
          'uPx',
          'uTime',
          'uSun',
          'uLight',
          'uAirCam',
          'uRound',
          'uStar',
          'uAir',
          'uGas',
          'uGasDim',
          'uHaze',
          'uHazeDim',
          'uLayers',
          'uBlock',
          'uBlockRed',
          'uSunR',
          'uClear',
          'uClearR',
        ].map(k => [k, S[k]]),
      ),
      uAt: { value: new THREE.Vector3() },
      uEye: { value: new THREE.Vector3() },
      uFar: { value: new THREE.Vector3() },
      uR: { value: a },
      uTexel: { value: 1 / 1024 },
      uMade: { value: new THREE.Vector4(20, 1, 0, 0) },
      uInside: { value: 0 },
      uNearer: { value: 0 },
    },
    material = new THREE.ShaderMaterial({
      uniforms,
      defines: {
        AIR_STEPS: Math.max(4, airSteps(U.q) - 4),
        DETAIL_STEPS: 1,
        CLOUD_STEPS: { high: 8, medium: 6 }[U.q.name] || 4,
        ...(U.q.name === 'low' && { QUICK: 1, STEEP_STEPS: 2 }),
      },
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      side: THREE.DoubleSide,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 dir; uniform vec3 uAt; uniform float uR, uRound, uNearer; centroid varying vec3 vN, vQ; centroid varying float vR;
        void main(){ vN = dir; vQ = position; vR = length((uAt + position) / uR * vec3(1., 1., uRound)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        #include <logdepthbuf_vertex>
        vFragDepth = max(vFragDepth - uNearer, 1e-3); }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        centroid varying vec3 vN, vQ; centroid varying float vR; uniform sampler2D uCloud0, uCloud1, uCloudDay; uniform float uCloudMix, uCloudTurn, uCloudDayMix, uPx, uTime, uR, uTexel, uRound, uInside;
        uniform vec3 uAt, uEye, uFar, uSun, uLight, uAirCam;
        ${AIR}${DETAIL}${ECLIPSE}${BARE}
        #ifdef QUICK
          #define PIC(t) textureLod(t, uv, gLod).r
        #else
          #define PIC(t) textureGrad(t, uv, gx, gy).r
        #endif
        float gLod;
        float cover(vec2 uv, vec2 gx, vec2 gy){
          float c = PIC(uCloud1); if (uCloudMix < 1.) c = mix(PIC(uCloud0), c, uCloudMix);
          if (uCloudDayMix > 0.) { uv.x += uCloudTurn; c = mix(c, textureGrad(uCloudDay, uv, gx, gy).r, uCloudDayMix); } // the clouds of the day do not move
          return c;
        }
        void main(){
          #include <logdepthbuf_fragment>
          vec3 n = normalize(vN), eye = uEye - vQ; float dist = length(eye), left_ = bare(n); if (left_ <= .003) discard; vec3 V = eye / dist, rnd = vec3(1., 1., uRound), P = normalize((uAt + vQ) * rnd) * vR / rnd;
          float ln = length(n.xy); vec2 uv = vec2(atan(n.y, n.x) * .15915494 + .5, .5 - atan(n.z, ln) * .31830989);
          vec2 gx = dFdx(uv), gy = dFdy(uv); if (abs(gx.x) > .5) gx.x -= sign(gx.x); if (abs(gy.x) > .5) gy.x -= sign(gy.x);
          uv.x -= uCloudTurn; vec3 east = vec3(-n.y, n.x, 0.) / max(ln, 1e-5), north = cross(n, east);
          float flat_ = dot(n, uSun), cv = abs(dot(n, V)), pixel = dist / uPx / sqrt(max(cv, .06)), texel = uTexel * 6.2831853 * uR;
          #ifdef QUICK
            gLod = log2(max(sqrt(length(gx) * length(gy) * 2.) / uTexel, 1.));
          #endif
          float d = cover(uv, gx, gy), d0 = d;
          // where the picture ends, the edges fray and heaps grow
          float puff = 0.; vec3 lean = vec3(0.); float need = smoothstep(texel * 1.4, texel * .3, pixel);
          if (need > 0. && d > .01) {
            vec3 q = uFar + vQ; float s = 40., k = .42; q += uTime * .0015 * s;
            for (int i = 0; i < CLOUD_STEPS; i++) { float on = smoothstep(1.5 * pixel, 4. * pixel, s) * (1. - smoothstep(3. * texel, 9. * texel, s)); if (s < 1.5 * pixel) break; vec4 l = lump(q / s, (64 << i) - 1); puff += l.w * k * on; lean += l.xyz * k * on; k *= .74; s *= .5; }
            puff *= need; float edge = d * (1. - d) * 4.; d = clamp(d + puff * (.14 + .42 * edge) * smoothstep(0., .25, d), 0., 1.);
          }
          float a = smoothstep(.02, .85, d); a = 1. - pow(1. - a * .97, 1. / max(cv, .3)); if (a < .003) discard;
          // light: thicker towards the Sun means shade
          vec3 to = uSun - n * flat_; float low = clamp(1. / max(flat_, .12), 1., 7.), off = max(pixel * 2.5, texel * .6);
          vec2 sv = vec2(dot(to, east) / max(ln, .05), -dot(to, north) * 2.) * off * low / (6.2831853 * uR);
          float ahead = cover(uv + sv, gx, gy) , shade = clamp(1. - (ahead - d0) * 1.5, .45, 1.25);
          shade *= clamp(1. - dot(lean - n * dot(lean, n), to) * .5 * need, .5, 1.4);
          float m = smoothstep(-.06, .55, flat_) * .82 + max(flat_, 0.) * .25;
          vec3 pa = P * rnd, ca = uAirCam * rnd, sa = normalize(uSun * rnd), da = normalize(pa - ca);
          vec3 sun = airSun(pa, sa), sky = (1. - exp(-(uGas * uAir.x) * 1.4)) * .5 * smoothstep(-.16, .4, flat_);
          float through = mix(1., .38 + .3 * (1. - d), uInside); // from below the light has had to come through
          vec3 col = uLight * (eclipse(P, uSun) * (sun * m * shade * through + sky) + vec3(.0022)) * .92;
          // lightning in the thickest clouds of the night side
          float dark = smoothstep(.05, -.12, flat_);
          if (dark > 0. && d > .45) {
            vec3 cell = floor(n * 46.); uint h = hash3(ivec3(cell)); float when = uTime * 1.7 + float(h & 1023u) * .37, t = fract(when); uint w = hash3(ivec3(cell) + ivec3(int(floor(when)) & 4095));
            if ((w & 255u) < 5u && abs(n.z) < .75) { vec3 at = (cell + .3 + .4 * vec3(uvec3(w >> 8, w >> 14, w >> 20) & 63u) / 63.) / 46.; float r = length(n - normalize(at)) * 230., f = exp(-t * 9.) * (.5 + .5 * sin(t * 70.)); col += vec3(.7, .78, 1.) * exp(-r * r) * f * dark * smoothstep(.45, .8, d) * 1.4; }
          }
          float s1 = dot(pa, da), lo = max(dot(pa, pa) - s1 * s1, 0.), T = uAir.z * uAir.z - lo, s0 = max(dot(ca, da), -sqrt(max(T, 0.)));
          vec3 left, add = airAlong(pa - da * s1, da, s0, max(s0, s1), sa, left);
          // fades where the camera flies through the layer
          a *= smoothstep(0., 2.5, dist) * left_;
          gl_FragColor = vec4((col * left + add) * a, a);
        }`,
    }),
    eye = [0, 0, 0],
    ground = makeGround(
      U,
      { a: A, c: C, height: null, sheer: true, most: 0.1, finest: A / 1500, split: 1.6 },
      material,
      (piece, u) => {
        const q = piece.at;
        u.uAt.value.set(q[0], q[1], q[2]);
        u.uEye.value.set(eye[0] - q[0], eye[1] - q[1], eye[2] - q[2]);
        u.uFar.value.set(mod(q[0], 2560), mod(q[1], 2560), mod(q[2], 2560));
      },
    );
  ground.group.traverse(o => (o.renderOrder = 3));
  U.renderer.compileAsync(ground.group, new THREE.PerspectiveCamera(), U.scenes.near).catch(() => {});
  return {
    group: ground.group,
    uniforms,
    update(s, f) {
      for (let i = 0; i < 3; i++) eye[i] = s.eye[i];
      const map = surface.extra[2];
      // slowly to the east, a little faster than the ground
      S.uCloudTurn.value = (((f.d * 0.018) % 1) + 1) % 1;
      uniforms.uTexel.value = 1 / (S.uCloudDayMix.value > 0.5 ? surface.day.width() : map.width());
      const high = Math.hypot(...eye);
      uniforms.uInside.value = high < A ? 1 : 0;
      // from afar the ball of the clouds is so coarse that mountains, and the ground between its corners, would cut holes into it: it counts
      // as some km nearer than it is. From close by nothing is changed, and the highest peaks stand out of the clouds as they do
      uniforms.uNearer.value = Math.min(Math.max(0, high - A - 30) * 0.15, 30 + (high - A) * 3e-5);
      // lightning on the night side
      if (high < A * 20 && eye[0] * s.sun.x + eye[1] * s.sun.y + eye[2] * s.sun.z < high * 0.2) U.stir(12);
      ground.group.visible = map.ready();
      if (ground.group.visible) ground.update(eye, Math.max(0.05, Math.hypot(...eye) - A), f);
      for (const m of ground.group.children) m.renderOrder = 3;
    },
    dispose: () => (ground.dispose(), material.dispose()),
  };
}

/**
 * Polar lights: curtains of light in a ring around each magnetic pole, seen on the night side.
 * o: { r, poles: [[latitude, longitude, half width of the ring in degrees]…], low, high (km), colours: [low, high], strength }.
 */
export function makeAurora(U, o) {
  const group = new THREE.Group(),
    uniforms = {
      uTime: U.u.uTime,
      uSun: { value: new THREE.Vector3() },
      uLow: { value: new THREE.Color(...o.colours[0]) },
      uTop: { value: new THREE.Color(...o.colours[1]) },
      uStrong: { value: o.strength ?? 1 },
    },
    material = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 k; varying vec3 vK, vP; void main(){ vK = k; vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 uSun, uLow, uTop; uniform float uTime, uStrong; varying vec3 vK, vP;
        float h(float x){ return fract(sin(x * 91.7) * 43758.5); } float n(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h(i), h(i + 1.), f); }
        void main(){
          #include <logdepthbuf_fragment>
          float night = smoothstep(.02, -.25, dot(vP, uSun)); if (night <= 0.) discard;
          float a = vK.x, y = vK.y, t = uTime * .06;
          float rays = .35 + .65 * n(a * 260. + n(a * 40. + t * 3.) * 6. + t * 5.), band = smoothstep(.3, .75, n(a * 9. + vK.z * 7. + t) * .6 + n(a * 31. - t * 2. + vK.z * 3.) * .5);
          float up = smoothstep(0., .08, y) * exp(-y * 3.2); vec3 c = mix(uLow, uTop, smoothstep(.12, .75, y));
          gl_FragColor = vec4(c * rays * band * up * night * uStrong, 1.);
        }`,
    });
  for (const [lat, lon, wide] of o.poles)
    for (let ring = 0; ring < 3; ring++) {
      const g = new THREE.BufferGeometry(),
        p = [],
        k = [],
        idx = [],
        N = 720,
        south = lat < 0 ? -1 : 1,
        z = new THREE.Vector3(
          Math.cos((lat * Math.PI) / 180) * Math.cos((lon * Math.PI) / 180),
          Math.cos((lat * Math.PI) / 180) * Math.sin((lon * Math.PI) / 180),
          Math.sin((lat * Math.PI) / 180),
        ),
        x = new THREE.Vector3(1, 0, 0).cross(z).normalize(),
        y = z.clone().cross(x);
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * 2 * Math.PI,
          w =
            ((wide + ring * 1.3 + 0.55 * Math.sin(a * 7 + ring) + 0.35 * Math.sin(a * 17 + ring * 2) + 0.18 * Math.sin(a * 41)) *
              Math.PI) /
            180,
          v = z
            .clone()
            .multiplyScalar(Math.cos(w))
            .addScaledVector(x, Math.sin(w) * Math.cos(a))
            .addScaledVector(y, Math.sin(w) * Math.sin(a) * south);
        for (const t of [0, 1]) {
          const r = o.r + o.low + (o.high - o.low) * t;
          p.push(v.x * r, v.y * r, v.z * r);
          k.push(i / N, t, ring + (south < 0 ? 5 : 0));
        }
        if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('k', new THREE.Float32BufferAttribute(k, 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, material);
      m.renderOrder = 4;
      group.add(m);
    }
  return {
    group,
    update: s => uniforms.uSun.value.copy(s.sun),
    dispose: () => (group.children.forEach(m => m.geometry.dispose()), material.dispose()),
  };
}
