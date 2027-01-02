// Writes js/core/regions.js (states, provinces, deserts, seas and lakes for the place search), js/core/disputed.js (areas that more
// than one side claims) and js/core/borderlines.js (where countries meet, exactly) from Natural Earth and the lines of the US
// Department of State, which are in the public domain. These hardly ever change, so they are part of the code and not of the hourly
// data. Run it by hand after changing something here: node scripts/places.mjs [folder with the files]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { boxOf, spotOf } from './shapes.mjs';

const HOME = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/',
  OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../js/core/');
const read = async name =>
  JSON.parse(
    process.argv[2]
      ? await fs.readFile(path.join(process.argv[2], name + '.json'), 'utf8')
      : await (await fetch(HOME + name + '.geojson')).text(),
  ).features;
const r = (n, d = 1) => +n.toFixed(d);
const rings = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

/* ---- names of areas, with the box around them ---- */
// countries whose first level has hundreds of small parts are left out, or go by their well-known larger regions
const SKIP = new Set(['Slovenia', 'Latvia', 'Macedonia', 'Malta', 'Moldova', 'Kosovo', 'Uganda', 'Azerbaijan', 'The Bahamas', 'Seychelles', 'Montenegro', 'Maldives', 'Hong Kong S.A.R.', 'Cape Verde', 'Hungary', 'Thailand', 'Vietnam', 'Philippines', 'Antarctica']), // prettier-ignore
  GROUPED = { Italy: 'region', France: 'region', Spain: 'region', 'United Kingdom': 'geonunit' },
  // the counties people speak of, of the districts they have been divided into; those of Wales and Scotland that are not listed are whole
  COUNTIES = { Bedfordshire: 'Bedford|Central Bedfordshire|Luton', Berkshire: 'Bracknell Forest|Reading|Royal Borough of Windsor and Maidenhead|Slough|West Berkshire|Wokingham', Buckinghamshire: 'Buckinghamshire|Milton Keynes', Cambridgeshire: 'Cambridgeshire|Peterborough', Cheshire: 'Cheshire East|Cheshire West and Chester|Halton|Warrington', Cornwall: 'Cornwall', 'County Durham/Durham': 'Durham|Darlington|Hartlepool|Stockton-on-Tees', Cumbria: 'Cumbria', Derbyshire: 'Derbyshire|Derby', Devon: 'Devon|Plymouth|Torbay', Dorset: 'Dorset|Bournemouth|Poole', 'East Sussex': 'East Sussex|Brighton and Hove', Essex: 'Essex|Southend-on-Sea|Thurrock', Gloucestershire: 'Gloucestershire|South Gloucestershire', 'Greater Manchester': 'Bolton|Bury|Manchester|Oldham|Rochdale|Salford|Stockport|Tameside|Trafford|Wigan', Hampshire: 'Hampshire|Portsmouth|Southampton', Herefordshire: 'Herefordshire', Hertfordshire: 'Hertfordshire', 'Isle of Wight': 'Isle of Wight', 'Isles of Scilly': 'Isles of Scilly', Kent: 'Kent|Medway', Lancashire: 'Lancashire|Blackburn with Darwen|Blackpool', Leicestershire: 'Leicestershire|Leicester', Lincolnshire: 'Lincolnshire|North Lincolnshire|North East Lincolnshire', Merseyside: 'Merseyside|Knowsley|Liverpool|Sefton', Norfolk: 'Norfolk', 'North Yorkshire': 'North Yorkshire|York|Middlesbrough|Redcar and Cleveland', Northamptonshire: 'Northamptonshire', Northumberland: 'Northumberland', Nottinghamshire: 'Nottinghamshire|Nottingham', Oxfordshire: 'Oxfordshire', Rutland: 'Rutland', Shropshire: 'Shropshire|Telford and Wrekin', Somerset: 'Somerset|North Somerset|Bath and North East Somerset', 'South Yorkshire': 'Barnsley|Doncaster|Rotherham|Sheffield', Staffordshire: 'Staffordshire|Stoke-on-Trent', Suffolk: 'Suffolk', Surrey: 'Surrey', Sussex: 'East Sussex|West Sussex|Brighton and Hove', 'Tyne and Wear': 'Gateshead|Newcastle upon Tyne|North Tyneside|South Tyneside|Sunderland', Warwickshire: 'Warwickshire', 'West Midlands': 'Birmingham|Coventry|Dudley|Sandwell|Solihull|Walsall|Wolverhampton', 'West Sussex': 'West Sussex', 'West Yorkshire': 'Bradford|Calderdale|Kirklees|Leeds|Wakefield', Wiltshire: 'Wiltshire|Swindon', Worcestershire: 'Worcestershire', Yorkshire: 'North Yorkshire|York|East Riding of Yorkshire|Kingston upon Hull|Bradford|Calderdale|Kirklees|Leeds|Wakefield|Barnsley|Doncaster|Rotherham|Sheffield', 'East Riding of Yorkshire/East Yorkshire': 'East Riding of Yorkshire|Kingston upon Hull', 'Outer Hebrides/Western Isles': 'Eilean Siar', 'Orkney Islands/Orkney': 'Orkney', 'Shetland Islands/Shetland': 'Shetland Islands', 'Argyll and Bute/Argyll': 'Argyll and Bute', 'Perth and Kinross/Perthshire': 'Perthshire and Kinross', Ayrshire: 'East Ayrshire|North Ayshire|South Ayrshire', Lanarkshire: 'North Lanarkshire|South Lanarkshire', 'Isle of Anglesey/Anglesey': 'Anglesey', 'Highland/Scottish Highlands': 'Highland' },
  // in Wales and Scotland, as they are
  WHOLE = new Set('Aberdeenshire|Angus|Blaenau Gwent|Carmarthenshire|Ceredigion|Clackmannanshire|Conwy|Denbighshire|Dumfries and Galloway|East Lothian|Fife|Flintshire|Gwynedd|Inverclyde|Midlothian|Monmouthshire|Moray|Neath Port Talbot|Pembrokeshire|Powys|Renfrewshire|Scottish Borders|Torfaen|Vale of Glamorgan|West Lothian'.split('|')),
  ENGLISH = { Lombardia: 'Lombardy', Piemonte: 'Piedmont', Sardegna: 'Sardinia', Sicily: 'Sicily/Sicilia', Toscana: 'Tuscany', "Valle d'Aosta": 'Aosta Valley', 'Trentino-Alto Adige': 'Trentino-South Tyrol', Apulia: 'Apulia/Puglia', Bretagne: 'Brittany', Normandie: 'Normandy', Corse: 'Corsica', 'Bourgogne-Franche-Comté': 'Burgundy-Franche-Comté', Occitanie: 'Occitania', "Provence-Alpes-Côte-d'Azur": "Provence-Alpes-Côte d'Azur/Provence", 'Guyane française': 'French Guiana', Andalucía: 'Andalusia', Aragón: 'Aragon', 'Canary Is.': 'Canary Islands', 'Castilla y León': 'Castile and León', 'Castilla-La Mancha': 'Castile-La Mancha', Cataluña: 'Catalonia', 'Foral de Navarra': 'Navarre', 'Islas Baleares': 'Balearic Islands', 'País Vasco': 'Basque Country', Valenciana: 'Valencian Community' }, // prettier-ignore
  KIND = { 'Range/mtn': 'Mountains', 'Island group': 'Islands', 'Pen/cape': 'Peninsula', Geoarea: 'Region', Isthmus: 'Region', Foothills: 'Region', Gorge: 'Valley', Lowland: 'Plain', Voivodeship: 'Province', Commissiary: 'Department', Intendancy: 'Department', Préfecture: 'Prefecture', 'Autonomous region': 'Autonomous Region' }; // prettier-ignore
/* The short form people type: "Dagestan" for "Republic of Dagestan", "Hiroshima" for "Hiroshima Prefecture". */
const short = n =>
  n
    .replace(/^(?:Autonomous )?(?:Republic|Province|State|Region|Canton|County) of (?:the )?/i, '')
    .replace(
      / (?:Krai|Oblast|Republic|Prefecture|Province|Region|Governorate|County|Autonomous Okrug|Voivodeship|State|Department)$/i,
      '',
    );
