// How the universe spares the line, the battery and the memory: what it fetches when, how often it draws, how sharp, and that it lets go.
import { browser, checks, chromium, context, open, phone, serve, together } from './lib.mjs';
import { hopeless, makePace } from '../js/universe/pace.js';
import { loader } from '../js/universe/files.js';
import { guess, learn, mayRise, room } from '../js/universe/level.js';
const { check, done } = checks('universe-speed');

/* ---- sharpness, with a clock of our own ---- */
/** screen: milliseconds between two of its beats. work(sharp): how long a picture takes. */
function watch(p, from, many, screen, work) {
  let t = from,
    least = 1;
  for (let n = 0; n < many;) {
    const learning = p.counting;
    p.tick(t, !learning, true);
    if (!learning) n++;
    t += Math.max(1, Math.ceil((learning ? 0 : work(p.sharp)) / screen - 1e-6)) * screen;
    least = Math.min(least, p.sharp);
  }
  return { t, least };
}
{
  const p = makePace(),
    { t } = watch(p, 1000, 210, 15, () => 45);
  watch(p, t, 400, 1000 / 60, () => 1);
  check('after a slow stretch the picture is as sharp as before at 60 pictures a second', p.sharp === 1, p.sharp);
  const low = makePace();
  check(
    'a phone that saves power, with 30 beats a second, keeps the sharp picture',
    watch(low, 0, 600, 1000 / 30, () => 5).least === 1,
  );
  const weak = makePace(),
    slow = watch(weak, 0, 600, 1000 / 60, s => 45 * s * s);
  check('a chip that is too slow for all pixels gets fewer', weak.sharp < 0.75 && !weak.poor, weak.sharp);
  watch(weak, slow.t, 900, 1000 / 60, s => 12 * s * s);
  check('and all of them again in an easier place', weak.sharp === 1, weak.sharp);
  const poor = makePace();
  watch(poor, 0, 900, 1000 / 60, s => 200 * s * s);
  check('one that is too slow even then is told apart, so that a lower level follows', poor.poor && poor.sharp === 0.5);
  const loaded = makePace();
  for (let i = 0, t = 0; i < 400; i++) loaded.tick((t += loaded.counting ? [17, 50, 33][i % 3] : 40), !loaded.counting, true);
  check('the rhythm of the screen is found on a busy device too, which misses some beats', loaded.beat() < 20, loaded.beat());
  poor.excuse();
  check('unless everything was only being unpacked', !poor.poor);
  const busy = makePace();
  for (let i = 0, t = 0; i < 300; i++) busy.tick((t += 80), true, true, false);
  check('nothing is judged while files are being unpacked', busy.sharp === 1);
  // where fewer pixels do not help, only less detail does
  for (const [name, work] of [
    ['430 ms for a picture', () => 430],
    ['two seconds', () => 2000],
    ['100 ms that have nothing to do with the pixels, and 20 that do', s => 100 + 20 * s * s],
    ['50 ms whatever the pixels', () => 50],
  ]) {
    const p = makePace();
    let t = 0;
    while (!p.poor && t < 120e3) ({ t } = watch(p, t, 5, 1000 / 60, work));
    check(`${name}: a lower level follows within two minutes, and no pixel is taken away for nothing`, p.poor && p.sharp >= 0.5, [
      t,
      p.sharp,
    ]);
  }
  const fixed = makePace();
  watch(fixed, 0, 2000, 1000 / 60, () => 32);
  check('30 pictures a second are no reason to take detail away', !fixed.poor && fixed.sharp === 1, [fixed.poor, fixed.sharp]);
  const halting = makePace();
  for (let i = 0, t = 0; i < 2000; i++) halting.tick((t += i % 30 ? 1000 / 60 : 3000), !halting.counting, true);
  check('nor is a long pause now and then', !halting.poor && halting.sharp === 1, [halting.poor, halting.sharp]);
}
check('100 ms at full sharpness may still do with fewer pixels, 120 ms cannot', !hopeless(100, 1) && hopeless(120, 1));
check('at half the sharpness 30 ms are too much', hopeless(30, 0.5) && !hopeless(25, 0.5));

