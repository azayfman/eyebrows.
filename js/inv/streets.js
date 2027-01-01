// Photos taken from the street, in Geoint: those that show the pinned spot, and where on the map there are any. From Panoramax, where
// people and towns share them.
import { h, set, btn, link, day, facts, modal, plural, spinner } from '../core/dom.js';
import { get } from '../core/net.js';
import { compass } from '../core/geo.js';
import { way } from '../core/earth.js';
import { photo, streetPhotos } from '../map/photos.js';
import { dist } from './geotools.js';

const FAR = 200; // metres from which a photo can still show something of a spot
/** X: the desk. Gives { button, near, hit }. */
export function streetTool(X) {
  let on = false,
    src; // the layer as the world map has it
  /** One photo in a window of its own. at: [lon, lat]. */
  function open(p, at) {
    const d = photo(p),
      w = modal(
        d.title,
        h('p', { class: 'note' }, d.sub),
        d.own(),
        facts(d.facts),
        h(
          'div',
          { class: 'row' },
          at &&
            btn('Put the pin here', () => {
              w.close();
              X.place(at[1], at[0]);
            }),
          d.links.map(l => link(...l)),
        ),
      );
  }
  async function draw() {
    await X.ready();
    const map = X.map();
    if (map.blank) return;
    src ||= streetPhotos();
    if (!map.getSource('streets')) {
      if (!on) return;
      map.addSource('streets', {
        type: 'vector',
        tiles: src.tiles,
        minzoom: src.minzoom,
        maxzoom: src.maxzoom,
        attribution: src.attribution,
      });
      map.addLayer({
        id: 'streets',
        type: 'line',
        source: 'streets',
        'source-layer': src.lines,
        maxzoom: src.near,
        paint: { 'line-color': src.color, 'line-width': 2.5, 'line-opacity': 0.85 },
      });
      map.addLayer({
        id: 'streetdots',
        type: 'circle',
        source: 'streets',
        'source-layer': src.dots,
        minzoom: src.near,
        layout: { 'circle-sort-key': src.order },
        paint: {
          'circle-color': src.color,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 15.5, 3, 18, 6],
          'circle-stroke-color': '#0b0910',
          'circle-stroke-width': 1.5,
        },
      });
    }
    for (const id of ['streets', 'streetdots']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  }
  const button = btn(
    'Street photos',
    () => {
      on = !on;
      button.setAttribute('aria-pressed', on);
      draw();
      set(
        said,
        on &&
          'Lines are streets with photos on Panoramax: orange ones and violet ones that show everything around. Move closer and press a dot.',
      );
    },
    'sm',
    { 'aria-pressed': false },
  );
  const said = h('span', { class: 'fine', role: 'status' });
  /** The part of the panel for a spot: looks for photos that show it once that is pressed. */
  function near(lat, lon, signal) {
    const o = h('div', { role: 'status' }),
      look = async () => {
        set(o, spinner('Asking Panoramax…'));
        let j;
        try {
          j = await get(
            `https://api.panoramax.xyz/api/search?place_position=${lon.toFixed(5)},${lat.toFixed(5)}&place_distance=0-${FAR}&limit=60`,
            { src: 'Panoramax', ttl: 36e5, signal },
          );
        } catch {
          if (!signal.aborted) set(o, h('p', { class: 'err' }, 'Panoramax did not answer. '), btn('Try again', look, 'sm'));
          return;
        }
        if (signal.aborted) return;
        // a drive takes one every few metres, so the closest of each is enough at first
        const all = (j.features || [])
            .map(f => {
              const [lo, la] = f.geometry?.coordinates || [],
                q = f.properties || {},
                lens = q['pers:interior_orientation'] || {},
                to = way([lat, lon], [la, lo]);
              return {
                at: [lo, la],
                d: to.km,
                b: to.az,
                drive: f.collection || f.id,
                thumb: f.assets?.thumb?.href,
                p: {
                  id: f.id,
                  type: lens.field_of_view === 360 ? 'equirectangular' : 'flat',
                  ts: q.datetime,
                  heading: q['view:azimuth'],
                  model: [lens.camera_manufacturer, lens.camera_model].filter(Boolean).join(' '),
                },
              };
            })
            .filter(x => Number.isFinite(x.d) && /^[\w-]+$/.test(x.p.id))
            .sort((a, b) => a.d - b.d),
          drives = new Set(),
          first = all.filter(x => !drives.has(x.drive) && drives.add(x.drive));
        const list = [...first, ...all.filter(x => !first.includes(x))].slice(0, 12);
        set(
          o,
          h(
            'p',
            { class: 'note' },
            list.length
              ? `${plural(all.length, 'photo')}${all.length >= 60 ? ' or more' : ''} that can show this spot, from up to ${dist(all.at(-1).d)} away. ${all.length > list.length ? `The closest of each drive come first; ${list.length} are shown.` : ''}`
              : `None on Panoramax within ${dist(FAR / 1e3)}. It has many in France and some in the rest of Europe; elsewhere Street View or Mapillary know more.`,
          ),
          list.length > 0 &&
            h(
              'div',
              { class: 'streetpics' },
              list.map(x => {
                const words = `${dist(x.d)} ${compass(x.b)}, ${day(x.p.ts?.slice(0, 10))}`;
                return h(
                  'button',
                  { type: 'button', onclick: () => open(x.p, x.at), 'aria-label': `Street photo, taken ${words}` },
                  x.thumb &&
                    h('img', {
                      src: x.thumb,
                      alt: '',
                      loading: 'lazy',
                      referrerpolicy: 'no-referrer',
                      onerror: e => e.target.replaceWith(h('em', 'This small picture did not arrive.')),
                    }),
                  h('span', words),
                );
              }),
            ),
        );
      };
    return [h('h3', 'Photos from the street'), btn('Look for photos that show this spot', look, 'sm'), o];
  }
  /** A press on a dot of the layer opens its photo; one on a line asks the reader to come closer. */
  function hit(pt) {
    const map = X.map();
    if (!on || !map.getLayer('streetdots')) return false;
    const f = map.queryRenderedFeatures(
      [
        [pt.x - 8, pt.y - 8],
        [pt.x + 8, pt.y + 8],
      ],
      { layers: ['streetdots'] },
    )[0];
    if (f) open(f.properties, f.geometry.coordinates);
    return !!f;
  }
  return { bar: h('div', { class: 'row' }, button, said), near, hit };
}
