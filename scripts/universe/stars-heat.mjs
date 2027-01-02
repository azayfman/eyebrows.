// How hot a star is. Its type and its colour both tell, and each of them can be wrong. Dust makes a star look redder than it is, sometimes by
// half its temperature. The colour of Hipparcos is useless for a few hundred stars, Gaia is blinded by the brightest ones. And a type can be an
// old slip, or belong to the other star of a pair. So the two are compared. Where they contradict each other, Gaia's spectra say who is right,
// because lines in a spectrum stay where they are behind dust. Where those say nothing either, nobody knows, and the app shows no number.
// Checked against 22,000 stars with a temperature from a careful look at their lines (PASTEL; Zorec & Royer 2012): see docs/universe/stars.md.
import { kelvin } from '../../js/universe/glsl.js';
import { along, isVast, kelvinOfGaia, kelvinOfType, ordinary, power } from '../../js/universe/look/starkind.js';

/** How many times two temperatures differ, as a logarithm. */
const gap = (a, b) => Math.abs(Math.log(a / b)),
  NEAR = Math.log(1.25); // closer than this, type and colour agree
// What Gaia calls a star after its spectrum, and the temperatures that go with it
const SORT = {
  O: [28000, 60000],
  B: [9900, 32000],
  A: [7300, 10200],
  F: [5950, 7500],
  G: [5200, 6050],
  K: [3850, 5350],
  M: [2000, 3950],
  CSTAR: [2000, 3950],
};
const outside = (t, [a, b]) => (t < a ? gap(a, t) : t > b ? gap(t, b) : 0);
// Colour B-V of stars without dust (Pecaut & Mamajek 2013): [temperature, colour]
const COLOUR = [
  [3560, 1.5],
  [3850, 1.42],
  [4100, 1.35],
  [4440, 1.15],
  [4830, 0.95],
  [5270, 0.82],
  [5660, 0.68],
  [5930, 0.588],
  [6550, 0.44],
  [7220, 0.295],
  [8080, 0.16],
  [9700, 0],
  [10700, -0.07],
  [12500, -0.109],
  [15700, -0.156],
  [20600, -0.21],
  [31400, -0.307],
  [45000, -0.325],
];
const BLUE = COLOUR.map(([t, c]) => [c, t]).reverse();
// The same for cool supergiants, which are redder than that. With these values 22 of them come out as wide as in Levesque and others 2005
const VAST = [
    [3000, 1.75],
    [3650, 1.7],
    [3800, 1.66],
    [3950, 1.6],
    [4250, 1.46],
    [4400, 1.36],
    [4750, 1.25],
    [5270, 1],
  ],
  // Suns: dust is taken off no further than to this much light, because a colour that is a little off blows up the brightest ones most. Psi¹
  // Aurigae gives 178,000 (Taniguchi and others 2021), KW Sagittarii 176,000 (Arroyo-Torres and others 2013): both came out far above that
  MOST = 200000;

/** Gaia's colour of a star so hot without dust. */
function gaiaColour(t) {
  let a = -0.6,
    b = 5;
  for (let i = 0; i < 30; i++) {
    const m = (a + b) / 2;
    if (kelvinOfGaia(m) > t) a = m;
    else b = m;
  }
  return a;
}
/** How much light dust has swallowed, in magnitudes, after each of the two colours: dust makes a star redder than others of its heat. */
const swallowed = ({ bv = null, col = null }, t, colour = COLOUR) => [
  ...(bv === null ? [] : [3.1 * (bv - along(colour, t))]),
  ...(col === null ? [] : [2.3 * (col - gaiaColour(t))]), // what Gaia's colour reddens by is larger for the same dust
];
/**
 * Whether a hot star that looks too faint for its heat really is that faint: it is not red enough for even half of what is missing. Such stars
 * are small, like the bare core HD 49798, or their type is an old slip. Of two colours the redder one counts, so that nobody is called small
 * because of one wrong colour. t: the temperature that the app shows.
 */
export function small(s, t) {
  const missing = s.v + 5 - 5 * Math.log10(s.d) - ordinary(t),
    dust = swallowed(s, t);
  return t >= 1e4 && missing > 1 && dust.length > 0 && Math.max(...dust) < missing / 2;
}
/**
 * The light that a hot star has lost in dust, in magnitudes; 0 where nobody can tell. Only for stars whose heat comes from their type, because
 * a heat that comes from the colour has the dust in it already, and for the white supergiants. Against published sizes of 32 hot stars this
 * brings the mean error from a quarter too small to nothing, and a typical one from 55 to 24 percent. And for the red and orange supergiants:
 * they were less than half as wide as published, and now a typical one is a fifth off.
 */
