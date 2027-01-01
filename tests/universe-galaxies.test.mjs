// Galaxies and the cosmic web: distances from redshift, the data files, names, companions, pointing, and that things are really drawn.
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { browser, checks, context, open, rough, serve } from './lib.mjs';
import { comoving, redshift, travel } from '../js/universe/look/cosmos.js';
import { fromRaDec } from '../js/universe/space.js';
import { axes, code, decode, lookOf, pack, unpack } from '../js/universe/look/galaxy.js';
import { CRASHES, crowd } from '../js/universe/look/crowd.js';
import { LIST } from '../js/universe/layers/nebulae-great.js';
import { FAMOUS } from '../js/universe/hud/famous.js';

const { check, done } = checks('universe-galaxies'),
  dir = new URL('../data/universe/', import.meta.url),
  data = f => gunzipSync(readFileSync(new URL(f, dir))),
  json = f => JSON.parse(data(f)),
  near = (a, b, share = 0.01) => Math.abs(a - b) <= Math.abs(b) * share;

/* ---- sums ---- */
check('the oldest light is 45 billion light years away today', near(comoving(1089.8) * 3.26156e-3, 45.3, 0.01));
check('its light took 13.8 billion years', near(travel(1089.8), 13.79, 0.01));
check('a redshift of 1 is 11 billion light years', near(comoving(1) * 3.26156e-3, 11.0, 0.02));
check(
  'distance and redshift go both ways',
  [0.01, 0.5, 3, 14].every(z => near(redshift(comoving(z)), z, 0.002)),
);
check(
  'brightness, colour and size survive their bytes',
  near(decode.mag(code.mag(-20.3)), -20.3, 0.01) &&
    near(decode.colour(code.colour(0.6)), 0.6, 0.02) &&
    near(decode.size(code.size(15)), 15, 0.03),
);
{
  // the axis of a disc leans away from the half that is nearer: of Andromeda that is the one in the north-west
  const z = axes(10.68, 41.27, 77, 38, 1)[2],
    south = fromRaDec(10.68, 41.26, 1).map((v, i) => v - fromRaDec(10.68, 41.27, 1)[i]);
  check('Andromeda leans the right way', z.reduce((s, v, i) => s + v * south[i], 0) > 0);
}
{
  const n = axes(10.68, 41.27, 77, 38)[2],
    m = unpack(...pack(n));
  check('the tilt of a galaxy survives two bytes', n.reduce((s, v, i) => s + v * m[i], 0) > 0.9998);
}
check(
  'a galaxy looks the same every time',
  JSON.stringify(lookOf('NGC1', 4, 1, 0.5)) === JSON.stringify(lookOf('NGC1', 4, 1, 0.5)),
);

/* ---- files ---- */
const named = JSON.parse(data('core/galaxies.json.gz')),
  F = Object.fromEntries(named.fields.map((f, i) => [f, i])),
  by = new Map(named.list.map(g => [g[F.id], g]));
