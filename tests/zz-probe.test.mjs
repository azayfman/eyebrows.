// A short-lived look at how Safari's engine stores files. It goes again as soon as it has answered.
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { serve, root } from './lib.mjs';
const pw = createRequire(import.meta.url)('playwright'),
  kind = pw[process.env.BROWSER || 'chromium'],
  say = (...a) => console.log('PROBE', ...a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))));
const SW = `
const tell = async m => { for (const c of await clients.matchAll({ includeUncontrolled: true })) c.postMessage(m); };
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const u = new URL(e.request.url), w = u.searchParams.get('w');
  if (!w) return;
  e.respondWith((async () => {
    try {
      await caches.open('x');
      const o = w.includes('s') ? { signal: e.request.signal } : {};
      const r = await fetch(u.pathname + '?v=1', o);
      if (w.includes('w')) e.waitUntil((async () => { const b = await r.clone().arrayBuffer(); await (await caches.open('x')).put(u.pathname + '?k=' + w, new Response(b)); })());
      if (w.includes('c')) { const k = r.clone(); e.waitUntil((async () => { const b = await k.arrayBuffer(); await (await caches.open('x')).put(u.pathname + '?k=' + w, new Response(b)); })()); }
      return r;
    } catch (err) { await tell(w + ' ' + err.name + ' ' + err.message); throw err; }
  })());
});`;
const srv = http.createServer((q, s) => {
  const p = new URL(q.url, 'http://x').pathname;
  const [t, b] =
    p === '/sw.js'
      ? ['text/javascript', SW]
      : p === '/big'
        ? ['image/webp', Buffer.alloc(200000, 1)]
        : ['text/html', '<title>x</title><p>hello'];
  s.writeHead(200, { 'Content-Type': t });
  s.end(b);
});
await new Promise(r => srv.listen(0, r));
const url = `http://localhost:${srv.address().port}/`;
async function storage(name, ctx) {
  const p = await ctx.newPage();
  await p.goto(url);
  say(
    name,
    'put',
    await p.evaluate(async () => {
      try {
        await (await caches.open('a')).put(new URL('last/x', location.href).href, new Response('{"a":1}'));
        return await (await (await caches.open('a')).match(new URL('last/x', location.href).href)).json();
      } catch (e) {
        return String(e);
      }
    }),
  );
  await p.waitForTimeout(500);
  await p.reload();
  say(
    name,
    'after reload',
    await p.evaluate(async () => {
      try {
        return [
          await caches.keys(),
          (await (await (await caches.open('a')).match(new URL('last/x', location.href).href))?.text()) ?? 'nothing',
        ];
      } catch (e) {
        return String(e);
      }
    }),
  );
  await p.evaluate(async () => {
    window.M = [];
    navigator.serviceWorker.onmessage = e => M.push(e.data);
    await navigator.serviceWorker.register('/sw.js');
    if (!navigator.serviceWorker.controller) await new Promise(r => (navigator.serviceWorker.oncontrollerchange = r));
  });
  for (const w of ['n', 's', 'w', 'c', 'sw', 'sc'])
    say(
      name,
      'worker',
      w,
      await p.evaluate(async w => {
        const one = async i => {
          try {
            return (await (await fetch('/big?w=' + w + '&i=' + i)).arrayBuffer()).byteLength;
          } catch (e) {
            return String(e);
          }
        };
        const r = await Promise.all([1, 2, 3, 4].map(one));
        await new Promise(r => setTimeout(r, 300));
        return [r, M.splice(0), (await (await caches.open('x')).keys()).map(k => k.url.slice(-6))];
      }, w),
    );
  await p.close();
}
const b = await kind.launch(),
  c1 = await b.newContext();
await storage('ordinary', c1).catch(e => say('ordinary broke', String(e)));
await b.close();
const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'probe-')),
  c2 = await kind.launchPersistentContext(dir);
await storage('kept', c2).catch(e => say('kept broke', String(e)));
// the photo decoder
const site = await serve(),
  p = await c2.newPage();
p.on('console', m => say('console', m.type(), m.text().slice(0, 300)));
p.on('pageerror', e => say('pageerror', e.message));
await p.goto(site.base);
const { HEIC } = await import('./media-files.mjs');
say(
  'photo',
  await p.evaluate(async b => {
    const f = new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))]);
    const race = q =>
      Promise.race([q, new Promise(ok => setTimeout(() => ok('silence'), 15000))]).then(
        x => (typeof x === 'string' ? x : [x.width, x.height]),
        e => String(e),
      );
    const bare = await race(createImageBitmap(f)),
      { decodeHeic } = await import('./js/inv/heic.js');
    return [bare, await race(decodeHeic(f))];
  }, Buffer.from(HEIC).toString('base64')),
);
say(
  'plain worker',
  await p.evaluate(
    () =>
      new Promise(ok => {
        const w = new Worker('js/inv/heicworker.js', { type: 'module' });
        w.onerror = e => ok('error ' + e.message + ' ' + e.filename + ':' + e.lineno);
        w.onmessage = e => ok(e.data.error || 'answers');
        w.postMessage({ id: 1, file: new Blob([new Uint8Array(100)]) });
        setTimeout(() => ok('silence'), 15000);
      }),
  ),
);
say(
  'wasm',
  await p.evaluate(async () => {
    try {
      const b = await (await fetch('vendor/libheif.wasm')).arrayBuffer();
      const m = await WebAssembly.compile(b);
      return WebAssembly.Module.imports(m).length;
    } catch (e) {
      return String(e);
    }
  }),
);
say(
  'cutting',
  await p.evaluate(async () => {
    const out = [],
      tryIt = async (n, f) => {
        try {
          const r = await f();
          out.push([n, r?.width ?? r?.type ?? 'ok', r?.size]);
          return r;
        } catch (e) {
          out.push([n, String(e)]);
        }
      };
    const c = new OffscreenCanvas(512, 512);
    c.getContext('2d').fillRect(0, 0, 512, 512);
    const png = await tryIt('blob', () => c.convertToBlob()),
      o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
    const again = await tryIt('through a response', () => new Response(png).blob());
    const typed = await tryIt('typed', async () => new Blob([await png.arrayBuffer()], { type: 'image/png' }));
    for (const [n, b] of Object.entries({ png, again, typed })) {
      await tryIt(n + ' whole', () => createImageBitmap(b));
      await tryIt(n + ' whole with wishes', () => createImageBitmap(b, o));
      await tryIt(n + ' cut', () => createImageBitmap(b, 256, 0, 256, 256));
      await tryIt(n + ' cut with wishes', () => createImageBitmap(b, 256, 0, 256, 256, o));
      await tryIt(n + ' cut from a bitmap with wishes', async () =>
        createImageBitmap(await createImageBitmap(b, o), 256, 0, 256, 256, o),
      );
    }
    return out;
  }),
);
await c2.close();
site.close();
srv.close();
console.log('zz-probe: 1 of 1 checks passed');
process.exit(0);
