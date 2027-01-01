// What scripts/stamp.mjs writes when the site is published, and what a browser then loads again after a refresh and after an update.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lists, needs, stamp } from '../scripts/stamp.mjs';
import { serve, browser, context, open, checks, root } from './lib.mjs';
const { check, done } = checks('stamp'),
  dirs = [],
  few = [
    'core/planets-moons.json',
    ...(await fs.readdir(path.join(root, 'data/universe/planets')))
      .filter(f => /webp$/.test(f))
      .slice(0, 3)
      .map(f => 'planets/' + f),
  ];
/** A copy of the site with a few files of the Universe, ready to be published. */
async function copy(change = async () => {}, date = '2026-12-31T21:00:00Z') {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), 'highbrow-'));
  dirs.push(d);
  for (const f of ['index.html', 'sw.js', 'app.webmanifest', 'assets', 'css', 'js', 'vendor'])
    await fs.cp(path.join(root, f), path.join(d, f), { recursive: true, dereference: true });
  await fs.mkdir(path.join(d, 'data/universe'), { recursive: true });
  await fs.writeFile(path.join(d, 'data/manifest.json'), '{}');
  for (const f of few) await fs.cp(path.join(root, 'data/universe', f), path.join(d, 'data/universe', f));
  await change(d);
  return { d, ...stamp(d, date) };
}
const add = (f, text) => async d => fs.appendFile(path.join(d, f), text),
  one = await copy(),
  page = await fs.readFile(path.join(one.d, 'index.html'), 'utf8'),
  sw = await fs.readFile(path.join(one.d, 'sw.js'), 'utf8');

/* what is written */
check('the worker knows its version', sw.includes(`BUILD = '${one.build}'`) && /^[0-9a-f]{12}$/.test(one.build), one.build);
check('the page names the version and its date', page.includes(`content="${one.build} 2026-12-31T21:00:00Z"`));
const all = lists(sw),
  bare = all.filter(f => !one.marks[f]);
check(
  'every file of the lists has a fingerprint, but not the page itself',
  all.length > 200 &&
    ['js/main.js', 'js/core/borderlines.js', 'vendor/three.mjs'].every(f => all.includes(f)) &&
    one.marks['data/universe/core/planets-moons.json'] &&
    bare.join() === './',
  bare,
);
const words = `const FILES = [\n  './',\n  'a.js', // it's the first, as in 'b.js'\n  // 'c.js',\n  'd.js'\n];\nconst LATER = [\n  'e.js', // last\n];\n`;
check('words behind a name in the lists do not matter', lists(words).join() === './,a.js,d.js,e.js', lists(words));
check(
  'a file of the lists that is not there stops the publication',
  await copy(async d => fs.rm(path.join(d, 'js/core/units.js'))).then(
    () => false,
    e => /units\.js/.test(e.message),
  ),
);
check(
  'scripts that every start needs are named',
  one.first.includes('js/map/map.js') && one.first.includes('vendor/maplibre-gl.mjs'),
);
check(
  'and nothing else is: what is loaded later stays out',
  !one.first.some(f => /universe|js\/inv\/desk|settings|hls|three/.test(f)) && needs(root, 'js/main.js').has('js/core/dom.js'),
  one.first,
);
check(
  'they exist, and are named once',
  one.first.every(f => page.split(`"${f}"`).length === (f === 'js/main.js' ? 3 : 2)) &&
    (
      await Promise.all(
        one.first.map(f =>
          fs.access(path.join(root, f)).then(
            () => true,
            () => false,
          ),
        ),
      )
    ).every(Boolean),
);
check('another date is not another version', (await copy(undefined, '2027-01-01T00:00:00Z')).build === one.build);
check('fresh data are not another version', (await copy(add('data/manifest.json', ' '))).build === one.build);
const two = await copy(add('js/core/units.js', '\n// changed\n')),
  three = await copy(add('data/universe/' + few[1], 'x'));
check('changed code is another version', two.build !== one.build);
check('a changed file of the Universe is another version', three.build !== one.build);

/* what a browser loads */
let now = one,
  asked = [];
const { base, close, pause } = await serve(rel => {
    asked.push(rel);
    return fs.readFile(path.join(now.d, rel === '.' || rel === './' || rel === '' ? 'index.html' : rel));
  }),
  br = await browser(),
  ctx = await context(br, { serviceWorkers: 'allow', kept: true });
