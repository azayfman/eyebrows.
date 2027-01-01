// Short messages: on every screen they stand where nothing lies under them that can be pressed, and they make room when the page changes.
import { serve, browser, context, open, checks, together, phone, SLOW } from './lib.mjs';
const { check, done } = checks('messages'),
  { base, close } = await serve(),
  br = await browser({ maps: true });

/** Says something with a button and keeps it there. */
const say = (p, words = 'Deleted “Example Shipping Ltd” and three links') =>
    p.evaluate(async words => {
      const { toast } = await import('./js/core/dom.js');
      document.querySelector('#toasts').replaceChildren();
      toast(words, 'stay', { t: 'Undo', run() {} });
    }, words),
  /** Where the message stands and what lies under it: every few pixels are looked at, without it. */
  under = p =>
    p.evaluate(() => {
      const box = document.querySelector('#toasts'),
        all = [box, ...box.querySelectorAll('*')],
        q = box.getBoundingClientRect(),
        on = new Set();
      for (const x of all) x.style.visibility = 'hidden';
      for (let x = q.left + 2; x < q.right; x += 6)
        for (let y = q.top + 2; y < q.bottom; y += 6) {
          const e = document
            .elementFromPoint(x, y)
            ?.closest(
              'button, a[href], input, select, textarea, summary, [role=button], [role=slider], [role=tab], [role=option]',
            );
          if (e)
            on.add((e.getAttribute('aria-label') || e.textContent || e.placeholder || e.type || e.tagName).trim().slice(0, 40));
        }
      for (const x of all) x.style.visibility = '';
      return { on: [...on], top: Math.round(q.top), bottom: Math.round(q.bottom), high: innerHeight };
    }),
  /** Waits until nothing lies under it. */
  free = async (p, yes = x => !x.on.length) => {
    let x;
    for (const end = Date.now() + 15000 * SLOW; Date.now() < end; await new Promise(r => setTimeout(r, 200)))
      if (yes((x = await under(p)))) break;
    return x;
  },
  whole = x => x.top >= 0 && x.bottom <= x.high && x.bottom - x.top > 20;

const SCREENS = [
  ['the map', '#/map', '.maplibregl-ctrl-zoom-in, .mapctl, #map canvas'],
  ['Astro', '#/astro', 'button[aria-label="One hour back"]'],
  ['the night sky', '#/astro/sky', 'button[aria-label="One hour back"]'],
  ['the Fusion Center', '#/fusion', 'main button'],
  ['the graph', '#/investigate/graph', '.desk.graph canvas'],
  ['photos and files', '#/investigate/media', '.drop, main button'],
];
const screens = (on, opts) => async () => {
  const ctx = await context(br, opts),
    { p, errs } = await open(ctx, base, '#/astro');
  for (const [what, hash, sign] of SCREENS) {
    await p.evaluate(h => (location.hash = h), hash);
    await p.locator(sign).first().waitFor({ state: 'attached' });
    await p.waitForFunction(h => location.hash.startsWith(h), hash);
    await say(p);
    const x = await free(p);
    check(`${on}on ${what} nothing to press lies under a message`, !x.on.length && whole(x), x);
  }
  check(on + 'no errors on the page', !errs.length, errs);
  await ctx.close();
};
/* a page of its own, so that what stands where is known */
const moves = (on, opts) => async () => {
  const ctx = await context(br, opts),
    { p, errs } = await open(ctx, base, '#/fusion');
  await p.waitForSelector('main button');
  await p.evaluate(async () => {
    const { h, btn } = await import('./js/core/dom.js');
    window.bar = (bottom, n = 3) => {
      const el = h(
        'div',
        { class: 'testbar' },
        Array.from({ length: n }, (_, i) => btn('Bar ' + i, () => {})),
      );
      Object.assign(el.style, { position: 'fixed', left: 0, right: 0, bottom: bottom + 'px', display: 'flex', justifyContent: 'center', zIndex: 40 }); // prettier-ignore
      document.body.append(el);
      return el;
    };
    window.page = h('div', { class: 'testpage' });
    Object.assign(window.page.style, { position: 'fixed', inset: 0, overflow: 'auto', background: '#111', zIndex: 30 });
    document.body.append(window.page);
  });
  await say(p);
  const low = await free(p, x => x.high - x.bottom < 60);
  check(on + 'on an empty page a message stands at the foot', low.high - low.bottom < 60 && whole(low), low);
  await p.evaluate(() => void (window.b1 = window.bar(10)));
  const over = await free(p, x => !x.on.length && x.bottom < low.bottom);
  check(on + 'it makes room for a bar that comes later', !over.on.length && over.bottom < low.bottom && whole(over), over);
  await p.evaluate(() => window.b1.remove());
  /* a window on top: what is behind it cannot be pressed, so only its own buttons count */
  await p.evaluate(async () => {
    const { modal, btn, h } = await import('./js/core/dom.js');
    modal(
      'Example',
      h('div', { style: { height: '78vh' } }),
      h(
        'div',
        { class: 'row' },
        btn('Yes', () => {}),
        btn('No', () => {}),
      ),
    );
  });
  await say(p);
  const inside = await free(p);
  check(on + 'nor does it lie on the buttons of an open window', !inside.on.length && whole(inside), inside);
  await p.keyboard.press('Escape');
  await p.locator('dialog').waitFor({ state: 'detached' });
  /* a long list in which everything can be pressed */
  await p.evaluate(async () => {
    const { h, btn } = await import('./js/core/dom.js');
    window.page.append(...Array.from({ length: 60 }, (_, i) => h('div', btn('Row ' + i, () => {}, '', { style: { width: '100%', height: '48px' } })))); // prettier-ignore
    window.b2 = window.bar(0);
  });
  await say(p);
  const list = await free(p, x => !x.on.some(t => t.startsWith('Bar')) && x.bottom > x.high * 0.6);
  check(on + 'over a long list it stays low, above the bar that does not scroll away', !list.on.some(t => t.startsWith('Bar')) && whole(list) && list.bottom > list.high * 0.6, list); // prettier-ignore
  await p.evaluate(async () => {
    const { h } = await import('./js/core/dom.js');
    window.page.append(h('div', { style: { height: '55vh' } }, 'The end'));
    window.page.scrollTop = 1e6;
  });
  const end = await free(p);
  check(on + 'once there is room after scrolling, it goes there', !end.on.length && whole(end), end);
  /* the finger or pointer is on it */
  await p.evaluate(() => {
    window.page.remove();
    window.b2.remove();
  });
  if (opts !== phone) {
    await say(p);
    const at = await free(p);
    await p.mouse.move(640, (at.top + at.bottom) / 2);
    await p.waitForFunction(() => document.querySelector('#toasts').matches(':hover'));
    await p.evaluate(() => void window.bar(10));
    await p.waitForTimeout(1500);
    const held = await under(p);
    check(on + 'it does not run away from the pointer', Math.abs(held.bottom - at.bottom) < 2, [at, held]);
    await p.mouse.move(5, 5);
    check(on + 'and goes once that has left', !(await free(p)).on.length);
  }
  check(on + 'no errors on the page', !errs.length, errs);
  await ctx.close();
};
const desk = { viewport: { width: 1280, height: 800 } };
await together([screens('phone: ', phone), screens('desktop: ', desk), moves('phone: ', phone), moves('desktop: ', desk)], e =>
  check('no step fails', false, e.stack.split('\n').slice(0, 6).join(' ')),
);
await br.close();
close();
done();
