// Orbit work for the sats, craft and asteroids jobs in build-data.mjs. It shares its maths with the page (js/astro/ephem.js),
// so what is checked here against JPL is exactly what the page will draw.
import { PLANETS, GM, coast, follow, helio, orbitAt, moonVec } from '../js/astro/ephem.js';

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// How far a planet's own pull rules over the Sun's, in AU, in the order of PLANETS
const REACH = [0.0015, 0.0067, 0.01, 0.0066, 0.355, 0.436, 0.469, 0.776];

/**
 * Keeps as few points of a path as possible while follow() stays within "tol" AU of every point that was given,
 * and closer than that near a planet: within 3% of the distance to it, but not finer than 1,500 km.
 * rows: [d, x, y, z, vx, vy, vz] from the Sun, in order of time. Returns rows with the number of the ruling body at the end.
 * tol can be a function of the day, where a part has to be closer.
 */
export function thin(rows, tol) {
  const far = rows.map(q => PLANETS.slice(0, 8).map(p => len(q.slice(1), helio(p, q[0])))),
    limit = far.map((f, i) => Math.min(tol.call ? tol(rows[i][0]) : tol, Math.max(1e-5, 0.03 * Math.min(...f)))),
    // what rules at each point: 0 the Sun, 1 to 8 a planet
    rule = far.map(f => 1 + f.findIndex((x, i) => x < REACH[i]));
  const good = (i, j, c) => {
    const two = [
      [...rows[i], c],
      [...rows[j], 0],
    ];
    for (let k = i + 1; k < j; k++) if (!(len(follow(two, rows[k][0]), rows[k].slice(1)) <= limit[k])) return false;
    return true;
  };
  const out = [];
  let i = 0;
  while (i < rows.length - 1) {
    let best = [i + 1, rule[i] || rule[i + 1]];
    for (const c of new Set([0, rule[i], rule[i + 1]])) {
      let a = i + 1,
        step = 1;
      // longer and longer pieces until one fails, then the longest good one in between
      while (a + step < rows.length && good(i, a + step, c)) {
        a += step;
        step *= 2;
      }
      while (step >= 1) {
        if (a + step < rows.length && good(i, a + step, c)) a += step;
        step = Math.floor(step / 2);
      }
      if (a > best[0]) best = [a, c];
    }
    out.push([...rows[i], best[1]]);
    i = best[0];
  }
  out.push([...rows.at(-1), 0]);
  return out;
}
const round = (x, n) => +x.toFixed(n);
/** Points as they are written to the file: day, position ("digits" 7 is 15 km), speed to match, and the ruling body where it is not the Sun. */
export const pack = (p, digits = 7) =>
  p.map(q => [
    round(q[0], 5), // within a second: close to a planet things move many km in one
    ...q.slice(1, 4).map(x => round(x, digits)),
    ...q.slice(4, 7).map(x => round(x, digits + 2)),
    ...(q[7] ? [q[7]] : []),
  ]);

/**
 * Follows asteroids from their published orbit through the pull of the Sun, the planets and the Moon.
 * JPL gives an orbit for one day only; a year later the plain ellipse is already off, and after a close pass it is useless.
 * Returns a function that takes the day of the orbit and [x, y, z, vx, vy, vz] on that day, and gives rows between from and to,
 * "every" days apart and closer together near a planet. The places of the planets are worked out once and shared.
 */
