/* global S */ // the map, put on the page by start()
// The room on the map, at every size of a window: its buttons, panels and lists never cover each other, a finger finds its buttons, the
// whole globe fills what is free, and a button of a layer has the colours of its dots.
import { SLOW, browser, checks, context, open, phone, serve, together } from './lib.mjs';

const { check, done } = checks('map room');
const { base, close } = await serve(),
  br = await browser({ maps: true });
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }),
  quakes = [
    [10, 10],
    [-20, 40],
  ].map((c, i) => ({
    id: 'q' + i,
    properties: { mag: 5, place: 'Exampletown', time: Date.now() - 36e5, url: 'https://earthquake.usgs.gov/x', tsunami: 0 },
    geometry: { type: 'Point', coordinates: [...c, 10] },
  })),
  day = h => new Date(Date.now() + h * 36e5).toISOString().slice(0, 19),
  disasters = ['Red', 'Orange', 'Green', 'Green'].map((alertlevel, i) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [-30 + i * 12, 20] },
    properties: { eventtype: 'FL', eventid: i + 1, episodeid: 1, name: 'Flood ' + i, alertlevel, iscurrent: 'true', country: 'Exampleland', fromdate: day(-30), todate: day(1), datemodified: day(-1), url: { report: 'https://www.gdacs.org/report' }, severitydata: {} }, // prettier-ignore
  })),
  until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
    p.waitForFunction(f, arg, { timeout: ms, polling: 150 }).then(
      () => true,
      () => false,
    );
const start = async (hash, { stored = {}, ...opts } = {}) => {
  const ctx = await context(br, {
    answers: { 'earthquake.usgs.gov': () => J({ features: quakes }), 'gdacs.org': () => J({ features: disasters }) },
    ...opts,
  });
  await ctx.addInitScript(
    o => {
      for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
    },
    { 'on.world': ['quakes', 'volc', 'gdacs'], ...stored },
  );
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
  });
  await until(s.p, () => S.map.isStyleLoaded() || S.map.loaded());
  return { ctx, ...s };
};
const still = p => until(p, () => S.map.getContainer().clientWidth && !S.map.isMoving() && !document.querySelector('#loading'));
/* What lies over what: the groups of buttons, the panels, the line of layers, the key, the scale, the credits and the tabs. */
const cover = p =>
  p.evaluate(() => {
    const box = e => e.getBoundingClientRect(),
      seen = e => e.checkVisibility?.({ visibilityProperty: true }) !== false && box(e).width > 0 && box(e).height > 0,
      l = [
        ...document.querySelectorAll(
          '.mapview .maplibregl-ctrl-group, .mapview .pills, .mapview .legendbox, .mapview .side > .panel, .mapview .board, .mapview .mobtabs, .mapview .maplibregl-ctrl-scale, .mapview .maplibregl-ctrl-attrib, .mapview .measurebox, .mapview .mapnote, #top',
        ),
      ].filter(seen),
      name = e => e.querySelector('[title]')?.title || e.className || e.id,
      // the line of layers melts away over its last 12 pixels
      at = e => ({ l: box(e).left, r: box(e).right - (e.className === 'pills' ? 12 : 0), t: box(e).top, b: box(e).bottom }),
      over = [];
    l.forEach((a, i) =>
      l.slice(i + 1).forEach(b => {
        const [x, y] = [at(a), at(b)];
        if (Math.min(x.r, y.r) - Math.max(x.l, y.l) > 1 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 1)
          over.push(`${name(a)} and ${name(b)}`);
      }),
    );
    for (const b of document.querySelectorAll('.mapview .maplibregl-ctrl-group button')) {
      if (!seen(b)) continue;
      const { left, top, width, height } = box(b);
      if (!b.contains(document.elementFromPoint(left + width / 2, top + height / 2))) over.push(`${b.title} is covered`);
    }
    return over;
  });
/* Whether nothing lies over anything else, or soon. */
const clear = async p => {
  for (const end = Date.now() + 8000 * SLOW; Date.now() < end; await p.waitForTimeout(150))
    if (!(await cover(p)).length) return true;
  return false;
};
/* How wide the whole globe is drawn, and how much of the smaller side of the free part that is. */
const globe = p =>
  p.evaluate(() => {
    const m = S.map,
      { clientWidth: w, clientHeight: t } = m.getContainer(),
      c = S.covered(),
      R = (512 * 2 ** m.getZoom()) / (2 * Math.PI) / Math.cos((m.getCenter().lat * Math.PI) / 180),
      eye = t / 2 / Math.tan((m.getVerticalFieldOfView() * Math.PI) / 360),
      wide = (2 * R * eye) / Math.sqrt(eye * eye + 2 * eye * R),
      low = document.querySelector('.mobtabs').offsetHeight ? 0 : c.bottom;
    return { wide: Math.round(wide), part: +(wide / Math.min(w - c.left - c.right, t - c.top - low)).toFixed(3) };
  });
