// Space stations over a place: where they are, and when one can see them pass. Loaded only when the night sky needs it.
import * as E from './ephem.js';
import { axes, follow, orbitOf } from '../universe/small/satellites.js';

/** Brightness 1,000 km away with half of the lit side turned to us, as observers have measured it. */
export const STATIONS = {
  25544: {
    id: 'sat:25544',
    n: 'Space Station (ISS)',
    short: 'ISS',
    std: -1.8,
    words: ['International Space Station', /space station|\bISS\b/i, /orbit|station/i],
    note: 'The largest thing people have built in space. Somebody has lived there since November 2000.',
  },
  48274: {
    id: 'sat:48274',
    n: 'Tiangong',
    short: 'Tiangong',
    std: 0.5,
    words: ['Tiangong', /tiangong/i],
    note: 'The Chinese space station. Three people live there for half a year at a time.',
  },
  20580: {
    id: 'sat:20580',
    n: 'Hubble',
    short: 'Hubble',
    std: 2.2,
    words: ['Hubble Space Telescope in orbit', /hubble/i, /orbit|servicing|shuttle/i],
    note: 'The space telescope has looked out from above the air since 1990. It never comes far north or south of the equator.',
  },
};
const EARTH = 6378.137,
  DAY = 864e5,
  R = E.RAD;

/** The stations of data/sats.json: { ...STATIONS, rec, epoch (days) }. */
export const readStations = rows =>
  Object.entries(STATIONS).flatMap(([id, s]) => {
    const o = rows.find(o => o.NORAD_CAT_ID === +id);
    if (!o) return [];
    const epoch = Date.parse(o.EPOCH + 'Z') / DAY - 10957.5,
      rec = orbitOf([
        +id,
        o.OBJECT_NAME,
        o.OBJECT_ID,
        epoch,
        o.MEAN_MOTION,
        o.ECCENTRICITY,
        o.INCLINATION,
        o.RA_OF_ASC_NODE,
        o.ARG_OF_PERICENTER,
        o.MEAN_ANOMALY,
        o.BSTAR,
      ]);
    return [{ ...s, rec, epoch }];
  });
/** Days either way for which an orbit is worth anything. */
export const GOOD = 14;
const six = new Float64Array(6);
/** AU from the middle of the Earth, on the ecliptic of 2000, or null when the orbit does not reach that day. */
export function stationAt(s, d) {
  const t = E.time(d);
  if (Math.abs(d - s.epoch) > GOOD || !follow(s.rec, new Date(t), axes(t), six)) return null;
  return [six[0] / E.AU, six[1] / E.AU, six[2] / E.AU];
}
/**
 * How a station looks from a place: { high, to (degrees from north by east), km, lit (in the light of the Sun), mag, dark (height of the
 * Sun) }. null when its orbit does not reach that day.
 */
export function look(s, d, place, sky = E.sky(d, place)) {
  const v = stationAt(s, d);
  if (!v) return null;
  const q = E.toEq(v),
    [high, to] = sky.look(q),
    sun = E.toEq(E.fromEarth('sun', d)),
    n = Math.hypot(...sun),
    along = (q[0] * sun[0] + q[1] * sun[1] + q[2] * sun[2]) / n,
    off = Math.sqrt(Math.max(0, q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - along * along)) * E.AU,
    // the dark core of the shadow gets narrower by a 216th of the way
    lit = along > 0 || off > EARTH + (along * E.AU) / 216,
    here = sky.here,
    way = q.map((x, i) => x - here[i]),
    km = Math.hypot(...way) * E.AU,
    // the angle at the station between the Sun and us decides how much of the lit side we see
    f = E.angle(sun, way.map(x => -x)) * R, // prettier-ignore
    mag = s.std + 5 * Math.log10(km / 1000) - 2.5 * Math.log10(Math.max(1e-3, Math.sin(f) + (Math.PI - f) * Math.cos(f)));
  return { high, to, km, lit, mag, dark: sky.look(sun)[0] };
}
/**
 * The passes one can see: the station is in the sunlight, and it is dark down here. From d on, for some days: [{ s, from, top, to: each
 * { d, high, to }, mag: at its brightest, fades (it goes into the shadow of the Earth) }]. low: how high it has to come. A pass that has
 * begun before the end is followed until it is over, so several calls one after the other can give the same pass twice.
 */
export function passes(s, d, place, days = 10, low = 10) {
  const out = [],
    STEP = 1 / 2880, // half a minute
    end = Math.min(d + days, s.epoch + GOOD),
    seen = t => {
      const x = look(s, t, place);
      return x && x.lit && x.high > low && x.dark < -5 ? x : null;
    },
    /** To the second, between a moment at which it can be seen and one at which it cannot. */
    edge = (a, b) => {
      for (let i = 0; i < 12; i++) {
        const m = (a + b) / 2;
        seen(m) ? (a = m) : (b = m);
      }
      return { d: a, ...look(s, a, place) };
    };
  let now = null,
    checked = -1e9;
  for (let t = Math.max(d, s.epoch - GOOD); t < end || now; t += STEP) {
    if (!now) {
      // by day ten minutes make no difference, and most of the time the station is far below the horizon
      if (Math.abs(t - checked) > 1 / 144) {
        const sun = E.sky(t, place).look(E.toEq(E.fromEarth('sun', t)))[0];
        if (sun > -3) {
          t += 1 / 144 - STEP;
          continue;
        }
        checked = t;
      }
      const v = stationAt(s, t);
      if (!v) break;
      const high = E.sky(t, place).look(E.toEq(v))[0];
      if (high < low - 30) {
        t += (high < -40 ? 8 : 3) * STEP;
        continue;
      }
    }
    const x = seen(t);
    if (x) (now ||= []).push({ d: t, ...x });
    else if (now) {
      const from = now[0].d > d ? edge(now[0].d, now[0].d - STEP) : now[0],
        to = edge(now.at(-1).d, t),
        after = look(s, to.d + STEP, place),
        best = now.reduce((a, b) => (b.high > a.high ? b : a));
      // the highest point lies between two steps
      let l = Math.max(from.d, best.d - STEP),
        r = Math.min(to.d, best.d + STEP);
      for (let i = 0; i < 20; i++) {
        const m = l + (r - l) / 3,
          n = r - (r - l) / 3;
        look(s, m, place).high < look(s, n, place).high ? (l = m) : (r = n);
      }
      const top = { d: (l + r) / 2, ...look(s, (l + r) / 2, place) },
        mag = Math.min(top.mag, ...now.map(q => q.mag));
      if (to.d - from.d > 40 / 86400 && mag < 4)
        out.push({ s, from, top, to, mag, fades: !!after && !after.lit && after.high > low });
      now = null;
    }
  }
  return out;
}
/** A brightness in words. */
export const bright = m =>
  m < -3.5
    ? 'As bright as Venus'
    : m < -1.5
      ? 'Brighter than any star'
      : m < 0.7
        ? 'Like the brightest stars'
        : m < 2.6
          ? 'Like the stars of the Big Dipper'
          : 'Faint';
