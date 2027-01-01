import { countryOf } from './kinds.js';
// What lists of companies and groups write into one name besides the name itself: “Haqqani Network (HQN)” is the Haqqani Network, and
// “Hamas including Izz al-Din al-Qassam Brigades” is Hamas. Used by the page and by scripts/parties.mjs, which builds the lists.

/* What a company is, in English and in Russian written with our letters: one list writes “JSC Example”, another “Example AO”. */
export const FORM = new Set(
  'the of and ao oao pao zao ooo aktsionernoe aktsionernoye obshchestvo obschestvo publichnoe publichnoye otkrytoe otkrytoye zakrytoe zakrytoye s ogranichennoi ogranichennoj ogranichennoy otvetstvennostyu otvetstvennostju jsc pjsc ojsc cjsc joint stock public open closed private company companies co corp corporation inc incorporated ltd limited liability llc plc gmbh ag sa sal sarl srl sro spa bv nv fze llp pvt pte pty'.split(
    ' ',
  ),
);
// these say no more than that when they stand in brackets by themselves: “(Federal State Unitary Enterprise)”, “(offshore)”
const ONLY_FORM = new Set(
    'federal state unitary united enterprise budgetary offshore off shore ngo group p j c l ао пао оао зао ооо публичное открытое закрытое акционерное общество'.split(
      ' ',
    ),
  ),
  wordsOf = s =>
    s
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean),
  // what a name is followed by when it goes on with another one, or with a part of the same body
  MORE = /^(.{3,}?)[\s,(“"]+(including|a\.? ?k\.? ?a\b\.?|f\.?k\.?a\b\.?|also known as|formerly(?: known as)?)[\s:]+(.+)$/i,
  // letters that stand for a country, and not for the name before them
  LAND = /^(?:hk|uk|us|usa|uae|nz|prc|dprk|rf|eu)$/,
  // the words of a kind of body: two words in brackets that have one are a name, and “(New York)” is none
  BODY =
    /\b(?:group|company|corporation|forces?|army|party|front|movement|plant|bank|institute|centre|center|agency|unit|jsc|pjsc|ojsc|ooo|oao|llc|ltd)\b/i;
// what else says no more than the sort of company, next to a name: “Concern Kalashnikov”, “Wagner Group”, “VSK SAO”
const SORT = new Set(
  'concern group groupe holding holdings firm enterprise kft rt zrt nyrt sro doo ltda dmcc fzco fzc sas lp lllp kg oy oyj ab aps концерн группа холдинг фирма ао пао оао зао ооо тов прат с'.split(
    ' ',
  ),
);
/** The same in Russian and Ukrainian, which every office writes in its own way: Obshchestvo, Obschestvo, obshestvo. */
export const RUSSIAN =
  /^(?:a[kc]t[cs]?[iy]?onern\p{L}+|ob[sc]?[hc]*est(?:vo|va|vom)|o[hg]ranichenn\p{L}+|otve\p{L}*t\p{L}*ost\p{L}*|publichn(?:oe|oye|aya|ogo)|otkryt(?:oe|oye|ogo)|zakryt(?:oe|oye|aye|ogo)|акционерн\p{L}+|обществ[оа]|ограниченн\p{L}+|ответственн\p{L}+|публичн\p{L}+|открыт(?:ое|ого)|закрыт(?:ое|ого)|товариств\p{L}+|обмежен\p{L}+|відповідальн\p{L}+|приватн\p{L}+|акціонерн\p{L}+)$/u;
const BRITISH = Object.assign(Object.create(null), {
  center: 'centre',
  defense: 'defence',
  theater: 'theatre',
  program: 'programme',
}); // “constructor” is a word of names too
/** A word as the British write it, because the US writes center, organization and defense: both are one word. */
export const british = w => BRITISH[w] || w.replace(/iz(?=ations?$)/, 'is');
/** The words of a name without what sort of company it is: “Tupolev Public Joint Stock Company” -> ['tupolev']. */
export function namedBy(name) {
  const w = wordsOf(
      String(name || '')
        .replace(/['’`‘]/g, '')
        .replace(/(?<![\p{L}\p{N}])(\p{L})\.\s?(?=\p{L}(?:\.|$))/gu, '$1'),
    ),
    body = w.filter(x => !FORM.has(x) && !RUSSIAN.test(x)),
    own = body.filter(x => !SORT.has(x));
  return own.length ? own : body.length ? body : w;
}
/** Whether these letters can be the short form of a name: they stand there in this order, from the beginning of a word each time. */
export function shortFor(letters, name) {
  const s = wordsOf(letters).join('').replace(/\d/g, ''),
    w = wordsOf(name);
  const from = (i, k) => {
    if (i === s.length) return true;
    for (let j = k; j < w.length; j++) {
      if (w[j][0] !== s[i]) continue;
      // as many letters of this word as there are in order, and fewer when that leads nowhere
      const ends = [];
      for (let p = 0, q = i; p < w[j].length && q < s.length; p++) if (w[j][p] === s[q]) ends.push(++q);
      if (ends.reverse().some(e => from(e, j + 1))) return true;
    }
    return false;
  };
  return s.length > 1 && from(0, 0);
}
/**
 * What stands in brackets: 'form' for what sort of company it is, 'short' for a short form, 'name' for another name, and '' for a
 * place, a branch and what nobody can tell. These stay, as they can tell two companies apart.
 */
function inBrackets(x, rest, english) {
  const w = wordsOf(x),
    tight = x.replace(/[^\p{L}]/gu, '');
  if (w.length && w.every(y => FORM.has(y) || ONLY_FORM.has(y))) return 'form';
  if (!w.length || /\b(?:branch|location|located)\b|^of\b/i.test(x)) return '';
  if (x.length < 18 && shortFor(x, rest)) return 'short';
  if (LAND.test(w.join('')) || countryOf(x)) return '';
  if (w.length === 1 || x === x.toUpperCase()) {
    // “(SPND)” and “(GosNIIOKhT)” are short for a name in another language, if the capitals are not those of the whole name
    if (/\p{Lu}.*\p{Lu}/u.test(tight) && tight.length < 13 && rest !== rest.toUpperCase()) return 'short';
    if (w.length === 1) return /^[^aeiouy\d]{3,6}$/.test(w[0]) ? 'short' : '';
  }
  const long = w.filter(y => !/^(?:the|of|and)$/.test(y));
  return english && (long.length > 2 || BODY.test(x)) && !long.every(y => countryOf(y) || /^(?:union|republic|arab)$/.test(y))
    ? 'name'
    : '';
}
/**
 * Other ways to read a name: { lead: what it is without the rest, also: other names in it, short: short forms in it }.
 * english: the name is in English, so that longer words in brackets can be told from a place or a branch.
 */
export function readings(name, english = true) {
  const t = String(name || ''),
    out = { lead: [], also: [], short: [] };
  if (!/[()]|including|k\.? ?a\b|formerly/i.test(t)) return out;
  const [, first, how, second] = MORE.exec(t) || [];
  if (first) {
    out.lead.push(first.trim());
    // a part of the body is not the body
    if (!/^incl/i.test(how)) out.also.push(...second.replace(/\)$/, '').split(/\s+or\s+|;/));
  }
  const s = first || t,
    kept = [...s.matchAll(/\(([^()]*)\)/g)].reduce((rest, [all, x]) => {
      const without = s.replace(/\([^()]*\)/g, ' ').trim(),
        is = inBrackets(x.trim(), without, english);
      if (is === 'short') out.short.push(x.trim());
      // “ADF (Allied Democratic Forces)”: here the short form stands in front
      if (is === 'name') out[wordsOf(without).length === 1 ? 'lead' : 'also'].push(x.trim());
      return is ? rest.replace(all, ' ') : rest;
    }, s);
  if (kept !== s && wordsOf(kept).length) out.lead.push(kept.replace(/\s+/g, ' ').trim());
  return out;
}