check('over ten thousand galaxies have a name', named.list.length > 10000);
check('no name is used twice', by.size === named.list.length);
{
  const all = Array.from({ length: 110 }, (_, i) => i + 1).filter(i => by.has('M' + i));
  check('all forty galaxies of Messier are there', all.length >= 38, all.length);
}
check('Andromeda is 2.5 million light years away', near(by.get('M31')[F.d], 0.776, 0.03));
{
  const d = named.list
      .filter(g => Math.hypot(g[F.ra] - 187.7, g[F.dec] - 12.4) < 6 && g[F.d] > 12 && g[F.d] < 21)
      .map(g => g[F.d] + g[F.deep]),
    mid = d.reduce((s, v) => s + v, 0) / d.length,
    deep = Math.sqrt(d.reduce((s, v) => s + (v - mid) ** 2, 0) / d.length);
  check('the Virgo Cluster is neither a flat sheet nor a needle', d.length > 150 && deep > 0.4 && deep < 2.5, deep);
}
check('M87 is in the Virgo Cluster', near(by.get('M87')[F.d], 16.5, 0.05));
check(
  'the companions of the Milky Way are there',
  ['LMC', 'SMC'].every(i => by.get(i)?.[F.d] < 0.07) && named.list.filter(g => g[F.d] < 0.4).length > 40,
);
{
  // Yuan 2020 for the first one, the others from their redshifts: a small galaxy with nearly the same name stood in for them
  const is = { NGC4151: 15.8, NGC1042: 20, IC2745: 148.8, NGC7318A: 87.1 },
    off = Object.keys(is).filter(i => !near(by.get(i)[F.d], is[i], 0.05));
  check('no galaxy has the distance of a small one that is close by', !off.length, off.map(i => i + ' ' + by.get(i)[F.d]).join());
  // redshift and distance must tell the same, but for a few that fall through a cluster
  const odd = named.list.filter(g => {
    const z = g[F.z],
      far = z > 0.004 && comoving(z) / 1;
    return far && g[F.d] > 1 && (g[F.d] > far * 2.2 || g[F.d] < far / 2.2);
  });
  check('distances fit the redshifts', odd.length < 12, odd.map(g => g[F.id]).join());
}
{
  const g = JSON.parse(data('core/galaxies-great.json.gz')),
    G = Object.fromEntries(g.fields.map((f, i) => [f, i])),
    great = new Map(g.list.map(x => [x[G.id], x])),
    /** Megaparsecs between a galaxy and the middle of a cluster. */
    apart = (id, c) => {
      const [a, b] = [by.get(id), great.get(c)],
        x = fromRaDec(a[F.ra], a[F.dec], a[F.d] + a[F.deep]),
        y = fromRaDec(b[G.ra], b[G.dec], b[G.d]);
      return Math.hypot(...x.map((v, i) => v - y[i]));
    },
    out = [
      ['NGC1275', 'PerseusCluster'],
      ['NGC4889', 'ComaCluster'],
      ['NGC4874', 'ComaCluster'],
      ['NGC6166', 'A2199'],
      ['NGC1399', 'FornaxCluster'],
      ['IC1101', 'A2029'],
    ].filter(([a, b]) => apart(a, b) > 0.4);
  check('the giant in the middle of a cluster is in its middle', !out.length, out.map(x => x[0] + ' ' + apart(...x)).join());
  const pair = [
    ['Arp273', 'UGC1813'],
    ['NGC2936', 'NGC2937'],
    ['IC2497', 'HannysVoorwerp'],
  ].filter(([a, b]) => by.get(a)[F.d] !== by.get(b)[F.d]);
  check('galaxies that pull at each other stand side by side', !pair.length, pair.join());
  // "1.4 billion light years long" in the text and the row in the facts must be the same length
  const said = t => {
      const m = t.match(/([\d.,]+|a|four|ten|three) (million|billion) light years long/);
      return m && ({ a: 1, three: 3, four: 4, ten: 10 }[m[1]] || +m[1].replace(',', '')) * (m[2] === 'billion' ? 1000 : 1);
    },
    walls = g.list.filter(x => x[G.long]),
    wrong = walls.filter(x => said(x[G.text]) && !near(said(x[G.text]), x[G.long], 0.1));
  check(
    'the length of a great wall is the one in its text',
    walls.length >= 13 && !wrong.length,
    wrong.map(x => x[G.id] + ' ' + x[G.long] + ' ' + said(x[G.text])).join(),
  );
  check(
    'and nothing long is without its length',
    g.list.every(x => x[G.kind] !== 'structure' || x[G.long] || !(said(x[G.text]) > 300)),
    g.list
      .filter(x => x[G.kind] === 'structure' && !x[G.long] && said(x[G.text]) > 300)
      .map(x => x[G.id])
      .join(),
  );
  const crashed = Object.keys(CRASHES),
    thin = crashed.filter(id => {
      const c = Object.fromEntries(g.fields.map((f, i) => [f, great.get(id)[i]])),
        all = crowd({ ...c, at: fromRaDec(c.ra, c.dec, c.d) });
      return CRASHES[id].parts.length < 2 || all.length < 40 || all.some(([at]) => !(Math.hypot(...at) < 6));
    });
  check('clusters that crash have a crowd in each of their parts', crashed.length >= 5 && !thin.length, thin.join());
}
{
  // a small galaxy is not called like the constellation that it stands in
  const plain = [
      'Sagittarius',
      'Draco',
      'Carina',
      'Sculptor',
      'Fornax',
      'Phoenix',
      'Ursa Minor',
      'Sextans',
      'Cetus',
      'Tucana',
      'Antlia',
    ],
    names = new Set(named.list.flatMap(g => [g[F.name], ...String(g[F.also] || '').split(',')]));
  check('no galaxy is called just like a constellation', !named.list.some(g => plain.includes(g[F.name])));
  const no = plain.filter(n => !names.has(n + ' Dwarf Galaxy') || !names.has(n + ' Dwarf'));
  check('small galaxies are found as "Draco Dwarf" and so on', !no.length, no.join());
}
{
  let n = 0,
    bad = 0,
    large = 0;
  const files = ['core/galaxies-near.bin.gz', ...JSON.parse(readFileSync(new URL('galaxies/index.json', dir))).map(x => x[0])];
  for (const f of files) {
    const b = data(f),
      k = b.readUInt32LE(4);
    large = Math.max(large, readFileSync(new URL(f, dir)).length);
    let size = 8 + k * 20;
    if (b.toString('latin1', 0, 4) !== 'GAL1') bad++;
    for (let i = 0; i < k; i++) {
      const m = b.readUInt32LE(8 + i * 20 + 16);
      n += m;
      size += m * 12;
    }
    if (size !== b.length) bad++;
  }
  check('more than three million galaxies from surveys', n > 3e6, n);
  check('every file of them is whole', bad === 0, bad);
  check('no file is larger than 4 MB', large < 4e6, large);
}
for (const f of ['near', 'far'])
  check(`the box "${f}" of the web is whole`, data(`galaxies/web-${f}.bin.gz`).length === 256 ** 3);
