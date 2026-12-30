// What the map's layers make of their sources: right places, right times, and a word about what is missing.
import { checks, serve, browser, context, open } from './lib.mjs';

const { check, done } = checks('map data');
const { base, close } = await serve();
const br = await browser();
const now = Date.now(),
  iso = ms => new Date(ms).toISOString(),
  bare = ms => iso(ms).slice(0, 19), // UTC without saying so, as GDACS writes it
  H = 36e5;
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
const event = (id, level, toHours, more = {}) => ({
  geometry: { type: 'Point', coordinates: [100, 10] },
  properties: {
    eventtype: 'FL',
    eventid: id,
    name: 'Flood ' + id,
    alertlevel: level,
    iscurrent: 'false',
    fromdate: bare(now - 400 * H),
    todate: bare(now + toHours * H),
    datemodified: bare(now - 13 * H),
    country: 'X',
    ...more,
  },
});
const warn = (id, areaDesc, geometry) => ({
  geometry,
  properties: {
    id: 'urn:oid:2.49.0.1.840.0.' + id,
    areaDesc,
    event: 'Gale Warning',
    severity: 'Moderate',
    expires: iso(now + H),
  },
});
const box = {
  type: 'Polygon',
  coordinates: [
    [
      [-100, 40],
      [-99, 40],
      [-99, 41],
      [-100, 40],
    ],
  ],
};
const wb = (id, a3, value) => ({ country: { id }, countryiso3code: a3, date: '2024', value });
const plan = (id, name, codes, sum = 5e6) => ({
  id,
  planVersion: { name },
  locations: codes.map(iso3 => ({ iso3, name: iso3 })),
  revisedRequirements: sum,
  origRequirements: sum,
  years: [{ year: '2026' }],
});
const asked = [],
  pics = {
    ask: [],
    list: [],
    photos: [{ id: 'S2X', bbox: [1, 1, 3, 3], properties: { datetime: iso(now - 72 * H), 'eo:cloud_cover': 3 } }],
  };
