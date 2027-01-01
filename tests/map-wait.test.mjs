/* global S */ // the map, put on the page by start()
// What the map says while an answer is on its way, when it does not come, and when a source wants to be left alone.
import { SLOW, browser, checks, context, open, phone, serve, told, together } from './lib.mjs';

const { check, done } = checks('map wait');
const now = Date.now();
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const { base, close } = await serve(
  rel =>
    ({
      // how many cameras there are is known, the files with the cameras themselves are not there
      'data/surv.json': JSON.stringify({ id: 'surv', updated: new Date(now).toISOString(), data: { total: 5321, rows: [[40.5, -99.5, 5321]] } }), // prettier-ignore
    })[rel],
);
const br = await browser({ maps: true });
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 100 }).then(
    () => true,
    () => false,
  );
const ready = p =>
  p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
  });
const start = async (hash, stored, answers, opts = {}) => {
  const ctx = await context(br, { answers, viewport: { width: 1280, height: 860 }, ...opts });
  await ctx.addInitScript(o => {
    for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
  }, stored);
  const s = await open(ctx, base, hash);
  await ready(s.p);
  return { ctx, ...s };
};
/* What the row of a layer, its button and the panel "In this area" say. */
const says = (p, name) =>
  p.evaluate(
    n => ({
      row: [...document.querySelectorAll('.side.l .lay')].find(x => x.textContent.startsWith(n))?.textContent,
      pill: [...document.querySelectorAll('.pill:not(.all, .play)')].find(x => x.textContent.startsWith(n))?.textContent,
      area: [...document.querySelectorAll('.side.r .panel')].find(x => /In this area/.test(x.textContent))?.textContent,
    }),
    name,
  );

