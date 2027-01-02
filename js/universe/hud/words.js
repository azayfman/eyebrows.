// Words for places, speeds and kinds that several parts of the frame use.
import { local, say } from '../../astro/lengths.js';
import { AU, C, CENTRE, LY, PC, SOL, between, length, parsecs } from '../space.js';

/** A name inside a sentence: "the Moon", "the Earth". */
const ARTICLE =
  /^(Earth|Moon|Sun)$|^Pleiades|^Hyades|(Nebula|Cloud|Galaxy|Cluster|Association|Supercluster|Wall|Void|Way|Group|Probe|Station|Telescope|Belt|Creation|Stream)( \(.*\))?$/;
export const the = name => {
  const n = String(name).replace(/^The /, 'the ');
  return ARTICLE.test(n) && !/^the |'s (Galaxy|Cluster|Cloud)/.test(n) ? 'the ' + n : n;
};
// where the name of a list says nothing useful about one thing in it
const ONE = {
  'sat-station': 'Space station or visitor',
  'sat-starlink': 'Starlink satellite',
  'sat-fleet': 'Internet or phone satellite',
  'sat-nav': 'Navigation satellite',
  'sat-weather': 'Weather satellite',
  'sat-science': 'Science satellite',
  'sat-earth': 'Satellite that watches the Earth',
  'sat-geo': 'Television or relay satellite',
  'sat-working': 'Satellite',
  'sat-debris': 'Piece of debris',
  spot: 'Place',
  dwarf: 'Possible dwarf planet',
  trojan: 'Asteroid on Jupiter’s path',
  centaur: 'Small world between the giant planets',
  tno: 'Small world beyond Neptune',
  interstellar: 'Visitor from another star',
  'galaxy-cluster': 'Cluster of galaxies',
  structure: 'Supercluster or wall',
  void: 'Empty space between the galaxies',
  lens: 'Gravitational lens',
  early: 'One of the first galaxies',
  field: 'Deep look into space',
  hole: 'Black hole of a dead star',
  merger: 'Two dead stars that merged',
  part: 'Part of the Milky Way',
  light: 'The oldest light',
  idea: 'Only an idea',
  town: 'City',
  land: 'Country',
  home: 'On the Earth',
};
/** What a thing is, from its kind and the name of the list it stands in: "Planets" -> "Planet". */
export const one = (many, kind, name) =>
  (kind === 'dwarf' && /^(Ceres|Pluto|Haumea|Makemake|Eris)$/.test(name) && 'Dwarf planet') ||
  ONE[kind] ||
  String(many || '')
    .replace(/^(\w+) and .*$/, '$1')
    .replace(/ies\b/, 'y')
    .replace(/ulae\b/, 'ula')
    .replace(/(ch|sh|x|ss)es\b/, '$1')
    .replace(/([^s])s\b/, '$1');

const short = v => (v >= 100 ? Math.round(v).toLocaleString('en-US') : String(+v.toPrecision(2))),
  // 12,345,678 reads as 12 million
  large = v => (v < 1e6 ? short(v) : v < 1e9 ? short(v / 1e6) + ' million' : short(v / 1e9) + ' billion');
/** A speed in words. v: km a second. */
export function fast(v) {
  if (!(v > 1e-5)) return 'standing still';
  if (v < 1) return local(`${short(v * 1000)} m a second`);
  if (v < C * 0.1) return local(`${short(v)} km a second`);
  if (v < C * 0.995) return `${Math.round((v / C) * 100)}% of the speed of light`;
  if (v < LY / 100) return v < C * 1.5 ? 'the speed of light' : `${large(+(v / C).toPrecision(2))} times the speed of light`;
  return `${large(+(v / LY).toPrecision(2))} light years a second`;
}
/** Kilometres from a place to the surface of an item. */
export function gap(from, item, d) {
  const pl = item.at(d);
  return pl ? Math.max(0, length(between(from, pl)) - skin(item)) : null;
}
/** How far that is in words, unless nobody knows: a few stars stand at a place that is only a guess, and who has flown there is beside them. */
export const far = (item, km) => (item.astray && km > 1e14 ? 'distance not known' : `${say(km)} away`);
/** The same in words, for lists: "4.6 AU", or that one is in the middle of it. */
export const away = (from, item, d) => {
  const km = gap(from, item, d);
  if (km == null) return 'place not known now';
  const wide = !solid(item) || item.whole;
  return wide && length(between(from, item.at(d))) < item.r ? 'all around you' : far(item, km).replace(/ away$/, '');
};
/** Has a surface that hides what is behind it. The largest black hole is still smaller than the smallest nebula or cluster. */
export const solid = item => item.r > 0 && item.r < 3e11 && item.kind !== 'constellation' && item.kind !== 'cluster';
// the size of a black hole changes with the way to it: its bright gas from afar, its edge from close by
export const dark = item => /^(hole|quasar|merger)/.test(item.kind);
/** How far from its middle a thing begins, for telling distances. */
export const skin = item => (solid(item) && !dark(item) ? item.r : 0);

/** Where one is, in a few words. near: { km, item }, the closest thing with a surface. */
export function where(U, near, d) {
  const at = U.cam.at,
    sun = length(between(at, { a: SOL, p: [0, 0, 0] })),
    item = near?.item,
    km = item && (dark(item) ? gap(at, item, d) : near.km);
  // clouds, clusters and galaxies have no surface: one is in them or beside them. The one that has been chosen comes first
  for (const x of [U.target || U.chosen, item]) {
    if (!x || solid(x) || !(x.r > 1e10) || x.kind === 'constellation' || ['milkyway', 'cmb'].includes(x.id)) continue;
    const pl = x.at(d),
      mid = pl ? length(U.rel(pl)) : Infinity;
    if (mid < x.r * 0.9) return `Inside ${the(x.name)}, ${say(mid)} from its middle`;
    if (mid < x.r * 12) return `${say(mid)} from ${the(x.name)}`;
  }
  const came = U.target || U.chosen;
  if (came && solid(came) && came !== item) {
    const to = gap(at, came, d) ?? Infinity;
    if (to < U.viewing(came) * 3) return `${say(to)} from ${the(came.name)}`;
  }
  if (item && (solid(item) || !item.r) && km < Math.max(item.r * 40, 2000)) {
    const n = the(item.name);
    if (item.r > 0 && km < item.r * 0.7 && !dark(item)) return `${say(km)} above ${n}`;
    return `${say(km)} from ${n}`;
  }
  // near enough to name it, though it is only a dot or small in the picture
  if (item && item.id !== 'sun' && km < 5e7 && km < sun / 6) return `${say(km)} from ${the(item.name)}`;
  if (sun < 0.6 * LY) return sun < 150 * AU ? `In the solar system, ${say(sun)} from the Sun` : `${say(sun)} from the Sun`;
  if (item && km < 0.4 * LY && item.id !== 'sun') return `${say(km)} from ${the(item.name)}, ${say(sun)} from the Sun`;
  const [x, y, z] = parsecs(at),
    out = Math.hypot(x - CENTRE[0], y - CENTRE[1], z - CENTRE[2]) * PC;
  if (out > 4.7e10 * LY) return 'Outside of everything that can be seen';
  if (sun < 3000 * LY) return `Between the stars, ${say(sun)} from the Sun`;
  if (out < 60000 * LY) return `In the Milky Way, ${say(sun)} from the Sun`;
  return `Between the galaxies, ${say(out)} from the Milky Way`;
}
export { say };
