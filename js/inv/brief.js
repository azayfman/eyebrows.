import { readDate } from './kinds.js';
/* The short answer above the results of a website: who is behind it, how old it is, and where it runs. It only puts into a sentence
   what the lookups below it have found, and it says when something is not known. */
const YEAR = 365.25 * 864e5;
/**
 * of(id): what a lookup has given ({ facts: [[name, value]], rows: [{ i: item }], failed, how }), 'waiting' while it is being asked, or
 * undefined when it was not asked. Gives [[question, answer, known]].
 */
export function shortAnswer(kind, label, of) {
  if (kind !== 'domain') return [];
  const who = of('behind'),
    reg = of('rdap'),
    old = of('wayback'),
    fact = (g, re) => g?.facts?.find(([k]) => re.test(k))?.[1],
    item = (g, rel) => g?.rows?.find(r => r.i.rel === rel)?.i.label,
    wait = (...l) => l.includes('waiting') && 'Looking it up…',
    out = [];
  if (who || reg) {
    const named = item(reg, 'registered to'),
      said = fact(who, /^Behind it$/),
      seller = fact(reg, /^Registrar/),
      lender = fact(reg, /^Hosted under$/),
      parts = [
        said && `${said}.`,
        named && `The name is registered to ${named}.`,
        !said && lender && `Somebody who uses ${lender}, a service that lends out names.`,
        // where a source did not answer, nothing can be said about what it knows
        !said && !named && !lender && reg?.facts?.length > 0 && 'The owner is not published.',
        !named && seller && `${seller} only sold the name and is not the owner.`,
      ].filter(Boolean);
    out.push([
      'Who is behind it',
      parts.length && (said || named || !wait(who, reg))
        ? parts.join(' ')
        : wait(who, reg) || 'Not known: the sources gave no answer.',
      !!(said || named),
    ]);
  }
  if (reg || old) {
    const born = fact(reg, /^Registered$/),
      seen = fact(old, /^First archived/),
      age = t => {
        const at = readDate(t)?.at,
          n = at && Math.floor((Date.now() - at) / YEAR);
        return n > 1 ? `${n} years` : n === 1 ? 'one year' : n === 0 ? 'less than a year' : '';
      };
    out.push([
      'How old it is',
      born
        ? `The name was registered on ${born}${age(born) ? `, ${age(born) === 'less than a year' ? 'less than a year ago. Be careful with a site that new.' : `${age(born)} ago.`}` : '.'}`
        : wait(reg, old) ||
          (seen
            ? `At least since ${seen}, when the Internet Archive first saved it.`
            : 'Not known: neither its register nor the Internet Archive gave a date.'),
      !!(born || seen),
    ]);
  }
  if (who) {
    const runs = fact(who, /^Runs at$/);
    out.push([
      'Where it runs',
      runs ? `${runs}.` : wait(who) || 'Not known: it has no address, or the source gave no answer.',
      !!runs,
    ]);
  }
  return out;
}
