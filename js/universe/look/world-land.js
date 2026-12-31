// What the surfaces of made-up worlds are made of. BAKE works out height and three patterns for every direction once, on the graphics card,
// into the six sides of a cube; PAINT turns them into colour for every picture. Up close, finer and finer detail is added to the height.

import { SOFT } from './noise-block.js';

/** Exact noise for the large shapes, whose slopes are worked out afterwards; the finer ones come from the block of noise. gnd() also gives the slope. */
export const GROUND = /* glsl */ `${SOFT}
vec3 gh(ivec3 i){
  uvec3 v = uvec3(i) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) * 1.1920930376e-7 - 1.;
}
vec4 gnd(vec3 x){ // x: value, yzw: slope
  vec3 f = floor(x), w = x - f, u = w*w*w*(w*(w*6.-15.)+10.), du = 30.*w*w*(w*(w-2.)+1.); ivec3 i = ivec3(f); const ivec2 o = ivec2(0, 1);
  vec3 ga = gh(i), gb = gh(i + o.yxx), gc = gh(i + o.xyx), gd = gh(i + o.yyx), ge = gh(i + o.xxy), gf = gh(i + o.yxy), gg = gh(i + o.xyy), gk = gh(i + o.yyy);
  float va = dot(ga, w), vb = dot(gb, w - vec3(1,0,0)), vc = dot(gc, w - vec3(0,1,0)), vd = dot(gd, w - vec3(1,1,0)), ve = dot(ge, w - vec3(0,0,1)), vf = dot(gf, w - vec3(1,0,1)), vg = dot(gg, w - vec3(0,1,1)), vh = dot(gk, w - vec3(1));
  float k = -va+vb+vc-vd+ve-vf-vg+vh, xy = va-vb-vc+vd, yz = va-vc-ve+vg, zx = va-vb-ve+vf;
  return vec4(va + u.x*(vb-va) + u.y*(vc-va) + u.z*(ve-va) + u.x*u.y*xy + u.y*u.z*yz + u.z*u.x*zx + k*u.x*u.y*u.z,
    ga + u.x*(gb-ga) + u.y*(gc-ga) + u.z*(ge-ga) + u.x*u.y*(ga-gb-gc+gd) + u.y*u.z*(ga-gc-ge+gg) + u.z*u.x*(ga-gb-ge+gf) + (-ga+gb+gc-gd+ge-gf-gg+gk)*u.x*u.y*u.z
      + du * (vec3(vb, vc, ve) - va + u.yzx*vec3(xy, yz, zx) + u.zxy*vec3(zx, xy, yz) + u.yzx*u.zxy*k));
}
float gn(vec3 x){ return soft(x).x; }
const mat3 TWIST = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64); // no two layers lie the same way
float fb(vec3 p, int n){ float a = .5, s = 0.; for (int i = 0; i < n; i++) { s += a * (i < 3 ? gnd(p).x : soft(p).x); p = TWIST * p * 2.03 + 3.7; a *= .5; } return s; }
float fs(vec3 p, int n){ float a = .5, s = 0.; for (int i = 0; i < n; i++) { s += a * soft(p).x; p = TWIST * p * 2.03 + 3.7; a *= .5; } return s; } // the same from the block alone, for colours
float ridge(vec3 p, int n){ float a = .5, s = 0.; for (int i = 0; i < n; i++) { float v = 1. - abs(gn(p)) * 2.2; s += a * v * v; p = TWIST * p * 2.07 + 9.1; a *= .5; } return s; }
float peaks(vec3 p, int n){ // mountains with worn slopes and smooth valleys (after Inigo Quilez)
  float a = .5, s = 0.; vec3 d = vec3(0.); mat3 m = mat3(1.);
  for (int i = 0; i < n; i++) { vec4 v = i < 2 ? gnd(p) : soft(p); d += v.yzw * m; s += a * (v.x + .5) / (1. + 1.6 * dot(d, d)); p = TWIST * p * 2.03 + 5.3; m = TWIST * m; a *= .5; }
  return s;
}
vec3 bent(vec3 p, float f, float k){ return p + k * vec3(gn(p * f + 1.7), gn(p.yzx * f + 11.3), gn(p.zxy * f + 23.1)); }
vec2 cells(vec3 x){ // x: distance to the edge between two cells, y: a number for the cell
  vec3 f = floor(x), w = x - f; float a = 9., b = 9.; vec3 id = vec3(0.);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
    vec3 g = vec3(i, j, k), h = gh(ivec3(f + g)), r = g + .5 + .42 * h - w; float d = dot(r, r);
    if (d < a) { b = a; a = d; id = h; } else if (d < b) b = d;
  }
  return vec2(sqrt(b) - sqrt(a), id.x * .5 + .5);
}
vec2 crater(vec3 x, float often){ // x: height, y: bright dust that was thrown out
  vec3 f = floor(x - .5); vec2 o = vec2(0.);
  for (int i = 0; i < 8; i++) {
    vec3 g = f + vec3(i & 1, (i >> 1) & 1, i >> 2), h = gh(ivec3(g)), h2 = gh(ivec3(g) + 91); if (h2.x * .5 + .5 > often) continue;
    vec3 d = x - g - .5 - .22 * h; float size = mix(.1, .3, (h2.y * .5 + .5) * (h2.y * .5 + .5)), r = length(d) / size; if (r > 3.6) continue;
    float bowl = r < 1. ? (r * r - 1.) * (.75 + .25 * r) + .18 * exp(-r * r * 60.) * step(.2, size) : 0., rim = .34 * exp(-(r - 1.) * (r - 1.) * (r < 1. ? 40. : 9.));
    o.x += (bowl + rim) * size * smoothstep(3.6, 2., r);
    if (h2.z > .5) o.y = max(o.y, (.35 + .65 * smoothstep(-.1, .35, gn(normalize(d) * 7. + h * 9.))) * exp(-max(r - .8, 0.) * 1.1) * smoothstep(3.6, 2.4, r) * (h2.z * 2. - 1.));
  }
  return o;
}
`;

