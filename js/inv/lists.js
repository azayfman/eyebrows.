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
/* ---- legal forms ----
   Those of many countries, as they stand at the end of a name, in Russia and some other countries in front of it. Letters with dots
   between them are written without, and one behind: “S. A.” is “SA.”, “a.s.” is “as.”, which tells it from the word. */
const undot = x =>
    x
      .replace(
        /(?<![\p{L}\p{N}])\p{L}(?:(?:\.\p{L})+|(?:\.\s\p{L}(?!\.\p{L}))+)(?![\p{L}\p{N}])\.?/gu,
        m => m.replace(/[.\s]/g, '') + '.',
      )
      .normalize('NFC'),
  ENDS = new RegExp(
    '(?:^|[\\s,(/])(?:' +
      // Spain, France, Italy, Portugal, Latin America
      '(?:SAB?|SAPI|S\\.? de RL)\\.? de CV|SA|SAU|SASU?|SARLU?|SAB|SCA|SNC|SCS|SCRL|SL|SLU|SpA|SPA|[Ss]pa\\.|S[Rr][Ll]|srl\\.|sas\\.|sa\\.|EIRELI|L(?:TDA|tda|DA|da)|SGPS|SAOC|SAOG|SAL|' +
      // Germany, Austria, Switzerland, the Netherlands, Belgium
      'AG|KGaA|[oO]HG|UG|eG|e[VK]\\.|GbR|SE|[BN]V|CV\\.|VOF|BVBA|CVBA|SA/NV|NV/SA|' +
      // the north and the Baltic states
      'AB|ASA?|A/S|ApS|[IKP]/S|[OÖ]yj?|Abp|hf|ehf|ohf|UAB|SIA|OÜ|' +
      // the east
      'PAO|OAO|ZAO|OOO|AO|[COQ]?JSC|P(?:r|ub)?JSC|ПАО|ОАО|ЗАО|ООО|АО|ПрАТ|ТОВ|ТОО|as\\.|AS\\.|A\\.?Ş|sro\\.|ks\\.|vos\\.|[Ss]p\\.? ?(?:z ?oo\\.|[kj]\\.)|doo\\.?|dd\\.|E?AD|EOOD|OOD|Kft|Zrt|Nyrt|Bt\\.|' +
      // and the rest of the world
      'LLC|LLLP|LLP|LP|PLLC|PC\\.|NA\\.|plc|PLC|Plc|KK|GK\\.|Bhd|BHD|Tbk|TBK|WLL|QP?SC|PSC|FZE|FZCO|DMCC|C(?:ompany|OMPANY)' +
      ')\\.?\\)?$',
    'u',
  ),
  /* Forms in front say as little as “PT” or “AS” alone: they only count where two firms stand side by side. */
  FRONT =
    /^(?:[COQ]?JSC|P(?:r|ub)?JSC|PAO|OAO|ZAO|OOO|AO|TOO|ПАО|ОАО|ЗАО|ООО|АО|ПрАТ|ТОВ|ТОО|UAB|SIA|OÜ|PT|AB|AS|A\/S)\s+(?=\S)/u,
  // and these are never anything else
  CLEAR = /^(?:[COQ]JSC|P(?:r|ub)?JSC|PAO|OAO|ZAO|OOO|ПАО|ОАО|ЗАО|ООО|АО|ПрАТ|ТОВ|ТОО|UAB)\s+(?=\S)/u,
  // “Trust Company” and “Joint Stock Company” name nobody
  PLAIN_FIRM =
    /^(?:(?:the|a|an|trust|savings|loans?|bank|banking|insurance|holdings?|joint|stock|public|private|general|national|limited|liability|open|closed|group|company|and|&|of)(?:\s+|$))*$/i;
/** Whether a text is nothing but a legal form. */
const isLegal = x => isForm(x) || (ENDS.test(undot(x)) && !undot(x).replace(ENDS, '').trim());
/** Whether the name of a firm is complete with this text, because it ends or begins with a legal form. */
const isWhole = x =>
  (isFirm(x, true) && !/^company$/i.test(x)) ||
  (ENDS.test(undot(x)) && !/\d\s+\S+$/.test(x) && !PLAIN_FIRM.test(undot(x).replace(ENDS, '').trim())) ||
  FRONT.test(x) ||
  // “Acme Ltd. (UK)”
  (/\S\s+\([^()]+\)$/.test(x) && isWhole(x.replace(/\s+\([^()]+\)$/, '')));
