// The parts of the Milky Way that have a name, and the lines that show where they run.
// Places are [x, y, z] in parsecs from the middle of the galaxy: x away from the Sun, y with the rotation, z north.
import { CENTRE, fromGal, toGal } from '../space.js';

const RAD = Math.PI / 180,
  SUN = toGal(CENTRE).map(v => -v),
  /** A place seen from the Sun: galactic longitude, latitude, distance. */
  seen = (l, b, d) => [
    SUN[0] + d * Math.cos(b * RAD) * Math.cos(l * RAD),
    d * Math.cos(b * RAD) * Math.sin(l * RAD),
    SUN[2] + d * Math.sin(b * RAD),
  ],
  /** A place in the disc: angle from the Sun's side with the rotation, distance from the middle. */
  on = (deg, r, z = 0) => [-r * Math.cos(deg * RAD), r * Math.sin(deg * RAD), z],
  /** A soft curve through points, n steps between two of them (Catmull and Rom). */
  through = (p, n = 12) => {
    const out = [],
      at = i => p[Math.max(0, Math.min(p.length - 1, i))];
    for (let i = 0; i < p.length - 1; i++)
      for (let k = 0; k < n; k++) {
        const t = k / n,
          [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        out.push(
          b.map(
            (v, j) => v + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + t * (3 * (v - c[j]) + d[j] - a[j]))),
          ),
        );
      }
    out.push(p.at(-1));
    return out;
  },
  /** An arm from its points [angle, distance in kpc]: the same numbers as in scripts/universe/milkyway-maps.py, which draws the disc. */
  arm = (points, from, to) => {
    const all = through(
      points.map(([a, r]) => [a, Math.log(r)]),
      24,
    ).filter(([a]) => a >= from && a <= to);
    return all.map(([a, r]) => on(a, Math.exp(r) * 1000));
  };

/**
 * The stream of the Sagittarius Dwarf Galaxy: angle along its great circle on the sky, distance from the Sun in kpc. The plane from Majewski
 * and others 2003, the distances read from Belokurov 2014 and Hernitschek 2017.
 */
const sagittarius = () => {
  const n = [273.8, -13.5].map(v => v * RAD),
    axis = [Math.cos(n[1]) * Math.cos(n[0]), Math.cos(n[1]) * Math.sin(n[0]), Math.sin(n[1])],
    core = seen(5.6, -14.2, 1).map((v, k) => v - SUN[k]),
    off = core.reduce((s, v, k) => s + v * axis[k], 0),
    flat = core.map((v, k) => v - off * axis[k]),
    l = Math.hypot(...flat),
    x = flat.map(v => v / l),
    y = [axis[1] * x[2] - axis[2] * x[1], axis[2] * x[0] - axis[0] * x[2], axis[0] * x[1] - axis[1] * x[0]],
    // the part that trails behind goes south first
    way = y[2] < 0 ? 1 : -1,
    run = list =>
      through(
        list.map(([a, d]) => x.map((v, k) => SUN[k] + 1000 * d * (Math.cos(a * RAD) * v + Math.sin(a * RAD) * way * y[k]))),
      );
  return [
    run([
      [0, 26.3],
      [25, 24],
      [50, 22],
      [75, 23],
      [100, 28],
      [120, 37],
      [140, 55],
      [155, 77],
      [170, 98],
    ]),
    run([
      [0, 26.3],
      [-20, 33],
      [-40, 43],
      [-58, 50],
      [-75, 51],
      [-92, 45],
      [-110, 36],
      [-130, 25],
      [-150, 17],
    ]),
  ];
};
/** The two bubbles: rings that stand on the middle of the galaxy, 25,000 light years high, turned against each other. */
const bubbles = () =>
  [1, -1].flatMap(side =>
    [0, 60, 120].map(turn =>
      Array.from({ length: 73 }, (_, i) => {
        const t = (i / 72) * 2 * Math.PI,
          w = 2800 * Math.sin(t);
        return [w * Math.cos(turn * RAD), w * Math.sin(turn * RAD), side * 3850 * (1 - Math.cos(t))];
      }),
    ),
  );
