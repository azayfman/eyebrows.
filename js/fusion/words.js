import { fold } from '../core/dom.js';
// Words: how the search, the watch words, the analyst and the stories read a text. Works on plain data.

export const plainText = s =>
  ` ${fold(s)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
/** Scripts that put no spaces between words. */
export const noSpaces = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const doubled = /([bdfgmnprt])\1$/;
/** "strikes", "striking" and "strike" -> "strik". Rough, and only for comparing headlines, where it takes several words in common. */
export function stem(w) {
  if (w.length < 4 || /\d/.test(w)) return w;
  let s = w
    .replace(/ies$/, 'y')
    .replace(/(ss|sh|ch|x)es$/, '$1')
    .replace(/([^su])s$/, '$1');
  if (/^erupt/.test(s)) return 'erupt';
  if (s.length > 5) s = s.replace(/(ing|ed)$/, '').replace(doubled, '$1');
  else if (/(nn|gg|bb|pp|tt)ed$/.test(s)) s = s.slice(0, -3); // banned, bagged
  return s.length > 3 ? s.replace(/e$/, '') : s;
}

/* ---- short forms ---- */
const LONG = { s: ' is', ll: ' will', re: ' are', ve: ' have', d: ' would', m: ' am' };
/**
 * A question as it is typed or spoken, with its apostrophes set right: phones write them in several ways or leave them out. "Whens the
 * next one" -> "When's the next one", "todays news" -> "today's news". own(word): whether it is a name, as in "Irans president".
 */
export const spoken = (q, own = () => false) =>
  String(q)
    .replace(/[\u2018\u2019\u201b\u02b9\u02bc\u2032\u00b4\u0060\uff07]/g, "'")
    .replace(/\b(lift|blast|take)[- ](offs?)\b/gi, '$1$2')
    .replace(/\b(what|when|where|why|how|who)(s|ll|re|ve|d)\b/gi, (m, w, end) => (/^whore$/i.test(m) ? m : `${w}'${end}`))
    .replace(/\b(today|tonight|tomorrow|yesterday|(?:this|next|last) (?:week|month|year))s\b/gi, "$1's")
    .replace(/\b(january|february|march|april|june|july|august|september|october|november|december)s\b/gi, "$1's")
    .replace(/(?<![\p{L}\p{N}'.-])(\p{L}{4,})s(?![\p{L}\p{N}'-])/gu, (m, w) =>
      !/^(turkey|jordan|jersey|guinea|chad)$/i.test(w) && own(w) && !own(m) ? `${w}'s` : m,
    );
