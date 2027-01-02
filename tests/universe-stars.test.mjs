// The stars of the universe tab: the files with the catalogues, and in a real browser that they can be found, chosen and flown to,
// that the constellations stand where they belong, and that a cluster breaks up into stars.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fromRaDec } from '../js/universe/space.js';
import {
  absOfSize,
  fits,
  foundOf,
  guessed,
  isGiant,
  isVast,
  judge as judged,
  kelvinOfType,
  kindOf,
  mass,
  ordinary,
  power,
  radius,
  undimmed,
  words as wordsFor,
} from '../js/universe/look/starkind.js';
import { LIST } from '../js/universe/layers/nebulae-great.js';
import { renewed } from '../js/universe/layers/stars.js';
import { BURST, PASSING } from '../scripts/universe/milkyway-known.mjs';
import { against } from '../scripts/universe/milkyway-stars.mjs';
import { dustOf, heatOf, small as isSmall } from '../scripts/universe/stars-heat.mjs';
import { SLOW, browser, checks, context, open, rough, serve, together } from './lib.mjs';
const { check, done } = checks('universe-stars');

/* ---- the files ---- */
const data = new URL('../data/universe/', import.meta.url),
  read = f => (f.endsWith('.gz') ? gunzipSync(readFileSync(new URL(f, data))) : readFileSync(new URL(f, data))),
  json = f => JSON.parse(read(f)),
  index = json('core/stars-index.json'),
  names = renewed(json('core/stars-names.json.gz'), index.late),
  figures = json('core/stars-figures.json.gz'),
  clusters = json('core/stars-clusters.json.gz'),
  heats = json('core/stars-heat.json.gz'),
  hipFile = read('core/stars-hip.bin.gz'),
  N = hipFile.readUInt32LE(0),
  // the bytes lie in planes: all first bytes of the numbers, then all second ones
  num = (at, n, w, i, f) => {
    const b = Buffer.alloc(w);
    for (let k = 0; k < w; k++) b[k] = hipFile[at + k * n + i];
    return f(b);
  },
  row = new Map();
for (let i = 0, h = 0; i < N; i++) row.set((h += num(4 + N * 16, N, 2, i, b => b.readUInt16LE())), i);
const late = new Map(index.late?.far), // stars that stand elsewhere than in the large file
  where = h => {
    const at = [0, 1, 2].map(j => num(4, N * 3, 4, j * N + row.get(h), b => b.readFloatLE()));
    return late.has(h) ? at.map(x => (x * late.get(h)) / Math.hypot(...at)) : at;
  },
  // what is known better than in the large file, and of which stars nobody can tell how hot they are
  sums = (l, h = 0) => l.map(s => (h += s)),
  better = new Map(sums(heats.hip).map((h, i) => [h, heats.t[i] * 10])),
  unsure = new Set(sums(heats.unsure)),
  heatIn = h => better.get(h) || num(4 + N * 14, N, 2, row.get(h), b => b.readUInt16LE()),
  angle = (a, b) =>
    (Math.acos(Math.min(1, a.reduce((s, v, i) => s + v * b[i], 0) / Math.hypot(...a) / Math.hypot(...b))) * 180) / Math.PI;

