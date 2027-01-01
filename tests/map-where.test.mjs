// Where the reader is, when the browser says it and when it does not, and the two ends of a route that nobody has to type.
/* global S */ // the map, put on the page by start()
import { SLOW, browser, checks, context, open, phone, serve, together } from './lib.mjs';
import { stepsFor } from '../js/core/position.js';

const { check, done } = checks('map where');
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
/* One reader beside a straight road along latitude 40, and a way round it to the north. */
const files = {
  'data/alpr.json': JSON.stringify({
    id: 'alpr',
    updated: new Date().toISOString(),
    data: { brand: ['Flock'], op: ['City Police'], rows: [[40.0001, -99.95, -1, 0, 0]] },
  }),
};
const { base, close } = await serve(rel => files[rel]);
const br = await browser({ maps: true });
/* Google's polyline coding with six decimals, as Valhalla sends it */
const code = pts => {
  let was = [0, 0],
    s = '';
  for (const [x, y] of pts) {
    const now = [Math.round(y * 1e6), Math.round(x * 1e6)];
    now.forEach((n, i) => {
      let v = n - was[i];
      v = v < 0 ? ~(v << 1) : v << 1;
      for (; v >= 32; v >>= 5) s += String.fromCharCode((32 | (v & 31)) + 63);
      s += String.fromCharCode(v + 63);
    });
    was = now;
  }
  return s;
};
/* asked: collects the questions of one page */
const router = asked => ({
  // times whose own halves of a minute do not add up: 21 min 29 s and 24 min 31 s are 21 and 25 minutes, and 3 min 2 s apart
  'valhalla1.openstreetmap.de': url => {
    const q = JSON.parse(new URL(url).searchParams.get('json')),
      [a, b] = q.locations.map(p => [p.lon, p.lat]),
      round = q.exclude_locations?.length;
    asked.push(q);
    return J({
      trip: {
        legs: [
          {
            shape: code(round ? [a, [a[0], 40.02], [b[0], 40.02], b] : [a, b]),
            maneuvers: [{ instruction: 'Drive on.', length: 9.9, begin_shape_index: 0 }],
          },
        ],
        summary: { time: round ? 1471 : 1289, length: round ? 21.3 : 19.9 },
      },
    });
  },
});
/** geo: what the browser says when it is asked: 'no', 'lost', or [lat, lon, metres]. It can be changed later as window.GEO. */
const start = async (hash, geo, { answers, stored = {}, ...opts } = {}) => {
  const ctx = await context(br, { answers, ...opts });
  await ctx.addInitScript(
    ([geo, stored]) => {
      window.GEO = geo;
      const getCurrentPosition = (ok, no) =>
        setTimeout(() =>
          typeof window.GEO === 'string'
            ? no({ code: window.GEO === 'no' ? 1 : 2, message: '' })
            : ok({ coords: { latitude: window.GEO[0], longitude: window.GEO[1], accuracy: window.GEO[2] } }),
        );
      Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
      for (const k in stored) localStorage['hb.' + k] ??= JSON.stringify(stored[k]);
    },
    [geo, stored],
  );
  const s = await open(ctx, base, hash);
  return { ctx, ...s };
};
const onMap = p =>
  p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    await window.S.ready;
  });
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 150 }).then(
    () => true,
    () => false,
  );
const IPHONE =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  tall = { ...phone, viewport: { width: 390, height: 844 }, userAgent: IPHONE },
  few = { 'on.world': ['quakes'], 'on.surveillance': ['alpr'] };

/* ---- what to press, for each device ---- */
{
  const of = (userAgent, more) => stepsFor({ userAgent, ...more }, 'example.org'),
    all = x => `${x.on}: ${x.steps.join(' ')}`,
    iphone = all(of(IPHONE)),
    home = all(of(IPHONE, { standalone: true })),
    chrome = all(of(IPHONE.replace('Version/18.5', 'CriOS/130.0'))),
    mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
  check('the iPhone: where its settings are', /iPhone.*Location Services.*Safari Websites.*Website Settings.*Try again/.test(iphone), iphone); // prettier-ignore
  check('on its Home Screen there is no address bar', /Safari Websites.*open it again/.test(home) && !/Website Settings/.test(home), home); // prettier-ignore
  check('another browser on it has a line of its own', /press “Chrome”/.test(chrome) && !/In Safari/.test(chrome), chrome);
  check('an iPad calls itself a Mac', /this iPad/.test(all(of(mac, { maxTouchPoints: 5 }))), all(of(mac, { maxTouchPoints: 5 })));
  check('Safari on a Mac', /“Websites” and “Location”.*example\.org.*System Settings/.test(all(of(mac))), all(of(mac)));
  const win = all(
    of('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'),
  );
  check('Windows', /this computer.*left of the address.*Windows/.test(win) && !/Mac/.test(win), win);
}

