// Writes js/core/moreplaces.js, for the look-ups of Claude: places that are in neither js/core/regions.js nor the list of cities (straits,
// islands, mountains, small towns that world maps name, and places that are often in the news), and the English names of the cities in
// the list, such as Palmyra for Tadmur. From Natural Earth (public domain) and GeoNames (CC BY 4.0). They hardly ever change, so they
// are part of the code and not of the hourly data. Run it by hand after changing something here, and after scripts/places.mjs and
// scripts/othernames.mjs: node scripts/moreplaces.mjs [folder with the files]
// The list of names of GeoNames is large (200 MB to fetch), so keep it in a folder when you run this more than once.
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { get, unzipFirst } from './helpers.mjs';
import { REGIONS } from '../js/core/regions.js';
import { OTHERNAMES } from '../js/core/othernames.js';
import { DISPUTED } from '../js/core/disputed.js';

const HOME = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/',
  GEONAMES = 'https://download.geonames.org/export/dump/',
  OUT = new URL('../js/core/moreplaces.js', import.meta.url),
  kept = name => process.argv[2] && fs.readFile(path.join(process.argv[2], name)).catch(() => null),
  read = async name => JSON.parse((await kept(name + '.json')) || (await get(HOME + name + '.geojson', { as: 'text' }))).features,
  zip = async name => (await kept(name)) || (await get(GEONAMES + name, { as: 'buffer', timeout: 6e5 }));
/* as js/core/dom.js folds what is typed */
const SPECIAL = { ß: 'ss', æ: 'ae', ø: 'o', đ: 'd', ð: 'd', þ: 'th', œ: 'oe', ł: 'l', ı: 'i' },
  fold = s => s.toLowerCase().replace(/[ßæøđðþœłı]/g, c => SPECIAL[c]).normalize('NFD').replace(/\p{M}/gu, ''), // prettier-ignore
  words = s =>
    fold(s)
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim(),
  r = n => String(+n.toFixed(2));

/* Places that are often in the news and that none of the lists has, or has under that name: names|kind|country|latitude|longitude,
   and for larger ones west|south|east|north. Written by hand. */
