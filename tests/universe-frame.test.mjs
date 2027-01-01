// The frame over the universe as one sees it: names that keep out of somebody else's picture, the welcome, and what a phone has at hand
// upright and sideways. Also that comets which nobody can see are worked out in turns.
import { SLOW, browser, checks, phone, serve, together } from './lib.mjs';
import { near, pages, uni, until } from './universe-page.mjs';
const { check, done } = checks('universe-frame');
const site = await serve(),
  br = await browser({ maps: true }),
  ready = pages(br, site);

/* ---- names in the picture of something else, and the welcome ---- */
async function names() {
  const { p, errs, ctx } = await ready({ viewport: { width: 1100, height: 640 } }, '#/astro/universe', {}, [
    'stars',
    'planets',
    'comets',
  ]);
  const box = s => p.evaluate(s => document.querySelector(s).getBoundingClientRect().toJSON(), s);
  await p.waitForSelector('.uintro');
  await p.waitForTimeout(6500);
  check('the picture does not go pale while one reads the welcome', !(await p.evaluate(() => document.querySelector('.uhud').matches('.quiet')))); // prettier-ignore
  const card = await box('.uintro'),
    line = await box('.uscale');
  check('and the card leaves the scale in sight', card.bottom <= line.top + 1 || card.right <= line.left || card.left >= line.right, [card, line]); // prettier-ignore
  await p.click('.uintro .btn.hot');

  const shown = await uni(p, async U => {
    const LY = 9460730472580.8,
      { place, SOL } = await import('./js/universe/space.js'),
      at = (x, y, z) => () => place(SOL, [x * LY, y * LY, z * LY]),
      cloud = { id: 'x-cloud', name: 'Painted Cloud', kind: 'nebula', rank: 90, r: 10 * LY, view: 30 * LY, at: at(0, 6000, 0) },
      others = [
        // far behind it, in its middle and beside it
        { id: 'x-1', name: 'Remnant G025.1-02.3', kind: 'nebula', rank: 40, r: 8 * LY, at: at(0, 6400, 20) },
        { id: 'x-2', name: 'Sharpless 54', kind: 'nebula', rank: 40, r: 8 * LY, at: at(190, 6400, 0) },
        { id: 'x-3', name: 'Famous Galaxy', kind: 'galaxy', rank: 90, r: 3000 * LY, at: at(-9000, 3e6, 9000) },
        { id: 'x-4', name: 'Quiet Galaxy', kind: 'galaxy', rank: 70, r: 3000 * LY, at: at(-1.2e6, 3e6, 0) },
        // its own
        { id: 'x-5', name: 'Cluster 77', kind: 'cluster', rank: 50, r: 1 * LY, parent: 'x-cloud', at: at(3, 6000, -2) },
        { id: 'x-6', name: 'Painted Pillar', kind: 'nebula', rank: 50, r: 0.5 * LY, at: at(-4, 6001, 3) },
      ];
    U.items.add([cloud, ...others]);
    U.layers.set('x', { shown: true, update() {}, labels: (f, add) => others.forEach(o => add(o, o.rank)) });
    const look = async pick => {
      U.jump('x-cloud', { far: 30 * LY, from: [0, -1, 0] });
      U.choose(pick);
      for (let i = 0; i < 12; i++) {
        U.draw();
        await new Promise(r => setTimeout(r, 130));
      }
      return U.named().filter(n => /Remnant|Sharpless|Galaxy|Cluster 77|Painted/.test(n));
    };
    const on = await look('x-cloud'),
      off = await look(null);
    // and Saturn, whose rings one can see through
    U.jump('saturn');
    const v = U.rel(U.where('saturn')),
      n = Math.hypot(...v),
      aside = U.cam.q.clone(),
      side = new U.THREE.Vector3(0.36, 0, 0).applyQuaternion(aside);
    others.length = 0;
    others.push({ id: 'x-7', name: 'Veiled Nebula', kind: 'nebula', rank: 90, r: 20 * LY, at: at(...[0, 1, 2].map(i => (v[i] / n + side.getComponent(i)) * 2000)) }); // prettier-ignore
    U.items.add(others);
    const rings = async pick => {
      U.choose(pick);
      for (let i = 0; i < 8; i++) {
        U.draw();
        await new Promise(r => setTimeout(r, 130));
      }
      return U.named().includes('Veiled Nebula');
    };
    return { on, off, rings: [await rings('saturn'), await rings(null)] };
  });
  check(
    'names of things behind it stay out of the picture of a nebula',
    !shown.on.some(n => /Remnant|Famous Galaxy/.test(n)) && shown.off.some(n => /Remnant|Famous Galaxy/.test(n)),
    shown,
  );
  check('nor do they stand in the rings of Saturn', !shown.rings[0] && shown.rings[1], shown.rings);
  check('numbers of a catalogue also beside it', !shown.on.includes('Sharpless 54'), shown.on);
  check('what belongs to it keeps its name', shown.on.includes('Cluster 77') && shown.on.includes('Painted Pillar'), shown.on);
  check('and so does what is known, beside it', shown.on.includes('Quiet Galaxy'), shown.on);

  /* comets that nobody can see are worked out in turns */
  await uni(p, U => U.complete);
  const moved = await uni(p, async U => {
    U.jump('earth');
    U.draw();
    // only the sums of this layer: drawing takes long without a graphics chip
    const work = U.layers.get('comets').update,
      all = await U.items.list('comet', 0, 5000),
      note = () => all.map(i => i.rel[0]),
      count = (a, b) => a.filter((v, i) => v !== b[i]).length,
      step = km => ((U.cam.at.p[0] += km), work(U.f));
    for (let i = 0; i < 70; i++) work(U.f);
    const a = note();
    step(50);
    const b = note();
    for (let i = 0; i < 40; i++) step(50);
    const c = note();
    step(3e8);
    return { all: all.length, one: count(a, b), round: count(a, c), jump: count(c, note()) };
  });
  check('comets that nobody can see take turns', moved.all > 3500 && moved.one < moved.all * 0.3, moved);
  check('each of them gets its turn', moved.round === moved.all, moved);
  check('and after a jump all are right at once', moved.jump === moved.all, moved);
  check('no error on the way (names)', !errs.length, errs);
  await ctx.close();
}

