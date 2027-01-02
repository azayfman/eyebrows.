// Writes js/core/othernames.js: other names of the large cities, such as Bombay for Mumbai and München for Munich, from the list of
// cities of GeoNames (CC BY 4.0), and the names that list has for towns that are called otherwise here or were there twice, by geonames.json: Puqi for Chibi.
// They hardly ever change, so they are part of the code and not of the hourly data. Run it by hand after changing something here:
// node scripts/othernames.mjs [cities15000.txt]
import fs from 'node:fs/promises';
import { ELSEWHERE, SHARED } from './elsewhere.mjs';
import { get, unzipFirst } from './helpers.mjs';

const LARGE = 5e5, // from so many people on
  SMALLER = 15e4, // in Europe, where many towns have a name in each of several languages
  EUROPE = 'AT BE CH CZ DE DK ES FI FR GB GR HR HU IE IT NL NO PL PT RO SE SK UA'.split(' '),
  OUT = new URL('../js/core/othernames.js', import.meta.url),
  { names, places, twice } = JSON.parse(await fs.readFile(new URL('./jobs/geonames.json', import.meta.url), 'utf8')), // as the list of cities has them
  text = process.argv[2]
    ? await fs.readFile(process.argv[2], 'utf8')
    : String(unzipFirst(await get('https://download.geonames.org/export/dump/cities15000.zip', { as: 'buffer' })));
/* as js/core/dom.js folds what is typed */
const SPECIAL = { ß: 'ss', æ: 'ae', ø: 'o', đ: 'd', ð: 'd', þ: 'th', œ: 'oe', ł: 'l', ı: 'i' },
  fold = s => s.toLowerCase().replace(/[ßæøđðþœłı]/g, c => SPECIAL[c]).normalize('NFD').replace(/\p{M}/gu, ''); // prettier-ignore
/* "City of …" in other languages, and cities with an ending of some language, say nothing a reader would type */
const CLUTTER =
  /lungsod|dakbayan|bandar|^kota |city of|ciudad( de)? |cidade|cathair|vila de|villa de|greater|kuorat|osh$|[ -]ville$|stad$|paris of|new york van|borg$|byen$| kenti|varos|^tp\.?|[-/|]|^.{23}/;
const lines = [],
  older = [],
  every = text
    .split('\n')
    .map(l => l.split('\t'))
    .filter(r => r[14]),
  rows = every.filter(r => !twice.includes(r[0])),
  list = Map.groupBy(rows, ([id, old, , , , , , , cc]) => `${fold(names[id] || old)}|${cc}`);
/* A town that was there twice under two names, as Simele and Sumayl: the name that went leads to the one that stayed, the closest. */
for (const [id, old, , , lat, lon, , , cc] of every) {
  if (!twice.includes(id) || list.has(`${fold(old)}|${cc}`)) continue;
  const far = r => Math.hypot(r[4] - lat, (r[5] - lon) * Math.cos((lat * Math.PI) / 180)),
    stays = rows.filter(r => r[8] === cc).sort((a, b) => far(a) - far(b))[0];
  older.push(`${names[stays[0]] || stays[1]}|${cc}|${old}`);
}
let n = 0;
for (const r of rows) {
  const [id, old, , all, , , , , cc] = r,
    name = names[id] || old,
    own = fold(name),
    others = new Map();
  // not where another town of the country is called so here
  if (names[id] && !list.has(`${fold(old)}|${cc}`) && !old.includes(',') && !ELSEWHERE.get(`${name}|${cc}`)?.includes(fold(old)))
    older.push(
      `${name}|${cc}|${old}${SHARED[cc]?.includes(old) ? '?' : ''}${list.get(`${own}|${cc}`).length > 1 ? '@' + (+(places[id]?.[0] ?? r[4])).toFixed(2) : ''}`,
    );
  if (!(+r[14] >= (EUROPE.includes(cc) ? SMALLER : LARGE))) continue;
  for (const x of all.split(',')) {
    const t = x.trim(),
      f = fold(t);
    // names in Latin letters that begin with a large one: the others are spellings for machines. Codes of airports are no names
    if (!/^\p{Lu}[\p{Script=Latin} .'’]{2,}$/u.test(t) || /^[A-Z]{2,4}$/.test(t) || CLUTTER.test(f)) continue;
    if (ELSEWHERE.get(`${name}|${cc}`)?.includes(f)) continue;
    // whoever types the beginning of the usual name finds the city already
    if (own.startsWith(f) || (f.startsWith(own) && f.length > own.length + 2) || others.has(f)) continue;
    others.set(f, t);
  }
  n += others.size;
  if (others.size) lines.push([name, cc, [...others.values()].join('/')].join('|'));
}
if (lines.length < 1000 || !lines.some(l => /^Mumbai\|IN\|.*Bombay/.test(l)))
  throw new Error('This does not look like the list of GeoNames.');
await fs.writeFile(
  OUT,
  `// Made by scripts/othernames.mjs from GeoNames (CC BY 4.0). Other names of the cities with ${LARGE / 1e3},000 people or more, in Europe ${SMALLER / 1e3},000: name|country|others
export const OTHERNAMES = \`
${lines.join('\n').replace(/[\\`$]/g, '\\$&')}
\`;
// The names in that list of towns that are called otherwise here, with "?" where another place of the country is known by it as well,
// and the latitude where several towns have the name of today
export const OLDNAMES = \`
${older.join('\n').replace(/[\\`$]/g, '\\$&')}
\`;
`,
);
console.log(`${lines.length} cities, ${n} names, ${older.length} older ones`);
