// Phone-sized screens.
import { serve, browser, context, checks, phone } from './lib.mjs';
const { check, done } = checks('phone'),
  { base, close } = await serve(),
  br = await browser({ maps: true });
/* phone */
{
  const c = await context(br, { ...phone, viewport: { width: 390, height: 800 } });
  for (const r of [
    '#/map/world',
    '#/map/surveillance',
    '#/map/crime',
    '#/cameras',
    '#/investigate/graph',
    '#/fusion',
    '#/astro',
  ]) {
    const p = await c.newPage();
    await p.goto(base + r);
    await p.waitForSelector('#view .panel', { state: 'attached', timeout: 20000 });
    await p.waitForTimeout(600);
    check(
      'phone ' + r + ' fits the width',
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      await p.evaluate(() => document.documentElement.scrollWidth),
    );
    const small = await p.evaluate(() =>
      [...document.querySelectorAll('button, a.logo, select, .tabs a, nav a')]
        .map(b => [
          b.innerText.trim().slice(0, 30) || b.ariaLabel || b.title,
          b.getBoundingClientRect(),
          getComputedStyle(b).visibility,
        ])
        .filter(([, r, v]) => r.width && v !== 'hidden' && (r.width < 32 || r.height < 32))
        .map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`),
    );
    check(`phone ${r}: nothing to tap is smaller than 32 px`, !small.length, small.slice(0, 8));
    // Safari on the iPhone does not scroll what has "pointer-events: none", even where its children take touches
    const deaf = () =>
      p.evaluate(() =>
        [...document.querySelectorAll('#view *, #top *')]
          .filter(e => {
            const s = getComputedStyle(e);
            return e.clientHeight && s.pointerEvents === 'none' && /auto|scroll/.test(s.overflowX + s.overflowY);
          })
          .map(e => e.className),
      );
    const stuck = await deaf();
    if (r.includes('map'))
      for (const k of ['layers', 'details', 'board']) {
        const tab = p.locator(`.mobtabs [data-k=${k}]`);
        if (!(await tab.isVisible())) continue;
        await tab.click();
        stuck.push(...(await deaf()).map(c => `${k}: ${c}`));
      }
    check(`phone ${r}: all that scrolls takes touches`, !stuck.length, stuck);
    if (r.includes('investigate')) {
      await p.locator('.tabbar button').tap();
      const l = await p.locator('.menu button').evaluateAll(bs => bs.map(b => b.getBoundingClientRect().height));
      check(
        'phone: all parts of Investigate are in one menu, large enough for a finger',
        l.length === 15 && Math.min(...l) >= 40,
        l,
      );
      await p.keyboard.press('Escape');
    }
    await p.close();
  }
}
/* phone: every main picture area has real height, and nothing sits on top of the Deep space gallery */
{
  const c = await context(br, phone);
  await Promise.all(
    [
      ['#/investigate/geoint', '.gwrap .maplibregl-map'],
      ['#/investigate/graph', '.gcan canvas'],
      ['#/astro', '.sky canvas'],
    ].map(async ([r, q]) => {
      const p = await c.newPage();
      await p.goto(base + r);
      await p.waitForSelector(q, { state: 'attached', timeout: 20000 });
      await p.waitForTimeout(800);
      const tall = await p.evaluate(q => document.querySelector(q).getBoundingClientRect().height, q);
      check(`phone ${r} picture has height`, tall > 200, tall);
      if (r === '#/astro') {
        await p.tap('button:text-is("Deep space")');
        await p.waitForTimeout(500);
        const [bar, gal] = await p.evaluate(() =>
          ['.viewtabs', '.gall'].map(s => {
            const b = document.querySelector(s).getBoundingClientRect();
            return { top: b.top, bottom: b.bottom, h: b.height };
          }),
        );
        check(
          'phone: Deep space gallery sits below its buttons',
          gal.h > 200 && bar.bottom <= gal.top + 1,
          JSON.stringify([bar, gal]),
        );
      }
      await p.close();
    }),
  );
}
/* phone: a search shows its results, which lie below the form */
{
  const c = await context(br, phone);
  await Promise.all(
    ['corporate', 'socmint'].map(async tab => {
      const p = await c.newPage();
      await p.goto(base + '#/investigate/' + tab);
      const q = p.locator('#view input:not([type=checkbox])').first();
      await q.waitFor();
      await q.fill('Acme');
      await q.press('Enter');
      const seen = await p
        .waitForFunction(
          () => {
            const b = [...document.querySelectorAll('#view .panel')].find(x => /^\s*Results/.test(x.innerText));
            const top = b?.getBoundingClientRect().top;
            return top >= 0 && top < innerHeight / 2 && document.activeElement === document.body;
          },
          null,
          { timeout: 8000 },
        )
        .then(() => true)
        .catch(() => false);
      check(`phone ${tab}: a search brings its results into view`, seen);
      await p.close();
    }),
  );
}
/* phone: the graph is above the step-by-step searches, and comes into view when one starts */
{
  const c = await context(br, phone),
    p = await c.newPage();
  await p.goto(base + '#/investigate/graph');
  const box = p.locator('details[data-recipe="sites"]');
  await box.locator('summary').click();
  await box.locator('input').fill('acme-site.org');
  await box.locator('button').click();
  const seen = await p
    .waitForFunction(
      () => {
        const r = document.querySelector('.desk.graph canvas').getBoundingClientRect();
        return r.top >= 0 && r.top < innerHeight / 2 && r.bottom <= innerHeight;
      },
      null,
      { timeout: 8000 },
    )
    .then(() => true)
    .catch(() => false);
  check('phone graph: starting a step-by-step search brings the graph into view', seen);
  await c.close();
}
/* sideways: the map ends above the tabs, the globe fits, and no button lies on another */
{
  const c = await context(br, { ...phone, viewport: { width: 750, height: 340 } }),
    p = await c.newPage();
  await p.goto(base + '#/map/surveillance');
  await p.waitForSelector('.maplibregl-ctrl-attrib', { state: 'attached' });
  await p
    .waitForFunction(
      () => {
        const [a, b] = ['.mobtabs', '.mapview .maplibregl-canvas'].map(q => document.querySelector(q).getBoundingClientRect());
        return Math.abs(a.top - b.bottom) < 1.5;
      },
      null,
      { timeout: 15000 },
    )
    .catch(() => {}); // the check below says what is wrong
  await p.waitForTimeout(800);
  const r = await p.evaluate(() => {
    const at = q => document.querySelector(q).getBoundingClientRect(),
      map = at('.mapview .maplibregl-canvas'),
      rows = [...document.querySelectorAll('.maplibregl-ctrl-group button, .maplibregl-ctrl-attrib-button')]
        .map(b => b.getBoundingClientRect())
        .filter(b => b.width);
    return {
      gap: at('.mobtabs').top - map.bottom,
      low: Math.max(...rows.map(b => b.bottom)) - map.bottom,
      over: rows.filter((a, i) =>
        rows.some(
          (b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1,
        ),
      ).length,
    };
  });
  check('sideways: the map ends where the tabs begin', Math.abs(r.gap) < 1.5, r);
  check('sideways: all map buttons are inside the map and apart', r.low <= 0 && !r.over, r);
  await c.close();
}
await br.close();
close();
done();
