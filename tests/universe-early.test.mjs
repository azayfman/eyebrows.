// The search of the Universe while its parts are still arriving: whoever types M1 at the first picture gets the Crab Nebula all the same,
// not the Sombrero Galaxy (M104), which is there earlier.
import fs from 'node:fs/promises';
import { browser, checks, context, open, phone, serve, together } from './lib.mjs';
const { check, done } = checks('universe-early');
// the orbits of satellites are good for some weeks only: the page starts on the day that those in the repository are of
const clock = JSON.parse(await fs.readFile(new URL('../data/orbiting.json', import.meta.url))).updated;

// files that wait until the test lets them go
const LATE = {
  // whatever else has names that begin with an M and a number
  galaxies: [
    'data/universe/core/galaxies.json.gz',
    'data/universe/core/stars-clusters.json.gz',
    'data/universe/small/comets.json.gz',
  ],
  nebulae: ['data/universe/core/milkyway-nebulae.json.gz'],
  satellites: ['data/orbiting.json'],
  towns: ['data/cities.json'],
};
const br = await browser({ maps: true }),
  SPACE = 'canvas.space';
/** A universe whose late files are held back. arrive(name) lets one of them go. */
async function early(hash, opts) {
  const gates = Object.fromEntries(
      Object.entries(LATE).map(([k, files]) => {
        let go;
        return [k, { files, free: new Promise(r => (go = r)), go }];
      }),
    ),
    site = await serve(async rel => {
      await Object.values(gates).find(g => g.files.includes(rel))?.free;
    }),
    ctx = await context(br, { reducedMotion: 'reduce', clock, ...opts });
  await ctx.addInitScript(() => {
    localStorage.setItem('hb.universe.level', '"low"');
    localStorage.setItem('hb.universe.met', 'true');
  });
  const { p, errs } = await open(ctx, site.base, hash);
  await p.waitForFunction(s => document.querySelector(s)?.universe && !document.querySelector('.uwait'), SPACE, {
    timeout: 60000,
  });
  // the picture does not matter here, and a machine without a graphics chip would spend all its time on it
  await p.evaluate(s => (document.querySelector(s).universe.renderer.render = () => {}), SPACE);
  return {
    p,
    errs,
    arrive: name => gates[name].go(),
    async type(words) {
      await p.evaluate(s => document.querySelector(s).universe.choose(null), SPACE);
      await p.focus('.ufield');
      await p.keyboard.type(words);
    },
    chosen: () => p.evaluate(s => document.querySelector(s).universe.chosen?.id || null, SPACE),
    /** Waits until something is chosen, and says what. */
    async went() {
      await p.waitForFunction(s => document.querySelector(s).universe.chosen, SPACE, { timeout: 60000 }).catch(() => {});
      return this.chosen();
    },
    text: () => p.evaluate(() => document.querySelector('.ures').textContent),
    says: (what, ms = 60000) =>
      p
        .waitForFunction(w => document.querySelector('.ures').textContent.includes(w), what, { timeout: ms })
        .then(
          () => true,
          () => false,
        ),
    /** Everything is there but what is held back. */
    rest: () =>
      p.waitForFunction(
        s => document.querySelector(s).universe.layers.size >= 15 && document.querySelector('.ures .urow'),
        SPACE,
        {
          timeout: 60000,
        },
      ),
    async close() {
      for (const g of Object.values(gates)) g.go();
      await ctx.close();
      site.close();
    },
  };
}

/** Enter falls long before the thing is there. */
async function enter() {
  const u = await early('#/astro/universe', { viewport: { width: 900, height: 600 } });
  u.arrive('galaxies');
  await u.type('M1');
  await u.p.keyboard.press('Enter');
  check('the box says that it is still looking', await u.says('Still looking for “M1”'), await u.text());
  check('and no longer shows what was offered before', !/For a start/.test(await u.text()), await u.text());
  await u.rest();
  await u.says('M104');
  check('meanwhile it shows what there is, and that more may come', /M104[^]*still loading/.test(await u.text()), await u.text());
  check('Enter does not take the Sombrero Galaxy for M1', (await u.chosen()) === null, await u.chosen());
  u.arrive('nebulae');
  check('it goes to the Crab Nebula as soon as that has come', (await u.went()) === 'M1', await u.chosen());

  // the satellites come after their layer; an asteroid has the same name
  await u.type('Hubble');
  await u.p.keyboard.press('Enter');
  await u.says('Still looking for “Hubble”');
  check('Enter waits for the satellites too', (await u.chosen()) === null, await u.chosen());
  // Saturn is as well known as anything can be and needs no wait
  await u.p.fill('.ufield', '');
  await u.type('Saturn');
  await u.p.keyboard.press('Enter');
  check('but not when the name can only mean one thing', (await u.went()) === 'saturn', await u.chosen());
  await u.type('Hubble');
  await u.p.keyboard.press('Enter');
  await u.says('Still looking for “Hubble”');
  u.arrive('satellites');
  check('and goes to the telescope', (await u.went()) === 'sat:20580', await u.chosen());

  check('no errors on the page', !u.errs.length, u.errs);
  await u.close();
}

