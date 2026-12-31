// for one trial only: what makes the first seconds slow without a graphics card
import { serve, browser, context, open } from './lib.mjs';
const site = await serve(), b = await browser();
const flat = '*{-webkit-mask-image:none!important;mask-image:none!important;box-shadow:none!important;background-image:none!important}',
  css = {
    'as it is': '',
    'no glide': '*,*::before,*::after,*::backdrop{animation:none!important;transition:none!important}',
    'no masks': '*{-webkit-mask-image:none!important;mask-image:none!important}',
    'no shadows': '*{box-shadow:none!important}',
    'no weave': ':root{--weave:linear-gradient(#0000,#0000)!important}',
    'flat': flat,
    'flat, no glide': flat + '*,*::before,*::after{animation:none!important;transition:none!important}',
  };
for (const round of [1, 2])
  for (const [n, c] of Object.entries(css)) {
    const ctx = await context(b, { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(c => {
      window.long = [];
      addEventListener('DOMContentLoaded', () => { document.head.appendChild(document.createElement('style')).textContent = c; });
      let last = performance.now();
      const f = t => { const now = performance.now(); if (now - last > 120) window.long.push([Math.round(last), Math.round(now - last)].join('+')); last = now; requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }, c);
    const { p } = await open(ctx, site.base, '#/astro');
    await p.waitForSelector('.dates .item >> nth=5');
    const at = await p.evaluate(() => Math.round(performance.now()));
    await p.waitForTimeout(3500);
    console.log('PAINT', round, n + ': ready', at, 'long frames', (await p.evaluate(() => window.long)).join(' '));
    await ctx.close();
  }
await b.close();
process.exit(0);
