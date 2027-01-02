/* global S */ // the map, put on the page by start()
// The address of the map: it holds the view, the layers and what is chosen; Back leads to the place before; views can be saved.
import { SLOW, checks, serve, browser, context, open, together } from './lib.mjs';
import { readView, sameMap, viewAddress } from '../js/map/views.js';

const { check, done } = checks('map address');
/* ---- writing and reading it ---- */
{
  const all = {
      view: { lat: 48.858370123, lon: 2.294481123, zoom: 15.04, bearing: -33.4 },
      on: ['quakes', 'cams'],
      by: 'SP.POP.TOTL',
      item: 'quakes~us7000abcd',
      place: { lat: 48.85837, lon: 2.29448, name: 'Eiffel Tower, Paris & more', wide: '' },
    },
    hash = viewAddress('world', all),
    back = readView(hash);
  check(
    'an address says the same when it is read again',
    back.module === 'world' &&
      back.view.lat === 48.85837 &&
      back.view.lon === 2.29448 &&
      back.view.zoom === 15 &&
      back.view.bearing === -33 &&
      back.on.join() === 'quakes,cams' &&
      back.by === all.by &&
      back.item === all.item &&
      back.place.name === all.place.name,
    [hash, back],
  );
  check('and written again it is the same', viewAddress('world', back) === hash, [hash, viewAddress('world', back)]);
  // the whole Earth seen from the north, on a phone or in a small window
  for (const zoom of [-0.8, -2.5, 0, 0.9]) {
    const far = { lat: 81.88, lon: -156.84, zoom, bearing: 0 },
      hash = viewAddress('world', { view: far });
    check(`from as far away as ${zoom} too`, JSON.stringify(readView(hash)?.view) === JSON.stringify(far), [
      hash,
      readView(hash),
    ]);
  }
  check(
    'without a view it still holds the layers',
    viewAddress('economy', { on: [] }) === '#/map/economy/@?on=' && readView('#/map/economy/@?on=').on.length === 0,
  );
  check(
    'an address without all that, or with nonsense, says nothing',
    !readView('#/map/world') &&
      !readView('#/map/crime/51.5,-0.1,London') &&
      !readView('#/cameras') &&
      !readView('#/map/world/@951,7,3z').view &&
      !readView('#/map/world/@51,7,3-4z').view &&
      !readView('#/map/world/@51,7,-50z').view &&
      !readView('#/map/world/@hello').view,
  );
  check(
    'the same section is the same screen, Crime is not',
    sameMap('#/map/world', hash) && !sameMap('#/map/world', '#/map/economy') && !sameMap('#/map/crime', '#/map/crime/1,2'),
  );
}

/* ---- in the page ---- */
const quake = (id, lat, lon) => ({
    id,
    properties: { mag: 5, place: 'place ' + id, time: Date.now() - 36e5, url: 'https://earthquake.usgs.gov/x', tsunami: 0 },
    geometry: { type: 'Point', coordinates: [lon, lat, 10] },
  }),
  answers = { 'earthquake.usgs.gov': { features: [quake('a', 10, 10), quake('c', 40, 60)] } },
  quiet = {
    'on.world': ['quakes'],
    'on.economy': [],
    camera: { center: [10, 10], zoom: 4, pitch: 0, bearing: 0 },
  },
  { base, close } = await serve(rel => {
    if (rel.startsWith('data/cells/')) throw new Error('missing on purpose');
  }),
  br = await browser({ maps: true });
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false,
  );