/* ---- the level to begin with ---- */
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, String(v)),
    removeItem: k => void store.delete(k),
  },
});
check(
  'an ordinary computer begins in the middle, a strong chip at the top, a phone never',
  guess('Intel(R) UHD Graphics 620', { phone: false, cores: 8 }) === 'medium' &&
    guess('NVIDIA GeForce RTX 3060', { phone: false, cores: 8 }) === 'high' &&
    guess('Apple GPU', { phone: true, cores: 6 }) === 'medium',
);
learn('Some chip', 'low', true);
check('a device that was too slow begins lower the next time, a phone too', guess('Some chip', { phone: true }) === 'low');
check('and tries no more for a week', !mayRise('Some chip') && mayRise('Another chip'));
store.set('hb.universe.device', JSON.stringify({ chip: 'Some chip', level: 'low', slow: Date.now() - 8 * 864e5 }));
check('but not for ever, as it may have been a bad day', mayRise('Some chip'));
store.clear();
check('one level more only where it would still be quick', room(3, 'medium', 'high', 1) && !room(12, 'medium', 'high', 2));
check('a phone that had a bad week gets its usual detail back', room(4, 'low', 'medium', 3) && !room(9, 'low', 'medium', 3));

/* ---- the order of the files ---- */
{
  const real = globalThis.fetch,
    asked = [],
    name = u => String(u).split('data/universe/')[1];
  globalThis.fetch = (u, { signal, priority }) =>
    new Promise((ok, no) => {
      asked.push({ name: name(u), priority, end: () => ok(new Response('{}')) });
      signal.addEventListener('abort', () => no(new Error('stopped')));
    });
  const tick = () => new Promise(r => setTimeout(r, 5)),
    names = () => asked.map(x => x.name).join(' '),
    F = loader(),
    got = [];
  for (const [p, rank] of [
    ['big1', 'later'],
    ['big2', 'later'],
    ['big3', 'later'],
    ['first', 'next'],
  ])
    F.load(p, 'json', rank).then(() => got.push(p));
  await tick();
  check('catalogues wait for the first picture', names() === 'first', names());
  asked[0].end();
  await tick();
  F.open();
  await tick();
  check('then they come, two at a time', names() === 'first big1 big2' && asked[1].priority === 'low', names());
  F.load('mars', 'json', 'now').then(() => got.push('mars'));
  await tick();
  check(
    'the map of what one looks at has the line for itself',
    asked.at(-1).name === 'mars' && asked.at(-1).priority === 'high' && F.state.busy.join() === 'mars',
    F.state,
  );
  F.load('layer', 'json').then(() => got.push('layer'));
  F.turn(() => Promise.resolve(got.push('turn')), 'later');
  await tick();
  check('and nothing else begins meanwhile', asked.at(-1).name === 'mars', names());
  F.pause(true);
  await tick();
  const n = asked.length;
  F.load('more', 'json').then(() => got.push('more'));
  F.load('web', 'json', 'soon').then(() => got.push('web'));
  await tick();
  check('nothing is fetched while nobody looks', asked.length === n && !F.state.busy.length, F.state);
  F.pause(false);
  for (let i = 0; i < 12; i++) {
    await tick();
    asked.forEach(x => x.end());
  }
  const order = asked.slice(n).map(x => x.name);
  check(
    'what one flies to comes before the other catalogues',
    order.indexOf('web') > order.indexOf('more') && order.indexOf('web') < order.indexOf('big1'),
    order,
  );
  check(
    'and afterwards everything arrives',
    got.sort().join() === 'big1,big2,big3,first,layer,mars,more,turn,web' && F.due === F.done,
    got,
  );
  globalThis.fetch = real;
}

