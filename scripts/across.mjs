// Writes js/core/across.js: where the closest town of the list can be one of another country than the spot itself, in squares of an
// eighth of a degree. nearestCity() needs the exact borders only there, and they are 2.7 MB. From the copies of data/cities.json and
// data/countries.json and the borders in js/core. Run it by hand after changing those: node scripts/across.mjs (about ten minutes)
import fs from 'node:fs/promises';

// js/core/geo.js reads the data as the app does, in a browser
Object.assign(globalThis, { dispatchEvent: () => true, location: { href: 'http://localhost/' } });
globalThis.fetch = async u =>
  new Response(await fs.readFile(new URL('../' + String(u.url || u).match(/data\/[\w.-]+/)[0], import.meta.url)));
const { borders, cities, codeOf, countryAt, km } = await import('../js/core/geo.js');

const PART = 8, // squares in a degree
  FAR = 100, // km: further from any town the borders are asked anyway
  EDGE = 0.02, // degrees around a square that count too, since towns and borders move a little
  OUT = new URL('../js/core/across.js', import.meta.url);

const all = await cities(),
  near = new Map(); // the towns by degree
await borders();
for (const c of all) {
  const k = Math.floor(c[3]) * 360 + Math.floor(c[4]);
  near.set(k, [...(near.get(k) || []), c]);
}
/** The closest town, if it is not further than FAR. */
function closest(lat, lon) {
  let best,
    d = FAR;
  const wide = Math.ceil(FAR / 111 / Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  for (let y = Math.floor(lat) - 1; y <= Math.floor(lat) + 1; y++)
    for (let x = Math.floor(lon) - wide; x <= Math.floor(lon) + wide; x++)
      for (const c of near.get(y * 360 + (((x + 540) % 360) - 180)) || []) {
        const a = km(lat, lon, c[3], c[4]);
        if (a < d) [best, d] = [c, a];
      }
  return best;
}
/** What a spot says: the countries of the land and of the closest town. */
function look(lat, lon) {
  const town = codeOf(closest(lat, lon)),
    land = town && countryAt(lat, ((((lon + 540) % 360) + 360) % 360) - 180)?.a2;
  return land && land !== '-99' ? [land, town] : [];
}
const seen = new Map(),
  key = (y, x) => `${y} ${((x % (360 * PART)) + 360 * PART) % (360 * PART)}`;
for (let y = -60 * PART; y < 84 * PART; y++)
  for (let x = 0; x < 360 * PART; x++) {
    const s = new Set();
    for (const i of [0.1, 0.5, 0.9])
      for (const j of [0.1, 0.5, 0.9]) for (const c of look((y + i) / PART, (x + j) / PART - 180)) s.add(c);
    if (s.size) seen.set(key(y, x), s);
  }
for (const c of all) {
  const k = key(Math.floor(c[3] * PART), Math.floor((c[4] + 180) * PART));
  if (seen.has(k)) seen.get(k).add(codeOf(c)); // Vatican City is smaller than the steps
}
/** Whether the closest town is in another country somewhere in a square, looked at in steps of so many degrees. */
function other(y, x, step) {
  for (let a = y / PART - EDGE; a <= (y + 1) / PART + EDGE; a += step)
    for (let b = x / PART - 180 - EDGE; b <= (x + 1) / PART - 180 + EDGE; b += step) {
      const [land, town] = look(a, b);
      if (land !== town) return true;
    }
}
const rows = [];
for (let y = -60 * PART; y < 84 * PART; y++) {
  const row = [];
  for (let x = 0; x < 360 * PART; x++) {
    const around = [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => [...(seen.get(key(y + i, x + j)) || [])]));
    if (new Set(around).size > 1 && (other(y, x, 0.03) || other(y, x, 0.01))) row.push(x);
  }
  if (row.length) rows.push([y, row]);
}
/* As one long row of squares from the south-west: how many to leave out, in base 36, and how many follow, as a letter: "1rC" */
let at = 0,
  text = '';
for (const [y, row] of rows)
  for (let i = 0; i < row.length;) {
    let n = 1;
    while (n < 26 && row[i + n] === row[i] + n) n++;
    const first = (y + 90 * PART) * 360 * PART + row[i];
    text += (first - at ? (first - at).toString(36) : '') + String.fromCharCode(64 + n);
    at = first + n;
    i += n;
  }
await fs.writeFile(
  OUT,
  `// Made by scripts/across.mjs: where the closest town of the list can be in another country than the spot, in squares of 1/${PART} of a degree.
// From the south-west to the north-east: how many squares to leave out, in base 36, and how many follow, as a letter (C: three).
export const PART = ${PART},
  ACROSS =
    '${text}';
`,
);
console.log(`${rows.reduce((n, [, r]) => n + r.length, 0)} squares, ${text.length} letters`);