// late: how many ms after the address has changed the app hears of it, as on a busy phone
const start = async (hash, { stored = quiet, late = 0, ...opts } = {}) => {
  const ctx = await context(br, { answers, ...opts });
  // before the app listens itself: the window asks in the order in which they came
  if (late)
    await ctx.addInitScript(late => {
      window.HELD = 0;
      addEventListener('hashchange', e => {
        if (!e.isTrusted) return;
        e.stopImmediatePropagation();
        window.HELD++;
        setTimeout(() => dispatchEvent(new HashChangeEvent('hashchange', { oldURL: e.oldURL, newURL: e.newURL })), late);
      });
    }, late);
  await ctx.addInitScript(o => {
    for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
    window.COPIED = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => void window.COPIED.push(t) } });
    Object.defineProperty(navigator, 'share', { value: undefined });
  }, stored);
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    await S.ready;
  });
  return { ctx, ...s };
};
const hashOf = p => p.evaluate(() => location.hash),
  /* whether the map stands still about there */
  stands = (p, lon, lat, zoom) =>
    until(
      p,
      ([lon, lat, zoom]) => {
        const c = S.map.getCenter();
        return !S.map.isMoving() && Math.hypot(c.lng - lon, c.lat - lat) < 0.3 && Math.abs(S.map.getZoom() - zoom) < 0.3;
      },
      [lon, lat, zoom],
    ),
  where = p => p.evaluate(() => [...S.map.getCenter().toArray(), S.map.getZoom()].map(x => +x.toFixed(3)));
let kept = ''; // an address made by the page, which another browser opens

