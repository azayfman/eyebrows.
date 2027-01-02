/* global S, cards */ // the map, put on the page by start()
// Two quick presses only bring the map closer, "Go closer" stops where there is nothing exact to see, the night has a soft edge and ends
// up close, mountains come back with the next visit, and "Reset map" brings back what was hidden.
import { SLOW, browser, checks, context, open, phone, serve, together, told } from './lib.mjs';
import { darkPart } from '../js/map/look.js';
import { sun } from '../js/core/geo.js';

const { check, done } = checks('map press');

/* ---- the night: every spot inside a line has the Sun lower than it says, and every one outside higher ---- */
{
  const inside = (ring, x, y) => {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
      if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c; // prettier-ignore
    return c;
  };
  const wrong = [];
  for (const t of [
    '2026-06-21T03:10Z',
    '2026-12-21T19:44Z',
    '2026-03-20T14:46Z',
    '2026-09-23T00:05Z',
    '2026-10-15T11:00Z',
    '2026-02-02T22:30Z',
  ]) {
    const at = Date.parse(t),
      s = sun(at, 0, 0);
    for (const h of [0, -3, -6, -9, -12, -15]) {
      const ring = darkPart(s.dec, s.sublon, h);
      for (let lat = -80; lat <= 80; lat += 8)
        for (let lon = -178; lon < 180; lon += 9) {
          const { alt } = sun(at, lat, lon);
          if (Math.abs(alt - h) < 0.6) continue; // on the line itself
          // the map draws what lies beyond its left or right edge on the other side
          const dark = [lon - 360, lon, lon + 360].some(x => inside(ring, x, lat));
          if (dark !== alt < h) wrong.push([t, h, lat, lon, alt.toFixed(1)].join());
        }
    }
  }
  check('the night is where the Sun is down, and each step of dusk where it is so low', !wrong.length, wrong.slice(0, 8));
}

const { base, close } = await serve(),
  br = await browser({ maps: true });
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }),
  day = h => new Date(Date.now() + h * 36e5).toISOString().slice(0, 19),
  quake = (id, c) => ({
    id,
    properties: { mag: 5, place: 'Exampletown ' + id, time: Date.now() - 36e5, url: 'https://earthquake.usgs.gov/x', tsunami: 0 },
    geometry: { type: 'Point', coordinates: [...c, 10] },
  }),
  drought = {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [30, 20] },
    properties: { eventtype: 'DR', eventid: 1, episodeid: 1, name: 'Drought in Exampleland', alertlevel: 'Orange', iscurrent: 'true', country: 'Exampleland', fromdate: day(-900), todate: day(1), datemodified: day(-1), url: { report: 'https://www.gdacs.org/report' }, severitydata: {} }, // prettier-ignore
  },
  WEATHER = {
    timezone: 'Europe/Warsaw',
    utc_offset_seconds: 3600,
    current: { temperature_2m: 21.5, wind_speed_10m: 10, weather_code: 0, precipitation: 0 },
  },
  until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
    p.waitForFunction(f, arg, { timeout: ms, polling: 100 }).then(
      () => true,
      () => false,
    );
