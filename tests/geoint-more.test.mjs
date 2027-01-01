// Geoint, the rest of the screen: what a shadow tells, the weather, Find a spot, photos from the street, the address, the way to the
// other parts of the app, and a phone. All answers are made up.
import { serve, browser, context, open, checks, phone, together, until, SLOW } from './lib.mjs';
const { check, done } = checks('geoint-more'),
  srv = await serve(),
  br = await browser({ maps: true });

const weather = [],
  asked = [],
  PIC = Buffer.from('R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=', 'base64');
/** Two days of weather, by the hour: dry, and from 09:00 on the second day it rains. */
const hours = u => {
  const from = Date.parse(new URL(u).searchParams.get('start_date')),
    l = f => Array.from({ length: 48 }, (_, i) => f(i));
  weather.push(u);
  return {
    hourly: {
      time: l(i => new Date(from + i * 36e5).toISOString().slice(0, 16)),
      temperature_2m: l(() => 14.2),
      precipitation: l(i => (i > 33 ? 0.6 : 0)),
      weather_code: l(i => (i > 33 ? 61 : 3)),
      cloud_cover: l(() => 100),
      wind_speed_10m: l(() => 12),
      wind_direction_10m: l(() => 225),
    },
  };
};
const node = (id, lat, lon, tags) => ({ type: 'node', id, lat, lon, tags }),
  answers = {
    'photon.komoot.io': () => ({
      features: [
        {
          properties: { name: 'Springfield', state: 'Illinois', country: 'United States', type: 'city', countrycode: 'US' },
          geometry: { coordinates: [-89.6, 39.8] },
        },
      ],
    }),
    'nominatim.openstreetmap.org/reverse': () => ({ display_name: 'A street, A town, A land' }),
    'api.open-meteo.com/v1/elevation': () => ({ elevation: [34] }),
    'archive-api.open-meteo.com/v1/archive': hours,
    'api.open-meteo.com/v1/forecast': u => (u.includes('hourly=') ? hours(u) : null),
    'api.panoramax.xyz/api/search': () => ({
      features: Array.from({ length: 30 }, (_, i) => ({
        id: 'pic-' + i,
        collection: 'drive-' + (i % 3),
        geometry: { coordinates: [2.2945 + (i + 1) * 1e-4, 48.8583] },
        properties: { datetime: '2024-09-15T10:00:00Z', 'pers:interior_orientation': { field_of_view: i % 2 ? 70 : 360 } },
        assets: { thumb: { href: `https://pictures.test/${i}.gif` } },
      })),
    }),
    // one of the small pictures does not come
    'pictures.test/': u => (u.endsWith('/1.gif') ? null : { body: PIC, contentType: 'image/gif' }),
    'api/interpreter': (u, r) => {
      const q = decodeURIComponent(r.postData().replace(/\+/g, ' '));
      if (!/\.z;/.test(q)) return { elements: [node(1, 48.859, 2.2945, { railway: 'station', name: 'Near station' })] };
      asked.push(q);
      return {
        elements: [
          node(11, 52.161, 4.5, { man_made: 'water_tower', name: 'Old tower' }),
          node(12, 52.17, 4.51, { man_made: 'water_tower' }),
          // 223 m north of the first, and 111 m south of the second
          node(21, 52.163, 4.5, { railway: 'station', name: 'East halt' }),
          node(22, 52.169, 4.51, { railway: 'halt' }),
        ],
      };
    },
  };
const sees = (l, re, ms = 6000) =>
    l
      .filter({ hasText: re })
      .first()
      .waitFor({ timeout: ms })
      .then(
        () => true,
        () => false,
      ),
  words = l => l.innerText().then(t => t.slice(0, 900));
/** Opens Geoint and gives what every part below uses. */
async function desk(hash = '', opts = {}) {
  const ctx = await context(br, { answers, reducedMotion: 'reduce', ...opts }),
    { p, errs } = await open(ctx, srv.base, '#/investigate/geoint' + hash),
    side = p.locator('.panel', { has: p.getByRole('heading', { name: 'Geolocation' }) }),
    q = p.getByLabel('Coordinates, map link or place');
  await p.locator('.gwrap .maplibregl-map').waitFor();
  return {
    p,
    side,
    tab: name => side.getByRole('tab', { name, exact: true }).click(),
    press: name => side.getByRole('button', { name, exact: true }).click(),
    go: async t => {
      await q.fill(t);
      await q.press('Enter');
    },
    set: async t => {
      await side.getByLabel('Date and time').fill(t);
      await side.getByLabel('Date and time').press('Tab');
    },
    address: () => p.evaluate(() => decodeURIComponent(location.hash)),
    at: re => p.waitForFunction(s => new RegExp(s).test(decodeURIComponent(location.hash)), re.source).then(() => true, () => false), // prettier-ignore
    end: async () => {
      check('no page errors', !errs.length, errs);
      await ctx.close();
    },
  };
}

