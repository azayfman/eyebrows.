import { fold } from '../core/dom.js';
// Words: how the search, the watch words, the analyst and the stories read a text. Works on plain data.

export const plainText = s =>
  ` ${fold(s)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
/** Scripts that put no spaces between words. */
export const noSpaces = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const doubled = /([bdfgmnprt])\1$/;
/** "strikes", "striking" and "strike" -> "strik". A rough cut is enough, as both sides are cut the same way. */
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

/* An abbreviation typed in capitals (WHO, US, IT) is not the everyday word written the same way. */
const oneWord = s => s.replace(/(?<![\p{L}\p{N}])(?:\p{Lu}\.){2,}/gu, x => x.replaceAll('.', ''));
export const capitals = w => (/^\p{Lu}{2,4}$/u.test(oneWord(w.trim())) ? oneWord(w.trim()) : '');
/** The words a text writes in capitals. A text that is all capitals says nothing about any of them. */
function inCapitals(s) {
  const l = oneWord(s).match(/[\p{L}\p{N}]+/gu) || [],
    caps = l.filter(w => /^\p{Lu}{2,}s?$/u.test(w));
  return l.length > 3 && caps.length > l.length * 0.6 ? [] : caps.map(w => w.replace(/s$/, ''));
}
const read = new WeakMap();
/** What can be searched in an item: { text: all its words between spaces, said: those of the item itself, caps: words in capitals, stems }. */
export function wordsIn(x) {
  let o = read.get(x);
  if (!o || o.cc !== x.cc) {
    const said = `${x.title} ${x.text || ''} ${(x.tags || []).join(' ')}`,
      text = plainText([said, x.kind === 'News' ? '' : x.kind, x.src, (x.cc || []).join(' ')].join(' '));
    o = {
      cc: x.cc,
      text,
      said: plainText(said),
      caps: new Set([x.title, x.text || ''].flatMap(inCapitals)),
      stems: new Set(text.trim().split(' ').map(stem)),
    };
    read.set(x, o);
  }
  return o;
}
/** Whether an item has a word: whole: also in another form, but not as the beginning of a longer word. */
export function hasWord(x, w, whole = false) {
  const o = wordsIn(x),
    k = plainText(w).trim();
  if (!k) return false;
  if (noSpaces.test(k)) return o.text.replaceAll(' ', '').includes(k.replaceAll(' ', ''));
  if (k.includes(' ')) return o.text.includes(` ${k}`);
  return k.length < 4
    ? o.text.includes(` ${k} `) || o.text.includes(` ${k}s `)
    : whole
      ? o.stems.has(stem(k))
      : o.text.includes(` ${stem(k)}`);
}

/**
 * What somebody searches for, as a list of { say, test(item) }. Words count in any order, "words in quotation marks" stand together,
 * abbreviations in capitals are only found in capitals, and "Japanese" also finds what is only filed under Japan.
 * typing: the last word may not be finished yet.
 */
export function searchTerms(q, countries, { typing = false } = {}) {
  const out = [];
  let left = String(q).replace(/[“”„"]([^“”„"]+)[“”"]/g, (_, p) => {
    if (plainText(p).trim()) out.push({ say: p.trim(), test: x => wordsIn(x).text.includes(plainText(p)) });
    return ' ';
  });
  for (const c of countries ? countries.named(left) : []) {
    left = left.replace(c.said, ' ');
    out.push({ say: c.said, test: x => x.cc.includes(c.land) || hasWord(x, c.said, true) });
  }
  const words = oneWord(left)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(w => w.length > 1 || noSpaces.test(w));
  words.forEach((w, i) => {
    const caps = capitals(w),
      last = typing && i === words.length - 1 && /[\p{L}\p{N}]$/u.test(q);
    if (caps) out.push({ say: w, test: x => wordsIn(x).caps.has(caps) });
    else if (last) out.push({ say: w, test: x => hasWord(x, w) || wordsIn(x).text.includes(' ' + fold(w)) });
    else out.push({ say: w, test: x => hasWord(x, w) });
  });
  return out;
}
/** Items with all the words, and those with only some of them, the best first. A rare word counts more than a common one. */
export function searchItems(items, terms) {
  const hit = items.map(x => terms.map(t => t.test(x))),
    worth = terms.map((_, i) => Math.log(1 + items.length / (1 + hit.filter(h => h[i]).length))),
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