await ctx.addInitScript(() => localStorage.setItem('hb.sw-test', '1'));
const { p, errs } = await open(ctx, base, '#/investigate/graph');
await p.waitForSelector('textarea');
await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
const load = (q = p) =>
    q.evaluate(
      async l => (await Promise.all(l.map(f => fetch('data/universe/' + f).then(r => r.arrayBuffer())))).map(b => b.byteLength),
      few,
    ),
  stored = () =>
    p.evaluate(async () =>
      (await (await caches.open('highbrow-universe-1')).keys()).map(r => r.url).filter(u => u.includes('?v=')),
    ),
  settle = async n => {
    for (let i = 0; i < 40 && (await stored()).length < n; i++) await p.waitForTimeout(100);
    asked = [];
  },
  sky = () => asked.filter(f => f.startsWith('data/universe/'));
const size = await load();
await settle(few.length);
check('the files of the Universe are kept', (await stored()).length === few.length, await stored());
await p.reload();
await p.waitForSelector('textarea');
check('and never asked for again', (await load()).join() === size.join() && !sky().length, sky());
pause(true);
check('nor do they need a connection', (await load().catch(e => [e.message])).join() === size.join());
pause(false);

/* a new version, with two tabs open */
const other = (await open(ctx, base, '#/fusion')).p;
await other.waitForSelector('.askbox');
await p.waitForTimeout(5200);
asked = [];
now = two;
await p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
await p.waitForSelector('#toasts .stay', { timeout: 15000 });
const again = asked.filter(f => !/^(sw\.js|data\/)/.test(f));
check(
  'a new version loads only the page and what has changed',
  again.sort().join() === ['.', 'js/core/units.js'].join() || again.sort().join() === ['./', 'js/core/units.js'].join(),
  again,
);
await Promise.all([p.waitForNavigation({ timeout: 10000 }).catch(() => {}), p.click('#toasts .stay .btn:text-is("Reload")')]);
await p.waitForSelector('textarea', { timeout: 15000 });
check('its files are used', (await p.evaluate(async () => (await fetch('js/core/units.js')).text())).includes('// changed'));
await other.waitForSelector('#toasts .stay, #loading', { timeout: 10000 }).catch(() => {});
await other.waitForTimeout(300);
const told = (await other.innerText('#toasts')).includes('updated in another tab');
check('a tab that is being looked at is told, and not reloaded under the reader', told, await other.innerText('#toasts'));
asked = [];
await load();
check('the Universe is not loaded again after an update either', !sky().length, sky());
// moving on in the other tab finishes the update, so that it never mixes two versions
await Promise.all([
  other.waitForNavigation({ timeout: 10000 }).catch(() => {}),
  other.click('.nav.areas a:text-is("Investigate")'),
]);
await other.waitForSelector('textarea', { timeout: 15000 }).catch(() => {});
check(
  'the next screen there comes from the new version',
  (await other.getAttribute('meta[name=version]', 'content')).startsWith(two.build) && other.url().endsWith('#/investigate'),
  other.url(),
);
await other.close();

/* a file of the Universe that did change */
await p.waitForTimeout(5200);
now = three;
await p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
await p.waitForSelector('#toasts .stay', { timeout: 15000 });
await Promise.all([p.waitForNavigation({ timeout: 10000 }).catch(() => {}), p.click('#toasts .stay .btn:text-is("Reload")')]);
await p.waitForSelector('textarea', { timeout: 15000 });
asked = [];
const then = await load();
check('only the file that changed is loaded', sky().join() === 'data/universe/' + few[1] && then[1] === size[1] + 1, [
  sky(),
  then,
]);
await settle(few.length);
check('its older version is gone', (await stored()).length === few.length, await stored());
check('without errors', !errs.filter(e => !/missing/.test(e)).length, errs);

/* Settings: the version, and a look for a newer one */
await p.waitForTimeout(400);
await p.click('#top button:text-is("Settings")');
await p.waitForSelector('dialog[open]');
check('Settings shows the version', (await p.innerText('dialog')).includes(three.build));
await p.click('dialog button:text-is("Check for a new version")');
await p.waitForSelector('dialog :text("This is the newest version")', { timeout: 8000 }).catch(() => {});
check('and says when it is the newest', (await p.innerText('dialog')).includes('This is the newest version'));
await br.close();
close();
for (const d of dirs) await fs.rm(d, { recursive: true, force: true });
done();
