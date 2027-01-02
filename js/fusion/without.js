import { fold } from '../core/dom.js';
import { canBe, namesIn, testsOf } from './launches.js';
import { gangOf } from './read.js';
import { MONTHS, timeIn } from './when.js';
import { SUBJECTS, capitals, hasWord, inFull, plainText, searchTerms, subjectsOf, wordsIn } from './words.js';
// What a question wants to leave out: "launches without Starlink", "quakes not in Japan", "news except politics", "ransomware outside the US".
// This is the only place that reads it, for every subject and every way of saying it, so that what is called left out is left out.

const B = '(?<![\\p{L}\\d-])',
  LIST =
    "(?:launch\\p{L}*|rockets?|flights?|missions?|news|headlines|stor(?:y|ies)|items|articles|reports|everything|anything|all|(?:earth)?quakes?|tremors?|outages?|blackouts?|shutdowns?|claims?|alerts?|disasters?|eruptions?|volcano(?:es)?|outbreaks?|diseases?|epidemics?|ransomware|victims?|attacks?|hacks?|breaches|gangs?|sanctions?|ships?|vessels|protests?|wars?|conflicts?|elections?|strikes?|fires?|wildfires?|floods?|storms?|countr(?:y|ies)|nations?|compan(?:y|ies)|places?|regions?|censorship|what(?: is|'s)? (?:new|happening|going on))",
  // somebody can defend himself without the US, and that is no wish to leave anything out
  OWN = '(?<!(?:self|selves|survive|live|win|cope|act|exist|manage|stand|operate|function|work|continue|go|do|left|end) )';
/* The ways of saying it, each with its kind. sure: always an order. often, no, but: an order with a name, a country, a time or a subject
   behind it, and in a question about launches with any word. not: only with one of those. */
const WAYS = [
  [
    'sure',
    `(?:but |and )?(?:except(?:ing)?(?: for)?|excluding|exclusive of|other than|apart from|aside from|with the exception of|not counting|not including|leav(?:e|ing) (?:out|aside))`,
  ],
  ['but', `(?:(?:from |in |by |of )?(?:any|every)(?:thing|one|body|where)|all) (?:but|except(?: for)?)(?: not)?`],
  ['but', `(?<=${B}(?:every|all|any|each)(?: [\\p{L}'-]+){0,2}(?: ${LIST.replace('everything|anything|all|', '')}){1,2} )but`],
  // "Doctors Without Borders" is a name
  [
    'often',
    `${OWN}(?<!\\b(?:doctors|reporters|engineers|lawyers|teachers|news(?= without borders \\p{L})) (?=without borders))(?:but |and )?(?:without|with no|minus|besides|exclude|skip|ignor(?:e|ing)|(?:from |by |in )?neither)`,
  ],
  ['bar', `(?<=${B}${LIST} )(?:bar(?:ring)?|save for)`],
  ['no', `(?<=[,;–-] ?|${B}(?:but|and|please) |${LIST} )no`],
  // "news but nothing about Trump"
  ['no', `(?<=[,;–-] ?|${B}(?:but|and|with|please) |${LIST} )nothing(?= (?:about|on|from|by|in|with|of) )`],
  // "launches that have no date yet"
  ['often', '(?:that|which) (?:have|has) no(?= (?:\\p{L}+ )?(?:launch )?(?:date|day)(?!\\p{L}))'],
  [
    'not',
    `(?:but |and )?(?:(?:that|which|who) )?(?:(?:(?:is|are|was|were|do|does|did|has|have) )?not|(?:is|are|was|were|do|does|did|has|have)n'?t)(?: (?:been )?(?:launch(?:ed|ing)?|flown|fly|flying|planned|scheduled|made|built|operated|located|based|coming|happening|us(?:e|es|ed|ing)|involv(?:e|es|ing)|includ(?:e|es|ing)|carry(?:ing)?|affect(?:ing)?|mention(?:ing)?|concern(?:ing)?))?`,
  ],
  ['outside', `(?:from |in )?outside(?: of)?`],
].map(([kind, re]) => [kind, new RegExp(`,? ?${B}${re} (?=\\S)`, 'giu')]);
WAYS.push([
  'non',
  /(?<![\p{L}\d-])non(?:-|(?= \p{Lu})|(?= (?:us|american|chinese|russian|european|japanese|indian)(?!\p{L}))) ?(?!stop|profit|fiction|existent|essential|binding|proliferation|violen|lethal|nuclear|govern|align|partisan|permanent|member|resident|combat|civil|compli|toxic|human)(?=\p{L})/giu,
]);
/* Small words before what is meant: "except for the launches from China". The last of the first group is kept with it. */
const WHERE = /^(?:for|in|on|from|by|of|about|at|with|during|near)$/i,
  FILL =
    /^(?:for|in|on|from|by|of|about|at|with|during|near|those|these|ones?|that|which|are|is|were|was|made|built|launched|flown|planned|scheduled|operated|claimed|happening|coming|launch(?:es|ing)?|flights?|missions?|rockets?|news|headlines|stor(?:y|ies)|items|reports|(?:earth)?quakes?|claims?|attacks?|victims?|outages?|outbreaks?|eruptions?|volcanoes|disasters|alerts|any|all|the|an?|other|anything|everything|places?|countr(?:y|ies) (?:like|such as))$/i,
  // here what is meant is over, and the question goes on
  STOP =
    /^(?:launch\p{L}*|rockets?|flights?|missions?|(?:earth)?quakes?|news|headlines|stor(?:y|ies)|items|in|on|from|at|by|of|for|to|during|this|next|last|after|before|since|until|till|today|tomorrow|tonight|yesterday|are|is|was|were|do|does|did|has|have|had|can|could|will|would|should|what|which|who|when|how|where|why|planned|scheduled|that|with|without|except|excluding|not|but|please|only|there|then|and|or|nor|&|than|vs|versus|so far|now|sorted|show|tell|list)$/iu,
  NEVER =
    /^(?:\d+|two|three|four|five|a few|certain|before|after|later|earlier|until|till|yet|only|just|more|less|fewer|enough|much|many|so|all|even|longer|sure|one)$/i,
  TIME =
    /^(?:\d|jan|feb|mar|apr|may|june?|july?|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|today|tomorrow|tonight|yesterday|this|next|last|the|christmas|new year|boxing|early|late|mid|week|q\d|spring|summer|autumn|fall|winter|first|second|end|beginning|between|from|after|since|before|until|now)/,
  // "the first week" of the time the question asks about
  PART = /^(?:the )?(first|last|final|second|third) (?:(\d+|two|three) )?(day|week|weekend|half)s?$/i,
  FIXED = /^(?:(?:fixed|firm|exact|confirmed|set|known) )?(?:launch )?(?:date|day)s?$/i,
  DAYS = 'sunday monday tuesday wednesday thursday friday saturday'.split(' '),
  ONLY = /^(?:only|just|mainly|mostly|especially|particularly)$/i,
  /* What only ties two things together, and never ends one of them. */
  LINK = /^(?:and|or|nor|&|the|an?|on|in|at|by|of|from)$/i,
  // "politics" and "the economy" are always subjects, the others only where a list is meant
  ALWAYS = ['politics', 'economy'],
  ROCKETS = /^rockets?$/i,
  GENERAL =
    /^(?:companies|company|firms?|victims?|targets?|cities|towns?|waters|territory|soil|people|places?|organi[sz]ations?|sites?|media|sources?|continent|mainland|bloc)$/i,
  REGION = /^(?:regions?|areas?|zones?|borders?|union|states?|provinces?|peninsula|islands?|coasts?|strip)$/i,
  // places that are a part of a country and no town: outside of a town is near it
  WIDE =
    /^(crimea|donbas|gaza|west bank|england|scotland|wales|northern ireland|kashmir|catalonia|darfur|tigray|new south wales|transnistria|nagorno karabakh|cabo delgado|falklands)$/;
