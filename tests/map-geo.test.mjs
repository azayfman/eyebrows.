// Which country a spot is in, disputed land, the search for places larger than a town, the ruler, and what the map gives to a case.
import fs from 'node:fs/promises';
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('map-geo'),
  s = await serve(),
  b = await browser(),
  // OpenStreetMap's search, as it answers for a park: extent is west, north, east, south
  c = await context(b, {
    answers: {
      'q=Example%20Tower': {
        // the same park twice, some hundred metres apart, and one of that name in the next town
        features: [
          [-88.3, 36.3, 'Paris'],
          [-88.301, 36.302, 'Paris'],
          [-88.35, 36.35, 'Nextville'],
        ].map(([x, y, city]) => ({
          geometry: { coordinates: [x, y] },
          properties: { name: 'Example Tower Park', city, state: 'Tennessee', country: 'United States', countrycode: 'US' },
        })),
      },
      'photon.komoot.io': {
        features: [
          {
            geometry: { coordinates: [-110.55, 44.6] },
            properties: {
              name: 'Example Valley Park',
              country: 'United States',
              state: 'Wyoming',
              countrycode: 'US',
              type: 'other',
              extent: [-111.15, 45.11, -109.82, 44.13],
            },
          },
        ],
      },
    },
  }),
  { p, errs } = await open(c, s.base + '#/map/world');

/* ---- which country ---- */
const early = await p.evaluate(async () => {
  // a page of its own, on which only the outlines have been loaded
  const g = await import(new URL('js/core/geo.js?alone', document.baseURI).href);
  await g.countries();
  return [g.countryAt(48.85, 2.35)?.n, g.countryAt(30, -40)?.n];
});
check('it also works before the cities have arrived', early[0] === 'France' && !early[1], early);
const lands = await p.evaluate(async () => {
  const g = await import(new URL('js/core/geo.js', document.baseURI).href);
  await g.borders();
  const spot = (la, lo) => {
    const x = g.countryAt(la, lo);
    return x ? [x.n, x.say || ''].filter(Boolean).join('. ') : '';
  };
  const wrong = (await g.cities()).filter(([, cc, , la, lo]) => {
    const x = g.countryAt(la, lo);
    return !x || (x.a2 !== cc && x.a2 !== '-99' && !/^(GP|MQ|RE|GF|YT|BQ|SJ|CX|CC|TK)$/.test(cc));
  });
  const out = Object.fromEntries(
    Object.entries({
      Manhattan: [40.7831, -73.9712],
      Lagos: [6.45, 3.39],
      Stockholm: [59.3293, 18.0686],
      'El Paso': [31.7587, -106.4869],
      Juárez: [31.72, -106.46],
      Detroit: [42.3314, -83.0458],
      Windsor: [42.3, -83.02],
      // close to a border, with a larger city on the other side of it
      Shenzhen: [22.544, 114.08],
      Gangxia: [22.541, 114.0596],
      'Shenzhen, beside the river': [22.532, 114.1135],
      'Hong Kong, across from there': [22.532, 114.117],
      'Sheung Shui': [22.501, 114.128],
      Kousséri: [12.078, 15.0306],
      "N'Djamena": [12.107, 15.044],
      Aflao: [6.119, 1.19],
      Lomé: [6.13, 1.222],
      Macau: [22.19, 113.54],
      "St Peter's Square": [41.9022, 12.4568],
      Trastevere: [41.889, 12.469],
      Malé: [4.1755, 73.5093],
      'an atoll of the Maldives': [1.9, 73.55],
      // in the middle of cities at a border, some hundred metres from it
      'downtown Brownsville': [25.9017, -97.4975],
      'the west of Brownsville': [25.91, -97.5148],
      'the north of Laredo': [27.5195, -99.5131],
      'the south of El Paso': [31.7545, -106.4845],
      'Renaissance Center, Detroit': [42.3293, -83.0398],
      'Belle Isle': [42.34, -82.985],
      'the middle of Heihe': [50.2445, 127.515],
      Gongbei: [22.223, 113.548],
      Hengqin: [22.125, 113.5],
      Taipa: [22.155, 113.557],
      'Eleftheria Square, Nicosia': [35.1697, 33.3613],
      'the north of Nicosia': [35.19, 33.362],
      'Saint-Louis': [16.0264, -16.504],
      'the south of Móng Cái': [21.5097, 107.9922],
      'Foz do Iguaçu': [-25.5478, -54.5882],
      'the west of Asunción': [-25.304, -57.6669],
      // pieces of a country inside another one
      'Baarle-Hertog': [51.4358, 4.9268],
      Llívia: [42.4645, 1.9805],
      Campione: [45.969, 8.972],
      Büsingen: [47.697, 8.69],
      'Aqaba, across from Egypt': [29.45, 34.975],
      // beside a line that divides a disputed area, or runs along one
      'the Old City of Jerusalem': [31.778, 35.232],
      'the Knesset': [31.7767, 35.2053],
      Chonhar: [46.03, 34.55],
      'the bay west of Armyansk': [45.9, 33.66],
      // towns beside a disputed area, and in it
      Adler: [43.43, 39.92],
      'La Línea': [36.168, -5.348],
      Gibraltar: [36.14, -5.353],
      Gagra: [43.28, 40.27],
      Yalta: [44.4952, 34.1663],
      Laayoune: [27.1536, -13.2033],
      'New York, 40 km out': [40.3, -73.4],
      'middle of the Atlantic': [30, -40],
    }).map(([k, v]) => [k, spot(...v)]),
  );
  return { ...out, wrong: wrong.slice(0, 9).map(c => c.slice(0, 2).join()) };
});
for (const [k, v] of Object.entries({
  Manhattan: 'United States',
  Lagos: 'Nigeria',
  Stockholm: 'Sweden',
  'El Paso': 'United States',
  Juárez: 'Mexico',
  Detroit: 'United States',
  Windsor: 'Canada',
  Shenzhen: 'China',
  Gangxia: 'China',
  'Shenzhen, beside the river': 'China',
  'Hong Kong, across from there': 'Hong Kong',
  'Sheung Shui': 'Hong Kong',
  Kousséri: 'Cameroon',
  "N'Djamena": 'Chad',
  Aflao: 'Ghana',
  Lomé: 'Togo',
  Macau: 'Macao',
  "St Peter's Square": 'Vatican',
  Trastevere: 'Italy',
  Malé: 'Maldives',
  'an atoll of the Maldives': 'Maldives',
  'downtown Brownsville': 'United States',
  'the west of Brownsville': 'United States',
  'the north of Laredo': 'United States',
  'the south of El Paso': 'United States',
  'Renaissance Center, Detroit': 'United States',
  'Belle Isle': 'United States',
  'the middle of Heihe': 'China',
  Gongbei: 'China',
  Hengqin: 'China',
  Taipa: 'Macao',
  'Eleftheria Square, Nicosia': 'Cyprus',
  'the north of Nicosia': 'Northern Cyprus',
  'Saint-Louis': 'Senegal',
  'the south of Móng Cái': 'Vietnam',
  'Foz do Iguaçu': 'Brazil',
  'the west of Asunción': 'Paraguay',
  'Baarle-Hertog': 'Belgium',
  Llívia: 'Spain',
  Campione: 'Italy',
  Büsingen: 'Germany',
  'Aqaba, across from Egypt': 'Jordan',
  'the Old City of Jerusalem': 'East Jerusalem (claimed by',
  'the Knesset': 'Israel',
  Chonhar: 'Ukraine',
  'the bay west of Armyansk': 'Crimea (claimed by Russia and Ukraine)',
  Adler: 'Russia',
  'La Línea': 'Spain',
  Gibraltar: 'Gibraltar (claimed by',
  Gagra: 'Abkhazia (claimed by',
}))
  check(`${k} is in ${v}`, lands[k].startsWith(v), lands[k]);
