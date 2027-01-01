// Kilometres or miles, Celsius or Fahrenheit: one choice for the whole app, made in Settings. Sums are always done in metric;
// only what is shown goes through here. Distances and sizes in space (Astro) stay in kilometres, light years and the like; how warm it
// is there follows the choice.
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
const WARM = /([−-]?\d[\d,]*(?:\.\d+)?)(?:( to | and )([−-]?\d[\d,]*(?:\.\d+)?))?( [mbtr]+illion)?\s°C/g,
  /** One number in °C as it is written, in °F. Large ones get no more exact than they were: "5,500" is 9,900. */
  warm = (n, large) => {
    const c = +n.replace('−', '-').replace(/,/g, ''),
      digits = n.replace(/\D/g, '');
    if (large) return String(+(c * 1.8).toPrecision(Math.max(2, digits.length)));
    const unit = Math.abs(c) < 250 || /\./.test(n) ? 1 : 10 ** Math.min(/0*$/.exec(digits)[0].length, digits.length - 2),
      f = Math.round((c * 1.8 + 32) / unit) * unit;
    return (f < 0 ? '−' : '') + num(Math.abs(f));
  };
/** A text with temperatures in it, in °F if that was chosen: "−180 to 430 °C" becomes "−292 to 810 °F". */
export const degrees = text =>
  imperial() && typeof text === 'string'
    ? text.replace(WARM, (_, a, to = '', b, large = '') => `${warm(a, large)}${to}${b ? warm(b, large) : ''}${large} °F`)
    : text;
/** Rain in millimetres. */
export const rain = mm => (imperial() ? `${+(mm / 25.4).toFixed(mm < 2 ? 2 : 1)} in` : `${mm} mm`);
/** People for the area, given for each km². */
export const dense = n => (imperial() ? `${num(Math.round(n * 2.589988))} per sq mi` : `${num(Math.round(n))} per km²`);
/** A place as its publisher words it: "144 km S of Oslo". */
export const spot = text =>
  imperial() && typeof text === 'string' ? text.replace(/^(\d+(?:\.\d+)?) ?km\b/, (_, n) => dist(+n)) : text;
/** An area given in km². digits: as many decimals, else chosen by size. */
export const area = (km2, digits) =>
  imperial()
    ? km2 < 2.59
      ? `${round(km2 * 247.105, digits)} acres`
      : `${round(km2 / 2.589988, digits)} sq mi`
    : km2 < (digits ? 1 : 0.1)
      ? `${num(Math.round(km2 * 1e6))} m²`
      : `${round(km2, digits)} km²`;
