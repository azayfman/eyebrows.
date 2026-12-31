// The shadow that a small thing throws on itself: craters on the ground behind them, solar wings on the hull of a station.
// The thing is drawn once from the direction of the Sun; its own shader then asks whether something stood in the way.
import * as THREE from '../../../vendor/three.mjs';

/** For the fragment shader: shade(point, normal), both on the thing's own axes. 1 in the light, 0 in the shadow. Needs hash13. */
export const SHADE = /* glsl */ `
uniform sampler2D uShade; uniform mat4 uToSun; uniform vec2 uShadeOn;
float shade(vec3 p, vec3 n){
  if (uShadeOn.x <= 0.) return 1.;
  vec3 c = (uToSun * vec4(p + n * uShadeOn.y, 1.)).xyz;
  if (abs(c.x - .5) > .5 || abs(c.y - .5) > .5) return 1.;
  float a = hash13(vec3(gl_FragCoord.xy, 1.)) * 6.2832, s = 0., px = 1. / float(textureSize(uShade, 0).x);
  for (int i = 0; i < 9; i++) {
    float r = sqrt(float(i) + .5) * .62, t = a + float(i) * 2.39996;
    s += step(c.z, texture2D(uShade, c.xy + vec2(cos(t), sin(t)) * r * px).r);
  }
  return mix(1., s / 9., uShadeOn.x);
}
`;

/**
 * pose: shader code for a function vec3 pose(vec3 p) that moves a point as the thing's own vertex shader does, with its uniforms u.
 * reach: radius of a ball around the thing, in its own units.
 */
export function sunShadow(
  U,
  geometry,
  { reach = 1, pose = 'vec3 pose(vec3 p){ return p; }', u = {}, side = THREE.DoubleSide } = {},
) {
  const size = { low: 512, medium: 1024, high: 2048 }[U.q.name],
    to = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType) }),
    cam = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 0, 2 * reach),
    scene = new THREE.Scene(),
    half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1),
    mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: u,
        side,
        colorWrite: false,
        vertexShader: `${pose} void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(pose(position), 1.); }`,
        fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }',
      }),
    );
  mesh.frustumCulled = false;
  scene.add(mesh);
  const uniforms = {
    uShade: { value: to.depthTexture },
    uToSun: { value: new THREE.Matrix4() },
    uShadeOn: { value: new THREE.Vector2(0, (3.2 * reach) / size) }, // strength, and how far a point is lifted off its own surface
  };
  return {
    uniforms,
    /** sun: direction to the Sun on the thing's own axes. strong: 0 to 1, so that shadows can fade in. */
    draw(sun, strong = 1) {
      uniforms.uShadeOn.value.x = strong;
      if (strong <= 0) return;
      cam.position.copy(sun).multiplyScalar(reach);
      cam.up.set(0, 0, 1);
      if (Math.abs(sun.z) > 0.99) cam.up.set(0, 1, 0);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      const { renderer } = U,
        was = renderer.getRenderTarget(),
        auto = renderer.autoClear;
      renderer.autoClear = true;
      renderer.setRenderTarget(to);
      renderer.render(scene, cam);
      renderer.setRenderTarget(was);
      renderer.autoClear = auto;
      uniforms.uToSun.value.copy(half).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    },
    dispose() {
      to.depthTexture.dispose();
      to.dispose();
      mesh.material.dispose();
    },
  };
}
