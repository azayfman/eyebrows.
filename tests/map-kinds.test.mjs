/* global S */ // the map, put on the page by start()
// Colours and kinds on the map: one kind of a layer's things, a thing that two layers have, countries by a measure, and the last two
// hours of a picture.
import { SLOW, checks, serve, browser, context, open, phone, together } from './lib.mjs';

const { check, done } = checks('map kinds');
const now = Date.now();
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const copy = (id, data) => JSON.stringify({ id, updated: new Date(now).toISOString(), data });
const files = {
  'data/plants.json': copy('plants', {
    fuel: ['Wind', 'Coal', 'Nuclear'],
    rows: Array.from({ length: 30 }, (_, i) => ['Plant ' + i, 10 + (i % 6) * 5, (i % 5) * 8, i === 0 ? 22500 : 100 + i, i % 3 ? i % 3 : 0, 'DEU', 'Owner', 0]), // prettier-ignore
  }),
  // nothing is planned, two hundred were taken away
  'data/alpr.json': copy('alpr', {
    brand: ['Flock'],
    op: ['City'],
    rows: [[10, 10, 90, 0, 0]],
    planned: [],
    gone: Array.from({ length: 200 }, (_, i) => [35 + (i % 10) / 50, -100 + Math.floor(i / 10) / 50, -1, 0, 0, null, {}]),
  }),
  'data/devices.json': copy('devices', { total: 0, flock: { t: [], r: [] }, marked: { t: [], r: [] } }),
  'data/cables.json': copy('cables', {
    cables: [
      { id: 'one', n: 'Cable One', c: '#ff0000', g: [[[0, 10], [20, 12], [40, 10]]], km: 6605, y: 2018, o: 'Meta, Telxius', m: 'Maker', at: [0, 1] }, // prettier-ignore
      {
        id: 'two',
        n: 'Cable Two',
        c: '#00ff00',
        g: [
          [
            [0, 10],
            [0, 40],
          ],
        ],
        km: 0,
        y: 2999,
        p: 1,
        o: '',
        m: '',
        at: [0],
      },
      {
        id: 'old',
        n: 'Not read yet',
        c: '#0000ff',
        g: [
          [
            [60, 10],
            [60, 40],
          ],
        ],
      },
    ],
    landings: [['West, Land', 10, 0, 'west-land'], ['East, Land', 10, 40, 'east-land']], // prettier-ignore
  }),
};
const { base, close } = await serve(rel => files[rel]);
const br = await browser({ maps: true });
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false,
  );
const disaster = (eventtype, eventid, alertlevel, at) => ({
  geometry: { type: 'Point', coordinates: at },
  properties: {
    eventtype,
    eventid,
    alertlevel,
    name: `${eventtype} ${eventid}`,
    fromdate: new Date(now - 36e5).toISOString().slice(0, 19),
    todate: new Date(now - 36e5).toISOString().slice(0, 19),
    datemodified: new Date(now - 36e5).toISOString().slice(0, 19),
    country: 'X',
  },
});
const seen = new Set(); // the radar pictures that were asked for
const answers = {
  'earthquake.usgs.gov': () =>
    J({
      features: [
        {
          id: 'q',
          properties: { mag: 5, place: 'somewhere', time: now - 36e5, url: 'https://earthquake.usgs.gov/x', tsunami: 0 },
          geometry: { type: 'Point', coordinates: [20, 20, 10] },
        },
      ],
    }),
  'eventlist=EQ;TC': () => J({ features: [disaster('EQ', 2, 'Orange', [40, 10])] }),
  EVENTS4APP: () => J({ features: [disaster('EQ', 1, 'Green', [20, 20]), disaster('FL', 3, 'Green', [0, 20])] }),
  'api.worldbank.org': () =>
    J([
      { page: 1 },
      ['FR', 'DE', 'ES', 'IT', 'PL', 'SE', 'NO', 'SY'].map((id, i) => ({
        country: { id },
        countryiso3code: 'X',
        date: id === 'PL' ? '2015' : id === 'SY' ? '2010' : '2023',
        value: i + 1,
      })),
    ]),
  spending_by_geography: () =>
    J({
      results: ['Kansas', 'Texas', 'Ohio', 'Iowa', 'Utah', 'Maine', 'Idaho'].map((display_name, i) => ({
        display_name,
        per_capita: 700.4 + i * 100,
      })),
    }),
  'weather-maps.json': () =>
    J({
      host: 'https://tilecache.rainviewer.com',
      radar: { past: Array.from({ length: 13 }, (_, i) => ({ time: Math.floor(now / 1e3) - (12 - i) * 600, path: '/v2/' + i })) },
    }),
  'tilecache.rainviewer.com': url => (seen.add(/v2\/(\d+)/.exec(url)[1]), { status: 200, contentType: 'image/png', body: PNG }),
};
const start = async (hash, stored, opts = {}) => {
  const ctx = await context(br, { answers, viewport: { width: 1280, height: 860 }, ...opts });
  await ctx.addInitScript(o => {
    for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
  }, stored);
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
  });
  return { ctx, ...s };
};
const none = { 'measure.world': '', 'measure.economy': '', 'measure.surveillance': '' };
/* The names in the list of kinds, and a press on one of them. */
const kinds = p =>
  p.evaluate(() => [...document.querySelectorAll('.side.r .kind')].map(b => b.querySelector('.grow').textContent));

