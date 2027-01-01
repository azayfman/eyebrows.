// "Around a place": the layers of the map and the crimes around one spot, in one table. Also the line with all parts of Investigate.
import { serve, browser, context, open, checks, phone, told } from './lib.mjs';
const { check, done } = checks('around');

const day = n => new Date(Date.now() - n * 864e5).toISOString(),
  file = (data, more) => JSON.stringify({ updated: day(0), source: 'Test list', data, ...more }),
  // around 41.88, -87.63: two readers within 5 km and one in another town
  FILES = {
    alpr: file({ brand: ['Maker A'], op: [''], rows: [[41.89, -87.63, 90, 0, 0], [41.9, -87.64, -1, 0, 0], [30, -87, 0, 0, 0]] }), // prettier-ignore
    airports: null, // missing: this list cannot be read
    nofly: file({
      rows: [['1/1', 'VIP', 'Chicago, IL', day(1), day(-1), [{ name: 'Area A', low: [0, 'FT', 'HEI'], high: [3000, 'FT', 'ALT'], times: [], ring: [[-88, 41], [-87, 41], [-87, 42.5], [-88, 42.5], [-88, 41]] }]]], // prettier-ignore
    }),
  };
const srv = await serve(p => {
    const id = /^data\/(\w+)\.json$/.exec(p)?.[1];
    if (id && FILES[id] === null) throw new Error('missing');
    if (id && FILES[id]) return FILES[id];
  }),
  br = await browser(),
  answers = {
    'earthquake.usgs.gov': {
      features: [
        { id: 'a', geometry: { coordinates: [-87.6, 41.5, 5] }, properties: { mag: 2.5, place: 'near Testville', time: Date.now() - 36e5, url: 'https://example.org/q' } }, // prettier-ignore
        { id: 'b', geometry: { coordinates: [-87.6, 42.4, 5] }, properties: { mag: 2.1, place: 'near Oldtown', time: Date.now() - 5 * 36e5, url: 'https://example.org/r' } }, // prettier-ignore
      ],
    },
    // one report about 20 km from the middle of Stockholm
    'polisen.se/api/events': [
      { id: 1, datetime: new Date(Date.now() - 36e5).toISOString().slice(0, 19).replace('T', ' ') + ' +00:00', name: 'Example, Brand, Stockholm', summary: 'Example', url: '/x', type: 'Brand', location: { name: 'Stockholm', gps: '59.5,18.1' } }, // prettier-ignore
    ],
  };