const NEWS = `
Donbas/Donbass/Donbas region|Region|UA|48.2|38|36.5|46.9|40.2|50.1
Nagorno-Karabakh/Karabakh/Artsakh/Mountainous Karabakh|Region|AZ|39.9|46.7|46|39.2|47.3|40.4
Republika Srpska|Region|BA|44.8|17.3|16.2|42.5|19.7|45.3
Rojava/North and East Syria/Northeast Syria|Region|SY|36.3|40.2|37.8|35|42.4|37.3
Iraqi Kurdistan/Kurdistan Region of Iraq/Kurdistan Region|Region|IQ|36.3|44.2|42.3|34.5|46.4|37.4
Waziristan|Region|PK|32.6|69.9|69.2|32|70.7|33.3
North Waziristan|District|PK|33|70|69.4|32.6|70.7|33.3
South Waziristan|District|PK|32.3|69.7|69.2|32|70.3|32.7
Sinai Peninsula/Sinai|Peninsula|EG|29.5|33.8|32.2|27.7|34.9|31.3
Casamance|Region|SN|12.9|-15.2|-16.8|12.3|-13.5|13.5
Liptako-Gourma|Region||14.5|0.5|-3|12|3.5|17
Maghreb/The Maghreb|Region||31|1|-13.2|21|25|37.5
Central Asia|Region||43|66|50|35.1|87.3|55.4
South Caucasus/Transcaucasia|Region||41|45|40|38.4|50.4|43.6
North Caucasus/Ciscaucasia|Region|RU|43.8|44|37|41.2|48.6|46.2
Western Balkans|Region||43|20|15.7|39.6|23|46.2
Suwalki Gap/Suwałki Gap/Suwalki Corridor|Region||54.2|23.3|22.7|53.8|24|54.4
Danish Straits|Strait||55.6|11.5|9.5|54.4|13|56.6
Turkish Straits|Strait|TR|40.7|28|26.1|40|29.3|41.3
Gulf of America|Sea||25.3|-90|-97.9|18.1|-80.9|30.4
Arabian Gulf/The Gulf|Sea||26.9|51.5|47.9|24|56.4|30.5
East Sea|Sea||40|135|127.4|34|142.2|51.8
Kharg Island|Island|IR|29.24|50.31
Channel Islands|Islands||49.4|-2.4|-2.8|49.1|-1.9|49.8
Middle East/Near East/Mideast|Region||29|45|26|12|63|42
North Africa/Northern Africa|Region||28|10|-17|15|37|38
West Africa/Western Africa|Region||13|-3|-17.5|4|16|27
East Africa/Eastern Africa|Region||2|38|29|-12|51.5|18
Central Africa|Region||3|20|8|-13.5|31.5|23.5
Southern Africa|Region||-24|24|11.5|-35|41|-8
South Asia/Southern Asia|Region||22|79|60|5|97.5|38.5
Southeast Asia/South East Asia|Region||8|110|92|-11|141|28.5
East Asia/Eastern Asia/Far East|Region||38|115|73.5|18|146|53.6
Eastern Europe|Region||52|33|14|40|68|70
Western Europe|Region||48|5|-10.5|36|17|61
Northern Europe|Region||62|15|-24.5|53|32|71.5
Southern Europe|Region||41|15|-9.5|34.5|30|47
Latin America|Region||-10|-65|-118|-56|-34|33
US Gulf Coast/Gulf Coast/American Gulf Coast|Coast|US|29.5|-90|-97.9|24.5|-80.9|31.5
San Francisco Bay Area/Bay Area/SF Bay Area|Region|US|37.8|-122.3|-123.1|36.9|-121.2|38.9
Kashmir/Kashmir region|Region||34.5|76|72.5|32.2|80.4|37.1
Silesia|Region||50.6|17.5|14.8|49.5|19.5|52
Black Forest/Schwarzwald|Mountains|DE|48.3|8.2|7.5|47.5|8.8|49
Urals/The Urals|Mountains|RU|60|59.5|54|51|66|68.5
Strait of Messina/Messina Strait|Strait|IT|38.2|15.6|15.5|38|15.7|38.3
Ross Ice Shelf|Ice shelf|AQ|-81.5|-175
Three Gorges Dam|Dam|CN|30.82|111
Natanz nuclear site/Natanz Enrichment Plant|Nuclear site|IR|33.72|51.73
Philadelphi Corridor/Philadelphi Route|Border strip||31.27|34.25
Lake District|Region|GB|54.5|-3.1|-3.6|54.2|-2.7|54.8
Abu Musa|Island||25.87|55.03
Greater and Lesser Tunbs/Greater Tunb/Tunb Islands|Islands||26.26|55.3
Perim/Mayyun|Island|YE|12.66|43.41
Snake Island/Zmiinyi Island/Zmeiny Island|Island|UA|45.26|30.2
Matsu Islands/Matsu|Islands|TW|26.16|119.95
Pratas Island/Dongsha Island|Island|TW|20.7|116.72
Scarborough Shoal/Huangyan Island|Shoal||15.15|117.76
Second Thomas Shoal/Ayungin Shoal|Shoal||9.73|115.86
Mischief Reef|Reef||9.9|115.53
Fiery Cross Reef|Reef||9.55|112.89
Lampedusa|Island|IT|35.51|12.6
Subic Bay|Bay|PH|14.79|120.23
Guantanamo Bay/Guantánamo Bay|Bay|CU|19.94|-75.15
Scapa Flow|Bay|GB|58.9|-3.05
Galwan Valley|Valley||34.75|78.2
Chasiv Yar/Chasov Yar|Town|UA|48.59|37.83
Vuhledar/Ugledar|Town|UA|47.78|37.25
Huliaipole/Gulyaypole|Town|UA|47.67|36.26
Siversk/Seversk|Town|UA|48.86|38.1
Soledar|Town|UA|48.69|38.07
Velyka Novosilka|Town|UA|47.84|36.84
Robotyne|Village|UA|47.45|35.83
Krynky|Village|UA|46.73|33.08
Chornobyl/Chernobyl|Town|UA|51.27|30.22
Pripyat/Prypiat|Town|UA|51.4|30.06
Zaporizhzhia Nuclear Power Plant/Zaporizhzhia NPP|Nuclear power plant|UA|47.51|34.59
Kakhovka Dam|Dam|UA|46.78|33.37
Kerch Bridge/Crimean Bridge/Crimea Bridge|Bridge|UA RU|45.31|36.51
Sudzha|Town|RU|51.19|35.27
Ust-Luga|Port|RU|59.67|28.29
Primorsk|Port|RU|60.35|28.62
Plesetsk/Plesetsk Cosmodrome|Launch site|RU|62.93|40.57
Kapustin Yar|Launch site|RU|48.58|45.75
Srebrenica|Town|BA|44.11|19.3
Kobani/Kobane/Ayn al-Arab|Town|SY|36.89|38.35
Al-Tanf/At Tanf|Base|SY|33.5|38.66
Khmeimim/Hmeimim/Khmeimim Air Base|Base|SY|35.4|35.95
Ain al-Asad/Al Asad Air Base|Base|IQ|33.79|42.44
Al Udeid/Al Udeid Air Base|Base|QA|25.12|51.31
Al Dhafra/Al Dhafra Air Base|Base|AE|24.25|54.55
Camp Lemonnier|Base|DJ|11.54|43.15
Incirlik/Incirlik Air Base|Base|TR|37|35.43
Akrotiri/RAF Akrotiri|Base|CY|34.58|32.98
Ramstein/Ramstein Air Base|Base|DE|49.44|7.6
Faslane/HMNB Clyde|Base|GB|56.07|-4.82
Kadena/Kadena Air Base|Base|JP|26.35|127.77
Camp Humphreys|Base|KR|36.96|127.03
Pine Gap|Base|AU|-23.8|133.74
Pituffik/Thule/Pituffik Space Base/Thule Air Base|Base|GL|76.53|-68.7
Area 51/Groom Lake|Base|US|37.24|-115.81
Fordow/Fordo|Nuclear site|IR|34.88|51
Yongbyon|Nuclear site|KP|39.8|125.76
Punggye-ri|Nuclear test site|KP|41.28|129.08
Sohae|Launch site|KP|39.66|124.71
Panmunjom|Village|KP KR|37.96|126.68
Rafah crossing|Border crossing|PS|31.25|34.26
Kerem Shalom|Border crossing|IL|31.23|34.28
Metula|Town|IL|33.28|35.58
Duqm|Town|OM|19.66|57.7
Grindavík/Grindavik|Town|IS|63.84|-22.44
Lahaina|Town|US|20.88|-156.68
Merowe|Town|SD|18.47|31.81
Palma|Town|MZ|-10.78|40.48
Stepanakert/Khankendi/Xankəndi|Town|AZ|39.82|46.75
North Mitrovica/Mitrovica North|Town|XK|42.9|20.87
Panjshir/Panjshir Valley|Province|AF|35.4|69.9|69.2|35|70.4|36
Ituri|Province|CD|1.6|29.5|27.5|0.5|31.3|3.7
Xinjiang Uyghur/Xinjiang Uygur|Autonomous Region|CN|41|85|73.5|34.3|96.4|49.2
Neom|Region|SA|28|35.3|34.5|27.2|36.2|29.2
`;
/* English names that the list of GeoNames lacks: name of the city|country|others */
const ALSO = `
Enerhodar|UA|Energodar
Khān Yūnis|PS|Khan Younis/Khan Yunis/Khan Yunus
Dayr al Balaḩ|PS|Deir al-Balah/Deir el-Balah
Al Ḩudaydah|YE|Hodeidah/Hudaydah
Dayr Ḩāfir|SY|Deir Hafer
Ciudad Juárez|MX|Juarez
Mexico City|MX|Ciudad de México/CDMX
Slovyansk|UA|Slavyansk/Sloviansk
Kostyantynivka|UA|Konstantinovka/Kostiantynivka
Bakhmut|UA|Artemovsk/Artyomovsk/Artemivsk
Lyman|UA|Krasny Liman
Toretsk|UA|Dzerzhinsk
Vovchansk|UA|Volchansk
Avdiyivka|UA|Avdiivka/Avdeevka
Pokrovsk|UA|Krasnoarmeysk
`;

