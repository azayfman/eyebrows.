/* global S */ // the map, put on the page by start()
// What makes the map quick to use: what is near a place, the box that finds a layer, the folded colour key, the ruler, small screens
// and a phone held sideways.
import { SLOW, checks, serve, browser, context, open, phone, together } from './lib.mjs';

const { check, done } = checks('map handy');
const quake = (id, lat, lon) => ({
    id,
    properties: { mag: 5, place: 'place ' + id, time: Date.now() - 36e5, url: 'https://earthquake.usgs.gov/x', tsunami: 0 },
    geometry: { type: 'Point', coordinates: [lon, lat, 10] },
  }),
  answers = {
    'earthquake.usgs.gov': { features: [quake('a', 10.1, 10), quake('c', 40, 60)] },
    'open-meteo.com': {
      utc_offset_seconds: 3600,
      current: { temperature_2m: 21.5, wind_speed_10m: 10, weather_code: 0, precipitation: 0 },
    },
    'api.worldbank.org': [
      { page: 1 },
      ['FR', 'DE', 'ES', 'IT', 'PL', 'SE', 'NO'].map((id, i) => ({
        country: { id },
        countryiso3code: 'X',
        date: '2024',
        value: 1e6 * (i + 1),
      })),
    ],
    waybackconfig: {
      9: {
        itemTitle: 'World Imagery (Wayback 2026-04-30)',
        itemURL: 'https://wayback.test/tile/9/{level}/{row}/{col}',
        metadataLayerUrl: 'https://metadata.test/9/MapServer',
      },
    },
    'metadata.test/9/MapServer': {
      features: [{ attributes: { SRC_DATE2: Date.UTC(2025, 5, 7), NICE_DESC: 'Vantor', SAMP_RES: 0.5, SRC_ACC: 5 } }],
    },
  },
  quiet = {
    'on.world': [],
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
const start = async (hash, { stored = {}, ...opts } = {}) => {
  const ctx = await context(br, { answers, ...opts });
  await ctx.addInitScript(
    o => {
      for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
    },
    { ...quiet, ...stored },
  );
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    await S.ready;
  });
  return { ctx, ...s };
};
/* where a part of the page stands, and whether it can be seen */
const boxOf = (p, sel) =>
  p.evaluate(s => {
    const b = document.querySelector(s)?.getBoundingClientRect();
    return b?.height > 0 ? { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom } : null;
  }, sel);