async function shadows() {
  const { p, side, tab, press, go, set, end } = await desk();
  await tab('Sun and shadow');
  check('without a pin a shadow can still show the place', await sees(side, /Without one, a shadow in a photo can show where/));
  const dir = side.getByLabel('Direction the shadow points in degrees'),
    len = side.getByLabel('Length of the shadow'),
    tall = side.getByLabel('Height of the object');
  await side.getByLabel('Which clock').selectOption('utc');
  await set('2026-06-21T13:30');
  // the shadow of an upright stick in Paris then, by pvlib
  await dir.fill('45.8');
  await len.fill('6.2');
  check(
    'a length alone is no measure',
    await press('Where could this be?').then(() => sees(side, /Only the direction was used, for a length needs a height/)),
    await words(side),
  );
  await tall.fill('10');
  await sees(side, /The shadow is 0\.62 times as long as the object is high/);
  await press('Where could this be?');
  check(
    'a time, a direction and a length give the part of the Earth where that was',
    await sees(
      side,
      /At 13:30 UTC on 21 Jun 2026, a shadow like that was possible only in the violet part of the map[\s\S]*Paris, France/,
    ),
    await words(side),
  );
  await side.getByRole('button', { name: 'Paris, France' }).click();
  check('from where one goes on', await sees(side, /Sun height\s*58\.1°/), await words(side));
  check('the answer stays while the places are looked at', /possible only in the violet part/.test(await side.innerText()));

  await go('48.8583, 2.2945');
  await set('2026-06-21T03:48');
  check(
    'a Sun that has just come up is said to be seen in part, and its shadow has no number without a meaning',
    await sees(side, /Sun height\s*-0\.1°, only a part of it above the horizon[\s\S]*Shadow length\s*More than 100 × the height/),
    await words(side),
  );
  await set('2026-06-21T04:05');
  check(
    'the height is the one that is seen through the air',
    await sees(side, /Sun height\s*1\.8°[\s\S]*Shadow length\s*31 × the height/),
  );
  await set('2026-06-21T12:00');
  await dir.fill('');
  await len.fill('12');
  await press('Which days fit?');
  check(
    'a length gives the days of the year',
    await sees(
      side,
      /At 12:00 UTC in 2026:\s*Between 12 Mar 2026 and 22 Mar 2026\s*Show this\s*Between 20 Sept? 2026 and 1 Oct 2026/,
    ),
    await words(side),
  );
  const clock = side.getByLabel('Date and time');
  check('the first of them is set above', (await clock.inputValue()) === '2026-03-17T12:00', await clock.inputValue());
  await side.getByRole('button', { name: 'Show this' }).nth(1).click();
  check(
    'and the other one with a press, while the answer stays',
    (await clock.inputValue()) === '2026-09-26T12:00' && (await sees(side, /At 12:00 UTC in 2026:/)),
    await clock.inputValue(),
  );
  await go('-33.8568, 151.2153');
  check(
    'a compass is corrected for the place',
    await sees(side, /Compass north here is 12\.8° east of true north, so add 12\.8° to what a compass shows/),
    await words(side),
  );

  await go('48.8583, 2.2945');
  await set('2016-06-21T12:30');
  check(
    'the weather then is told, for an old day too',
    await sees(side, /Weather then\s*Overcast, 14 °C, wind 12 km\/h from the south-west, rain since 09:00 UTC/, 9000),
    await words(side),
  );
  check(
    'with a rough place, and from the archive',
    weather.every(u => /latitude=-?\d+\.\d\d&longitude=-?\d+\.\d\d&/.test(u)) &&
      /archive-api.*start_date=2016-06-20&end_date=2016-06-21/.test(weather.at(-1)),
    weather.at(-1),
  );
  await tab('Spot');
  // Point Roberts, a piece of the United States that can only be reached through Canada
  await go('48.985, -123.06');
  check(
    'a city across the border is said to be there',
    await sees(
      side,
      /Nearest city\s*Delta, Canada\. Its middle is 1[12](\.\d)? km away, across the border: this spot is in the United States/,
    ),
    await words(side),
  );
  await go('31.739, -106.487');
  check(
    'and the closest one of the same country is named, where that is close too',
    await sees(side, /Nearest city\s*Ciudad Juárez, Mexico\. Its middle is \d(\.\d)? km away(?!,)/),
    await words(side),
  );
  await go('48.9, 2.6');
  check(
    'the nearest city is given with its distance',
    await sees(side, /Nearest city\s*[^\n]*\. Its middle is \d+(\.\d)? km away/),
    await words(side),
  );
  // pressed like buttons, so that one is enough for any other program
  await p.evaluate(() => {
    window.COPIED = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => void window.COPIED.push(t) } });
  });
  for (const l of await side.locator('.copyline').all()) await l.click();
  // as PROJ, GeoTrans and the library for plus codes write this spot
  check(
    'each way to write the place is copied by pressing it',
    (await p.evaluate(() => window.COPIED.join('; '))) ===
      '48.900000, 2.600000; 48°54′0.0″N 2°36′0.0″E; 31U 470684 5416416; 31U DQ 70684 16416; 8FW4WJ22+22',
    await p.evaluate(() => window.COPIED),
  );
  await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(true));
  check(
    'in miles and feet for those who chose them',
    (await sees(side, /Nearest city\s*[^\n]*\. Its middle is \d+(\.\d)? mi away[^]*About 112 ft above sea level/)) &&
      !/\d (km|m) away/.test(await side.innerText()),
    await words(side),
  );
  // none of the tabs may hide behind the edge of the narrow panel
  for (const width of [1280, 390]) {
    await p.setViewportSize({ width, height: 800 });
    check(
      `every tab is in sight, ${width} px wide`,
      await p.waitForFunction(() => {
        const all = [...document.querySelectorAll('.tabs.all [role=tab]')],
          box = all[0].closest('.panel').getBoundingClientRect();
        return (
          all.length === 6 &&
          all.every(t => {
            const r = t.getBoundingClientRect();
            return r.left >= box.left && r.right <= Math.min(box.right, innerWidth) && t.scrollWidth <= t.clientWidth + 1;
          }) &&
          new Set(all.map(t => Math.round(t.getBoundingClientRect().top))).size <= 2
        );
      }).then(() => true, () => false), // prettier-ignore
    );
  }
  await end();
  await p.close().catch(() => {});
}

