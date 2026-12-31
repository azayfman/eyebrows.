// for one trial only: pictures drawn while three pages are busy side by side, as in the tests of Astro
import { serve, browser, context, open } from './lib.mjs';
const site = await serve(), b = await browser();
const css = {
  'as it is': '',
  'as before': '.panel,.sky,.gwrap{box-shadow:0 10px 34px #0000006b,inset 0 1px 0 #ffffff0d!important}#top{box-shadow:0 6px 26px 4px #0b0910}',
  'flat': '*{-webkit-mask-image:none!important;mask-image:none!important;box-shadow:none!important;background-image:none!important}',
};
const one = async c => {
  const ctx = await context(b, { viewport: { width: 1280, height: 800 } }), { p } = await open(ctx, site.base, '#/astro');
  await p.waitForSelector('.dates .item >> nth=5');
  await p.addStyleTag({ content: c || 'a{}' });
  await p.selectOption('.skytools select', '60');
  await p.waitForTimeout(1200);
  const n = await p.evaluate(async () => { const cv = document.querySelector('.stage canvas'), f0 = +cv.dataset.frames; let n = 0; const t = performance.now(); while (performance.now() - t < 1600) { await new Promise(requestAnimationFrame); n++; } return [+cv.dataset.frames - f0, n]; });
  await ctx.close();
  return n.join('/');
};
for (const round of [1, 2, 3]) for (const [n, c] of Object.entries(css)) console.log('PAINT', round, n + ':', (await Promise.all([one(c), one(c), one(c)])).join('  '));
await b.close();
process.exit(0);
