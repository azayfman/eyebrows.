// The search at the top: places, screens, map layers, the Universe, websites and companies from one box, on a computer and a phone.
import fs from 'node:fs/promises';
import { serve, browser, context, open, checks, phone, together } from './lib.mjs';
const { base, close } = await serve(),
  br = await browser(),
  { check, done } = checks('find');

// a tab that is added to a board, to Investigate or to the Fusion Center can be found by its name
{
  const { SCREENS, BOARDTABS } = await import('../js/find-names.js'),
    known = new Set([...SCREENS, ...BOARDTABS.map(b => b.slice(2))].map(s => s[0])),
    tabs = async (file, from, to) => {
      const s = await fs.readFile(new URL('../' + file, import.meta.url), 'utf8'),
        i = s.indexOf(from);
      return i < 0 ? [] : [...s.slice(i, s.indexOf(to, i)).matchAll(/\['\w+', '([^']+)'/g)].map(m => m[1]);
    },
    all = [
      ...(await tabs('js/map/boards.js', "crimes = board('Crime'", '\n};')),
      ...(await tabs('js/inv/tabbar.js', 'export const PARTS = [', '\n];')),
      ...(await tabs('js/fusion/fusion.js', "['over', 'Overview']", 'filter(Boolean)')),
    ],
    // found under another name, or a part of a screen that is found
    other = ['Near a place', 'Happening now', 'Overview', 'Ask', 'Search'],
    lost = all.filter(n => !known.has(n) && !other.includes(n));
  check('every tab can be found by its name', all.length > 40 && !lost.length, [all.length, lost]);
}

// and the other names of map layers belong to layers that exist
{
  const { LAYERNAMES } = await import('../js/find-names.js'),
    s = await fs.readFile(new URL('../js/map/layers.js', import.meta.url), 'utf8'),
    lost = Object.keys(LAYERNAMES).filter(id => !s.includes(`id: '${id}'`));
  check('other names stand for layers that are there', !lost.length, lost);
}

const asked = [],
  answers = {
    'photon.komoot.io': u => {
      asked.push(u);
      const at = (name, state, country, countrycode, lat, lon) => ({
        geometry: { coordinates: [lon, lat] },
        properties: { name, state, country, countrycode, type: 'city' },
      });
      // one small town that is the best known place of its name, and one that is not
      if (/Norfolk/.test(u))
        return {
          features: [
            at('Norfolk', 'England', 'United Kingdom', 'GB', 52.67, 0.95),
            at('Norfolk', 'Virginia', 'United States', 'US', 36.85, -76.29),
            at('Norfolk', 'New York', 'United States', 'US', 44.8, -74.99),
          ],
        };
      if (/Kalispell/.test(u)) return { features: [at('Kalispell', 'Montana', 'United States', 'US', 48.197, -114.316)] };
      if (/Olympia/.test(u))
        return {
          features: [
            at('Olympia', 'Western Greece', 'Greece', 'GR', 37.6447, 21.6247),
            at('Olympia', 'Washington', 'United States', 'US', 47.045, -122.895),
          ],
        };
      return {
        features: /tower/i.test(u)
          ? [
              {
                geometry: { coordinates: [-0.0754, 51.5055] },
                properties: { name: 'Tower Bridge', city: 'London', country: 'United Kingdom', countrycode: 'GB' },
              },
            ]
          : [],
      };
    },
  },
  jobs = [];
for (const [on, opts] of [
  ['computer', { viewport: { width: 1280, height: 800 } }],
  ['phone', phone],
])
  jobs.push(async () => {
    const c = await context(br, { ...opts, answers }),
      { p, errs } = await open(c, base, '#/fusion'),
      box = '.goto.top input',
      list = '.goto.top .sugg';
    await p.waitForSelector('#view .panel');
    /** Types something and gives the groups of the list: { title: [lines] }. */
    const look = async (text, want) => {
        await p.fill(box, text);
        await p.waitForSelector(`${list} button:has-text("${want}")`, { timeout: 15000 }).catch(() => {});
        return p.evaluate(
          s =>
            Object.fromEntries(
              [...document.querySelectorAll(s + ' [role=group]')].map(g => [
                g.getAttribute('aria-label'),
                [...g.querySelectorAll('button')].map(b => b.textContent.replace(/\s+/g, ' ')),
              ]),
            ),
          list,
        );
      },
      has = (l, group, re) => l[group]?.some(t => re.test(t)),
      /** Types something, presses Go or a line of the list, and waits for what must come. */
      to = async (text, line, there, what) => {
        await p.fill(box, text);
        if (line) await p.click(`${list} button:has-text("${line}")`, { timeout: 15000 });
        else await p.press(box, 'Enter');
        const ok = await p.waitForFunction(there, null, { timeout: 25000 }).then(
          () => true,
          () => false,
        );
        check(`${on}: ${what}`, ok, await p.evaluate(() => location.hash + ' ' + document.querySelector('#toasts')?.innerText));
      };

    let l = await look('earthquakes', 'Map layer');
    check(
      `${on}: “earthquakes” is a layer and a board`,
      has(l, 'On the map', /^Earthquakes/) && has(l, 'Screens', /^Earthquakes/),
      l,
    );
    const [w, page] = await p.evaluate(s => {
      const r = document.querySelector(s).getBoundingClientRect();
      return [
        [r.left, r.right, innerWidth],
        [document.documentElement.scrollWidth, innerWidth],
      ];
    }, list);
    check(`${on}: the list stays inside the window`, w[0] >= 0 && w[1] <= w[2] && page[0] <= page[1], { w, page });
    l = await look('submarine cables', 'Internet cables');
    check(
      `${on}: a layer is found under another name, which is told`,
      has(l, 'On the map', /^Internet cables Map layer, Internet: submarine cables/),
      l,
    );
    l = await look('fusion', 'Fusion Center');
    check(`${on}: “fusion” is a screen`, has(l, 'Screens', /^Fusion Center/), l);
    l = await look('whois', 'Websites');
    check(
      `${on}: “whois” leads to the tab that knows it`,
      has(l, 'Screens', /^Websites/) && has(l, 'Lookups and tools', /tools? of others/),
      l,
    );
    l = await look('Mars', 'Planet');
    check(
      `${on}: Mars is a planet first`,
      Object.keys(l)[0] === 'In the Universe' && has(l, 'In the Universe', /^Mars Planet/),
      l,
    );
    l = await look('example.com', 'website');
    check(
      `${on}: a website can be looked up, and nothing else is offered`,
      Object.keys(l).join() === 'Look it up in Investigate',
      l,
    );
    l = await look('Boeing', 'company');
    check(`${on}: a company can be looked up`, has(l, 'Search further', /^Look up “Boeing” as a company/), l);
    // a European vehicle number with a letter O in it, where a zero belongs
    l = await look('WVWZZZ1JZXW00O001', 'vehicle');
    check(
      `${on}: a vehicle number with a slip is offered as one, and it says what it is read as`,
      /^Look up “WVWZZZ1JZXW000001” as a vehicle number.*the letter O as a zero/.test(l['Search further']?.[0]) &&
        has(l, 'Search further', /“WVWZZZ1JZXW00O001” as a username/) &&
        !has(l, 'Search further', /^Streets/),
      l,
    );
    // the same in groups, one of which is of letters alone
    l = await look('WVWZZ Z1JZX W00O001', 'vehicle');
    check(
      `${on}: so is one that is typed in groups`,
      /^Look up “WVWZZZ1JZXW000001” as a vehicle number.*the letter O as a zero/.test(l['Search further']?.[0]) &&
        !has(l, 'Search further', /^Streets/),
      l,
    );
    const LINK = 'https://example.com/map?pos=2.2945,48.8584';
    l = await look(LINK, 'Somalia');
    check(
      `${on}: a link that does not say which number is the latitude gives both places`,
      /^48\.85840, 2\.29450 .*Paris.*France/.test(l.Places?.[0]) && /^2\.29450, 48\.85840 .*Somalia/.test(l.Places?.[1]),
      l,
    );
    l = await look('@48.8584,2.2945,17z', 'This position');
    check(
      `${on}: a piece of a link is a position, and nobody is offered to look it up`,
      has(l, 'Places', /^48\.85840, 2\.29450/) && !has(l, 'Search further', /^Streets/),
      l,
    );
    check(`${on}: typing asks nobody outside`, !asked.length, asked);
    for (const text of ['WVWZZZ1JZXW00O001', 'WVWZZZ 1JZXW00O001', LINK]) {
      await p.fill(box, text);
      await p.press(box, 'Enter');
      await p.waitForSelector(`${list}:not([hidden]) p.note:not(:has(.spin))`, { timeout: 15000 }).catch(() => {});
      const said = await p.evaluate(s => document.querySelector(s).innerText, list);
      check(
        `${on}: Go with “${text}” asks nobody and says why`,
        !asked.length && (text === LINK ? /does not say which.*48\.85840.*Somalia/s : /number of a vehicle.*Look up/s).test(said),
        [asked, said],
      );
    }

    await to(
      'JFK',
      '',
      () => /John F\. Kennedy/.test(document.querySelector('.side.r')?.textContent),
      'an airport code leads to the airport on the map',
    );
    await to(
      'Active fires',
      '',
      () =>
        document.querySelector('.lay input:checked') &&
        /Active fires” is on the map/.test(document.querySelector('#toasts').textContent),
      'the name of a layer switches it on',
    );
    check(
      `${on}: exactly that layer is on`,
      await p.evaluate(() =>
        [...document.querySelectorAll('.lay')].some(x => /Active fires/.test(x.textContent) && x.querySelector('input').checked),
      ),
    );
    await to(
      'Tower Bridge',
      '',
      () => /Tower Bridge/.test(document.querySelector('.side.r')?.textContent),
      'a building is found with Go',
    );
    check(`${on}: for that OpenStreetMap was asked once`, asked.length === 1, asked);
    // one name, several places
    await to(
      'Ontario',
      '',
      () => /Province, Canada/.test(document.querySelector('.side.r .namesakes')?.closest('.panel').textContent),
      'Ontario is the province',
    );
    await p.click('.side.r .namesakes button:has-text("California")');
    check(
      `${on}: and the other Ontario is one press away, with a way back`,
      await p
        .waitForSelector('.side.r .namesakes button:has-text("Province, Canada")', { timeout: 15000 })
        .then(() => p.locator('.side.r').innerText())
        .then(t => /Ontario\s+California, United States/.test(t)),
      await p.locator('.side.r').innerText(),
    );
    await p.evaluate(() => [...document.querySelectorAll('.side.r button')].find(b => b.textContent === 'Close').click());
    await to(
      'Bali',
      '',
      () => {
        const b = [...document.querySelectorAll('.goto.top .sugg:not([hidden]) button')].map(x => x.textContent);
        return /^Bali\s*Province, Indonesia/.test(b[0]) && b.some(x => /India$/.test(x)) && !document.querySelector('.namesakes');
      },
      'with Bali it asks which one, the island first',
    );
    await to(
      'Olympia',
      '',
      () => {
        const b = [...document.querySelectorAll('.goto.top .sugg:not([hidden]) button')].map(x => x.textContent);
        return /^Olympia\s*Western Greece, Greece/.test(b[0]) && /^Olympia\s*Washington, United States/.test(b[1]);
      },
      'a small town of the list that shares its name with a better known place is not taken for it',
    );
    await to(
      'Norfolk',
      '',
      () => {
        const b = [...document.querySelectorAll('.goto.top .sugg:not([hidden]) button')].map(x => x.textContent),
          of = t => b.filter(x => x.startsWith('Norfolk') && x.includes(t)).length;
        return (
          /^Norfolk\s*County, United Kingdom/.test(b[0]) && of('Virginia') === 1 && of('New York') === 1 && of('Kingdom') === 1
        );
      },
      'with Norfolk it asks which one, each of them once',
    );
    await to(
      'Kalispell',
      '',
      () =>
        /Kalispell/.test(document.querySelector('.side.r')?.textContent) &&
        !document.querySelector('.goto.top .sugg:not([hidden])'),
      'and one that is the best known place of its name is',
    );
    await to(
      'Essex',
      '',
      () => /Essex\s*County, United Kingdom/.test(document.querySelector('.side.r .namesakes')?.closest('.panel').textContent),
      'Essex is the county in England, with the town in Maryland one press away',
    );
    await to(
      'drought',
      'Board under',
      () => /^#\/map\/environment/.test(location.hash) && !document.querySelector('.board').hidden,
      'a board opens',
    );
    await to('miles', '', () => document.querySelector('dialog[open] select[aria-label="Units"]'), 'a setting opens Settings');
    await p.keyboard.press('Escape');
    await to(
      'https://www.example.com/page',
      '',
      () =>
        location.hash === '#/investigate/network' &&
        document.querySelector('.desk .from') &&
        document.querySelector('.desk form input')?.value === 'example.com',
      'a website is looked up under Websites',
    );
    await to(
      'Boeing',
      'company',
      () => location.hash === '#/investigate/corporate' && document.querySelector('.desk form input')?.value === 'Boeing',
      'a company is looked up under Companies',
    );
    await to(
      'Full footprint',
      '',
      () => document.activeElement.closest('details')?.dataset.recipe === 'full',
      'a lookup in steps waits for a name',
    );
    await to(
      'photo',
      'Tools about',
      () =>
        location.hash === '#/investigate/tools' &&
        /^\d+ tools?$/.test(document.querySelector('.desk [role=status]')?.textContent),
      'the tool directory is searched',
    );
    await to(
      'night sky',
      '',
      () =>
        location.hash === '#/astro/sky' &&
        document.querySelector('.astro button[aria-pressed=true]')?.textContent === 'Night sky',
      'a part of Astro opens',
    );
    await to(
      'Nowhereville Q',
      '',
      () => /No place is called/.test(document.querySelector('.goto.top .sugg')?.textContent),
      'what does not exist is said, with other ways on',
    );

    // keys
    await p.evaluate(() => (location.hash = '#/fusion/over'));
    await p.waitForSelector('.tabs [aria-selected=true]:has-text("Overview")');
    await p.fill(box, '');
    await p.focus('#view');
    await p.keyboard.press('/');
    check(`${on}: the key / leads to the box`, await p.evaluate(s => document.activeElement === document.querySelector(s), box));
    await p.keyboard.type('sat');
    await p.waitForSelector(list + ' button');
    await p.keyboard.press('ArrowDown');
    check(`${on}: arrow keys reach the list`, await p.evaluate(() => !!document.activeElement.closest('.sugg')));
    await p.keyboard.press('Escape');
    check(`${on}: Escape closes it and keeps the word`, (await p.isHidden(list)) && (await p.inputValue(box)) === 'sat');
    check(`${on}: no errors`, !errs.length, errs.join(' | '));
    asked.length = 0;
    await c.close();
  });

/* the first visit: a small welcome, once, and the Help window behind it */
for (const [on, opts] of [
  ['computer', { viewport: { width: 1280, height: 800 } }],
  ['phone', phone],
])
  jobs.push(async () => {
    const c = await context(br, { ...opts, answers, first: true }),
      { p, errs } = await open(c, base, '#/fusion');
    const came = await p.waitForSelector('.hello', { timeout: 30000 }).then(
      () => true,
      () => false,
    );
    check(`${on}: the first visit is welcomed`, came);
    check(
      `${on}: the welcome leaves the screen usable`,
      await p.evaluate(() => {
        const r = document.querySelector('.hello').getBoundingClientRect();
        return (
          r.left >= 0 &&
          r.right <= innerWidth &&
          r.bottom <= innerHeight &&
          r.height < innerHeight / 2.5 &&
          !document.querySelector('dialog[open]')
        );
      }),
    );
    await p.click('.hello button:has-text("ten things")');
    await p.waitForSelector('dialog[open][aria-label="Help"]');
    check(
      `${on}: it leads to ten things to try`,
      (await p.locator('dialog .tries button').count()) === 10 && !(await p.locator('.hello').count()),
    );
    await p.click('dialog .tries button:has-text("behind a website")');
    await p
      .waitForFunction(
        () => location.hash === '#/investigate/network' && document.activeElement.matches('.desk form input'),
        null,
        { timeout: 20000 },
      )
      .catch(() => {});
    check(
      `${on}: a thing to try takes one there, with the cursor in its box`,
      await p.evaluate(() => location.hash === '#/investigate/network' && document.activeElement.matches('.desk form input')),
      await p.evaluate(() => location.hash + ' ' + document.activeElement.outerHTML.slice(0, 200)),
    );
    // every one of them, on one of the two
    if (on === 'computer')
      for (const [name, right] of [
        [
          'earthquakes',
          () =>
            [...document.querySelectorAll('.lay')].some(
              x => /^Earthquakes/.test(x.textContent) && x.querySelector('input').checked,
            ),
        ],
        ['live camera', () => location.hash === '#/cameras' && document.querySelector('.camhead')],
        [
          'crimes near',
          () => /^#\/map\/crime/.test(location.hash) && document.querySelector('.board:not([hidden]) .crimeboard input'),
        ],
        [
          'stands out',
          () =>
            /^#\/fusion\/over/.test(location.hash) &&
            document.querySelector('.tabs [aria-selected=true]')?.textContent === 'Overview',
        ],
        ['sky above', () => location.hash === '#/astro/sky' && document.querySelector('#astroplace')],
        [
          'Saturn',
          () =>
            /^#\/astro\/universe/.test(location.hash) &&
            document.querySelector('.astro button[aria-pressed=true]')?.textContent === 'Universe',
        ],
        ['company', () => location.hash === '#/investigate/corporate' && document.activeElement.matches('.desk form input')],
        [
          'photo was taken',
          () => location.hash === '#/investigate/geoint' && /pin/.test(document.querySelector('.desk')?.textContent),
        ],
        [
          'plate readers',
          () =>
            /^#\/map\/surveillance(\/|$)/.test(location.hash) && // the map soon adds what it shows
            /Plan a route|Route/.test(document.querySelector('.board:not([hidden])')?.textContent),
        ],
      ]) {
        await p.click('#top button[aria-label="Help"]');
        await p.click(`dialog .tries button:has-text("${name}")`);
        const ok = await p.waitForFunction(right, null, { timeout: 30000 }).then(
          () => true,
          () => false,
        );
        check(
          `to try: “${name}” opens what it says`,
          ok,
          await p.evaluate(() => location.hash + ' ' + document.querySelector('#view').innerText.slice(0, 200)),
        );
      }
    await p.click('#top button[aria-label="Help"]');
    const t = await p.innerText('dialog[open]');
    check(
      `${on}: Help explains the parts, the marks and the ${on === 'phone' ? 'phone' : 'keys'}`,
      /What each part is for/.test(t) &&
        /What the marks mean/.test(t) &&
        /Name match only/.test(t) &&
        /Find anything, from every screen/.test(t) === (on !== 'phone'),
      t,
    );
    await p.keyboard.press('Escape');
    // what Help says the map shows has to be among its layers
    const shows = /from (\w+) and (\w+) to (\w+) and ([\w ]+?)\./.exec(t)?.slice(1) || [],
      gone = [];
    for (const name of shows) {
      await p.fill('.goto.top input', name);
      await p
        .waitForSelector('.goto.top .sugg [aria-label="On the map"] button', { timeout: 15000 })
        .catch(() => gone.push(name));
      await p.fill('.goto.top input', '');
      await p.waitForSelector('.goto.top .sugg', { state: 'hidden' });
    }
    check(`${on}: Help names only layers that are there`, shows.length === 4 && !gone.length, [shows, gone]);
    await p.reload();
    await p.waitForFunction(() => window.highbrowStarted);
    await p.waitForTimeout(4500);
    check(`${on}: the second visit is not`, !(await p.locator('.hello').count()));
    check(`${on}: welcome and Help without errors`, !errs.length, errs.join(' | '));
    await c.close();
  });

/* the Universe welcomes by itself, and has no room for a second card */
jobs.push(async () => {
  const c = await context(br, { first: true });
  await c.route('**/js/universe/universe.js', r => r.abort()); // the frame around it is enough here
  const { p } = await open(c, base, '#/astro/universe');
  await p.waitForSelector('.astro.whole');
  await p.waitForFunction(() => window.highbrowStarted);
  await p.waitForTimeout(6000);
  check('a first visit that begins in the Universe has one welcome only', !(await p.locator('.hello').count()));
  await p.click('.astro button:text-is("Night sky")');
  check(
    'the general one comes on the next screen',
    await p.waitForSelector('.hello', { timeout: 15000 }).then(
      () => true,
      () => false,
    ),
  );
  await p.click('.astro button:text-is("Universe")');
  check('and steps aside when the Universe opens under it', await p.locator('.hello').isHidden());
  await c.close();
});

/* no search service answers */
jobs.push(async () => {
  const c = await context(br, {
      answers: { 'photon.komoot.io': { status: 500, body: '' }, 'nominatim.openstreetmap.org': { status: 500, body: '' } },
    }),
    { p } = await open(c, base, '#/fusion');
  await p.waitForSelector('#view .panel');
  await p.fill('.goto.top input', 'Tower Bridge');
  await p.press('.goto.top input', 'Enter');
  await p.waitForSelector('.goto.top .sugg .note:not(:has(.spin))', { timeout: 30000 }).catch(() => {});
  const t = await p.innerText('.goto.top .sugg');
  check(
    'without an answer from outside it says so and does not claim that the place does not exist',
    /did not answer/.test(t) && !/No place/.test(t),
    t,
  );
  await p.fill('.goto.top input', 'Kalispell');
  await p.press('.goto.top input', 'Enter');
  const small = await p
    .waitForSelector('.goto.top .sugg .note:not(:has(.spin)) ~ [role=group] button:has-text("Montana, United States")', {
      timeout: 30000,
    })
    .then(() => p.innerText('.goto.top .sugg'))
    .catch(e => String(e));
  check(
    'a small town that could not be compared with others of its name is offered, not taken',
    /did not answer/.test(small) && /Kalispell\s*Montana, United States/.test(small),
    small.slice(0, 300),
  );
  await c.close();
});
// one after the other: they share what was asked outside
await together(jobs, e => check('no step breaks off', false, e.stack), 1);
await br.close();
await close();
done();
