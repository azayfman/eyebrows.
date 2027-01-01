// Ways through the universe that one expects from any app: back, home, the clock on a phone, an address that says where and when one is, going
// on where one was, lengths in round numbers and in the reader's own units, and names that keep out of somebody else's picture.
import { readFileSync } from 'node:fs';
import { SLOW, browser, checks, context, open, phone, serve, together } from './lib.mjs';
import { read, write } from '../js/astro/address.js';
const { check, done } = checks('universe-ways');

/* ---- addresses ---- */
{
  const t = Date.UTC(2061, 6, 28, 12),
    a = write('1P/Halley', t);
  check('an address says what and when', a === '#/astro/universe/1P%2FHalley/2061-07-28T12:00Z', a);
  check('and is read back as it was', read(a).id === '1P/Halley' && read(a).t === t, read(a));
  check('without a moment it means now', write('mars') === '#/astro/universe/mars' && read('#/astro/universe/mars').t === null);
  check('a day alone is its noon', read('#/astro/universe/mars/2040-01-02').t === Date.UTC(2040, 0, 2, 12));
  check(
    'a browser may write the colon in its own way',
    read('#/astro/universe/mars/2040-01-02T03%3A04Z').t === Date.UTC(2040, 0, 2, 3, 4),
  );
  check(
    'names with a slash and a year stay whole',
    read('#/astro/universe/' + encodeURIComponent('C/1995 O1')).id === 'C/1995 O1',
  );
  check('a slash may also stand as it is', read('#/astro/universe/1P/Halley').id === '1P/Halley');
  check('a day that does not exist is no day', read('#/astro/universe/mars/2040-13-45').t === null);
  check('the empty universe and other screens', read('#/astro/universe').id === null && read('#/map/world') === null);
  check('what cannot be read does no harm', read('#/astro/universe/%E0%A4%A').id === '%E0%A4%A');
}

/* ---- lengths ---- */
{
  const store = {};
  globalThis.localStorage ??= {
    getItem: k => store[k] ?? null,
    setItem: (k, v) => (store[k] = String(v)),
    removeItem: k => delete store[k],
  };
  globalThis.dispatchEvent ??= () => {};
  const { setUnits } = await import('../js/core/units.js'),
    { local, round, say, told } = await import('../js/astro/lengths.js'),
    LY = 9460730472580.8,
    one = t => /^(1|2|5)(0*)( (million|billion|trillion))? (km|m|ft|miles?|light years?)$|^(10|20|50|100|200|500) (million|billion) /.test(t) || /^0\.[125] light years$/.test(t), // prettier-ignore
    all = Array.from({ length: 900 }, (_, i) => 10 ** (-3 + i * 0.029)).filter(x => x < 4e22);
  for (const us of [false, true]) {
    setUnits(us);
    const bad = all.map(x => say(round(x)).replace(/,/g, '')).filter(t => !one(t) && !/^0\.[125] miles$/.test(t));
    check(`the scale is a round number at every size (${us ? 'miles' : 'km'})`, !bad.length, bad.slice(0, 8));
    check(
      'and never longer than what was asked for',
      all.every(x => round(x) <= x * 1.000001 && round(x) > x * 0.39),
    );
  }
  check('miles are really miles', say(384400) === '238,855 miles' && say(40.2e12) === '4.25 light years', say(384400));
  check('a text is told in miles and Fahrenheit', local('−139 °C, 1,500 km wide') === '−218 °F, 930 miles wide', local('−139 °C, 1,500 km wide')); // prettier-ignore
  setUnits(false);
  check('and left alone for everybody else', local('−139 °C, 1,500 km wide') === '−139 °C, 1,500 km wide');
  check(
    'nobody has to know what an AU is',
    say(7479894) === '7.48 million km' && !all.some(x => /AU/.test(say(x))),
    say(7479894),
  );
  const rows = told([['From the Earth', '0.915 AU'], ['Its orbit', 'from 3.2 AU to 5.01 AU'], null, ['Kind', 'Planet']]);
  check(
    'where it is used, the kilometres stand beside it, and how long light takes',
    rows[0][1] === '0.915 AU (137 million km, light takes 7.6 minutes)' &&
      rows[1][1] === 'from 3.2 AU (480 million km) to 5.01 AU (749 million km)' &&
      rows[2] === null &&
      rows[3][1] === 'Planet',
    rows,
  );
  check('a year and a light year are no AU', told([['Name', 'AU Microscopii, 31.7 light years']])[0][1] === 'AU Microscopii, 31.7 light years'); // prettier-ignore
  check('one light year', say(LY) === '1 light year');
}

