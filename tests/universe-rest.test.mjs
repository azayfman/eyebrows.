// What the universe does for a small device: it gives all its memory back when nobody looks, and takes less detail where it is too slow.
import fs from 'node:fs/promises';
import { SLOW, browser, checks, chromium, context, open, phone, serve, together } from './lib.mjs';
const { check, done } = checks('universe-rest');

const site = await serve(),
  br = await browser({ maps: true }),
  SPACE = 'canvas.space',
  WAIT = SLOW > 1 ? 1.5 : 1, // a file may take four minutes in all
  uni = (p, f, x) =>
    p.evaluate(
      ([c, x]) => new Function('U', 'x', `return (${c})(U, x)`)(document.querySelector('canvas.space').universe, x),
      [String(f), x],
    ),
  stands = p =>
    p.waitForFunction(s => document.querySelector(s)?.universe && !document.querySelector('.uwait'), SPACE, {
      timeout: 60000 * WAIT,
    }),
  quiet = p =>
    p.waitForFunction(
      s => {
        const U = document.querySelector(s)?.universe;
        return U?.whole && U.files.due === U.files.done;
      },
      SPACE,
      { timeout: 60000 * WAIT },
    );

/** On a phone it closes after 90 seconds out of sight, here after one. Nothing is built anew before the memory is looked at. */
async function givenBack() {
  // the orbits of satellites are good for some weeks only: the page starts on the day that those in the repository are of
  const clock = JSON.parse(await fs.readFile(new URL('../data/orbiting.json', import.meta.url))).updated,
    ctx = await context(br, { ...phone, reducedMotion: 'reduce', clock });
  await ctx.addInitScript(() => {
    localStorage.setItem('hb.universe.level', '"low"');
    localStorage.setItem('hb.universe.met', 'true');
    const later = window.setTimeout;
    window.setTimeout = (f, ms, ...a) => later(f, ms === 90e3 ? 1000 : ms, ...a);
  });
  const { p, errs } = await open(ctx, site.base, '#/astro/universe');
  await stands(p);
  await quiet(p);
  // one of each sort, as each part has its own things to let go of
  for (const id of ['Io', 'sat:25544', 'M42', 'planet:TRAPPIST-1 e', 'SgrA*', 'M31']) {
    check(`${id} is there`, await uni(p, (U, id) => U.jump(id), id));
    const n = await p.evaluate(s => +document.querySelector(s).dataset.frames, SPACE);
    await p.waitForFunction(([s, n]) => +document.querySelector(s).dataset.frames > n + 2, [SPACE, n], { timeout: 30000 * WAIT });
  }
  await p.evaluate(s => {
    window.old = new WeakRef(document.querySelector(s).universe);
    location.hash = '#/map';
  }, SPACE);
  await p.waitForFunction(s => !document.querySelector(s), SPACE, { timeout: 20000 });
  check('left alone for a while the universe closes', true);
  for (let i = 0; i < 50 && p.workers().some(w => /universe/.test(w.url())); i++) await p.waitForTimeout(100);
  check('with everything that ran beside it', !p.workers().some(w => /universe/.test(w.url())));
  if (chromium) {
    const cdp = await ctx.newCDPSession(p);
    let held = true;
    for (let i = 0; i < 60 && held; i++) {
      await cdp.send('HeapProfiler.collectGarbage');
      await p.waitForTimeout(250);
      held = await p.evaluate(() => !!window.old.deref());
    }
    check('and nothing on the page holds its memory, although no other universe was built', !held);
  }
  await p.evaluate(() => (location.hash = '#/astro/universe'));
  await stands(p);
  await p.waitForFunction(s => document.querySelector(s).universe.chosen, SPACE, { timeout: 60000 }).catch(() => {});
  check('it opens again where one was', (await uni(p, U => U.chosen?.id)) === 'M31');
  check('no errors', !errs.length, errs);
  await ctx.close();
}

/** ms: how long this device needs for a picture, however few pixels there are. moving: somebody flies about. */
async function tooSlow(ms, moving) {
  const how = moving ? 'while one flies about' : 'at rest',
    ctx = await context(br, { viewport: { width: 700, height: 480 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => localStorage.setItem('hb.universe.met', 'true'));
  const { p, errs } = await open(ctx, site.base, '#/astro/universe');
  await stands(p);
  check('it begins at the middle level', (await uni(p, U => U.q.name)) === 'medium');
  await uni(
    p,
    (U, [ms, moving]) => {
      U.renderer.render = () => {};
      U.on('draw', () => {
        const end = performance.now() + ms;
        while (performance.now() < end);
      });
      if (moving) window.fly = setInterval(() => U.wake(), 500);
    },
    [ms, moving],
  );
  const learned = await p
    .waitForFunction(() => JSON.parse(localStorage.getItem('hb.universe.device'))?.level === 'low', null, {
      timeout: 60000 + 30000 * SLOW,
    })
    .catch(() => null);
  check(`${ms} ms for a picture ${how}: this device gets less detail from now on`, !!learned);
  await p.getByRole('button', { name: 'Do it now' }).click({ timeout: 15000 * SLOW }); // pictures of 430 ms leave little time for a press
  await p.waitForFunction(s => document.querySelector(s)?.universe?.q.name === 'low', SPACE, { timeout: 60000 }).catch(() => {});
  check('and at once if one likes', (await uni(p, U => U.q.name)) === 'low');
  check('no errors', !errs.length, errs);
  await ctx.close();
}

await together([givenBack, () => tooSlow(430, true), () => tooSlow(200, false)], e =>
  check('the test itself', false, String(e.stack).slice(0, 900)),
);
await br.close();
site.close();
done();