// a few of them have a position on the wrong side, such as Hekou, whose point lies across the river in Vietnam
check('the cities of the list are in their own countries, and none is at sea', lands.wrong.length < 12, lands.wrong);
/* Spots in 160 cities beside a border, 250 m to 2.5 km from it, with the country that OpenStreetMap has them in. */
{
  const rows = (await fs.readFile(new URL('border-spots.txt', import.meta.url), 'utf8'))
      .split('\n')
      .filter(l => l && l[0] !== '#'),
    off = await p.evaluate(async l => {
      const g = await import(new URL('js/core/geo.js', document.baseURI).href);
      return l.filter(x => {
        const [cc, la, lo] = x.split(' '),
          c = g.countryAt(+la, +lo);
        return c?.a2 !== cc && !/claimed by/.test(c?.n);
      });
    }, rows);
  check('in cities beside a border the whole city is in its country', rows.length > 900 && off.length < rows.length / 100, [
    rows.length,
    off.length,
    off.slice(0, 30),
  ]);
}
/* Small islands and tips of land that the outlines leave in the sea or give to a neighbour (js/core/isles.js). */
{
  const rows = (await fs.readFile(new URL('isle-spots.txt', import.meta.url), 'utf8')).split('\n').filter(l => l && l[0] !== '#'),
    off = await p.evaluate(async l => {
      const g = await import(new URL('js/core/geo.js', document.baseURI).href);
      return l.filter(x => {
        const [cc, la, lo] = x.split(' ');
        return g.countryAt(+la, +lo)?.a2 !== cc;
      });
    }, rows);
  check('islands and tips of land are not at sea, and in their own country', rows.length > 180 && !off.length, off);
}
/* Behind a narrow bend, or beside two lines that run side by side, the far side was told the other country. */
{
  const spots = [
      ['RU', 45.4569, 133.3818], // Lesozavodsk
      ['RU', 44.9337, 133.0036],
      ['BD', 25.964, 89.2698],
      ['DE', 49.9167, 6.3167], // Hommerdingen
      ['DE', 49.937, 6.3397],
      ['DE', 50.7233, 6.3056],
      ['IL', 31.7815, 35.2019], // the west of Jerusalem
      ['LU', 49.86861, 6.26778],
      ['RU', 47.12, 38.32], // beside an area that Russia claims, where the look-up broke off
      ['NL', 51.4424, 4.8801], // beside Baarle, where a piece squeezed flat had no inside
      ['DE', 49.8892, 6.2955], // across from Wallendorf: the river belongs to both, and each bank has a line
    ],
    off = await p.evaluate(async l => {
      const g = await import(new URL('js/core/geo.js', document.baseURI).href);
      return l.map(x => [...x, g.countryAt(x[1], x[2])?.a2]).filter(x => x[0] !== x[3]);
    }, spots);
  check('no stripes of the wrong country behind a border', !off.length, off);
}
{
  const flat = await p.evaluate(async () => {
    const { LINES } = await import(new URL('js/core/borderlines.js', document.baseURI).href);
    return LINES.trim()
      .split('\n')
      .filter(l => {
        const v = l.split('|').slice(2).join(' ').match(/-?\d+/g).map(Number); // prettier-ignore
        let [x, y, area] = [0, 0, 0];
        for (let i = 2; i < v.length; i += 2) {
          area += x * v[i + 1] - y * v[i];
          [x, y] = [x + v[i], y + v[i + 1]];
        }
        return !x && !y && !area; // it comes back to where it begins, and there is nothing within
      });
  });
  check('no piece of a country is squeezed flat', !flat.length, flat);
}
/* Small islands and reefs that several countries claim are told as that, and the land beside them as it is. */
{
  const names = await p.evaluate(async () => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href);
    return [
      [15.15, 117.8],
      [37.0498, 27.1502],
      [44.5025, -67.101],
      [35.9144, -5.4185],
      [-12.3, 46.48],
      [8.645, 111.915], // in the Spratly Islands
      [25.87, 55.03],
      [26.262, 55.303],
      [26.242, 55.145],
      [-30.18, -57.63],
      [-30.95, -55.95],
      [45.34782, 19.03162],
      [45.262, 19.25],
      [40.64017, 45.52552],
      [35.9085, -5.4185],
      [80.827, -66.45],
    ].map(([la, lo]) => (c => (c ? `${c.n}. ${c.say || ''}${c.shared ? ' (agreed)' : ''}` : 'sea'))(g.countryAt(la, lo)));
  });
  for (const [i, n] of [
    'Scarborough Shoal',
    'Imia / Kardak',
    'Machias Seal Island',
    'Perejil Island',
    'Banc du Geyser',
    'Spratly Islands',
    'Abu Musa',
    'Greater Tunb',
    'Lesser Tunb',
    'Brazilian Island / Isla Brasilera',
    'Corner of Artigas / Rincón de Artigas',
    'Vukovar Island / Vukovarska ada',
    'Šarengrad Island / Šarengradska ada',
    'Artsvashen / Bashkend',
  ].entries())
    // prettier-ignore
    check(`${n}: told who claims it`, names[i].startsWith(`${n} (claimed by `), names[i]);
  check('the coast beside Perejil is Morocco', names.at(-2).startsWith('Morocco.'), names.at(-2));
  check(
    'Hans Island is told as shared',
    /^Greenland\. Canada and Denmark have shared.*\(agreed\)$/.test(names.at(-1)),
    names.at(-1),
  );
  for (const [i, who] of [
    [6, /by Iran and the United Arab Emirates\. Held by Iran/],
    [9, /by Brazil and Uruguay\..* Held by Brazil\./],
    [11, /by Croatia and Serbia\..* Held by Serbia\./],
    [13, /by Armenia and Azerbaijan\. Held by Azerbaijan/],
  ])
    check(`${names[i].split(' (')[0]}: told who holds it`, who.test(names[i]), names[i]);
  /* What lies around them belongs to one country, and so do the pieces of Azerbaijan in Armenia, where it is said who holds them. */
  const around = await p.evaluate(async () => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href);
    return [
      ['AR', -30.2538, -57.64], // Monte Caseros, across from the Brazilian Island
      ['UY', -30.3, -57.6],
      ['BR', -30.21, -57.56],
      ['UY', -31.1, -55.95], // south of the Corner of Artigas
      ['HR', 45.3436, 19.0016], // Vukovar
      ['HR', 45.231, 19.29], // Šarengrad
      ['AZ', 40.58, 45.5], // south of Artsvashen
      ['AZ', 39.79, 44.953, 'held'], // Karki
      ['AZ', 41.065, 45.01, 'held'], // Barkhudarli
      ['AZ', 41, 45.21, 'held'], // Yukhari Askipara
    ]
      .map(([cc, la, lo, held]) => [cc, la, lo, held, g.countryAt(la, lo)])
      .filter(([cc, , , held, c]) => c?.a2 !== cc || !!held !== /^Armenia has held/.test(c.say))
      .map(([cc, la, lo, , c]) => `${cc} ${la},${lo} ${c?.n} ${c?.say || ''}`);
  });
  check('the land around islands and pieces that two countries claim is told as what it is', !around.length, around);
  /* The Shebaa Farms lie where Israel, Lebanon and Syria meet: claimed like the Golan beside them, and the villages around as they are. */
  const farms = await p.evaluate(async () => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href);
    return [
      ['Shebaa Farms (claimed by Israel, Lebanon and Syria)', 33.29, 35.69],
      ['Shebaa Farms (claimed by Israel, Lebanon and Syria)', 33.275, 35.66],
      ['Golan Heights (claimed by Israel and Syria)', 33.2667, 35.7697], // Majdal Shams
      ['Golan Heights (claimed by Israel and Syria)', 33.2383, 35.73], // Ein Qiniyye
      ['Lebanon', 33.3486, 35.7464], // Shebaa
      ['Lebanon', 33.3297, 35.6953], // Kfarchouba
      ['Lebanon', 33.31, 35.645], // Halta
      ['Israel', 33.2792, 35.5786], // Metula
      ['Israel', 33.2386, 35.6528], // Dan
      ['Syria', 33.2828, 35.8344], // Hader
    ]
      .map(([n, la, lo]) => [n, g.countryAt(la, lo)?.n])
      .filter(([n, is]) => n !== is);
  });
  check('the Shebaa Farms are told as claimed by three, and what lies around them as before', !farms.length, farms);
}
/* What the water is called. */
{
  const names = await p.evaluate(async () => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href),
      at = (la, lo, what) => {
        const { name, coast, km } = g.seaAt(la, lo, what);
        return `${name}, ${coast} ${km < 10 ? 'close' : Math.round(km / 10) * 10}`;
      };
    return [at(41.6, 12.07), at(38.6, -11.6), at(36.18, 29.62), at(44.35, 34.2), at(-17, 179.99), at(42, 50.5, 'Water')];
  });
  check('20 km out the sea has the name of the coast', names[0] === 'Sea near Italy, Italy 20', names);
  check('190 km out it is open water', names[1] === 'Open water, Portugal 190', names);
  check('between two coasts both are named', /^Sea between (Greece and Turkey|Turkey and Greece),/.test(names[2]), names);
  check('a coast that two countries claim is none of theirs', /^Sea near Crimea,/.test(names[3]), names);
  const said = await p.evaluate(async () => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href);
    return {
      sea: [[29.5, 34.93], [-54.9, -35.2], [-56.5, -27.9], [22.6, 36.4], [38.55, 128.7], [61.9, -7.6], [13.4, -16.9]].map(c => g.seaAt(...c).name), // prettier-ignore
      names: 'KP KR RU LA BN CV SZ FM FO FK GS'.split(' ').map(c => g.commonName(c)).join(', '), // prettier-ignore
      same: [[39.03, 125.75], [55.75, 37.6], [17.97, 102.6]].map(([la, lo]) => g.commonName(g.countryAt(la, lo), lo)), // prettier-ignore
    };
  });
  check('three coasts are a list', /^Sea between [A-Z]\w+, [A-Z]\w+ and [A-Z]\w+$/.test(said.sea[0]), said.sea);
  check(
    'coasts have the names that everybody uses',
    said.sea.slice(1).join(' | ') ===
      'Sea near South Georgia | Sea near the South Sandwich Islands | Sea between the Halayib Triangle and Egypt | Sea near South Korea | Sea near the Faroe Islands | Sea near the Gambia',
    said.sea,
  );
  check(
    'and so have countries',
    said.names ===
      'North Korea, South Korea, Russia, Laos, Brunei, Cape Verde, Eswatini, Micronesia, Faroe Islands, Falkland Islands, South Georgia' &&
      said.same.join() === 'North Korea,Russia,Laos',
    said,
  );
  /* One set of names everywhere: the card, the search, the lists and the case. */
  const one = await p.evaluate(async () => {
    const u = f => import(new URL(f, document.baseURI).href),
      [g, { regionName }, { LANDCODES }, K] = await Promise.all(
        ['js/core/geo.js', 'js/core/dom.js', 'js/core/lands.js', 'js/inv/kinds.js'].map(u),
      ),
      l = (await g.countries()).filter(c => /^[A-Z]{2}$/.test(c.a2)),
      bad = { none: l.filter(c => !LANDCODES.includes(c.a2)).map(c => c.a2), list: [], case: [], search: [], typed: [] },
      first = async q => (await g.localPlaces(q, 3))[0] || {};
    for (const c of l) {
      const name = g.commonName(c);
      if (regionName(c.a2) !== name) bad.list.push([c.a2, name, regionName(c.a2)]);
      if (K.codeName(c.a2) !== name || K.countryOf(name) !== name) bad.case.push([c.a2, name, K.codeName(c.a2)]);
      for (const q of [name, c.n]) {
        const x = await first(q);
        if (x.name !== name || !x.country) bad.search.push([q, x.name, x.sub]);
      }
    }
    for (const [q, a2] of Object.entries({
      'Republic of Korea': 'KR',
      'Czech Republic': 'CZ',
      Swaziland: 'SZ',
      Burma: 'MM',
      Macau: 'MO',
      'Ivory Coast': 'CI',
      Türkiye: 'TR',
      Turkey: 'TR',
      'Cabo Verde': 'CV',
      'DR Congo': 'CD',
    })) {
      const x = await first(q);
      if (x.name !== regionName(a2) || K.countryOf(q) !== regionName(a2)) bad.typed.push([q, x.name, K.countryOf(q)]);
    }
    return { n: l.length, bad, seoul: (await first('Seoul')).sub, lists: ['CD', 'MO', 'TR', 'BA', 'CI'].map(regionName).join(', '), one: K.keyOf('country', 'Türkiye') === K.keyOf('country', 'Turkey') }; // prettier-ignore
  });
  check('a country has one name on the card, in lists, in a case and in the search', one.n > 230 && Object.values(one.bad).every(x => !x.length), one.bad); // prettier-ignore
  check(
    'the lists of outages, censorship and air say it like the card',
    one.lists === "Democratic Republic of the Congo, Macao, Turkey, Bosnia and Herzegovina, Côte d'Ivoire",
    one.lists,
  );
  check('a city is told with that name of its country', one.seoul === 'South Korea', one.seoul);
  check('a country in an older case is the same one', one.one);
  {
    const names = [];
    for (const f of await fs.readdir(new URL('../js/', import.meta.url), { recursive: true }))
      if (f.endsWith('.js') && /DisplayNames\(\s*\[?'en'\]?,\s*\{\s*type: 'region'/.test(await fs.readFile(new URL('../js/' + f, import.meta.url), 'utf8')))
        names.push(f.replaceAll('\\', '/')); // prettier-ignore
    check('no list asks the browser for the name of a country', names.sort().join() === 'core/lands.js,inv/kinds.js', names);
  }
  check('the other side of the 180th meridian is not far away', /^Sea near Fiji,|^Open water, Fiji \d0$/.test(names[4]), names);
}
check('Crimea is told as claimed by both sides', /claimed by Russia and Ukraine/i.test(lands.Yalta), lands.Yalta);
check('and Western Sahara too', /claimed by Morocco and the Polisario/i.test(lands.Laayoune), lands.Laayoune);
check('open water stays open water', !lands['New York, 40 km out'] && !lands['middle of the Atlantic'], lands);

/* ---- a name that is not typed to its end ---- */
const begun = await p.evaluate(async () => {
  const g = await import(new URL('js/core/geo.js', document.baseURI).href),
    want = {
      // cities of their own names, where another name of a larger city begins in the same way
      'San Franc': 'San Francisco',
      'San Francisc': 'San Francisco',
      'Villa Ma': 'Villa María',
      Hirosh: 'Hiroshima',
      Santiag: 'Santiago',
      Cancu: 'Cancún',
      // and those that are better known by another one
      Calcu: 'Kolkata',
      Saigo: 'Ho Chi Minh City',
      Bomba: 'Mumbai',
      Colog: 'Köln',
      Leningra: 'Saint Petersburg',
      'Nizhny Novgor': 'Nizhniy Novgorod',
    },
    got = await Promise.all(Object.keys(want).map(async q => (await g.localPlaces(q, 4)).map(x => x.name)));
  return {
    wrong: Object.entries(want).flatMap(([q, name], i) => (got[i][0] === name ? [] : [[q, name, got[i]]])),
    santiag: got[4],
  };
});
check('the beginning of a name finds the city of that name before one that only has it as a second one', !begun.wrong.length, begun.wrong); // prettier-ignore
check(
  '“Santiag” has no Guayaquil in between',
  begun.santiag.slice(0, 3).every(n => /^Santiago/.test(n)),
  begun.santiag,
);

/* ---- what stands under a layer ---- */
const twice = await p.evaluate(async () => {
  const at = f => new URL(f, document.baseURI).href,
    { GROUPS } = await import(at('js/map/layers.js')),
    told = await (await fetch(at('data/manifest.json'))).json(),
    from = { ransom: 'ransomware', rad: 'radiation', mil: 'milair', censor: 'ooni', choke: 'chokepoints' },
    words = t =>
      new Set(
        t
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter(w => w.length > 3),
      );
  // sentences of which nearly every word stands in the other text too
  return GROUPS.flatMap(g => g.layers)
    .map(l => [l.id, l.note, told[from[l.id] || l.id]?.note])
    .filter(
      ([, a, b]) => a && b && b.split('. ').some(x => [...words(x)].filter(w => words(a).has(w)).length / words(x).size > 0.5),
    );
});
check('no layer says the same thing twice', !twice.length, twice);

/* ---- the search ---- */
/* Other names of a city, and how they are written: what is typed, and the name and the country of what has to come first. */
const OTHER = [
  ['Bombay', 'Mumbai', 'IN'],
  ['Kiev', 'Kyiv', 'UA'],
  ['München', 'Munich', 'DE'],
  ['Muenchen', 'Munich', 'DE'],
  ['Cologne', 'Köln', 'DE'],
  ['NYC', 'New York City', 'US'],
  ['Saigon', 'Ho Chi Minh City', 'VN'],
  ['Tokio', 'Tokyo', 'JP'],
  ['Peking', 'Beijing', 'CN'],
  ['Warszawa', 'Warsaw', 'PL'],
  ['Genf', 'Geneva', 'CH'],
  ['DC', 'Washington', 'US'],
  ['Washington DC', 'Washington', 'US'],
  ['Washington D.C.', 'Washington', 'US'],
  ['Washington, D.C.', 'Washington', 'US'],
  ['St. Louis', 'St. Louis', 'US'],
];
const found = await p.evaluate(async OTHER => {
  const g = await import(new URL('js/core/geo.js', document.baseURI).href),
    out = {};
  await g.borders();
  for (const q of [
    'California',
    'Ontario',
    'Lake Superior',
    'Sahara',
    'Bavaria',
    'France',
    'Netherlands',
    'Paris',
    'Paris, Texas',
    'Georgia',
    'Springfield',
    'Bali',
    'Bali, Indonesia',
    'Santiago',
    'Santa Cruz',
    'Florida',
    'Greater Poland',
    'Benghazi',
    'Essex',
    'Suffolk',
    'Cornwall',
    'Surrey',
    'Sussex',
    'Uzhhorod',
    'Kalispell',
    ...OTHER.map(x => x[0]),
    'Canton',
    'Calcutta',
    'Bienne',
    'U.K.',
    'St Lucia',
  ])
    out[q] = (await g.localPlaces(q, 6)).map(o => ({
      name: o.name,
      sub: o.sub,
      sure: !!o.sure,
      small: !!o.small,
      box: o.box,
      cc: o.cc,
      also: o.also,
    }));
  out.fr = g.countryAt(48.8, 2.3).main;
  return out;
}, OTHER);
/* ---- the list of regions ---- */
{
  const { REGIONS } = await import('../js/core/regions.js'),
    rows = REGIONS.trim()
      .split('\n')
      .map(l => l.split('|')),
    broken = rows.filter(
      ([name, kind, cc, lat, lon, w, s, e, n, ...more]) =>
        !name ||
        !kind ||
        !/^([A-Z]{2}( [A-Z]{2})*)?$/.test(cc) ||
        more.length ||
        ![lat, lon, w, s, e, n].every(v => v && Number.isFinite(+v)) ||
        // an east of more than 180 is across the date line, where the longitude starts again at -180
        !(+s <= +lat && +lat <= +n && +w <= (+lon < +w ? +lon + 360 : +lon) && (+lon < +w ? +lon + 360 : +lon) <= +e) ||
        !(Math.abs(w) <= 180 && e - w <= 360) ||
        Math.abs(lat) > 90 ||
        Math.abs(lon) > 180,
    );
  check('every line of the list of regions is whole', rows.length > 3900 && !broken.length, broken.slice(0, 9));
}
/* Where places lie, from other maps and not from the lists: name, latitude, longitude, and how many km off the spot may be. Seas and islands on
   both sides of the date line, groups of islands whose name stood at the smallest of them, mountains with their middle beside them, and great rivers,
   which give way to a country or a state of the same name. */
const LIES = `
Ross Sea|-75|-175|300
Bering Sea|59|-178|300
Aleutian Islands|52.1|-173.5|200
Chukchi Sea|69|-171|200
Queen Maud Mountains|-86|-160|250
Kiribati|1.4|173|50
Pitcairn Islands|-25.1|-130.1|30
Aitutaki|-18.9|-159.8|30
Palmerston Island|-18.1|-163.2|30
Polynesia|-12|-155|500
Sakhalin|50|143|150
Okinawa Prefecture|26.5|128|60
Kagoshima Prefecture|31.5|130.6|80
Nagasaki Prefecture|33|129.8|80
Andaman and Nicobar Islands|12|92.8|150
Galapagos|-0.7|-90.9|60
Azores|38.6|-28|100
Canary Islands|28.3|-16|100
Hawaii|20.8|-156.5|100
Hawaiian Islands|20.8|-156.5|150
Maluku|-3.2|129|150
North Maluku|0.8|127.8|100
Milne Bay|-10.2|150.2|120
Temotu|-10.7|165.9|60
Drake Passage|-58.5|-65|150
Scotia Sea|-57.5|-40|150
Luzon Strait|20.5|121|150
Transantarctic Mountains|-84.3|166.5|150
Drakensberg|-29.3|29|120
Himalayas|29|83|250
Andes|-17.5|-68|200
Cordillera Real|-16.1|-68.2|60
Salt Range|32.6|72.5|60
Timbuktu|16.8|-3|30
District of Columbia|38.9|-77|30
Washington DC|38.9|-77|30
Panjshir|35.4|69.8|50
Daykundi|33.7|66.1|60
Napo|-0.8|-77.6|60
Tungurahua|-1.3|-78.5|40
Stavropol|45|42|40
Philadelphia|39.95|-75.2|30
Bahia|-12.5|-41.7|150
Pernambuco|-8.3|-38|150
Ceara|-5.2|-39.5|150
Maranhao|-5|-45.3|150
Henan|33.9|113.5|150
Paraguay|-22|-60|300
Danube|44.8|20.5|30
River Danube|44.8|20.5|30
Nile|21.8|31.3|30
Mekong River|18|102.6|30
Yangtze|30.6|114.3|30
Jordan River|32.3|35.6|30
Columbia River|45.6|-121.2|30
River Nile|17.6|33.8|100
Jordan|30.8|36.4|100
Mississippi|32.9|-89.7|100`
    .trim()
    .split('\n')
    .map(l => l.split('|')),
  /* Provinces and a town that is the capital of each: the files have some of them under the name of their neighbour. */
  SEATS = `
Cuyuni-Mazaruni, Guyana|6.4|-58.62
Pomeroon-Supenaam, Guyana|7.26|-58.49
Demerara-Mahaica, Guyana|6.8|-58.16
Mahaica-Berbice, Guyana|6.39|-57.6
East Berbice-Corentyne, Guyana|6.25|-57.52
Essequibo Islands-West Demerara, Guyana|6.84|-58.35
Upper Demerara-Berbice, Guyana|6|-58.31
Upper Takutu-Upper Essequibo, Guyana|3.38|-59.8
Maekel, Eritrea|15.34|38.93
Anseba, Eritrea|15.78|38.45
Debub, Eritrea|14.89|38.82
Northern Red Sea, Eritrea|15.61|39.45
Napo, Ecuador|-0.99|-77.81
Tungurahua, Ecuador|-1.24|-78.62
Panjshir, Afghanistan|35.31|69.52
Parwan, Afghanistan|35.01|69.17
Daykundi, Afghanistan|33.72|66.13
Uruzgan, Afghanistan|32.63|65.87`
    .trim()
    .split('\n')
    .map(l => l.split('|')),
  /* Names that an old list has for a city, and that mean another place to everybody: the city they must not lead to. */
  TAKEN = {
    'White House': 'Casablanca',
    Jonestown: 'Baltimore',
    'Old Town': 'Baltimore|Las Vegas',
    Whitehall: 'Atlanta',
    Waterloo: 'Austin',
    Franklin: 'El Paso|Columbus',
    Bethlehem: 'Belém',
    Salem: 'Jerusalem',
    Alexandria: 'Mashhad',
    Islamabad: 'Chattogram',
    Zaragoza: 'Tijuana',
    'Santa Cruz': 'Agadir',
    Paraguay: 'Asunción',
    'Federal City': 'Washington',
    Galata: 'Iaşi',
    Caesarea: 'Kayseri',
  },
  spots = await p.evaluate(
    async names => {
      const g = await import(new URL('js/core/geo.js', document.baseURI).href);
      return Promise.all(names.map(async q => (await g.localPlaces(q, 6)).map(o => [o.name, o.lat, o.lon, o.box])));
    },
    [...LIES, ...SEATS, ...Object.keys(TAKEN).map(x => [x])].map(x => x[0]),
  ),
  apart = (a, b, c, d) => 111 * Math.hypot(a - c, (((b - d + 540) % 360) - 180) * Math.cos(c / 57.3));
{
  const wrong = LIES.map(([q, lat, lon, km], i) => [
      q,
      +km,
      apart(...(spots[i][0] || [0, 99, 99]).slice(1, 3), +lat, +lon),
    ]).filter(([, km, x]) => !(x <= km)),
    out = SEATS.filter(([, lat, lon], i) => {
      const [w, s, e, n] = spots[LIES.length + i][0]?.[3] || [];
      return !(+lat >= s - 0.1 && +lat <= n + 0.1 && +lon >= w - 0.1 && +lon <= e + 0.1);
    }),
    led = Object.entries(TAKEN).filter(([, city], i) =>
      spots[LIES.length + SEATS.length + i].some(o => city.split('|').includes(o[0])),
    );
  check(`${LIES.length} seas, islands, mountains, rivers and provinces are where they are on other maps`, !wrong.length, wrong);
  check('a province has its capital in it, and not that of its neighbour', !out.length, out);
  check('the name of another place does not lead to a city that was once called so', !led.length, led);
}
const first = q => found[q][0] || {},
  wide = ([w, , e] = [0, 0, 400]) => e - w;
check(
  'Greater Poland is in Poland, and Benghazi has no second owner',
  first('Greater Poland').sub === 'Province, Poland' &&
    first('Greater Poland').box[0] > 14 &&
    found.Benghazi.every(x => /Libya$/.test(x.sub)),
  [first('Greater Poland'), found.Benghazi],
);
check(
  'Essex, Suffolk, Cornwall and Sussex are counties of England',
  ['Essex', 'Suffolk', 'Cornwall', 'Sussex'].every(q => first(q).cc === 'GB' && /^County/.test(first(q).sub) && first(q).sure),
  ['Essex', 'Suffolk', 'Cornwall', 'Sussex'].map(first),
);
check(
  'a small town that the list knows once is not certain yet, a province and a large city are',
  ['Uzhhorod', 'Kalispell'].every(q => first(q).small) &&
    ['Greater Poland', 'Essex', 'Benghazi'].every(q => first(q).sure && !first(q).small),
  ['Uzhhorod', 'Kalispell', 'Greater Poland', 'Essex', 'Benghazi'].map(first),
);
check(
  'Surrey could be the county or the large city in Canada',
  !first('Surrey').sure && found.Surrey.some(x => x.cc === 'CA') && found.Surrey.some(x => x.cc === 'GB'),
  found.Surrey,
);
check(
  'California is the state, with its outline',
  /^State/.test(first('California').sub) && wide(first('California').box) < 13,
  first('California'),
);
check(
  'Ontario is the province first, not the town in California',
  /Canada/.test(first('Ontario').sub) && !!first('Ontario').box,
  first('Ontario'),
);
check('a lake and a desert are found', first('Lake Superior').box && first('Sahara').box, [
  first('Lake Superior'),
  first('Sahara'),
]);
check('France is its mainland, without the islands far away', wide(first('France').box) < 20, first('France'));
check('and the Netherlands too', wide(first('Netherlands').box) < 8, first('Netherlands'));
check('a famous city needs no question', first('Paris').cc === 'FR' && first('Paris').sure, first('Paris'));
check('with a state named it is the other one', first('Paris, Texas').sub === 'Texas, United States', first('Paris, Texas'));
check('Georgia and Springfield could be several places', !first('Georgia').sure && !first('Springfield').sure, [
  first('Georgia'),
  first('Springfield'),
]);
check(
  'Bali is not taken for a suburb of Kolkata: the island comes first, and it is asked',
  /Indonesia/.test(first('Bali').sub) && !first('Bali').sure && found.Bali.some(x => /India$/.test(x.sub)),
  found.Bali,
);
check(
  'two towns of one name in one country can be told apart',
  new Set(found.Bali.map(x => x.name + x.sub)).size === found.Bali.length &&
    found.Bali.some(x => x.sub === 'near Kolkata, India') &&
    new Set(found['Santa Cruz'].map(x => x.name + x.sub)).size === found['Santa Cruz'].length,
  [found.Bali, found['Santa Cruz']],
);
check('with its country there is no question', first('Bali, Indonesia').sure, first('Bali, Indonesia'));
check(
  'a small province far away is no reason to ask',
  first('Santiago').sure && first('Santiago').cc === 'CL' && first('Florida').sure && first('Florida').cc === 'US',
  [first('Santiago'), first('Florida')],
);

{
  const wrong = OTHER.filter(([q, name, cc]) => first(q).name !== name || first(q).cc !== cc || !first(q).sure);
  check(
    'other names of large cities lead to them, without a question',
    !wrong.length,
    wrong.map(([q]) => [q, found[q]]),
  );
}
check('the list says by which name a city was found', first('Bombay').also === 'Bombay' && !first('NYC').also, first('Bombay'));
check(
  'St Louis without the dot is the one in Missouri first',
  (
    await p.evaluate(async () => {
      const g = await import(new URL('js/core/geo.js', document.baseURI).href);
      return (await g.localPlaces('St Louis', 3))[0];
    })
  ).sub === 'Missouri, United States',
);
check(
  'a name that is real somewhere else as well is asked',
  ['Canton', 'Calcutta'].every(q => !first(q).sure && found[q].some(x => x.cc === 'US' || x.cc === 'ZA')) &&
    first('Calcutta').cc === 'IN' &&
    first('Paris').cc === 'FR',
  [found.Canton, found.Calcutta],
);
check('what few call a city is looked up outside first', first('Bienne').small !== false, first('Bienne'));
{
  // the lists for look-ups that ask nobody: an island in a river is not the river, and a river is in them once
  const deep = await p.evaluate(async () => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href);
    return Promise.all(
      ['Tiber Island', 'Hans Island', 'Saint Lawrence River'].map(async q => {
        const [x] = await g.localPlaces(q, 6, { deep: true });
        return `${x?.name}, ${x?.sub}${x?.sure ? '' : ' ?'}`;
      }),
    );
  });
  check(
    'Tiber Island and Hans Island are islands, and the Saint Lawrence River is one place',
    deep.join('; ') === 'Tiber Island, Island, Italy; Hans Island, Island; St. Lawrence River, River',
    deep,
  );
}
check('dots make no other country', first('U.K.').cc === 'GB' && first('St Lucia').cc === 'LC', [
  first('U.K.'),
  first('St Lucia'),
]);