/** The wave: a straight line in the disc from the clouds in the Big Dog to those in the Swan (Alves and others 2020), up and down along it. */
const wave = () =>
  Array.from({ length: 81 }, (_, i) => {
    const t = i / 80;
    return [
      SUN[0] - 920 + 1180 * t,
      -1000 + 2380 * t,
      SUN[2] - 135 * Math.cos(((t - 0.34) / 0.41) * Math.PI) * Math.min(1, 0.35 + 2 * t),
    ];
  });

/* prettier-ignore */
const ARMS = {
  scutum: [[-160, 11.1], [-90, 8.55], [-45, 6.95], [0, 5.45], [23, 4.91], [45, 4.6], [70, 4.25]],
  perseus: [[-150, 15.2], [-90, 12.6], [-23, 9.95], [0, 9.52], [40, 8.87], [80, 7.97], [115, 7.55], [160, 6.35]],
  sagittarius: [[-130, 12.2], [-70, 9.45], [-30, 7.95], [0, 6.87], [24, 6.04], [60, 5.99], [97, 5.93], [140, 5.25]],
  norma: [[-220, 9.4], [-150, 7.55], [-90, 6.15], [-40, 5.1], [0, 4.5], [18, 4.46], [54, 3.62]],
  outer: [[-100, 17.5], [-40, 14.2], [18, 12.24], [71, 11.2], [140, 9.4]],
  local: [[-32, 9.6], [-8, 8.86], [9, 8.26], [34, 7.57], [62, 6.8]],
  near3: [[-60, 3.9], [15, 3.52], [60, 3.65], [110, 3.4]],
};

/**
 * [id, name, others, middle, radius, rank, text, line or lines (none: a ball), view]. The name stands at the middle, so for a line that is a
 * point on it. view: from how many parsecs one looks at it, without it 3.2 times the radius. The arms after Reid et al. 2019, the bar
 * after Wegg et al. 2015, the clouds after Zucker et al. 2020.
 */