const large = g => Math.abs(g.part - 0.85) < 0.025;
/* Waits until the globe is as large as it should be and gives its size. */
const settled = async p => {
  let g;
  for (const end = Date.now() + 30000 * SLOW; Date.now() < end; await p.waitForTimeout(200))
    if (large((g = await globe(p))) && !(await p.evaluate(() => S.map.isMoving()))) break;
  return g;
};

const SIZES = [
  ['a phone', { ...phone, viewport: { width: 390, height: 844 } }],
  ['a phone in Safari', { ...phone, viewport: { width: 390, height: 664 } }],
  ['a small phone', { ...phone, viewport: { width: 320, height: 568 } }],
  ['a phone held sideways', { ...phone, viewport: { width: 844, height: 390 } }],
  ['a small phone held sideways', { ...phone, viewport: { width: 667, height: 375 } }],
  ['a tablet', { ...phone, viewport: { width: 810, height: 1080 } }],
  ['a laptop at 200 %', { viewport: { width: 683, height: 384 } }],
  ['a low window', { viewport: { width: 844, height: 390 } }],
  ['a screen at 200 %', { viewport: { width: 960, height: 470 } }],
  ['a small screen', { viewport: { width: 1024, height: 600 } }],
  ['a laptop', { viewport: { width: 1280, height: 800 } }],
  ['a large screen', { viewport: { width: 1920, height: 1000 } }],
];
const jobs = [
  ...SIZES.map(([what, opts]) => async () => {
    const { ctx, p, errs } = await start('#/map/world', opts);
    await still(p);
    await until(p, () => S.data.gdacs);
    check(`${what}: nothing on the map covers anything else`, await clear(p), await cover(p)); // prettier-ignore
    await p.evaluate(() => document.querySelector('.maplibregl-ctrl-attrib-button').click());
    check(`${what}: neither do the credits`, await clear(p), await cover(p));
    await p.evaluate(() => document.querySelector('.maplibregl-ctrl-attrib-button').click());
    const first = await settled(p);
    check(`${what}: the whole globe fills about 85 % of what is free`, large(first), first);
    // somewhere close by, and back
    await p.evaluate(() => S.map.jumpTo({ center: [139, 52], zoom: 15 }));
    await p.getByRole('button', { name: 'The whole globe' }).click();
    const back = await settled(p),
      mid = await p.evaluate(() => S.map.getCenter().wrap());
    check(`${what}: one press brings the whole globe back, over the place where one was`, large(back) && Math.abs(mid.lng - 139) < 1, [back, mid]); // prettier-ignore
    if (await p.getByRole('button', { name: 'Reset map' }).isVisible()) {
      await p.evaluate(() => S.map.jumpTo({ center: [139, 52], zoom: 9 }));
      await p.getByRole('button', { name: 'Reset map' }).click();
      const first = await settled(p),
        lng = await p.evaluate(() => S.map.getCenter().wrap().lng);
      check(`${what}: Reset map goes back to the start`, large(first) && Math.abs(lng + 32) < 1, [first, lng]);
    }
    // the ruler, and the key of the country colours
    await p.evaluate(() => document.querySelector('.ctl-measure').click());
    await p.waitForSelector('.measurebox', { state: 'visible' });
    await p.evaluate(() => (document.querySelector('.mapnote').hidden = false)); // and a message at the same time
    check(`${what}: the ruler covers nothing`, await clear(p), await cover(p));
    const closed = await p.evaluate(() => !document.querySelector('.maplibregl-compact-show'));
    await p.evaluate(() => document.querySelector('.maplibregl-ctrl-attrib-button').click());
    await until(p, was => !document.querySelector('.maplibregl-compact-show') !== was, closed);
    check(`${what}: nor with the credits ${closed ? 'opened' : 'closed'}`, await clear(p), await cover(p));
    check(`${what}: no errors`, !errs.length, errs);
    await ctx.close();
  }),

  /* with something open at the bottom of a phone, the buttons stand above it or wait */
  async () => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 375, height: 553 },
      { width: 844, height: 390 },
    ]) {
      const { ctx, p } = await start('#/map/world', { ...phone, viewport });
      await still(p);
      const size = `${viewport.width}x${viewport.height}`;
      for (const k of ['layers', 'details']) {
        await p.locator(`.mobtabs [data-k=${k}]`).tap();
        check(`${size}: no button lies under the sheet ${k}`, await until(p, () => [...document.querySelectorAll('.mapview .maplibregl-ctrl-group button')].filter(b => b.offsetWidth).every(b => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && b.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 3)); }), null, 6000 * SLOW), await cover(p)); // prettier-ignore
      }
      await p.locator('.mobtabs [data-k=""]').tap();
      check(`${size}: and then all are there again`, await until(p, () => [...document.querySelectorAll('.mapview .maplibregl-ctrl-group button')].filter(b => b.offsetWidth).length >= 7), await p.locator('.mapview .maplibregl-ctrl-top-right').innerHTML()); // prettier-ignore
      await ctx.close();
    }
  },

  /* the key of the country colours stands below the line of layers */
  async () => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      const { ctx, p } = await start('#/map/economy', { ...phone, viewport });
      await still(p);
      const there = await until(p, () => document.querySelector('.legendbox')?.offsetWidth);
      check(`${viewport.width}x${viewport.height}: the key of the country colours covers nothing`, there && (await clear(p)), await cover(p)); // prettier-ignore
      await ctx.close();
    }
  },

  /* a finger: what is pressed most reacts in a height of 44 points, and none of it lies over another */
  ...[
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ].map(viewport => async () => {
    const { ctx, p } = await start('#/map/world', { ...phone, viewport });
    await still(p);
    await until(p, () => document.querySelectorAll('.strip .pill').length > 3);
    const low = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.nav a, #top .btn, .strip .pill, .mobtabs button, .mapview .maplibregl-ctrl-group button, .logo',
        ),
      ].flatMap(e => {
        const r = e.getBoundingClientRect(),
          x = r.left + r.width / 2,
          on = y => e.contains(document.elementFromPoint(x, y));
        if (!r.width || x < 20 || x > innerWidth - 20 || e.className === 'logo') return [];
        let [a, b] = [r.top + r.height / 2, r.top + r.height / 2];
        if (!on(a)) return e.closest('.strip, .nav') ? [] : [`${e.textContent || e.title} is covered`]; // pushed out of sight
        while (on(a - 0.5)) a -= 0.5;
        while (on(b + 0.5)) b += 0.5;
        return b - a >= 43 ? [] : [`${e.textContent || e.title} ${b - a}`];
      }),
    );
    check(`${viewport.width}x${viewport.height}: a finger has 44 points for every button`, !low.length, low);
    check(
      `${viewport.width}x${viewport.height}: and the map keeps its room`,
      (await p.evaluate(() => document.querySelector('.mapview').clientHeight)) >=
        viewport.height - (viewport.width < 500 ? 137 : 48),
      await p.evaluate(() => document.querySelector('.mapview').clientHeight),
    );
    await ctx.close();
  }),

  /* a window that changes, a view that is remembered, and one that an address asks for */
  async () => {
    const { ctx, p } = await start('#/map/world', { ...phone, viewport: { width: 390, height: 844 } });
    await still(p);
    await p.setViewportSize({ width: 844, height: 390 });
    await until(p, () => S.map.getContainer().clientWidth === 844);
    const turned = await settled(p);
    check('a phone that is turned shows the whole globe as large as fits again', large(turned), turned);
    await ctx.close();
    const near = await start('#/map/world/@48.86,2.35,12z', { viewport: { width: 1280, height: 800 } });
    await still(near.p);
    const z = await near.p.evaluate(() => [S.map.getZoom(), S.map.getCenter().lat]);
    check('an address with a view in it comes first', Math.abs(z[0] - 12) < 0.1 && Math.abs(z[1] - 48.86) < 0.05, z);
    await near.ctx.close();
    const kept = await start('#/map/world', { stored: { camera: { center: [20, 10], zoom: 3.3, pitch: 0, bearing: 0 } } });
    await still(kept.p);
    const k = await kept.p.evaluate(() => [S.map.getZoom(), S.map.getCenter().lng]);
    check('and so does a view that is remembered', Math.abs(k[0] - 3.3) < 0.02 && Math.abs(k[1] - 20) < 0.1, k);
    await kept.ctx.close();
  },

  /* the buttons of the layers have the colours and the shapes of the map */
  async () => {
    const { ctx, p } = await start('#/map/world', { viewport: { width: 1280, height: 800 } });
    await until(p, () => S.data.gdacs && S.map.getLayer('L-gdacs-p'));
    await still(p);
    const r = await p.evaluate(async () => {
      const at = f => import(new URL(f, document.baseURI).href),
        { LAYERS } = await at('js/map/layers.js'),
        M = await at('js/map/marks.js'),
        pill = [...document.querySelectorAll('.strip .pill')].find(b => /Disaster alerts/.test(b.textContent)),
        sign = decodeURIComponent(pill.style.getPropertyValue('--lm')),
        l = LAYERS.gdacs,
        key = [...document.querySelectorAll('.key[aria-label="Colours of Disaster alerts"] i')].map(i => i.className);
      return {
        drawn: [...new Set(S.data.gdacs.colors)],
        sign: [...sign.matchAll(/fill="(#\w+)"/g)].map(m => m[1]),
        wide: pill.querySelector('i').getBoundingClientRect().width,
        shapes: new Set(M.colorsOf(l, S.data.gdacs).map(c => M.shapeOf(l, c))).size,
        type: S.map.getLayer('L-gdacs-p').type,
        key,
        // what has one colour shows that one, and what has many shows no other
        others: Object.values(LAYERS)
          .filter(l => l.key && l.type !== 'raster')
          .map(l => [l.id, M.colorsOf(l, { type: 'points', colors: [l.key[0][0], l.key.at(-1)[0], l.key[0][0]] })])
          .filter(([id, c]) => c.join() !== [LAYERS[id].key[0][0], LAYERS[id].key.at(-1)[0]].join())
          .map(x => x[0]),
        one: M.swatch({ color: '#123456' }, { type: 'points', colors: ['#abcdef', '#abcdef'] }),
      };
    });
    check(
      'the button of the disaster alerts has the colours of its dots, the worst first',
      r.sign.join() === '#ff4d5e,#ffa63d,#58c98a' && r.drawn.length === 3 && r.wide > 30,
      r,
    );
    check('each level has a shape of its own, on the map and in the key', r.type === 'symbol' && r.shapes === 3 && r.key.slice(0, 3).every(x => x === 'shape'), r); // prettier-ignore
    check('every layer shows the colours that are on the map now', !r.others.length && r.one === '#abcdef', r);
    // a press on one of these shapes finds it
    await p.evaluate(() => S.map.jumpTo({ center: [-30, 20], zoom: 4 }));
    await until(p, () => S.map.loaded() && !S.map.isMoving());
    const spot = await p.evaluate(() => {
      const a = S.map.project([-30, 20]),
        b = S.map.getContainer().getBoundingClientRect();
      return [a.x + b.left, a.y + b.top];
    });
    for (let i = 0; i < 20 && !(await p.evaluate(() => S.sel)); i++) {
      await p.mouse.click(...spot);
      await p.waitForTimeout(250);
    }
    const sel = await p.evaluate(() => [S.sel?.title, S.sel?.sub]);
    check('a press on a shape opens its card, which names the level', /^Red alert/.test(sel[1]), sel);
    await ctx.close();
  },

  /* the scale bar is as long as it says, in the middle of what is free, also beside a board and in the other unit */
  async () => {
    const { ctx, p } = await start('#/map/crime', { ...phone, viewport: { width: 844, height: 390 } }),
      // how long the bar is, and how long it has to be for what it says
      scale = () =>
        p.evaluate(() => {
          const m = S.map,
            e = m.getContainer().querySelector('.maplibregl-ctrl-scale'),
            [, n, unit] = /^([\d.]+) (km|mi|ft|m)$/.exec(e.textContent) || [],
            c = m.project(m.getCenter()),
            metres = m.unproject([c.x - 10, c.y]).distanceTo(m.unproject([c.x + 10, c.y])) / 20;
          return [
            parseFloat(e.style.width),
            (n * { km: 1000, mi: 1609.344, ft: 0.3048, m: 1 }[unit]) / metres,
            e.textContent,
            Math.round(c.x),
          ];
        }),
      right = ([is, should]) => is > 20 && is <= 111 && Math.abs(is / should - 1) < 0.03;
    await p.locator('.mobtabs [data-k=board]').tap();
    await until(p, () => S.map.getPadding().right + S.map.getPadding().left > 60);
    await still(p);
    const whole = await scale();
    check('scale bar: right beside an open board', right(whole), whole);
    for (const zoom of [3, 9.3, 15.8]) {
      await p.evaluate(zoom => S.map.jumpTo({ center: [8, 47], zoom }), zoom);
      const s = await scale();
      check(`scale bar: right at step ${zoom}`, right(s), s);
    }
    await p.evaluate(async () => (await import(new URL('js/core/units.js', document.baseURI).href)).setUnits?.('imperial'));
    await until(p, () => /mi|ft/.test(document.querySelector('.maplibregl-ctrl-scale').textContent), null, 4000);
    const feet = await scale();
    check('scale bar: and in feet and miles', right(feet) && /mi|ft/.test(feet[2]), feet);
    await ctx.close();
  },

  /* every list of place suggestions stays on the screen of a phone */
  ...[
    ['the search at the top', '#/map/world', '.goto.top input'],
    ['Crime', '#/map/crime', '.crimefind .goto input', '.mobtabs [data-k=board]'],
    ['Cameras', '#/cameras', '.camfind .goto input'],
    ['What is there', '#/investigate/around', '.goto.full input'],
  ].map(([what, hash, sel, tab]) => async () => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ]) {
      const ctx = await context(br, { ...phone, viewport }),
        { p } = await open(ctx, base, hash);
      if (tab) await p.locator(tab).tap();
      const box = p.locator(sel).first();
      await box.fill('San Franc');
      // the first of them can be pressed, as soon as nothing lies over the page that is still being built
      const few = viewport.height > 600 ? 3 : 2,
        seen = await until(
          p,
          few =>
            [...document.querySelectorAll('.sugg:not([hidden]) button')].filter(b => {
              const { left, top, width, height } = b.getBoundingClientRect();
              return b.contains(document.elementFromPoint(left + width / 2, top + height / 2));
            }).length >= few,
          few,
        );
      const r = await p.evaluate(sel => {
        const e = [...document.querySelectorAll('.sugg')].find(e => !e.hidden),
          { left, right, top } = e.getBoundingClientRect(),
          rows = [...e.querySelectorAll('button')],
          box = document.querySelector(sel),
          b = box.getBoundingClientRect();
        return {
          left,
          right: innerWidth - right,
          under: top - b.bottom,
          typed: document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === box,
          page: document.documentElement.scrollWidth - innerWidth,
          cut: rows.filter(b => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > right).length,
          rows: rows.length,
          low: Math.min(...rows.map(b => b.getBoundingClientRect().height)),
        };
      }, sel);
      check(`${what}, ${viewport.width} wide: the list of places stays on the screen`, r.rows && r.left >= 6 && r.right >= 6 && r.page <= 0 && !r.cut && r.low >= 40 && seen, { ...r, seen }); // prettier-ignore
      check(`${what}, ${viewport.width} wide: and the words above it, where one can press them`, r.under >= 0 && r.typed, r);
      await ctx.close();
    }
  }),

  /* the line with the search at the top stays one line on the narrowest phones and with words in the box */
  async () => {
    const ctx = await context(br, { ...phone, viewport: { width: 390, height: 844 } }),
      { p } = await open(ctx, base, '#/map/world');
    await p.locator('.goto.top input').fill('San Franc');
    await until(p, () => document.querySelector('.goto.top .sugg:not([hidden]) button'));
    for (const [width, height] of [
      [280, 653],
      [320, 568],
      [344, 882],
      [360, 640],
      [430, 932],
      [480, 320],
      [844, 390],
    ]) {
      await p.setViewportSize({ width, height });
      await until(p, w => innerWidth === w, width);
      const r = await p.evaluate(() => {
        const at = s => document.querySelector(s).getBoundingClientRect(),
          l = ['.logo', '.goto.top input', '.helpb', '.topright > .btn:last-child'].map(at);
        return {
          tops: l.map(b => b.top),
          beside: l.every((b, i) => !i || b.left >= l[i - 1].right),
          right: innerWidth - l.at(-1).right,
          box: l[1].width,
          under: at('.goto.top .sugg').top - l[1].bottom,
          focus: document.activeElement === document.querySelector('.goto.top input'),
        };
      });
      check(`the search at the top, ${width} wide: on one line with the buttons, its list below it`, r.focus && Math.max(...r.tops) - Math.min(...r.tops) < 2 && r.beside && r.right >= 0 && r.box >= 100 && r.under >= 0, r); // prettier-ignore
    }
    await ctx.close();
  },
];
await together(jobs, e => check('a test ran to its end', false, e.message.slice(0, 400)), 4);
await br.close();
close();
done();