/* Well-known places that stand in a district which the list of cities has as a town of its own, and towns beside a large city that are
   their own: the place, its city. */
const STANDS = [
  ['National library, Paris', 48.8337, 2.3758, 'Paris'],
  ['Bastille, Paris', 48.8532, 2.3691, 'Paris'],
  ['Gare de Lyon, Paris', 48.8443, 2.3744, 'Paris'],
  ['Lincoln Memorial, Washington', 38.8893, -77.0502, 'Washington'],
  ['U Street, Washington', 38.917, -77.0365, 'Washington'],
  ['Copley Square, Boston', 42.35, -71.0765, 'Boston'],
  ['Place Ville Marie, Montreal', 45.5017, -73.5673, 'Montréal'],
  ['Christ statue, Rio', -22.9519, -43.2105, 'Rio de Janeiro'],
  ['Sugarloaf, Rio', -22.9493, -43.1546, 'Rio de Janeiro'],
  ['Ipanema beach, Rio', -22.9868, -43.2047, 'Rio de Janeiro'],
  ['Porto', 41.155, -8.645, 'Porto'],
  ['Petronas Towers, Kuala Lumpur', 3.1579, 101.7116, 'Kuala Lumpur'],
  ['Civic Center, Shenzhen', 22.5431, 114.0579, 'Shenzhen'],
  ['Ruins of St Paul, Macau', 22.1976, 113.5409, 'Macau'],
  ['National Congress, Brasilia', -15.7997, -47.8645, 'Brasília'],
  ['Altamira, Caracas', 10.4961, -66.849, 'Caracas'],
  ['Clock tower, Izmir', 38.4189, 27.1287, 'İzmir'],
  ['Gulshan, Dhaka', 23.7925, 90.4078, 'Dhaka'],
  ['Motijheel, Dhaka', 23.733, 90.4172, 'Dhaka'],
  ['Nadodrze, Wroclaw', 51.1247, 17.033, 'Wrocław'],
  ['Maianga, Luanda', -8.8305, 13.229, 'Luanda'],
  ['Dragon Bridge, Da Nang', 16.0612, 108.2272, 'Da Nang'],
  ['Shwedagon, Yangon', 16.7984, 96.1497, 'Yangon'],
  ['Haeundae, Busan', 35.1587, 129.1604, 'Busan'],
  ['Hoboken', 40.744, -74.0324, 'Hoboken'],
  ['Salford', 53.4875, -2.2901, 'Salford'],
  ['Saint-Denis', 48.9362, 2.3574, 'Saint-Denis'],
  ['Petaling Jaya', 3.1073, 101.6067, 'Petaling Jaya'],
  ['Alexandria, Virginia', 38.8048, -77.0469, 'Alexandria'],
  ['Shanghai', 31.2304, 121.4737, 'Shanghai'],
  ['East Jerusalem', 31.7834, 35.2339, 'East Jerusalem'],
  // districts that GeoNames does not mark as such
  ['Vanier, Ottawa', 45.437, -75.662, 'Ottawa'],
  ['Nepean, Ottawa', 45.349, -75.755, 'Ottawa'],
  ['Gloucester, Ottawa', 45.421, -75.638, 'Ottawa'],
  ['Juan Díaz, Panama', 9.033, -79.444, 'Panama City'],
  ['Airport in Tocumen, Panama', 9.067, -79.389, 'Panama City'],
  ['Albrook, Panama', 8.974, -79.556, 'Panama City'],
  ['Humberstone, Leicester', 52.648, -1.088, 'Leicester'],
  ['Evington, Leicester', 52.623, -1.085, 'Leicester'],
  ['Basford, Nottingham', 52.976, -1.171, 'Nottingham'],
  ['Broad Ripple, Indianapolis', 39.869, -86.141, 'Indianapolis'],
  ['Burwood, Melbourne', -37.847, 145.114, 'Melbourne'],
  ['Balwyn North, Melbourne', -37.79, 145.084, 'Melbourne'],
  ['Model Town, Lahore', 31.483, 74.326, 'Lahore'],
  ['Xizhi, New Taipei', 25.068, 121.661, 'New Taipei City'],
  ['Danshui, New Taipei', 25.168, 121.445, 'New Taipei City'],
  ['Shulin, New Taipei', 24.991, 121.425, 'New Taipei City'],
  ['Bagong Barrio, Caloocan', 14.665, 120.998, 'Caloocan'],
  ['Zemun, Belgrade', 44.845, 20.401, 'Belgrade'],
  // in this town, and not in the next one
  ['City hall, Kramatorsk', 48.7389, 37.5848, 'Kramatorsk'],
  ['Odenplan, Stockholm', 59.3429, 18.0496, 'Stockholm'],
  ['Metrotown, Burnaby', 49.2276, -123.0076, 'Burnaby'],
  ['Museum of History, Gatineau', 45.43, -75.709, 'Gatineau'],
  // towns of their own that GeoNames marks as parts, or has under the name of a quarter
  ['City hall, Beverly Hills', 34.0731, -118.4005, 'Beverly Hills'],
  ['City hall, Calabasas', 34.1447, -118.644, 'Calabasas'],
  ['San Fernando, California', 34.2819, -118.439, 'San Fernando'],
  ['Culver City', 34.0211, -118.3965, 'Culver City'],
  ['West Hollywood', 34.09, -118.3617, 'West Hollywood'],
  ['Bellaire', 29.7058, -95.4588, 'Bellaire'],
  ['West University Place', 29.718, -95.434, 'West University Place'],
  ['Atascocita', 29.9988, -95.1766, 'Atascocita'],
  ['University Park, Texas', 32.8501, -96.8003, 'University Park'],
  ['Belton, Missouri', 38.812, -94.5319, 'Belton'],
  ['Hillside, New Jersey', 40.7012, -74.2301, 'Hillside'],
  ['Hillside in Queens, as far north', 40.708, -73.787, 'New York City'],
  ['Barka, Oman', 23.679, 57.886, 'Barkā’'],
  ['Wah Cantt', 33.771, 72.751, 'Wah Cantt'],
  ['Subang Jaya', 3.0438, 101.581, 'Subang Jaya'],
  ['Vashi, Navi Mumbai', 19.077, 72.998, 'Navi Mumbai'],
  ['Baranagar', 22.643, 88.365, 'Baranagar'],
  ['Kadiivka', 48.565, 38.643, 'Kadiyivka'],
  ['Tekeli', 44.83, 78.824, 'Tekeli'],
  ['Keswick, Ontario', 44.228, -79.466, 'Keswick'],
  ['Río Ceballos', -31.165, -64.322, 'Río Ceballos'],
  ['Villa Allende', -31.295, -64.295, 'Villa Allende'],
  ['Ichikawa', 35.7289, 139.908, 'Ichikawa'],
  ['Funabashi station', 35.7017, 139.9853, 'Funabashi'],
  // districts that no list marks as such by itself
  ['Cheremushky, Odesa', 46.433, 30.713, 'Odesa'],
  ['Airport, Odesa', 46.4268, 30.6765, 'Odesa'],
  ['Frölunda torg, Gothenburg', 57.652, 11.911, 'Gothenburg'],
  ['Torslanda, Gothenburg', 57.72, 11.82, 'Gothenburg'],
  ['Electronic City, Bengaluru', 12.848, 77.663, 'Bengaluru'],
  ['Bercham, Ipoh', 4.635, 101.126, 'Ipoh'],
  ['Kampung Manjoi, Ipoh', 4.619, 101.056, 'Ipoh'],
  ['Awoshi, Accra', 5.59, -0.28, 'Accra'],
  ['Airport, Jeju', 33.507, 126.493, 'Jeju City'],
  ['Bowthorpe, Norwich', 52.638, 1.219, 'Norwich'],
  ['Novosilikatny, Barnaul', 53.305, 83.64, 'Barnaul'],
  ['Airport, Chongqing', 29.719, 106.642, 'Chongqing'],
  ['Airport, Abu Dhabi', 24.433, 54.651, 'Abu Dhabi'],
  ['Airport, Mombasa', -4.035, 39.594, 'Mombasa'],
  ['Airport, Aomori', 40.734, 140.689, 'Aomori'],
  ['Sweileh, Amman', 32.023, 35.84, 'Amman'],
  ['Sesvete, Zagreb', 45.831, 16.111, 'Zagreb'],
  ['Katsuta, Hitachinaka', 36.394, 140.525, 'Hitachi-Naka'],
  // in the city whose council they have, and not in the next one
  ['University of Reading', 51.441, -0.942, 'Reading'],
  ['Lower Earley', 51.427, -0.9198, 'Reading'],
  // towns that the list has under the name of their centre
  ['City hall, Pengzhou', 30.99, 103.958, 'Pengzhou'],
  ['City hall, Heshan', 22.765, 112.964, 'Heshan'],
  ['County seat, Boluo', 23.173, 114.289, 'Boluo'],
  ['Huizhou, beside Boluo', 23.1115, 114.4152, 'Huizhou'],
  ['Las Heras', -32.8517, -68.8281, 'Las Heras'],
  ['Mendoza, beside Las Heras', -32.8895, -68.8458, 'Mendoza'],
  ['Tengzhou', 35.0866, 117.1502, 'Tengzhou'],
  ['Jinghong', 22.009, 100.797, 'Jinghong'],
  ['Jiangjin', 29.29, 106.259, 'Jiangjin'],
  ['City hall, Mitaka', 35.6835, 139.5597, 'Mitaka'],
  ['Buccinasco', 45.42, 9.113, 'Buccinasco'],
  // beside a district of a city whose middle is far away, and in the town that is close
  ['City hall, Riverside', 33.9806, -117.3755, 'Riverside'],
  ['Choshi, in the west', 35.7295, 140.795, 'Choshi'],
  ['Winnersh', 51.4302, -0.8768, 'Wokingham'],
  ['Bostonia', 32.813, -116.944, 'Bostonia'],
  ['Station, Xuzhou', 34.2655, 117.2, 'Xuzhou'],
  ['Johor Bahru, in the north', 1.545, 103.76, 'Johor Bahru'],
  ['City hall, Makinohara', 34.74, 138.2247, 'Makinohara'],
  ['City hall, Musashino', 35.717, 139.566, 'Musashino'],
  ['Airport, Miami', 25.7959, -80.287, 'Miami'],
  ['Airport, Nashville', 36.1245, -86.6782, 'Nashville'],
  ['Airport, Gdansk', 54.3776, 18.4662, 'Gdańsk'],
  ['Airport, Guarulhos', -23.4356, -46.4731, 'Guarulhos'],
  ['Airport, Louisville', 38.1744, -85.736, 'Louisville'],
  ['Airport, Nanjing, 33 km from the closest part of it', 31.735, 118.866, 'Nanjing'],
  // and not in the larger one across the border
  ['Ciudad Juárez', 31.739, -106.487, 'Ciudad Juárez'],
  ['Windsor, Ontario', 42.3149, -83.0364, 'Windsor'],
  ['Airport, Aqaba', 29.6116, 35.0181, 'Aqaba'],
  ['Gongbei port, Zhuhai', 22.2176, 113.5494, 'Zhuhai'],
  // a large airport has one town everywhere, the one that it lies in
  ['Airport, Toronto, terminal 3', 43.688, -79.6205, 'Mississauga'],
  ['Airport, Toronto, terminal 1', 43.6795, -79.612, 'Mississauga'],
  ['Airport, Toronto, in the middle', 43.6777, -79.6248, 'Mississauga'],
  ['Airport, Toronto, in the east', 43.68, -79.6, 'Mississauga'],
  ['Airport, Chicago', 41.9742, -87.9073, 'Chicago'],
  ['Airport, Los Angeles', 33.9425, -118.408, 'Los Angeles'],
  ['Airport, Denver', 39.8561, -104.6737, 'Denver'],
  ['Airport, Frankfurt', 50.0379, 8.5622, 'Frankfurt am Main'],
  // and the one that it serves, where that town is not in the list: Schönefeld, Bang Phli
  ['Airport, Berlin', 52.3667, 13.5033, 'Berlin'],
  ['Airport, Bangkok', 13.69, 100.7501, 'Bangkok'],
  // at the edge of a city, in squares that lie mostly in it
  ['Quarto Oggiaro, Milan', 45.5189, 9.1453, 'Milan'],
  ['Tapiola, Espoo', 60.1756, 24.8045, 'Espoo'],
  // quarters at the edge of their city, where more of the land around them lies in the next town
  ['Merksem, Antwerp', 51.246, 4.449, 'Antwerp'],
  ['Mission Hill, Boston', 42.334, -71.108, 'Boston'],
  ['Mattapan, Boston', 42.272, -71.087, 'Boston'],
  ['Valby, Copenhagen', 55.666, 12.514, 'Copenhagen'],
  ['Parc-Extension, Montreal', 45.53, -73.632, 'Montréal'],
  ['Volksdorf, Hamburg', 53.65, 10.184, 'Hamburg'],
  ['Toneri, Tokyo', 35.811, 139.771, 'Tokyo'],
  ['Alam Damai, Kuala Lumpur', 3.06, 101.741, 'Kuala Lumpur'],
  ['Wong Sawang, Bangkok', 13.817, 100.516, 'Bangkok'],
  // districts that are called like another town, 20 to 50 km away
  ['Pingshan, Shenzhen', 22.7093, 114.3447, 'Shenzhen'],
  ['Huidong, which was called Pingshan', 22.985, 114.716, 'Huidong'],
  ['Bang Len beside Nonthaburi', 13.86, 100.43, 'Bang Kruai'],
  ['Lomonosov district, beside Saint Petersburg', 59.778, 30.253, 'Saint Petersburg'],
  ['Lomonosov', 59.906, 29.773, 'Lomonosov'],
  ['Wyndmoor in a Springfield Township, beside Philadelphia', 40.086, -75.1915, 'Philadelphia'],
  ['Flourtown in the same', 40.104, -75.214, 'Philadelphia'],
  ['Springfield, on the other side of Philadelphia', 39.931, -75.32, 'Springfield'],
  // quarters of a town that lies in the area of another one
  ['Bandar Tasik Puteri, Rawang', 3.285, 101.474, 'Rawang'],
  ['Massamá, Queluz, in the area of Sintra', 38.753, -9.281, 'Queluz'],
  ['North of Dartmouth, in the area of Halifax', 44.748, -63.5, 'Dartmouth'],
  // between two parts of a city that are far from it and from each other
  ['Campo Grande, Rio', -22.902, -43.56, 'Rio de Janeiro'],
  ['Guaratiba, Rio', -22.985, -43.53, 'Rio de Janeiro'],
  ['Santa Cruz, Rio', -22.919, -43.684, 'Rio de Janeiro'],
  // in the area of a town that the list has under another name
  ['Hirugaya, Makinohara', 34.728, 138.174, 'Makinohara'],
  ['City hall, Gwangyang', 34.9407, 127.6959, 'Gwangyang'],
  ['City hall, Geoje', 34.8806, 128.6211, 'Geoje'],
];
const stands = await p.evaluate(async l => {
  const g = await import(new URL('js/core/geo.js', document.baseURI).href);
  return Promise.all(l.map(async ([, lat, lon]) => (await g.nearestCity(lat, lon)).name));
}, STANDS);
{
  const wrong = STANDS.map(([what, , , city], i) => [what, city, stands[i]]).filter(([, city, is]) => city !== is);
  check(
    'well-known places lie in their city, not in a district of it, and towns beside one stay their own',
    !wrong.length,
    wrong,
  );
}

