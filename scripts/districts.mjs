// Writes js/core/districts.js: which names in the list of cities are only a part of one, such as Kreuzberg of Berlin, from the list of
// cities of GeoNames (CC BY 4.0), which marks them (PPLX) but does not say of which city. They hardly ever change, so they are part of
// the code and not of the hourly data. Run it by hand: node scripts/districts.mjs [cities15000.txt]
import fs from 'node:fs/promises';
import { km } from '../js/core/geo.js';
import { get, unzipFirst } from './helpers.mjs';

const NUMBERED = /^\p{Lu}[\p{L}-]+ \d\d( |$)/u, // "Paris 16 Passy" and "Marseille 08", which it does not mark
  FAR = 60, // km from the middle of a city to its parts at most; Tokyo and Moscow reach so far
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
    })),
  whole = Map.groupBy(
    all.filter(c => !c.part),
    c => c.cc,
  ),
  parts = new Map();
let n = 0;
for (const p of all.filter(c => c.part)) {
  // a city draws the more, the larger and the closer it is; one that begins with its name needs no other sign
  let best = null;
  for (const c of whole.get(p.cc) || []) {
    const d = km(p.lat, p.lon, c.lat, c.lon),
      own = p.name.startsWith(c.name + ' ') || p.name.startsWith(c.name + '-');
    if (d > FAR || (c.pop < p.pop && !own) || (p.numbered && !own)) continue;
    const pull = Math.sqrt(c.pop || 1) / (d + 1) + (own ? 1e6 : 0);
    if (!best || pull > best.pull) best = { c, pull };
  }
  if (!best) continue;
  // a town of the same name elsewhere in the country stays one
  const twin = all.some(c => !c.part && c.cc === p.cc && c.name === p.name),
    k = `${best.c.name}|${p.cc}`;
  parts.set(k, [...(parts.get(k) || []), p.name + (twin ? `@${p.lat.toFixed(1)}` : '')]);
  n++;
}
if (n < 1500 || !parts.get('Berlin|DE')?.includes('Kreuzberg')) throw new Error('This does not look like the list of GeoNames.');
await fs.writeFile(
  OUT,
  `// Made by scripts/districts.mjs from GeoNames (CC BY 4.0). Names in the list of cities that are parts of one: city|country|its parts.
// "@52.5" behind a name: only the one at this latitude, because another town in the country has the same name.
export const DISTRICTS = \`
${[...parts]
  .map(([k, l]) => `${k}|${l.join('/')}`)
  .sort()
  .join('\n')
  .replace(/[\\`$]/g, '\\$&')}
\`;
`,
);
console.log(`${n} parts of ${parts.size} cities`);
