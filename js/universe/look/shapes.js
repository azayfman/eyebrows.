// The shapes of the nebulae, as pieces of shader code for cloudBox() in cloud.js. All of them are our own designs, made after what is
// published about size, structure and orientation. p goes from -1 to 1. Seen from the Sun x points west (to the right), y north, z to us.

/** Kinds that fit any nebula of the same sort: they differ by seed and by the numbers a, b and c. */
export const KINDS = {
  /** Gas around young stars, with a hollow blown by them, a bright wall, dust and fingers that point at the star. a: stretch xyz, size of the hollow. b: dust, threads, how open to the front, clumps. */
  hii: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .33, .20) + warp(p * 1.1 + .4, .055), c = p - uStars[0].xyz;
    float body = 1. - smoothstep(.40, .92, length(w * uA.xyz) + .12 * S(p * .5 + .2));
    float r = length(c * uA.xyz) + .13 * S(p * .6 + .6) + .05 * S(p * 1.9), hollow = smoothstep(uA.w * .55, uA.w * 1.1, r);
    float open = smoothstep(.0, .5, c.z * uB.z + .1 * S(p * .7)) * (1. - smoothstep(.45, .8, length(c.xy)));
    float wall = bump(r - uA.w * 1.12, .13), t = T(w * .42), t2 = T(w * 1.25 + .2);
    vec3 dir = c / (length(c) + 1e-3); float finger = smoothstep(.12, .62, S(dir * .42 + length(c) * .10) + .45 * S(w * .8 + .3) + .25 * F(w * .35));
    float gas = body * hollow * (.10 + .55 * wall + uB.y * t * (.35 + t2)) * (1. - .75 * open);
    float dust = body * smoothstep(uA.w * .75, uA.w * 1.35, r) * (finger * uB.x + .22 * t * uB.x + uB.w * smoothstep(.45, .9, H(w * .5) * .8 + .3 * t2)) * (1. - .85 * open);
    return vec4(gas + dust * .35, dust, 0., 0.); }`,
  /** Starlight on dust. a: stretch xyz, clumps. */
  reflect: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .4, .24) + warp(p * 1.4, .05); float body = 1. - smoothstep(.25, .92, length(w * uA.xyz));
    float wisps = T(vec3(w.x * .35, w.y * 1.1, w.z * .6) + .15 * S(w * .5)), d = body * body * (.18 + .8 * wisps * wisps + uA.w * smoothstep(.2, .8, S(w * .7)));
    return vec4(d * .10, d, 0., 0.); }`,
  /** A dark cloud. a: stretch xyz, how torn. */
  dark: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .38, .30) + warp(p * 1.2, .08); float body = 1. - smoothstep(.18, .9, length(w * uA.xyz) + uA.w * .3 * S(w * .8));
    float d = body * (.35 + .9 * T(w * .55)) * (.6 + .6 * T(w * 1.6 + .3)); return vec4(d * .06, d, 0., 0.); }`,
  /** What is left of an exploded star: a thin wrinkled shell of threads. a: radius, thickness, how broken, filling. b: stretch xyz, hue. */
  remnant: `vec4 shape(vec3 p){
    vec3 q = p * uB.xyz, w = q + warp(q * .45, .16) + warp(q * 1.6, .035); float r = length(w), k = uA.x;
    float torn = smoothstep(-.35, .35, S(q * .55 + .5) + uA.z * .5 - .2), sheet = bump(r - k + .05 * S(q * 1.3), uA.y);
    float t = T(w * .7 + .1), t2 = T(w * 2.1 + .5), lines = pow(t, 1.4) * (.3 + 1.3 * t2);
    float second = bump(r - k * .86 + .07 * S(q * .9 + .3), uA.y * 1.3) * smoothstep(.0, .5, S(q * .7 + .8));
    float own = (sheet * torn + .55 * second) * lines + uA.w * (1. - smoothstep(k * .5, k * 1.05, r)) * (.25 + .5 * H(w * .6));
    return vec4(0., .05 * own, own * .75, clamp(uB.w + .75 * S(q * 1.1 + .6) + .4 * (k - r) / uA.y * .3, 0., 1.)); }`,
  /** The shed skin of a dying star. a: radii of the shell xyz, thickness. b: waist (0 round, 1 two lobes), faint outer halo, knots, -. c: tilt x, tilt y, inner shell. */
  planetary: `vec4 shape(vec3 p){
    vec3 q = p; q.yz *= turn(uC.x); q.xz *= turn(uC.y); q += warp(q * .8, .035) + warp(q * 2.4, .012);
    float rho = length(q.xy), lobe = mix(1., .32 + 1.05 * smoothstep(.0, .62, abs(q.z)) * (1. - .4 * smoothstep(.62, 1., abs(q.z))), uB.x);
    float r = length(vec3(q.xy / (uA.xy * lobe), q.z / uA.z)), t = T(q * .9), t2 = T(q * 2.6);
    float shell = bump(r - 1., uA.w) * (.55 + .7 * t) * (.7 + .5 * t2), belt = bump(rho - uA.x * .55, .09) * bump(q.z, .11) * uB.x * 1.2;
    float inner = uC.z * bump(length(q / uA.xyz) - .52, uA.w * .8) * (.5 + .8 * t2), fill = .10 * (1. - smoothstep(.7, 1.05, r));
    vec3 dir = q / (length(q) + 1e-3); float rays = smoothstep(.35, .8, T(dir * .9 + length(q) * .06));
    float halo = uB.y * smoothstep(1.75, 1.0, r) * smoothstep(.9, 1.15, r) * (.10 + .30 * rays);
    float knots = uB.z * bump(r - .93, .10) * smoothstep(.62, .9, H(vec3(dir * 2.2 + r * .15)));
    return vec4(shell + belt + inner + fill + halo + knots * .5, knots * .8 + belt * .35 + shell * .10, 0., 0.); }`,
};

/** The great ones, each with a shape of its own. */
export const GREAT = {
  // A bowl in the front of a dark cloud, open to us. The Trapezium stars stand in it and light it up; wings of gas are its rim
  orion: `
    float bowl(vec2 q){ float a = atan(q.y, q.x), r = length(q * vec2(1., .88)); return -.34 + .92 * r * r * (1. + .25 * sin(a * 2. + .7)) - .30 * smoothstep(.55, 1., r); }
    vec4 shape(vec3 p){
      vec3 w = p + warp(p * .42, .10) + warp(p * 1.25 + .3, .035); vec2 q = w.xy - vec2(.02, -.10);
      float rim = length(q * vec2(1., .9)), z0 = bowl(q) + .11 * S(vec3(w.xy * .7, .2)) + .045 * T(vec3(w.xy * 1.5, w.z)); // the lit surface
      z0 += .10 * smoothstep(-.02, .05, dot(q - vec2(-.10, .02), normalize(vec2(-.72, -.70)))) * (1. - smoothstep(.12, .3, length(q - vec2(-.12, -.04)))); // the bar, south-east of the four stars
      float deep = z0 - w.z, back = 1. - smoothstep(.62, .95, length(p * vec3(1., .95, 1.05)) + .10 * S(p * .7));
      float t = T(w * .6), t2 = T(w * 1.8 + .4), sweep = T(vec3(length(q) * 1.6, atan(q.y, q.x) * .22, w.z * .7));
      float wall = smoothstep(-.015, .055, deep) * back, skin = wall * bump(deep - .05, .11);
      float gas = skin * (.35 + .55 * t + .35 * t2) + wall * .22 + .22 * back * smoothstep(-.22, .0, deep) * sweep * t2 * 1.6;
      gas += .30 * bump(rim - .60 - .08 * S(w * .8), .11) * smoothstep(-.5, .25, .4 * q.x - q.y) * bump(w.z + .02, .30) * (.25 + sweep) * back; // the wings, brightest in the south and west
      // the dark bay that reaches in from the north-east, in front of it all
      float bay = 1. - smoothstep(.05, .19, stick(w, vec3(-.03, .11, .10), vec3(-.42, .44, .22)) + .06 * S(w * 1.1) + .03 * t);
      bay = max(bay, .8 * (1. - smoothstep(.02, .13, stick(w, vec3(-.10, .30, .06), vec3(.30, .40, .08)) + .05 * S(w * 1.3 + .4))));
      float dust = wall * smoothstep(.05, .30, deep) * (.5 + .5 * t) + bay * (.45 + .5 * t2) + skin * .10;
      // the small round one in the north (M43), with a star of its own
      float m43 = length(w - vec3(.03, .50, .05)) + .03 * S(w * 1.7);
      gas = mix(gas, .30 + .3 * t2, .8 * (1. - smoothstep(.10, .15, m43)) * smoothstep(.02, .07, m43)); dust *= 1. - .9 * (1. - smoothstep(.09, .14, m43));
      return vec4(gas, dust, 0., 0.); }`,
};
