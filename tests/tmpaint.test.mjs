// for one trial only: which background slows a moving picture; every variant on the same machine, in turn
import { execSync, spawn } from 'node:child_process';
import { serve, browser, context, open } from './lib.mjs';
const site = await serve(),
  sha = 'd54d83ba3f3e5ba00174f3a6131d9d25161571c5';
execSync(`git cat-file -e ${sha} 2>/dev/null || git fetch -q --depth 1 origin ${sha}; rm -rf /tmp/oldlook; mkdir -p /tmp/oldlook; git archive ${sha} | tar -x -C /tmp/oldlook`, { shell: '/bin/bash' });
const old = spawn('python3', ['-m', 'http.server', '8199', '--bind', '127.0.0.1'], { cwd: '/tmp/oldlook', stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1000));
const css = {
  'as it is': '',
  'old look': null,
  'canvas own layer': '.sky canvas{will-change:transform}',
  'sky own layer': '.sky{will-change:transform}',
  'no images': '*,*::before,*::after{background-image:none!important}',
  'no weave': ':root{--weave:none!important}',
  'body plain': 'body{background:#0b0910!important}',
  'sheets plain': '.panel{background:#17141e!important}',
  'no rounded clip': '.sky{border-radius:0!important}',
  'no strips': '.panel::after,.panel>header::after,#top::after{display:none!important}',
  'no masks': '*{-webkit-mask-image:none!important;mask-image:none!important}',
  'no shadows': '*,*::before,*::after{box-shadow:none!important}',
  'no tab light': '.tabs::before,.nav::before{display:none!important}',
};
const b = await browser(),
  pages = async c =>
    Promise.all(
      [1, 2].map(async () => {
        const ctx = await context(b, { viewport: { width: 1280, height: 800 } }),
          { p } = await open(ctx, c === null ? 'http://localhost:8199/' : site.base, '#/astro');
        await p.waitForSelector('.dates .item >> nth=5');
        if (c) await p.addStyleTag({ content: c });
        await p.selectOption('.skytools select', '60');
        await p.waitForTimeout(1200);
        const n = await p.evaluate(async () => {
          let n = 0;
          const t = performance.now();
          while (performance.now() - t < 1500) {
            await new Promise(requestAnimationFrame);
            n++;
          }
          return n;
        });
        await ctx.close();
        return n;
      }),
    );
await pages('');
const got = {};
for (let k = 0; k < 3; k++) for (const [n, c] of Object.entries(css)) (got[n] ??= []).push(...(await pages(c)));
for (const [n, a] of Object.entries(got)) console.log('PAINT', n + ':', a.join(' '), ' mean', Math.round(a.reduce((x, y) => x + y) / a.length));
await b.close();
old.kill();
process.exit(0);