check(
  'no file is above 25 MB',
  readdirSync(new URL('galaxies', dir), { withFileTypes: true }).every(
    f => f.isDirectory() || readFileSync(new URL('galaxies/' + f.name, dir)).length < 25e6,
  ),
);
{
  const by = JSON.parse(readFileSync(new URL('galaxies/look/index.json', dir))),
    files = readdirSync(new URL('galaxies/look', dir)).filter(f => f.endsWith('.webp'));
  check(
    'every photograph of a disc is there and says who took it',
    files.length === Object.keys(by).length && files.every(f => by[f.slice(0, -5)]),
    files.length,
  );
}

{
  // galaxies without order are torn and have their bar beside the middle, all others have arms or none, but never that
  const look = (id, t) => lookOf(id, t, 0, 0.4);
  check(
    'irregular galaxies get a look of their own',
    look('NGC1569', 10).wild === 1 && look('NGC1569', 10).bar[1] > 0 && !look('M51', 4).wild,
  );
}
{
  // the pictures of Hubble and Webb belong to things that exist here
  const ids = new Set([
      ...LIST.map(g => g.id),
      ...json('core/milkyway-nebulae.json.gz').list.map(n => n[0]),
      ...json('core/galaxies.json.gz').list.map(g => g[0]),
      ...json('core/galaxies-great.json.gz').list.map(g => g[0]),
      ...Object.keys(json('core/stars-names.json.gz').facts),
      ...Object.values(json('core/stars-clusters.json.gz'))
        .flat()
        .map(c => 'cluster:' + c[0]),
    ]),
    lost = Object.keys(FAMOUS).filter(id => !ids.has(id));
  check('every famous picture has its thing in the universe', !lost.length, lost);
  check(
    'the famous deep fields have theirs',
    ['HDF', 'HUDF', 'COSMOSField'].every(id => FAMOUS[id]?.length) && FAMOUS.HDF[0] === 'opo9601c',
    FAMOUS.HDF,
  );
  // the one in front of Stephan's Quintet: the text goes with the distances of the two
  const { fields, list, known } = json('core/galaxies.json.gz'),
    far = id => list.find(g => g[0] === id)[fields.indexOf('d')],
    times = Math.round(far('HCG92') / far('NGC7320'));
  check(
    "how much closer the fifth one of Stephan's Quintet is goes with its distance",
    times === 6 && / about six times closer/.test(known.HCG92.text),
    [times, known.HCG92.text],
  );
  // and "so many times as wide as our disc" goes with the width in the facts. The Milky Way is 100,000 light years wide there, r is in kpc
  const word = { 'one and a half times': 1.5, twice: 2, 'five times': 5, 'six times': 6 },
    wide = Object.entries(known).flatMap(([id, k]) => {
      const m = /([a-z ]+?) as wide as (?:our|the Milky Way)/.exec(k.text || '');
      const n = m && word[Object.keys(word).find(w => m[1].endsWith(w))],
        r = m && list.find(g => g[0] === id)?.[fields.indexOf('r')];
      return m ? [[id, m[1], n, (2 * r * 3.26156) / 100]] : [];
    }),
    off = wide.filter(([, , n, real]) => !(Math.abs(n / real - 1) < 0.15));
  check('how much wider than the Milky Way a galaxy is goes with its width', wide.length >= 4 && !off.length, [wide.length, off]);
}