const jobs = [
  /* the map, on an iPhone */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', 'no', { ...tall, stored: few }),
      find = p.getByRole('button', { name: 'Find my location' }),
      box = p.locator('dialog[open]');
    await onMap(p);
    await find.click();
    await box.waitFor();
    const said = await box.innerText();
    check('a no is explained with what to press on this phone', /Safari Websites/.test(said) && /this iPhone/.test(said), said);
    check('the button can be pressed again', await find.isEnabled());
    await box.getByRole('button', { name: 'Type a place instead' }).click();
    check(
      '“Type a place instead” leads to the box for it',
      (await box.count()) === 0 && (await until(p, () => document.activeElement.matches('#top input[type=search]'))),
      await p.evaluate(() => document.activeElement.outerHTML.slice(0, 200)),
    );
    await p.keyboard.press('Escape');
    await find.click();
    await box.waitFor(); // the browser has said no once more
    await p.evaluate(() => (window.GEO = [47.3769, 8.5417, 60]));
    await box.getByRole('button', { name: 'Try again' }).click();
    check(
      'once it is allowed, the next try goes there',
      await until(
        p,
        () => S.sel?.title === 'Your location' && S.map.getSource('me') && !S.map.isMoving() && S.map.getZoom() > 11,
      ),
      await p.evaluate(() => [S.sel?.title, S.map.getZoom()]),
    );
    const dot = await p.evaluate(async () => (await S.map.getSource('me').getData()).features[0].geometry.coordinates);
    check('a dot shows the spot', Math.abs(dot[0] - 8.5417) < 1e-6 && Math.abs(dot[1] - 47.3769) < 1e-6, dot);
    /* it was not found: a message, above the buttons at the foot of the screen */
    await p.evaluate(() => {
      window.GEO = 'lost';
      S.select(null);
    });
    await find.click();
    const note = p.locator('#toasts div');
    await note.waitFor();
    check('a position that is not found says what to do', /switched off.*Type a place instead/s.test(await note.innerText()));
    const clear = () =>
      until(p, () => {
        const t = document.querySelector('#toasts').getBoundingClientRect(),
          over = e => ((r = e.getBoundingClientRect()) => r.height && r.top < t.bottom && r.bottom > t.top && r.left < t.right && r.right > t.left)(); // prettier-ignore
        return t.height > 20 && ![...document.querySelectorAll('.mobtabs button, .maplibregl-ctrl-group button')].some(over);
      });
    check('the message covers no button', await clear());
    await note.getByRole('button').click();
    check('and its button leads there too', await until(p, () => document.activeElement.matches('#top input[type=search]')));
    check('no errors', !errs.length, errs);
    await ctx.close();
  },
  /* the other parts of the app that ask for it */
  async () => {
    const { ctx, p, errs } = await start('#/cameras', 'no'),
      box = p.locator('dialog[open]');
    for (const [hash, name, field] of [
      ['#/cameras', 'Near me', 'City, address, park or road'],
      ['#/map/crime', 'Near me', 'City, address or area'],
      ['#/astro/sky', 'Use my location', ''],
    ]) {
      await p.evaluate(h => (location.hash = h), hash);
      await p.getByRole('button', { name, exact: true }).first().click();
      await box.waitFor();
      const t = await box.innerText();
      await box.getByRole('button', { name: 'Type a place instead' }).click();
      check(
        `${hash}: says how to allow it, and leads to the box for a place`,
        /To allow it on this computer/.test(t) &&
          (await until(
            p,
            f => document.activeElement.matches('input') && (!f || document.activeElement.getAttribute('aria-label') === f),
            field,
          )),
        [t, await p.evaluate(() => document.activeElement.outerHTML.slice(0, 200))],
      );
    }
    check('no errors there', !errs.length, errs);
    await ctx.close();
  },
  ...[false, true].map(small => async () => {
    const on = small ? 'phone: ' : '',
      asked = [];
    const { ctx, p, errs } = await start('#/map/surveillance/@40,-99.95,11z', [40, -99.9, 30], {
        answers: router(asked),
        stored: few,
        ...(small && tall),
      }),
      board = p.locator('.board'),
      A = board.getByLabel('From', { exact: true }),
      B = board.getByLabel('To', { exact: true }),
      says = re => until(p, r => new RegExp(r, 's').test(document.querySelector('.board').innerText), re.source),
      ends = () => p.evaluate(async () => (await S.map.getSource('route-ends')?.getData())?.features.map(f => [f.properties.t, ...f.geometry.coordinates.map(x => +x.toFixed(3))])); // prettier-ignore
    await onMap(p);
    if (small) await p.locator('.mobtabs [data-k=board]').click();
    await board.getByRole('tab', { name: 'Plan a route' }).click();
    await until(p, () => !S.map.isMoving());
    /* given up first */
    await board.getByRole('button', { name: 'Pick on the map: A' }).click();
    const hint = p.getByRole('group', { name: 'Choose a spot on the map' });
    await hint.waitFor();
    check(on + 'it says what to press', /From \(A\).*spot on the map/s.test(await hint.innerText()), await hint.innerText());
    await p.keyboard.press('Escape');
    check(on + 'Escape gives up', (await hint.isHidden()) && (await A.inputValue()) === '' && (await board.isVisible()));
    await board.getByRole('button', { name: 'Pick on the map: A' }).click();
    await hint.waitFor();
    await until(p, () => !S.map.isMoving());
    const at = await p.evaluate(() => S.map.project([-100, 40]));
    await p.locator('.maplibregl-canvas').click({ position: { x: at.x, y: at.y } });
    check(on + 'the spot that was pressed is the start', await until(p, () => /^(40\.0|39\.99)\d*, -(100\.0|99\.99)/.test(document.querySelector('.routeform input').value)), await A.inputValue()); // prettier-ignore
    check(on + 'nothing else was chosen by that press', await p.evaluate(() => !S.sel));
    check(on + 'the board is there again', await board.getByRole('button', { name: 'Find the quietest way' }).isVisible());
    check(on + 'A stands on the map', (await ends())?.[0][0] === 'A', await ends());
    await board.getByRole('button', { name: 'My position: B' }).click();
    check(on + '“My position” is the end', await until(p, () => document.querySelectorAll('.routeform input')[1].value === 'My position')); // prettier-ignore
    await board.getByRole('button', { name: 'Find the quietest way' }).click();
    check(on + 'a way is found between the two', await says(/0 readers.*Quietest way/), await board.innerText());
    const q = asked.findLast(x => Math.abs(x.locations[1].lon + 99.9) < 1e-6);
    check(on + 'from the one to the other', q && Math.abs(q.locations[0].lon + 100) < 0.01, q?.locations);
    /* 21:29 and 24:31 */
    const t = await board.innerText();
    check(on + 'the times on the screen add up', /Quietest way: 25 min/.test(t) && /Fastest way: 21 min/.test(t) && /for 4 min more/.test(t), t); // prettier-ignore
    await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(true));
    const mi = await board.innerText();
    check(on + 'miles at once, without a reload', /Quietest way: 25 min, 13\.2 mi/.test(mi) && !/\d km\b/.test(mi), mi);
    await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(false));
    const n = asked.length;
    await board.getByRole('button', { name: 'Swap A and B' }).click();
    check(on + 'swapped', (await A.inputValue()) === 'My position' && /^(40|39)\./.test(await B.inputValue()));
    await until(p, n => window.S && document.querySelector('.ways') && n, n);
    check(
      on + 'and the way back is worked out at once',
      (await says(/Quietest way/)) && asked.length > n && Math.abs(asked.at(-1).locations[0].lon + 99.9) < 1e-6,
      asked.at(-1).locations,
    );
    check(on + 'A and B changed places on the map', (await ends()).find(x => x[0] === 'A')?.[1] === -99.9, await ends());
    check(on + 'no errors on the way', !errs.length, errs);
    await ctx.close();
  }),
];
await together(jobs, e => check('a job ran to its end', false, e.stack));
await br.close();
close();
done();