check('over 110,000 stars that people know', N > 110000 && hipFile.length === 4 + N * 18, N);
const sirius = where(32349);
check('Sirius is 8.6 light years away', Math.abs(Math.hypot(...sirius) * 3.26156 - 8.6) < 0.05, sirius);
check('Sirius stands in its place', angle(sirius, fromRaDec(101.287, -16.716)) < 0.01, sirius);
check(
  'no star without a number for its place',
  [...row.keys()].every((h, i) => i % 97 || where(h).every(Number.isFinite)),
);
check('over 2 million stars in all', index.n > 2e6 && index.n === index.files.reduce((s, f) => s + f[1], 0), index.n);
check(
  'every file and every cube is there',
  index.files.every((_, i) => ['stars', 'ids'].every(d => existsSync(new URL(`stars/${d}/${i}.bin.gz`, data)))) &&
    index.cubes.reduce((s, c) => s + c[3], 0) === index.n,
);
check(
  '88 constellations with lines and borders',
  Object.values(figures).filter(c => c.lines.length && c.borders.length && c.text).length === 88,
);
check(
  'their lines go from star to star',
  Object.values(figures).every(c => c.lines.flat().every(h => row.has(h))),
  Object.values(figures).flatMap(c => c.lines.flat().filter(h => !row.has(h))),
);
{
  const own = {};
  for (const [id, c] of Object.entries(figures)) own[id] = names.names.find(n => n[0] === c.bright)?.[1];
  const right = {
    Peg: 'Enif',
    Pup: 'Naos',
    Pyx: 'Alpha Pyxidis',
    Ser: 'Unukalhai',
    Ori: 'Rigel',
    Gem: 'Pollux',
    Aur: 'Capella',
    And: 'Alpheratz',
  };
  check(
    'the brightest star of a constellation is one of its own',
    Object.entries(right).every(([id, n]) => own[id] === n) && Object.values(figures).every(c => !c.foreign.includes(c.bright)),
    own,
  );
}
{
  // by hand: a list in the net calls the Great Bear by the name of its tail, two others both "Compass" and one "Poop Deck"
  const usual = {
      UMa: 'Great Bear',
      UMi: 'Little Bear',
      Pup: 'Stern',
      Nor: 'Carpenter’s Square',
      Lib: 'Scales',
      Hya: 'Water Snake',
      Cae: 'Engraver’s Chisel',
      Cir: 'Drawing Compasses',
      Pyx: 'Mariner’s Compass',
      Ori: 'Hunter',
    },
    odd = Object.entries(usual).filter(([id, n]) => figures[id].english !== n),
    words = Object.values(figures).map(c => c.english);
  check(
    'constellations have their usual English names',
    !odd.length,
    odd.map(([id]) => [id, figures[id].english]),
  );
  check('each has one, and no two the same', words.every(Boolean) && new Set(words).size === 88, words);
}
check('together they cover the sky', Math.abs(Object.values(figures).reduce((s, c) => s + c.area, 0) - 41253) < 10);
{
  // the light of giants, times the Sun: published values, and what size and temperature in the file make of it
  const wrong = [];
  for (const [name, light] of Object.entries({
    'Pistol Star': 1.6e6,
    'Stephenson 2-18': 4.4e5,
    'NML Cygni': 2.7e5,
    'Cygnus OB2-12': 1.9e6,
    'UY Scuti': 1.2e5,
    'VY Canis Majoris': 2.7e5,
    'WOH G64': 2.8e5,
    'Eta Carinae': 5e6,
    R136a1: 7e6,
    'WR 102': 3.8e5,
    'HD 226868': 4e5, // the star of Cygnus X-1
    Antares: 7.6e4,
    Betelgeuse: 9e4,
    Rigel: 1.2e5,
    Canopus: 1.45e4,
  })) {
    const id = names.names.find(n => n[1] === name)?.[0],
      [r, , , t] = names.facts[id ? 'star:' + id : names.more.find(m => m[1] === name)[0]],
      l = power(absOfSize(r, t), t);
    if (Math.abs(Math.log(l / light)) > 0.25) wrong.push([name, Math.round(l), light]);
  }
  check('giant stars give as much light as they should', !wrong.length, wrong);
  check(
    'a star like Eta Carinae is a luminous blue variable, not a Wolf-Rayet star',
    wordsFor('wind', 9210, 'LBV') === 'Luminous blue variable' && wordsFor('wind', 46000, 'WN5h') === 'Wolf-Rayet star',
  );
  // a text that says how much light a star gives must say what its facts say
  const said = [],
    other = [];
  for (const [id, [text]] of Object.entries(names.notes)) {
    const m = text.match(
        /(several |more than )?([\d,.]+)( million)? times (?:the light of the Sun|as much light as the Sun|as bright as the Sun)/,
      ),
      [r, , , t] = names.facts[id] || [];
    if (!m || !r || !t) continue;
    const l = power(absOfSize(r, t), t),
      by = l / (+m[2].replaceAll(',', '') * (m[3] ? 1e6 : 1)),
      [least, most] = { several: [2, 10], more: [1, 2] }[m[1]?.split(' ')[0]] || [0.78, 1.28];
    said.push(id);
    if (by < least || by > most) other.push([id, text, Math.round(l)]);
  }
  check('the texts of the stars give them the same light as their facts', said.length > 3 && !other.length, [said.length, other]);
  // stars stand in the thing that they belong to
  const at = n => {
      const m = names.more.find(m => m[1] === n || m[0] === n);
      return typeof n === 'number' ? where(n) : m.slice(3, 6);
    },
    off = [];
  for (const [star, id] of [
    ['Eta Carinae', 'homunculus'],
    [26221, 'M42'],
    [31978, 'NGC2264'],
    [18614, 'NGC1499'],
    [24575, 'IC405'],
    [99546, 'NGC6888'],
    [17702, 'M45n'],
    [17608, 'M45n'],
  ]) {
    const g = LIST.find(g => g.id === id),
      p = fromRaDec(g.ra, g.dec, g.d);
    if (Math.hypot(...at(star).map((v, i) => v - p[i])) > g.r) off.push([star, id]);
  }
  const pistol = at('Pistol Star'),
    five = clusters.young.find(c => c[0] === 'Quintuplet Cluster');
  if (Math.hypot(...pistol.map((v, i) => v - five[2 + i])) > 4) off.push('Pistol Star');
  check('stars stand inside their nebulae and clusters', !off.length, off);
}
{
  // the star that lights a cloud, or that has thrown it off, stands in it: some were hundreds or thousands of light years away
  const neb = json('core/milkyway-nebulae.json.gz').list,
    off = [];
  for (const [star, id] of [
    [94289, 'Sh2-80'], // WR 124 and M1-67
    [110154, 'Sh2-132'], // GP Cephei and the Lion Nebula
    [50368, 'NGC3199'], // V500 Carinae
    [34116, 'Sh2-292'],
    [29216, 'Sh2-252'], // HD 42088 in the Monkey Head Nebula
    [35378, 'NGC2359'], // the star of Thor's Helmet
    [26241, 'NGC1980'], // Hatysa
    [13296, 'IC1848'], // HD 17505 and HD 17520 in the Soul Nebula
    [13308, 'IC1848'],
    [12495, 'IC1805'],
    [30089, 'red-rectangle'],
    [36369, 'NGC2392'], // the star of the Eskimo Nebula
    [88333, 'M20'], // HD 164492
    [31149, 'NGC2237'], // HD 46223 in the Rosette Nebula
    [93449, 'NGC6726'], // R Coronae Australis
    [106886, 'IC1396'], // HD 206267
    [88469, 'M8'], // 9 Sagittarii
    [80112, 'Sh2-9'], // Alniyat
    [81377, 'Sh2-27'], // Zeta Ophiuchi
    [78265, 'Sh2-1'], // Fang
    [78401, 'Sh2-7'], // Dschubba
    [4121, 'NGC281'],
    [52526, 'NGC3372'], // QZ Carinae
    [56726, 'IC2944'],
    [82936, 'IC4628'],
    [89681, 'Sh2-54'],
    [90299, 'Sh2-50'],
    [113301, 'Sh2-155'],
    [112470, 'Sh2-142'],
    [25103, 'Sh2-236'],
    [26889, 'Sh2-232'],
    [33868, 'Sh2-293'],
    [34536, 'Sh2-296'],
    [35415, 'Sh2-310'], // Tau Canis Majoris
    [172, 'Sh2-171'],
    [62905, 'Sh2-313'], // LW Hydrae, the star of Abell 35
    [63087, 'PNG339.9+88.4'], // IN Comae Berenices
    [99527, 'PNG060.3-07.3'], // FG Sagittae
    [92400, 'PNG051.4+09.6'],
    [3678, 'NGC246'],
    [1041, 'NGC40'],
    [96295, 'PNG064.7+05.0'],
    [38430, 'Sh2-311'], // V402 Puppis in NGC 2467
    [26237, 'Sh2-279'], // 42 Orionis in the Running Man Nebula
    [88943, 'IC4685'],
    [103763, 'NGC7023'], // the star of the Iris Nebula
    [100289, 'HII078.869+02.768'], // V1685 Cygni
    [81100, 'NGC6164'], // the star of the Dragon's Egg
    [112470, 'Sh2-142'], // DH Cephei and the Wizard
    [26816, 'NGC2023'],
    [88705, 'IC4678'],
    [26902, 'Sh2-232'],
    [26327, 'NGC1999'], // V380 Orionis
    [3401, 'vdB4'], // V594 Cassiopeiae
    // these are not in the catalogue of Hipparcos and go by their names
    ['Herschel 36', 'M8'],
    ['HD 38563 N', 'M78'],
    ['V361 Cephei', 'NGC7129'],
    ['HD 228789', 'vdB130'],
    ['CD-38 11636 B', 'Sh2-3'],
    ['HD 253247', 'Sh2-254'],
    ['BD+60 2522', 'NGC7635'], // whose wind has blown the Bubble Nebula
    // and these were left beside their clouds, because nobody asked wide clouds and stars of other types
    [34042, 'Sh2-296'], // Z Canis Majoris in the Seagull Nebula
    [26176, 'Sh2-264'], // Phi1 Orionis in the Lambda Orionis Ring
    [26212, 'Sh2-264'],
    [80461, 'rho-oph'], // Rho Ophiuchi D
    [31955, 'NGC2264'], // HD 47777 in the Cone Nebula
    [26314, 'M42'],
    [89956, 'M17'],
    [25733, 'Sh2-230'], // LY Aurigae
    [118126, 'Sh2-171'],
    [22925, 'vdB31'], // SU Aurigae
  ]) {
    const n = neb.find(n => n[0] === id),
      g = LIST.find(g => g.id === id),
      [p, r] = g ? [fromRaDec(g.ra, g.dec, g.d), g.r] : [fromRaDec(n[4], n[5], n[6]), n[8]],
      // (Hipparcos counts its stars, so a number is one of those)
      own = names.more.find(m => m[1] === star || m[2].includes(star)),
      from = star > 0 ? where(star) : own ? own.slice(3, 6) : [NaN, NaN, NaN],
      apart = Math.hypot(...from.map((v, i) => v - p[i]));
    if (!(apart < r * 1.1)) off.push([star, id, 'parsecs apart', apart, 'radius', r]);
  }
  check('the stars that light a nebula or have thrown it off stand in it', !off.length, off);
  // And the rule behind it, for all of them: a hot star makes the gas around it glow. One that stands in a cloud for the eye has to stand in it
  // in space as well, or its own measure says clearly that it only stands in front or behind (the builder writes these down), or somebody has
  // looked at it and written it down (PASSING in milkyway-known.mjs). What an explosion has left is not asked
  {
    const measured = JSON.parse(readFileSync(new URL('../scripts/universe/milkyway-measured.json', import.meta.url))),
      clouds = [
        ...LIST.filter(g => !BURST.includes(g.id)).map(g => [g.id, fromRaDec(g.ra, g.dec, g.d), g.r]),
        ...neb.filter(n => n[3] < 2 && !LIST.some(g => g.id === n[0])).map(n => [n[0], fromRaDec(n[4], n[5], n[6]), n[8]]),
      ].map(([id, p, r]) => ({ id, p, r, d: Math.hypot(...p), wide: (Math.atan(r / Math.hypot(...p)) * 180) / Math.PI })),
      lone = [];
    let inside = 0;
    for (const hip of row.keys()) {
      if (heatIn(hip) < 20000) continue;
      const at = where(hip),
        d = Math.hypot(...at);
      for (const c of clouds) {
        if (Math.abs(at[2] / d - c.p[2] / c.d) > c.r / c.d || angle(at, c.p) > c.wide) continue;
        inside++;
        if (Math.abs(d - c.d) > c.r * 1.05 && ![PASSING, measured].some(l => l[c.id]?.includes(hip)))
          lone.push([hip, d, c.id, c.d, 'radius', c.r]);
      }
    }
    check('no hot star stands in a nebula for the eye only, unless that is known', inside > 150 && !lone.length, [inside, lone]);
    // those that came from the large files of Gaia are taken out there, or they would be there twice
    const ids = new Map(),
      gone = new Set(
        index.out.map(([no, i]) => {
          const [, file, from] = index.cubes[no];
          if (!ids.has(file)) ids.set(file, read(`stars/ids/${file}.bin.gz`));
          const b = ids.get(file),
            id = Buffer.from(Array.from({ length: 8 }, (_, j) => b[(j * b.length) / 8 + from + i]));
          return 'gaia:' + id.readBigUInt64LE();
        }),
      ),
      lost = names.placed.filter(id => !gone.has(id) || !names.more.some(m => m[0] === id && m[1]));
    check(
      'a faint star that was moved into its nebula has a name and is there once',
      names.placed.length > 40 && !lost.length,
      lost,
    );
  }
  // A star is only moved when its own measure allows it: [parallax, its error, ruwe] of Gaia, and the parsecs of the nebula
  const ask = [
    ['Z Canis Majoris, which blinds Gaia', [2.035, 0.632, 36.8], 1180, true],
    ['Phi1 Orionis', [2.674, 0.286, 1.62], 400, true],
    ['LY Aurigae, a close pair', [0.07, 0.162, 2.28], 1970, true],
    ['HIP 13255', [0.602, 0.019, 1.3], 1954, false],
    ['HD 46485 before the Rosette Nebula', [0.771, 0.024, 0.9], 1550, false],
    ['V862 Scorpii behind the Butterfly Cluster', [1.841, 0.045, 1], 459, false],
  ].filter(([, m, pc, may]) => Math.abs(against(m, pc)) <= 2.5 !== may);
  check('the rule tells which stars may be moved into a nebula', !ask.length && against([], 400) === 0, ask);
  // these had been moved against a good measure, and one of them stood beside its nebula even then
  const own = id => {
      const m = names.more.find(m => m[1] === id);
      return m ? [m[0], Math.hypot(m[3], m[4], m[5])] : ['star:' + id, Math.hypot(...where(id))];
    },
    bent = [
      ['BD+60 2523', 2400],
      ['LS I +56 15', 2430],
      ['ALS 6157', 2350],
      [13255, 1620],
      [31303, 1270],
      [30046, 2000],
      [86468, 540],
    ]
      .map(([id, pc]) => [id, pc, ...own(id)])
      .filter(([, pc, id, d]) => Math.abs(d / pc - 1) > 0.05 || index.as[id]);
  check('a star that Gaia has measured well elsewhere stays there', !bent.length, bent);
  // and whoever was moved stands in a nebula for the eye as well. R Coronae Australis lights a small cloud right beside one
  const spots = [
      ...LIST.map(g => [fromRaDec(g.ra, g.dec, g.d), g.r]),
      ...neb.map(n => [fromRaDec(n[4], n[5], n[6]), Math.max(n[8], n[6] * 0.0004)]),
    ].map(([p, r]) => [p, r, Math.hypot(...p)]),
    places = Object.entries(index.as)
      .filter(([, as]) => as === 'nebula')
      .map(([id]) => {
        const at = id.startsWith('star:') ? where(+id.slice(5)) : names.more.find(m => m[0] === id).slice(3, 6);
        return [id, at, Math.hypot(...at)];
      }),
    stray = places.filter(
      ([id, at, d]) =>
        id !== 'star:93449' &&
        !spots.some(
          ([p, r, e]) => Math.abs(d / e - 1) < 0.01 && Math.hypot(...p.map((x, k) => x / e - at[k] / d)) < (r / e) * 1.05,
        ),
    );
  check('every star that was moved into a nebula stands in it', places.length > 150 && !stray.length, [places.length, stray]);
  // these make their clouds glow, and the catalogue had some of them down as white or blue stars that are far too cool for it
  const faint = [38430, 88943, 56890, 34297, 26237, 4121, 36369].filter(h => heatIn(h) < (h === 26237 ? 20000 : 30000));
  check('the stars that make a cloud glow are hot enough for it', !faint.length, faint);
  const wr = where(94289),
    shell = neb.find(n => n[0] === 'Sh2-80'),
    beside = Math.hypot(...fromRaDec(shell[4], shell[5], shell[6]).map((v, i) => v - wr[i]));
  check('WR 124 stands in the middle of its nebula', beside < shell[8] * 0.1, [beside, shell[8]]);
  const member = [
    ['Alpha Persei Cluster', 15863], // Mirfak
    ['Southern Pleiades', 52419], // Theta Carinae
    ['Tau Canis Majoris Cluster', 35415],
    ['NGC 6231', 82676],
    ['NGC 1502', 19270],
  ].filter(([c, star]) => {
    const at = clusters.young.find(x => x[0] === c);
    return !(Math.hypot(...where(star).map((v, i) => v - at[2 + i])) < 4 * at[7]);
  });
  check('and the bright stars of a cluster in theirs', !member.length, member);
  // it stood 80 light years away, which made a white dwarf of a young star in a cloud of dust
  const [r, m] = names.facts['star:93449'] || [];
  check('R Coronae Australis is as large as it is', r > 2 && m > 2, [r, m]);
  const nameless = names.names.filter(n => !n[1]);
  check('every star in the list of names has one', !nameless.length, nameless);
}
{
  // the light that one sees in these clouds is that of the clusters in them
  const neb = json('core/milkyway-nebulae.json.gz').list,
    off = [];
  for (const [cluster, id] of [
    ['NGC 7538', 'Sh2-158'],
    ['NGC 2175', 'Sh2-252'],
    ['NGC 2467', 'Sh2-311'],
    ['Berkeley 59', 'Sh2-171'],
    ['Berkeley 90', 'Sh2-115'],
    ['Dolidze 25', 'Sh2-284'],
    ['Stock 8', 'Sh2-234'],
    ['Pismis 24', 'NGC6357'],
    ['IC 5146', 'IC5146'],
    ['W 43', 'HII030.758-00.047'],
  ]) {
    const c = clusters.young.find(c => c[0] === cluster),
      n = neb.find(n => n[0] === id),
      g = LIST.find(g => g.id === id),
      [p, r] = g ? [fromRaDec(g.ra, g.dec, g.d), g.r] : [fromRaDec(n[4], n[5], n[6]), n[8]];
    if (Math.hypot(...p.map((v, i) => v - c[2 + i])) > r || c[9] > 1e7) off.push([cluster, id, c]);
  }
  check('young clusters stand in the clouds that they light', !off.length, off);
  const two = [...clusters.old, ...clusters.young].filter(c => [c[0], ...c[1]].some(n => n.includes(',')));
  check('no cluster has two names in one', !two.length, two);
  // two clusters were there twice: the catalogue of open ones had them too, at another distance
  const by = new Map(),
    again = [];
  for (const c of [...clusters.old, ...clusters.young])
    for (const n of [c[0], ...c[1]]) {
      // h and Chi Persei are two and share this one
      if (by.has(n) && n !== 'Double Cluster') again.push([n, by.get(n), c[0]]);
      by.set(n, c[0]);
    }
  check('no cluster is there twice', !again.length, again);
  // "Caldwell 86" is a number that hardly anybody uses. It is there for the search only
  const all = [...clusters.old, ...clusters.young],
    rare = all.filter(c => /^Caldwell/.test(c[0])).map(c => c[0]);
  check(
    'a cluster is called by its usual name or number',
    !rare.length && ['NGC 6397', 'NGC 6752'].every(n => all.some(c => c[0] === n && c[1].some(a => /^Caldwell/.test(a)))),
    rare,
  );
  const words = { million: 1e6, thousand: 1e3 },
    other = [],
    said = [];
  for (const c of clusters.old) {
    const m = String(c[6]).match(/(more than |about )?([\d.,]+|a|ten)( million| thousand)?(?: stars| suns|, seen)\b/i),
      more = /^more/i.test(m?.[1]);
    if (!m || /small stars|sometimes collide/.test(c[6])) continue;
    const n = ({ a: 1, ten: 10 }[m[2].toLowerCase()] ?? +m[2].replaceAll(',', '')) * (words[m[3]?.trim()] || 1),
      by = c.at(-2) / 0.4 / n; // as layers/clusters.js counts them from the mass
    said.push(c[0]);
    if (by < (more ? 1 : 0.85) || by > (more ? 2.2 : 1.15)) other.push([c[0], c[6], by]);
  }
  check('the texts of the clusters give them as many stars as their facts', said.length >= 5 && !other.length, [said, other]);
}
{
  // "five known planets" and "Known planets: 7" cannot both stand in one panel
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'],
    other = [],
    said = [];
  for (const [id, [text]] of Object.entries(names.notes)) {
    const m = text.match(/\b(at least )?(one|two|three|four|five|six|seven|eight) (?:\w+ )?planets?\b/i);
    if (!m || /brown dwarfs|as if the planets|more than one planet/.test(text)) continue;
    const n = WORDS.indexOf(m[2].toLowerCase()),
      there = names.facts[id]?.[4] || 0;
    said.push(id);
    if (m[1] ? there < n : there !== n) other.push([id, text, there]);
  }
  check('the texts of the stars count as many planets as their facts', said.length >= 5 && !other.length, [said, other]);
}
check('clusters old and young', clusters.old.length > 150 && clusters.young.length > 2000, [
  clusters.old.length,
  clusters.young.length,
]);
check('the names are plain text', names.names.length > 9000 && !JSON.stringify(names).includes('<'), names.names.length);
{
  const sun = [radius(4.83, 5772), power(4.83, 5772), mass(4.83, 5772)];
  check(
    'the rules give the Sun its own size, light and mass',
    sun.every(v => Math.abs(v - 1) < 0.06),
    sun,
  );
  const kinds = [kindOf(-5.5, 3600), kindOf(12, 25000), kindOf(15.5, 2990), kindOf(-0.3, 4286), kindOf(1.4, 9940)];
  check(
    'and tell the kinds apart',
    ['super', 'white', 'dwarf', 'giant', 'dwarf'].every((k, i) => k === kinds[i] || (i === 4 && kinds[i] === 'hot')),
    kinds,
  );
  // nobody can tell from their colour how hot these are, so they counted as faint stars: a type that begins with D settles it
  const white = [23692, 12031, 64766].map(h => [h, names.names.find(n => n[0] === h), names.facts['star:' + h], late.get(h)]),
    brightness = { 23692: 8.26, 12031: 7.96, 64766: 8.83 };
  check(
    'G191-B2B, Feige 24 and HZ 43 are white dwarfs, in their published size and heat',
    white.every(([, n, f]) => f && /^D/.test(n?.[3]) && kindOf(absOfSize(f[0], f[3]), f[3], n[3]) === 'white' && f[0] < 0.03) &&
      white.every(([h]) => kindOf(brightness[h], 8400, 'DAwe') === 'white'),
    white,
  );
  check(
    'but no star is one that gives more light than they can, or whose type is in doubt',
    kindOf(1.7, 7500, 'DAn...') !== 'white' && kindOf(4.7, 37500, 'DA:') !== 'white' && kindOf(8.5, 3930, 'DA:') === 'dwarf',
  );
  // Herschel 36 in the Lagoon Nebula: dust swallows all but one part in a hundred of its light, and it stood there smaller than the Sun's
  // neighbour Sirius. The size and mass of such stars: Martins and others 2005, Pecaut & Mamajek 2013
  // dust makes a star redder as well: one that is blue and faint is small (HD 49798 is 1.05 Suns wide, and not ten behind dust)
  const core = { bv: -0.27, col: -0.428, v: 8.28, d: 520.5 };
  check(
    'only a star that is red for its heat is called dimmed by dust',
    isSmall(core, 39311) &&
      isSmall({ bv: -0.28, col: -0.41, v: 10.01, d: 1029 }, 41400) && // HIP 9221, type sdO
      ![
        [{ bv: 1.3, col: 1.9, v: 10.8, d: 1653 }, 41400], // as red as the hot stars of Cygnus
        [{ bv: -0.08, col: 0.69, v: 11.1, d: 500 }, 11100], // its two colours contradict each other
        [{ v: 11.1, d: 500 }, 11100], // nobody has measured a colour
        [{ bv: -0.3, col: -0.45, v: 3.2, d: 500 }, 41400], // as bright as it should be
        [{ bv: 0, col: 0, v: 9, d: 50 }, 9000], // not hot
      ].some(s => isSmall(...s)) &&
      Math.abs(radius(core.v + 5 - 5 * Math.log10(core.d), 39311) - 1.05) < 0.15,
    radius(core.v + 5 - 5 * Math.log10(core.d), 39311),
  );
  const veiled = undimmed(-0.3, 37222, 'dwarf');
  check(
    'a hot star behind dust gets the size and mass of its type',
    Math.abs(radius(veiled, 37222) - 9) < 1.5 && Math.abs(mass(veiled, 37222, 'dwarf') / 26 - 1) < 0.25,
    [veiled, radius(veiled, 37222), mass(veiled, 37222, 'dwarf')],
  );
  check(
    'and the others keep what their light says',
    [
      [-4.5, 37222, 'dwarf'],
      [4.8, 30000, 'faint'],
      [6, 5700, 'dwarf'],
      [11, 25000, 'white'],
    ].every(s => undimmed(...s) === null) &&
      isGiant('B0Ib') &&
      isGiant('O9III') &&
      !isGiant('B2IV') &&
      !isGiant('O7V'),
  );
  check('a heavy star behind dust is no white dwarf', kindOf(-1.1, 37222) === 'dwarf' && kindOf(-0.3, 31400) === 'dwarf');
  // "as small as the Earth" stood over sizes of up to five Suns
  const large = [],
    spectra = new Map(names.names.map(n => [n[0], n[3]]));
  let small = 0;
  for (const [hip, i] of row) {
    const id = 'star:' + hip,
      [r, , , t] = names.facts[id] || [],
      heat = t || heatIn(hip),
      abs = num(4 + N * 12, N, 2, i, b => b.readInt16LE()) / 100 + 5 - 5 * Math.log10(Math.hypot(...where(hip))),
      size = r || radius(abs, heat),
      sp = spectra.get(hip);
    if ((names.notes[id]?.[2]?.kind || kindOf(r ? absOfSize(r, heat) : abs, heat, sp)) !== 'white') continue;
    small++;
    if (size > 0.05) large.push([hip, size]);
  }
  check('what is called a white dwarf is as small as one', small > 10 && !large.length, [small, large]);
}
{
  // How hot a star is comes from its type and its colour, and each of them can be wrong: a white star of type A had a broken colour and stood
  // there with 21,700 degrees. These contradicted each other most. The last number is what people found who looked closely at the lines in
  // their light (the catalogue PASTEL, and Zorec & Royer 2012).
  // Hipparcos number, type, its colour, that of Gaia, brightness, parsecs, [fit, lines, hot, sort] of Gaia's spectra, published temperature
  const known = [
      [3701, 'A', -0.241, -0.376, 10.31, 172, [0, 0, 0, 'B'], 25119],
      [8131, 'F5', -0.2, 0.559, 7.81, 156, [], 6690],
      [13962, 'G0Ia', 1.916, 2.276, 6.86, 2260, [0, 5209, 0, 'M'], 5871],
      [17587, 'A3V...', 0.747, 1.12, 4.78, 341, [], 4750],
      [24355, 'AV + (F/G)', -0.23, 0.571, 7.5, 87.9, [6518, 6490, 0, 'F'], 6456],
      [32666, 'G5V', -0.319, 0.873, 9.22, 184, [5679, 5608, 0, 'G'], 5610],
      [37299, 'G5', 0, 0.78, 8.43, 60.5, [5806, 5913, 0, 'G'], 5836],
      [43866, 'A', -0.27, -0.445, 9.23, 314, [0, 0, 30346, 'B'], 30000],
      [48221, 'A0', 0.923, 1.128, 9.46, 261, [5136, 4916, 0, 'K'], 4847],
      [76563, 'F5', 1.7, 0.603, 7.07, 110, [6405, 0, 0, 'F'], 6594],
      [88876, 'A2/A3Iab', 0.755, 1.263, 6.42, 1540, [0, 0, 0, 'B'], 9000],
      [97765, 'A1Iab', 0.68, 1.067, 5.54, 1770, [7592, 0, 0, 'B'], 9300],
      [103822, 'A1V comp', 1.51, 1.647, 6.5, 640, [0, 4149, 0, 'K'], 3405],
      [106264, 'F0/F2V', -0.3, 0.444, 7.15, 88.8, [7023, 0, 0, 'F'], 6894],
      [117830, 'A0Ia comp', 0.626, 1.093, 6.92, 2720, [0, 0, 0, 'B'], 10700],
    ],
    judge = ([, sp, bv, col, v, d, [fit, lines, hot, sort] = []]) => heatOf({ sp, bv, col, v, d }, { fit, lines, hot, sort }),
    far = (a, b) => Math.exp(Math.abs(Math.log(a / b))),
    wrong = known.map(s => [s[0], judge(s), s[7]]).filter(([, got, t]) => !got.sure || far(got.t, t) > 1.2);
  check('between type and colour of a star the rule finds the better one', !wrong.length, wrong);
  const file = known.map(s => [s[0], heatIn(s[0]), s[7]]).filter(([h, t, right]) => unsure.has(h) || far(t, right) > 1.35);
  check('and the app has those temperatures', !file.length, file);
  // behind much dust, or a type that belongs to another star: nobody can tell. Nor does any colour tell how hot a Wolf-Rayet star is
  const open = [
    [25916, 'F0wG/K', 1.148, 1.469, 8.33, 1270, [0, 0, 0, 'K']],
    [33165, 'WN5 (SB1)', -0.056, 0.03, 6.65, 1506, [0, 0, 0, 'O']], // EZ Canis Majoris
    [34042, 'Bpe', 1.446, 1.66, 9.84, 1180, [0, 0, 0, 'G']], // Z Canis Majoris, newborn and in its own dust: it was called an old giant
  ];
  check('where neither can be trusted, it says so', open.every(s => !judge(s).sure && unsure.has(s[0])), open.map(judge)); // prettier-ignore
  check(
    'the white star HIP 11818 is no longer a blue one',
    heatIn(11818) > 7500 && heatIn(11818) < 11500 && !unsure.has(11818),
    heatIn(11818),
  );
  const lost = [...better.keys(), ...unsure].filter(h => !row.has(h));
  check(
    'only a few stars are left without a temperature',
    !lost.length && better.size > 5000 && unsure.size < 1000 && [...better.values()].every(t => t >= 1500 && t <= 60000),
    [better.size, unsure.size, lost],
  );
  // where a type is shown beside the temperature, the two belong together
  const named = names.names.filter(([h, , , sp]) => row.has(h) && !unsure.has(h) && kelvinOfType(sp)),
    odd = named.filter(([h, , , sp]) => !fits(sp, names.facts['star:' + h]?.[3] || heatIn(h)));
  check('hardly any named star has a type that its light contradicts', named.length > 9000 && odd.length < named.length * 0.03, [
    named.length,
    odd.length,
  ]);
  check(
    'a type fits its own temperature and no other one',
    fits('A0V', 9400) && fits('K5III', 4000) && fits('WN8', 45000) && fits('', 3000) && !fits('B9.5V', 4071) && !fits('A0', 4800),
  );
}

