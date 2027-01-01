// Names written by many hands: makers of equipment, and countries inside a headline.
import { fold } from '../core/dom.js';

/* The same company under its older, shorter or longer names. */
const MAKERS = [
  [/^flock\b/, 'Flock Safety'],
  [/^axis\b/, 'Axis Communications'],
  [/^(axon|taser)\b/, 'Axon'],
  [/^motorola\b/, 'Motorola Solutions'],
  [/^vigilant\b/, 'Vigilant Solutions'],
  [/hikvision/, 'Hikvision'],
  [/^dahua\b/, 'Dahua'],
  [/^verkada\b/, 'Verkada'],
  [/^genetec\b/, 'Genetec'],
  [/^(leonardo|elsag|selex)\b/, 'Leonardo (ELSAG)'],
  [/^avigilon\b/, 'Avigilon'],
  [/^bosch\b/, 'Bosch'],
  [/^hanwha\b/, 'Hanwha'],
  [/^ekin\b/, 'Ekin'],
  [/^mav\b/, 'MAV Systems'],
  [/^(rekor|openalpr)\b/, 'Rekor'],
  [/^neology\b/, 'Neology'],
  [/^ubicquia\b/, 'Ubicquia'],
  [/^(live ?view technologies|lvt)\b/, 'LiveView Technologies'],
  [/^(shot ?spotter|soundthinking)\b/, 'SoundThinking (ShotSpotter)'],
  [/^uniview\b/, 'Uniview'],
  [/^redspeed\b/, 'RedSpeed'],
  [/^jenoptik\b/, 'Jenoptik'],
  [/^kapsch\b/, 'Kapsch'],
  [/^platesmart\b/, 'PlateSmart'],
  [/^(raytheon|rtx)\b/, 'RTX (Raytheon)'],
  [/^insight lpr\b/, 'Insight LPR'],
  [/^clearview\b/, 'Clearview AI'],
];
const LEGAL = /[\s,]+(incorporated|inc|llc|l\.l\.c|ltd|limited|corp|corporation|gmbh|plc|s\.?p\.?a|b\.?v|a\.?b)\.?$/i;
const NOBODY = /^(unknown|unk|none|n\/?a|not recorded|not specified|unspecified|other|yes|no|\?+|-+)$/;
/** One spelling for each maker: "Flock", "Flock Group Inc." and "Flock Safety" are the same firm. '' when nobody is named. */
export function maker(name) {
  const s = String(name ?? '')
      .replace(/\s+/g, ' ')
      .trim(),
    f = fold(s);
  if (!f || NOBODY.test(f)) return '';
  return MAKERS.find(([re]) => re.test(f))?.[1] || s.replace(LEGAL, '').trim() || s;
}
/** Counts names, most common first. Capitals, accents and dots do not split a name: the commonest spelling is shown. */
export function countNames(rows, f, blank = '') {
  const m = new Map();
  for (const r of rows) {
    const s = f(r) || blank;
    if (!s) continue;
    const k = fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ');
    let e = m.get(k);
    if (!e) m.set(k, (e = { n: 0, as: new Map() }));
    e.n++;
    e.as.set(s, (e.as.get(s) || 0) + 1);
  }
  return [...m.values()].map(e => [[...e.as].sort((a, b) => b[1] - a[1])[0][0], e.n]).sort((a, b) => b[1] - a[1]);
}

const plain = s =>
  fold(s)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
/* Short or older names that the country list does not use itself. */
const ALSO = {
  'south korea': 'KR',
  'north korea': 'KP',
  'dr congo': 'CD',
  'cabo verde': 'CV',
  'cape verde': 'CV',
  laos: 'LA',
  brunei: 'BN',
  eswatini: 'SZ',
  gambia: 'GM',
  micronesia: 'FM',
  burma: 'MM',
  'ivory coast': 'CI',
  'sao tome': 'ST',
};
let sorted, from;
/**
 * The countries a headline names, in the order they stand in it. names: the map byCode() gives.
 * Longest names go first and only whole words count, so "Nigeria" is not also Niger, "Papua New Guinea" is not also Guinea,
 * and "Democratic Republic of the Congo" is not also the Republic of the Congo.
 */
export function countriesIn(text, names) {
  if (from !== names) {
    from = names;
    // the map also holds two and three letter codes, which are not words
    sorted = [...names, ...Object.entries(ALSO).map(([k, a2]) => [k, names.get(a2)])]
      .filter(([k, c]) => c && k.length > 3 && !/^[A-Z\d-]+$/.test(k))
      .map(([k, c]) => [plain(k), c])
      .sort((a, b) => b[0].length - a[0].length);
  }
  let t = ` ${plain(text)} `;
  const out = [];
  for (const [k, c] of sorted) {
    const i = t.indexOf(` ${k} `);
    if (i < 0) continue;
    t = t.replaceAll(` ${k} `, ` ${'_'.repeat(k.length)} `);
    if (!out.some(o => o[1] === c)) out.push([i, c]);
  }
  return out.sort((a, b) => a[0] - b[0]).map(o => o[1]);
}
/** A name for the middle of a sentence: "Live traffic cameras" becomes "live traffic cameras", "UN aid plans" stays. */
export const lower = s => (/^(\p{Lu}{2}|Flock\b|Red Cross\b)/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