const rows = [];
/* Names that are wrong or out of date in Natural Earth, with the older one behind it where people still type that */
const FIXED = {
    'Enugu Nigeria': 'Niger Delta',
    Odessa: 'Odesa/Odessa',
    'of Bougainville': 'Bougainville',
    'West Soudan': 'West Darfur',
    'Appennino Ligure': 'Apennines/Apennine Mountains/Appennini',
    'Cordillera Blanca': 'Cordillera Central',
    'Columbia Kootenay Mountain': 'Columbia Mountains',
    'Crystal Mountain': 'Crystal Mountains',
    'Serra da Mantiquiera': 'Serra da Mantiqueira/Mantiqueira Mountains',
    Ahag: 'Ahaggar Mountains/Hoggar Mountains',
    'Tikahtnu Inlet': 'Cook Inlet/Tikahtnu Inlet',
    'Northern Red Sea': 'Northern Red Sea/Semenawi Keyih Bahri',
    Uruzgan: 'Uruzgan/Urozgan',
    'Stanovoy Range|Plateau': 'Stanovoy Highlands/Stanovoy Upland',
    // the whole coast, and not the region around Mogadishu
    'Banadir|Region': 'Banaadir Coast/Benadir Coast',
    'Amazon basin': 'Amazon basin/Amazon',
    Amazon: 'Mouth of the Amazon',
    // only the wide water at their end, and RIVERS has the whole of them
    'Columbia River': 'Mouth of the Columbia River',
    Yangtze: 'Mouth of the Yangtze',
  },
  SORT = { 'Iberian Peninsula': 'Peninsula', Labrador: 'Region' },
  /* Where the shape is only a sliver of the water, lies beside the place or says little about it: latitude, longitude and the box */
  PLACED = {
    'Drake Passage|': [-58.5, -65, -70, -62.5, -56, -55.5],
    'Scotia Sea|': [-57.5, -40, -55, -61, -26, -53.5],
    'Ross Sea|': [-75, -175, 160, -85.2, 205, -71.5],
    'Luzon Strait|': [20.5, 121, 120, 18.6, 122.3, 22],
    'Salt Range|': [32.6, 72.5, 71.3, 32.2, 73.8, 33.1],
    'Cordillera Real|': [-16.1, -68.2, -69, -17, -67.5, -15.4],
    'Govisümber|MN': [46.4, 108.4, 107.7, 45.8, 109.1, 46.9],
    'Kiribati|KI': [1.4, 173, 172.7, -2.7, 176.9, 3.5], // the islands around the capital
    'Aleutian Islands|': [52.1, -173.5],
    'Azores|PT': [38.6, -28],
    'Hawaiian Islands|': [20.8, -156.9], // and not the reefs that go on for 2,000 km
    'Hawaii|US': [20.8, -156.9],
    'Fiji|': [-17.8, 178],
    'White Sea|': [65.5, 38],
    'Transantarctic Mountains|': [-84.3, 166.5],
    'Pitcairn Islands|PN': [-25.1, -130.1], // the only one with people on it
    // in the file the shape of Aitutaki is called Palmerston, and the one of Manuae Aitutaki
    'Aitutaki|CK': [-18.9, -159.8, -159.9, -19, -159.7, -18.8],
    'Palmerston Island|CK': [-18.1, -163.2, -163.3, -18.2, -163.1, -18],
  };
const add = (names, kind, cc, polys, at) => {
  // some kinds are given in two languages or ways, as "Voivodeship|Province"
  const first = kind.split('|')[0],
    sort = KIND[first] || first;
  if (cc !== 'US') names = names.map(x => FIXED[`${x}|${sort}`] || FIXED[x] || x);
  const [n, ...more] = [...new Set(names.flatMap(x => (x ? x.split('/') : [])).map(x => x.trim()))],
    right = PLACED[`${n}|${cc}`],
    b = right?.[2] ? right.slice(2) : boxOf(polys),
    [x, y] = right ? [right[1], right[0]] : spotOf(polys, b, at),
    [w, s, e, top] = b.map(v => r(v)),
    // a small island can be so flat that its middle is rounded out of its box
    row = [[n, ...more].join('/'), SORT[n] || sort, cc, Math.min(top, Math.max(s, r(y))), r(x), w, s, e, top];
  if (row.join('|').split('|').length !== 9 || !row.slice(3).every(Number.isFinite)) throw new Error('A broken line: ' + row);
  rows.push(row.join('|'));
};
/* Provinces that stand in the file under the name of another one. The name that GeoNames has for the same shape is told beside it, and
   here that is the right one: Panjshir is called Parwan, and in Guyana and Eritrea nearly all of them are mixed up. */
const MIXED = { AF: /^(Uruzgan|Parwan)$/, EC: /^(Napo|Tungurahua)$/, ER: /^(Anseba|Debub$|Maekel|Semenawi)/, GY: /./ },
  nameOf = p =>
    MIXED[p.iso_a2]?.test(p.name)
      ? [p.gn_name.replace(/^(?:Provincia del? |Wilayat-e )| Region$/g, '')]
      : p.iso_a2 === 'US'
        ? [p.name]
        : [p.name_en || p.name, short(p.name_en || p.name), p.name];
{
  const groups = new Map(),
    british = new Map();
  for (const f of await read('ne_10m_admin_1_states_provinces')) {
    const p = f.properties,
      by = GROUPED[p.admin];
    if (!p.name || SKIP.has(p.admin) || !/^[A-Z]{2}$/.test(p.iso_a2)) continue;
    if (p.admin === 'United Kingdom') british.set(p.name, rings(f.geometry));
    if (by) {
      const k = p[by] || p.name;
      (groups.get(k) || groups.set(k, { cc: p.iso_a2, polys: [], by }).get(k)).polys.push(...rings(f.geometry));
      continue;
    }
    if (p.name === 'Crimea') add(['Crimea'], 'Peninsula', 'UA RU', rings(f.geometry), [p.longitude, p.latitude]);
    else if (p.name !== 'Sevastopol')
      add(nameOf(p), p.type_en || 'Region', p.iso_a2, rings(f.geometry), [p.longitude, p.latitude]);
  }
  for (const [k, g] of groups)
    add([ENGLISH[k] || k, ...(ENGLISH[k] ? [k] : [])], g.by === 'geonunit' ? 'Country of the UK' : 'Region', g.cc, g.polys);
  for (const [k, of] of [...Object.entries(COUNTIES), ...[...WHOLE].map(k => [k, k])]) {
    const polys = of.split('|').map(n => british.get(n));
    if (polys.includes(undefined)) throw new Error('Not in the United Kingdom: ' + of);
    add([k], 'County', 'GB', polys.flat());
  }
}
{
  /* "Lake Ontario" and not only "Ontario", with the other name behind it */
  const lake = p => {
    const [a, b] = [p.name_en || p.name, p.name];
    return /lake|sea|lough|loch/i.test(a) || !/lake|sea|lough|loch/i.test(b) ? [a, a.includes(b) ? '' : b] : [b, ''];
  };
  const joined = new Map(),
    put = (name, alt, kind, f) => {
      const k = name + '|' + kind;
      (joined.get(k) || joined.set(k, { name, alt, kind, polys: [] }).get(k)).polys.push(...rings(f.geometry));
    };
  for (const f of await read('ne_50m_geography_regions_polys')) {
    const p = f.properties;
    // countries, states and Crimea are in the lists already
    if (
      p.SCALERANK > 4 ||
      !p.NAME_EN ||
      /^(CRIMEA|INDIA|JAPAN|PHILIPPINES|NEW ZEALAND|ICELAND|MADAGASCAR|SRI LANKA|KIRIBATI)$/.test(p.NAME)
    )
      continue;
    const n = p.NAME_EN[0].toUpperCase() + p.NAME_EN.slice(1);
    put(n, '', KIND[p.FEATURECLA] || p.FEATURECLA, f);
  }
  for (const f of await read('ne_50m_geography_marine_polys')) {
    const p = f.properties;
    put(p.name_en || p.name, '', p.featurecla === 'river' ? 'River' : 'Sea', f);
  }
  for (const f of await read('ne_50m_lakes'))
    if (f.properties.name && !/Reservoir|Rés/.test(f.properties.name)) put(...lake(f.properties), 'Lake', f);
  // "Alaska" and "Sicily" are there once, as the state and the region
  const had = rows.map(l => l.split('|')).map(l => [l[0].split('/'), l.slice(5).map(Number)]),
    within = (a, b) =>
      (a[0] + a[2]) / 2 > b[0] && (a[0] + a[2]) / 2 < b[2] && (a[1] + a[3]) / 2 > b[1] && (a[1] + a[3]) / 2 < b[3];
  for (const { name, alt, kind, polys } of joined.values())
    if (!had.some(([ns, b]) => ns.includes(name) && within(boxOf(polys), b))) add([name, alt], kind, '', polys);
}

