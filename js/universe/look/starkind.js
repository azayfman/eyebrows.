// What can be said about a star from its brightness and its temperature alone. Used by the picture and by scripts/universe/stars.mjs.
// absolute brightness: the magnitude it would have from 10 parsecs away (a lower number is brighter). The Sun's is 4.83.
export const RSUN = 695700; // km
/** A line through points [[x, y], …] with x rising; flat beyond both ends. */
export const along = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = pts[i - 1],
      [c, d] = pts[i];
    if (x <= c) return b + ((d - b) * (x - a)) / (c - a);
  }
  return pts.at(-1)[1];
};
// Ordinary stars, after Pecaut & Mamajek 2013: temperature, absolute brightness in yellow light, share of the light that the eye does not see (magnitudes)
const LINE = [
  [2270, 19.7, -5.6],
  [2380, 19.4, -5.7],
  [2570, 18.7, -5.46],
  [2680, 17.8, -5.06],
  [2810, 16.6, -4.36],
  [3060, 14.3, -3.28],
  [3210, 12.8, -2.59],
  [3430, 11.1, -1.97],
  [3560, 10.3, -1.64],
  [3850, 8.8, -1.25],
  [4100, 8.2, -0.98],
  [4440, 7.3, -0.68],
  [4830, 6.55, -0.39],
  [5270, 5.76, -0.2],
  [5660, 4.98, -0.1],
  [5930, 4.4, -0.05],
  [6550, 3.4, -0.01],
  [7220, 2.5, -0.01],
  [8080, 1.9, -0.05],
  [9700, 1.1, -0.21],
  [12500, 0.2, -0.75],
  [15700, -0.9, -1.27],
  [20600, -1.7, -1.95],
  [31400, -3.7, -2.9],
  [41400, -5.3, -3.7],
  [60000, -6, -4.6],
];
const ORDINARY = LINE.map(l => [l[0], l[1]]),
  UNSEEN = LINE.map(l => [l[0], l[2]]);
/** Absolute brightness of an ordinary star (one that burns hydrogen in its core) of this temperature. */
export const ordinary = teff => along(ORDINARY, teff);
/** All the light it gives, the Sun being 1. */
export const power = (abs, teff) => 10 ** (-0.4 * (abs + along(UNSEEN, teff) - 4.74));
/** Radius, the Sun's being 1. */
export const radius = (abs, teff) => Math.sqrt(power(abs, teff)) * (5772 / teff) ** 2;
// Gaia's colour (blue minus red) and the temperature that goes with it
const GAIA = [
  [-0.6, 45000],
  [-0.4, 31400],
  [-0.2, 15700],
  [0, 9700],
  [0.24, 8080],
  [0.42, 7220],
  [0.59, 6550],
  [0.78, 5930],
  [0.86, 5660],
  [0.99, 5270],
  [1.19, 4830],
  [1.41, 4440],
  [1.6, 4100],
  [1.84, 3850],
  [2.23, 3560],
  [2.5, 3430],
  [2.97, 3210],
  [3.35, 3060],
  [3.95, 2810],
  [4.3, 2680],
  [4.75, 2570],
  [5, 2300],
];
export const kelvinOfGaia = c => along(GAIA, c);
// spectral class: [subclass, temperature], for ordinary stars and for giants
const CLASS = {
    O: [2, 46000, 5, 41400, 9.5, 32000],
    B: [0, 31400, 2, 20600, 5, 15700, 8, 12500, 9.5, 10400],
    A: [0, 9700, 5, 8080, 9.5, 7400],
    F: [0, 7220, 5, 6550, 9.5, 6000],
    G: [0, 5930, 2, 5770, 5, 5660, 9.5, 5300],
    K: [0, 5270, 2, 4950, 5, 4440, 9.5, 3900],
    M: [0, 3850, 2, 3560, 4, 3210, 6, 2810, 9.5, 2380],
    L: [0, 2270, 9.5, 1350],
    T: [0, 1300, 9.5, 550],
  },
  BIG = { G: [0, 5700, 5, 5000, 9.5, 4800], K: [0, 4750, 2, 4400, 5, 3950, 9.5, 3800], M: [0, 3800, 2, 3650, 5, 3400, 8, 3000] },
  pairs = l => l.flatMap((v, i) => (i % 2 ? [] : [[v, l[i + 1]]]));