const taken = new Set(); // names the app has already, and those written so far
for (const l of REGIONS.trim().split('\n')) for (const n of l.split('|')[0].split('/')) taken.add(words(n));
for (const d of DISPUTED) for (const n of d.n.split(' / ')) taken.add(words(n));
const rows = [],
  put = (names, kind, cc, lat, lon, box) => {
    names = names
      .flatMap(n => (n || '').split(',')) // "Whalen, Ugelen"
      .map(n => n.trim())
      .filter((n, i, l) => n && !/[|/]/.test(n) && l.findIndex(x => x && words(x) === words(n)) === i);
    if (!names.length || names.some(n => taken.has(words(n)))) return;
    for (const n of names) taken.add(words(n));
    rows.push([names.join('/'), kind, cc, r(lat), r(lon), ...(box || []).map(v => String(+v.toFixed(1)))].join('|'));
  };
for (const l of NEWS.trim().split('\n')) {
  const [names, kind, cc, lat, lon, ...box] = l.split('|');
  if (![2, 6].includes([lat, lon, ...box].filter(v => Number.isFinite(+v)).length)) throw new Error('A broken line: ' + l);
  // by hand means wanted: a name that another list has too is left in
  for (const n of names.split('/')) taken.delete(words(n));
  put(names.split('/'), kind, cc, +lat, +lon, box.length && box.map(Number));
}

