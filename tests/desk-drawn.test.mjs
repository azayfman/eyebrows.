// The drawn timeline of the Case desk: a row for every kind, closer and farther with mouse, fingers and keys, only the chosen items,
// and the list below it that shows the same part of time.
import { serve, browser, context, open, checks, together, phone, until, chromium } from './lib.mjs';
const { check, done } = checks('desk-drawn'),
  { base, close } = await serve(),
  br = await browser(),
  all = [];
const start = async opts => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, '#/investigate/graph');
    await p.waitForSelector('.desk.graph canvas', { timeout: 30000 });
    all.push([ctx, errs]);
    return p;
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  fill = p =>
    G(p, G => {
      for (const [n, d] of [
        ['Alpha', '1931-04-02'],
        ['Beta', '1988'],
        ['Gamma', '2009-07-14'],
      ])
        // prettier-ignore
        G.add('org', `${n} Ltd`, { facts: { Founded: d }, by: 'Some register' });
      for (let i = 1; i <= 7; i++) G.add('domain', `site${i}.example`, { facts: { Created: `2019-03-0${i}` }, by: 'RDAP' });
      G.add('event', 'The trial', { facts: { Date: '2012-01-10', Until: '2016-11-20' } });
      G.add('event', 'The fair', { facts: { Date: '2024-05-10' } });
      G.changed();
    }),
  time = async p => {
    await p.evaluate(() => (location.hash = '#/investigate/case'));
    await p.click('.casetab [role=tab]:text-is("Timeline")');
    await p.waitForSelector('.tlplot .dotg');
  },
  /** What is drawn: the rows, the dots as [x, y, number in it] on the page, and the text beside them. */
  seen = p =>
    p.evaluate(() => {
      const mid = (e, r = e.getBoundingClientRect()) => [r.x + r.width / 2, r.y + r.height / 2];
      return {
        rows: [...document.querySelectorAll('.tlplot .name')].map(e => e.textContent),
        dots: [...document.querySelectorAll('.tlplot .dotg')].map(e => [...mid(e.querySelector('circle')), +e.textContent || 1]),
        bars: document.querySelectorAll('.tlplot .bar:not(.vague)').length,
        pale: document.querySelectorAll('.tlplot .bar.vague').length,
        scale: [...document.querySelectorAll('.tlplot text:not(.name):not(.count)')].map(e => e.textContent),
        range: document.querySelector('.tl .grow').textContent,
        card: document.querySelector('.tlcard').innerText,
        tip: document.querySelector('.tltip').hidden ? '' : document.querySelector('.tltip').innerText,
        // the sentence above the list
        said: document.querySelector('.caseout .cols2 .fine').textContent,
        listed: document.querySelectorAll('.caseout .cols2 .list li').length,
      };
    }),
  total = s => s.dots.reduce((n, d) => n + d[2], 0),
  /** The list follows the picture a moment later. */
  follows = (p, n) => until(p, n => document.querySelectorAll('.caseout .cols2 .list li').length === n, n).catch(() => null);

async function pure() {
  const p = await start(),
    r = await p.evaluate(async () => {
      const { scale, extent } = await import('./js/inv/drawn.js'),
        D = 864e5,
        a = +new Date(2021, 1, 27),
        bad = [];
      // from ten minutes to two thousand years: the lines stand in order, not too close and not too few
      for (const long of [D / 144, D / 24, D / 3, D, 3 * D, 20 * D, 100 * D, 400 * D, 2000 * D, 20000 * D, 730000 * D]) {
        const l = scale(a - long / 2, a + long / 2, 900),
          gaps = l.slice(1).map((x, i) => ((x.at - l[i].at) / long) * 900);
        if (l.length < 2 || Math.min(...gaps) < 55 || l.length > 13 || l.some(x => !x.text))
          bad.push([long / D, l.map(x => x.text)]);
      }
      const day = iso => extent({ at: +new Date(iso.length === 4 ? `${iso}-01-01T00:00` : `${iso}-01T00:00`), iso });
      return {
        bad,
        old: scale(+new Date(-62e12), +new Date(-60e12), 600).map(x => x.text),
        year: [day('1988').vague, new Date(day('1988').b).getFullYear(), new Date(day('1988').b).getMonth()],
        month: [day('2020-02').vague, new Date(day('2020-02').b).getDate()],
      };
    });
  check('the scale has lines at every size, in order and apart', !r.bad.length, r.bad);
  check('also in the first century', r.old.length > 2 && r.old.every(x => +x < 120), r.old);
  check('a year lasts until its last day, and so does a month', `${r.year};${r.month}` === 'true,1988,11;true,29', r);
}