const site = await serve(),
  br = await browser({ maps: true });
const SPACE = 'canvas.space',
  LIST = readFileSync(new URL('../js/universe/layers.js', import.meta.url), 'utf8'),
  /** Only what a test needs: every layer has tests of its own. */
  few = l => LIST + `\nLAYERS.splice(0, 99, ...LAYERS.filter(([id]) => ${JSON.stringify(l)}.includes(id)));\n`,
  uni = (p, f, x) =>
    p.evaluate(
      ([c, x]) => new Function('U', 'x', `return (${c})(U, x)`)(document.querySelector('canvas.space').universe, x),
      [String(f), x],
    ),
  chosen = p => uni(p, U => U.chosen?.id ?? null),
  /** Waits until something holds, and asks for a picture each time. */
  until = async (p, f, x, ms = 15000 * SLOW) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await uni(p, f, x).catch(() => null);
      if (v) return v;
      await uni(p, U => U.draw()).catch(() => {});
      await p.waitForTimeout(80);
    }
    return null;
  },
  near = (p, id) =>
    until(
      p,
      (U, id) => {
        const x = U.items.find(id),
          pl = x?.at(U.days());
        return pl && U.away(pl) < Math.max(U.viewing(x), x.r * 6) * 1.5;
      },
      id,
    ),
  hash = (p, ok) => p.waitForFunction(s => new RegExp(s).test(location.hash), ok, { timeout: 20000 * SLOW }).then(() => true, () => false), // prettier-ignore
  /** Without a graphics chip the picture would keep the page from everything else, so it only moves when it is asked to. */
  still = async p => {
    await p.waitForFunction(s => document.querySelector(s)?.universe, SPACE, { timeout: 30000 * SLOW });
    await p.evaluate(async s => {
      const U = document.querySelector(s).universe;
      await U.ready;
      U.play(false);
      U.draw();
    }, SPACE);
  },
  ready = async (opts = {}, at = '#/astro/universe', keep = {}, layers = ['stars', 'planets']) => {
    const ctx = await context(br, { viewport: { width: 1180, height: 760 }, reducedMotion: 'reduce', ...opts });
    await ctx.addInitScript(k => {
      if (localStorage.getItem('hb.universe.level')) return;
      for (const [a, b] of Object.entries({ level: 'low', ...k })) localStorage.setItem('hb.universe.' + a, JSON.stringify(b));
    }, keep);
    await ctx.route('**/js/universe/layers.js', r => r.fulfill({ contentType: 'text/javascript', body: few(layers) }));
    const x = await open(ctx, site.base, at);
    await still(x.p);
    return { ...x, ctx };
  };