/* ---- in a browser ---- */
const site = await serve(),
  br = await browser({ maps: true }),
  ctx = await context(br, { viewport: { width: 640, height: 420 }, reducedMotion: 'reduce' }),
  // the smallest level: this is about whether it is there, not about how fine
  { p, errs } =
    (await ctx.addInitScript(() => localStorage.setItem('hb.universe.level', '"low"')),
    await open(ctx, site.base, '#/astro/universe')),
  uni = (f, x) =>
    p.evaluate(
      ([c, x]) => new Function('U', 'x', `return (${c})(U, x)`)(document.querySelector('canvas.space').universe, x),
      [String(f), x],
    ),
  until = async (f, x, ms = 90000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await uni(f, x).catch(() => null);
      if (v) return v;
      await uni(U => U.draw()).catch(() => {});
      await p.waitForTimeout(60);
    }
    return null;
  };
await p.waitForFunction(() => document.querySelector('canvas.space')?.universe);
await p.evaluate(async () => {
  const U = document.querySelector('canvas.space').universe;
  await U.ready;
  U.play(false);
});
const names = [
  'M31',
  'M33',
  'LMC',
  'SMC',
  'M87',
  'M51',
  'M104',
  'NGC5128',
  'VirgoCluster',
  'ComaCluster',
  'Laniakea',
  'BootesVoid',
  'cmb',
  'MoM-z14',
  'EinsteinCross',
];
{
  // clusters come a moment after the page itself
  await until((U, l) => l.every(i => U.items.find(i)), names);
  const gone = await uni((U, l) => l.filter(i => !U.items.find(i)).join(), names);
  check('all the well-known ones can be flown to', !gone, gone);
}
for (const [words, id] of [
  ['Andromeda Galaxy', 'M31'],
  ['Large Magellanic Cloud', 'LMC'],
  ['NGC 4889', 'NGC4889'],
  ['Cosmic Microwave Background', 'cmb'],
  ['Virgo Cluster', 'VirgoCluster'],
  ['Eye of Sauron', 'NGC4151'],
  ['Arp 220', 'IC4553'],
  ['Arp 273', 'Arp273'],
  ['Penguin Galaxy', 'NGC2936'],
  ["Hanny's Voorwerp", 'HannysVoorwerp'],
  ["Markarian's Chain", 'MarkarianChain'],
  ['Draco Dwarf', 'Draco'],
  ['Quipu', 'Quipu'],
])
  check(`"${words}" is found`, (await uni(async (U, w) => (await U.items.search(w, 5))[0]?.id, words)) === id);
{
  const l = await uni(U =>
    Promise.all(
      ['lens', 'early'].map(async k => {
        const all = await U.items.list(k, 0, 100);
        return [U.items.count(k), all.length, all.every(i => i.kind === k)];
      }),
    ),
  );
  check(
    'lenses and the first galaxies have lists of their own',
    l.every(([n, m, k]) => n >= 8 && n === m && k),
    JSON.stringify(l),
  );
  const f = await uni(U => Object.fromEntries(U.items.find('SloanGreatWall').facts()));
  check('a wall says how long it is, and no other width', /1\.3\d? billion/.test(f.Length) && !f.Width, JSON.stringify(f));
  // nobody knows the width or the light of a galaxy to six digits: "260,925 light years" sounds as if somebody did
  const m87 = await uni(U => Object.fromEntries(U.items.find('M87').facts()));
  check(
    'the width and the light of M87 are round figures',
    /^about \d\d0,000 light years$/.test(m87.Width) && /^about \d\d billion Suns$/.test(m87.Light),
    JSON.stringify(m87),
  );
  const all = await uni(async U => {
      const out = [];
      for (const k of ['galaxy', 'galaxy-cluster', 'structure', 'void', 'field', 'lens', 'early', 'quasar'])
        for (const x of await U.items.list(k, 0, 300))
          for (const [a, b] of typeof x.facts === 'function' ? await x.facts(U.days()) : x.facts || [])
            if (/^(Width|Length|Light|Weight|Mass|Distance)/.test(a)) out.push([x.id, a, String(b)]);
      return out;
    }),
    fine = all.filter(x => !rough(x[2]));
  check('and so are those of all others, with their distances', all.length > 1000 && !fine.length, [
    all.length,
    fine.slice(0, 5),
  ]);
}
{
  // galaxies that are known for how they lie in our sky are met from the side of the Earth
  const off = await uni(U =>
    ['NGC3115', 'NGC4762', 'NGC5866', 'NGC1569', 'HCG92', 'M33', 'LMC', 'NGC4026', 'NGC5907'].filter(id => {
      const x = U.items.find(id),
        v = [x.at(0)].map(p => U.rel(p).map((k, i) => k - U.rel(U.where('sun'))[i]))[0],
        f = typeof x.from === 'function' ? x.from(0) : x.from;
      return !(-v.reduce((s, k, i) => s + k * f[i], 0) / Math.hypot(...v) / Math.hypot(...f) > 0.999);
    }),
  );
  check('flat galaxies and those with a name are shown from the side of the Earth', !off.length, off);
  const near = await uni(U =>
    ['LMC', 'SMC', 'M33'].map(id => [id, U.items.find(id).made]).filter(x => !/surveys of the whole sky/.test(x[1])),
  );
  check('the nearest large galaxies have their own shape, and say where it comes from', !near.length, near);
  const five = await uni(U => Object.fromEntries(U.items.find('HCG92').facts())['The fifth one']);
  check("Stephan's Quintet says where the fifth one is", / about six times closer/.test(five), five);
}
{
  // space has grown while the light was on its way: it cannot have travelled for more years than the thing is light years away today
  const late = await uni(async U => {
    const many = { thousand: 1e3, million: 1e6, billion: 1e9 },
      num = s => {
        const m = String(s).match(/([\d.,]+) ?(thousand|million|billion)?/);
        return m ? +m[1].replaceAll(',', '') * (many[m[2]] || 1) : NaN;
      },
      out = [];
    let n = 0;
    for (const k of ['galaxy-cluster', 'structure', 'void', 'lens', 'early', 'quasar'])
      for (const x of await U.items.list(k, 0, 300)) {
        const f = Object.fromEntries(typeof x.facts === 'function' ? await x.facts(U.days()) : x.facts || []),
          far = Object.entries(f).find(([a]) => /^Distance/.test(a))?.[1],
          way = f['Light on its way for'];
        if (!far || !way) continue;
        n++;
        if (!(num(way) <= num(far) * 1.01)) out.push([x.id, far, way]);
      }
    return { n, out };
  });
  check(
    'light is never longer on its way than the distance allows',
    late.n > 30 && !late.out.length,
    JSON.stringify(late).slice(0, 600),
  );
}
/** Light in the middle of the picture against that near its corners, 0 to 255. */
const light = () =>
  uni(U => {
    U.draw();
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 42;
    const g = c.getContext('2d');
    g.drawImage(U.canvas, 0, 0, 64, 42);
    const d = g.getImageData(0, 0, 64, 42).data;
    let mid = 0,
      all = 0;
    for (let y = 0; y < 42; y++)
      for (let x = 0; x < 64; x++) {
        const v = d[(y * 64 + x) * 4 + 1];
        all += v / (64 * 42);
        if (Math.abs(x - 32) < 6 && Math.abs(y - 21) < 5) mid += v / 99;
      }
    return { mid, all };
  });