async function desktop() {
  const p = await start();
  await fill(p);
  await time(p);
  let s = await seen(p);
  check('a row for every kind, with how many', s.rows.join() === 'Organisation 3,Website 7,Event 2', s.rows);
  check('every date is drawn, and close ones are one dot with a number', total(s) === 12 && s.dots.some(d => d[2] === 7), s.dots);
  check('what lasted is a bar', s.bars === 1, s);
  check('the same dates are in the list', s.listed === 12 && /^12 dates/.test(s.said), s.said);
  const same = await p.evaluate(async () => {
    const { KINDS } = await import('./js/inv/kinds.js'),
      hex = [...document.querySelectorAll('.tlplot > svg > circle.mark')].map(c => c.getAttribute('fill'));
    return hex.join() === [KINDS.org[1], KINDS.domain[1], KINDS.event[1]].join();
  });
  check('in the colours of the graph', same);

  /* the mouse */
  const seven = s.dots.find(d => d[2] === 7);
  await p.mouse.move(seven[0], seven[1]);
  s = await seen(p);
  check('pointing at a dot says what it is', /1 Mar 2019 site1\.example: created/.test(s.tip) && /and 3 more/.test(s.tip), s.tip);
  await p.mouse.click(seven[0], seven[1]);
  s = await seen(p);
  check('pressing it lists what is there', /site1\.example/.test(s.card) && /1 more here/.test(s.card), s.card);
  await p.click('.tlcard button:text-is("Look closer")');
  await follows(p, 7);
  s = await seen(p);
  check('“Look closer” takes them apart', s.dots.length === 7 && total(s) === 7, s.dots);
  check(
    'the list shows the same part of time and says so',
    s.listed === 7 && /5 more lie outside the part of time/.test(s.said),
    s.said,
  );
  check(
    'the scale is one of days now',
    s.scale.some(x => /\d Mar/.test(x)),
    s.scale,
  );
  const before = s.range;
  await p.locator('.tlplot').scrollIntoViewIfNeeded();
  const box = await p.locator('.tlplot').boundingBox();
  await p.mouse.move(box.x + 600, box.y + 40);
  await p.mouse.down();
  await p.mouse.move(box.x + 500, box.y + 40, { steps: 4 });
  await p.mouse.move(box.x + 300, box.y + 40, { steps: 4 });
  await p.mouse.up();
  s = await seen(p);
  check('it can be dragged to another time', s.range !== before && s.dots.length < 7, [before, s.range, s.dots.length]);
  check('and dragging chooses nothing', !s.card, s.card);
  // a change of the case leaves the part of time where it is
  const part = s.range;
  await G(p, G => {
    G.add('event', 'Something else', { facts: { Date: '2001-01-01' } });
    G.changed();
  });
  await until(p, () => document.querySelectorAll('.tlplot .name')[2]?.textContent === 'Event 3');
  check('a new date does not move the picture', (await seen(p)).range === part, [part, (await seen(p)).range]);
  await p.click('.casetab [role=tab]:text-is("Overview")');
  await time(p);
  check('nor does another page of the desk', (await seen(p)).range === part, [part, (await seen(p)).range]);
  await p.click('button:text-is("Show the whole time")');
  await follows(p, 13);
  s = await seen(p);
  check('one press shows the whole time again', total(s) === 13 && s.listed === 13, s.said);
  check('then there is nothing to go back to', await p.isDisabled('.tl button:text-is("Whole time")'));
  // the wheel with Ctrl comes closer to where the mouse is, and the wheel alone moves the page
  const fair = s.dots.at(-1);
  await p.mouse.move(fair[0], fair[1]);
  await p.evaluate(() => {
    const e = o =>
        document.querySelector('.tlplot').dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ...o })),
      r = document.querySelector('.tlplot .dotg:last-child circle').getBoundingClientRect(),
      o = { clientX: r.x + r.width / 2, clientY: r.y };
    window.alone = e({ ...o, deltaY: 120 });
    window.withCtrl = e({ ...o, deltaY: -120, ctrlKey: true });
  });
  check('the wheel alone is left to the page', await p.evaluate(() => window.alone && !window.withCtrl));
  s = await seen(p);
  check('with Ctrl it comes closer, and what the mouse is on stays there', Math.abs(s.dots.at(-1)[0] - fair[0]) < 3 && total(s) < 13, [fair, s.dots.at(-1), total(s)]); // prettier-ignore

  /* the keyboard */
  await p.click('.tl button:text-is("Whole time")');
  await p.focus('.tlplot');
  await p.keyboard.press('ArrowRight');
  s = await seen(p);
  check('the keyboard goes from date to date', /2 Apr 1931/.test(s.card) && /Alpha Ltd: founded/.test(s.card), s.card);
  await p.keyboard.press('ArrowRight');
  s = await seen(p);
  check('and on to the next', /1988/.test(s.card) && /Beta/.test(s.card), s.card);
  for (let i = 0; i < 4; i++) await p.keyboard.press('+');
  s = await seen(p);
  check('plus comes closer to the one that is chosen', s.pale === 1 && /Beta/.test(s.card) && total(s) < 4, [s.range, s.pale]);
  check('a year of which no more is known is a pale bar', /pale bar/.test(await p.innerText('.tl')));
  await p.keyboard.press('Home');
  check('Home shows everything', total(await seen(p)) === 13);
  const words = await p.getAttribute('.tlplot', 'aria-label');
  check('it is described for those who cannot see it', /13 dates/.test(words) && /Left and right/.test(words), words);
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => location.hash === '#/investigate/graph');
  check('Enter opens it on the graph', (await G(p, G => [...G.M.sel].map(i => G.node(i).label))).join() === 'Beta Ltd');

  /* only what is chosen on the graph */
  await G(p, G => G.pick(G.M.c.nodes.filter(n => n.kind === 'org' || n.label === 'The trial').map(n => n.id)));
  await time(p);
  await p.check('label:has-text("Only the 4 items chosen on the graph") input');
  s = await seen(p);
  check('it can show the chosen items alone', s.rows.join() === 'Organisation 3,Event 1' && total(s) === 4 && s.listed === 4, s);
  await p.uncheck('label:has-text("chosen on the graph") input');
  await p.fill('input[aria-label="Find in the timeline"]', 'site');
  await until(p, () => document.querySelectorAll('.tlplot .name').length === 1);
  s = await seen(p);
  check('what is typed above holds for the picture and the list', s.rows.join() === 'Website 7' && s.listed === 7, s.rows);
  await p.fill('input[aria-label="Find in the timeline"]', 'nothing of the kind');
  await until(p, () => document.querySelector('.tl').hidden);
  check('nothing found draws nothing', /No date fits/.test(await p.innerText('.caseout')));
  await p.fill('input[aria-label="Find in the timeline"]', '');
  await until(p, () => !document.querySelector('.tl').hidden);
  check('and everything is back afterwards', total(await seen(p)) === 13);

  /* another case */
  await G(p, async G => {
    await G.fresh();
    G.add('event', 'Alone', { facts: { Date: '2020-02-02' } });
    G.changed();
  });
  await until(
    p,
    () => document.querySelector('.tl')?.hidden && document.querySelectorAll('.caseout .cols2 .list li').length === 1,
  );
  check('a single date needs no picture', /Alone/.test(await p.innerText('.caseout')));
}

