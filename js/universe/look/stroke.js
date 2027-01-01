// Soft lines in space that show where something runs that has no edge of its own: an arm of the galaxy, a stream of stars, a wave of clouds.
import { COMMON } from '../glsl.js';

/** draw(place, lines, on, unit, far): lines are lists of [x, y, z] in units from the place, unit in kilometres; on: 0 to 1; far: how wide it is. */
export function strokes(U) {
  const { THREE } = U,
    mat = new THREE.ShaderMaterial({
      uniforms: { ...U.u, uRel: { value: new THREE.Vector3() }, uOn: { value: 0 }, uFar: { value: 1 } },
      vertexShader: `${COMMON} uniform vec3 uRel; uniform float uFar; attribute vec3 to; attribute vec3 k; varying float vV; varying float vK;
        // k: side, how far along (0 to 1, -1 on a ring), where on the piece
        void main(){
          vec4 a = viewMatrix * vec4(position + uRel, 1.), b = viewMatrix * vec4(to + uRel, 1.); float d = length(a.xyz);
          vec4 p = projectionMatrix * a, q = projectionMatrix * b;
          vec2 s = (q.xy / max(q.w, 1e-9) - p.xy / max(p.w, 1e-9)) * uRes; float l = length(s); s = l > 1e-4 ? s / l : vec2(1., 0.);
          vV = k.x; float w = 11. * uDpr;
          // a line that passes the eye must not become a wall
          vK = (k.y < 0. ? 1. : smoothstep(0., .09, k.y) * smoothstep(1., .91, k.y)) * smoothstep(.02, .12, d / uFar) * step(1e-9, p.w) * step(1e-9, q.w);
          p.xy += vec2(-s.y, s.x) * k.x * k.z * w * 2. / uRes * p.w; gl_Position = p; }`,
      fragmentShader: `uniform float uOn; varying float vV; varying float vK;
        void main(){ float x = abs(vV) * 11.; float core = exp(-x * x * .9), glow = .16 * exp(-x * x * .05) * smoothstep(11., 6., x);
          gl_FragColor = vec4(vec3(.74, .6, 1.) * (core * .85 + glow) * vK * uOn, 1.); }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat),
    rel = [0, 0, 0];
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 8;
  let had = null;
  function build(lines) {
    const n = lines.reduce((s, l) => s + l.length, 0),
      p = new Float32Array(n * 6),
      to = new Float32Array(n * 6),
      k = new Float32Array(n * 6),
      idx = [];
    let i = 0;
    for (const l of lines) {
      const ring = Math.hypot(...l[0].map((v, j) => v - l.at(-1)[j])) < 1e-6 * Math.hypot(...l[l.length >> 1]);
      l.forEach((v, j) => {
        // at the end the way goes on as it came
        const last = j === l.length - 1,
          next = !last ? l[j + 1] : ring ? l[1] : v.map((x, m) => 2 * x - l[j - 1][m]);
        for (const side of [-1, 1]) {
          p.set(v, i * 3);
          to.set(next, i * 3);
          k.set([side, ring ? -1 : j / (l.length - 1), 1], i * 3);
          i++;
        }
        if (!last) idx.push(i - 2, i - 1, i, i, i - 1, i + 1);
      });
    }
    mesh.geometry.dispose();
    const g = (mesh.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('to', new THREE.BufferAttribute(to, 3));
    g.setAttribute('k', new THREE.BufferAttribute(k, 3));
    g.setIndex(idx);
  }
  return {
    mesh,
    draw(place, lines, on, unit, far) {
      mesh.visible = !!lines && on > 0.004;
      if (!mesh.visible) return;
      if (lines !== had) {
        had = lines;
        build(lines);
      }
      U.rel(place, rel);
      mat.uniforms.uRel.value.set(rel[0] / unit, rel[1] / unit, rel[2] / unit);
      mat.uniforms.uOn.value = on;
      mat.uniforms.uFar.value = far;
    },
  };
}