{
  // Every star of Hipparcos and every one with a name, as the app shows it: what it is called has to go with its size, its light and its type.
  // 18 red giants were called brown dwarfs, 30 ordinary stars of exactly 7,500 K and 49 red dwarfs white ones, and hundreds of red dwarfs giants
  const found = foundOf(heats),
    type = new Map(names.names.map(n => [n[0], n[3]])),
    all = [],
    add = (id, name, d, v, teff, sp, more) => {
      const [r, m, , t] = names.facts[id] || [],
        abs = v + 5 - 5 * Math.log10(d),
        s = judged({ ...more, abs, teff, sp, far: d, r, m, t, own: names.notes[id]?.[2]?.kind });
      all.push({ id, name, abs, was: sp || '', told: m, ...s, called: wordsFor(s.kind, s.teff) });
    };
  for (const [h, i] of row)
    add(
      'star:' + h,
      'HIP ' + h,
      Math.hypot(...where(h)),
      num(4 + N * 12, N, 2, i, b => b.readInt16LE()) / 100,
      heatIn(h),
      type.get(h),
      found.get(h),
    );
  for (const [id, name, , x, y, z, v, teff, sp] of names.more) {
    const d = Math.hypot(x, y, z),
      far = 5 * Math.log10(d) - 5,
      [, m, , t] = names.facts[id] || [],
      g = guessed({ id, abs: v - far, teff, sp, m, t });
    add(id, name, d, g ? g.abs + far : v, g ? g.teff : teff, sp, g && { unseen: true, unsure: g.by === 'nothing' });
  }
  const sure = all.filter(s => !s.unsure && !s.astray),
    none = (what, f) => {
      const odd = sure.filter(f).map(s => [s.id, s.name, s.was, s.abs, s.teff, s.size, s.called]);
      check(what, !odd.length, [odd.length, odd.slice(0, 20)]);
    },
    plain = s => s.how !== 'measured';
  check('all stars were asked', sure.length > 120000, sure.length);
  none('a white dwarf is as small as one', s => s.kind === 'white' && (s.size > 0.04 || s.size < 0.002));
  none('and nothing else is called one', s => /^White dwarf/.test(s.called) && s.kind !== 'white');
  none('a star of 7,500 K or more is no dwarf by name', s => s.teff >= 7500 && s.kind === 'dwarf' && !/ star$/.test(s.called));
  none('a type that begins with D stands beside white dwarfs only', s => /^D/.test(s.sp) && s.kind !== 'white');
  // (a few that are known to be so light are only a million years old: they still glow and are as wide as a star. That has to be seen: where the
  // size is only what is usual, it is that of all others)
  const light = s => s.told && s.told < 0.075,
    seen = s => light(s) && ['measured', 'light'].includes(s.how),
    brown = sure.filter(s => s.kind === 'brown');
  none('a brown dwarf is small and gives hardly any light', s => s.kind === 'brown' && !seen(s) && (s.size > 0.2 || s.abs < 12));
  check('and only a few are young enough to be wider', brown.length > 20 && brown.filter(seen).length < 10, [
    brown.length,
    brown.filter(seen).map(s => [s.name, s.how, s.size, s.abs]),
  ]);
  none('what is too light to burn hydrogen is a brown dwarf', s => light(s) && s.kind !== 'brown'); // prettier-ignore
  none('and a type that begins with L, T or Y is that of one', s => /^[LTY](\d|$)/.test(s.was) && !['brown', 'super'].includes(s.kind)); // prettier-ignore
  none('a young brown dwarf is no giant', s => light(s) && s.size > 3);
  none('a carbon star is an old giant: no brown dwarf, and none that will explode', s => /^(C\d|N\d)/.test(s.was) && s.teff < 3700 && !['giant', 'dwarf'].includes(s.kind)); // prettier-ignore
  none('a star whose type says that it is an ordinary one is no supergiant', s => /^[OB][\d.]*V(?!I)/.test(s.was) && s.kind === 'super' && s.how === 'dust' && s.size > 15); // prettier-ignore
  // 39 of them were called supergiants that will soon explode, and had no mass
  none('a hot star is no supergiant when its type says that it is none', s => s.teff >= 7500 && s.kind === 'super' && /III|IV|V/.test(s.sp) && !/(^|[^I])II?(?![IV])/.test(s.sp) && !names.notes[s.id]?.[2]?.kind); // prettier-ignore
  none('a red giant by its type is none either, unless it gives more light than any', s => /^[KM][^/]*III/.test(s.sp) && s.kind === 'super' && plain(s) && power(s.real, s.teff) < 60000); // prettier-ignore
  none(
    'but a red or orange supergiant by its type is one',
    s => isVast(s.sp) && s.kind !== 'super' && s.how !== 'swings' && power(s.real, s.teff) > 3000,
  );
  none('and without their dust none is wider than the widest that were measured', s => s.how === 'dust' && s.size > 1600);
  none('nor is any star of which only its light and its heat are known', s => plain(s) && s.size > 1600);
  // the distance in the catalogue is too large by far: it would be 2,049 Suns wide and give twice as much light as any cool star
  const astray = all.filter(s => s.astray);
  check('HIP 69802 has no size, because nobody knows how far away it is, and it is the only one', astray.length === 1 && astray[0].id === 'star:69802' && astray[0].how === 'unknown' && !astray[0].mass, astray); // prettier-ignore
  none('a giant is wider than two Suns', s => s.kind === 'giant' && plain(s) && s.size < 2);
  none('a red or orange dwarf is none of several Suns', s => s.kind === 'dwarf' && s.teff < 5200 && s.size > 4);
  none('no star that burns hydrogen is smaller than 0.08 Suns', s => s.kind === 'dwarf' && plain(s) && s.size < 0.08);
  none('a giant that pulses like Mira is hundreds of Suns wide', s => /^M[5-9][\d.]*(\/M\d)?p?e(-|$)/.test(s.was) && s.kind === 'giant' && plain(s) && s.size < 200); // prettier-ignore
  // a few percent of its heat make a red giant twice as wide, so it has to have the heat of its type
  const giants = all.filter(s => !s.unsure && /^M[0-6]III$/.test(s.was) && s.sp && plain(s) && s.kind === 'giant'),
    hotter = giants.filter(s => s.teff < 3900 && Math.abs(Math.log(s.teff / kelvinOfType(s.was))) > 0.05);
  check('red giants are as hot as their type', giants.length > 300 && hotter.length < giants.length * 0.1, [
    giants.length,
    hotter.length,
    hotter.slice(0, 9).map(s => [s.id, s.name, s.was, s.teff]),
  ]);
  // Against what has been published. Dust: Simón-Díaz and others 2006, Martins and others 2005, North and others 2007 (Sigma Scorpii)
  const by = new Map(all.map(s => [s.id, s])),
    off = [
      [48036, 'R Leonis', 'size', 300, 1.5],
      [80473, 'Rho Ophiuchi', 'size', 8, 1.6],
      [80112, 'Sigma Scorpii', 'size', 12.7, 1.3],
      [18614, 'Xi Persei', 'size', 14, 1.3],
      [109556, 'Lambda Cephei', 'size', 18, 1.3],
      [111841, '10 Lacertae', 'size', 8.3, 1.45],
      [26220, 'Theta¹ Orionis A', 'size', 6.3, 1.3],
      [26220, 'Theta¹ Orionis A', 'mass', 14, 1.35],
      // and these stand behind hardly any, and must not grow
      [65474, 'Spica', 'size', 7.5, 1.3],
      [30324, 'Mirzam', 'size', 9.7, 1.3],
      [27366, 'Saiph', 'size', 22, 1.3],
      [109268, 'Alnair', 'size', 3.4, 1.3],
      // from these only a part of the dust was taken, and they shrank. Gaia gives them these sizes
      [26816, 'HIP 26816', 'size', 4.13, 1.15],
      [90768, 'V448 Scuti', 'size', 5.14, 1.15],
      [78168, 'HIP 78168', 'size', 3.55, 1.15],
      // giants by their type and no supergiants, so they have a mass: Nieva & Przybilla 2014, North and others 2007
      [17448, 'Atik', 'mass', 14, 1.35],
      [80112, 'Alniyat', 'mass', 15, 1.35],
      // red supergiants: Levesque and others 2005, and AH Scorpii and KW Sagittarii after Arroyo-Torres and others 2013. Most were less than half as wide
      [87433, 'KW Sagittarii', 'size', 1200, 1.3],
      [30520, 'Psi¹ Aurigae', 'size', 1000, 1.2], // Taniguchi and others 2021: 178,000 Suns of light and 3,740 K
      [84071, 'AH Scorpii', 'size', 1411, 1.05],
      [11093, 'S Persei', 'size', 1230, 1.05],
      [29416, 'TV Geminorum', 'size', 770, 1.3],
      [29450, '6 Geminorum', 'size', 670, 1.3],
      [26718, 'NO Aurigae', 'size', 630, 1.4],
      [104719, 'V419 Cephei', 'size', 590, 1.3],
      [12302, 'YZ Persei', 'size', 540, 1.3],
      [25500, 'V362 Aurigae', 'size', 500, 1.3],
      [115141, 'V809 Cassiopeiae', 'size', 410, 1.3],
      [52991, 'IX Carinae', 'size', 920, 1.6],
      [13262, 'W Persei', 'size', 620, 1.6],
      [11284, 'V441 Persei', 'size', 650, 1.6],
    ]
      .map(([h, n, k, right, most]) => [n, k, by.get('star:' + h)?.[k], right, most])
      .filter(([, , got, right, most]) => !(Math.exp(Math.abs(Math.log(got / right))) < most));
  check('sizes and masses come near the published ones', !off.length, off);
  const red = { sp: 'B2V', bv: 0.23, col: 0.33, v: 4.57, d: 111 };
  check(
    'dust is taken off only where a colour and a type show it',
    dustOf(red, 20600) > 1 &&
      dustOf({ ...red, bv: -0.22, col: -0.33 }, 20600) === 0 &&
      dustOf({ ...red, bv: null, col: null }, 20600) === 0 &&
      dustOf({ ...red, sp: '' }, 20600) === 0 &&
      dustOf({ ...red, sp: 'A0V' }, 9700) === 0,
    dustOf(red, 20600),
  );
  const cool = { sp: 'M3Iab', bv: 2.5, col: 3.8, v: 7.9, d: 1746 };
  check(
    'and from red ones only when they are supergiants, as much as makes the brightest of them',
    dustOf(cool, 3570) > 2 &&
      ['M3III', 'M3II', 'M3Ib/II', 'M3V', 'K0Ibpvar'].every(sp => dustOf({ ...cool, sp }, kelvinOfType(sp)) === 0) &&
      dustOf({ ...cool, bv: 1.5, col: null }, 3570) === 0 && // nobody has measured its colour
      power(-6 - dustOf({ ...cool, v: -1, d: 100 }, 3570), 3570) < 210000,
    [dustOf(cool, 3570), dustOf({ ...cool, v: -1, d: 100 }, 3570)],
  );
  // A star that nobody has seen: it only bent the light of another one. 14 that are far too light for a star were red dwarfs of 0.36 Suns
  const host = more => guessed({ id: 'host:X', abs: ordinary(3400), teff: 3400, ...more });
  check(
    'what nobody has seen gets what is usual for its mass, and a brown dwarf no temperature',
    host({ m: 0.015 }).by === 'cold' &&
      host({ m: 0.024, sp: 'Y' }).by === 'cold' &&
      host({ m: 0.49, sp: 'WD' }).by === 'cold' &&
      host({ m: 1 }).by === 'mass' &&
      Math.abs(host({ m: 1 }).teff / 5772 - 1) < 0.05 &&
      host({}).by === 'nothing' &&
      host({ sp: 'M3V', m: 0.3 }).by === 'type' &&
      host({ t: 4000 }).by === 'heat' &&
      host({ abs: 9, t: 4000 }) === null &&
      guessed({ id: 'gaia:1', abs: ordinary(3400), teff: 3400, m: 0.3 }) === null,
    [host({ m: 0.015 }), host({ m: 1 })],
  );
  const named = n => by.get(names.more.find(m => m[1] === n)[0]);
  check(
    'CWISEP J193518.59-154620.3 and others are brown dwarfs, and a white dwarf with a planet is no Wolf-Rayet star',
    ['CWISEP J193518.59-154620.3', 'OGLE-2016-BLG-1266L', 'MOA-2015-BLG-337L', 'Oph 11', '2MASS J04414489+2301513'].every(
      n => wordsFor(n).kind === 'brown' && wordsFor(n).size < 0.3,
    ) && wordsFor('KMT-2020-BLG-0414L').kind === 'white',
    wordsFor('CWISEP J193518.59-154620.3'),
  );
}

