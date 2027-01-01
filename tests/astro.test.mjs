// The Astro screen in a real browser. Outside sources are switched off or answered from here.
import { browser, chromium, checks, context, open, phone, serve, SLOW, told } from './lib.mjs';
const { check, done } = checks('astro');
let broken = null; // a data file that arrives damaged
const site = await serve(path => (broken && path.endsWith(`data/${broken}.json`) ? 'not json' : undefined)),
  br = await browser(),
  asked = []; // addresses outside

const answers = {
  'photon.komoot.io': u => {
    asked.push(u);
    return u.includes('Kleinkleckersdorf')
      ? {
          features: [
            {
              properties: { name: 'Kleinkleckersdorf', country: 'Germany', countrycode: 'DE', type: 'village' },
              geometry: { coordinates: [13.1, 51.2] },
            },
          ],
        }
      : { features: [] };
  },
};
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const list = '.picklist .item',
  tab = (p, name) => p.click(`.picklist [role=tab]:text-is("${name}")`),
  mode = (p, name) => p.click(`.viewtabs >> text="${name}"`),
  text = (p, s) => p.locator(s).first().innerText(),
  frames = p => p.evaluate(() => +document.querySelector('.stage canvas').dataset.frames || 0),
  fact = (p, name) =>
    p.evaluate(n => [...document.querySelectorAll('.chosen dt')].find(d => d.textContent === n)?.nextSibling.textContent, name),
  /** Pixels in the colour of the ring around what is selected. */
  ring = p =>
    p.evaluate(() => {
      const c = document.querySelector('.stage canvas'),
        a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < a.length; i += 4)
        if (Math.abs(a[i] - 201) < 4 && Math.abs(a[i + 1] - 155) < 4 && Math.abs(a[i + 2] - 255) < 4) n++;
      return n;
    }),
  /** Waits until something holds, but not for longer than three seconds (more on a slow machine). Gives back the milliseconds, or 0. */
  within = async (p, holds, ms = 3000 * SLOW) => {
    const t = Date.now();
    while (Date.now() - t < ms) {
      if (await holds()) return Date.now() - t || 1;
      await p.waitForTimeout(50);
    }
    return 0;
  },
  /** Puts a value into a date field the way typing does, also one the field would not let a test type. */
  goTo = async (p, value) => {
    await p.evaluate(v => {
      const i = document.querySelector('.skytools input[type=datetime-local]');
      i.focus();
      i.value = v;
    }, value);
    await p.click('.skytools >> text="Go to date"');
    await p.waitForTimeout(250);
  },
  pick = async (p, t, words) => {
    await tab(p, t);
    await p.fill('.picklist input[type=search]', words);
    await p.locator(list).first().click();
    await p.waitForTimeout(80);
  },
  ready = async (ctx, hash = '#/astro') => {
    const x = await open(ctx, site.base, hash);
    await x.p.waitForSelector('.dates .item >> nth=5');
    await x.p.waitForFunction(() => !document.querySelector('.picklist .spin'));
    return x;
  };

