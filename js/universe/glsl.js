// Pieces of shader code that several layers use. Put them at the top of a shader with ${NOISE} and so on.

/** The uniforms that every layer may use. They are shared: put ...U.u into the uniforms of a material. */
export const COMMON = /* glsl */ `
uniform float uTime;   // seconds since the picture opened, for things that shimmer
uniform float uPx;     // pixels in a radian, at the middle of the picture
uniform float uDpr;    // drawn pixels for a CSS pixel
uniform float uWarp;   // 0 standing still or slow, 1 at extreme speed
uniform vec3 uFlow;    // direction of flight on the axes of the camera (z is backwards), length 1, or 0 when still
uniform vec2 uRes;     // size of the picture in drawn pixels
`;

/** hash, noise (value noise, -1 to 1), snoise (simplex noise, -1 to 1), fbm (layers of it), ridged, all in three dimensions. */
export const NOISE = /* glsl */ `
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f*f*f*(f*(f*6.-15.)+10.);
  return 2. * mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
    mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z) - 1.;
}
vec4 permute4(vec4 x){ return mod(((x*34.)+10.)*x, 289.); }
float snoise(vec3 v){
  const vec2 C = vec2(1./6., 1./3.); const vec4 D = vec4(0., .5, 1., 2.);
  vec3 i = floor(v + dot(v, C.yyy)), x0 = v - i + dot(i, C.xxx), g = step(x0.yzx, x0.xyz), l = 1. - g;
  vec3 i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy), x1 = x0 - i1 + C.xxx, x2 = x0 - i2 + C.yyy, x3 = x0 - D.yyy;
  i = mod(i, 289.);
  vec4 p = permute4(permute4(permute4(i.z + vec4(0., i1.z, i2.z, 1.)) + i.y + vec4(0., i1.y, i2.y, 1.)) + i.x + vec4(0., i1.x, i2.x, 1.));
  vec3 ns = (1./7.) * D.wyz - D.xzx; vec4 j = p - 49. * floor(p * ns.z * ns.z), x_ = floor(j * ns.z), y_ = floor(j - 7. * x_);
  vec4 x = x_ * ns.x + ns.yyyy, y = y_ * ns.x + ns.yyyy, h = 1. - abs(x) - abs(y), b0 = vec4(x.xy, y.xy), b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2. + 1., s1 = floor(b1)*2. + 1., sh = -step(h, vec4(0.)), a0 = b0.xzyw + s0.xzyw*sh.xxyy, a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x), p1 = vec3(a0.zw, h.y), p2 = vec3(a1.xy, h.z), p3 = vec3(a1.zw, h.w);
  vec4 n = 1.79284291400159 - .85373472095314 * vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3));
  p0 *= n.x; p1 *= n.y; p2 *= n.z; p3 *= n.w;
  vec4 m = max(.5 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.); m = m * m;
  return 105. * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float fbm(vec3 p, int n){ float a = .5, s = 0.; for (int i = 0; i < n; i++) { s += a * snoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float ridged(vec3 p, int n){ float a = .5, s = 0.; for (int i = 0; i < n; i++) { float v = 1. - abs(snoise(p)); s += a * v * v; p = p * 2.07 + 9.7; a *= .5; } return s; }
`;

/** Colour of something that glows at a temperature in kelvin: vec3 heat(float k). Brightest part is 1. */
export const HEAT = /* glsl */ `
vec3 heat(float k){
  float t = clamp(k, 800., 40000.) / 100.; vec3 c;
  c.r = t <= 66. ? 1. : clamp(1.2929362 * pow(t - 60., -.1332047592), 0., 1.);
  c.g = t <= 66. ? clamp(.39008158 * log(t) - .63184144, 0., 1.) : clamp(1.1298909 * pow(t - 60., -.0755148492), 0., 1.);
  c.b = t >= 66. ? 1. : t <= 19. ? 0. : clamp(.54320679 * log(t - 10.) - 1.19625409, 0., 1.);
  return c * c; // from the screen's scale to light
}
`;

/**
 * How a light that is only a point is drawn. m is its brightness as astronomers count it (a lower number is brighter).
 * For the vertex shader, after COMMON: lamp(m) gives x: width in drawn pixels (gl_PointSize), y: strength of its middle; 0, 0 when
 * it is too faint to be seen. Multiply the strength with steady(d), d being the distance in parsecs: at extreme speed the lights
 * right around the camera would be others in every picture, so they fade there and the streaks take over.
 * For the fragment shader, from SPOT: spot(gl_PointCoord) is the shape.
 * Everything that is only a point goes through this, so that stars, galaxies and satellites fit together.
 */
export const LAMP = /* glsl */ `
uniform float uFaint;  // the faintest magnitude that the eye would still see; four more are drawn, as the dust between the stars
uniform float uStep;   // parsecs flown in one picture
float steady(float pc){ return smoothstep(1.5, 8., pc / max(uStep, 1e-30)); }
vec2 lamp(float m){
  float f = exp2(1.3287714 * (uFaint - m)); // light, 1 at the limit of the eye
  if (f < .02) return vec2(0.);
  float g = log2(1. + f);
  return vec2(uDpr * min(2.6 + .105 * g * g, 44.), min(.62 * log2(1. + .32 * f), 9.) * smoothstep(.02, .06, f));
}
`;

/** A small round middle of nearly the same size for all, and a soft glow that is wider the brighter the light is. Never cut off. */
export const SPOT = /* glsl */ `
float spot(vec2 c){
  vec2 q = c - .5; float r = dot(q, q) * 4.; if (r >= 1.) return 0.;
  float w = 1. / max(length(vec2(dFdx(c.x), dFdy(c.x))), .004), s = .4 * pow(w, .4), e = 1. - r;
  return exp(-r * w * w / (8. * s * s)) * (1. - r * r) + .075 * e * e / (1. + 14. * r);
}
`;

/** The same colour as heat(), for JavaScript: [r, g, b] from 0 to 1. */
export function heat(k) {
  const t = Math.min(40000, Math.max(800, k)) / 100,
    c = v => Math.min(1, Math.max(0, v)) ** 2;
  return [
    t <= 66 ? 1 : c(1.2929362 * (t - 60) ** -0.1332047592),
    c(t <= 66 ? 0.39008158 * Math.log(t) - 0.63184144 : 1.1298909 * (t - 60) ** -0.0755148492),
    t >= 66 ? 1 : t <= 19 ? 0 : c(0.54320679 * Math.log(t - 10) - 1.19625409),
  ];
}
/** Temperature of a star's surface from its colour B-V (Ballesteros 2012). */
export const kelvin = bv => 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
/** The same numbers every time for the same name, for looks that are made up: rnd = dice('HD 1234'); rnd() from 0 to 1. */
export function dice(name) {
  let a = 2166136261;
  for (const c of String(name)) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
