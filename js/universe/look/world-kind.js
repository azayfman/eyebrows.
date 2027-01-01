// What a planet of another star is probably like, from the little that is measured. Plain sums without graphics, so that they can be tested.
import { dice } from '../glsl.js';

export const EARTH_KM = 6371;
/** Kind of a world for the lists: [name in the lists, name for one, what it means]. Order is that of the lists. */
export const KINDS = {
  mild: ['Planets that may be mild', 'A rocky planet that may be mild'],
  rock: ['Rocky planets', 'A rocky planet'],
  lava: ['Lava worlds', 'A lava world'],
  super: ['Super-Earths and mini-Neptunes', 'A planet between the Earth and Neptune in size'],
  neptune: ['Planets like Neptune', 'A planet like Neptune'],
  giant: ['Giant planets', 'A giant planet'],
  hot: ['Hot Jupiters', 'A hot Jupiter'],
};

/** Edges of the zone where water could be liquid, in AU (Kopparapu and others 2013: runaway and maximum greenhouse). */
export function mildZone(teff = 5772, lum = 1) {
  const t = Math.min(7200, Math.max(2600, teff)) - 5780,
    s = (a, b, c, d, e) => a + b * t + c * t * t + d * t ** 3 + e * t ** 4,
    near = s(1.0512, 1.3242e-4, 1.5418e-8, -7.9895e-12, -1.8328e-15),
    far = s(0.3438, 5.8942e-5, 1.6558e-9, -3.0045e-12, -5.2983e-16);
  return [Math.sqrt(lum / near), Math.sqrt(lum / far)];
}
/**
 * Whether the distance of a planet from its star goes with the length of its year, by Kepler's third law and the mass of the star.
 * A few rows of the archive hold a slip: a year of 3.7 years at a tenth of Mercury's distance.
 */
export const goes = (days, au, mass) =>
  !(days && au && mass) || Math.abs(Math.log(au / Math.cbrt(mass * (days / 365.25) ** 2))) < Math.log(3);
/** A star's light in suns, from its size in suns and its heat in kelvin. */
export const starlight = (r, teff) => r * r * (teff / 5772) ** 4;
/**
 * What falls on a planet, in Earths, and how warm it is without air, in kelvin. sum: that light worked out from the star and the orbit that are shown.
 * The archive joins the numbers of many papers in one row, and some of them took the star for another one: Kepler-1025 b is as hot as beside a
 * giant there. So a number counts only when it goes with the sum. sure: whether the light of the star is known at all, otherwise the numbers of
 * the archive are all there is. own: the planet itself has been seen. Then teq is the heat of its own light, when it is far more than its star
 * can give, and comes back as heat.
 */
export function warmth(sum, { light, teq, own, sure = true } = {}) {
  const even = 278.5 * sum ** 0.25,
    goes = (a, b, times) => !sure || Math.abs(Math.log(a / b)) < Math.log(times),
    heat = own && teq > 1.5 * even ? teq : null;
  return {
    light: light && goes(light, sum, 3) ? light : !sure && teq && !own ? (teq / 278.5) ** 4 : sum,
    teq: heat || (teq && goes(teq, even, 1.4) ? teq : null),
    heat,
  };
}
/** Radius in Earths from the mass, and the other way round (Chen and Kipping 2017, their middle line). */
export const sizeOf = m => (m < 2.04 ? 1.008 * m ** 0.279 : m < 132 ? 0.808 * m ** 0.589 : 17.7 * m ** -0.044);
export const massOf = r => (r < 1.23 ? (r / 1.008) ** (1 / 0.279) : r < 14.3 ? (r / 0.808) ** (1 / 0.589) : 318);
/** The mass in Earths of a ball of pure iron of this size: nothing made of ordinary matter is heavier (Zeng and others 2016, a line through their table). */
export const heaviest = r => (r / 0.77) ** 3.9;

/** No planet is drawn longer than this: it would be torn apart. */
export const TORN = 1.45;
/**
 * How much longer than high the pull of its star makes a planet that always shows it the same side: 1 for a ball. Its surface is the one
 * on which its own weight, the pull of the star and the swing of the orbit balance (Roche). share: its mass against that of its star,
 * r: its height from the middle to a pole against the distance of the star.
 */
