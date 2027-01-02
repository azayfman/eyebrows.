// The loading screen at the start of a visit: it is there at once, tells what is being done, and never stands in the way.
import { serve, browser, context, open, checks, phone } from './lib.mjs';
const { check, done } = checks('loading'),
  { base, close } = await serve(),
  br = await browser({ maps: true });
const never = () => {}; // a request that gets no answer, for as long as the page is open
/** noted: what the loading screen did. held: without the eight seconds after which it goes away anyway, so that only the app can end it. */
const visit = async (opts = {}, held = true) => {
  const c = await context(br, opts);
  await c.addInitScript(held => {
    const N = (window.noted = { steps: [], said: [], fading: '', gone: false, back: false });
    if (held) {
      const s = new CSSStyleSheet();
      s.replaceSync('#loading { animation: none !important }');
      document.adoptedStyleSheets = [s];
    }
    new MutationObserver(() => {
      const l = document.querySelector('#loading');
      if (!l) return void (N.gone = N.steps.length > 0);
      N.back ||= N.gone;
      const steps = [...l.querySelectorAll('li')].map(x => x.textContent),
        said = l.querySelector('[role=status]')?.textContent;
      if (steps.length > N.steps.length) N.steps = steps;
      if (said && said !== N.said.at(-1)) N.said.push(said);
      if (l.classList.contains('done')) N.fading ||= getComputedStyle(l).pointerEvents;
    }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  }, held);
  return c;
};
const noted = p => p.evaluate(() => window.noted);
/* True when the middle of an element can be seen and pressed. */
const onTop = (p, q) =>
  p.evaluate(q => {
    const el = document.querySelector(q),
      b = el?.getBoundingClientRect();
    return !!b?.width && el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
  }, q);
const gone = (p, state = 'detached') =>
  p.waitForSelector('#loading', { state, timeout: 40000 }).then(
    () => true,
    () => false,
  );

await Promise.all([
  /* before any script has arrived */
  ...[
    [1440, 900, 0],
    [2560, 1440, 0],
    [360, 640, 1],
    [390, 844, 1],
    [844, 390, 1],
  ].map(async ([width, height, touch]) => {
    const c = await visit({ viewport: { width, height }, isMobile: !!touch, hasTouch: !!touch }),
      p = await c.newPage(),
      size = `${width} by ${height}`;
    await c.route('**/js/**', never);
    await p.goto(base, { waitUntil: 'commit' });
    // the text can be read a moment before the styles are there, but nothing is painted before that
    const there = await p
      .waitForFunction(() => getComputedStyle(document.querySelector('#loading')).position === 'fixed', null, { timeout: 20000 })
      .then(() => p.innerText('#loading ul'), String);
    check(`${size}: it is there before any script`, there === 'Loading the app', there);
    const r = await p.evaluate(() => {
      const l = document.querySelector('#loading'),
        far = [
          [1, 1],
          [innerWidth - 2, 1],
          [1, innerHeight - 2],
          [innerWidth - 2, innerHeight - 2],
        ];
      return {
        all: far.every(([x, y]) => l?.contains(document.elementFromPoint(x, y))),
        out: [...(l?.querySelectorAll('svg, b, ul') || [])].filter(e => {
          const b = e.getBoundingClientRect();
          return !b.width || b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight;
        }).length,
        name: l?.querySelector('b')?.textContent,
      };
    });
    check(`${size}: it covers the window, and its name, picture and steps fit`, r.all && !r.out && r.name === 'Highbrow', r);
    await c.close();
  }),
  /* while the app is still on its way */
  (async () => {
    const c = await visit({ reducedMotion: 'no-preference' }),
      p = await c.newPage(),
      moving = () => p.evaluate(() => document.querySelector('#loading .brow').getAnimations().length);
    await c.route('**/js/main.js', never);
    await p.goto(base, { waitUntil: 'commit' });
    await p.waitForFunction(() => window.noted.said.length, null, { timeout: 20000 }).catch(() => {});
    check('screen readers hear that it is loading', (await noted(p)).said.join() === 'Highbrow is loading.', await noted(p));
    check(
      'they do not hear the picture and the steps',
      await p.evaluate(() => [...document.querySelectorAll('#loading :is(svg, b, ul)')].every(e => e.ariaHidden === 'true')),
    );
    check('it leaves the focus alone', await p.evaluate(() => document.activeElement === document.body));
    await p.focus('#skip');
    check('the skip link shows above it', await onTop(p, '#skip'));
    check('the eyebrow moves', (await moving()) === 1);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    check('nothing moves for those who asked for that', (await moving()) === 0);
    await p.emulateMedia({ media: 'print' });
    check('it is not printed', !(await p.isVisible('#loading')));
    await c.close();
  })(),
  /* it ends when the globe is drawn, although not one outside source and no data file answers */
  ...[{}, phone].map(async opts => {
    const c = await visit(opts),
      name = opts.isMobile ? 'phone map' : 'map';
    await c.route(u => u.hostname !== 'localhost' || u.pathname.includes('/data/'), never);
    const { p, errs } = await open(c, base);
    check(`${name}: it goes away while every source hangs`, await gone(p), await noted(p));
    const n = await noted(p);
    check(
      `${name}: it named each step once`,
      n.steps.join() === 'Loading the app,Building the map,Fetching the newest data',
      n.steps,
    );
    check(`${name}: at most one thing was said`, n.said.length <= 1, n.said);
    check(`${name}: the page can be used while it fades`, n.fading === 'none', n);
    const reach = await onTop(p, '.mapview canvas');
    check(
      `${name}: the globe is in reach`,
      reach,
      await p.evaluate(() => {
        const b = document.querySelector('.mapview canvas')?.getBoundingClientRect(),
          e = b && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return [b && [b.left, b.top, b.width, b.height], e?.outerHTML.slice(0, 300)];
      }),
    );
    const r = await p.evaluate(async () => {
      const { map } = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView(),
        a = map.getCenter().lng;
      map.panBy([80, 0], { animate: false });
      return { moved: map.getCenter().lng !== a, all: map.loaded() };
    });
    check(`${name}: the globe moves, and its pictures are still missing`, r.moved && !r.all, r);
    check(`${name} without errors`, !errs.length, errs.join(' | '));
    if (!opts.isMobile) {
      const next = await p
        .click('.nav.areas a:text-is("Investigate")', { timeout: 10000 })
        .then(() => p.waitForSelector('#view textarea', { timeout: 20000 }))
        .then(() => true, String);
      check('it does not come back on the way to another screen', next === true && !(await noted(p)).back, next);
    }
    await c.close();
  }),
  /* the other screens */
  (async () => {
    const c = await visit();
    await c.route(u => u.hostname !== 'localhost', never);
    for (const [h, second] of [
      ['#/astro', 'Opening Astro'],
      ['#/investigate', 'Opening Investigate'],
      ['#/fusion', 'Opening the Fusion Center'],
      ['#/cameras', 'Opening Cameras'],
    ]) {
      const { p, errs } = await open(c, base, h);
      check(`${h}: it goes away while every outside source hangs`, await gone(p), await noted(p));
      const n = await noted(p);
      check(`${h}: it named the steps`, n.steps.slice(0, 2).join() === `Loading the app,${second}`, n.steps);
      check(`${h}: the screen is there`, await onTop(p, '#view .panel'));
      check(`${h} without errors`, !errs.length, errs.join(' | '));
      await p.close();
    }
    await c.close();
  })(),
  /* it goes away by itself when the app never comes */
  ...['no-preference', 'reduce'].map(async reducedMotion => {
    const c = await visit({ reducedMotion }, false),
      p = await c.newPage();
    await c.route('**/js/main.js', never);
    await p.goto(base, { waitUntil: 'commit' });
    await p.waitForSelector('#loading li');
    await gone(p, 'hidden');
    // the words of the page itself, not those that come after 20 seconds and take it away too
    const say = await p.innerText('#view');
    check(`motion ${reducedMotion}: it does not wait for ever`, say === 'Loading Highbrow…' && (await onTop(p, '#view p')), say);
    await c.close();
  }),
  /* it never hides what went wrong */
  (async () => {
    for (const [what, words, broken] of [
      ['a missing script', 'could not load', c => c.route('**/js/main.js', r => r.abort())],
      [
        'an old browser',
        'too old',
        async c => {
          await c.addInitScript(() => delete Object.hasOwn);
          await c.route('**/js/main.js', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
        },
      ],
      ['a screen that cannot start', 'could not start', c => c.route('**/js/map/map.js', r => r.abort())],
    ]) {
      const c = await visit(phone),
        p = await c.newPage();
      await broken(c);
      await p.goto(base, { waitUntil: 'commit' });
      await p.waitForSelector(`#view :text("${words}")`, { timeout: 15000 }).catch(() => {});
      check(`${what}: the message is not covered`, (await onTop(p, '#view .boot p')) && (await onTop(p, '#view .boot button')));
      check(`${what}: the loading screen is gone`, !(await p.locator('#loading').count()));
      await c.close();
    }
    const c = await context(br, { javaScriptEnabled: false }),
      p = await c.newPage();
    await p.goto(base);
    check(
      'without JavaScript the page says so, and no loading screen hides it',
      (await p.isVisible('body > noscript')) && !(await p.isVisible('#loading')),
    );
    await c.close();
  })(),
]);
await br.close();
close();
done();
