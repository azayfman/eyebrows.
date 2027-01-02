// A camera's newest picture and its live video. Only cameras that their owners publish for everyone are shown on this site.
import { h, set, btn, day, link, regionName, whileShown } from '../core/dom.js';
import { STATES, nearestCity } from '../core/geo.js';
import { dist } from '../core/units.js';

/** After how many seconds it is worth asking for the next picture. Each owner has a pace of its own, and large pictures are heavy. */
export const pace = d => Math.max(d.pace || 60, d.heavy ? 120 : 0);
/** The address of the picture as it is now, not as the browser remembers it. It stays the same until there can be a new one. */
export const fresh = d =>
  d.liveImg ? d.img + (d.img.includes('?') ? '&' : '?') + 't=' + Math.floor(Date.now() / 1000 / pace(d)) : d.img;
const HEAVY = 1.5e6; // dots
/* On screen right now: pictures further down the page need not be fetched again and again. */
const seen = el => {
  const r = el.getBoundingClientRect();
  return (el.checkVisibility?.() ?? true) && r.bottom > 0 && r.top < innerHeight;
};
/** Whether an address is a live stream, and not a short recorded clip. */
export const isLive = u => !/\.mp4(\?|$)/.test(u || '') && /^https:/.test(u || '');
const clip = d => /\.mp4(\?|$)/.test(d.video || '');
/* One endless picture: an old kind of stream that is shown like any image. */
const moving = d => !!d.video && !/\.(mp4|m3u8)(\?|$)/.test(d.video);
/** Whether a camera on YouTube is a channel, which always shows what is live there, and not one video. */
export const isChannel = yt => /^UC[\w-]{22}$/.test(yt || '');
/** What pressing the button brings, in the reader's words. Empty for a camera that only sends pictures. */
export const watchWord = d =>
  d.yt ? 'Watch the video' : !d.video ? '' : clip(d) ? 'Play the newest clip' : d.dark ? 'Try the live video' : 'Watch live';

/** Shows an endless picture. Gives { el, stop } like player(). */
function reel(d, fail) {
  const img = h('img', { class: 'camimg', src: d.video, alt: 'Live video from ' + d.title, referrerpolicy: 'no-referrer' }),
    // it never ends loading, so what counts is whether the first picture has arrived
    late = setTimeout(() => img.naturalWidth || give(), 25e3),
    stop = () => {
      clearTimeout(late);
      img.onerror = null;
      img.src = 'data:,'; // the only way to end the connection
    },
    give = () => {
      stop();
      fail();
    };
  img.onerror = give;
  return { el: img, stop };
}

/**
 * "near Saraburi, Thailand": the closest town, for cameras whose name says little about where they are. Empty when all are far.
 * rough: what is said instead where the exact place is not known.
 */
export async function near({ la, lo, rough }) {
  if (rough != null) return rough;
  const t = await nearestCity(la, lo, 100).catch(() => null);
  if (!t || t.d > 100) return '';
  const land = t.cc === 'US' ? STATES[t.st] : regionName(t.cc);
  return (t.d < 20 ? 'near ' : dist(t.d) + ' from ') + t.name + (land && land !== t.name ? ', ' + land : '');
}

/* A stream that stands still for this long is started once more, and given up if it then still does not go on. */
const STUCK = 15e3,
  PATIENCE = 25e3; // for the first picture of a stream; some cameras are only switched on when somebody asks
/** Plays a stream or a clip. fail(why) is called once, when nothing can be played or the video stopped for good. Gives { el, stop }. */
function player(d, fail) {
  const v = h('video', { class: 'camimg', controls: true, playsinline: true, 'aria-label': 'Video from ' + d.title });
  v.muted = v.autoplay = true; // browsers only start silent videos by themselves
  if (d.img) v.poster = fresh(d); // something to look at while the video is on its way
  v.loop = clip(d);
  let lib,
    late,
    over = false,
    again = 0, // when it was started a second time
    at = -1, // how far the video has come, and when it last went on
    since = Date.now();
  const stop = () => {
      over = true;
      clearTimeout(late);
      clearInterval(watch);
      lib?.destroy();
      v.pause();
      v.removeAttribute('src');
      v.load();
    },
    give = why => {
      if (over) return;
      stop();
      fail(why);
    };
  /* Safari and new versions of Chrome play these streams themselves. The library is only fetched where that does not work. */
  const library = async () => {
    if (over || lib) return;
    try {
      const { default: Hls } = await import('../../vendor/hls.mjs');
      if (over || lib) return;
      if (!Hls.isSupported()) return give();
      v.removeAttribute('src');
      lib = new Hls({ enableWorker: false, maxBufferLength: 20 });
      lib.on(Hls.Events.ERROR, (_, x) => x.fatal && give());
      lib.loadSource(d.video);
      lib.attachMedia(v);
    } catch {
      give();
    }
  };
  const start = () => {
    since = Date.now();
    at = -1;
    clearTimeout(late);
    late = setTimeout(() => give(again && 'stuck'), PATIENCE);
    if (lib) {
      lib.destroy();
      lib = null;
      library();
    } else if (clip(d) || v.canPlayType('application/vnd.apple.mpegurl')) {
      v.src = d.video;
      v.play()?.catch(() => {}); // refused starts still leave the play button
    } else library();
  };
  // a phone that saves power loads the video but waits for the reader to press play
  for (const e of ['loadedmetadata', 'playing']) v.addEventListener(e, () => clearTimeout(late));
  v.addEventListener('error', () => {
    if (over || lib || !v.getAttribute('src')) return;
    if (clip(d)) give();
    else library();
  });
  /* A camera that hangs goes on sending its last seconds, or nothing: no error comes, only the time stands still. */
  const watch = setInterval(() => {
    if (document.hidden || v.paused || v.seeking || !v.readyState || v.currentTime !== at) {
      at = v.currentTime;
      since = Date.now();
    } else if (Date.now() - since > STUCK) {
      if (again) return give('stuck');
      again = Date.now();
      start();
    }
    if (again && Date.now() - again > 120e3) again = 0; // it has run well since, so a later halt is a new one
  }, 1000);
  start();
  return { el: v, stop };
}