{
  const { all, wrong, twice } = await p.evaluate(async () => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href),
      partOf = await g.partOf(),
      rows = await g.cities(),
      parts = rows.map(c => [c, partOf(c)]).filter(([, city]) => city),
      named = await Promise.all(parts.map(([c]) => g.nearestCity(c[3], c[4])));
    return {
      all: parts.length,
      wrong: parts.flatMap(([c, city], i) => (named[i].name === city ? [] : [`${c[0]}, ${city}: ${named[i].name}`])),
      // the old town of Gwangyang is 10 km from the new one
      twice: rows.filter(c => c[1] === 'KR' && /^[GK]wangyang$/.test(c[0]) && !partOf(c)).map(c => c[0]),
    };
  });
  // a few lie in the area of the next town, as Milliken of Toronto does in Markham
  check('the quarters of a city are in that city, each in its own middle', all > 4000 && wrong.length < 12, [all, wrong]);
  check('Gwangyang is one town, and Kwangyang a part of it', twice.join() === 'Gwangyang', twice);
}

/* ---- the exact borders are only fetched where the closest city may be in another country ---- */
{
  const q = await c.newPage(),
    asked = [];
  q.on('request', r => asked.push(r.url().split('/').at(-1)));
  await q.route('**/nothing.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' }));
  await q.goto(s.base + 'nothing.html');
  const spot = async (...at) => {
      const said = await q.evaluate(async at => {
        const c = await (await import(new URL('js/core/geo.js', document.baseURI).href)).nearestCity(...at);
        return c ? [c.name, c.over || ''].join(' ').trim() : 'none';
      }, at);
      return [said, asked.includes('borderlines.js')].join();
    },
    // the last one is in the middle of Australia, as cameras ask for it: no town within 100 km
    inland = [
      await spot(48.8566, 2.3522),
      await spot(39.7392, -104.9903),
      await spot(-33.8688, 151.2093),
      await spot(-25, 130, 100),
    ];
  check(
    'a city far from any border is told without the borders, which are large',
    inland.join('; ') === 'Paris,false; Denver,false; Sydney,false; none,false',
    inland,
  );
  const beside = [await spot(47.553, 7.793), await spot(47.5596, 7.7915), await spot(31.739, -106.487)];
  check(
    'beside a border they are asked, and a town of the same name just across it is better than another one far away',
    beside.join('; ') === 'Rheinfelden CH,true; Rheinfelden,true; Ciudad Juárez,true',
    beside,
  );
  await q.close();
}
{
  // the squares that say where the borders matter agree with the borders
  const wrong = await p.evaluate(async () => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href),
      { ACROSS, PART } = await import(new URL('js/core/across.js', document.baseURI).href),
      all = await g.cities(),
      squares = new Set(),
      out = [];
    await g.borders();
    let at = 0,
      beside = 0;
    for (const [, skip, take] of ACROSS.matchAll(/([0-9a-z]*)([A-Z])/g)) {
      at += parseInt(skip || '0', 36);
      for (let n = take.charCodeAt(0) - 64; n--;) squares.add(at++);
    }
    // ten kilometres around every 30th town
    for (let i = 0; i < all.length; i += 30)
      for (const [y, x] of [
        [0.09, 0],
        [-0.09, 0],
        [0, 0.1],
        [0, -0.1],
      ]) {
        const lat = all[i][3] + y,
          lon = all[i][4] + x,
          land = g.countryAt(lat, lon)?.a2;
        if (!land || land === '-99' || Math.abs(lon) > 179) continue;
        let near,
          d = 99;
        for (const c of all)
          if (Math.abs(c[3] - lat) < 0.3 && g.km(lat, lon, c[3], c[4]) < d) [near, d] = [c, g.km(lat, lon, c[3], c[4])];
        if (near && g.codeOf(near) !== land) {
          beside++;
          if (!squares.has(Math.floor((lat + 90) * PART) * 360 * PART + Math.floor((lon + 180) * PART)))
            out.push([lat, lon, near[0], land]);
        }
      }
    return { out, beside };
  });
  check('no square is missing in which the closest town is in another country', !wrong.out.length && wrong.beside > 15, [
    wrong.beside,
    ...wrong.out.slice(0, 9),
  ]);
}

