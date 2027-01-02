// Runs every tests/*.test.mjs file, several at a time. Name some to run only those: node tests/run.mjs cases map
// PART=1/4 runs a quarter of them, for four machines that share the work. Then the others must run PART=2/4, PART=3/4 and PART=4/4.
// DEAL=1 only says what each part would get.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAll } from '../scripts/large.mjs';

const dir = path.dirname(fileURLToPath(import.meta.url)),
  only = process.argv.slice(2),
  // Seconds on GitHub, where four run at once. The longest begin first, so that no machine waits for one that began last, and all
  // parts get the same work. A file that is not here counts as OTHER; the end of a run says which numbers have grown wrong.
  // prettier-ignore
  LONG = {
    crime: 720, 'map-near': 145, 'map-view': 130, 'map-boards': 60, find: 125, 'desk-safe': 70, 'universe-whole': 90,
    carry: 65, 'carry-back': 105, 'map-see': 60, 'map-kinds': 180, 'map-tables': 30, 'map-wait': 20, 'map-aloft': 65, 'map-address': 120, 'desk-places': 260, 'map-handy': 50, 'map-room': 220, 'map-ways': 1, 'universe-speed': 60, 'universe-rest': 45, 'universe-planets': 85, 'universe-worlds': 80, screens: 35, geoint: 60, 'geoint-more': 75, geomath: 1,
    'universe-galaxies': 75, shell: 30, 'universe-milkyway': 25, 'universe-search': 60, 'universe-early': 40, 'universe-stars': 75, fusion: 25, 'fusion-launches': 1, astro: 25,
    phone: 25, media: 25, intel: 25, around: 25, stamp: 25, offline: 20, cameras: 35,
    'map-data': 5, 'map-geo': 5, core: 5, cases: 5, sanctions: 2, publishing: 3, investigate: 5, 'universe-small': 7,
    'desk-look': 5, 'questions-where': 2, 'desk-kinds': 2, 'desk-model': 2, 'desk-same': 3, branches: 3, 'astro-numbers': 1, craft: 1, dated: 1,
    'map-press': 90, 'map-ground': 120, 'desk-watch': 60, 'claude-tools': 35, 'media-read': 35, 'map-where': 35, 'fusion-kept': 35, caselock: 45, 'desk-intake': 35, 'universe-frame': 30, 'universe-flight': 30, 'carry-pin': 75, relay: 1, size: 1, sources: 1, weekly: 1, 'camera-lists': 1, 'data-jobs': 5, 'data-runner': 3, 'media-notes': 3,
  },
  OTHER = 15,
  // there these are run in pieces: the jobs that such a file gives to together() are dealt out (see tests/lib.mjs)
  PIECES = process.env.CI
    ? {
        crime: 17, // every job by itself
        find: 2,
        'desk-places': 5,
        'map-address': 2,
        'map-near': 2,
        'map-view': 2,
        'map-boards': 2,
        'map-kinds': 2,
        'map-handy': 2,
        'map-room': 4,
      }
    : {},
  name = f => f.replace('.test.mjs', ''),
  long = ([f, , of]) => (LONG[name(f)] || OTHER) / of,
  [part, parts] = (process.env.PART || '1/1').split('/').map(Number),
  all = (await fs.readdir(dir))
    .filter(f => f.endsWith('.test.mjs') && (!only.length || only.some(o => f.startsWith(o))))
    // [file, which piece, of how many]
    .flatMap(f => Array.from({ length: PIECES[name(f)] || 1 }, (_, i, of = PIECES[name(f)] || 1) => [f, i + 1, of]))
    .sort((a, b) => long(b) - long(a) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1])),
  // the longest first, each to the part that has the least to do so far
  hands = all.reduce(
    (l, x) => {
      const to = l.reduce((a, b) => (b.time < a.time ? b : a));
      to.files.push(x);
      to.time += long(x);
      return l;
    },
    Array.from({ length: parts }, () => ({ time: 0, files: [] })),
  ),
  files = hands[part - 1]?.files || [],
  queue = [...files],
  took = new Map(),
  failed = [];
if (!(part >= 1 && part <= parts)) throw new Error('PART is one of the parts, for example 1/3');
const title = ([f, piece, of]) => f + (of > 1 ? `, piece ${piece} of ${of}` : ''),
  names = l => l.map(title).join('; ');
if (process.env.DEAL) {
  for (const [i, h] of hands.entries()) console.log(`${i + 1}/${parts}, ${Math.round(h.time)} s: ${names(h.files)}`);
  process.exit();
}
// Large files that are kept outside of Git are not here after somebody else has moved them there
await getAll(path.join(dir, '..'), { tries: 2, absent: true }).catch(e => console.log(e.message));
const one = x =>
  new Promise(res => {
    const [f, piece, of] = x,
      t = Date.now(),
      c = spawn(process.execPath, [path.join(dir, f)], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, JOBS: `${piece}/${of}` },
      });
    let out = '';
    c.stdout.on('data', d => (out += d));
    c.stderr.on('data', d => (out += d));
    const stop = setTimeout(() => {
      out += `FAIL ${title(x)}: still running after 4 minutes\n`;
      c.kill(); // it says how far it has come
      setTimeout(() => c.kill('SIGKILL'), 3000).unref();
    }, 240e3);
    c.on('close', code => {
      clearTimeout(stop);
      // a file that was stopped, or that crashed the program, ends without a number: that is a failure too
      if (code !== 0) failed.push(x);
      const part = of > 1 ? `piece ${piece} of ${of}, ` : '',
        s = (Date.now() - t) / 1000;
      took.set(x, Math.min(s, took.get(x) ?? Infinity));
      console.log(`${out.trimEnd()}  (${part}${s.toFixed(0)} s)`);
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
  console.log(`\nOnce more, by itself: ${title(f)}`);
  if (!(await one(f))) late.push(f);
}
if (late.length) console.log(`${process.env.CI ? '::warning::' : '\n'}Passed only on the second try: ${names(late)}`);
// Files that have grown: with a wrong number here one part gets more work than the others, and a change takes longer to go live
const grown = files.filter(x => took.get(x) > 30 && took.get(x) > long(x) * 2);
if (process.env.CI && parts > 1 && grown.length)
  console.log(
    `::notice::These take much longer than LONG in tests/run.mjs says: ${grown.map(x => `${title(x)} ${Math.round(took.get(x))} s`).join('; ')}`,
  );
console.log(failed.length ? `\nFailed: ${names(failed)}` : `\nAll ${new Set(files.map(x => x[0])).size} test files passed`);
process.exit(failed.length || !all.length ? 1 : 0);
