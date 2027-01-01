// "Watch in the Universe": takes one to an event of the calendar (an eclipse, a close pass, planets close together, a comet at its best),
// a little before it happens and to where it is seen best, and lets time run until it is over.
import * as E from '../astro/ephem.js';
import { local } from '../astro/lengths.js';
import { SOL, between, length, place } from './space.js';
import { cross, dot, plus, unit } from './route.js';
import { num } from '../core/dom.js';

const HOUR = 1 / 24,
  RATES = [60, 600, 3600, 86400, 604800], // those that the clock of Astro offers
  PACE = {
    60: 'A minute passes',
    600: 'Ten minutes pass',
    3600: 'An hour passes',
    86400: 'A day passes',
    604800: 'A week passes',
  },
  NORTH = [0, 0, 1],
  /** The rate at which so many days take about half a minute. */
  rateFor = d => RATES.reduce((a, b) => (Math.abs(Math.log((d * 2880) / b)) < Math.abs(Math.log((d * 2880) / a)) ? b : a)),
  lean = (v, n, deg) =>
    unit(
      plus(
        v.map(x => x * Math.cos(deg * E.RAD)),
        n,
        Math.sin(deg * E.RAD),
      ),
    );

/** Whether there is something to watch: e is an event of events.js or comets.js, or { pass: id of an asteroid, km: how close as JPL says }. */
export const worth = e => !!(e.ecl || e.pair || e.pass || e.kind === 'comets');
/** What an item has to be there for. */
export const needs = e => (e.pass ? [e.pass, 'earth'] : e.pair ? ['earth', ...e.pair] : e.ecl ? ['earth', 'moon'] : [e.id]);
/**
 * Where to stand and how time runs: { id, from, up, far (km from its middle), d0, d1 (days), rate, text }.
 * at(id, d): the place of a thing (see space.js). d: the day of the event, as in ephem.js.
 */
export function plan(e, d, at, name = e.pass || e.id) {
  const way = (a, b, t = d) => between(at(a, t), at(b, t)),
    tell = (text, rate) => `${text} ${PACE[rate]} every second.`;
  if (e.ecl && e.id === 'sun') {
    // straight above the middle of the shadow, or above the edge of the Earth that is closest to it
    const moon = way('earth', 'moon'),
      u = unit(way('sun', 'moon')),
      foot = plus(moon, u, -dot(moon, u)),
      off = length(foot),
      p = off < 6371 ? plus(foot, u, -Math.sqrt(6371 ** 2 - off ** 2)) : foot;
    return {
      id: 'earth',
      from: unit(plus(unit(p), u, -0.3)),
      up: NORTH,
      far: 21000,
      d0: d - 2.2 * HOUR,
      d1: d + 2.2 * HOUR,
      rate: 600,
      text: tell('The shadow of the Moon crosses the Earth.', 600),
    };
  }
  if (e.ecl)
    return {
      id: 'moon',
      from: lean(unit(way('moon', 'earth')), NORTH, 8),
      up: NORTH,
      far: 7400,
      d0: d - 2 * HOUR,
      d1: d + 2 * HOUR,
      rate: 600,
      text: tell('The Moon goes through the shadow of the Earth.', 600),
    };
  if (e.pair) {
    // from behind the Earth, so that the two stand above it
    const u = unit(plus(unit(way('earth', e.pair[0])), unit(way('earth', e.pair[1]))));
    return {
      id: 'earth',
      from: lean(
        u.map(x => -x),
        NORTH,
        13,
      ),
      up: NORTH,
      far: 190000,
      d0: d - 6,
      d1: d + 6,
      rate: 86400,
      text: tell(`${e.title}, above the Earth.`, 86400),
    };
  }
  if (e.pass) {
    // from beyond the asteroid: the Earth comes along behind it
    const step = HOUR / 6,
      out = way('earth', e.pass),
      move = plus(way('earth', e.pass, d + step), way('earth', e.pass, d - step), -1).map(x => x / (2 * step)),
      far = length(out),
      side = cross(unit(out), unit(move)),
      n = unit(side.map(x => x * (side[2] < 0 ? -1 : 1))),
      span = Math.min(40, (1.2 * far) / length(move)),
      rate = rateFor(2 * span);
    return {
      id: e.pass,
      from: lean(unit(out), n, 20),
      up: n,
      zoom: 5, // times its own size
      d0: d - span,
      d1: d + span,
      rate,
      text: tell(`${name} passes the Earth, ${num(Math.round((e.km || far) / 1000))},000 km away at its closest.`, rate),
    };
  }
  return { id: e.id, d0: d - 12, d1: d + 12, rate: 86400, text: tell(`${e.title}.`, 86400) };
}

let now = null; // what is being watched
/** u: what universe() gave. e, d: as above. sync: tells Astro's own controls of the clock. Gives false when it could not be shown. */
export async function watch(u, e, d, sync = () => {}) {
  const U = u.U,
    { S } = U,
    me = (now = {}),
    gone = () => now !== me || U.life.signal.aborted;
  Object.assign(S, { t: E.time(d), live: false, play: false });
  sync();
  await U.ready;
  const things = await all(U, needs(e), gone);
  if (gone()) return false;
  if (!things) return (U.say('This one is not in the universe here.'), false);
  const p = plan(e, d, (id, t) => (id === 'sun' ? place(SOL) : things.get(id).at(t)), things.get(e.pass || e.id)?.name),
    item = things.get(p.id) || things.get(e.pass || e.id),
    // a narrow screen shows less to the left and to the right
    wide = Math.max(1, Math.min(1.8, (0.8 * U.h) / U.w || 1));
  Object.assign(S, { t: E.time(p.d0), rate: p.rate });
  sync();
  const go = U.fly.to(item, { from: p.from, up: p.up, far: (p.far || (p.zoom && p.zoom * item.r)) * wide || undefined });
  U.say(local(p.text));
  await go;
  if (gone() || S.live || S.play || Math.abs(S.t - E.time(p.d0)) > 1000) return false; // the person has set another time meanwhile
  S.play = true;
  sync();
  U.wake();
  const end = E.time(p.d1),
    off = U.on('draw', () => {
      if (now === me && S.play && S.rate === p.rate && S.t < end) return;
      off();
      // not when somebody has changed the clock
      if (now !== me || !S.play || S.rate !== p.rate || S.t > end + p.rate * 3000) return;
      S.rate = 1;
      sync();
      U.say('That was it. Time runs at its usual speed again.');
    });
  return true;
}
/** The items with these ids or names, as soon as they have all come: Map, or null when one is not there at all. */
async function all(U, ids, gone) {
  for (;;) {
    // a list, because iPhones before iOS 18.4 cannot search what all() gives
    const got = new Map(
      ids.map(id => [id, U.items.find(id) || [...U.items.all()].find(x => x.name === id || x.also?.includes(id))]),
    );
    if ([...got.values()].every(Boolean)) return got;
    if (gone() || (U.whole && U.files.due === U.files.done)) return null;
    await new Promise(r => {
      const off = ['layer', 'more', 'load', 'complete'].map(x => U.on(x, () => (off.forEach(f => f()), r())));
    });
  }
}
