// Writes js/core/districts.js: which names in the list of cities are only a part of one, such as Kreuzberg of Berlin, from the list of
// cities of GeoNames (CC BY 4.0), which marks most of them (PPLX) but does not say of which city. They hardly ever change, so they are part of
// the code and not of the hourly data. Run it by hand: node scripts/districts.mjs [cities15000.txt]
import fs from 'node:fs/promises';
import { km } from '../js/core/geo.js';
import { get, unzipFirst } from './helpers.mjs';

const NUMBERED = /^\p{Lu}[\p{L}-]+ \d\d( |$)/u, // "Paris 16 Passy" and "Marseille 08", which it does not mark
  FAR = 60, // km from the middle of a city to its parts at most; Tokyo and Moscow reach so far
  /* Areas that are one city. GeoNames lists their boroughs, wards and districts as towns: [country, area in its codes, city, km from the
     middle at most, towns of their own there]. */
  ONE = `
    GB ENG.GLA London 99
    TH 40 Bangkok 99
    MX 09 Mexico_City 20
    BE BRU Brussels 99
    HK * Hong_Kong 99
    SG * Singapore 99
    IN 07 Delhi 30 New_Delhi
    TR 34 Istanbul 30
    JP 40 Tokyo 15.5 Nishi-Tokyo-shi/Musashino/Chōfu/Komae
    VN 01 Hanoi 12
    VN 79 Ho_Chi_Minh_City 12
    PL 78.1465 Warsaw 99
    CZ 52 Prague 99
    ES 29.M.28079 Madrid 99
    UA 12 Kyiv 99
    RU 48 Moscow 22
    RU 66 Saint_Petersburg 16
    AZ 09 Baku 16
    AE 03 Dubai 25
    PE 15.1501 Lima 10
    CL 12.131 Santiago 15
    CN 22 Beijing 25
    CN 23 Shanghai 20
    TW 04.TPE Taipei 99
    CA 08.3520 Toronto 99
    SK 02 Bratislava 15
    CU 02 Havana 20
    US NY.005 New_York_City 99
    US NY.047 New_York_City 99
    US NY.061 New_York_City 99
    US NY.081 New_York_City 99
    US NY.085 New_York_City 99`
    .trim()
    .split('\n')
    .map(l => l.trim().replace(/ /g, '\t').replace(/_/g, ' ').split('\t'))
    .map(([cc, area, city, most, but = '']) => ({ cc, area, city, most: +most, but: but.split('/') })),
  OUT = new URL('../js/core/districts.js', import.meta.url),
  text = process.argv[2]
    ? await fs.readFile(process.argv[2], 'utf8')
    : String(unzipFirst(await get('https://download.geonames.org/export/dump/cities15000.zip', { as: 'buffer' }))),
  all = text
    .split('\n')
    .filter(Boolean)
    .map(l => l.split('\t'))
    .map(c => ({
      name: c[1],
      cc: c[8] === 'CN' && /^(HK|MO)$/.test(c[9]) ? c[9] : c[8], // as in data/cities.json
      part: c[7] === 'PPLX' || NUMBERED.test(c[1]),
      numbered: NUMBERED.test(c[1]),
      lat: +c[4],
      lon: +c[5],
      pop: +c[14],
      area: c.slice(10, 13).join('.') + '.',
    }));

for (const o of ONE) {
  const city = all.filter(c => c.cc === o.cc && c.name === o.city).sort((a, b) => b.pop - a.pop)[0];
  for (const c of all)
    if (c.cc === o.cc && c !== city && !o.but.includes(c.name) && (o.area === '*' || c.area.startsWith(o.area + '.')))
      if (km(c.lat, c.lon, city.lat, city.lon) <= o.most) Object.assign(c, { part: true, of: city });
}
const whole = Map.groupBy(
    all.filter(c => !c.part),
    c => c.cc,
  ),
  parts = new Map(),
  names = Map.groupBy(all, c => `${c.name}|${c.cc}`);
let n = 0;
for (const p of all.filter(c => c.part)) {
  // a city draws the more, the larger and the closer it is; one that begins with its name needs no other sign
  let best = p.of && { c: p.of };
  for (const c of p.of ? [] : whole.get(p.cc) || []) {
    const d = km(p.lat, p.lon, c.lat, c.lon),
      own = p.name.startsWith(c.name + ' ') || p.name.startsWith(c.name + '-');
    if (d > FAR || (c.pop < p.pop && !own) || (p.numbered && !own)) continue;
    // one in another county or state is hardly ever a part of it: Strood is of Rochester and not of London
    const [a1, a2] = p.area.split('.'),
      [b1, b2] = c.area.split('.'),
      both = /[^0]/.test(a2) && /[^0]/.test(b2),
      apart = a1 !== b1 ? 0.25 : both && a2 !== b2 ? 0.5 : 1,
      pull = (Math.sqrt(c.pop || 1) * apart) / (d + 1) + (own && apart >= 1 && d < 15 ? 1e6 : 0); // the station Lodi in Milan is called after the town
    if (!best || pull > best.pull) best = { c, pull };
  }
  if (!best) continue;
  // a town of the same name elsewhere in the country stays one, and a part of another city belongs there
  const twin = names.get(`${p.name}|${p.cc}`).length > 1,
    k = `${best.c.name}|${p.cc}`;
  parts.set(k, [...(parts.get(k) || []), p.name + (twin ? `@${p.lat.toFixed(2)}` : '')]);
  n++;
}
if (n < 1500 || !parts.get('Berlin|DE')?.includes('Kreuzberg')) throw new Error('This does not look like the list of GeoNames.');
await fs.writeFile(
  OUT,
  `// Made by scripts/districts.mjs from GeoNames (CC BY 4.0). Names in the list of cities that are parts of one: city|country|its parts.
// "@52.52" behind a name: only the one at this latitude, because there is another of this name in the country.
export const DISTRICTS = \`
${[...parts]
  .map(([k, l]) => `${k}|${l.join(';')}`)
  .sort()
  .join('\n')
  .replace(/[\\`$]/g, '\\$&')}
\`;
`,
);
console.log(`${n} parts of ${parts.size} cities`);