/* prettier-ignore */
export const PARTS = [
  ['centre', 'Centre of the Milky Way', ['Galactic Centre', 'Galactic Center'], [0, 0, 0], 150, 74, 'The crowded middle of the galaxy, 26,700 light years from us. In the same space there are a million times more stars than around the Sun, and all circle a black hole of four million suns.'],
  ['bar', 'Central Bar', ['Galactic Bar', 'Bulge', 'Milky Way bar', 'Bar of the Milky Way'], on(27, 2300), 4000, 60, 'A long bar of old stars through the middle of the galaxy. Its near end points almost at us, so from the Earth it looks like a round bulge.', () => Array.from({ length: 73 }, (_, i) => {
    const t = (i / 72) * 2 * Math.PI, u = 4300 * Math.cos(t), v = 900 * Math.sin(t);
    return [-0.891 * u + 0.454 * v, 0.454 * u + 0.891 * v, 0];
  }), 17000],
  ['perseus', 'Perseus Arm', [], on(24, 9130), 5000, 62, 'One of the two great arms, the next one outwards from us. The Heart and Soul Nebulae and the Crab Nebula lie in or near it.', () => arm(ARMS.perseus, -75, 130), 30000],
  ['scutum', 'Scutum–Centaurus Arm', ['Scutum-Centaurus Arm', 'Centaurus Arm'], on(-52, 7180), 5000, 62, 'The other great arm. It starts at the near end of the bar and winds around the far side of the galaxy.', () => arm(ARMS.scutum, -130, 66), 28000],
  ['sagittarius', 'Sagittarius–Carina Arm', ['Sagittarius-Carina Arm', 'Sagittarius Arm', 'Carina Arm'], on(-22, 7630), 4000, 58, 'The next arm inwards from us, with the Eagle, Lagoon and Carina Nebulae.', () => arm(ARMS.sagittarius, -85, 100), 26000],
  ['norma', 'Norma Arm', [], on(-110, 6590), 4000, 52, 'An inner arm that comes from the bar. Its outer part is called the Outer Arm.', () => arm(ARMS.norma, -175, 45), 24000],
  ['outer', 'Outer Arm', ['Cygnus Arm'], on(30, 11990), 4000, 52, 'The last clear arm beyond the Perseus Arm, thin and torn.', () => arm(ARMS.outer, -55, 110), 32000],
  ['local', 'Orion Arm', ['Local Arm', 'Orion Spur', 'Local Spur'], on(26, 7780), 2500, 60, 'Our own arm, a shorter one between two larger ones. The Sun lies near its inner edge.', () => arm(ARMS.local, -28, 58), 17000],
  ['near3', 'Three-Kiloparsec Arm', ['3 kpc Arm', 'Near 3 kpc Arm'], on(40, 3590), 2000, 40, 'A ring-like arm of gas around the bar that moves outwards.', () => arm(ARMS.near3, -50, 105), 13000],
  ['halo', 'Halo of the Milky Way', ['Galactic Halo', 'Stellar Halo'], [0, 0, 0], 30000, 48, 'A huge, almost empty ball of very old stars and star clusters around the disc, held together by dark matter that nobody has seen directly.'],
  ['fermi', 'Fermi Bubbles', ['Fermi Bubble', 'eROSITA Bubbles'], [0, 0, 0], 8000, 62, 'Two bubbles of hot gas above and below the middle of the galaxy, each 25,000 light years high. The Fermi telescope found them in 2010 by their gamma rays. The black hole may have blown them up some million years ago.', bubbles, 34000],
  ['bubble', 'Local Bubble', ['Local Hot Bubble'], [SUN[0] - 20, SUN[1] + 5, SUN[2] + 20], 150, 50, 'A hollow in the gas between the stars, about a thousand light years wide, swept empty by stars that exploded in the last 14 million years. The Sun is crossing it by chance.'],
  ['wave', 'Radcliffe Wave', [], wave()[40], 1300, 56, 'A chain of clouds nine thousand light years long that swings up and down like a wave. Most of the places near us where stars are born belong to it, the Orion Nebula too.', wave, 3600],
  ['rift', 'Great Rift', ['Dark Rift', 'Cygnus Rift', 'Aquila Rift'], seen(38, 1, 450), 450, 56, 'The dark lane that splits the band of the Milky Way in our sky, from the Swan to the Archer. It is a row of clouds of dust, most of them less than three thousand light years away.', () => through([[354, 5.5, 145], [10, 6, 180], [20, 5, 260], [28, 3.5, 420], [38, 1, 450], [50, 1, 500], [62, 1, 600], [74, 1, 750], [82, 1, 900]].map(v => seen(...v))), 1700],
  ['taurus', 'Taurus Molecular Cloud', ['Taurus Cloud'], seen(171.5, -15.5, 141), 17, 56, 'The closest large place where stars are born, 460 light years away: cold threads of gas and dust with hundreds of young stars in them, T Tauri and HL Tauri among them.'],
  ['orion', 'Orion Molecular Cloud', ['Orion Molecular Cloud Complex', 'Orion Complex', 'Orion Cloud'], seen(209.5, -17, 410), 65, 60, 'A cloud hundreds of light years wide that covers most of the figure of Orion. The Orion Nebula, the Horsehead and the Flame are only the parts of it that light up.'],
  ['canismajor', 'Canis Major Dwarf', ['Canis Major Dwarf Galaxy', 'Canis Major Overdensity'], seen(240, -8, 7700), 1700, 52, 'A crowd of old stars 25,000 light years away. It may be the closest small galaxy, half swallowed by ours, or only a bend in the edge of our own disc. That is disputed.'],
  ['sagstream', 'Sagittarius Stream', ['Sagittarius Dwarf Stream'], seen(5.6, -14.2, 26300), 40000, 58, 'The Milky Way is taking the Sagittarius Dwarf Galaxy apart. Its lost stars stretch in a loop once around our whole galaxy.', sagittarius, 170000],
  ['magstream', 'Magellanic Stream', [], seen(330, -78, 72000), 60000, 58, 'A ribbon of gas that the two Magellanic Clouds leave behind them, half way round our sky. How far away its end is nobody knows well.', () => through([[284, -37, 52], [298, -46, 58], [297, -58, 62], [304, -68, 67], [330, -78, 72], [45, -82, 80], [76, -70, 88], [86, -58, 97], [90, -46, 107], [97, -30, 118]].map(([l, b, d]) => seen(l, b, d * 1000))), 210000],
];

