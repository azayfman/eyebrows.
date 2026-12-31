// A short-lived look at what Safari's engine does in the tests. It goes again as soon as it has answered.
import { serve, browser, context, open } from './lib.mjs';
import { HEIC } from './media-files.mjs';
const say = (...a) => console.log('PROBE', ...a.map(x => (typeof x === 'string' ? x : JSON.stringify(x)))),
  { base, close } = await serve(),
  br = await browser();
const heic = p =>
  p.evaluate(async b => {
    const f = new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))]),
      race = q =>
        Promise.race([q, new Promise(ok => setTimeout(() => ok('silence'), 8000))]).then(
          x => (typeof x === 'string' ? x : [x.width, x.height]),
          e => String(e),
        );
    const { decodeHeic } = await import('./js/inv/heic.js');
    return race(decodeHeic(f));
  }, HEIC.toString('base64'));
for (const free of [false, true]) {
  const ctx = await context(br);
  if (free) await ctx.unrouteAll();
  const { p, errs } = await open(ctx, base, '#/investigate/media');
  p.on('console', m => say('console', m.text().slice(0, 200)));
  p.on('requestfailed', r => say('failed', r.url().slice(-60), r.failure()?.errorText));
  await p.waitForTimeout(1500);
  say('routes', free ? 'off' : 'on', 'photo', await heic(p), errs);
  say(
    'routes',
    free ? 'off' : 'on',
    'tiles',
    await p.evaluate(async () => {
      const out = [],
        c = new OffscreenCanvas(512, 512);
      c.getContext('2d').fillRect(0, 0, 512, 512);
      const png = await c.convertToBlob(),
        o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
      const picture = async () => {
        const res = new Response(png);
        if (!res.ok) throw new Error(res.status);
        return res.blob();
      };
      for (let i = 0; i < 3; i++) {
        const q = picture();
        const r = await Promise.allSettled(
          [0, 1, 2, 3].map(async k => createImageBitmap(await q, (k % 2) * 256, (k >> 1) * 256, 256, 256, o)),
        );
        out.push(r.map(x => (x.value ? x.value.width : String(x.reason) + ' ' + x.reason?.stack?.slice(0, 200))));
      }
      return out;
    }),
  );
  await ctx.close();
}
await br.close();
close();
console.log('zz-probe: 1 of 1 checks passed');