/** Winds of a gas planet: how far a point at height z above the equator (-1 to 1) runs ahead. The bake and the picture share it. */
const WINDS = /* glsl */ `
uniform vec4 uBands; // how many bands, contrast, how wild, how much the winds differ
float wind(float z){ float l = asin(clamp(z, -1., 1.)); return uBands.w * (sin(l * uBands.x * 1.9 + uS.x) * .5 + sin(l * uBands.x * .83 + uS.y) * .4 + 1.3 * exp(-l * l * 18.)) * smoothstep(1., .6, abs(z)); }
`;

/** After GROUND. vec4 land(vec3 p): height and three patterns for a direction. */
export const BAKE = /* glsl */ `
uniform vec3 uS;       // makes every world another one
uniform vec4 uForm;    // height of the sea, how rough, how many craters, warmth (0 the poles just freeze)
uniform vec4 uStorm[8]; // whirls: direction and size, 0 for none
uniform float uTwist[8];
vec3 whirl(vec3 p){
  for (int i = 0; i < 8; i++) { float s = uStorm[i].w; if (s <= 0.) continue; vec3 o = uStorm[i].xyz; float d = distance(p, o) / s; if (d > 3.) continue;
    float a = uTwist[i] * exp(-d * d * 1.3); p = p * cos(a) + cross(o, p) * sin(a) + o * dot(o, p) * (1. - cos(a)); }
  return p;
}
#ifdef GAS
${WINDS}
float stripe(float l){ // bands of different width, with sharp and soft edges
  float x = l * uBands.x; return .5 * gn(vec3(x * .9, uS.x, 1.)) + .4 * gn(vec3(x * 2.1, uS.y, 2.)) + .3 * gn(vec3(x * 4.7, uS.z, 3.)) + .16 * gn(vec3(x * 11., uS.x, 4.)) + .1 * gn(vec3(x * 27., uS.y, 5.));
}
vec4 land(vec3 p){
  vec3 o = p; p = whirl(p); float l = asin(clamp(p.z, -1., 1.)), wild = uBands.z, shear = abs(wind(p.z + .012) - wind(p.z - .012)) * 22.;
  // drawn out along the winds: long in the direction of turning, thin across it
  vec3 q = vec3(p.xy * 2.2, p.z * 9.); vec3 w = vec3(gn(q + uS), gn(q * 1.3 + uS.yzx), gn(q * .9 + uS.zxy));
  float edge = .055 * wild * (fs(vec3(p.xy * 3.1, p.z * 7.) + w * .6 + uS, 5) + .5 * fs(vec3(p.xy * 8., p.z * 15.) + w * 1.6 - uS, 5));
  float tone = stripe(l + edge * (.5 + shear));
  vec3 e = vec3(p.xy * 5., p.z * 26.) + 1.5 * wild * w; e += .9 * wild * vec3(fs(e * .8 + 5., 4), fs(e.yzx * .8 + 9., 4), 0.);
  float curl = fs(e + uS, 7), fine = ridge(vec3(p.xy * 11., p.z * 60.) + 2.5 * wild * w + 1.2 * curl + uS, 5);
  tone += wild * (.2 + .45 * shear) * curl + .07 * wild * (fine - .5);
  float white = smoothstep(.12, .5, curl * (.7 + shear) + .2 * gn(q * 1.7 + 31.)) * smoothstep(.1, .6, wild), oval = 0.;
  for (int i = 0; i < 8; i++) { float s = uStorm[i].w; if (s <= 0.) continue; float d = distance(o, uStorm[i].xyz) / s * (1. + .12 * curl); oval = max(oval, smoothstep(1., .62, d) * (.72 + .28 * sin(d * 17. + curl * 3.))); tone = mix(tone, tone * .4, smoothstep(1.5, .9, d) * .8); }
  return vec4(clamp(.5 + tone * uBands.y, 0., 1.), white, oval, clamp(.5 + .55 * fs(vec3(p.xy * 1.3, p.z * 4.) - uS, 5) + .25 * curl, 0., 1.));
}
#else
vec4 land(vec3 p){
  float rough = uForm.y, h = .5; vec4 o = vec4(.5, 0., 0., .5);
#if TYPE == 0 // bare rock with craters
  float sea = smoothstep(.0, .24, fs(bent(p, 1.7, .4) * .95 + uS * 1.3, 5) - .02), rays = 0.;
  h = .5 + .3 * fb(p * 1.4 + uS, 6) + .12 * rough * fs(p * 9. + uS, 6); h = mix(h, .38 + .035 * fs(p * 5. + uS, 5), sea * .88);
  float f = 1.9, a = .62; for (int i = 0; i < 7; i++) { vec2 c = crater(p * f + uS * float(i + 1), (i < 1 ? .3 : i < 3 ? .5 : .72) * uForm.z); h += c.x * a * mix(1., i < 2 ? .5 : .75, sea); rays = max(rays, c.y * (i > 0 && i < 5 ? 1. : .4)); f *= 1.93; a *= .54; }
  o = vec4(h, sea, rays, .5 + .7 * fs(bent(p, 3., .2) * 2.4 - uS, 6));
#elif TYPE == 2 // desert
  vec3 w = bent(p, 1.9, .22); float base = fb(w * 1.35 + uS, 7), plate = smoothstep(-.12, .2, base), m = peaks(w * 3. + uS, 9), cut = pow(clamp(1. - abs(gn(bent(p, 4., .12) * 2.1 - uS)) * 2.4, 0., 1.), 7.) * plate;
  h = .34 + .3 * base + .42 * rough * plate * m - .2 * cut; vec2 c = crater(p * 5. + uS, .3 * uForm.z) + .5 * crater(p * 11. + uS, .3 * uForm.z); h += c.x * .28;
  float field = smoothstep(.04, -.16, base) * smoothstep(-.15, .2, gn(w * 2.6 + uS)); h += field * .03 * ridge(vec3(w.xy * 21., w.z * 9.), 3);
  o = vec4(h, field, cut, .5 + .8 * fs(w * 1.8 - uS, 6));
#elif TYPE == 3 // land and sea, also for worlds that are nearly all sea and for those that always show their star the same side
  vec3 w = bent(p, 1.6, .3); float c = fb(w * 1.15 + uS, 9) + .35 * fs(bent(p, 3.3, .2) * 2.9 - uS, 7), land = smoothstep(0., .16, .5 + .62 * c - uForm.x), m = peaks(w * 2.6 + uS, 10);
  float belt = smoothstep(.15, .6, ridge(w * 1.2 - uS, 3)); h = .5 + .62 * c + land * (.5 * rough * m * (.35 + belt) + .03 * fs(p * 30., 5));
  float river = pow(clamp(1. - abs(gn(bent(p, 9., .06) * 6.) + .3 * gn(p * 17.)) * 2.6, 0., 1.), 16.) * land * smoothstep(.75, .55, h);
  o = vec4(h, clamp(.52 + 1.05 * fs(w * 1.7 - uS, 6) - .25 * land * belt, 0., 1.), river, .5 + .8 * fs(bent(p, 5., .1) * 4.6 + uS, 7));
#elif TYPE == 6 // ice
  vec3 w = bent(p, 1.3, .35); float line = 0., ridge_ = 0., f = 1.5; for (int i = 0; i < 6; i++) { float x = abs(gn(bent(w, f * .8, .16 / f) * f + uS * float(i + 1))) * 11. / (1. + .35 * float(i)), some = smoothstep(-.15, .2, gn(p * 2.3 + float(i) * 7.3 + uS)); line = max(line, smoothstep(1., .0, x) * some * (1. - .09 * float(i))); ridge_ += some * (exp(-(x - .8) * (x - .8) * 9.) - .6 * exp(-x * x * 9.)) * .03; f *= 1.72; }
  float mess = smoothstep(.06, .24, fs(p * 1.9 - uS, 6)); vec2 block = cells(bent(p, 9., .05) * 13. + uS);
  h = .5 + .1 * fb(w * 2.1 + uS, 7) + ridge_ + mess * .05 * (block.y - .5) * smoothstep(.03, .12, block.x); vec2 c = crater(p * 4.3 + uS, .16 * uForm.z) + .5 * crater(p * 13. - uS, .3 * uForm.z); h += .3 * c.x;
  o = vec4(h, mess * (.45 + .55 * smoothstep(.14, .04, block.x)), max(line, .0), clamp(.5 + .8 * fs(w * 2.7 - uS, 7) + .4 * c.y, 0., 1.));
#elif TYPE == 7 // under orange haze: dunes round the middle, lakes near the poles
  vec3 w = bent(p, 1.8, .25); float base = fb(w * 1.5 + uS, 8); h = .5 + .4 * base + .1 * rough * peaks(w * 4., 7);
  o = vec4(h, smoothstep(.05, -.12, base) * smoothstep(.55, .3, abs(p.z)), smoothstep(-.05, -.12, fs(w * 3.3 - uS, 7) + .08) * smoothstep(.55, .75, abs(p.z)), .5 + .7 * fs(w * 3. - uS, 6));
#elif TYPE == 8 // lava
  vec3 w = bent(p, 2.2, .16), v = bent(p, 7., .035); vec2 a = cells(w * 4.2 + uS), b = cells(v * 11. - uS), c = cells(bent(p, 17., .016) * 27. + uS);
  float base = fb(w * 1.7 + uS, 7), low = smoothstep(.06, -.2, base), some = smoothstep(-.25, .2, gn(p * 2.4 - uS));
  float crack = max(max(smoothstep(.09, .0, a.x), .8 * smoothstep(.1, .0, b.x) * some), .6 * smoothstep(.12, .0, c.x) * smoothstep(.0, .3, gn(p * 4.1 + uS)));
  h = .5 + .3 * base + .1 * (a.y - .5) + .05 * (b.y - .5) + .1 * rough * peaks(w * 5., 7) * (1. - low) - .06 * crack; vec2 k = crater(p * 6. + uS, .25 * uForm.z); h += .2 * k.x;
  o = vec4(h, low, crack, clamp(.5 + .8 * fs(v * 5. - uS, 7), 0., 1.));
#endif
  return o;
}
#endif
// clouds: x: thick ones, y: thin high ones, z: how high they tower
uniform vec4 uCloud; // how many, how much they swirl, 1 for a world that always shows its star the same side, size
vec4 sky(vec3 p){
  vec3 q = whirl(p), w = bent(q, 2.1, .22 * uCloud.y); w = bent(w, 5.3, .07 * uCloud.y); float l = abs(p.z);
  float n = fs(vec3(w.xy, w.z * 1.5) * 2.4 * uCloud.w + uS * 2.1, 9), wisp = ridge(vec3(w.xy, w.z * 1.3) * 5.2 * uCloud.w - uS, 7);
  float where = uCloud.x + .1 * exp(-l * l * 60.) - .13 * exp(-(l - .42) * (l - .42) * 40.) + .1 * exp(-(l - .75) * (l - .75) * 25.);
  if (uCloud.z > 0.) where = uCloud.x - .25 + .75 * smoothstep(.15, .95, p.x + .18 * gn(p * 3.)); // clouds gather under the star
  float d = n * 1.25 + .3 * (wisp - .45) + where - .5;
  return vec4(smoothstep(.0, .42, d), smoothstep(.1, .55, fs(vec3(w.xy * 2.2, w.z * 7.) + uS * 3., 7) + where * .5 - .1) * .5, clamp(d * 1.4 + .3 * wisp, 0., 1.), 1.);
}
`;