{
  const l = await p.evaluate(async () => {
    const g = await import(new URL('js/core/geo.js', document.baseURI).href),
      all = await g.cities(),
      said = async q => {
        const [x] = await g.localPlaces(q);
        return x ? `${x.name}, ${x.sub}` : '';
      };
    return {
      outside: (await Promise.all(['Mihama, Japan', 'Shimizu, Japan', 'Nagoya, Japan'].map(q => g.localPlaces(q)))).map(
        l => !!l[0].small,
      ),
      // Point Roberts, and a spot in the middle of Ciudad Juárez, where El Paso is closer
      over: [await g.nearestCity(48.985, -123.06), await g.nearestCity(31.739, -106.487)].map(c => `${c.name} ${c.over || ''}`),
      people: ['Kumakogen|JP', 'Ogimi|JP', 'Pujiang|CN', 'Kakamega|KE', 'Bannu|PK'].map(
        k => all.find(c => `${c[0]}|${c[1]}` === k)?.[5],
      ),
      twice: ['Amakusa|JP', 'Buenaventura|CO', 'Bahawalnagar|PK', 'Komárno|SK', 'Talagang|PK'].map(
        k => all.filter(c => `${c[0]}|${c[1]}` === k).length,
      ),
      old: await Promise.all(['Tianpeng', 'Yunjinghong', 'Gujangbagh', 'Tengyue, China', 'Tor Lupara', 'Puqi'].map(said)),
      // towns that were in the list twice, under two names
      twins: await Promise.all(['Simele', 'Ain Sukhna', 'Al-Khārijah', 'Chang-hua', 'Al Qāhirah al Jadīdah'].map(said)),
      other: await Promise.all(['Tohoku, Japan', 'Tohoku', 'Kansai', 'Chugoku, Japan'].map(said)),
    };
  });
  check(
    'a city across the border comes with the country of the spot, when none of its own is close',
    l.over.join() === 'Delta US,Ciudad Juárez ',
    l.over,
  );
  check(
    'towns that had the people of a whole region have their own',
    l.people.every((n, i) => n > 0 && n <= [9e3, 4e3, 6e5, 1e5, 7e4][i]),
    l.people,
  );
  check('no town is in the list twice', l.twice.join() === '1,1,1,1,1', l.twice);
  check(
    'towns are found by the names they had before in the list, however small they are',
    l.old.join('; ') === 'Pengzhou, China; Jinghong, China; Hotan, China; Tengchong, China; Fonte Nuova, Italy; Chibi, China',
    l.old,
  );
  check(
    'and by the name of a twin that was taken out of the list',
    l.twins.join('; ') === 'Sumayl, Iraq; Al ‘Ayn as Sukhnah, Egypt; Al Khārjah, Egypt; Changhua, Taiwan; New Cairo, Egypt',
    l.twins,
  );
  check(
    'a small town that may share its name with a better known place is looked up outside first, with its country too',
    l.outside.join() === 'true,true,false',
    l.outside,
  );
  check(
    'the regions of Japan are known, and Tohoku is not the small town of that name',
    l.other.join('; ') === 'Tohoku, Region, Japan; Tohoku, Region, Japan; Kansai, Region, Japan; Chugoku, Region, Japan',
    l.other,
  );
}

