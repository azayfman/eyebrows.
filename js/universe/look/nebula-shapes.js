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
    float gas = body * hollow * (.05 + .42 * wall * (.35 + t2) + uB.y * .9 * t * t * (.35 + t2)) * (1. - .75 * open);
    float dust = body * smoothstep(uA.w * .75, uA.w * 1.35, r) * (finger * uB.x + .22 * t * uB.x + uB.w * smoothstep(.45, .9, H(w * .5) * .8 + .3 * t2)) * (1. - .85 * open);
    dust = max(dust, body * uB.w * smoothstep(.62, .92, T(w * .38 + .63) * .75 + .3 * t2) * smoothstep(-.1, .25, w.z)); // lanes in front of the glow
    return vec4(gas + dust * .3, dust, 0., 0.); }`,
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
    float t2 = T(w * 1.9 + .5), lines = .22 + .55 * net(w * .55 + .1) * (.35 + .9 * t2) + .35 * t2;
    float second = bump(r - k * .86 + .07 * S(q * .9 + .3), uA.y * 1.3) * smoothstep(.0, .5, S(q * .7 + .8));
    float own = (sheet * torn + .55 * second) * lines + uA.w * (1. - smoothstep(k * .5, k * 1.05, r)) * (.25 + .5 * H(w * .6));
    return vec4(0., .05 * own, own * .75, clamp(uB.w + .75 * S(q * 1.1 + .6) + .4 * (k - r) / uA.y * .3, 0., 1.)); }`,
  /** The shed skin of a dying star. a: radii of the shell xyz, thickness. b: waist (0 round, 1 two lobes), faint outer halo, knots, -. c: tilt x, tilt y, inner shell. */
  planetary: `vec4 shape(vec3 p){
    vec3 q = p; q.yz *= turn(uC.x); q.xz *= turn(uC.y); q += warp(q * .8, .035) + warp(q * 2.4, .012);
    float rho = length(q.xy), lobe = mix(1., .32 + 1.05 * smoothstep(.0, .62, abs(q.z)) * (1. - .4 * smoothstep(.62, 1., abs(q.z))), uB.x);
    float r = length(vec3(q.xy / (uA.xy * lobe), q.z / uA.z)), t = T(q * .9), t2 = T(q * 2.6);
    vec3 way = q / (length(q) + 1e-3); float comb = T(way * 1.6 + length(q) * .1), shell = (bump(r - 1., uA.w) * .7 + .8 * bump(r - 1.02, uA.w * .32)) * (.25 + .8 * t * t + .75 * comb * t2), belt = bump(rho - uA.x * .55, .09) * bump(q.z, .11) * uB.x * 1.2;
    float inner = uC.z * bump(length(q / uA.xyz) - .52, uA.w * .8) * (.5 + .8 * t2), fill = .10 * (1. - smoothstep(.7, 1.05, r));
    float rays = smoothstep(.3, .9, T(way * .9 + length(q) * .06));
    float halo = uB.y * smoothstep(1.75, 1.0, r) * smoothstep(.9, 1.15, r) * (.10 + .30 * rays);
    float knots = uB.z * bump(r - .93, .10) * smoothstep(.62, .9, H(vec3(way * 2.2 + r * .15)));
    return vec4(shell + belt + inner + fill + halo + knots * .5, knots * .8 + belt * .35 + shell * .10, 0., 0.); }`,
};

