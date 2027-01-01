/* global S */ // the map, put on the page by start()
// What can be seen on the map and what can be reached: whole places after a search, the scale, the photo without buildings, names,
// numbers of several layers, the row of buttons, the count of the area, the card on a phone, and little fetched ahead there.
import { SLOW, checks, serve, browser, context, open, phone, together } from './lib.mjs';

const { check, done } = checks('map see');
const { base, close } = await serve();
const br = await browser({ maps: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const quakes = Array.from({ length: 160 }, (_, i) => ({
  id: 'q' + i,
  properties: { mag: 4, place: 'place ' + i, time: Date.now() - 36e5, url: 'https://earthquake.usgs.gov/x', tsunami: 0 },
  geometry: { type: 'Point', coordinates: [-176 + (i % 16) * 23, -63 + Math.floor(i / 16) * 14, 10] },
}));
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false,
  );
const start = async ({ stored = {}, ...opts } = {}) => {
  const photos = [],
    ctx = await context(br, {
      answers: {
        'earthquake.usgs.gov': () => ({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ features: quakes }),
        }),
        'arcgisonline.com': url => (photos.push(url), { status: 200, contentType: 'image/png', body: PNG }),
      },
      ...opts,
    });
  await ctx.addInitScript(
    o => {
      for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
    },
    { 'on.world': ['quakes', 'ports'], ...stored },
  );
  const s = await open(ctx, base, '#/map/world');
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
  });
  await until(s.p, () => S.map.isStyleLoaded() || S.map.loaded());
  return { ctx, photos, ...s };
};
const search = async (p, q) => {
  await p.evaluate(async q => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href);
    await g.borders();
    const [x] = await g.localPlaces(q, 1);
    window.place = x;
    S.go(x);
  }, q);
  await sleep(300);
  await until(p, () => !S.map.isMoving());
};
const corners = p =>
  p.evaluate(() => {
    const [w, s, e, n] = window.place.box,
      pts = [
        [w, (s + n) / 2],
        [e, (s + n) / 2],
        [(w + e) / 2, s],
        [(w + e) / 2, n],
      ].map(c => S.map.project(c)),
      { clientWidth: W, clientHeight: H } = S.map.getContainer(),
      c = S.covered();
    return {
      in: pts.every(p => p.x > c.left - 2 && p.x < W - c.right + 2 && p.y > -2 && p.y < H - c.bottom + 2),
      wide: (pts[1].x - pts[0].x) / (W - c.left - c.right),
      high: (pts[2].y - pts[3].y) / (H - c.top - c.bottom),
      pts: pts.map(p => [Math.round(p.x), Math.round(p.y)]),
      c,
    };
  });

