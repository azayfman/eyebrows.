// Writes js/core/regions.js (states, provinces, deserts, seas and lakes for the place search) and js/core/disputed.js (areas that more
// than one side claims) from Natural Earth, which is in the public domain. These hardly ever change, so they are part of the
// code and not of the hourly data. Run it by hand after changing something here: node scripts/places.mjs [folder with the files]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
/* The box around the main part of a shape and what lies close to it, so that far islands do not make it half a world wide. */
function boxOf(polys) {
  const parts = polys.map(p => {
    const xs = p[0].map(c => c[0]),
      ys = p[0].map(c => c[1]),
      b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    return { b, size: (b[2] - b[0]) * (b[3] - b[1]) * Math.cos((((b[1] + b[3]) / 2) * Math.PI) / 180) };
  });
  parts.sort((a, b) => b.size - a.size);
  let box = [...parts[0].b],
    grew = true;
  const left = parts.slice(1);
  while (grew) {
    grew = false;
    for (let i = left.length - 1; i >= 0; i--) {
      const { b, size } = left[i],
        gap = Math.max(b[0] - box[2], box[0] - b[2], b[1] - box[3], box[1] - b[3], 0);
      if (gap > (size > parts[0].size / 4 ? 12 : 2.5)) continue;
      box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])];
      left.splice(i, 1);
      grew = true;
    }
  }
  return box;
}
// countries whose first level has hundreds of small parts are left out, or go by their well-known larger regions
const SKIP = new Set(['Slovenia', 'Latvia', 'Macedonia', 'Malta', 'Moldova', 'Kosovo', 'Uganda', 'Azerbaijan', 'The Bahamas', 'Seychelles', 'Montenegro', 'Maldives', 'Hong Kong S.A.R.', 'Cape Verde', 'Hungary', 'Thailand', 'Vietnam', 'Philippines', 'Antarctica']), // prettier-ignore
  GROUPED = { Italy: 'region', France: 'region', Spain: 'region', 'United Kingdom': 'geonunit' },
  ENGLISH = { Lombardia: 'Lombardy', Piemonte: 'Piedmont', Sardegna: 'Sardinia', Sicily: 'Sicily/Sicilia', Toscana: 'Tuscany', "Valle d'Aosta": 'Aosta Valley', 'Trentino-Alto Adige': 'Trentino-South Tyrol', Apulia: 'Apulia/Puglia', Bretagne: 'Brittany', Normandie: 'Normandy', Corse: 'Corsica', 'Bourgogne-Franche-Comté': 'Burgundy-Franche-Comté', Occitanie: 'Occitania', "Provence-Alpes-Côte-d'Azur": "Provence-Alpes-Côte d'Azur/Provence", 'Guyane française': 'French Guiana', Andalucía: 'Andalusia', Aragón: 'Aragon', 'Canary Is.': 'Canary Islands', 'Castilla y León': 'Castile and León', 'Castilla-La Mancha': 'Castile-La Mancha', Cataluña: 'Catalonia', 'Foral de Navarra': 'Navarre', 'Islas Baleares': 'Balearic Islands', 'País Vasco': 'Basque Country', Valenciana: 'Valencian Community' }, // prettier-ignore
  KIND = { 'Range/mtn': 'Mountains', 'Island group': 'Islands', 'Pen/cape': 'Peninsula', Geoarea: 'Region', Isthmus: 'Region', Foothills: 'Region', Gorge: 'Valley', Lowland: 'Plain' }; // prettier-ignore
/* The short form people type: "Dagestan" for "Republic of Dagestan", "Hiroshima" for "Hiroshima Prefecture". */
const short = n =>
  n
    .replace(/^(?:Autonomous )?(?:Republic|Province|State|Region|Canton|County) of (?:the )?/i, '')
    .replace(
      / (?:Krai|Oblast|Republic|Prefecture|Province|Region|Governorate|County|Autonomous Okrug|Voivodeship|State|Department)$/i,
      '',
    );