/* early: runs in the page before the app does */
const start = async (hash, { stored = {}, early, ...opts } = {}) => {
  const asked = [], // the weather
    ctx = await context(br, {
      answers: {
        'earthquake.usgs.gov': () => J({ features: [quake('a', [10, 10]), quake('b', [-20, 40])] }),
        'gdacs.org': () => J({ features: [drought] }),
        'api.open-meteo.com': u => (asked.push(u), J(WEATHER)),
      },
      ...opts,
    });
  await ctx.addInitScript(
    o => {
      for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
    },
    { 'on.world': ['quakes', 'gdacs'], looks: { hills: false }, 'hills.keep': false, ...stored },
  );
  if (early) await ctx.addInitScript(early);
  const s = await open(ctx, base, hash);
  await ready(s.p);
  return { ctx, asked, ...s };
};
const ready = async p => {
  await p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    await S.ready;
  });
  // until the map has taken the size it got on the page, a place stands somewhere else on it
  await until(p, () => {
    const wide = S.map.getContainer().clientWidth;
    return !document.querySelector('#loading') && wide && S.map.getCanvas().clientWidth === wide && !S.map.isMoving();
  });
};
const still = p => until(p, () => !S.map.isMoving()),
  zoom = p => p.evaluate(() => S.map.getZoom()),
  title = p => p.evaluate(() => S.sel?.title || ''),
  /* Where a place is on the screen, once the map shows it at this step. */
  spot = async (p, center, z) => {
    await p.evaluate(o => S.map.jumpTo(o), { center, zoom: z, pitch: 0 });
    await until(p, () => S.map.getLayer('L-quakes-p') && !S.map.isMoving());
    return p.evaluate(c => {
      const { left, top } = S.map.getCanvas().getBoundingClientRect(),
        { x, y } = S.map.project(c);
      return [left + x, top + y];
    }, center);
  },
  closer = p => p.getByRole('button', { name: 'Go closer' }).click(),
  /* The button of a message, held on to: a slow machine can need longer for the next checks than the message stays. */
  hold = async (p, name) => {
    const b = await p.locator('#toasts').getByRole('button', { name }).elementHandle();
    return () => b.evaluate(b => b.click());
  };

