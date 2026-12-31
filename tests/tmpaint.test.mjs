// for one trial only: the first seconds in a freshly started engine, two pages side by side
import { serve, browser, context, open } from './lib.mjs';
const site = await serve();
import { execSync, spawn } from 'node:child_process';
execSync(
  'git fetch -q --depth 1 https://github.com/azayfman/eyebrows. d54d83ba3f3e5ba00174f3a6131d9d25161571c5 2>/dev/null || git fetch -q --depth 1 origin d54d83ba3f3e5ba00174f3a6131d9d25161571c5; rm -rf /tmp/oldlook; mkdir -p /tmp/oldlook; git archive d54d83ba3f3e5ba00174f3a6131d9d25161571c5 | tar -x -C /tmp/oldlook',
  { shell: '/bin/bash' },
);
const old = spawn('python3', ['-m', 'http.server', '8199', '--bind', '127.0.0.1'], { cwd: '/tmp/oldlook', stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1000));
const one = async (b, base) => {
  const ctx = await context(b, { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(c => {
    addEventListener('DOMContentLoaded', () => {
      document.head.appendChild(document.createElement('style')).textContent = c;
    });
    window.sec = [];
    const f = () => {
      const s = Math.floor(performance.now() / 1000);
      window.sec[s] = (window.sec[s] || 0) + 1;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }, '');
  const { p } = await open(ctx, base, '#/astro');
  await p.waitForSelector('.dates .item >> nth=5');
  await p.selectOption('.skytools select', '60');
  await p.waitForTimeout(6000);
  return (await p.evaluate(() => Array.from(window.sec, x => x || 0))).join(' ');
};
for (const round of [1, 2, 3])
  for (const [n, base] of [
    ['before both restyles', 'http://localhost:8199/'],
    ['now', site.base],
  ]) {
    const b = await browser();
    console.log('PAINT', round, n + ':', (await Promise.all([one(b, base), one(b, base), one(b, base)])).join('  |  '));
    await b.close();
  }
old.kill();
process.exit(0);