const answers = {
  'mosaic/register': (url, r) => (pics.ask.push(JSON.parse(r.postData())), J({ searchid: 'abc123' })),
  'stac/v1/search': url => {
    pics.list.push(Object.fromEntries(new URL(url).searchParams));
    return pics.photos ? J({ features: pics.photos }) : { status: 503, body: '' };
  },
  'eventlist=EQ;TC': () => J({ features: [event(1, 'Red', -20), event(2, 'Orange', -200), event(3, 'Orange', 48)] }),
  EVENTS4APP: () => J({ features: [event(3, 'Orange', 48), event(4, 'Green', -1)] }),
  diseaseoutbreaknews: url => {
    asked.push(url);
    return J({
      value: [
        ['Ebola disease - Democratic Republic of the Congo', 1],
        ['Cholera - Nigeria and South Sudan', 2],
        ['Measles - Somalia, Romania', 3],
        ['Mpox - Global', 4],
      ].map(([Title, d]) => ({
        Title,
        PublicationDate: iso(now - d * 24 * H),
        ItemDefaultUrl: '/x' + d,
        DonId: 'D' + d,
        Summary: '<p>Hello</p>',
      })),
    });
  },
  'api.worldbank.org': () =>
    J([
      { page: 1 },
      [wb('1W', 'WLD', 8.2e9), wb('1A', 'ARB', 4e8), wb('FR', 'FRA', 6.8e7), wb('XK', 'XKX', 1.6e6), wb('DE', 'DEU', 8.3e7)],
    ]),
  'goadmin.ifrc.org': () =>
    J({
      results: [
        {
          name: 'Kenya floods',
          amount_requested: '3000000',
          amount_funded: '1200000',
          country: { iso: 'KE', name: 'Kenya' },
          end_date: '2099-01-01',
        },
        { name: 'Two countries', amount_requested: '1000', amount_funded: '0', country: null, end_date: '2099-01-01' },
      ],
    }),
  'hpc.tools': url =>
    J({
      data: url.endsWith(String(new Date().getFullYear()))
        ? [plan(1, 'Sudan emergency', ['TCD', 'EGY']), plan(2, 'Chad plan', ['TCD'])]
        : [plan(3, 'Older plan', ['HTI'])],
    }),
  'api.weather.gov': () =>
    J({
      features: [
        warn('a.1', 'Here', box),
        warn('b.1', 'Lake Erie', null),
        warn('c.1', 'Named only', null),
        warn('d.1', 'Nowhere', null),
      ],
    }),
  NWS_Watches: () =>
    J({
      features: [
        { geometry: box, properties: { Uid: 'b.1', Affected: 'x' } },
        { geometry: box, properties: { Uid: 'z', Affected: 'Named only' } },
      ],
    }),
  'sensor.community': () =>
    J([
      {
        id: 1,
        location: { latitude: '50', longitude: '10', country: 'DE' },
        sensor: { id: 7 },
        sensordatavalues: [{ value_type: 'P2', value: '260' }],
      },
    ]),
  'ioda.inetintel': url => {
    asked.push(url);
    return J({ data: [{ entity: { code: 'IR', name: 'Iran' }, scores: { overall: 900 } }] });
  },
  'open-meteo.com': url => {
    asked.push(url);
    const q = new URL(url).searchParams;
    return J(
      q
        .get('latitude')
        .split(',')
        .map(() => ({ current: { time: '2026-12-30T10:00', wind_speed_10m: 9, wind_direction_10m: 90, wind_gusts_10m: 12 } })),
    );
  },
  overpass: (url, req) => {
    asked.push(decodeURIComponent(req.postData()));
    return J({
      elements: Array.from({ length: 3 }, (_, i) => ({
        type: 'node',
        id: i + 1,
        lat: 40,
        lon: -99 + i / 100,
        tags: { 'surveillance:type': 'camera', manufacturer: 'Flock Safety' },
      })),
    });
  },
};
const ctx = await context(br, { answers });
const { p, errs } = await open(ctx, base, '#/map/world');
/* The modules of the map, inside the page. */
const mods = await p.evaluateHandle(async () => {
  const load = n => import(new URL('js/' + n, document.baseURI).href),
    [layers, names, feed, net] = await Promise.all(['map/layers.js', 'map/names.js', 'map/feed.js', 'core/net.js'].map(load));
  const all = async id => {
    const d = await layers.LAYERS[id].load();
    return {
      n: d.n,
      left: d.left,
      part: d.part,
      note: d.note,
      asOf: d.asOf,
      items: Array.from({ length: d.n }, (_, i) => d.get(i)),
    };
  };
  return { ...layers, ...names, ...feed, ...net, all, load };
});
const inPage = f => p.evaluate(f, mods);
try {
  await p.waitForSelector('.lay', { state: 'attached' });
} catch {
  /* the checks below will say so */
}

/* right countries */
const who = await inPage(async m => (await m.all('who')).items.map(x => x.title).sort());
check(
  'an outbreak is only put on the countries it names',
  who.join() === ['Democratic Republic of the Congo', 'Nigeria', 'Romania', 'Somalia', 'South Sudan'].join(),
  who,
);
const who2 = await inPage(async m => {
  const d = await m.all('who');
  return [d.left, (await m.FEEDS.who()).map(x => x.title + '|' + x.cc)];
});
check('an outbreak notice without a country is counted as such', who2[0] === 1, who2[0]);
check(
  'the outbreak feed has one entry for each notice',
  who2[1].length === 4 && /Nigeria,South Sudan$/.test(who2[1][1]),
  who2[1],
);
check('the WHO question is asked once and shared', asked.filter(u => /diseaseoutbreak/.test(u)).length === 1);
const words = await inPage(async m => {
  const b = await (await m.load('core/geo.js')).byCode(),
    f = t =>
      m
        .countriesIn(t, b)
        .map(c => c.a2)
        .join();
  return [
    f('Papua New Guinea'),
    f('Niger and Nigeria'),
    f('South Korea; Guinea-Bissau'),
    f('Dominican Republic'),
    f('Omanyte in Romania'),
  ];
});
check('country names inside other names are not mistaken', words.join(' ') === 'PG NE,NG KR,GW DO RO', words);

/* disasters */
const dis = await inPage(async m => {
  const d = await m.all('gdacs');
  return [d.items.map(x => x.title).sort(), d.items[0].at, (await m.FEEDS.gdacs()).map(x => x.level)];
});
check('disaster alerts leave out what ended long ago', dis[0].join() === 'Flood 1,Flood 3,Flood 4', dis[0]);
check('disaster times are read as UTC', Math.abs(dis[1] - (now - 13 * H)) < 2000, (dis[1] - now) / H);
check('the news list has only the serious disasters', dis[2].length === 2 && !dis[2].includes('Green'), dis[2]);

