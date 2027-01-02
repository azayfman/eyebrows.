import { oneOff } from './kinds.js';
/* Copies of one post, and posts about one article, as one row. */

/** A post without its links, signs and capitals, so that copies of it are seen to be the same. */
export const bare = t =>
  String(t || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
/* a link without what only counts visitors; the front page of a site is no article that two people share */
const linkOf = u => {
  try {
    const x = new URL(u);
    for (const k of [...x.searchParams.keys()]) if (/^(?:utm_|fbclid|gclid|ref$|ref_)/.test(k)) x.searchParams.delete(k);
    const p = x.pathname.replace(/\/+$/, '') + x.search;
    return p ? x.host.replace(/^www\./, '') + p : '';
  } catch {
    return '';
  }
};
/* The same thing has one number on several sites: an earthquake is /eventpage/us7000u9qg on one and ?eq=us7000u9qg on another. At
   the end of an address it is the number of a page; in the middle it can be the name of an account with many pages. A flaw has one
   number everywhere too, CVE-2026-1234. What stands for a channel or an app is where many things are, and no single one. */
const MIXED = '(?=[a-z]*\\d)(?=\\d*[a-z])([a-z\\d]{10,})',
  FLAW = '(CVE-\\d{4}-\\d{4,})',
  atEnd = new RegExp(`/(?:${MIXED}|${FLAW})(?:\\?|$)|/eventpage/${MIXED}`, 'i'),
  asked = new RegExp(`[=:](?:${MIXED}|${FLAW})(?=&|$)`, 'gi'),
  MANY =
    /^(?:apps|itunes|testflight)\.apple\.com|^play\.google\.com|\/(?:channel|user|app|playlist|profile|groups?|invite|join|address|wallet|account|vessels?|ships?|aircraft|sites?|stations?|gauges?|buoys?|sensors?|mmsi|imo|icao|hex|monitoring-location)\/[^/]*$|[?&](?:mmsi|imo|icao|hex|site|site_?no|station|vessel|ship|sensor|address|wallet)=/i;
const numberOf = l => (MANY.test(l) ? undefined : atEnd.exec(l)?.slice(1).find(Boolean)?.toLowerCase());
/** Whether an address is surely the page of one thing: it ends with its number, as /status/2138675713834365309 does. */
const isOne = l => !!numberOf(l) || (!MANY.test(l) && /[/=]\d{9,}$/.test(l));
const asksFor = l =>
  [...l.split('?').slice(1).join('?').replace(/%3A/gi, ':').matchAll(asked)].map(x => (x[1] || x[2]).toLowerCase());
/** The addresses a post names in its text, as linkOf() writes them. */
const inText = r => [
  ...new Set([...(r.links || []), ...(String(r.text || r.t || '').match(/https?:\/\/[^\s<>"“”]+/g) || [])].map(u => linkOf(u.replace(/[.,;:!?)\]…]+$/, '')))),
].filter(Boolean); // prettier-ignore
/**
 * The addresses that an account attaches to posts about different things, such as a page with all warnings of a state or all victims of
 * a gang, as “account address”. Two posts can also be about one article, which a paper posts once more with another headline. Nobody
 * can always tell these apart, and a report that is hidden is far worse than an article in two rows. So they are only one when at most
 * one of the two says something that the other one does not, and that is no part of a name: “Fire in York” and “Fire in New York”.
 */
const SMALL = new Set(
    'a an and are as at be breaking by exclusive for from has have how in into is it its just live more new news now of on or our says that the their this to update updated us was we what when who why will with you der die das ein eine und in im von mit für auf ist neu le la les un une des du et en pour sur el los las una y de del por para con den dem des zum zur'.split(
      ' ',
    ),
  ),
  // what stands before a number that is a name: “exit 12”, “flight 370”, “CVE-2026-1234”
  NUMBERED =
    /(?<![\p{L}\p{N}])((?:exits?|junctions?|lines?|routes?|roads?|highways?|hwy|interstates?|motorways?|mile(?: ?(?:markers?|posts?))?|flights?|trains?|bus|gates?|platforms?|zones?|districts?|wards?|episodes?|parts?|cases?|incidents?|dockets?|advisory|bulletin|no|nr|linie|abfahrt|ausfahrt)\.? #?|#|[ai]-|\p{L}{2,5}-)(\d[\d-]*)(?:(?: and | und |, | ?[-–/] ?)(\d+))?(?![\p{L}\p{N}])/giu,
  // the same for houses and flaws: “the 1200 block”, “12 Oak Lane”, “GHSA-aaaa-bbbb-cccc”
  HOUSES =
    /(?<![\p{L}\p{N}.,])(\d{1,5})(?= (?!(?:dead|killed|hurt|injured|missing|wounded|people)(?= ))(?:block|(?:\p{Lu}[\p{L}.]* ){1,3}(?:Street|St|Lane|Ln|Road|Rd|Avenue|Ave|Drive|Dr|Way|Court|Ct|Place|Pl|Boulevard|Blvd|Terrace|Close|Crescent))(?!\p{L}))|(?<!\p{L})GHSA(?:-\w{4}){3}/gu,
  /** The words of weight in a post, as they are written. */
  weighty = t =>
    String(t || '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/(\d)(?=\p{Lo})|(\p{Lo})(?=\d)/gu, '$& ') // “3人” is a number too
      .replace(HOUSES, x => ` №${x.replace(/-/g, '')} `)
      .replace(NUMBERED, (_, x, n, m) => ` №${(x + n + (m ? '-' + m : '')).replace(/[^\p{L}\p{N}-]/gu, '')} `)
      .replace(/(?<=(?<!\p{L})(?:zone|sector|terminal|influenza|hepatitis|type|variant) )[a-f](?![\p{L}\p{N}'’])/gu, '№$&')
      .replace(/(?<![\p{L}\p{N}])M ?(?=\d\.\d)/gu, 'M') // the strength of an earthquake
      // “RER A”, “Terminal B”, “zone A”
      .replace(
        /(?<=(?<!\p{L})(?:\p{Lu}\p{L}*|zone|area|sector|block|phase|group|building|gate|zona|sektor) )\p{Lu}(?![\p{L}\p{N}.'’])/gu,
        '№$&',
      ) // prettier-ignore
      .split(/(?!(?<=№[\p{L}\p{N}-]*)-)[^\p{L}\p{N}.@#№]+/u)
      .map(w => w.replace(/^\.+|\.+$/g, ''))
      .filter((w, i, l) => w && (!SMALL.has(w.toLowerCase()) || isPart(w, i, l))),
  // “US” is no “us”, and “New York” is not called York
  isPart = (w, i, l) =>
    w !== w.toLowerCase() &&
    (w.length > 1 && w === w.toUpperCase()
      ? l.some(v => /\p{Ll}/u.test(v))
      : i > 0 &&
        /^(?:new|neu|live|el|la|los|las|le|les|san|der|die|das|het|o|a)$/i.test(w) &&
        l[i - 1] === l[i - 1].toLowerCase()),
  /* A page with many things: it is called a list, alerts or news, or shows those of one state. */
  LISTS =
    /^(?:alerts?|warn\p{L}*|news|latest|status|map|karte|list|liste|kev|jobs|updates|feed|incidents|events|reports|advisor(?:y|ies)|bulletins?|victims|catalog(?:ue)?|traffic|verkehr|meldungen|presse|aktuell|today|index|home|releases|log|blotter|outages)$/iu,
  // in a longer name these say that it has many, and “oslo-storm-latest” is an article
  MANIFOLD =
    /^(?:alerts|warnings|warnungen|watches|meldungen|advisories|bulletins|victims|incidents|earthquakes|closures|outages|status|traffic|verkehr|blog|liveblog|information|service|ticker)$/iu,
  BEGINS = /^(?:latest|current|active|recent|aktuelle?|all)$/iu,
  SHOWS = /[?&](?:state|region|county|country|area|zone|land|city|type|category|cat|q|query|search|filter|tag)=/i,
  endOf = a => bare((a.split('?')[0].split('/').slice(1).pop() || '').replace(/\.\p{L}{2,5}$/u, '')).split(' '), // prettier-ignore
  isList = a => {
    const end = endOf(a),
      last = end.at(-1);
    // one page with a number of its own
    if (/[?&](?:id|p|nid|aid|article|artikel|story)=\d/i.test(a) && !end.some(w => MANIFOLD.test(w))) return false;
    if (SHOWS.test(a) || end.some(w => MANIFOLD.test(w)) || (end.length > 1 && end.length < 4 && BEGINS.test(end[0])))
      return true;
    return LISTS.test(last) && end.length < 5 && (end.length < 2 || !/^(?:latest|updates|today|index|home)$/i.test(last));
  },
  /* The same, when somebody else shares the page. “customer-service-jobs-replaced-by-ai” is an article that many share, and so is one
     with “?type=” behind it: there the word has to be the last one, or the first of a few. */
  isListForAll = a => {
    const end = endOf(a);
    if (!isList(a) || (end.length > 4 && !MANIFOLD.test(end.at(-1)))) return false;
    return (
      end.length < 2 ||
      LISTS.test(end.at(-1)) ||
      MANIFOLD.test(end.at(-1)) ||
      BEGINS.test(end[0]) ||
      (end.length < 4 && MANIFOLD.test(end[0]) && !/^(?:information|service|blog|ticker)$/i.test(end[0])) ||
      (SHOWS.test(a) && !/[?&](?:type|category|cat)=/i.test(a))
    );
  },
  // a word that turns a report round, or says that it is another one
  TURNS =
    /^(?:no|not|never|nobody|none|without|second|third|fourth|another|false|nicht|kein\p{L}*|zweite\p{L}*|weitere\p{L}*|pas|aucune?|deuxième|sin|segund[oa]|otr[oa]|non|nessun[oa]?|second[oa]|altr[oa]|нет|не|втор\p{L}+)$/iu,
  // what is counted when somebody was harmed: with another number it is a newer report of the same
  HARMED =
    /^(?:people |personen |personas |morts? )?(?:killed|dead|deaths?|die[ds]?|hurt|injured|wounded|missing|tote|verletzte|muertos|heridos|morts?|blessés|morti|feriti)/iu,
  AGAIN =
    /^\W*(?:in case you missed|icymi|from the archives?|worth (?:reading|another|a read)|once (?:more|again)|nochmal|aus dem archiv)/iu,
  OVER =
    /^(?:cancel\p{L}*|lifted|expired?|end(?:s|ed)|over|off|resolved|reopen\p{L}*|hoax|den(?:y|ies|ied)|refuses?d?|released|aufgehoben|beendet|gelöscht|resuelto|dementiert|downgraded|upgraded)$/iu,
  /* “launch” and “launches”. A name is only itself, or the word for what is from there: “Libya” and “Libyan”, but not “Niger” and “Nigeria”. */
  alike = (w, v) => {
    if (w.toLowerCase() === v.toLowerCase()) return true;
    const [s, l] = (w.length < v.length ? [w, v] : [v, w]).map(x => x.toLowerCase());
    if (s.length < 4 || !l.startsWith(s) || /\d/.test(l)) return false;
    const end = l.slice(s.length);
    return w === w.toLowerCase() && v === v.toLowerCase()
      ? /^(?:e?s|e?d|ing|e?n|e)$/.test(end)
      : (end === 'n' && s.endsWith('a')) || (end === 'i' && /^(?:israel|iraq|pakistan|kuwait|qatar|yemen|bahrain|oman)$/.test(s));
  },
  /** The words of x that y does not have, each as often as it is there: “Bay Area: crash on the Bay Bridge” has one “Bay” more. */
  rest = (x, y) => y.reduce((l, v) => (l.some(w => alike(w, v)) ? l.toSpliced(l.findIndex(w => alike(w, v)), 1) : l), x), // prettier-ignore
  plain = w => w.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace('ß', 'ss'), // prettier-ignore
  /** A text without how many were harmed: “at least 5 dead”, “kills 7”, “5人死亡”. */
  toll = t =>
    bare(
      t
        .replace(/^\W*(?:breaking|update\w*)\W+/i, '')
        .replace(
          /(?:at least |up to |more than |mindestens |al menos |au moins |almeno )?(?<![\p{L}\p{N}.,:])(?:\d{1,3}(?:[.,]\d{3})+|\d+|two|three|four|five|six|seven|eight|nine|ten)(?= ?(?:人 ?(?:死|伤|傷)|명 ?(?:사망|부상)|(?:people |personen |personas |others )?(?:are |were )?(?:killed|dead|deaths|died|hurt|injured|wounded|tote|verletzte|muertos|heridos|morts|blessés|morti|feriti)(?!\p{L})))/giu,
          '#',
        ) // prettier-ignore
        .replace(
          /(?<=(?<!\p{L})(?:kills|killed|killing|injures|injured|wounds|tötet|mata a|tue) )(?:at least )?\d[\d.,]*(?![\p{L}\p{N}-])(?! ?(?:year|km|m |%))/giu,
          '#',
        ) // prettier-ignore
        .replaceAll('#', ' n '),
    ).replace(/ 確認$/, ''),
  /** A text as words with what stands before each of them: “ ”, “: ”. */
  spoken = t => [...t.replace(/https?:\/\/\S+/g, '').matchAll(/([^\p{L}\p{N}]*)([\p{L}\p{N}]+)/gu)].map(m => [m[2], m[1]]);
/**
 * Whether a longer text says all that a shorter one says, with the names in the same order, and what it says besides is no part of a
 * name in it and no number: “Fire in York, two hurt”, “Breaking: fire in York” and “York fire: two hurt”, but not “Fire in New York”,
 * “Fire in York at 14:20” or “UK seizes US tanker” beside “US seizes UK tanker”.
 */
function grows(short, long) {
  const s = spoken(short),
    l = spoken(long),
    joined = i => i > 0 && i < l.length && /^[\s'’-]*$/.test(l[i][1]), // nothing but a space between this word and the one before
    strong = w =>
      /\d/.test(w) ||
      (w !== w.toLowerCase() && !/^(?:breaking|update|updated|exclusive|just|in|video|photos?|live|watch|read)$/i.test(w));
  // the words in their order, or else in any order as long as the names keep theirs
  let n = 0,
    more = l.map(([w]) => !(n < s.length && alike(w, s[n][0]) && ++n));
  if (n < s.length) {
    const left = s.map(x => x[0]).filter(w => !SMALL.has(w.toLowerCase())),
      found = [];
    more = l.map(([w]) => {
      const at = left.findIndex(v => alike(w, v));
      if (at < 0) return !SMALL.has(w) || w === w.toUpperCase();
      found.push(left.splice(at, 1)[0]);
      return false;
    });
    const names = found.filter((w, i) => i && strong(w) && s[0][0] !== w),
      order = names.map(w => s.findIndex(x => x[0] === w));
    if (left.length || found.length < 3 || order.some((x, i) => x < order[i - 1])) return false;
  }
  for (let i = 0; i < l.length; i++) {
    if (!more[i]) continue;
    let end = i;
    while (more[end + 1] && joined(end + 1)) end++;
    const run = l.slice(i, end + 1).map(x => x[0]),
      next = joined(end + 1) ? l[end + 1][0] : '';
    if (joined(i) ? run.some(w => strong(w) || w === 'Live') : next && strong(next) && strong(run.at(-1))) return false;
    i = end;
  }
  return true;
}
/** The small words of a text that say who does it to whom, and where to: “attack by Houthis”, “flights from Tel Aviv”. */
const waysOf = t =>
    (t.toLowerCase().match(/(?<![\p{L}\p{N}])(?:by|on|off|from|to|against|before|after|without|von|nach|gegen|vor|par|contre|por|contra)(?![\p{L}\p{N}])/gu) || []).join(' '); // prettier-ignore
const GENERAL = /^(?:live|latest|desk|user|news|home|about|blog|page|post|story|article)$/;
/** What a post says without “UPDATE:” or “ICYMI:” before it, and with tags also without the hashtags around it and “via @…”. */
const core = (t, tags) => {
  let s = t.replace(/^\W*(?:(?:update\w*|breaking(?: news)?|just in|icymi|in case you missed it|eilmeldung|actualizaci[oó]n|urgente?|dernière minute)\s*[:–—|-]\s*)+/iu, ''); // prettier-ignore
  if (tags)
    s = s
      .replace(/^(?:\s*#[\p{L}\p{N}_]+[:\s]\s*)+/u, '')
      .replace(/(?:\s+(?:via\s+@[\p{L}\p{N}_.]+|[-–—|]\s+via\s+[^#@]{2,40}|#[\p{L}\p{N}_]+))+\W*$/iu, '');
  return bare(s).toLowerCase();
};
/** Whether one is the beginning of the other one and says that it was cut off. */
const isCut = (a, b) => /(?:…|\.\.\.)\s*$/.test(a) && core(b).startsWith(core(a));
/** Whether one is the other one, posted once more. “Explosions in #Kyiv” and “Explosions in #Lviv” are two. */
const isRepost = (a, b) =>
  core(a) === core(b) || core(a, true) === core(b) || core(a) === core(b, true) || isCut(a, b) || isCut(b, a);
/** Whether two posts with one address are about different things. post: { text, words: its words of weight } */
function apart(a, [one, other]) {
  const [x, y] = [one.words, other.words],
    [p, q] = [rest(x, y), rest(y, x)],
    page = endOf(a),
    onPage = w => page.some(v => alike(v, plain(w))),
    // the page is called as the post begins: it is the article with this headline
    isHeadline = x => page.length > 2 && x.length > 2 && x.filter(onPage).length >= 0.75 * x.length,
    // written with a capital, a number, or in a script that has no capitals
    isName = w => /[\d@#№]/.test(w) || w !== w.toLowerCase() || w === w.toUpperCase(),
    turned = [...p, ...q].some(w => TURNS.test(w) || OVER.test(w));
  // the same once more, as “UPDATE: …”
  if (one.text !== other.text && x.length > 3 && isRepost(one.text, other.text)) return false;
  // “Israel attacks Iran” and “Iran attacks Israel”, “attack by …” and “attack on …”
  if (!(p.length || q.length) && (x.some((w, i) => !alike(w, y[i])) || waysOf(one.text) !== waysOf(other.text))) return true;
  // a slip of the pen
  if (x.length === y.length && x.every((w, i) => w.toLowerCase() === y[i].toLowerCase() || (w.length > 4 && w === w.toLowerCase() && !/\d/.test(w) && oneOff(w, y[i]) && /\p{Lu}/u.test(one.text)))) return false; // prettier-ignore
  // only the number of those who were harmed is another one, or the article is posted once more and says so
  const again = AGAIN.test(one.text) || AGAIN.test(other.text),
    // “/live” and “/@desk” are no articles
    isArticle = page.length > 2 || (/\d{5}/.test(a.split('/').pop()) && !/\/(?:u|users?|profiles?|members?|authors?)\/[^/]+\/?$/i.test(a)) || page.some(v => v.length > 2 && !GENERAL.test(v) && [one, other].some(t => bare(t.text).toLowerCase().split(' ').includes(v))); // prettier-ignore
  if (!isList(a) && ((again && isArticle) || toll(one.text) === toll(other.text))) return false;
  const [s, l] = p.length ? [other, one] : [one, other];
  // “secret-service-director-resigns” is called exactly as one of them: an article, whatever words its name has
  const called = page.length > 3 && [x, y].some(l => l.length > 3 && l.every(onPage) && page.every(v => SMALL.has(v) || /^\d+$/.test(v) || l.some(w => alike(v, plain(w))))); // prettier-ignore
  // On a page with many things only the same words in the same order are one report, or the beginning of them where it was cut off
  if (isList(a) && !called) {
    const more = [...p, ...q],
      cut = s.words.length > 5 && s.words.every((w, i) => w.toLowerCase() === l.words[i].toLowerCase()) && !more.some(w => OVER.test(w) || TURNS.test(w) || isName(w)), // prettier-ignore
      tagged = s.words.length > 3 && !(p.length && q.length) && more.every(w => w[0] === '#');
    return !(cut || tagged);
  }
  // one says all that the other one says
  if (!(p.length && q.length) && !turned && grows(s.text, l.text)) return false;
  if (![x, y].some(isHeadline)) return true;
  // What stands under the headline of an article is about it, as long as it names nothing that the headline does not. How many were
  // harmed is no name, and neither is the first word of a sentence because of its capital.
  const exact = page.length > 4 && [x, y].some(l => l.length > 2 && l.every(onPage)),
    names = ({ text, words }) => {
      const first = new Set([...text.matchAll(/(?:^|[.:!?–—|“"„«]\s*)([\p{L}\p{N}]+)/gu)].map(m => m[1]));
      return words.filter((w, i) => isName(w) && !onPage(w) && !(first.has(w) && !/\d/.test(w)) && !(exact && /^\p{Lu}{3,}$/u.test(w)) && !(/^\d+$/.test(w) && HARMED.test(words.slice(i + 1, i + 3).join(' ')))); // prettier-ignore
    };
  return [one, other].some(post => names(post).length);
}
function overviews(rows, pageOf) {
  const all = new Map(); // page -> [address, Map(text -> { text, words: its words of weight })]
  for (const r of rows) {
    const a = linkOf(r.link),
      t = bare(r.text || r.t);
    if (!a || !r.who || !t || isOne(a)) continue;
    const k = pageOf(r, a);
    if (!all.has(k)) all.set(k, [a, new Map()]);
    all.get(k)[1].set(t, { text: String(r.text || r.t), words: weighty(r.text || r.t) });
  }
  return new Set([...all].filter(([, [a, s]]) => s.size > 2 || (s.size > 1 && apart(a, [...s.values()]))).map(x => x[0]));
}
/** One row for everything that says the same or points to the same page: [{ ...first, same: [the others] }], in the given order. */
export function folded(rows) {
  // what an account writes under everything it posts, such as the map of its robot, says nothing about one post
  const key = (r, a) => `${r.site || ''} ${r.who || r.s || ''} ${a}`,
    under = new Map(),
    // a page that is called a list is one for everybody, another one only for the account that uses it as one
    pageOf = (r, a) => (isListForAll(a) ? a : key(r, a)),
    many = overviews(rows, pageOf),
    named = new Map(
      rows.map(r => {
        const l = inText(r),
          main = linkOf(r.link);
        for (const a of l) {
          const k = key(r, a);
          (under.get(k) || under.set(k, new Set()).get(k)).add(bare(r.text || r.t));
        }
        return [r, [main, ...l.filter(a => a !== main)]];
      }),
    ),
    own = (r, a) => under.get(key(r, a))?.size > 1,
    // and what many accounts write under posts about different pages, such as the form of a service, says nothing about any of them
    beside = new Map(), // address in a text -> what else each post that names it points to, in all ways to write it
    everybodys = a => beside.get(a)?.some((x, _, [first]) => !x.some(w => first.includes(w))),
    by = new Map(), // text, address or number -> row
    out = new Set();
  for (const [r, [main, ...rest]] of named)
    // the number of a page is about one thing, whoever writes what beside it
    for (const a of rest.filter(a => !isOne(a))) {
      const l = main ? [main] : rest.filter(b => b !== a && !own(r, b));
      if (l.length)
        (beside.get(a) || beside.set(a, []).get(a)).push(l.flatMap(b => [b, numberOf(b), ...asksFor(b)]).filter(Boolean));
    }
  const mine = r => {
      const [main, ...rest] = named.get(r);
      // a list of many things is none of them
      return [
        !many.has(pageOf(r, main)) && main,
        ...(rest.length < 3 ? rest.filter(a => !own(r, a) && !everybodys(a)) : []),
      ].filter(Boolean);
    },
    // what an address asks for can be anything, so it only counts when it is the number of a page that another post names
    numbers = new Set(rows.flatMap(mine).map(numberOf).filter(Boolean));
  for (const r of rows) {
    const text = bare(r.text || r.t),
      links = mine(r),
      keys = [
        // one site leaves out the end of a line that another one keeps: “Example HealthMore at”
        ...(text.length > 11 ? ['t' + text.replaceAll(' ', '')] : []),
        ...links.map(a => 'l' + a),
        ...links.flatMap(a => [numberOf(a), ...asksFor(a).filter(n => numbers.has(n))].filter(Boolean)).map(n => 'n' + n),
      ],
      found = [...new Set(keys.map(k => by.get(k)).filter(Boolean))];
    let x = found[0];
    if (!x) out.add((x = { ...r, same: [] }));
    else {
      x.same.push(r);
      // this one has the text of one row and the address of another: they are about the same
      for (const y of found.slice(1)) {
        x.same.push(y, ...y.same);
        out.delete(y);
        for (const [k, z] of by) if (z === y) by.set(k, x);
      }
    }
    for (const k of keys) if (!by.has(k)) by.set(k, x);
  }
  return [...out];
}