/* The regions of Japan, which are no provinces there. Tohoku is a small town too, which nobody means. */
rows.push(
  ...`
Tohoku/Tōhoku Region/Tohoku Region|Region|JP|38.9|140.6|139.1|36.8|142.1|41.6
Kanto/Kantō Region/Kanto Region|Region|JP|36.1|139.6|138.4|34.9|140.9|37.2
Chubu/Chūbu Region/Chubu Region|Region|JP|36.1|137.8|135.4|34.6|139.9|38.6
Hokuriku/Hokuriku Region|Region|JP|36.6|137|135.4|35.3|139.9|38.6
Tokai/Tōkai Region/Tokai Region|Region|JP|35.1|137.3|135.9|33.7|139.2|36.5
Kansai/Kansai Region/Kinki/Kinki Region|Region|JP|34.8|135.6|134.3|33.4|136.9|35.8
Chugoku/Chūgoku Region/Chugoku Region|Region|JP|34.9|132.7|130.8|33.7|134.5|36.4`
    .trim()
    .split('\n'),
);
/* Great rivers: a spot about half way, and the box around all of it, out of Natural Earth's ne_10m_rivers_lake_centerlines. In that file
   they lie in pieces under several names each, so these are written down here. Where a country, a state or a town has the same name,
   only the one with "River" is given. */
rows.push(
  ...`
Danube River/Danube/Donau|River||44.8|20.5|8.2|43.7|29.7|49
Rhine River/Rhine/Rhein|River||50.4|7.6|4.1|46.6|9.6|51.9
Elbe River/Elbe/Labe|River||51.9|12.7|8.7|50|15.9|53.5
Oder River/Oder/Odra|River||52.3|14.6|14.1|49.6|18.4|53.6
Vistula River/Vistula/Wisła|River|PL|52.2|21|18.1|49.6|22|54.4
Seine River/Seine|River|FR|48.9|2.3|0.1|47.5|4.7|49.5
Loire River|River|FR|47.4|0.7|-2.2|44.8|4.3|47.9
Rhône River|River||44.9|4.9|4.4|43.5|8.4|46.6
Garonne River/Garonne|River||44.2|0.6|-0.6|42.6|1.4|45
Po River|River|IT|45.1|9.7|7.1|44.6|12.5|45.2
Tiber River/Tiber/Tevere|River|IT|41.9|12.5|12|41.7|12.6|43.8
Ebro River/Ebro|River|ES|41.7|-0.9|-4.3|40.7|0.9|43
Tagus River/Tagus/Tejo River/Tajo River|River||39.7|-7.6|-9.3|39.1|-1.6|40.9
Douro River/Douro/Duero River|River||41.5|-5.7|-8.6|41|-2.4|42
Guadalquivir River/Guadalquivir|River|ES|37.9|-4.8|-6.2|36.9|-2.8|38.2
Meuse River/Maas River|River||50.6|5.6|4.2|48|6.2|51.8
Dnieper River/Dnieper/Dnipro River|River||48.5|35.1|30|46.6|35.2|55.9
Dniester River/Dniester|River||48.4|27.8|22.8|46.1|30.5|49.6
Southern Bug River/Southern Bug/Pivdennyi Buh|River||47.8|31.1|26.5|46.9|31.8|49.6
Donets River/Seversky Donets/Siverskyi Donets|River||49|38.5|36.4|47.6|40.9|51
Don River|River|RU|50.4|40.1|38.3|47.1|44|54.1
Volga River/Volga|River|RU|53.2|50.1|32.6|45.8|50.2|58.3
Kama River|River|RU|58|56.2|49.4|55.2|56.7|60.5
Neva River/Neva|River|RU|59.9|30.5|30.2|59.8|31.4|60.2
Ural River|River||51.2|51.4|51.1|46.9|59.4|54.7
Ob River|River|RU|61.1|68.8|65|52.3|85.1|66.8
Irtysh River/Irtysh|River||55|73.4|68.1|47|90.3|61.1
Yenisei River/Yenisei/Yenisey|River|RU|61.6|90|83.2|51.6|94.5|70.1
Angara River/Angara|River|RU|56.3|101.8|93|51.9|104.9|59
Lena River|River|RU|62|129.9|105.1|53.8|130.1|73
Kolyma River/Kolyma|River|RU|65.5|151.3|145.2|61.4|160.8|68.8
Amur River/Heilong Jiang/Heilongjiang River|River||50.2|127.6|121.4|47.7|140.7|53.6
Tigris River/Tigris|River||34.6|43.7|39.2|31|47.5|38.5
Euphrates River/Euphrates|River||35.3|40.2|37.8|30.9|47.5|40.2
Jordan River/River Jordan|River||32.3|35.6|35.4|31.2|35.9|33.6
Litani River/Litani|River|LB|33.6|35.7|35.2|33.2|36.2|34.1
Kura River|River||41.7|44.8|42.4|39.4|49.4|42.1
Aras River/Araxes|River||39.1|45.4|43.5|38.9|48.5|40.8
Amu Darya River/Amu Darya|River||37.4|66.1|58.3|36.7|72.7|44.4
Syr Darya River/Syr Darya|River||44.9|65.5|60.9|40.2|70.4|46.1
Helmand River|River||31.6|64.3|61.6|30.2|68.5|34.6
Indus River/Indus|River||31.8|71|67.5|23.9|79.7|35.8
Sutlej River/Sutlej|River||31|74.5|71|29.4|81.4|31.8
Ganges River/Ganges/River Ganges/Ganga|River||25.3|83|78|22|90.4|30.9
Yamuna River/Yamuna|River|IN|27.2|78|77.1|25.3|81.9|30.9
Brahmaputra River/Brahmaputra/Yarlung Tsangpo|River||26.2|91.7|82.4|23.5|95.5|30.4
Godavari River/Godavari|River|IN|18.8|79.5|73.7|16.3|82.3|20
Krishna River|River|IN|16.5|80.6|73.8|15.9|80.9|18
Narmada River|River|IN|22.3|76.2|73.1|21.8|81.6|23.1
Irrawaddy River/Irrawaddy/Ayeyarwady River|River|MM|22|96|94.7|16|97.5|25.7
Salween River/Salween/Thanlwin River/Nu River|River||19.1|97.5|91.5|16.6|99.1|31.9
Mekong River/Mekong/Lancang River|River||18|102.6|96.9|10|106.1|32
Chao Phraya River/Chao Phraya|River|TH|15.2|100.1|100|13.5|100.6|15.7
Yangtze River/Yangtze/Chang Jiang/Yangzi River|River|CN|30.6|114.3|90.8|26|121.9|34.8
Yellow River/Huang He/Huanghe River|River|CN|40.5|109.8|96.2|33.3|119.2|40.9
Yalu River/Amnok River|River||40.1|124.4|124.4|40.1|128.3|41.9
Tumen River|River||42.6|129.8|128.2|42|130.7|43
Murray River|River|AU|-34.2|142.2|139.3|-37|148.2|-34
Darling River|River|AU|-31.6|143.4|141.9|-34.1|147.4|-29.9
Nile River/Nile|River||21.8|31.3|30.2|-0.9|34|31.5
Blue Nile River|River||11.8|34.4|32.5|9.8|38.5|15.6
White Nile River|River||12.5|32.8|30.2|3.6|32.8|15.6
Niger River|River||13.5|2.1|-10.8|4.4|6.8|17.1
Senegal River|River||16.2|-13.5|-16.5|13.8|-10.9|16.7
Congo River|River||0.1|18.2|13.2|-11.7|27.1|2.2
Zambezi River|River||-17.9|25.8|22.5|-18.8|36.5|-11.1
Limpopo River|River||-22.2|30|27|-25.2|33.7|-22.1
Orange River|River||-28.5|21.2|16.5|-30.7|29.1|-28
Mississippi River|River|US|35.1|-90.1|-95.3|28.9|-89|47.5
Missouri River|River|US|41.3|-95.9|-112|38.5|-90.1|48.2
Ohio River|River|US|38.3|-85.8|-89.2|37|-80|40.7
Arkansas River|River|US|36.1|-96|-106.4|33.8|-91.1|39.2
Colorado River|River||36.1|-112.1|-115.2|32|-105.8|40.4
Snake River|River|US|43.6|-116.9|-119.1|42.5|-110.6|46.7
Columbia River|River||45.6|-121.2|-124.1|45.6|-115.9|52.1
Rio Grande River/Rio Bravo del Norte|River||29.6|-104.4|-107.4|25.8|-97.1|37.8
Tennessee River|River|US|34.8|-87.6|-88.6|34.4|-84|37.1
Hudson River|River|US|41.7|-73.9|-74.2|40.7|-73.6|44.1
Delaware River|River|US|40.2|-74.8|-75.4|39.6|-74.6|42.4
Potomac River|River|US|39|-77.2|-79.6|37.9|-77.1|39.7
St. Lawrence River/Saint Lawrence River|River||46.8|-71.2|-76.5|44.1|-67|49.3
Yukon River|River||64.7|-156|-164.9|61.6|-134.9|66.6
Mackenzie River|River|CA|65.3|-126.8|-135.6|61|-113.7|69.3
Fraser River|River|CA|52.1|-122.3|-123|49.1|-118.3|54.3
Orinoco River/Orinoco|River||8.2|-63.5|-67.9|2.1|-61.1|9.7
Magdalena River|River|CO|7.1|-73.9|-76.5|1.9|-73.8|11.1
Amazon River/Rio Amazonas|River||-3.1|-59.9|-73.5|-4.4|-50|-1.6
Madeira River|River||-8.8|-63.9|-65.5|-10.4|-58.7|-3.3
Paraná River/Rio Paraná|River||-27.4|-55.9|-60.8|-34|-50.5|-19
Paraguay River|River||-25.3|-57.7|-58.7|-27.3|-56|-14.3
Uruguay River|River||-31.4|-58|-58.2|-34|-49.7|-27.1
São Francisco River|River|BR|-9.4|-40.5|-45.4|-19.1|-36.4|-8.5
Sava River|River||45.1|18|15.2|44.6|20.5|46
Drava River|River||45.6|18.7|12.3|45.5|18.9|46.8
Drina River/Drina|River||44.3|19.1|18.8|43.3|19.6|44.9
Tisza River/Tisza/Tisa River|River||46.3|20.1|20|45.1|24.9|48.4
Maritsa River/Evros River|River||41.7|26.5|23.7|40.7|26.6|42.3
Western Bug River/Western Bug/Bug River|River||52.1|23.6|20.7|49.9|25|52.7
Daugava River/Western Dvina|River||55.9|26.5|24.1|55.1|32.3|57.1
River Thames/Thames/Thames River|River|GB|51.5|-0.1|-2.1|51.4|0.4|51.8
`
    .trim()
    .split('\n'),
);

