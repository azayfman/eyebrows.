// Dates worth knowing, eclipses, and when things rise and set. Checked in tests/astro-numbers.test.mjs.
import { RAD, AU, dir, fromEarth, moonVec, lonOfDate, toEq, toEcl, angle, byId, days, time, sky } from './ephem.js';

const EARTH = 6378.137 / AU,
  MOON = 1737.4 / AU,
  SUN = 695700 / AU,
  wrap = x => (((x % 360) + 540) % 360) - 180,
  len = v => Math.hypot(...v),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  minus = (a, b) => a.map((x, i) => x - b[i]);
/** The moment in [a, b] where f is smallest. */
function lowest(f, a, b) {
  const g = (Math.sqrt(5) - 1) / 2;
  let x = b - g * (b - a),
    y = a + g * (b - a),
    p = f(x),
    q = f(y);
  while (b - a > 1e-5) {
    if (p < q) {
      b = y;
      y = x;
      q = p;
      p = f((x = b - g * (b - a)));
    } else {
      a = x;
      x = y;
      p = q;
      q = f((y = a + g * (b - a)));
    }
  }
  return (a + b) / 2;
}
/** The moment in [a, b] where f changes sign. */
function zero(f, a, b) {
  const s = f(a) > 0;
  for (let k = 0; k < 26; k++) {
    const m = (a + b) / 2;
    f(m) > 0 === s ? (a = m) : (b = m);
  }
  return (a + b) / 2;
}

/* ---- eclipses ---- */
/** The Moon's shadow near a New Moon at d. null when it misses the Earth. */
export function solarEclipse(d) {
  // the line through the middle of the shadow: how far it passes from the centre of the Earth
  const line = t => {
      const m = toEq(moonVec(t)),
        s = toEq(fromEarth('sun', t)),
        k = minus(m, s),
        l = len(k),
        u = k.map(x => x / l),
        along = dot(m, u),
        foot = m.map((x, i) => x - along * u[i]);
      return { u, l, along, foot, off: len(foot) };
    },
    t = lowest(x => line(x).off, d - 0.25, d + 0.25),
    { u, l, along, foot, off } = line(t),
    far = -along, // from the Moon to the plane through the centre of the Earth
    pen = (SUN + MOON) / l,
    core = (SUN - MOON) / l,
    half = MOON + far * pen;
  if (off > EARTH * 0.9972 + half) return null;
  const up = Math.sqrt(Math.max(0, EARTH * EARTH - off * off)), // the ground there is this much closer to the Moon
    width = MOON - far * core, // of the dark core at the plane; below 0 the Moon looks smaller than the Sun
    central = off < EARTH * 0.9972,
    type = !central
      ? off < EARTH * 0.9972 + Math.abs(width)
        ? 'central'
        : 'partial'
      : width > 0
        ? 'total'
        : width + up * core > 0
          ? 'mixed'
          : 'annular',
    // the point on the ground in the middle of the shadow, or the nearest one to it
    p = central ? foot.map((x, i) => x - up * u[i]) : foot.map(x => (x / off) * EARTH);
  return {
    t,
    type,
    at: ground(p, t),
    part: central ? 1 : Math.min(1, (EARTH * 0.9972 + half - off) / (2 * MOON + far * (pen - core))),
  };
}
/** Latitude and longitude below a vector on the equator of 2000. */
function ground(v, t) {
  // turning the sky over the pole at longitude 0 gives the date's own axes
  const [e, n, u] = sky(t, { lat: 0, lon: 0 }).turn(v),
    lat = Math.atan2(n, Math.hypot(e, u)) / RAD;
  return [Math.atan(Math.tan(lat * RAD) / 0.99330562) / RAD, Math.atan2(e, u) / RAD];
}
/**
 * What a solar eclipse looks like from a place while the Sun is up: { share: largest covered share of the Sun's width (1: all of it), t: when,
 * from, to: when it begins and ends there, late, soon: whether it has begun before sunrise or ends after sunset, inner: { from, to, ring }: the
 * time in which the Sun is covered altogether, or the Moon stands before its middle as in a ring }. All times as d. share 0: not seen from there.
 */