/* pictures of the last days */
const near = (id, lat = 2, lon = 2) =>
    p.evaluate(
      async ([m, id, lat, lon]) => {
        const c = { lat, lng: lon, wrap: () => c },
          d = await m.LAYERS[id].view.load({ getCenter: () => c }, 11, {});
        return JSON.parse(JSON.stringify(d));
      },
      [mods, id, lat, lon],
    ),
  wants = q => q.filter.args.map(a => `${a.args[0].property} ${a.op} ${a.args[1]}`);
{
  const d = await near('fresh'),
    [q] = pics.ask,
    [l] = pics.list;
  check(
    'the newest clear photos are asked for',
    q.collections.join() === 'sentinel-2-l2a' && wants(q).includes('eo:cloud_cover <= 15') && q.sortby[0].direction === 'desc',
    q,
  );
  check(
    'and drawn from close up, with the day they were taken',
    /mosaic\/abc123\/tiles\/.*\{z\}\/\{x\}\/\{y\}@[12]x\?collection=sentinel-2-l2a&/.test(d.tiles[0]) &&
      d.minzoom === 9 &&
      d.text === new Date(now - 72 * H).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) &&
      /Copernicus Sentinel/.test(d.attribution),
    d,
  );
  check('the day is that of a clear photo here', /"lte":15/.test(l.query) && /\[2,2\]/.test(l.intersects) && l.limit === '1', l);
  pics.photos = [];
  check('a place without a clear photo is told', /None in 120 days/.test((await near('fresh', 5)).text));
  pics.photos = null;
  const r = await near('radar', 6);
  check(
    'radar does not mind clouds, and shows without a date if the list fails',
    pics.ask[1].collections.join() === 'sentinel-1-rtc' &&
      !wants(pics.ask[1]).some(w => /cloud/.test(w)) &&
      r.text === 'Date not known',
    [pics.ask[1], r.text],
  );
  await near('fresh', 7);
  check('the map of all pictures is asked for once', pics.ask.length === 2, pics.ask.length);
}

/* country colours */
const pop = await inPage(async m => {
  const v = await m.MEASURES.find(x => x.id === 'SP.POP.TOTL').load();
  return [[...v], v.years];
});
check(
  'World Bank regions and the world are not countries',
  pop[0]
    .map(x => x[0])
    .sort()
    .join() === 'DEU,FRA,XK',
  pop[0],
);
check('a measure says which year it is from', pop[1] === '2024', pop[1]);

/* aid */
const aid = await inPage(async m => [await m.all('ifrc'), await m.all('hpc')]);
check(
  'Red Cross amounts are in one currency',
  /1\.2M of 3M CHF/.test(aid[0].items[0].text) && !aid[0].items[0].text.includes('$'),
  aid[0].items[0].text,
);
check('an appeal without a country is counted', aid[0].left === 1);
const chad = aid[1].items.find(x => x.title === 'Chad'),
  facts = chad?.facts.map(f => f.join(': ')).join('; ');
check(
  'every aid plan of a country is listed, shared ones too',
  /Sudan emergency.*shared by 2 countries.*Chad plan/.test(facts),
  facts,
);
check(
  'early in a year the plans of the year before are added',
  aid[1].items.some(x => x.title === 'Haiti') && / and /.test(aid[1].note),
  aid[1].note,
);

/* warnings */
const storm = await inPage(m => m.all('storms'));
check('warnings that only name an area get its outline', storm.n === 3 && storm.left === 1, [storm.n, storm.left]);

