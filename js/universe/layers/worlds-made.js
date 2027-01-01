// Planets for stars where nobody has found any yet: as many and as large as surveys say is common around such a star.
// Always the same for the same star. They are marked as made up wherever they are shown.
import { dice } from '../glsl.js';
import { massOf } from '../look/world-kind.js';
import { PC } from '../space.js';

export const MADE = 'Nobody has seen planets here. These are made up from what is common around such stars.';
/**
 * Stars where nobody would look for planets. Those above about eight suns live a few million years and blow away the gas and dust that
 * planets are made of; the supergiants and the stars that have lost their skin were such stars. A star that gives gas to another
 * one, as in a nova, and a swollen star with a second one beside it leave no calm orbits close by.
 * And around one that is not finished yet neither are its planets.
 */
export const barren = ({ teff, lum, mass, kind, suns = 1, giant, ember }) =>
  mass > 8 ||
  lum > 20000 ||
  ['super', 'wind', 'young'].includes(kind) ||
  (teff > 10500 && !ember) ||
  (suns > 1 && (giant || ember));
/**
 * star: an item with r (km), teff, mass (suns), look (kind) and suns (how many belong together) where they are known. sun: U.sun there.
 * Gives a row like those of the catalogue (see docs/universe/worlds.md) with `made`, or null when there is nothing to make up.
 */
export function imagine(star, sun) {
  const rnd = dice('made ' + star.id),
    r = (star.r || sun.r || 695700) / 695700,
    teff = star.teff || sun.teff || 5000,
    lum = sun.lum || r * r * (teff / 5772) ** 4,
    giant = r > 3.5,
    ember = r < 0.06, // a white dwarf or a neutron star
    mass = star.mass || (ember ? 0.6 : giant ? 1.4 : Math.min(20, Math.max(0.08, r ** 1.1))),
    planets = [],
    // the inner edge: where dust melts, or where the swollen star would have eaten a planet
    first = Math.max(0.012 * Math.sqrt(mass), (r * 0.00465 * (giant ? 2.2 : 3)) / 1);
  if (!star.at || barren({ teff, lum, mass, kind: star.look, suns: star.suns, giant, ember })) return null;
  const add = (a, size, e = 0.02 + 0.06 * rnd()) => {
    const m = size > 8 ? 318 * 10 ** (rnd() * 1.4 - 0.7) : massOf(size) * (0.75 + 0.5 * rnd());
    planets.push([
      ` · made-up planet ${planets.length + 1}`,
      [],
      null,
      +a.toPrecision(4),
      +e.toFixed(3),
      Math.round(rnd() * 360),
      null,
      null,
      null,
      +size.toPrecision(3),
      0,
      +m.toPrecision(3),
      0,
      null,
      +(lum / (a * a)).toPrecision(3),
    ]);
  };
  // sizes in Earths: two groups with a gap at 1.8 between them, and few in between
  const small = () => (rnd() < 0.55 ? 0.5 + 0.95 * rnd() + 0.2 * rnd() : 2 + 1.3 * rnd() * rnd() + 0.3);
  if (ember) {
    if (rnd() < 0.35) add(3 + 9 * rnd(), rnd() < 0.5 ? 10 + 2 * rnd() : 0.4 + 0.6 * rnd());
  } else if (teff > 9500) {
    if (rnd() < 0.3) add(12 + 50 * rnd(), 11 + 2 * rnd(), 0.1 * rnd());
  } else {
    const cool = teff < 3900,
      compact = !giant && rnd() < (cool ? 0.85 : teff < 6500 ? 0.62 : 0.3);
    let a = first * (1.5 + 3 * rnd()) * (cool ? 1 : 2.2);
    if (compact) {
      const n = 1 + Math.floor(rnd() * (cool ? 5 : 4.4)),
        like = small(); // planets of one star are alike, like peas in a pod
      for (let i = 0; i < n; i++) {
        add(a, Math.max(0.35, like * (0.75 + 0.55 * rnd())));
        a *= 1.32 + 0.55 * rnd();
      }
    } else if (!giant && rnd() < 0.03) {
      add(first * 2.4, 12 + 5 * rnd(), 0.01); // a hot Jupiter: rare
      a = first * 40;
    }
    // farther out: more rocky ones, then giants, then those like Neptune
    let b = Math.max(a * 1.7, (giant ? 1.3 : 0.55) * Math.sqrt(Math.max(lum, 0.0004)) ** 0.7);
    const far = 1 + Math.floor(rnd() * 3.2);
    let big = rnd() < (cool ? 0.04 : giant ? 0.35 : 0.22);
    for (let i = 0; i < far; i++) {
      const snow = 2.7 * Math.sqrt(lum) ** 0.8;
      if (b < snow) add(b, 0.4 + 0.9 * rnd());
      else if (big) {
        add(b, 9 + 3.5 * rnd(), 0.02 + 0.12 * rnd());
        big = rnd() < 0.5;
      } else if (rnd() < 0.7) add(b, 2.6 + 1.9 * rnd());
      else add(b, 0.3 + 0.6 * rnd());
      b *= 1.7 + 0.9 * rnd();
    }
  }
  if (!planets.length) return null;
  const at = sun.place.a.at.map((v, i) => v + sun.place.p[i] / PC);
  const row = [
    star.id,
    star.name,
    [],
    at,
    [Math.round(teff), +r.toPrecision(4), +mass.toPrecision(3), +Math.log10(lum).toFixed(3)],
    planets,
    null,
  ];
  row.made = MADE;
  return row;
}