/** Temperature from a spectral type like "K1.5III", or 0 when it says nothing. */
export function kelvinOfType(sp) {
  const m = /^(?:e?sd|usd|d|g|c)?([OBAFGKMLT])(\d(?:\.\d)?)?/.exec(sp || '');
  if (!m) return 0;
  // "B/Ap": between the two
  const two = m[2] === undefined && /^[OBAFGKM]\/([OBAFGKM])/.exec(sp)?.[1];
  if (two) return Math.round(along(pairs(CLASS[two]), 0));
  const rest = sp.slice(m[0].length),
    big = /^(g|c)/.test(sp) || (/I/.test(rest) && !/IV/.test(rest));
  return Math.round(along(pairs((big && BIG[m[1]]) || CLASS[m[1]]), m[2] === undefined ? 5 : +m[2]));
}
/**
 * Whether a type goes with a temperature. Where it does not, the type is an old slip, or that of the other star of a close pair: then the
 * temperature is the better one of the two (scripts/universe/stars-heat.mjs) and the type is not shown.
 */
export function fits(sp, teff) {
  const t = kelvinOfType(sp);
  // a type without a number stands for many temperatures ("Ap")
  return !t || Math.abs(Math.log(teff / t)) < Math.log(/^[a-z]*[A-Z]\d/.test(sp) ? 1.35 : 1.75);
}
/**
 * What kind it is, for its look: 'white', 'faint' (less light than an ordinary star of its heat, but no white dwarf), 'brown', 'wind',
 * 'super', 'giant' or 'dwarf' (an ordinary star). Notes also know 'core', of a dying star, and 'young', of one that is not finished yet.
 */
export function kindOf(abs, teff, sp = '') {
  // white dwarfs are hardly larger than the Earth, the largest four times as wide: a star with half the width of the Sun is none
  const tiny = radius(abs, teff) < 0.04;
  // a type that begins with D settles it, also where nobody knows how hot the star is: it only must not give more light than the hottest
  // of them could. (A colon says that the type is in doubt: then its heat has to fit as well)
  if (/^(D[ABCOQZX]|WD)/.test(sp) && (tiny || (!sp.includes(':') && radius(abs, 60000) < 0.04))) return 'white';
  if (/^W/.test(sp)) return 'wind';
  // a brown dwarf is cool and gives hardly any light: giants can be just as cool
  if (/^[LTY](\d|$)/.test(sp) || (teff < 2300 && abs > 12)) return 'brown';
  const above = ordinary(teff) - abs;
  // (none gives more light than that: a hot star that looks fainter than it should but brighter than they are stands behind dust)
  if (above < -3.2 && teff > 3600 && abs > 2.9) return tiny ? 'white' : 'faint';
  const light = power(abs, teff);
  if (isVast(sp) && light > 3000) return 'super'; // the red and orange ones are called that by their type as well
  if (light > 12000 && above > 2) {
    // A hot giant, and even an ordinary star of that heat, can give as much light: a type that names one of those settles it. No red giant
    // can, so there it is more likely that the type is a slip
    const hot = teff >= 7500;
    if (!/III|IV|V/.test(sp) || /(^|[^I])II?(?![IV])/.test(sp) || !(hot || light < 60000)) return 'super';
    if (hot && !/III/.test(sp)) return 'dwarf';
  }
  // (a pair of red dwarfs gives more light than one, and a young one as well: neither has swollen to many times its size)
  if (above > (teff > 9000 ? 2.6 : teff > 5600 ? 2.3 : 1.9) && radius(abs, teff) > 2) return 'giant';
  return 'dwarf';
}
/** Whether a type is that of a giant or a supergiant. */
export const isGiant = sp => /^c?[OBAFGKM].*I/.test(sp) && !/IV/.test(sp);
/** Whether a type is that of a red or orange supergiant. (Those that pulse like R Scuti look like one, but are old stars as light as the Sun.) */
export const isVast = sp => /^[KM].*I/.test(sp) && !/II|V|I[ab]*pvar/.test(sp);
/**
 * Hot stars are rare, so most of them are far away and behind dust, which can swallow more than nine tenths of their light. One that looks much
 * fainter than others of its heat ever are has lost that light on its way to us. This is the absolute brightness it has without the dust, if it
 * is an ordinary star: a giant has even more. null for all others, also for stars so faint that they may be the small, bare core of a star.
 */