/* "No SpaceX launches", "no Trump news this week". */
const NONE =
  /^no ((?:[\p{L}\d.&'-]+,? ){0,2}[\p{L}\d.&'-]+) ((?:rocket |space )?launches|news|headlines|stories|(?:disease )?outbreaks|(?:earth)?quakes|volcanoes|ransomware)(?=$|[.!]| (?:in|on|from|this|next|last|today|tomorrow|yesterday)(?!\p{L}))(.*)$/iu;
/* A time at the end of "no launches from China this week". */
const SOMETIME = new RegExp(`(?<!\\p{L})(?:today|tonight|tomorrow|yesterday|(?:this|next|last) \\p{L}+|on \\p{L}+days?|(?:in|for|on) (?:the )?(?:next |last )?(?:\\d.*|${MONTHS.join('|')}))[.!]*$`, 'iu'); // prettier-ignore
/* Words that only say what something is like. Behind a comma they are wanted: "volcanoes except Kilauea, erupting". */
const DESCRIBES =
  /^(?:(?:only |just )?(?:un)?(?:crewed|manned)|erupting|active|ongoing|deadly|deadliest|fatal|successful|failed|confirmed|positive|good|bad|big|biggest|large|largest|strong|strongest|major|important|short|brief|quick|new|newest|latest|recent|oldest)(?: (?:ones?|news|headlines|stories|launches|missions?|flights?|quakes|outbreaks|volcanoes|attacks))?\W*$/iu;
/* A question about everything: "what matters most today". */
const BROAD =
  /^(?!(?:(?:what|whats|what's|is|are|there|the|so|on|far)(?: |$))+$)(?:(?:(?:show|give|tell)(?: me| us)?|all|any|every|other|the|today'?s?|latest|world|what|whats|what's|is|are|matters?|most|happened|happens|happening|new|news|headlines|stories|items|articles|reports|everything|anything|something|now|this|week|month|yesterday|so|far|going|on|else|there|important)(?: |$))+$/i;
export const broad = s => BROAD.test(s.trim());
const DAY = 864e5;
const bare = s => s.replace(/^\P{L}+$/u, s => s.replace(/[,.;:?!)]+$/, '')).replace(/(?<!^(?:\p{L}\.)+\p{L}?)[,.;:?!)]+$/u, ''),
  letters = s => /[\p{L}\p{N}]/u.test(s);
/* "27 and 30 December", "January 12, 15 and 19": each day on its own, as "27 December and 30 December". Between them are the others meant. */
const MONTH = `(?:${MONTHS.join('|')}|${MONTHS.map(m => m.slice(0, 3)).join('|')}|sept)(?!\\p{L})`,
  NTH = '\\d{1,2}(?:st|nd|rd|th)?(?![\\d/.:-]?\\d)',
  NEXT = '(?:,? (?:and|or|nor|&) |, ?)(?:on )?(?:the )?',
  DAYS_OF = new RegExp(
    `(?<=^|, ?|(?<!\\p{L})(?:on|the|and|or|nor|&) )(?<!between (?:the )?)(${NTH}(?:${NEXT}${NTH})+)( (?:of )?${MONTH}(?:,? \\d{4}(?!\\d))?)`,
    'giu',
  ),
  OF_DAYS = new RegExp(`(?<!between )(${MONTH} )(${NTH}(?:${NEXT}${NTH}(?! (?:of )?${MONTH}))+)((?:,? \\d{4}(?!\\d))?)`, 'giu'),
  /* "Thu and Fri", "mon-fri", "Monday to Friday": the days of every week, each with its full name. One short name alone can be a word. */
  WEEK = 'mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?',
  WEEKDAYS = new RegExp(`(?<![\\p{L}\\d-])(?:${WEEK})s?(?:(?:,? (?:and|or|nor|&) |, ?| ?[-–] ?| (?:to|through|till|until) )(?:${WEEK})s?)+(?![\\p{L}\\d-])`, 'giu'), // prettier-ignore
  eachWeekday = s =>
    s.replace(WEEKDAYS, l => {
      const no = w => DAYS.findIndex(d => d.startsWith(w.slice(0, 3).toLowerCase())),
        words = l.split(/(,? (?:and|or|nor|&) |, ?| ?[-–] ?| (?:to|through|till|until) )/i),
        days = [no(words[0])];
      // “Fridays and Sundays” stay as they were written
      if (words.every((w, i) => (i % 2 ? !/[-–t]/i.test(w) : /day/i.test(w)))) return l;
      for (let i = 2; i < words.length; i += 2) {
        const to = no(words[i]);
        if (/[-–t]/i.test(words[i - 1])) for (let d = (days.at(-1) + 1) % 7; d !== to; d = (d + 1) % 7) days.push(d);
        days.push(to);
      }
      return days.map(d => DAYS[d]).join(' and ');
    }),
  eachDay = s =>
    eachWeekday(s)
      // "except 8.1. and 16.1."
      .replace(/(?<![\d.])(\d{1,2}\.\d{1,2})\.(?=,| (?:and|or|nor|&) |$)/gi, '$1')
      .replace(DAYS_OF, (_, days, month) => days.replace(new RegExp(NTH, 'gu'), d => d + month))
      .replace(OF_DAYS, (_, month, days, year) => days.replace(new RegExp(NTH, 'gu'), d => month + d + year));
const subjectOf = w => {
  const k = fold(w);
  return SUBJECTS.find(
    ([id, name]) =>
      k === id ||
      k === id + 's' ||
      k === fold(name) ||
      (id === 'economy' && /^(economics?|finance|business)$/.test(k)) ||
      (id === 'politics' && k === 'political') ||
      (id === 'conflict' && /^wars?$/.test(k)),
  )?.[0];
};
/** A time that takes up the whole of a phrase: "January", "the 7th", "between Christmas and New Year". */
function timeOf(text, now) {
  const s = fold(text).replace(/^the (?=\d)/, '');
  if (!TIME.test(s)) return null;
  // "the 12th to the 19th"
  for (const front of [
    '',
    'on ',
    'on the ',
    'in ',
    ...(/ (?:to|until|till|through) |\d-\d/.test(s) ? ['from ', 'from the '] : []),
  ]) {
    const t = timeIn(front + s, now);
    if (
      t &&
      !t.also &&
      !letters(t.left.replace(/\b(on|the|in|at|from|by|of|and|this|all|during|before|after|since|until|till|between)\b/g, ''))
    )
      return t;
  }
  return null;
}
const mentions = new WeakMap();
/** The countries an item names anywhere, and not only those it is filed under. For a launch also that of who flies it. */
function landsIn(i, countries) {
  let s = mentions.get(i);
  if (!s) {
    const named = countries.find(i.feed === 'launches' ? i.run || '' : `${i.title} . ${i.kind === 'News' ? i.text || '' : ''}`);
    mentions.set(i, (s = new Set([...i.cc, ...named])));
  }
  return s;
}
/** Whether an item is about a part of the world: one of its countries, or the word itself. */
export const inArea = (i, a, countries) =>
  i.cc.some(c => a.lands.has(c)) ||
  (i.feed !== 'launches' && [...landsIn(i, countries)].some(c => a.lands.has(c))) ||
  // MERS has the Middle East in its name wherever it breaks out
  [a.key, a.name.toLowerCase()].some(k =>
    wordsIn(i)
      .text.replace(/ middle east(?:ern)?(?= respiratory)/g, '')
      .includes(` ${k}${k.length < 4 ? ' ' : ''}`),
  );
/** Whether an item is about a place inside a country: its text names it, or USGS wrote "Ridgecrest, CA". */
export const atPlace = (i, p) =>
  p.names.some(n => wordsIn(i).text.includes(` ${n} `)) || (!!p.code && new RegExp(`, ${p.code}(?![\\p{L}])`, 'u').test(i.title));

/**
 * Takes what is to be left out of a question: { q: the question without it, out: [{ said, test(item) }], loose }, or null.
 * x: see analyst(), all: every item there is, flights: it is about rocket launches, so that any word behind "without" counts, plain(w): a
 * word that says nothing, topicOf(text): the list that a word stands for. loose: something was taken that only counts for launches.
 */
export function leftOut(typed, x, { all, flights, plain, topicOf, now }) {
  const kinds = new Map(),
    { countries } = x,
    flying = all.filter(i => i.feed === 'launches'),
    others = all.filter(i => i.feed !== 'launches'),
    full = (l, t) => l.length === 1 && l[0].said.length === t.length;
  /* ---- what a phrase is: a name, a country, a place, a time, a subject, or '' ---- */
  const kindOf = text => {
    const k0 = kinds.get(text);
    if (k0 !== undefined) return k0;
    const t = text.replace(/'s$/, ''),
      k = fold(t),
      one = !/ /.test(t),
      the = /^us$/i.test(t) ? t.toUpperCase() : t,
      names = namesIn(inFull(t));
    let kind = '';
    if (names.all.length && !letters(names.left)) kind = 'name';
    // "launches without a fixed date"
    else if (flights && FIXED.test(t)) kind = 'fixed';
    else if (full(countries.named(the), the)) kind = 'land';
    else if (full(countries.places(t), t)) kind = 'place';
    else if (countries.areas(t).some(a => a.said.length === t.length)) kind = 'area';
    else if (countries.regions(t).some(r => r.length === t.length)) kind = 'region';
    else if (PART.test(t) || timeOf(t, now)) kind = 'time';
    else if (topicOf(t)) kind = 'topic';
    else if (one && subjectOf(t)) kind = 'subject';
    else if (!plain(t) && all.some(i => i.feed === 'ransom' && fold(gangOf(i) || '') === k)) kind = 'proper';
    else if (one && !plain(t) && (x.items.some(i => i.w?.has(k)) || capitals(t))) kind = 'proper';
    else if (/^\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*$/u.test(t) && !t.split(' ').every(plain)) kind = 'proper';
    else if (
      flights &&
      !t.split(' ').every(plain) &&
      !t.split(' ').some(w => STOP.test(w)) &&
      flying.some(i => plainText([i.title, i.run, ...(i.facts || []).map(f => f[1])].join(' ')).includes(plainText(t)))
    )
      kind = 'listed';
    kinds.set(text, kind);
    return kind;
  };
  /** The words of a text from a place on, up to the end of a sentence: [{ word, from, to, end: something like a comma follows }]. */
  const wordsFrom = (s, pos) => {
    const l = [];
    for (const m of s.slice(pos).matchAll(/\S+/gu)) {
      const word = bare(m[0]);
      if (!letters(word) && word !== '&') break;
      l.push({ word, from: pos + m.index, to: pos + m.index + word.length, end: m[0].slice(word.length) });
      if (/[.;:?!]/.test(m[0].slice(word.length)) || l.length > 12) break;
    }
    return l;
  };
  /** "Everything except the war in Ukraine": the first n words and the place behind them, as one thing. */
  const joinAt = (s, l, n, kind, all) => {
    if (flights || !/^(?:in|on|against|over|with)$/i.test(l[n]?.word || '') || l[n - 1].end || !all) return null;
    const from = n + 1 + /^the$/i.test(l[n + 1]?.word),
      part = (a, b) => s.slice(l[a].from, l[b - 1].to),
      m = [4, 3, 2, 1].find(m => l.length >= from + m && /^(land|area|place)$/.test(kindOf(part(from, from + m))));
    if (!m) return null;
    const place = part(from, from + m);
    return {
      size: from + m,
      kind: 'joined',
      parts: [
        { text: part(0, n), kind },
        { text: place, kind: kindOf(place) },
      ],
    };
  };
  /** The longest phrase at the beginning of these words that is something known: { size, kind }, or null. */
  const knownAt = (s, l, kind, before) => {
    for (let n = Math.min(7, l.length); n; n--) {
      // no comma inside, except in "January 10, 2027"
      if (l.slice(0, n - 1).some((w, i) => w.end && !(w.end === ',' && /^(19|20)\d\d$/.test(l[i + 1].word) && /\d/.test(w.word))))
        continue;
      const t = s.slice(l[0].from, l[n - 1].to),
        k = !(n > 1 && LINK.test(l[n - 1].word)) && kindOf(t);
      if (!k) continue;
      // "Thursday and Friday" are two days, and no time from the one to the other
      if (k === 'time' && / (?:and|or|nor|&) /i.test(t) && !/^(?:between|from) /i.test(t)) continue;
      const next = l[n - 1].end ? '' : l[n]?.word || '';
      const both = /^(topic|subject|proper)$/.test(k) && joinAt(s, l, n, k, broad(before) || (kind === 'but' && !before.trim()));
      if (both) return both;
      // "except launches from China" begins with no subject of its own, and "news without launches" does
      // and "rockets that have not launched" leave nothing out
      if (k === 'topic' && (/(?:ed|ing|own)$/i.test(t) || /^(?:from|by|in|of|on|with|that|which|to|at)$/i.test(next) || topicOf(t) === topicOf(before))) continue; // prettier-ignore
      // "non-Starlink Falcon 9 launches": only the first name
      if (kind === 'non' && k === 'name' && namesIn(inFull(t)).all.length > 1) continue;
      if (k === 'subject' && !ALWAYS.includes(subjectOf(t)) && kind !== 'sure' && !broad(before) && !new RegExp(`${B}${LIST}(?!\\p{L})`, 'iu').test(before)) continue; // prettier-ignore
      // "may", "march" and "the 7th" of something
      if (k === 'time' && /^\p{L}+$/u.test(next) && /\d(?:st|nd|rd|th)$/.test(t) && !STOP.test(next)) continue;
      return { size: n, kind: k };
    }
    return null;
  };
  /* ---- the list behind one of the words: { pieces: [{ said, text, kind }], to: where it ends, loose }, or null ---- */
  const pieces = (s, from, kind, before) => {
    const out = [],
      about = before.replace(/(?:(?:,| and| or| but| just) *)+$/i, '').trim(),
      listed = (kind !== 'not' && broad(about)) || new RegExp(`${B}${LIST}$`, 'iu').test(about);
    let pos = from,
      last = from, // where the last piece ends
      lead = null,
      loose = false;
    for (let turn = 0; turn < 12; turn++) {
      let l = wordsFrom(s, pos),
        prep = '',
        said = -1,
        got = null;
      // "all but one hostage", "not yet"
      if (!turn && l.length && /^(not|no|but)$/.test(kind) && NEVER.test(l[0].word) && !knownAt(s, l, kind, before)) return null;
      // small words, until something known begins
      while (l.length && !(got = knownAt(s, l, kind, before)) && FILL.test(l[0].word) && !l[0].end) {
        if (WHERE.test(l[0].word)) [prep, said] = [l[0].word.toLowerCase(), l[0].from];
        else if (/^the$/i.test(l[0].word) && said < 0) said = l[0].from;
        else if (!/^the$/i.test(l[0].word)) said = -1;
        l = l.slice(1);
      }
      if (!l.length) break;
      // "except SpaceX, which launches are in January"
      if (turn && /^(?:which|who|what|when|where|how|why|show|tell|give|list|are|is|do|does|did|will|any)$/i.test(wordsFrom(s, pos)[0].word)) break; // prettier-ignore
      if (!turn && /^(not|no|but)$/.test(kind) && NEVER.test(l[0].word) && !(got && /\d/.test(l[0].word))) return null;
      // "not in January and from Florida", "except on weekends, from Florida": what begins anew is no part of the list, but "on the 12th and in May" is one
      const by = s.slice(from, pos);
      if (
        turn &&
        prep &&
        prep !== lead &&
        !/(?:^|[ ,])n?or $/i.test(by) &&
        !(
          / (?:and|&) (?:\p{L}+ )?$/iu.test(by) &&
          ((got?.kind === 'time' && out[0].kind === 'time') || (kind === 'sure' && lead))
        )
      )
        break;
      // "except SpaceX, crewed", "except Kilauea, erupting" says what the others should be. A list would name it: "except SpaceX and crewed ones"
      if (turn && DESCRIBES.test(s.slice(l[0].from)) && !/(?:^|[ ,])(?:and|n?or|&) $/i.test(by)) break;
      // "except qilin, hospitals only", "except mpox, especially in Africa" wants that
      if (turn && (ONLY.test(l[0].word) || (!l[(got?.size || 1) - 1].end && ONLY.test(l[got?.size || 1]?.word)))) break;
      let size = got?.size || 0,
        known = !!got;
      const strict = /^(not|outside|bar)$/.test(kind);
      if (got) {
        if (!turn && kind === 'outside') {
          const t = s.slice(l[0].from, l[size - 1].to),
            p = got.kind === 'place' && countries.places(t)[0];
          if (!/^(land|area)$/.test(got.kind) && !(p && (p.code || WIDE.test(p.key)))) return null;
          // "protest outside the US embassy" is in front of a house, and "ransomware outside US hospitals" is not
          const next = l[size - 1].end ? '' : l[size]?.word || '';
          if (
            next &&
            !broad(about) &&
            !about.split(' ').some(topicOf) &&
            ![STOP, GENERAL, REGION].some(re => re.test(next)) &&
            !plain(next)
          )
            return null;
        }
        // "Ukraine is not in NATO"
        if (!turn && kind === 'not' && /^(?:since|before|after|until|till) /i.test(s.slice(l[0].from))) return null; // "planes not flown since Christmas"
        if (!turn && kind === 'not' && !flights && !listed && !/,|\b(?:but|and) /i.test(s.slice(Math.max(0, from - 14), from))) {
          const where = /^(land|place|area|region|time)$/.test(got.kind);
          // "quakes in Iceland not today"
          const last = got.kind === 'time' && !letters(s.slice(l[size - 1].to));
          if (!last && !(where ? /^(from|about|by|in|on|of|near)$/ : /^(from|about|by)$/).test(prep)) return null;
        }
        // "Chinese military launches": what stands right behind belongs to it
        if (!/^(time|topic|subject|joined)$/.test(got.kind) && kind !== 'non') {
          let n = size;
          while (
            n < l.length &&
            !l[n - 1].end &&
            !STOP.test(l[n].word) &&
            !plain(l[n].word) &&
            !topicOf(l[n].word) &&
            !(flights && ROCKETS.test(l[n].word)) &&
            n < size + 3
          )
            n++;
          const hits = n => {
              const t = testOf({ text: s.slice(l[0].from, l[n - 1].to) });
              return !!t && all.some(t);
            },
            first = s.slice(l[0].from, l[size - 1].to),
            listedWord = w => flying.some(i => hasWord(i, w.word)),
            // "Russian gas" is no more than that, and "Russian waters" are all of Russia
            kindOfIt = got.kind === 'land' && !prep && !fold(x.countries.named(first)[0]?.land || '').startsWith(fold(first)) && !GENERAL.test(l[size]?.word); // prettier-ignore
          const k = Array.from({ length: n - size }, (_, i) => n - i).find(hits);
          if (k) size = k;
          else if (n > size && (flights ? l.slice(size, n).every(listedWord) : kindOfIt)) size = n;
        }
      } else {
        // words that nothing here knows
        let n = 0;
        while (n < l.length && (!n || !l[n - 1].end) && !STOP.test(l[n].word)) n++;
        const upTo = n => l.slice(0, n).some(w => !plain(w.word)) && s.slice(l[0].from, l[n - 1].to),
          bare = n => l.slice(0, n).every(w => !plain(w.word)),
          /** Whether the collection has an entry with the first n of them. */
          found = n => bare(n) && all.some(testOf({ text: upTo(n) }) || (() => false)),
          rest = s.slice(l[n - 1]?.to ?? pos),
          ends = /^\W*$|^,? (?:and|or|nor|&) |^, /.test(rest);
        if (!n || !upTo(n)) break;
        if (!turn) {
          // "outbreaks in Norway but not cholera", "outbreaks, not cholera", "outbreaks not cholera" when there is any
          const tie = / (but|and) (?:just )?$|, (?:just )?$/i.exec(s.slice(0, from).replace(/not $/i, '')),
            butNot =
              kind === 'not' &&
              ends &&
              (tie?.[1] === 'but'
                ? new RegExp(`${B}${LIST}(?!\\p{L})`, 'iu').test(before)
                : listed && (!!tie || (!flights && found(n)))),
            // "news on cuba but without congress"
            butWithout =
              kind === 'often' &&
              /^,? ?but /i.test(s.slice(before.length, from)) &&
              new RegExp(`^${LIST} (?:about|on|in|from|of) `, 'iu').test(before),
            able =
              kind === 'non'
                ? flights || new RegExp(`^ ${LIST}(?!\\p{L})`, 'iu').test(s.slice(l[0].to))
                : flights
                  ? !strict || (kind === 'not' && !!prep) || butNot
                  : kind === 'sure' ||
                    ((/^(often|but|no)$/.test(kind) || (kind === 'not' && prep)) && listed) ||
                    butNot ||
                    butWithout;
          if (!able || (!flights && l.slice(0, n).filter(w => !plain(w.word)).length > 2)) break;
        }
        got = joinAt(s, l, n, '', broad(before) || (kind === 'but' && !before.trim()));
        known = !!got;
        size = got?.size || (kind === 'non' ? 1 : n);
        /* The next of a list is what stands there up to the next comma, "and" or "or", when no small word is in it: "except mers, mpox",
           but not "without crew, NASA says". Where the question goes on behind it, the collection has to have it: "mers, mpox in Africa". */
        if (turn && !known) {
          const tied = /(?:and|or|nor|&) (?:\p{L}+ )?$/iu.test(s.slice(from, l[0].from)),
            whole = ends && (tied || (bare(n) && n < 4 && (kind === 'sure' || listed || flights || found(n))));
          if (!whole) size = [3, 2, 1].find(m => m <= n && found(m)) || 0;
          if (!size) break;
        }
        if (flights) loose = true;
      }
      const text = s.slice(l[0].from, l[size - 1].to),
        start = said >= 0 && kind !== 'non' ? said : l[0].from;
      // "Indonesian waters", "Russian rockets": the second word goes with it and says nothing more
      if (got && size < l.length && !l[size - 1].end) {
        const next = l[size].word;
        if ((flights && kind !== 'non' && ROCKETS.test(next)) || (/^(land|area)$/.test(got.kind) && GENERAL.test(next))) size++;
      }
      const to = l[size - 1].to;
      out.push({ said: s.slice(start, to), text, kind: known ? got.kind : '', prep: prep || lead || '', parts: got?.parts });
      if (!turn) lead = prep;
      pos = last = to;
      if (kind === 'non') break;
      const sep = /^,? (?:and|or|nor|&) (?:also )?(?:not |without |except |no )?|^, ?(?:not |without |except |no )?|^ ?\/ ?/i.exec(s.slice(pos)); // prettier-ignore
      if (!sep || !letters(s.slice(pos + sep[0].length))) break;
      pos += sep[0].length;
    }
    return out.length ? { pieces: out, to: last, loose } : null;
  };
  /* ---- a piece as a test for an item, or null when it names nothing ---- */
  const testOf = ({ text, kind, prep, parts }, context) => {
    if (parts) {
      const l = parts.map(p => testOf(p, context));
      return l.every(Boolean) ? i => l.every(t => t(i)) : null;
    }
    if (kind === 'topic') {
      const t = topicOf(text);
      return i =>
        t[1].includes(i.feed) ||
        (i.feed !== 'launches' && !!wordsIn(i).text.match(t[2]) && (t[0] !== 'launches' || canBe(wordsIn(i).text.trim(), false)));
    }
    if (kind === 'subject') {
      const id = subjectOf(text);
      return i => i.feed !== 'launches' && (subjectsOf(i).has(id) || hasWord(i, text));
    }
    if (kind === 'fixed') return i => i.feed === 'launches' && !i.loose;
    const names = namesIn(inFull(text)),
      upper = names.left.replace(/(?<!\p{L})us(?!\p{L})/gu, 'US'),
      places = countries.places(upper),
      lands = countries.named(upper).map(n => n.land),
      areas = countries.areas(upper),
      regions = countries.regions(upper).filter(r => !areas.some(a => a.said === r)),
      time = (!kind || kind === 'time') && timeOf(kind ? text : names.left.trim(), now),
      dated = time || (kind === 'time' && PART.test(text)),
      left = areas.reduce((t, a) => t.replace(a.said, ' '), countries.without(inFull(upper))),
      words = dated
        ? []
        : left
            .split(/[^\p{L}\p{N}.-]+/u)
            .map(w => w.replace(/^[.-]+|[.-]+$/g, ''))
            .filter(w => w && (w.length > 2 || kind === 'proper' || capitals(w) || /^\d\p{L}$|^\p{L}\d$/u.test(w)) && !plain(w)),
      both = [],
      fly = testsOf(names, flying).map(t => t.test),
      read = names.all.map(n => i => wordsIn(i).text.includes(` ${n.key} `) || wordsIn(i).text.includes(plainText(n.said)));
    if (places.length) both.push(i => places.some(p => atPlace(i, p)));
    else if (lands.length) {
      // "not from Russia" is about the site, "without Russia" also about a Soyuz from Kazakhstan
      const site = i => i.feed === 'launches' && /^(from|in|at)$/.test(prep);
      both.push(i => lands.some(c => (site(i) ? i.cc.includes(c) : landsIn(i, countries).has(c))));
    }
    if (areas.length) both.push(i => areas.some(a => inArea(i, a, countries)));
    // the Indian Ocean
    for (const r of regions) both.push(i => wordsIn(i).text.includes(` ${fold(r).replace(/n?s?$/, '')}`));
    if (dated) {
      const t = dayTest(text, time, context);
      if (!t) return null;
      both.push(t);
    }
    if (words.length) {
      const [f, o] = [flying, others].map(within =>
        searchTerms(words.join(' '), null, { within, hacked: within === others }).map(t => t.test),
      );
      fly.push(...f);
      read.push(...o);
      // "Donald Trump" is mostly called by his last name alone
      const [first, last] = words;
      if (words.length === 2 && /^\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+$/u.test(text.trim())) {
        const own = others.filter(i => hasWord(i, first, true));
        if (own.length > 1 && own.every(i => hasWord(i, last, true)) && x.items.some(i => i.w?.has(fold(last)))) {
          read.splice(read.length - o.length, o.length, i => hasWord(i, last, true));
        }
      }
    }
    if (!both.length && !fly.length && !read.length) return null;
    return i => both.every(t => t(i)) && (i.feed === 'launches' ? fly : read).every(t => t(i)) && (both.length || (i.feed === 'launches' ? fly : read).length > 0); // prettier-ignore
  };
  /** A day or a time. "Fridays" are all of them, and "the 12th" is that of the month the question asks about. */
  const dayTest = (text, time, context) => {
    const s = fold(text),
      fixed = (i, p) => !(i.loose && p.to - p.from < 27 * DAY),
      inside = i => [context.back, context.ahead].some(p => i.at >= p.from && i.at < p.to),
      weekday = DAYS.findIndex(d => new RegExp(`^${d}s?$`).test(s)),
      nth = /^(?:the )?(\d{1,2})(?:st|nd|rd|th)$/.exec(s);
    // "except on Friday" is every Friday of the time meant, and so is "not on a weekend"
    if (weekday >= 0) return i => !i.loose && new Date(i.at).getDay() === weekday;
    const part = PART.exec(s);
    if (part && (context || !time)) {
      if (!context) return null;
      const n = { two: 2, three: 3 }[part[2]] || +part[2] || 1,
        size = { day: 1, week: 7, weekend: 2 }[part[3]] * n * DAY,
        spans = [context.back, context.ahead].filter(p => p.to < Infinity && p.from > 0).map(({ from, to }) => {
          if (part[3] === 'half') return part[1] === 'first' ? [from, (from + to) / 2] : [(from + to) / 2, to];
          if (/last|final/.test(part[1])) return [to - size, to];
          const skip = { first: 0, second: 1, third: 2 }[part[1]] * (size / n);
          return [from + skip, from + skip + size];
        }); // prettier-ignore
      return spans.length ? i => !i.loose && spans.some(([a, b]) => i.at >= a && i.at < b) : null;
    }
    if (/^(?:the |a )?week ?ends?$/.test(s)) return i => !i.loose && new Date(i.at).getDay() % 6 === 0;
    if (nth && context) return i => !i.loose && new Date(i.at).getDate() === +nth[1] && inside(i);
    return i => [time.back, time.ahead].some(p => i.at >= p.from && i.at < p.to && fixed(i, p));
  };

  /** Whether "no ... launches" names something: who or what it is, or a word that the list asked about has in a title. */
  const isList = (name, what) => {
    const on = topicOf(what)?.[1] || [],
      has = (i, w) =>
        on.includes(i.feed) && (i.feed === 'launches' ? testOf({ text: w })?.(i) : plainText(i.title).includes(plainText(w)));
    return name.split(/,? (?:or|and|&) |, /i).every(w => !!kindOf(w) || (!plain(w) && all.some(i => has(i, w))));
  };

  /* ---- the question itself ---- */
  let q = typed
      .replace(/(?:,? (?:please|pls|thanks|thank you)|, (?:the )?\p{L}+est first)+[.!]*$/iu, '')
      // "no launches from China", "nothing about Trump", "I don't want news about Trump"
      .replace(/^no (news|headlines|stories) (?=(?:from|by|about|on) [^,:?]{2,40}$)/i, '$1 not ')
      // "no launches from China this week" rather asks whether there are any
      .replace(/^no ((?:rocket )?launches) (?=(?:from|by|about) [^,:?]{2,40}$)/i, (said, what, at, all) =>
        SOMETIME.test(all) ? said : `${what} not `,
      )
      .replace(
        /^(?:i (?:don['’]?t|do not) want (?:any |to (?:see|read|hear) )*(?:news|anything|headlines|stories)|nothing) (?=(?:about|from|by|on) [^,:?]{2,40}$)/i,
        'news not ',
      ) // prettier-ignore
      // "no SpaceX launches", "no Trump news today". With a question mark it asks whether there are none, and so does "no MERS outbreaks in China"
      .replace(NONE, (said, name, what, more) =>
        !more.includes('?') && (/^(?:news|headlines|stories)$/i.test(what) || !letters(more)) && isList(name, what)
          ? `${what}${more} except ${name}`
          : said,
      )
      .replace(/(?<=\p{L}{2})\/(?=\p{L}{2})/gu, ' / ')
      .replace(/\s+/g, ' ')
      .trim(),
    loose = false;
  if (/\d|day|(?<!\p{L})(?:mon|tue|wed|thu|fri|sat|sun)/iu.test(q)) {
    const way = Math.min(...WAYS.flatMap(([, re]) => [...q.matchAll(re)].map(m => m.index + m[0].length)));
    if (way < Infinity) q = q.slice(0, way) + eachDay(q.slice(way));
  }
  const found = [];
  for (let turn = 0; turn < 8; turn++) {
    const at = WAYS.flatMap(([kind, re]) =>
      [...q.matchAll(re)].map(m => ({ kind, from: m.index, to: m.index + m[0].length })),
    ).sort((a, b) => a.from - b.from || b.to - a.to);
    let cut = null;
    for (const m of at) {
      const before = q.slice(0, m.from),
        got = pieces(q, m.to, m.kind, before);
      if (!got) continue;
      // a headline that is asked for as it stands: “Ceasefire holds except in Khartoum”
      const said = plainText(q.slice(m.from, got.to)),
        long = plainText(q).trim().split(' ');
      if (long.length > 3 && others.some(i => wordsIn(i).text.includes(said) && long.every(w => wordsIn(i).text.includes(` ${w} `)))) return null; // prettier-ignore
      cut = { ...m, ...got };
      break;
    }
    if (!cut) break;
    found.push(...cut.pieces);
    loose ||= cut.loose;
    q =
      `${q.slice(0, cut.from).replace(/(?:,| and| or| but| that| which| who| are| is| were| was| with)+ ?$/i, '')} ${q.slice(cut.to)}`
        .replace(/\s+/g, ' ')
        .replace(/^[\s,;:]+(?:(?:and|or|but) )?| (?=[,?!.;])/gi, '')
        .trim();
  }
  if (!found.length) return null;
  const context = timeIn(fold(namesIn(inFull(q)).left), now),
    out = found.map(p => ({ said: p.said, kind: p.kind, test: testOf(p, context) }));
  return out.some(p => p.test) || found.some(p => p.kind === 'time')
    ? { q, out: out.filter(p => p.test), lost: out.filter(p => !p.test), loose }
    : null;
}
