// The northern and southern lights as a soft glow: a picture of the whole world that is worked out here from the chance in each square degree.
import { get } from '../core/net.js';
import { utc } from '../core/dom.js';

const SRC = 'NOAA Space Weather',
  HOST = 'https://services.swpc.noaa.gov/';
/** [chance in per cent, red, green, blue, how solid from 0 to 255] */
const STOPS = [
  [2, 22, 150, 110, 0],
  [10, 34, 178, 122, 90],
  [30, 109, 255, 176, 165],
  [60, 246, 255, 143, 215],
  [90, 255, 130, 160, 235],
];
/** The colour of a chance: [red, green, blue, how solid]. */
export function shade(v) {
  const i = STOPS.findIndex(s => v < s[0]);
  if (!i) return [0, 0, 0, 0];
  if (i < 0) return STOPS.at(-1).slice(1);
  const [a, b] = [STOPS[i - 1], STOPS[i]],
    t = (v - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((x, k) => Math.round(x + (b[k + 1] - x) * t));
}
/** The chance at a place, evened out between the four whole degrees around it. rows: [[longitude 0 to 359, latitude, chance], ...] */
export function chanceAt(rows) {
  const g = new Float32Array(360 * 181);
  for (const [lo, la, v] of rows) g[(la + 90) * 360 + (((lo % 360) + 360) % 360)] = v;
  return (lat, lon) => {
    const y = Math.max(0, Math.min(179.999, lat + 90)),
      x = ((lon % 360) + 360) % 360,
      [r, c] = [Math.floor(y), Math.floor(x)],
      [v, u] = [y - r, x - c],
      at = (a, b) => g[a * 360 + (b % 360)];
    return (at(r, c) * (1 - u) + at(r, c + 1) * u) * (1 - v) + (at(r + 1, c) * (1 - u) + at(r + 1, c + 1) * u) * v;
  };
}
const SIDE = 720; // pixels: two for each degree of longitude
/** The glow as a square picture in the map's own projection, from 85 degrees north to 85 south. */
export function glow(rows) {
  const chance = chanceAt(rows),
    c = document.createElement('canvas');
  c.width = c.height = SIDE;
  const g = c.getContext('2d'),
    d = g.createImageData(SIDE, SIDE);
  for (let y = 0; y < SIDE; y++) {
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / SIDE))) * 180) / Math.PI;
    if (Math.abs(lat) < 30) continue; // never seen there, and half of the work
    for (let x = 0; x < SIDE; x++) d.data.set(shade(chance(lat, ((x + 0.5) / SIDE) * 360 - 180)), (y * SIDE + x) * 4);
  }
  g.putImageData(d, 0, 0);
  return c;
}
/** The unrest in the Earth's magnetic field over the last days, one value for three hours: [[time, Kp from 0 to 9], ...] */
export async function kp() {
  const k = await get(HOST + 'products/noaa-planetary-k-index.json', { src: SRC, ttl: 6e5 });
  return Array.isArray(k[0]) ? k.slice(1).map(r => [utc(r[0]), +r[1]]) : k.map(r => [utc(r.time_tag), +(r.Kp ?? r.kp_index)]);
}
/** The forecast for the next 30 to 90 minutes, and the Kp of now when it came. */
export async function aurora() {
  const [j, k] = await Promise.all([
      get(HOST + 'json/ovation_aurora_latest.json', { src: SRC, ttl: 6e5 }),
      kp().catch(() => []), // the forecast is worth showing without it
    ]),
    now = k.at(-1)?.[1];
  return { rows: j.coordinates, at: utc(j['Forecast Time']), kp: Number.isFinite(now) ? now : null };
}