await uni(U => (U.jump('M31'), U.post.settle(), 1));
check('Andromeda is drawn', await until(U => U.galaxies?.whole > 0));
/** Waits until the middle of the picture is bright. */
const shines = async name => {
  let l = await light();
  for (const end = Date.now() + 90000; (l.mid <= 45 || l.mid <= l.all * 1.5) && Date.now() < end; l = await light())
    await p.waitForTimeout(100);
  check(name, l.mid > 45 && l.mid > l.all * 1.5, JSON.stringify(l));
};
await shines('and is bright in its middle');
await uni(U => (U.jump('MoM-z14'), U.post.settle(), 1));
await shines('the most distant galaxy is not just black');
{
  // the most distant star stands in the middle of its galaxy: no edge of a glowing sheet may cross the sky there
  await uni(async U => {
    const s = (await U.items.search('Earendel', 9)).find(x => x.kind === 'star');
    U.jump(s.id);
    U.post.settle();
  });
  await until(U => U.galaxies?.whole > 0, null, 20000);
  const step = await uni(U => {
    U.draw();
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 168;
    const g = c.getContext('2d');
    g.drawImage(U.canvas, 0, 0, 256, 168);
    const d = g.getImageData(0, 0, 256, 168).data,
      // the middle value of a square of 8 by 8: stars are points and do not count, an edge does
      of = (x, y) => {
        const v = [];
        for (let i = 0; i < 64; i++) v.push(d[((y * 8 + (i >> 3)) * 256 + x * 8 + (i & 7)) * 4 + 2]);
        return v.sort((a, b) => a - b)[32];
      };
    let most = 0;
    for (let y = 0; y < 21; y++)
      for (let x = 1; x < 32; x++)
        if (Math.hypot(x - 16, y - 10.5) > 9.5) most = Math.max(most, Math.abs(of(x, y) - of(x - 1, y)));
    return most;
  });
  check('no hard edge crosses the sky around the most distant star', step < 40, step);
}
await uni(U => (U.jump('EinsteinCross'), U.post.settle(), 1));
check('a lens shows its bent pictures from our side', await until(U => U.galaxies?.bent));
await uni(
  U => (U.jump('EinsteinCross', { from: U.items.find('EinsteinCross').from.map((v, i, a) => a[(i + 1) % 3] * (i ? 1 : -1)) }), 1),
);
check('and not from the side', await until(U => U.galaxies?.bent === false));
for (const id of ['BulletCluster', 'ElGordo', 'PerseusCluster']) {
  await uni((U, i) => (U.jump(i), U.post.settle(), 1), id);
  check(`${id} is full of galaxies`, await until((U, i) => U.galaxies?.crowds?.has(i), id));
}
check('no cluster but one that crashes glows pink', await until(U => U.galaxies?.gas === false));
await uni(U => (U.jump('Laniakea'), U.post.settle(), 1));
check('the web comes when one is far enough outside', await until(U => U.galaxies?.web));
check('close by, a galaxy of the surveys can be pointed at', await until(U => U.galaxies?.boxes > 0));
// a wall or a void has no edge: while it is chosen all that does not belong to it steps back
for (const name of ['Laniakea', 'Boötes Void']) {
  const id = await uni(async (U, n) => {
    const it = (await U.items.search(n, 1))[0];
    U.choose(it);
    U.jump(it.id);
    return it.id;
  }, name);
  check(`${name} stands out while it is chosen`, await until((U, i) => U.galaxies?.only === i, id));
  check(`and ${name} has a ring and keeps its name`, await uni((U, i) => U.items.find(i).area === 'ball', id));
}
await uni(U => U.choose(null));
check('and then everything is as bright as before', await until(U => !U.galaxies?.only));
await uni(U => (U.jump('cmb'), U.post.settle(), 1));
check('the ball of the oldest light is drawn', await until(U => U.galaxies?.light));
{
  // on a phone one stands further back. The Milky Way, or the large galaxy next to a small one, must not turn off its light
  await p.setViewportSize({ width: 390, height: 844 });
  // the picture takes its new size a moment later, and how far away one stops goes with it
  check('the picture stands upright', await until(U => U.w < U.h));
  for (const id of ['LMC', 'SMC', 'M32']) {
    await uni((U, i) => (U.choose(U.items.find(i)), U.jump(i), U.post.settle(), 1), id);
    const lit =
      (await until((U, i) => U.galaxies?.lit(i) > 0.3 && U.galaxies.lit(i), id)) || (await uni((U, i) => U.galaxies.lit(i), id));
    check(`${id} shines when one goes to see it on a phone`, lit > 0.3, lit);
  }
  await uni(U => (U.choose(U.items.find('LMC')), U.jump('earth'), U.post.settle(), 1));
  check('from the Earth the Large Magellanic Cloud stays faint', await until(U => !(U.galaxies?.lit('LMC') > 0.1)));
}
check('nothing went wrong on the page', !errs.length, errs.join('; '));
await br.close();
site.close();
done();
