// for one trial only: what makes a moving picture slow without a graphics card
import { serve, browser, context, open } from './lib.mjs';
const site = await serve(), b = await browser(), ctx = await context(b, { viewport: { width: 1280, height: 800 } });
const css = {
  'as it is': '',
  'no weave': ':root{--weave:linear-gradient(#0000,#0000)!important}',
  'no light': ':root{--light:linear-gradient(#0000,#0000)!important}',
  'no weave, no light': ':root{--weave:linear-gradient(#0000,#0000)!important;--light:linear-gradient(#0000,#0000)!important}',
  'no masks': '*{-webkit-mask-image:none!important;mask-image:none!important}',
  'no shadows': '*{box-shadow:none!important}',
  'canvas as a layer': '.stage canvas,.gcan canvas{will-change:transform}',
  'sky as a layer': '.sky,.gwrap{will-change:transform}',
  'nothing at all': '*{-webkit-mask-image:none!important;mask-image:none!important;box-shadow:none!important;background-image:none!important}',
};
const { p } = await open(ctx, site.base, '#/astro');
await p.waitForSelector('.dates .item >> nth=5');
await p.selectOption('.skytools select', '60');
for (const [n, c] of [...Object.entries(css), ['as it is, again', '']]) {
  const r = await p.evaluate(async c => {
    let s = document.querySelector('#tmp') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'tmp' }));
    s.textContent = c;
    await new Promise(r => setTimeout(r, 700));
    const cv = document.querySelector('.stage canvas'), f0 = +cv.dataset.frames, t = performance.now();
    let n = 0;
    while (performance.now() - t < 2000) { await new Promise(requestAnimationFrame); n++; }
    return `drawn ${+cv.dataset.frames - f0}, frames ${n} in 2 s, canvas ${cv.width}x${cv.height}`;
  }, c);
  console.log('PAINT', n + ':', r);
}
await b.close();
process.exit(0);
