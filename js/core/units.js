// Kilometres or miles, Celsius or Fahrenheit: one choice for the whole app, made in Settings. Sums are always done in metric;
// only what is shown goes through here. Space (Astro) stays in kilometres, light years and the like.
import { get, put } from './store.js';
import { num } from './dom.js';

export const imperial = () => get('units') === 'us';
export function setUnits(us) {
  put('units', us ? 'us' : undefined);
  dispatchEvent(new Event('hb:units')); // screens that show lengths draw themselves again
}
const round = (n, d) => num(d == null ? (Math.abs(n) < 10 ? Math.round(n * 10) / 10 : Math.round(n)) : +n.toFixed(d));
/** A distance given in km: "350 m", "12 km", "1,100 ft", "7.5 mi". digits: as many decimals, else chosen by size. */
export const dist = (km, digits) => {
  if (imperial()) {
    const mi = km / 1.609344;
    return Math.abs(mi) < 0.2 ? `${num(Math.round(km * 3280.84))} ft` : `${round(mi, digits)} mi`;
  }
  return Math.abs(km) < 1 ? `${num(Math.round(km * 1000))} m` : `${round(km, digits)} km`;
};
/** A height or depth given in metres. */
export const height = m => (imperial() ? `${num(Math.round(m * 3.28084))} ft` : `${num(Math.round(m))} m`);
/** A speed given in km/h. */
export const speed = kmh => (imperial() ? `${round(kmh / 1.609344, 0)} mph` : `${round(kmh, 0)} km/h`);
/** A temperature given in °C. */
export const temp = (c, digits = 0) => (imperial() ? `${round(c * 1.8 + 32, digits)} °F` : `${round(c, digits)} °C`);
/** An area given in km². */
export const area = km2 =>
  imperial()
    ? km2 < 2.59
      ? `${round(km2 * 247.105)} acres`
      : `${round(km2 / 2.589988)} sq mi`
    : km2 < 0.1
      ? `${num(Math.round(km2 * 1e6))} m²`
      : `${round(km2)} km²`;