const jobs = [
  /* on a computer */
  async () => {
    const { ctx, p, errs } = await start({ viewport: { width: 1280, height: 800 } });
    await until(p, () => S.data.quakes && S.data.ports);
    const credits = () => p.evaluate(() => !!document.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show'));
    for (const q of ['France', 'California', 'Lake Superior']) {
      await search(p, q);
      const r = await corners(p);
      check(`${q} lies whole between the panels, and fills the room`, r.in && Math.max(r.wide, r.high) > 0.6, r);
    }
    check('the credits have folded after a movement', !(await credits()));
    const clear = await p.evaluate(() => {
      document.querySelector('.maplibregl-ctrl-attrib-button').click();
      const box = q => document.querySelector(q).getBoundingClientRect(),
        [a, s, l] = [box('.maplibregl-ctrl-attrib'), box('.maplibregl-ctrl-scale'), box('.side')],
        open = document.querySelector('.maplibregl-ctrl-attrib').classList.contains('maplibregl-compact-show');
      return { open, free: a.left >= s.right && a.left >= l.right, a: a.left, s: s.right };
    });
    check('opened again, they leave the scale free', clear.open && clear.free, clear);

    // the photo without buildings
    await p.evaluate(() => (S.select(null), S.map.jumpTo({ center: [-73.98, 40.76], zoom: 16 })));
    const blocks = () => p.evaluate(() => S.map.getLayoutProperty('b3d', 'visibility')),
      button = p.getByRole('button', { name: '3D view' });
    check('close up there are buildings', (await blocks()) !== 'none');
    await button.click();
    await until(p, () => S.map.getPitch() === 0 && !S.map.isMoving());
    check('one press shows the plain photo from above', (await blocks()) === 'none');
    await button.click();
    await until(p, () => S.map.getPitch() > 50 && !S.map.isMoving());
    check('and another brings the buildings back', (await blocks()) === 'visible');

    // names
    const names = await p.evaluate(() =>
      S.map
        .getStyle()
        .layers.filter(l => l.id.startsWith('n-'))
        .map(l => l.id),
    );
    const missing = ['state', 'sea', 'lake', 'river', 'peak', 'air', 'park', 'hood', 'station', 'known', 'place', 'country'].filter(n => !names.includes('n-' + n)); // prettier-ignore
    check('states, waters, mountains, airports, parks and more have names', !missing.length, missing);
    await p.locator('summary', { hasText: 'Map look' }).click();
    await p.getByText('Place names', { exact: true }).click();
    const off = await p.evaluate(() => S.map.getStyle().layers.filter(l => l.id.startsWith('n-') && l.layout?.visibility !== 'none').map(l => l.id)); // prettier-ignore
    check('one switch takes them all away', !off.length, off);

    // numbers
    const n = await p.evaluate(() => {
      const l = S.map.getStyle().layers,
        i = l.findIndex(x => x.id === 'L-ports-n');
      return { plate: l[i]?.layout['icon-image'], together: !l[i]?.layout['icon-optional'] && !l[i]?.layout['icon-allow-overlap'], over: l.findLastIndex(x => /^L-.*-(c|p)$/.test(x.id)) < i, has: S.map.listImages().includes(l[i]?.layout['icon-image']) }; // prettier-ignore
    });
    check('a number stands on a plate of its colour and goes with it, and no dot covers it', n.plate && n.has && n.together && n.over, n); // prettier-ignore

    // the count of the area is what can be seen
    for (const at of [
      { center: [0, 0], zoom: 1.2, pitch: 0, bearing: 0 },
      { center: [0, 0], zoom: 3.4, pitch: 50, bearing: 30 },
    ]) {
      await p.evaluate(at => S.map.jumpTo(at), at);
      await sleep(600);
      const r = await p.evaluate(() => {
        const d = S.data.quakes,
          m = S.map.getContainer().getBoundingClientRect(),
          rad = x => (x * Math.PI) / 180,
          c = S.map.getCenter(),
          unit = (la, lo) => [Math.cos(rad(la)) * Math.cos(rad(lo)), Math.cos(rad(la)) * Math.sin(rad(lo)), Math.sin(rad(la))],
          R = (512 * 2 ** S.map.getZoom()) / (2 * Math.PI * Math.cos(rad(c.lat))),
          [up, tilt, turn] = [unit(c.lat, c.lng), rad(S.map.getPitch()), rad(S.map.getBearing())],
          north = unit(c.lat + 90, c.lng),
          east = unit(0, c.lng + 90),
          eye = up.map(
            (v, k) =>
              v * R +
              m.height * 1.5 * (v * Math.cos(tilt) - Math.sin(tilt) * (north[k] * Math.cos(turn) + east[k] * Math.sin(turn))),
          );
        let n = 0;
        for (let i = 0; i < d.n; i++) {
          const q = S.map.project([d.lon[i], d.lat[i]]),
            [x, y] = [q.x + m.left, q.y + m.top];
          if (q.x < 0 || q.y < 0 || q.x > m.width || q.y > m.height) continue;
          const el = document.elementFromPoint(x, y);
          if (el?.closest('.side')) continue;
          // behind the globe: under the horizon of the camera, which stands 1.5 times the height of the map away from its middle
          const u = unit(d.lat[i], d.lon[i]);
          if (u.reduce((s, v, k) => s + v * eye[k], 0) < R) continue;
          n++;
        }
        const said = +(
          [...[...document.querySelectorAll('.side.r .panel')].at(-1).querySelectorAll('.row > .row')]
            .find(x => /Earthquakes/.test(x.textContent))
            ?.querySelector('b').textContent || 0
        );
        return [said, n, d.n];
      });
      check(
        `"In this area" counts what is on the screen (zoom ${at.zoom})`,
        Math.abs(r[0] - r[1]) <= 3 && r[0] > 5 && r[0] < r[2],
        r,
      );
    }
    check('no errors on a computer', !errs.length, errs);
    await ctx.close();
  },
  /* the row of buttons with a mouse */
  async () => {
    const { ctx, p, errs } = await start({
      viewport: { width: 1180, height: 760 },
      stored: {
        'on.world': ['quakes', 'airports', 'ports', 'choke', 'landings', 'cables', 'milsites', 'volc', 'dcs', 'anchors'],
      },
    });
    const row = p.locator('.pills'),
      left = () => row.evaluate(r => r.scrollLeft);
    await until(p, () => document.querySelectorAll('.pill').length > 8);
    const zoom = await p.evaluate(() => S.map.getZoom());
    await row.hover();
    await p.mouse.wheel(0, 150);
    await until(p, () => document.querySelector('.pills').scrollLeft > 100).catch(() => {});
    const wheeled = await left();
    check('the mouse wheel moves the row', wheeled > 100, wheeled);
    check('and not the map', (await p.evaluate(() => S.map.getZoom())) === zoom);
    // pressed only while the row stands still: it glides, and the arrow goes as soon as the end is reached
    const still = async () => {
      for (let was = -1, is = await left(); was !== is; is = await left()) {
        was = is;
        await sleep(300);
      }
    };
    await still();
    for (let i = 0; i < 12 && (await p.locator('.push.right').isVisible()); i++) {
      const was = await left();
      // it may leave between the look at it and the press, when the last buttons get their numbers
      if (!(await p.locator('.push.right').click({ timeout: 3000 }).then(() => true, () => false))) continue; // prettier-ignore
      await until(p, x => document.querySelector('.pills').scrollLeft > x, was);
      await still();
    }
    const end = await row.evaluate(r => r.scrollLeft + r.clientWidth >= r.scrollWidth - 5);
    check('the arrow goes on to the last button and then leaves', end && !(await p.locator('.push.right').isVisible()));
    check('another leads back', await p.locator('.push.left').isVisible());
    const told = await p.locator('.crowd').textContent();
    check('a word of advice where many layers lie on each other', /layers of dots are on/.test(told) && (await p.locator('.crowd').isVisible()), told); // prettier-ignore
    check('no errors in the row', !errs.length, errs);
    await ctx.close();
  },
  /* a phone, upright and held sideways */
  ...[
    ['upright', phone],
    ['held sideways', { ...phone, viewport: { width: 750, height: 342 } }],
  ].map(([how, size]) => async () => {
    const { ctx, p, errs, photos } = await start(size);
    await until(p, () => S.data.quakes);
    await p.evaluate(() => S.map.jumpTo({ center: [-20, 0], zoom: 3.2 }));
    await sleep(500);
    // the lowest dot that is not under a button
    if (how === 'upright') {
      const clear = await p.evaluate(() => {
        const n = document.querySelector('.mapnote'),
          was = [n.hidden, n.textContent];
        Object.assign(n, { hidden: false, textContent: 'Part of the map is not arriving: roads, borders and names.' });
        const b = document.querySelector('.ctl-measure').getBoundingClientRect(),
          top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.className;
        Object.assign(n, { hidden: was[0], textContent: was[1] });
        return top;
      });
      check('a message of the map covers none of its buttons', /ctl-measure/.test(clear), clear);
    }
    await until(p, () => S.map.loaded() && !S.map.isMoving());
    const dot = await p.evaluate(() => {
      const d = S.data.quakes,
        m = S.map.getContainer().getBoundingClientRect();
      let best;
      for (let i = 0; i < d.n; i++) {
        const q = S.map.project([d.lon[i], d.lat[i]]);
        if (document.elementFromPoint(q.x + m.left, q.y + m.top)?.tagName === 'CANVAS' && !(best?.y > q.y)) best = { x: q.x + m.left, y: q.y + m.top, at: [d.lon[i], d.lat[i]] }; // prettier-ignore
      }
      return best;
    });
    await p.touchscreen.tap(dot.x, dot.y);
    await until(p, () => S.sel);
    await sleep(700);
    await until(p, () => !S.map.isMoving());
    const seen = () =>
      p.evaluate(() => {
        if (!S.at) return { none: true, sel: S.sel?.title, card: [0, 0, 1e4, 1e4], map: [1, 1] };
        const q = S.map.project(S.at),
          m = S.map.getContainer().getBoundingClientRect(),
          c = document.querySelector('.side.r').getBoundingClientRect();
        return { over: document.elementFromPoint(q.x + m.left, q.y + m.top)?.tagName, x: Math.round(q.x), y: Math.round(q.y), card: [c.left, c.top, c.width, c.height].map(Math.round), map: [m.width, m.height] }; // prettier-ignore
      });
    const r = await seen();
    check(`${how}: what was tapped is not under its card`, r.over === 'CANVAS', r);
    check(
      `${how}: the card leaves half of the map`,
      how === 'upright' ? r.card[3] < r.map[1] * 0.5 : r.card[2] < r.map[0] * 0.55,
      r,
    );
    await search(p, 'California');
    await sleep(500);
    await until(p, () => !S.map.isMoving());
    const c = await corners(p);
    check(`${how}: a search shows the whole place beside its card`, c.in, c);

    // little is fetched ahead
    if (how === 'upright') {
      await p.evaluate(() => (S.select(null), S.map.jumpTo({ center: [30, -10], zoom: 9 })));
      await until(p, () => S.map.loaded() && !S.map.isMoving());
      photos.length = 0;
      for (let i = 0; i < 100 && !photos.length; i++) await sleep(100);
      await sleep(1500);
      const z = photos.map(u => +u.match(/tile\/(\d+)/)[1]);
      check('on a phone only a few photos are fetched ahead, one step closer', z.length > 0 && z.length <= 12 && new Set(z).size === 1, z); // prettier-ignore
      await p.evaluate(async () => (await import(new URL('js/core/saver.js', document.baseURI).href)).setSaving(true));
      await p.evaluate(() => S.map.jumpTo({ center: [32, -14], zoom: 9 }));
      // the photos of the place itself come first, and a slow machine takes its time over them
      await sleep(1200);
      await until(p, () => S.map.loaded() && !S.map.isMoving());
      await sleep(600);
      photos.length = 0;
      await sleep(3000);
      check('and none with "Save data"', !photos.length, photos.length);
    }
    check(`${how}: no errors`, !errs.length, errs);
    await ctx.close();
  }),
];
await together(jobs, e => check('a test ran to its end', false, e.message.slice(0, 1500)));
await br.close();
close();
done();