/* ---- Natural Earth ---- */
const around = polys => {
    const b = [180, 90, -180, -90];
    for (const p of polys)
      for (const [x, y] of p[0])
        [b[0], b[1], b[2], b[3]] = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
    return b;
  },
  rings = g => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []),
  inRing = (ring, x, y) => {
    let c = false;
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  },
  lands = (await read('ne_10m_admin_0_countries')).flatMap(f =>
    rings(f.geometry).map(p => ({ cc: f.properties.ISO_A2_EH, ring: p[0], box: around([p]) })),
  ),
  landAt = (x, y) => lands.find(({ ring, box: b }) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inRing(ring, x, y))?.cc,
  /* The countries a shape or a spot belongs to. Small islands are not always where the finer map has them, so it is looked around too. */
  owners = (polys, x, y) => {
    const spots = polys.flatMap(p => p[0].filter((_, i, l) => i % Math.ceil(l.length / 40) === 0)),
      mid = landAt(x, y),
      all = new Set([mid, ...spots.map(c => landAt(...c))]),
      look = d => {
        for (let i = 0; i < 8; i++) all.add(landAt(x + d * Math.cos(i * 0.785), y + d * Math.sin(i * 0.785)));
      };
    if (mid && !spots.length) look(0.05); // Mount Everest stands on a border
    for (const d of [0.1, 0.25, 0.5]) if (all.size < 2 && !mid) look(d);
    const l = [...all].filter(c => /^[A-Z]{2}$/.test(c || ''));
    return l.length === 1 ? l[0] : ''; // what lies in several countries is told without one
  };
const KIND = {
    'range/mtn': 'Mountains',
    'island group': 'Islands',
    'pen/cape': 'Peninsula',
    geoarea: 'Region',
    isthmus: 'Region',
    foothills: 'Region',
    gorge: 'Valley',
    lowland: 'Plain',
    fjord: 'Sea',
    sound: 'Strait',
    channel: 'Strait',
    'spot elevation': 'Mountain',
  },
  kindOf = s => KIND[s.toLowerCase()] || s[0].toUpperCase() + s.slice(1).toLowerCase(),
  /* "KOLA PENINSULA", "Balkan Mts." */
  written = s =>
    (s || '')
      .replace(/\bMts?\.(?= |$)/gi, m => (/s/i.test(m) ? 'Mountains' : 'Mount'))
      .replace(/\bMTS?\.?$/g, 'Mountains')
      .replace(/\bPen\./gi, 'Peninsula')
      .replace(/\bIs\./gi, 'Islands')
      .replace(/\bI\./gi, 'Island')
      .replace(/\bStr\./gi, 'Strait')
      .replace(/^[\p{Lu}\P{L}]+$/u, m => m.toLowerCase().replace(/(?<!\p{L})\p{L}/gu, c => c.toUpperCase())),
  big = s => s && s[0].toUpperCase() + s.slice(1);
for (const f of await read('ne_10m_geography_marine_polys')) {
  const p = f.properties,
    b = around(rings(f.geometry));
  if (p.name_en || p.name)
    put([big(p.name_en), written(p.name), written(p.namealt)], kindOf(p.featurecla), '', (b[1] + b[3]) / 2, (b[0] + b[2]) / 2, b);
}
for (const f of await read('ne_10m_geography_regions_polys')) {
  const p = f.properties,
    polys = rings(f.geometry),
    b = around(polys);
  if (!p.NAME_EN || p.SCALERANK > 7 || /^(continent|lake)$/i.test(p.FEATURECLA)) continue;
  const [x, y] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  put([big(p.NAME_EN), written(p.NAME), written(p.NAMEALT)], kindOf(p.FEATURECLA), owners(polys, x, y), y, x, b);
}
for (const [file, least] of [
  ['ne_10m_geography_regions_points', 7],
  ['ne_10m_geography_regions_elevation_points', 7],
])
  for (const f of await read(file)) {
    const p = f.properties,
      [x, y] = f.geometry.coordinates;
    if (p.scalerank <= least && (p.name_en || p.name))
      put([big(p.name_en), written(p.name), written(p.name_alt)], kindOf(p.featurecla), owners([], x, y), y, x);
  }