const rows = [];
const add = (names, kind, cc, polys, at) => {
  const [n, ...more] = [...new Set(names.flatMap(x => (x ? x.split('/') : [])).map(x => x.trim()))],
    b = boxOf(polys);
  const inBox = at && at[0] >= b[0] && at[0] <= b[2] && at[1] >= b[1] && at[1] <= b[3];
  const [x, y] = inBox ? at : [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  rows.push([[n, ...more].join('/'), kind, cc, r(y), r(x), ...b.map(v => r(v))].join('|'));
};
{
  const groups = new Map();
  for (const f of await read('ne_10m_admin_1_states_provinces')) {
    const p = f.properties,
      by = GROUPED[p.admin];
    if (!p.name || SKIP.has(p.admin) || !/^[A-Z]{2}$/.test(p.iso_a2)) continue;
    if (by) {
      const k = p[by] || p.name;
      (groups.get(k) || groups.set(k, { cc: p.iso_a2, polys: [], by }).get(k)).polys.push(...rings(f.geometry));
      continue;
    }
    const full = p.name_en || p.name;
    if (p.name === 'Crimea') add(['Crimea'], 'Peninsula', 'UA RU', rings(f.geometry), [p.longitude, p.latitude]);
    else if (p.name !== 'Sevastopol')
      add(p.iso_a2 === 'US' ? [p.name] : [full, short(full), p.name], p.type_en || 'Region', p.iso_a2, rings(f.geometry), [
        p.longitude,
        p.latitude,
      ]);
  }
  for (const [k, g] of groups)
    add([ENGLISH[k] || k, ...(ENGLISH[k] ? [k] : [])], g.by === 'geonunit' ? 'Country of the UK' : 'Region', g.cc, g.polys);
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
  for (const f of await read('ne_50m_geography_marine_polys')) put(f.properties.name_en || f.properties.name, '', 'Sea', f);
  for (const f of await read('ne_50m_lakes'))
    if (f.properties.name && !/Reservoir|Rés/.test(f.properties.name)) put(...lake(f.properties), 'Lake', f);
  // "Alaska" and "Sicily" are there once, as the state and the region
  const had = rows.map(l => l.split('|')).map(l => [l[0].split('/'), l.slice(5).map(Number)]),
    within = (a, b) =>
      (a[0] + a[2]) / 2 > b[0] && (a[0] + a[2]) / 2 < b[2] && (a[1] + a[3]) / 2 > b[1] && (a[1] + a[3]) / 2 < b[3];
  for (const { name, alt, kind, polys } of joined.values())
    if (!had.some(([ns, b]) => ns.includes(name) && within(boxOf(polys), b))) add([name, alt], kind, '', polys);
}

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
// [name, names in Natural Earth, who claims it, what a reader should know, true: the country keeps its name in headings]
const AREAS = [
  ['Crimea', ['Crimea'], 'Russia and Ukraine', 'Held by Russia since 2014. The UN General Assembly and most countries count it as part of Ukraine.'],
  ['Western Sahara', ['W. Sahara'], 'Morocco and the Polisario Front', 'Morocco holds most of it, the Polisario Front the rest. The UN lists it as a territory whose people have yet to decide.'],
  ['Jammu and Kashmir', ['Jammu and Kashmir'], 'India and Pakistan', 'Held by India.'],
  ['Azad Kashmir', ['Azad Kashmir'], 'India and Pakistan', 'Held by Pakistan.'],
  ['Gilgit-Baltistan', ['Gilgit-Baltistan'], 'India and Pakistan', 'Held by Pakistan.'],
  ['Siachen Glacier', ['Siachen Glacier'], 'India and Pakistan', 'Held by India since 1984.'],
  ['Aksai Chin', ['Aksai Chin'], 'China and India', 'Held by China.'],
  ['Shaksgam Valley', ['Shaksam Valley'], 'China and India', 'Held by China.'],
  ['Arunachal Pradesh', ['Arunachal Pradesh'], 'China and India', 'Held by India.'],
  ['Golan Heights', ['Golan Heights'], 'Israel and Syria', 'Held by Israel since 1967. The UN counts it as occupied Syrian land.'],
  ['East Jerusalem', ['East Jerusalem'], 'Israel and Palestine', 'Held by Israel since 1967. The UN counts it as occupied Palestinian land.'],
  ['Abkhazia', ['Abkhazia'], 'its own government and Georgia', 'It runs itself with the help of Russia. Most countries count it as part of Georgia.'],
  ['South Ossetia', ['South Ossetia'], 'its own government and Georgia', 'It runs itself with the help of Russia. Most countries count it as part of Georgia.'],
  ['Transnistria', ['Transnistria'], 'its own government and Moldova', 'It runs itself with the help of Russia. All UN members count it as part of Moldova.'],
  ['Southern Kuril Islands', ['Kuril Is.'], 'Japan and Russia', 'Held by Russia since 1945.'],
  ['Abyei', ['Abyei'], 'South Sudan and Sudan', 'It is to have a special status until its people have voted.'],
  ['Halayib Triangle', ['Halayib Triangle'], 'Egypt and Sudan', 'Held by Egypt.'],
  ['Ilemi Triangle', ['Ilemi Triangle'], 'Kenya and South Sudan', 'Held by Kenya.'],
  ['Essequibo', ['West of Essequibo River'], 'Guyana and Venezuela', 'Held by Guyana.'],
  ['Gibraltar', ['Gibraltar'], 'Spain and the United Kingdom', 'Held by the United Kingdom.'],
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
      .map(p => (by && size(p[0]) < 0.12 ? square(p[0]) : thin(p[0], by).map(c => c.map(v => r(v, by ? 2 : 3)))))
      .map(l => l.filter((c, i) => !i || c[0] !== l[i - 1][0] || c[1] !== l[i - 1][1]))
      .filter(l => l.length > 3);
const out = AREAS.map(([n, from, by, say]) => ({
  n,
  by,
  say,
  g: shape(
    fine.filter(f => from.includes(f.properties.BRK_NAME)),
    n === 'Gibraltar' ? 0 : 0.012,
  ),
}));
for (const a of out) if (!a.g.length) throw new Error('No outline for ' + a.n);
out.push({
  n: 'Eastern and southern Ukraine',
  in: 'UA',
  say: 'Russia has claimed this region since 2022 and holds part of it. The UN General Assembly and most countries count it as part of Ukraine.',
  g: shape(regions, 0.03),
});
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
  `${MADE}// n: name, by: who claims it, say: what a reader should know, g: outlines, in: the country it is told under all the same
export const DISPUTED = [
${out.map(a => `  // prettier-ignore\n  ${JSON.stringify(a)},`).join('\n')}
];
`,
);
console.log(rows.length, 'names,', out.length, 'disputed areas');
