import { plural, num } from '../core/dom.js';
import * as G from './model.js';
import { M, KINDS, kindName, node } from './model.js';
import { words, countryOf, codeOf } from './kinds.js';
import { short } from './ask.js';
// Questions about the graph that can be answered by counting, without Claude, and the case as text for the others.

/** Words people use for each kind of item, one and many. */
const NAMES = {
  person: 'person persons people human humans man men woman women',
  org: 'organisation organisations organization organizations company companies firm firms business businesses agency agencies',
  domain: 'website websites domain domains site sites subdomain subdomains',
  ip: 'address addresses ip ips server servers',
  asn: 'network networks',
  url: 'page pages article articles',
  email: 'email emails mail mails',
  username: 'username usernames nickname nicknames',
  account: 'account accounts profile profiles',
  phone: 'phone phones number numbers',
  place: 'place places location locations town towns city cities',
  country: 'country countries state states',
  aircraft: 'aircraft plane planes airplane airplanes helicopter helicopters',
  vessel: 'ship ships vessel vessels boat boats',
  crypto: 'wallet wallets',
  hash: 'file files hash hashes',
  malware: 'malware virus viruses',
  cve: 'weakness weaknesses vulnerability vulnerabilities cve cves',
  event: 'event events incident incidents',
  document: 'document documents filing filings report reports',
  list: 'list lists watchlist',
  topic: 'topic topics subject subjects',
  note: 'note notes',
};
const kindIn = q => {
  const w = new Set(words(q).split(' '));
  return Object.keys(KINDS).find(k => (NAMES[k] || words(KINDS[k][0])).split(' ').some(x => w.has(x)));
};
/** Items whose whole name is in the question, the longest names first. */
function named(q) {
  const s = ' ' + words(q) + ' ',
    l = M.c.nodes
      .map(n => [n, words(n.label)])
      .filter(([, w]) => w.length > 1 && s.includes(' ' + w + ' '))
      .sort((a, b) => b[1].length - a[1].length),
    out = [];
  let left = s;
  for (const [n, w] of l) {
    // “Acme” inside “Acme Bank” does not count a second time
    if (!left.includes(' ' + w + ' ')) continue;
    left = left.replaceAll(' ' + w + ' ', ' | ');
    out.push(n);
  }
  return out;
}
const called = i => (node(i) ? G.nameOf(node(i)) : '');
export const line = e => `${called(e.a)} ${e.label} ${called(e.b)}`;
const doubt = e => (e.gone ? ' (no longer listed)' : e.c < 3 ? ` (${G.sureOf(e).toLowerCase()})` : '');
function chain(a, b, least) {
  const near = new Map();
  for (const e of M.c.edges.filter(e => e.c >= least).sort((x, y) => y.c - x.c)) {
    (near.get(e.a) || near.set(e.a, []).get(e.a)).push([e.b, e]);
    (near.get(e.b) || near.set(e.b, []).get(e.b)).push([e.a, e]);
  }
  const from = new Map([[a.id, null]]),
    w = [a.id];
  for (let i = 0; i < w.length && !from.has(b.id); i++)
    for (const [o, e] of near.get(w[i]) || [])
      if (!from.has(o)) {
        from.set(o, [w[i], e]);
        w.push(o);
      }
  if (!from.has(b.id)) return null;
  const out = [];
  for (let i = b.id; from.get(i); i = from.get(i)[0]) out.unshift(from.get(i)[1]);
  return out;
}
/** The shortest chain between two items. One over a shared name is only given when there is no other, however long that is. */
export const path = (a, b) => chain(a, b, 2) || chain(a, b, 1);

/* ---- the words of a question that name a condition, such as “Norway” in “Which companies are in Norway?” ---- */
const EMPTY = new Set(
    'a an and the of in on at to from by for with this that these those there here it its they them their he she his her is are was were be been being do does did have has had having can could would will shall may might i me my we our you your all any every each some please also as about into which what who whose whom where when how many much number count list show name names give tell find get see display print say total kind kinds type types called named graph case investigation chart picture item items thing things node nodes entry entries exist present altogether overall most linked connected connect links link connection connections ties tie important central one ones'.split(
      ' ',
    ),
  ),
  // these turn the meaning round or compare: a search for words cannot answer them
  TURNS = new Set(
    'not no non never without except excluding neither nor other than after before since until between during more less fewer least older younger newer earlier later larger smaller bigger above below over under last first latest newest oldest recent recently same different both only if why should likely probably'.split(
      ' ',
    ),
  ),
  // verbs that say little by themselves: they count when they are found, and are let go when they are not
  WEAK = new Set(
    'based located registered situated sit lives live living comes come came belongs belong belonging work works worked working related relate associated involved mentioned mention mentions listed owned held found'.split(
      ' ',
    ),
  );
