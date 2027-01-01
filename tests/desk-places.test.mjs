// The open case on the world map, the file of its places for Google Earth, and the list of what was saved from the map.
import { readFile } from 'node:fs/promises';
import { serve, browser, context, open, checks, together, phone, SLOW } from './lib.mjs';
import { bestSide, boxOn, zoomOn } from '../js/map/side.js';
import { nearTo } from '../js/core/geo.js';
const sideways = { ...phone, viewport: { width: 750, height: 342 } };
const { check, done } = checks('desk-places'),
  { base, close } = await serve(),
  br = await browser({ maps: true });
const start = async (opts, hash = '#/investigate/graph') => {
    const ctx = await context(br, opts);
    // a message with a button stays for twelve seconds, which is too short for a machine that draws the globe without a graphics chip
    await ctx.addInitScript(() => {
      const later = window.setTimeout;
      window.setTimeout = (f, ms, ...a) => later(f, ms === 12000 ? 12e4 : ms, ...a);
    });
    const { p, errs } = await open(ctx, base, hash);
    await p.waitForFunction(() => document.querySelector('.caseid, .maplibregl-canvas'), null, { timeout: 60000 });
    return { ctx, p, errs };
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  S = (p, f, a) =>
    p.evaluate(`(async a => (${f})((await import('./js/map/map.js')).worldView(), a))(${JSON.stringify(a ?? null)})`);
/** Waits until f gives something, and gives it. */
const until = async (p, f, ms = 15000) => {
  let r;
  for (const end = Date.now() + ms * SLOW; Date.now() < end; await p.waitForTimeout(120)) if ((r = await f())) return r;
  return r;
};
/** A company with two offices, a ship that was seen, and a warehouse the ship is linked with. */
const small = p =>
  G(p, G => {
    const co = G.add('org', 'Example & Sons'),
      a = G.add('place', 'Hamburg office', { lat: 53.55, lon: 9.99, facts: { Country: 'Germany' } }),
      b = G.add('place', 'Lisbon office', { lat: 38.72, lon: -9.14 }),
      ship = G.add('vessel', 'Example Star', { lat: 51.95, lon: 4.05, facts: { Flag: 'Malta' } }),
      w = G.add('place', 'Warehouse <7>', { lat: 51.9, lon: 4.5 });
    w.note = 'Seen "twice"';
    G.connect(co, a, 'has an office in', { c: 3 });
    G.connect(co, b, 'has an office in', { c: 3 });
    G.connect(ship, w, 'unloads at', { c: 1 });
    G.add('place', 'Somewhere');
    G.M.c.name = 'The harbour';
    G.changed();
    G.pick([]);
    return { a: a.id, b: b.id, ship: ship.id };
  });
/* ---- which side of the globe ---- */
const TOWNS = {
  Denver: [39.74, -104.99],
  Chicago: [41.88, -87.63],
  Lisbon: [38.72, -9.14],
  'Quake near Tonga': [-20, -175],
  London: [51.5, -0.13],
  Tokyo: [35.69, 139.69],
  Dubai: [25.2, 55.3],
  Sydney: [-33.87, 151.2],
  Oslo: [59.91, 10.75],
  Lagos: [6.45, 3.4],
  'Cape Town': [-33.92, 18.42],
  Beijing: [39.9, 116.4],
  Washington: [38.9, -77.04],
  'New York': [40.71, -74.01],
  Santiago: [-33.45, -70.67],
  Auckland: [-36.85, 174.76],
  Almaty: [43.24, 76.9],
};
const spots = (...l) => l.map(name => ({ name, lat: TOWNS[name][0], lon: TOWNS[name][1] }));
{
  const names = l => l.map(x => x.name).join();
  let r = bestSide(spots('London', 'Tokyo'));
  check('two towns far apart are seen from the north', r.at.lat > 60 && r.reach < 45 && !r.behind.length, r);
  r = bestSide(spots('Denver', 'Chicago', 'Lisbon', 'Quake near Tonga'));
  check('what does not fit on one side is named', names(r.behind) === 'Quake near Tonga' && r.seen.length === 3, r);
  r = bestSide([
    { lat: -17, lon: 179 },
    { lat: -14, lon: -171 },
  ]);
  check('places on both sides of the date line are near each other', Math.abs(r.at.lon) > 170 && r.reach < 6, r);
  r = bestSide([
    { lat: 89, lon: 0 },
    { lat: -89, lon: 0 },
  ]);
  check('of two places opposite each other one is shown', r.seen.length === 1 && r.behind.length === 1, r);
  const room = { left: 200, right: 200, top: 200, bottom: 200 },
    near = zoomOn(spots('Oslo', 'London'), { lat: 56, lon: 5 }, room, 900),
    far = zoomOn(spots('Denver', 'Lisbon'), { lat: 50.6, lon: -56.6 }, room, 900);
  check('the closer the places, the closer the map comes', near > far + 1.5 && far > 0, [near, far]);
  const canada = boxOn([-141, 41.7, -52.6, 83.1], room, 900),
    fiji = boxOn([165, -25, -165, 0], room, 900);
  check(
    'a large country stands in the middle',
    Math.abs(canada.at.lon + 96.8) < 0.1 && canada.at.lat > 50 && canada.at.lat < 80,
    canada,
  );
  check('a box over the date line too', Math.abs(fiji.at.lon) > 179 && Math.abs(fiji.at.lat + 12.5) < 3, fiji);
}
{
  const at = { lat: 44.6, lon: -110.5 },
    box = d => [at.lon - d, at.lat - d, at.lon + d, at.lat + d],
    near = [{ country: true, box: box(5) }, { area: 1, box: box(0.2) }, { box: box(0.5) }, { pop: 5000 }, { box: box(0.001) }, {}]; // prettier-ignore
  check(
    'how near to go to a country, a state, a park, a town, a house and a position',
    near.map(p => Math.round(nearTo({ ...at, ...p }))).join() === '0,0,8,11,15,15',
    near.map(p => nearTo({ ...at, ...p })),
  );
}
const card = p => p.locator('.sidepanel, .panel', { has: p.locator('button:text-is("Show on the graph")') }).last();
const jobs = [
  /* the whole case on the map, and some of it */
  async () => {
    const { ctx, p, errs } = await start(),
      ids = await small(p);
    await p.click('.gbar button:text-is("On the map")');
    const d = await until(p, () =>
      S(p, S => S.data?.mycase && { n: S.data.mycase.n, paths: S.data.mycase.paths.map(f => f.properties) }),
    );
    check('all items with a position are on the map', d?.n === 4, d);
    const parts = d.paths.map(x => x.part);
    check(
      'links between places are lines: certain ones full, others dashed',
      parts.filter(x => x === 'past').length === 0 && parts.filter(x => x === 'ahead').length === 2,
      d.paths,
    );
    check('every place has its name', d.paths.filter(x => x.label).length === 4, d.paths);
    check(
      'the address holds this view, for a bookmark, though nobody has touched the map yet',
      await until(p, () => p.evaluate(() => /^#\/map\/world\/@\d[\d.]*,-?[\d.]+,[\d.]+z\?.*mycase/.test(location.hash))),
      await p.evaluate(() => location.hash),
    );
    const box = await until(p, () =>
      S(p, S => {
        const b = S.map.getBounds();
        return !S.map.isMoving() && b.contains([9.99, 53.55]) && b.contains([-9.14, 38.72]) && [S.map.getZoom()];
      }),
    );
    check('the map shows all of them, and not the whole world', box && box[0] > 2.5, box);
    // what changes in the case changes on the map
    await G(p, G => {
      G.add('place', 'New place', { lat: 50, lon: 8 });
      G.changed();
    });
    check('a new place comes by itself', await until(p, () => S(p, S => S.data.mycase.n === 5)));
    // the card of an item
    await S(p, async S => S.choose('mycase', S.data.mycase.rows[0]));
    const c = card(p);
    await c.waitFor();
    const words = await c.innerText();
    check('its card tells the kind, the details and the links', /Hamburg office/.test(words) && /Germany/.test(words), words);
    check('and offers the graph, not to save it again', !/Save to case/.test(words), words);
    await c.locator('button:text-is("Show on the graph")').click();
    check(
      'which shows it there',
      await until(p, () =>
        p.evaluate(async id => {
          const { M } = await import('./js/inv/model.js');
          return location.hash === '#/investigate/graph' && M.sel.size === 1 && M.sel.has(id);
        }, ids.a),
      ),
    );
    // some of them
    await G(p, (G, ids) => G.pick([ids.ship, ids.a]), ids);
    await p.click('.selbar button:text-is("On the map")');
    check(
      'several chosen ones fill the map',
      await until(p, () =>
        S(p, S => !S.map.isMoving() && S.map.getBounds().contains([9.99, 53.55]) && !S.map.getBounds().contains([-9.14, 38.72])),
      ),
      await S(p, S => S.map.getBounds().toArray()),
    );
    check('on the map without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* a case that reaches over more than one continent: everything in sight with its name, and what cannot be is told */
  ...[
    [{}, ['Denver', 'Lisbon'], []],
    [{}, ['Denver', 'Chicago', 'Lisbon'], ['Quake near Tonga']],
    [phone, ['London', 'Tokyo'], []],
    [phone, ['Oslo', 'Lagos', 'Cape Town'], []],
    [phone, ['London', 'Dubai'], ['Sydney']],
    // the best side is over a pole, where the map draws the globe larger
    [phone, ['New York', 'Beijing'], []],
    [phone, ['Santiago', 'Sydney', 'Cape Town'], []],
    // from a street, where the map is flat: the best side of the globe is far in the north
    [phone, ['London', 'Tokyo'], [], true],
    [{}, ['Beijing', 'Washington'], [], true],
    // with the sheet of details opened by hand: they stand in what it leaves free
    [phone, ['London', 'New York'], [], 'Details'],
    [sideways, ['Tokyo', 'New York'], [], 'Details'],
    [sideways, ['New York', 'Almaty'], ['Auckland'], 'Details'],
  ].map(([opts, seen, behind, close]) => async () => {
    const { ctx, p, errs } = await start(opts),
      what = `${[...seen, ...behind].join(', ')}${opts === phone ? ' on a phone' : opts === sideways ? ' on a phone held sideways' : ''}${close === true ? ' from a street' : close ? ` with “${close}” open` : ''}`,
      inSight = l =>
        until(p, () =>
          S(
            p,
            (S, l) => {
              const c = S.covered?.() || { left: 0, top: 0, right: 0, bottom: 0 },
                { clientWidth: w, clientHeight: t } = S.map.getCanvas(),
                shown = S.map.queryRenderedFeatures().filter(f => /^L-mycase~-[ne]$/.test(f.layer.id));
              return (
                !S.map.isMoving() &&
                l.every(({ name, lat, lon }) => {
                  const q = S.map.project([lon, lat]),
                    back = S.map.unproject(q);
                  return (
                    // a place behind the globe is given another spot of the ground
                    Math.hypot(back.lng - lon, back.lat - lat) < 1 &&
                    q.x > c.left &&
                    q.x < w - c.right &&
                    q.y > c.top &&
                    q.y < t - c.bottom &&
                    shown.some(f => f.properties.label === name)
                  );
                })
              );
            },
            l,
          ),
        );
    await G(
      p,
      (G, l) => {
        const all = l.map(({ name, lat, lon }) => G.add('place', name, { lat, lon }));
        all.slice(1).forEach((n, i) => G.connect(all[i], n, 'linked with', { c: 2 }));
        G.changed();
        G.pick([]);
      },
      spots(...seen, ...behind),
    );
    if (close === 'Details') {
      await p.evaluate(() => (location.hash = '#/map/world'));
      await until(p, () => S(p, S => S.map.loaded()));
      await p.getByRole('button', { name: close, exact: true }).first().tap();
      check(`${what}: the sheet is open`, await until(p, () => S(p, S => S.covered().bottom > 200 || S.covered().right > 200)));
      await p.evaluate(() => (location.hash = '#/investigate/graph'));
      await until(p, () => p.evaluate(() => !document.querySelector('.mapview')));
    } else if (close) {
      const [lat, lon] = TOWNS[seen[0]];
      await p.evaluate(hash => (location.hash = hash), `#/map/world/@${lat},${lon},15z`);
      check(
        `${what}: the map stands there`,
        await until(p, () =>
          S(p, (S, lon) => !S.map.isMoving() && S.map.getZoom() > 14.9 && Math.abs(S.map.getCenter().lng - lon) < 0.1, lon),
        ),
      );
      await p.evaluate(() => (location.hash = '#/investigate/graph'));
      await until(p, () => p.evaluate(() => !document.querySelector('.mapview')));
    }
    // every move of the map from here on, for the report
    await S(p, S => {
      const t = performance.now(),
        note = (...l) => S.moves.push([Math.round(performance.now() - t), ...l]);
      S.moves = [];
      for (const k of ['flyTo', 'easeTo', 'jumpTo', 'fitBounds', 'stop', 'resize']) {
        const f = S.map[k];
        S.map[k] = function (...a) {
          const { center, zoom, padding, duration } = a[0] || {};
          note(
            k,
            center,
            zoom,
            padding,
            duration,
            String(new Error().stack)
              .match(/[\w-]+\.js[^\n)]*/g)
              ?.slice(0, 3)
              .join(' < '),
          );
          return f.apply(this, a);
        };
      }
      S.map.on('moveend', () => note('moveend', S.map.getZoom(), S.map.getPadding(), S.covered?.()));
    });
    await p.evaluate(async () => (await import('./js/inv/onmap.js')).showCase());
    check(
      `${what}: in sight with their names`,
      await inSight(spots(...seen)),
      // what was there instead: where the map stands, what covers it, where the places are and which names are written
      await S(
        p,
        (S, l) => ({
          at: S.map.getCenter().toArray(),
          zoom: S.map.getZoom(),
          moving: S.map.isMoving(),
          moves: S.moves,
          covered: S.covered?.(),
          size: [S.map.getCanvas().clientWidth, S.map.getCanvas().clientHeight],
          places: l.map(({ name, lat, lon }) => [name, ...Object.values(S.map.project([lon, lat])).map(Math.round)]),
          names: S.map
            .queryRenderedFeatures()
            .filter(f => /^L-mycase~/.test(f.layer.id))
            .map(f => `${f.layer.id} ${f.properties.label}`),
        }),
        spots(...seen),
      ),
    );
    const words = await p.evaluate(() => window.TOLD.join('\n'));
    check(
      `${what}: ${behind.length ? 'it is said what lies on the other side' : 'nothing is said to be missing'}`,
      behind.length
        ? behind.every(n => words.includes(`“${n}”`)) && /other side of the Earth/.test(words)
        : !/other side/.test(words),
      words,
    );
    if (behind.length) {
      await p.click('#toasts button:text-is("Turn it there")');
      check(
        `${what}: and one press turns the globe there`,
        await until(p, () =>
          S(
            p,
            (S, { lat, lon }) => !S.map.isMoving() && Math.hypot(S.map.getCenter().lng - lon, S.map.getCenter().lat - lat) < 1,
            spots(...behind)[0],
          ),
        ),
        await S(p, S => [S.map.getCenter(), S.map.getZoom()]),
      );
    }
    check(`${what}: without errors`, !errs.length, errs.join(' | '));
    await ctx.close();
  }),
  /* sent somewhere in the very moment the map is shown again, before it knows its size */
  async () => {
    const { ctx, p, errs } = await start({}, '#/map/world');
    await S(p, async S => (await S.ready, S.fly([20, 10], 2)));
    await until(p, () => S(p, S => !S.map.isMoving() && Math.abs(S.map.getCenter().lng - 20) < 1));
    for (const how of ['fit', 'fly']) {
      await p.evaluate(() => (location.hash = '#/investigate/graph'));
      await until(p, () => S(p, S => !S.map.getContainer().clientWidth && parseInt(S.map.getCanvas().style.width) < 500));
      await S(
        p,
        async (S, how) => {
          const box = S.map.getContainer(),
            { port1, port2 } = new MessageChannel();
          location.hash = '#/map/world';
          await new Promise(ok => {
            port1.onmessage = () => (box.clientWidth ? ok() : port2.postMessage(0));
            port2.postMessage(0);
          });
          how === 'fit' ? S.fit([4, 51, 10, 54]) : S.fly([-70, -30], 5);
        },
        how,
      );
      check(
        `a map that was just shown again goes where it is sent (${how})`,
        await until(p, () =>
          S(
            p,
            (S, how) =>
              !S.map.isMoving() &&
              S.map.getZoom() > 4.5 &&
              Math.abs(S.map.getCenter().lng - (how === 'fit' ? 7 : -70)) < 2 &&
              S.map.getCanvas().clientWidth === S.map.getContainer().clientWidth,
            how,
          ),
        ),
        await S(p, S => [S.map.getCenter(), S.map.getZoom()]),
      );
    }
    check('shown again without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* without any place, and a file for Google Earth */
  async () => {
    const { ctx, p, errs } = await start({ acceptDownloads: true });
    await G(p, G => {
      G.add('org', 'Example Ltd');
      G.changed();
    });
    await p.click('.gbar button:text-is("On the map")');
    check(
      'a case without places says what to do',
      await until(p, () => p.evaluate(() => /has a position yet/.test(window.TOLD.join()))),
    );
    check('and stays where it is', (await p.evaluate(() => location.hash)) === '#/investigate/graph');
    await small(p);
    await p.click('.caseid');
    await p.click('.menu button:has-text("Save a copy")');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('.menu button:has-text("Google Earth")')]),
      text = await readFile(await d.path(), 'utf8');
    check('the file is called like the case', /\.kml$/.test(d.suggestedFilename()), d.suggestedFilename());
    const r = await p.evaluate(text => {
      const x = new DOMParser().parseFromString(text, 'application/xml'),
        all = s => [...x.querySelectorAll(s)].map(e => e.textContent);
      return {
        bad: !!x.querySelector('parsererror'),
        names: all('Placemark > name'),
        points: all('Point > coordinates'),
        lines: all('LineString > coordinates'),
        about: all('Placemark > description'),
      };
    }, text);
    check('it is a proper file, whatever the names contain', !r.bad && r.names.includes('Warehouse <7>'), r);
    check('with all places', r.points.length === 4 && r.points.includes('9.99,53.55,0'), r.points);
    check('with the links', r.lines.length === 2 && r.names.includes('both linked with Example & Sons'), r);
    check('with notes and details', /Seen "twice"/.test(r.about.join()) && /Country: Germany/.test(r.about.join()), r.about);
    // the Geoint page of the app reads it too
    const back = await p.evaluate(async text => {
      const { readShapes } = await import('./js/inv/geotools.js'),
        x = await readShapes(new File([text], 'case.kml'));
      return { points: x.points, lost: x.lost, lines: x.features.filter(f => /Line/.test(f.geometry.type)).length };
    }, text);
    check('the app can read its own file', back.lines === 2 && back.points >= 4 && !back.lost, back);
    check('file without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* what only stands in the middle of a country or an area is never shown as the field that lies there */
  async () => {
    const { ctx, p, errs } = await start({}, '#/map/world'),
      saves = () => p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^Saved/.test(b.textContent)).length);
    // chosen on the map and saved with the button of its card
    const chosen = await S(p, async S => {
      await S.ready;
      const { localPlaces } = await import('./js/core/geo.js'),
        l = [];
      for (const name of ['France', 'Bavaria', 'Paris']) l.push((await localPlaces(name))[0]);
      return [...l, { name: '1 Example Street', sub: 'Exampletown', lat: 50.12345, lon: 8.54321, zoom: 16 }];
    });
    for (const x of chosen) {
      await S(p, (S, x) => S.go(x), x);
      await p.click('button:text-is("Save to case")');
      check(`${x.name} is saved from its card`, await until(p, saves));
    }
    await S(p, (S, x) => S.select({ title: 'Drought in Exampleland', kind: 'Drought', at: '2026-12-30', facts: [], zoomTo: 0 }, [x.lon + 1, x.lat]), chosen[0]); // prettier-ignore
    await p.click('button:text-is("Save to case")');
    check('a drought is saved from its card', await until(p, saves));
    // from before the position said how exact it is, and from lookups
    await G(
      p,
      async (G, [france, bavaria]) => {
        const { localPlaces } = await import('./js/core/geo.js'),
          [nigeria] = await localPlaces('Nigeria'),
          at = ({ lat, lon }) => ({ lat, lon });
        G.add('country', 'Nigeria', at(nigeria));
        G.add('country', 'Spain', { lat: 40.1, lon: -3.3 });
        G.add('event', 'Outbreak: Nigeria, 3 Dec 2026', at(nigeria));
        G.add('place', 'Bavaria, seen before', at(bavaria));
        G.add('event', 'Nigeria: 25 weather warnings', { ...at(nigeria), zoomTo: 15 }); // “a street” was written down for some layers
        G.add('place', 'A shed', at(bavaria)); // such round numbers can also be a place of its own
        G.add('event', 'Report of a protest', { lat: 12.3456, lon: 7.6543 });
        G.add('place', 'Lyon, France', { lat: 45.7485, lon: 4.8467, facts: { Population: '522,969' } });
        G.add('place', 'A warehouse', { lat: 51.4444, lon: 4.1111 });
        G.add('country', 'France', at(france)); // is there already
        G.changed();
      },
      chosen,
    );
    await S(p, S => S.show('mycase'));
    const near = await until(p, () =>
      S(p, S => {
        const d = S.data.mycase;
        return d?.n === 14 && Object.fromEntries(d.rows.map((n, i) => [n.label, d.get(i).zoomTo ?? 'street']));
      }),
    );
    check(
      '“Go closer” knows what is as large as a country, and what stands in a street',
      near &&
        [
          'France',
          'Bavaria, Germany',
          'Nigeria',
          'Spain',
          'Outbreak: Nigeria, 3 Dec 2026',
          'Bavaria, seen before',
          'Nigeria: 25 weather warnings',
        ].every(k => near[k] === 0) &&
        near['Drought in Exampleland, 30 Dec 2026'] === 0 &&
        ['Paris, France', 'Lyon, France', 'Report of a protest'].every(k => near[k] === 11) &&
        near['1 Example Street, Exampletown'] === 15 &&
        ['A warehouse', 'A shed'].every(k => near[k] === 'street'),
      near,
    );
    const zoomFrom = async (label, from) => {
      await S(
        p,
        (S, [label, zoom]) => {
          const n = S.data.mycase.rows.find(n => n.label === label);
          S.choose('mycase', n);
          S.map.stop();
          S.map.jumpTo({ center: [n.lon, n.lat], zoom });
        },
        [label, from],
      );
      await p.click('button:text-is("Go closer")');
      return until(p, () =>
        S(p, (S, from) => !S.map.isMoving() && S.map.getZoom() > from + 1 && Math.round(S.map.getZoom() * 10) / 10, from),
      );
    };
    const france = await zoomFrom('France', 4.8);
    check('from the dot of France it goes two steps, not down to a field', france === 6.8, france);
    const warned = await zoomFrom('Nigeria: 25 weather warnings', 4);
    check('nor from the weather warnings of a whole country that were saved with a closer look', warned === 6, warned);
    const house = await zoomFrom('1 Example Street, Exampletown', 4.8);
    check('from that of an address down to the street', house === 15, house);
    // and the other ways to the map
    const shown = (label, how) =>
        p.evaluate(
          async ([label, how]) => {
            const { M } = await import('./js/inv/model.js'),
              n = M.c.nodes.find(n => n.label === label);
            if (how === 'item') return (await import('./js/inv/desk.js')).toMap(n);
            await (await import('./js/inv/onmap.js')).showCase(new Set([n.id]));
          },
          [label, how],
        ),
      sees = (w, s, e, n, most) =>
        until(p, () =>
          S(
            p,
            (S, [w, s, e, n, most]) => {
              const b = S.map.getBounds();
              return !S.map.isMoving() && S.map.getZoom() < most && b.contains([w, s]) && b.contains([e, n]);
            },
            [w, s, e, n, most],
          ),
        ),
      where = () => S(p, S => [S.map.getZoom(), S.map.getBounds().toArray(), S.sel?.title]);
    await shown('France', 'item');
    check('“Show on the map” shows all of France', await sees(-4, 43, 7.5, 50.5, 7), await where());
    await shown('1 Example Street, Exampletown', 'item');
    check('of an address the town', await sees(8.5, 50.1, 8.58, 50.15, 12.1), await where());
    await shown('Bavaria, Germany', 'item');
    check('of a state all of it', await sees(9.2, 47.5, 13.5, 50.3, 8), await where());
    await shown('Nigeria');
    check('“On the map” with one country chosen shows all of it', await sees(3, 5, 14, 13, 7.5), await where());
    await shown('Drought in Exampleland, 30 Dec 2026');
    check('and of a drought the countries around it', await sees(-1, 44, 8, 49, 6), await where());
    // what is known stays with the item
    const kept = await G(p, async G => {
      const of = l => G.M.c.nodes.find(n => n.label === l),
        shed = of('A shed'),
        had = [shed.zoomTo];
      G.add('place', 'A shed', { lat: shed.lat, lon: shed.lon, zoomTo: 14 });
      had.push(shed.zoomTo);
      G.add('place', 'A shed', { lat: shed.lat, lon: shed.lon, zoomTo: 3 });
      had.push(shed.zoomTo);
      const bare = G.add('place', 'A field'),
        full = G.add('place', 'A meadow', { lat: 1.2345, lon: 2.3456, zoomTo: 9 });
      G.merge([bare.id, full.id]);
      had.push((of('A field') || of('A meadow')).zoomTo);
      shed.zoomTo = 'x';
      G.changed();
      await G.flush();
      const { idb } = await import('./js/core/store.js'),
        again = G.tidied(await idb.get('cases', G.M.c.id)).nodes; // as it is read after a reload
      return [...had, again.find(n => n.label === 'France').zoomTo, again.find(n => n.label === 'A shed').zoomTo ?? null];
    });
    check('how exact a position is stays with the item, also when two are joined and after a reload', JSON.stringify(kept) === '[null,14,14,9,0,null]', kept); // prettier-ignore
    check('near and far without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* what was saved from the map */
  async () => {
    const { ctx, p, errs } = await start(phone);
    await p.evaluate(async () => {
      location.hash = '#/map/world';
      const { keep } = await import('./js/core/keep.js');
      await keep({
        kind: 'event',
        label: 'Earthquake near a town',
        facts: { Date: '2026-12-30 14:05 UTC', Magnitude: '5.1' },
        from: 'USGS',
        lat: 10,
        lon: 20,
      });
      await keep({ kind: 'place', label: 'A bridge', from: 'OpenStreetMap', lat: 48.1, lon: 11.5 });
    });
    await p.click('#toasts button:text-is("See the list")');
    const d = p.locator('dialog[open]'),
      line = d.locator('li', { hasText: 'Earthquake near a town' });
    await line.waitFor();
    const words = await line.innerText();
    check(
      'the list tells the place, the date and the source',
      /2026-12-30 14:05 UTC/.test(words) && /10\.0000, 20\.0000/.test(words) && /USGS/.test(words),
      words,
    );
    check('the newest is first', /A bridge/.test(await d.locator('li').first().innerText()));
    await line.locator('input').fill('Look at this again');
    await line.locator('input').press('Tab');
    check(
      'a note is written right there',
      await until(p, () => G(p, G => G.M.c.nodes.some(n => n.note === 'Look at this again'))),
    );
    check(
      'the list fits on a phone',
      await p.evaluate(() => {
        const e = document.querySelector('dialog[open]');
        return e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth + 1;
      }),
    );
    // after a reload, and when it was written by hand it is not in the list
    await G(p, async G => {
      G.add('place', 'Typed by hand', { lat: 1, lon: 1 });
      G.changed();
      await G.flush();
    });
    const kept = await G(p, async G => (await G.grab(G.M.c.id)).nodes.filter(n => n.kept > 1e12).length);
    check('it is stored with the case', kept === 2, kept);
    await d.locator('li', { hasText: 'A bridge' }).locator('button:text-is("Delete")').click();
    check('deleting takes it out', await until(p, async () => (await d.locator('li').count()) === 1));
    await d.locator('button:text-is("Put it back")').click();
    check('and it can be put back right there', await until(p, async () => (await d.locator('li').count()) === 2));
    await d.locator('button:text-is("Open the investigation")').click();
    check('and from there on to the graph', (await p.evaluate(() => location.hash)) === '#/investigate/graph');
    check('saved list without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
];
await together(jobs, e => check('a part of the test ran to its end', false, e));
await br.close();
close();
done();
