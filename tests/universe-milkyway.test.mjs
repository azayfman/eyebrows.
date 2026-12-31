// The Milky Way, the nebulae and the pulsars: the catalogues, and in a real browser that the galaxy, a nebula from inside and a pulsar show.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { browser, checks, context, open, serve } from './lib.mjs';
import { LIST } from '../js/universe/layers/nebulae-great.js';
import { GREATS, LOOKS, TILES, lookOf } from '../js/universe/layers/nebulae-kinds.js';

const { check, done } = checks('universe-milkyway'),
  file = f => readFileSync(new URL('../data/universe/core/' + f, import.meta.url)),
  json = f => JSON.parse(f.endsWith('.gz') ? gunzipSync(file(f)) : file(f));

/* ---- what the files hold ---- */
const neb = json('milkyway-nebulae.json.gz'),
  pul = json('milkyway-pulsars.json.gz'),
  names = new Set(LIST.flatMap(o => [o.name, ...o.also]));
for (const n of [
  'Orion Nebula (M42)',
  'Crab Nebula (M1)',
  'Eagle Nebula (M16)',
  'Helix Nebula',
  'Ring Nebula (M57)',
  'Carina Nebula',
  'Horsehead Nebula',
  'Tarantula Nebula',
  'Veil Nebula',
  "Cat's Eye Nebula",
])
  // prettier-ignore
  check(`${n} is one of the great nebulae`, names.has(n));
check('thousands of nebulae of every kind', neb.list.length > 4000 && neb.kinds.every((_, k) => neb.list.some(r => r[3] === k)));
const odd = neb.list.find(
  r => !(r[4] >= 0 && r[4] < 360 && Math.abs(r[5]) <= 90 && r[6] > 50 && r[6] < 7e4 && r[8] > 0 && r[8] < 400),
);
check('each has a place, a distance and a size', !odd, odd);
const ids = [...LIST.map(o => o.id), ...neb.list.map(r => r[0]), ...pul.map(r => r[0])];
check('no name is used twice', new Set(ids).size === ids.length, ids.filter((x, i) => ids.indexOf(x) !== i).slice(0, 5));
check('thousands of pulsars, each with a period', pul.length > 4000 && pul.every(p => p[6] > 0.001 && p[4] > 0));
const crab = pul.find(p => p[0] === 'PSR J0534+2200');
check('the Crab Pulsar turns thirty times a second', Math.abs(1 / crab[6] - 30) < 1, crab);
check('every look has room in the sheet of small pictures', LOOKS.length <= TILES[0] * TILES[1]);
check('and every generated one a strength', json('milkyway-looks.json').length === LOOKS.length - GREATS.length);
check('a nebula gets the same look every time', String(lookOf('Sh2-101', 'hii')) === String(lookOf('Sh2-101', 'hii')));

/* ---- in the browser ---- */
const site = await serve(),
  br = await browser({ maps: true }),
  SPACE = 'canvas.space',
  // each layer has a test of its own
  FEW =
    readFileSync(new URL('../js/universe/layers.js', import.meta.url), 'utf8') +
    `\nLAYERS.splice(0, 99, ...LAYERS.filter(([id]) => ['milkyway', 'nebulae', 'pulsars'].includes(id)));\n`,
  ctx = await context(br, { viewport: { width: 480, height: 420 }, reducedMotion: 'reduce' });
await ctx.addInitScript(() => localStorage.setItem('hb.universe.level', '"low"'));
await ctx.route('**/js/universe/layers.js', r => r.fulfill({ contentType: 'text/javascript', body: FEW }));
const { p, errs } = await open(ctx, site.base, '#/astro/universe'),
  shaders = [];
p.on('console', m => /THREE.*Error|not compiled/i.test(m.text()) && shaders.push(m.text().slice(0, 300)));
await p.waitForFunction(s => document.querySelector(s)?.universe, SPACE, { timeout: 30000 });
const uni = (f, x) =>
    p.evaluate(
      ([c, x]) => new Function('U', 'x', `return (${c})(U, x)`)(document.querySelector('canvas.space').universe, x),
      [String(f), x],
    ),
  /** Asks for pictures until something holds: without a graphics chip they come slowly. */
  until = async (f, x, ms = 20000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await uni(f, x).catch(() => null);
      if (v) return v;
      await uni(U => U.draw());
      await p.waitForTimeout(20);
    }
    return null;
  },
  /** How bright the picture is on the average and at its brightest, 0 to 255. */
  light = () =>
    uni(U => {
      U.draw();
      const gl = U.renderer.getContext(),
        [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight],
        b = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
      let sum = 0,
        top = 0;
      for (let i = 0; i < b.length; i += 4) {
        const v = Math.max(b[i], b[i + 1], b[i + 2]);
        sum += v;
        if (v > top) top = v;
      }
      return { mean: (sum / b.length) * 4, top };
    });
await uni(async U => {
  await U.complete;
  U.play(false);
  await Promise.all(U.later || []);
  U.draw();
});

const lost = await uni(
  (U, l) => l.filter(id => !U.items.find(id)),
  ['milkyway', 'milkyway:perseus', 'M42', 'M1', 'Sh2-101', 'Crab Pulsar', 'Vela Pulsar', 'PSR J0534+2200', 'PSR J1921+2153'],
);
check('everything can be found by its name', !lost.length, lost);
check(
  'the search finds one from a catalogue',
  await uni(async U => (await U.items.search('Sharpless 101')).some(x => x.id === 'Sh2-101')),
);
check('and lists count them', (await uni(U => U.items.count('nebula'))) > 4000);

await uni(U => U.jump('M42'));
check(
  'the Orion Nebula becomes a volume',
  await until(U => U.layers.get('nebulae').list.find(o => o.id === 'M42').cloud?.fade === 1),
);
const orion = await light();
check('and glows', orion.mean > 8 && orion.top > 90, orion);
const aimed = await uni(U => {
  const r = U.rel(U.where('M42')),
    l = Math.hypot(...r);
  return U.layers.get('nebulae').pick(r.map(v => v / l), 0.02, U.f)?.item.id; // prettier-ignore
});
check('a direction towards it means it', aimed === 'M42', aimed);

await uni(U => U.jump('Crab Pulsar'));
check('the Crab Pulsar has a body, field lines and beams', await until(U => U.layers.get('pulsars').near.children[0]?.visible));
const beam = await light();
check('which can be seen', beam.top > 120, beam);
const slowed = await uni(
  U =>
    U.items
      .find('Crab Pulsar')
      .facts(0)
      .find(f => f[0] === 'Shown here')?.[1] || '',
);
check('it is slowed down, and says so', /slower/.test(slowed), slowed);

await uni(U => U.jump('milkyway'));
for (let i = 0; i < 4; i++) await uni(U => U.draw());
const galaxy = await light();
check('the Milky Way shines from outside', galaxy.mean > 5 && galaxy.top > 80, galaxy);

await uni(U => U.jump('milkyway:perseus', { far: 1e15 }));
await uni(U => U.draw());
const star = await until(U => {
  const s = U.layers.get('milkyway').closest?.(3)?.[0];
  return s && { id: s.id, same: !!U.items.find(s.id), km: s.km };
});
check('there are stars to fly to where no catalogue reaches', star?.id.startsWith('gen:mw:') && star.same && star.km > 0, star);
check('no shader fails', !shaders.length, shaders);
check('nothing breaks', !errs.length, errs);
done();
await br.close();
process.exit();
