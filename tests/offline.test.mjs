// The site works without a connection, stores data by its date, and offers new versions.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { serve, browser, context, open, checks, root, until } from './lib.mjs';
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
const large = ['regions', 'borderlines', 'isles', 'moreplaces', 'districts'].map(f => `js/core/${f}.js`),
  stored = f => (f.startsWith('js/universe/') || large.includes(f) ? later : listed).includes(f);
check(
  'every file of the app is stored for offline use',
  own.every(stored),
  own.filter(f => !stored(f)),
);
const sheets = await Promise.all((await walk('css')).map(f => fs.readFile(path.join(root, f), 'utf8'))),
  drawn = [...sheets.join('').matchAll(/url\(\.\.\/((?:assets|vendor)\/[^)]+)\)/g)].map(m => m[1]);
check(
  'every picture and every font of the stylesheets is stored for offline use',
  drawn.some(f => f.startsWith('assets/')) && drawn.some(f => f.endsWith('.woff2')) && drawn.every(f => listed.includes(f)),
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
  ctx = await context(br, { serviceWorkers: 'allow', kept: true });
await ctx.addInitScript(() => localStorage.setItem('hb.sw-test', '1'));
const { p, errs } = await open(ctx, base, '#/investigate/graph');
await p.waitForSelector('textarea');
await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
const read = () => p.evaluate(async () => (await (await import('./js/core/net.js')).snap('c2')).updated),
  cached = () =>
    p.evaluate(async () => (await (await caches.open('highbrow-data-1')).keys()).map(k => k.url).filter(u => u.includes('c2')));
await p.evaluate(() => fetch('data/volcanoes.json?v=1')); // stands in for data that was loaded before the worker took over
await p.evaluate(async () => (await caches.open('highbrow-data-1')).delete('data/volcanoes.json?v=1'));
await read();
await p.waitForTimeout(3500); // the data of the first visit and the larger libraries follow a little later
// on a busy computer later still
const kept = () =>
  caches
    .open('highbrow-data-1')
    .then(c => c.match('data/volcanoes.json', { ignoreSearch: true }))
    .then(r => !!r);
check('data of the first visit is stored too', await until(p, kept).catch(() => false));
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
await p.click('#toasts .stay', { position: { x: 20, y: 12 } }).catch(() => {});
check('a new version is offered, not forced', (await p.innerText('#toasts')).includes('newer version'));
// the message can be closed; a mark on Settings and a line in it stay
await p.click('#toasts button[aria-label=Close]');
check(
  'the message about it can be closed, and Settings keeps a mark',
  (await p.locator('#toasts .stay').count()) === 0 && (await p.locator('#top .btn.news').count()) === 1,
);
await p.click('#top .btn.news');
await p.waitForSelector('dialog .newer:not([hidden])');
await Promise.all([p.waitForNavigation({ timeout: 10000 }).catch(() => {}), p.click('dialog .newer button').catch(() => {})]);
await p.waitForSelector('textarea', { timeout: 15000 }).catch(() => {});
await p.waitForTimeout(500);
const shells = await p.evaluate(async () => (await caches.keys()).filter(k => k.includes('shell-')));
check('after Reload the new version is used and the old one is gone', shells.join() === 'highbrow-shell-two', shells);
check('offline without errors', !errs.filter(e => !/missing/.test(e)).length, errs.join(' | '));

/* the last answers of sources that are asked live */
let up = true;
const now = Date.now(),
  iso = t => new Date(t).toISOString(),
  live = f => () => (up ? f() : null),
  c2 = await context(br, {
    kept: true,
    answers: {
      'summary/2.5_week.geojson': live(() => ({
        features: [
          {
            id: 'q1',
            geometry: { coordinates: [10, 20, 5] },
            properties: { mag: 6.1, place: 'Quiet Bay', time: now - 36e5, url: 'https://quake.test/' },
          },
        ],
      })),
      gdacsapi: live(() => ({
        features: [
          {
            geometry: { type: 'Point', coordinates: [30, 10] },
            properties: {
              eventtype: 'FL',
              eventid: 7,
              name: 'Flood in Testland',
              alertlevel: 'Red',
              fromdate: iso(now - 864e5),
              todate: iso(now),
              datemodified: iso(now),
              url: {},
            },
          },
        ],
      })),
      diseaseoutbreaknews: live(() => ({
        value: [{ DonId: 'd1', Title: 'Cholera in Chad', PublicationDate: iso(now - 864e5), ItemDefaultUrl: '/d1', Summary: '' }],
      })),
      'launches/upcoming': live(() => ({
        results: [{ id: 'l1', name: 'Test rocket', net: iso(now + 864e5), pad: { name: 'Pad', latitude: 5, longitude: -52 } }],
      })),
    },
  }),
  { p: q, errs: errs2 } = await open(c2, base, '#/fusion'),
  WORDS = ['Quiet Bay', 'Flood in Testland', 'Cholera in Chad', 'Test rocket'],
  lists = () =>
    q.evaluate(async () => {
      const { FEEDS } = await import('./js/map/feed.js');
      return Object.fromEntries(
        await Promise.all(
          ['quakes', 'gdacs', 'who', 'launches'].map(async k => {
            const l = await FEEDS[k]().catch(e => Object.assign([], { err: e.message }));
            return [k, { titles: l.map(x => x.title).join(), old: l.old, err: l.err }];
          }),
        ),
      );
    });
await q.waitForSelector('.askbox', { timeout: 20000 });
const good = await lists();
check('live lists are read', WORDS.every(w => JSON.stringify(good).includes(w)) && Object.values(good).every(l => !l.old), good);
await q.waitForTimeout(500);
up = false;
await q.reload();
await q.waitForSelector('.askbox', { timeout: 20000 });
const last = await lists();
check(
  'without an answer the last one from this device is shown, with its time',
  WORDS.every(w => JSON.stringify(last).includes(w)) && Object.values(last).every(l => Math.abs(l.old - now) < 3e5),
  last,
);
await q
  .waitForFunction(() => /older copy of/i.test(document.querySelector('.gaps')?.innerText || ''), null, { timeout: 15000 })
  .catch(() => {});
const said = await q.innerText('#view');
check(
  'the Fusion Center names them as older copies',
  /older copy of[^.]*(Earthquakes|Disaster alerts)/i.test(said),
  said.slice(0, 600),
);
await q.evaluate(async () => {
  const c = await caches.open('highbrow-last-1');
  for (const r of await c.keys()) {
    const o = await (await c.match(r)).json();
    await c.put(r, new Response(JSON.stringify({ ...o, at: o.at - 15 * 864e5 })));
  }
});
await q.reload();
await q.waitForSelector('.askbox', { timeout: 20000 });
const ancient = await lists();
check(
  'an answer from weeks ago is not shown as the state of the world',
  Object.values(ancient).every(l => l.err),
  ancient,
);
check('all that without errors', !errs2.length, errs2);
await br.close();
close();
done();