/* ---- answers from outside bring their outline ---- */
const park = await p.evaluate(async () => {
  const g = await import(new URL('js/core/geo.js', document.baseURI).href);
  return (await g.findPlaces('Example Valley Park')).at(0);
});
check('a park found outside is shown whole', park?.box?.join() === '-111.15,44.13,-109.82,45.11' && park.zoom < 9, park);

const parts = await p.evaluate(async () => {
  const g = await import(new URL('js/core/geo.js', document.baseURI).href),
    near = async (...at) => {
      const c = await g.nearestCity(...at);
      return `${c.name} ${c.d.toFixed(1)}`;
    };
  return {
    parks: (await g.findPlaces('Example Tower')).map(x => `${x.name}, ${x.sub}`),
    eiffel: await near(48.8583, 2.2945),
    kreuzberg: await near(52.4987, 13.403),
    square: await near(40.758, -73.9855),
    issy: await near(48.8245, 2.2743),
    bigBen: await near(51.5007, -0.1246), // in Westminster, which GeoNames lists as a town of its own
    tokyoTower: await near(35.6586, 139.7454),
    brooklyn: await near(40.6782, -73.9442),
    poltava: await near(49.604, 34.594), // it has a Podil as Kyiv has
    strood: await near(51.393, 0.477), // across the river from Rochester
    others: [await near(28.6129, 77.2295), await near(51.655, -0.396)].join(),
  };
});
check(
  'one place that the search outside has twice is offered once, and the one in the next town stays',
  parts.parks.filter(x => /Example/.test(x)).join('; ') ===
    'Example Tower Park, Paris, Tennessee, United States; Example Tower Park, Nextville, Tennessee, United States',
  parts.parks,
);
check(
  'the boroughs, wards and districts that GeoNames lists as towns are the city too',
  /^London \d\.\d$/.test(parts.bigBen) &&
    /^Tokyo \d\.\d$/.test(parts.tokyoTower) &&
    /^New York City \d\.\d$/.test(parts.brooklyn),
  parts,
);
check(
  'a part with the name of a part of another city belongs to its own, and real towns stay',
  /^Poltava \d\.\d$/.test(parts.poltava) &&
    /^(Rochester|Chatham|Gillingham) \d\.\d$/.test(parts.strood) &&
    /^New Delhi [\d.]+,Watford [\d.]+$/.test(parts.others),
  parts,
);
// kilometres to the middle of each city as GeoNames has it
check(
  'the nearest city is a city and no part of one, and a town beside a large city stays what it is',
  /^Paris 4\.\d$/.test(parts.eiffel) &&
    /^Berlin 2\.\d$/.test(parts.kreuzberg) &&
    /^New York City \d\.\d$/.test(parts.square) &&
    /^Issy-les-Moulineaux 0/.test(parts.issy),
  parts,
);

