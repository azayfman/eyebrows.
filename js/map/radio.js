// Radio stations in the part of the map in view, from the list volunteers keep at the Radio Browser, and what is told of each.
import { get, snap } from '../core/net.js';
import { num, when, regionName } from '../core/dom.js';
import { km } from '../core/geo.js';
import { radioButton } from './radiobar.js';
import { LAYERS, box, live, points } from './layers.js';

const HOST = /^[\w-]+\.api\.radio-browser\.info$/,
  SRC = 'Radio Browser',
  MAX = 1500,
  tidy = t =>
    String(t || '')
      .replace(/\s+/g, ' ')
      .trim();

/* Several servers hold the same list. They ask to be used in a random order, and that the next one is tried when one is silent. */
let hosts;
const servers = () =>
  (hosts ||= get('https://all.api.radio-browser.info/json/servers', { src: SRC, timeout: 8000 })
    .then(l => l.map(x => x.name).filter(n => HOST.test(n)))
    .catch(() => [])
    .then(l => [...new Set([...l.sort(() => Math.random() - 0.5), 'de1.api.radio-browser.info', 'fi1.api.radio-browser.info'])]));
async function ask(path, opts = {}) {
  const l = await servers();
  let last;
  for (const host of [...l])
    try {
      return await get(`https://${host}/json/${path}`, { src: SRC, timeout: 15000, ...opts });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      last = e;
      l.push(l.splice(l.indexOf(host), 1)[0]); // the next question starts with another one
    }
  throw last;
}

/** The address of the sound. Only secure ones: a page may not play the others. */
export const sound = s => (/^https:\/\//.test(s.url_resolved || s.url || '') ? s.url_resolved || s.url : '');
const playable = s => sound(s) && !s.ssl_error && !/H\.26|FLV/i.test(s.codec || '') && s.geo_lat != null && s.geo_long != null;
const spot = s => `${Math.round(s.geo_lat * 1e3) / 1e3},${Math.round(s.geo_long * 1e3) / 1e3}`; // written as in data/radio.json
export const isList = s => !!s.hls || /\.m3u8(\?|$)/i.test(sound(s));

/** The stations around the middle of the view, those that are listened to most first. */
export async function stationsHere(b, z, { signal } = {}) {
  const c = b.getCenter().wrap(),
    view = box(b),
    wide = (b.getEast() - b.getWest()) * 0.65,
    far = Math.max(km(c.lat, 0, view[0], wide), km(c.lat, 0, view[2], wide)), // to the corners of the view, with some room
    q = new URLSearchParams({
      geo_lat: c.lat.toFixed(4),
      geo_long: c.lng.toFixed(4),
      geo_distance: Math.ceil(far * 1e3),
      has_geo_info: true,
      hidebroken: true,
      is_https: true,
      order: 'clickcount',
      reverse: true,
      limit: MAX + 1,
    }),
    [all, s] = await Promise.all([ask('stations/search?' + q, { signal, ttl: 6e5 }), snap('radio').catch(() => null)]),
    rough = new Set((s?.data.rough || []).map(r => r.slice(0, 2).join())),
    inside = s => s.geo_lat >= view[0] && s.geo_lat <= view[2] && Math.abs(((s.geo_long - c.lng + 540) % 360) - 180) <= wide, // they come in a circle
    rows = all.slice(0, MAX).filter(s => playable(s) && inside(s)),
    at = new Map(); // stations at one and the same point
  rows.forEach((x, i) => at.set(spot(x), [...(at.get(spot(x)) || []), i]));
  const loose = rows.filter(x => rough.has(spot(x))).length;
  return points(
    rows,
    x => x.geo_lat,
    x => x.geo_long,
    x => station(x, rough.has(spot(x))),
    {
      ...live(SRC, 'https://www.radio-browser.info/'),
      id: i => rows[i].stationuuid,
      same: i => at.get(spot(rows[i])),
      colors: rows.map(x => LAYERS.radio.key[rough.has(spot(x)) ? 1 : 0][0]),
      box: view,
      cut: all.length > MAX,
      note: !s
        ? 'It could not be checked which dots stand for a whole state or country'
        : loose
          ? `${num(loose)} of these stand in the middle of a state or country, because nobody wrote down more`
          : '',
    },
  );
}
/* "hls,news,m3u8" and "fra,french" in words: News, French. drop: what says nothing to a reader. */
const words = (t, drop) => {
  const l = [...new Set(tidy(t).split(',').map(tidy))]
    .filter(x => x && !drop.test(x))
    .slice(0, 8)
    .join(', ');
  return l && l[0].toUpperCase() + l.slice(1);
};
function station(s, rough) {
  const place = [tidy(s.state), regionName(s.countrycode) || tidy(s.country)].filter(Boolean).join(', '),
    tags = words(s.tags, /^(hls|m3u8?|mp3|aac\+?|ogg|opus|flac|\d+ ?kbps)$/i),
    language = words(s.language, /^.{1,3}$/),
    name = tidy(s.name) || 'Radio station';
  return {
    title: name,
    sub: place,
    kind: 'Radio station',
    brief: [tags, language].filter(Boolean).join('. ') || 'Radio station',
    own: () => radioButton(s, name, place),
    facts: [
      ['Where the dot is', rough ? 'In the middle of the state or country. Where the station is, nobody wrote down' : null],
      ['Kind', tags],
      ['Language', language],
      ['Sound', [s.codec !== 'UNKNOWN' && s.codec, s.bitrate > 0 && num(s.bitrate) + ' kbit/s'].filter(Boolean).join(', ')],
      ['Last answered', when(s.lastcheckoktime_iso8601)],
    ],
    ...(rough && { zoomTo: 0 }),
    links: [
      /^https?:\/\//.test(s.homepage || '') && ['The station’s own page', s.homepage],
      ['This entry at the Radio Browser', 'https://www.radio-browser.info/history/' + encodeURIComponent(s.stationuuid)],
    ].filter(Boolean),
  };
}

/** Tells the list that somebody listens: it counts how often each station is. */
export const counted = s => ask('url/' + encodeURIComponent(s.stationuuid)).catch(() => {});
