// What lies over the map: panels, the board, and on a phone the card or list that is open. The map's own buttons keep clear of it.
import { buttonRoom } from './room.js';

/** S: the map view. P: its parts, see map.js. */
export function coverage(S, P) {
  const { el } = S,
    { box, says } = P;
  /* Whether something lies over the map at this moment, and where: { left, top, right, bottom } on the map's own picture. */
  const over = node => {
    const b = box.getBoundingClientRect(),
      r = node.getBoundingClientRect(),
      frame = node.closest('.side, .board') || node,
      // what has been scrolled out of its column covers nothing
      c = frame.getBoundingClientRect(),
      // a card that is still sliding in counts where it will stand
      { e: dx, f: dy } = new DOMMatrixReadOnly(getComputedStyle(frame).transform),
      o = {
        left: Math.max(0, Math.max(r.left, c.left) - b.left - dx),
        top: Math.max(0, Math.max(r.top, c.top) - b.top - dy),
        right: Math.min(b.width, Math.min(r.right, c.right) - b.left - dx),
        bottom: Math.min(b.height, Math.min(r.bottom, c.bottom) - b.top - dy),
      };
    return o.right - o.left > 1 && o.bottom - o.top > 1 && o;
  };
  /** The panels and boards that lie over the map now. */
  const panels = () => [...P.left.children, ...P.right.children, P.board].map(over).filter(Boolean);
  /* How much of each side is covered: on a computer by the columns and the board, on a phone by the card or list that is open. */
  function covered() {
    const w = box.clientWidth,
      t = box.clientHeight,
      c = { top: P.buttons.line.el.hidden ? 0 : 48, left: 0, right: 0, bottom: 0 };
    for (const o of panels()) {
      if (o.right - o.left > w * 0.6 || (o.top > t * 0.3 && o.right < w - 40 && o.left > 40))
        c.bottom = Math.max(c.bottom, t - o.top);
      else if (o.left > w / 2) c.right = Math.max(c.right, w - o.left);
      else c.left = Math.max(c.left, o.right);
    }
    return c;
  }
  Object.assign(S, { panels, covered });
  /* The map's own buttons stand clear of all that, and of the credits and the ruler. */
  const credits = box.querySelector('.maplibregl-ctrl-attrib'),
    setButtons = buttonRoom(el, box, () => [...panels(), ...[credits, says].map(over).filter(Boolean)]);
  let tidying = 0;
  const tidy = () =>
      (tidying ||= requestAnimationFrame(() => {
        tidying = 0;
        el.style.setProperty('--credits', Math.max(24, credits.offsetHeight) + 'px');
        setButtons();
      })),
    sizes = new ResizeObserver(tidy); // a card grows while its words come in
  for (const x of [
    P.left,
    P.right,
    P.card.panel,
    P.board,
    credits,
    says,
    ...box.querySelector('.maplibregl-ctrl-top-right').children,
  ])
    sizes.observe(x);
  return { panels, covered, tidy };
}