/* ---- the ruler ---- */
const m = await p.evaluate(async () => {
  const { areaOf, shapesOf, shortest } = await import(new URL('js/map/measure.js', document.baseURI).href),
    way = shortest([
      [-0.1276, 51.5072],
      [139.6917, 35.6895],
    ]),
    south = shortest([
      [151.2, -33.9],
      [-70.67, -33.45],
    ]); // Sydney to Santiago
  return {
    three: areaOf([
      [-122.3321, 47.6062],
      [-118.2437, 34.0522],
      [-80.1918, 25.7617],
    ]),
    eighth: areaOf([
      [0, 0],
      [90, 0],
      [0, 90],
    ]),
    cap: areaOf([
      [0, 60],
      [90, 60],
      [180, 60],
      [-90, 60],
    ]),
    deg: areaOf([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]),
    top: Math.max(...way.map(c => c[1])),
    steps: way.length,
    low: Math.min(...south.map(c => c[1])),
    jump: Math.max(...south.slice(1).map((c, i) => Math.abs(c[0] - south[i][0]))),
    ends: [way[0], way.at(-1)],
    // an area as it is drawn, here and in Geoint: from the North Atlantic over the Caspian Sea to the Gulf of Guinea
    parts: shapesOf(
      [
        [0, 0],
        [10, 0],
        [10, 10],
      ],
      km => `${Math.round(km)} km`,
    )
      .features.filter(f => f.properties.k === 't')
      .map(f => [f.properties.t, f.geometry.coordinates.map(c => Math.round(c))]),
    drawn: shapesOf([
      [-40, 50],
      [51, 42],
      [3, 2],
    ]).features.map(f => [f.properties.k, f.geometry.type, f.geometry.coordinates.flat(f.geometry.type === 'Polygon' ? 1 : 0)]),
  };
});
check('Seattle, Los Angeles and Miami hold 2.9 million km²', Math.abs(m.three / 2.93e6 - 1) < 0.01, m.three);
check('an eighth of the globe is an eighth of the globe', Math.abs(m.eighth / 63.76e6 - 1) < 0.005, m.eighth);
check('an area round the pole is not the rest of the world', m.cap > 2e7 && m.cap < 4e7, m.cap);
check('one degree at the equator', Math.abs(m.deg - 12308.78) < 0.01, m.deg); // GeographicLib
check('London to Tokyo goes over the far north', m.top > 69 && m.top < 73 && m.steps > 90, m);
check('Sydney to Santiago goes far south, in one piece over the date line', m.low < -60 && m.jump < 20, m);
check(
  'the ruler draws the curve it measures, and the area with the same sides',
  m.drawn.map(d => d[0]).join('') === 'alppp' &&
    Math.max(...m.drawn[1][2].map(c => c[1])) > 56 &&
    m.drawn[1][2].every(c => m.drawn[0][2].some(d => d.join() === c.join())),
  m.drawn.map(d => [d[0], d[1], d[2].length]),
);
check(
  'each part of a way has its length in its middle',
  JSON.stringify(m.parts) === '[["1113 km",[5,0]],["1106 km",[10,5]]]',
  m.parts,
);
check(
  'a way begins and ends where it was pressed',
  Math.abs(m.ends[0][1] - 51.5072) < 1e-6 && Math.abs(m.ends[1][0] - 139.6917) < 1e-6,
  m.ends,
);

