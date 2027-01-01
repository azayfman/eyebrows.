// For fingers: a stick for flying freely, and the picture over the whole screen.
import { btn, h } from '../../core/dom.js';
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

/** Not every phone lets a page fill the screen; the picture then lies over the rest of the page instead. */
export function makeFull(U, H, el) {
  const word = h('span', { class: 'tx' }, 'Full screen');
  const button = btn([icon('full'), word], () => set(!el.classList.contains('fill')), 'sm ubtn ufull', {
    'aria-pressed': el.classList.contains('fill'),
    title: 'Full screen',
  });
  function set(yes) {
    el.classList.toggle('fill', yes);
    button.setAttribute('aria-pressed', yes);
    word.textContent = button.title = yes ? 'Leave full screen' : 'Full screen';
    if (yes) el.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {});
    else if (document.fullscreenElement === el) document.exitFullscreen();
    H.changed();
    U.wake();
  }
  document.addEventListener(
    'fullscreenchange',
    () => {
      if (!document.fullscreenElement && el.classList.contains('fill')) set(false);
    },
    { signal: U.life.signal },
  );
  return { button, set, on: () => el.classList.contains('fill') };
}