export function dustOf(s, t) {
  const type = kelvinOfType(s.sp),
    great = t >= 7500 && /^[BA][\d.]*I(?!II|V)/.test(s.sp),
    vast = isVast(s.sp);
  if (!type || gap(type, t) > 0.1 || !(t >= 1e4 || great || vast) || s.d < 50) return 0;
  // (the brightest stars blind Gaia, so its colours of them are often wrong. And exactly 1.5 is what the catalogue writes for a red star
  // whose colour nobody has measured)
  const bv = vast && s.bv === 1.5 ? null : s.bv,
    l = swallowed(s.v < 4 && bv !== null ? { bv } : { bv, col: s.col }, t, vast ? VAST : COLOUR);
  if (!l.length) return 0;
  // where the two contradict each other the smaller one is safer: gas around a star can glow red as well
  const a = l.length < 2 || Math.abs(l[0] - l[1]) > 1 ? Math.min(...l) : (l[0] + l[1]) / 2,
    // and no type may turn into another one: a star of class V gives about as much light as an ordinary one
    room = /[^IV]I(?![IV])/.test(s.sp) ? 6 : /II/.test(s.sp) ? 3 : /V/.test(s.sp) ? 1 : 1.9,
    abs = s.v + 5 - 5 * Math.log10(s.d),
    full = vast ? 2.5 * Math.log10(MOST / power(abs, t)) : abs - ordinary(t) + room;
  return Math.min(a, full) < 0.25 ? 0 : Math.min(a, full, 6);
}
/** Carbon stars: their soot swallows blue light, so their colour makes them far too cool. Measured ones have 2,800 K, give or take 270 (van Belle and others 2013). */
export const isSoot = (s, t) => /^(C|N|R[5-9]|SC)/.test(s.sp || '') && t < 3700 && s.v + 5 - 5 * Math.log10(s.d) < 3;
const SOOTY = 2600;
/** Giants that swell and shrink within a year or so, such as Mira: glowing gas in a cool spectrum. Their light changes up to a thousandfold. */
export const isSwinging = s => /^(M[4-9]?(?!\d*V)[^+]*|[SC][^+]*)e|^Md/i.test(s.sp || '') && s.v + 5 - 5 * Math.log10(s.d) < 8;

/** Temperature from the type. Giants are cooler than small stars of the same type, also where the type does not say that it is one. */
function typed(sp, abs) {
  const t = kelvinOfType(sp);
  return t && /^[GKM]/.test(sp) && !/I|V/.test(sp) && abs < ordinary(t) - 2
    ? kelvinOfType(/^.(\d(\.\d)?)?/.exec(sp)[0] + 'III')
    : t;
}

/**
 * sp: type; bv: colour of Hipparcos, or null; col: colour of Gaia, or null; v: brightness in our sky; d: parsecs.
 * gaia: what its spectra say: { fit, lines, hot: temperatures; sort: 'O' to 'M' }, each only where there is one.
 * Returns { t, sure }: when nobody knows, t is what the colour looks like, and sure is false.
 */