export const undimmed = (abs, teff, kind) =>
  kind === 'dwarf' && teff >= 10000 && abs > ordinary(teff) + 1 ? ordinary(teff) : null;
/** Mass of an ordinary star from its light, the Sun's being 1; null for the others, whose light does not tell it. */
export function mass(abs, teff, kind = kindOf(abs, teff)) {
  if (kind !== 'dwarf') return null;
  const of = l =>
      l < 0.033 ? Math.max(0.075, (l / 0.23) ** (1 / 2.3)) : l < 16 ? l ** 0.25 : l < 1e6 ? (l / 1.4) ** (1 / 3.5) : l / 20000,
    m = of(power(abs, teff));
  // A hot star grows brighter and cooler as it ages, so that one above the usual brightness of its heat is lighter than its light says. The
  // middle between the two comes near the published masses: 25 stars of Nieva & Przybilla 2014 a typical 6 percent off, and not 12
  return teff < 1e4 || abs > ordinary(teff) ? m : Math.sqrt(m * of(power(ordinary(teff), teff)));
}
const COLOURS = [
  [2300, 'dark red'],
  [3700, 'red'],
  [5200, 'orange'],
  [6000, 'yellow'],
  [7500, 'yellow-white'],
  [10000, 'white'],
  [28000, 'blue-white'],
  [1e9, 'blue'],
];
export const colourName = teff => COLOURS.find(c => teff < c[0])[1];
const NAME = {
    white: 'White dwarf',
    core: 'Core of a dying star',
    young: 'Newborn star',
    brown: 'Brown dwarf',
    wind: 'Wolf-Rayet star',
  },
  AFTER = { super: ' supergiant', giant: ' giant' };
/** "Orange giant", "Red dwarf". sp: the type. Stars like Eta Carinae have a thick wind as well, but they are no Wolf-Rayet stars. */
export function words(kind, teff, sp = '') {
  if (kind === 'wind' && sp.startsWith('LBV')) return 'Luminous blue variable';
  const c = colourName(teff);
  // (the same border as that of "white", or an ordinary star would be a white dwarf)
  return NAME[kind] || c[0].toUpperCase() + c.slice(1) + (AFTER[kind] || (teff >= 7500 ? ' star' : ' dwarf'));
}
/** One plain sentence on what such a star is. */
export const explain = (kind, teff) =>
  ({
    core: 'A star like the Sun that has just shed its outer layers, down to the hot core. It still shrinks and will be a white dwarf.',
    young: 'It has just been born: it still shrinks, and gas from the disc around it falls onto it.',
    faint:
      'It gives much less light than an ordinary star of its colour. Either dust hides most of it, or it is the small, bare core of a star that has lost its outer layers.',
    white: 'The core that is left when a star like the Sun has burnt out: as heavy as a star, as small as the Earth.',
    brown: 'Too light to burn hydrogen as a star does. It glows from the heat of its birth and cools for ever.',
    wind: 'A very hot, heavy star that blows its outer layers into space.',
    super: 'A very heavy star near the end of its life. It will probably end as a supernova.',
    giant: 'It has used up the hydrogen in its core and has swollen to many times its earlier size.',
  })[kind] ||
  (teff < 3900
    ? 'Small, cool and thrifty: such stars shine for many times the age of the universe. Most stars are like this.'
    : teff < 7500
      ? 'An ordinary star that burns hydrogen in its core, as the Sun does.'
      : 'A heavy, hot star that burns its hydrogen fast and lives only a short time.');
/** What makes carbon stars and the largest pulsing giants special, behind the sentence on giants. */
export const SOOT = 'Carbon from its inside colours it deep red.',
  SWINGS = 'It swells and shrinks within about a year and changes its brightness a great deal.';