export function carrier(from, to, every = 16) {
  const a = Math.floor(from),
    b = Math.ceil(to),
    N = PLANETS.slice(0, 8),
    pull = [...N.map(p => GM / p.part), GM / 332946.05 / 81.3006], // the Moon last
    spots = d => {
      const e = helio(N[2], d),
        m = moonVec(d);
      return [...N.map(p => helio(p, d)), e.map((x, i) => x + m[i])];
    },
    days = new Map(),
    at = d => {
      if (!Number.isInteger(d)) return spots(d);
      if (!days.has(d)) days.set(d, spots(d));
      return days.get(d);
    };
  /** What the planets do to the speed of s in "h" days. They pull at the Sun too, hence the second part. */
  const kick = (s, d, h) => {
    const P = at(d);
    for (let k = 0; k < P.length; k++) {
      const p = P[k],
        x = p[0] - s[0],
        y = p[1] - s[1],
        z = p[2] - s[2],
        u = (h * pull[k]) / (x * x + y * y + z * z) ** 1.5,
        w = (h * pull[k]) / (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) ** 1.5;
      s[3] += u * x - w * p[0];
      s[4] += u * y - w * p[1];
      s[5] += u * z - w * p[2];
    }
  };
  const nearest = (s, d) => Math.min(...at(d).map(p => len(p, s)));
  const run = (s, d, end, rows) => {
    const way = Math.sign(end - d);
    let next = way > 0 ? Math.floor(d / every) * every + every : Math.ceil(d / every) * every - every;
    while ((end - d) * way > 1e-9) {
      // whole days, and much smaller steps close to a planet
      const target = way > 0 ? Math.floor(d) + 1 : Math.ceil(d) - 1,
        n = Math.ceil(Math.abs(target - d) / Math.min(1, 4 * nearest(s, Math.round(d)))),
        h = (target - d) / n;
      for (let k = 0; k < n; k++) {
        const t = d + k * h;
        kick(s, t, h / 2);
        s = coast(s, h);
        kick(s, k === n - 1 ? target : t + h, h / 2);
      }
      d = target;
      if (d === next || n > 12) rows.push([d, ...s]);
      if (d === next) next += way * every;
    }
  };
  return (epoch, s) => {
    const back = [],
      on = [];
    run([...s], epoch, a, back);
    run([...s], epoch, b, on);
    return [...back.reverse(), ...(epoch > a && epoch < b ? [[epoch, ...s]] : []), ...on].filter(r => r[0] >= a && r[0] <= b);
  };
}
/** Position and speed from the six numbers of an orbit: e, a, i, node, perihelion, mean anomaly (degrees). */
export function state([e, a, i, om, w, ma]) {
  const n = (Math.sqrt(GM) * a ** -1.5 * 180) / Math.PI,
    h = 1e-3 * Math.min(1, a),
    [p, q] = [-h, h].map(t => orbitAt(a, e, i, om, w, ma + n * t));
  // the speed only needs to be right to a few parts in a billion
  return [...orbitAt(a, e, i, om, w, ma), ...p.map((x, k) => (q[k] - x) / (2 * h))];
}

/* ---- Horizons ---- */
const iso = t =>
  new Date(t)
    .toISOString()
    .slice(0, 16)
    .replace(/T00:00$/, '')
    .replace('T', ' ');
/**
 * Position and speed of something from JPL Horizons, from the Sun or from another centre, as rows for thin(). spans: [[from, to, step], ...], dates in milliseconds.
 * Horizons names the first and the last day it knows when asked for more; the request is then repeated within them.
 */
export async function horizons(get, id, spans, centre = 10) {
  const rows = [];
  for (let [from, to, step] of spans) {
    let stop = to,
      txt = '';
    for (let i = 0; i < 4 && stop > from; i++) {
      const j = await get(
        `https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND='${encodeURIComponent(id)}'&OBJ_DATA='NO'&MAKE_EPHEM='YES'&EPHEM_TYPE='VECTORS'&VEC_TABLE='2'&CSV_FORMAT='YES'&OUT_UNITS='AU-D'&CENTER='500@${centre}'&REF_PLANE='ECLIPTIC'&START_TIME='${iso(from)}'&STOP_TIME='${iso(stop)}'&STEP_SIZE='${step}'`,
        { timeout: 120e3 },
      );
      txt = j.result || j.error || '';
      if (txt.includes('$$SOE')) break;
      // the minute only counts where points stand closer together than a day
      const last = /^([1-9]|1\d|2[0-3])h$/.test(step) ? lastDay(txt) : Math.floor(lastDay(txt) / 864e5) * 864e5,
        first = txt.match(/prior to A\.D\. (\d{4})-(\w{3})-(\d\d)/);
      if (first) {
        from = Date.parse(`${first[3]} ${first[2]} ${first[1]} UTC`) + 864e5;
        continue;
      }
      if (!last) break;
      stop = last < stop ? last : stop - 864e5;
    }
    const body = txt.split('$$SOE')[1]?.split('$$EOE')[0];
    if (!body) throw new Error('Horizons: ' + txt.trim().slice(-160).replace(/\s+/g, ' '));
    for (const l of body.trim().split('\n')) {
      const c = l.split(','),
        d = +c[0] - 2451545;
      if (rows.length && d <= rows.at(-1)[0]) continue;
      rows.push([d, ...c.slice(2, 8).map(Number)]);
    }
  }
  if (rows.length < 2 || rows.some(r => r.some(x => !Number.isFinite(x)))) throw new Error('Horizons sent an incomplete table');
  return rows;
}
/** The last moment that Horizons knows, from its answer to a question that went beyond it. */
const lastDay = txt => {
  const m = txt.match(/after A\.D\. (\d{4})-(\w{3})-(\d\d)(?: (\d\d):(\d\d))?/);
  return m ? Date.parse(`${m[3]} ${m[2]} ${m[1]} ${m[4] || '00'}:${m[5] || '00'} UTC`) : 0;
};
const CENTRE = { mercury: 199, venus: 299, earth: 399, moon: 301, mars: 499 };
/**
 * The orbit of a craft around a planet or the Moon about the time t: [a (km), e, tilt, node, closest point (degrees), day of the
 * closest approach, days for a lap, degrees a day that the closest point and the node turn, day of these numbers].
 * Two looks six days apart give the time of a lap far better than one: the laps in between are counted.
 */