/* Names of families that are common and that names.js does not have. */
const FAMILIES = new Set(
    'adams allen baker bell bennett brown carter clark clarke collins cook cooper cox davies davis edwards evans foster fraser graham gray green hall harris harrison henderson hill hughes jackson jenkins kelly king lewis marshall mason miller mills mitchell moore morgan morris murphy murray palmer parker phillips powell price reynolds richards roberts robinson rogers russell simpson stewart sullivan thompson turner walker ward watson white wood wright young bakker bauer becker bernard dahl dupont fischer hansen hoffmann jansen johansen johansson koch kowalski larsen lefebvre leroy lindberg marino moreau neumann nielsen nilsson novak nowak olsen petersen popescu ricci richter romano ruiz schneider schröder schulz schwarz svensson torres visser wagner weber werner zimmermann'.split(
      ' ',
    ),
  ),
  /* Forms that are written with a comma and dots. “Lindqvist, A.B.” is somebody, and hardly ever a firm. */
  COMMA = /^(?:S\.\s?[ALCEP]\.?|[NB]\.\s?V\.?|L\.\s?P\.?|P\.\s?C\.?|N\.\s?A\.?)$/i;
/** Whether “S.A.” behind a name and a comma is rather the first letters of somebody's names: “Smith, S.A.”, and not “Repsol, S.A.”. */
const areInitials = (name, x) =>
  isGiven(x) &&
  (!COMMA.test(x) ||
    /^(?:van|von|de[rn]?|di|da|del|dos)\s/.test(name) ||
    name
      .split(/\s+/)
      .every(w => isNamed(w) || FAMILIES.has(w.toLowerCase()) || /^(?:van|von|der|den|de|la|le|di|da|del|dos)$/i.test(w)));
