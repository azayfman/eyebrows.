// Lengths in Astro and in the Universe, as people say them. Sums are done in kilometres everywhere; only what is shown goes through here.
// The reader chooses kilometres or miles in Settings (core/units.js). Nobody has to know what an AU is: the lines of the Universe do
// without it, and where astronomers use it, the kilometres stand beside it.
import { imperial } from '../core/units.js';

const AU = 149597870.7, // km
  LY = 9460730472580.8,
  C = 299792.458, // km a second
  MILE = 1.609344,
  FOOT = 0.0003048,
  big = v => v.toLocaleString('en-US'),
  /** So many digits and no more: 7,479,894 is 7,480,000. */
  few = (v, digits = 3) => ((v = +v.toPrecision(digits)), v >= 100 ? big(Math.round(v)) : String(v)),
  /** 7480000 is "7.48 million". */
  worded = (v, digits) => {
    v = +v.toPrecision(digits);
    const [n, word] = [
      [1e12, ' trillion'],
      [1e9, ' billion'],
      [1e6, ' million'],
    ].find(([n]) => v >= n) || [1, ''];
    return few(v / n, digits) + word;
  };

/** A distance in words, without AU: "19,134 km", "137 million km", "4.25 light years", or in miles. */
export function say(km) {
  if (km >= 0.1 * LY) {
    const ly = km / LY,
      t = ly < 1e6 ? (ly >= 100 ? big(Math.round(ly)) : few(ly)) : worded(ly, 3);
    return `${t} ${t === '1' ? 'light year' : 'light years'}`;
  }
  const us = imperial(),
    v = us ? km / MILE : km,
    near = v < (us ? 0.19999 : 1);
  if (near) return us ? `${few(km / FOOT)} ft` : `${few(km * 1000)} m`;
  const t = v < 1e6 ? (v >= 100 ? big(Math.round(v)) : few(v)) : worded(v, 3);
  return t + (us ? (t === '1' ? ' mile' : ' miles') : ' km');
}
/** The next round length below this one, round in the unit that say() will use for it. */
export function round(km) {
  const us = imperial(),
    unit = km >= 0.1 * LY ? LY : us ? (km < 0.2 * MILE ? FOOT : MILE) : km < 1 ? 0.001 : 1,
    v = km / unit,
    p = 10 ** Math.floor(Math.log10(v) + 1e-9);
  return p * (v / p >= 5 ? 5 : v / p >= 2 ? 2 : 1) * unit;
}
/** How long light is on its way: "7.6 minutes". */
export function lightTime(km) {
  const s = km / C;
  return s < 90
    ? `${few(s, 2)} seconds`
    : s < 5400
      ? `${few(s / 60, 2)} minutes`
      : s < 172800
        ? `${few(s / 3600, 2)} hours`
        : `${few(s / 86400, 2)} days`;
}

const N = '[−-]?\\d[\\d,]*(?:\\.\\d+)?',
  value = t => +t.replace('−', '-').replace(/,/g, ''),
  /** How many digits of a number mean something. */
  exact = t => {
    const d = t.replace(/[^\d.]/g, '').replace(/^0+(?=\d)/, '');
    return (d.includes('.') ? d.replace('.', '').replace(/^0+/, '') : d.replace(/0+$/, '')).length;
  },
  WORD = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 },
  // "5 km", "from 1,000 to 12,000 km", "18 billion km", "7.7 km a second"
  KM = new RegExp(
    `(?:(${N})( to | and | or |–))?(${N})(?: (thousand|million|billion|trillion))? (km|kilometres?)(?![²³\\w])(/s|/h)?`,
    'g',
  ),
  M = new RegExp(`(?:(${N})( to | and | or |–))?(${N}) (m|metres?)(?![²³\\w/])`, 'g'),
  C_ = new RegExp(`(?:(${N})( to | and | or ))?(${N}) ?°C`, 'g');
/** A text with the lengths and temperatures in miles, feet and Fahrenheit when the reader wants that, and otherwise as it is. */
export function local(text) {
  if (!imperial() || typeof text !== 'string') return text;
  // "about 2,300" stays about, and 8,849 stays exact
  const turn = (t, f, n = 1) => worded(value(t) * n * f, exact(t) > 2 ? exact(t) + 1 : 2),
    pair = (f, unit) => (_, a, mid, b, word) => {
      const n = WORD[word] || 1;
      return `${a ? turn(a, f, n) + mid : ''}${turn(b, f, n)} ${unit}`;
    },
    heat = t => `${Math.round(value(t) * 1.8 + 32)}`.replace('-', '−');
  return text
    .replace(KM, (...m) => pair(1 / MILE, 'miles')(...m) + ({ '/s': ' a second', '/h': ' an hour' }[m[6]] || ''))
    .replace(M, (_, a, mid, b) => pair(0.001 / FOOT, 'ft')(_, a, mid, b))
    .replace(C_, (_, a, mid, b) => `${a ? heat(a) + mid : ''}${heat(b)} °F`);
}
const ONE_AU = /(\d[\d,]*(?:\.\d+)?) AU(?! \()/g;
/** A text with the kilometres or miles beside every AU, and the time that light needs for it. */
export const plain = (text, light) =>
  local(
    text.replace(ONE_AU, (t, n) => {
      const km = value(n) * AU;
      return `${t} (${worded(km, Math.min(3, Math.max(2, exact(n))))} km${light ? `, light takes ${lightTime(km)}` : ''})`;
    }),
  );
/** The rows of a list of facts, [name, text] each, as the reader wants them. How far a thing is away also says how long light is on its way. */
export function told(rows) {
  const timed = rows.some(r => r && /light takes|radio/i.test(r[0] + ' ' + r[1]));
  return rows.map(r =>
    r && typeof r[1] === 'string'
      ? [r[0], plain(r[1], !timed && /^(Distance|From)\b/.test(r[0]) && /^[\d.,]+ AU/.test(r[1])), ...r.slice(2)]
      : r,
  );
}
