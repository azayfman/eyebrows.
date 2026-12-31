// A panel that is a sheet from below on a phone: pulled up and put away with a finger, or with its button.
// On a computer it stays an ordinary panel; the style sheet decides.
import { btn } from '../../core/dom.js';

const STEPS = ['peek', 'half', 'full'];
export function makeSheet(U, el, { onshut, start = 'half' }) {
  let at = start,
    from = null,
    skip = false;
  const grip = btn('', () => to(at === 'full' ? 'peek' : STEPS[STEPS.indexOf(at) + 1]), 'ugrip', {}),
    tall = () => el.parentElement?.clientHeight || 600;
  el.prepend(grip);
  function to(step) {
    at = step;
    el.dataset.at = step;
    el.style.removeProperty('--h');
    grip.setAttribute('aria-label', step === 'full' ? 'Make this smaller' : 'Show more of this');
    grip.setAttribute('aria-expanded', step !== 'peek');
  }
  to(start);
  /* the grip and the heading can be dragged; a press without movement stays a press */
  el.addEventListener('pointerdown', e => {
    if (
      !grip.offsetWidth ||
      !e.target.closest('.ugrip, header, .uact') ||
      (e.target.closest('button') && !e.target.closest('.ugrip'))
    )
      return;
    from = { y: e.clientY, h: el.offsetHeight, t: e.timeStamp, v: 0, last: e.clientY, moved: false, id: e.pointerId };
  });
  el.addEventListener('pointermove', e => {
    if (!from || e.pointerId !== from.id) return;
    const d = e.clientY - from.y;
    if (!from.moved) {
      if (Math.abs(d) < 7) return;
      from.moved = true;
      el.setPointerCapture(e.pointerId);
      el.classList.add('pulled');
    }
    const dt = Math.max(1, e.timeStamp - from.t);
    from.v = from.v * 0.6 + ((e.clientY - from.last) / dt) * 0.4;
    from.t = e.timeStamp;
    from.last = e.clientY;
    el.style.setProperty('--h', Math.max(30, Math.min(tall() - 8, from.h - d)) + 'px');
  });
  const end = e => {
    if (!from || e.pointerId !== from.id) return;
    const { moved, v } = from;
    from = null;
    if (!moved) return;
    el.classList.remove('pulled');
    skip = true;
    setTimeout(() => (skip = false));
    // where the finger would have carried it
    const h = el.offsetHeight - v * 180,
      sizes = { peek: 128, half: tall() * 0.52, full: tall() - 60 };
    if (h < 74) {
      el.style.removeProperty('--h');
      return onshut();
    }
    to(STEPS.reduce((a, b) => (Math.abs(sizes[b] - h) < Math.abs(sizes[a] - h) ? b : a)));
    U.wake(400);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  // the press that ends a pull is not a press on the button
  el.addEventListener(
    'click',
    e => {
      if (skip) e.stopPropagation();
    },
    true,
  );
  return { to, at: () => at };
}
