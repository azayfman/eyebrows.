import * as G from './model.js';
import { kindName, node } from './model.js';
import { readDate } from './kinds.js';
// Every date in a case, in order.
// a bare year is only a date when the name of the detail says so: “Stars: 2019” is not
const DATED =
  /\b(date|dated|born|died|founded|closed|ended|started|registered|since|from|until|first|last|created|expires|changed|published|seen|archived|incorporated|year|used|updated)\b/i;
const START = /^(\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d)?|\d{1,2} \p{L}{3,9}\.? \d{4}(?:,? \d\d:\d\d)?|\p{L}{3,9}\.? \d{1,2}, \d{4})/u;
const small = k => k[0].toLowerCase() + k.slice(1);
function dateIn(key, value) {
  const s = String(value).trim(),
    whole = readDate(s);
  if (whole) return whole.iso.length > 4 || DATED.test(key) ? whole : null;
  const m = START.exec(s);
  return m && readDate(m[0].replace('Sept ', 'Sep '));
}
/** [{ at, iso, what, n: item, own: whether it is an event the person entered }], oldest first. */
export function events(c = G.M.c) {
  const out = [];
  for (const n of c.nodes) {
    const own = n.kind === 'event' && n.by === 'You';
    let any = false;
    for (const [k, v] of Object.entries(n.facts)) {
      const d = dateIn(k, v);
      if (!d) continue;
      any = true;
      const main = n.kind === 'event' && k === 'Date',
        t = ['url', 'document'].includes(n.kind) ? n.facts.Title || n.label : n.label;
      out.push({
        ...d,
        what: main || k === 'Date' ? t : `${t}: ${small(k)}`,
        n,
        own: own && k === 'Date',
        kind: kindName(n.kind),
      });
    }
    if (own && !any) out.push({ at: null, iso: '', what: n.label, n, own: true, kind: 'Event' });
  }
  for (const e of c.edges)
    for (const [k, v] of Object.entries(e.facts || {})) {
      const d = dateIn(k, v),
        a = node(e.a),
        b = node(e.b);
      if (d && a && b) out.push({ ...d, what: `${a.label} ${e.label} ${b.label}: ${small(k)}`, n: a, kind: 'Link' });
    }
  return out.sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));
}