/* ---- disputed areas ---- */
/* Leaves out the points of a line that lie closer than `by` degrees to it (Douglas and Peucker). */
function thin(l, by) {
  if (l.length < 3) return l;
  const [a, b] = [l[0], l.at(-1)],
    dx = b[0] - a[0],
    dy = b[1] - a[1],
    len = Math.hypot(dx, dy);
  let far = 0,
    at = 0;
  for (let i = 1; i < l.length - 1; i++) {
    const d = len ? Math.abs((l[i][0] - a[0]) * dy - (l[i][1] - a[1]) * dx) / len : Math.hypot(l[i][0] - a[0], l[i][1] - a[1]);
    if (d > far) [far, at] = [d, i];
  }
  return far > by ? [...thin(l.slice(0, at + 1), by).slice(0, -1), ...thin(l.slice(at), by)] : [a, b];
}
// [name, names in Natural Earth, who claims it, what a reader should know, side: the country whose side of the exact border it is on,
// where such a border runs along it, like the line of control in Kashmir]
const AREAS = [
  ['Crimea', ['Crimea'], 'Russia and Ukraine', 'Held by Russia since 2014. The UN General Assembly and most countries count it as part of Ukraine.'],
  ['Western Sahara', ['W. Sahara'], 'Morocco and the Polisario Front', 'Morocco holds most of it, the Polisario Front the rest. The UN lists it as a territory whose people have yet to decide.', 'EH'],
  ['Jammu and Kashmir', ['Jammu and Kashmir'], 'India and Pakistan', 'Held by India.', 'IN'],
  ['Azad Kashmir', ['Azad Kashmir'], 'India and Pakistan', 'Held by Pakistan.', 'PK'],
  ['Gilgit-Baltistan', ['Gilgit-Baltistan'], 'India and Pakistan', 'Held by Pakistan.', 'PK'],
  ['Siachen Glacier', ['Siachen Glacier'], 'India and Pakistan', 'Held by India since 1984.', 'IN'],
  ['Aksai Chin', ['Aksai Chin'], 'China and India', 'Held by China.', 'CN'],
  ['Shaksgam Valley', ['Shaksam Valley'], 'China and India', 'Held by China.'],
  ['Arunachal Pradesh', ['Arunachal Pradesh'], 'China and India', 'Held by India.', 'IN'],
  ['Golan Heights', ['Golan Heights'], 'Israel and Syria', 'Held by Israel since 1967. The UN counts it as occupied Syrian land.', 'IL'],
  ['Shebaa Farms', ['Shebaa Farms'], 'Israel, Lebanon and Syria', 'Held by Israel since 1967. Lebanon says it is Lebanese, the UN counts it with the Golan Heights.', 'IL'],
  ['East Jerusalem', ['East Jerusalem'], 'Israel and Palestine', 'Held by Israel since 1967. The UN counts it as occupied Palestinian land.', 'PS'],
  ['Abkhazia', ['Abkhazia'], 'its own government and Georgia', 'It runs itself with the help of Russia. Most countries count it as part of Georgia.', 'GE'],
  ['South Ossetia', ['South Ossetia'], 'its own government and Georgia', 'It runs itself with the help of Russia. Most countries count it as part of Georgia.', 'GE'],
  ['Transnistria', ['Transnistria'], 'its own government and Moldova', 'It runs itself with the help of Russia. All UN members count it as part of Moldova.', 'MD'],
  ['Southern Kuril Islands', ['Kuril Is.'], 'Japan and Russia', 'Held by Russia since 1945.'],
  ['Abyei', ['Abyei'], 'South Sudan and Sudan', 'It is to have a special status until its people have voted.'],
  ['Halayib Triangle', ['Halayib Triangle'], 'Egypt and Sudan', 'Held by Egypt.'],
  ['Ilemi Triangle', ['Ilemi Triangle'], 'Kenya and South Sudan', 'Held by Kenya.'],
  ['Essequibo', ['West of Essequibo River'], 'Guyana and Venezuela', 'Held by Guyana.', 'GY'],
  ['Corner of Artigas / Rincón de Artigas', ['Corner of Artigas'], 'Brazil and Uruguay', 'Held by Brazil.', 'BR'],
  ['Gibraltar', ['Gibraltar'], 'Spain and the United Kingdom', 'Held by the United Kingdom.', 'GI'],
  ['Senkaku / Diaoyu Islands', ['Pinnacle Is.'], 'China, Japan and Taiwan', 'Held by Japan.'],
  ['Dokdo / Takeshima', ['Dokdo'], 'Japan and South Korea', 'Held by South Korea.'],
  ['Paracel Islands', ['Paracel Is.'], 'China, Taiwan and Vietnam', 'Held by China.'],
  ['Spratly Islands', ['Spratly Is.'], 'China, Taiwan, Vietnam, the Philippines, Malaysia and Brunei', 'Several of them hold some of the islands.'],
]; // prettier-ignore
const fine = await read('ne_10m_admin_0_disputed_areas'),
  regions = (await read('ne_10m_admin_1_states_provinces')).filter(f =>
    /^(Donets'k|Luhans'k|Kherson|Zaporizhzhya)$/.test(f.properties.name || ''),
  ),
  size = ring => Math.max(...[0, 1].map(k => Math.max(...ring.map(c => c[k])) - Math.min(...ring.map(c => c[k])))),
  /* a rock in the sea gets a square with some water around it, or nobody would ever hit it */
  square = ring => {
    const [w, s, e, n] = boxOf([[ring]]).map((v, i) => r(v + (i < 2 ? -0.03 : 0.03), 2));
    return [[w, s], [e, s], [e, n], [w, n], [w, s]]; // prettier-ignore
  },
  shape = (fs, by) =>
    fs
      .flatMap(f => rings(f.geometry))
      .map(p => (by && size(p[0]) < 0.12 ? square(p[0]) : thin(p[0], by).map(c => c.map(v => r(v, by > 0.01 ? 2 : 3)))))
      .map(l => l.filter((c, i) => !i || c[0] !== l[i - 1][0] || c[1] !== l[i - 1][1]))
      .filter(l => l.length > 3);