const jobs = [
  /* a place: its card says what is near, the weather, and how old the photo is */
  async () => {
    const { ctx, p, errs } = await start('#/map/world');
    await p.evaluate(() => S.go({ lat: 10, lon: 10, name: 'Exampletown', sub: 'Somewhere', zoom: 12 }));
    const right = p.locator('.side.r');
    check(
      'a searched place shows what is near it',
      await until(p, () => /Earthquakes/.test(document.querySelector('.nearhere [data-id=quakes]')?.textContent)),
      await right.innerText(),
    );
    const words = await p.locator('.nearhere [data-id=quakes]').innerText();
    check('with how many and how far', /\b1$/.test(words.trim()) && /within .*km.*nearest 11(\.\d)? km away/s.test(words), words);
    const first = await p.evaluate(() => {
      const card = document.querySelector('.side.r .panel'),
        top = s => card.querySelector(s).getBoundingClientRect().top;
      return [top('.nearhere'), top('dl.facts'), top('.nearhere ~ .row .btn'), top('.seltitle')];
    });
    check('it stands right below the name, above the details and the buttons', first[0] < first[1] && first[0] < first[2] && first[0] - first[3] < 70, first); // prettier-ignore
    check(
      'the card has the weather and the clock',
      await until(p, () => /Weather\s*21\.5 °C/.test(document.querySelector('.side.r').textContent)),
      await right.innerText(),
    );
    check(
      'and says when the photo on the map was taken',
      await until(p, () => /Satellite photo\s*Taken 7 Jun 2025/.test(document.querySelector('.side.r').textContent), null, 4e4),
      await right.innerText(),
    );
    check(
      'older photos are one press away',
      (await right.getByRole('button', { name: 'Older photos' }).count()) === 1,
      await right.innerText(),
    );
    const kept = await p.evaluate(async () => {
      const { forCase } = await import(new URL('js/map/send.js', document.baseURI).href);
      return forCase(
        { ...S.sel, facts: [...S.sel.facts, ['Weather', 'Did not load: example', 'now'], ['Lasting', 'yes']] },
        S.at,
      );
    });
    check(
      'what is only true at this moment does not go into a case: no weather, no Sun, no clock',
      kept.facts.Lasting === 'yes' && !/Weather|Sun|Local time|Did not load/.test(JSON.stringify(kept)),
      kept,
    );
    await p.locator('.nearhere [data-id=quakes]').click();
    check(
      'pressing a line puts it on the map',
      await until(
        p,
        () => S.on.has('quakes') && document.querySelector('.nearhere [data-id=quakes]').getAttribute('aria-pressed') === 'true',
      ),
    );
    await p.locator('.nearhere [data-id=quakes]').click();
    check('and pressing it again takes it off', await until(p, () => !S.on.has('quakes')));
    await p.evaluate(() => S.map.jumpTo({ center: [10, 10], zoom: 5 }));
    check(
      'from far away the photo has no single date, so none is said',
      await until(p, () => !/Satellite photo/.test(document.querySelector('.side.r').textContent)),
      await right.innerText(),
    );
    // the card of the next thing begins at its name, and the same thing written anew stays where it was read
    const card = () => p.evaluate(() => document.querySelector('.side.r .panel .body').scrollTop),
      down = () => p.evaluate(() => (document.querySelector('.side.r .panel .body').scrollTop = 1e4)).then(card);
    const far = await down();
    await p.evaluate(() => dispatchEvent(new Event('hb:units'))); // as when miles are chosen: everything is written anew
    check('a card that was scrolled stays there while it is the same thing', far > 50 && Math.abs((await card()) - far) < 40, [
      far,
      await card(),
    ]);
    await p.evaluate(() => S.go({ lat: 20, lon: 20, name: 'Sampleville', sub: 'Elsewhere', zoom: 9 }));
    await until(p, () => document.querySelector('.seltitle')?.textContent === 'Sampleville');
    check('the card of the next place begins at its name', (await card()) === 0, await card());
    await down();
    await p.evaluate(() => S.select({ title: 'A reader', layer: 'Test', facts: [['One', 'two']] }, [20, 20]));
    check('that of a thing on the map as well', (await card()) === 0, await card());
    // a spot of the map has no name to go by, and its list of what is near is there all the same
    await p.evaluate(() => (S.map.jumpTo({ center: [10, 10], zoom: 9 }), S.near()));
    const nearby = unit => until(p, u => new RegExp(` ${u} away`).test(document.querySelector('.nearhere [data-id=quakes]')?.textContent), unit); // prettier-ignore
    await nearby('km');
    await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(true));
    check('in miles what is near a spot is still listed', await nearby('mi'), await right.innerText());
    await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(false));
    // a spot that somebody pressed asks first
    await p.evaluate(() => S.map.jumpTo({ center: [10, 10], zoom: 9 }));
    await p.evaluate(() => S.near());
    check(
      'the middle of the map can be asked about as well',
      await until(p, () => document.querySelector('.nearhere [data-id=quakes]')),
      await right.innerText(),
    );
    check('near here: no errors', !errs.length, errs);
    await ctx.close();
  },
  /* the box above the layers, and the ones used lately */
  async () => {
    const { ctx, p, errs } = await start('#/map/world'),
      left = p.locator('.side.l'),
      box = left.getByRole('searchbox', { name: 'Find a layer' }),
      seen = () =>
        p.evaluate(() =>
          [...document.querySelectorAll('.side.l .lay')]
            .filter(l => l.checkVisibility())
            .map(l => l.querySelector('.n').textContent),
        );
    await box.fill('earthquake');
    const l = await seen();
    check('the box shows only what fits', l.includes('Earthquakes') && l.length < 8, l);
    await box.press('Enter');
    check(
      'Enter goes to the first one',
      await p.evaluate(() => document.activeElement?.matches('.side.l input[type=checkbox]')),
      await p.evaluate(() => document.activeElement?.outerHTML),
    );
    await p.keyboard.press('Space');
    check('and the space bar switches it on', await until(p, () => S.on.size === 1));
    await box.fill('population');
    check(
      'a measure for the countries is found too',
      (await left.getByRole('button', { name: /population/i }).count()) > 0,
      await left.innerText(),
    );
    await box.fill('qqzz');
    check('nothing found is said', /No layer fits/.test(await left.innerText()), await left.innerText());
    await box.fill('');
    check('an empty box shows the whole list again', (await p.locator('.side.l details.grp').count()) > 3);
    await p.evaluate(() => (location.hash = '#/map/earth'));
    await until(p, () => S.module === 'earth' && document.querySelector('.lately'));
    const b = p.locator('.lately button').first();
    check(
      'a layer that was used is offered at the top of other sections that have it',
      (await b.count()) === 1 && (await b.innerText()) === l[0],
      await left.innerText(),
    );
    const was = await b.getAttribute('aria-pressed');
    await b.click();
    check(
      'one press switches it',
      await until(p, was => document.querySelector('.lately button').getAttribute('aria-pressed') !== was, was),
    );
    check('layer finder: no errors', !errs.length, errs);
    await ctx.close();
  },
  /* small window: the key of the country colours is a strip, and opens */
  async () => {
    const { ctx, p, errs } = await start('#/map/economy', {
        stored: { 'measure.economy': 'SP.POP.TOTL' },
        viewport: { width: 1280, height: 800 },
      }),
      key = p.locator('.legendbox');
    check('the colour key is there', await until(p, () => document.querySelector('.legendbox .keystrip')));
    const small = await boxOf(p, '.legendbox');
    check('on a small map it is a strip with both ends', small.h < 60 && /1M\s+7M/.test(await key.innerText()), [
      small,
      await key.innerText(),
    ]);
    await p.locator('.keystrip').click();
    check(
      'pressing it opens the whole key',
      (await boxOf(p, '.legendbox')).h > small.h + 60 && (await p.locator('.keystrip').getAttribute('aria-expanded')) === 'true',
      await boxOf(p, '.legendbox'),
    );
    await p.locator('.keystrip').click();
    check('and once more folds it', (await boxOf(p, '.legendbox')).h === small.h);
    check('colour key: no errors', !errs.length, errs);
    await ctx.close();
    const big = await start('#/map/economy', {
      stored: { 'measure.economy': 'SP.POP.TOTL' },
      viewport: { width: 1920, height: 1080 },
    });
    check(
      'on a large screen it is open',
      await until(big.p, () => document.querySelector('.keystrip')?.getAttribute('aria-expanded') === 'true'),
    );
    await big.ctx.close();
  },
  /* small window: the whole globe stays in sight above the board */
  async () => {
    const { ctx, p } = await start('#/map/humanitarian', {
      stored: { camera: {} },
      viewport: { width: 1280, height: 800 },
    });
    await until(p, () => document.querySelector('.boardopen .board') && !S.map.isMoving());
    const fits = () =>
      p.evaluate(() => {
        // the globe is as wide as 360 degrees of the map divided by pi
        const board = document.querySelector('.board').getBoundingClientRect(),
          map = S.map.getCanvas().getBoundingClientRect(),
          { lat } = S.map.getCenter(),
          half = (512 * 2 ** S.map.getZoom()) / (2 * Math.PI) / Math.cos((lat * Math.PI) / 180),
          mid = S.map.project(S.map.getCenter());
        return { top: mid.y - half, bottom: map.top + mid.y + half, board: board.top, half, h: board.height };
      });
    await until(
      p,
      () => !S.map.isMoving() && Math.abs(S.map.getPadding().bottom) > 100, // it has made room for the board
    );
    const g = await fits();
    check('the whole globe stands above the board', g.top > -12 && g.bottom < g.board + 12 && g.half > 100, g);
    check('the board leaves the map more than half of the height', g.h < 800 * 0.5, g);
    await ctx.close();
  },
  /* the ruler */
  async () => {
    const { ctx, p, errs } = await start('#/map/world'),
      at = l => p.evaluate(l => S.map.project(l), l),
      press = async l => {
        const { x, y } = await at(l),
          c = await boxOf(p, '.maplibregl-canvas');
        await p.mouse.click(c.x + x, c.y + y);
        return [c.x + x, c.y + y];
      },
      big = () => p.textContent('.measurebox .big');
    await p.locator('.ctl-measure').click();
    await press([8, 10]);
    const two = await press([12, 10]);
    await until(p, () => /km/.test(document.querySelector('.measurebox .big')?.textContent));
    const first = await big(),
      parts = () =>
        p.evaluate(async () =>
          (await S.map.getSource('measure').getData()).features.filter(f => f.properties.k === 't').map(f => f.properties.t),
        );
    check('each part of the way has its length on the map', (await parts()).length === 1 && /km/.test((await parts())[0]), [
      await parts(),
      first,
    ]);
    const to = await at([12, 13]),
      c = await boxOf(p, '.maplibregl-canvas');
    await p.mouse.move(...two);
    await p.mouse.down();
    await p.mouse.move(two[0] + 5, two[1] - 5);
    await p.mouse.move(c.x + to.x, c.y + to.y, { steps: 4 });
    await p.mouse.up();
    check('a point can be dragged', await until(p, f => document.querySelector('.measurebox .big').textContent !== f, first), [
      first,
      await big(),
    ]);
    check(
      'without moving the map or adding a point',
      Math.hypot(...(await p.evaluate(() => S.map.getCenter().toArray())).map(x => x - 10)) < 0.1 && (await parts()).length === 1,
      [await p.evaluate(() => S.map.getCenter()), await parts()],
    );
    await p.keyboard.press('Escape');
    check('Escape ends the ruler', await until(p, () => document.querySelector('.measurebox').hidden));
    check('ruler: no errors', !errs.length, errs);
    await ctx.close();
  },
  /* an iPhone: what a board shows is whole in the strip of the map that stays above it */
  async () => {
    const { ctx, p } = await start('#/map/surveillance', { ...phone, stored: { 'on.surveillance': [] } });
    await p.locator('.mobtabs [data-k=board]').tap();
    await until(p, () => document.querySelector('.mapview').dataset.sheet === 'board' && document.querySelector('.board .tabs'));
    const way = [-97.75, 30.26, -97.67, 30.51];
    await p.evaluate(b => S.fit(b), way);
    await until(p, () => !S.map.isMoving() && S.map.getZoom() > 6);
    const r = await p.evaluate(([w, s, e, n]) => {
      const top = S.map.getCanvas().getBoundingClientRect().top;
      return {
        from: top + S.map.project([(w + e) / 2, n]).y,
        to: top + S.map.project([(w + e) / 2, s]).y,
        buttons: document.querySelector('.strip')?.getBoundingClientRect().bottom || top,
        board: document.querySelector('.board').getBoundingClientRect().top,
      };
    }, way);
    check('on a phone a way is whole above its board', r.from >= r.buttons - 1 && r.to <= r.board + 1 && r.to - r.from > 25, r);
    // what was chosen on the map does not go behind the board when one comes back to it
    await p.evaluate(at => S.select({ title: 'A reader', layer: 'Test' }, at), [way[0], way[1]]);
    await until(p, () => document.querySelector('.mapview').dataset.sheet === 'item' && !S.map.isMoving());
    await p.locator('.mobtabs [data-k=board]').tap();
    check(
      'on a phone a chosen thing stays in sight above the board',
      await until(
        p,
        at => {
          const y = S.map.getCanvas().getBoundingClientRect().top + S.map.project(at).y;
          return (
            !S.map.isMoving() &&
            y > document.querySelector('.strip').getBoundingClientRect().bottom &&
            y < document.querySelector('.board').getBoundingClientRect().top
          );
        },
        [way[0], way[1]],
      ),
    );
    await ctx.close();
  },
  /* an iPhone held sideways */
  async () => {
    const { ctx, p, errs } = await start('#/map/economy', { ...phone, viewport: { width: 750, height: 342 } });
    await until(p, () => document.querySelector('.mobtabs'));
    const wide = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      tabs = await boxOf(p, '.mobtabs'),
      top = await boxOf(p, '#top');
    check('sideways: the bar above is one row', top.h < 62, top);
    check('the tabs at the bottom stay in sight and can be pressed', tabs.bottom <= 342 && tabs.h >= 40, tabs);
    check('most of the height is the map', tabs.y - top.bottom > 200, [top, tabs]);
    // the card of what was chosen takes the height there is
    await p.evaluate(() => S.go({ lat: 10, lon: 10, name: 'Exampletown', sub: 'Somewhere', zoom: 9 }));
    await until(
      p,
      () => document.querySelector('.nearhere [data-id=quakes]') && !document.querySelector('.side.r').getAnimations().length, // it slides in
    );
    const card = await p.evaluate(() => {
      const r = document.querySelector('.side.r').getBoundingClientRect(),
        q = document.querySelector('.nearhere [data-id=quakes]').getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, h: r.height, row: q.bottom };
    });
    check('the card of a place uses the whole height beside the map', card.h > 200 && card.bottom <= tabs.y + 1, [card, tabs]);
    check('and what is near is in sight without scrolling', card.row <= card.bottom, card);
    await p.locator('.side.r').getByRole('button', { name: 'Close', exact: true }).tap();
    await p.locator('#top > .secs').tap();
    const list = await p.evaluate(() => {
      const m = document.querySelector('.menu').getBoundingClientRect(),
        l = [...document.querySelectorAll('.menu button')].map(b => b.getBoundingClientRect());
      return {
        n: l.length,
        out: l.filter(b => b.top < m.top || b.bottom > m.bottom || b.bottom > innerHeight || b.right > innerWidth).length,
        low: Math.min(...l.map(b => b.height)),
      };
    });
    check('all sections are in sight at once, each large enough for a finger', list.n >= 9 && !list.out && list.low >= 40, list);
    await p.locator('.menu button', { hasText: 'Earth' }).first().tap();
    check(
      'the sections are in a list',
      await until(p, () => location.hash.startsWith('#/map/earth')),
      await p.evaluate(() => location.hash),
    );
    const solid = s => p.evaluate(s => getComputedStyle(document.querySelector(s)).backgroundImage !== 'none', s);
    for (const [k, panel] of [
      ['layers', '.side.l .panel'],
      ['details', '.side.r .panel:not([hidden])'],
      ['board', '.board .panel'],
    ]) {
      const b = p.locator(`.mobtabs [data-k=${k}]`);
      if (!(await b.isVisible())) continue;
      await b.tap();
      await until(p, k => document.querySelector('.mapview').dataset.sheet === k, k);
      const free = await p.evaluate(() => {
        // the map is still there beside what was opened
        const c = S.map.getCanvas().getBoundingClientRect();
        let n = 0;
        for (let x = 20; x < innerWidth; x += 20) if (document.elementFromPoint(x, c.top + 110)?.closest('.maplibregl-map')) n++;
        return n * 20;
      });
      check(`${k}: a good part of the map stays beside it`, free > 220, free);
      check(`${k}: the map does not shine through it`, await solid(panel));
    }
    check('nothing is wider than the screen', (await wide()) <= 0, await wide());
    check('sideways: no errors', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('map handy: a job ran to its end', false, String(e.stack || e).slice(0, 700)));
await br.close();
close();
done();