/** What a text most likely is, with the legal forms that guess() does not know or takes for the first letters of names. */
function kindOf(x) {
  const kind = guess(x);
  if (!/^(?:person|topic|place)$/.test(kind)) return kind;
  const [, name, form] = /^([^,]+?),\s*([^,]+)$/.exec(x) || [];
  if (form) return isLegal(form) && !(kind === 'person' && areInitials(name, form)) && kind !== 'place' ? 'org' : kind;
  return kind !== 'place' && !x.includes(',') && (CLEAR.test(x) || (!FRONT.test(x) && isWhole(x))) ? 'org' : kind;
}
/** One part by itself: { x, kind, sure }. sure: it says so itself. “Siemens” alone is only taken for a company for want of better. */
function look(x) {
  const kind = kindOf(x);
  return {
    x,
    kind,
    parts: [x],
    sure:
      BY_FORM.has(kind) ||
      kind === 'place' ||
      kind === 'country' ||
      (kind === 'org' && (isFirm(x) || isWhole(x))) ||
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
  // “Repsol, S.A.” is a firm, and “Smith, S.A.” a person
  if (one && g.kind !== 'topic' && surnameFirst(g.x, x))
    return isLegal(x) && !areInitials(g.x, x) ? { kind: 'org', sure: true, letters: true } : { kind: 'person', sure: true };
  // a street goes on until something else begins: the town, the postcode, the country
  if (g.street) return !isStreet(x) && (isSpot(p) || !p.sure) ? { kind: 'place', sure: true } : null;
  // where something is. “Charlotte” alone is a person, with NC behind it a town
  if (isSpot(g) || (one && /^\p{Lu}/u.test(g.x) && (!g.sure || (g.kind === 'person' && isSomewhere(g.x))))) {
    const at = inside(g.parts[0], x);
    if (one && at !== false && !isSpot(g) && isSpot(p) && guess(`${g.x}, ${x}`) === 'place') return { kind: 'place', sure: true };
    if (at === true && !(g.kind === 'country' && countryOf(x) && x !== g.x)) return { kind: 'place', sure: true };
    if (stateCode(x) && !(g.kind === 'person' && isTitle(x)) && !(/\./.test(x) && isLegal(x) && !isSpot(g) && !isSomewhere(g.x)))
      return { kind: 'place', sure: true };
    if (g.kind === 'country') return null;
    if (at === 'perhaps' && one && g.kind === 'place') return { kind: 'place', sure: true, perhaps: true };
    // both are known, and they are not in the same place
    if (at === false && isSpot(p)) return null;
    // a place in something that is not in the lists: perhaps one place, perhaps two things
    if (at === null && isSpot(g) && (isSpot(p) || (!p.sure && p.kind !== 'topic' && !isLegal(x))))
      return { kind: 'place', sure: false };
  }
  // also a company that is called like its website: “Amazon.com, Inc.”
  if (isLegal(x) && (g.kind === 'org' || g.kind === 'domain' || !g.sure)) return { kind: 'org', sure: true };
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
/* What may stand between two firms, in several languages. Most of it means something else too, and only counts between two legal forms. */
const JOINS = /\s+(?:and|und|sowie|et|y|e|en|og|och|ja|i|oraz|și|si|ve|és|и|та|και|&|\+)\s+(?=\S)/giu;
/* Czech and Slovak write “a”: “Škoda Auto a.s. a ČEZ a.s.”, but “Acme Inc. a Delaware Corporation” is one. */
const CZECH = /(?:^|\s)(?:a\.\s?s\.|s\.\s?r\.\s?o\.|k\.\s?s\.)$/;
/** All places where a text can be parted: [what stands before, what stands behind] of each. */
const partings = x =>
  [...x.matchAll(JOINS), ...x.matchAll(/\s+a\s+(?=\S)/g)]
    .map(m => [x.slice(0, m.index), x.slice(m.index + m[0].length), m[0].trim()])
    .filter(([a, , by]) => by !== 'a' || CZECH.test(a))
    .sort((a, b) => a[0].length - b[0].length);
/* “and its subsidiary Acme Ltd”, “and its US unit Acme Inc.”: how the two belong together is not part of the name. */
const ITS =
  /^(?:(?:its|their|the)\s+)?(?:(?:wholly|fully|majority|partly)[- ]owned\s+)?(?:(?:\p{Lu}[\p{L}.]*|local|former|main|principal|ultimate)\s+)?(?:subsidiar(?:y|ies)|affiliates?|parent(?:\s+company)?|holding\s+company|sister\s+company|daughter\s+company|units?|arm|division|branch|owner|shareholder)\s+(?=\p{Lu}|\p{L}*\p{Lu}|\d)/u;
/* What belongs to the name before it: “Roe Ltd and Sons Ltd”. The second list only without anything else: “Trust Ltd”, and not “Trust Bank Ltd”. */
const KIN =
    /^(?:co|cie|cia|sons?|daughters?|brothers|bros|partners(?! group)|associates|affiliates?|affiliated|subsidiar(?:y|ies)|fils|filles?|frères|söhne|soehne|sohn|töchter|toechter|tochter|hijos?|hijas?|hermanos|filhos?|irmãos|figli|fratelli|zonen|zoon|sønner|søner|söner|synowie|synové|сыновья|its|their|others?)(?![\p{L}\p{N}])|^C\.(?=\s|$)/iu,
  KIN_ALONE =
    /^(?:(?:the|family|trust|group|groupe|gruppe|grupo|gruppo|holdings?|company|companies|compagnie|compañía|investments?|associés|asociados|associados|associati|partner|socios|soci|finance|international)(?:\s+|$))+$/i;
/** Whether what stands behind “and” goes on with the name of the firm before it. */
const isKin = x => {
  const y = undot(x);
  let w = y.replace(FRONT, '');
  while (ENDS.test(w) || /(?:^|\s)(?:inc|ltd|limited|corp|corporation|gmbh|pty|pte|plc|llc)\.?$/i.test(w))
    w = w.replace(ENDS, '').replace(/(?:^|\s)(?:inc|ltd|limited|corp|corporation|gmbh|pty|pte|plc|llc)\.?$/i, '');
  return KIN.test(x) || KIN_ALONE.test(w.trim());
};
/**
 * “Siemens AG and Bosch GmbH”: two firms, because both end at their legal form. after: what stands behind the next comma, as the “Inc.” in
 * “eBay Inc. and Amazon.com, Inc.”. “Müller GmbH & Co. KG” and “Roe Ltd and Sons Ltd” are one.
 */
function firms(x, after = '') {
  for (const [a, rest] of partings(x)) {
    const b = rest.replace(ITS, '');
    if (
      isWhole(a) &&
      !isKin(b) &&
      (FRONT.test(b) || !isLegal(b.split(/\s/)[0])) &&
      (isWhole(b) || firms(b, after).length > 1 || (after && isLegal(after)))
    )
      return [a, ...firms(b, after)];
  }
  return [x];
}
/** “Acme, Inc. and Example, LLC”: one company ends at its legal form, and the next begins behind “and”. “Roe, Co. and Sons, Ltd” is one. */
function between(x) {
  const [form, rest] = partings(x).find(([a]) => isLegal(a)) || [],
    next = rest?.replace(ITS, '');
  return form && !isLegal(next) && !isKin(next) ? [form, next] : [x];
}
/** The things between the commas of a text, or the whole text. */
function byComma(s, as) {
  const all = cut(s, ','),
    whole = { x: s, kind: kindOf(s), parts: [s] };
  if (all.length < 2) return [all.length ? { ...whole, x: all[0], kind: kindOf(all[0]) } : whole];
  const tail = between(bare(all.at(-1))).flatMap(y => firms(y)),
    l = [
      ...all
        .slice(0, -1)
        .flatMap((x, i) => between(x).flatMap((y, k, two) => firms(y, k === two.length - 1 ? all[i + 1] : '')))
        .map(look),
      ...tail.slice(0, -1).map(look),
      ...last(tail.at(-1)),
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
  // “Hochreiter, S., Lindqvist, S.A.”: where the others have their first letters behind the comma, these are such letters too
  if (out.some(g => g.kind === 'person' && g.parts.length === 2 && /^\p{Lu}\.(?:\s?\p{Lu}\.)?$/u.test(g.parts[1])))
    for (const g of out) if (g.letters && g.parts.length === 2 && g.kind === 'org') g.kind = 'person';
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
  const one = [{ x: s, kind: as || kindOf(s) }];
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