/* ---- time, facts, dates: a viewer in New York ---- */
async function time() {
  const ctx = await context(br, { answers, timezoneId: 'America/New_York' }),
    { p, errs } = await ready(ctx);
  check(
    'the clock is shown from the start, with its time zone',
    /\d\d:\d\d (GMT-[45]|E[SD]T)/.test(await text(p, '.clock')),
    await text(p, '.clock'),
  );
  let n = await frames(p);
  await p.waitForTimeout(2600);
  const real = (await frames(p)) - n;
  check('real time moves the picture once a second', real < 8 && (await within(p, async () => (await frames(p)) - n >= 2)), real);
  await p.selectOption('.skytools select', '60');
  n = await frames(p);
  const was = await text(p, '.clock');
  check(
    'one minute a second moves the picture and the clock',
    // much more often than once a second
    await within(p, async () => (await frames(p)) - n > 6 && (await text(p, '.clock')) !== was, 1600 * SLOW),
    (await frames(p)) - n,
  );

  // somebody types a date; until the button is pressed the clock runs on, and must not write over it
  const typed = await p.evaluate(() => {
      const i = document.querySelector('.skytools input[type=datetime-local]');
      i.focus();
      i.value = '2031-05-06T07:08';
      i.blur();
      return i.value;
    }),
    then = await frames(p);
  await within(p, async () => (await frames(p)) - then > 2);
  const left = await p.inputValue('.skytools input[type=datetime-local]');
  check('a typed date stays while time runs on', left === typed, left);
  await p.click('.skytools >> text="Go to date"');
  check('and is used', /6 May 2031/.test(await text(p, '.clock')), await text(p, '.clock'));
  await goTo(p, '20270-01-01T10:00');
  check('a mistyped year says what is allowed', /1000 to 3000/.test(await told(p)), await told(p));
  n = await frames(p);
  await p.click('text="From above"');
  check('and the picture goes on working', await within(p, async () => (await frames(p)) > n));

  await p.click('.skytools >> text="Pause"');
  // a slow computer still has a picture under way, so it is given a few tries
  check(
    'nothing is drawn while nothing moves',
    await within(p, async () => {
      n = await frames(p);
      await p.waitForTimeout(900);
      return (await frames(p)) === n;
    }),
    (await frames(p)) - n,
  );
  await goTo(p, '2030-03-15T12:00');
  check('the date box goes to the date', /15 Mar 2030, 12:00/.test(await text(p, '.clock')), await text(p, '.clock'));

  // step by step, with buttons, also over the end of a month
  for (const [name, want] of [
    ['One day on', '16 Mar 2030, 12:00'],
    ['One month back', '16 Feb 2030, 12:00'],
    ['One hour back', '16 Feb 2030, 11:00'],
    ['One hour on', '16 Feb 2030, 12:00'],
    ['One month on', '16 Mar 2030, 12:00'],
    ['One day back', '15 Mar 2030, 12:00'],
  ]) {
    await p.getByRole('button', { name, exact: true }).click();
    check(`the button "${name}"`, (await text(p, '.clock')).startsWith(want), await text(p, '.clock'));
  }
  await goTo(p, '2030-01-31T12:00');
  await p.getByRole('button', { name: 'One month on', exact: true }).click();
  check(
    'a month after 31 January is the last day of February',
    /^28 Feb 2030/.test(await text(p, '.clock')),
    await text(p, '.clock'),
  );
  await goTo(p, '2030-03-15T12:00');

  // the bar says what it is, and folds away
  check(
    'the time bar begins with the clock and its date',
    await p.evaluate(() => {
      const b = document.querySelector('.skytools').firstElementChild;
      return b.matches('button[aria-expanded=true]') && !!b.querySelector('svg') && /^Time/.test(b.innerText);
    }),
  );
  check('and says that time stands still', (await text(p, '.pace')) === 'Stopped', await text(p, '.pace'));
  check('running backwards is called that', (await p.locator('.skytools >> text="Run time backwards"').count()) === 1);
  await p.click('.timehead');
  check(
    'a press folds the controls away and leaves the date',
    !(await p.locator('.skytools input[type=range]').isVisible()) && (await p.locator('.clock').isVisible()),
  );
  await p.click('.timehead');
  check('and another brings them back', await p.locator('.skytools input[type=range]').isVisible());

  // typing a second date, key by key
  const second = p.locator('.dates input[type=date]');
  if (chromium) {
    await second.click({ position: { x: 14, y: 12 } });
    await p.keyboard.type('04152031', { delay: 25 });
  } else await second.fill('2031-04-15'); // other engines have their own order of day, month and year
  check('the second date can be typed', (await second.inputValue()) === '2031-04-15', await second.inputValue());
  const heads = await p.locator('.dates th[scope=col]').allInnerTexts();
  check('the comparison names the chosen days', heads.includes('15 Mar 2030') && heads.includes('15 Apr 2031'), heads);

  // facts follow the time without losing the keyboard
  await pick(p, 'Planets', 'moon');
  const phase = await fact(p, 'Phase');
  await p.locator('.chosen >> text="Save"').focus();
  await p.selectOption('.skytools select', '86400');
  await p.locator('.chosen .btn[aria-pressed]').focus();
  await p.waitForTimeout(2600);
  check('facts follow the time', phase && (await fact(p, 'Phase')) !== phase, [phase, await fact(p, 'Phase')]);
  await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(true));
  const warm = await fact(p, 'Temperature');
  await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(false));
  check('temperatures follow the choice of units', warm === '−279 to 261 °F' && /°C$/.test(await fact(p, 'Temperature')), warm);
  check('and the keyboard stays on its button', await p.evaluate(() => document.activeElement.closest('.chosen') !== null));
  await p.keyboard.press('Enter');
  check(
    'saving keeps the keyboard there too',
    await p.evaluate(
      () => document.activeElement.textContent === 'Saved' && document.activeElement.getAttribute('aria-pressed') === 'true',
    ),
  );
  const first = await text(p, '.dates .item .s');
  await p.mouse.move(600, 400);
  check(
    'the list of dates follows the time',
    await within(p, async () => (await text(p, '.dates .item .s')) !== first, 5000 * SLOW),
  );

  // the end of the calendar
  const times = async () => (await told(p)).split('1000 to 3000').length,
    said = await times();
  await goTo(p, '3000-12-29T10:00');
  check(
    'time stops at the end of the calendar and says so',
    await within(
      p,
      async () => (await p.locator('.skytools >> text="Play"').count()) > 0 && (await times()) > said,
      15000 * SLOW,
    ),
  );

  // events
  await p.click('.skytools >> text="Now"');
  await goTo(p, '2026-12-30T10:00');
  await p.selectOption('.dates select', 'eclipses');
  await p.locator('.dates .item').first().waitFor(); // the dates are worked out in steps, so that nothing stands still
  const ecl = await p.locator('.dates .item').allInnerTexts();
  check(
    'the next eclipses are listed for the place',
    /Ring-shaped eclipse of the Sun/.test(ecl[0]) && /6 Feb 2027, 1\d:\d\d/.test(ecl[0]) && /Greenwich/.test(ecl[0]),
    ecl[0],
  );
  check('more than a year of them', ecl.length >= 6 && ecl.some(t => /20(28|29)/.test(t)), ecl.length);
  await p.selectOption('.dates select', '');
  for (let i = 0; i < 4; i++) await p.click('.dates >> text="Show more"');
  const all = await p.locator('.dates .item').allInnerTexts();
  check('the list goes on for more than a year', all.length > 100 && /2028/.test(all.at(-1)), [all.length, all.at(-1)]);
  const rows = p.locator('.dates tr.pick'),
    top = async () => (await rows.count()) && (await rows.first().locator('td').first().innerText()).split('\n')[0], // its size stands below it
    before = await top();
  await p.locator('.dates .item', { hasText: 'March equinox' }).first().click();
  check('an equinox shows the Sun, not the Earth', (await text(p, '.chosen h3')) === 'Sun', await text(p, '.chosen h3'));

  // asteroids that pass
  // the list follows the jump to March a moment later
  check('the asteroids that pass follow the time', await within(p, async () => ![0, before].includes(await top())), before);
  const name = await top();
  await rows.filter({ hasText: name }).first().click(); // the list may have grown at the top since
  await p
    .waitForFunction(n => document.querySelector('.chosen h3')?.textContent === n, name, { timeout: 15000, polling: 200 })
    .catch(() => {});
  const row = await rows.allInnerTexts();
  check(
    'the list of asteroids has sizes and speeds',
    row.length > 0 && row.every(t => /(\d (m|km)( wide)?|size not known)\n?\s/.test(t) && /\d km\/s/.test(t)),
    row[0],
  );
  // the same table stands on the page of JPL's Center for Near-Earth Object Studies: a brightness of 22 is 110 to 240 m
  const sizes = await p.evaluate(async () => {
    const { sizeOf } = await import('./js/astro/objects.js');
    return [22, 27.4, 17].map(H => sizeOf(['x', '', 0, 0, H])).concat(sizeOf(['99942 Apophis (2004 MN4)', '', 0, 0, 19.09]));
  });
  check(
    'sizes follow from the brightness',
    sizes.join('; ') === '110 to 240 m; 8.8 to 20 m; 1.1 to 2.4 km; about 340 m wide',
    sizes,
  );
  check('an asteroid that passes can be opened', (await text(p, '.chosen h3')) === name, [name, await text(p, '.chosen h3')]);
  check('no page errors', !errs.length, errs);

  // leaving the screen
  await p.selectOption('.skytools select', '86400');
  await p.evaluate(() => (window.pic = document.querySelector('.stage canvas')));
  await p.evaluate(() => (location.hash = '#/investigate'));
  await p.waitForTimeout(600);
  const gone = () => p.evaluate(() => window.pic.dataset.frames);
  let a;
  check(
    'nothing is drawn after leaving Astro',
    await within(p, async () => {
      a = await gone();
      await p.waitForTimeout(700);
      return (await gone()) === a;
    }),
    [a, await gone()],
  );
  await p.evaluate(() => (location.hash = '#/astro'));
  check('it goes on when coming back', await within(p, async () => +(await gone()) > +a));
  await ctx.close();
}