export function sunCovered(ecl, place) {
  /** The share, which goes on growing above 1 while the Sun is hidden; the height of the Sun; how much larger the Moon looks than the Sun. */
  const at = t => {
      const s = sky(t, place),
        sun = toEq(fromEarth('sun', t)),
        a = minus(sun, s.here),
        b = minus(toEq(moonVec(t)), s.here),
        rs = Math.asin(SUN / len(a)) / RAD,
        rm = Math.asin(MOON / len(b)) / RAD,
        off = angle(a, b);
      return { share: (rs + rm - off) / (2 * rs), high: s.look(sun)[0] + 0.25, inner: Math.abs(rs - rm) - off, ring: rm < rs };
    },
    share = t => at(t).share,
    high = t => at(t).high,
    STEP = 1 / 720,
    none = { share: 0, t: null, from: null, to: null };
  // the steps find the time in which the Sun is up and touched, and the middle; then every edge is worked out to the second
  const l = [];
  for (let t = ecl.t - 0.17; t < ecl.t + 0.17; t += STEP) {
    const x = at(t);
    if (x.share > 0 && x.high > 0) l.push({ t, ...x });
  }
  if (!l.length) return none;
  /** Where it begins or ends: at the first or last touch, or as the Sun rises or sets. */
  const edge = (x, way) => {
      const next = at(x.t + way * STEP),
        f = next.share > 0 ? high : share;
      return { t: way < 0 ? zero(f, x.t - STEP, x.t) : zero(f, x.t, x.t + STEP), cut: next.share > 0 };
    },
    a = edge(l[0], -1),
    b = edge(l.at(-1), 1),
    top = l.reduce((m, x) => (x.share > m.share ? x : m)),
    t = Math.min(
      b.t,
      Math.max(
        a.t,
        lowest(x => -share(x), top.t - STEP, top.t + STEP),
      ),
    ),
    mid = at(t),
    deep = x => at(x).inner,
    HALF = 0.006; // no total or ring-shaped eclipse lasts longer than 12.5 minutes
  return {
    share: Math.min(1, mid.share),
    t,
    from: a.t,
    to: b.t,
    late: a.cut,
    soon: b.cut,
    inner:
      mid.inner > 0
        ? { from: Math.max(a.t, zero(deep, t - HALF, t)), to: Math.min(b.t, zero(deep, t, t + HALF)), ring: mid.ring }
        : null,
  };
}
/** The Moon in the shadow of the Earth near a Full Moon at d. null when it stays outside. */
export function lunarEclipse(d) {
  const from = t =>
      angle(
        moonVec(t),
        fromEarth('sun', t).map(x => -x),
      ),
    t = lowest(from, d - 0.25, d + 0.25),
    m = len(moonVec(t)),
    s = len(fromEarth('sun', t)),
    par = (1.01 * Math.asin(EARTH / m)) / RAD, // the air makes the shadow about 1% wider (Danjon's rule, as in NASA's catalogue)
    rs = Math.asin(SUN / s) / RAD,
    rm = Math.asin(MOON / m) / RAD,
    sp = Math.asin(EARTH / s) / RAD,
    core = par + sp - rs,
    half = par + sp + rs,
    off = from(t);
  if (off > half + rm) return null;
  const type = off < core - rm ? 'total' : off < core + rm ? 'partial' : 'faint',
    edge = type === 'total' ? core - rm : type === 'partial' ? core + rm : half + rm,
    g = x => from(x) - edge;
  return {
    t,
    type,
    share: Math.min(1, Math.max(0, (core + rm - off) / (2 * rm))),
    shade: (half + rm - off) / (2 * rm), // the same for the half shadow around it, in which most eyes see nothing below 0.6
    from: zero(g, t - 0.25, t),
    to: zero(g, t, t + 0.25),
  };
}

/* ---- rise and set ---- */
/**
 * at(d): a vector on the equator of 2000 in AU from the centre of the Earth; far: a fixed direction instead (stars).
 * Looks one day ahead of d. Gives { rise, top, set, high } as d, or { always: true } / { never: true }.
 */