/* sensors */
const air = await inPage(m => m.all('air'));
check(
  'very dirty air is called hazardous',
  /hazardous/.test(air.items[0]?.sub) && air.items[0].text.includes('average of a full day'),
  air.items[0],
);
const rest = await inPage(async m => {
  const orig = m.LAYERS;
  const rad = await m.all('rad'),
    mil = await m.all('mil'),
    fires = await m.all('fires'),
    gdelt = await m.all('gdelt'),
    surv = await m.all('surv'),
    plants = await m.all('plants'),
    s = await m.snap('fires');
  return {
    layers: Object.keys(orig).length,
    alike: Object.values(m.LAYERS).flatMap((a, i, l) =>
      l
        .slice(i + 1)
        .filter(b => {
          const at = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)),
            [x, y] = [a.color, b.color].map(c => (c ? at(c) : [NaN]));
          return Math.hypot(...x.map((v, k) => v - y[k])) < 13;
        })
        .map(b => `${a.name} and ${b.name}`),
    ),
    rad: rad.items.map(x => x.sub),
    mil: mil.items.map(x => x.facts.find(f => f[0] === 'Height')[1]),
    fireAges: fires.items.map(x => Date.parse(s.updated) - Date.parse(x.at)),
    kinds: [...new Set(gdelt.items.map(x => x.kind))],
    gdelt: gdelt.items[0],
    survNote: surv.note || '',
    noalpr: !!(await m.snap('surv')).data.noalpr,
    plants: [...new Set(plants.items.map(x => x.facts.find(f => f[0] === 'Data from')?.[1]))],
    plantsNote: plants.note,
  };
});
check(
  'fires shown are from the 24 hours before the copy',
  rest.fireAges.length > 100 && rest.fireAges.every(a => a <= 864e5),
  Math.max(...rest.fireAges) / H,
);
check(
  'news events are not told as facts',
  rest.kinds.length && rest.kinds.every(k => /^(Protest|Possible .+)$/.test(k)) && /not confirmed/.test(rest.gdelt.sub),
  rest.kinds,
);
check('camera totals say so when plate readers are in them', rest.noalpr || /plate readers/.test(rest.survNote), rest.survNote);
check('no two layers look the same', !rest.alike.length, rest.alike);
check(
  'every power plant says whether it is known now or only from an old list',
  rest.plants.length === 2 && rest.plants.some(x => /list from 2021/.test(x)) && rest.plants.some(x => /OpenStreetMap/.test(x)),
  rest.plants,
);
check(
  'the note on power plants counts those only in the old list',
  /only in a list from 2021/.test(rest.plantsNote),
  rest.plantsNote,
);
check(
  'every unit of radiation is shown as measured',
  rest.rad.every(s => /µSv an hour$|counts a minute$/.test(s)),
);

/* aircraft from made-up rows */
const mil = await (async () => {
  const c2 = await context(br, {
      answers: {
        'relay.test': () =>
          J({
            ac: [
              { hex: 'a1', lat: 1, lon: 2, gs: 300 },
              { hex: 'a2', lat: 1, lon: 2, alt_baro: 'ground' },
              { hex: 'a3', lat: 1, lon: 2, alt_baro: 0, track: 90 },
            ],
          }),
      },
    }),
    pg = await c2.newPage();
  await c2.addInitScript(() => localStorage.setItem('hb.relay', JSON.stringify('https://relay.test/')));
  await pg.goto(base + '#/astro');
  const r = await pg.evaluate(async () => {
    const { LAYERS } = await import(new URL('js/map/layers.js', document.baseURI).href),
      d = await LAYERS.mil.load();
    return Array.from({ length: d.n }, (_, i) =>
      d
        .get(i)
        .facts.filter(f => /Height|Heading|Speed/.test(f[0]))
        .map(f => f[1])
        .join(','),
    );
  });
  await c2.close();
  return r;
})();
check('an aircraft with no height sent is not put on the ground', mil[0] === 'Not sent,300 knots,Not sent', mil);
check('an aircraft on the ground is', mil[1]?.startsWith('On the ground'), mil);

/* outages: an answer of our own */
await inPage(m => m.all('outages'));
check(
  'outage questions carry a mark of this site, so that a cached answer for another site is not used',
  asked.some(u => /ioda/.test(u) && /&for=\w+/.test(u)),
);

/* wind across the date line */
const wind = await inPage(async m => {
  const b = (w, e) => ({
      getWest: () => w,
      getEast: () => e,
      getNorth: () => -10,
      getSouth: () => -25,
      getCenter: () => ({ lat: -17, lng: (w + e) / 2 }),
    }),
    o = { signal: new AbortController().signal };
  const d = await m.LAYERS.wind.view.load(b(170, 187), 5, o);
  await m.LAYERS.wind.view.load(b(170.2, 187.2), 5, o);
  return { n: d.n, east: [...d.lon].filter(x => x < -170).length, lon: [...d.lon] };
});
const gusts = asked.filter(u => /open-meteo.*wind_gusts/.test(u) && /latitude=-\d+\.\d+(%2C|,)/.test(u));
check('wind is asked for on both sides of the date line', wind.east > 0 && wind.lon.every(x => x >= -180 && x <= 180), wind);
check('a small move asks for no wind it already has', gusts.length === 1, gusts.length);

