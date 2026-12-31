// for one trial only: the first seconds in a freshly started engine, two pages side by side
import { serve, browser, context, open } from './lib.mjs';
const site = await serve();
const css = {
  'as it is': '',
  'flat': '*{-webkit-mask-image:none!important;mask-image:none!important;box-shadow:none!important;background-image:none!important}*,*::before,*::after{animation:none!important;transition:none!important}.tabs::before,.nav::before{display:none!important}',
  'no slide': '.tabs::before,.nav::before{display:none!important}',
  'no masks': '*{-webkit-mask-image:none!important;mask-image:none!important}',
  'no glide': '*,*::before,*::after{animation:none!important;transition:none!important}',
  'no weave': ':root{--weave:linear-gradient(#0000,#0000)!important;--light:linear-gradient(#0000,#0000)!important}',
};
const one = async (b, c) => {
  const ctx = await context(b, { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(c => {
    addEventListener('DOMContentLoaded', () => { document.head.appendChild(document.createElement('style')).textContent = c; });
    window.sec = []; const f = () => { const s = Math.floor(performance.now() / 1000); window.sec[s] = (window.sec[s] || 0) + 1; requestAnimationFrame(f); }; requestAnimationFrame(f);
  }, c);
  const { p } = await open(ctx, site.base, '#/astro');
  await p.waitForSelector('.dates .item >> nth=5');
  await p.selectOption('.skytools select', '60');
  await p.waitForTimeout(6000);
  return (await p.evaluate(() => Array.from(window.sec, x => x || 0))).join(' ');
};
for (const round of [1, 2]) for (const [n, c] of Object.entries(css)) {
  const b = await browser();
  console.log('PAINT', round, n + ':', (await Promise.all([one(b, c), one(b, c)])).join('  |  '));
  await b.close();
}
process.exit(0);