/** The same for a star of which nobody can tell how hot it is. */
export const UNSURE =
  'It is not clear how hot this star is: the catalogues contradict each other or say nothing about it. So its size is not known either.';
/** And for one of which nobody can tell how far away it is. */
export const ASTRAY =
  'Nobody knows how far away this star is: by the distance in the catalogue it would give more light than any cool star does. So its size and its light are not known either, and its place here is only a guess.';
/** How long an ordinary star shines, in years; null for the others. */
export const life = (abs, teff, kind) => {
  const m = mass(abs, teff, kind);
  return m && 1e10 * (m / power(abs, teff));
};
/** Absolute brightness from size (the Sun's being 1) and temperature. */
export const absOfSize = (size, teff) => 4.74 - 2.5 * Math.log10(size ** 2 * (teff / 5772) ** 4) - along(UNSEEN, teff);

/** Temperature of an ordinary star that gives so much light. */
export function kelvinOfLight(abs) {
  let a = 2300,
    b = 41400;
  for (let i = 0; i < 40; i++) {
    const m = Math.sqrt(a * b);
    if (ordinary(m) > abs) a = m;
    else b = m;
  }
  return Math.round(a);
}
/** Temperature of an ordinary star so heavy. */
export function kelvinOfMass(m) {
  let a = 2300,
    b = 41400;
  for (let i = 0; i < 40; i++) {
    const t = Math.sqrt(a * b);
    if (mass(ordinary(t), t, 'dwarf') < m) a = t;
    else b = t;
  }
  return Math.round(a);
}
const BURNS = 0.075; // Suns: what is lighter cannot burn hydrogen and is a brown dwarf
/**
 * Hundreds of stars have planets and no brightness in any catalogue, and some have a brightness and no heat: most of them have only bent the
 * light of another star. The builder gives them the light of an ordinary star of their heat, to the third digit, and a heat that is the same
 * for many (scripts/universe/stars.mjs). Here they get what goes with their type or their mass m; t is a measured temperature.
 * Returns null for all others, or { teff, abs, dark: no brightness is known, by }. by: 'heat', 'type', 'mass', 'cold' (a brown or a white dwarf:
 * their heat depends on their age, so nobody knows it) or 'nothing'.
 */
export function guessed({ id, abs, teff, sp = '', m, t }) {
  if (!/^host:/.test(id)) return null;
  const dark = Math.abs(abs - ordinary(teff)) < 0.006,
    type = kelvinOfType(sp),
    white = /^WD/.test(sp),
    cold = white || /^Y/.test(sp) || (m && m < BURNS),
    by = t ? 'heat' : type ? 'type' : cold ? 'cold' : m ? 'mass' : 'nothing';
  if (!dark && (t || type)) return null;
  const heat = t || type || (white ? 8000 : sp[0] === 'Y' ? 400 : cold ? 1500 : m ? kelvinOfMass(m) : 5600);
  return { teff: heat, abs: white ? absOfSize(DEGENERATE, heat) : ordinary(heat), by, dark };
}
// Suns: no star cooler than 5,000 K gives so much light. One that seems to has a distance that is far too large: that of HIP 69802 comes from a
// shift on the sky no larger than its error, and made it 2,049 Suns wide
const TOO_BRIGHT = 5e5;
const SWOLLEN = 300; // the same for giants such as Mira: measured ones have 320 to 370 (Fedele and others 2005)
const DEGENERATE = 0.0125; // how wide white dwarfs are, the Sun being 1
/** Temperature of a white dwarf of the usual size that gives so much light. */
export function kelvinOfWhite(abs) {
  let a = 3000,
    b = 80000;
  for (let i = 0; i < 40; i++) {
    const m = Math.sqrt(a * b);
    if (radius(abs, m) > DEGENERATE) a = m;
    else b = m;
  }
  return Math.round(a);
}

