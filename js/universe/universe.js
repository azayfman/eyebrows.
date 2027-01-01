// The universe tab of Astro: one picture from the Earth's satellites to the oldest light, that one can fly through.
import { btn, compact, h, set, spinner } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { read, write } from '../astro/address.js';
import { engine } from './engine.js';
import { LAYERS } from './layers.js';
import { makeHud } from './hud.js';
import { SOL, between, place } from './space.js';

/** The picture begins with these layers. The others come when it stands. */
const FIRST = ['stars', 'planets'],
  KEEP = 2500; // so often what one sees is written down, in the address and for the next visit. Safari allows three of these a second

/** What an address names: what is chosen, or else what one is at. w: what where() gave, or an id. */
const named = w => (typeof w === 'string' ? w : w.chosen || w.near);
/** Whether what was written down can be used: see where(). */
const whole = (l, n) => Array.isArray(l) && l.length === n && l.every(Number.isFinite),
  usable = v => whole(v?.q, 4) && whole(v.at?.p, 3) && (!v.near || whole(v.off, 3));

/**
 * S: the shared state of Astro. tick: moves its clock on. say: shows a message. back(id): opens something in another part of Astro.
 * time(box): puts the controls of Astro's clock into a box, see hud.js. rest: milliseconds out of sight after which everything is given back.
 * Gives { el, play(yes), open(id), U }. el goes into the stage.
 *
 * The universe can be closed and built anew at the same place: when nobody has looked at it for a while, when the graphics chip was taken
 * away, and when another level of detail is wanted.
 */
export async function universe(S, { say, back, time, tick, rest = compact() ? 90e3 : 900e3 } = {}) {
  const el = h('div', { class: 'universe' });
  let now = null, // what build() gave, or null while it is closed
    from = 'earth', // where the next one begins: an id, or what where() gave
    kept = '', // what was written down last
    keeper = 0,
    asked = false, // Astro shows this tab
    seen = true, // and it is really on the screen, not taken away for the map
    bed = 0,
    losses = []; // when the graphics chip was taken away

  const last = pref('universe.last');
  if (usable(last)) from = last;
  /** Writes down where one is, so that the next visit begins there. */
  function keep() {
    if (!now) return null;
    const w = now.where(),
      s = JSON.stringify(w);
    if (s !== kept && usable(w)) put('universe.last', w);
    kept = s;
    return w;
  }
  /** And what one is at into the address, for a page that is loaded again and for whoever copies it. */
  function tell() {
    if (!now || !asked || !seen) return;
    const w = keep(),
      id = named(w),
      hash = write(id, S.live ? null : S.t);
    // the Earth of now is where everybody begins: that needs no longer address
    if (location.hash !== S.address || hash === S.address || (id === 'earth' && S.live && !read(S.address)?.id)) return;
    try {
      history.replaceState({ ...history.state, universe: 1 }, '', hash);
      S.address = location.hash;
    } catch {
      // too many in a short time: the next one will do
    }
  }
  function run() {
    const on = asked && seen;
    clearTimeout(bed);
    clearInterval(keeper);
    if (on) keeper = setInterval(tell, KEEP);
    else keep();
    if (on && !now) start();
    else if (!on && now) bed = setTimeout(stop, rest);
    now?.run(on);
  }
  function stop() {
    if (!now) return;
    from = now.where();
    now.U.close();
    now = null;
    set(el);
  }
  function start() {
    try {
      now = build(S, el, from, { say, back, time, tick, lost, again });
    } catch (e) {
      console.error(e);
      now = null;
      set(
        el,
        h(
          'div',
          { class: 'uwait' },
          h(
            'p',
            { class: 'note' },
            'This browser cannot draw in 3D right now. Another tab may use too much of it. ',
            btn('Try again', run, 'sm'),
          ),
        ),
      );
    }
  }
  /** Everything anew at the same place. */
  function again() {
    stop();
    run();
  }
  /** The graphics chip was taken away, as phones do when memory is short. What was on it is gone. */
  function lost() {
    const t = performance.now();
    losses = [...losses.filter(x => t - x < 60e3), t];
    if (losses.length > 1) now?.U.easier();
    stop();
    set(el, h('div', { class: 'uwait' }, spinner('Setting out the stars again…')));
    // at once, but not for ever when it is taken away each time
    setTimeout(() => now || run(), losses.length > 2 ? 15e3 : 400);
  }

  addEventListener('pagehide', tell);
  document.addEventListener('visibilitychange', () => document.hidden && tell());
  const eye = new IntersectionObserver(l => ((seen = l.at(-1).isIntersecting), run()));
  now = build(S, el, from, { say, back, time, tick, lost, again }); // what goes wrong here is told by Astro
  return {
    el,
    get U() {
      return now?.U;
    },
    play(yes) {
      asked = yes;
      run();
      if (yes) eye.observe(el); // not before it is in the page
    },
    /**
     * Goes to something. Waits for its layer when that is still loading. same: the address was written here, and the reader has come
     * back to it or loaded the page again: then everything stays as it was left.
     */
    open(id, same) {
      const w = now ? now.where() : from;
      if (same && named(w) === id) return;
      if (now) now.open(id);
      else from = id;
    },
  };
}

