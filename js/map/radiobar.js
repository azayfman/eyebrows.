// The radio station that plays. It goes on in every part of the app, with a bar of its own that names it and has the button that stops it.
import { h, set, btn } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { counted, isList, sound } from './radio.js';
import { MODULES } from './layers.js';
import { viewAddress } from './views.js';

/* What plays or is being started: { s, name, place, state, why }. state: wait, press (the browser wants a press), on. There is never more than one. */
let now = null,
  end = null; // ends its sound
const heard = new Set(); // everything that shows the state
const tell = () => {
  for (const f of heard) f();
};

/** Ends the sound. why: what is said about it where the station is shown, when it ended by itself. */
export function stopRadio(why) {
  const last = now;
  end?.();
  end = now = null;
  if (last && why) missed = { id: last.s.stationuuid, why };
  tell();
}
let missed = null; // the last station that broke off, and what was said about it

export function playRadio(s, name, place) {
  stopRadio();
  missed = null;
  const a = h('audio', { 'aria-label': 'Sound of ' + name }),
    me = (now = { s, name, place, state: 'wait' });
  a.volume = pref('radio.volume', 1);
  let lib,
    on = false,
    over = false;
  const say = state => {
      if (over) return;
      me.state = state;
      tell();
    },
    give = e =>
      over ||
      stopRadio(
        on
          ? e?.type === 'ended'
            ? 'The station has stopped sending. Try again in a moment.'
            : 'The sound broke off. Try again, and check that this device can play sound.'
          : 'This station is not answering. It may be off the air, or its owner does not let other sites play it.',
      ),
    late = setTimeout(give, 20e3);
  end = () => {
    over = true;
    clearTimeout(late);
    lib?.destroy();
    a.pause();
    a.removeAttribute('src');
    a.load(); // ends the connection too
    a.remove();
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  };
  const start = () =>
    a.play()?.catch(e => {
      if (over || e.name !== 'NotAllowedError') return; // other faults come as an "error" of the element
      clearTimeout(late);
      say('press');
    });
  me.again = start;
  me.loud = v => (a.volume = v);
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
    if (!on) counted(s);
    on = true;
    say('on');
    // the screen of a locked phone names it too, and its button ends it
    if ('mediaSession' in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: name, artist: place, album: 'Highbrow' });
      for (const k of ['pause', 'stop'])
        try {
          navigator.mediaSession.setActionHandler(k, () => stopRadio());
        } catch {
          /* an older browser does not know this button */
        }
    }
  });
  a.addEventListener('ended', give);
  a.addEventListener('error', () => {
    if (over || lib || !a.getAttribute('src')) return;
    if (isList(s) && !on) library();
    else give();
  });
  bar().append(a);
  tell();
  if (isList(s) && !a.canPlayType('application/vnd.apple.mpegurl')) library();
  else {
    a.src = sound(s);
    start();
  }
}
const WORDS = { wait: 'Waiting for the station…', press: 'Your browser waits for you: press play.', on: 'Playing now.' };

/** For the panel of a station: a button that starts it, and what it is doing. Nothing is asked from the station before. */
export function radioButton(s, name, place = '') {
  const stage = h('div'),
    said = h('p', { class: 'fine', role: 'status' }),
    el = h('div', { class: 'cam radio' }, stage, said),
    draw = () => {
      const mine = now?.s.stationuuid === s.stationuuid;
      set(
        stage,
        mine
          ? btn('Stop', () => stopRadio(), 'sm', { 'aria-label': 'Stop: ' + name })
          : btn('▶ Listen', () => playRadio(s, name, place), 'sm hot', { 'aria-label': 'Listen: ' + name }),
      );
      said.textContent = mine ? WORDS[now.state] : missed?.id === s.stationuuid ? missed.why : '';
    };
  heard.add(draw);
  el.stop = () => heard.delete(draw); // the sound goes on: the bar has it
  draw();
  return el;
}

/* Back to the station on the map, with everything else that was on there. */
function show() {
  const { s } = now,
    on = [...new Set([...pref('on.world', MODULES.world.on), 'radio'])];
  location.hash = viewAddress('world', {
    on,
    view: { lat: +s.geo_lat, lon: +s.geo_long, zoom: 9 },
    item: 'radio~' + s.stationuuid,
  });
}

/* The bar stands in the page between the other parts, so that it covers none of them. */
let box;
function bar() {
  if (box) return box;
  const name = btn('', show, 'ghost sm rname', { title: 'Show it on the map' }),
    place = h('span', { class: 'fine rplace' }),
    press = btn('▶ Play', () => now?.again(), 'sm hot', { hidden: true }),
    loud = h('input', {
      type: 'range',
      min: 0,
      max: 1,
      step: 0.05,
      value: pref('radio.volume', 1),
      'aria-label': 'How loud',
      title: 'How loud',
      oninput: () => {
        now?.loud(+loud.value);
        put('radio.volume', +loud.value);
      },
    });
  box = h(
    'section',
    { class: 'radiobar', 'aria-label': 'Radio', hidden: true },
    h('span', { class: 'rwaves', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
    h('span', { class: 'rwhat' }, name, place),
    press,
    loud,
    btn('Stop', () => stopRadio(), 'sm', { 'aria-label': 'Stop the radio' }),
  );
  heard.add(() => {
    box.hidden = !now;
    if (!now) return;
    const { state } = now;
    box.dataset.state = state;
    name.textContent = now.name;
    place.textContent = state === 'on' ? now.place : WORDS[state];
    press.hidden = state !== 'press';
  });
  document.querySelector('main').after(box);
  return box;
}
