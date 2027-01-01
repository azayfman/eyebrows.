// Where a ship says it goes. Crews type the UN's code for a port ("SEVVK"), often two with an arrow between them, or plain words.
import { regionName } from '../core/dom.js';
import { get } from '../core/net.js';

let known; // the list once it was read, so that a ship which is pressed again has its port at once
/** The places behind the codes, for the whole world: from the same authority that hears the ships. About half a megabyte, so only when needed. */
export const harbours = () =>
  (known ||= get('https://meri.digitraffic.fi/api/port-call/v1/ports', { src: 'Digitraffic (ports)', ttl: 30 * 864e5 })
    .then(j => {
      const l = new Map(j.ssnLocations.features.map(f => [f.locode, f.properties.locationName]));
      known.names = new Set([...l.values()].map(n => n.toUpperCase()));
      return (known.list = l);
    })
    .catch(e => {
      known = null;
      throw e;
    }));

/* "Saint Petersburg (ex Leningrad)" */
const place = (code, name) => `${name.replace(/ \(ex .*\)$/, '')}, ${regionName(code.slice(0, 2))}`;
const CODE = /^([A-Z]{2})[ _]?([A-Z2-9]{3})(?![A-Z0-9])(.*)$/;
/* what stands behind the code: "VIA NOK" is the canal through the north of Germany */
const rest = t => {
  t = t.replace(/^[\s,/-]+/, '').toLowerCase();
  return t && (t.startsWith('via ') ? ', ' : ' ') + t.replace(/\bvia nok\b/, 'via the Kiel Canal');
};
/** "SEVVK" as "Vastervik, Sweden"; nothing if there is no code in it, or as long as the list was not read. */
export function portName(text) {
  const { list, names } = known || {};
  if (!list || !text) return '';
  let found = 0;
  const both = /<[-=\s]*>/.test(text),
    l = text
      .toUpperCase()
      .split(/\s*(?:<[-=\s]*>|[-=]*>+)\s*/)
      .filter(Boolean)
      .map(s => {
        const [, land, port, more] = s.match(CODE) || [],
          name = land && !names.has(s) && list.get(land + port);
        if (!name) return s;
        found++;
        return place(land, name) + rest(more);
      });
  if (!found) return '';
  return both ? l.join(' and ') : l.length === 2 ? `${l[1]}, from ${l[0]}` : l.join(', then ');
}