/**
 * What the panel says about a part: id -> rows. The arms, how close they come and how wide they are, after Reid and others 2019; the
 * Perseus Arm also after Xu and others 2006; the bar after Wegg and others 2015 and Portail and others 2017; the halo after Deason and
 * others 2019; the bubbles after Su and others 2010; the Local Bubble after Zucker and others 2022; the wave after Alves and others 2020;
 * the clouds after Zucker and others 2020, their weight after Goldsmith and others 2008 and Wilson and others 2005; Canis Major after Martin
 * and others 2004; the Magellanic Stream after Nidever and others 2010. The lengths of arms and streams are those of the lines here.
 */
const FROM = 'Distance from the Sun';
/* prettier-ignore */
export const FACTS = {
  centre: [[FROM, '26,700 light years'], ['Width', 'about 1,000 light years']],
  bar: [[FROM, '27,000 light years to its middle, about 15,000 to its near end'], ['Length', 'about 30,000 light years'], ['Width', 'about 6,000 light years'], ['One turn takes', 'about 160 million years']],
  perseus: [[FROM, 'about 6,000 light years where it is closest'], ['Length', 'about 100,000 light years as it is drawn here'], ['Width', 'about 2,300 light years']],
  scutum: [[FROM, 'about 9,000 light years where it is closest'], ['Length', 'about 75,000 light years as it is drawn here'], ['Width', 'about 1,500 light years']],
  sagittarius: [[FROM, 'about 4,000 light years where it is closest'], ['Length', 'about 77,000 light years as it is drawn here'], ['Width', 'about 1,800 light years']],
  norma: [[FROM, 'about 12,000 light years where it is closest'], ['Length', 'about 72,000 light years as it is drawn here'], ['Width', 'about 900 light years']],
  outer: [[FROM, 'about 15,000 light years where it is closest'], ['Length', 'about 110,000 light years as it is drawn here'], ['Width', 'about 4,200 light years']],
  local: [[FROM, 'none: we are in it, about 1,000 light years from the middle of the arm'], ['Length', 'at least 25,000 light years'], ['Width', 'about 2,000 light years']],
  near3: [[FROM, 'about 15,000 light years where it is closest'], ['Length', 'about 30,000 light years as it is drawn here'], ['Width', 'about 1,200 light years']],
  halo: [[FROM, 'none: we are inside it'], ['Width', 'about 200,000 light years for most of its stars, a few are much farther out'], ['All its stars weigh', 'about 1.4 billion suns, one in fifty of the galaxy']],
  fermi: [[FROM, 'about 27,000 light years to where they meet'], ['Height', '25,000 light years each'], ['Width', 'about 18,000 light years']],
  bubble: [[FROM, 'none: we are inside it'], ['Width', 'about 1,000 light years'], ['Age', 'about 14 million years']],
  wave: [[FROM, 'about 1,000 light years where it is closest'], ['Length', 'about 9,000 light years'], ['Width', 'about 1,300 light years'], ['It swings', 'about 500 light years up and down']],
  rift: [[FROM, 'about 500 to 3,000 light years'], ['Length', 'about 3,500 light years, a quarter of the way around our sky']],
  taurus: [[FROM, '460 light years'], ['Width', 'about 110 light years'], ['Weight', 'about 24,000 suns']],
  orion: [[FROM, 'about 1,350 light years'], ['Width', 'about 420 light years'], ['Weight', 'about 200,000 suns']],
  canismajor: [[FROM, 'about 25,000 light years'], ['Width', 'about 11,000 light years'], ['Stars', 'about a billion, if it is a galaxy']],
  sagstream: [[FROM, 'between about 55,000 and 320,000 light years'], ['Length', 'about 840,000 light years as it is drawn here, once around our galaxy']],
  magstream: [[FROM, 'about 170,000 light years at its near end, perhaps 380,000 at its far end'], ['Length', 'about 600,000 light years, half way around our sky']],
};

/** The lines of a part on our axes, in parsecs from its own middle. */
export function linesOf([, , , mid, , , , lines]) {
  if (!lines) return null;
  const l = lines(),
    many = Array.isArray(l[0][0]) ? l : [l];
  return many.map(line => line.map(p => fromGal(p.map((v, k) => v - mid[k]))));
}
