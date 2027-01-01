// What a shadow tells: how long it is at each height of the Sun, and the times, the days and the places that fit one.
import { cities, dest, sun } from '../core/geo.js';

const R = Math.PI / 180,
  MIN = 6e4,
  DAY = 864e5,
  turn = d => (((d % 360) + 540) % 360) - 180; // -180 to 180
/** The Sun's true height when its upper edge touches the horizon. */
export const EDGE = -0.833;
/** How far a shadow may be off and still fit: degrees, and a part of its length. */
export const OFF = 2.5,
  PART = 0.08;
/**
 * The height at which the Sun is seen, in degrees, from its true one. The air bends its light, by half a degree at the horizon
 * (Sæmundsson 1986, for 10 °C and the usual pressure at sea level).
 */
export const seen = alt => (alt < -1.5 ? alt : alt + 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * R) / 60);
/** The other way round (Bennett 1982). */
const real = a => a - 1 / Math.tan((a + 7.31 / (a + 4.4)) * R) / 60;
/** How many times as long as the object is high its shadow is, on level ground. alt: the true height of the Sun. */
export const shadow = alt => 1 / Math.tan(seen(alt) * R);

/** Whether a shadow towards dir (degrees, or null) and len times the height (or null) fits this Sun. */
const fits = (s, dir, len) =>
  seen(s.alt) >= 1 &&
  (dir === null || Math.abs(turn(s.az + 180 - dir)) < OFF) &&
  (len === null || Math.abs(shadow(s.alt) / len - 1) < PART);
/** What fits in a row, as [[first, last]]. */
function runs(from, to, step, ok) {
  const out = [];
  let run = null;
  for (let at = from; at < to; at += step)
    if (ok(at)) {
      if (!run) out.push((run = [at, at]));
      run[1] = at;
    } else run = null;
  return out;
}
/** The times from one moment to another at which a shadow fits: [[from, to]], in ms. */
export const timesFit = ({ from, to, lat, lon, dir = null, len = null }) =>
  runs(from, to, MIN, at => fits(sun(at, lat, lon), dir, len));
/**
 * The days of a year on which a shadow fits at the same time of day: [['2026-04-03', '2026-04-11']]. at(day): that moment in ms,
 * or NaN. A stretch over New Year is one, and then its first day is the later one.
 */
export function daysFit({ year, at, lat, lon, dir = null, len = null }) {
  const text = d => new Date(d).toISOString().slice(0, 10),
    [from, to] = [Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1)],
    l = runs(from, to, DAY, d => {
      const t = at(text(d));
      return !isNaN(t) && fits(sun(t, lat, lon), dir, len);
    });
  if (l.length > 1 && l[0][0] === from && l.at(-1)[1] === to - DAY) l[0][0] = l.pop()[0];
  return l.map(r => r.map(text));
}
/**
 * Where on Earth a shadow fits at a moment. Everywhere on a circle round the spot below the Sun it stands equally high, so a length
 * gives a thin ring, and a direction a part of it. Gives { cells, middles }: cells: pieces of the ring as [[lon, lat], …];
 * middles: [lat, lon] of each stretch, when both are known.
 */
export function placesFit({ t, dir = null, len = null }) {
  const top = sun(t, 0, 0),
    [lat0, lon0] = [top.dec, top.sublon],
    high = k => real(Math.max(1, Math.atan(1 / (len * k)) / R)), // the Sun's true height for a shadow k times as long
    heights = len === null ? Array.from({ length: 89 }, (_, i) => [i + 1, i + 2]) : [[high(1 + PART), high(1 - PART)]],
    step = dir === null ? 1 : len === null ? 0.5 : 0.1,
    at = (way, alt) => dest(lat0, lon0, way, (90 - alt) * R * 6371).reverse(), // [lat, lon]
    near = lon => lon0 + turn(lon - lon0), // a ring that is not cut where the numbers of longitude start again
    cells = [],
    ways = []; // the directions from the spot below the Sun that fit, for the middles
  for (const [lo, hi] of heights)
    for (let w = 0; w < 360; w += step) {
      const mid = w + step / 2,
        [la, lo1] = at(mid, (lo + hi) / 2);
      if (dir !== null && Math.abs(turn(sun(t, la, lo1).az + 180 - dir)) >= OFF) continue;
      const ring = [at(w, lo), at(w + step, lo), at(w + step, hi), at(w, hi)].map(p => [near(p[1]), p[0]]),
        x = ring.map(p => p[0]);
      // a piece that holds a pole, or lies on the far side, would be drawn across the whole map
      if (Math.max(...x) - Math.min(...x) < 180) cells.push([...ring, ring[0]]);
      ways.push([w, (lo + hi) / 2]);
    }
  let middles = [];
  if (dir !== null && len !== null && ways.length) {
    const l = runs(0, 3600, 1, i => ways.some(([w]) => Math.round(w * 10) === i));
    if (l.length > 1 && l[0][0] === 0 && l.at(-1)[1] === 3599) l[0][0] = l.pop()[0] - 3600;
    middles = l.map(([a, b]) => at((a + b + 1) / 20, ways[0][1]));
  }
  return { cells, middles };
}
/** The largest cities at which a shadow fits at a moment: [[name, country, state, lat, lon, people]]. */
export const citiesFit = async ({ t, dir = null, len = null }) =>
  (await cities()).filter(c => fits(sun(t, c[3], c[4]), dir, len)).sort((a, b) => b[5] - a[5]);