export function riseSet(at, d, place, { far = false, edge = 0 } = {}) {
  const f = t => {
      const h = sky(t, place).look(at(t), far)[0];
      return h + edge; // edge: half the width of the Sun or Moon, because the upper rim counts
    },
    step = 1 / 144,
    out = { rise: null, set: null, top: null, high: -90 };
  let a = f(d),
    low = a;
  for (let t = d; t < d + 1.04; t += step) {
    const b = f(t + step);
    if (a <= 0 && b > 0) out.rise ??= zero(f, t, t + step);
    if (a > 0 && b <= 0) out.set ??= zero(f, t, t + step);
    if (b > out.high) {
      out.high = b;
      out.top = t + step;
    }
    low = Math.min(low, b);
    a = b;
  }
  out.top = lowest(t => -f(t), out.top - step, out.top + step);
  out.high = f(out.top) - edge;
  if (low > 0) out.always = true;
  if (out.high + edge <= 0) out.never = true;
  return out;
}

/* ---- the calendar ---- */
/**
 * Meteor showers come when the Earth crosses a stream: name, the Sun's longitude (equinox 2000) then, meteors an hour at best ("+": or more),
 * best time, more. From the Working List of Visual Meteor Showers in the Meteor Shower Calendar of the International Meteor Organization.
 * A new calendar comes out every summer for the year after: compare this list with its table 5 and change the year here.
 * https://www.imo.net/files/meteor-shower/cal2027.pdf
 */
export const SHOWER_YEAR = 2027;
const SHOWERS = [
  ['Quadrantid', 283.15, '80+', 'after midnight'],
  ['Lyrid', 32.32, '18', 'after midnight'],
  ['Eta Aquariid', 45.5, '50', 'before dawn', 'Better the further south one is.'],
  ['Arietid', 76.7, '30', '', 'They come by day, from close beside the Sun. A few can be seen low in the east just before dawn.'],
  ['Southern Delta Aquariid', 128, '25', 'after midnight'],
  ['Perseid', 140, '110+', 'after midnight'],
  ['Draconid', 195.4, '5', 'in the evening', 'In some years there have been hundreds.'],
  ['Orionid', 208, '20', 'after midnight'],
  ['Southern Taurid', 223, '7', 'around midnight', 'Slow, and now and then a very bright one.'],
  ['Northern Taurid', 230, '5', 'around midnight', 'Slow, and now and then a very bright one.'],
  ['Leonid', 235.27, '15+', 'after midnight'],
  ['Geminid', 262.2, '150', 'all night'],
  ['Ursid', 270.7, '10', 'after midnight'],
];
/** What the Moon can stand beside, apart from the planets: right ascension and declination of 2000. */
const BRIGHT = [
  ['the Pleiades', 56.75, 24.12],
  ['Aldebaran', 68.98, 16.51],
  ['Pollux', 116.33, 28.03],
  ['Regulus', 152.09, 11.97],
  ['Spica', 201.3, -11.16],
  ['Antares', 247.35, -26.43],
].map(([name, ra, dec]) => ({ name, v: toEcl(dir(ra, dec)) }));
const degrees = x => (x < 0.95 ? Math.max(0.1, x).toFixed(1) : x.toFixed(0)) + '°',
  /** A distance in AU as round kilometres: "356,700 km", "147.1 million km". */
  km = au => {
    const x = au * AU;
    return x > 1e7 ? `${(x / 1e6).toFixed(1)} million km` : `${(Math.round(x / 100) * 100).toLocaleString('en-US')} km`;
  };
const SOLAR = {
    total: 'Total eclipse of the Sun',
    annular: 'Ring-shaped eclipse of the Sun',
    mixed: 'Eclipse of the Sun, total in places and ring-shaped in others',
    central: 'Eclipse of the Sun near a pole',
    partial: 'Partial eclipse of the Sun',
  },
  LUNAR = { total: 'Total eclipse of the Moon', partial: 'Partial eclipse of the Moon', faint: 'Faint eclipse of the Moon' };
