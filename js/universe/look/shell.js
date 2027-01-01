// The end of what can be seen: the oldest light as a ball around everything, and a guess at what may lie beyond.
import { COMMON, NOISE, dice } from '../glsl.js';
import { fromGal } from '../space.js';
import { picture } from './cloud.js';
import { EDGE } from './threads.js';

/** The map of the oldest light on its ball. open: 0 to 1. */
export function shell(U) {
  const { THREE } = U,
    axes = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ].map(fromGal),
    mat = new THREE.ShaderMaterial({
      uniforms: {
        ...U.u,
        map: { value: null },
        uOpen: { value: 0 },
        uOut: { value: 0 },
        uGal: { value: new THREE.Matrix3().set(...axes.flat()) },
      },
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vP, vV, vN; void main(){ vP = position; vN = mat3(modelViewMatrix) * position; vec4 p = modelViewMatrix * vec4(position, 1.); vV = p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `${COMMON}
        uniform sampler2D map; uniform float uOpen, uOut; uniform mat3 uGal; varying vec3 vP, vV, vN;
        void main(){
          vec3 n = normalize(vP), g = uGal * n, v = normalize(vV);
          vec2 uv = vec2(.5 - atan(g.y, g.x) / 6.2831853, 0.5 - asin(clamp(g.z, -1., 1.)) / 3.14159265);
          // no seam where the longitude jumps
          vec2 a = dFdx(uv), b = dFdy(uv); a.x -= floor(a.x + .5); b.x -= floor(b.x + .5);
          float t = (textureGrad(map, uv, a, b).r - .5) * 1.75, s = abs(t);
          // cold places blue, warm ones red and golden, as such maps are usually drawn
          vec3 c = t < 0. ? mix(vec3(.30, .27, .34), vec3(.02, .10, .62), smoothstep(0., .42, s)) : mix(vec3(.30, .27, .34), vec3(1., .33, .05), smoothstep(0., .4, s));
          c += vec3(.7, .5, .2) * smoothstep(.34, .7, t);
          float face = abs(dot(normalize(vN), v)), front = gl_FrontFacing ? 1. : 0.;
          // from outside only the near half has the picture; its edge glows like a soap bubble
          float k = mix(.30, front * (.16 + .5 * pow(1. - face, 2.5)) * smoothstep(0., .1, face), uOut);
          gl_FragColor = vec4(c * k * uOpen, 1.);
        }`,
    }),
    mesh = new THREE.Mesh(new THREE.SphereGeometry(EDGE, U.q.seg > 64 ? 128 : 96, U.q.seg > 64 ? 64 : 48), mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  let asked = false;
  const map = mat.uniforms.map,
    used = U.passing(30e3, () => {
      map.value?.dispose();
      map.value = null;
      asked = false;
    });
  return {
    mesh,
    /** d: how far the camera is from us, in megaparsecs. */
    draw(cam, d, open) {
      mesh.visible = open > 0.002 && !!mat.uniforms.map.value;
      if (open > 0 && !asked) {
        asked = true;
        used();
        picture(U, 'galaxies/oldest-light.webp', 'next', true).then(
          t => {
            mat.uniforms.map.value = t;
            U.wake();
          },
          () => setTimeout(() => (asked = false), 20000),
        );
      }
      if (!mesh.visible) return;
      used();
      mesh.position.set(-cam[0], -cam[1], -cam[2]);
      mat.uniforms.uOpen.value = open;
      mat.uniforms.uOut.value = THREE.MathUtils.smoothstep(d / EDGE, 0.97, 1.12);
    },
  };
}

/** Bubbles with other webs in them, for the idea that ours is not the only universe. Nobody has ever seen one. */
export function others(U, at) {
  const { THREE } = U,
    rnd = dice('other universes'),
    n = 46,
    pos = new Float32Array(n * 3),
    look = new Float32Array(n * 4),
    taken = [[0, 0, 0, EDGE * 1.4]];
  for (let i = 0, tries = 0; i < n && tries < 4000; tries++) {
    const r = EDGE * (i ? 0.25 + 1.1 * rnd() ** 2 : 1),
      u = rnd() * 2 - 1,
      a = rnd() * Math.PI * 2,
      d = EDGE * (2 + 9 * rnd() ** 0.6),
      s = Math.sqrt(1 - u * u),
      p = i ? [d * s * Math.cos(a), d * s * Math.sin(a), d * u] : at;
    if (taken.some(t => Math.hypot(t[0] - p[0], t[1] - p[1], t[2] - p[2]) < (t[3] + r) * 1.08)) continue;
    taken.push([...p, r]);
    pos.set(p, i * 3);
    look.set([r, rnd(), rnd(), rnd()], i * 4);
    i++;
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('at', new THREE.InstancedBufferAttribute(pos, 3));
  geo.setAttribute('look', new THREE.InstancedBufferAttribute(look, 4));
  geo.instanceCount = taken.length - 1;
  const mat = new THREE.ShaderMaterial({
      uniforms: { ...U.u, uOpen: { value: 0 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 at; attribute vec4 look; varying vec2 vQ; varying vec4 vL; varying float vD;
        void main(){
          vec4 p = modelViewMatrix * vec4(at, 1.); float d = length(p.xyz), r = look.x; vQ = position.xy * 1.04; vL = look; vD = smoothstep(1.02, 1.5, d / r);
          // a sheet that faces the camera, as wide as the ball looks
          vec3 f = p.xyz / d, x = normalize(cross(f, vec3(0., 1., 0.))), y = cross(x, f); float w = r * d / sqrt(max(d * d - r * r, 1.));
          gl_Position = projectionMatrix * vec4(p.xyz + (x * vQ.x + y * vQ.y) * w, 1.);
        }`,
      fragmentShader: `${COMMON}${NOISE} uniform float uOpen; varying vec2 vQ; varying vec4 vL; varying float vD;
        void main(){
          float q = dot(vQ, vQ); if (q > 1. || vD <= 0.) discard;
          float z = sqrt(1. - q), rim = pow(1. - z, 3.2) * smoothstep(1., .985, q);
          vec3 n = vec3(vQ, z), s = vL.yzw * 40.;
          float a = pow(ridged(n * 3.2 + s, 4), 3.), b = pow(ridged(n * vec3(4.4, 4.4, 2.) - s, 4), 3.);
          vec3 c = .55 + .45 * cos(6.2832 * (vL.y + vec3(.02, .33, .62)));
          gl_FragColor = vec4((c * rim * .55 + mix(c, vec3(1., .85, .7), .4) * (a * .34 + b * .16) * z) * uOpen * vD, 1.);
        }`,
    }),
    mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    draw(cam, open) {
      mesh.visible = open > 0.002;
      mesh.position.set(-cam[0], -cam[1], -cam[2]);
      mat.uniforms.uOpen.value = open;
    },
  };
}
