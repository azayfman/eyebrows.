// The room on the map: how large the whole globe is drawn in the part that is free, and where the map's own buttons stand in it.
import { compact } from '../core/dom.js';

const RAD = Math.PI / 180;
/** How much of the smaller side of the free part the whole globe takes. */
export const FILL = 0.85;

/** How many pixels the eye is away from the middle of a map that is t pixels high. */
export const eyeAt = (map, t) => t / 2 / Math.tan((map.getVerticalFieldOfView() / 2) * RAD);
/** How large the globe looks, whatever the latitude in its middle: the same zoom makes it twice as large over 60 degrees as over 0. */
export const sizeAt = (zoom, lat) => zoom - Math.log2(Math.cos(lat * RAD));
/** The zoom at which the whole globe is so many pixels wide over this latitude. eye: how many pixels the eye is away from the ground. */
export function globeZoom(wide, lat, eye) {
  const p = wide / 2,
    // the edge of the globe that one sees lies in front of its middle, so it looks smaller than half of the Earth would
    R = (p * (p + Math.hypot(p, eye))) / eye;
  return Math.log2((2 * Math.PI * R * Math.cos(lat * RAD)) / 512);
}
/**
 * Whether the line of sight through a spot of the screen meets the Earth, worked out from how the map is held alone. Going there and
 * back with unproject() and project() tells it as well, but not while the relief is on its way: then a spot on the ground comes back
 * some pixels off too. x, y: how far the spot is from the middle of the map. eye: as above.
 */
export function onGlobe(x, y, { zoom, lat, pitch, eye }) {
  const R = (512 * 2 ** zoom) / (2 * Math.PI * Math.cos(lat * RAD)),
    // the middle of the Earth as the eye sees it: so far down, and so far ahead
    down = R * Math.sin(pitch * RAD),
    ahead = eye + R * Math.cos(pitch * RAD),
    along = (y * down + eye * ahead) / Math.hypot(x, y, eye);
  return along > 0 && down ** 2 + ahead ** 2 - along ** 2 <= R ** 2;
}

/**
 * The buttons in the upper right corner of the map keep clear of what stands below them: a board, a card, the credits, the ruler. Where
 * that leaves too little height, they make a second column. With a card open on a phone held upright there is only one column: what does
 * not fit into it waits until the card is closed. The line of layers beside them learns in --ctls how wide they are.
 * below(): what may stand below them, as { left, top, right, bottom } on the picture of the map.
 * Gives the function that puts them in order again.
 */
export function buttonRoom(el, box, below) {
  const corner = box.querySelector('.maplibregl-ctrl-top-right');
  return () => {
    for (const g of corner.children) g.hidden = false;
    corner.firstChild.classList.remove('short');
    const { left, height, width } = box.getBoundingClientRect(),
      groups = [...corner.children],
      end = corner.getBoundingClientRect().right - left,
      beside = Math.max(...groups.map(g => g.offsetWidth)) + 10;
    if (!width || beside < 20) return;
    const low = Math.min(height, ...below().filter(o => o.right > end - beside && o.left < end && o.top > 20).map(o => o.top)), // prettier-ignore
      at = g => g.getBoundingClientRect(),
      over = g => at(g).bottom - at(box).top > low + 1;
    corner.style.bottom = height - low + 4 + 'px';
    if (over(groups[0])) groups[0].classList.add('short'); // only plus and minus
    const most = compact() && el.dataset.sheet && low < height * 0.9 ? 1 : 2,
      columns = [...new Set(groups.filter(g => g.offsetWidth).map(g => Math.round(at(g).right)))].sort((a, b) => b - a);
    const away = groups.filter(g => over(g) || columns.indexOf(Math.round(at(g).right)) >= most);
    for (const g of away) g.hidden = true;
    const seen = groups.filter(g => g.offsetWidth).map(g => at(g).left);
    el.style.setProperty('--ctls', (seen.length ? Math.round(end + left - Math.min(...seen)) : 0) + 'px');
  };
}
