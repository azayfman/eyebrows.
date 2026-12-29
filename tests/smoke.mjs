// Opens every screen with all outside sources switched off, and checks that nothing crashes.
// Run: npm i --no-save playwright && npx playwright install chromium && node tests/smoke.mjs
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import relay from '../relay/worker.js';
const { chromium } = createRequire(import.meta.url)('playwright'),
  root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0,
  n = 0;
const check = (name, ok, more = '') => {
  n++;
  if (!ok) {
    bad++;
    console.log('FAIL', name, more);
  }
};
/* the relay fetches only what is on its list */
const real = globalThis.fetch;
let asked = [];
globalThis.fetch = async u => {
  asked.push(String(u));
  return new Response('{}', { status: 200 });
};
const rq = (url, origin = 'http://localhost:8123', method = 'GET') =>
  relay.fetch(new Request('https://relay.test/?url=' + encodeURIComponent(url), { method, headers: { Origin: origin } }));
check('relay: listed source', (await rq('https://api.adsb.lol/v2/mil')).status === 200);
check('relay: asked once', asked.length === 1);
for (const u of [
  'https://example.org/',
  'http://api.adsb.lol/v2/mil',
  'https://api.adsb.lol/admin',
  'https://api.adsb.lol.evil.test/v2/mil',
  'https://api.adsb.lol:8443/v2/mil',
  'https://user@api.adsb.lol/v2/mil',
  'https://169.254.169.254/',
  'https://constructor/',
  'not a url',
])
  check('relay refuses ' + u, (await rq(u)).status >= 400);
