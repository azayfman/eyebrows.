// The button that finds the reader, and the blue dot where they are. The dot is part of the map's own picture, so that it is also on a
// picture that is saved of it.
import { h } from '../core/dom.js';
import { dest } from '../core/geo.js';
import { myPosition } from '../core/position.js';

const BLUE = '#1da1f2';
/** As a control for the map. D: see draw.js. ready: settles once things can be drawn. type(): see myPosition(). found({ lat, lon, accuracy }). */
export function whereAmI(D, ready, { type, found }) {
  const b = h(
      'button',
      {
        type: 'button',
        class: 'maplibregl-ctrl-geolocate',
        title: 'Find my location',
        'aria-label': 'Find my location',
        onclick: async () => {
          const x = await myPosition({ button: b, type });
          if (!x) return;
          found(x);
          await ready;
          show(x);
        },
      },
      h('span', { class: 'maplibregl-ctrl-icon', 'aria-hidden': 'true' }),
    ),
    el = h('div', { class: 'maplibregl-ctrl maplibregl-ctrl-group' }, b);
  function show({ lat, lon, accuracy }) {
    // how exact it is: a circle that holds the true spot
    const ring = Array.from({ length: 73 }, (_, i) => dest(lat, lon, i * 5, accuracy / 1e3)),
      round = accuracy > 20 && Math.abs(lat) < 85;
    D.single(
      'me-round',
      round ? [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} }] : [],
      { type: 'fill', paint: { 'fill-color': BLUE, 'fill-opacity': 0.2 } },
      'slot-line',
    );
    D.single('me', [D.point([lon, lat], {})], {
      type: 'circle',
      paint: { 'circle-radius': 7, 'circle-color': BLUE, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
    });
  }
  return { onAdd: () => el, onRemove: () => el.remove() };
}