/** A planet on its way across the Sun near d, as seen from the middle of the Earth: { t, from, to } as d, or null. */
export function transit(id, d) {
  const apart = t => angle(fromEarth(id, t), fromEarth('sun', t)),
    t = lowest(apart, d - 1, d + 1),
    sun = (Math.asin(SUN / len(fromEarth('sun', t))) + Math.asin(byId(id).r / AU / len(fromEarth(id, t)))) / RAD,
    off = t => apart(t) - sun;
  if (off(t) > 0 || len(fromEarth(id, t)) > len(fromEarth('sun', t))) return null;
  return { t, from: zero(off, t - 0.5, t), to: zero(off, t, t + 0.5) };
}
/**
 * Everything between two moments (milliseconds): { t, title, id, kind, note, ecl, cross, minor }. kind: moon, beside, planets, eclipses, seasons,
 * meteors. cross: what transit() gives. pair: the two planets that meet. minor: so common that it is only listed when its kind is asked for. rough: only the day is sure.
 */
export function events(t0, t1) {
  // the kinds of event below look at the same planets on the same days, so each position is worked out once
  const kept = {},
    from = (id, d) => {
      const l = (kept[id] ||= new Map());
      return l.get(d) || l.set(d, fromEarth(id, d)).get(d);
    },
    lon = (id, d) => {
      const v = from(id, d);
      return Math.atan2(v[1], v[0]) / RAD;
    },
    out = [],
    d0 = days(t0),
    d1 = days(t1),
    put = (d, kind, title, id, more) => d >= d0 && d <= d1 && out.push({ t: time(d), kind, title, id, ...more });
  /** Every moment where f goes through 0 upwards. */
  const cross = (f, step, hit) => {
    let a = f(d0 - step);
    for (let d = d0; d < d1 + step; d += step) {
      const b = f(d);
      if (a <= 0 && b > 0 && b - a < 90) hit(zero(f, d - step, d));
      a = b;
    }
  };
  /** Every moment where f is smallest compared with the days around it. */
  const dips = (f, step, hit) => {
    let a = f(d0 - 2 * step),
      b = f(d0 - step);
    for (let d = d0; d < d1 + 2 * step; d += step) {
      const c = f(d);
      if (b < a && b <= c) hit(lowest(f, d - 2 * step, d));
      a = b;
      b = c;
    }
  };
  for (const [n, a] of [
    ['New Moon', 0],
    ['First quarter Moon', 90],
    ['Full Moon', 180],
    ['Last quarter Moon', 270],
  ])
    cross(
      d => wrap(lon('moon', d) - lon('sun', d) - a),
      2,
      d => {
        // the usual meaning of the word: a full Moon less than 360,000 km away. It is then up to 14% wider than at its furthest
        const far = a === 180 && len(moonVec(d)),
          close = far && far * AU < 360000;
        put(d, 'moon', close ? n + ', a supermoon' : n, 'moon', close && { note: `Large and bright: only ${km(far)} away` });
        const e = a === 0 ? solarEclipse(d) : a === 180 ? lunarEclipse(d) : null;
        if (e && a === 0) put(e.t, 'eclipses', SOLAR[e.type], 'sun', { ecl: e });
        else if (e) put(e.t, 'eclipses', LUNAR[e.type], 'moon', { ecl: e });
      },
    );
  for (const [n, a] of [
    ['March equinox', 0],
    ['June solstice', 90],
    ['September equinox', 180],
    ['December solstice', 270],
  ])
    cross(
      d => wrap(lonOfDate(from('sun', d), d) - a),
      5,
      d =>
        put(d, 'seasons', n, 'sun', { note: a % 180 ? 'The longest or shortest day' : 'Day and night are about equally long' }),
    );
  const sunFar = d => len(from('sun', d));
  for (const [n, way] of [
    ['closest to', 1],
    ['furthest from', -1],
  ])
    dips(
      d => way * sunFar(d),
      5,
      // the distance hardly changes for days, so the hour would be a guess
      d =>
        put(d, 'seasons', `The Earth is ${n} the Sun`, 'sun', {
          rough: true,
          note: `${km(sunFar(d))} away. The seasons do not come from this.`,
        }),
    );
  for (const p of ['mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'])
    cross(
      d => -wrap(lon(p, d) - lon('sun', d) - 180),
      5,
      d => put(d, 'planets', byId(p).n + ' at its best', p, { note: 'Opposite the Sun: up all night and at its brightest' }),
    );
  for (const p of ['mercury', 'venus']) {
    const f = d => -angle(from(p, d), from('sun', d));
    dips(f, 2, d => {
      const eve = wrap(lon(p, d) - lon('sun', d)) > 0;
      put(d, 'planets', `${byId(p).n} furthest from the Sun in the ${eve ? 'evening' : 'morning'} sky`, p, {
        note: `${(-f(d)).toFixed(0)}° from the Sun: look ${eve ? 'west after sunset' : 'east before sunrise'}`,
      });
    });
    dips(
      d => angle(from(p, d), from('sun', d)),
      2,
      d => {
        const c = transit(p, d);
        if (c) put(c.t, 'eclipses', `${byId(p).n} crosses the Sun`, p, { cross: c });
      },
    );
  }
  const seen = ['mercury', 'venus', 'mars', 'jupiter', 'saturn'];
  seen.forEach((a, i) =>
    seen.slice(i + 1).forEach(b => {
      const f = d => angle(from(a, d), from(b, d));
      dips(f, 2, d => {
        const near = f(d),
          sun = angle(from(a, d), from('sun', d));
        if (near > 2 || sun < 12) return; // too far apart to be striking, or lost in the glare
        put(d, 'planets', `${byId(a).n} and ${byId(b).n} close together`, b, {
          pair: [a, b],
          note: `${degrees(near)} apart, ${sun.toFixed(0)}° from the Sun`,
        });
      });
    }),
  );
  // the Moon passes each of them once a month, so this kind is long
  for (const { id, name, v } of [...seen.map(id => ({ id, name: byId(id).n })), ...BRIGHT]) {
    const f = d => angle(from('moon', d), v || from(id, d));
    dips(f, 2, d => {
      const near = f(d),
        sun = angle(from('moon', d), from('sun', d));
      if (near > 6 || sun < 15) return; // too far apart to be striking, or lost in the glare
      // the Moon stands up to a degree elsewhere for people at the edge of the Earth
      const covers = near < Math.asin((EARTH + MOON) / len(from('moon', d))) / RAD,
        them = name.startsWith('the ') ? 'some of them' : 'it';
      put(d, 'beside', `The Moon beside ${name}`, 'moon', {
        minor: true,
        note: `About ${degrees(near)} apart. ${covers ? `In some places on the Earth the Moon covers ${them}. ` : ''}${
          sun > 150
            ? 'Up nearly all night.'
            : wrap(lon('moon', d) - lon('sun', d)) > 0
              ? 'Best in the evening.'
              : 'Best before dawn.'
        }`,
      });
    });
  }
  for (const [n, l, rate, best, more] of SHOWERS)
    cross(
      d => wrap(lon('sun', d) - l),
      5,
      d => {
        const m = (1 - Math.cos(angle(from('sun', d), moonVec(d)) * RAD)) / 2;
        put(d, 'meteors', n + ' meteors at their peak', null, {
          note: [
            `${rate.endsWith('+') ? `${rate.slice(0, -1)} or more` : `Up to ${rate}`} an hour${best && ` under a dark sky, best ${best}`}.`,
            more,
            `The Moon is ${(m * 100).toFixed(0)}% lit.`,
          ]
            .filter(Boolean)
            .join(' '),
        });
      },
    );
  return out.sort((a, b) => a.t - b.t);
}
/**
 * Rocket launches between two moments, from the copy that scripts/jobs/space.mjs makes: rows of [name, time, how sure: minute, hour or day, place].
 */
export const launchEvents = (list, t0, t1) =>
  list
    .map(([name, at, sure, place]) => ({
      t: Date.parse(at),
      kind: 'launches',
      title: `Launch: ${name}`,
      id: null,
      // a launch of which only the day is known belongs to that day on every clock
      ...(sure === 'day' && { rough: true, date: at.slice(0, 10) }),
      note: `${place ? `From ${place}. ` : ''}${sure === 'hour' ? 'The minute is not fixed yet. ' : ''}Launches are often put off.`,
    }))
    .filter(e => e.t >= t0 && e.t <= t1);
