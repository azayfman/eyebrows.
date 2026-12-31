// Galaxies and the cosmic web: distances from redshift, the data files, names, companions, pointing, and that things are really drawn.
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { browser, checks, context, open, serve } from './lib.mjs';
import { comoving, redshift, travel } from '../js/universe/look/cosmos.js';
import { fromRaDec } from '../js/universe/space.js';
import { axes, code, decode, lookOf, pack, unpack } from '../js/universe/look/galaxy.js';

const { check, done } = checks('universe-galaxies'),
  dir = new URL('../data/universe/', import.meta.url),
  data = f => gunzipSync(readFileSync(new URL(f, dir))),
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
])
  check(`"${words}" is found`, (await uni(async (U, w) => (await U.items.search(w, 5))[0]?.id, words)) === id);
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
await uni(U => (U.jump('EinsteinCross'), U.post.settle(), 1));
check('a lens shows its bent pictures from our side', await until(U => U.galaxies?.bent));
await uni(
  U => (U.jump('EinsteinCross', { from: U.items.find('EinsteinCross').from.map((v, i, a) => a[(i + 1) % 3] * (i ? 1 : -1)) }), 1),
);
check('and not from the side', await until(U => U.galaxies?.bent === false));
await uni(U => (U.jump('Laniakea'), U.post.settle(), 1));
check('the web comes when one is far enough outside', await until(U => U.galaxies?.web));
check('close by, a galaxy of the surveys can be pointed at', await until(U => U.galaxies?.boxes > 0));
await uni(U => (U.jump('cmb'), U.post.settle(), 1));
check('the ball of the oldest light is drawn', await until(U => U.galaxies?.light));
check('nothing went wrong on the page', !errs.length, errs.join('; '));
await br.close();
site.close();
done();