/* OpenStreetMap */
const osm = await inPage(async m => {
  const b = { getWest: () => -100, getEast: () => -98, getNorth: () => 41, getSouth: () => 39 },
    o = { signal: new AbortController().signal },
    d = await m.LAYERS.flockother.view.load(b, 12, o),
    c = t => m.osmCam({ type: 'node', id: 5, lat: 1, lon: 1, tags: t });
  return {
    server: (await m.overpass('x', o)).server,
    n: d.n,
    title: d.get(0).title,
    old: c({
      'removed:man_made': 'surveillance',
      'surveillance:type': 'ALPR',
      manufacturer: 'Flock',
      operator: 'City',
      ref: '12',
      end_date: '2025',
    }),
    plan: c({ 'proposed:man_made': 'surveillance', 'proposed:surveillance:type': 'ALPR' }).title,
    gun: c({ man_made: 'surveillance', 'surveillance:type': 'gunshot_detector', manufacturer: 'ShotSpotter' }).title,
  };
});
const q = asked.filter(t => /Flock/.test(t)).at(-1) || '';
check('other Flock equipment only asks for things made by Flock', /"manufacturer"~"Flock"/.test(q) && !/gunshot/.test(q), q);
check('a Flock camera is named as one', osm.title === 'Flock video camera', osm.title);
check(
  'a removed reader says so, with its details',
  /\(removed\)/.test(osm.old.title) &&
    osm.old.facts.some(f => f[0] === 'Until' && f[1] === '2025') &&
    osm.old.facts.some(f => f[1] === '12'),
  osm.old,
);
check('a planned reader says so', /\(planned\)/.test(osm.plan), osm.plan);
check('a detector by somebody else is not called Flock', !/Flock/.test(osm.gun), osm.gun);
check('it is known which server answered', /^[\w.-]+$/.test(osm.server || ''), osm.server);

/* names and colours */
const names = await inPage(m => [
  ['Flock', 'Flock Group Inc.', 'Motorola', 'unknown', 'ACME Ltd.', 'Raytheon', ''].map(m.maker),
  m.countNames([{ a: 'City Police' }, { a: 'CITY POLICE' }, { a: 'City Police' }, { a: 'Other' }], r => r.a),
  Object.values(m.LAYERS).map(l => l.color.toLowerCase()),
  Object.values(m.LAYERS)
    .filter(l => /^(air|drought|storms|gdacs|gdelt)$/.test(l.id) && !l.key)
    .map(l => l.id),
  Object.values(m.LAYERS)
    .filter(l => /goes|himawari|outages|launches|aurora|ships/.test(l.id) && !l.every)
    .map(l => l.id),
]);
check(
  'one spelling for each maker',
  names[0].join() === 'Flock Safety,Flock Safety,Motorola Solutions,,ACME,RTX (Raytheon),',
  names[0],
);
check('operators are counted whatever their capitals', JSON.stringify(names[1]) === '[["City Police",3],["Other",1]]', names[1]);
check(
  'no two layers share a colour',
  new Set(names[2]).size === names[2].length,
  names[2].filter((c, i, a) => a.indexOf(c) !== i),
);
check('layers coloured by value have a key', !names[3].length, names[3]);
check('live layers are refreshed', !names[4].length, names[4]);

/* small sums */
const sums = await p.evaluate(async () => {
  const at = n => import(new URL('js/map/' + n, document.baseURI).href),
    [m, b] = [await at('measure.js'), await at('boards.js')];
  return {
    area: m.areaOf([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]),
    line: m.areaOf([
      [179, 0],
      [-179, 0],
      [-179, 1],
      [179, 1],
    ]),
    north: m.heading([10, 50], [10, 51]),
    west: m.heading([10, 0], [9, 0]),
    v4: b.v4size(['10.0.0.0/8', '10.1.0.0/16', '11.0.0.0/24', '11.0.0.0/24']),
  };
});
check('the area of one degree square at the equator', Math.abs(sums.area - 12364) < 15, sums.area);
check('an area across the date line', Math.abs(sums.line - 2 * sums.area) < 20, sums.line);
check('directions', Math.round(sums.north) === 0 && Math.round(sums.west) === 270, sums);
check('address blocks inside others count once', sums.v4 === 2 ** 24 + 256, sums.v4);

check('no errors on the page', !errs.length, errs);
await br.close();
close();
done();