const jobs = [
  /* two presses at once, with a mouse and with a finger */
  ...[
    ['a mouse', { viewport: { width: 1100, height: 700 } }],
    ['a finger', { ...phone, viewport: { width: 390, height: 844 } }],
  ].map(([what, opts]) => async () => {
    const { ctx, p, asked, errs } = await start('#/map/world', opts),
      twice = async at => {
        if (what === 'a mouse') return p.mouse.click(...at, { clickCount: 2 });
        // made in the page, because on a slow machine half a second can pass between two real ones. A second tap makes no click
        await p.evaluate(([clientX, clientY]) => {
          const target = S.map.getCanvas(),
            touch = new Touch({ identifier: 1, target, clientX, clientY }),
            send = (type, touches) =>
              target.dispatchEvent(new TouchEvent(type, { touches, targetTouches: touches, changedTouches: [touch], bubbles: true, cancelable: true })), // prettier-ignore
            tap = () => (send('touchstart', [touch]), send('touchend', []));
          if (tap()) target.dispatchEvent(new MouseEvent('click', { clientX, clientY, bubbles: true, detail: 1 }));
          if (tap()) target.dispatchEvent(new MouseEvent('click', { clientX, clientY, bubbles: true, detail: 1 }));
        }, at);
      },
      // Safari's engine lets no page make a touch
      able = what === 'a mouse' || (await p.evaluate(() => { try { return !!new Touch({ identifier: 1, target: document.body }); } catch { return false; } })), // prettier-ignore
      once = at => (what === 'a mouse' ? p.mouse.click(...at) : p.touchscreen.tap(...at));
    const land = await spot(p, [19.5, 52], 5);
    await p.evaluate(() => {
      window.cards = []; // everything that is chosen from now on
      new MutationObserver(() => S.sel && cards.push(S.sel.title)).observe(document.querySelector('.mapview'), { subtree: true, childList: true }); // prettier-ignore
    });
    if (able) {
      await twice(land);
      check(`${what}: two presses bring the map closer`, await until(p, () => S.map.getZoom() > 5.9 && !S.map.isMoving()), await zoom(p)); // prettier-ignore
      // longer than it waits for a second press and for the weather
      await p.evaluate(() => new Promise(r => setTimeout(r, 1500)));
      check(`${what}: and open no card about the spot`, !(await title(p)) && !(await p.evaluate(() => cards.length)), await p.evaluate(() => cards)); // prettier-ignore
      check(`${what}: nor ask for its weather`, !asked.length, asked);
    }
    await once(await spot(p, [19.5, 52], 5));
    check(`${what}: one press tells what is there`, await until(p, () => S.sel?.title === 'Poland'), await title(p));
    check(`${what}: with the weather`, await until(p, () => /21\.5 °C/.test(document.querySelector('.side.r').textContent)), asked); // prettier-ignore
    // on a phone the card lies over the lower part of the map
    if (what === 'a mouse') {
      await closer(p);
      await until(p, () => S.map.getZoom() > 6.9);
      await still(p);
      check('“Go closer” on a spot pressed from far away goes two steps, not down to a field', Math.abs((await zoom(p)) - 7) < 0.1, await zoom(p)); // prettier-ignore
      await twice(await spot(p, [25, 50], 5));
      await until(p, () => S.map.getZoom() > 5.9 && !S.map.isMoving());
      await p.evaluate(() => new Promise(r => setTimeout(r, 600)));
      check('what was chosen before two presses stays chosen', (await title(p)) === 'Poland', await title(p));
      await once(await spot(p, [25, 50], 5));
      check('one press beside it lets go of it', await until(p, () => !S.sel), await title(p));
      const dot = await spot(p, [10, 10], 5);
      await twice(dot);
      await until(p, () => S.map.getZoom() > 5.9 && !S.map.isMoving());
      await p.evaluate(() => new Promise(r => setTimeout(r, 600)));
      check('two presses on a dot choose it and go closer', /Exampletown a/.test(await title(p)), await title(p));
    }
    check(`${what}: no errors`, !errs.length, errs);
    await ctx.close();
  }),

  /* "Go closer" */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { viewport: { width: 1100, height: 700 } }),
      near = async (what, want) => {
        const from = await zoom(p);
        await closer(p);
        await until(p, z => S.map.getZoom() > z + 1 && !S.map.isMoving(), from);
        const to = await zoom(p);
        check(`“Go closer” ${what}`, Math.abs(to - (want ?? from + 2)) < 0.1, [from, to]);
      };
    await p.evaluate(() => S.go({ lat: 46.7, lon: 2.55, name: 'France', sub: 'Country', country: true, cc: 'FR', box: [-5, 42, 8, 51] })); // prettier-ignore
    await still(p);
    await near('on a country goes two steps');
    await p.evaluate(() => S.map.jumpTo({ center: [30, 20], zoom: 3 }));
    await until(p, () => S.data.gdacs?.n);
    await p.evaluate(() => S.choose('gdacs', S.data.gdacs.rows[0]));
    await still(p);
    await near('on a drought goes two steps');
    await near('and two more with the next press');
    await p.evaluate(() => S.choose('quakes', S.data.quakes.rows[0]));
    await p.evaluate(() => S.map.jumpTo({ zoom: 3 }));
    await near('on an earthquake shows the country around it', 9);
    await p.evaluate(() => S.go({ lat: 10, lon: 10, name: '1 Example Street', sub: 'Exampletown', zoom: 12 }));
    await still(p);
    await near('on an address shows the street', 15);
    check('no errors while going closer', !errs.length, errs);
    await ctx.close();
  },

  /* day and night on the map */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', {
      stored: { looks: { hills: false, daynight: true } },
      viewport: { width: 1000, height: 640 },
    });
    const has = await until(p, () => S.map.getLayer('night-sky')),
      r = await p.evaluate(() => {
        const { maxzoom, paint } = S.map.getStyle().layers.find(l => l.id === 'night-sky');
        return { steps: S.map.getStyle().sources['night-sky'].data.features?.length, maxzoom, paint };
      }),
      o = r.paint['fill-opacity'];
    check('the night has a soft edge, in several steps', has && r.steps >= 3 && o[4] < 0.25, r);
    check('from step 8 on nothing is dark any more', r.maxzoom === 8 && o.slice(-2).join() === '8,0', r);
    await p.evaluate(() => [...document.querySelectorAll('.side.l details')].find(d => /^Map look/.test(d.textContent)).setAttribute('open', '')); // prettier-ignore
    await p.getByRole('checkbox', { name: 'Day and night' }).uncheck();
    check('it can be switched off', await until(p, () => !S.map.getLayer('night-sky')));
    check('no errors with the night', !errs.length, errs);
    await ctx.close();
  },

  /* mountains on a device that is slow for a while */
  async () => {
    const days = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10),
      { ctx, p, errs } = await start('#/map/world', { stored: { looks: { hills: false }, 'hills.keep': null }, viewport: { width: 500, height: 400 }, kept: true }), // prettier-ignore
      kept = () => p.evaluate(() => JSON.parse(localStorage['hb.looks'] || '{}').hills),
      tired = async () => {
        await p.evaluate(() => {
          S.map.jumpTo({ center: [8, 46], zoom: 13 });
          const busy = () => {
            const t = performance.now();
            while (S.looks.hills && performance.now() - t < 140);
          };
          S.map.on('render', busy);
          S.map.panBy([4000, 0], { duration: 90000 });
        });
        return until(p, () => !S.looks.hills && !S.map.getTerrain(), null, 90000);
      };
    check('mountains that one slow moment had switched off are there again', await p.evaluate(() => S.looks.hills));
    check('a device that draws them too slowly leaves them out', await tired());
    check('for this visit, which it says', /off for this visit/.test(await told(p)) && (await kept()) === true, [await told(p), await kept()]); // prettier-ignore
    await p.reload();
    await ready(p);
    check('with the next visit they are back', await p.evaluate(() => S.looks.hills));
    // the same on two earlier days
    await p.evaluate(l => localStorage.setItem('hb.hills.slow', JSON.stringify(l)), [days(9), days(4)]);
    await tired();
    const keep = await hold(p, 'Keep them on');
    check('after three days they stay off', /stay off from now on/.test(await told(p)) && (await kept()) === false, [await told(p), await kept()]); // prettier-ignore
    await keep();
    check('unless the reader wants them anyway', (await p.evaluate(() => S.looks.hills)) && (await kept()) === true && (await until(p, () => S.map.getTerrain()))); // prettier-ignore
    await p.evaluate(() => {
      localStorage['hb.looks'] = '{"hills":false}';
      localStorage['hb.hills.keep'] = 'false';
    });
    await p.reload();
    await ready(p);
    check('who switched them off by hand does not get them back', await p.evaluate(() => !S.looks.hills));
    check('no errors with the mountains', !errs.length, errs);
    await ctx.close();
  },

  /* "Reset map" after everything was hidden */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { stored: { 'on.world': ['quakes'] }, viewport: { width: 1280, height: 800 }, kept: true }), // prettier-ignore
      top = name => p.locator('#top').getByRole('button', { name, exact: true }),
      pill = name => p.locator('.strip').getByRole('button', { name, exact: true }),
      on = () => p.evaluate(() => [...S.on].sort().join()),
      panels = () => p.evaluate(() => [...document.querySelectorAll('.side .panel')].some(x => x.checkVisibility()));
    await pill('Hide all').click();
    await top('Hide panels').click();
    await top('Show panels').waitFor();
    await p.reload();
    await ready(p);
    check('what was hidden is hidden after a reload', !(await on()) && !(await panels()), await on());
    await p.evaluate(() => S.map.jumpTo({ center: [139, 52], zoom: 9 }));
    await top('Reset map').click();
    const undo = await hold(p, 'Undo');
    check('“Reset map” brings the usual layers back', await until(p, () => [...S.on].sort().join() === 'gdacs,quakes,volc'), await on()); // prettier-ignore
    check(
      'and the panels, and the button for them says so',
      (await panels()) && (await top('Hide panels').isVisible()),
      await p.locator('#top').innerText(),
    );
    check('and the whole globe', (await until(p, () => S.map.getZoom() < 4 && !S.map.isMoving())) && (await p.evaluate(() => Math.abs(S.map.getCenter().wrap().lng + 32) < 1)), await zoom(p)); // prettier-ignore
    await undo();
    check('there is a way back to what one had', (await until(p, () => !S.on.size && S.map.getZoom() > 8.9)) && !(await panels()) && (await pill('Show again').isVisible()), await on()); // prettier-ignore
    await top('Show panels').click();
    await pill('Show again').click();
    check('which still knows what was hidden', await until(p, () => [...S.on].join() === 'quakes'), await on());
    // each one hidden by itself, and nothing to bring back
    await pill('Earthquakes')
      .or(p.locator('.pill', { hasText: 'Earthquakes' }))
      .first()
      .click();
    await p.reload();
    await ready(p);
    check('a map without any layer offers the usual ones', (await until(p, () => !S.on.size)) && (await pill('Usual layers').isVisible())); // prettier-ignore
    await pill('Usual layers').click();
    check('and a press brings them', await until(p, () => [...S.on].sort().join() === 'gdacs,quakes,volc'), await on());
    const said = (await told(p)).length;
    await top('Reset map').click();
    await still(p);
    check('with nothing changed it only shows the globe', (await told(p)).length === said, await told(p));
    check('no errors around “Reset map”', !errs.length, errs);
    await ctx.close();
  },

  /* Safari does not keep things in place by itself, so the app does (see steady() in dom.js): a card still has to open at its name */
  async () => {
    const early = () => {
        const can = CSS.supports.bind(CSS);
        CSS.supports = (a, ...b) => !String(a).includes('overflow-anchor') && can(a, ...b);
        addEventListener('DOMContentLoaded', () => {
          const s = new CSSStyleSheet();
          s.replaceSync('* { overflow-anchor: none !important }');
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, s];
        });
      },
      many = Array.from({ length: 40 }, (_, i) => quake('n' + i, [20 + (i % 8) * 0.3, 51.5 + Math.floor(i / 8) * 0.3])),
      { p, ctx, errs } = await start('#/map/world/@52,21,6z?on=quakes', {
        ...phone,
        early,
        answers: { 'earthquake.usgs.gov': () => J({ features: many }) },
      });
    await p.locator('.mobtabs button', { hasText: 'Details' }).tap();
    for (const deep of [0.5, 1]) {
      const spot = await until(p, () => document.querySelectorAll('.side.r button.item').length > 5);
      check('the list of what is in view is there', spot);
      await p.evaluate(deep => {
        const r = document.querySelector('.side.r');
        r.scrollTop = Math.max(40, (r.scrollHeight - r.clientHeight) * deep);
      }, deep);
      await p.waitForTimeout(300);
      const [x, y, scrolled] = await p.evaluate(() => {
        const r = document.querySelector('.side.r'),
          b = [...r.querySelectorAll('button.item')].findLast(b => {
            const q = b.getBoundingClientRect();
            return b.contains(document.elementFromPoint(q.left + 40, q.top + q.height / 2));
          }),
          q = b.getBoundingClientRect();
        return [q.left + 40, q.top + q.height / 2, r.scrollTop];
      });
      await p.touchscreen.tap(x, y);
      await until(p, () => S.sel);
      await p.waitForTimeout(600);
      const seen = await p.evaluate(() => {
        const t = document.querySelector('.seltitle').getBoundingClientRect(),
          r = document.querySelector('.side.r').getBoundingClientRect();
        return [Math.round(t.top), Math.round(r.top), Math.round(r.bottom)];
      });
      check('the card of an entry pressed in a scrolled list begins at its name', scrolled > 0 && seen[0] >= seen[1] && seen[0] < seen[2], [scrolled, seen]); // prettier-ignore
      await p.evaluate(() => S.select(null));
      await p.waitForTimeout(300);
      if (!(await p.locator('.side.r').isVisible())) await p.locator('.mobtabs button', { hasText: 'Details' }).tap();
    }
    check('no errors around the cards', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('no error in a job', false, String(e.stack || e).slice(0, 400)));
await br.close();
close();
done();
