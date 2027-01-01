import { dateIn } from './kinds.js';
/* The short answer above the results of a website: who is behind it, how old it is, and where it runs. It only puts into a sentence
   what the lookups below it have found, and it says when something is not known. */
const YEAR = 365.25 * 864e5;
/* whether a lookup, or one of its sources, was asked and gave no answer */
const mute = (g, site) =>
  !!g && g !== 'waiting' && (!!g.error || g.how === 'none' || (g.failed || []).some(f => !site || f.site === site));
const and = l => l.join(' and ');
/**
 * of(id): what a lookup has given ({ facts: [[name, value]], rows: [{ i: item }], failed, error, how, note }), 'waiting' while it is
 * being asked, or undefined when it was not asked. Gives [[question, answer, known]].
 */
export function shortAnswer(kind, label, of) {
  if (kind !== 'domain') return [];
  const who = of('behind'),
    reg = of('rdap'),
    old = of('wayback'),
    fact = (g, re) => g?.facts?.find(([k]) => re.test(k))?.[1],
    item = (g, rel) => g?.rows?.find(r => r.i.rel === rel)?.i.label,
    wait = (...l) => l.includes('waiting') && 'Looking it up…',
    byHand = fact(reg, /^Look it up by hand$/),
    free = /has no record of/.test(reg?.note || '') && !reg.facts?.length,
    REG = 'the register of names',
    out = [];
  if (who || reg) {
    const named = item(reg, 'registered to'),
      said = fact(who, /^Behind it$/),
      seller = fact(reg, /^Registrar/),
      lender = fact(reg, /^Hosted under$/),
      // what a source that did not answer knows is not known here, so nothing is "not published" then
      silent = [mute(who, 'Wikidata') && 'Wikidata', mute(reg) && REG].filter(Boolean),
      // and who did answer, without a name
      none = [who && !mute(who, 'Wikidata') && 'Wikidata', reg && !mute(reg) && !lender && !byHand && !free && REG].filter(
        Boolean,
      ),
      parts = [
        said && `${said}.`,
        named && `The name is registered to ${named}.`,
        ...(said || named
          ? []
          : [
              lender && `Somebody who uses ${lender}, a service that lends out names.`,
              free && 'Nobody seems to have registered this name.',
              silent.length > 0 && !free && `The owner could not be looked up: ${and(silent)} did not answer.`,
              silent.length > 0 && !free && none.length > 0 && `${none[0][0].toUpperCase()}${none[0].slice(1)} gives no owner.`,
              !silent.length &&
                !lender &&
                !free &&
                (byHand
                  ? 'Not known here: Wikidata gives no owner, and the register of this name can only be read by hand.'
                  : 'The owner is not published.'),
            ]),
        !named && seller && `${seller} only sold the name and is not the owner.`,
      ].filter(Boolean);
    out.push(['Who is behind it', said || named ? parts.join(' ') : wait(who, reg) || parts.join(' '), !!(said || named)]);
  }
  if (reg || old) {
    const born = fact(reg, /^Registered$/),
      seen = fact(old, /^First archived/),
      age = t => {
        const at = dateIn(t)?.from.at,
          n = at && Math.floor((Date.now() - at) / YEAR);
        return n > 1 ? `${n} years` : n === 1 ? 'one year' : n === 0 ? 'less than a year' : '';
      },
      silent = [mute(reg) && REG, mute(old) && 'the Internet Archive'].filter(Boolean);
    out.push([
      'How old it is',
      born
        ? `The name was registered on ${born}${age(born) ? `, ${age(born) === 'less than a year' ? 'less than a year ago. Be careful with a site that new.' : `${age(born)} ago.`}` : '.'}`
        : wait(reg, old) ||
          (seen
            ? `At least since ${seen}, when the Internet Archive first saved it.`
            : silent.length
              ? `This could not be looked up: ${and(silent)} did not answer.`
              : 'Not known: neither its register nor the Internet Archive gave a date.'),
      !!(born || seen),
    ]);
  }
  if (who) {
    const runs = fact(who, /^Runs at$/);
    out.push([
      'Where it runs',
      runs
        ? `${runs}.`
        : wait(who) ||
          (mute(who, 'ipwho.is')
            ? 'This could not be looked up: ipwho.is did not answer.'
            : 'Not known: no public address was found for this name.'),
      !!runs,
    ]);
  }
  return out;
}
