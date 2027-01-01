// Spacecraft: where one is on a day, and what the page says about it. data/craft.json is made by the job "craft" from scripts/missions.mjs.
import { day, toDate } from '../core/dom.js';
import * as E from './ephem.js';

export const firstDay = c => E.days(toDate(c.launch).getTime());
const lastPoint = c => c.p.at(-1)[0],
  // JPL's path begins some hours or days after the start. Until then a craft stands at the Earth, unless years are missing
  nearStart = (c, d) => d >= firstDay(c) && c.p[0][0] - firstDay(c) < 10;
/** The Moon, or a planet, in AU from the Sun; null for anything else. */
const big = (id, d) =>
  id === 'moon' ? E.earthAt(d).map((v, i) => v + E.moonVec(d)[i]) : E.byId(id) && id !== 'sun' ? E.helio(E.byId(id), d) : null;
/** The asteroid beside which it spends a time on its way, on this day. Its measured path is too rough to show it beside something so small. */
const stay = (c, d) => c.stays?.find(([, from, to]) => d >= from && d < to)?.[0];
/** The body at which it is on this day, or else the one at which its path ends. */
export const hostOn = (c, d) => stay(c, d) || c.then;
/** km from the body that a craft circles. */
export function lap([a, e, inc, node, peri, near, days, dPeri, dNode, epoch], d) {
  const t = d - epoch;
  return E.orbitAt(a, e, inc, node + dNode * t, peri + dPeri * t, ((d - near) / days) * 360);
}
/** Whether the place on the orbit is worth anything: far from the day it was measured, only the size and the tilt of the orbit are right. */
export const known = (c, d) => Math.abs(d - c.orbit[9]) < 20;
/** Where a craft that stays beside the Earth is: as far ahead of it, beside it and above it as on the last day that is known. */
function beside(p, d) {
  const at = q => {
      const e = E.earthAt(q),
        n = Math.hypot(e[0], e[1]);
      return [e, e[0] / n, e[1] / n];
    },
    q = p.at(-1),
    [e, x, y] = at(q[0]),
    o = [q[1] - e[0], q[2] - e[1], q[3] - e[2]],
    out = o[0] * x + o[1] * y,
    side = o[1] * x - o[0] * y,
    [f, u, w] = at(d);
  return [f[0] + out * u - side * w, f[1] + out * w + side * u, f[2] + o[2]];
}
/** AU from the Earth: a smooth curve through the points of a flight that stays near it. */
function near(p, d) {
  let a = 0,
    b = p.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    p[m][0] <= d ? (a = m) : (b = m);
  }
  const h = p[b][0] - p[a][0],
    s = (d - p[a][0]) / h,
    u = 1 - s;
  return [0, 1, 2].map(
    i => u * u * (1 + 2 * s) * p[a][i + 1] + s * s * (3 - 2 * s) * p[b][i + 1] + s * u * h * (u * p[a][i + 4] - s * p[b][i + 4]),
  );
}
/**
 * AU from the Sun, or null: not launched yet, or it is over.
 * other(id, d): the place of an asteroid ("16") or a comet ("67P") that a craft has reached, or null.
 */
export function craftAt(c, d, other = () => null) {
  if (d < c.p[0][0]) return nearStart(c, d) ? E.earthAt(d) : null;
  if (c.end && d > c.end) return null;
  const visit = stay(c, d) && other(stay(c, d), d);
  if (visit) return visit;
  if (c.since && d >= c.since) {
    const v = big(c.then, d) || other(c.then, d);
    return v && c.orbit ? lap(c.orbit, d).map((x, i) => v[i] + x / E.AU) : v;
  }
  if (d <= lastPoint(c)) {
    if (!c.by) return E.follow(c.p, d);
    const v = near(c.p, d);
    return E.earthAt(d).map((e, i) => e + v[i]);
  }
  if (c.gone) return null;
  if (c.with) return beside(c.p, d);
  if (c.then) return big(c.then, d) || other(c.then, d);
  return E.follow(c.p, d);
}
/** The body around which a craft moves on this day, and how far it is from it then, in AU: { id, at(d) }, or null. */
export function round(c, d) {
  const w = how(c, d);
  if (w === 'orbit') return { id: c.then, at: t => lap(c.orbit, t).map(x => x / E.AU), days: c.orbit[6] };
  return c.by && w === 'path' && d >= c.p[0][0] ? { id: 'earth', at: t => near(c.p, t) } : null;
}
/**
 * How the place on this day is known: 'soon' (not launched), 'start' (launched, but JPL's path begins later), 'over', 'path' (JPL's
 * path), 'orbit' (circles a body whose orbit is known), 'there' (at a body, nobody says where), 'beside' (goes on beside the
 * Earth) or 'drift' (carried on by the Sun alone).
 */
