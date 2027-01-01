// Photos taken along streets and shared by people and towns on Panoramax. Its own map tiles say where they are.
import { get } from '../core/net.js';
import { h, set, btn, link, day } from '../core/dom.js';
import { compass } from '../core/geo.js';
import { height } from '../core/units.js';
import { LAYERS, live } from './layers.js';

const API = 'https://api.panoramax.xyz/api/',
  NEAR = 15.5, // each photo from this zoom on, the streets that have some before
  round = p => p.type === 'equirectangular',
  file = (id, size) => `${API}pictures/${id}/${size}.jpg`; // sends the browser on to whoever keeps the photo
const LICENCE = { 'etalab-2.0': 'Licence Ouverte 2.0', 'CC-BY-SA-4.0': 'CC BY-SA 4.0' };

export function streetPhotos() {
  const seen = new Map(), // what was under the pointer: the tiles are the only list there is
    [flat, all] = LAYERS.photos.key.map(k => k[0]);
  return {
    type: 'tiles',
    tiles: [API + 'map/{z}/{x}/{y}.mvt'],
    minzoom: 11,
    maxzoom: 15,
    near: NEAR,
    lines: 'sequences',
    dots: 'pictures',
    color: ['match', ['get', 'type'], 'equirectangular', all, flat],
    order: ['to-number', ['concat', ['slice', ['get', 'ts'], 0, 4], ['slice', ['get', 'ts'], 5, 7]], 0], // the newest on top
    whole: true,
    text: 'on',
    take: f => {
      seen.set(f.properties.id, { p: f.properties, at: f.geometry.type === 'Point' ? f.geometry.coordinates : null });
      return f.properties.id;
    },
    spot: id => seen.get(id).at,
    get: id => (seen.get(id).at ? photo : street)(seen.get(id).p),
    ...live('Panoramax', 'https://panoramax.fr/'),
    attribution: 'Street photos: <a href="https://panoramax.fr/" target="_blank" rel="noopener">Panoramax</a>',
  };
}
const kind = p => (round(p) ? '360° photo' : 'Street photo');
const street = p => ({
  title: round(p) ? '360° photos along this street' : 'Photos along this street',
  sub: 'Taken ' + day(p.date),
  kind: 'Street photos',
  brief: 'Taken ' + day(p.date),
  zoomTo: 17,
  facts: [
    ['Taken', day(p.date)],
    ['Camera', p.model],
  ],
  text: 'Move closer to see each photo.',
});
/** What there is to say about one photo. p: its properties, as the map tiles have them. */
export const photo = p => ({
  title: kind(p),
  sub: 'Taken ' + day(p.ts?.slice(0, 10)),
  kind: kind(p),
  brief: 'Taken ' + day(p.ts?.slice(0, 10)),
  own: () => show(p),
  facts: [
    ['Taken', day(p.ts?.slice(0, 10))],
    ['Looks towards', round(p) || p.heading == null ? '' : `${compass(p.heading)} (${p.heading}°)`],
    ['Camera', p.model],
    ['Accuracy', p.gps_accuracy ? `Within about ${height(p.gps_accuracy)}, as the camera saw it` : ''],
  ],
  links: [
    [round(p) ? 'Look around in it on its own page' : 'Its own page', 'https://explore.panoramax.fr/?focus=pic&pic=' + p.id],
    ['Open the large photo', file(p.id, 'sd')],
  ],
});

/** The photo itself, with who took it. */
function show(p) {
  const img = h('img', { class: 'camimg', src: file(p.id, 'thumb'), alt: kind(p), referrerpolicy: 'no-referrer' }),
    stage = h('div', img),
    said = h('p', { class: 'fine' }, 'Loading the photo…'),
    by = h('p', { class: 'fine' }, 'Looking up who took it…');
  let gone = false;
  img.onload = () => (said.textContent = round(p) ? 'Only the part ahead of a photo that shows everything around.' : '');
  img.onerror = () => {
    gone = true;
    img.hidden = true;
    said.textContent = 'The photo did not load. Its own page may still show it.';
    said.classList.add('err');
  };
  const wide = () => {
    const big = h('img', { src: file(p.id, 'sd'), alt: 'The whole 360° photo, laid out flat', referrerpolicy: 'no-referrer' }),
      strip = h(
        'div',
        { class: 'pano', tabindex: 0, role: 'group', 'aria-label': 'The whole 360° photo. The arrow keys move it.' },
        big,
      );
    said.textContent = 'Loading the whole photo…';
    big.onload = () => {
      strip.scrollLeft = (strip.scrollWidth - strip.clientWidth) / 2; // the way ahead is in the middle
      said.textContent = 'Everything around, laid out flat, so straight lines look bent. Slide it sideways.';
    };
    big.onerror = () => {
      set(stage, img, more);
      said.textContent = 'The whole photo did not load. Its own page may still show it.';
    };
    set(stage, strip);
  };
  const more = round(p) && btn('Show everything around', wide, 'sm');
  if (more) stage.append(more);
  get(`${API}search?ids=${encodeURIComponent(p.id)}`, { src: 'Panoramax', ttl: 864e5 })
    .then(j => {
      const f = j.features?.[0];
      if (!f) return set(by, gone ? 'Its owner has taken it away.' : 'Who took it is not known.');
      const l = f.links?.find(x => x.rel === 'license')?.href,
        name = LICENCE[f.properties.license] || f.properties.license;
      set(
        by,
        `Photo by ${f.providers?.[0]?.name || 'somebody who gave no name'}, Panoramax. Licence: `,
        l ? link(name, l) : name || 'not given',
        '.',
      );
    })
    .catch(() => set(by, 'Who took it did not load. It is on the photo’s own page.'));
  return h('div', { class: 'cam' }, stage, said, by);
}