for (const [on, opts] of [
  ['desktop', {}],
  ['phone', phone],
]) {
  const ctx = await context(br, { answers, ...opts }),
    { p, errs } = await open(ctx, srv.base, '#/investigate/around'),
    out = p.locator('.around'),
    row = name => out.locator('tr', { has: p.getByRole('button', { name, exact: true }) }),
    says = async l => (await l.innerText()).replace(/\s+/g, ' ');
  const q = p.getByLabel('Town, address or coordinates');
  await q.fill('41.88, -87.63');
  await q.press('Enter');
  await p.getByText(/lists? of \d+ know something around/).waitFor({ timeout: 90e3 });
  let t = await says(row('License plate readers'));
  check(`${on}: how many there are, how far the nearest is`, /2 within 5 km.*(1\.1|1\.2) km/.test(t), t);
  t = await says(row('Earthquakes'));
  check(`${on}: the newest and the nearest need not be the same`, /2 within 200 km.*42 km.*60 min ago|1 h ago/.test(t), t);
  t = await says(row('Temporary no-fly zones (US)'));
  check(`${on}: inside an area is “right here”`, /1 within 50 km.*Right here/.test(t), t);
  t = await says(out.locator('.noanswer'));
  check(
    `${on}: a list that cannot be read is named and can be asked again`,
    /Airports did not answer/.test(t) && /Try again/.test(t),
    t,
  );
  t = await says(out);
  check(
    `${on}: what has nothing near by is named too, with how far it was looked`,
    /Nothing near by in:.*Active volcanoes \(200 km/.test(t),
    t.slice(-700),
  );
  check(`${on}: and that this proves nothing`, /none found does not mean there are none/.test(t));
  const more = row('License plate readers').getByRole('button', { name: 'License plate readers' });
  await more.click();
  check(
    `${on}: a row opens, keeps the focus and lists the nearest`,
    (await more.getAttribute('aria-expanded')) === 'true' &&
      (await more.evaluate(e => e === document.activeElement)) &&
      (await out.locator('.nearby .hit').count()) === 2,
  );
  await out.locator('.nearby .hit').first().getByRole('button', { name: 'Add' }).click();
  await out.locator('.nearby').getByText('Saved').waitFor();
  await row('Earthquakes').getByRole('button', { name: 'Add' }).click();
  await p.waitForFunction(() => /Saved to your case/.test(globalThis.TOLD.join()));
  const c = await p.evaluate(async () => {
    const { M } = await import(new URL('js/inv/model.js', document.baseURI));
    return { nodes: M.c.nodes.map(n => [n.kind, n.label, n.facts, n.zoomTo]), edges: M.c.edges.map(e => e.label) };
  });
  const place = c.nodes.find(n => /^41\.88/.test(n[1]));
  check(
    `${on}: the number goes into the case with the place, and the nearest ones with their distance`,
    place?.[0] === 'place' &&
      JSON.stringify(place[2]).includes('"2"') &&
      c.nodes.filter(n => n[0] === 'event' && /near (Testville|Oldtown)/.test(n[1])).length === 2 &&
      c.edges.includes('near'),
    c,
  );
  check(
    `${on}: each keeps how near one has to come to see it, as it does from the map`,
    c.nodes.filter(n => /near (Testville|Oldtown)/.test(n[1]) && n[3] === 9).length === 2,
    c.nodes,
  );
  check(`${on}: what was saved is told`, /with 1 number and 2 items/.test(await told(p)), await told(p));
  await q.fill('France');
  await q.press('Enter');
  await p.getByText('is a whole country').waitFor();
  check(`${on}: fits the width`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // what else has that name: the state of Berlin is the same place, the one around New York City is not
  await q.fill('Berlin');
  await q.press('Enter');
  await p.getByText(/around Berlin[:.]/).waitFor();
  check(`${on}: a city is not asked about the area that is the same place`, !(await p.locator('.twins').count()));
  await q.fill('New York');
  await q.press('Enter');
  const twin = p.getByRole('button', { name: 'New York: did you mean the state (United States)?' });
  await twin.waitFor();
  const [low, next] = await Promise.all([twin, p.getByText('How far to look')].map(l => l.boundingBox()));
  check(
    `${on}: another place of the name is said to be a state, and lies over nothing`,
    low.y + low.height <= next.y + 1 || low.x >= next.x + next.width || low.x + low.width <= next.x,
    [low, next],
  );
  // where little happens, the police and fire services are asked about a wider circle, and that one is told
  await q.fill('59.33, 18.07');
  await q.press('Enter');
  await row('Emergency calls').waitFor({ timeout: 90e3 });
  t = await says(row('Emergency calls'));
  check(`${on}: the circle is the one that was really searched`, /1 within 60 km.*19(\.\d)? km/.test(t), t);
  const words = await p.evaluate(async () => {
    const { circleWords } = await import(new URL('js/inv/around.js', document.baseURI).href);
    return [{ km: 5 }, { km: 1, circles: [60] }, { km: 1, circles: [1, 50] }, { km: 0 }].map(r => circleWords(r, k => `${k} km`));
  });
  check(
    `${on}: with two circles both are told`,
    words.join('|') === 'within 5 km|within 60 km|within 1 km, or 50 km where little happens|at this place',
    words,
  );

  /* ---- the line with the parts ---- */
  const bar = p.locator('.tabbar'),
    width = () => bar.evaluate(e => [e.firstChild.scrollWidth <= e.clientWidth, e.querySelectorAll('button').length]);
  const [fits, buttons] = await width();
  check(
    `${on}: all parts are in sight or in a menu, nothing is cut off`,
    fits && (on === 'phone' ? buttons === 1 : buttons > 6),
    [fits, buttons],
  );
  if (on === 'desktop') {
    await bar.getByRole('button', { name: 'Ships and aircraft' }).click();
    t = await says(p.locator('.menu'));
    check('a group opens as a menu with plain names and the words of the trade', /^Ships ?Marint Aircraft ?Airint$/.test(t), t);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => location.hash === '#/investigate/airint');
    await bar.locator('[aria-current=page]', { hasText: 'Aircraft' }).waitFor(); // the address changes first, then the screen
    t = await says(bar.locator('[aria-current=page]'));
    check('the part that is open is named on its group', t === 'Aircraft Ships and aircraft', t);
    await p.evaluate(() => document.activeElement.blur());
    await p.setViewportSize({ width: 1900, height: 900 });
    await bar.getByRole('tab', { name: 'Companies' }).waitFor();
    check('a line that is drawn anew leaves the keyboard where it was', await p.evaluate(() => document.activeElement === document.body)); // prettier-ignore
    check('on a wide screen every part has its own tab', (await bar.getByRole('tab').count()) === 15 && (await width())[0]);
    await bar.getByRole('tab', { name: 'Companies' }).click();
    await p.waitForFunction(() => location.hash === '#/investigate/corporate');
    check('and the open one is marked', (await bar.getByRole('tab', { selected: true }).innerText()).startsWith('Companies'));
  } else {
    await bar.getByRole('button').click();
    t = await says(p.locator('.menu'));
    check(
      'on a phone one menu holds all parts, in groups',
      /People and companies.*Companies.*Places.*Around a place.*Tools/.test(t),
      t,
    );
    await p.getByRole('menuitem', { name: /^Companies/ }).click();
    await p.waitForFunction(() => location.hash === '#/investigate/corporate');
    await bar.getByText('Companies').waitFor();
    check('and then says which one is open', /^Companies/.test(await says(bar)), await says(bar));
  }
  await p.getByRole('tab', { name: 'Crypto wallet' }).waitFor();
  check(
    `${on}: every search of a part is in sight`,
    await p.evaluate(() =>
      [...document.querySelectorAll('.desk .panel .tabs')].every(
        t =>
          t.scrollWidth <= t.clientWidth &&
          [...t.children].every(b => b.getBoundingClientRect().right <= t.getBoundingClientRect().right + 1),
      ),
    ),
  );
  check(`${on}: no page errors`, !errs.filter(e => !/missing .*airports/.test(e)).length, errs);
  await ctx.close();
}

/* ---- to the map, which has not been open before ---- */
{
  const airport = (name, code, latitude, longitude) => ({ name, iata_code: code, latitude, longitude, country_name: 'Land' }),
    ctx = await context(br, {
      answers: {
        ...answers,
        'v0/callsign/XT123': {
          response: {
            flightroute: {
              callsign_iata: 'XT123',
              callsign_icao: 'XTA123',
              airline: { name: 'Test Air', iata: 'XT', icao: 'XTA', country: 'Land' },
              origin: airport('First Airport', 'AAA', 10, 20),
              destination: airport('Second Airport', 'BBB', 30, 40),
            },
          },
        },
      },
    }),
    chosen = p =>
      p.evaluate(async () => {
        const S = (await import(new URL('js/map/map.js', document.baseURI))).worldView(),
          line = S.map.getSource('track')?.serialize().data.features[0]?.geometry.coordinates[0];
        return { title: S.sel?.title, on: [...S.on], from: line?.[0], to: line?.at(-1), points: line?.length };
      }),
    until = async (p, ok) => {
      let c;
      for (let i = 0; i < 60; i++) {
        c = await chosen(p);
        if (ok(c)) break;
        await p.waitForTimeout(500);
      }
      await p.waitForTimeout(1500); // a section that opens late must not take it away again
      return chosen(p);
    };
  const { p } = await open(ctx, srv.base, '#/investigate/airint');
  await p.getByRole('tab', { name: 'Flight number' }).click();
  await p.getByLabel('Flight number', { exact: true }).fill('XT123');
  await p.getByLabel('Flight number', { exact: true }).press('Enter');
  await p.getByRole('button', { name: 'Show on the map' }).click();
  let c = await until(p, c => c.points);
  check(
    'a flight is drawn on a map that was not open yet, from one airport to the other',
    c.title === 'XT123' && c.from?.map(Math.round).join() === '20,10' && c.to?.map(Math.round).join() === '40,30' && c.points > 2,
    c,
  );
  await p.close();
  const q = (await open(ctx, srv.base, '#/investigate/around')).p;
  await q.getByLabel('Town, address or coordinates').fill('41.88, -87.63');
  await q.getByLabel('Town, address or coordinates').press('Enter');
  await q.getByText(/lists? of \d+ know something around/).waitFor({ timeout: 90e3 });
  await q
    .locator('.around tr', { has: q.getByRole('button', { name: 'Temporary no-fly zones (US)' }) })
    .getByRole('button', { name: 'Show on the map' })
    .click();
  c = await until(q, c => c.title && c.on.includes('nofly'));
  check('a list opens on the map at the place, with its layer switched on', /^41\.88/.test(c.title) && c.on.includes('nofly'), c);
  const seen = await q.evaluate(async () => {
    const { map } = (await import(new URL('js/map/map.js', document.baseURI))).worldView();
    if (map.isMoving()) await map.once('moveend');
    const at = map.getCenter();
    return [map.getZoom(), at.lat, at.lng];
  });
  check(
    'and the map that was built just now shows that place, not the whole globe',
    seen[0] > 6 && Math.abs(seen[1] - 41.88) < 1 && Math.abs(seen[2] + 87.63) < 1,
    seen,
  );

  /* ---- what is right here, and what is on the other side of the earth ---- */
  const odd = await q.evaluate(async () => {
    const { gap } = await import(new URL('js/inv/around.js', document.baseURI)),
      area = (...rings) => ({ type: 'Polygon', coordinates: rings }),
      box = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]], // prettier-ignore
      AREAS = {
        // as the US weather service draws the sea around the western Aleutians
        'over the date line': area([[-176, 50], [178, 50], [178, 53], [-176, 53], [-176, 50]]), // prettier-ignore
        Arizona: area(box(-112, 33, -110, 35)),
        'with a hole': area(box(0, 0, 10, 10), box(4, 4, 6, 6)),
        Antarctica: area([[-180, -70], [-90, -72], [0, -69], [90, -66], [180, -70], [180, -90], [-180, -90], [-180, -70]]), // prettier-ignore
        'around the north pole': area([[0, 80], [90, 80], [180, 80], [-90, 80], [0, 80]]), // prettier-ignore
        'the whole earth': area(box(-180, -90, 180, 90)),
      },
      PLACES = {
        London: [51.5, -0.13],
        Berlin: [52.5, 13.4],
        Oslo: [59.9, 10.7],
        Kabul: [34.5, 69.2],
        Tashkent: [41.3, 69.2],
        Adak: [51.9, -176.6],
        'Buldir Island': [52.35, 178.9], // on the other side of the date line
        Phoenix: [34, -111],
        'in the hole': [5, 5],
        'next to it': [2, 2],
        'South Pole Station': [-89, 30],
        'on the ice': [85, 30],
      },
      out = {};
    for (const [a, g] of Object.entries(AREAS))
      out[a] = Object.entries(PLACES)
        .filter(([, at]) => gap(g, ...at) === 0)
        .map(x => x[0])
        .join();
    return out;
  });
  check(
    'only what lies in an area is “right here”, also when the area is over the date line or around a pole',
    odd['over the date line'] === 'Adak,Buldir Island' &&
      odd.Arizona === 'Phoenix' &&
      odd['with a hole'] === 'next to it' &&
      odd.Antarctica === 'South Pole Station' &&
      odd['around the north pole'] === 'on the ice' &&
      odd['the whole earth'].split(',').length === 12,
    odd,
  );

  /* ---- what the nearest ones say when they go into a case ---- */
  const kept = await q.evaluate(async () => {
    const { look, found } = await import(new URL('js/inv/around.js', document.baseURI)),
      r = await look({ name: 'Here', lat: 41.88, lon: -87.63 }, { ids: ['nofly'] });
    return (await found(r, () => 3)).items;
  });
  check(
    'the time of a no-fly zone goes into the case in words, and in world time',
    kept.length === 1 &&
      /^20\d\d-\d\d-\d\d(?: \d\d:\d\d UTC)? to 20\d\d-/.test(kept[0].facts.Time) &&
      !/object|<div/.test(JSON.stringify(kept)),
    kept,
  );
  await ctx.close();
}
await br.close();
srv.close();
done();
