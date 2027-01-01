// What a first visit stores on the device, and that other sites of the same address keep what is theirs.
import fs from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { stamp } from '../scripts/stamp.mjs';
import { serve, browser, context, open, checks, root, SLOW } from './lib.mjs';
const { check, done } = checks('stores'),
  d = await fs.mkdtemp(path.join(os.tmpdir(), 'highbrow-'));
for (const f of ['index.html', 'sw.js', 'app.webmanifest', 'assets', 'css', 'js', 'vendor'])
  await fs.cp(path.join(root, f), path.join(d, f), { recursive: true, dereference: true });
await fs.mkdir(path.join(d, 'data'));
await fs.writeFile(path.join(d, 'data/manifest.json'), '{}');
stamp(d, '2026-12-31T21:00:00Z');

let asked = [];
const { base, close, pause } = await serve(rel => {
    asked.push(rel);
    return fs.readFile(path.join(d, rel === '.' || rel === './' || rel === '' ? 'index.html' : rel));
  }),
  br = await browser(),
  ctx = await context(br, { serviceWorkers: 'allow', kept: true }),
  other = new URL('/other-site/', base).href;

/* stores of another site of the same address, and one that an early version of this site shared with it */
const before = await ctx.newPage();
await before.goto(base + 'css/app.css'); // something that every browser shows instead of saving it
await before.evaluate(
  async ([base, other]) => {
    const put = async (name, ...urls) => {
      const c = await caches.open(name);
      for (const u of urls) await c.put(u, new Response('from ' + u));
    };
    await put('shell-of-another', other + 'page.html');
    await put('shell-old', base + 'js/gone.js');
    await put('highbrow-shell-older', base + 'js/gone.js');
    await put('data-1', other + 'list.json', base + 'data/c2.json?v=1');
  },
  [base, other],
);
await before.close();

await ctx.addInitScript(() => {
  localStorage.setItem('hb.sw-test', '1');
  window.SENT = [];
  const send = ServiceWorker.prototype.postMessage;
  ServiceWorker.prototype.postMessage = function (m) {
    window.SENT.push(m);
    return send.call(this, m);
  };
});
asked = [];
const { p, errs } = await open(ctx, base, '#/investigate/graph');
await p.waitForSelector('textarea');
await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 * SLOW });
const stored = f =>
    p
      .waitForFunction(async f => !!(await caches.match(new URL(f, location.href).href)), f, { timeout: 20000 * SLOW })
      .then(
        () => true,
        () => false,
      ),
  has = f => p.evaluate(async f => !!(await caches.match(new URL(f, location.href).href)), f);
check('larger libraries follow a little later', (await stored('vendor/tz-lookup.js')) && (await stored('js/core/regions.js')));
const fonts = await fs.readdir(path.join(root, 'vendor/fonts')),
  missing = [];
for (const f of fonts) if (!(await has('vendor/fonts/' + f))) missing.push(f);
check('the letters are stored with the first visit', fonts.length === 7 && !missing.length, missing);
check(
  'what many never open is not loaded ahead: the Universe, Claude, video and photos of an iPhone’s own kind',
  !asked.some(f => /^js\/universe\/engine|^vendor\/(three|hls|libheif|anthropic|tesseract|zxing)/.test(f)),
  asked.filter(f => /universe|^vendor\/(three|hls|libheif|anthropic|tesseract|zxing)/.test(f)),
);
const names = await p.evaluate(async () => {
  const out = {};
  for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).map(r => r.url);
  return out;
});
check(
  'another site keeps its stores',
  names['shell-of-another']?.join() === other + 'page.html' && names['data-1']?.join() === other + 'list.json',
  [names['shell-of-another'], names['data-1']],
);
check(
  'our own all carry our name, and those of earlier versions are gone',
  Object.keys(names).every(k => /^highbrow-/.test(k) || ['shell-of-another', 'data-1'].includes(k)) &&
    !names['highbrow-shell-older'] &&
    names['highbrow-data-1'].includes(base + 'data/c2.json?v=1'),
  Object.keys(names),
);

/* somebody who has opened the Universe gets all of it */
await p.evaluate(() => fetch('js/universe/engine.js').then(r => r.text()));
await stored('js/universe/engine.js');
await p.reload();
await p.waitForSelector('textarea');
check(
  'once the Universe was opened, all of its program is stored',
  (await stored('js/universe/space.js')) && (await stored('vendor/three.mjs')),
);
pause(true);
await p.reload();
check(
  'without a connection the letters are the usual ones',
  await p
    .waitForFunction(() => document.fonts.check('600 14px Saira') && document.fonts.check('14px Plex'), null, {
      timeout: 20000 * SLOW,
    })
    .then(
      () => true,
      () => false,
    ),
);
pause(false);

/* Save data */
await p.reload();
await p.waitForSelector('textarea');
await p.waitForFunction(() => window.SENT.includes('later'), null, { timeout: 20000 * SLOW }).catch(() => {});
check('the page asks for the larger ones', (await p.evaluate(() => window.SENT)).includes('later'));
await p.evaluate(() => localStorage.setItem('hb.saver', 'true'));
await p.reload();
await p.waitForSelector('textarea');
await p.waitForFunction(() => window.SENT.length, null, { timeout: 20000 * SLOW }).catch(() => {});
await p.waitForTimeout(300);
const sent = await p.evaluate(() => window.SENT);
check('but not with “Save data”', sent.length > 0 && !sent.includes('later'), sent);
check('without errors', !errs.filter(e => !/missing/.test(e)).length, errs);

/* Nothing is loaded twice on a first visit. Playwright's way of answering for other sites switches the browser's own store of files
   off, so here they are simply out of reach, and the files say how long they may be kept, as on GitHub Pages. */
const TYPES = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
  },
  twice = [],
  srv = http.createServer(async (q, s) => {
    const rel = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html';
    twice.push(rel);
    const b = await fs.readFile(path.join(d, rel)).catch(() => null);
    s.writeHead(b ? 200 : 404, {
      'Content-Type': TYPES[path.extname(rel)] || 'application/octet-stream',
      'Cache-Control': 'max-age=600',
      ETag: '"1"',
    });
    s.end(b);
  });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
// A test window of Safari's engine has no store of files at all; only one with a folder of its own has it, as an iPhone does
const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'highbrow-')),
  out = { proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost' } },
  plain =
    process.env.BROWSER === 'webkit'
      ? await createRequire(import.meta.url)('playwright').webkit.launchPersistentContext(folder, out)
      : await br.newContext(out);
await plain.addInitScript(() => (localStorage.setItem('hb.sw-test', '1'), localStorage.setItem('hb.met', '1')));
const q = await plain.newPage();
await q.goto(`http://localhost:${srv.address().port}/#/investigate/graph`);
await q.waitForSelector('textarea');
// counted from here and not with caches.match in the page: in Chrome that holds up a worker that is filling its store
for (let i = 0; i < 60 * SLOW && !twice.includes('vendor/tz-lookup.js'); i++) await q.waitForTimeout(500);
// the name card of the app (1 KB) is asked for by the browser itself, in Safari's engine past its own store
const again = twice.filter((f, i) => twice.indexOf(f) !== i && !/^(index\.html|sw\.js|app\.webmanifest|data\/.*)$/.test(f));
check('nothing is loaded twice on a first visit', twice.includes('vendor/tz-lookup.js') && !again.length, again);
await plain.close();
await fs.rm(folder, { recursive: true, force: true });
srv.closeAllConnections();
srv.close();
await br.close();
close();
await fs.rm(d, { recursive: true, force: true });
done();
