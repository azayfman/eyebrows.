// Radio stations in the part of the map in view, from the list volunteers keep at the Radio Browser, and the player in the panel.
import { get, snap } from '../core/net.js';
import { h, set, btn, num, when, regionName } from '../core/dom.js';
import { km } from '../core/geo.js';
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
const sound = s => (/^https:\/\//.test(s.url_resolved || s.url || '') ? s.url_resolved || s.url : '');
const playable = s => sound(s) && !s.ssl_error && !/H\.26|FLV/i.test(s.codec || '') && s.geo_lat != null && s.geo_long != null;
const spot = s => `${Math.round(s.geo_lat * 1e3) / 1e3},${Math.round(s.geo_long * 1e3) / 1e3}`; // written as in data/radio.json
const isList = s => !!s.hls || /\.m3u8(\?|$)/i.test(sound(s));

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
    own: () => player(s, name),
    facts: [
      ['Where the dot is', rough ? 'In the middle of the state or country. Where the station is, nobody wrote down' : null],
      ['Kind', tags],
      ['Language', language],
      ['Sound', [s.codec !== 'UNKNOWN' && s.codec, s.bitrate > 0 && num(s.bitrate) + ' kbit/s'].filter(Boolean).join(', ')],
      ['Last answered', when(s.lastcheckoktime_iso8601)],
    ],
    links: [
      /^https?:\/\//.test(s.homepage || '') && ['The station’s own page', s.homepage],
      ['This entry at the Radio Browser', 'https://www.radio-browser.info/history/' + encodeURIComponent(s.stationuuid)],
    ].filter(Boolean),
  };
}

/* ---- the player ---- */
let hush = null; // ends the station that is playing: there is never more than one
/** A button that starts the station. Nothing is asked from it before. el.stop() ends the sound; that also happens when the element leaves the page. */
export function player(s, name = tidy(s.name)) {
  const stage = h('div'),
    said = h('p', { class: 'fine', role: 'status' }),
    el = h('div', { class: 'cam radio' }, stage, said);
  let end = null; // ends what runs now
  const idle = t => {
    end?.();
    set(stage, btn('▶ Listen', play, 'sm hot', { 'aria-label': 'Listen: ' + name }));
    said.textContent = t || '';
  };
  function play() {
    hush?.();
    const a = h('audio', { controls: true, 'aria-label': 'Sound of ' + name });
    let lib,
      heard = false,
      over = false;
    const give = e =>
        over ||
        idle(
          heard
            ? e?.type === 'ended'
              ? 'The station has stopped sending. Try again in a moment.'
              : 'The sound broke off. Try again, and check that this device can play sound.'
            : 'This station is not answering. It may be off the air, or its owner does not let other sites play it.',
        ),
      late = setTimeout(give, 20e3),
      gone = setInterval(() => el.isConnected || idle(), 2000),
      stop = () => {
        over = true;
        clearTimeout(late);
        clearInterval(gone);
        lib?.destroy();
        a.pause();
        a.removeAttribute('src');
        a.load(); // ends the connection too
        end = null;
        if (hush === silence) hush = null;
      },
      silence = () => idle();
    end = stop;
    hush = silence;
    const start = () =>
      a.play()?.catch(e => {
        if (over || e.name !== 'NotAllowedError') return; // other faults come as an "error" of the element
        clearTimeout(late);
        said.textContent = 'Your browser waits for you: press play.';
      });
    /* Safari and new versions of Chrome play lists of short pieces themselves. The library is only fetched where that does not work. */
    const library = async () => {
      try {
        const { default: Hls } = await import('../../vendor/hls.mjs');
        if (over) return;
        if (!Hls.isSupported()) return give();
        a.removeAttribute('src');
        lib = new Hls({ enableWorker: false, maxBufferLength: 20, enableID3MetadataCues: false, enableEmsgMetadataCues: false });
        lib.on(Hls.Events.ERROR, (_, x) => x.fatal && give());
        lib.loadSource(sound(s));
        lib.attachMedia(a);
        start();
      } catch {
        give();
      }
    };
    a.addEventListener('playing', () => {
      clearTimeout(late);
      if (!heard) ask('url/' + encodeURIComponent(s.stationuuid)).catch(() => {}); // the list counts how often each one is listened to
      heard = true;
      said.textContent = 'Playing now.';
    });
    a.addEventListener('ended', give);
    a.addEventListener('error', () => {
      if (over || lib || !a.getAttribute('src')) return;
      if (isList(s) && !heard) library();
      else give();
    });
    set(
      stage,
      a,
      btn('Stop', () => idle(), 'sm', { 'aria-label': 'Stop: ' + name }),
    );
    said.textContent = 'Waiting for the station…';
    if (isList(s) && !a.canPlayType('application/vnd.apple.mpegurl')) library();
    else {
      a.src = sound(s);
      start();
    }
  }
  idle();
  el.stop = () => end && idle();
  return el;
}