/* ---- back to where one was ---- */
async function back() {
  const { p, errs, ctx } = await ready({}, '#/astro/universe', { met: 1 }),
    backB = p.locator('.ubuttons .btn', { hasText: 'Back' });
  check('at the beginning there is nothing to go back to', await backB.isDisabled());
  const go = async name => {
    await p.keyboard.press('/');
    await p.keyboard.type(name);
    await p.waitForFunction(
      n => document.querySelector('.ures [role=option][aria-selected=true]')?.textContent.includes(n),
      name,
      { timeout: 20000 * SLOW },
    );
    await p.keyboard.press('Enter');
  };
  await go('Saturn');
  check('a flight leads away', await near(p, 'saturn'));
  await until(p, () => !document.querySelector('.ubuttons .btn').disabled);
  check('and now there is a way back', await backB.isEnabled());
  await backB.click();
  check('the button leads back to the Earth', await near(p, 'earth'));
  await go('Mars');
  await near(p, 'mars');
  await go('Jupiter');
  await near(p, 'jupiter');
  await p.evaluate(s => document.querySelector(s).focus(), SPACE);
  await p.keyboard.press('b');
  check('the key B goes back too', await near(p, 'mars'));
  await p.keyboard.press('Backspace');
  check('and so does Backspace, one place after the other', await near(p, 'earth'));
  check('without leaving the page', /^#\/astro/.test(await p.evaluate(() => location.hash)));
  await p.keyboard.press('/');
  await p.keyboard.type('marb');
  await p.keyboard.press('Backspace');
  check('in the search these keys are only letters', (await p.inputValue('.ufind input')) === 'mar');
  check('no error on the way (back)', !errs.length, errs);
  await ctx.close();
}

/* ---- the address, the day in it, and the next visit ---- */
async function address() {
  const { p, errs, ctx } = await ready(
      { kept: true, viewport: { width: 1000, height: 640 } },
      '#/astro/universe/saturn/2040-01-02T03:04Z',
      {
        met: 1,
      },
    ),
    when = () => uni(p, U => [U.S.live, new Date(U.S.t).toISOString().slice(0, 16)]);
  check('a link opens the right place', (await near(p, 'saturn')) && (await chosen(p)) === 'saturn', await chosen(p));
  check('on the day that it names', (await when()).join() === 'false,2040-01-02T03:04', await when());
  // somewhere else, by hand: a little beside the thing, which an address alone could not tell
  await uni(p, U => {
    U.jump('jupiter', { far: 6e6, from: [0.2, 0.9, 0.3] });
    U.choose('jupiter');
    U.draw();
  });
  const view = U => {
      const v = U.rel(U.where('jupiter')),
        n = Math.hypot(...v);
      return v.map(x => x / n).concat(n);
    },
    same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < (i < 3 ? 0.01 : a[3] * 0.01)),
    was = await uni(p, view);
  check('the address follows what one is at', await hash(p, '^#/astro/universe/jupiter/2040-01-02T03:04Z$'), await p.evaluate(() => location.hash)); // prettier-ignore
  await p.reload();
  await still(p);
  await until(p, U => U.chosen?.id === 'jupiter');
  check('a page that is loaded again shows the same picture', same(was, await uni(p, view)), [was, await uni(p, view)]);
  check('of the same day', (await when()).join() === 'false,2040-01-02T03:04', await when());

  // over to the map and back: everything stands as it was left
  await p.evaluate(() => (location.hash = '#/investigate'));
  await p.waitForFunction(
    () => document.body.dataset.area === 'investigate' && !document.querySelector(' .universe')?.isConnected,
  );
  await p.goBack();
  await p.waitForFunction(s => document.querySelector(s)?.getBoundingClientRect().height > 100, SPACE);
  await p.waitForTimeout(400);
  check('coming back from another screen changes nothing', same(was, await uni(p, view)), [was, await uni(p, view)]);

  // the same link once more is a wish to go there
  await uni(p, U => (U.jump('mars'), U.choose('mars'), U.draw()));
  await p.evaluate(() => (location.hash = '#/astro/universe/neptune'));
  check('a link that is followed meanwhile leads there', (await near(p, 'neptune')) && (await chosen(p)) === 'neptune');

  await hash(p, 'neptune/2040');
  // now again, and a visit without any address
  await p.evaluate(() => [...document.querySelectorAll('.sky .btn')].find(b => b.textContent === 'Now').click());
  check('now needs no day in the address', await hash(p, '^#/astro/universe/neptune$'), await p.evaluate(() => location.hash));
  const q = await ctx.newPage();
  await q.goto(site.base + '#/astro/universe');
  await still(q);
  check('the next visit goes on there', (await near(q, 'neptune')) && (await chosen(q)) === 'neptune', await chosen(q));
  check('no error on the way (address)', !errs.length, errs);
  await ctx.close();

  // what nobody can read leads to the Earth, not to an empty picture
  const bad = await ready({}, '#/astro/universe', { met: 1, last: { at: { p: [1, null] }, q: 7 } });
  check('a broken note of the last visit is left aside', await near(bad.p, 'earth'));
  check('no error on the way (broken note)', !bad.errs.length, bad.errs);
  await bad.ctx.close();
}