export function how(c, d) {
  if (d < firstDay(c)) return 'soon';
  if (d < c.p[0][0]) return 'start';
  if ((c.end && d > c.end) || (c.gone && d > lastPoint(c))) return 'over';
  if (stay(c, d)) return 'there';
  if (c.since && d >= c.since) return c.orbit ? 'orbit' : 'there';
  if (d <= lastPoint(c)) return 'path';
  return c.with ? 'beside' : c.then ? 'there' : 'drift';
}
/**
 * Days between the end of the known path and the day d on which the craft is shown, for its line in the picture. Near the Sun
 * only the last two years, or there would be a hundred laps: then the line has a gap.
 */
export function after(c, d) {
  if (!['beside', 'drift'].includes(how(c, d))) return [];
  const q = c.p.at(-1),
    from = Math.hypot(q[1], q[2], q[3]) > 30 ? q[0] : Math.max(q[0], d - 700);
  return Array.from({ length: 140 }, (_, i) => from + ((d - from) * i) / 140);
}

const LONG = {
    day: { day: 'numeric', month: 'long', year: 'numeric' },
    month: { month: 'long', year: 'numeric' },
    year: { year: 'numeric' },
  },
  date = (t, size) =>
    (size === 'day' ? 'on ' : 'in ') + new Intl.DateTimeFormat('en-GB', { ...LONG[size], timeZone: 'UTC' }).format(t);
/** What is known about a mission, with what is still to come told as such until its day. now: today, in milliseconds. */
export function story(c, now = Date.now()) {
  return [
    c.note,
    ...(c.steps || []).map(([on, size, to, did, sure]) => {
      const t = Date.parse(on),
        // the plan names only a month or a year: it is over when that is over
        end =
          size === 'day'
            ? t + 864e5
            : size === 'month'
              ? Date.UTC(+on.slice(0, 4), +on.slice(5, 7), 1)
              : Date.UTC(+on.slice(0, 4) + 1, 0, 1);
      if (now < (sure ? t : end)) return `Due to ${to} ${date(t, size)}.`;
      return `${did} ${date(t, size)}${sure ? '' : ', if all went to plan'}.`;
    }),
    c.over && `${c.over}.`,
  ]
    .filter(Boolean)
    .join(' ');
}
/** The orbit of a craft in words: how high above the ground, and how long a lap takes. */
export function lapText(c) {
  if (!c.orbit) return '';
  const [a, e, , , , , days] = c.orbit,
    r = c.then === 'moon' ? E.LUNA.r : E.byId(c.then).r,
    high = x => Number((x - r).toPrecision(x - r < 1000 ? 2 : 3)).toLocaleString('en-US'),
    [low, top] = [high(a * (1 - e)), high(a * (1 + e))],
    h = days * 24;
  return `${low === top ? low : `${low} to ${top}`} km above the ground, once around in ${
    h < 48
      ? h >= 10
        ? `${Math.round(h)} hours`
        : `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min`
      : `${+days.toFixed(1)} days`
  }`;
}
/** Why there is no place on this day, or how a place outside the known path was made. '' when all is normal. where: the name of the body it is at. */
export function outside(c, d, where) {
  const w = how(c, d),
    to = `JPL's path for ${c.n} ends on ${day(E.time(lastPoint(c)))}`;
  return w === 'soon'
    ? `${c.n} was launched on ${day(c.launch)}`
    : w === 'start'
      ? `JPL's path for ${c.n} begins on ${day(E.time(c.p[0][0] + 0.01))}.${nearStart(c, d) ? ' Until then it is shown at the Earth' : ' Where it was before is not known here'}`
      : w === 'over'
        ? c.over || to
        : w === 'orbit'
          ? `In orbit around ${where}, ${lapText(c)}. ${
              known(c, d)
                ? 'Where it is on its orbit this minute is an estimate'
                : 'Where on its orbit it is on this day is not known here'
            }`
          : w === 'there' && where
            ? `It is at ${where} on this day. Where exactly is not known here`
            : w === 'beside'
              ? `${to}. It stays near the Earth, so its place after that is an estimate`
              : w === 'there'
                ? to
                : w === 'drift'
                  ? `${to}. After that it is shown drifting on, which is an estimate${c.free ? '' : ': later changes of course are not in it'}`
                  : '';
}
