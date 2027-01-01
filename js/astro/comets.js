// Comets: where one is on a day, how bright it is, and which ones are worth looking for. The orbits are in
// data/universe/small/comets.json.gz, made by scripts/universe/small.mjs. The solar system view, the sky and the universe share this.
import * as E from './ephem.js';

const GM = 0.00029591220828411956, // pull of the Sun, AU³ per day²
  log = Math.log10,
  len = v => Math.hypot(v[0], v[1], v[2]);

/**
 * The numbers of the visit to the Sun that a day belongs to. The planets change a comet's path at every lap, so those of the
 * famous ones are kept for each visit. row: a row of comets.json.gz, whose numbers are for the day the file was made when the
 * row says so; visits: [[e, q, i, node, perihelion, day], ...] or nothing.
 */
export function visit(row, visits, d, made = Infinity) {
  if (!visits?.length) return row;
  // one that comes only once: the numbers of its great days for four years either way
  if (/^C\//.test(row[0])) return Math.abs(d - visits[0][5]) < 1500 ? [row[0], row[1], ...visits[0]] : row;
  const v = visits.reduce((a, b) => (Math.abs(d - b[5]) < Math.abs(d - a[5]) ? b : a)),
    same = Math.abs(v[5] - row[7]) < 200;
  if (same ? row[13] && Math.abs(d - made) < Math.abs(d - v[5]) : Math.abs(d - row[7]) < Math.abs(d - v[5])) return row;
  return [row[0], row[1], ...v];
}
/** Where a comet is on its path: the state at its closest point to the Sun, carried on. x, y, z in AU, then AU per day. */
export function perihelion([, , e, q, i, node, peri]) {
  const R = Math.PI / 180,
    [ci, si] = [Math.cos(i * R), Math.sin(i * R)],
    [co, so] = [Math.cos(node * R), Math.sin(node * R)],
    [cw, sw] = [Math.cos(peri * R), Math.sin(peri * R)],
    P = [cw * co - sw * so * ci, cw * so + sw * co * ci, sw * si],
    Q = [-sw * co - cw * so * ci, -sw * so + cw * co * ci, cw * si],
    v = Math.sqrt((GM * (1 + e)) / q);
  return { P, Q, s: [...P.map(x => x * q), ...Q.map(x => x * v)] };
}

// The brightness in JPL's list comes from few or odd nights for some: Hale-Bopp would hardly have been seen without a telescope
// after it, and Ikeya-Murakami had an outburst that it will not repeat. These are rounded from what observers saw when the comets
// were at their best. Name -> magnitude 1 AU from Sun and Earth, and how fast it grows
const LIGHT = {
    '2P': [10.5, 8],
    '46P': [9.4, 15],
    '67P': [9.8, 10],
    '103P': [8.8, 15],
    '153P': [7, 10],
    '332P': [18, 10],
    '3I': [8.2, 10],
    'C/1680 V1': [5.5, 8],
    'C/1858 L1': [3.3, 10],
    'C/1965 S1-A': [6, 8],
    'C/1995 O1': [-1, 8],
    'C/1996 B2': [5, 7.5],
    'C/2006 P1': [4.5, 12],
    'C/2011 W3': [8.2, 10],
    'C/2012 S1': [7.5, 7],
    'C/2017 K2': [4, 7.5],
    'C/2020 F3': [6.3, 10],
    'C/2022 E3': [6.9, 10],
    'C/2023 A3': [5.5, 10],
    'C/2025 A6': [6.7, 10],
  },
  /** "67P" and "C/1995 O1": how a comet is called in the lists of brightness and visits. */
  short = id => id.match(/^\d+[PI]/)?.[0] || id.split(' (')[0];
/** Its brightness: [magnitude 1 AU from Sun and Earth, how fast it grows]. The first is null when nobody has measured it. */
export function light(id, M1, K1) {
  const [m, k] = LIGHT[short(id)] || [M1 ?? null, K1 ?? 10];
  return [m, Math.min(20, Math.max(5, k))];
}
/** The numbers of single visits that the file has for a comet. */
export const visitsOf = (visits, id) => visits[short(id)];
/**
 * The comets of the file: { id, row, M1, K1, laps, km }. Pieces of broken ones and lost ones are left out. M1 is null when nobody
 * has measured the brightness.
 */
export function readComets({ rows, fields, made, visits = {} }) {
  const F = Object.fromEntries(fields.map((f, i) => [f, i])),
    day = E.days(Date.parse(made));
  return rows
    .filter(r => r[1] !== 'D' && !/^\d+P\/.*\d?-[A-Z]{1,2}$/.test(r[0]))
    .map(row => {
      const [M1, K1] = light(row[0], row[F.M1], row[F.K1]);
      return {
        id: row[0],
        row,
        made: day,
        M1,
        K1,
        laps: visitsOf(visits, row[0]),
        km: row[F.km],
        also: row[F.also],
      };
    });
}
const way = (c, d) => visit(c.row, c.laps, d, c.made),
  kept = new WeakMap(); // the numbers of a visit -> its state at the closest point
/** AU from the Sun. */
export function cometAt(c, d) {
  const w = way(c, d);
  let s = kept.get(w);
  if (!s) {
    ({ s } = perihelion(w));
    if (w === c.row) kept.set(w, s);
  }
  return E.coast(s, d - w[7]).slice(0, 3);
}
/** Days for one lap around the Sun, or Infinity. */
export const lapOf = (c, d) => {
  const [, , e, q] = way(c, d);
  return e < 1 ? (q / (1 - e)) ** 1.5 * 365.25 : Infinity;
};
/** The closest point to the Sun of the visit that a day belongs to: { t, q }. exact: this visit was measured. */
export function closest(c, d) {
  const w = way(c, d),
    lap = lapOf(c, d),
    k = lap < 1e5 ? Math.round((d - w[7]) / lap) : 0;
  return { t: w[7] + (k ? k * lap : 0), q: w[3], exact: !k };
}
/** The brightness from the Earth, as astronomers foretell it. Real comets are often one or two magnitudes off. v: its place. */
export function brightness(c, d, v = cometAt(c, d)) {
  const e = E.earthAt(d);
  return c.M1 + 5 * log(Math.hypot(v[0] - e[0], v[1] - e[1], v[2] - e[2])) + c.K1 * log(len(v));
}
/** Degrees between it and the Sun in the sky. */
export function fromSun(c, d) {
  const e = E.earthAt(d),
    v = cometAt(c, d);
  return E.angle(
    e.map(x => -x),
    v.map((x, i) => x - e[i]),
  );
}
/** The best it could ever do, to leave out most of them quickly. */
const hope = c => {
  const q = c.row[3];
  if (c.M1 == null) return 99;
  return c.M1 + c.K1 * log(q) + 5 * log(Math.max(0.05, Math.abs(q - 1.0)));
};
/** Comets brighter than a magnitude on a day, the brightest first: [comet, magnitude]. */
export function brightOn(list, d, limit = 10) {
  return list
    .filter(c => {
      if (hope(c) > limit) return false;
      const { t, q } = closest(c, d);
      // the great ones can be seen for years, the others for some months
      return Math.abs(d - t) < 400 + 250 * Math.max(0, 8 - c.M1) + 100 * q;
    })
    .map(c => [c, brightness(c, d)])
    .filter(x => x[1] < limit)
    .sort((a, b) => a[1] - b[1]);
}
/** What people call it: "Comet Encke", and "Comet C/2026 O1 (PANSTARRS)" for those that share the name of the telescope that found them. */
export const callComet = id => 'Comet ' + (id.match(/^\d+[PI]\/(.+)/)?.[1] || id);
/** What one needs to see it. */
export const needs = m =>
  m < 5.5 ? 'to be seen without a telescope under a dark sky' : m < 8.5 ? 'to be seen with binoculars' : 'for a small telescope';
/**
 * When bright comets are closest to the Sun and to the Earth between two days: [{ d, c, what: 'sun' or 'earth', au, mag, away
 * (degrees from the Sun in the sky), exact }].
 */
export function visitsBetween(list, d0, d1, limit = 10) {
  const out = [];
  for (const c of list) {
    if (hope(c) > limit) continue;
    const seen = new Set();
    // every visit whose best months touch these days
    for (let d = d0 - 300; d < d1 + 330; d += 30) {
      const { t, q, exact } = closest(c, d);
      if (seen.has(Math.round(t / 20)) || t < d0 - 300 || t > d1 + 300) continue;
      seen.add(Math.round(t / 20));
      // without measured numbers the next visits are only roughly known: the day of the first two is good enough to be told
      if (!exact && Math.abs(t - c.row[7]) > 2.2 * lapOf(c, d)) continue;
      // one that is only bright while it stands beside the Sun cannot be seen by anybody
      let visible = false;
      for (let x = t - 160; x <= t + 160 && !visible; x += 5) visible = brightness(c, x) < limit && fromSun(c, x) > 20;
      if (!visible) continue;
      const put = (d, what, au) => {
        const mag = brightness(c, d);
        if (d < d0 || d >= d1 || mag > limit) return;
        out.push({ d, c, what, au, mag, exact, away: fromSun(c, d) });
      };
      put(t, 'sun', q);
      const far = d => {
        const e = E.earthAt(d),
          v = cometAt(c, d);
        return Math.hypot(v[0] - e[0], v[1] - e[1], v[2] - e[2]);
      };
      let best = t;
      for (let x = t - 200; x <= t + 200; x += 4) if (far(x) < far(best)) best = x;
      if (Math.abs(best - t) > 196) continue; // it only comes closer because the Earth does
      let a = best - 4,
        b = best + 4;
      while (b - a > 0.01) {
        const m = a + (b - a) / 3,
          n = b - (b - a) / 3;
        far(m) < far(n) ? (b = n) : (a = m);
      }
      put((a + b) / 2, 'earth', far((a + b) / 2));
    }
  }
  return out.sort((a, b) => a.d - b.d);
}
/** Its way as [day, place], close together near the Sun. A whole lap when that is not too long. */
export function cometWay(c, d) {
  const { t } = closest(c, d),
    lap = lapOf(c, d),
    half = Math.min(lap / 2, Math.max(1500, Math.abs(d - t) * 1.2)),
    n = 150;
  return Array.from({ length: 2 * n + 1 }, (_, i) => {
    const k = (i - n) / n,
      x = t + Math.sign(k) * half * Math.abs(k) ** 2.2;
    return [x, cometAt(c, x)];
  });
}

/** The entries for the calendar between two moments (milliseconds), in the form of events.js. */
export function cometEvents(list, t0, t1) {
  // the orbits in the file are not worth much longer
  if (t1 < Date.UTC(1995, 0) || t0 > Date.UTC(2060, 0)) return [];
  return visitsBetween(list, E.days(t0), E.days(t1)).map(({ d, c, what, au, mag, away, exact }) => ({
    t: E.time(d),
    kind: 'comets',
    id: c.id,
    title: `${callComet(c.id)} closest to the ${what === 'sun' ? 'Sun' : 'Earth'}`,
    note:
      `${au.toFixed(2)} AU (${Math.round(au * 149.597871)} million km) away. Magnitude about ${mag.toFixed(0)}, ` +
      (away < 15
        ? 'but it stands too close to the Sun to be seen on this day'
        : `${needs(mag)}, ${away.toFixed(0)}° from the Sun`) +
      (exact ? '' : '. The day is an estimate'),
  }));
}