/** What a video shows at this moment, as a canvas, or nothing. */
function frame(el) {
  const w = el.videoWidth || el.naturalWidth,
    t = el.videoHeight || el.naturalHeight;
  // a video knows its size before it has a picture
  if (!w || (el.videoWidth && (el.readyState < 2 || !el.currentTime))) return;
  const k = Math.min(1, 640 / w),
    c = h('canvas', { class: 'camimg', width: Math.round(w * k), height: Math.round(t * k), role: 'img' });
  c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
  return c;
}
/**
 * One picture out of a stream: the video runs in `room` only until its first picture is there. Gives { stop, done }, and done brings a
 * canvas, nothing when none came in time, or false when it was ended before.
 */
function firstPicture(d, room) {
  let end;
  const done = new Promise(ok => (end = ok)),
    p = (moving(d) ? reel : player)(d, () => finish()),
    look = setInterval(() => {
      if (!room.isConnected || !(room.checkVisibility?.() ?? true)) return finish(false); // nobody is looking any more
      const c = frame(p.el);
      if (c) finish(c);
    }, 150),
    late = setTimeout(() => finish(), 15e3);
  function finish(c) {
    clearInterval(look);
    clearTimeout(late);
    p.stop();
    p.el.remove();
    end(c);
  }
  p.el.controls = false;
  p.el.setAttribute('aria-hidden', 'true');
  set(room, p.el);
  return { done, stop: () => finish(false) };
}

const YT = 'https://www.youtube-nocookie.com',
  gone = new Set(); // videos that YouTube said it no longer has
/** Whether there is any use in offering the video of this camera. */
export const watchable = d => !!(d.video || (d.yt && !gone.has(d.yt)));
/** YouTube's player. It reports what it plays: tell(live) says whether that is live, fail() that the video is gone. */
function tube(d, tell, fail) {
  const f = h('iframe', {
      src: `${YT}/embed/${isChannel(d.yt) ? 'live_stream?channel=' + d.yt + '&' : d.yt + '?'}autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`,
      title: d.title,
      class: 'selvideo',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin', // YouTube refuses pages that do not say who they are
      onload: () => f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT),
    }),
    hear = e => {
      if (e.source !== f.contentWindow || e.origin !== YT) return;
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      const v = m?.info?.videoData;
      if (m?.event === 'onError') {
        gone.add(d.yt);
        fail();
      } else if (v?.author) tell(!!v.isLive); // the first message comes before the player knows
    };
  addEventListener('message', hear);
  return { el: f, stop: () => removeEventListener('message', hear) };
}

/**
 * Picture, live video and the buttons between them. d: { title, img, liveImg, video, yt, pace }.
 * ended(failed): the video stopped because the reader wanted that, or because it failed.
 * el.play() and el.pause() start and end the video, el.peek() takes one picture out of it where there is no other, el.stop() ends everything. That also happens by itself when the element leaves the screen for good.
 */
