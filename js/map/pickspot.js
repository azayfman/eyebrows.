// Asks for a spot on the map: for as long as it does, the next press on the map is the answer.
import { btn, h } from '../core/dom.js';

/** Put `el` on the page and send every press to click(lngLat) while `on` is true. changed(on): it has begun, or ended. */
export function spotAsker(map, changed) {
  let done = null;
  const title = h('b'),
    words = h('p', { class: 'note', role: 'status' }),
    el = h(
      'div',
      { hidden: true, role: 'group', 'aria-label': 'Choose a spot on the map' },
      title,
      words,
      h(
        'div',
        { class: 'row' },
        btn('Cancel', () => me.end(), 'sm', { title: 'Escape does the same' }),
      ),
    );
  const me = {
    el,
    on: false,
    /** Gives { lat, lon }, null when the reader leaves it be, or false when another question took its place. what: for what it is. */
    ask(what) {
      me.end(false);
      me.on = true;
      title.textContent = what;
      el.className = 'measurebox'; // looks like the ruler's box, and stands in its place: only one of the two is ever open
      el.hidden = false;
      changed(true);
      words.textContent = matchMedia('(pointer: coarse)').matches
        ? 'Tap the spot on the map. You can move the map first.'
        : 'Click the spot on the map. With the keyboard, move the map and press Enter for the middle.';
      map.getCanvas().focus({ preventScroll: true });
      return new Promise(ok => (done = ok));
    },
    click(at) {
      const { lng, lat } = at.wrap();
      me.end({ lat, lon: lng });
    },
    end(spot = null) {
      if (!me.on) return;
      me.on = false;
      el.hidden = true;
      el.className = '';
      changed(false);
      done(spot);
    },
  };
  return me;
}
