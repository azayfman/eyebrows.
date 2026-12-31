// The site works without a connection, stores data by its date, and offers new versions.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { serve, browser, context, open, checks, root } from './lib.mjs';
const firefox = process.env.BROWSER === 'firefox';
const { check, done } = checks('offline');
const sw = await fs.readFile(path.join(root, 'sw.js'), 'utf8'),
  names = from => [...sw.slice(sw.indexOf(from), sw.indexOf('];', sw.indexOf(from))).matchAll(/'([^']+)'/g)].map(m => m[1]),
  listed = names('FILES = ['),
  later = names('LATER = ['), // stored after the first visit
  walk = async d =>
    (
      await Promise.all(
        (await fs.readdir(path.join(root, d), { withFileTypes: true })).map(e =>
          e.isDirectory() ? walk(`${d}/${e.name}`) : `${d}/${e.name}`,
        ),
      )
    ).flat();
const own = [...(await walk('js')), ...(await walk('css'))];
const stored = f => (f.startsWith('js/universe/') ? later : listed).includes(f);
check(
  'every file of the app is stored for offline use',
  own.every(stored),
  own.filter(f => !stored(f)),
);
const sheets = await Promise.all((await walk('css')).map(f => fs.readFile(path.join(root, f), 'utf8'))),
  drawn = [...sheets.join('').matchAll(/url\(\.\.\/(assets\/[^)]+)\)/g)].map(m => m[1]);
check(
  'every picture the stylesheets draw with is stored for offline use',
  drawn.length > 0 && drawn.every(f => listed.includes(f)),
  drawn.filter(f => !listed.includes(f)),
);
const gone = (
  await Promise.all(
    [...listed, ...later]
      .filter(f => f !== './')
      .map(f =>
        fs.access(path.join(root, f)).then(
          () => '',
          () => f,
        ),
      ),
  )
).filter(Boolean);
check('no listed file is missing', !gone.length, gone);
// the basic files of the universe carry a mark in their address: a stored copy counts until the mark changes
const { CORE } = await import('../js/universe/core-files.js'),
  core = await walk('data/universe/core'),
  stale = [];
for (const f of core) {
  const b = await fs.readFile(path.join(root, f)),
    [mark, size] = CORE[f.slice('data/universe/core/'.length)] || [];
  if (mark !== createHash('sha256').update(b).digest('hex').slice(0, 8) || size !== b.length) stale.push(f);
}
check(
  'the marks of the basic universe files are up to date (node scripts/universe/offline.mjs)',
  core.length === Object.keys(CORE).length && !stale.length,
  stale,
);

let build = 'one',
  stamp = '2026-12-29T10:00:00.000Z';
const { base, close, pause } = await serve(rel =>
    rel === 'sw.js'
      ? sw.replace('__BUILD__', build)
      : rel === 'data/manifest.json'
        ? JSON.stringify({ c2: { updated: stamp, ok: true } })
        : rel === 'data/c2.json'
          ? JSON.stringify({ updated: stamp, data: [stamp] })
          : undefined,
  ),
  br = await browser(),
  ctx = await context(br, { serviceWorkers: 'allow' });
await ctx.addInitScript(() => localStorage.setItem('hb.sw-test', '1'));
const { p, errs } = await open(ctx, base, '#/investigate/graph');
await p.waitForSelector('textarea');
await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
const read = () => p.evaluate(async () => (await (await import('./js/core/net.js')).snap('c2')).updated),
  cached = () =>
    p.evaluate(async () => (await (await caches.open('data-1')).keys()).map(k => k.url).filter(u => u.includes('c2')));
await p.evaluate(() => fetch('data/volcanoes.json?v=1')); // stands in for data that was loaded before the worker took over
await p.evaluate(async () => (await caches.open('data-1')).delete('data/volcanoes.json?v=1'));
await read();
await p.waitForTimeout(3500); // the data of the first visit and the larger libraries follow a little later
check(
  'data of the first visit is stored too',
  await p.evaluate(async () => !!(await (await caches.open('data-1')).match('data/volcanoes.json', { ignoreSearch: true }))),
);
const first = await cached();
stamp = '2026-12-29T11:00:00.000Z';
await p.evaluate(async () => (await import('./js/core/net.js')).recheck());
check('a newer copy is fetched', (await read()) === stamp);
await p.waitForTimeout(400);
const second = await cached();
check('only the newest copy is stored', first.length === 1 && second.length === 1 && first[0] !== second[0], [first, second]);
/* no connection */
// Playwright cannot open pages in Firefox while it is "offline", so there only the server goes away
const offline = async on => {
  pause(on);
  if (!firefox) await ctx.setOffline(on);
};
await offline(true);
await p.reload();
await p.waitForSelector('textarea', { timeout: 15000 }).catch(() => {});
check('Investigate opens without a connection', (await p.locator('textarea').count()) > 0);
check('stored data can be read without a connection', (await read().catch(e => e.message)) === stamp);
await offline(false);
/* a new version */
await p.reload();
await p.waitForSelector('textarea');
await p.waitForTimeout(5200);
build = 'two';
await p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
await p.waitForSelector('#toasts :text("newer version")', { timeout: 10000 }).catch(() => {});
check('a new version is offered, not forced', (await p.innerText('#toasts')).includes('newer version'));
await Promise.all([p.waitForNavigation({ timeout: 10000 }).catch(() => {}), p.click('#toasts button').catch(() => {})]);
await p.waitForSelector('textarea', { timeout: 15000 }).catch(() => {});
await p.waitForTimeout(500);
const shells = await p.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('shell-')));
check('after Reload the new version is used and the old one is gone', shells.join() === 'shell-two', shells);
check('offline without errors', !errs.filter(e => !/missing/.test(e)).length, errs.join(' | '));
await br.close();
close();
done();