const out = AREAS.map(([n, from, by, say, side]) => ({
  n,
  by,
  say,
  side,
  g: shape(
    fine.filter(f => from.includes(f.properties.BRK_NAME)),
    /^(Gibraltar|Shebaa Farms)$/.test(n) ? 0 : 0.002, // small, but on land: their own outline and no square
  ),
}));
for (const a of out) if (!a.g.length) throw new Error('No outline for ' + a.n);
out.push({
  n: 'Eastern and southern Ukraine',
  in: 'UA',
  say: 'Russia has claimed this region since 2022 and holds part of it. The UN General Assembly and most countries count it as part of Ukraine.',
  g: shape(regions, 0.03),
});
/* Small islands and reefs, as boxes: west, south, east, north. They have no water around them in which the dispute counts as well. Islands
   in a river have other countries close by, so they have their outline, a point a hundred metres or so, from OpenStreetMap (ODbL). */
const box = ([w, s, e, n]) => [[w, s], [e, s], [e, n], [w, n], [w, s]], // prettier-ignore
  outline = l => Array.from({ length: l.length / 2 }, (_, i) => l.slice(2 * i, 2 * i + 2)),
  ISLETS = [
  ['Scarborough Shoal', 'China, Taiwan and the Philippines', 'China has controlled who gets there since 2012.', [[117.73, 15.1, 117.86, 15.24]]],
  ['Imia / Kardak', 'Greece and Turkey', 'Two islets where nobody lives.', [[27.143, 37.046, 27.152, 37.051]]],
  ['Machias Seal Island', 'Canada and the United States', 'Canada runs the lighthouse there.', [[-67.105, 44.498, -67.092, 44.509], [-67.09, 44.536, -67.085, 44.54]]],
  ['Perejil Island', 'Morocco and Spain', 'Nobody lives there. After a clash in 2002 both agreed to leave it empty.', [[-5.424, 35.9118, -5.4152, 35.9172]]],
  ['Abu Musa', 'Iran and the United Arab Emirates', 'Held by Iran since 1971.', [[55.008, 25.855, 55.058, 25.901]]],
  ['Greater Tunb', 'Iran and the United Arab Emirates', 'Held by Iran since 1971.', [[55.284, 26.246, 55.325, 26.284]]],
  ['Lesser Tunb', 'Iran and the United Arab Emirates', 'Held by Iran since 1971.', [[55.137, 26.234, 55.158, 26.25]]],
  ['Brazilian Island / Isla Brasilera', 'Brazil and Uruguay', 'An island in the Uruguay River. Held by Brazil.', [[-57.6304, -30.1779, -57.6129, -30.1804, -57.6071, -30.1835, -57.6129, -30.1883, -57.6157, -30.1883, -57.6245, -30.1859, -57.6324, -30.1863, -57.6443, -30.192, -57.6392, -30.1807, -57.6366, -30.1792, -57.6304, -30.1779]]],
  ['Vukovar Island / Vukovarska ada', 'Croatia and Serbia', 'An island in the Danube. Held by Serbia.', [[19.0109, 45.3584, 19.0144, 45.3573, 19.0207, 45.3528, 19.0243, 45.3513, 19.0399, 45.349, 19.0475, 45.3485, 19.0537, 45.3454, 19.0311, 45.345, 19.0251, 45.3474, 19.0152, 45.3528, 19.0111, 45.3565, 19.0102, 45.3579, 19.0109, 45.3584]]],
  ['Šarengrad Island / Šarengradska ada', 'Croatia and Serbia', 'An island in the Danube. Held by Serbia.', [[19.251, 45.2719, 19.2554, 45.2716, 19.2583, 45.27, 19.2609, 45.2648, 19.2613, 45.2604, 19.2587, 45.2553, 19.2576, 45.2496, 19.2587, 45.2454, 19.2475, 45.2476, 19.2328, 45.2535, 19.204, 45.2631, 19.2106, 45.2627, 19.2216, 45.264, 19.2352, 45.2672, 19.244, 45.2706, 19.251, 45.2719]]],
  ['Banc du Geyser', 'the Comoros, France and Madagascar', 'A reef that is mostly under water.', [[46.42, -12.37, 46.5, -12.28]]],
  ['Hans Island', undefined, 'Canada and Denmark have shared this island since 2022. The border runs across it.', [[-66.5, 80.818, -66.41, 80.836]], 'GL'],
]; // prettier-ignore
for (const [n, by, say, g, held] of ISLETS)
  out.push({ n, by, in: held, say, tight: true, shared: held && true, g: g.map(l => (l.length > 4 ? outline(l) : box(l))) });
/* ---- where countries meet ---- */
/* The outlines in data/countries.json are made for drawing: a border can lie some kilometres off, and small islands are missing.
   The borders for telling which country a spot is in come from the Large Scale International Boundaries of the US Department of
   State, which are in the public domain and mostly within 100 m of the truth, rivers and lakes included. They name the two
   countries of a line but not its sides. Those, the islands and the few borders that are not in there come from Natural Earth. */
const exact = await read('ne_10m_admin_0_countries'),
  codeOf = ({ properties: p }) => (/^[A-Z]{2}$/.test(p.ISO_A2_EH) ? p.ISO_A2_EH : p.NAME_LONG),
  coarse = (await read('ne_50m_admin_0_countries')).flatMap(f =>
    rings(f.geometry).map(p => ({ code: codeOf(f), ring: p[0], box: around(p[0]) })),
  ),
  whole = (c, by = 1000) => c.map(v => Math.round(v * by)),
  km = (a, b) => 111.2 * Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]); // good enough for short ways
function around(ring) {
  const b = [180, 90, -180, -90];
  for (const c of ring) for (const k of [0, 1]) [b[k], b[k + 2]] = [Math.min(b[k], c[k]), Math.max(b[k + 2], c[k])];
  return b;
}
const lands = exact.flatMap(f => rings(f.geometry).map(p => ({ code: codeOf(f), p, box: around(p[0]) }))),
  inRing = (ring, [x, y]) => {
    let c = false;
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  },
  landAt = ([x, y]) =>
    lands.find(
      ({ p, box: b }) =>
        x > b[0] && x < b[2] && y > b[1] && y < b[3] && inRing(p[0], [x, y]) && !p.slice(1).some(h => inRing(h, [x, y])),
    )?.code;

/* One file out of a ZIP file in memory. */
function unzip(buf, file) {
  let e = buf.length - 22;
  while (buf.readUInt32LE(e) !== 0x06054b50) e--;
  for (let at = buf.readUInt32LE(e + 16); buf.readUInt32LE(at) === 0x02014b50;) {
    const [n, more, note] = [28, 30, 32].map(k => buf.readUInt16LE(at + k));
    if (file.test(buf.toString('utf8', at + 46, at + 46 + n))) {
      const off = buf.readUInt32LE(at + 42),
        from = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28),
        body = buf.subarray(from, from + buf.readUInt32LE(at + 20));
      return buf.readUInt16LE(at + 10) ? zlib.inflateRawSync(body) : body;
    }
    at += 46 + n + more + note;
  }
  throw new Error('Not in the ZIP file: ' + file);
}
/* The lines of the Department of State: [{ a, b: the two codes, pocket: name of the second one, label, way: [[x, y], ...] }] */
async function stateLines() {
  const zip = unzip(
      process.argv[2]
        ? await fs.readFile(path.join(process.argv[2], 'LSIB.zip'))
        : Buffer.from(await (await fetch('https://data.geodata.state.gov/LSIB.zip')).arrayBuffer()),
      /LSIB.*\.zip$/,
    ),
    [shp, dbf] = [/\.shp$/, /\.dbf$/].map(x => unzip(zip, x)),
    fields = [];
  for (let at = 32, from = 1; dbf[at] !== 13; at += 32) {
    fields.push([dbf.toString('latin1', at, at + 11).replace(/\0.*$/, ''), from, dbf[at + 16]]);
    from += dbf[at + 16];
  }
  const [head, long] = [dbf.readUInt16LE(8), dbf.readUInt16LE(10)],
    out = [];
  for (let at = 100, row = 0; at < shp.length; at += 8 + 2 * shp.readInt32BE(at + 4), row++) {
    const told = Object.fromEntries(
        fields.map(([n, from, size]) => {
          const x = head + row * long + from;
          return [n, dbf.toString('utf8', x, x + size).trim()];
        }),
      ),
      parts = shp.readInt32LE(at + 44),
      starts = Array.from({ length: parts }, (_, i) => shp.readInt32LE(at + 52 + 4 * i)).concat(shp.readInt32LE(at + 48)),
      xy = at + 52 + 4 * parts;
    for (let i = 0; i < parts; i++) {
      const way = [];
      for (let k = starts[i]; k < starts[i + 1]; k++)
        way.push([shp.readDoubleLE(xy + 16 * k), shp.readDoubleLE(xy + 16 * k + 8)]);
      out.push({ a: told.CC1, b: told.CC2, pocket: told.COUNTRY2, label: told.LABEL, way });
    }
  }
  return out;
}
/* Every stretch that is in the outlines of both countries in Natural Earth, as lines. */
function shared(one, two) {
  const name = c => c[0].toFixed(5) + ' ' + c[1].toFixed(5),
    of = code => lands.filter(l => l.code === code).flatMap(l => l.p),
    there = new Set(of(two).flatMap(r => r.slice(1).flatMap((c, i) => [name(r[i]) + '|' + name(c), name(c) + '|' + name(r[i])]))),
    out = [];
  for (const r of of(one)) {
    let way;
    for (let i = 1; i < r.length; i++)
      if (!there.has(name(r[i - 1]) + '|' + name(r[i]))) way = undefined;
      else if (way) way.push(r[i]);
      else out.push((way = [r[i - 1], r[i]]));
  }
  return out;
}
/* What stands beside a line, `far` km to its left and to its right, at some hundred places along it: [[number of the point, left, right], ...] */
const sides = (way, far) => {
  const step = Math.max(1, Math.floor(way.length / 300)),
    out = [];
  for (let i = step; i < way.length; i += step) {
    const [a, b] = [way[i - step], way[i]],
      k = Math.cos((a[1] * Math.PI) / 180),
      [dx, dy] = [(b[0] - a[0]) * k, b[1] - a[1]],
      d = far / 111.2 / (Math.hypot(dx, dy) || 1),
      beside = s => landAt([(a[0] + b[0]) / 2 - (s * dy * d) / k, (a[1] + b[1]) / 2 + s * dx * d]);
    out.push([i, beside(1), beside(-1)]);
  }
  return out;
};
/* The north side of the strip between the two parts of Cyprus, which is not in the public domain files: read from OpenStreetMap
   (ODbL) on 2027-01-01, as the map shows it. Ten-thousandths of a degree, west to east. */
