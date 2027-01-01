import { h, set, panel, btn, table, link, num, day, when, ago, toast, download, plural, spinner, csv } from '../core/dom.js';
import { lineChart, bars, countBy } from '../core/charts.js';
import { snap, hasRelay } from '../core/net.js';
import { get as kept, put } from '../core/store.js';
import * as G from './model.js';
import { posts, postCounts, newsAbout, hashtag, TONGUES } from './lookups.js';
import { short } from './ask.js';
import { oneOff } from './kinds.js';
import { reveal, fileName, silent, waitingFor } from './results.js';
/* The two tabs that search for a word: in public posts, and in the headlines. */

/** How old a copy is, and how old the data in it, with what the source is known to lack. */
export const copyOf = s =>
  `Copy from ${ago(s.updated)}${s.asOf ? `, with data from ${day(s.asOf)}` : ''}.${s.note ? ' ' + s.note : ''}`;
/* a post without its links, signs and capitals, so that copies of it are seen to be the same */
const bare = t =>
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
 * a gang, as “account address”. Two posts can also be about one article, which a paper posts once more with another headline. A report
 * that is hidden is worse than an article in two rows, so when in doubt they are two.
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
  isNumber = w => /^[\d.]+$/.test(w),
  // a name: written with a capital, a web address, a number that stands for a thing, or in a script that has no capitals
  isName = w =>
    !isNumber(w) && (/[.@#№]/.test(w) || (/\p{L}/u.test(w) && (w !== w.toLowerCase() || w.toLowerCase() === w.toUpperCase()))),
  /** The words of weight in a post, as they are written. */
  weighty = t =>
    String(t || '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/(\d)(?=\p{Lo})|(\p{Lo})(?=\d)/gu, '$& ') // “3人” is a number too
      .replace(HOUSES, x => ` №${x.replace(/-/g, '')} `)
      .replace(NUMBERED, (_, x, n, m) => ` №${(x + n + (m ? '-' + m : '')).replace(/[^\p{L}\p{N}-]/gu, '')} `)
      .replace(/(?<![\p{L}\p{N}])M ?(?=\d\.\d)/gu, 'M') // the strength of an earthquake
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
    if (SHOWS.test(a) || end.some(w => MANIFOLD.test(w)) || (end.length > 1 && BEGINS.test(end[0]))) return true;
    return LISTS.test(last) && end.length < 5 && (end.length < 2 || !/^(?:latest|updates|today|index|home)$/i.test(last));
  },
  /** The words of weight in the name of a page that stand in a post too. */
  named = (a, x) => endOf(a).filter(w => w.length > 2 && !/^\d+$/.test(w) && !SMALL.has(w) && !MANIFOLD.test(w) && x.includes(w)),
  /** Whether a page is called like an article, and both posts say so. */
  isHeadline = (a, x, y) => {
    const both = endOf(a).length > 3 ? named(a, x).filter(w => named(a, y).includes(w)) : [];
    return both.length > (isList(a) ? 2 : 1);
  },
  /** Whether an address is that of one article: a short link, or it ends with a word of it or a number, but not that of a place or a group. */
  isArticle = (a, x, y) =>
    /^[^/]+\/(?=\w*\d)\w{3,9}$/.test(a) || // a short link
    (/[/=-]\d{5,}(?:\.\p{L}+)?$/u.test(a) &&
      !/(?:zip|postcode|plz|zone|area|region|county|station|group|gang|user|channel|profile)[/=-]\d+$/i.test(a)) ||
    (!a.includes('?') && (named(a, x).length > 0 || named(a, y).length > 0)),
  // what is counted when somebody was harmed: with another number it is a newer report of the same
  HARMED =
    /kill|dead|death|died|dies|hurt|injur|wound|missing|arrest|victims|evacuat|homes|without power|tote|verletzt|vermisst|死|伤|傷|사망|부상|قتل|قتيل|جرح/iu,
  OVER = /^(?:cancel\p{L}*|lifted|expired?|ended|reopen\p{L}*|aufgehoben|downgraded|upgraded)$/iu,
  // the words of a report that a robot writes
  REPORTS =
    /^(?:warnings?|warnung|watch|advisory|alert|closed|closure|delays?|outage|earthquake|quake|shooting|crash|collision|burglary|robbery|arrest(?:ed)?|missing|wanted|tornado|fog)$/i,
  /** How many words two posts have in common from their beginning, or from their end. */
  alike = (x, y) => {
    let n = 0;
    while (n < x.length && x[n] === y[n]) n++;
    return n;
  };
function apart(a, [[one, l, big], [other, m, large]]) {
  const low = l => l.map(w => w.toLowerCase()),
    [x, y] = [low(l), low(m)],
    // in a post without any capitals nobody can tell which words are names
    plain = !big && !large,
    own = (l, y) => l.some(w => (isName(w) || (plain && w.length > 3)) && !y.includes(w.toLowerCase())),
    within = (x, y) => ` ${y.join(' ')} `.includes(` ${x.join(' ')} `),
    things = l => l.filter(w => w[0] === '№');
  // a slip of the pen
  if (x.length === y.length && x.every((w, i) => w === y[i] || (w.length > 4 && !isName(l[i]) && oneOff(w, y[i])))) return false;
  // two flaws, two flights, two houses
  if (things(x).length && things(y).length && !things(x).some(w => y.includes(w))) return true;
  if (isHeadline(a, x, y)) return false;
  const list = isList(a),
    rest = (x, y) => x.filter(w => !y.includes(w)),
    diff = [...rest(x, y), ...rest(y, x)];
  // one that says more than the other
  if (within(x, y) || within(y, x)) return list && diff.some(w => OVER.test(w));
  // “kills 3” and “kills 5”, but not “M 4.1” and “M 3.2”
  if (list) return !(diff.length && diff.every(w => /^\d+$/.test(w)) && HARMED.test(one) && HARMED.test(other));
  // the first word has a capital anyway
  if (!x.some(w => y.includes(w))) return own(plain ? l : l.slice(1), y) && own(plain ? m : m.slice(1), x) && !isArticle(a, x, y);
  if (!own(l, y) || !own(m, x)) return false;
  if (x.some(w => REPORTS.test(w)) && y.some(w => REPORTS.test(w))) return true;
  if (plain) return Math.min(rest(x, y).length, rest(y, x).length) > x.filter(w => y.includes(w)).length;
  // they begin or end alike, as those of a robot do
  const first = x => x.slice(0, 3),
    same = Math.max(first(x).filter(w => first(y).includes(w)).length, alike(x, y) + alike([...x].reverse(), [...y].reverse()));
  return same > (Math.min(x.length, y.length) < 4 ? 0 : 1);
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
const nameOf = r => `${r.site || r.src}|${r.who}`;
/**
 * A field and its results. load(text, { signal, part, ...options }) gives the rows.
 * more: options() for load, controls (what stands under the field), above(text, rows) a line or a chart of its own,
 * list(rows) what of them is shown, and words for where a chart by day would mislead.
 */
function stream(title, intro, ph, load, cols, kind, more = {}) {
  const i = h('input', { placeholder: ph, 'aria-label': ph }),
    side = h('div'),
    out = h('div', h('p', { class: 'note' }, 'Results land here first. You choose what goes on the graph.'));
  let turn = null, // the search on screen; the answer to an earlier one is dropped
    enough, // shows what there is and waits no longer
    first, // nothing of this search has been shown yet
    last = null, // what is shown: [text, rows, sites still asked]
    extra = null; // what stands above the list, made once for each search
  const run = async q => {
    q = (q || i.value).trim();
    if (!q) {
      toast('Type a word first.');
      return i.focus();
    }
    i.value = q;
    turn?.abort?.();
    const me = (turn = new AbortController());
    set(out, spinner());
    set(side);
    reveal(out);
    first = true;
    last = null;
    extra = null;
    await ask(me, q, o => load(q, { ...more.options?.(), ...o }));
  };
  async function ask(me, q, go) {
    let rows, sofar;
    // what has arrived is shown at once; the slow sites can be left out
    const part = (l, names) => {
      if (turn !== me) return;
      sofar = l;
      show(q, l, names);
    };
    enough = () => {
      turn = {};
      me.abort();
      show(q, sofar, []);
    };
    try {
      rows = await go({ signal: me.signal, part });
    } catch (e) {
      if (turn !== me) return;
      if (last) {
        toast(e.message, 'bad');
        show(...last);
      } else
        set(
          out,
          h('p', { class: 'err' }, e.message),
          btn('Try again', () => run(q), 'sm'),
        );
      return;
    }
    if (turn === me) show(q, rows, []);
  }
  const older = rows => {
    turn?.abort?.();
    const me = (turn = new AbortController());
    last[2] = ['older posts'];
    show(...last);
    return ask(me, last[0], o => rows.older(o));
  };
  function show(q, rows, waits) {
    last = [q, rows, waits];
    const gaps = rows.failed?.length > 0 && h('p', { class: 'err' }, silent(rows.failed)),
      // a name of two words or more rarely fits by chance, one word often does
      c = /\s/.test(q) ? 2 : 1,
      again = () => show(...last),
      list = more.list ? more.list(rows, again) : rows,
      newest = !list.best;
    const add = l => {
      G.step();
      const n = G.add('topic', q, { by: title });
      for (const r of l)
        G.add(
          'url',
          r.url,
          {
            url: r.url,
            by: r.site || r.src,
            facts: { Title: short(r.text || r.t || ''), Author: r.who, Paper: r.src, Date: when(r.at) },
          },
          { node: n, rel: kind, c, maybe: c < 2 },
        );
      G.changed();
      toast(`${plural(l.length, 'item')} added to the graph`);
    };
    set(
      side,
      h('h3', rows.length ? `${plural(rows.length, 'result')}` : ''),
      bars(
        countBy(rows, r => r.site || r.src),
        { max: 9 },
      ),
      rows.some(r => r.who) && [
        h('h3', 'Accounts with the most results'),
        bars(
          countBy(rows, r => r.who),
          { max: 6 },
        ),
      ],
      more.side?.(rows, again),
    );
    if (rows.length) extra ||= more.above?.(q, rows);
    set(
      out,
      waits.length > 0 && waitingFor(waits, enough),
      gaps,
      rows.length
        ? [
            rows.updated && h('p', { class: 'fine' }, `The collected headlines are a copy from ${ago(rows.updated)}.`),
            extra,
            more.reach?.(rows, q),
            h(
              'div',
              { class: 'row', style: { margin: '6px 0' } },
              list.length > 0 &&
                btn(
                  `Add the ${newest ? 'newest' : 'first'} ${Math.min(15, list.length)} to the graph`,
                  () => add(list.slice(0, 15)),
                  'sm hot',
                ),
              btn(
                'Export',
                () =>
                  download(
                    fileName(q, '.csv'),
                    csv([
                      ['Date', 'Site', 'Author', 'Text', 'Address', ...(rows.some(r => r.likes) ? ['Likes'] : [])],
                      ...rows.map(r => [
                        isNaN(new Date(r.at)) ? '' : new Date(r.at).toISOString(),
                        r.site || r.src,
                        r.who,
                        [r.t, r.text].filter(Boolean).join('. '),
                        r.url,
                        ...(rows.some(r => r.likes) ? [r.likes || 0] : []),
                      ]),
                    ]),
                    'text/csv',
                  ),
                'sm',
              ),
            ),
            list.length
              ? table(
                  [
                    ...cols,
                    {
                      t: '',
                      f: r =>
                        h(
                          'div',
                          { class: 'acts' },
                          btn('Add', () => add([r]), 'sm'),
                          more.act?.(r, again),
                        ),
                    },
                  ],
                  list,
                  { max: 150 },
                )
              : h('p', { class: 'note' }, 'All of them are from accounts that you have hidden.'),
            rows.older &&
              !waits.length &&
              h(
                'div',
                { class: 'row older' },
                btn('Load older posts', () => older(rows)),
              ),
          ]
        : !waits.length && h('p', { class: 'note' }, gaps ? 'Nothing found in the sources that answered.' : 'Nothing found.'),
    );
    if (first) reveal(out); // the counts above have just pushed it down
    first = false;
  }
  const el = h(
    'div',
    { class: 'desk two' },
    h(
      'div',
      { class: 'stack' },
      panel(
        title,
        h(
          'div',
          { class: 'col' },
          h('p', { class: 'note' }, intro),
          h(
            'form',
            {
              class: 'row nowrap',
              onsubmit: e => {
                e.preventDefault();
                run();
              },
            },
            i,
            btn('Search', null, 'hot', { type: 'submit' }),
          ),
          more.controls,
          side,
        ),
        { hide: false },
      ),
    ),
    h(
      'div',
      { class: 'stack' },
      (() => {
        const p = panel('Results', out, { hide: false });
        p.classList.add('fill');
        return p;
      })(),
    ),
  );
  el.run = run;
  el.again = () => last && run(last[0]); // the same search once more, after a choice was changed
  el.redraw = () => last && show(...last);
  el.ask = (kind, text) => (text ? run(text) : i.focus());
  el.out = out;
  el.side = side;
  el.used = () => turn !== null;
  return el;
}
const choice = (label, list, onchange) =>
  h(
    'select',
    { 'aria-label': label, onchange },
    list.map(([v, t]) => h('option', { value: v }, t)),
  );
const HIDDEN = 'socmint.hidden',
  LONG = { day: 864e5, week: 7 * 864e5, month: 30 * 864e5, year: 365 * 864e5 },
  SPAN = { day: 'the last 24 hours', week: 'the last 7 full days', month: 'the last 30 days', year: 'the last 12 months' },
  PIECE = { day: 'three hours', week: 'day', month: 'three days', year: '30 days' },
  COLOUR = { Bluesky: 'var(--c1)', Mastodon: 'var(--c3)', 'Hacker News': 'var(--c2)' };
export function socmint() {
  const name = new Intl.DisplayNames('en', { type: 'language' }),
    since = choice(
      'Period',
      [
        ['', 'Any time'],
        ['day', 'Last 24 hours'],
        ['week', 'Last week'],
        ['month', 'Last month'],
        ['year', 'Last year'],
      ],
      () => el.again(),
    ),
    lang = choice(
      'Language',
      [
        ['', 'Any language'],
        ...Object.keys(TONGUES)
          .map(k => [k, name.of(k)])
          .sort((a, b) => a[1].localeCompare(b[1])),
      ],
      () => el.again(),
    ),
    order = choice(
      'Order',
      [
        ['', 'Newest first'],
        ['best', 'Most liked first'],
      ],
      () => el.again(),
    ),
    hidden = new Set(kept(HIDDEN, [])),
    hide = (r, yes) => {
      yes ? hidden.add(nameOf(r)) : hidden.delete(nameOf(r));
      put(HIDDEN, hidden.size ? [...hidden] : undefined);
    };
  const el = stream(
    'Social media',
    'Searches public posts on Bluesky, Hacker News and Lemmy by word, and Mastodon by hashtag only. Platforms that need a login (X, Instagram, TikTok) are not searched.',
    'Word, name or hashtag',
    posts,
    [
      { t: 'When', f: r => ago(r.at) },
      {
        t: 'Post',
        f: r =>
          h(
            'div',
            short(r.text, 400),
            h(
              'div',
              { class: 'fine' },
              `${r.who} on `,
              link(r.site, r.url),
              r.likes ? `, ${num(r.likes)} ${r.likes === 1 ? 'like' : 'likes'}` : '',
            ),
            r.same.length > 0 &&
              h(
                'details',
                { class: 'same' },
                h('summary', `${plural(r.same.length, 'more post')} with the same text or link`),
                h(
                  'ul',
                  { class: 'list' },
                  r.same.slice(0, 40).map(x =>
                    h(
                      'li',
                      `${ago(x.at)}, ${x.who} on `,
                      link(x.site, x.url),
                      // in other words, or about something else after all: either way it is there to be seen
                      bare(x.text) !== bare(r.text) && `: ${short(x.text, 160)}`,
                    ),
                  ),
                ),
              ),
          ),
      },
    ],
    'post about',
    {
      controls: h('div', { class: 'row choices' }, since, lang, order),
      options: () => ({
        since: LONG[since.value] && Date.now() - LONG[since.value],
        lang: lang.value || undefined,
        best: order.value === 'best',
      }),
      act: (r, again) =>
        btn(
          'Hide',
          () => {
            hide(r, true);
            again();
          },
          'sm ghost',
          { title: `Leaves out all posts of ${r.who}`, 'aria-label': `Hide all posts of ${r.who}` },
        ),
      list: rows => {
        const l = rows.filter(r => !hidden.has(nameOf(r)));
        if (order.value) l.sort((a, b) => (b.likes || 0) - (a.likes || 0));
        return Object.assign(folded(l), { best: !!order.value });
      },
      // counted by the sites, whole days only: a line of the posts found would rise towards today for every word
      above: q => {
        const box = h('div', { class: 'perday' }),
          period = since.value || 'week';
        postCounts(q, { period, lang: lang.value || undefined })
          .then(l => {
            // where most pieces have more than a site counts, its line would be flat for that reason only
            const over = l.filter(x => x.over),
              drawn = l.filter(x => !(x.over > x.points.length / 2));
            if (!l.length) return;
            set(
              box,
              h('h3', `Posts per ${PIECE[period]}, ${SPAN[period]}`),
              drawn.length > 0 &&
                lineChart({
                  series: drawn.map(x => ({
                    name: x.site + (x.site === 'Mastodon' ? ` (#${hashtag(q)})` : ''),
                    color: COLOUR[x.site],
                    points: x.points,
                  })),
                  height: 120,
                }),
              h(
                'p',
                { class: 'fine' },
                'All posts, counted by the sites themselves.',
                over.map(
                  x =>
                    ` ${x.site} counts to 10,000 at most${drawn.includes(x) ? '' : `, and has more per ${PIECE[period]}, so it is not drawn`}.`,
                ),
              ),
            );
          })
          .catch(() => {});
        return box;
      },
      reach: (rows, q) =>
        rows.reach?.length > 0 &&
        h(
          'p',
          { class: 'fine reach' },
          order.value ? 'The most liked posts that the sites gave. ' : 'How far back this list goes: ',
          !order.value &&
            rows.reach
              .map(
                x =>
                  `${x.site}${x.site === 'Mastodon' ? ` (only the hashtag #${hashtag(q)})` : ''} ${
                    x.from ? `to ${when(x.from)}` : since.value ? 'the whole period' : 'to its oldest post'
                  }`,
              )
              .join(', ') + '. ',
          rows.older && 'Older ones can be loaded below the list.',
        ),
      side: (rows, again) => {
        const l = [...hidden];
        return (
          l.length > 0 && [
            h('h3', 'Hidden accounts'),
            h(
              'div',
              { class: 'row' },
              l.map(k => {
                const [site, who] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)];
                return btn(
                  `Show ${who} again`,
                  () => {
                    hide({ site, who }, false);
                    again();
                  },
                  'sm',
                );
              }),
            ),
          ]
        );
      },
    },
  );
  return el;
}
export function newsint() {
  const el = stream(
    'News',
    `Searches the headlines that this site collects from news and aid feeds, every hour at best and every few hours at worst${hasRelay() ? ' and three months of world news in GDELT.' : '. Add a relay in Settings to search three months of world news in GDELT.'}`,
    'Word, name or place',
    newsAbout,
    [
      { t: 'When', f: r => ago(r.at) },
      {
        t: 'Article',
        f: r =>
          h(
            'div',
            link(r.t, r.url),
            h('div', { class: 'fine' }, r.src, r.cc && ', ' + r.cc, r.text && '. ' + short(r.text, 180)),
          ),
      },
    ],
    'in the news',
    {
      // some papers hand out the headlines of a day, others those of a month: counted together they would always rise towards today
      above: (q, rows) => {
        if (!rows.even?.length) return null;
        const d = new Map();
        for (const t of rows.even) d.set(Math.floor(t / 864e5), (d.get(Math.floor(t / 864e5)) || 0) + 1);
        const today = Math.floor(Date.now() / 864e5),
          from = Math.ceil(rows.evenFrom / 864e5),
          n = today - from;
        return (
          n > 2 && [
            h('h3', `Articles per day in GDELT, the last ${n} full days`),
            lineChart({
              series: [
                {
                  name: 'Articles',
                  color: 'var(--c1)',
                  points: Array.from({ length: n }, (_, i) => [(from + i) * 864e5, d.get(from + i) || 0]),
                },
              ],
              height: 105,
            }),
          ]
        );
      },
      reach: rows =>
        h(
          'p',
          { class: 'fine reach' },
          'Papers hand out between one day and some weeks of headlines, so this list thins out towards the past for every word.',
          rows.evenFrom && ` GDELT was read back to ${day(rows.evenFrom)}.`,
        ),
    },
  );
  snap('news')
    .then(s => {
      if (el.used()) return; // someone searched before this arrived
      const stop = new Set(
          'after with from that this over have says will been their more than into amid what about were they year years first news they’re could would when where your which while people world against during between being under also before three killed december november october january february latest brief news live christmas new'.split(
            ' ',
          ),
        ),
        c = new Map();
      for (const x of s.data)
        for (const w of new Set(x.t.match(/\b\p{Lu}[\p{L}’'-]{3,}(?:\s\p{Lu}[\p{L}’'-]{2,})?/gu) || []))
          if (!stop.has(w.toLowerCase().split(' ')[0])) c.set(w, (c.get(w) || 0) + 1);
      set(
        el.side,
        h('h3', 'In the headlines now'),
        h(
          'div',
          { class: 'row' },
          [...c]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 22)
            .map(([w, n]) => btn(`${w} ${n}`, () => el.run(w), 'sm')),
        ),
      );
      set(
        el.out,
        h('p', { class: 'note' }, `Newest headlines. ${copyOf({ ...s, note: '' })}`),
        table(
          [
            { t: 'When', f: x => ago(x.at) },
            { t: 'Article', f: x => h('div', link(x.t, x.u), h('div', { class: 'fine' }, x.s)) },
          ],
          s.data,
          { max: 60 },
        ),
      );
    })
    .catch(
      () =>
        !el.used() && set(el.out, h('p', { class: 'err' }, 'The newest headlines could not be loaded. You can still search.')),
    );
  return el;
}