/* ---- in the browser ---- */
const site = await serve(),
  br = await browser({ maps: true }),
  SPACE = 'canvas.space',
  uni = (p, f, x) =>
    p.evaluate(
      ([c, x]) => new Function('U', 'x', `return (${c})(U, x)`)(document.querySelector('canvas.space').universe, x),
      [String(f), x],
    ),
  frames = p => p.evaluate(s => +document.querySelector(s).dataset.frames, SPACE),
  /** Without a graphics chip a picture takes long. Here only how often one is drawn counts. */
  blind = p => uni(p, U => void (U.renderer.render = () => {})),
  begin = async (opts, keep = {}) => {
    const ctx = await context(br, opts);
    await ctx.addInitScript(k => {
      for (const [a, b] of Object.entries({ level: 'low', met: true, ...k }))
        if (localStorage.getItem('hb.universe.' + a) == null) localStorage.setItem('hb.universe.' + a, JSON.stringify(b));
    }, keep);
    const asked = [];
    ctx.on('request', r => /data\/universe\//.test(r.url()) && asked.push(r.url().split('data/universe/')[1]));
    const x = await open(ctx, site.base, '#/astro/universe');
    await x.p.waitForFunction(s => document.querySelector(s)?.universe && !document.querySelector('.uwait'), SPACE, {
      timeout: 60000,
    });
    return { ...x, ctx, asked };
  },
  quiet = p =>
    p.waitForFunction(
      s => {
        const U = document.querySelector(s)?.universe;
        return U?.whole && U.files.due === U.files.done;
      },
      SPACE,
      { timeout: 60000 },
    );

async function atHome() {
  const { p, errs, ctx, asked } = await begin({ ...phone, reducedMotion: 'reduce' });
  await blind(p);
  await quiet(p);
  const far = asked.filter(f => /web-|galaxies\/[a-z]*-?\d|small\/rocks-\d/.test(f));
  check('at the Earth nothing is fetched that cannot be seen from there', !far.length, far);
  check(
    'the basic files carry a mark of what is in them',
    asked.filter(f => f.startsWith('core/')).every(f => /\?v=[0-9a-f]{8}$/.test(f)),
    asked.filter(f => f.startsWith('core/')),
  );
  check(
    'the graphics chip is counted, and holds less than its limit',
    await uni(p, U => U.memory.now > 1e7 && U.memory.now < U.memory.most),
    await uni(p, U => [U.memory.now, U.memory.most]),
  );

  /* how often it draws */
  let a, n;
  for (let i = 0; i < 12 && !(n > 2 && n < 14); i++) {
    await p.waitForTimeout(3000); // it slows down a few seconds after the last thing has happened
    a = await frames(p);
    await p.waitForTimeout(2000);
    n = ((await frames(p)) - a) / 2;
  }
  check('with nobody at the controls a few pictures a second are enough', n > 2 && n < 14, n);
  await uni(p, U => ((U.S.play = false), U.wake(100)));
  // the last pictures after a change come late on a busy computer, but they have to end
  let more = 1;
  for (let i = 0; i < 10 && more; i++) {
    await p.waitForTimeout(i ? 1000 : 8000);
    a = await frames(p);
    await p.waitForTimeout(1500);
    more = (await frames(p)) - a;
  }
  check('with time stopped none is drawn', !more, more);
  await uni(p, U => void (U.S.t += 864e5));
  for (let i = 0; i < 50 && (await frames(p)) === a; i++) await p.waitForTimeout(200);
  check('until something changes', (await frames(p)) > a);

  /* leaving, and coming back */
  await uni(p, U => U.choose('saturn'));
  await uni(p, U => U.jump('saturn'));
  const before = await uni(p, U => ({ away: U.away(U.where('saturn')), id: U.chosen.id }));
  await p.evaluate(() => (location.hash = '#/map'));
  await p.waitForTimeout(400);
  const left = asked.length;
  await p.waitForTimeout(1500);
  check('nothing more is fetched after leaving', asked.length === left, asked.slice(left));
  await p.evaluate(() => (location.hash = '#/astro/universe'));
  await p.waitForFunction(s => document.querySelector(s)?.universe && !document.querySelector('.uwait'), SPACE, {
    timeout: 60000,
  });
  const after = await uni(p, U => ({ away: U.away(U.where('saturn')), id: U.chosen?.id }));
  check('one comes back to the same place', after.id === before.id && Math.abs(after.away / before.away - 1) < 0.02, {
    before,
    after,
  });
  check('no errors', !errs.length, errs);
  await ctx.close();
}

/** The graphics chip is taken away, and the universe is let go when nobody has looked at it for a while. */
async function again() {
  const { p, errs, ctx } = await begin({ viewport: { width: 700, height: 480 }, reducedMotion: 'reduce' });
  await quiet(p);
  await uni(p, U => U.jump('saturn'));
  const away = await uni(p, U => U.away(U.where('saturn')));
  await p.evaluate(s => {
    const c = document.querySelector(s);
    window.old = c;
    c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  }, SPACE);
  await p.waitForFunction(
    s => {
      const c = document.querySelector(s);
      return c?.universe && c !== window.old && !document.querySelector('.uwait');
    },
    SPACE,
    { timeout: 60000 },
  );
  const now = await uni(p, U => ({ away: U.away(U.where('saturn')), id: U.chosen?.id }));
  check(
    'when the graphics chip was taken away the universe is built again at the same place',
    now.id === 'saturn' && Math.abs(now.away / away - 1) < 0.02,
    { away, now },
  );
  check('the old one is gone', await p.evaluate(() => !window.old.universe && !window.old.isConnected));
  if (chromium) {
    // whatever still listens, runs or is kept for all would hold some hundred megabytes; only this browser can be asked to tidy up
    await p.evaluate(() => {
      window.held = new WeakRef(window.old);
      window.old = null;
    });
    const cdp = await ctx.newCDPSession(p);
    let held = true;
    for (let i = 0; i < 40 && held; i++) {
      await cdp.send('HeapProfiler.collectGarbage');
      await p.waitForTimeout(250);
      held = await p.evaluate(() => !!window.held.deref());
    }
    check('and nothing holds its memory', !held);
  }
  // a universe of its own, that rests after half a second
  const rest = await p.evaluate(async () => {
    const { universe } = await import(new URL('js/universe/universe.js', document.baseURI).href),
      box = document.body.appendChild(document.createElement('div')),
      wait = f =>
        new Promise((ok, no) => {
          const end = performance.now() + 40000,
            look = () => (f() ? ok(true) : performance.now() > end ? no(new Error('too long')) : setTimeout(look, 50));
          look();
        });
    box.style.cssText = 'position:fixed;inset:0;z-index:99999';
    const X = await universe({ t: Date.now(), play: false, rate: 1 }, { rest: 500 });
    X.el.style.height = '100%';
    box.append(X.el);
    X.play(true);
    await wait(() => X.U && !X.el.querySelector('.uwait'));
    const first = X.U;
    first.jump('mars');
    const gl = first.canvas.getContext('webgl2');
    box.style.display = 'none'; // as when another part of the site is opened
    await wait(() => !X.U);
    const free = gl.isContextLost() && first.life.signal.aborted;
    box.style.display = '';
    await wait(() => X.U && !X.el.querySelector('.uwait') && X.U.chosen);
    const out = { free, other: X.U !== first, id: X.U.chosen.id };
    X.play(false);
    box.remove();
    return out;
  });
  check(
    'out of sight for a while it gives everything back, and comes back where it was',
    rest.free && rest.other && rest.id === 'mars',
    rest,
  );
  check('no errors', !errs.length, errs);
  await ctx.close();
}

/** Space is the brake, whatever was pressed with the mouse before. */
async function brake() {
  const { p, errs, ctx } = await begin({ viewport: { width: 960, height: 600 } }, { folded: false });
  await blind(p);
  await quiet(p);
  await uni(p, U => (U.jump('earth'), U.choose('mars')));
  const fly = p.locator('.uhud').getByRole('button', { name: 'Fly there' }).first();
  await fly.click();
  await p.waitForFunction(s => document.querySelector(s).universe.fly.flying, SPACE);
  await p.waitForTimeout(500);
  await p.keyboard.press('Space');
  await p.waitForTimeout(300);
  const a = await uni(p, U => ({ on: !!U.fly.flying, target: U.target?.id ?? null }));
  check('Space stops a flight that the mouse began', !a.on && !a.target, a);
  await uni(p, U => U.jump('earth'));
  const save = p.locator('.uhud').getByRole('button', { name: /^Save/ }).first();
  await save.click();
  const saved = () => save.getAttribute('aria-pressed'),
    had = await saved();
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(300);
  await p.keyboard.up('KeyW');
  await p.keyboard.press('Space');
  await p.waitForTimeout(200);
  check('and does not press the button again', had === 'true' && (await saved()) === had, [had, await saved()]);
  // with the Tab key it is a button like everywhere
  await save.focus();
  await p.keyboard.press('Tab');
  await p.keyboard.press('Shift+Tab');
  await p.keyboard.press('Space');
  await p.waitForTimeout(200);
  check('a button that was reached with Tab takes the space bar', (await saved()) === 'false');
  check('no errors', !errs.length, errs);
  await ctx.close();
}

await together([atHome, again, brake], e => check('the test itself', false, String(e.stack).slice(0, 900)), 1);
await br.close();
site.close();
done();