/** What the builder has found out about stars of Hipparcos (core/stars-heat.json.gz): number -> what judge() takes of it. */
export function foundOf(heats) {
  const found = new Map(),
    put = (l, f) => {
      let h = 0;
      (l || []).forEach((step, i) => found.set((h += step), { ...found.get(h), ...f(i) }));
    };
  for (const k of ['unsure', 'small', 'soot', 'swings']) put(heats[k], () => ({ [k]: true }));
  put(heats.dusty, i => ({ dust: heats.dust[i] / 10 }));
  return found;
}

/**
 * Everything that follows from the light, the heat and the type of a star: its kind, its size and its mass. In here and nowhere else, so that
 * they go together and a test can ask all stars of the catalogue. In: abs, teff, sp; far (parsecs); r, m, t: size, mass and temperature where
 * they have been measured; own: a kind that is known; unseen: teff and abs come from guessed(); and what the builder has found out (scripts/universe/stars-heat.mjs): unsure, nobody
 * knows how hot it is; small, faint although no dust hides it; dust, magnitudes that are lost in dust; soot, a carbon star; swings, a giant
 * whose light changes so much that it does not tell the size.
 * Out: teff, sp and unsure as they are to be shown, astray (nobody knows how far away it is), kind, real (absolute brightness without the dust), size, mass, and how the size is known:
 * 'measured', 'unknown', 'light', 'dust' (the dust taken off), 'type' (usual for its type), 'least' (at least that of an ordinary star),
 * 'swings', 'brown', 'red' and 'white' (as wide as all others of their kind), 'guess' (that of an ordinary star so heavy or so hot).
 */
export function judge({
  abs,
  teff,
  sp = '',
  far = 10,
  r,
  m,
  t,
  own,
  unseen = false,
  unsure = false,
  small = false,
  dust = 0,
  soot = false,
  swings = false,
}) {
  if (t) [teff, unsure] = [t, false];
  if (!unsure && !fits(sp, teff)) sp = '';
  // Carbon swallows the blue light: such stars look far redder than others of their heat, and give a fixed share of their light to the eye.
  // With this one they come out as wide as those that have been measured: 360 Suns, give or take 100 (van Belle and others 2013)
  const lit = r ? absOfSize(r, teff) : soot ? abs - 2.9 - along(UNSEEN, teff) : abs - dust;
  // (too light for a star, whatever its type says: young ones are as bright and as wide as a red dwarf)
  const failed = m && m < BURNS,
    astray = !r && !own && !unsure && teff < 5000 && power(lit, teff) > TOO_BRIGHT;
  let kind = own || (failed ? 'brown' : kindOf(lit, teff, sp)),
    real = lit,
    how = r ? 'measured' : unsure || astray ? 'unknown' : dust ? 'dust' : unseen ? 'guess' : 'light',
    size = r || radius(lit, teff);
  // they are old stars of a few Suns, and no heavy ones that will explode
  if (kind === 'super' && !own && (soot || (swings && !/I[ab]/.test(sp)))) kind = 'giant';
  if (!r && !unsure && !astray) {
    if (small && kind === 'dwarf' && abs > ordinary(teff) + 2) kind = 'faint';
    // (where the colour shows only a part of the dust, the usual size of the type is nearer to the truth)
    const full = small || far < 100 ? null : undimmed(abs, teff, kind),
      as = w => ((how = w), (real = absOfSize(size, teff)));
    if (full !== null && full < lit) [real, size, how] = [full, radius(full, teff), isGiant(sp) ? 'least' : 'type'];
    else if (swings && kind === 'giant' && size < SWOLLEN) ((size = SWOLLEN), as('swings'));
    else if (kind === 'brown' && !own && !(failed && !unseen && size > 0.1)) ((size = 0.1), as('brown'));
    else if (kind === 'dwarf' && size < 0.08)
      ((size = 0.1), as('red')); // no star that burns hydrogen is smaller
    else if (kind === 'white' && (size > 0.04 || unseen)) ((size = DEGENERATE), as('white'));
  }
  // a catalogue says "DA" of a star that gives far more light than any white dwarf: then the type is a slip
  if (/^D/.test(sp) && kind !== 'white') sp = '';
  return { teff, sp, unsure, astray, kind, real, size, how, mass: m || (unsure || astray ? null : mass(real, teff, kind)) };
}