check('relay: other site', (await rq('https://api.adsb.lol/v2/mil', 'https://evil.test')).status === 403);
check('relay: no POST', (await rq('https://api.adsb.lol/v2/mil', undefined, 'POST')).status === 405);
check('relay: nothing else was fetched', asked.length === 1);
globalThis.fetch = real;
/* the site, served under a sub-folder as GitHub Pages does */
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};
const srv = http.createServer(async (q, s) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (!p.startsWith('/site/')) {
    s.writeHead(404);
    return s.end();
  }
  const f = path.join(root, path.normalize(p.slice(5)).replace(/\/$/, '/index.html'));
  try {
    const b = await fs.readFile(f);
    s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    s.end(b);
  } catch {
    s.writeHead(404);
    s.end();
  }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = `http://localhost:${srv.address().port}/site/`;
const br = await chromium.launch(),
  ctx = await br.newContext({ viewport: { width: 1360, height: 820 } });
await ctx.route(
  u => u.hostname !== 'localhost',
  r => r.abort(),
);
const open = async hash => {
  const p = await ctx.newPage(),
    errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => {
    if (r.status() === 404 && !/data\/cells/.test(r.url())) errs.push('missing ' + r.url());
  });
  await p.goto(base + hash);
  return { p, errs };
};
const routes = [
  ...['world', 'surveillance', 'internet', 'earth', 'economy', 'environment', 'government', 'humanitarian'].map(x => [
    '#/map/' + x,
    'Layers',
  ]),
  ['#/astro', ''],
  ['#/fusion', 'Fusion Center'],
  ...[
    'case',
    'graph',
    'identity',
    'network',
    'socmint',
    'geoint',
    'media',
    'corporate',
    'threat',
    'newsint',
    'marint',
    'airint',
    'evidence',
  ].map(x => ['#/investigate/' + x, '']),
];
const queue = [...routes];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const [r, text] = queue.shift(),
        { p, errs } = await open(r);
      try {
        await p.waitForSelector('#view .panel', { timeout: 20000 });
        await p.waitForTimeout(900);
        const t = await p.innerText('#view');
        check(r + ' has content', t.length > 60 && (!text || t.includes(text)), t.slice(0, 80));
        check(r + ' fits the width', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      } catch (e) {
        check(r, false, e.message.split('\n')[0]);
      }
      check(r + ' without errors', !errs.length, errs.slice(0, 3).join(' | '));
      await p.close();
    }
  }),
);
/* graph, evidence and hostile text */
{
  const { p, errs } = await open('#/investigate/graph');
  await p.waitForSelector('textarea');
  await p.fill('textarea', 'example.org\n8.8.8.8\n<img src=x onerror=window.pwned=1>');
  await p.click('button:text-is("Add")');
  await p.waitForTimeout(700);
  const r = await p.evaluate(async () => {
    const { M } = await import('./js/inv/model.js');
    return { kinds: M.c.nodes.map(x => x.kind), pwned: !!window.pwned };
  });
  check(
    'graph: three items, kinds worked out',
    r.kinds.length === 3 && r.kinds[0] === 'domain' && r.kinds[1] === 'ip',
    JSON.stringify(r),
  );
  check('graph: text stays text', !r.pwned);
  await p.click('button:text-is("Undo")');
  check('graph: undo', (await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.length)) === 0);
  await p.click('button:text-is("Redo")');
  check('graph: redo', (await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.length)) === 3);
  await p.waitForTimeout(1500);
  await p.reload();
  await p.waitForSelector('textarea');
  await p.waitForTimeout(700);
  check('graph: saved over a reload', (await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.length)) === 3);
  await p.evaluate(() => {
    location.hash = '#/investigate/case';
  });
  await p.click('button[role=tab]:text-is("Report")');
  await p.waitForSelector('.report');
  check(
    'report lists the item',
    (await p.innerText('.report')).includes('example.org') && !(await p.evaluate(() => window.pwned)),
  );
  await p.evaluate(() => {
    location.hash = '#/investigate/evidence';
  });
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.drop:visible')]);
  await fc.setFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('abc') });
  await p
    .waitForSelector('text=ba7816bf8f01cfea', { timeout: 5000 })
    .then(() => check('evidence: fingerprint of “abc”', true))
    .catch(() => check('evidence: fingerprint of “abc”', false));
  check('graph and evidence without errors', !errs.length, errs.join(' | '));
  await p.close();
}
/* phone */
{
  const c = await br.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
  await c.route(
    u => u.hostname !== 'localhost',
    r => r.abort(),
  );
  for (const r of ['#/map/world', '#/investigate/graph', '#/fusion', '#/astro']) {
    const p = await c.newPage();
    await p.goto(base + r);
    await p.waitForSelector('#view .panel', { state: 'attached', timeout: 20000 });
    await p.waitForTimeout(600);
    check(
      'phone ' + r + ' fits the width',
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      await p.evaluate(() => document.documentElement.scrollWidth),
    );
    if (r.includes('investigate'))
      check(
        'phone: Investigate tabs can be seen',
        await p.evaluate(() => document.querySelector('.subbar .tabs').clientWidth > 300),
      );
    await p.close();
  }
}
/* phone: every main picture area has real height, and nothing sits on top of the Deep space gallery */
{
  const c = await br.newContext({ viewport: { width: 390, height: 660 }, isMobile: true, hasTouch: true });
  await c.route(
    u => u.hostname !== 'localhost',
    r => r.abort(),
  );
  await Promise.all(
    [
      ['#/investigate/geoint', '.gwrap .maplibregl-map'],
      ['#/investigate/graph', '.gcan canvas'],
      ['#/astro', '.sky canvas'],
    ].map(async ([r, q]) => {
      const p = await c.newPage();
      await p.goto(base + r);
      await p.waitForSelector(q, { state: 'attached', timeout: 20000 });
      await p.waitForTimeout(800);
      const tall = await p.evaluate(q => document.querySelector(q).getBoundingClientRect().height, q);
      check(`phone ${r} picture has height`, tall > 200, tall);
      if (r === '#/astro') {
        await p.tap('button:text-is("Deep space")');
        await p.waitForTimeout(500);
        const [bar, gal] = await p.evaluate(() =>
          ['.viewtabs', '.gall'].map(s => {
            const b = document.querySelector(s).getBoundingClientRect();
            return { top: b.top, bottom: b.bottom, h: b.height };
          }),
        );
        check(
          'phone: Deep space gallery sits below its buttons',
          gal.h > 200 && bar.bottom <= gal.top + 1,
          JSON.stringify([bar, gal]),
        );
      }
      await p.close();
    }),
  );
}
await br.close();
srv.close();
console.log(`${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
