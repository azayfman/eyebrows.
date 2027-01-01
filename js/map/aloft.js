// Live aircraft, by way of the reader's own relay: from adsb.lol, which answers 500 questions a day, and from adsb.fi while that one
// does not. Between two answers each aircraft is moved on by its speed and heading, so that few questions are enough.
import { get } from '../core/net.js';
import { when } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';

export const REACH = 250; // nautical miles around a point, more is not given
const LOL = { name: 'adsb.lol', url: 'https://adsb.lol/' },
  FI = { name: 'adsb.fi', url: 'https://adsb.fi/' },
  BREAK = 6e5; // after a refusal without a word about how long
let shut = 0; // until when the first one is left alone

/* What the first feed said about its allowance with its last answer: { left, of, at, until }. Kept, because a new page would not know it. */
function count(h) {
  const [left, of, wait] = ['remaining', 'limit', 'reset'].map(k => parseInt(h.get('x-ratelimit-' + k), 10));
  if (left >= 0 && of > 0)
    put('aircraft.left', { left, of, at: Date.now(), until: Date.now() + (wait > 0 ? wait : 86400) * 1000 });
}
/** How many questions the first feed still answers today: { left, of, at, until }, or nothing when that is not known. */
export function allowance() {
  const a = pref('aircraft.left', null);
  return a?.of > 0 && a.until > Date.now() ? a : null;
}
/** The time between two questions: longer when little is left of the day's allowance. */
export const pace = ms => {
  const a = allowance();
  return a && Date.now() > shut && a.left < a.of / 4 ? ms * 2 : ms;
};
/** What a layer says about it. */
const words = feed => {
  const a = allowance();
  return feed === FI
    ? `From adsb.fi, because adsb.lol gives no answer until ${when(shut)}`
    : a && `${a.left} of ${a.of} free questions to adsb.lol are left today`;
};

const lol = (at, opts) =>
    at
      ? get(`https://api.adsb.lol/v2/point/${at.lat}/${at.lon}/${at.far}`, { ...opts, src: LOL.name, heads: count })
      : get('https://api.adsb.lol/v2/mil', { ...opts, src: LOL.name, heads: count }),
  fi = (at, opts) =>
    at
      ? get(`https://opendata.adsb.fi/api/v3/lat/${at.lat}/lon/${at.lon}/dist/${at.far}`, { ...opts, src: FI.name })
      : get('https://opendata.adsb.fi/api/v2/mil', { ...opts, src: FI.name }),
  // the relay itself says no, to this page or to this source: then there is nothing wrong with the feed
  byRelay = e => /^Relay: /.test(e.message) && e.status < 500;
/**
 * The aircraft around a point { lat, lon, far }, or the military ones of the whole world without one.
 * Gives { list, name, url, note }: whose answer it is, and what there is to say about it.
 */
export async function aloft(at, signal) {
  const opts = { via: 'relay', ttl: 2e4, signal };
  let why;
  if (Date.now() >= shut) {
    try {
      const j = await lol(at, opts);
      return { list: j.ac || [], ...LOL, note: words(LOL) };
    } catch (e) {
      if (e.name === 'AbortError' || byRelay(e)) throw e;
      why = e;
      const a = allowance();
      shut = e.status === 429 && a?.left === 0 ? a.until : Date.now() + BREAK;
    }
  }
  try {
    const j = await fi(at, opts);
    return { list: j.ac || [], ...FI, note: words(FI) };
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    if (!byRelay(e) || e.status !== 403) throw e;
    throw new Error(
      `adsb.lol gives no answer${why ? ` (${why.message})` : ''}, and your relay is too old to ask adsb.fi instead. Put the newest relay/worker.js into it`,
      { cause: e },
    );
  }
}

const LONG = 3 * 6e4; // nobody flies straight on for ever: after this it stays where it is
/** What flownOn() needs of an aircraft: where it was heard, how fast and which way it flew, and when that was. Nothing when it stands. */
export const course = (lat, lon, knots, heading, at) => (knots > 30 && heading != null ? [lat, lon, knots, heading, at] : null);
/** Where it is by now, as [lat, lon], if it has flown straight on. */
export function flownOn([lat, lon, knots, heading, at], now = Date.now()) {
  const far = (knots / 60) * (Math.min(LONG, Math.max(0, now - at)) / 36e5), // in degrees: a nautical mile is a minute of arc
    a = (heading * Math.PI) / 180,
    to = lat + far * Math.cos(a);
  if (Math.abs(to) > 89) return [lat, lon];
  const east = lon + (far * Math.sin(a)) / Math.cos(((lat + to) / 2) * (Math.PI / 180));
  return [to, ((((east + 180) % 360) + 360) % 360) - 180];
}
