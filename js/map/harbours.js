// Where a ship says it goes. Crews type the UN's code for a port ("SEVVK"), often several with arrows or hyphens between them, or words.
import { regionName } from '../core/dom.js';
import { get } from '../core/net.js';

let known; // the list once it was read, so that a ship which is pressed again has its port at once
/** The places behind the codes, for the whole world: from the same authority that hears the ships. About half a megabyte, so only when needed. */
export const harbours = () =>
  (known ||= get('https://meri.digitraffic.fi/api/port-call/v1/ports', { src: 'Digitraffic (ports)', ttl: 30 * 864e5 })
    .then(j => {
      const l = new Map(j.ssnLocations.features.map(f => [f.locode, f.properties.locationName]));
      // "Helsinki (Helsingfors)" is found by "HELSINKI" too
      known.names = new Map([0, 1].flatMap(k => [...l.values()].map(n => [(k ? n : n.replace(/ \(.*/, '')).toUpperCase(), n])));
      return (known.list = l);
    })
    .catch(e => {
      known = null;
      throw e;
    }));

/* "Saint Petersburg (ex Leningrad)" */
const place = (code, name) => `${name.replace(/ \(ex .*\)$/, '')}, ${regionName(code.slice(0, 2))}`;
const CODE = /^([A-Z]{2})[ _]?([A-Z2-9]{3})(?![A-Z0-9])(.*)$/,
  ARROW = /\s*[-=]*[<>][-=<>\s]*/,
  /* what may stand between two ports besides arrows: only a hyphen says that the ship goes from one to the other */
  MARK = /(\s*(?:[-\u2013/,&+;]\s*)+)/,
  /* words about the voyage, not about a place */
  PLAIN =
    /^(for|to|and|or|orders?|escort|tugs?|pilots?|area|roads?|anchorage|works?|working|route|ferry|harbour|towage|assist(ance)?)$/i;
/* The rest as the crew typed it. Only what is known for sure gets small letters, so that no code ends as a word. */
const told = t =>
  t
    .split(' ')
    .map(w => (PLAIN.test(w) ? w.toLowerCase() : w))
    .join(' ');
/** One side of an arrow: "SESTO-FILAN-FITKU", "FIPRV, ESCORT TUG", "EETLL FOR ORDERS". { text, n: codes that were read, road: a way between ports } */
function side(text, { list, names }) {
  const parts = []; // { t: words, port, by: the mark before it }
  let land,
    n = 0;
  const way = t =>
    names.get(t) ||
    t
      .split(' ')
      .map(w => (w === 'NOK' ? 'the Kiel Canal' : PLAIN.test(w) ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase()))
      .join(' ');
  const take = (t, by) => {
    const [, two, three, more] = (!names.has(t) && t.match(CODE)) || [],
      name = two && list.get(two + three);
    if (name) {
      n++;
      land = two;
      parts.push({ t: place(two, name), port: true, by });
      if (more.trim()) take(more.trim(), ' ');
    } else if (land && (t === land || t === regionName(land).toUpperCase())) {
      // "RULED-RUSSIA": the country is there already
    } else if (t.startsWith('VIA ')) parts.push({ t: 'via ' + way(t.slice(4)), by: ' ' });
    else if (names.has(t)) parts.push({ t: names.get(t), port: true, by });
    else if (parts.length && !parts.at(-1).port) parts.at(-1).t += by + told(t);
    else parts.push({ t: told(t), by });
  };
  text.split(MARK).forEach((t, i, l) => i % 2 || !t || take(t, i ? l[i - 1] : ''));
  const ports = parts.length > 1 && parts.every(p => p.port),
    road = ports && parts.slice(1).every(p => /[-\u2013]/.test(p.by));
  return {
    n,
    road,
    text: ports
      ? parts.map(p => p.t).join(' and ')
      : parts.map((p, i) => (!i ? p.t : (/^ $|,/.test(p.by) ? ', ' : ` ${p.by.trim()} `) + p.t)).join(''),
  };
}
/** "SEVVK" as "Vastervik, Sweden"; nothing if there is no code in it, or as long as the list was not read. */
export function portName(text) {
  if (!known?.list || !text) return '';
  const sides = text
      .toUpperCase()
      .replace(/[\s_]+/g, ' ')
      .trim()
      .split(ARROW)
      .filter(Boolean)
      .map(s => side(s, known)),
    l = sides.map(s => s.text);
  if (!sides.some(s => s.n)) return '';
  // there and back, or nobody knows in which direction it sails now
  if (/</.test(text) || (l.length === 1 && sides[0].road))
    return l.length > 1 || sides[0].road ? `between ${l.join(' and ')}` : l[0];
  return l.length === 2 ? `${l[1]}, from ${l[0]}` : l.join(', then ');
}