const jobs = [
  async () => {
    /* places that the search finds on both sides of the date line, and oceans, which are up to half the globe wide: longitude, latitude, and how
       far from that the middle of the view may be */
    const { ctx, p, errs } = await start('#/map/world');
    for (const [name, lon, lat, least] of [
      ['Bering Sea', -179, 59, 4],
      ['Aleutian Islands', -173, 53, 4],
      ['Pacific Ocean', -150, 0, 20],
      ['Atlantic Ocean', -31, 4, 5],
    ]) {
      await p.evaluate(async q => {
        const { localPlaces } = await import(new URL('js/core/geo.js', document.baseURI).href);
        S.go((await localPlaces(q))[0]);
      }, name);
      check(
        `${name}: the map goes there, and not to the other end of the world`,
        await until(
          p,
          ([lon, lat, least]) => {
            const c = S.map.getCenter();
            return !S.map.isMoving() && Math.hypot(((c.lng - lon + 540) % 360) - 180, c.lat - lat) < least;
          },
          [lon, lat, least],
        ),
        await where(p),
      );
    }
    check('over the date line: no errors', !errs.length, errs);
    await ctx.close();
  },
  async () => {
    const { ctx, p, errs } = await start('#/map/world');
    await until(p, () => S.data.quakes?.n === 2);
    check('before anybody has touched it the address stays as it was', (await hashOf(p)) === '#/map/world', await hashOf(p));
    const before = await p.evaluate(() => history.length);
    await p.locator('.maplibregl-ctrl-zoom-in').click();
    check(
      'moving the map writes where it is',
      await until(p, () => /\/@10,10,5z\?on=quakes$/.test(location.hash)),
      await hashOf(p),
    );
    await p.evaluate(() => S.choose('quakes', S.data.quakes.rows?.[1] ?? 1));
    check(
      'what is chosen stands in it too',
      await until(p, () => /item=quakes~@40.00000,60.00000/.test(location.hash)),
      await hashOf(p),
    );
    await p.evaluate(() => S.map.jumpTo({ center: [58.5, 39.5], zoom: 5.5 }));
    check('and it follows', await until(p, () => /\/@39\.5,58\.5,5\.5z/.test(location.hash)), await hashOf(p));
    check(
      'without filling the history of the browser',
      (await p.evaluate(() => history.length)) === before,
      await p.evaluate(() => history.length),
    );
    kept = await hashOf(p);
    await p.locator('.side.r').getByRole('button', { name: 'Link to this' }).click();
    await p.locator('dialog[open]').getByRole('button', { name: 'Copy link to this view' }).click();
    check(
      'the card of a thing has a button for its link',
      (await p.evaluate(() => window.COPIED.at(-1) === location.href)) && /item=/.test(kept),
      await p.evaluate(() => [window.COPIED, location.href]),
    );
    await p.keyboard.press('Escape');
    check('closing that window lets nothing go', await p.evaluate(() => !!S.sel));
    await p.keyboard.press('Escape');
    check('letting go takes it out again', await until(p, () => !/item=/.test(location.hash)), await hashOf(p));
    check('address: no errors', !errs.length, errs);
    await ctx.close();

    // another browser, which has other layers on
    const o = await start(kept, { stored: { ...quiet, 'on.world': ['volc'] } });
    check('a copied address opens the same place', await stands(o.p, 58.5, 39.5, 5.5), [kept, await where(o.p)]);
    check('with the same layers', await until(o.p, () => [...S.on].join() === 'quakes'), await o.p.evaluate(() => [...S.on]));
    check(
      'and the same thing chosen',
      await until(o.p, () => /place c/.test(document.querySelector('.seltitle')?.textContent)),
      await o.p.locator('.side.r').innerText(),
    );
    check('opening one: no errors', !o.errs.length, o.errs);
    await o.ctx.close();
  },
  /* Back leads to the place before */
  async () => {
    const { ctx, p, errs } = await start('#/map/world'),
      go = o => p.evaluate(o => S.go(o), o),
      later = () =>
        p.evaluate(() => {
          const real = Date.now;
          Date.now = () => real() + 2e4;
        });
    await later();
    await go({ lat: 51.5072, lon: -0.1276, name: 'London', sub: 'United Kingdom', zoom: 10 });
    check('a searched place is reached', await stands(p, -0.1276, 51.5072, 10), await where(p));
    check(
      'and its name stands in the address',
      await until(p, () => /@51\.5\d*,-0\.1\d*,10z.*place=51\.5072,-0\.1276,London/.test(location.hash)),
      await hashOf(p),
    );
    const n = await p.evaluate(() => history.length);
    await later();
    await go({ lat: 35.6895, lon: 139.6917, name: 'Tokyo', sub: 'Japan', zoom: 9 });
    await stands(p, 139.6917, 35.6895, 9);
    await until(p, () => /Tokyo/.test(location.hash));
    check('a second place is one step in the history', (await p.evaluate(() => history.length)) === n + 1);
    await p.evaluate(() => history.back());
    check('Back leads to the place before', await stands(p, -0.1276, 51.5072, 10), [await where(p), await hashOf(p)]);
    check(
      'with its card',
      await until(p, () => document.querySelector('.seltitle')?.textContent === 'London'),
      await p.locator('.side.r').innerText(),
    );
    await p.evaluate(() => history.forward());
    check('and forward to the other one', await stands(p, 139.6917, 35.6895, 9), await where(p));
    // another part of the app and back: the map is as it was
    await p.evaluate(() => (location.hash = '#/astro'));
    await until(p, () => !document.querySelector('.mapview'));
    await p.evaluate(() => history.back());
    await until(p, () => document.querySelector('.mapview'));
    check('coming back from Astro the place is still there', await stands(p, 139.6917, 35.6895, 9), await where(p));
    check(
      'with Tokyo chosen',
      await until(p, () => document.querySelector('.seltitle')?.textContent === 'Tokyo'),
      await p.locator('.side.r').innerText(),
    );
    check('Back: no errors', !errs.length, errs);
    await ctx.close();
  },
  /* Back pressed at any moment, on a device so busy that the address is opened long after it has changed */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { late: 900 }),
      towns = {
        Austin: [-97.743, 30.267],
        London: [-0.1276, 51.5072],
        Tokyo: [139.6917, 35.6895],
      },
      at = (name, more = 0.3) =>
        until(
          p,
          ([name, [lon, lat], more]) => {
            const c = S.map.getCenter();
            return (
              !S.map.isMoving() &&
              Math.hypot(c.lng - lon, c.lat - lat) < more &&
              document.querySelector('.seltitle')?.textContent === name &&
              location.hash.includes(name)
            );
          },
          [name, towns[name], more],
        ),
      state = async () => [await where(p), await hashOf(p), await p.evaluate(() => history.length)];
    await p.evaluate(() => {
      const real = Date.now;
      let ahead = 0;
      Date.now = () => real() + ahead;
      window.later = () => (ahead += 2e4);
    });
    for (const name in towns) {
      await p.evaluate(
        ([name, [lon, lat]]) => {
          window.later();
          S.go({ lat, lon, name, sub: 'Somewhere', zoom: 9 });
        },
        [name, towns[name]],
      );
      await at(name);
    }
    for (const [way, name] of [
      ['back', 'London'],
      ['back', 'Austin'],
      ['forward', 'London'],
      ['forward', 'Tokyo'],
    ]) {
      await p.evaluate(way => history[way](), way);
      check(`${way} leads to ${name}, however late the address is opened`, await at(name), await state());
    }
    const n = await p.evaluate(() => history.length);
    for (const when of ['moved before', 'let go in between']) {
      // after a flight the map leans, and writes nothing until that is over
      await p.evaluate(async () => {
        for (let still = 0; still < 12; still = S.map.isMoving() ? 0 : still + 1) await new Promise(ok => setTimeout(ok, 100));
      });
      // the map is moved right before Back is pressed, or its card is closed when the address has changed already and is not opened yet
      await p.evaluate(when => {
        S.map.getCanvasContainer().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        if (when === 'moved before') S.map.panBy([40, 20], { duration: 0 });
        else addEventListener('popstate', () => S.select(null), { once: true });
        history.back();
      }, when);
      check(`Back leads to the place before, ${when}`, await at('London'), await state());
      await p.evaluate(() => history.forward());
      check('and forward is still the place one was at', await at('Tokyo', 0.6), await state());
    }
    check('moving the map added nothing to the history', (await p.evaluate(() => history.length)) === n, await state());
    await p.evaluate(() => {
      window.later();
      S.go({ lat: -33.868, lon: 151.207, name: 'Sydney', sub: 'Australia', zoom: 9 });
      setTimeout(() => history.back(), 300);
    });
    check('Back during the flight leads to where it began', await at('Tokyo', 0.6), await state());
    // the same on a phone so busy that the map has not moved yet when the address is opened
    await p.evaluate(() => {
      const paint = window.requestAnimationFrame;
      window.requestAnimationFrame = f => paint(() => setTimeout(f, 1500));
      setTimeout(() => ((window.requestAnimationFrame = paint), (window.calm = true)), 2500);
      window.later();
      S.go({ lat: -33.868, lon: 151.207, name: 'Sydney', sub: 'Australia', zoom: 9 });
      setTimeout(() => history.back(), 50);
    });
    await until(p, () => window.calm);
    check('also when the flight has hardly begun', await at('Tokyo', 0.6), await state());
    check(
      'the app really heard of every step late',
      (await p.evaluate(() => window.HELD)) >= 9,
      await p.evaluate(() => window.HELD),
    );
    check('busy device: no errors', !errs.length, errs);
    await ctx.close();
  },
  /* The whole Earth from far away, seen from the north: reached from elsewhere on the globe and from a street, where the map is flat.
     calm: for somebody who asked for less movement, where the map jumps. */
  ...[false, true].map(calm => async () => {
    const north = '#/map/world/@81.88,-156.84,-0.8z?on=quakes',
      town = '#/map/world/@39.9,116.4,12.5z?on=quakes',
      { ctx, p, errs } = await start(calm ? town : north, { reducedMotion: calm ? 'reduce' : 'no-preference' }),
      how = calm ? ' with less movement' : '',
      to = hash => p.evaluate(hash => (location.hash = hash), hash),
      inTown = () => stands(p, 116.4, 39.9, 12.5),
      back = async from => {
        await to(north);
        check(`from ${from} to the north${how}`, await stands(p, -156.84, 81.88, -0.8), [await where(p), await hashOf(p)]);
        // the map has a second to write another address, which it must not do
        await p.waitForTimeout(1000);
        check(`from ${from}: the address stays${how}`, (await hashOf(p)) === north, await hashOf(p));
      };
    if (!calm) {
      check('a link to the whole Earth from the north opens it', await stands(p, -156.84, 81.88, -0.8), await where(p));
      await to('#/map/world/@10,10,3z?on=quakes');
      check('the map goes elsewhere', await stands(p, 10, 10, 3), await where(p));
      await back('another part of the globe');
      await to(town);
    }
    check(`a street is reached${how}`, await inTown(), await where(p));
    await back('a street');
    await to(town);
    check(`and reached again${how}`, await inTown(), await where(p));
    await p.evaluate(() => S.fit([-141, 41.7, -52.6, 83.1])); // Canada
    const seen = () =>
      p.evaluate(() => {
        const c = S.covered(),
          { clientWidth: w, clientHeight: t } = S.map.getCanvas(),
          at = [
            [-141, 41.7],
            [-96.8, 41.7],
            [-52.6, 41.7],
            [-141, 83.1],
            [-96.8, 83.1],
            [-52.6, 83.1],
          ].map(q => S.map.project(q));
        return {
          ok: at.every(({ x, y }) => x > c.left && x < w - c.right && y > 0 && y < t - c.bottom),
          large: Math.max(...at.map(q => q.x)) - Math.min(...at.map(q => q.x)) > (w - c.left - c.right) * 0.8,
          at: at.map(q => [Math.round(q.x), Math.round(q.y)].join()),
          size: [w, t],
          c,
        };
      });
    await until(p, () => !S.map.isMoving() && S.map.getZoom() < 4);
    const canada = await seen();
    check(`a large country is shown whole from a street${how}`, canada.ok && canada.large, canada);
    check(
      `and up close the map keeps its own limits${how}`,
      await p.evaluate(() => (S.map.jumpTo({ center: [116.4, 89], zoom: 15 }), S.map.getCenter().lat < 85.1)),
      await where(p),
    );
    check(`far away: no errors${how}`, !errs.length, errs);
    await ctx.close();
  }),
  /* saved views, and where the reader is */
  async () => {
    const { ctx, p, errs } = await start('#/map/world'),
      sure = []; // questions of the browser itself
    p.on('dialog', d => (sure.push(d.message()), d.dismiss()));
    await p.evaluate(() => S.map.jumpTo({ center: [12.48, 41.89], zoom: 6 }));
    await p.locator('.ctl-view').click();
    const box = p.locator('dialog[open]');
    await box.getByLabel('Name of this view').fill('Around Rome');
    await box.getByRole('button', { name: 'Save', exact: true }).click();
    check('a view is saved under a name', /Around Rome/.test(await box.locator('.views').innerText()), await box.innerText());
    await box.getByRole('button', { name: 'Copy link to this view' }).click();
    const [link] = await p.evaluate(() => window.COPIED);
    check('its link can be copied', /#\/map\/world\/@41\.89,12\.48,6z\?on=quakes$/.test(link), [link, sure]);
    await p.keyboard.press('Escape');
    await p.evaluate(() => S.map.jumpTo({ center: [-70, -30], zoom: 4 }));
    await p.locator('.ctl-view').click();
    await box.locator('.views .item').click();
    check('pressing it brings the view back', await stands(p, 12.48, 41.89, 6), await where(p));
    await p.locator('.ctl-view').click();
    await box.getByRole('button', { name: 'Delete Around Rome' }).click();
    check('and it can be deleted', (await box.locator('.views li').count()) === 0 && /None yet/.test(await box.innerText()));
    await p.keyboard.press('Escape');

    const asked = [];
    p.on('request', r => /open-meteo|arcgis.*(config|metadata)/i.test(r.url()) && asked.push(r.url()));
    await p.evaluate(() => S.go({ lat: 47.3769, lon: 8.5417, own: true, name: 'your location', zoom: 12 }));
    check('the map goes to where the reader is', await stands(p, 8.5417, 47.3769, 12), await where(p));
    await p.locator('.maplibregl-ctrl-zoom-out').click();
    await until(p, () => !S.map.isMoving());
    check(
      'where the reader is never stands in the address',
      await until(p, () => /^#\/map\/world\/@\?on=quakes$/.test(location.hash)),
      await hashOf(p),
    );
    check('and goes to no weather service by itself', asked.length === 0, asked);
    check(
      'a button asks for the weather',
      await until(p, () =>
        [...document.querySelectorAll('.side.r button')].some(b => b.textContent === 'Weather and date of the photo'),
      ),
      await p.locator('.side.r').innerText(),
    );
    await p.locator('.ctl-view').click();
    check('the window with the link says so', /Where you are is left out/.test(await box.innerText()), await box.innerText());
    await box.getByRole('button', { name: 'Copy link to this view' }).click();
    check(
      'a link that is copied there holds it, and that is told',
      /@47\.3\d*,8\.5/.test(await p.evaluate(() => window.COPIED.at(-1))) && /shows where you are/.test(await box.innerText()),
      await p.evaluate(() => window.COPIED),
    );
    await p.keyboard.press('Escape');
    check('saved views: no errors', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('map address: a job ran to its end', false, String(e.stack || e).slice(0, 700)));
await br.close();
close();
done();
