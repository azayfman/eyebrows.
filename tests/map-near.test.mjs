/* global S, N */ // the map and js/map/near.js, put on the page by start()
// Getting close on the map (tilt, mountains, fetching ahead), and getting things off the screen again.
import { SLOW, checks, serve, browser, context, open, phone, together, told } from './lib.mjs';

const { check, done } = checks('map near');
const { base, close } = await serve();
const br = await browser({ maps: true });
const sleep = ms => new Promise(r => setTimeout(r, ms)),
  now = Date.now();
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const quake = (id, lat, lon) => ({
  id,
  properties: { mag: 5, place: 'place ' + id, time: now - 36e5, url: 'https://earthquake.usgs.gov/x', tsunami: 0 },
  geometry: { type: 'Point', coordinates: [lon, lat, 10] },
});
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false,
  );
const start = async (hash = '#/map/world', { stored = {}, ...opts } = {}) => {
  const photos = [],
    ctx = await context(br, {
      answers: {
        'earthquake.usgs.gov': () => ({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ features: [quake('a', 10, 10), quake('c', 40, 60)] }),
        }),
        'arcgisonline.com': url => (photos.push(url), { status: 200, contentType: 'image/png', body: PNG }),
      },
      ...opts,
    });
  await ctx.addInitScript(
    o => {
      for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
    },
    { 'on.world': ['quakes', 'volc'], ...stored },
  );
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    window.N = await import(new URL('js/map/near.js', document.baseURI).href);
  });
  await until(s.p, () => S.map.isStyleLoaded() || S.map.loaded());
  return { ctx, photos, ...s };
};
const pills = p => p.evaluate(() => [...document.querySelectorAll('.strip .pill')].map(b => [b.textContent.replace(/[\d…]+$/, ''), b.getAttribute('aria-pressed')].filter(x => x !== null).join('|')).join()); // prettier-ignore
const ON = 'Hide all,Earthquakes|true,Active volcanoes|true',
  OFF = 'Show again,Earthquakes|false,Active volcanoes|false';
const spot = (p, at) => p.evaluate(a => (({ x, y }) => ({ x, y }))(S.map.project(a)), at);