const stem = w => (w.length > 5 ? w.replace(/(?:ies|ing|ed|es|s|y)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);
/** What is written about an item: its own words, and those of the links it has. */
function textOf(n) {
  const own = [n.label, n.note, n.url, ...G.sources(n), ...Object.entries(n.facts).flat()],
    far = [];
  for (const e of M.c.edges) {
    if (e.c < 2 || (e.a !== n.id && e.b !== n.id)) continue;
    const o = node(e.a === n.id ? e.b : e.a),
      near = [e.label, o?.label, e.note, ...G.sources(e), ...Object.entries(e.facts || {}).flat()];
    (['place', 'country'].includes(o?.kind) ? own : far).push(...near);
  }
  return {
    raw: `${n.label} ${Object.values(n.facts).join(' ')}`,
    own: ' ' + words(own.filter(Boolean).join(' ')),
    far: ' ' + words(far.filter(Boolean).join(' ')),
  };
}
/** Whether a word, or a country by its name or its two letters, stands in it. */
function says(t, w) {
  const land = countryOf(w);
  if (land) {
    const code = codeOf(land),
      // two capital letters are only a country where one is written: at the end of an address, in brackets, or alone
      re = code && new RegExp(`(?:^|[(,;/] ?|: ?)${code}(?=$|[),;/-])`);
    return t.own.includes(' ' + words(land)) || t.own.includes(' ' + w) || (!!re && re.test(t.raw));
  }
  return t.own.includes(' ' + stem(w)) || t.far.includes(' ' + stem(w));
}
/**
 * The words of the question that say something and were not used otherwise: { w: to look for, off: those that turn the meaning
 * round or compare, or: whether one of them is enough }. Names of countries stay together.
 */
function conditions(rest) {
  const l = rest.trim().split(/ +/).filter(Boolean),
    w = [],
    off = [];
  for (let i = 0; i < l.length; i++) {
    const land = [3, 2, 1]
      .map(k => l.slice(i, i + k))
      .find(x => x.length && countryOf(x.join(' ')) && !(x.length === 1 && EMPTY.has(x[0])));
    if (land) {
      w.push(land.join(' '));
      i += land.length - 1;
    } else if (TURNS.has(l[i])) off.push(l[i]);
    else if (!EMPTY.has(l[i]) && l[i] !== 'or' && (l[i].length > 1 || /\d/.test(l[i]))) w.push(l[i]);
  }
  return { w: [...new Set(w)], off, or: l.includes('or') };
}
const quote = l => l.map(x => `“${x}”`).join(', ');
/** The items of a list that fit the conditions: { l, used: words that were found, no: words that nothing was found for }. */
function narrow(l, { w, or }) {
  if (!w.length) return { l, used: [], no: [] };
  const t = new Map(l.map(n => [n, textOf(n)])),
    hit = w.map(x => [x, new Set(l.filter(n => says(t.get(n), x)))]),
    no = hit.filter(([, s]) => !s.size).map(x => x[0]),
    good = hit.filter(([, s]) => s.size),
    fit = g => l.filter(n => (or ? g.some(([, s]) => s.has(n)) : g.every(([, s]) => s.has(n))));
  let out = good.length ? fit(good) : [],
    used = good;
  // “worked at Bayer”: when nobody has both words, the name counts and the verb does not
  if (!out.length && good.some(([x]) => WEAK.has(x))) {
    used = good.filter(([x]) => !WEAK.has(x));
    out = used.length ? fit(used) : [];
  }
  return { l: out, used: used.map(x => x[0]), no: no.filter(x => !WEAK.has(x)) };
}
/** Answers a simple question: { t: text, sure, show: ids to select }, or null when it needs written analysis. */
export function plain(q) {
  const s = ' ' + words(q) + ' ',
    has = re => re.test(s),
    inQ = named(q),
    nodes = M.c.nodes,
    hid = nodes.filter(n => n.hide).length,
    also = hid ? ` ${plural(hid, 'hidden item is', 'hidden items are')} counted too.` : '';
  if (!nodes.length) return { t: 'The graph is empty.', sure: true };
  const count = has(/ (how many|number of|count) /),
    list = has(/^ (list|show|which|name|what) /) || has(/ (list|show) (all|me|the) /),
    // a kind word that is part of an item's own name does not ask for the kind
    rest = inQ.reduce((x, n) => x.replaceAll(' ' + words(n.label) + ' ', ' '), s),
    k = kindIn(rest),
    kindWords = k ? new Set((NAMES[k] || words(KINDS[k][0])).split(' ')) : new Set(),
    asked = conditions(
      rest
        .split(' ')
        .filter(x => !kindWords.has(x))
        .join(' '),
    ),
    ofKind = k ? ` of the kind “${kindName(k).toLowerCase()}”` : '';
  if (
    (inQ.length > 1 && !((count || list) && k)) ||
    (has(/ (connect|connected|link|linked|path|between|chain) /) && M.sel.size === 2 && !has(/ (most|many) /) && !k)
  ) {
    const [a, b] = inQ.length > 1 ? inQ : [...M.sel].map(node),
      p = path(a, b);
    if (!p) return { t: `No chain of links joins ${G.nameOf(a)} and ${G.nameOf(b)}.`, sure: true };
    const weak = Math.min(...p.map(e => e.c)) < 2;
    return {
      t:
        `${plural(p.length, 'step')}${weak ? ', not confirmed' : ''}:\n${p.map(e => line(e) + doubt(e)).join('\n')}` +
        (weak
          ? `\nThis chain rests on a shared name, which proves nothing. No other links join ${G.nameOf(a)} and ${G.nameOf(b)}.`
          : ''),
      sure: !weak,
      show: [a.id, b.id],
    };
  }
  const all = k ? nodes.filter(n => n.kind === k) : nodes;
  if (has(/ (most (linked|connected|important)|central|key (player|players|item|items)) /)) {
    const cond = { ...asked, w: asked.w.filter(x => !/^(key|player|players)$/.test(x)) },
      { l, used, no } = narrow(all, cond),
      out = [...no, ...cond.off];
    return {
      t:
        (used.length || k
          ? `Of the ${plural(l.length, 'item')}${ofKind}${used.length ? ` that mention ${quote(used)}` : ''}:\n`
          : '') +
        G.byLinks(l)
          .slice(0, 6)
          .map((n, i) => `${i + 1}. ${G.nameOf(n)}, linked to ${plural(G.linked(n.id).size, 'item')}`)
          .join('\n') +
        (out.length ? `\nNot used, because it cannot be counted: ${quote(out)}.` : ''),
      sure: !out.length,
    };
  }
  if (count && !k && has(/ (links|link|connections|connection|ties) /)) {
    if (inQ.length === 1) {
      const e = M.c.edges.filter(x => x.a === inQ[0].id || x.b === inQ[0].id);
      return {
        t: `${G.nameOf(inQ[0])} has ${plural(e.length, 'link')} to ${plural(G.linked(inQ[0].id).size, 'item')}.${asked.w.length ? ` Not used: ${quote(asked.w)}.` : ''}`,
        sure: !asked.w.length,
        show: [inQ[0].id],
      };
    }
    const w = asked.w.filter(x => !/^(certain|sure|name|match|matches)$/.test(x)),
      text = e =>
        ' ' + words([line(e), e.note, ...G.sources(e), ...Object.entries(e.facts || {}).flat()].filter(Boolean).join(' ')),
      l = w.length ? M.c.edges.filter(e => w.every(x => text(e).includes(' ' + stem(x)))) : M.c.edges,
      c = k => l.filter(e => e.c === k).length;
    return {
      t: `${plural(l.length, 'link')}${w.length ? ` ${l.length === 1 ? 'mentions' : 'mention'} ${quote(w)}` : ''}: ${c(3)} certain, ${c(2)} likely, ${c(1)} resting on a shared name only.`,
      sure: !w.length || l.length > 0,
    };
  }
  if ((count || (list && k)) && (k || has(/ (item|items|things|nodes) /) || (inQ.length < 1 && !asked.w.length))) {
    // each item that is named is a condition: linked to it, or, for a place, linked to it or in its text
    let l = all;
    const texts = new Map(),
      near = inQ.map(n => {
        const by = G.linked(n.id),
          land = n.kind === 'country' || n.kind === 'place';
        l = l.filter(
          x => by.has(x.id) || (land && x !== n && says(texts.get(x) || texts.set(x, textOf(x)).get(x), words(n.label))),
        );
        return `${land ? 'linked to or mentioning' : 'linked to'} ${G.nameOf(n)}`;
      }),
      base = l.length,
      where = near.length ? ' ' + near.join(' and ') : ' on the graph',
      { l: fit, used, no } = narrow(l, asked),
      left = [...no, ...asked.off],
      names = l =>
        list && l.length
          ? '\n' + l.slice(0, 60).map(G.nameOf).join('\n') + (l.length > 60 ? `\nand ${l.length - 60} more` : '')
          : '';
    if (!asked.w.length && !asked.off.length)
      return {
        t: `${plural(base, 'item')}${ofKind}${where}.${near.length ? '' : also}${names(l)}`,
        sure: true,
        show: l.map(n => n.id),
      };
    const unsaid = left.length ? ` Not used, because nothing was found for it or it cannot be searched: ${quote(left)}.` : '';
    if (!used.length || (no.length && !asked.or && !fit.length))
      return {
        t: `This was not answered. There are ${plural(base, 'item')}${ofKind}${where}, but ${
          no.length ? `nothing about them mentions ${quote(no)}` : `${quote(asked.off)} cannot be worked out by counting`
        }. The details may use other words, or it may not have been looked up.`,
        sure: false,
        show: [],
      };
    return {
      t: `${num(fit.length)} of ${plural(base, 'item')}${ofKind}${where} ${fit.length === 1 ? 'mentions' : 'mention'} ${used.map(x => `“${x}”`).join(asked.or ? ' or ' : ' and ')} in the name, details, links or sources.${unsaid}${near.length ? '' : also}${names(fit)}`,
      // when some words had to be left out, this is only part of an answer
      sure: !left.length && fit.length > 0,
      show: fit.map(n => n.id),
    };
  }
  if (inQ.length === 1 && has(/ (what|who|tell|know|known|about|is|details) /)) {
    const n = inQ[0],
      e = M.c.edges.filter(x => x.a === n.id || x.b === n.id);
    return {
      t: [
        `${G.nameOf(n)} (${kindName(n.kind).toLowerCase()}), from ${G.sources(n)
          .map(x => (x === 'You' ? 'you' : x))
          .join(', ')}.`,
        ...Object.entries(n.facts).map(([k, v]) => `${k}: ${v}`),
        ...e.slice(0, 30).map(x => line(x) + doubt(x)),
        e.length > 30 && `and ${e.length - 30} more links`,
        n.note && 'Your note: ' + n.note,
      ]
        .filter(Boolean)
        .join('\n'),
      show: [n.id],
    };
  }
  return null;
}
const ITEMS = 700,
  LINKS = 1500;
/** What brief() has to leave out of a large case, in words, or ''. */
export const briefCut = (c = M.c) =>
  c.nodes.length > ITEMS || c.edges.length > LINKS
    ? `This case is large: only the ${Math.min(ITEMS, c.nodes.length)} most linked of ${c.nodes.length} items and ${Math.min(LINKS, c.edges.length)} of ${c.edges.length} links are read.`
    : '';
/** The case as text for an answer by Claude. */
export function brief() {
  const c = M.c,
    top = G.byLinks().slice(0, ITEMS),
    cut = briefCut(),
    unsure = G.unsure();
  return JSON.stringify({
    case: c.name || c.id,
    objective: c.objective,
    ...(cut && { incomplete: cut }),
    items: top.map(n => ({
      id: n.id,
      kind: n.kind,
      name: G.nameOf(n),
      ...(unsure.has(n.id) && { unconfirmed: true }),
      details: Object.fromEntries(Object.entries(n.facts).map(([k, v]) => [k, short(String(v), 260)])),
      note: n.note,
      from: G.sources(n).join(', '),
      ...(n.miss && Object.keys(n.miss).length && { 'could not be checked': Object.keys(n.miss) }),
    })),
    ...(unsure.size && {
      'about unconfirmed items':
        'Items marked unconfirmed only share a name with something in this case. They may be somebody else.',
    }),
    links: [...c.edges]
      .sort((a, b) => b.c - a.c)
      .slice(0, LINKS)
      .map(e => ({
        from: called(e.a),
        link: e.label,
        to: called(e.b),
        sure: G.sureOf(e).toLowerCase(),
        source: G.sources(e).join(', '),
        ...(e.gone && { 'no longer listed': true }),
        ...(e.note && { note: e.note }),
        ...e.facts,
      })),
  });
}
