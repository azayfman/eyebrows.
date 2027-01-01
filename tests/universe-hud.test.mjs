// The frame over the universe in a real browser: search, choosing, facts, lists, layers, links, tours, keys, and the sheet of a phone.
import { readFileSync } from 'node:fs';
import { browser, checks, context, open, phone, serve, together } from './lib.mjs';
import { comparable, plan } from '../js/universe/hud/compare.js';
import { CREDITS, FAMOUS } from '../js/universe/hud/famous.js';
const { check, done } = checks('universe-hud');

/* ---- things beside each other at one scale ---- */
{
  const SUN = 695700,
    star = (name, r, teff) => plan({ id: name, name, kind: 'star', r: r * SUN, teff }),
    giant = star('Betelgeuse', 764, 3600),
    small = star('Sirius B', 0.0084, 25000),
    half = star('Some star', 0.5, 3800),
    world = plan({ id: 'jupiter', name: 'Jupiter', kind: 'planet', r: 69911 });
  check(
    'a giant stands beside the Sun and around the orbit of the Earth',
    giant.ring && /^Betelgeuse is 760 times as wide as the Sun\. .*beyond the orbit of Mars\.$/.test(giant.text),
    giant.text,
  );
  check(
    'all balls of a drawing have one scale',
    [giant, small, half, world].every(p => p.k > 0 && p.balls.every(b => b[1] > 0)) && giant.balls[0][1] * giant.k > 60,
    [giant, small, half, world].map(p => p.k),
  );
  check(
    'a white dwarf stands beside the Earth as well',
    small.balls.map(b => b[0]).join() === 'Sirius B,The Earth,The Sun' &&
      /The Sun is 120 times as wide as Sirius B/.test(small.text),
    small.text,
  );
  check(
    'a smaller star is told the other way round',
    /^The Sun is 2 times as wide as Some star\.$/.test(half.text) && !half.ring,
    half.text,
  );
  check(
    'every drawing has room for all its balls',
    [
      giant,
      half,
      world,
      star('Aldebaran', 45, 3900),
      star('Sirius', 1.7, 9900),
      plan({ id: 'x', name: 'WASP-17 b', kind: 'world-gas', r: 132000 }),
    ].every(p => p.mids.every((m, i) => m - p.balls[i][1] * p.k > 5 && m + p.balls[i][1] * p.k < 315)) &&
      world.balls.length === 2,
  );
  check('a planet stands beside the Earth', /^Jupiter is 11 times as wide as the Earth\.$/.test(world.text), world.text);
  check(
    'what has no size, and the Sun itself, have nothing beside them',
    !comparable({ id: 'x', kind: 'star', teff: 5000 }) &&
      !comparable({ id: 'sun', kind: 'star', teff: 5772, r: SUN }) &&
      !comparable({ id: 'M31', kind: 'galaxy', r: 1e18 }),
  );
  const bare = Object.values(FAMOUS)
    .flat()
    .filter(id => !/^(heic|weic|opo|potw)[\da-z]+$/.test(id) || !(CREDITS[id]?.length > 5));
  check('every famous picture says who made it', Object.keys(FAMOUS).length >= 50 && !bare.length, bare);
}
const site = await serve(),
  br = await browser({ maps: true });

const SPACE = 'canvas.space',
  // the frame needs something to fly to, not everything there is; each layer has a test of its own
  FEW =
    readFileSync(new URL('../js/universe/layers.js', import.meta.url), 'utf8') +
    `\nLAYERS.splice(0, 99, ...LAYERS.filter(([id]) => ['stars', 'planets'].includes(id)));\n`;