/* ---- in the page ---- */
const FEW =
    readFileSync(new URL('../js/universe/layers.js', import.meta.url), 'utf8') +
    `\nLAYERS.splice(0, 99, ...LAYERS.filter(([id]) => ['stars', 'constellations', 'clusters', 'milkyway', 'nebulae'].includes(id)));\n`,
  site = await serve(p => (p === 'js/universe/layers.js' ? FEW : undefined)),
  br = await browser({ maps: true });
const uni = (p, code) =>
  p.evaluate(
    c => new (Object.getPrototypeOf(async () => {}).constructor)('U', c)(document.querySelector('canvas.space').universe),
    code,
  );

const look = async () => {
  const ctx = await context(br, { viewport: { width: 640, height: 480 } }),
    { p, errs } = await open(ctx, site.base, '#/astro/universe'),
    bad = [];
  p.on('console', m => m.type() === 'error' && /THREE|shader|universe/i.test(m.text()) && bad.push(m.text().slice(0, 300)));
  await p.waitForFunction(
    () =>
      ['stars', 'constellations', 'clusters', 'milkyway', 'nebulae'].every(l =>
        document.querySelector('canvas.space')?.universe?.layers.has(l),
      ),
    null,
    { timeout: 30000 * Math.min(SLOW, 3) },
  );
  await uni(p, `await U.ready; U.play(false);`);
  const found = await uni(
    p,
    `const out = {}; for (const q of ['Proxima Centauri', 'Alpha Centauri A', 'Sirius', 'Betelgeuse', 'Vega', 'Polaris', 'UY Scuti', 'VY Canis Majoris',
       'Eta Carinae', 'Barnard\\'s Star', 'HIP 27989', 'Pleiades', 'Omega Centauri', 'M13', 'Orion', 'Ursa Major']) {
       const x = (await U.items.search(q, 3))[0]; out[q] = x ? [x.id, x.kind, x.name] : null; } return out;`,
  );
  const right = {
    'Alpha Centauri A': 'star:71683',
    Sirius: 'star:32349',
    Betelgeuse: 'star:27989',
    Vega: 'star:91262',
    'HIP 27989': 'star:27989',
    Orion: 'con:Ori',
    M13: 'cluster:M13',
  };
  check('what people look for is found', Object.values(found).every(Boolean), found);
  check(
    'and is the right thing',
    Object.entries(right).every(([q, id]) => found[q]?.[0] === id),
    found,
  );
  const near = await uni(
    p,
    `U.jump('star:32349', { far: 6e6 }); for (let i = 0; i < 4; i++) U.draw();
     const x = U.chosen, facts = await x.facts(U.days()); return { sun: U.sun.id, r: x.r / 695700, room: U.layers.get('stars').room()?.item?.id, facts, bodies: U.layers.get('stars').near.children.filter(c => c.visible).length };`,
  );
  check('at Sirius it is the sun of the place', near.sun === 'star:32349' && near.room === 'star:32349', near);
  check('and has a body of the measured size', near.bodies > 0 && Math.abs(near.r - 1.71) < 0.02, near);
  check(
    'its facts say how far it is',
    near.facts.some(f => /8\.6\d* light years/.test(f[1])),
    near.facts,
  );
  const told = await uni(
    p,
    `const row = async (id, k) => (await U.items.find(id).facts(0)).find(f => f[0].startsWith(k));
     const pistol = (await U.items.search('Pistol Star', 3))[0], far = (await U.items.search('HIP 100', 1))[0];
     return [await row(pistol.id, 'Light'), await row(far.id, 'Light'), await row('con:Peg', 'Brightest star'), await row('con:Ser', 'Brightest star')];`,
  );
  const panel = await uni(
    p,
    `const of = async id => { const x = U.items.find(id); return { ...Object.fromEntries(await x.facts(0)), text: x.text }; };
     return [await of('star:87433'), await of('host:CWISEP J193518.59-154620.3'), await of('star:17448'), await of('host:Gaia22dkvL'), await of('star:69802')];`,
  );
  check(
    'the panel of KW Sagittarii tells of a supergiant and of the dust in front of it',
    /^Orange supergiant/.test(panel[0].Kind) && /^1,\d{3} × the Sun .*without the dust/.test(panel[0].Size),
    panel[0],
  );
  check(
    'of a brown dwarf without a known brightness it gives no heat and no light',
    /^Brown dwarf/.test(panel[1].Kind) &&
      panel[1].Temperature === 'not known' &&
      panel[1]['Brightness in our sky'] === 'not known' &&
      !Object.keys(panel[1]).some(k => /^Light/.test(k)) &&
      /No catalogue says how bright/.test(panel[1].text),
    panel[1],
  );
  check(
    'of HIP 69802 it says that nobody knows how far away it is, and gives no size and no light',
    panel[4].Kind === 'Star' &&
      panel[4]['Distance from the Sun'] === 'not known' &&
      panel[4].Size === 'not known' &&
      !Object.keys(panel[4]).some(k => /^(Light|Mass|Stars like)/.test(k)) &&
      /^Nobody knows how far away/.test(panel[4].text),
    panel[4],
  );
  // the same in the lists and under its name: 40,909 light years stood there beside "not known"
  const way = await uni(
    p,
    `const { away } = await import('./js/universe/hud/words.js'), x = U.items.find('star:69802'), at = x.at(0), near = { ...at, p: [at.p[0] + 5e9, at.p[1], at.p[2]] };
     return [away({ a: U.anchor('sun'), p: [0, 0, 0] }, x, 0), away(near, x, 0), away({ a: U.anchor('sun'), p: [0, 0, 0] }, U.items.find('star:32349'), 0)];`,
  );
  check(
    'nor do the lists give it a distance, unless one is there',
    way[0] === 'distance not known' && /^[\d.]+ billion km$/.test(way[1]) && /^8\.\d+ light years$/.test(way[2]),
    way,
  );
  check(
    'Atik has a mass and will not explode soon',
    /^1\d(\.\d)? × the Sun/.test(panel[2].Mass) && !/supernova/.test(panel[2].text),
    panel[2],
  );
  check(
    'what is only usual for the mass of a star is called that',
    /so heavy\)$/.test(panel[3].Size) && /so heavy\)$/.test(panel[3].Temperature),
    panel[3],
  );
  check('the Pistol Star gives more than a million times the light of the Sun', /^1,6\d\d,000 /.test(told[0]?.[1]), told);
  check('where only what reaches us is known, the facts say so', told[1]?.[0] === 'Light that gets through to us', told);
  check(
    'Pegasus has Enif as its brightest star, Serpens Unukalhai',
    told[2]?.[1] === 'Enif' && told[3]?.[1] === 'Unukalhai',
    told,
  );
  // colour on the screen, temperature, size and type of a star come from one decision, and where that is not possible no number is shown
  const same = await uni(
    p,
    `const L = U.layers.get('stars'), F = L.field, set = [...F.sets].find(s => s.id === 'hip'), off = [], rows = {};
     for (let i = 7; i < set.n; i += 401) { const x = set.item(i), t = F.read(set, i).teff; if (Math.abs(Math.log(t / x.teff)) > 0.04) off.push([x.id, t, x.teff]); }
     for (const id of ['star:11818', 'star:25916', 'star:33165', 'star:32602', 'star:9221']) rows[id] = [(await U.items.find(id)).text, ...(await U.items.find(id).facts(0))];
     for (const q of ['Herschel 36', 'G191-B2B', 'HZ 43', 'Feige 24', 'T Tauri', 'Z Canis Majoris', 'HIP 13255']) {
       const x = (await U.items.search(q, 1))[0]; rows[q] = [x.text, ...(await x.facts(0))]; }
     return { off, rows, made: ['star:34042', 'star:11818'].map(id => U.items.find(id).made) };`,
  );
  check('a star on the screen has the colour of the temperature in its facts', !same.off.length, same.off);
  const said = (id, k) => same.rows[id].find(f => f[0].startsWith(k))?.[1] || '',
    dark = ['star:25916', 'star:33165'].filter(id =>
      /\d/.test(said(id, 'Temperature') + said(id, 'Size') + said(id, 'Mass') + said(id, 'Light') + said(id, 'Stars like')),
    );
  check(
    'a star that nobody can judge has no number for its heat and size',
    !dark.length && said('star:25916', 'Size'),
    same.rows,
  );
  // names over the facts of stars that were something else: giants called brown dwarfs, a red dwarf and an ordinary star called white dwarfs
  const other = await uni(
      p,
      `const out = {};
       for (const q of ['R Leonis', 'R Leporis', 'W Orionis', 'X Cancri', 'TY Fornacis', 'Gliese 3517', 'Gliese 632.2 B', 'HIP 80473', 'Theta¹ Orionis A', 'HIP 81702', 'NGC 6188']) {
         const x = (await U.items.search(q, 3)).find(x => x.facts); if (!x) throw new Error('not found: ' + q); out[q] = { text: x.text, size: x.r / 695700, f: Object.fromEntries(x.facts.call ? await x.facts(0) : x.facts) }; }
       return out;`,
    ),
    kind = q => other[q].f.Kind,
    lightYears = q => +/[\d,]+/.exec(other[q].f['Distance from the Sun'] || other[q].f.Distance)?.[0].replaceAll(',', '');
  check(
    'R Leonis is a giant of some 300 Suns, and says where that is from',
    /^Red giant/.test(kind('R Leonis')) &&
      other['R Leonis'].size > 200 &&
      other['R Leonis'].size < 450 &&
      /swells and shrinks/.test(other['R Leonis'].f.Size) &&
      !Object.keys(other['R Leonis'].f).some(k => /^Light/.test(k)),
    other['R Leonis'],
  );
  check(
    'carbon stars are red giants',
    ['R Leporis', 'W Orionis', 'X Cancri'].every(
      q =>
        /^(Red|Dark red) giant/.test(kind(q)) &&
        other[q].size > 100 &&
        other[q].size < 700 &&
        !/Too light|supernova/.test(other[q].text),
    ),
    other,
  );
  const both = q => [kind(q), other[q].text, other[q].f.Size, other[q].size];
  check(
    'what is no white dwarf is not called one, and what is one is small',
    !/white dwarf/i.test(kind('TY Fornacis')) &&
      !/type D/.test(kind('TY Fornacis')) &&
      ['Gliese 3517', 'Gliese 632.2 B'].every(q => /^White dwarf/.test(kind(q)) === other[q].size < 0.05),
    ['TY Fornacis', 'Gliese 3517', 'Gliese 632.2 B'].map(both),
  );
  check(
    'Rho Ophiuchi and Theta¹ Orionis A have the size and mass that were measured, about',
    other['HIP 80473'].size > 5 &&
      other['HIP 80473'].size < 11 &&
      /dust/.test(other['HIP 80473'].f.Size) &&
      Math.abs(parseFloat(other['Theta¹ Orionis A'].f.Mass) - 14) < 4,
    [other['HIP 80473'], other['Theta¹ Orionis A']],
  );
  check(
    'HD 150136 stands beside the nebula that it lights, and no longer 183 light years from it',
    Math.abs(lightYears('HIP 81702') - lightYears('NGC 6188')) < 8,
    [lightYears('HIP 81702'), lightYears('NGC 6188')],
  );
  const big = k => parseFloat(said('Herschel 36', k));
  check(
    'Herschel 36 is as large and heavy as others of its type, and says why',
    big('Size') > 7 &&
      big('Size') < 11 &&
      big('Mass') > 18 &&
      big('Mass') < 35 &&
      /its type; dust hides/.test(said('Herschel 36', 'Size')),
    same.rows['Herschel 36'],
  );
  check(
    'and a small, blue one is not made large with dust that is not there',
    ['star:32602', 'star:9221'].every(
      id =>
        parseFloat(said(id, 'Size')) < 1.5 && !/dust hides/.test(said(id, 'Size')) && !/Dust on the way/.test(same.rows[id][0]),
    ),
    [same.rows['star:32602'], same.rows['star:9221']],
  );
  check(
    'known white dwarfs are called that',
    ['G191-B2B', 'HZ 43', 'Feige 24'].every(q => /^White dwarf/.test(said(q, 'Kind')) && parseFloat(said(q, 'Size')) < 0.03),
    same.rows,
  );
  check(
    'a star that was moved says so, and one that was not does not',
    /^3,8\d\d light years \(as far as the nebula/.test(said('Z Canis Majoris', 'Distance')) &&
      /^5,4\d\d light years$/.test(said('HIP 13255', 'Distance')),
    [said('Z Canis Majoris', 'Distance'), said('HIP 13255', 'Distance')],
  );
  check(
    'T Tauri and Z Canis Majoris are newborn stars and no old giants',
    ['T Tauri', 'Z Canis Majoris'].every(q => /^Newborn star/.test(said(q, 'Kind'))) &&
      !/\d/.test(said('Z Canis Majoris', 'Size')),
    same.rows,
  );
  check(
    'and it does not say that its surface comes from a size and a heat that nobody knows',
    !/temperature/.test(same.made[0]) && /temperature/.test(same.made[1]),
    same.made,
  );
  check('and its text says why', /not clear how hot/.test(same.rows['star:25916'][0]), same.rows['star:25916']);
  check(
    'HIP 11818 is a white star',
    /^White star/.test(said('star:11818', 'Kind')) && /light/.test(said('star:11818', 'Temp')),
    same.rows,
  );
  // a star that stands where its nebula stands has not been measured there
  const where = await uni(
    p,
    `const out = {}; for (const id of ['star:26220', 'star:17702', 'star:89341', 'star:23718', 'star:32349', 'star:80112'])
       out[id] = (await U.items.find(id).facts(0))[0][1]; return out;`,
  );
  check(
    'the facts say when a star stands as far away as its nebula, its cluster or its galaxy',
    /years \(as far as the nebula it belongs to\)$/.test(where['star:26220']) &&
      /years \(as far as the cluster it belongs to\)$/.test(where['star:17702']) &&
      /years \(a rough guess from its type and its light\)$/.test(where['star:89341']) &&
      /years \(as far as the small galaxy it belongs to\)$/.test(where['star:23718']) &&
      /years$/.test(where['star:32349']) &&
      /years$/.test(where['star:80112']),
    where,
  );
  // the temperature of every star follows the choice between Celsius and Fahrenheit, and the core of a dying star is no white dwarf yet
  const heat = await uni(
    p,
    `const { setUnits } = await import('./js/core/units.js'), { told, local } = await import('./js/astro/lengths.js'), out = {};
     for (const us of [false, true]) {
       setUnits(us);
       for (const id of ['sun', 'star:32349', 'star:27989', 'star:100', 'star:96295', 'star:1041', 'star:36369', 'star:3678']) {
         const x = await U.items.find(id), f = Object.fromEntries(told(await x.facts(0)));
         (out[id] ??= []).push([f.Temperature, f.Kind, f.Size, local(x.text)]);
       }
       const x = (await U.items.search('WR 102', 1))[0]; (out.hottest ??= []).push([local(x.text)]);
     }
     setUnits(false); return out;`,
  );
  const scale = Object.entries(heat).filter(
    ([, [c, f]]) =>
      /[\d)] K\b|kelvin|°F/.test(c.join()) || !/°C/.test(c.join()) || /°C| K\b/.test(f.join()) || !/°F/.test(f.join()),
  );
  check('the heat of a star is given in Celsius, or in Fahrenheit when that is chosen', !scale.length, scale);
  check(
    'the Sun is 5,500 °C or 9,900 °F hot',
    /^5,500 °C .*15\.7 million °C/.test(heat.sun[0][0]) && /^9,900 °F .*28\.3 million °F/.test(heat.sun[1][0]),
    heat.sun,
  );
  const cores = ['star:96295', 'star:1041', 'star:36369'].filter(
    id => !/^Core of a dying star/.test(heat[id][0][1]) || /estimated/.test(heat[id][0][2]) || !(parseFloat(heat[id][0][2]) < 2),
  );
  check('the stars that throw off a nebula are cores of dying stars, in their measured size', !cores.length, heat);
  check('and none of them is as small as the Earth', !/White dwarf/.test(heat['star:3678'][0][1]), heat['star:3678']);
  const sky = await uni(
    p,
    `U.choose(null); U.cam.at = { a: U.anchor('sun'), p: [0, 1e10, 0] }; const s = U.items.find('star:27989'), v = U.rel(s.at(0)), n = Math.hypot(...v), dir = v.map(x => x / n);
     U.cam.q.copy(U.facing(dir)); U.draw(); U.draw();
     const L = U.layers.get('stars'), names = []; L.labels(U.f, (x, w) => names.push([x.name, w]));
     return { pick: L.pick(dir, 0.01)?.item.id, sun: U.sun.id, names: names.sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]),
       lights: Array.from(L.lights(3).mag), orion: U.layers.get('constellations').pick(dir, 0.02)?.item?.id ?? null, view: U.items.find('con:Ori').view };`,
  );
  check('pointing at Betelgeuse finds it', sky.pick === 'star:27989', sky);
  check('the names of the bright stars come first', sky.names.includes('Sirius'), sky.names);
  check('back home the Sun shines', sky.sun === 'sun', sky.sun);
  const balls = await uni(
      p,
      `const out = []; for (const x of await U.items.list('cluster', 0, 400)) for (const [a, b] of x.facts()) if (/^(Distance|Half|Mass|Stars)/.test(a)) out.push([x.id, a, String(b)]); return out;`,
    ),
    fine = balls.filter(x => !rough(x[2]));
  check('no cluster is given finer than it is known', balls.length > 800 && !fine.length, [balls.length, fine.slice(0, 5)]);
  // a ball of stars: at first a glow, then its stars
  const ball = await uni(
    p,
    `U.jump('cluster:M13'); const s = () => [...U.layers.get('stars').field.sets].find(x => x.id === 'cluster:M13');
     const end = Date.now() + 12000; while (Date.now() < end && !(s()?.dim > 0.5)) { U.draw(); await new Promise(r => setTimeout(r, 20)); }
     const x = s(), one = x?.item(5); return { n: x?.n, dim: x?.dim, one: one && [one.name, one.kind, one.id === U.items.find(one.id)?.id], made: one?.made };`,
  );
  check('M13 breaks up into stars', ball.n > 2000 && ball.dim > 0.5, ball);
  check(
    'one of them can be chosen, and says that it is made up',
    ball.one?.[1] === 'star' && ball.one[2] && /generated/.test(ball.made),
    ball,
  );
  // what the eye sees: separate points of light before a black sky, and no haze over them
  const seen = await uni(
    p,
    `U.post.settle?.(); for (let i = 0; i < 4; i++) U.draw();
     const g = U.renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, px = new Uint8Array(w * h * 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, px);
     const at = (x, y) => { const i = (y * w + x) * 4; return px[i] + px[i + 1] + px[i + 2]; };
     let points = 0; for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const v = at(x, y);
       if (v > 200 && v >= at(x - 1, y) && v >= at(x + 1, y) && v >= at(x, y - 1) && v >= at(x, y + 1) && v > 1.4 * at(x - 2, y) && v > 1.4 * at(x + 2, y)) points++; }
     let dark = 0; for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) if (at(x, y) < 40) dark++; return { points, dark: dark / Math.ceil(w / 3) / Math.ceil(h / 3), w, h };`,
  );
  check('M13 is some hundred separate stars before a dark sky', seen.points > 200 && seen.dark > 0.3, seen);
  const far = await uni(
    p,
    `const C = U.layers.get('constellations'); U.jump('con:Ori'); const end = Date.now() + 6000, a = U.rel({ a: U.anchor('sun'), p: [0, 0, 0] });
     for (let i = 0; i < 30; i++) U.draw(); return { from: Math.hypot(...a), lines: C.mid.children[0].geometry.instanceCount };`,
  );
  // from other suns the lines would only be a web across the picture
  const lines = await uni(
    p,
    `const C = U.layers.get('constellations'), out = {};
     for (const [k, at] of [['home', [0, 0, 0]], ['Trappist', [12.07, -2.5, -1.1]]]) {
       U.choose(null); U.cam.at = { a: U.anchor('test:' + k, at), p: [0, 1e9, 0] };
       const seen = () => C.mid.visible && C.mid.children.filter(m => m.visible).length;
       // they fade by the clock, and a slow machine draws few pictures in that time
       for (let i = 0, end = Date.now() + 20000; i < 40 || (k !== 'home' && seen() && Date.now() < end); i++) { U.draw(); await new Promise(r => setTimeout(r, 15)); }
       out[k] = seen(); } return out;`,
  );
  check('their lines are there at home and gone at the next suns', lines.home > 0 && !lines.Trappist, lines);
  check('a constellation is looked at from home', far.from < 1e13, far);
  check('and its lines are drawn', far.lines > 20, far);
  check('no errors', !errs.length && !bad.length, [...errs, ...bad]);
  await ctx.close();
};
await together([look], e => check('a part broke off', false, String(e.stack || e).slice(0, 600)), 1);
await br.close();
site.close();
done();