export function heatOf({ sp = '', bv = null, col = null, v, d }, { fit = 0, lines = 0, hot = 0, sort = '' } = {}) {
  const abs = v + 5 - 5 * Math.log10(d),
    hip = bv === null ? 0 : bv < 0 ? along(BLUE, bv) : kelvin(bv),
    gaia = col === null ? 0 : kelvinOfGaia(col),
    isHot = /^(e?sd|usd)?[OB]/.test(sp),
    yes = t => ({ t, sure: true }),
    no = t => ({ t, sure: false });
  // the colour: Gaia's is four times as good, but not for stars that blind it, and stars of carbon hide their blue light from it
  let seen =
    hip && (!gaia || v < 4 || (v < 6 && gap(hip, gaia) > Math.log(1.2)) || (/^[CNS]/.test(sp) && hip < 4000)) ? hip : gaia;
  // (the type and Hipparcos agree, and Gaia has measured the other star of a pair, such as the white dwarf beside Gliese 905.2 A)
  const says = kelvinOfType(sp);
  if (hip && gaia && says && gap(hip, says) < NEAR && gaia > says * 1.8) seen = hip;
  // (between 10,000 and 17,000 K Gaia's colour makes them too hot and that of Hipparcos too cool, by the same share)
  if (seen === gaia && gaia > 1e4 && gaia < 17000 && bv !== null && kelvin(bv) > 9000) seen = Math.sqrt(gaia * kelvin(bv));
  const own = seen > 12000 && hot ? hot : seen;

  // Wolf-Rayet stars are far hotter than any colour can tell, and their types give no number. Faint ones are ordinary stars with a wrong type
  if (/^W/.test(sp)) return abs > 2.5 && seen && /^[FGKM]$/.test(sort) ? yes(seen) : no(45000);
  if (seen && (isSoot({ sp, v, d }, seen) || (/^S/.test(sp) && seen < SOOTY))) return yes(Math.max(seen, SOOTY));
  const type = typed(sp, abs),
    exact = /^(?:e?sd|usd|d|g|c)?[OBAFGKM]\d/.test(sp),
    // a short type that makes a star a hundred times brighter than it is
    slip = type && abs > ordinary(type) + 5 && !/^(e?sd|usd|D)|[IV]/.test(sp);
  // the colour of a star that pulses depends on the day, its type is that of a cool giant all the time
  if (type && type < 3700 && isSwinging({ sp, v, d })) return yes(type);
  // and the coolest giants, with colours cooler still: their own dust reddens them
  if (type && seen && /^M[5-9]/.test(sp) && abs < 2 && seen < type) return yes(type);
  if (!type || (!exact && !isHot)) {
    if (seen) return seen < SOOTY && abs < 3 && !/^M/.test(sp) ? no(own) : yes(own);
    return fit || lines || (type && !slip) ? yes(fit || lines || type) : no(type || 5800);
  }
  if (!seen) return slip ? no(type) : yes(type);

  // how much light dust would have to swallow if the type were right, in magnitudes, and how bright the star would be without it
  const dust = Math.max(0, 3.1 * ((seen === hip ? bv : along(COLOUR, seen)) - along(COLOUR, type))),
    bare = abs - dust,
    // supergiants: their light outshines everything else, so their types are good, and they stand far away behind much dust
    great = bare < -2 && /^[BAFGKM][\d./]*[^V]*?I[ab]|^[BAFGKM][\d.:/]*II?(?![IV/])/.test(sp);
  if (gap(type, seen) <= NEAR) return yes(isHot || v < 4 || (great && seen < type) || (/^M/.test(sp) && abs < 2) ? type : seen);

  // they contradict each other. Who is nearer to what Gaia's spectra say? Above 0: the type
  let votes = 0;
  const vote = (weight, by) => Math.abs(by) > 0.05 && (votes += weight * Math.sign(by)),
    nearer = t => gap(t, seen) - gap(t, type);
  if (lines > 3600 && lines < 7000) vote(3, nearer(lines));
  if (SORT[sort]) vote(2, outside(seen, SORT[sort]) - outside(type, SORT[sort]));
  if (hot) vote(2, nearer(hot));
  if (fit) vote(1, nearer(fit));

  // dust makes no star bluer. Only the coolest giants look too blue, since their own gas swallows the yellow light
  if (seen > type) return yes(/^M[5-9]/.test(sp) && votes >= 0 ? type : own);
  if (isHot) {
    // above 20,000 K the colour hardly changes any more, so a small difference means nothing
    if (dust < 0.35 && !(seen < 11000 && sort === 'A' && votes < 0)) return yes(type);
    // (a hot star with glowing gas around it is often newborn and hides in its own dust: then Gaia has to see cool lines, not only red light)
    const veiled = /^[OB][^+/]*e/.test(sp) && !lines && !(fit && gap(fit, seen) < NEAR);
    if ((votes < 0 && /^[AFGKM]$/.test(sort)) || votes <= -4) return veiled ? no(seen) : yes(seen);
    if (d < 100 && dust > 0.8) return yes(seen); // there is no such dust so near to us
    return !/^(e?sd|usd)/.test(sp) && bare > ordinary(type) + 1.7 ? no(seen) : yes(type);
  }
  if (great) return yes(votes <= -4 && abs > -1 ? seen : type);
  if (votes >= 3 || (votes > 0 && sort === 'F' && sp[0] === 'F')) return yes(type);
  // within 2,300 light years the type of a cool star is wrong far more often than there is so much dust
  return votes <= -3 || (votes <= 0 && d < 700) ? yes(seen) : no(seen);
}