/** The names of towns are fetched for the first search. */
async function towns() {
  const u = await early('#/astro/universe', { viewport: { width: 900, height: 600 } });
  for (const x of ['galaxies', 'nebulae', 'satellites']) u.arrive(x);
  await u.type('Paris');
  await u.p.keyboard.press('Enter');
  await u.says('Still looking for “Paris”');
  await u.p.waitForFunction(
    s => {
      const U = document.querySelector(s).universe;
      return U.whole && !U.items.coming && document.querySelector('.ures .urow');
    },
    SPACE,
    { timeout: 60000 },
  );
  await u.p.waitForTimeout(3000); // so long it had waited before
  check('Paris is not the asteroid while the towns are on their way', (await u.chosen()) === null, await u.chosen());
  u.arrive('towns');
  const town = await u.went();
  check('but the town', /^town:48\.\d+,2\.\d+,/.test(town || ''), town);
  await u.close();
}

/** Nothing is pressed: the list itself must become right. */
async function list() {
  const u = await early('#/astro/universe', phone),
    first = () => u.p.evaluate(() => document.querySelector('.ures .urow .t')?.textContent),
    marked = () => u.p.evaluate(() => document.querySelector('.ures [aria-selected=true] .t')?.textContent);
  await u.type('M1');
  // a landing place of the lander Hakuto-R M1 may stand there already: then the box says below it that more may come
  const late = await u.says('parts are still loading');
  check('a number that is not here yet is not called unknown', late && !/Nothing here/.test(await u.text()), await u.text());
  u.arrive('galaxies');
  await u.rest();
  await u.says('Sombrero');
  check('first comes what there is', /Sombrero/.test(await first()), await first());
  // the last one of the list: it has to stay when better ones push it out
  await u.p.keyboard.press('ArrowUp');
  const mine = await marked();
  check('another row can be marked', mine && mine !== (await first()), mine);
  u.arrive('nebulae');
  check('the Crab Nebula takes its place at the top', await u.says('Crab Nebula'), await u.text());
  check('as the first row', /Crab/.test(await first()), await first());
  check('what was marked by hand stays marked', (await marked()) === mine, [await marked(), mine]);
  u.arrive('satellites');
  u.arrive('towns');
  await u.p.waitForFunction(() => !/still loading/.test(document.querySelector('.ures').textContent), null, { timeout: 60000 });
  check('when everything is there the box no longer says that more may come', true);
  await u.p.keyboard.type('04');
  await u.says('Sombrero');
  await u.p.keyboard.press('Enter');
  check('typed on to M104 it goes there', (await u.went()) === 'M104', await u.chosen());
  check('no errors on the page', !u.errs.length, u.errs);
  await u.close();
}

/** A link to a satellite waits for the satellites. */
async function link() {
  const u = await early('#/astro/universe/sat:25544', { viewport: { width: 900, height: 600 } });
  for (const x of ['galaxies', 'nebulae', 'towns']) u.arrive(x);
  await u.p.waitForFunction(
    s => {
      const U = document.querySelector(s).universe;
      return U.whole && U.items.coming;
    },
    SPACE,
    { timeout: 60000 },
  );
  check('it is not there yet', (await u.chosen()) !== 'sat:25544');
  u.arrive('satellites');
  await u.p.waitForFunction(s => document.querySelector(s).universe.chosen?.id === 'sat:25544', SPACE, { timeout: 60000 });
  check('a link to the space station waits for the satellites', true);
  const told = await u.p.evaluate(() => window.TOLD.join('\n'));
  check('and nobody says that it does not exist', !/not in the universe/.test(told), told);
  await u.close();
}

await together([enter, list, towns, link], e => check('the run went through', false, String(e.stack || e).slice(0, 600)));
await br.close();
done();