async function spots() {
  const { p, side, tab, press, go, end } = await desk('/52.160000,4.490000/tab=spots');
  check(
    'an address opens its tab',
    (await side.getByRole('tab', { name: 'Find a spot' }).getAttribute('aria-selected')) === 'true',
  );
  await press('Find the spots');
  check(
    'spots where two things stand close together are found',
    await sees(side, /2 spots on this part of the map: water tower, with railway station within 300 m\./),
    await words(side),
  );
  const q = asked.at(-1);
  check(
    'with one question, for the part of the map in sight',
    /\[bbox:52\.\d+,4\.\d+,52\.\d+,4\.\d+\]/.test(q) &&
      q.includes('nwr["man_made"="water_tower"]->.z;') &&
      q.includes('nwr["railway"~"^(station|halt)$"](around.z:300)->.o0;'),
    q,
  );
  const bubble = p.locator('.gname');
  check(
    'the closest pair is shown first, on the map',
    (await sees(bubble, /Water tower\s*Railway station 111 m south/)) && (await sees(side, /1 of 2/)),
    await words(bubble),
  );
  await press('Next ›');
  check(
    'and the next ones one press away',
    (await sees(bubble, /Old tower\s*Water tower\s*Railway station 223 m north/)) && (await sees(side, /2 of 2/)),
    await words(bubble),
  );
  const third = side.getByLabel('Third thing', { exact: true });
  await third.selectOption('?');
  await side.getByLabel('Third thing, in your own words').fill('Shop "A&B" (new)');
  await press('Find the spots');
  await sees(side, /No such spot/);
  check(
    'a thing in the reader’s own words is asked for as a name, and cannot break the question',
    asked.at(-1).includes('nwr["name"~"Shop \\"A B\\" \\\\(new\\\\)",i](around.z:300)->.o1;'),
    asked.at(-1),
  );
  await side.getByLabel('Third thing, in your own words').fill('');
  await press('Find the spots');
  check('an empty one is said', await sees(side, /Write what the third thing is/), await words(side));
  await third.selectOption('');
  await go('20, 30');
  // quick presses while the map still moves count as one
  for (let i = 0; i < 80 && !/\d{3,} km/.test(await p.locator('.gmap .maplibregl-ctrl-scale').innerText()); i++) {
    await p.getByRole('button', { name: 'Zoom out' }).click();
    await p.waitForTimeout(100);
  }
  const n = asked.length;
  await press('Find the spots');
  check(
    'a whole country is too much for one question',
    (await sees(side, /too much for one question\. Move closer/)) && asked.length === n,
    await words(side),
  );

  /* photos from the street */
  await go('48.8583, 2.2945');
  await tab('Spot');
  await press('Look for photos that show this spot');
  check(
    'photos from the street that can show the spot',
    await sees(side, /30 photos that can show this spot/),
    await words(side),
  );
  const pics = side.getByRole('button', { name: /^Street photo, taken/ });
  check(
    'the closest of each drive come first',
    (await pics.count()) === 12 &&
      /^Street photo, taken \d+ m east, 15 Sept? 2024$/.test(await pics.first().getAttribute('aria-label')),
    [await pics.count(), await pics.first().getAttribute('aria-label')],
  );
  await pics.nth(1).scrollIntoViewIfNeeded();
  check(
    'one that does not come leaves words, not a broken picture',
    await sees(pics.nth(1), /did not arrive/),
    await words(pics.nth(1)),
  );
  await pics.first().click();
  const window_ = p.getByRole('dialog');
  await window_.getByRole('button', { name: 'Put the pin here' }).click();
  check('the pin can go to where a photo was taken', await sees(side, /48\.858300, 2\.294600/), await words(side));
  await end();
}