export function stretched(share, r) {
  const along = x => share / x + 1 / (1 - x) - x + ((1 + share) * x * x) / 2,
    edge = Math.cbrt(share / 3), // from here on its gas falls to the star
    level = share / r + 1 / Math.sqrt(1 + r * r);
  let a = r,
    b = edge;
  if (!(r > 0) || r * TORN > edge) return r > 0 && share > 0 ? TORN : 1;
  for (let i = 0; i < 40; i++) {
    const x = (a + b) / 2;
    if (along(x) > level) a = x;
    else b = x;
  }
  return Math.min(TORN, a / r);
}
/**
 * w: { r and m in Earths, most (the mass is only known to be no more than m), teq (kelvin, without air), light (Earth 1), teff and mass of
 * the star, a (AU), age (thousand million years), young (it glows from its birth) }.
 * Gives { kind, type, locked, m, told, wrong, ... }: kind for the lists, type for worldBody, m the mass that fits, told the one that was published,
 * wrong when nothing can be so dense. The same name gives the same answer every time.
 */
export function guess(name, w) {
  const rnd = dice('kind ' + name),
    pick = rnd(),
    // where nothing was measured: as large as the Earth. Only giants can be photographed so far, those weigh some Jupiters
    sure = w.m || (w.young && !w.r ? 1000 : 0),
    r = w.r || (sure ? sizeOf(sure) : 1),
    told = sure || massOf(r),
    // where size and mass do not fit together the size counts: it is measured far better than the mass of small planets
    wrong = !w.most && !!w.r && r < 6 && told > heaviest(r),
    m = wrong || (w.most && w.r) ? Math.min(told, massOf(r)) : told,
    rho = (5.51 * m) / r ** 3,
    light = w.light ?? (w.teq ? (w.teq / 278.5) ** 4 : 0.05),
    teq = w.teq || 278.5 * light ** 0.25,
    [near, far] = mildZone(w.teff, 1),
    // light at the edges of the mild zone of this star
    hot = 1 / near ** 2,
    cold = 1 / far ** 2,
    // tides slow a planet down until it always shows its star the same side (Kasting and others 1993)
    locked = !!w.a && w.a < 0.42 * (w.mass || 1) ** (1 / 3) * ((w.age || 4.5) / 4.5) ** (1 / 6) && !(w.e > 0.2),
    young = !!w.young;
  let kind, type;
  if (r >= 7 || m >= 60) {
    kind = teq > 1000 && !young ? 'hot' : 'giant';
    type = young
      ? 'young'
      : teq > 700 && rho < 0.28
        ? 'puffy'
        : teq > 1000
          ? 'hot'
          : teq > 420
            ? 'clear' // too warm for clouds of water, too cold for clouds of rock: blue
            : teq > 170
              ? 'white' // clouds of water
              : 'jupiter';
  } else if (r >= 2.9) {
    kind = 'neptune';
    type = teq > 1000 ? 'scorched' : teq > 320 ? 'warm' : 'neptune';
  } else if (r >= 1.65) {
    kind = 'super';
    type =
      rho > 5.5 && teq > 1250
        ? 'lava'
        : teq > 900
          ? 'scorched'
          : light < hot * 1.6 && light > cold && rho < 5
            ? pick < 0.65
              ? 'ocean'
              : 'haze'
            : teq > 320
              ? pick < 0.5
                ? 'haze'
                : 'warm'
              : 'neptune';
  } else {
    const small = r < 0.55;
    // of one without any measurement nobody can say that it may be mild
    kind = teq > 1250 ? 'lava' : light <= hot * 1.12 && light >= cold && !small && (w.r || w.m) ? 'mild' : 'rock';
    type =
      kind === 'lava'
        ? 'lava'
        : kind === 'mild'
          ? locked
            ? pick < 0.6
              ? 'eye'
              : pick < 0.8
                ? 'ocean'
                : 'terra'
            : pick < 0.55
              ? 'terra'
              : pick < 0.8
                ? 'ocean'
                : 'desert'
          : light < cold
            ? small
              ? pick < 0.75
                ? 'ice'
                : 'rock'
              : pick < 0.68
                ? 'ice'
                : pick < 0.88
                  ? 'titan'
                  : 'rock'
            : small || teq > 700
              ? pick < 0.86
                ? 'rock'
                : 'carbon'
              : m > 0.5 && pick < 0.45
                ? 'venus'
                : pick < 0.75
                  ? 'desert'
                  : pick < 0.95
                    ? 'rock'
                    : 'carbon';
  }
  return { kind, type, locked, r, m, told, wrong, rho, light, teq, rings: ringsOf(name, type, w.a) };
}
/** Some giants far enough from their star get rings: of ice where it is cold, of dark dust and rock where it is warm. */
export function ringsOf(name, type, a = 1) {
  const rnd = dice('rings ' + name);
  if (!/^(jupiter|white|clear|neptune|warm)$/.test(type) || a < 0.3 || rnd() > 0.34) return null;
  const icy = type === 'jupiter' || type === 'neptune',
    inner = 1.25 + 0.35 * rnd(),
    c = (r, g, b) => [r, g, b].map(v => v * (0.85 + 0.3 * rnd()));
  return {
    inner,
    outer: inner + 0.45 + 0.75 * rnd(),
    dense: rnd() < 0.55 ? 0.75 + 0.25 * rnd() : 0.12 + 0.3 * rnd(),
    seed: rnd(),
    colours: icy ? [c(0.86, 0.78, 0.66), c(0.6, 0.56, 0.52)] : [c(0.5, 0.4, 0.32), c(0.34, 0.3, 0.28)],
  };
}

