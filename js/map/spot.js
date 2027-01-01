// What the map tells about a place, beside its name: Sun, weather and clock, when the photo was taken, and what the app knows near it.
import { h, set, btn, num, spinner } from '../core/dom.js';
import { sun } from '../core/geo.js';
import { frugal } from '../core/saver.js';
import { dist, speed, temp } from '../core/units.js';
import { get } from '../core/net.js';
import { LAYERS, swatch } from './layers.js';

/** How the Sun stands there now. */
export const sunWords = (lat, lon) => {
  const { alt } = sun(Date.now(), lat, lon);
  return alt > 0 ? `Up, ${alt.toFixed(0)}° high` : alt > -6 ? 'Twilight' : 'Night';
};
/** Weather and clock of a place as lines for its card. Only the area goes to the weather service, good to about a kilometre. */
export async function weatherOf(lat, lon) {
  const w = await get(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,wind_speed_10m,weather_code,precipitation&timezone=auto`,
    { src: 'Open-Meteo', ttl: 9e5 },
  ).catch(e => ({ why: e.message }));
  return w?.current
    ? [
        ['Weather', `${temp(w.current.temperature_2m, 1)}, wind ${speed(w.current.wind_speed_10m)}`],
        ['Local time', new Date(Date.now() + w.utc_offset_seconds * 1e3).toISOString().slice(11, 16)],
      ]
    : [['Weather', `Did not load${w?.why ? `: ${w.why}` : ''}`]];
}

/* ---- the photo ---- */
const CLOSE = 9.5; // from further away the map shows a mosaic of many days, whose date says nothing
let newest = null; // the newest version of the photo of the world, which is the one on the map
/** Whether the photo on the map has a date worth telling from this close. */
export const hasDate = zoom => zoom >= CLOSE;
/** When the photo that the map shows of a spot was taken, in a sentence. */
export async function photoWords(lat, lon, zoom) {
  const { versions, takenAt, takenWords } = await import('../inv/geosat.js');
  newest ||= versions().catch(e => {
    newest = null;
    throw e;
  });
  return takenWords(await takenAt((await newest)[0], +lat.toFixed(4), +lon.toFixed(4), zoom)).replace(/\.$/, '');
}

/* ---- what is near ---- */
/* What is looked for near a place, in this order. What only says something about a whole country, or needs a question to a server of
   its own, is left to "Around a place" in Investigate. */
const WANTED = ['crime', 'crimelive', 'storms', 'warneu', 'gdacs', 'quakes', 'fires', 'cams', 'views', 'alpr', 'delays', 'nofly', 'harm', 'gdelt', 'rad', 'volc']; // prettier-ignore
const ASKS = ['crime', 'crimelive']; // these go to the police or city of that place
/* Warnings come country by country, so only the list that can hold something for the place is fetched. */
const covers = (id, { lat, lon }) =>
  id === 'storms'
    ? (lat > 17 && lat < 72 && lon > -180 && lon < -64) || (lat > 12 && lat < 21 && lon > 143) // with Hawaii, Puerto Rico and Guam
    : id !== 'warneu' || (lat > 27 && lat < 72 && lon > -32 && lon < 46);
/**
 * The part of the card that lists what is near: one line for each layer that holds something, which shows it on the map.
 * place: { lat, lon, name, own }. auto: looks at once, unless data should be saved; otherwise a button does. show(row): puts it on
 * the map, or takes it off. isOn(id): whether the layer is on the map. Gives { el, stop, again }.
 */
export function nearHere(place, { auto, show, isOn }) {
  const el = h('div', { class: 'atspot nearhere' }),
    stop = new AbortController(),
    rows = [];
  let busy = false;
  const draw = () => {
    const l = WANTED.map(id => rows.find(r => r.id === id)).filter(r => r?.n),
      none = rows.filter(r => !r.err && !r.n && !r.none).map(r => r.name),
      silent = rows.some(r => r.none), // nobody publishes crimes there
      bad = rows.filter(r => r.err).map(r => r.name);
    set(
      el,
      h('h3', 'Near here'),
      l.map(r =>
        h(
          'button',
          {
            type: 'button',
            class: 'kind near',
            'data-id': r.id,
            'aria-pressed': String(isOn(r.id)),
            title: ASKS.includes(r.id) ? 'Opens the Crime section here' : isOn(r.id) ? 'It is on the map' : 'Puts it on the map',
            onclick: () => show(r),
          },
          h('span', { class: 'dot', style: { background: swatch(LAYERS[r.id]) } }),
          h('span', { class: 'grow' }, r.name, h('span', { class: 's' }, words(r))),
          h('span', { class: 'mono' }, num(r.n) + (r.cut ? '+' : '')),
        ),
      ),
      !l.length && !busy && !bad.length && h('p', { class: 'note' }, 'Nothing that this app knows of.'),
      busy && spinner('Looking…'),
      !busy && none.length > 0 && h('p', { class: 'fine' }, `Nothing near: ${none.join(', ')}.`),
      !busy && silent && h('p', { class: 'fine' }, 'No police force that this app knows publishes crimes of this place.'),
      bad.length > 0 && h('p', { class: 'fine err' }, `Did not answer: ${bad.join(', ')}.`),
      // where the reader is goes to no police force before somebody asks for it
      place.own &&
        !busy &&
        btn('Crimes near you', () => show({ id: 'crime' }), 'sm', {
          title: 'Opens the Crime section, which asks for your area',
        }),
    );
  };
  const words = r => {
    const k = r.nearK ?? r.near[0]?.k,
      close = k == null ? '' : k < 0.05 ? 'right here' : `the nearest ${dist(k)} away`;
    return [r.span, r.km ? `within ${dist(r.km)}` : 'at this place', r.id === 'crime' ? '' : close].filter(Boolean).join(', ');
  };
  async function go() {
    busy = true;
    draw();
    try {
      const { look } = await import('../inv/around.js');
      const ids = WANTED.filter(id => covers(id, place) && !(place.own && ASKS.includes(id)));
      await look(place, {
        ids,
        signal: stop.signal,
        tell: r => {
          rows.push(r);
          draw();
        },
      });
    } catch (e) {
      if (stop.signal.aborted) return;
      console.warn('near', e);
    }
    busy = false;
    draw();
  }
  if (auto && !frugal()) go();
  else
    set(
      el,
      btn('See what is near here', go, 'sm', {
        title: 'Cameras, plate readers, earthquakes, warnings and more, with their numbers',
      }),
    );
  return { el, stop: () => stop.abort(), again: () => rows.length && draw() };
}