/* ---- what goes to a case ---- */
const sent = await p.evaluate(async () => {
  const { forCase, lasting, stamp } = await import(new URL('js/map/send.js', document.baseURI).href),
    { h, when } = await import(new URL('js/core/dom.js', document.baseURI).href),
    at = Date.UTC(2026, 4, 6, 7, 8);
  return {
    stamp: [stamp(at), stamp('2026-05'), stamp('2026-05-06'), stamp(''), stamp('no date')],
    lasting: [lasting('6 May 2026 (3 days ago)'), lasting('13 min ago'), lasting('Up (since 2024)'), lasting(null)],
    // the panel also shows details that are parts of a page, such as the times of a no-fly zone and the warnings of a country
    parts: [
      lasting(h('div', h('div', `${when(at)} to ${when(at + 36e5)}`), h('div', `Until ${when(at + 72e5)}`))),
      lasting(h('div', h('div', '1,200, severe, no end given'), h('div', { class: 'note' }, 'North; South'))),
      lasting(h('span', 'see ', h('a', { href: 'https://example.com/' }, 'the notice'))),
      lasting(['a', h('b', 'c')]),
      lasting({}),
      lasting('6 May 2026, 09:08 (07:08 UTC)'),
    ],
    quake: await forCase(
      {
        title: 'M 5.1, 20 km W of Example',
        kind: 'Earthquake',
        at,
        facts: [
          ['Depth', '10 km'],
          ['When', 'x'],
          ['Rain', 'yellow'],
          ['Rain', 'orange'],
          ['Rain', 'yellow'],
        ],
        links: [
          ['USGS', 'https://example.com/q'],
          ['More', 'https://example.com/m'],
          ['t.me', 'https://example.com/1'],
          ['t.me', 'https://example.com/2'],
          ['t.me', 'https://example.com/3'],
          ['t.me', 'https://example.com/2'],
          ['x.com', 'https://example.com/4'],
          ['y.com', 'https://example.com/5'],
          ['z.com', 'https://example.com/6'],
        ],
        source: 'USGS',
      },
      [-118.123456789, 34.5],
    ),
    fires: await Promise.all(
      [
        [-120.5, 37.6],
        [-97.7, 30.3],
      ].map(x => forCase({ title: 'Fire', kind: 'Fire', at, facts: [], source: 'NASA FIRMS' }, x)),
    ),
    strong: await Promise.all(
      [
        [-120.5, 37.6],
        [-97.7, 30.3],
      ].map(x => forCase({ title: 'Strong fire, 152 MW', kind: 'Fire', at, facts: [] }, x)),
    ),
    pin: await forCase({ title: 'Your pin 2 km from Oslo', placeName: 'your pin 2 km from Oslo', facts: [] }, [10.75, 59.91]),
    claims: await forCase({ title: 'Italy', kind: 'Ransomware', facts: [] }, [11, 44.7]),
    sat: await forCase(
      { title: 'EXAMPLE 1', kind: 'Satellite', by: 'CelesTrak, orbits from 3 days ago', home: 'https://example.com/', facts: [] },
      [10, 20],
    ),
    ship: await forCase(
      { title: 'EXAMPLE', kind: 'Ship', send: ['vessel', 'EXAMPLE'], moves: true, moment: at, facts: [], source: 'Digitraffic' },
      [25, 60],
    ),
  };
});
check('times are written in one form', sent.stamp.join('|') === '2026-05-06 07:08 UTC|2026-05|2026-05-06||', sent.stamp);
check('what is only true today is not written down', sent.lasting.join('|') === '6 May 2026||Up (since 2024)|', sent.lasting);
check(
  'parts of a page are written down in their words, with times as world time, and never as “[object …]”',
  sent.parts.join('|') ===
    '2026-05-06 07:08 UTC to 2026-05-06 08:08 UTC; Until 2026-05-06 09:08 UTC|1,200, severe, no end given; North; South|see the notice|a c||6 May 2026, 09:08 (07:08 UTC)',
  sent.parts,
);
const q = sent.quake;
check(
  'an earthquake arrives with its time, place, facts, source and links',
  q.kind === 'event' &&
    q.facts.Date === '2026-05-06 07:08 UTC' &&
    q.facts.Depth === '10 km' &&
    !q.facts.When &&
    q.lat === 34.5 &&
    q.lon === -118.123457 &&
    q.from === 'USGS' &&
    q.url === 'https://example.com/q' &&
    q.facts['Link, More'],
  q,
);
check(
  'every link arrives, also when several have the same name',
  Object.entries(q.facts)
    .filter(([k]) => /^Link/.test(k))
    .map(([k, v]) => k.slice(6) + v.at(-1))
    .join() === 'Morem,t.me1,t.me (2)2,t.me (3)3,x.com4,y.com5,z.com6',
  q.facts,
);
check('and every fact', q.facts.Rain === 'yellow' && q.facts['Rain (2)'] === 'orange' && !q.facts['Rain (3)'], q.facts);
check(
  'two fires are told apart',
  sent.fires[0].label !== sent.fires[1].label && /near .*Texas/.test(sent.fires[1].label),
  sent.fires.map(f => f.label),
);
check(
  'two strong fires of one moment too',
  sent.strong[0].label !== sent.strong[1].label && /near .*Texas/.test(sent.strong[1].label),
  sent.strong.map(f => f.label),
);
check('a pin is written down by its position, not as “your pin”', sent.pin.label === '59.91000, 10.75000', sent.pin);
check('a list for a country is not taken for the country', sent.claims.label === 'Ransomware: Italy', sent.claims);
check(
  'a source is written down without words that are soon wrong, and with its page when the thing has none',
  sent.sat.from === 'CelesTrak' && sent.sat.url === 'https://example.com/',
  sent.sat,
);
check(
  'a ship says when it was there',
  sent.ship.kind === 'vessel' && sent.ship.facts['Position at'] === '2026-05-06 07:08 UTC',
  sent.ship,
);

/* ---- who published it, in a layer of many publishers ---- */
const owners = await p.evaluate(async () => {
  const { worldView } = await import(new URL('js/map/map.js', document.baseURI).href),
    { forCase } = await import(new URL('js/map/send.js', document.baseURI).href),
    S = worldView();
  await S.redraw('cams');
  const d = S.data.cams,
    out = [];
  for (const i of [0, Math.floor(d.n / 2), d.n - 1]) {
    await S.choose('cams', d.rows[i]);
    const o = await forCase(S.sel, S.at);
    out.push([o.from, S.sel.run, !!(o.facts.Picture || o.facts.Video), o.url]);
  }
  S.select(null);
  return out;
});
check(
  'a camera goes to a case with its own owner, not with the names of all of them, and with its picture',
  owners.every(([from, run, pic, url]) => from === run && pic && /^https:/.test(url)),
  owners,
);

/* ---- the same words for disputed land on the fires board and in the Fusion Center ---- */
await p.route('**/data/fires.json*', r =>
  r.fulfill({
    json: {
      updated: new Date().toISOString(),
      source: 'NASA FIRMS (VIIRS, 24 h)',
      url: 'https://firms.modaps.eosdis.nasa.gov/',
      data: [
        [44.95, 34.1, 900, 60, new Date().toISOString(), 'NOAA-20', 'high', 3],
        [48.2, 31.5, 300, 60, new Date().toISOString(), 'NOAA-20', 'high', 2],
      ],
    },
  }),
);
await p.evaluate(() => (location.hash = '#/map/environment'));
await p.waitForFunction(() => /Fires by country/.test(document.body.textContent) && document.querySelector('.board table td'));
const board = await p.evaluate(() =>
  [...document.querySelectorAll('.board table tr')].map(r => r.textContent.replace(/\s+/g, ' ')),
);
check(
  'the fires board says who claims Crimea, and counts it for neither',
  board.some(r => /Crimea \(claimed by Russia and Ukraine\)\s*1/.test(r)) &&
    !board.some(r => /Russia(n Federation)?\s*\d/.test(r)),
  board.slice(0, 6),
);
const told = await p.evaluate(async () => {
  const u = x => import(new URL(x, document.baseURI).href),
    g = await u('js/core/geo.js'),
    { countryFinder } = await u('js/fusion/names.js'),
    c = g.countryAt(44.95, 34.1);
  return [c.a2, countryFinder(await g.countries()).name(c.n)];
});
check(
  'and the Fusion Center uses the same words',
  told[0] === '-99' && told[1] === 'Crimea (claimed by Russia and Ukraine)',
  told,
);

/* ---- "Save data" in Settings ---- */
await p.click('#top button:has-text("Settings")');
const sw = p.getByLabel('Load no pictures ahead'),
  look = async on => {
    await sw.setChecked(on);
    await p.waitForFunction(() => !document.querySelector('dialog[open] label.ck input').getAnimations().length);
    return p.evaluate(async () => [
      getComputedStyle(document.querySelector('dialog[open] label.ck input')).backgroundImage,
      (await import(new URL('js/core/saver.js', document.baseURI).href)).saving(),
    ]);
  },
  [on, off] = [await look(true), await look(false)];
check('"Save data" in Settings works, and one sees whether it is on', on[1] && !off[1] && on[0] !== off[0], [on, off]);

check('no errors on the page', !errs.length, errs);
await b.close();
s.close();
done();