/* ---- cities ---- */
const city = new Map(),
  squares = new Map(),
  near = (lat, lon) =>
    [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(k => squares.get(`${Math.floor(lat * 5) + i},${Math.floor(lon * 5) + k}`) || []));
for (const l of String(unzipFirst(await zip('cities15000.zip'))).split('\n')) {
  const c = l.split('\t');
  if (!(+c[14] > 0)) continue;
  city.set(c[0], { name: c[1], cc: c[8], at: [+c[4], +c[5]], more: new Map() });
  const k = `${Math.floor(c[4] * 5)},${Math.floor(c[5] * 5)}`;
  (squares.get(k) || squares.set(k, []).get(k)).push(c);
}
// small towns that a map of the world names, where no city of the list is close by
for (const f of await read('ne_10m_populated_places_simple')) {
  const p = f.properties,
    { latitude: y, longitude: x } = p;
  if (near(y, x).some(c => Math.hypot(c[4] - y, (c[5] - x) * Math.cos(y / 57.3)) < 0.12)) continue;
  put(
    [p.name, p.nameascii, p.namealt],
    /scientific/i.test(p.featurecla) ? 'Research station' : p.pop_max < 1000 ? 'Village' : 'Town',
    /^[A-Z]{2}$/.test(p.iso_a2) ? p.iso_a2 : landAt(x, y) || '',
    y,
    x,
  );
}
/* One file out of a large ZIP file, line by line. */
function* entries(buf) {
  let e = buf.length - 22;
  while (buf.readUInt32LE(e) !== 0x06054b50) e--;
  for (let at = buf.readUInt32LE(e + 16); buf.readUInt32LE(at) === 0x02014b50;) {
    const [n, more, note] = [28, 30, 32].map(k => buf.readUInt16LE(at + k)),
      off = buf.readUInt32LE(at + 42),
      from = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    yield [buf.toString('utf8', at + 46, at + 46 + n), buf.subarray(from, from + buf.readUInt32LE(at + 20))];
    at += 46 + n + more + note;
  }
}
const had = new Map(
    OTHERNAMES.trim()
      .split('\n')
      .map(l => l.split('|'))
      .map(([n, cc, all]) => [`${n}|${cc}`, new Set(all.split('/').map(words))]),
  ),
  // "Tainan City", "Seoul-si", "Costa Mesa (Orange County)": nothing but the name and what it is
  CLUTTER =
    /\b(city|town|district|municipality|region|area|province|oblast|county|township|village|shi|si|ku|gu|dong|station)\b|[(,|/]|^.{26}|\d/i,
  add = (c, name) => {
    const f = words(name),
      own = words(c.name);
    if (f.length < 3 || c.more.has(f) || ` ${own} `.includes(` ${f} `) || had.get(`${c.name}|${c.cc}`)?.has(f)) return;
    c.more.set(f, name);
  },
  [, names] = [...entries(await zip('alternateNamesV2.zip'))].find(x => x[0] === 'alternateNamesV2.txt');
for await (const l of readline.createInterface({ input: Readable.from([names]).pipe(zlib.createInflateRaw()) })) {
  const [, id, lang, name] = l.split('\t');
  if (lang === 'en' && city.has(id) && !CLUTTER.test(name)) add(city.get(id), name.trim());
}
for (const l of ALSO.trim().split('\n')) {
  const [name, cc, all] = l.split('|'),
    c = [...city.values()].find(x => x.name === name && x.cc === cc);
  if (!c) throw new Error('Not in the list of cities: ' + l);
  for (const n of all.split('/')) add(c, n);
}
const more = [...city.values()].filter(c => c.more.size).map(c => `${c.name}|${c.cc}|${[...c.more.values()].join('/')}`);
if (rows.length < 1500 || more.length < 800 || !more.some(l => l === 'Tadmur|SY|Palmyra'))
  throw new Error('This does not look complete.');
const text = l =>
  l
    .sort()
    .join('\n')
    .replace(/[\\`$]/g, '\\$&');
await fs.writeFile(
  OUT,
  `// Made by scripts/moreplaces.mjs from Natural Earth (public domain) and GeoNames (CC BY 4.0). Change that file, not this one.
// One line for each: names (the first is shown)|kind|country|latitude|longitude, and for larger ones west|south|east|north
export const MOREPLACES = \`
${text(rows)}
\`;
// English names of cities in the list: name|country|others
export const MORENAMES = \`
${text(more)}
\`;
`,
);
console.log(`${rows.length} places, ${more.length} cities with English names`);