const jobs = [
  /* leaning over, mountains, buildings (a small window, because test machines draw all this without a graphics card) */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { viewport: { width: 960, height: 600 } });
    const l = await p.evaluate(() => [0, 5, 9, 10, 11, 12, 13, 19].map(N.lean));
    check('from far away the map lies flat, and it leans more the closer one gets', l[2] === 0 && l.every((v, i) => !i || v >= l[i - 1]) && l.at(-1) > 60, l); // prettier-ignore
    const at = z =>
      p.evaluate(z => (S.map.jumpTo({ center: [8, 46], zoom: z }), [Math.round(S.map.getPitch()), !!S.map.getTerrain()]), z);
    const far = await at(4),
      near = await at(14),
      back = await at(4);
    check('close up it leans over and has mountains', near[0] === 61 && near[1], near);
    check('far away it has neither', far.join() === '0,false' && back.join() === '0,false', [far, back]);
    await at(14);
    const b = p.getByRole('button', { name: '3D view' });
    check('the 3D button shows that it is on', (await b.getAttribute('aria-pressed')) === 'true');
    await b.click();
    await until(p, () => S.map.getPitch() === 0 && !S.map.isMoving());
    await sleep(100);
    check('the 3D button lays the map flat, and it stays flat on the way in', (await at(15.5))[0] === 0);
    check('that is remembered', await p.evaluate(() => localStorage.getItem('hb.flat') === 'true'));
    await b.click();
    check('and pressed again it leans over', await until(p, () => Math.round(S.map.getPitch()) === 61 && !S.map.isMoving()));
    await at(4);
    await b.click();
    check('from far away the button leans the globe too', await until(p, () => S.map.getPitch() === 45 && !S.map.isMoving()));
    const box = await p.evaluate(() => S.map.getStyle().layers.find(x => x.id === 'b3d').paint);
    check('buildings are solid', box['fill-extrusion-opacity'] === 1, box);
    const order = await p.evaluate(() => S.map.getStyle().layers.map(x => x.id));
    check('street names lie under the buildings', order.indexOf('n-road') < order.indexOf('b3d'), order);
    check('no errors close up', !errs.length, errs);
    await ctx.close();
  },
  /* devices that cannot keep up */
  async () => {
    const { ctx, p } = await start();
    const had = await p.evaluate(() => {
      S.map.jumpTo({ center: [8, 46], zoom: 13 });
      S.map.on('render', () => {
        const t = performance.now();
        while (performance.now() - t < 140);
      });
      S.map.panBy([4000, 0], { duration: 90000 });
      return !!S.map.getTerrain();
    });
    const gone = await until(p, () => !S.map.getTerrain() && !S.looks.hills, null, 90000),
      r = [had, gone, await told(p)];
    check('mountains are left out where they are drawn too slowly, and that is said', had && gone && /Mountains are off/.test(r[2]), r); // prettier-ignore
    await ctx.close();
  },
  /* fetching ahead */
  async () => {
    const { ctx, p, photos } = await start('#/map/world', { stored: { 'on.world': [], looks: { hills: false } } });
    const share = await p.evaluate(() => {
      const m = S.map,
        { clientWidth: w, clientHeight: h } = m.getContainer(),
        out = [];
      for (const [zoom, bearing] of [
        [12.2, 0],
        [14.3, 0],
        [16.2, 40],
        [17.6, 200],
      ]) {
        // prettier-ignore
        m.jumpTo({ center: [13.4, 52.5], zoom, bearing });
        const need = m
            .coveringTiles({ tileSize: 256, minzoom: 0, maxzoom: 19, roundZoom: true })
            .map(t => [t.canonical.z, t.canonical.x, t.canonical.y].join()),
          got = new Set(N.inSight({ at: [13.4, 52.5], zoom, pitch: m.getPitch(), bearing, w, h }).map(t => t.join()));
        out.push([need.length, got.size, need.filter(t => got.has(t)).length / need.length]);
      }
      return out;
    });
    check(
      'what is fetched ahead is what the map will ask for',
      share.every(s => s[2] >= 0.75 && s[1] < s[0] * 1.5),
      share,
    );
    await p.evaluate(() => S.map.jumpTo({ center: [-32, 28], zoom: 1.75, bearing: 0 }));
    await sleep(500);
    const z = u => +u.match(/tile\/(\d+)/)[1];
    const [took, early] = await p.evaluate(async () => {
      const { flyTo } = S.map,
        real = fetch,
        early = []; // asked for by this page, not by the map, while the map was still far away
      let took;
      S.map.flyTo = o => ((took = o.duration), flyTo.call(S.map, o));
      window.fetch = (u, o) => (S.map.getZoom() < 14 && early.push(String(u)), real(u, o));
      S.go({ name: 'x', lon: 2.35, lat: 48.85, zoom: 15.5 });
      await new Promise(r => S.map.once('moveend', r));
      Object.assign(window, { fetch: real });
      return [took, early];
    });
    check('the pictures at the end of a flight are fetched when it starts', early.filter(u => /arcgisonline/.test(u) && z(u) >= 16).length > 5, early); // prettier-ignore
    check('and the flight is short', took > 700 && took <= 2400, took);
    check('two servers share the work', new Set(photos.map(u => new URL(u).host)).size === 2);
    // counted from the jump on, and only pictures of this place: some of the place before may still be on their way
    photos.length = 0;
    await p.evaluate(() => S.map.jumpTo({ center: [-70, -30], zoom: 9 }));
    const here = u => +u.match(/tile\/\d+\/\d+\/(\d+)/)[1] / 2 ** z(u) < 0.36,
      closer = n => photos.some(u => z(u) === n && here(u));
    for (let i = 0; i < 300 * SLOW && !(closer(11) && closer(12)); i++) await sleep(100);
    check('at rest the next two steps closer are fetched', closer(11) && closer(12), photos.map(z).join());
    await ctx.close();
  },
  /* the buttons for what is shown */
  async () => {
    const { ctx, p, errs } = await start();
    await until(p, () => S.data.quakes && S.data.volc);
    check('one button for each thing on the map', (await pills(p)) === ON, await pills(p)); // prettier-ignore
    const pill = n => p.locator('.strip .pill', { hasText: n });
    await pill('Earthquakes').click();
    check('a press hides it, and the button stays', (await until(p, () => !S.on.has('quakes') && !S.map.getSource('L-quakes'))) && (await pills(p)).includes('Earthquakes|false'), await pills(p)); // prettier-ignore
    await pill('Earthquakes').click();
    check('another press brings it back', await until(p, () => S.on.has('quakes') && S.map.getSource('L-quakes')));
    await pill('Hide all').click();
    check('all can be hidden at once', (await until(p, () => !S.on.size)) && (await pills(p)) === OFF, await pills(p)); // prettier-ignore
    await p.reload();
    await p.waitForSelector('.strip .pill');
    check('after a reload it is still hidden', (await pills(p)) === OFF, await pills(p));
    await pill('Show again').click();
    for (let i = 0; i < 50 && !(await pills(p)).includes('volcanoes|true'); i++) await sleep(100);
    check('and comes back together', (await pills(p)) === ON, await pills(p));
    // a page that is left while the map is still on its way keeps what was switched off as well
    await p.evaluate(async () => {
      window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
      S.map.flyTo({ center: [60, 20], zoom: 4, duration: 3e4 });
    });
    await pill('Hide all').click();
    await until(p, () => !S.on.size);
    const [moving, address] = await p.evaluate(() => [S.map.isMoving(), location.hash]);
    check('hidden while the map moves', moving && /[?&]on=(?:&|$)/.test(address), [moving, address]);
    await p.reload();
    await p.waitForSelector('.strip .pill');
    check('and after a reload still hidden', (await pills(p)) === OFF, await pills(p));
    // what was chosen on a layer leaves the address with it, also while the map moves
    const left = await p.evaluate(async () => {
      const { addressBar } = await import(new URL('js/map/views.js', document.baseURI).href),
        was = location.hash,
        tell = async on => {
          history.replaceState(null, '', '#/map/world/@10,20,5z?on=quakes,volcanoes&item=quakes~a1&place=10,20');
          const bar = addressBar(
            () => 'world',
            () => ({ on, by: '', moving: true }),
          );
          bar.opened();
          bar.used();
          bar.now();
          await new Promise(ok => setTimeout(ok, 50));
          return location.hash;
        },
        said = [await tell(['volcanoes']), await tell(['quakes'])];
      history.replaceState(null, '', was);
      return said;
    });
    check('a chosen earthquake goes from the address with its layer', !/item|place/.test(left[0]) && /on=volcanoes/.test(left[0]) && /item=quakes~a1/.test(left[1]), left); // prettier-ignore
    await pill('Show again').click();
    for (let i = 0; i < 50 && !(await pills(p)).includes('volcanoes|true'); i++) await sleep(100);
    const order = await p.evaluate(async () => {
      const { arrange } = await import(new URL('js/map/strip.js', document.baseURI).href),
        l = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, on: id === 'e' })),
        off = new Map([['a', 1], ['c', 2], ['b', 3], ['d', 4]]), // prettier-ignore
        say = hidden => arrange(l, off, hidden).map(x => x.id).join(''); // prettier-ignore
      return [say(null), say(['a', 'b', 'c'])];
    });
    check('what is on comes first, then the last two that were hidden', order[0] === 'edb', order);
    check('after "Hide all" everything it took away can be brought back one by one', order[1] === 'abce', order);
    check('no errors with the buttons', !errs.length, errs);
    await ctx.close();
  },
  /* letting go */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { stored: { 'on.world': ['quakes'] } });
    await until(p, () => S.data.quakes);
    await p.evaluate(() => S.map.jumpTo({ center: [20, 15], zoom: 3 }));
    await sleep(400);
    const map = p.locator('.mapview .maplibregl-canvas'),
      dot = await spot(p, [10, 10]),
      empty = await spot(p, [28, 22]),
      sel = () => p.evaluate(() => [S.sel?.title || '', getComputedStyle(document.querySelector('.side.r > .panel')).display]);
    check('nothing chosen, no panel for it', (await sel()).join() === ',none', await sel());
    const press = async at => (await map.click({ position: at }), await sleep(350));
    await press(dot);
    const a = await sel();
    await press(dot);
    const b = await sel();
    check('a press chooses, a second one on the same spot lets go', a[0].includes('place a') && b.join() === ',none', [a, b]);
    await press(dot);
    await press(empty);
    // it waits a moment, because a second press would bring the map closer and leave the choice alone
    check('so does a press beside it', await until(p, () => !S.sel), await sel());
    await press(empty);
    check('with nothing chosen, an empty spot tells what is there', await until(p, () => !!S.sel?.title), await sel());
    await p.keyboard.press('Escape');
    check('Escape lets go', (await sel())[0] === '', await sel());
    await press(dot);
    await p.locator('.strip .pill', { hasText: 'Earthquakes' }).click();
    check('hiding a layer lets go of what was chosen from it', (await sel())[0] === '', await sel());
    await p.evaluate(() => S.map.jumpTo({ center: [20, 15], zoom: 0.5 }));
    await sleep(300);
    await press({ x: 330, y: 400 });
    check('a press beside the globe chooses nothing', (await sel())[0] === '', await sel());
    await p.getByRole('button', { name: 'Hide panels' }).click();
    await until(p, () => S.el.classList.contains('sidehid'));
    await p.evaluate(() => S.select({ title: 'Something' }, [0, 0]));
    const shown = () => p.evaluate(() => [...document.querySelectorAll('.side .panel')].filter(x => x.offsetParent).map(x => x.querySelector('h2').textContent).join()); // prettier-ignore
    check('with the panels hidden only what is chosen is shown', (await shown()) === 'Selected', await shown());
    await p.reload();
    await p.waitForSelector('.mapview.sidehid');
    await p.getByRole('button', { name: 'Show panels' }).waitFor();
    check('hidden panels stay hidden', (await shown()) === '', await shown());
    check('no errors when letting go', !errs.length, errs);
    await ctx.close();
  },
  /* on a phone */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { ...phone, stored: { 'on.world': ['quakes', 'volc'] } });
    await until(p, () => S.data.quakes);
    await p.evaluate(() => S.map.jumpTo({ center: [10, 20], zoom: 3 }));
    await sleep(400);
    const map = p.locator('.mapview .maplibregl-canvas'),
      dot = await spot(p, [10, 10]);
    await map.tap({ position: dot });
    const r = await p.evaluate(async () => {
      await new Promise(r => setTimeout(r, 400));
      const box = q => document.querySelector(q).getBoundingClientRect();
      return { sheet: S.el.dataset.sheet, title: S.sel?.title, card: box('.side.r').height / box('.mapview').height, names: [...document.querySelectorAll('.side.r .panel')].filter(x => x.offsetParent).length, strip: box('.strip').right <= box('.maplibregl-ctrl-top-right').left + 60 }; // prettier-ignore
    });
    check('a tap opens a small card with that one thing', r.sheet === 'item' && r.card < 0.45 && r.names === 1, r);
    await p.getByRole('button', { name: 'Close', exact: true }).tap();
    check('Close lets go of it', await p.evaluate(() => S.el.dataset.sheet === '' && !S.sel));
    check('no errors with the card', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('a test ran to its end', false, e.message.slice(0, 400)));
await br.close();
close();
done();