/** After GROUND. void paint(...): colours of the ground from the baked patterns. */
export const PAINT = /* glsl */ `
uniform vec3 uS; uniform vec4 uForm; uniform vec3 uC[7]; uniform vec4 uHeat; // kelvin under the star, at night, how strong the glow, share of the ground that is molten
uniform float uTime;
#ifdef GAS
${WINDS}
#endif
struct Ground { vec3 colour; float wet, rough; vec3 glow; };
// The glow of something hot, as an eye would take it in: dark red at 900 K, orange, yellow, nearly white at 3000 K.
// The colours are kept below the point where the picture would wash them out.
vec3 ember(float k){
  vec3 c = mix(vec3(0.), vec3(.1, .006, 0.), smoothstep(700., 950., k)); c = mix(c, vec3(.5, .05, .006), smoothstep(900., 1350., k)); c = mix(c, vec3(1.05, .25, .025), smoothstep(1300., 1750., k));
  c = mix(c, vec3(1.45, .7, .14), smoothstep(1700., 2300., k)); return .55 * mix(c, vec3(1.8, 1.3, .62), smoothstep(2200., 3200., k)); }
Ground paint(vec4 H, vec3 p, float slope, float fine){
  Ground g = Ground(vec3(.5), 0., 1., vec3(0.)); float h = H.x, lat = abs(p.z);
#ifdef GAS
  float t = clamp(H.x + .05 * fine, 0., 1.) * 3.; vec3 c = mix(mix(mix(uC[0], uC[1], smoothstep(0., 1., t)), uC[2], smoothstep(1., 2., t)), uC[3], smoothstep(2., 3., t));
  c *= .86 + .28 * H.w; c = mix(c, uC[4], H.y * .55); c = mix(c, uC[5], H.z * .8); g.colour = mix(c, uC[6], smoothstep(.62, 1., lat) * .7);
  if (uHeat.z > 0.) { // the darker the clouds, the deeper and hotter one sees
    float day = smoothstep(-.35, 1., p.x + .22), k = mix(uHeat.y, uHeat.x, day) * (1.17 - .4 * H.x + .06 * fine - .1 * H.y); g.glow = ember(k) * uHeat.z * mix(1., .09, smoothstep(2100., 1300., k) * smoothstep(-.1, .5, p.x)); } // on the day side of the cooler ones the light of the star wins
#elif TYPE == 0
  g.colour = mix(uC[0], uC[1], smoothstep(.3, .75, h + .3 * (H.w - .5))); g.colour = mix(g.colour, uC[2], H.y * .8); g.colour *= .8 + .4 * H.w + .3 * fine; g.colour = mix(g.colour, uC[3], clamp(H.z, 0., 1.) * .75 + .12 * smoothstep(.25, .8, slope));
#elif TYPE == 2
  vec3 rock = mix(uC[1], uC[2], smoothstep(.35, .8, h + .12 * sin(h * 95.) * smoothstep(.02, .3, slope))); g.colour = mix(uC[0], rock, clamp(smoothstep(.12, .5, slope) + smoothstep(.45, .7, h) * .5, 0., 1.));
  g.colour = mix(g.colour, uC[3], H.y * .7); g.colour = mix(g.colour, uC[4], smoothstep(.5, .85, H.w) * .75); g.colour *= .86 + .3 * H.w + .24 * fine; g.colour *= 1. - .35 * H.z;
  g.colour = mix(g.colour, uC[5], smoothstep(.0, .05, lat - .93 + uForm.w * .3 + .05 * (H.w - .5) + .02 * fine) * smoothstep(1., .2, uForm.w));
#elif TYPE == 3
  float sea = uForm.x, deep = sea - h, wet = smoothstep(-.0015, .0015, deep);
  #ifdef EYE
    float warm = uForm.w + 1.35 * p.x - .55 - max(h - sea, 0.) * 1.5;
  #else
    float warm = uForm.w + 1.05 - 1.75 * pow(lat, 1.7) - max(h - sea, 0.) * 1.7;
  #endif
  warm += .13 * (H.w - .5) + .05 * fine;
  vec3 water = mix(uC[1], uC[0], smoothstep(0., .07, deep)); water = mix(water, uC[0] * .72, smoothstep(.05, .3, deep));
  float green = smoothstep(.3, .62, H.y + .1 * fine + .3 * H.z) * smoothstep(.12, .42, warm) * smoothstep(.45, .2, h - sea);
  vec3 ground = mix(uC[4], uC[5], smoothstep(.3, .75, H.w)); ground = mix(ground, uC[6], smoothstep(.1, .4, slope + (h - sea) * .9) * .8); ground = mix(ground, mix(uC[2], uC[3], smoothstep(.5, .85, H.y)), green * .92); ground = mix(ground, uC[4] * 1.15, smoothstep(.012, .0, h - sea) * .6); ground *= .88 + .26 * H.w + .24 * fine;
  float snow = smoothstep(.1, -.02, warm + .25 * slope), ice = smoothstep(-.03, -.09, warm + .1 * (H.w - .5)); vec3 white = vec3(.6, .65, .7);
  // sea ice breaks up into floes at its edge
  float floes = smoothstep(.02, -.05, warm + .16 * (H.y - .5)) * smoothstep(.38, .5, H.w + fine * .1 + smoothstep(.0, -.14, warm)); 
  g.colour = mix(mix(ground, white, snow), mix(water, white * mix(.72, 1., H.w), max(ice * .96, floes * .9)), wet); g.wet = wet * (1. - max(ice, floes)); g.rough = .16;
#elif TYPE == 6
  g.colour = mix(uC[1], uC[0], smoothstep(.25, .7, H.w + 1.6 * (h - .5))); g.colour = mix(g.colour, uC[3], H.y * .6); g.colour = mix(g.colour, uC[2], clamp(H.z, 0., 1.) * .85); g.colour *= .93 + .2 * fine; g.rough = .4; g.wet = .06 * (1. - H.z);
#elif TYPE == 7
  g.colour = mix(uC[0], uC[1], smoothstep(.35, .65, h + .3 * (H.w - .5))); g.colour = mix(g.colour, uC[2], H.y * .8); g.colour = mix(g.colour, uC[3], H.z); g.wet = H.z * .7; g.rough = .08; g.colour *= .9 + .22 * fine;
#elif TYPE == 8
  // hottest under the star; the rock there is molten, farther away only the cracks glow
  float day = clamp(p.x, 0., 1.), k = max(uHeat.x * pow(day, .25), uHeat.y), flow = gn(p * 60. + vec3(uTime * .02)) * .5 + gn(p * 23. - vec3(uTime * .012));
  float share = clamp((k - uHeat.w) / 1100., 0., 1.), molten = smoothstep(.0, .05, .35 + .15 * share - h + .012 * fine) * smoothstep(-200., 100., k - uHeat.w), // seas of lava in the low parts, wider under the star
     crack = H.z * smoothstep(uHeat.w - 1500., uHeat.w - 200., k + 500. * H.y);
  g.colour = mix(uC[0], uC[1], smoothstep(.3, .8, H.w + fine * .15)); g.colour = mix(g.colour, uC[2], smoothstep(.55, .75, h) * .5);
  float hot = 1500. + 560. * share + 210. * flow + 240. * fine + 120. * (H.w - .5), skin = smoothstep(.35, .7, H.w + .4 * flow) * (1. - .5 * share);
  hot = mix(hot, hot - 520., skin); g.glow = (ember(hot) * molten + ember(1560. + 200. * share) * pow(crack, 1.5) * (1. - molten)) * uHeat.z; g.colour *= 1. - .8 * molten;
#endif
  return g;
}
`;

/** Rings: how much light they stop at a distance from the middle. uRing: inner, outer edge in radii, how dense, seed. */
export const RING = /* glsl */ `
uniform vec4 uRing;
float ringAt(float r, float blur){
  float x = (r - uRing.x) / (uRing.y - uRing.x); if (x <= 0. || x >= 1.) return 0.; float s = uRing.w;
  float a = .55 + 1.1 * gn(vec3(x * 4.3, s, 1.)) + .95 * gn(vec3(x * 13., s, 2.)) + .7 * smoothstep(.02, .005, blur) * gn(vec3(x * 47., s, 3.)) + .5 * smoothstep(.006, .001, blur) * gn(vec3(x * 170., s, 4.)) + .2 * smoothstep(.0015, .0003, blur) * gn(vec3(x * 700., s, 5.));
  float gap = smoothstep(.0, .022, abs(x - fract(s * 7.31) * .5 - .3)); // one clean gap, swept by a moon
  return clamp(a, .04, 1.) * mix(.06, 1., gap) * smoothstep(0., .06, x) * smoothstep(1., .965, x) * uRing.z;
}
`;