async function finger() {
  const p = await start(phone);
  await fill(p);
  await time(p);
  const sizes = await p.evaluate(() =>
    [...document.querySelectorAll('.tl > .row .btn')].map(b => [b.offsetWidth, b.offsetHeight]),
  );
  check(
    'phone: the buttons are large enough for a finger',
    sizes.every(s => Math.min(...s) >= 40),
    sizes,
  );
  check('phone: nothing sticks out to the side', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  let s = await seen(p);
  const seven = s.dots.find(d => d[2] === 7);
  await p.touchscreen.tap(seven[0] + 12, seven[1] + 10); // a finger is not exact
  s = await seen(p);
  check('phone: a tap near a dot says what it is, at the dot and below', /site1/.test(s.tip) && /site1/.test(s.card), [
    s.tip,
    s.card,
  ]);
  await p.tap('.tlcard button:text-is("Look closer")');
  await follows(p, 7);
  s = await seen(p);
  const top = await p.evaluate(() => document.querySelector('.tlplot').getBoundingClientRect().top);
  check('phone: “Look closer” works and the picture is in view', s.dots.length > 3 && top >= 0 && top < 700, [
    s.dots.length,
    top,
  ]);
  if (chromium) {
    await p.tap('.tl button:text-is("Whole time")');
    const cdp = await p.context().newCDPSession(p),
      b = await p.locator('.tlplot').boundingBox(),
      y = b.y + 60,
      touch = (type, xs) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x: b.x + x, y, id })) }),
      was = (await seen(p)).range;
    await touch('touchStart', [150]);
    await touch('touchStart', [150, 210]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [150 - i * 9, 210 + i * 9]);
    await touch('touchEnd', []);
    s = await seen(p);
    check('phone: two fingers come closer', s.range !== was && total(s) < 12, [was, s.range, total(s)]);
    const now = s.range,
      high = () => p.evaluate(() => document.querySelector('.tlplot').getBoundingClientRect().top),
      y0 = await high();
    const at = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: b.x + x, y: b.y + y, id: 1 }] }); // prettier-ignore
    await at('touchStart', 180, 120);
    for (let i = 1; i <= 10; i++) {
      await at('touchMove', 180, 120 - i * 11);
      await p.waitForTimeout(20); // as fast as a finger, or the browser takes it for one jump
    }
    await at('touchEnd');
    await until(p, y0 => document.querySelector('.tlplot').getBoundingClientRect().top < y0 - 60, y0).catch(() => null);
    check('phone: a finger that goes up moves the page and not the time', (await high()) < y0 - 60 && (await seen(p)).range === now, [y0, await high()]); // prettier-ignore
    let y1 = await high(); // once the page has come to rest
    for (let last; last !== y1; y1 = await high()) {
      last = y1;
      await p.waitForTimeout(150);
    }
    await at('touchStart', 220, 20);
    for (let i = 1; i <= 8; i++) await at('touchMove', 220 - i * 12, 20);
    await at('touchEnd');
    // the list below gets shorter, which can push the page a little when it was at its end
    check('phone: and one that goes sideways moves the time', (await seen(p)).range !== now && Math.abs((await high()) - y1) < 30, [now, (await seen(p)).range, y1, await high()]); // prettier-ignore
  }
}

const failed = e => check('a part of the test ran to its end', false, e.stack?.slice(0, 700));
await together([pure, desktop, finger], failed);
for (const [, errs] of all) check('no errors', !errs.length, errs.join(' | '));
await br.close();
close();
done();
