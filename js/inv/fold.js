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
    /^(?:apps|itunes|testflight)\.apple\.com|^play\.google\.com|\/(?:channel|user|app|playlist|profile|groups?|invite|join)\/[^/]*$/;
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
 * can always tell these apart, and a report that is hidden is far worse than an article in two rows. So they are only one when one of
 * the two names nothing (no place, no person, no number) that the other one or the name of the page does not say too.
 */
const SMALL = new Set(
    'a an and are as at be breaking by exclusive for from has have how in into is it its just live more new news now of on or our out over says that the their this to up update updated us was watch we what when who why will with you der die das ein eine und in im von mit für auf ist neu le la les un une des du et en pour sur el los las una y de del por para con'.split(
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
      .replace(/(?<![\p{L}\p{N}])M ?(?=\d\.\d)/gu, 'M') // the strength of an earthquake
      .replace(/(?<=(?<!\p{L})\p{Lu}\p{L}* )\p{Lu}(?![\p{L}\p{N}.'’])/gu, '№$&') // “RER A”, “Terminal B”
      .split(/(?!(?<=№[\p{L}\p{N}-]*)-)[^\p{L}\p{N}.@#№]+/u)
      .map(w => w.replace(/^\.+|\.+$/g, ''))
      .filter(w => w && !SMALL.has(w.toLowerCase())),
  /* A page with many things: it is called a list, alerts or news, or shows those of one state. */
  LISTS =
    /^(?:alerts?|warn\p{L}*|news|latest|status|map|karte|list|liste|kev|jobs|updates|feed|incidents|events|reports|advisor(?:y|ies)|bulletins?|victims|catalog(?:ue)?|traffic|verkehr|meldungen|presse|aktuell|today|index|home|releases|log|blotter|outages)$/iu,
  // in a longer name these say that it has many, and “oslo-storm-latest” is an article
  MANIFOLD =
    /^(?:alerts|warnings|warnungen|watches|meldungen|advisories|bulletins|victims|incidents|earthquakes|closures|outages|status|traffic|verkehr)$/iu,
  BEGINS = /^(?:latest|current|active|recent|aktuelle?|all)$/iu,
  SHOWS = /[?&](?:state|region|county|country|area|zone|land|city|type|category|cat|q|query|search|filter|tag)=/i,
  endOf = a => bare(a.split('?')[0].split('/').slice(1).pop().replace(/\.\p{L}{2,5}$/u, '')).split(' '), // prettier-ignore
  isList = a => {
    const end = endOf(a),
      last = end.at(-1);
    if (SHOWS.test(a) || end.some(w => MANIFOLD.test(w)) || (end.length > 1 && end.length < 4 && BEGINS.test(end[0])))
      return true;
    return LISTS.test(last) && end.length < 5 && (end.length < 2 || !/^(?:latest|updates|today|index|home)$/i.test(last));
  },
  // what is counted when somebody was harmed: with another number it is a newer report of the same
  HARMED =
    /kill|dead|death|died|dies|hurt|injur|wound|missing|arrest|victims|evacuat|homes|without power|tote|verletzt|vermisst|死|伤|傷|사망|부상|قتل|قتيل|جرح/iu,
  OVER = /^(?:cancel\p{L}*|lifted|expired?|ended|reopen\p{L}*|aufgehoben|downgraded|upgraded)$/iu,
  COUNT = /^\d+$/,
  // “Israel” and “Israeli”, “launch” and “launches”
  alike = (w, v) => w === v || (Math.min(w.length, v.length) > 4 && Math.abs(w.length - v.length) < 3 && !/\d/.test(w + v) && (w.startsWith(v) || v.startsWith(w))), // prettier-ignore
  has = (l, w) => l.some(v => alike(v, w)),
  /** How many words stand in the same place of two posts, counted from the beginning and from the end or, in posts of one length, one by one. */
  inPlace = (x, y) => {
    const begin = (x, y) => (x.findIndex((w, i) => w !== y[i]) + x.length + 1) % (x.length + 1);
    return Math.max(
      begin(x, y) + begin([...x].reverse(), [...y].reverse()),
      x.length === y.length ? x.filter((w, i) => w === y[i]).length : 0,
    );
  };
/** Whether two posts with one address are about different things. post: [text, its words of weight, whether it has capitals] */
function apart(a, [[one, l, big], [other, m, large]]) {
  const low = l => l.map(w => w.toLowerCase()),
    [x, y] = [low(l), low(m)],
    page = endOf(a),
    plain = w => w.normalize('NFD').replace(/\p{M}/gu, '').replace('ß', 'ss'),
    harmed = HARMED.test(one) && HARMED.test(other),
    // A name: written with a capital, a web address, a number, or in a script that has no capitals. In a post without any capitals
    // nobody can tell which words are names, so each longer one can be.
    isName = (w, caps) =>
      COUNT.test(w)
        ? !harmed
        : /[\d.@#№]/.test(w) || w !== w.toLowerCase() || w.toLowerCase() === w.toUpperCase() || (!caps && w.length > 3),
    // what only one of them names
    own = (l, y, caps) => l.some(w => isName(w, caps) && !has(y, w.toLowerCase())),
    // the page is called as the post begins: it is the article with this headline
    headline = x => x.length > 2 && x.filter(w => has(page, plain(w))).length >= 0.75 * x.length,
    // each word as often as it is there: “Bay Area: crash on the Bay Bridge” says more than “Bay Area: crash on the bridge”
    rest = (x, y) => y.reduce((l, v) => (l.some(w => alike(w, v)) ? l.toSpliced(l.findIndex(w => alike(w, v)), 1) : l), x), // prettier-ignore
    [p, q] = [rest(x, y), rest(y, x)];
  // a slip of the pen
  if (x.length === y.length && x.every((w, i) => w === y[i] || (w.length > 4 && !isName(l[i], big) && oneOff(w, y[i]))))
    return false;
  // one that says more than the other, but in a list it can be another place, or the end of it
  if (!p.length || !q.length) return isList(a) && (own(l, y, big) || own(m, x, large) || [...p, ...q].some(w => OVER.test(w)));
  if (isList(a)) return true;
  // “3 dead” and “at least 5 dead”
  if (harmed && !(p.some(w => !COUNT.test(w)) && q.some(w => !COUNT.test(w))) && !own(l, y, big) && !own(m, x, large))
    return false;
  if (headline(x) !== headline(y)) return false;
  // each names something that the other one does not
  if (own(l, y, big) && own(m, x, large)) return true;
  // the same sentence about something else: “appeal after robbery in Leeds” and “appeal after stabbing in Leeds”
  if (2 * inPlace(x, y) >= Math.min(x.length, y.length)) return true;
  // nothing in common but the address
  return Math.min(x.length, y.length) > 2 && p.length === x.length;
}
function overviews(rows, key) {
  const all = new Map(); // account and address -> [address, Map(text -> [text, its words of weight, whether it has capitals])]
  for (const r of rows) {
    const a = linkOf(r.link),
      t = bare(r.text || r.t);
    if (!a || !r.who || !t || isOne(a)) continue;
    const k = key(r, a);
    if (!all.has(k)) all.set(k, [a, new Map()]);
    all.get(k)[1].set(t, [t, weighty(r.text || r.t), /\p{Lu}/u.test(r.text || r.t)]);
  }
  return new Set([...all].filter(([, [a, s]]) => s.size > 2 || (s.size > 1 && apart(a, [...s.values()]))).map(x => x[0]));
}
/** One row for everything that says the same or points to the same page: [{ ...first, same: [the others] }], in the given order. */
export function folded(rows) {
  // what an account writes under everything it posts, such as the map of its robot, says nothing about one post
  const key = (r, a) => `${r.site || ''} ${r.who || r.s || ''} ${a}`,
    under = new Map(),
    many = overviews(rows, key),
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
      return [!many.has(key(r, main)) && main, ...(rest.length < 3 ? rest.filter(a => !own(r, a) && !everybodys(a)) : [])].filter(
        Boolean,
      );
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