// prettier-ignore
const CYPRUS = [
  '325985 351791|17 -37|17 -22|17 -4|59 4|81 18|24 11|23 23|19 45|1 35|11 16|28 14',
  '327102 351833|-39 -138|-3 -54|10 -92|47 -73|64 -55|97 -3|65 -15|79 5|56 -7|34 -26|51 -81|56 -11|93 12|78 -24|28 -16|48 -7|54 -67|72 -65|37 -23|30 -28|130 -91|73 -47|23 -44|64 -50|61 -10|23 -11|55 20|8 -2|1 -9|33 -10|44 20|32 25|14 52|-20 79|8 35|139 47|85 8|13 6|42 2|33 -13|55 4|120 -47|20 -24|72 -36|67 10|15 7|14 20|62 12|89 1|58 22|60 -6|88 92|45 30|97 45|24 22|46 67|52 26|2 17|20 35|6 41|60 44|59 25|57 2|52 73|29 4|39 25|97 46|203 44|28 20|54 12|25 16|43 12|58 1|55 -13|36 -17|18 -2|49 17|61 -9|39 -34|16 -35|-5 -12|6 -34|28 -21|27 4|12 -11|19 22|9 -7|36 15|-4 25|41 2|36 29|13 16|-1 10|6 2|-3 10|16 41|78 78|79 44|38 37|17 42|31 23|17 8|29 2|24 14|45 3|38 9|53 -1|182 -26|50 -24|64 -19|47 6|27 -1|2 -6|131 -55|0 -8|77 -21|49 -2|30 -25|54 -12|25 -21|29 -35|18 4|36 -9|-1 -13|12 -9|102 -11|21 8|-4 21|28 11|59 -33|10 -14|23 1|16 -6|-4 -7|43 -21|35 9|32 -11|21 -1|100 34|16 0|21 -13|17 0|37 20|39 45|27 -6|2 -11|19 -4|14 13|1 23|-18 6|3 24|9 18|43 8|0 5|98 -1|4 11|43 -12|6 5|13 -3|24 9|40 -2|8 2|0 6|8 -1|18 -4|-20 -35|17 -18|46 11|11 -8|4 4|3 -10|5 1|-5 -22|-11 -9|9 -8|48 13|35 -4|28 11|17 24|14 1|18 11|-1 74|10 7|15 1|-8 13|5 16|21 16|0 25|9 11|32 14|32 29|27 17|45 -6|74 -2|28 7|13 -10|27 -2|13 -54|-6 -2|0 -23|-15 -16|12 -17|8 -34|56 -46|12 -26|21 4|11 -6|22 -42|-9 -40|-7 -8|-24 -10|-2 -26|-30 -25|11 -3|1 -13|35 9|12 -5|28 -13|36 -28|16 -17|13 -43|21 -39|2 -22|62 -36|12 -27|19 -15|23 -39|13 -7|19 -50|11 -12|-17 -25|14 -10|19 3|8 14|15 3|20 -9|37 -47|4 -21|17 -29|2 -23|49 -26|14 -20|16 -8|47 -109|74 -207|27 -108|-19 -124|-1 -69|-67 -100|-35 -43|-98 -75|-28 0|-41 -16|21 -14|4 -13|-16 -21|-19 -112|13 -10|61 -24|19 -1|10 14|40 17|92 3|30 13|18 28|-4 19|12 19|10 131|55 174|-6 89|8 78|23 15|7 21|49 37|34 13|58 14|24 0|50 -10|-13 -33|10 -1|9 33|27 1|15 10|13 18|38 3|14 8|17 28|35 25|26 7|18 -4|36 11|19 15|24 -17|18 -32|23 -27|32 -6|59 1|27 9|32 -15|10 -34|30 -34|61 -27|16 -11|5 -12|6 -32|-51 -67|7 -22|10 -10|24 -9|81 -21|91 -75|50 -1|21 7|42 37|42 66|66 23|79 2|49 -17|34 -33|13 -23|25 -13|7 -23|10 -7|24 -1|61 -16|115 13|18 13|80 -27|16 -20|7 -2|6 -25|41 -13|149 -62|84 -18|12 -5|0 -10|49 -25|51 31|25 26|2 37|-43 28|-221 91|-14 16|-27 48|11 99|23 44|28 13|128 18|128 100|70 -13|41 -42|-51 -122|-24 -99|-33 12|-29 -9|2 -12|48 -18|-12 -34|-14 -18|0 -15|67 -6|3 31|50 15|205 136|29 -31|33 -11|171 -113|32 -13|92 92|25 -3|54 -22|94 25|51 98|1 11|218 117|17 16|10 -7|7 5|40 -11|50 -25|32 -33|53 -31|22 -3|63 14|31 11|96 55|24 18|12 22|41 47|63 30|-62 128|10 18|-13 28|5 12|-11 5|14 30|42 196|115 -1|21 -76|77 -17|47 -98|11 -5|1 -59|7 -12|16 -11|13 4|-1 3|27 16|17 -25|7 4|26 -45|31 -30|27 -17|-55 -61|-52 -27|-3 5|-33 -13|10 -31|52 -33|150 -25|15 -8|42 7|27 -7|67 19|14 10|38 3|49 22|0 4|12 0|27 15|31 -5|10 -10|50 12|22 10|21 -4|14 -20|41 -12|16 -19|31 -4|56 -20|35 13|97 12|41 0',
];
const SAME = { XW: 'PS', XG: 'PS', GF: 'FR' }, // West Bank, Gaza, French Guiana
  known = new Set([...lands.map(l => l.code), 'GI']),
  /* Small pieces that two sides claim have codes of their own. Where a line of control is drawn, it counts, and the other side of
     it is the country that holds the piece. Elsewhere, such as on islands in a river, each side's own line says only that it is
     near, so that the closer country is told. */
  control = new Set(),
  holder = { QO: own => (own === 'CN' ? 'IN' : 'CN'), XO: () => 'IN', SQ: () => 'IN' },
  lines = [];
