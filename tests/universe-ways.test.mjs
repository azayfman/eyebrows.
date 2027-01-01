// Ways through the universe that one expects from any app: back, home, the clock on a phone, an address that says where and when one is, going
// on where one was, and lengths in round numbers and in the reader's own units.
import { SLOW, browser, checks, serve, together } from './lib.mjs';
import { SPACE, chosen, hash, near, pages, still, uni, until } from './universe-page.mjs';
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
  br = await browser({ maps: true }),
  ready = pages(br, site);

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
  /** Whether all words are about the thing with this id and name: what is chosen, the facts, the scale and the address. */
  const about = async (id, name) => {
    await until(p, (U, n) => document.querySelector('.uscale').textContent.includes(` at ${n}`), name);
    const ok = await hash(p, `^#/astro/universe/${id}$`),
      got = await uni(p, U => ({ chosen: U.chosen?.id, facts: document.querySelector('.ufacts .uname').textContent, scale: document.querySelector('.uscale').textContent, hash: location.hash })); // prettier-ignore
    return [ok && got.chosen === id && got.facts === name && got.scale.endsWith(` at ${name}`), got];
  };
  check('and then all words are about the place where one is again', ...(await about('mars', 'Mars')));
  // what one flies to has often been chosen before that: by the first press of two, or to read about it
  await uni(p, U => U.choose('venus'));
  await p.keyboard.press('f');
  await near(p, 'venus');
  await p.keyboard.press('b');
  check(
    'also when one had chosen first and then flown',
    (await near(p, 'mars')) && (await chosen(p)) === 'mars',
    await chosen(p),
  );
  await uni(p, U => (U.choose('venus'), U.choose('jupiter'), U.choose(null)));
  await go('Neptune');
  await near(p, 'neptune');
  await p.keyboard.press('b');
  check('and when one had let go of everything', (await near(p, 'mars')) && (await chosen(p)) === 'mars', await chosen(p));
  await p.keyboard.press('f');
  check('the key F stays there', await near(p, 'mars'));
  await p.keyboard.press('b');
  check('and from there one goes back to the same place', (await near(p, 'mars')) && (await chosen(p)) === 'mars');
  await p.keyboard.press('Backspace');
  check('and so does Backspace, one place after the other', (await near(p, 'earth')) && (await chosen(p)) === 'earth');
  check('without leaving the page', /^#\/astro/.test(await p.evaluate(() => location.hash)));
  await uni(p, U => (U.jump('saturn'), U.choose(null), U.draw()));
  check('the address says where one is, also when nothing is chosen', await hash(p, '^#/astro/universe/saturn$'), await p.evaluate(() => location.hash)); // prettier-ignore
  await p.keyboard.press('/');
  await p.keyboard.type('marb');
  await p.keyboard.press('Backspace');
  check('in the search these keys are only letters', (await p.inputValue('.ufind input')) === 'mar');
  check('no error on the way (back)', !errs.length, errs);
  await ctx.close();
}

/* ---- the address, the day in it, and the next visit ---- */
async function address() {
  const { p, errs, ctx } = await ready({ kept: true }, '#/astro/universe/saturn/2040-01-02T03:04Z', {
      met: 1,
    }),
    when = () => uni(p, U => [U.S.live, new Date(U.S.t).toISOString().slice(0, 16)]);
  check('a link opens the right place', (await near(p, 'saturn')) && (await chosen(p)) === 'saturn', await chosen(p));
  check('on the day that it names', (await when()).join() === 'false,2040-01-02T03:04', await when());
  // somewhere else, by hand: a little beside the thing, which an address alone could not tell
  await uni(p, U => {
    U.jump('jupiter', { far: 6e6, from: [0.2, 0.9, 0.3] });
    U.choose('jupiter');
    U.draw();
  });
  const view = (U, id) => {
      const v = U.rel(U.where(id)),
        n = Math.hypot(...v);
      return v.map(x => x / n).concat(n);
    },
    same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < (i < 3 ? 0.01 : a[3] * 0.01)),
    was = await uni(p, view, 'jupiter');
  check('the address follows what one is at', await hash(p, '^#/astro/universe/jupiter/2040-01-02T03:04Z$'), await p.evaluate(() => location.hash)); // prettier-ignore
  await p.reload();
  await still(p);
  await until(p, U => U.chosen?.id === 'jupiter');
  check('a page that is loaded again shows the same picture', same(was, await uni(p, view, 'jupiter')), [
    was,
    await uni(p, view, 'jupiter'),
  ]);
  check('of the same day', (await when()).join() === 'false,2040-01-02T03:04', await when());

  // over to the map and back: everything stands as it was left
  await p.evaluate(() => (location.hash = '#/investigate'));
  await p.waitForFunction(
    () => document.body.dataset.area === 'investigate' && !document.querySelector(' .universe')?.isConnected,
  );
  await p.goBack();
  await p.waitForFunction(s => document.querySelector(s)?.getBoundingClientRect().height > 100, SPACE);
  await p.waitForTimeout(400);
  check('coming back from another screen changes nothing', same(was, await uni(p, view, 'jupiter')), [
    was,
    await uni(p, view, 'jupiter'),
  ]);

  // the same link once more is a wish to go there
  await uni(p, U => (U.jump('mars'), U.choose('mars'), U.draw()));
  await p.evaluate(() => {
    location.hash = '#/astro/universe/neptune';
    dispatchEvent(new PageTransitionEvent('pagehide')); // the address is written down at this very moment
  });
  check('a link that is followed meanwhile leads there', (await near(p, 'neptune')) && (await chosen(p)) === 'neptune');

  await hash(p, 'neptune/2040');
  // now again, and a visit without any address
  await p.evaluate(() => [...document.querySelectorAll('.sky .btn')].find(b => b.textContent === 'Now').click());
  check('now needs no day in the address', await hash(p, '^#/astro/universe/neptune$'), await p.evaluate(() => location.hash));
  const q = await ctx.newPage();
  await q.goto(site.base + '#/astro/universe');
  await still(q);
  check('the next visit goes on there', (await near(q, 'neptune')) && (await chosen(q)) === 'neptune', await chosen(q));
  // it writes down where it was when it is left, in Firefox a moment after close() is done, so it is left first
  await q.goto('about:blank');
  await q.close();
  // the app opened from the home screen of a phone has no address at all
  await uni(p, U => {
    U.jump('neptune', { far: 9e5, from: [0.3, -0.5, 0.8] });
    U.choose('neptune');
    U.draw();
    dispatchEvent(new PageTransitionEvent('pagehide'));
  });
  const mine = await uni(p, view, 'neptune');
  const r = await ctx.newPage();
  await r.goto(site.base);
  await still(r);
  await until(r, U => U.chosen?.id === 'neptune');
  const again = await uni(r, view, 'neptune');
  check('and so does the app that is opened without an address', same(mine, again), [mine, again]);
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

await together([back, address, link], e => check('the test itself', false, String(e.stack).slice(0, 900)), 2);
await br.close();
site.close();
done();
