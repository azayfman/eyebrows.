// The place the reader is looking at, carried from one part of the app to the next: search Chicago on the map, and Crime,
// Cameras, the Night sky and Geoint can start there. It stays on this device.
import { get, put } from './store.js';

const FRESH = 12 * 36e5; // a place from yesterday is no longer "here"
/* Every place has a name, because the other parts write it on their buttons. One that came without is called by its position. */
const named = p =>
  Number.isFinite(p?.lat) && Number.isFinite(p.lon) ? { ...p, name: p.name || `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}` } : null;
let now = named(get('here'));
const heard = new Set();
/**
 * The place, or null: { lat, lon, name, at, by, own }. name is never empty. by names the part that set it. own: it is where the
 * reader is, which never goes into an address and to nobody outside before a button is pressed for it.
 */
export const here = () => (now && Date.now() - now.at < FRESH ? now : null);
/**
 * Sets it. Call this only for something the reader did (searched a place, chose one, pressed Near me), never for something
 * the app did by itself. by: 'map', 'crime', 'cams', 'astro', 'geoint' …
 */
export function goHere({ lat, lon, name, own }, by) {
  if (!Number.isFinite(+lat) || !Number.isFinite(+lon)) return;
  now = named({ lat: +lat, lon: +lon, name, at: Date.now(), by, ...(own && { own: true }) });
  put('here', now);
  for (const f of heard) f(now);
}
/** "your location", "your pin 12 km from Oslo" and "the middle of the map" are right now, but a case that is read next year needs the position instead. */
export const fleeting = name => /^(your (location|pin)|the (middle of the map|place in the address))\b/.test(name);
/**
 * f(place) runs on every change. Gives a function that stops it. Screens are built once and kept, so do not stop listening because
 * yours is out of the page: when it comes back, it has to offer what was chosen meanwhile. Only load or move things while it is
 * on screen; the event hb:shown tells when it is there again.
 */
export const onHere = f => {
  heard.add(f);
  return () => heard.delete(f);
};