/** One universe in el. from: an id, or what where() of an earlier one gave. */
function build(S, el, from, { say, back, time, tick, lost, again }) {
  const U = engine(S, { say, tick });
  el.replaceChildren(U.canvas);
  const hud = makeHud(U, { el, back, time }),
    line = h('p', { class: 'num' }),
    wait = h('div', { class: 'uwait' }, h('div', spinner('Setting out the stars…'), line)),
    here = () => !wait.isConnected;
  el.append(wait);
  U.again = again;
  U.canvas.addEventListener('webglcontextlost', lost, { signal: U.life.signal });

  let wanted = from,
    mine = false, // what is chosen just now is chosen here
    ready;
  /** To what is wanted, if it is there already. */
  function there() {
    mine = true;
    try {
      if (typeof wanted === 'string' ? U.items.find(wanted) && U.jump(wanted) : wanted && settle(wanted)) wanted = null;
    } finally {
      mine = false;
    }
  }
  /** Back to where an earlier universe was left. Gives false as long as what was close there has not arrived. */
  function settle({ at, q, near, off, chosen }) {
    const by = near && U.items.find(near)?.at(U.days()),
      got = U.items.find(chosen);
    U.cam.at = by
      ? place(
          by.a,
          by.p.map((v, i) => v + off[i]),
        )
      : place(at.id === SOL.id ? SOL : U.anchor(at.id, [...at.a]), at.p);
    U.cam.q.fromArray(q);
    if (got) U.choose(got);
    U.wake();
    return (by || !near) && (got || !chosen);
  }
  // who flies off by himself is not brought back, nor who has chosen something else meanwhile
  U.on('taken', () => here() && (wanted = null));
  U.on('choose', () => here() && !mine && (wanted = null));
  /** Resolves when the first things can be seen, not when everything is loaded. */
  U.ready = new Promise(r => (ready = r));
  const told = U.on('load', () => {
    const mb = v => (v / 1e6).toFixed(1);
    if (U.files.size > 1e5) line.textContent = `${mb(U.files.got)} of ${mb(U.files.size)} MB`;
  });
  function begin() {
    told();
    wait.remove();
    U.files.open();
    there();
    ready();
  }
  async function bring([id, get]) {
    try {
      await U.addLayer((await get()).default);
    } catch (e) {
      if (U.life.signal.aborted) return;
      console.error('universe layer ' + id, e);
      U.missing = [...(U.missing || []), id];
    }
    if (here()) there();
  }
  U.complete = (async () => {
    // what one sees first has the line for itself; the others follow, a few at a time
    await Promise.all(LAYERS.filter(l => FIRST.includes(l[0])).map(bring));
    begin();
    const left = LAYERS.filter(l => !FIRST.includes(l[0])),
      next = async () => {
        while (left.length) await bring(left.shift());
      };
    await Promise.all([next(), next(), next()]);
    U.whole = true;
    U.emit('complete');
    seek();
  })();
  /** What was asked for may be in a catalogue that is still on its way. */
  function seek() {
    there();
    if (wanted && U.files.due === U.files.done && !U.items.coming) {
      if (typeof wanted === 'string') say?.('That is not in the universe here.');
      // it was beside something that has no place now, such as a spacecraft that is not there any more
      else if (wanted.near && !U.items.find(wanted.near)?.at(U.days())) U.jump('earth');
      wanted = null;
    }
  }
  U.on('more', () => wanted && (U.whole ? seek() : there()));
  U.on('load', () => U.whole && wanted && U.files.due === U.files.done && seek());
  let on = null;
  return {
    U,
    run(yes) {
      if (on === yes) return;
      on = yes;
      U.play(yes);
      hud.play(yes);
      U.files.pause(!yes);
    },
    open(id) {
      wanted = id;
      if (here()) there();
      if (U.whole) seek();
    },
    /** Where one is, so that the next universe can begin there. */
    where() {
      if (!here() || wanted) return wanted || from;
      if (U.target) return U.target.id; // a flight ends where it was going
      const { at, q } = U.cam,
        d = U.f?.d ?? U.days(), // the day of the last picture: the clock may have been set since, and the camera follows with the next one
        // what one is at: it may stand somewhere else the next time
        near = U.fly.close(U.chosen, d) ? U.chosen : U.items.find(U.fly.state.ride),
        by = near?.at(d);
      return {
        at: { id: at.a.id, a: at.a.at, p: at.p },
        q: q.toArray(),
        near: by && near.id,
        off: by && between(by, at),
        chosen: U.chosen?.id,
      };
    },
  };
}
