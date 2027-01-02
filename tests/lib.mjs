// Shared by every test file: a small web server, a browser with all outside sites switched off, and a list of checks.
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gz': 'application/octet-stream',
};
/*
 * The clock. A test must give the same answer on any day, also when the files in data/ have grown old. DAYS_AHEAD=60 runs everything
 * as if it were 60 days later, on this side and in the pages; a job on GitHub does that every week (.github/workflows/checks.yml).
 */
const setClock = by => {
  const real = Date,
    was = real.now.bind(real);
  let now = () => was() + by; // a test may put its own in its place
  globalThis.Date = new Proxy(real, {
    construct: (D, a, as) => Reflect.construct(D, a.length ? a : [now()], as),
    apply: () => String(new real(now())),
    get: (D, k) => (k === 'now' ? now : Reflect.get(D, k)),
    set: (D, k, v) => (k === 'now' ? !!(now = v) : Reflect.set(D, k, v)),
  });
};
const realNow = Date.now(),
  ahead = (+process.env.DAYS_AHEAD || 0) * 864e5;
if (ahead) setClock(ahead);
/**
 * GitHub's machines have no graphics card and run several browsers at once, so what takes a second elsewhere can take many there.
 * Times that a test allows, for something to happen or for how long it takes, are multiplied by this.
 */
export const SLOW = process.env.CI ? 4 : 1;
/** Collects results. Call done() last: it prints the failures and a total, and sets the exit code. */
export function checks(name) {
  let n = 0,
    told = false;
  const bad = [],
    last = [],
    from = performance.now();
  // a file that breaks off still says what had failed before
  process.on('exit', () => told || bad.forEach(b => console.log(b)));
  // and one that waits for ever, which tests/run.mjs stops, where that was. Jobs run side by side, so the last few are told, with their time
  process.once('SIGTERM', () => {
    console.log(`${name}: ${n} checks were made, the last ones: ${last.join(' | ') || 'none'}`);
    process.exit(1);
  });
  return {
    check(what, ok, more = '') {
      n++;
      last.push(`${((performance.now() - from) / 1e3).toFixed(0)} s ${what}`);
      if (last.length > 8) last.shift();
      if (!ok) bad.push(`FAIL ${name}: ${what} ${typeof more === 'string' ? more : JSON.stringify(more)}`.trimEnd());
      return !!ok;
    },
    done() {
      told = true;
      bad.forEach(b => console.log(b));
      console.log(`${name}: ${n - bad.length} of ${n} checks passed`);
      process.exitCode = bad.length ? 1 : 0;
    },
  };
}
/** Serves the site under a sub-folder, as GitHub Pages does. change(path) may return a replacement body for a file. */
export async function serve(change = () => undefined) {
  let away = false;
  const srv = http.createServer(async (q, s) => {
    if (away) return q.socket.destroy();
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (!p.startsWith('/site/')) {
      s.writeHead(404);
      return s.end();
    }
    const rel = path.normalize(p.slice(6)).replace(/^(\.\.\/)+/, ''),
      f = path.join(root, rel === '.' || rel === './' || rel === '' ? 'index.html' : rel);
    try {
      const b = (await change(rel)) ?? (await fs.readFile(f));
      s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      s.end(b);
    } catch {
      s.writeHead(404);
      s.end();
    }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return {
    base: `http://localhost:${srv.address().port}/site/`,
    close: () => srv.close(),
    /** true: no request gets an answer any more */
    pause: on => (away = on),
  };
}
/**
 * Starts a browser. BROWSER=webkit or firefox picks another engine where it is installed. maps: the test draws maps.
 * On a machine without a graphics card Firefox does that only when it is told that the processor may, and only on a screen
 * (xvfb-run pretends one). Everything else runs better there without a screen.
 */
export async function browser({ maps = false } = {}) {
  const pw = createRequire(import.meta.url)('playwright'),
    name = process.env.BROWSER || 'chromium';
  if (name !== 'firefox') return pw[name].launch();
  return pw.firefox.launch({
    headless: !(maps && process.env.DISPLAY),
    firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.forbid-software': false },
  });
}
/* Short messages leave the screen after a few seconds, and a slow machine may not look in time. So the page keeps what they said. */
const noteToasts = () => {
  window.TOLD = [];
  new MutationObserver(l => {
    for (const m of l) if (m.target.id === 'toasts') for (const n of m.addedNodes) window.TOLD.push(n.textContent);
  }).observe(document, { childList: true, subtree: true });
};
/** All short messages since the page was opened, the newest last. */
export const told = p => p.evaluate(() => window.TOLD.join('\n'));
/** A test window of Safari's engine forgets the store of files with every reload. Only one with a folder of its own keeps it, as an iPhone does. */
async function keeper(br, opts) {
  if (process.env.BROWSER !== 'webkit') return br.newContext(opts);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'highbrow-')),
    ctx = await createRequire(import.meta.url)('playwright').webkit.launchPersistentContext(dir, opts),
    close = br.close.bind(br);
  br.close = async () => {
    await ctx.close();
    await fs.rm(dir, { recursive: true, force: true });
    await close();
  };
  return ctx;
}
/**
 * A browser window with every outside site switched off. answers: { 'part of an address': body or (url, request) => body }
 * stands in for a source; a body can be an object (sent as JSON), a string, or { status, body, contentType, headers }.
 * clock: the moment (a date) at which its pages begin, for what depends on the age of a file in the repository.
 * first: this is somebody's very first visit, who is welcomed; all others have been here before.
 * kept: the test looks at what stays on the device after a reload.
 */