let straight;
const all = await stateLines();
for (const l of all) if (/Line of (Actual )?Control/.test(l.label) && !known.has(l.b) && !SAME[l.b]) control.add(l.pocket);
const put = (left, right, way) => lines.push([left, right, way]),
  /* Where one side is told as `is` and not as `was` in Natural Earth, from one end of the line on, it gets that name. */
  cut = (way, side, was, is) => {
    const seen = sides(way, 4).map(s => [s[0], s[1 + side] === is ? 1 : s[1 + side] === was ? -1 : 0]),
      sum = seen.reduce((n, s) => n + s[1], 0);
    let [best, at, run, first] = [Math.abs(sum), 0, 0, sum > 0];
    for (const [i, v] of seen) {
      run += v;
      const score = 2 * run - sum; // the one before this point, the other behind it
      if (Math.abs(score) > best) [best, at, first] = [Math.abs(score), i, score > 0];
    }
    const parts = at ? [way.slice(0, at + 1), way.slice(at)] : [way];
    return parts.map((p, i) => [first === !i ? is : was, p]);
  };
const closed = way => way.length > 3 && km(way[0], way.at(-1)) < 0.02,
  /* The country around a small piece: that on its side of the nearest border between the two, or the other one when the piece lies in
     another piece, as in Baarle. Nothing when there is no such border. */
  countryAround = (a, b, way) => {
    const [w, so, e, n] = around(way),
      at = [(w + e) / 2, (so + n) / 2],
      k = Math.cos((at[1] * Math.PI) / 180),
      deep = all.filter(l => l.way !== way && closed(l.way) && inRing(l.way, at) && !inRing(way, l.way[0]) && (SAME[l.a] || l.a) === a && (SAME[l.b] || l.b) === b).length; // prettier-ignore
    let d = 1e9,
      off = 0,
      side;
    for (const [l, r, line] of lines)
      if (((l === a && r === b) || (l === b && r === a)) && !closed(line))
        for (let i = 1; i < line.length; i++) {
          const [p, q] = [line[i - 1], line[i]].map(c => [(c[0] - at[0]) * k, c[1] - at[1]]),
            [dx, dy] = [q[0] - p[0], q[1] - p[1]],
            t = Math.max(0, Math.min(1, -(p[0] * dx + p[1] * dy) / (dx * dx + dy * dy || 1))),
            far = Math.hypot(p[0] + t * dx, p[1] + t * dy),
            beside = (p[0] * q[1] - p[1] * q[0]) / (Math.hypot(dx, dy) || 1);
          // at a corner two parts are equally near: the one that the piece lies further beside of knows the side
          if (far > d + 1e-9 || (far > d - 1e-9 && Math.abs(beside) <= off)) continue;
          [d, off, side] = [Math.min(d, far), Math.abs(beside), beside > 0 ? l : r];
        }
    return side && (deep % 2 ? (side === a ? b : a) : side);
  };
/* Pieces of Armenia and of Azerbaijan that lie in the other country and have been held by it since the war of the early 1990s: a spot in
   each, in: the country that both say it belongs to. */
for (const [n, by, say, held, at] of [
  [
    'Artsvashen / Bashkend',
    'Armenia and Azerbaijan',
    'Held by Azerbaijan since 1992. It was a part of Armenia in Soviet times.',
    undefined,
    [45.525, 40.64],
  ],
  ['Karki / Tigranashen', undefined, 'Armenia has held this part of Azerbaijan since the early 1990s.', 'AZ', [44.953, 39.79]],
  ['Barkhudarli', undefined, 'Armenia has held this part of Azerbaijan since the early 1990s.', 'AZ', [45.01, 41.065]],
  ['Yukhari Askipara', undefined, 'Armenia has held this part of Azerbaijan since the early 1990s.', 'AZ', [45.21, 41]],
]) {
  const { way } = all.find(l => closed(l.way) && /^(AM|AZ)$/.test(l.a) && inRing(l.way, at));
  out.push({ n, by, in: held, say, tight: true, g: [thin(way, 0.0005).map(c => c.map(v => r(v, 4)))] });
}
/* On which side of the one bank of a river the other bank lies, or of the one edge of a piece that two countries claim the other: more
   than nothing on the left. others: the lines over there. */
function gapBeside(way, others) {
  const step = Math.ceil(way.length / 300);
  let sum = 0;
  for (let i = step; i < way.length; i += step) {
    const at = [(way[i - 1][0] + way[i][0]) / 2, (way[i - 1][1] + way[i][1]) / 2],
      k = Math.cos((at[1] * Math.PI) / 180);
    let [d, x, y] = [1e9];
    for (const { way: o } of others)
      for (let j = 1; j < o.length; j++) {
        const [p, q] = [o[j - 1], o[j]].map(c => [(c[0] - at[0]) * k, c[1] - at[1]]),
          [dx, dy] = [q[0] - p[0], q[1] - p[1]],
          t = Math.max(0, Math.min(1, -(p[0] * dx + p[1] * dy) / (dx * dx + dy * dy || 1))),
          far = Math.hypot(p[0] + t * dx, p[1] + t * dy);
        if (far < d) [d, x, y] = [far, p[0] + t * dx, p[1] + t * dy];
      }
    if (x !== undefined) sum += Math.sign((way[i][0] - way[i - 1][0]) * k * y - (way[i][1] - way[i - 1][1]) * x);
  }
  return sum;
}
// the long lines first, then the pieces inside
all.sort((x, y) => closed(x.way) - closed(y.way));
for (const { a: one, b: two, pocket, label, way } of all) {
  const a = SAME[one] || one;
  let b = SAME[two] || two;
  if (label === 'Provisional Administrative Line') straight = { way }; // Ethiopia and Somalia, see below
  if (straight?.way === way || a === b || [one, two].some(x => x === 'QZ' || x === 'XD')) continue; // inner lines, and the British bases, which the outlines do not have either
  if (!known.has(b)) {
    if (control.has(pocket) && /Claim/.test(label)) continue;
    b = holder[b]?.(a) || a;
  }
  if (a === b) {
    const turn = gapBeside(way, all.filter(l => l.b === two && l.pocket === pocket && l.a !== one)); // prettier-ignore
    put(turn > 0 ? '' : a, turn < 0 ? '' : a, way);
    continue;
  }
  // the two sides: of a piece inside another country, by the border around it; of other lines, as most places along them say, close
  // to them for the smallest countries and further off where the outlines are rough
  const is = (x, c) => x === c || (c === 'SO' && x === 'Somaliland') || (c === 'MA' && x === 'EH'),
    look = at =>
      at
        .flatMap(far => sides(way, far))
        .filter(([, l, r]) => (is(l, a) && is(r, b)) || (is(l, b) && is(r, a)))
        .map(([, l]) => (is(l, a) ? 1 : -1)),
    out = closed(way) && countryAround(a, b, way);
  let votes = look([0.15, 0.5, 1.5, 3, 6, 10]);
  if (votes.length < 9) votes = look([0.15, 0.5, 1.5, 3, 6, 10, 20, 40]);
  let n = votes.reduce((x, y) => x + y, 0);
  if (out) {
    const turn = way.reduce((n, c, i) => (i ? n + way[i - 1][0] * c[1] - c[0] * way[i - 1][1] : 0), 0);
    n = (out === b) === turn > 0 ? 1 : -1;
    console.log('A piece of', out === a ? b : a, 'in', out, way[0].map(v => v.toFixed(3)).join(' '));
  } else if (Math.abs(n) < votes.length * 0.7)
    console.log('Unsure about the sides:', a, b, n + ' of ' + votes.length, way[0], way.at(-1));
  const [left, right] = n > 0 ? [a, b] : [b, a],
    special = { SO: 'Somaliland', MA: 'EH' },
    side = special[left] ? 0 : special[right] ? 1 : -1;
  if (side < 0) put(left, right, way);
  else {
    const was = [left, right][side];
    for (const [name, part] of cut(way, side, was, special[was])) put(...(side ? [left, name] : [name, right]), part);
  }
}
for (const [a, b] of [
  ['SO', 'Somaliland'],
  ['EH', 'MA'],
  ['ET', 'SO'],
])
  for (let way of shared(a, b)) {
    if (a === 'ET') {
      // only the part for which the lines of the Department of State have a straight line that runs past the wrong side of towns
      const ends = [straight.way[0], straight.way.at(-1)].map(e =>
        way.reduce((m, c, i) => (km(c, e) < km(way[m], e) ? i : m), 0),
      );
      if (Math.max(...ends.map((e, i) => km(way[e], i ? straight.way.at(-1) : straight.way[0]))) > 20) continue;
      way = way.slice(Math.min(...ends), Math.max(...ends) + 1);
    }
    const n = sides(way, 3).reduce((n, [, l]) => n + (l === a) - (l === b), 0);
    put(...(n > 0 ? [a, b] : [b, a]), way);
  }