/* ---- a phone, upright and sideways ---- */
async function hand() {
  const { p, errs, ctx } = await ready(phone, '#/astro/universe', { met: 1 }),
    label = l => p.locator(`.urounds [aria-label="${l}"]`);
  check('home and the clock are at hand', (await label('Home to the Earth').isVisible()) && (await label('Time').isVisible()));
  check('back is there when there is a way back', !(await label('Back to where you were').isVisible()));
  const small = await p.evaluate(() =>
    [...document.querySelectorAll('.ubuttons .tx')]
      .filter(x => x.offsetWidth)
      .map(x => [x.textContent, parseFloat(getComputedStyle(x).fontSize)]),
  );
  check('the buttons say what they do, large enough to read', small.length >= 3 && small.every(x => x[0] && x[1] >= 12), small);
  await uni(p, U => (U.fly.to('saturn'), U.draw()));
  await near(p, 'saturn');
  await until(p, () => !document.querySelector('.urounds button').hidden);
  await label('Back to where you were').tap();
  check('and leads there', await near(p, 'earth'));
  await label('Time').tap();
  const panel = p.locator('.uleft[data-panel=time]');
  await panel.waitFor();
  check('the clock opens over the picture', /Now/.test(await panel.innerText()) && (await panel.locator('input[type="datetime-local"], input[type=date], form input').first().isVisible())); // prettier-ignore
  /** What stands out of the panel with the time, or into its edge. */
  const over = () =>
    panel.evaluate(x => {
      const b = x.querySelector('.ubody'),
        end = b.getBoundingClientRect().right - parseFloat(getComputedStyle(b).paddingRight);
      return [...b.querySelectorAll('.timeparts :is(form, button, input, select, span)')]
        .filter(e => e.offsetWidth && e.getBoundingClientRect().right > end + 1)
        .map(e => [e.tagName, e.textContent, e.getBoundingClientRect().right - end]);
    });
  check('all controls stand inside of it', !(await over()).length, await over());
  const low = await p.evaluate(() => {
    const r = document.querySelector('.uleft[data-panel=time]').getBoundingClientRect();
    return [r.left >= 0, r.right <= innerWidth + 0.5, document.documentElement.scrollWidth <= innerWidth];
  });
  check('and fits', low.every(Boolean), low);
  const t = await uni(p, U => U.S.t);
  await panel.locator('.steps .btn').last().tap();
  await until(p, () => !document.querySelector('.uwhen').hidden);
  check('a step changes the day, and the day is written beside the clock', Math.abs((await uni(p, U => U.S.t)) - t) > 36e5 && /\d/.test(await p.locator('.uwhen').textContent())); // prettier-ignore
  await panel.locator('[aria-label="Close Time"]').tap();
  check('and it can be put away', !(await panel.isVisible()) && (await label('Time').isVisible()));
  const one = await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetWidth && /full screen/i.test(b.title + b.ariaLabel + b.textContent)).length); // prettier-ignore
  check('there is one button for the full screen, not two', one === 1, one);
  check('no error on the way (phone)', !errs.length, errs);
  /** Whether the round buttons stay clear of the words in the line below them. words: put there in place of the real ones. */
  const clear = (words = '') =>
      p
        .waitForFunction(
          w => {
            if (w) document.querySelector('.uspot').textContent = w;
            const t = document.querySelector('.uwhere').getBoundingClientRect(),
              all = [...document.querySelectorAll('.uhud .uround')].filter(b => b.offsetWidth).map(b => b.getBoundingClientRect());
            return t.height > 0 && all.length >= 3 && all.every(r => r.bottom <= t.top || r.left >= t.right);
          },
          words,
          { timeout: 8000 * SLOW },
        )
        .then(() => true, () => false), // prettier-ignore
    LONG =
      'In the Milky Way, 3.26 light years from the Large Magellanic Cloud Cluster, 163,000 light years from the Sun, and so on';
  await uni(p, U => (U.choose(null), U.draw()));
  check('the buttons stand above the words', (await clear()) && (await clear(LONG)));

  await p.setViewportSize({ width: 740, height: 360 });
  const fills = () => p.evaluate(() => document.querySelector('.universe').classList.contains('fill'));
  await p.waitForFunction(() => document.querySelector('.universe.fill'), null, { timeout: 8000 * SLOW }).catch(() => {});
  check('held sideways the picture takes the whole screen by itself', await fills());
  const h = await p.evaluate(() => document.querySelector('canvas.space').getBoundingClientRect().height);
  check('from top to bottom', h >= 350, h);
  await uni(p, U => U.draw());
  check('there too the buttons stand above the words', await clear());
  check('also when those need two lines', await clear(LONG));
  await p.locator('.ustick .uround').tap();
  const pad = await p.evaluate(() => ['.upad', '.ufind', '.uwhere'].map(s => document.querySelector(s).getBoundingClientRect().toJSON())); // prettier-ignore
  check('and the stick has its place between them and the search', pad[0].top >= pad[1].bottom && pad[0].bottom <= pad[2].top, pad); // prettier-ignore
  await p.locator('.ustick .uround').tap();
  await label('Time').tap();
  await panel.waitFor();
  check('nothing stands out of the panel with the time', !(await over()).length, await over());
  await panel.locator('[aria-label="Close Time"]').tap();
  await p.locator('.ufull').tap();
  check('one can leave that', !(await fills()));
  await p.setViewportSize(phone.viewport);
  await p.waitForTimeout(200);
  await p.setViewportSize({ width: 740, height: 360 });
  await p.waitForTimeout(500);
  check('and then it is not done again', !(await fills()));
  check('no error on the way (sideways)', !errs.length, errs);
  await ctx.close();
}

await together([names, hand], e => check('the test itself', false, String(e.stack).slice(0, 900)), 2);
await br.close();
site.close();
done();
