import { plural } from '../core/dom.js';
import * as G from './model.js';
import { M, KINDS, kindName, node } from './model.js';
import { words } from './kinds.js';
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
export const line = e => `${node(e.a)?.label} ${e.label} ${node(e.b)?.label}`;
const doubt = e => (e.gone ? ' (no longer listed)' : e.c < 3 ? ` (${G.sureOf(e).toLowerCase()})` : '');
/** The shortest chain between two items, over the surest links when several are equally short. */
export function path(a, b) {
  const near = new Map();
  for (const e of [...M.c.edges].sort((x, y) => y.c - x.c)) {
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
/** Answers a simple question: { t: text, sure, show: ids to select }, or null when it needs written analysis. */
export function plain(q) {
  const s = ' ' + words(q) + ' ',
    has = re => re.test(s),
    inQ = named(q),
    nodes = M.c.nodes,
    hid = nodes.filter(n => n.hide).length,
    also = hid ? ` ${plural(hid, 'hidden item is', 'hidden items are')} counted too.` : '';
  if (!nodes.length) return { t: 'The graph is empty.', sure: true };
  if (
    inQ.length > 1 ||
    (has(/ (connect|connected|link|linked|path|between|chain) /) && M.sel.size === 2 && !has(/ (most|many) /))
  ) {
    const [a, b] = inQ.length > 1 ? inQ : [...M.sel].map(node),
      p = path(a, b);
    if (!p) return { t: `No chain of links joins ${a.label} and ${b.label}.`, sure: true };
    const weak = Math.min(...p.map(e => e.c));
    return {
      t:
        `${plural(p.length, 'step')}:\n${p.map(e => line(e) + doubt(e)).join('\n')}` +
        (weak < 2 ? '\nThis chain rests on a shared name, so it may be wrong.' : ''),
      sure: true,
      show: [a.id, b.id],
    };
  }
  if (has(/ (most (linked|connected|important)|central|key (player|players|item|items)) /))
    return {
      t: G.byLinks()
        .slice(0, 6)
        .map((n, i) => `${i + 1}. ${n.label}, linked to ${plural(G.linked(n.id).size, 'item')}`)
        .join('\n'),
      sure: true,
    };
  const count = has(/ (how many|number of|count) /),
    list = has(/^ (list|show|which|name|what) /) || has(/ (list|show) (all|me|the) /);
  if (count && has(/ (links|link|connections|connection|ties) /)) {
    if (inQ.length === 1) {
      const e = M.c.edges.filter(x => x.a === inQ[0].id || x.b === inQ[0].id);
      return {
        t: `${inQ[0].label} has ${plural(e.length, 'link')} to ${plural(G.linked(inQ[0].id).size, 'item')}.`,
        sure: true,
        show: [inQ[0].id],
      };
    }
    const c = k => M.c.edges.filter(e => e.c === k).length;
    return {
      t: `${plural(M.c.edges.length, 'link')}: ${c(3)} certain, ${c(2)} likely, ${c(1)} resting on a shared name only.`,
      sure: true,
    };
  }
  // a kind word that is part of an item's own name does not ask for the kind
  const rest = inQ.reduce((x, n) => x.replaceAll(' ' + words(n.label) + ' ', ' '), s),
    k = kindIn(rest);
  if ((count || (list && k)) && (k || has(/ (item|items|things|nodes) /) || inQ.length < 1)) {
    const near = inQ.length === 1 && G.linked(inQ[0].id),
      l = nodes.filter(n => (!k || n.kind === k) && (!near || near.has(n.id))),
      what = k ? ` of the kind “${kindName(k).toLowerCase()}”` : '',
      where = near ? ` linked to ${inQ[0].label}` : ' on the graph';
    return {
      t:
        `${plural(l.length, 'item')}${what}${where}.${near ? '' : also}` +
        (list && l.length
          ? '\n' +
            l
              .slice(0, 60)
              .map(n => n.label)
              .join('\n') +
            (l.length > 60 ? `\nand ${l.length - 60} more` : '')
          : ''),
      sure: true,
      show: l.map(n => n.id),
    };
  }
  if (inQ.length === 1 && has(/ (what|who|tell|know|known|about|is|details) /)) {
    const n = inQ[0],
      e = M.c.edges.filter(x => x.a === n.id || x.b === n.id);
    return {
      t: [
        `${n.label} (${kindName(n.kind).toLowerCase()}), from ${G.sources(n)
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
    cut = briefCut();
  return JSON.stringify({
    case: c.name || c.id,
    objective: c.objective,
    ...(cut && { incomplete: cut }),
    items: top.map(n => ({
      id: n.id,
      kind: n.kind,
      name: n.label,
      details: Object.fromEntries(Object.entries(n.facts).map(([k, v]) => [k, String(v).slice(0, 260)])),
      note: n.note,
      from: G.sources(n).join(', '),
      ...(n.miss && Object.keys(n.miss).length && { 'could not be checked': Object.keys(n.miss) }),
    })),
    links: [...c.edges]
      .sort((a, b) => b.c - a.c)
      .slice(0, LINKS)
      .map(e => ({
        from: node(e.a)?.label,
        link: e.label,
        to: node(e.b)?.label,
        sure: G.sureOf(e).toLowerCase(),
        source: G.sources(e).join(', '),
        ...(e.gone && { 'no longer listed': true }),
        ...e.facts,
      })),
  });
}
