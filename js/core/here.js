// The place the reader is looking at, carried from one part of the app to the next: search Chicago on the map, and Crime,
// Cameras, the Night sky and Geoint can start there. It stays on this device.
import { get, put } from './store.js';

const FRESH = 12 * 36e5; // a place from yesterday is no longer "here"
let now = get('here');
const heard = new Set();
/**
 * The place, or null: { lat, lon, name, at, by, own }. by names the part that set it. own: it is where the reader is, which never
 * goes into an address and to nobody outside before a button is pressed for it.
 */
export const here = () => (now && Date.now() - now.at < FRESH ? now : null);
/**
 * Sets it. Call this only for something the reader did (searched a place, chose one, pressed Near me), never for something
 * the app did by itself. by: 'map', 'crime', 'cams', 'astro', 'geoint' …
 */
export function goHere({ lat, lon, name, own }, by) {
  if (!Number.isFinite(+lat) || !Number.isFinite(+lon)) return;
  now = { lat: +lat, lon: +lon, name: name || '', at: Date.now(), by, ...(own && { own: true }) };
  put('here', now);
  for (const f of heard) f(now);
}
/**
 * f(place) runs on every change. Gives a function that stops it. Screens are built once and kept, so do not stop listening because
 * yours is out of the page: when it comes back, it has to offer what was chosen meanwhile. Only load or move things while it is
 * on screen; the event hb:shown tells when it is there again.
 */
export const onHere = f => {
  heard.add(f);
  return () => heard.delete(f);
};
