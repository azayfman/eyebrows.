// What happens to the finished picture: glow around bright things, streaks at extreme speed, and the step from light to screen colours.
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
    tri = new THREE.Mesh(QUAD);
  tri.frustumCulled = false;
  scene.add(tri);
  const run = (material, target) => {
    tri.material = material;
    U.renderer.setRenderTarget(target);
    U.renderer.render(scene, cam);
  };
  const copy = flat('uniform sampler2D a; varying vec2 vUv; void main(){ gl_FragColor = texture2D(a, vUv); }', {
      a: { value: null },
    }),
    down = flat(
      `uniform sampler2D a; uniform vec2 px; uniform float cut; varying vec2 vUv;
       vec3 s(vec2 o){ vec3 c = texture2D(a, vUv + o * px).rgb; return min(c, 40.); }
       void main(){ vec3 c = s(vec2(0)) * .25 + (s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * .125 + (s(vec2(-2,0)) + s(vec2(2,0)) + s(vec2(0,-2)) + s(vec2(0,2))) * .0625;
         float l = max(c.r, max(c.g, c.b)); c *= cut > 0. ? smoothstep(cut, cut * 3., l) : 1.; gl_FragColor = vec4(c, 1.); }`,
      { a: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } },
    ),
    up = flat(
      `uniform sampler2D a, b; uniform vec2 px; uniform float k; varying vec2 vUv;
       vec3 s(vec2 o){ return texture2D(b, vUv + o * px).rgb; }
       void main(){ vec3 c = s(vec2(0)) * .25 + (s(vec2(-1,0)) + s(vec2(1,0)) + s(vec2(0,-1)) + s(vec2(0,1))) * .125 + (s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * .0625;
         gl_FragColor = vec4(texture2D(a, vUv).rgb + c * k, 1.); }`,
      { a: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.8 } },
    ),
    end = flat(
      `uniform sampler2D a, b; uniform float glow, light, uTime; varying vec2 vUv;
       float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
       // a soft shoulder: dark parts stay as they are, very bright ones go to white slowly
       vec3 film(vec3 x){ x *= .82; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
       void main(){ vec3 c = texture2D(a, vUv).rgb + texture2D(b, vUv).rgb * glow; c = film(c * light);
         c = pow(c, vec3(1. / 2.2)); gl_FragColor = vec4(c + (h(gl_FragCoord.xy) - .5) / 255., 1.); }`,
      { a: { value: null }, b: { value: null }, glow: { value: 0.09 }, light: { value: 1 }, uTime: U.u.uTime },
    );
  let mips = [];
  return {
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
      for (let i = 0; i < 6 && w > 8 && h > 8; i++) {
        w = Math.max(1, w >> 1);
        h = Math.max(1, h >> 1);
        const make = () => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, generateMipmaps: false });
        mips.push([make(), make()]);
      }
    },
    /** main: the finished picture in light, not yet in screen colours. */
    show(main) {
      let from = main;
      mips.forEach(([d], i) => {
        down.uniforms.a.value = from.texture;
        down.uniforms.px.value.set(1 / from.width, 1 / from.height);
        down.uniforms.cut.value = i ? 0 : 0.55;
        run(down, d);
        from = d;
      });
      let last = mips.at(-1)?.[0];
      for (let i = mips.length - 2; i >= 0; i--) {
        up.uniforms.a.value = mips[i][0].texture;
        up.uniforms.b.value = last.texture;
        up.uniforms.px.value.set(1 / last.width, 1 / last.height);
        run(up, mips[i][1]);
        last = mips[i][1];
      }
      end.uniforms.a.value = main.texture;
      end.uniforms.b.value = last?.texture || main.texture;
      run(end, null);
    },
    dispose() {
      mips.flat().forEach(t => t.dispose());
      [copy, down, up, end].forEach(m => m.dispose());
    },
  };
}