/* ---- the copied link ---- */
async function link() {
  const { p, ctx } = await ready({}, '#/astro/universe/mars/2035-09-15T10:00Z', { met: 1, folded: false });
  await p.evaluate(() => {
    const put = t => ((window.COPIED = t), Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: put } });
  });
  await near(p, 'mars');
  await p.click('.ufacts >> text="Copy link"');
  const copied = await p.evaluate(() => window.COPIED);
  check('the link that one copies says the day as well', /#\/astro\/universe\/mars\/2035-09-15T10:00Z$/.test(copied), copied);
  const facts = await p.locator('.ufacts').first().textContent();
  check('the facts speak of kilometres', /Distance from the Sun[\d.]+ AU \(\d+ million km, light takes \d+ minutes\)/.test(facts) && !/\d AU(?! \()/.test(facts), facts.slice(0, 500)); // prettier-ignore
  await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(true));
  await p.waitForFunction(() =>
    /Distance from the Sun[\d.]+ AU \([\d.]+ million miles/.test(document.querySelector('.ufacts').textContent),
  );
  const miles = await p.locator('.ufacts').first().textContent();
  check('and of miles for those who have chosen them', /Diameter[\d,]+ miles/.test(miles) && !/\d km\b/.test(miles), miles.slice(0, 500)); // prettier-ignore
  await ctx.close();
}

/* ---- names in the picture of something else, and the welcome ---- */
async function names() {
  const { p, errs, ctx } = await ready({ viewport: { width: 1280, height: 720 } }, '#/astro/universe', {}, [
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
        { id: 'x-4', name: 'Quiet Galaxy', kind: 'galaxy', rank: 70, r: 3000 * LY, at: at(1.5e6, 3e6, 0) },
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
    return { on: await look('x-cloud'), off: await look(null) };
  });
  check(
    'names of things behind it stay out of the picture of a nebula',
    !shown.on.some(n => /Remnant|Famous Galaxy/.test(n)) && shown.off.some(n => /Remnant|Famous Galaxy/.test(n)),
    shown,
  );
  check('numbers of a catalogue also beside it', !shown.on.includes('Sharpless 54'), shown.on);
  check('what belongs to it keeps its name', shown.on.includes('Cluster 77') && shown.on.includes('Painted Pillar'), shown.on);
  check('and so does what is known, beside it', shown.on.includes('Quiet Galaxy'), shown.on);

  /* comets that nobody can see are worked out in turns */
  await uni(p, U => U.complete);
  const moved = await uni(p, async U => {
    U.jump('earth');
    for (let i = 0; i < 70; i++) U.draw();
    const all = await U.items.list('comet', 0, 5000),
      note = () => all.map(i => i.rel[0]),
      count = (a, b) => a.filter((v, i) => v !== b[i]).length,
      step = km => ((U.cam.at.p[0] += km), U.draw());
    const a = note();
    step(50);
    const b = note();
    for (let i = 0; i < 40; i++) step(50);
    const c = note();
    U.jump('saturn');
    U.draw();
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

  await p.setViewportSize({ width: 740, height: 360 });
  const fills = () => p.evaluate(() => document.querySelector('.universe').classList.contains('fill'));
  await p.waitForFunction(() => document.querySelector('.universe.fill'), null, { timeout: 8000 * SLOW }).catch(() => {});
  check('held sideways the picture takes the whole screen by itself', await fills());
  const h = await p.evaluate(() => document.querySelector('canvas.space').getBoundingClientRect().height);
  check('from top to bottom', h >= 350, h);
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

await together([back, address, link, names, hand], e => check('the test itself', false, String(e.stack).slice(0, 900)), 2);
await br.close();
site.close();
done();