export function camera(d, { words = true, ended = () => {} } = {}) {
  let asked = fresh(d),
    failed = 0; // when the picture last did not come
  const word = watchWord(d),
    img = d.img && h('img', { class: 'camimg', src: asked, alt: 'Picture from ' + d.title, referrerpolicy: 'no-referrer' }),
    // holds the room of a picture that is not there, so that the tile keeps its height
    hole = h('div', { class: 'camimg noimg', hidden: !!img }),
    empty = img
      ? 'The camera is not sending a picture right now.'
      : watchable(d)
        ? 'This camera only sends video'
        : d.text || 'Its video is not running right now.',
    often = () => {
      const s = pace(d);
      return `Newest picture. Checks again every ${s < 60 ? s + ' seconds' : s < 90 ? 'minute' : Math.round(s / 60) + ' minutes'}.`;
    },
    said = h('p', { class: 'fine', hidden: true }),
    // the date comes with the list of cameras, which is made once a day
    note = d.date
      ? h('p', { class: 'fine old' }, `An older picture: when the list was made, it was from ${day(d.date)}.`)
      : words && d.liveImg && h('p', { class: 'fine' }, often()),
    stage = h('div'),
    say = t => {
      said.textContent = t;
      said.hidden = !t;
    };
  let playing = null,
    first = null, // the picture taken out of the video
    taken = '', // and when that was
    peeking = null,
    tried = false, // whether one was looked for
    watching;
  const keep = c => {
    if (!c) return;
    c.setAttribute('aria-label', 'Picture from the video of ' + d.title);
    first = c;
    taken = `From the video at ${new Date().toTimeString().slice(0, 5)}.`;
    hole.hidden = true;
  };
  const still = (t = '') => {
    // where there is no other picture, the last one of the video stays
    if (playing && !d.yt && (!img || failed)) keep(frame(playing.el));
    playing?.stop();
    playing = null;
    clearInterval(watching);
    // where there is no picture, what went wrong with the video stands in its place
    hole.textContent = (!img && t) || empty;
    set(
      stage,
      img,
      first,
      hole,
      watchable(d)
        ? btn('▶ ' + word, live, 'sm hot', { 'aria-label': `${word}: ${d.title}` })
        : !img && d.page && link('Watch on its own page', d.page, { class: 'btn sm hot' }),
    );
    if (note) note.hidden = !hole.hidden || !!first;
    say(img || first ? t || (first ? taken : '') : '');
  };
  /* The end that nobody but the reader or the camera itself caused */
  const over = t => {
    if (t) tried = true; // there is nothing to take a picture of
    still(t);
    ended(!!t);
  };
  function live() {
    peeking?.stop();
    if (d.yt)
      playing = tube(
        d,
        now => say(now ? 'Live, shown by YouTube.' : 'A recording, shown by YouTube.'),
        () => over('This video is no longer there. The camera’s own page may have a newer one.'),
      );
    else
      playing = (moving(d) ? reel : player)(d, why =>
        over(
          why === 'stuck'
            ? 'The video stopped and did not go on. The camera may have a problem right now.'
            : 'The video is not coming. The camera may be switched off right now.',
        ),
      );
    set(
      stage,
      playing.el,
      btn('Stop the video', () => over(), 'sm', { 'aria-label': 'Stop the video: ' + d.title }),
    );
    if (note) note.hidden = true;
    say(d.yt ? 'Shown by YouTube.' : clip(d) ? 'A short clip that is renewed every few minutes.' : '');
    // a video nobody can see any more must not go on loading
    watching = setInterval(() => {
      if (!(el.isConnected && (el.checkVisibility?.() ?? true))) still();
    }, 2000);
  }
  if (img) {
    const there = on => {
      if (on) {
        first?.remove();
        first = null;
      }
      img.hidden = !on;
      hole.hidden = on || !!first;
      if (note && !playing) note.hidden = !on;
    };
    img.onerror = () => {
      failed = Date.now();
      there(false);
    };
    img.onload = () => {
      failed = 0;
      if (d.liveImg && !d.heavy && img.naturalWidth * img.naturalHeight > HEAVY) {
        d.heavy = true;
        asked = fresh(d); // the one that has just come
        if (note && !d.date) note.textContent = often();
      }
      there(true);
    };
  }
  const el = h('div', { class: 'cam' }, stage, said, note);
  // elsewhere the line under the camera says it
  if (words && d.la != null) near(d).then(t => t && el.append(h('p', { class: 'fine' }, `${t[0].toUpperCase() + t.slice(1)}.`)));
  still();
  const end =
    img && d.liveImg
      ? whileShown(el, 5e3, () => {
          // the same address would bring the same picture; only one that did not come is asked for again
          const now = failed && Date.now() - failed > 60e3 ? '' : asked;
          if (playing || fresh(d) === now || !seen(el)) return;
          if (failed) failed = Date.now();
          img.src = asked = fresh(d);
        })
      : () => {};
  el.stop = () => {
    end();
    peeking?.stop();
    if (playing) still();
  };
  el.play = () => playing || live();
  el.pause = () => {
    peeking?.stop();
    if (playing) still();
  };
  /* Gives a promise for the time the picture is on its way, and nothing where there is no need or no way. It tries once. */
  el.peek = () => {
    if (peeking || tried || playing || first || !d.video || (img && !failed)) return;
    tried = true;
    hole.textContent = 'Taking a picture from the video…';
    const room = h('div', { class: 'peek' });
    hole.append(room);
    peeking = firstPicture(d, room);
    return peeking.done.then(c => {
      peeking = null;
      if (c === false) tried = false; // the reader went on before it came
      if (playing) return;
      keep(c);
      still();
    });
  };
  el.playing = () => !!playing;
  return el;
}