export async function context(br, { answers = {}, clock, first = false, kept, ...opts } = {}) {
  const ctx = await (kept ? keeper : (b, o) => b.newContext(o))(br, { viewport: { width: 1360, height: 820 }, ...opts }),
    by = clock ? +new Date(clock) - realNow : ahead;
  if (by) await ctx.addInitScript(setClock, by);
  if (!first)
    await ctx.addInitScript(() => {
      try {
        localStorage['hb.met'] ??= '1';
      } catch {
        // a frame without a place of its own to store things
      }
    });
  await ctx.addInitScript(noteToasts);
  ctx.setDefaultTimeout(30e3 * (SLOW > 1 ? 3 : 1));
  await ctx.route(
    // what a page keeps in its own memory (blob:) is not a site: Safari's engine asks about that too
    u => u.hostname !== 'localhost' && u.protocol !== 'blob:',
    async r => {
      const url = r.request().url(),
        k = Object.keys(answers).find(k => url.includes(k));
      if (!k) return r.abort();
      let b = answers[k];
      if (typeof b === 'function') b = await b(url, r.request());
      if (b == null) return r.abort();
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (b.status || b.contentType) return r.fulfill({ ...b, headers: { ...cors, ...b.headers } });
      return r.fulfill({
        status: 200,
        headers: cors,
        contentType: typeof b === 'string' ? 'text/plain' : 'application/json',
        body: typeof b === 'string' ? b : JSON.stringify(b),
      });
    },
  );
  return ctx;
}
/**
 * Runs jobs side by side: all at once on a computer with room, fewer on GitHub's small machines, which draw maps slowly.
 * JOBS=1/3 runs only every third of them: tests/run.mjs deals the longest files out in pieces. most: so many at once, also there.
 */
export async function together(jobs, failed, most = jobs.length) {
  const [piece, of] = (process.env.JOBS || '1/1').split('/').map(Number),
    queue = jobs.filter((_, i) => i % of === piece - 1);
  await Promise.all(
    Array.from({ length: !process.env.CI ? most : Math.min(most, process.env.BROWSER === 'firefox' ? 1 : 3) }, async () => {
      while (queue.length) await queue.shift()().catch(failed);
    }),
  );
}
/** Waits until f gives something in the page, and gives that. f may be async: p.waitForFunction takes the promise itself for a yes. */
export async function until(p, f, x, ms = 30000 * SLOW) {
  for (const end = Date.now() + ms; ;) {
    const r = await p.evaluate(f, x);
    if (r) return r;
    if (Date.now() > end) throw new Error('waited in vain for ' + f);
    await new Promise(ok => setTimeout(ok, 60));
  }
}
/** Notes what each press in the page met, for the words of a check that fails: a button may have moved away under it. Gives a function for them. */
export async function presses(p) {
  await p.evaluate(() => {
    const met = (window.met = []);
    for (const t of ['pointerdown', 'click'])
      document.addEventListener(t, e => met.push(`${t} ${e.target.localName} ${(e.target.textContent || '').slice(0, 20)} ${Math.round(e.clientY)}`), true); // prettier-ignore
    addEventListener('hashchange', () => met.push(location.hash.slice(0, 24)));
  });
  return () => p.evaluate(() => window.met.slice(-6));
}
/** Only Chromium can be told to act like a finger that stays down. */
export const chromium = (process.env.BROWSER || 'chromium') === 'chromium';
/** Opens a screen and notes every page error and missing file. */
export async function open(ctx, base, hash = '') {
  const p = await ctx.newPage(),
    errs = [];
  p.on('pageerror', e => errs.push(`${e.message} ${(e.stack || '').split('\n').slice(1, 4).join(' ')}`));
  p.on('console', m => {
    if (/Content Security Policy/i.test(m.text())) errs.push('blocked by the page rules: ' + m.text().slice(0, 200));
    // three.js only writes it down, and the thing is simply missing in the picture
    if (/Shader Error[^]*ERROR: /.test(m.text())) errs.push('a shader is wrong: ' + /ERROR: [^]{0,300}/.exec(m.text())[0]);
  });
  p.on('response', r => {
    if (r.status() === 404 && !/data\/(cells|surv)\//.test(r.url())) errs.push('missing ' + r.url());
  });
  await p.goto(base + hash);
  return { p, errs };
}
/** Whether no figure in a text is finer than three digits: "260,000 light years" is rough, "260,925 light years" is not. */
export const rough = text =>
  (text.match(/\d[\d,]*(\.\d+)?/g) || []).every(n => n.replaceAll(',', '').replace(/^(\d+)$/, v => v.replace(/0+$/, '')).replace('.', '').replace(/^0+/, '').length <= 3); // prettier-ignore
export const phone = { viewport: { width: 390, height: 660 }, isMobile: true, hasTouch: true };