/* ---- what can be selected, the night sky, the place ---- */
async function things() {
  const ctx = await context(br, { answers }),
    { p, errs } = await ready(ctx);
  await tab(p, 'Asteroids');
  for (const n of ['Ceres', 'Vesta', 'Pallas']) {
    await p.fill('.picklist input[type=search]', n);
    check(n + ' is in the list', (await p.locator(list).count()) > 0);
  }
  await p.fill('.picklist input[type=search]', 'zzz');
  check('a search without a match says so', /matches “zzz”/.test(await text(p, '.picklist')));
  await pick(p, 'Asteroids', 'apophis');
  check('an asteroid is marked in the picture', await within(p, async () => (await ring(p)) > 30), await ring(p));
  check('and says how exact it is', /Within 2,000 km of JPL's path/.test(await fact(p, 'How exact')), await fact(p, 'How exact'));

  await pick(p, 'Missions', 'voyager 1');
  check(
    'launch dates are the real ones',
    (await fact(p, 'Launched')) === '5 Sept 1977' || (await fact(p, 'Launched')) === '5 Sep 1977',
    await fact(p, 'Launched'),
  );
  await pick(p, 'Missions', 'chandrayaan-2');
  const words = await p.evaluate(async () => {
    const { setUnits } = await import('./js/core/units.js'),
      say = () => document.querySelector('.chosen .note').textContent,
      out = [say()];
    for (const us of [true, false]) {
      setUnits(us);
      out.push(say());
    }
    return out;
  });
  check(
    'what is said about a craft follows the units at once',
    /\d km up/.test(words[0]) && /\d mi(les)? up/.test(words[1]) && words[2] === words[0],
    words,
  );
  await pick(p, 'Missions', 'juice');
  await goTo(p, '2020-01-01T00:00');
  check('a craft before its launch says why it is not there', /launched on 14 Apr 2023/.test(await text(p, '.chosen')));
  await p.click('.chosen >> text="Go to it"');
  check('"Go to it" says so too', /launched on 14 Apr 2023/.test(await told(p)));
  await goTo(p, '2032-06-01T00:00');
  check(
    'and after its known path it is at its planet, marked as an estimate',
    await within(
      p,
      async () => /It is at Jupiter on this day/.test(await text(p, '.chosen')) && (await fact(p, 'How exact')) === 'An estimate',
    ),
    await text(p, '.chosen'),
  );
  await p.click('.skytools >> text="Now"');

  await pick(p, 'Planets', 'saturn');
  check(
    "Saturn's rings and lean are given",
    /^Open by \d+\.\d°/.test(await fact(p, 'Rings')) && (await fact(p, 'Axis leans by')) === '26.7°',
  );
  check('the number of moons names its source', /JPL's list/.test(await fact(p, 'Known moons')));
  await pick(p, 'Planets', 'mercury');
  check('no moons is shown as 0', (await fact(p, 'Known moons')) === '0');
  await p.click('text="Overview"');
  await p.waitForTimeout(80);
  const box = await p.locator('.stage canvas').boundingBox();
  await p.mouse.click(box.x + 20, box.y + box.height - 20);
  check('a click on empty space clears the selection', /Click a planet/.test(await text(p, '.chosen')));

  // the sky
  await p.locator('.viewtabs >> text="Night sky"').focus();
  await p.keyboard.press('Enter');
  check(
    'changing the view keeps the keyboard on the button',
    await p.evaluate(() => document.activeElement.textContent === 'Night sky'),
  );
  await p.waitForTimeout(100);
  check('planets say whether they are up', /Up now|Below/.test(await text(p, list + ' .s')));
  await pick(p, 'Stars', 'alnair');
  check(
    'the brightest Alnair comes first and is the one in Grus',
    (await fact(p, 'Magnitude')) === '1.73' && /^Grus/.test(await fact(p, 'Constellation')),
  );
  await pick(p, 'Stars', 'felis');
  check('Felis has its constellation', /^Hydra/.test(await fact(p, 'Constellation')));
  await goTo(p, '2027-07-25T00:00');
  await pick(p, 'Planets', 'pluto');
  check('Pluto is marked in the night sky', await within(p, async () => (await ring(p)) > 30), await ring(p));
  check(
    'it has times for rising and setting',
    /UTC/.test(await fact(p, 'Next rises')) && /° high/.test(await fact(p, 'Next highest')),
  );
  const canvas = p.locator('.stage canvas');
  check(
    'the picture tells screen readers about its keys',
    (await canvas.getAttribute('role')) === 'application' && /Arrow keys/.test(await canvas.getAttribute('aria-label')),
  );
  await canvas.focus();
  let n = await frames(p);
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('+');
  check('arrow keys and plus work', await within(p, async () => (await frames(p)) > n));
  await p.keyboard.press('Escape');
  check('Escape clears the selection', /Click a planet/.test(await text(p, '.chosen')));

  await mode(p, 'Solar system');
  await pick(p, 'Planets', 'earth');
  await mode(p, 'Night sky');
  await p.click('.chosen >> text="Go to it"');
  await p.waitForSelector('.viewtabs [aria-pressed="true"]:has-text("Solar system")', { timeout: 9000 }).catch(() => {});
  await within(p, async () => (await ring(p)) > 30);
  check(
    'the Earth is shown from outside, not in its own sky',
    (await p.getAttribute('.viewtabs >> text="Solar system"', 'aria-pressed')) === 'true' && (await ring(p)) > 30,
  );

  // the place
  await mode(p, 'Night sky');
  const place = async q => {
    await p.fill('#astroplace', q);
    await p.click('text="Set place"');
    await p.waitForTimeout(500);
  };
  await place('Berlin');
  check('a known city is found without asking anyone', !asked.length && (await p.inputValue('#astroplace')) === 'Berlin', asked);
  check(
    'the page says where other places are looked up',
    /photon\.komoot\.io.*nominatim\.openstreetmap\.org/s.test(await text(p, '.options')),
  );
  await place('Burgos');
  check(
    'several cities with one name are offered without asking anyone',
    !asked.length && (await p.locator('.options .item').count()) > 1 && /Spain/.test(await text(p, '.options .item')),
    [asked, await text(p, '.options')],
  );
  await place('Kleinkleckersdorf');
  check(
    'a place that is not in the list is looked up',
    asked.length === 1 && (await p.evaluate(() => JSON.parse(localStorage['hb.home']).lat)) === 51.2,
  );
  await place('Qwertzuiopstadt');
  check(
    'a place that nobody knows leaves the old one',
    /could not be reached/.test(await text(p, '.options')) &&
      (await p.evaluate(() => JSON.parse(localStorage['hb.home']).lat)) === 51.2,
  );
  check('eclipses are for the new place', /for Kleinkleckersdorf/.test(await text(p, '.dates')));
  check('no page errors', !errs.length, errs);
  await ctx.close();
}

/* ---- missing files and pictures ---- */
async function failures() {
  let host = '';
  const ctx = await context(br, {
      answers: {
        'cds.unistra.fr': u => (host && u.includes(host + '.') ? { status: 200, contentType: 'image/png', body: PIXEL } : null),
        'images-api.nasa.gov': {
          collection: {
            items: [
              {
                data: [{ title: 'M2-F2 lifting body', nasa_id: 'a', description: 'An aircraft' }],
                links: [{ href: 'https://x.invalid/1.jpg' }],
              },
              {
                data: [{ title: 'Messier 2', nasa_id: 'b', description: 'A cluster' }],
                links: [{ href: 'https://x.invalid/2.jpg' }],
              },
            ],
          },
        },
      },
    }),
    { p, errs } = await ready(ctx);
  const shown = await p.locator('.skynote').innerText();
  check('a damaged file is named', /The list of stars could not be loaded/.test(shown), shown);
  await tab(p, 'Missions');
  check('the other lists are there', (await p.locator(list).count()) >= 60);
  await p.evaluate(() => {
    localStorage['hb.astro.saved'] = '["planet:TRAPPIST-1 e"]';
    localStorage['hb.universe.called'] = '{"planet:TRAPPIST-1 e":"TRAPPIST-1 e"}';
  });
  await tab(p, 'Saved');
  check(
    'what was saved in the universe has its name',
    (await text(p, list)).replace(/\s+/g, ' ') === 'TRAPPIST-1 e In the universe',
  );
  await tab(p, 'Missions');
  await mode(p, 'Night sky');
  await p.waitForSelector(`${list}:has-text("Hubble")`);
  const wanderers = await text(p, '.picklist');
  check(
    'the night sky shows the planets and the space stations without the stars',
    (await p.locator(list).count()) === 13 && /Pluto/.test(wanderers) && /Tiangong/.test(wanderers),
    wanderers,
  );
  await tab(p, 'Stars');
  check('the empty list says why', /could not be loaded/.test(await text(p, '.picklist')));
  broken = null;
  await p.click('.skynote >> text="Try again"');
  await p.waitForSelector(list);
  check('trying again brings the stars', (await p.locator(list).count()) === 100 && (await p.locator('.skynote').isHidden()));

  // pictures: first no server answers, then only the second
  await mode(p, 'Deep space');
  await p.waitForSelector('.gall .skypic:has-text("did not load")');
  check('a picture that does not arrive says so', true);
  await p.fill('.picklist input[type=search]', 'messier 2');
  await p.click(list + '[data-id="M2"]');
  await p.click('.chosen [role=tab]:text-is("Pictures")');
  await p.waitForSelector('.chosen .skypic:has-text("could not be reached")');
  host = 'alaskybis';
  await p.click('.chosen .skypic >> text="Try again"');
  await p.waitForFunction(() => document.querySelector('.chosen .skypic img')?.naturalWidth);
  check('the second server is used when the first one fails', true);
  await p.waitForSelector('.pics a');
  check(
    'pictures of other things with a similar name are left out',
    (await p.locator('.pics a').count()) === 1 && (await p.locator('.pics img').getAttribute('alt')) === 'Messier 2',
  );
  check('no page errors', !errs.length, errs);
  await ctx.close();
}

/** The names in the picture as they stand: which are there, and which cover each other or leave the picture. */
const names = p =>
    p.evaluate(() => {
      const cv = document.querySelector('.stage canvas'),
        n = cv.names,
        bad = [];
      n.forEach((a, i) => {
        if (a[0] < 0 || a[1] < 0 || a[2] > cv.clientWidth || a[3] > cv.clientHeight) bad.push(a[5] + ' is cut off');
        for (const b of n.slice(0, i))
          if (a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) bad.push(a[5] + ' over ' + b[5]);
      });
      return { named: n.map(a => a[5]), bad };
    }),
  WORLDS = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
async function named(p, screen) {
  for (const day of ['2026-12-31T12:00', '2027-06-15T12:00', '2028-03-01T12:00', '2030-10-10T12:00']) {
    await goTo(p, day);
    await p.waitForTimeout(250);
    const { named, bad } = await names(p);
    check(
      `${screen}, ${day.slice(0, 10)}: the Sun and all planets have their names`,
      WORLDS.every(n => named.includes(n)),
      named,
    );
    check(`${screen}, ${day.slice(0, 10)}: no name covers another`, !bad.length, bad);
  }
}

/* ---- names in the picture, and the missions ---- */
async function missions() {
  const ctx = await context(br, { answers }),
    { p, errs } = await ready(ctx);
  await named(p, 'desktop');
  await p.click('.viewtabs >> text="From above"');
  await p.waitForTimeout(200);
  check('from above no name covers another either', !(await names(p)).bad.length, (await names(p)).bad);
  await pick(p, 'Missions', 'mro');
  check('a mission is found by its short name', (await text(p, '.chosen h3')) === 'Mars Reconnaissance Orbiter');
  await goTo(p, '2027-01-02T12:00');
  check('one at Mars tells how it circles there', /In orbit around Mars, \d+ to \d+ km above/.test(await text(p, '.chosen')));
  check('and stands beside Mars', /^Mars, about [\d,]+ km/.test(await fact(p, 'Close to')), await fact(p, 'Close to'));
  // nobody publishes where exactly these are, so no distance is made up: not "about 0 km"
  for (const [find, on, at] of [
    ['tianwen', '2027-01-02T12:00', /^Mars$/],
    ['escapade blue', '2028-06-01T12:00', /^Mars$/],
    ['rosetta', '2015-08-13T12:00', /^67P/],
    ['dawn', '2017-01-01T12:00', /^1 Ceres$/],
  ]) {
    await pick(p, 'Missions', find);
    await goTo(p, on);
    check(
      `${find} is beside its goal, without a distance that nobody knows`,
      (await within(p, async () => at.test(await fact(p, 'Close to')))) && !/\bkm\b/.test(await fact(p, 'Close to')),
      await fact(p, 'Close to'),
    );
  }
  await pick(p, 'Missions', 'cassini');
  check(
    'a finished mission is in the list, with its end',
    /clouds of Saturn on 15 September 2017/.test(await text(p, '.chosen')),
  );
  await goTo(p, '2010-01-01T12:00');
  check(
    'and is found on its days',
    await within(p, async () => /^Saturn, about/.test(await fact(p, 'Close to'))),
    await fact(p, 'Close to'),
  );
  await pick(p, 'Missions', 'soho');
  await goTo(p, '2027-08-15T12:00');
  check(
    'SOHO stays near the Earth when its path has ended',
    /^Earth, about 1,\d00,000 km/.test(await fact(p, 'Close to')),
    await fact(p, 'Close to'),
  );
  await mode(p, 'Night sky');
  await p.waitForTimeout(300);
  check(
    'in the night sky no name covers another',
    !(await names(p)).bad.filter(x => / over /.test(x)).length,
    (await names(p)).bad,
  );
  check('no page errors', !errs.length, errs);
  await ctx.close();
}

/* ---- the place one looks at in another part of the app ---- */
async function elsewhere() {
  const chicago = { lat: 41.88, lon: -87.63, name: 'Chicago', by: 'map' },
    oslo = { name: 'Oslo', lat: 59.91, lon: 10.75 },
    start = async home => {
      const ctx = await context(br, { answers });
      await ctx.addInitScript(
        ([c, h]) => {
          if (localStorage.getItem('hb.here')) return;
          localStorage.setItem('hb.here', JSON.stringify({ ...c, at: Date.now() }));
          if (h) localStorage.setItem('hb.home', JSON.stringify(h));
        },
        [chicago, home],
      );
      return { ctx, ...(await ready(ctx)) };
    };
  const a = await start(null);
  check('without a place of its own Astro takes the one from the map', /are for Chicago/.test(await text(a.p, '.dates')));
  await a.ctx.close();
  const { ctx, p, errs } = await start(oslo);
  check('a place chosen here stays', /are for Oslo/.test(await text(p, '.dates')), (await text(p, '.dates')).slice(0, 90));
  await p.click('.dates >> text="Use Chicago"');
  check('and the other one is one press away', await within(p, async () => /are for Chicago/.test(await text(p, '.dates'))));
  check('then there is nothing left to offer', !(await p.locator('.dates >> text="Use Chicago"').count()));
  const kept = await p.evaluate(() =>
    [localStorage.getItem('hb.home'), localStorage.getItem('hb.here')].map(x => JSON.parse(x).name),
  );
  check('it is kept as the place of the sky', kept.join() === 'Chicago,Chicago', kept);
  check('no page errors', !errs.length, errs);
  await ctx.close();
}

/* ---- phone ---- */
async function small() {
  for (const [name, o] of [
    ['upright', phone],
    ['sideways', { ...phone, viewport: { width: 844, height: 390 } }],
    ['large sideways', { ...phone, viewport: { width: 932, height: 430 } }],
  ]) {
    const ctx = await context(br, { answers, ...o }),
      { p, errs } = await ready(ctx),
      y = s =>
        p
          .locator(s)
          .first()
          .evaluate(e => [e.getBoundingClientRect().top, e.getBoundingClientRect().bottom]);
    const [bar, pic, tools] = [await y('.viewtabs'), await y('.stage'), await y('.skytools')];
    check(`${name}: buttons do not cover the picture`, bar[1] <= pic[0] + 1 && pic[1] <= tools[0] + 1, [bar, pic, tools]);
    check(`${name}: the picture fits the screen`, pic[1] - pic[0] < o.viewport.height * 0.7 && pic[1] - pic[0] > 200, pic);
    await named(p, name);
    check(`${name}: no sideways scrolling`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.fill('.picklist input[type=search]', 'jupiter');
    await p.locator(list).first().tap();
    await p.waitForTimeout(900);
    const seen = await y('.stage'),
      sel = await y('.chosen');
    check(`${name}: after picking from the list the picture is in sight`, seen[0] >= 0 && seen[0] < 200, seen);
    check(`${name}: what is selected stands right below it`, Math.abs(sel[0] - (await y('.sky'))[1]) < 14);
    await p.click('.chosen >> text="Back to the list"');
    await p.waitForTimeout(500);
    const l = await y('.picklist');
    check(`${name}: and one press leads back to the list`, l[0] >= 0 && l[0] < o.viewport.height * 0.6, l);
    check(`${name}: no page errors`, !errs.length, errs);
    await ctx.close();
  }
}

try {
  broken = 'sky';
  await failures();
  await Promise.all([time(), things(), missions(), elsewhere(), small()]);
} finally {
  await br.close();
  site.close();
}
done();