/** The same without any short form: "When's Falcon 9's next flight" -> "When is Falcon 9 next flight". For spoken() texts. */
export const inFull = q =>
  q
    .replace(/\b(what|when|where|why|how)'d\b/gi, '$1 did')
    .replace(
      /\b(what|when|where|why|how|who|that|there|here|it|he|she|i|you|we|they)'(s|ll|re|ve|d|m)\b/gi,
      (m, w, end) => w + LONG[end.toLowerCase()],
    ) // prettier-ignore
    .replace(/(?<=[\p{L}\p{N}])'(s|ll|re|ve|d)(?![\p{L}\p{N}])/giu, '')
    .replace(/'/g, '');

/* ---- the forms of a word ----
   Somebody who types "hospital" means hospitals, and not hospitality. Somebody who types "Europe" means European leaders as well. So a
   word is looked for in all its forms and with the endings that keep its meaning, and not just as the beginning of any longer word
   ("mine" is no minister, "store" no storm). Only a word that stands nowhere at all is taken as the beginning of one, see below. */
const NO_PLURAL = new Set('news mars less us this his was has its always perhaps series species'.split(' ')),
  ONE_SOUND = /^[^aeiou]*[aeiou][^aeiouwxy]$/; // plan, stop, hit: the last letter is doubled, planned
/* Words that belong together and that no ending links. */
const KIN = new Map();
for (const l of `quake earthquake|woman women|man men|child children|foot feet|life lives|thief thieves|crypto cryptocurrency|globe global
|tribe tribal|crime criminal|volcano volcanic|violence violent|independence independent|terror terrorist terrorism|islam islamic islamist
|diplomat diplomacy diplomatic|democracy democratic democratise democratize|migrant migration|immigrant immigration|critic criticism criticize criticise
|tourist tourism|vaccine vaccinate|evacuate evacuee|apply application|destroy destruction|fail failure|injure injury|depart departure
|die dying dead death|bury burial|strike struck|shoot shot|fight fought|steal stole stolen|sink sank sunk|win won winner|bid bidder|run ran runner|flee fled|build built
|send sent|sell sold|buy bought|hold held|lose lost|speak spoke spoken|break broke broken|choose chose chosen|drive drove driven
|fall fell fallen|hide hid hidden|freeze froze frozen|rob robber robbery|drug drugged|defence defense|centre center|theatre theater
|labour labor|harbour harbor|neighbour neighbor|colour color|armour armor|programme program|antarctica antarctic`
  .replace(/\n/g, '')
  .split('|')
  .map(x => x.split(' ')))
  for (const w of l) KIN.set(w, l);
/* Words that look like a form of a shorter one and are another word: a counter does not belong to "count". */
const OTHER =
  `several(?:ly)? statements? department(?:s|al)? apartments? internal(?:s|ly)? personal(?:ly|i[sz]ed?)? officials? officially critical(?:ly)?
  median organi[sz](?:e[drs]?|ers|ing|ations?) authori[sz](?:e[ds]?|ing|ations?) central(?:ly)? corner(?:s|ed|ing)? counter(?:s|ed|ing)?
  showers? tower(?:s|ing)? champions? sections? station(?:s|ed|ing)? question(?:s|ed|ing)? matters? summers? batter(?:y|ies) classical
  partial(?:ly)? general(?:s|ly)? passports? transport(?:s|ed|ing)? pressures? creatures? pleasures? director(?:y|ies) inventor(?:y|ies)
  accessor(?:y|ies) committees? victorians? freeman confidential(?:ly|ity)? colonial(?:s|ism|ist|ists)? brokers? brokerage republicans?
  responsib(?:le|ly|ility|ilities) positives? positively
  democratic(?:ally)? (?:spring|mans|west|wake|green|fair|bloom)field tribunals? starships?`
    .split(/\s+/)
    .map(x => [x, new RegExp(`^(?:${x})$`)]);
/** The words that this one can be a form of: "planned" -> planned, plan. "European" -> european, europe. */
function rootsOf(w) {
  const out = new Set([w]),
    cut = (re, ...ends) => {
      const r = re.exec(w)?.[1];
      if (r) for (const e of ends) out.add(r + e);
    };
  cut(/^(.{2,})ies$/, 'y');
  cut(/^(.{2,})ied$/, 'y', 'ie');
  if (w.length > 3) cut(/^(.*(?:s|x|z|ch|sh|o))es$/, '');
  cut(/^(.{3,}s)es$/, 'is'); // crises
  if (w.length > 3 && !NO_PLURAL.has(w)) cut(/^(.*[^sui])s$/, '');
  const did = /^(.{3,})(?:(?<!e)ed|ing)$/.exec(w)?.[1];
  if (did && /[aeiouy]/.test(did)) {
    if (!ONE_SOUND.test(did)) out.add(did);
    if (!/[aeio]$/.test(did)) out.add(did + 'e');
    if (/([bdfgklmnprtz])\1$/.test(did)) out.add(did.slice(0, -1));
  }
  cut(/^(.{4,}[st])ions?$/, '', 'e'); // eruption, evacuation
  cut(/^(.{3,}[aeiou])sions?$/, 'de'); // invasion, explosion
  if (!/^(median|guardian|veteran|african|american|republican)s?$/.test(w)) cut(/^(.{5,})ans?$/, ''); // european
  cut(/^(.{5,}a)ns?$/, ''); // african
  if (!/^(personal|internal|official|hospital|capital|informal|general|tribun)/.test(w))
    cut(/^(.{6,}|coast|natur|arriv|remov)al(?:ly)?$/, '', 'e'); // coastal, agricultural
  cut(/^(?!confident|colon)(.{5,})ial(?:ly)?$/, '', 'y'); // presidential, industrial
  cut(/^(?!offic|spec|artific)(.{3,}c)ial(?:ly)?$/, 'e'); // financial, commercial
  cut(/^(?!crit)(.{4,})ical(?:ly)?$/, 'y', 'ic', 'ics');
  cut(/^(?!gener|plast|crit)(.{5,})ic$/, 'y', 'e'); // economic, climatic
  cut(/^(?!gener|numer)(.{5,})ous$/, ''); // dangerous
  const z = /^(.{4,}i)([sz])(e[drs]?|ing|ations?)$/.exec(w); // organised, organized
  if (z) out.add(z[1] + (z[2] === 's' ? 'z' : 's') + z[3]);
  for (const r of [...out]) for (const k of KIN.get(r) || []) out.add(k);
  return [...out];
}
/* The second half of words that are written in one: wartime, airstrikes, heatwave, gunmen. */
const HALVES =
  'attacks?|security|criminals?|crimes?|currenc(?:y|ies)|space|falls?|storms?|waters?|fires?|fight(?:ers?|ing)|keep(?:ers?|ing)|makers?|workers?|strikes?|waves?|slides?|ships?|craft|planes?|ports?|fare|time|fields?|zones?|power|bases?|m[ae]n|wom[ae]n|wide|care|(?:east|west)(?:ern)?';
const IN_TWO = new RegExp(`^(.{3,})(${HALVES})$`),
  // first halves: whatever follows belongs to them, cyberattack, cryptocurrency, cryptographic
  OPEN = /^(cyber|crypto|narco|petro|nano)$/;
/* Names that are made of everyday words. Who asks for democracy does not mean the Democratic Republic of Congo, and not the Democrats
   either, whose majority and candidates are called democratic. */
const NAMED =
    / (?:(?:people s |arab )?democratic (?:people s )?republic(?: of(?: the)? (?:congo|korea))?|islamic (?:republic|emirate)(?: of \p{L}+)?|islamic revolution(?:ary)? guards?(?: corps)?|united (?:states|nations|kingdom|arab emirates)|global voices)(?= )/gu,
  PARTY =
    / democratic(?= (?:party|majorit\p{L}+|minorit\p{L}+|candidates?|nominees?|nomination|primar\p{L}+|presidential|senat\p{L}+|congress\p{L}+|house|governors?|mayors?|leaders?|lawmakers?|representatives?|sen|rep|gov|caucus|national|convention|socialists?|voters?|donors?|strategists?|rivals?|opponents?|challengers?|front ?runners?|strongholds?|controlled|led|run) )/gu;
/** All forms of a word as the inside of a pattern. more: also with the endings that make other words of the same meaning. */
function formsOf(w, more) {
  const out = [];
  for (const r of rootsOf(w)) {
    const e = /e$/.test(r) && r.slice(0, -1),
      y = /[^aeiou]y$/.test(r) && r.slice(0, -1),
      short = ONE_SOUND.test(r),
      last = r.at(-1);
    out.push(r);
    if (!NO_PLURAL.has(r + 's')) out.push(y ? y + 'ies' : /(s|x|z|ch|sh|o)$/.test(r) ? r + '(?:es|s)' : r + 's');
    if (r.length > 2)
      out.push(
        y
          ? `${y}ied|${r}ing`
          : e
            ? `${e}(?:ed|ing|ers?)`
            : short
              ? `${r + last}(?:ed|ing${r.length > 3 ? '|ers?' : ''})` // a cop has nothing to do with copper
              : /ic$/.test(r)
                ? `${r}k(?:ed|ing|ers?)` // trafficking
                : /[aeiou][lmpt]$/.test(r)
                  ? `${r}${last}?(?:ed|ing|ers?)` // kidnapped, signalled
                  : `${r}(?:ed|ing|ers?)`,
      );
    if (!more) continue;
    if (OPEN.test(r)) out.push(r + '\\p{L}*');
    const two = IN_TWO.exec(r);
    if (two) out.push(`${two[1]} ${two[2]}s?`); // ceasefire is also written cease-fire
    if (r.length > 3 || /^(air|war|gun|oil|gas|sea|sun|ice|jet|law|spy)$/.test(r)) out.push(`${r}(?:${HALVES})`);
    if (r.length > 3) out.push(`${r}(?:ern|ics?|ical|ly)`);
    if (r.length > 3 && /a$/.test(r) && r !== 'mega') out.push(r + 'ns?'); // africa, asia
    if (r.length > 4) {
      out.push(
        `${r}(?:als?|ally|alists?|alism|ial|ially|ions?|ations?|ists?|isms?|i[sz](?:e[ds]?|ing|ations?)|ments?|ians?|ors?|ives?|[ai]ble|ful|less|ships?|ware|like|ous|ously|ness|en(?:s|ed|ing)?|ees?)`,
      );
      if (/(ment|[st]ion|dget|planet)$/.test(r)) out.push(r + 'ary'); // parliamentary, but no secretary
      if (/nd$/.test(r)) out.push(r.slice(0, -1) + 'sions?'); // expand, suspend
      if (e) {
        out.push(`${r}ans?|${e}(?:ives?|ory)`); // european
        if (/[sz]e$/.test(r)) out.push(e + 'ures?'); // close, seize
        if (/ce$/.test(r)) out.push(e + 'ial(?:ly)?'); // finance, commerce
        if (/[aeiou]de$/.test(r)) out.push(r.slice(0, -2) + 'sions?'); // invade, explode
        if (/uce$/.test(r)) out.push(e + 'tions?'); // reduce
      }
    }
    if (e && e.length > 4) out.push(`${e}(?:ions?|ations?|ors?|able|al|ally|ic|ically|i[sz]ed|i[sz]ation)`);
    if (e && e.length > 5) out.push(`${e}(?:ists?|ism)`); // extreme, but active is no activist
    if (/ify$/.test(r)) out.push(y + 'ications?');
    if (y && y.length > 4 && y !== 'alban') out.push(`${y}(?:ics?|ical|ically|ists?|ial|ially|ians?)`);
  }
  return out.join('|');
}
const patterns = new Map();
function patternOf(w, more) {
  const k = (more ? '+' : '=') + w;
  let re = patterns.get(k);
  if (!re) {
    if (patterns.size > 2000) patterns.clear();
    // a number, or a word of two letters, has no forms
    const forms = /^\p{L}{3,}$/u.test(w) ? formsOf(w, more) : w,
      roots = rootsOf(w),
      other = OTHER.filter(o => !roots.some(r => o[1].test(r)))
        .map(o => o[0])
        .join('|'); // unless it is the word asked for
    patterns.set(k, (re = new RegExp(` (?!(?:${other}) )(?:${forms}) `, 'u')));
  }
  return re;
}

/* An abbreviation typed in capitals (WHO, US, IT) is not the everyday word written the same way. */
const oneWord = s => s.replace(/(?<![\p{L}\p{N}])(?:\p{Lu}\.){2,}/gu, x => x.replaceAll('.', ''));
export const capitals = w => (/^\p{Lu}{2,4}$/u.test(oneWord(w.trim())) ? oneWord(w.trim()) : '');
/** The words a text writes in capitals. A text that is all capitals says nothing about any of them. */
function inCapitals(s) {
  const l = oneWord(s).match(/[\p{L}\p{N}]+/gu) || [],
    caps = l.filter(w => /^\p{Lu}{2,}s?$/u.test(w));
  return l.length > 3 && caps.length > l.length * 0.6 ? [] : caps.map(w => w.replace(/s$/, ''));
}
/* A launch for the armed forces often only says for whom: "a classified mission for the United States Space Force". */
const ARMED =
  /\bspace forces?\b(?! (?:base|station))|\bnational reconnaissance office\b|\b(?:ministry|department) of defen[cs]e\b|\bnational defen[cs]e\b|\bdefen[cs]e forces?\b|\barmed forces\b|\bair force\b(?! (?:base|station))/i;
const read = new WeakMap();
/** What can be searched in an item: { text: all its words between spaces, bare: the same without names made of everyday words, such as
    "Democratic Republic of Congo" and "Global Voices", said: those of the item itself, caps: words in capitals }. */
export function wordsIn(x) {
  let o = read.get(x);
  if (!o || o.cc !== x.cc) {
    const armed = x.feed === 'launches' && ARMED.test(`${x.run || ''} . ${x.text || ''}`) ? ' military' : '',
      said = `${x.title} ${x.text || ''} ${(x.tags || []).join(' ')}${armed}`,
      text = plainText([said, x.kind === 'News' ? '' : x.kind, x.src, x.via, (x.cc || []).join(' ')].join(' '));
    o = {
      cc: x.cc,
      text,
      bare: text.replace(NAMED, '').replace(PARTY, ' democrats'),
      said: plainText(said),
      caps: new Set([x.title, x.text || ''].flatMap(inCapitals)),
    };
    read.set(x, o);
  }
  return o;
}
/** Whether an item has a word, in any of its forms. whole: only the word itself, so "Niger" is no Nigerian. */
export function hasWord(x, w, whole = false) {
  const o = wordsIn(x),
    k = plainText(w).trim();
  if (!k) return false;
  if (noSpaces.test(k)) return o.text.replaceAll(' ', '').includes(k.replaceAll(' ', ''));
  if (k.includes(' ')) return o.text.includes(` ${k}`);
  // in a name only the word itself counts, and none of its other forms
  return patternOf(k, !whole).test(o.bare) || o.text.includes(` ${k} `);
}

/* How ransomware.live files the victims, by the words people use for them: the words, and how the line of business begins. */
const TRADES = [
  [/^(hospitals?|clinics?|doctors?|medical|health ?care|pharmac(y|ies)|dentists?)$/, 'Healthcare'],
  [/^(banks?|insurers?|insurances?|financial)$/, 'Financial Services'],
  [/^(schools?|universit(y|ies)|colleges?|education)$/, 'Education'],
  [/^(factor(y|ies)|manufactur(ers?|ing))$/, 'Manufacturing'],
  [/^(shops?|stores?|retail(ers?)?|supermarkets?)$/, 'Retail'],
  [/^(hotels?|restaurants?|casinos?|hospitality)$/, 'Hospitality'],
  [/^(governments?|ministr(y|ies)|cit(y|ies)|towns?|count(y|ies)|councils?|municipalit(y|ies)|sheriffs?)$/, 'Government'],
  [/^(airlines?|airports?|logistics|railways?|shipping|transport(ation)?)$/, 'Transportation'],
  [/^(energy|power|utilit(y|ies)|electricity)$/, 'Energy'],
  [/^(farms?|farmers?|farming|agriculture|food)$/, 'Agriculture'],
  [/^(law(yers?)?|accountants?|consultants?)$/, 'Professional Services'],
  [/^(tech|software|technology)$/, 'Technology'],
  [/^(telecoms?|telecommunications?)$/, 'Telecommunication'],
];
const HACKED = /^(hack(s|ed|ers?|ing)?|breach(es|ed)?|cyber ?attack(s|ed)?|victims?)$/;
export const tradeOf = w => TRADES.find(([re]) => re.test(fold(w)))?.[1] || '';
const inTrade = (x, trade) => x.feed === 'ransom' && (x.text || '').startsWith(trade);

/* Endings that make another word of one: nobody who types "hospital" means hospitality, nor an important thing with "import". */
const APART = '(?:it(?:y|ies)|an(?:t|ts|ce|ces)|ar(?:y|ies)|[ai]bl[ey]|ets?|i[sz]\\p{L}*|er\\p{L}*)';
/**
 * What somebody searches for, as a list of { say, test(item), trade, begins }. Words count in any order, "words in quotation marks"
 * stand together, abbreviations in capitals are only found in capitals, and "Japanese" also finds what is only filed under Japan.
 * within: all items that are searched. A word that stands in none of them, in no form, is taken as the beginning of longer ones, and
 * then begins is true. typing: the last word may not be finished yet, so there that goes for a few letters as well.
 * hacked: the question is about hacking. Then "hospitals" are also the victims filed under healthcare, and every victim was "hacked".
 */
export function searchTerms(
  q,
  countries,
  { within = [], typing, hacked = /\b(ransom\w*|hack\w*|gangs?|cyber\w*|breach\w*|victims?)\b/i.test(q) } = {},
) {
  const out = [];
  let left = String(q).replace(/[“”„"]([^“”„"]+)[“”"]/g, (_, p) => {
    if (plainText(p).trim()) out.push({ say: p.trim(), test: x => wordsIn(x).text.includes(plainText(p)) });
    return ' ';
  });
  // "7.1", "T-0": letters and figures that stand alone only mean something together
  left = oneWord(left).replace(
    /(?<![\p{L}\p{N}.])[\p{L}\p{N}](?:[.,:/-][\p{L}\p{N}])+(?![\p{L}\p{N}]|[.,:/-][\p{L}\p{N}])\.?/gu,
    p => {
      const say = p.replace(/\.$/, ''),
        // "A.I" without its last dot is still AI
        short = /^\p{L}(\.\p{L})+$/u.test(say) && say.replaceAll('.', '').toUpperCase();
      out.push({ say, test: x => wordsIn(x).text.includes(plainText(say)) || (!!short && wordsIn(x).caps.has(short)) });
      return ' ';
    },
  );
  for (const c of countries ? countries.named(left) : []) {
    left = left.replace(c.said, ' ');
    out.push({ say: c.said, test: x => x.cc.includes(c.land) || hasWord(x, c.said, true) });
  }
  const words = oneWord(left)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(w => w.length > 1 || noSpaces.test(w));
  // "air strikes" also stands as one word
  const joined = words.slice(1).map((w, i) => {
    const one = fold(words[i] + w);
    return /^\p{L}{3,}$/u.test(words[i]) && /^\p{L}{3,}$/u.test(w) && within.some(x => hasWord(x, one)) && one;
  });
  words.forEach((w, i) => {
    const k = fold(w),
      ones = [joined[i - 1], joined[i]].filter(Boolean),
      caps = capitals(w),
      trade = hacked ? tradeOf(w) : '',
      has = trade
        ? x => hasWord(x, w) || inTrade(x, trade)
        : hacked && HACKED.test(k)
          ? x => x.feed === 'ransom' || hasWord(x, w)
          : x => hasWord(x, w) || ones.some(o => hasWord(x, o)),
      last = typing && i === words.length - 1 && /[\p{L}\p{N}]$/u.test(q);
    if (caps) out.push({ say: w, test: x => wordsIn(x).caps.has(caps) });
    else if (last && !within.some(has)) out.push({ say: w, test: x => wordsIn(x).text.includes(' ' + k) });
    else {
      const longer =
          within.length > 0 && /^\p{L}{5,}$/u.test(k) && !within.some(has) && new RegExp(` ${k}(?!${APART} )\\p{L}`, 'u'),
        begins = longer && within.some(x => longer.test(wordsIn(x).text));
      out.push({ say: w, trade, begins, test: begins ? x => longer.test(wordsIn(x).text) : has });
    }
  });
  return out;
}
/**
 * { all: items with all the words, some: those with only some of them, the best first, none: the words that no item has }.
 * A rare word counts more than a common one, and a word that nobody writes (often a typing error) counts for nothing.
 */
export function searchItems(items, terms) {
  const hit = items.map(x => terms.map(t => t.test(x))),
    found = terms.map((_, i) => hit.filter(h => h[i]).length),
    worth = found.map(n => (n ? Math.log(1 + items.length / (1 + n)) : 0)),
    score = h => h.reduce((s, on, i) => s + (on ? worth[i] : 0), 0),
    all = [],
    some = [];
  items.forEach((x, i) => {
    if (hit[i].every(Boolean)) all.push(x);
    else if (hit[i].some(Boolean)) some.push([x, score(hit[i])]);
  });
  // with several words, one everyday word alone is no answer
  const enough = Math.max(...worth) * 0.99;
  return {
    all,
    some: some
      .filter(s => s[1] >= enough)
      .sort((a, b) => b[1] - a[1])
      .map(s => s[0]),
    none: terms.filter((_, i) => !found[i]),
  };
}

/** What has happened comes first, the newest at the top, then what is planned, the soonest at the top. */
export const inOrder = (l, now = Date.now()) =>
  [...l].sort((a, b) => (a.at > now) - (b.at > now) || (a.at > now ? a.at - b.at : b.at - a.at));

/* ---- what an item is about ---- */
const EXCUSE =
  /\b(heart|panic|shark|bear|dog|cyber) ?attacks?\b|\bstrikes? (a )?(deal|agreement|gold|chord)\b|\b(rail|train|doctors?|teachers?|nurses?|pilots?|workers?|general) strikes?\b/gi;
export const SUBJECTS = [
  [
    'conflict',
    'Conflict',
    /\b(wars?|warfare|warzone|(air)?strikes?|bomb(s|ed|ing|ings|ardment)?|drones?|missiles?|shelling|attack(s|ed|ing)?|troops|soldiers?|army|armies|military|militar(y|ies)|militants?|militias?|rebels?|insurgen(t|ts|cy)|jihadists?|cease-?fires?|truces?|hostages?|terror(ism|ists?)?|gunmen|gunfire|violence|displace(d|ment)|invasion|invades?|front ?line|peacekeep(ers?|ing)|fighting|fighters?|clash(es)?|hezbollah|hamas|houthis?|weapons?|warships?|warplanes?|assassinat(ed|ion|ions|es)|pows?|prisoner (swap|exchange)|nato|human shields?|massacres?|airbase)\b/i,
  ],
  [
    'politics',
    'Politics',
    /\b(presidents?|presidential|prime ministers?|pm|ministers?|ministry|parliaments?|parliamentary|elections?|electoral|votes?|voted|voters?|voting|ballots?|referendum|senat(e|ors?)|congress|lawmakers?|legislat(ion|ive|ure|ors?)|governments?|cabinet|opposition|part(y|ies)|coalition|diploma(cy|ts?|tic)|ambassadors?|embass(y|ies)|treat(y|ies)|summit|sanctions?|sanctioned|impeach(ed|ment)?|protest(s|ed|ers?)?|coup|constitution(al)?|supreme court|security council|general assembly|bills?|laws?|decree|deport(s|ed|ation|ations)?|regime|sovereignty|kremlin|white house|premier|chancellor|king|queen|migrants?|refugees?|asylum|visas?|border)\b/i,
  ],
  [
    'economy',
    'Economy',
    /\b(econom(y|ies|ic|ics|ist|ists)|inflation|tariffs?|trade|trading|markets?|stocks?|shares|banks?|banking|oil|gas|fuel|prices?|currenc(y|ies)|dollar|euros?|yuan|debt|budgets?|jobs|unemployment|jobless|interest rates?|gdp|exports?|imports?|shipping|ports?(?!-au)|tax(es|ation)?|invest(ment|ments|ors?)|imf|world bank|wages|recession|bankrupt(cy)?|factor(y|ies)|energy|mining|lithium|supply|business|compan(y|ies)|industry)\b/i,
  ],
  [
    'disaster',
    'Disasters',
    /\b(disasters?|earthquakes?|quakes?|tsunami|volcan(o|oes|ic)|erupt(s|ed|ion|ions|ing)?|floods?|flooding|flooded|storms?|hurricanes?|cyclones?|typhoons?|tornado(es)?|wildfires?|bushfires?|landslides?|mudslides?|avalanches?|droughts?|heat ?waves?|blizzards?|snowfall|crash(es|ed)?|derail(s|ed|ment)?|(building|bridge|mine) collapses?|collapses? kill(s|ed)|capsiz(e|es|ed)|shipwreck|stampede|accidents?|evacuat(e|ed|es|ion|ions)|fires?|blaze|famine|rescue(d|rs)?)\b/i,
  ],
  [
    'health',
    'Health',
    /\b(virus(es)?|outbreaks?|diseases?|cholera|mpox|measles|ebola|influenza|flu|vaccin(e|es|ation|ations)|health|hospitals?|epidemics?|pandemics?|infect(ed|ion|ions|ious)|meningitis|polio|malaria|dengue|zika|cancer|medicines?|doctors?|patients?|nutrition|malnutrition)\b/i,
  ],
  [
    'crime',
    'Crime',
    /\b(police|arrest(s|ed)?|murder(s|ed|er)?|killings?|courts?|trials?|sentenc(e|ed|es)|jail(ed)?|traffick(ing|ers?|ed)|smuggl(ing|ers?|ed)|cartels?|gangs?|gangland|fraud|launder(ing|ed)|corruption|bribe(s|ry)?|shootings?|stabb(ing|ed)|rape|suspects?|crimes?|criminals?|pira(cy|tes)|hijack(ed|ing|s)?|drugs?|cocaine|opioids?)\b/i,
  ],
  [
    'internet',
    'Internet and hacking',
    /\b(hack(s|ed|ers?|ing)?|cyber\w*|ransomware|malware|breach(es|ed)?|spyware|phishing|censor(s|ed|ship)?|internet|social media|whatsapp|telegram|tiktok|vulnerabilit(y|ies)|artificial intelligence|ai|chips?|satellites?)\b/i,
  ],
];
const BY_FEED = {
  quakes: 'disaster',
  gdacs: 'disaster',
  volcanoes: 'disaster',
  who: 'health',
  cyber: 'internet',
  ransom: 'internet',
  ooni: 'internet',
  outages: 'internet',
};
const about = new WeakMap();
/** The subjects of an item, as a set of ids. */
export function subjectsOf(x) {
  let s = about.get(x);
  if (s) return s;
  s = new Set([BY_FEED[x.feed]].filter(Boolean));
  if (x.feed === 'gdelt')
    s.add(/fighting|violence/i.test(x.title) ? 'conflict' : /protest/i.test(x.title) ? 'politics' : 'crime');
  // an attack or an infection means something else there
  else if (x.kind === 'News' && x.feed !== 'cyber') {
    // the headline decides; the first lines only help out where it says nothing
    for (const t of [x.title, x.text]) {
      const clean = (t || '').replace(EXCUSE, ' ');
      for (const [id, , re] of SUBJECTS) if (re.test(clean)) s.add(id);
      if (s.size) break;
    }
  }
  about.set(x, s);
  return s;
}

/* ---- words to watch for ---- */
export const canWatch = w => /[\p{L}\p{N}]/u.test(w);
/** Whether two watch words are the same one. "WHO" is not "who". */
export const sameWatch = (a, b) => fold(a) === fold(b) && capitals(a) === capitals(b);
/**
 * Items that name one of the words as a whole word (or its plural). A word that ends in * also takes longer ones, and one of two to
 * four capitals is only found in capitals. Each item gets hit: the words it was found for.
 */
export function watched(items, words, countries) {
  const tests = words.filter(canWatch).map(w => {
    const k = plainText(w).trim(),
      caps = capitals(w),
      land = countries?.whole(w);
    return [
      w,
      x => {
        if (land && x.cc.includes(land)) return true;
        if (caps) return wordsIn(x).caps.has(caps);
        const t = wordsIn(x).said;
        return noSpaces.test(k)
          ? t.replaceAll(' ', '').includes(k.replaceAll(' ', ''))
          : w.trim().endsWith('*')
            ? t.includes(` ${k}`)
            : t.includes(` ${k} `) || t.includes(` ${k}s `);
      },
    ];
  });
  return items.flatMap(x => {
    const hit = tests.filter(([, f]) => f(x)).map(([w]) => w);
    return hit.length ? [{ ...x, hit }] : [];
  });
}