/** The great ones, each with a shape of its own. */
export const GREAT = {
  // The front of a dark cloud, hollowed out by the four Trapezium stars. They stand at the north-eastern edge of a wide faint bowl; its rim
  // sweeps away from them as two wings, and a dark bay cuts in from the east right up to the stars
  orion: `vec4 shape(vec3 p){
      vec3 w = p + warp(p * .42, .08) + warp(p * 1.25 + .3, .030); vec2 q = w.xy - vec2(.04, -.05), k = w.xy - vec2(-.16, .33);
      float R = length(q * vec2(1., .92)), core = exp(-dot(k, k) * 9.), t = T(w * .6), t2 = T(w * 1.8 + .4);
      // the lit surface: far behind the bowl, closest right behind the stars
      float z0 = -.36 + .70 * R * R + .17 * core + .10 * S(vec3(w.xy * .7, .2)) + .04 * T(vec3(w.xy * 1.5, w.z));
      z0 += .12 * smoothstep(-.02, .05, dot(k - vec2(-.07, -.07), vec2(-.72, -.70))) * (1. - smoothstep(.10, .26, length(k - vec2(-.10, -.12)))); // the bright bar south-east of the stars
      float deep = z0 - w.z, back = 1. - smoothstep(.62, .90, length(p) + .10 * S(p * .7)), wall = smoothstep(-.015, .055, deep) * back, skin = wall * bump(deep - .05, .10);
      float gas = (skin * (.30 + .55 * t + .45 * t2) + wall * .16) * mix(.70, 1., core) + .10 * back * core * t2 * smoothstep(-.2, .0, deep);
      // the wings: the rim of the bowl, strong near the stars, gone on the far side
      float turned = acos(clamp(dot(normalize(q + 1e-4), vec2(-.47, .88)), -1., 1.)), wing = 1. - smoothstep(.7, 2.7, turned + .5 * S(p * .6));
      float sweep = T(vec3(R * 1.9, atan(q.y, q.x) * .20, w.z * .6)), fine = T(vec3(R * 4.6, atan(q.y, q.x) * .55, w.z * 1.4));
      gas += 2.4 * back * wing * bump(w.z + .02, .30) * (bump(R - .60 - .05 * S(w * .7), .075) * (.20 + .9 * sweep * (.4 + fine)) + .35 * smoothstep(.25, .6, R) * (1. - smoothstep(.6, .72, R)) * sweep * fine);
      // the dark bay in front of it all, wide in the east and pointed at its end, and the lane towards the small round one in the north
      vec3 from_ = vec3(-.92, .50, .22), to_ = vec3(-.175, .345, .10), way = to_ - from_; float along = clamp(dot(w - from_, way) / dot(way, way), 0., 1.);
      float bay = 1. - smoothstep(-.02, .06, length(w - from_ - way * along) - mix(.20, .050, pow(along, .8)) + .045 * S(w * 1.4) + .03 * (t - .4));
      bay = max(bay, .75 * (1. - smoothstep(.01, .08, stick(w, vec3(-.30, .42, .06), vec3(.16, .52, .04)) + .035 * S(w * 1.5 + .4))));
      float dust = wall * smoothstep(.16, .55, deep) * (.12 + .3 * t) + bay * (.55 + .45 * t2) + skin * .08;
      float m43 = length(w - vec3(-.25, .56, .03)) + .03 * S(w * 1.7), inside = 1. - smoothstep(.09, .14, m43);
      gas = mix(gas, .30 + .3 * t2, .85 * inside * smoothstep(.02, .06, m43)); dust *= 1. - .9 * inside;
      return vec4(gas, dust, 0., 0.); }`,
  // A wide cloud cut by a V of dark dust, with two clusters and the bright patch around the star Eta Carinae
  carina: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .36, .16) + warp(p * 1.2 + .3, .045); float body = 1. - smoothstep(.35, .95, length(w * vec3(.92, 1., 1.15)) + .12 * S(p * .6));
    float t = T(w * .55), t2 = T(w * 1.7 + .2), h = length(w - uStars[0].xyz) + .10 * S(p * .9), wall = bump(h - .24, .10) + .6 * bump(h - .52, .16);
    float gas = body * (.10 + .55 * wall * (.4 + t) + .9 * t * t2) * smoothstep(.05, .2, h);
    // the two arms of the V meet south of the middle
    float v1 = stick(w, vec3(.06, -.10, .16), vec3(-.52, -.44, .30)), v2 = stick(w, vec3(.06, -.10, .16), vec3(.30, .52, .26)), rag = .10 * S(w * 1.1) + .07 * t2;
    float dust = max(1. - smoothstep(.03, .17, v1 + rag), 1. - smoothstep(.02, .14, v2 + rag)) * (.35 + .8 * t);
    dust = max(dust, .9 * (1. - smoothstep(.03, .09, stick(w, vec3(-.03, .02, .14), vec3(-.02, .13, .14)) + .05 * S(w * 2.2)))); // the Keyhole
    dust += body * .25 * smoothstep(.35, .75, H(w * .6)) * step(w.z, .0) + body * .20 * t * smoothstep(.45, .8, h);
    return vec4(gas + dust * .3, dust, 0., 0.); }`,
  // A hollow with a dark wall from which long fingers stand up towards the cluster in the north-west
  eagle: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .36, .17) + warp(p * 1.2, .045), c = w - uStars[0].xyz; float body = 1. - smoothstep(.38, .92, length(w * vec3(1.05, .9, 1.)) + .12 * S(p * .5));
    float t = T(w * .5), t2 = T(w * 1.5 + .2), r = length(c) + .10 * S(p * .8), wall = bump(r - .42, .13);
    float gas = body * smoothstep(.12, .34, r) * (.10 + .6 * wall * (.4 + t2) + .75 * t * t2), dust = body * smoothstep(.36, .62, r) * (.35 * t + .5 * smoothstep(.4, .8, H(w * .55)));
    float f1 = stick(w, vec3(-.10, -.10, .02), vec3(-.30, -.42, .0)), f2 = stick(w, vec3(-.03, -.16, .05), vec3(-.20, -.45, .02)), f3 = stick(w, vec3(.03, -.22, .0), vec3(-.12, -.48, .0)), f4 = stick(w, vec3(-.34, .16, .05), vec3(-.62, .02, .05));
    float pillar = max(max(1. - smoothstep(.015, .075, f1 + .02 * S(w * 2.6)), 1. - smoothstep(.01, .055, f2 + .02 * S(w * 2.6))), max(1. - smoothstep(.01, .05, f3 + .02 * S(w * 2.6)), 1. - smoothstep(.01, .06, f4 + .02 * S(w * 2.6))));
    dust = max(dust, pillar); return vec4(gas + pillar * .6, dust, 0., 0.); }`,
  // The three pillars in the middle of the Eagle Nebula: dense gas that resists the light from above, with small fingers at their tops
  pillars: `
    float pole(vec3 w, vec3 top, vec3 foot, float a, float b){ vec3 d = foot - top; float k = clamp(dot(w - top, d) / dot(d, d), 0., 1.); return length(w - top - d * k) - mix(a, b, k); }
    vec4 shape(vec3 p){
      vec3 w = p + warp(p * .55, .085) + warp(p * 1.7 + .2, .032); float t = T(w * .8), t2 = T(w * 2.2);
      float a = pole(w, vec3(-.36, .62, .05), vec3(-.42, -.75, .0), .075, .20), b = pole(w, vec3(-.02, .26, -.05), vec3(-.12, -.8, -.05), .065, .17), c = pole(w, vec3(.27, -.02, .10), vec3(.14, -.85, .05), .05, .15);
      a = min(a, min(pole(w, vec3(-.27, .70, .07), vec3(-.36, .40, .05), .02, .05), pole(w, vec3(-.46, .52, .02), vec3(-.40, .2, .0), .018, .05)));
      b = min(b, min(pole(w, vec3(.05, .34, -.04), vec3(-.02, .1, -.05), .016, .04), pole(w, vec3(-.08, .33, -.08), vec3(-.05, .05, -.05), .014, .045))); c = min(c, pole(w, vec3(.33, .07, .11), vec3(.24, -.2, .1), .015, .04));
      float foot = w.y + .74 + .12 * S(p * .9), d = min(min(a, b), min(c, foot)) + .05 * (t - .4) + .025 * (t2 - .4);
      float solid = 1. - smoothstep(-.035, .02, d), skin = bump(d - .012, .035), mist = smoothstep(.30, .0, d) * .10 * (.3 + t) + .035 * (1. - smoothstep(.4, .95, length(p)));
      float wind = .10 * smoothstep(.16, .0, d) * smoothstep(-.2, .6, w.y) * t2; // gas that boils off
      return vec4(skin * .75 + solid * .55 + mist + wind, solid * (.75 + .25 * t), 0., 0.); }`,
  // A round glowing cloud cut into three by dark lanes, with a blue part in the north
  trifid: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .5, .10) + warp(p * 1.5, .035), s = w - vec3(.0, -.16, 0.), n = w - vec3(-.05, .56, -.05); float r = length(s) + .06 * S(p * .9), t = T(w * .7), t2 = T(w * 2.);
    float ball = 1. - smoothstep(.34, .50, r), gas = ball * smoothstep(.03, .14, r) * (.22 + .5 * t + .5 * bump(r - .36, .12)), lane = 1.;
    for (int i = 0; i < 3; i++) { float a = 1.35 + float(i) * 2.1 + .25 * sin(float(i) * 7.); vec3 e = vec3(cos(a), sin(a), .0) * .62; lane = min(lane, stick(vec3(s.xy, s.z * .5 - .12), vec3(.0), e) + .05 * S(w * 1.4) + .02 * t2); }
    float dust = (1. - smoothstep(.015, .07, lane)) * (1. - smoothstep(.45, .65, r)) * step(-.2, s.z) + .4 * smoothstep(.42, .56, r) * (1. - smoothstep(.6, .85, length(p))) * t * step(s.z, .1);
    float blue = (1. - smoothstep(.12, .36, length(n) + .06 * S(p * 1.1))) * (.25 + .6 * t); return vec4(gas + dust * .25, dust + blue, 0., 0.); }`,
  // A dark cloud in front of a glowing curtain. A piece of it stands out to the west and looks like the head of a horse, its nose to the
  // north. The outline follows the plates of the Digitized Sky Survey; tap: a stick with two ends of different thickness (x, y, radius)
  horsehead: `
    float tap(vec3 p, vec3 a, vec3 b){ vec2 d = b.xy - a.xy; float h = clamp(dot(p.xy - a.xy, d) / dot(d, d), 0., 1.); return length(vec3(p.xy - a.xy - d * h, p.z)) - mix(a.z, b.z, h); }
    vec4 shape(vec3 p){
      vec3 w = p + warp(p * 1.1, .022) + warp(p * 3.1, .010); float t = T(w * 1.3), t2 = T(w * 3.2), all = 1. - smoothstep(.40, .97, length(p));
      vec3 h = vec3(w.xy, (w.z - .12) * .75) / 1.28;
      float d = min(tap(h, vec3(.064, .196, .050), vec3(.112, .108, .056)), tap(h, vec3(.112, .108, .056), vec3(.190, .040, .058)));
      d = min(d, min(tap(h, vec3(.180, .062, .032), vec3(.246, .064, .008)), tap(h, vec3(.160, -.020, .075), vec3(.132, -.150, .055))));
      d = min(d, min(tap(h, vec3(.132, -.150, .055), vec3(.0, -.190, .044)), tap(h, vec3(.0, -.190, .044), vec3(-.40, -.165, .055))));
      d = min(d, min(tap(h, vec3(.100, -.040, .088), vec3(-.13, -.035, .080)), tap(h, vec3(-.13, -.035, .080), vec3(-.60, .06, .22))));
      d = 1.28 * min(d, tap(h, vec3(.09, -.11, .07), vec3(-.30, -.09, .07))) + .022 * (t2 - .4) + .02 * (t - .4) - .006;
      float horse = 1. - smoothstep(-.022, .020, d), ridge = .02 + .09 * S(vec3(.2, w.y * .8, .4));
      // the rest of the cloud is thinner and has a soft edge
      float east = (1. - smoothstep(-.42, .0, w.x - ridge + .10 * (t - .4))) * bump(w.z - .10, .30) * (.30 + .5 * t + .2 * t2);
      // only its rim is lit, from behind: the side that we see stays black
      float skin = bump(d - .012, .020) * smoothstep(-.10, .12, w.x) * (1. - smoothstep(-.02, .08, w.z - .12)) * .5;
      float curtain = bump(w.z + .38 + .08 * S(p * .5), .20) * smoothstep(-.55, .02, w.x - ridge) * (.42 + .30 * T(vec3(w.x * 2.2, w.y * .6, .3)) + .16 * t + .30 * bump(w.x - ridge - .06, .12));
      return vec4((curtain + skin) * all, max(horse, east * .55) * all, 0., 0.); }`,
  // Glowing gas behind a branching dark lane that splits it like the trunk of a tree
  flame: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .5, .10) + warp(p * 1.6, .035); float t = T(w * .7), t2 = T(w * 2.), body = 1. - smoothstep(.35, .85, length(w * vec3(1.1, .9, 1.2)) + .1 * S(p * .7));
    float gas = body * bump(w.z + .12, .35) * (.30 + .5 * t + .4 * t2); vec3 q = vec3(w.xy, (w.z - .16) * .55);
    float k = stick(q, vec3(.02, -.70, 0.), vec3(-.02, .55, 0.)) - .05; k = min(k, stick(q, vec3(.0, -.1, 0.), vec3(.34, .32, 0.)) - .012); k = min(k, stick(q, vec3(.0, .05, 0.), vec3(-.32, .42, 0.)) - .012); k = min(k, stick(q, vec3(.0, -.32, 0.), vec3(-.36, -.10, 0.)) - .01);
    float dust = (1. - smoothstep(-.01, .06, k + .04 * S(w * 1.6) + .03 * (t2 - .4))) * (1. - smoothstep(.6, .9, length(p))); return vec4(gas + .2 * dust, dust + body * .25 * t * step(w.z, -.2), 0., 0.); }`,
  // Glowing gas behind a dark cloud that cuts out a gulf: the same cloud gives the North America Nebula and the Pelican their outlines
  america: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .42, .13) + warp(p * 1.3, .045); float t = T(w * .55), t2 = T(w * 1.7 + .2), body = 1. - smoothstep(.45, .95, length(w * vec3(.92, 1., 1.3)) + .10 * S(p * .6));
    float land = max(1. - smoothstep(.22, .46, length(w.xy - vec2(-.30, .20))), max(1. - smoothstep(.06, .17, stick(vec3(w.xy, 0.), vec3(-.30, -.05, 0.), vec3(-.40, -.62, 0.))), 1. - smoothstep(.10, .28, length((w.xy - vec2(.50, .06)) * vec2(1., .75)))));
    float gas = body * bump(w.z + .15, .30) * (.12 + land * (.35 + .6 * t + .5 * t2)), coast = bump(land - .5, .28) * .35 * t2;
    float gulf = (1. - smoothstep(.10, .34, stick(vec3(w.xy, w.z * .7 - .15), vec3(.02, -.42, 0.), vec3(.10, .40, 0.)) + .10 * S(w * .8) + .06 * t)) * (.45 + .6 * t);
    return vec4(gas + coast * body, gulf + body * .22 * t * step(w.z, -.3), 0., 0.); }`,
  // A long ribbon of threads, lit from the south
  california: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .5, .12) + warp(p * 1.4, .04); w.xy *= turn(.35); float t = T(w * vec3(.5, 1.5, 1.)), t2 = T(w * vec3(1.4, 3.2, 2.2)), body = (1. - smoothstep(.5, .92, abs(w.x))) * (1. - smoothstep(.13, .36, length(vec2(w.y + .10 * w.x * w.x, w.z * .7)) + .08 * S(p * .8)));
    float g = body * (.12 + .75 * t + .8 * t * t2 + .35 * bump(w.y + .17, .07)); return vec4(g, body * .3 * smoothstep(-.05, .15, w.y) * t, 0., 0.); }`,
  // Threads around a blue glow: the Crab. The threads carry the heavy elements, the glow comes from fast electrons of the pulsar in the middle
  crab: `vec4 shape(vec3 p){
    vec3 q = p; q.xy *= turn(-.75); q /= vec3(.86, .60, .62); vec3 w = q + warp(q * .55, .16) + warp(q * 1.7, .04); float r = length(w), in_ = 1. - smoothstep(.55, 1.02, r + .06 * S(q * 1.2));
    float n1 = net(w * .50 + .1), n2 = net(w * 1.25 + .3), cage = smoothstep(.30, .80, r) * in_ * (n1 * .75 + n2 * .45 + n1 * n2 * .8) * (.35 + .9 * T(w * 1.8));
    float glow = pow(in_, 1.4) * (.10 + .20 * T(vec3(w.xy * .8, w.z * .8)) + .05 * S(w * .8)) * exp(-r * r * 1.4);
    // from red threads over green ones to the blue of the glow
    return vec4(0., cage * .22, clamp(cage * .95 + glow * .5, 0., 1.), clamp(glow * 1.5 / (glow * 1.5 + cage * 1.3 + .001) + .25 * S(w * .5), 0., 1.)); }`,
  // Shells inside shells, two caps along the long axis and thin jets: the Cat's Eye
  cat: `
    float egg(vec3 q, vec3 r, float k){ return bump((length(q / r) - 1.) * min(r.x, r.z), k); }
    vec4 shape(vec3 p){
      vec3 q = p; q.xy *= turn(.55); q.yz *= turn(.5); q += warp(q * 1.1, .022); float t = T(q * 1.1), t2 = T(q * 3.);
      float g = .75 * egg(q, vec3(.20, .33, .20), .030) + .50 * egg(q - vec3(0., .30, 0.), vec3(.25, .22, .25), .026) + .50 * egg(q + vec3(0., .30, 0.), vec3(.25, .22, .25), .026);
      vec3 u = q; u.xy *= turn(-.9); g += .38 * egg(u, vec3(.40, .29, .36), .024) + .9 * (bump(length(q - vec3(.05, .60, 0.)), .05) + bump(length(q + vec3(.05, .60, 0.)), .05));
      g += .5 * (1. - smoothstep(.0, .022, stick(q, vec3(.05, .60, 0.), vec3(.12, .84, 0.)))) + .5 * (1. - smoothstep(.0, .022, stick(q, vec3(-.05, -.60, 0.), vec3(-.12, -.84, 0.))));
      float r = length(p); for (int i = 0; i < 4; i++) g += .055 * bump(r - .52 - float(i) * .105, .018); g += .06 * (1. - smoothstep(.2, .8, r));
      return vec4(g * (.45 + .6 * t + .4 * t2), .05 * g, 0., 0.); }`,
  // Two bubbles of dust that a star threw out, narrow where they meet, with a ragged skirt between them. The near one, in the south-east,
  // comes towards us: the axis leans 41 degrees out of our line of sight (Smith 2006). Their skin is full of cells and dark lanes
  homunculus: `vec4 shape(vec3 p){
    vec3 q = p; q.xy *= turn(-.80); q.yz *= turn(.70); vec3 w = q + warp(q * 1.1, .030) + warp(q * 2.9, .014); float a = abs(w.y), rho = length(w.xz), x = clamp(a / .88, 0., 1.);
    float prof = .045 + .36 * pow(sin(3.1416 * pow(x, .80)), .62) * step(a, .88), d = rho - prof, slope = mix(1., .55, smoothstep(.65, .95, x));
    float t = T(w * 1.4), cells = H(w * 2.1), lanes = net(w * 1.05), skin = a < .90 ? bump(d * slope + .02, .040) : 0.;
    skin = max(skin, bump(a - .86, .035) * (1. - smoothstep(.02, .14, rho)));
    float ang = atan(w.z, w.x), rays = T(vec3(cos(ang), sin(ang), 0.) * 1.3 + .2), skirt = bump(w.y + .02 * S(w * 1.2), .030) * smoothstep(.06, .14, rho) * (1. - smoothstep(.30, .62, rho + .22 * (.5 - rays))) * (.15 + 1.1 * rays * rays);
    float dust = skin * clamp(.16 + .95 * cells * cells + .30 * t - .30 * lanes, .04, 1.) + skirt * .45; return vec4(.10 * skirt + .06 * skin, dust, .12 * skirt, .1); }`,
  // Three rings around the place of an exploded star, and the young remnant that has just reached the inner one
  sn1987a: `vec4 shape(vec3 p){
    vec3 q = p; q.yz *= turn(.75); q.xy *= turn(.15); float a = atan(q.y, q.x), rho = length(q.xy), t = T(q * 2.2);
    float ring = exp(-(pow((rho - .28) / .022, 2.) + pow(q.z / .022, 2.))) * (.45 + .9 * pow(.5 + .5 * cos(a * 14. + 2. * S(q * 2.)), 2.));
    float outer = exp(-(pow((rho - .60) / .020, 2.) + pow((abs(q.z) - .52) / .020, 2.))) * (.4 + .4 * t); vec3 e = q * vec3(1.5, 1., 1.); float ash = 1. - smoothstep(.02, .15, length(e) + .04 * S(q * 2.4));
    float haze = .05 * bump(rho - mix(.28, .60, smoothstep(0., .52, abs(q.z))), .05) * step(abs(q.z), .56);
    return vec4(0., 0., ring + .45 * outer + .5 * ash * (.4 + t) + haze, clamp(.15 + ring * .55 + .5 * ash, 0., 1.)); }`,
  // Knots and threads flung out by a young remnant: Cassiopeia A
  casa: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .7, .10) + warp(p * 2.1, .035); float r = length(w) * 1.08, t = T(w * 1.2), t2 = T(w * 3.1), h = H(w * 1.9), k = smoothstep(-.25, .3, S(p * .75 + .2));
    float ring = bump(r - .64 + .06 * S(p * 1.3), .075) * (1.1 * net(w * .8) * (.4 + t2) + 1.1 * pow(h, 4.) + .25 * t * t2) * (.12 + 1.1 * k), rim = .22 * bump(r - .87, .022) * (.5 + t), haze = .07 * (1. - smoothstep(.5, .88, r));
    vec3 j = p; j.xy *= turn(-.45); float jet = (1. - smoothstep(.0, .10, abs(j.y) - .12 * (-j.x - .5))) * smoothstep(-.95, -.75, j.x) * smoothstep(-.45, -.6, j.x) * bump(p.z, .16) * t2;
    return vec4(0., .1 * ring, ring + rim + haze + .5 * jet, clamp(.35 + .9 * S(p * .9 + .7) + .4 * (r - .6), 0., 1.)); }`,
  // A dark cloud around several stars, each of which colours its own part
  rho: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .40, .17) + warp(p * 1.3, .05); float t = T(w * .5), t2 = T(w * 1.6), body = 1. - smoothstep(.40, .95, length(p * vec3(.95, .9, 1.4)) + .10 * S(p * .7));
    float core = 1. - smoothstep(.05, .28, stick(w, vec3(.02, .06, .0), vec3(-.20, .16, -.02)) + .08 * S(w * .9)), s1 = 1. - smoothstep(.02, .13, stick(w, vec3(-.18, .10, .02), vec3(-.92, .02, .0)) + .06 * S(w * 1.2) + .03 * t2), s2 = 1. - smoothstep(.02, .10, stick(w, vec3(-.2, .3, .02), vec3(-.85, .5, .0)) + .06 * S(w * 1.2 + .4) + .03 * t2);
    float d = body * (.10 + .22 * t * t2 + .16 * t) + core * (.4 + .5 * t) + max(s1, .8 * s2) * (.35 + .5 * t); return vec4(body * .10 * t + .05 * d, d, 0., 0.); }`,
  // Thin wavy sheets of gas at the edge of an old explosion: long threads in the east and the west, little between them, open in the south
  veil: `vec4 shape(vec3 p){
    vec3 w = p * vec3(1.02, .95, 1.) + warp(p * .5, .10) + warp(p * 1.7, .028); float r = length(w), lon = atan(w.x, w.y), k = .80 + .05 * S(p * 1.2);
    float a = S(vec3(lon * .30, w.z * .9, r * 2.4)), b = S(vec3(lon * .42 + .3, w.z * 1.5 + .4, r * 3.4 + .2)), threads = 1.2 * exp(-34. * a * a) + .9 * exp(-34. * b * b);
    float east = bump(w.x + .74, .26) * (1. - .7 * smoothstep(.25, .75, w.y)), west = bump(w.x - .76, .20), wedge = .7 * bump(w.x - .22, .17) * bump(w.y - .50, .26) * step(0., w.z);
    float much = (.07 + 1.2 * east + .95 * west + wedge) * (1. - .85 * smoothstep(-.45, -.8, w.y)) * smoothstep(-.75, .15, S(p * .55 + .5) + .25);
    float gas = bump(r - k, .034) * much * (.05 + threads * (.35 + T(p * 2.2)));
    return vec4(0., 0., gas, clamp(.5 + 9. * (r - k) + .45 * S(p * 1.4 + .6), 0., 1.)); }`,
  // One half of a huge thin shell
  loop: `vec4 shape(vec3 p){
    vec3 w = p * vec3(1., .92, 1.) + warp(p * .35, .12) + warp(p * 1.3, .05); float t = T(w * .7), t2 = T(w * 2.1), R = length(w.xy), side = smoothstep(.42, -.30, w.x + .35 * w.y);
    // a ring, not a shell: seen from the Earth it is a thin arc, bright in the east
    float a = length(vec2(R - .76, w.z * .42)), b = length(vec2(R - .68 - .06 * S(p * .8), w.z * .42 + .02)), s = bump(a, .040) + .30 * bump(b, .030);
    return vec4(0., 0., s * (.10 + 1.5 * net(w * .6) * (.3 + t2) + .5 * t) * side * (.65 + .35 * S(p * .6)), 0.); }`,
  // Starlight on dust that streams past the Seven Sisters: fine parallel threads
  pleiades: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .35, .15), q = w; q.xy *= turn(.55); float t = T(vec3(q.x * .28, q.y * 1.6, q.z * .8)), t2 = T(vec3(q.x * .8, q.y * 4.2, q.z * 2.)), body = 1. - smoothstep(.2, .9, length(p * vec3(1., 1., 1.25)) + .18 * S(p * .6));
    float d = body * (.03 + .95 * t * t * (.25 + t2) + .16 * smoothstep(.0, .8, S(p * .8 + .3))); return vec4(0., d, 0., 0.); }`,
  // A ragged curtain of dust lit from one side
  witch: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .45, .13) + warp(p * 1.5, .05); w.xy *= turn(-.25); float t = T(w * vec3(1.1, .6, .9)), t2 = T(w * 2.1), line = w.x + .10 * sin(w.y * 4.2 + .8) + .10 * S(vec3(w.y * .8, .2, .4));
    float d = (1. - smoothstep(.04, .24, abs(line) + .10 * (t - .4))) * (1. - smoothstep(.55, .92, abs(w.y))) * bump(w.z, .24) * (.25 + .7 * t + .5 * t2); return vec4(d * .04, d, 0., 0.); }`,
  // A perfect thin bubble blown by a hot star into the edge of a cloud
  bubble: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .5, .12) + warp(p * 1.5, .04), c = p - vec3(.02, .02, .05); float t = T(w * .6), t2 = T(w * 1.9), r = length(c + warp(p * .8, .010)), body = 1. - smoothstep(.35, .95, length(w * vec3(.85, 1.1, 1.)) + .12 * S(p * .6));
    float film = bump(r - .30, .013) * (.45 + .55 * smoothstep(-.3, .3, c.y + .4 * S(p * .8))) * (.6 + .6 * t2), out_ = smoothstep(.30, .36, r);
    float gas = body * out_ * (.05 + .55 * t * t2 + .5 * smoothstep(.1, .6, w.y + .15 * S(p)) * t), dust = body * out_ * (.45 * smoothstep(.45, .8, H(w * .6)) + .2 * t) * smoothstep(-.1, .5, abs(w.y));
    float knot = (1. - smoothstep(.02, .10, length(c - vec3(-.10, .13, .05)) + .03 * S(w * 2.))); return vec4(gas + film * .8 + knot * .5, dust + knot * .5, 0., 0.); }`,
  // A crowd of shells and long threads around one bright cluster: the Tarantula
  tarantula: `vec4 shape(vec3 p){
    vec3 w = p + warp(p * .4, .19) + warp(p * 1.2, .055), c = w - uStars[0].xyz; float r = length(c), t = T(w * .5 + .1), t2 = T(w * 1.5), t3 = T(w * 3.2), body = 1. - smoothstep(.35, .95, r + .15 * S(p * .7)), g = 0.;
    for (int i = 0; i < 5; i++) { float k = float(i); vec3 o = vec3(sin(k * 2.4 + 1.), cos(k * 2.4 + .3), sin(k * 4.1)) * (.16 + .09 * k); float q = length(w - o) + .05 * S(p * 1.4 + k); g += bump(q - .15 - .045 * k, .030) * (.4 + .4 * t2); }
    g = body * (g * .8 + .02 + .9 * t * t * t2 + .55 * net(w * .55 + .2) * t2 + .2 * t2 * t3) * smoothstep(.02, .12, r); float dust = body * smoothstep(.2, .5, r) * (.35 * smoothstep(.45, .8, H(w * .6)) + .15 * t); return vec4(g, dust, 0., 0.); }`,
  // Two rings that lie across each other around a wide hollow, with thousands of comet-like knots on the inner edge: the Helix
  helix: `vec4 shape(vec3 p){
    vec3 q = p; q.yz *= turn(.5); q.xz *= turn(-.25); q += warp(q * .8, .035) + warp(q * 2.2, .012); vec3 u = q; u.xz *= turn(.75); float t = T(q * .9), t2 = T(q * 2.8), a = atan(q.y, q.x), rho = length(q.xy), rh2 = length(u.xy);
    float one = exp(-(pow((rho - .42) / .10, 2.) + pow(q.z / .12, 2.))), two = exp(-(pow((rh2 - .60) / .075, 2.) + pow(u.z / .09, 2.))) * .65, fill = .14 * (1. - smoothstep(.2, .46, length(q))), far = .10 * bump(length(q) - .80, .08) * (.3 + t);
    vec3 dir = q / (length(q) + 1e-3); float comb = smoothstep(.40, .75, T(dir * 1.7 + length(q) * .05)), knots = comb * bump(rho - .36, .05) * bump(q.z, .10);
    return vec4((one + two) * (.40 + .5 * t + .35 * t2) * (.7 + .5 * comb) + fill + far + knots * .55, knots * .5 + (one + two) * .06, 0., 0.); }`,
};
