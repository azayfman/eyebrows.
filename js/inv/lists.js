import { parseCoords } from '../core/coords.js';
import {
  clean,
  countryOf,
  guess,
  inside,
  isFirm,
  isForm,
  isGiven,
  isNamed,
  isSomewhere,
  isStreet,
  isTitle,
  numberOf,
  stateCode,
  surnameFirst,
  valid,
} from './kinds.js';
// Several things in one line: “example.org, example.com”, “Siemens AG, Bayer AG”, “Paris, Berlin, Rome”. A comma also stands inside the
// name of one thing (“Acme, Inc.”, “Paris, France”, “Roe, Jane”, “10 Downing Street, London”), so the parts are put together again first.

/* Kinds that a text shows by its form alone. */
const BY_FORM = new Set(
    'domain url ip asn email phone vehicle crypto bank cve hash flight account aircraft event document'.split(' '),
  ),
  /* Kinds that never have a comma in them. */
  PLAIN = new Set('domain ip asn email username account phone vehicle crypto bank cve hash flight aircraft'.split(' '));
/** The parts between these signs and tabs. In links only those with a space or another link behind them part two things. */
const cut = (s, signs = ',;') =>
  s
    .split(new RegExp(/https?:\/\//i.test(s) ? `[${signs}]+(?=\\s|https?:|$)|\\t+` : `[${signs}\\t]+`, 'i'))
    .map(x => x.trim())
    .filter(Boolean);
/** One part by itself: { x, kind, sure }. sure: it says so itself. “Siemens” alone is only taken for a company for want of better. */
function look(x) {
  const kind = guess(x);
  return {
    x,
    kind,
    parts: [x],
    sure:
      BY_FORM.has(kind) ||
      kind === 'place' ||
      kind === 'country' ||
      (kind === 'org' && isFirm(x)) ||
      (kind === 'person' && isNamed(x)) ||
      (kind === 'username' && x.startsWith('@')) ||
      (kind === 'vessel' && (x !== x.toUpperCase() || !!numberOf(x) || /\d/.test(x))),
  };
}
/* What has places and parts behind a comma: “University of Texas, Austin”. */
const PUBLIC =
  /\b(?:university|college|institute|ministry|department|agency|council|committee|commission|authority|police|church|bureau|office|court|embassy|consulate|hospital|museum)\b/i;
/* A part of a company or an office, not a name of its own. */
const PART =
  /\b(?:division|branch|department|office|unit|generation|services|sales|research|development|production|headquarters|section|region|plant|factory|warehouse)\b/i;
const isSpot = g => g.kind === 'place' || g.kind === 'country';
/** Whether a part belongs to the thing g before it. Gives what g is then, or null. */
function joins(g, p) {
  const { x } = p,
    one = g.parts.length === 1;
  if (one && g.kind !== 'topic' && surnameFirst(g.x, x)) return { kind: 'person', sure: true };
  // a street goes on until something else begins: the town, the postcode, the country
  if (g.street) return !isStreet(x) && (isSpot(p) || !p.sure) ? { kind: 'place', sure: true } : null;
  // where something is. “Charlotte” alone is a person, with NC behind it a town
  if (isSpot(g) || (one && /^\p{Lu}/u.test(g.x) && (!g.sure || (g.kind === 'person' && isSomewhere(g.x))))) {
    const at = inside(g.parts[0], x);
    if (one && at !== false && !isSpot(g) && isSpot(p) && guess(`${g.x}, ${x}`) === 'place') return { kind: 'place', sure: true };
    if (at === true && !(g.kind === 'country' && countryOf(x) && x !== g.x)) return { kind: 'place', sure: true };
    if (stateCode(x) && !(g.kind === 'person' && isTitle(x))) return { kind: 'place', sure: true };
    if (g.kind === 'country') return null;
    if (at === 'perhaps' && one && g.kind === 'place') return { kind: 'place', sure: true, perhaps: true };
    // both are known, and they are not in the same place
    if (at === false && isSpot(p)) return null;
    // a place in something that is not in the lists: perhaps one place, perhaps two things
    if (at === null && isSpot(g) && (isSpot(p) || (!p.sure && p.kind !== 'topic' && !isForm(x))))
      return { kind: 'place', sure: false };
  }
  // also a company that is called like its website: “Amazon.com, Inc.”
  if (isForm(x) && (g.kind === 'org' || g.kind === 'domain' || !g.sure)) return { kind: 'org', sure: true };
  if (g.kind === 'person' && isTitle(x)) return { kind: 'person', sure: true };
  // “Bad Muskau, Germany”: a small place, or a company and where it is
  if (one && !g.sure && g.kind !== 'topic' && isSpot(p)) return { kind: 'place', sure: false };
  // “University of California, Berkeley”, “Department of Justice, Antitrust Division”, but “Deutsche Bank, UBS” are two
  if (
    g.kind === 'org' &&
    PUBLIC.test(g.x) &&
    !isFirm(g.x, true) &&
    (isSpot(p) || isSomewhere(x) || (!p.sure && p.kind !== 'topic' && /\s/.test(x)))
  )
    return { kind: 'org', sure: true };
  return null;
}
/* Firms that are called after two people, by which a list may end: “KPMG, Deloitte, Ernst & Young”. */
const TWO_NAMES =
  /^(?:marks (?:and|&) spencer|procter (?:and|&) gamble|ernst (?:and|&) young|johnson (?:and|&) johnson|barnes (?:and|&) noble|black (?:and|&) decker|smith (?:and|&) wesson|standard (?:and|&) poor['’]?s|bang (?:and|&) olufsen|abercrombie (?:and|&) fitch)$/i;
const bare = x => x.replace(/^(?:and|und|&)\s+/i, '');
/** “Berlin and Rome” as the last of several. Names such as “Trinidad and Tobago” stay as they are. */
function last(x) {
  const y = bare(x),
    two = y.split(/\s+(?:and|und)\s+/i).map(look),
    // “Bayer and BASF”, but “Smith and Wesson” is one firm
    clear = t => t.sure || (t.kind === 'org' && !isNamed(t.x));
  if (TWO_NAMES.test(y)) return [{ ...look(y), kind: 'org', sure: true }];
  // “Bayer AG” ends where its legal form stands, “Bank of Trinidad and Tobago” does not
  return two.length === 2 && two.every(clear) && (guess(y) === 'topic' || isFirm(two[0].x, true)) ? two : [look(y)];
}
/**
 * “Siemens AG and Bosch GmbH”: two firms, because both end at their legal form. after: what stands behind the next comma, as the “Inc.” in
 * “eBay Inc. and Amazon.com, Inc.”. “Müller GmbH & Co. KG” and “Roe Ltd and Sons Ltd” are one.
 */
function firms(x, after = '') {
  for (const m of x.matchAll(/\s+(?:and|und|&)\s+(?=\S)/gi)) {
    const [a, b] = [x.slice(0, m.index), x.slice(m.index + m[0].length)];
    if (isFirm(a, true) && !KIN.test(b) && !isForm(b.split(/\s/)[0]) && (isFirm(b, true) || (after && isForm(after))))
      return [a, ...firms(b, after)];
  }
  return [x];
}
const KIN = /^(?:co|cie|sons?|brothers|partners|associates|affiliates|subsidiar(?:y|ies))\b/i;
/** “Acme, Inc. and Example, LLC”: one company ends at its legal form, and the next begins behind “and”. “Roe, Co. and Sons, Ltd” is one. */
function between(x) {
  const [, form, next] = x.match(/^(\S+)\s+(?:and|und)\s+(.+)$/i) || [];
  return form && isForm(form) && !isForm(next) && !KIN.test(next) ? [form, next] : [x];
}
/** The things between the commas of a text, or the whole text. */
function byComma(s, as) {
  const all = cut(s, ','),
    whole = { x: s, kind: guess(s), parts: [s] };
  if (all.length < 2) return [all.length ? { ...whole, x: all[0], kind: guess(all[0]) } : whole];
  const l = [
    ...all
      .slice(0, -1)
      .flatMap((x, i) => between(x).flatMap((y, k, two) => firms(y, k === two.length - 1 ? all[i + 1] : '')))
      .map(look),
    ...firms(bare(all.at(-1)))
      .slice(0, -1)
      .map(look),
    ...last(firms(bare(all.at(-1))).at(-1)),
  ];
  if (l.every(p => p.kind === 'event')) return l;
  if ((BY_FORM.has(whole.kind) && whole.kind !== 'url') || (whole.kind === 'place' && parseCoords(s))) return [whole];
  const out = [];
  for (const p of l) {
    const g = out.at(-1),
      to = g && joins(g, p);
    if (to) Object.assign(g, to, { x: `${g.x}, ${p.x}`, parts: [...g.parts, p.x] });
    else out.push({ ...p, street: isStreet(p.x) });
  }
  // “Paris, Kentucky” may well be a town that is too small for the lists, but in “Berlin, France, Spain” each stands for itself
  if (out.length > 1 && !out.every(g => isSpot(g) && g.parts.length > 1))
    for (const g of out.filter(g => g.perhaps)) out.splice(out.indexOf(g), 1, ...g.parts.map(look));
  // “EVER GREEN” says nothing by itself, but the person said that these are ships
  if (/^(?:vessel|org|person)$/.test(as)) for (const g of out) if (g.kind === 'topic' && /^\p{Lu}/u.test(g.x)) g.kind = as;
  const weak = out.filter(g => !g.sure);
  if (out.length < 2) return [{ ...whole, kind: whole.kind === 'topic' && out[0].sure ? out[0].kind : whole.kind }];
  if (out.some(g => g.kind === 'topic') || weak.some(isSpot)) return [whole];
  // a firm that is called after its partners: “Skadden, Arps, Slate, Meagher & Flom LLP”
  const end = out.at(-1).x;
  if (
    /\s(?:&|and|und)\s/.test(end) &&
    !TWO_NAMES.test(end) &&
    out.slice(0, -1).every(g => !g.sure && /^\p{L}*\p{Ll}\p{L}*$/u.test(g.x))
  )
    return [{ ...whole, kind: 'org' }];
  // two words with a capital are not always a person: “Siemens AG, Power Generation”, “Munich, Alte Heide”
  if (weak.some(g => g.kind === 'person' && (out.some(o => o.sure && isSpot(o)) || PART.test(g.x))))
    return [{ ...whole, kind: whole.kind === 'topic' && out[0].sure ? out[0].kind : whole.kind }];
  // “Shell plc, BP plc, Exxon Mobil”
  for (const g of weak)
    if (g.kind === 'person' && out.length > 2 && out.every(o => o === g || (o.sure && o.kind === 'org'))) g.kind = 'org';
  const spots = out.filter(isSpot).length;
  // “Nancy” and “Cannes” among towns are towns
  for (const g of out)
    if (
      !isSpot(g) &&
      g.parts.length === 1 &&
      spots &&
      spots >= out.length / 2 &&
      !isFirm(g.x) &&
      /^\p{Lu}/u.test(g.x) &&
      isSomewhere(g.x)
    )
      Object.assign(g, { kind: 'place', sure: true });
  // “Smith, Wesson” may be one person that is written the other way round
  if (out.length === 2 && weak.length === 2 && out.every(g => g.kind === 'org') && isNamed(out[0].x) && !isGiven(out[0].x))
    return [whole];
  return out;
}
/**
 * The things in one line: [{ x: text, kind }]. kind: what it is taken for beside the others. as: the kind that the person chose for all of
 * them. A line stays whole unless each of its parts can stand for itself.
 */
export function things(line, as) {
  const s = String(line)
    .trim()
    .replace(/[,;\s]+$/, '');
  if (!s) return [];
  const one = [{ x: s, kind: as || guess(s) }];
  if (!/[,;\t]/.test(s) && (!as || as === 'org') && firms(s).length > 1) return firms(s).map(x => ({ x, kind: 'org' }));
  if (!/[,;\t]/.test(s) || parseCoords(s)) return one;
  const plain = l => l.map(({ x, kind }) => ({ x, kind: as || kind }));
  if (PLAIN.has(as)) {
    // “+49 30 1234567, ext. 12” is one phone number
    const l = cut(s);
    return l.filter(x => valid(as, clean(as, x))).length > l.length / 2 ? l.map(x => ({ x, kind: as })) : one;
  }
  const parts = cut(s, ';'),
    lists = parts.map(x => byComma(x, as)),
    l = lists.flat();
  // semicolons hardly ever stand in a name, but they do in a sentence
  if (parts.length > 1 && lists.some(([g]) => g.kind === 'topic' && g.x.split(/\s+/).length > 4)) return one;
  // what the person said they are goes before what they look like
  if (as && parts.length < 2 && l.some(g => g.sure && g.kind !== as && !(as === 'place' && isSpot(g)))) return one;
  return plain(l);
}
/** The same where the person said that the line is a list. */
export function split(line, as) {
  const l = things(line, as);
  return l.length > 1 ? l : cut(String(line)).map(x => ({ x: bare(x), kind: as || guess(bare(x)) }));
}
/** Whether it makes sense to ask if a text is a list. */
export const mayBeList = x => cut(x).length > 1 && !parseCoords(x) && guess(x) !== 'event';