export async function around(get, id, of, t) {
  for (let i = 0; i < 16; i++) {
    const days = [t - 6 * 864e5, t].map(x => +(x / 864e5 - 10957.5).toFixed(4)),
      j = await get(
        `https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND='${encodeURIComponent(id)}'&OBJ_DATA='NO'&MAKE_EPHEM='YES'&EPHEM_TYPE='ELEMENTS'&CSV_FORMAT='YES'&OUT_UNITS='KM-D'&CENTER='500@${CENTRE[of]}'&REF_PLANE='ECLIPTIC'&TIME_TYPE='TDB'&TLIST_TYPE='JD'&TLIST='${days.map(d => d + 2451545).join('%20')}'`,
        { timeout: 120e3 },
      ),
      txt = j.result || j.error || '',
      two = (txt.split('$$SOE')[1]?.split('$$EOE')[0] || '')
        .trim()
        .split('\n')
        .map(l => l.split(',').map(Number));
    if (two.length === 2 && two[1][11] > 0) {
      // JD, date, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR
      const [p, q] = two,
        turn = (a, b) => ((((b - a) % 360) + 540) % 360) - 180,
        gap = days[1] - days[0],
        laps = Math.round((q[7] - p[7]) / q[13]),
        lap = laps > 0 ? (q[7] - p[7]) / laps : q[13];
      return [
        round(q[11], 1),
        round(q[2], 5),
        round(q[4], 3),
        round(q[5], 3),
        round(q[6], 3),
        round(q[7] - 2451545, 5),
        round(lap, 7),
        round(turn(p[6], q[6]) / gap, 4),
        round(turn(p[5], q[5]) / gap, 4),
        days[1],
      ];
    }
    const last = lastDay(txt);
    if (last && last < t) t = last - 864e5;
    // for the last months of a lost craft there are only empty rows
    else if (two.length === 2) t -= 45 * 864e5;
    else break;
  }
  throw new Error('Horizons has no orbit of ' + id);
}
/** A craft that circles a planet closely goes round many times a day. From the day it stays that near, only the planet is kept. */
export function settle(rows, near = 0.0007) {
  const p = PLANETS.slice(0, 8).find(p => len(rows.at(-1).slice(1), helio(p, rows.at(-1)[0])) < near);
  if (!p) return { rows };
  let k = rows.length;
  while (k > 2 && len(rows[k - 1].slice(1), helio(p, rows[k - 1][0])) < near) k--;
  return { rows: rows.slice(0, k + 1), then: p.id };
}
/** The planet that rules the space around the last point, if any. */
export const host = ([d, ...x]) => PLANETS.slice(0, 8).find((p, i) => len(x, helio(p, d)) < REACH[i])?.id;

/* ---- satellites of the Earth ---- */
/** A two-line orbit as the same fields that CelesTrak's JSON has. */
export function fromTle(name, a, b) {
  const tiny = s => +`${s[0] === '-' ? '-' : ''}0.${s.slice(1, 6).trim() || 0}e${s.slice(6).trim() || 0}`, // " 12345-3" is 0.12345e-3
    y = +a.slice(18, 20),
    t = Date.UTC(y < 57 ? 2000 + y : 1900 + y, 0, 1) + (+a.slice(20, 32) - 1) * 864e5;
  return {
    OBJECT_NAME: name.replace(/^0 /, '').trim(),
    OBJECT_ID: a
      .slice(9, 17)
      .trim()
      .replace(/^(\d\d)(\d{3})/, (_, c, n) => `${+c < 57 ? 20 : 19}${c}-${n}`),
    EPOCH: new Date(t).toISOString().slice(0, 23),
    MEAN_MOTION: +b.slice(52, 63),
    ECCENTRICITY: +('0.' + b.slice(26, 33)),
    INCLINATION: +b.slice(8, 16),
    RA_OF_ASC_NODE: +b.slice(17, 25),
    ARG_OF_PERICENTER: +b.slice(34, 42),
    MEAN_ANOMALY: +b.slice(43, 51),
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: +a.slice(2, 7),
    ELEMENT_SET_NO: +a.slice(64, 68),
    REV_AT_EPOCH: +b.slice(63, 68),
    BSTAR: tiny(a.slice(53, 61)),
    MEAN_MOTION_DOT: +a.slice(33, 43),
    MEAN_MOTION_DDOT: 0,
  };
}