/** Runs code with the engine as U. */
const uni = (p, f, x) =>
    p.evaluate(
      ([c, x]) => new Function('U', 'x', `return (${c})(U, x)`)(document.querySelector('canvas.space').universe, x),
      [String(f), x],
    ),
  chosen = p => uni(p, U => U.chosen?.id ?? null),
  /** Waits until something holds. Pictures take long without a graphics chip, so it asks for one each time. */
  until = async (p, f, x, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await uni(p, f, x).catch(() => null);
      if (v) return v;
      await uni(p, U => U.draw()).catch(() => {});
      await p.waitForTimeout(60);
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
  /** Where a thing is on the page. */
  at = (p, id) =>
    uni(
      p,
      (U, id) => {
        const v = new U.THREE.Vector3(...U.rel(U.where(id))).applyQuaternion(U.cam.q.clone().invert()),
          F = U.h / 2 / Math.tan((U.cam.fov * Math.PI) / 360),
          r = U.canvas.getBoundingClientRect();
        return { x: r.left + U.w / 2 + (v.x / -v.z) * F, y: r.top + U.h / 2 - (v.y / -v.z) * F, front: v.z < 0 };
      },
      id,
    ),
  text = (p, s) => p.locator(s).first().innerText(),
  seen = (p, s) => p.locator(s).first().isVisible(),
  /** The picture only moves when it is asked to: without a graphics chip it would keep the page from everything else. */
  still = p =>
    p.evaluate(async s => {
      const U = document.querySelector(s).universe;
      await U.ready;
      U.play(false);
      U.draw();
    }, SPACE),
  // flights are followed in universe-flight.test.mjs; with less motion one is there at once
  ready = async (opts = {}, hash = '#/astro/universe', keep = {}) => {
    const ctx = await context(br, { viewport: { width: 960, height: 600 }, reducedMotion: 'reduce', ...opts });
    await ctx.addInitScript(k => {
      if (localStorage.getItem('hb.universe.level')) return;
      for (const [a, b] of Object.entries({ level: 'low', folded: false, ...k }))
        localStorage.setItem('hb.universe.' + a, JSON.stringify(b));
    }, keep);
    await ctx.route('**/js/universe/layers.js', r => r.fulfill({ contentType: 'text/javascript', body: FEW }));
    const x = await open(ctx, site.base, hash);
    await x.p.waitForFunction(s => document.querySelector(s)?.universe, SPACE, { timeout: 30000 });
    await still(x.p);
    return { ...x, ctx };
  };

/* ---- a computer, mostly by keyboard ---- */
async function desk() {
  const { p, errs, ctx } = await ready();
  check('the first visit explains how to fly', /Welcome/.test(await text(p, '.uintro')) && (await seen(p, '.uintro kbd')));
  check('the picture names its keys', /search/.test(await p.getAttribute(SPACE, 'aria-label')));
  await p.click('.uintro .btn.hot');
  check('the card can be put away', !(await seen(p, '.uintro')));
  await p.keyboard.press('?');
  check(
    'and opened again with the question mark, with the keyboard in it',
    await p.evaluate(() => document.querySelector('.uintro').contains(document.activeElement)),
  );
  await p.waitForTimeout(300);
  check('and only that, not the Help of the whole app as well', !(await p.locator('dialog[open]').count()));
  await p.click('.ucredits summary');
  check('it says where everything comes from', /Gaia[^]*CC BY-SA 4.0[^]*Planck/.test(await text(p, '.ucredits')));
  await p.keyboard.press('Escape');
  check('Escape closes it', !(await seen(p, '.uintro')));

  await p.keyboard.press('/');
  await p.keyboard.type('satu');
  await p.waitForSelector('.ures [role=option]');
  check('typing finds things', /Saturn/.test(await text(p, '.ures [role=option][aria-selected=true]')), await text(p, '.ures'));
  check('with their distance', /(km|AU)/.test(await text(p, '.ures [role=option] .s')));
  await p.keyboard.press('Enter');
  check('Enter flies there', await near(p, 'saturn'));
  check('and it is chosen', (await chosen(p)) === 'saturn');
  check('the keys fly again after a search', await p.evaluate(s => document.activeElement.matches(s), SPACE));
  await p.waitForSelector('.ufacts:not([hidden])');
  check('the facts name it', /Saturn/.test(await text(p, '.ufacts .uname')), await text(p, '.ufacts'));
  await p.keyboard.press('Control+k');
  await p.keyboard.type('qqqxyz');
  const nothing = await p
    .waitForFunction(() => /Nothing here is called “qqqxyz”/.test(document.querySelector('.ures').textContent), null, {
      timeout: 30000,
    })
    .catch(() => null);
  check('a search without a result says so', nothing, await text(p, '.ures'));
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await p.keyboard.press('/');
  await p.keyboard.type('sat');
  await p.evaluate(s => document.querySelector(s).focus(), SPACE);
  await p.waitForTimeout(500);
  check('a list that one has left does not open again', !(await seen(p, '.ures')));
  await p.evaluate(() => (document.querySelector('.ufind input').value = ''));

  await p.click('.ufacts >> text="Save"');
  check(
    'what is saved is in the list that all of Astro uses',
    (await p.evaluate(() => localStorage.getItem('hb.astro.saved'))) === '["saturn"]',
  );
  await p.click('.ubuttons >> text="Places"');
  await p.click('[data-list=saved]');
  check('and in the list here', /Saturn/.test(await text(p, '.uleft:not([hidden]) .uplain')));
  await p.click('.uleft:not([hidden]) >> text="All lists"');
  await p.click('[data-list=planet]');
  await p.waitForSelector('.uleft [data-id=mars]');
  await p.click('.uleft [data-id=mars]');
  check('a list flies there too', (await near(p, 'mars')) && (await chosen(p)) === 'mars');
  const hot = async us => {
    await p.evaluate(async us => (await import('./js/core/units.js')).setUnits(us), us);
    return p
      .waitForFunction(
        s => document.querySelector('.ufactlist').textContent.includes(s),
        us ? '−81 °F on average' : '−63 °C on average',
        {
          timeout: 20000,
        },
      )
      .then(
        () => true,
        () => false,
      );
  };
  check('how warm it is follows the choice of units', (await hot(true)) && (await hot(false)), await text(p, '.ufactlist'));
  await p.keyboard.press('Escape');
  check('Escape closes the list', !(await seen(p, '.uleft >> nth=0')));
  await p.click('.ubuttons >> text="Places"');
  await p.click('.uleft:not([hidden]) >> text="All lists"');
  await p.click('[data-list=visited]');
  check('the places one has been to are kept', /Mars[^]*Saturn/.test(await text(p, '.uleft:not([hidden]) .uplain')));
  await p.click('.ubuttons >> text="Places"');

  /* choosing in the picture */
  await uni(p, U => (U.jump('jupiter'), U.choose(null), U.draw()));
  await p.waitForSelector('.ufacts', { state: 'hidden' });
  const j = await at(p, 'jupiter');
  await p.mouse.click(j.x, j.y);
  check('a click chooses what is there', (await chosen(p)) === 'jupiter', await chosen(p));
  check('and its facts open', await seen(p, '.ufacts'));
  await p.mouse.click(j.x - 330, j.y + 60);
  check('a click beside it lets go', (await chosen(p)) !== 'jupiter', await chosen(p));
  await uni(p, U => (U.jump('mars', { far: 3e5 }), U.choose(null), U.draw()));
  const m = await at(p, 'mars');
  await p.mouse.dblclick(m.x, m.y);
  check('a double click flies there', (await near(p, 'mars')) && (await chosen(p)) === 'mars');

  /* layers */
  await p.click('.ubuttons >> text="Layers"');
  await p.waitForSelector('[data-layer=stars]');
  await p.click('[data-layer=stars]');
  check('a layer can be switched off', await uni(p, U => !U.layers.get('stars').shown));
  await p.selectOption('.uleft:not([hidden]) select', 'medium');
  check('another level of detail says when it counts', /next time/.test(await text(p, '.uleft:not([hidden])')));
  await p.selectOption('.uleft:not([hidden]) select', 'low');
  await p.reload();
  await p.waitForFunction(s => document.querySelector(s)?.universe, SPACE);
  await still(p);
  check('and stays off', await uni(p, U => !U.layers.get('stars').shown));
  check('the first card does not come back', !(await seen(p, '.uintro')));
  check('no error on the way (computer)', !errs.length, errs);
  await ctx.close();
}

/* ---- a link, the ladder and a tour ---- */
async function trips() {
  const { p, errs, ctx } = await ready({}, '#/astro/universe/neptune', { met: 1 });
  check('a link opens the right place', (await near(p, 'neptune')) && (await chosen(p)) === 'neptune', await chosen(p));
  await until(p, () => /Neptune/.test(document.querySelector('.uspot').textContent));
  check('the line below says where one is', /from Neptune|above Neptune/.test(await text(p, '.uspot')), await text(p, '.uspot'));
  await p.click('[data-step=earth]');
  check('the ladder takes one to the Earth', await near(p, 'earth'));
  check(
    'and shows it',
    await until(p, () => document.querySelector('[data-step=earth]').getAttribute('aria-current') === 'location'),
  );

  await p.click('.ubuttons >> text="Tours"');
  await p.click('[data-tour=solar]');
  await p.waitForFunction(() => /Moon/.test(document.querySelector('.utour .uname').textContent));
  check('a tour begins at its first stop', /1 of 14/.test(await text(p, '.utourname')), await text(p, '.utour'));
  await p.click('.utour >> text="Next"');
  await p.waitForFunction(() => /Venus/.test(document.querySelector('.utour .uname').textContent));
  check('and goes on', (await near(p, 'venus')) && /2 of 14/.test(await text(p, '.utourname')));
  check('with less motion it waits to be asked', !(await seen(p, '.utour >> text="Pause"')));
  await p.click('.utour >> text="Back"');
  await p.waitForFunction(() => /Moon/.test(document.querySelector('.utour .uname').textContent));
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.click('.utour >> text="Next"');
  await p.click('.utour >> text="Pause"');
  check('it can be paused', await seen(p, '.utour >> text="Go on"'));
  await p.click('.utour >> text="Close"');
  check('and ended, with the keys back at the picture', await p.evaluate(s => document.activeElement.matches(s), SPACE));
  // a stop in the past: only the Moon and this one are in the catalogues of this test
  await uni(p, U =>
    U.items.add([
      {
        id: 'x-ship',
        name: 'Artemis II',
        kind: 'craft',
        rank: 50,
        r: 1,
        view: 9000,
        at: d => (Math.abs(d - 9591.96) < 4 ? U.items.find('moon').at(d) : null),
        facts: () => [],
      },
    ]),
  );
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const was = await uni(p, U => [U.S.live, U.S.t]);
  await p.click('.ubuttons >> text="Tours"');
  await p.click('[data-tour=people]');
  await p.waitForFunction(() => /Moon/.test(document.querySelector('.utour .uname').textContent));
  await p.click('.utour >> text="Next"');
  await p.waitForFunction(() => /Artemis II/.test(document.querySelector('.utour .uname').textContent));
  const then = await uni(p, U => new Date(U.S.t).toISOString());
  check('a stop that is over is seen on its own day', then.startsWith('2026-04-06T23'), then);
  await p.click('.utour >> text="Close"');
  const now = await uni(p, U => [U.S.live, U.S.t]);
  check('and after the tour the clock is where it was', now[0] === was[0] && Math.abs(now[1] - was[1]) < 6e5, [was, now]);
  check('no error on the way (tour)', !errs.length, errs);
  await ctx.close();
}

/* ---- the famous pictures, and things beside each other ---- */
async function views() {
  const dot = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
    { p, errs, ctx } = await ready(
      { answers: { 'cdn.esawebb.org': { contentType: 'image/png', body: dot } } },
      '#/astro/universe',
      { met: 1 },
    ),
    show = id => uni(p, (U, id) => U.choose(U.items.find(id)), id);
  await uni(p, U => U.items.add([{ ...U.items.find('star:27989'), id: 'x-guess', name: 'Guess', guess: true }]));
  await show('star:27989'); // Betelgeuse
  await p.click('.ufacts [role=tab] >> text="Compare"');
  const said = await p.getAttribute('.ucompare svg', 'aria-label'),
    wide = await p.evaluate(() => [...document.querySelectorAll('.ucompare .ball')].map(c => c.getBoundingClientRect().width));
  check('a star can be seen beside the Sun', /times as wide as the Sun/.test(said) && (await seen(p, '.ucompare svg')), said);
  check('at the same scale', wide.length === 2 && wide[0] > 40 * wide[1], wide);
  await show('star:113368'); // Fomalhaut
  await p.click('.ufacts [role=tab] >> text="Photos"');
  await p.waitForFunction(() => document.querySelector('.ufamous img')?.complete);
  const line = await text(p, '.ufamous figcaption');
  check(
    'the picture of the Webb telescope comes first, with its credit',
    /^Webb\. Credit: NASA, ESA, CSA.*CC BY 4\.0/.test(line),
    line,
  );
  check('a click on it opens its page', (await p.getAttribute('.ufamous a', 'href')) === 'https://esawebb.org/images/weic2312a/');
  const fine = async id => (
    await show(id),
    await p.click('.ufacts [role=tab] >> text="Compare"'),
    await text(p, '.ucompare .fine')
  );
  check(
    'an estimated size is called that',
    !/estimated/.test(await fine('star:27989')) && /estimated/.test(await fine('x-guess')),
  );
  await ctx.route('**://cdn.esawebb.org/**', r => r.abort());
  await show('star:27321'); // Beta Pictoris
  await p.click('.ufacts [role=tab] >> text="Photos"');
  await p.waitForFunction(() => !document.querySelector('.ufamous'));
  check('without a connection it leaves no hole', (await text(p, '.upane')).length > 20, await text(p, '.upane'));
  check('no error on the way (views)', !errs.length, errs);
  await ctx.close();
}

/* ---- a phone ---- */
async function hand() {
  const { p, errs, ctx } = await ready(phone, '#/astro/universe', { met: 1 }),
    tall = () => p.evaluate(() => document.querySelector('.ufacts').offsetHeight),
    small = await p.evaluate(() =>
      [...document.querySelectorAll('.uhud button, .uhud input')]
        .filter(x => x.offsetWidth && !x.closest('.ufacts') && (x.offsetHeight < 44 || x.offsetWidth < 40))
        .map(x => x.outerHTML.slice(0, 80)),
    );
  check('everything is large enough for a thumb', !small.length, small);
  await uni(p, U => (U.jump('saturn'), U.choose(null), U.draw()));
  const s = await at(p, 'saturn');
  await p.touchscreen.tap(s.x, s.y);
  check('a tap chooses', (await chosen(p)) === 'saturn', await chosen(p));
  await p.waitForSelector('.ufacts:not([hidden])');
  await p.waitForTimeout(400);
  const low = await tall();
  check('the sheet leaves the picture in sight', low < 200, low);
  await p.tap('.ufacts .ugrip');
  await p.waitForFunction(h => document.querySelector('.ufacts').offsetHeight > h + 80, low);
  check('it can be pulled up', (await tall()) > low + 80);
  // what one looks at stays between the buttons and the sheet
  await p.waitForTimeout(900);
  const mid = await p.evaluate(() => {
    const r = document.querySelector('canvas.space').getBoundingClientRect();
    return [
      document.querySelector('.uhud .bar').getBoundingClientRect().bottom,
      r.top + r.height / 2,
      document.querySelector('.ufacts').getBoundingClientRect().top,
    ];
  });
  check('and the picture moves up with it', Math.abs(mid[1] - (mid[0] + mid[2]) / 2) < 25, mid);
  await p.tap('.ufacts [aria-label="Close the facts"]');
  check('and put away', !(await seen(p, '.ufacts')) && (await chosen(p)) === 'saturn');
  await p.waitForTimeout(700);
  check(
    'then the picture is whole again',
    await p.evaluate(() => {
      const [a, b] = ['canvas.space', '.universe'].map(q => document.querySelector(q).getBoundingClientRect().top);
      return Math.abs(a - b) < 1;
    }),
  );
  await p.tap('.uround');
  check('there is a stick for flying', await seen(p, '.upad'));
  check(
    'nothing stands out at the side',
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.uhud').scrollWidth <= innerWidth,
    ),
  );
  check('no error on the way (phone)', !errs.length, errs);
  await ctx.close();
}

await together([desk, trips, views, hand], e => check('the test itself', false, String(e.stack).slice(0, 900)), 1);
await br.close();
site.close();
done();
