// Names written by many hands: makers of equipment, and countries inside a headline.
import { fold } from '../core/dom.js';

/* The same company under its older, shorter or longer names. */
const MAKERS = [
  [/^(flock\b|floc$|flow safety)/, 'Flock Safety'],
  [/^axis\b/, 'Axis Communications'],
  [/^(axon|taser)\b/, 'Axon'],
  [/^mor?toroll?a\b/, 'Motorola Solutions'],
  [/^vigilant\b/, 'Vigilant Solutions'],
  [/hikvision/, 'Hikvision'],
  [/dahua\b/, 'Dahua'],
  [/^verkada\b/, 'Verkada'],
  [/^gene?tech?\b/, 'Genetec'],
  [/^(leonardo|elsag|selex)\b/, 'Leonardo (ELSAG)'],
  [/^avigilon\b/, 'Avigilon'],
  [/^bosch\b/, 'Bosch'],
  [/^(hanwha|samsung|wisenet)\b/, 'Hanwha'],
  [/^ekin\b/, 'Ekin'],
  [/^mav\b/, 'MAV Systems'],
  [/^(rekore?|rekoe|openalpr)\b/, 'Rekor'],
  [/^neology\b/, 'Neology'],
  [/^ubicquia\b/, 'Ubicquia'],
  [/^(li[nv]e ?view technolog(ies|ie|y)|lvt)\b/, 'LiveView Technologies'],
  [/^(shot ?spotter|soundthinking)\b/, 'SoundThinking (ShotSpotter)'],
  [/\buniview\b/, 'Uniview'],
  [/^red ?speed\b/, 'RedSpeed'],
  [/^jenoptik\b/, 'Jenoptik'],
  [/^kapsch\b/, 'Kapsch'],
  [/^(platesmart|cyclops ?tech\w*)\b/, 'PlateSmart'],
  [/^(raytheon|rtx)\b/, 'RTX (Raytheon)'],
  [/^insight( lpr)?$/, 'Insight LPR'],
  [/^clearview\b/, 'Clearview AI'],
  [/^mobit?oti?x\b|^mobitix\b/, 'Mobotix'],
  [/^tatt?ill?e\b/, 'Tattile'],
  [/^pac(ke)?talk\b|^pacetalk\b/, 'Packetalk'],
  [/^pelco\b/, 'Pelco'],
  [/^ndi recognition\b/, 'NDI Recognition Systems'],
  [/^turing\b/, 'Turing'],
  [/^trans ?core\b/, 'TransCore'],
  [/^costar\b/, 'CoStar Video Systems'],
  [/^(ubiquiti|unifi)\b/, 'Ubiquiti'],
  [/^verra mobility\b/, 'Verra Mobility'],
  [/^(sensys|gatso)\b/, 'Sensys Gatso'],
  [/^vitronic\b/, 'Vitronic'],
  [/^(adaptive recognition|arh)\b/, 'Adaptive Recognition'],
  [/^redflex\b/, 'Redflex'],
  [/^epic io\b/, 'EPIC iO'],
  [
    /^(flir|siemens|sony|panasonic|honeywell|vivotek|geovision|milesight|reolink|arecont|acti|lorex|swann|eufy|kedacom|macq|iteris|miovision|perceptics|idemia|conduent|truvelo|sick|survision|wavetronix|reconyx|linovision|viewtron|montavue|wcctv|altumint|acusensus|skycop|sensen|novoaglobal)\b/,
    null,
  ],
  [/^(cisco|meraki)\b/, 'Cisco Meraki'],
  [/^(tyco|american dynamics|johnson controls)\b/, 'Johnson Controls (Tyco)'],
];
const LEGAL = /[\s,]+(incorporated|inc|llc|l\.l\.c|ltd|limited|corp|corporation|gmbh|plc|s\.?p\.?a|b\.?v|a\.?b)\.?$/i;
const NOBODY =
  /^(unknown|unk|none|n\/?a|not recorded|not specified|unspecified|other|yes|no|\?+|-+|unkn|unkown|generic|(wikidata=)?q\d+)$/;
/** One spelling for each maker: "Flock", "Flock Group Inc." and "Flock Safety" are the same firm. '' when nobody is named. */
export function maker(name) {
  const s = String(name ?? '')
      .replace(/\s+/g, ' ')
      .trim(),
    f = fold(s);
  if (!f || NOBODY.test(f)) return '';
  return MAKERS.find(([re]) => re.test(f))?.[1] || s.replace(LEGAL, '').trim() || s;
}
/** Whether a name that maker() gave is a firm known here, and not whatever somebody typed. */
export const knownMaker = name => MAKERS.some(([re, as]) => (as ? as === name : re.test(fold(name))));
export const SEVERAL = 3, // as often an unknown one must be there to count as a maker
  OTHER = 'Other';
/** What two spellings of one name have in common: capitals, accents and dots do not make another name. */
export const nameKey = s => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ');
/** Who runs something: "Polk County Sheriff", "… Sheriff's Office" and "… Sheriffs Dept" are one, and so are a town's "PD" and "Police". */
export const runKey = s =>
  nameKey(s.replace(/['’]/g, ''))
    .replace(/\bsheriffs?( (office|department|dept|division))?\b/, 'sheriff')
    .replace(/\b(police( (department|dept|division|bureau|force|service))?|pd)\b/, 'police')
    .trim();
/**
 * Counts names, most common first. Capitals, accents and dots do not split a name: the commonest spelling is shown. as(name): what
 * two spellings of one name have in common, when that is more than those.
 */
export function countNames(rows, f, blank = '', as = nameKey) {
  const m = new Map();
  for (const r of rows) {
    const s = f(r) || blank;
    if (!s) continue;
    const k = as(s);
    let e = m.get(k);
    if (!e) m.set(k, (e = { n: 0, as: new Map() }));
    e.n++;
    e.as.set(s, (e.as.get(s) || 0) + 1);
  }
  // the group of all others comes last, however large it is
  return [...m.values()]
    .map(e => [[...e.as].sort((a, b) => b[1] - a[1])[0][0], e.n])
    .sort((a, b) => (a[0] === OTHER) - (b[0] === OTHER) || b[1] - a[1]);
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
  'great britain': 'GB',
  'northern ireland': 'GB',
  'niger delta': 'NG',
  'niger state': 'NG',
};
/* Names with a country's name inside that mean another place, or an illness. */
const NOT = [
  'sudan virus',
  'sudan ebolavirus',
  'crimean congo',
  'guinea worm',
  'south georgia',
  'gulf of mexico',
  'gulf of guinea',
  'new mexico',
  'new jersey',
];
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
      .concat(NOT.map(k => [k]))
      .sort((a, b) => b[0].length - a[0].length);
  }
  let t = ` ${plain(text)} `;
  const out = [];
  for (const [k, c] of sorted) {
    const i = t.indexOf(` ${k} `);
    if (i < 0) continue;
    t = t.replaceAll(` ${k} `, ` ${'_'.repeat(k.length)} `);
    if (c && !out.some(o => o[1] === c)) out.push([i, c]);
  }
  return out.sort((a, b) => a[0] - b[0]).map(o => o[1]);
}
/** A name for the middle of a sentence: "Live traffic cameras" becomes "live traffic cameras", "UN aid plans" stays. */
export const lower = s => (/^(\p{Lu}{2}|Flock\b|Red Cross\b)/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
