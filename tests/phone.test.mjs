// Phone-sized screens.
import { serve, browser, context, checks, phone } from './lib.mjs';
const { check, done } = checks('phone'),
  { base, close } = await serve(),
  br = await browser();
/* phone */
{
  const c = await context(br, { ...phone, viewport: { width: 390, height: 800 } });
  for (const r of ['#/map/world', '#/investigate/graph', '#/fusion', '#/astro']) {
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
    if (r.includes('investigate'))
      check(
        'phone: Investigate tabs can be seen',
        await p.evaluate(() => document.querySelector('.subbar .tabs').clientWidth > 300),
      );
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
await br.close();
close();
done();