const jobs = [
  /* power plants by what they run on */
  async () => {
    const { ctx, p, errs } = await start('#/map/economy', {
      ...none,
      'on.economy': ['plants'],
      camera: { center: [16, 22], zoom: 2.2, pitch: 0, bearing: 0 },
    });
    await until(p, () => document.querySelectorAll('.side.r .kind').length === 3);
    const all = await p.evaluate(() => {
      const d = S.data.plants;
      return { n: d.n, colors: [...new Set(d.colors)].length, big: d.size[0], small: d.size[1], key: document.querySelectorAll('.side.l .key li').length }; // prettier-ignore
    });
    check('each fuel has its colour, and the colours have a key', all.colors === 3 && all.key > 5, all);
    check('a large plant has a larger circle than a small one', all.big === 1 && all.small < 0.1, all);
    check('the list of the area names the kinds', (await kinds(p)).sort().join() === 'Coal power,Nuclear power,Wind power', await kinds(p)); // prettier-ignore
    await p.locator('.side.r .kind', { hasText: 'Nuclear power' }).click();
    const one = await until(p, () => S.data.plants.n === 10 && S.map.getSource('L-plants')._data !== undefined);
    const said = await p.evaluate(() => ({
      n: S.data.plants.n,
      get: S.data.plants.get(0).kind,
      pill: document.querySelector('.pill:not(.all)').textContent,
      left: [...document.querySelectorAll('.side.l .sub')].some(x =>
        /Only this kind is shown: Nuclear power/.test(x.textContent),
      ),
      right: document.querySelector('.onlykind')?.textContent,
    }));
    check('a press on a kind leaves only that one on the map', one && said.get === 'Nuclear power' && /10/.test(said.pill), said);
    check(
      'the layer and the area both say that it is only a part',
      said.left && /only this kind is shown/.test(said.right),
      said,
    );
    await p.getByRole('button', { name: 'Show all kinds' }).click();
    check(
      'and one press brings the others back',
      await until(p, () => S.data.plants.n === 30 && !document.querySelector('.onlykind')),
    );
    check('no errors with the kinds', !errs.length, errs);
    await ctx.close();
  },
  /* one earthquake in two layers, and a button with several colours */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { ...none, 'on.world': ['quakes', 'gdacs'] });
    const ids = () =>
      p.evaluate(() =>
        Array.from({ length: S.data.gdacs.n }, (_, i) => S.data.gdacs.get(i).id)
          .sort()
          .join(),
      );
    const both = await until(p, () => S.data.quakes && S.data.gdacs?.n === 2);
    check('a small earthquake is not shown twice', both && (await ids()) === 'EQ2,FL3', await ids());
    check(
      'and the layer says where it is',
      await until(p, () =>
        /1 small earthquake is only in the layer Earthquakes/.test(document.querySelector('.side.l').textContent),
      ),
    );
    const signs = await p.evaluate(() => {
      const i = [...document.querySelectorAll('.pill')].find(b => /Disaster alerts/.test(b.textContent)).querySelector('i');
      return [decodeURIComponent(getComputedStyle(i).backgroundImage).match(/fill="#\w+"/g), [...new Set(S.data.gdacs.colors)]];
    });
    check(
      'the button of the alerts has a shape in each of their colours',
      signs[0]?.length === signs[1].length && signs[1].every(c => signs[0].includes(`fill="${c}"`)),
      signs,
    );
    await p.locator('.pill', { hasText: 'Earthquakes' }).click();
    check('without the earthquakes it is an alert again', await until(p, () => S.data.gdacs.n === 3), await ids());
    // its button counts what is drawn
    const count = n => until(p, n => [...document.querySelectorAll('.pill')].some(b => b.textContent === 'Disaster alerts' + n), n); // prettier-ignore
    check('and its button counts it', await count(3), await p.locator('.pills').textContent());
    await p.locator('.pill', { hasText: 'Earthquakes' }).click();
    check('and gives way when they are back', await until(p, () => S.data.gdacs.n === 2), await ids());
    check('which its button counts too', await count(2), await p.locator('.pills').textContent());
    check('no errors with two layers of one thing', !errs.length, errs);
    await ctx.close();
  },
  /* countries */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { ...none, 'on.world': [], 'measure.world': 'VC.IHR.PSRC.P5' });
    await until(p, () => S.choro && document.querySelector('.striped'));
    const r = await p.evaluate(() => {
      const hue = c => {
          const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
          return r > g && g > b;
        },
        f = S.map.getStyle().sources.choro.data.features.filter(x => x.properties.c !== '#00000000');
      return {
        warm: f.every(x => hue(x.properties.c)),
        n: f.length,
        old: f.filter(x => x.properties.old).length,
        key: document.querySelector('.legendbox').textContent,
        stripes: !!S.map.getLayer('choro-old') && S.map.hasImage('stripes'),
        photo: S.map.getPaintProperty('sat', 'raster-brightness-max')[4],
      };
    });
    check('what is bad has warm colours', r.warm && r.n === 7, r);
    check('an old figure is striped, and the key says so', r.old === 1 && r.stripes && /Striped: 1 older figure, of 2015/.test(r.key), r); // prettier-ignore
    check('one that is too old is left out, and that is said', /or only one from 2010/.test(r.key), r.key);
    check('the photo is dark behind the colours', r.photo < 0.5, r.photo);
    for (const [name, at, want] of [
      ['Poland', [19.3, 52], /^5\.0 \(2015\)$/],
      ['Syria', [38.5, 35], /^No newer figure than 2010, when it was 8\.0$/],
    ]) {
      await p.evaluate(at => (S.select(null), S.map.jumpTo({ center: at, zoom: 4, pitch: 0 })), at);
      await p.evaluate(at => S.map.fire('click', { point: S.map.project(at), lngLat: { lng: at[0], lat: at[1], wrap: () => ({ lng: at[0], lat: at[1] }) }, originalEvent: {} }), at); // prettier-ignore
      const ok = await until(p, () => S.sel?.facts?.some(f => /Murders/.test(f[0]))),
        fact = ok && (await p.evaluate(() => S.sel.facts.find(f => /Murders/.test(f[0]))[1]));
      check(`${name} says of which year its figure is`, want.test(fact), fact);
    }
    await p.evaluate(() => {
      const s = document.querySelector('.side.l select');
      s.value = '';
      s.dispatchEvent(new Event('change'));
    });
    check(
      'without a measure the photo is bright again',
      await until(p, () => !S.map.getLayer('choro') && S.map.getPaintProperty('sat', 'raster-brightness-max')[4] > 0.8),
    );
    check('no errors with a measure', !errs.length, errs);
    await ctx.close();
  },
  /* a measure of the states of the US, chosen while Africa is on the screen */
  async () => {
    const at = { center: [20, 5], zoom: 2.4, pitch: 0, bearing: 0 };
    const { ctx, p, errs } = await start('#/map/government', { ...none, 'on.government': [], camera: at }, phone); // prettier-ignore
    const way = p.locator('.legendbox .way'),
      there = () => until(p, () => { const c = S.map.getCenter(); return !S.map.isMoving() && c.lng < -80 && c.lng > -110 && c.lat > 25; }); // prettier-ignore
    await until(p, () => S.choro?.M.states && !document.querySelector('.legendbox .way')?.hidden);
    check('the key of a measure of the US leads there when it is out of sight', await way.isVisible());
    const key = await p.evaluate(() => {
      const b = document.querySelector('.legendbox').getBoundingClientRect();
      return { in: [...document.querySelectorAll('.legendbox .ends span')].every(x => x.getBoundingClientRect().right <= b.right), text: document.querySelector('.legendbox').textContent }; // prettier-ignore
    });
    check('the folded key shows both ends whole on a phone', key.in, key);
    check('and says once what the amounts are for', /\$700 to \$1,300 a person/.test(key.text), key.text);
    await way.click();
    check('a press on it shows the United States', await there(), await p.evaluate(() => S.map.getCenter()));
    check('and the button is gone', await until(p, () => document.querySelector('.legendbox .way').hidden));
    const choose = id =>
      p.evaluate(id => {
        const s = document.querySelector('.side.l select');
        s.value = id;
        s.dispatchEvent(new Event('change'));
      }, id);
    await choose('SP.POP.TOTL');
    await until(p, () => S.choro?.M.id === 'SP.POP.TOTL');
    check('a measure of the countries has no such button', !(await p.locator('.legendbox .way').count()));
    await p.evaluate(c => S.map.jumpTo(c), at);
    await choose('grants');
    check('choosing it from the list goes there at once', await there(), await p.evaluate(() => S.map.getCenter()));
    check('no errors with the states of the US', !errs.length, errs);
    await ctx.close();
  },
  /* the last two hours of the rain, on a phone */
  async () => {
    const { ctx, p, errs } = await start('#/map/environment', { ...none, 'on.environment': ['rain'], camera: { center: [10, 48], zoom: 4, pitch: 0, bearing: 0 } }, { ...phone, viewport: { width: 390, height: 780 } }); // prettier-ignore
    const play = p.locator('.pill.play');
    await until(p, () => document.querySelector('.pill.play') && S.map.getLayer('L-rain'));
    check('the rain can be played', /Play the last 2 hours/.test(await play.textContent()), await play.textContent());
    await play.click();
    const times = new Set(),
      t0 = Date.now();
    while (times.size < 4 && Date.now() - t0 < 30000 * Math.min(SLOW, 3)) {
      const t = (await play.textContent()).replace(/[^\d:]/g, '');
      if (/^\d\d:\d\d$/.test(t)) times.add(t);
      await p.waitForTimeout(150);
    }
    check('it runs through the pictures and says the time of each', times.size >= 4, [...times]);
    check('one picture for every 20 minutes is asked for', [...seen].map(Number).sort((a, b) => a - b).join() === '0,2,4,6,8,10,12', [...seen]); // prettier-ignore
    await play.click();
    check(
      'a second press stops it, and the newest picture stands there',
      await until(p, () => !S.map.getStyle().layers.some(l => l.id.startsWith('P-')) && S.map.getPaintProperty('L-rain', 'raster-opacity') > 0.5), // prettier-ignore
    );
    await play.click();
    await until(p, () => S.map.getStyle().layers.some(l => l.id.startsWith('P-')));
    await p.locator('.pill', { hasText: 'Rain radar' }).click();
    check(
      'without the layer nothing of it is left',
      await until(
        p,
        () => !S.map.getStyle().layers.some(l => /^(P-|L-rain)/.test(l.id)) && !document.querySelector('.pill.play'),
      ),
    );
    check('no errors while it runs', !errs.length, errs);
    await ctx.close();
  },
  /* a cable and the places where it comes ashore */
  async () => {
    const { ctx, p, errs } = await start('#/map/internet', { ...none, 'measure.internet': '', 'on.internet': ['cables', 'landings'], camera: { center: [20, 15], zoom: 2, pitch: 0, bearing: 0 } }); // prettier-ignore
    await until(p, () => S.data.cables && S.data.landings?.n === 2 && S.map.getLayer('L-landings-p'));
    // the map first makes room for its board, which moves every point; before that has begun it stands still as well
    await until(
      p,
      () =>
        S.map.getPadding().bottom > 100 &&
        !S.map.isMoving() &&
        S.map.queryRenderedFeatures(S.map.project([0, 10]), { layers: ['L-landings-p'] }).length,
    );
    const place = () =>
      p.evaluate(() => {
        const q = S.map.project([S.data.landings.lon[0], S.data.landings.lat[0]]),
          b = S.map.getContainer().getBoundingClientRect();
        return [q.x + b.left, q.y + b.top];
      });
    const at = await place();
    await p.mouse.click(...at);
    const ok = await until(p, () => S.sel?.title === 'West, Land'),
      said = await p.evaluate(() => [...document.querySelectorAll('.side.r .atspot li')].map(x => x.textContent));
    const now = ok || [at, await place(), await p.evaluate(([x, y]) => [S.sel?.title, S.map.isMoving(), document.elementFromPoint(x, y)?.outerHTML.slice(0, 120)], at)]; // prettier-ignore
    check('a landing point lists its cables', ok && said.join('|') === 'Cable OneIn use since 2018, 6,605 km|Cable TwoPlanned for 2999', [said, now]); // prettier-ignore
    check('and they light up', await until(p, () => S.map.getLayer('lit')));
    await p.locator('.side.r .atspot button', { hasText: 'Cable One' }).click();
    await until(p, () => S.sel?.title === 'Cable One');
    const one = await p.evaluate(() => ({
      facts: S.sel.facts.filter(f => f[1]).map(f => f.join(': ')),
      places: [...document.querySelectorAll('.side.r .atspot li')].map(x => x.textContent),
      lit: S.map.getStyle().sources.lit.data.features[0].geometry.coordinates.length,
    }));
    check(
      'a press on one tells its length, year, owners and builder',
      one.facts.join('|') === 'Length: 6,605 km|In use since: 2018|Owners: Meta, Telxius|Built by: Maker|Comes ashore: 2 places',
      one,
    );
    check(
      'and where it comes ashore, with only this one lit',
      one.places.join() === 'West, Land,East, Land' && one.lit === 1,
      one,
    );
    await p.getByRole('button', { name: 'See all of it' }).click();
    check(
      'one press shows all of it',
      await until(p, () => !S.map.isMoving() && [[0, 10], [40, 10]].every(c => { const q = S.map.project(c), b = S.map.getContainer(); return q.x > 0 && q.y > 0 && q.x < b.clientWidth && q.y < b.clientHeight; })), // prettier-ignore
    );
    const bare = await p.evaluate(() => S.data.cables.get(2));
    check('one that nothing more is known of is still a cable', bare.sub === 'Undersea internet cable' && !bare.members, bare);
    await p.evaluate(() => S.select(null));
    check('let go, nothing is lit', await until(p, () => !S.map.getStyle().sources.lit.data.features.length));
    check('no errors with the cables', !errs.length, errs);
    await ctx.close();
  },
  /* the same on a phone, where the button is reached by scrolling the card: what has been scrolled out of it covers nothing */
  async () => {
    const { ctx, p, errs } = await start('#/map/internet', { ...none, 'measure.internet': '', 'on.internet': ['cables'], camera: { center: [0, 10], zoom: 15, pitch: 0, bearing: 0 } }, phone); // prettier-ignore
    await until(p, () => S.data.cables && S.map.getLayer('L-cables'));
    await p.evaluate(() => S.select(S.data.cables.get(0)));
    const all = p.getByRole('button', { name: 'See all of it' }),
      card = () =>
        p.evaluate(() => {
          const s = document.querySelector('.side.r'),
            b = S.map.getContainer().getBoundingClientRect();
          return { scrolled: s.scrollTop, covers: b.bottom - s.getBoundingClientRect().top, counted: S.covered().bottom };
        });
    await all.waitFor();
    await until(p, () => document.querySelector('.side.r').getAnimations().length === 0);
    await p.evaluate(() => (document.querySelector('.side.r').scrollTop = 1e4));
    const is = await card();
    check('a card that has been scrolled covers as much of the map as it did', is.scrolled > 20 && Math.abs(is.covers - is.counted) < 3, is); // prettier-ignore
    await all.tap();
    const at = () =>
      p.evaluate(() => {
        const [a, b] = [[0, 10], [40, 10]].map(c => S.map.project(c)), // prettier-ignore
          { top, bottom } = S.covered(),
          { clientWidth: w, clientHeight: h } = S.map.getContainer();
        return { a: [a.x, a.y], b: [b.x, b.y], top, w, free: h - bottom, still: !S.map.isMoving() };
      });
    let now;
    const good = ({ a, b, top, w, free, still }) =>
      still && [a, b].every(([x, y]) => x > 0 && x < w && y > top && y < free) && b[0] - a[0] > w * 0.5;
    for (const end = Date.now() + 40000; !good((now = await at())) && Date.now() < end;) await p.waitForTimeout(200);
    check('from a street to all of the cable, which takes up most of the width that is free', good(now), now);
    check('no errors with a cable on a phone', !errs.length, errs);
    await ctx.close();
  },
  /* planned and removed */
  async () => {
    const { ctx, p, errs } = await start('#/map/surveillance', {
      ...none,
      'on.surveillance': ['gone'],
      camera: { center: [-100, 35], zoom: 3, pitch: 0, bearing: 0 },
    });
    await until(p, () => S.map.getLayer('L-gone-c'));
    const r = await p.evaluate(() => ({
      dot: S.map.getPaintProperty('L-gone-c', 'circle-color'),
      plate: S.map.getLayoutProperty('L-gone-n', 'icon-image'),
      pill: [...document.querySelectorAll('.pill')].map(b => b.textContent).join(),
      key: [...document.querySelectorAll('.side.l .key li')].map(x => x.textContent).join(),
    }));
    check('groups of removed readers have the colour of removed ones', r.dot === '#8d99b3' && /8d99b3/.test(r.plate), r);
    check('while nothing is planned the layer is called after what it holds', /Removed plate readers/.test(r.pill), r.pill);
    check('a colour that nothing has is not in the key', r.key === 'Removed or switched off', r.key);
    check('no errors with removed readers', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('a job broke off', false, String(e.stack || e).slice(0, 700)));
await br.close();
close();
done();