const jobs = [
  /* the app opens at a place, and the server that knows the cameras there is busy */
  async () => {
    let busy = 2; // both servers, once
    const { ctx, p, errs } = await start(
      '#/map/surveillance',
      {
        'measure.surveillance': '',
        'on.surveillance': ['surv'],
        camera: { center: [-99.95, 40.02], zoom: 14, pitch: 0, bearing: 0 },
      },
      {
        '/interpreter': () =>
          busy-- > 0
            ? { status: 504, body: '' }
            : J({ elements: [1, 2, 3].map(id => ({ type: 'node', id, lat: 40.02 + id / 2000, lon: -99.95, tags: { man_made: 'surveillance' } })) }), // prettier-ignore
      },
    );
    await until(p, () => /trying again/.test(document.querySelector('.side.l').textContent));
    const t = await says(p, 'Security cameras');
    check('opened at a place: a busy server is named', /The server is busy, trying again in 10 seconds/.test(t.row), t);
    check('and no number stands for what is not here yet', /^Security camerasloading/.test(t.row) && !/5,321/.test(t.row + t.pill), t); // prettier-ignore
    // the area is drawn a moment after the row
    await until(p, () => /Still loading[^.]*busy/.test(document.querySelector('.side.r').textContent));
    const u = await says(p, 'Security cameras');
    check(
      'the area says that it waits, not that there is nothing',
      /Still loading: Security cameras \(the server is busy, trying again in 10 seconds\)/.test(u.area) && !/Nothing from/.test(u.area), // prettier-ignore
      u,
    );
    await until(p, () => S.viewData.surv?.n === 3 && /Security cameras3/.test(document.querySelector('.side.r').textContent));
    const v = await says(p, 'Security cameras');
    check('then they come, and the words go', /^Security cameras3 here/.test(v.row) && !/busy/.test(v.row) && /3$/.test(v.pill) && !/Still loading/.test(v.area), v); // prettier-ignore
    check('no errors while waiting', !errs.length, errs);
    await ctx.close();
  },
  /* a source that answers a large question only once an hour */
  async () => {
    let asked = 0,
      tired = false;
    const answer = data => () => (
      asked++,
      tired
        ? { status: 429, contentType: 'application/json', body: JSON.stringify({ message: 'Request was throttled. Expected available in 56 minutes. Authenticate for less restrictions.' }) } // prettier-ignore
        : J({ data })
    );
    const { ctx, p, errs } = await start(
      '#/map/internet',
      { 'measure.internet': '', 'on.internet': ['dcs'], camera: { center: [5, 20], zoom: 2, pitch: 0, bearing: 0 } },
      {
        'peeringdb.com/api/fac?': answer([1, 2, 3].map(id => ({ id, name: 'House ' + id, latitude: 10 * id, longitude: 5, country: 'NL', city: 'Town', net_count: 9, org_name: 'Owner' }))), // prettier-ignore
        'peeringdb.com/api/ix?': answer([{ id: 7, name: 'SMALL-IX', net_count: 3 }]),
        'peeringdb.com/api/ixfac': answer([{ ix_id: 7, fac_id: 1 }]),
      },
      { kept: true },
    );
    await until(p, () => S.data.dcs?.n === 3);
    check('the buildings and the exchanges are asked for once', asked === 3, asked);
    const facts = async k => {
      await p.evaluate(k => S.choose('dcs', S.data.dcs.rows[k]), k);
      await until(p, k => S.sel?.title === 'House ' + (k + 1), k);
      return p.evaluate(() => [...document.querySelectorAll('.side.r .facts dt')].map(x => `${x.textContent}: ${x.nextSibling.textContent}`)); // prettier-ignore
    };
    const [one, two] = [await facts(0), await facts(1)];
    check('a building says which exchange is inside', one.includes('Exchange inside: SMALL-IX (3 networks)'), one);
    check('one without has no empty line about it', two.includes('Networks inside: 9') && !/Exchange/.test(two.join()), two);

    // all of it is on the device now
    tired = true;
    const again = async () => {
      await p.evaluate(() => S.select(null));
      await p.reload();
      await ready(p);
    };
    const kept = await until(p, async () => !!(await (await caches.open('highbrow-last-1')).match('last/peeringdb-ixfac')));
    await again();
    await until(p, () => S.data.dcs?.n === 3);
    const t = await says(p, 'Data centres');
    check('loaded again, it is all still there without a question', kept && asked === 3 && /^Data centres and exchanges3/.test(t.row) && /Copy from just now/.test(t.row), [kept, asked, t]); // prettier-ignore
    check('with the exchanges', await p.evaluate(() => S.data.dcs.get(0).facts.some(f => f[1] === 'SMALL-IX (3 networks)')));

    // another device behind the same address
    await p.evaluate(() => caches.delete('highbrow-last-1'));
    await again();
    await until(p, () => /Could not load/.test(document.querySelector('.side.l').textContent));
    const u = await says(p, 'Data centres');
    check('a source that says how long it wants to rest is quoted', /Too many requests, try again in 56 minutes/.test(u.row), u);
    const n = asked;
    await p.getByRole('button', { name: /^Try again: Data centres/ }).click();
    await until(p, () => S.state.dcs.run > 1 && !S.state.dcs.busy);
    check('and not asked before that', n === 6 && asked === 6, [n, asked]);
    check('no errors with it', !errs.length, errs);
    await ctx.close();
  },
  /* the film of the rain: a picture that is missing at the source, and one that takes long */
  async () => {
    let free;
    const gate = new Promise(r => (free = r)),
      time = i => Math.floor(now / 1e3) - (12 - i) * 600;
    const { ctx, p, errs } = await start(
      '#/map/environment',
      { 'measure.environment': '', 'on.environment': ['rain'], camera: { center: [10, 48], zoom: 4, pitch: 0, bearing: 0 } },
      {
        'weather-maps.json': () =>
          J({ host: 'https://tilecache.rainviewer.com', radar: { past: Array.from({ length: 13 }, (_, i) => ({ time: time(i), path: `/v2/${i}` })) } }), // prettier-ignore
        'tilecache.rainviewer.com/v2/4/': () => ({ status: 404, body: '' }),
        'tilecache.rainviewer.com/v2/0/': async () => (await gate, { status: 200, contentType: 'image/png', body: PNG }),
        'tilecache.rainviewer.com': () => ({ status: 200, contentType: 'image/png', body: PNG }),
      },
      { ...phone, viewport: { width: 390, height: 780 } },
    );
    await until(p, () => document.querySelector('.pill.play') && S.map.getLayer('L-rain'));
    const low = await p.evaluate(() => [...document.querySelectorAll('.pill')].map(x => [x.textContent, x.getBoundingClientRect().height]).filter(x => x[1] < 40)); // prettier-ignore
    check('phone: the buttons on the map are high enough for a finger', !low.length || !(await p.evaluate(() => matchMedia('(pointer: coarse)').matches)), low); // prettier-ignore
    // every picture that stands on the map, with what the button says
    await p.evaluate(() => {
      window.SEEN = new Set();
      const look = () => {
        for (const l of S.map.getStyle()?.layers || [])
          if (/^P-rain/.test(l.id) && l.paint['raster-opacity'] > 0)
            window.SEEN.add(`${l.id} ${document.querySelector('.pill.play .n')?.textContent}`);
      };
      S.map.on('render', look);
      setInterval(look, 60);
    });
    await p.locator('.pill.play').click();
    check('it says how many pictures have come', await until(p, () => /^Loading \d of 7…/.test(document.querySelector('.pill.play .n').textContent))); // prettier-ignore
    check(
      'it begins with what has come, and says that more is on its way',
      await until(p, () => /^\d\d:\d\d, loading 6 of 7$/.test(document.querySelector('.pill.play .n').textContent)),
      await p.locator('.pill.play').textContent(),
    );
    free();
    check('when all have come the time stands alone', await until(p, () => /^\d\d:\d\d$/.test(document.querySelector('.pill.play .n').textContent))); // prettier-ignore
    await until(p, () => [...window.SEEN].some(x => /^P-rain-0 /.test(x)) && [...window.SEEN].some(x => /^P-rain-5 /.test(x)));
    const seen = await p.evaluate(() => [...window.SEEN]),
      clock = await p.evaluate(t => new Date(t * 1e3).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), time(4)); // prettier-ignore
    check('the picture that is missing is not shown as a clear sky', seen.length > 4 && !seen.some(x => /^P-rain-2 /.test(x)), seen); // prettier-ignore
    check('and that is said', (await told(p)).includes(`There is no picture of ${clock}, so it is left out.`), [clock, await told(p)]); // prettier-ignore
    check('no errors while it runs', !errs.some(e => !/^missing .*\/v2\/4\//.test(e)), errs);
    await ctx.close();
  },
  /* which pictures can be shown */
  async () => {
    const ctx = await context(br),
      { p } = await open(ctx, base, '#/investigate/graph');
    const r = await p.evaluate(async () => {
      const { playable } = await import(new URL('js/map/play.js', document.baseURI).href),
        ok = { a: true, b: true },
        say = l => JSON.stringify(playable(l));
      return [
        say([ok, ok, ok]),
        say([ok, null, ok]), // one in between is on its way
        say([ok, { a: false, b: false }, ok]), // one is missing
        say([ok, { a: true, b: false }, ok]), // and one has a hole
        say([
          { a: true, b: false },
          { a: true, b: false },
        ]), // the source has nothing in that corner
        say([
          { a: false, b: false },
          { a: false, b: false },
        ]), // nothing there at all
      ];
    });
    check(
      'only whole pictures without a gap after them are shown',
      r.join(' ') === '{"l":[0,1,2],"have":3,"lost":[]} {"l":[2],"have":2,"lost":[]} {"l":[0,2],"have":3,"lost":[1]} {"l":[0,2],"have":3,"lost":[1]} {"l":[0,1],"have":2,"lost":[]} {"l":[],"have":2,"lost":[0,1]}', // prettier-ignore
      r,
    );
    await ctx.close();
  },
];
await together(jobs, e => check('a test ran to its end', false, e.message.slice(0, 400)));
await br.close();
close();
done();