/** What each type is, in words, for planets without a text of their own. */
const LIKE = {
  lava: 'Its day side is hot enough to melt rock, so there may be oceans of lava.',
  rock: 'It is probably bare rock with little or no air.',
  carbon: 'It is rock, and could be dark with carbon.',
  desert: 'If it has air, it may be a dry world of rock and sand.',
  venus: 'It gets more light than the Earth, and could be wrapped in thick, hot clouds like Venus.',
  terra: 'It gets about as much light as the Earth. With air, water could be liquid on it.',
  ocean: 'It could be covered by one deep ocean.',
  eye: 'One side probably always faces its star. With air, water could be liquid there while the rest is ice.',
  ice: 'It is so cold that it is probably covered in ice.',
  titan: 'It is cold, and may have thick air full of haze like Saturn’s moon Titan.',
  haze: 'It is too light for bare rock. It probably has a thick, hazy layer of gas.',
  warm: 'It is probably a small core under a deep, warm layer of hydrogen, helium and haze.',
  neptune: 'It is probably cold and deep, with gas over ice and rock, like Neptune.',
  scorched: 'It is so close to its star that its gas is hot and may be boiling away.',
  jupiter: 'It is a ball of hydrogen and helium with bands of cloud, like Jupiter.',
  white: 'It is a ball of hydrogen and helium, at a temperature where water makes bright white clouds.',
  clear: 'It is a warm ball of gas, too warm for clouds of water, so it probably looks deep blue.',
  puffy: 'The heat has blown it up: it is far lighter than its size suggests.',
  hot: 'It is so close to its star that its day side glows, and iron and rock can be gas there.',
  young: 'It is still hot from when it formed, and glows by itself.',
};
const n3 = v => (v >= 100 ? Math.round(v).toLocaleString('en-US') : String(+v.toPrecision(3)));
/** A length of time in days, in words. */
export function span(d) {
  if (d < 2) return `${n3(d * 24)} hours`;
  if (d < 800) return `${n3(d)} days`;
  return `${n3(d / 365.25)} years`;
}
/** One or two sentences about a planet that has no text of its own. w: { days, known: { r, m } }, known is empty for what was not measured. */
export function describe(g, w) {
  const one = KINDS[g.kind][1],
    what =
      w.known && !w.known.r && !w.known.m ? `Nobody knows how large or heavy it is. Here it is taken for a${one.slice(1)}` : one,
    year = w.days && w.known?.orbit !== false ? ` A year there takes ${span(w.days)}.` : '';
  return `${what}.${year} ${LIKE[g.type]}`;
}
export { n3 };
