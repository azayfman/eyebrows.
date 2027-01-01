// Positions that stay exact from a satellite to the edge of what can be seen.
// A place is { a, p }: a is an anchor (a point given in parsecs from the Sun), p is kilometres from that anchor.
// Two things that share an anchor are placed against each other to the metre, however far from the Sun they are.
// Axes everywhere: ecliptic and equinox of 2000 (as in js/astro/ephem.js). x points to the March equinox, z to the ecliptic's north pole.
export const PC = 3.085677581491367e13, // km in a parsec
  LY = 9.4607304725808e12, // km in a light year
  AU = 149597870.7,
  MPC = PC * 1e6,
  C = 299792.458, // km a second
  SOL = { id: 'sol', at: [0, 0, 0] };
const TILT = (84381.448 / 3600) * (Math.PI / 180),
  ct = Math.cos(TILT),
  st = Math.sin(TILT);

/** A fixed point with its own exact surroundings: a star, a cluster, a galaxy. at: parsecs from the Sun. */
export const anchor = (id, at) => ({ id, at });
export const place = (a = SOL, p = [0, 0, 0]) => ({ a, p });
/** Kilometres from one place to another. out is filled and returned. */
export function between(from, to, out = [0, 0, 0]) {
  if (from.a === to.a) for (let i = 0; i < 3; i++) out[i] = to.p[i] - from.p[i];
  else for (let i = 0; i < 3; i++) out[i] = (to.a.at[i] - from.a.at[i]) * PC + (to.p[i] - from.p[i]);
  return out;
}
export const length = v => Math.hypot(v[0], v[1], v[2]);
export const distance = (from, to) => length(between(from, to));
/** The same point, counted from another anchor. */
export const rebased = (pl, a) => ({ a, p: between({ a, p: [0, 0, 0] }, pl) });
/** Parsecs from the Sun. Good for charts and layers, not for things close by. */
export const parsecs = pl => pl.a.at.map((v, i) => v + pl.p[i] / PC);
/** From equatorial axes of 2000 (star catalogues) to the axes used here, and back. */
export const fromEq = ([x, y, z]) => [x, y * ct + z * st, z * ct - y * st];
export const toEq = ([x, y, z]) => [x, y * ct - z * st, z * ct + y * st];
/** Direction (degrees) and distance to a vector in the axes used here, in the unit of r. */
export function fromRaDec(ra, dec, r = 1) {
  const a = (ra * Math.PI) / 180,
    b = (dec * Math.PI) / 180;
  return fromEq([Math.cos(b) * Math.cos(a) * r, Math.cos(b) * Math.sin(a) * r, Math.sin(b) * r]);
}
// Rows: the galactic axes (to the centre, along the rotation, to the north pole) on equatorial axes
const GAL = [
  [-0.0548755604162154, -0.873437090234885, -0.483835015548713],
  [0.494109427875584, -0.444829629960011, 0.746982244497219],
  [-0.8676661490190047, -0.1980763734312015, 0.4559837761750669],
];
/** Galactic x (to the centre), y (along the rotation), z (north) to the axes used here, and back. The Sun is the origin of both. */
export const fromGal = v => fromEq([0, 1, 2].map(i => GAL[0][i] * v[0] + GAL[1][i] * v[1] + GAL[2][i] * v[2]));
export const toGal = v => {
  const e = toEq(v);
  return GAL.map(r => r[0] * e[0] + r[1] * e[1] + r[2] * e[2]);
};
/** Where the middle of the Milky Way is, in parsecs from the Sun: at the black hole Sagittarius A* (GRAVITY collaboration 2019: 8,178 pc). */
export const CENTRE = fromRaDec(266.41684, -29.00781, 8178);
/** 32-bit parts of a 64-bit number, for shaders that need more digits than one float has. */
export const split = v => {
  const hi = Math.fround(v);
  return [hi, v - hi];
};
/** A distance in words: m, km, AU, light years. digits: how many of them mean something, for what is measured only roughly. */
export function say(km, digits = 0) {
  const f = (v, u) => {
    if (digits) v = +v.toPrecision(digits);
    const n = v >= 100 ? Math.round(v).toLocaleString('en-US') : +v.toPrecision(3);
    return `${n} ${n === 1 && u === 'light years' ? 'light year' : u}`;
  };
  if (km < 1) return f(km * 1000, 'm');
  if (km < 1e7) return f(km, 'km');
  if (km < 0.1 * AU) return f(km / 1e6, 'million km');
  if (km < 0.1 * LY) return f(km / AU, 'AU');
  const ly = digits ? +(km / LY).toPrecision(digits) : km / LY;
  if (ly < 1e6) return f(ly, 'light years');
  if (ly < 1e9) return f(ly / 1e6, 'million light years');
  return f(ly / 1e9, 'billion light years');
}
/** A large number in words, with no more digits than mean something: 64,863,000,000 is 65 billion. */
export function amount(v, digits = 2) {
  v = +v.toPrecision(digits);
  const [n, word] = [
    [1e12, ' trillion'],
    [1e9, ' billion'],
    [1e6, ' million'],
  ].find(([n]) => v >= n) || [1, ''];
  return +(v / n).toPrecision(digits) >= 100 || n === 1
    ? Math.round(v / n).toLocaleString('en-US') + word
    : +(v / n).toPrecision(digits) + word;
}
