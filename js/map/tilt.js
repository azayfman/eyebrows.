// How far the map leans over. By itself it leans more the closer one gets. The 3D button lays it flat, and a hand can tilt it.
import { h } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { lean } from './near.js';

/** It has to be there before the map is, which asks it from the first picture on. join() tells it the map. */
export function tilter() {
  // 'auto': the map leans over as one gets closer. 'flat': the 3D button is off. 'hand': it stays as somebody just tilted it.
  let how = pref('flat', false) ? 'flat' : 'auto',
    least = 0, // the 3D button pressed from far away leans it at least this much
    flat = false, // it lies flat, seen from straight above
    leaning,
    map;
  const button = h(
    'button',
    { type: 'button', class: 'ctl-3d', title: 'See it in 3D', 'aria-label': '3D view', onclick: () => stand(map.getPitch() < 5) },
    '3D',
  );
  /* Leans the map over, or lays it flat. It moves there first; only then does the distance decide again. */
  function stand(up) {
    const z = map.getZoom();
    how = 'hand';
    least = up && lean(z) < 30 ? 45 : 0;
    put('flat', !up);
    map.easeTo({ pitch: up ? Math.max(least, lean(z)) : 0, duration: 500 });
    map.once('moveend', () => (how = up ? 'auto' : 'flat'));
  }
  return {
    button,
    /** How far it leans at this step. */
    at: z => (how === 'auto' ? Math.max(least, lean(z)) : how === 'flat' ? 0 : map.getPitch()),
    /** What the map asks before each picture, its transformCameraUpdate. */
    camera: c => (how === 'auto' ? { pitch: Math.max(least, lean(c.zoom)) } : {}),
    /** How a map begins that opens at this step. */
    first: zoom => how === 'auto' && zoom && { pitch: lean(zoom) },
    flat: () => flat,
    /** The map sets out for another place: what a hand had tilted leans by itself again. whole: and the button's lean from far away ends. */
    free(whole) {
      if (how === 'hand') how = 'auto';
      if (whole) least = 0;
    },
    /** changed(): it has just been laid flat, or stands up again. */
    join(theMap, changed) {
      map = theMap;
      map.on('pitchstart', e => {
        if (e.originalEvent) how = 'hand';
      });
      const show = () => {
        const p = map.getPitch();
        if (p === leaning) return;
        leaning = p;
        button.setAttribute('aria-pressed', p >= 5);
        button.title = p >= 5 ? 'Lay it flat: the photo from straight above, without buildings' : 'See it in 3D';
        if (flat !== p < 5) {
          flat = p < 5;
          changed();
        }
        map.fire('pitch'); // the library says so only when it leaned the map itself, and the compass waits for it
      };
      map.on('move', show);
      show();
    },
  };
}