async function addresses() {
  const { p, side, tab, press, go, set, address, at, end } = await desk('', { kept: true });
  const here = f =>
    p.evaluate(async x => {
      const H = await import(new URL('js/core/here.js', document.baseURI));
      if (x) H.goHere(...x);
      return H.here();
    }, f);
  await go('48.8583, 2.2945');
  await tab('Sun and shadow');
  await sees(side, /Sun height/);
  await side.getByLabel('Which clock').selectOption('utc');
  await set('2026-06-21T13:30');
  const angle = side.getByLabel('Direction the shadow points in degrees'),
    length = side.getByLabel('Length of the shadow'),
    first = side.getByLabel('First thing', { exact: true });
  await angle.fill('45.8');
  await length.fill('0.62');
  await tab('Find a spot');
  await first.selectOption({ label: 'Churches' });
  await tab('Sun and shadow');
  check(
    'the address holds the pin, the tab and the time',
    await at(/^#\/investigate\/geoint\/48\.858300,2\.294500\/.*t=2026-06-21T13:30.*tab=sun/),
    await address(),
  );
  await p.reload();
  check(
    'so a reload shows the same again',
    (await sees(side, /13:30 UTC on 21 Jun 2026[\s\S]*Sun height\s*58\.2°/)) &&
      (await side.getByRole('tab', { name: 'Sun and shadow' }).getAttribute('aria-selected')) === 'true',
    await words(side),
  );
  check('with what was typed about the shadow', (await angle.inputValue()) === '45.8' && (await length.inputValue()) === '0.62');
  await tab('Find a spot');
  check('and what was chosen', (await first.evaluate(s => s.selectedOptions[0].textContent)) === 'Churches');
  // on to the other parts of the app, and back
  await tab('Spot');
  for (const [name, to, screen] of [
    ['Cameras', /^#\/cameras\/48\.8583,2\.2945,/, /Find cameras by place/],
    ['Crimes', /^#\/map\/crime\/48\.8583,2\.2945,/, /Crimes and incidents/],
    ['Night sky', /^#\/astro\/sky/, /Night sky/],
    ['World map', /^#\/map\/world/, /News and alerts/],
    ['What is there', /^#\/investigate\/around/, /48\.858|your pin|Paris/i],
  ]) {
    await press(name);
    const there = (await at(to)) && (await sees(p.locator('main'), screen, 30000)),
      h = await here();
    check(`${name} opens at the pin`, there && Math.abs(h.lat - 48.8583) < 1e-3 && Math.abs(h.lon - 2.2945) < 1e-3, [
      await address(),
      h,
    ]);
    await p.evaluate(() => (location.hash = '#/investigate/geoint'));
    check('and the way back finds the pin', (await at(/^#\/investigate\/geoint\/48\.858300,2\.294500/)) && (await sees(side, /48\.858300, 2\.294500/)), await address()); // prettier-ignore
  }
  // an address with another spot: what was said about the one before is gone
  await p.evaluate(() => (location.hash = '#/investigate/geoint/48.8583,2.2945'));
  const told = p.getByText('Shown:').locator('visible=true');
  await told.first().waitFor();
  await p.evaluate(() => (location.hash = '#/investigate/geoint/51.95,4.05/tab=spot'));
  check('a new address leaves no word about the old spot', (await sees(side, /51\.950000, 4\.050000/)) && !(await told.count()), await told.allInnerTexts()); // prettier-ignore
  // where the reader is stands in no address
  await p.evaluate(() => (location.hash = '#/investigate/media'));
  await p.locator('.drop:visible').first().waitFor();
  await here([{ lat: 59.9133, lon: 10.739, name: 'where you are', own: true }, 'map']);
  await p.evaluate(() => (location.hash = '#/investigate/geoint'));
  check('a place from another part is where it starts', await sees(side, /59\.913300, 10\.739000/), await words(side));
  check('the reader’s own place is in no address', !/\d{2}\.\d/.test(await address()), await address());
  await p.reload();
  check(
    'and still there after a reload',
    (await sees(side, /59\.913300, 10\.739000/)) && !/\d{2}\.\d/.test(await address()),
    await address(),
  );
  await press('Cameras');
  check('nor in that of another part', (await at(/^#\/cameras/)) && !/59\.9/.test(await address()), await address());
  await end();
}

/* Somebody who leaves Crimes while it is still loading stays where he went, also in the address. */
async function inHurry() {
  const { p, side, go, at, address, end } = await desk();
  let release, reached;
  const held = new Promise(r => (release = r)),
    asked = new Promise(r => (reached = r));
  await p.route('**/js/crime/board.js', async route => {
    reached();
    await held;
    await route.continue();
  });
  await go('48.8583, 2.2945');
  await sees(side, /48\.858300, 2\.294500/);
  await p.evaluate(() => (location.hash = '#/map/crime/48.8583,2.2945,Paris'));
  await asked;
  await p.evaluate(() => (location.hash = '#/investigate/media'));
  await p.locator('.drop:visible').first().waitFor();
  release();
  const after = await p.evaluate(async () => {
    const load = f => import(new URL(f, document.baseURI));
    await load('js/crime/board.js');
    await new Promise(r => setTimeout(r, 700)); // nothing tells that nothing happens
    return [(await load('js/core/here.js')).here()?.by, (await load('js/crime/search.js')).now.at];
  });
  check(
    'Crimes that come late do not change the address of another screen',
    (await address()) === '#/investigate/media',
    await address(),
  );
  check('nor the place, and they look for nothing until one is back', after[0] === 'geoint' && after[1] === null, after);
  await p.goBack();
  check('which they do then', await at(/^#\/map\/crime\/48\.8583,2\.2945,Paris$/), await address());
  const found = () => import(new URL('js/crime/search.js', document.baseURI)).then(m => m.now.at?.name);
  let name;
  for (let i = 0; i < 100 && (name = await p.evaluate(found)) !== 'Paris'; i++) await p.waitForTimeout(100);
  check('at the place of the address', name === 'Paris', name);
  await end();
}

/** A shadow is drawn on the map, with the mouse and with a finger. */
async function drawing(finger) {
  const { p, side, tab, press, go, set, at, address, end } = await desk('', finger ? { ...phone } : {}),
    who = finger ? 'on a phone: ' : '',
    map = p.locator('.gmap'),
    clock = side.getByLabel('Date and time'),
    dir = side.getByLabel('Direction the shadow points in degrees'),
    len = side.getByLabel('Length of the shadow'),
    near = (v, n, off) => Math.abs(v - n) <= off;
  await go('48.8583, 2.2945');
  await tab('Sun and shadow');
  await side.getByLabel('Which clock').selectOption('utc');
  await set('2026-06-21T07:30');
  await sees(side, /Sun height\s*33\.3°/);
  /** Presses so many pixels from the middle of the map, where the pin is. */
  const on = async (x, y) => {
    // on a slow machine the page still moves after the last words have come, and a press would miss by a few pixels
    await map.evaluate(async e => {
      await document.fonts.ready;
      const now = () =>
        JSON.stringify([e.getBoundingClientRect(), ...['width', 'height'].map(k => e.querySelector('canvas').style[k])]);
      for (let was = '', same = 0; same < 4; await new Promise(requestAnimationFrame)) {
        const is = now();
        same = is === was ? same + 1 : 0;
        was = is;
      }
    });
    const b = await map.boundingBox(),
      to = [b.x + b.width / 2 + x, b.y + b.height / 2 + y];
    await (finger ? p.touchscreen.tap(...to) : p.mouse.click(...to));
  };
  await press('Draw the shadow on the map');
  check(who + 'the map says what to press', await sees(map, /press where the object stands on the ground/));
  if (finger) check('on a phone: the map is large and in sight for it', await map.evaluate(e => e.clientHeight > innerHeight / 2 && e.getBoundingClientRect().top < innerHeight / 2)); // prettier-ignore
  await on(0, 0);
  check(who + 'first the foot, then the tip', await sees(map, /Now the tip of its shadow/));
  await on(60, -58);
  await sees(side, /Draw it again/);
  // 60 to the right and 58 up is 46.0 degrees; a pixel at zoom 16 is 0.7865 m there
  // a press lies on a whole pixel, which is a third of a degree, or a minute of the clock, here or there
  check(who + 'the direction is filled in', near(+(await dir.inputValue()), 46, 0.7), await dir.inputValue());
  check(who + 'and the length', near(+(await len.inputValue()), 65.6, 0.9), await len.inputValue());
  check(who + 'the pin stays where it was', /48\.858300,2\.294500/.test(await address()), await address());
  check(
    who + 'the height follows from a known time',
    await sees(side, /At the time above, an object with a shadow of 6[56] m is 4[23] m high/),
    await words(side),
  );
  await press('What time was it?');
  check(
    who + 'the answer is set as the time above, so the lines show it',
    (await sees(side, /Between 13:2\d UTC and 13:3\d UTC/)) &&
      /^2026-06-21T13:3[0-2]$/.test(await clock.inputValue()) &&
      (await sees(side, /Shadow points\s*4[56]\.\d° \(north-east\)/)),
    await words(side),
  );
  check(who + 'and it is in the address', await at(/t=2026-06-21T13:3[0-2]/), await address());
  if (!finger) {
    // the tip is moved
    const b = await map.boundingBox(),
      c = [b.x + b.width / 2, b.y + b.height / 2];
    await p.mouse.move(c[0] + 60, c[1] - 58);
    await p.mouse.down();
    await p.mouse.move(c[0] + 50, c[1] - 20, { steps: 3 });
    await p.mouse.move(c[0], c[1] - 70, { steps: 3 });
    await p.mouse.up();
    check('a point that is moved counts at once', near(((+(await dir.inputValue()) + 180) % 360) - 180, 0, 0.6), await dir.inputValue()); // prettier-ignore
    await press('What time was it?');
    check('also for the answer', /^2026-06-21T11:5\d$/.test(await clock.inputValue()), await clock.inputValue());
    await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(true));
    check('feet are used where they were chosen', await sees(side, /Shadow length \(ft\)/));
    check('and the length goes with them', near(+(await len.inputValue()), 70 * 0.7865 * 3.2808, 3), await len.inputValue());
    await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(false));
    await press('Draw it again');
    await p.keyboard.press('Escape');
    check('Escape ends it', (await map.locator('.ghint').isHidden()) && (await sees(side, /Draw the shadow on the map/)));
    await p.getByRole('button', { name: 'Measure', exact: true }).click();
    await on(0, 30);
    await on(0, -40);
    check('the ruler still works', await sees(p.locator('.gmeas').first(), /55 m, towards/), await p.locator('.gmeas').first().innerText()); // prettier-ignore
    await press('Draw the shadow on the map');
    check('only one of both is open', (await p.getByRole('button', { name: 'Stop measuring' }).count()) === 0);
    await tab('Spot');
    await on(30, 30);
    check('another tab ends it, and a press sets the pin again', await at(/geoint\/48\.858[01]/), await address());
  } else {
    await p.getByRole('button', { name: 'Measure', exact: true }).click();
    check('on a phone: measuring says over the map what to press', await sees(map, /Tap the first point on the map/));
    const tops = [],
      spots = [[0, 0], [60, 20], [0, 80], [-50, 40]]; // prettier-ignore
    for (const [x, y] of spots) {
      await on(x, y); // the first lies under the pin and on the foot of the shadow, which are no obstacle now
      tops.push(await map.evaluate(e => Math.round(e.getBoundingClientRect().top)));
    }
    check('on a phone: length, direction and area stand over the map', await sees(map.locator('.gmeas'), /Total \d+ m, last part \d+ m towards \d+° .*, area inside/), await words(map.locator('.ghint'))); // prettier-ignore
    check('on a phone: the map stays where it is under the finger', new Set(tops).size === 1, tops);
    const seen = await p.evaluate(() => {
      const wide = innerWidth,
        m = document.querySelector('.gmap').getBoundingClientRect();
      return {
        out: [...document.querySelectorAll('.gbar *, .ghint *')].filter(e => e.offsetParent && (e.getBoundingClientRect().right > wide || e.getBoundingClientRect().left < 0)).map(e => e.className || e.tagName), // prettier-ignore
        over: [...document.querySelectorAll('.ghint, .ghint button')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()).every(r => r.top >= m.top && r.bottom <= m.bottom && r.height >= 40), // prettier-ignore
        share: document.querySelector('.ghint').offsetHeight / m.height,
        rows: new Set([...document.querySelectorAll('.gbar button')].filter(e => e.offsetParent && /pictures|photos|Measure/.test(e.textContent)).map(e => e.offsetTop)).size, // prettier-ignore
      };
    });
    check('on a phone: nothing of it is outside the screen, and most of the map stays free', !seen.out.length && seen.over && seen.share < 0.4 && seen.rows === 1, seen); // prettier-ignore
    await map.getByRole('button', { name: 'Undo' }).click();
    await map.getByRole('button', { name: 'Undo' }).click();
    check('on a phone: Undo takes the last points back', await sees(map.locator('.gmeas'), /^\d+ m, towards/), await words(map.locator('.ghint'))); // prettier-ignore
    await map.getByRole('button', { name: 'Stop' }).click();
    check('on a phone: Stop ends it, and the map is small again', (await map.locator('.ghint').isHidden()) && (await map.evaluate(e => e.clientHeight < innerHeight / 2)) && /48\.858300,2\.294500/.test(await address())); // prettier-ignore
  }
  await end();
}

async function onPhone() {
  const { p, side, tab, press, go, end } = await desk('', { ...phone });
  const map = p.locator('.gwrap'),
    box = l => l.evaluate(e => (({ top, bottom, height }) => ({ top, bottom, height }))(e.getBoundingClientRect())); // prettier-ignore
  await go('Springfield');
  check(
    'on a phone the place that was found is named beside the answer',
    await sees(side.locator('.gfound'), /Shown: Springfield/),
  );
  check('and the keyboard goes away', await p.evaluate(() => !/INPUT/.test(document.activeElement?.tagName)));
  const small = await box(map),
    shown = await box(p.locator('.gmap'));
  check(
    'the map and the start of the answer fill the screen',
    shown.top > 50 && shown.top < 160 && shown.height < 230 && (await box(side)).top < 480,
    [small, shown, await box(side)],
  );
  await tab('Sun and shadow');
  await sees(side, /Sunrise/);
  check(
    'the panel is no window that scrolls in itself',
    await side.evaluate(e =>
      [e, ...e.querySelectorAll('div')].every(
        x => !/auto|scroll/.test(getComputedStyle(x).overflowY) || x.scrollHeight <= x.clientHeight + 1,
      ),
    ),
  );
  await side.getByLabel('Direction the shadow points in degrees').scrollIntoViewIfNeeded();
  await side.getByLabel('Direction the shadow points in degrees').evaluate(e => e.scrollIntoView({ block: 'center' }));
  const then = await box(map);
  check('the map stays in sight while the panel is read', then.bottom > 120 && then.top > -260, then);
  await press_(p, 'Larger map');
  check('and can be made large', (await box(map)).height > small.height + 60, await box(map));
  await press_(p, 'Smaller map');
  check('all six tabs are in sight', await side.evaluate(e => [...e.querySelectorAll('[role=tab]')].every(b => b.getBoundingClientRect().right <= innerWidth && b.offsetHeight >= 38))); // prettier-ignore
  await tab('Nearby');
  await side.getByLabel('What to find').selectOption({ label: 'Railway stations' });
  await press('Find');
  await side.locator('tr.pick').first().click();
  const bubble = p.locator('.gname');
  await sees(bubble, /Near station/);
  check(
    'what was chosen is named inside the small map, and nothing lies over the words',
    await p
      .waitForFunction(() => {
        const [b, m] = ['.gname .maplibregl-popup-content', '.gwrap .maplibregl-map'].map(s =>
            document.querySelector(s)?.getBoundingClientRect(),
          ),
          big = document.querySelector('.btn.bigger');
        return (
          b &&
          b.top >= m.top - 1 &&
          b.bottom <= m.bottom + 1 &&
          b.left >= m.left - 1 &&
          getComputedStyle(big).visibility === 'hidden'
        );
      })
      .then(
        () => true,
        () => false,
      ),
  );
  check('it fits a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await end();
}
/* A whole country typed here is one on the world map as well, and a town is a town: neither is one field in the middle of it. */
async function wholeCountry() {
  const { p, go, press, address, at, end } = await desk(),
    /* Whether the world map has come to rest with a place chosen, both corners in sight and no closer than that step. */
    shows = (title, [w, s, e, n], most, least = 0) =>
      until(
        p,
        async ([title, w, s, e, n, most, least]) => {
          const S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView(),
            b = S.map?.getBounds(),
            z = S.map?.getZoom();
          return (
            S.sel?.title === title && !S.map.isMoving() && b.contains([w, s]) && b.contains([e, n]) && z <= most && z >= least
          );
        },
        [title, w, s, e, n, most, least],
        20000 * SLOW,
      ).catch(() => false),
    now = () =>
      p.evaluate(async () => {
        const S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
        return [S.sel?.title, S.sel?.sub, S.sel?.zoomTo, S.map.getZoom(), S.map.getBounds().toArray()];
      }),
    back = () => p.evaluate(() => (location.hash = '#/investigate/geoint'));
  await go('Kazakhstan');
  check('the address says that a country is more than one spot', await at(/near=0/), await address());
  await press('World map');
  check('“World map” shows all of a country that was typed', await shows('Kazakhstan', [50, 42, 85, 54], 5), await now());
  const offers = () => until(p, () => !/Show Kazakhstan/.test(document.querySelector('.strip').innerText)).catch(() => false);
  check('which it then does not offer once more', await offers());
  const from = (await now())[3];
  await p.getByRole('button', { name: 'Go closer' }).click();
  check(
    'and “Go closer” goes two steps from there',
    (await shows('Kazakhstan', [66, 47, 69, 49], from + 2.1, from + 1.9)) && from < 5,
    [from, await now()],
  );
  // the same pin after a visit from its address
  await back();
  await at(/near=0/);
  await p.reload();
  await p.locator('.gwrap .maplibregl-map').waitFor();
  await press('World map');
  check('also when the page was loaded anew', await shows('Kazakhstan', [50, 42, 85, 54], 5), await now());
  await back();
  await go('Paris');
  check('a town says so as well', await at(/near=11/), await address());
  await press('World map');
  check('and is shown as a town', await shows('Paris', [2.33, 48.85, 2.37, 48.87], 11.1, 10.9), await now());
  await back();
  await go('48.8583, 2.2945');
  check('a spot has nothing more to say', (await at(/48\.858300,2\.294500/)) && !/near=/.test(await address()), await address());
  await press('World map');
  check(
    'and is shown with the streets around it',
    await shows((await now())[0], [2.29, 48.857, 2.299, 48.86], 13.1, 12.9),
    await now(),
  );
  // what an earlier visit has left behind: the middle of a country as the last place
  await p.evaluate(async () => {
    const at = f => import(new URL(f, document.baseURI).href),
      [{ countries }, { goHere }] = await Promise.all([at('js/core/geo.js'), at('js/core/here.js')]),
      c = (await countries()).find(c => c.a2 === 'KZ');
    goHere({ lat: c.y, lon: c.x, name: 'Kazakhstan' }, 'geoint');
  });
  await press_(p, 'Show Kazakhstan');
  check('the map shows all of it when it offers that place', await shows('Kazakhstan', [50, 42, 85, 54], 5), await now());
  check('and the button for it is gone', await offers());
  check(
    'and the keyboard goes on in its card',
    await p.evaluate(() => !!document.activeElement.closest('.side.r')),
    await p.evaluate(() => document.activeElement.outerHTML.slice(0, 200)),
  );
  await end();
}
const press_ = (p, name) => p.getByRole('button', { name, exact: true }).click();

await together([shadows, spots, addresses, inHurry, wholeCountry, onPhone, drawing, () => drawing(true)], e =>
  check('a part of the test broke off', false, String(e.stack || e).slice(0, 700)),
);
await br.close();
srv.close();
done();