for (const l of CYPRUS) {
  let at = [0, 0];
  put('Northern Cyprus', 'CY', l.split('|').map(t => (at = t.split(' ').map((v, i) => at[i] + +v)).map(v => v / 1e4))); // prettier-ignore
}
/* Which lines run through a field of some two hundred metres: two that run side by side, such as the edges of a railway that belongs to
   the other country, must not change places. */
const passing = new Map(),
  patch = (x, y) => Math.round(x * 500) + ' ' + Math.round(y * 500);
for (const [n, [, , way]] of lines.entries())
  for (let i = 1; i < way.length; i++) {
    const steps = Math.ceil(km(way[i - 1], way[i]) / 0.1) || 1;
    for (let s = 0; s <= steps; s++) {
      const k = patch(...[0, 1].map(d => way[i - 1][d] + ((way[i][d] - way[i - 1][d]) * s) / steps));
      (passing.get(k) || passing.set(k, new Set()).get(k)).add(n);
    }
  }
const beside = ([x, y], n) => {
  for (const i of [-1, 0, 1])
    for (const j of [-1, 0, 1]) for (const m of passing.get(patch(x + i / 500, y + j / 500)) || []) if (m !== n) return true;
  return false;
};
/* Close to a town a line keeps every bend of forty metres, elsewhere of 250. */
const towns = new Map(),
  field = (x, y) => Math.floor(x * 4) + ' ' + Math.floor(y * 4);
for (const c of JSON.parse(await fs.readFile(OUT + '../../data/cities.json', 'utf8')).data) {
  const k = field(c[4], c[3]);
  (towns.get(k) || towns.set(k, []).get(k)).push([c[4], c[3]]);
}
const room = c => {
    const wide = Math.ceil(0.25 / Math.cos((c[1] * Math.PI) / 180));
    for (let i = -wide; i <= wide; i++)
      for (let j = -1; j <= 1; j++) if (towns.get(field(c[0] + i / 4, c[1] + j / 4))?.some(t => km(c, t) < 7)) return 0.04;
    return 0.25;
  },
  /* like thin(), in km and with more room in some places than in others */
  fit = (way, may) => {
    const keep = new Set([0, way.length - 1]),
      todo = [[0, way.length - 1]];
    while (todo.length) {
      const [i, j] = todo.pop(),
        k = Math.cos((way[i][1] * Math.PI) / 180),
        [dx, dy] = [(way[j][0] - way[i][0]) * k, way[j][1] - way[i][1]];
      let far = 1,
        at = 0;
      for (let m = i + 1; m < j; m++) {
        const [x, y] = [(way[m][0] - way[i][0]) * k, way[m][1] - way[i][1]],
          t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1))),
          d = (Math.hypot(x - t * dx, y - t * dy) * 111.2) / may[m];
        if (d > far) [far, at] = [d, m];
      }
      if (at) {
        keep.add(at);
        todo.push([i, at], [at, j]);
      }
    }
    return [...keep].sort((a, b) => a - b);
  },
  turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])),
  /* The parts of a line that cross each other, as [number of the one, of the other]; part 1 is the way from point 0 to point 1. */
  knots = l => {
    const out = [],
      apart = (a, b, c, d, k) => Math.max(a[k], b[k]) < Math.min(c[k], d[k]) || Math.max(c[k], d[k]) < Math.min(a[k], b[k]);
    for (let i = 1; i < l.length; i++)
      for (let j = i + 2; j < l.length; j++) {
        const [a, b, c, d] = [l[i - 1], l[i], l[j - 1], l[j]];
        if (apart(a, b, c, d, 0) || apart(a, b, c, d, 1)) continue;
        if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) out.push([i, j]);
      }
    return out;
  },
  /* Twice the area that a closed line goes around, in the square of the unit of its points. */
  area = l => Math.abs(l.reduce((n, c, i) => (i ? n + (l[i - 1][0] - l[0][0]) * (c[1] - l[0][1]) - (c[0] - l[0][0]) * (l[i - 1][1] - l[0][1]) : 0), 0)), // prettier-ignore
  drawn = lines.flatMap(([left, right, way], n) => {
    const some = fit(
        way,
        way.map(() => 0.01),
      ).map(i => way[i]),
      // a piece of a few hundred metres, as those in Baarle, must keep its shape
      wide = closed(way) ? 11.1 * Math.sqrt((area(way) / 2) * Math.cos((way[0][1] * Math.PI) / 180)) : 1,
      may = some.map(c => (!left || !right || beside(c, n) ? 0.01 : Math.min(room(c), Math.max(0.01, wide))));
    let at, l, k;
    /* At a narrow bend a line with points left out can cross itself, and everything behind such a knot, for kilometres, would be on
       the wrong side of it. So these bends keep all their points. */
    for (let i = 0; i < 9 && (!k || k.length); i++) {
      for (const [a, b] of k || []) may.fill(0.001, at[a - 1], at[b] + 1);
      at = fit(some, may);
      l = at.map(i => whole(some[i], 1e4));
      k = knots(l);
    }
    if (k.length) console.log('Crosses itself:', left, right, l[k[0][0]]);
    // one without an inside would give its country to the land around it
    if (closed(way) && !area(l)) return (console.log('Too small to keep:', left, right, way[0]), []);
    return [
      [left, right, ...l.map((c, i) => (i ? [c[0] - l[i - 1][0], c[1] - l[i - 1][1]] : c).join(' ')).filter(x => x !== '0 0')],
    ];
  });
/* Islands that are not in the coarser outlines of their country, nor close to them, as the box around each:
   country|west south|width height */
const edgeNear = (own, [x, y]) =>
  coarse.some(({ code, ring, box: b }) => {
    if (code !== own || x < b[0] - 0.3 || x > b[2] + 0.3 || y < b[1] - 0.06 || y > b[3] + 0.06) return false;
    const k = Math.cos((y * Math.PI) / 180);
    let inside = false;
    for (let i = 1; i < ring.length; i++) {
      const [p, q] = [ring[i - 1], ring[i]].map(c => [(c[0] - x) * k, c[1] - y]),
        d = [q[0] - p[0], q[1] - p[1]],
        t = Math.max(0, Math.min(1, -(p[0] * d[0] + p[1] * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1)));
      if (Math.hypot(p[0] + t * d[0], p[1] + t * d[1]) < 0.05) return true;
      if (p[1] > 0 !== q[1] > 0 && 0 < p[0] - (p[1] * d[0]) / d[1]) inside = !inside;
    }
    return inside;
  });
const islands = exact.flatMap(f =>
  rings(f.geometry)
    .map(p => around(p[0]))
    .filter(b => b[2] - b[0] < 0.6 && !edgeNear(codeOf(f), [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]))
    .map(b => `${codeOf(f)}|${whole([b[0], b[1]]).join(' ')}|${whole([b[2] - b[0], b[3] - b[1]]).join(' ')}`),
);
const MADE = '// Made by scripts/places.mjs from Natural Earth (public domain). Change that file, not this one.\n';
await fs.writeFile(
  OUT + 'regions.js',
  `${MADE}// One line for each: names (the first is shown)|kind|country|latitude|longitude|west|south|east|north
export const REGIONS = \`
${rows
  .sort()
  .join('\n')
  .replace(/[`\\$]/g, '\\$&')}
\`;
`,
);
await fs.writeFile(
  OUT + 'disputed.js',
  `${MADE}// n: name, by: who claims it, say: what a reader should know, side: whose side of the exact
// border it is on, where one runs along it, g: outlines, in: the country it is told under all the same,
// tight: nothing around it belongs to it, shared: the two have agreed on it
export const DISPUTED = [
${out.map(a => `  // prettier-ignore\n  ${JSON.stringify(a)},`).join('\n')}
];
`,
);
await fs.writeFile(
  OUT + 'borderlines.js',
  `${MADE}// Longitude before latitude. The borders are those of the US Department of State (LSIB, public domain), the line through Cyprus
// that of OpenStreetMap (ODbL), in ten-thousandths of a degree: the country on the left|the one on the right|first point|from there
// to the next point|and so on. Nothing stands for the water of a river that two countries share, or a piece that both claim
export const LINES = \`
${drawn
  .map(l => l.join('|'))
  .sort()
  .join('\n')}
\`;
// Small islands that are missing in data/countries.json, in thousandths of a degree: country|west south|width height
export const ISLANDS = \`
${islands.sort().join('\n')}
\`;
`,
);
console.log(rows.length, 'names,', out.length, 'disputed areas,', drawn.length, 'borders,', islands.length, 'small islands');
