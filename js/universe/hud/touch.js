// For fingers: a stick for flying freely, and the picture over the whole screen.
import { btn, day, h } from '../../core/dom.js';
import { get as pref, put } from '../../core/store.js';
import { icon } from './icons.js';

export function makeStick(U, H) {
  const knob = h('i'),
    pad = h('div', { class: 'upad', 'aria-hidden': 'true' }, knob),
    button = btn(icon('stick'), () => show(pad.hidden), 'uround', { 'aria-label': 'Stick for flying', 'aria-pressed': false }),
    el = h('div', { class: 'ustick bar' }, pad, button);
  let id = null;
  const send = (x, y) => {
    U.fly.stick?.(x, y);
    knob.style.transform = `translate(${x * 34}px, ${-y * 34}px)`;
    if (x || y) U.wake();
  };
  function show(yes) {
    pad.hidden = !yes;
    button.setAttribute('aria-pressed', yes);
    put('universe.stick', yes);
    send(0, 0);
    H.changed();
  }
  const move = e => {
    if (e.pointerId !== id) return;
    const r = pad.getBoundingClientRect(),
      x = (e.clientX - r.left - r.width / 2) / 40,
      y = -(e.clientY - r.top - r.height / 2) / 40,
      n = Math.hypot(x, y) || 1,
      // a small dead spot in the middle, and never more than all
      k = n < 0.12 ? 0 : Math.min(1, n) / n;
    send(x * k, y * k);
  };
  pad.addEventListener('pointerdown', e => {
    id = e.pointerId;
    pad.setPointerCapture(id);
    pad.classList.add('held');
    move(e);
  });
  pad.addEventListener('pointermove', move);
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
    pad.addEventListener(n, e => {
      if (e.pointerId !== id) return;
      id = null;
      pad.classList.remove('held');
      send(0, 0);
    });
  show(!!pref('universe.stick'));
  return { el, stop: () => send(0, 0) };
}

/** What has to be at hand on a phone whatever lies at the bottom: back, home and the clock. timeB: opens the panel with the time. */
export function makeRounds(U, H, timeB) {
  const backB = btn(icon('back'), () => H.before(), 'uround', { 'aria-label': 'Back to where you were', hidden: true }),
    homeB = btn(icon('home'), () => H.go('earth'), 'uround', { 'aria-label': 'Home to the Earth' }),
    date = h('span', { class: 'uwhen', hidden: true }), // only when it is not simply now
    el = h('div', { class: 'urounds bar' }, backB, homeB, timeB && h('div', { class: 'uclock' }, date, timeB));
  return {
    el,
    follow() {
      if (backB.hidden === U.fly.canBack) ((backB.hidden = !U.fly.canBack), H.changed());
      const t = U.S.live ? '' : day(U.S.t);
      if (date.textContent === t) return;
      date.textContent = t;
      date.hidden = !t;
      H.changed();
    },
  };
}

/** Not every phone lets a page fill the screen; the picture then lies over the rest of the page instead. */
export function makeFull(U, H, el) {
  const word = h('span', { class: 'tx' }),
    on = () => el.classList.contains('fill'),
    button = btn([icon('full'), word], () => set(!on()), 'sm ubtn ufull'),
    // a phone held sideways has so little room that the picture takes all of it by itself
    flat = matchMedia('(max-height: 500px) and (pointer: coarse)');
  let byItself = false;
  function lay(yes) {
    el.classList.toggle('fill', yes);
    button.setAttribute('aria-pressed', yes);
    button.title = yes ? 'Leave full screen' : 'Full screen';
    button.setAttribute('aria-label', button.title);
    word.textContent = yes ? 'Leave' : 'Full';
    H.changed();
    U.wake();
  }
  lay(on());
  function set(yes) {
    byItself = false;
    if (flat.matches) put('universe.wide', yes); // who leaves it there does not want it the next time either
    lay(yes);
    if (yes) el.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {});
    else if (document.fullscreenElement === el) document.exitFullscreen();
  }
  /** The phone was turned, or the universe opened (here) or left. */
  function turned(here = true) {
    const want = here && flat.matches && pref('universe.wide', true);
    if (want && !on()) {
      byItself = true;
      lay(true);
    } else if (!want && byItself) {
      byItself = false;
      lay(false);
    }
  }
  document.addEventListener(
    'fullscreenchange',
    () => {
      if (!document.fullscreenElement && el.classList.contains('fill')) set(false);
    },
    { signal: U.life.signal },
  );
  return { button, set, on, turned, flat };
}
