// Runs every tests/*.test.mjs file, several at a time. Name some to run only those: node tests/run.mjs cases map
// PART=1/2 runs one half of them, for two machines that share the work. Then the other must run PART=2/2.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url)),
  only = process.argv.slice(2),
  // the longest first, so that no machine waits for one that began last. Seconds on GitHub; the others take less than 40.
  LONG = { crime: 165, 'map-near': 88, 'universe-whole': 64, 'map-view': 63, 'universe-worlds': 47 },
  long = f => LONG[f.replace('.test.mjs', '')] || 0,
  [part, parts] = (process.env.PART || '1/1').split('/').map(Number),
  files = (await fs.readdir(dir))
    .filter(f => f.endsWith('.test.mjs') && (!only.length || only.some(o => f.startsWith(o))))
    .sort((a, b) => long(b) - long(a) || (a < b ? -1 : 1))
    // dealt out like cards, back and forth: 1 2 2 1 1 2 2 1
    .filter((f, i) => [i % parts, parts - 1 - (i % parts)][Math.floor(i / parts) % 2] === part - 1),
  queue = [...files],
  failed = [];
if (!(part >= 1 && part <= parts)) throw new Error('PART is one of the parts, for example 1/2');
const one = f =>
  new Promise(res => {
    const t = Date.now(),
      c = spawn(process.execPath, [path.join(dir, f)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    c.stdout.on('data', d => (out += d));
    c.stderr.on('data', d => (out += d));
    const stop = setTimeout(() => {
      out += `FAIL ${f}: still running after 4 minutes\n`;
      c.kill('SIGKILL');
    }, 240e3);
    c.on('close', code => {
      clearTimeout(stop);
      // a file that was stopped, or that crashed the program, ends without a number: that is a failure too
      if (code !== 0) failed.push(f);
      console.log(`${out.trimEnd()}  (${((Date.now() - t) / 1000).toFixed(0)} s)`);
      res(code ?? 1);
    });
  });
// fewer at a time when the computer is already busy, because slow pages would fail for the wrong reason
const cores = os.availableParallelism(),
  lanes = Math.max(1, Math.min(4, Math.round(cores - 1 - Math.min(cores - 2, os.loadavg()[0] / 2))));
// On a fresh machine the very first page of Safari's engine stands still for some seconds, whatever it shows. That is not what
// the tests are about, so one page is opened and thrown away first.
if (process.env.CI && (process.env.BROWSER || 'chromium') !== 'chromium') {
  const { browser, context, open, serve } = await import('./lib.mjs'),
    site = await serve(),
    b = await browser(),
    { p } = await open(await context(b), site.base, '#/astro');
  await p.waitForTimeout(6000);
  await b.close();
  site.close();
}
await Promise.all(
  Array.from({ length: lanes }, async () => {
    while (queue.length) await one(queue.shift());
  }),
);
// Some checks measure speed, and a small machine that runs several browsers at once can be too slow for them. So a file that
// failed gets a second try with the machine to itself. What is really broken fails again, and only that counts. A good
// second try is still told, because a check that needs one often should be looked at. Many failures are never just bad luck.
const again = failed.length <= 4 ? failed.splice(0) : [],
  late = [];
for (const f of again) {
  console.log(`\nOnce more, by itself: ${f}`);
  if (!(await one(f))) late.push(f);
}
if (late.length) console.log(`${process.env.CI ? '::warning::' : '\n'}Passed only on the second try: ${late.join(', ')}`);
console.log(failed.length ? `\nFailed: ${failed.join(', ')}` : `\nAll ${files.length} test files passed`);
process.exit(failed.length || !files.length ? 1 : 0);
