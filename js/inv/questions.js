import { plural, num } from '../core/dom.js';
import * as G from './model.js';
import { M, KINDS, kindName, node } from './model.js';
import { STATES } from '../core/geo.js';
import { words, countryOf, codeOf, codeName, landNames, longerNames, regBase, ascii } from './kinds.js';
import { short } from './ask.js';
// Questions about the graph that can be answered by counting, without Claude, and the case as text for the others.

/** Words people use for each kind of item, one and many. */
const NAMES = {
  person: 'person persons people human humans',
  org: 'organisation organisations organization organizations company companies firm firms business businesses',
  domain: 'website websites domain domains site sites',
  ip: 'address addresses ip ips server servers',
  asn: 'network networks',
  url: 'page pages article articles',
  email: 'email emails mail mails',
  username: 'username usernames nickname nicknames',
  account: 'account accounts profile profiles',
  phone: 'phone phones number numbers',
  place: 'place places location locations',
  country: 'country countries',
  aircraft: 'aircraft plane planes airplane airplanes',
  vessel: 'ship ships vessel vessels boat boats',
  crypto: 'wallet wallets',
  hash: 'file files hash hashes',
  malware: 'malware virus viruses',
  cve: 'weakness weaknesses vulnerability vulnerabilities cve cves',
  event: 'event events incident incidents',
  document: 'document documents',
  list: 'list lists watchlist watchlists',
  topic: 'topic topics subject subjects',
  note: 'note notes',
};
/* Words for a part of a kind only. An item says by chance, if at all, that it is one of them: the word stays something to look
   for, and the answer is never given as sure. */
const PART = {
  person: 'man men woman women male males female females boy boys girl girls child children',
  org: 'agency agencies bank banks university universities',
  domain: 'subdomain subdomains',
  place: 'town towns city cities village villages',
  country: 'state states',
  aircraft: 'helicopter helicopters',
  document: 'filing filings report reports',
};
const namesOf = k => (NAMES[k] || words(KINDS[k][0])).split(' '),
  KIND = new Map(
    Object.keys(KINDS).flatMap(k => [...namesOf(k), ...(PART[k] || '').split(' ')].filter(Boolean).map(w => [w, k])),
  ),
  PARTS = new Set(Object.values(PART).flatMap(x => x.split(' ')));
const spaced = q => ` ${words(q)} `;
/** What is left of a question without the names of items, with each thing written in one way. q: the question as it was typed. */
const plainly = (rest, q) => {
  // “us” is the country only in capitals or after “the”
  const us = /(?<![\p{L}\p{N}])US(?![\p{L}\p{N}])/u.test(q) ? / (?:the )?us(?= )/g : / the us(?= (?:and|or) | $)/g;
  return rest
    .replace(us, ' united states')
    .replace(/ u s(?: a)?(?= )/g, ' united states')
    .replace(/ u k(?= )/g, ' uk')
    .replace(/(?<! (?:south|north|latin|central)) america(?= )/g, ' united states')
    .replace(/ e?mail address(?:es)?(?= )/g, ' emails')
    .replace(/ (?:ip|internet) address(?:es)?(?= )/g, ' ips')
    .replace(/ (?:phone|telephone) numbers?(?= )/g, ' phones')
    .replace(/ watch lists?(?= )/g, ' watchlists');
};
/** The country whose name begins at this word: { land, n: how many words it has }, or null. */
function landAt(l, i) {
  for (const n of [5, 4, 3, 2, 1]) {
    const land = i + n <= l.length && !(n === 1 && EMPTY.has(l[i])) && countryOf(l.slice(i, i + n).join(' '));
    if (land) return { land, n };
  }
  return null;
}
/**
 * The kinds a question asks for: the first one that it names, and those joined to it, as in “people and companies”. Another kind
 * word, as in “companies with a website”, is something to look for.
 */
function kindsIn(q) {
  // in front “list” is an order, and “number of” counts
  const l = q
      .replace(/^ (?:please )?(?:list|show|name|count|find|give)(?= )/, ' ')
      .replace(/ number of(?= )/g, ' ')
      .trim()
      .split(' '),
    k = new Set();
  for (let i = 0; i < l.length; i++) {
    const land = landAt(l, i);
    if (land) i += land.n - 1;
    else if (KIND.has(l[i])) {
      // “company websites” asks for the websites
      while (KIND.has(l[i + 1])) i++;
      k.add(KIND.get(l[i]));
      if (!/^(and|or)$/.test(l[i + 1]) || !KIND.has(l[i + 2])) break;
      i++;
    }
  }
  return [...k];
}
/** Items whose whole name is in the question, the longest names first. */
function named(q) {
  const s = spaced(q),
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
/** The shortest chain of links between two items. least: how sure each of them must be. */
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

/** Every item that goes by the name of this one. */
const ofName = n => [n, ...G.namesakes(n)].slice(0, 12),
  all2 = (a, b) => ofName(a).flatMap(x => ofName(b).map(y => [x, y]));

/* ---- the words of a question that name a condition, such as “Norway” in “Which companies are in Norway?” ---- */
const EMPTY = new Set(
    'a an and the of in on at to from by for with this that these those there here it its they them their he she his her is are was were be been being do does did have has had having can could would will shall may might i me my we us our you your all both any every each some please also as about into which what who whose whom where when how many much number count list show name names give tell find get see display print say total kind kinds type types called named graph case investigation chart picture item items thing things node nodes entry entries exist present altogether overall linked connected connect links link connection connections ties tie one ones'.split(
      ' ',
    ),
  ),
  // these turn the meaning round or compare: a search for words cannot answer them
  TURNS = new Set(
    'not no non never without except excluding neither nor other than after before since until between during more less fewer least most older younger newer oldest youngest earlier later larger largest bigger biggest smaller smallest richest highest lowest above below over under last first latest newest recent recently same different only if why should likely probably important central'.split(
      ' ',
    ),
  ),
  // verbs that say little by themselves: they count when they are found, and are let go when they are not
  WEAK = new Set(
    'based located registered situated sit lives live living comes come came belongs belong belonging work works worked working related relate associated involved mentioned mention mentions listed held found'.split(
      ' ',
    ),
  );
const PLACED = /^(?:based|located|registered|situated|sits?|li(?:ves?|ving)|comes?|came|headquartered)$/;
const stem = w => (w.length > 5 ? w.replace(/(?:ies|ing|ed|es|s|y)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);
/** Words of several texts, each with a space around it, and their stems. */
function textOf(list) {
  const t = ` ${words(list.filter(Boolean).join(' '))} `;
  return { t, stems: new Set(t.split(' ').map(stem)) };
}
/** Whether a word stands in a text, whatever its ending. Short ones must stand alone: “AI” is not in “air”. */
const holds = ({ t, stems }, w) =>
  (w.includes(' ') && t.includes(` ${w} `)) || stems.has(stem(w)) || (stem(w).length > 4 && t.includes(' ' + stem(w)));
/** What is written about an item: its own words with those of the places it is linked to, and those of its other links. */
function about(n) {
  const own = [n.label, n.note, n.url, ...G.sources(n), ...Object.entries(n.facts).flat()],
    far = [],
    places = [[n, '', n.label], ...Object.entries(n.facts).map(([k, v]) => [n, k, v])];
  for (const e of M.c.edges) {
    if (e.c < 2 || (e.a !== n.id && e.b !== n.id)) continue;
    const o = node(e.a === n.id ? e.b : e.a),
      near = [e.label, o?.label, e.note, ...G.sources(e), ...Object.entries(e.facts || {}).flat()];
    if (['place', 'country'].includes(o?.kind)) {
      own.push(...near);
      places.push([o, '', o.label], ...Object.entries(o.facts).map(([k, v]) => [o, k, v]));
    } else far.push(...near);
  }
  return { own: textOf(own), far: textOf(far), places };
}
/* ---- countries ----
   They are written by name or by two letters, and the letters of a US state can be the same: DE is Germany and Delaware. */
const WHERE =
    /\b(?:countr(?:y|ies)|nation\w*|citizen\w*|jurisdiction|flag|registered in|incorporated in|law of|address|place|seat|located|location|office|area|found as)\b/i,
  // here US registers write their own states
  LAW = /incorporated in|law of/i,
  STATE_NAMES = new Map(Object.entries(STATES).map(([c, name]) => [words(name), c])),
  SPOKEN = { US: /(?<![\p{L}\p{N}])(?:USA?|U\.S\.)(?![\p{L}\p{N}])/u, GB: /(?<![\p{L}\p{N}])(?:UK|U\.K\.)(?![\p{L}\p{N}])/u };
STATE_NAMES.delete('georgia'); // also a country
/** How sure it is that one text means this country: 2 it says so, 1 it may also mean a US state, 0 it does not say so. */
function codeIn(code, [n, key, value]) {
  const s = String(value).trim(),
    twin = code in STATES,
    where = !key || WHERE.test(key);
  if (/number$/i.test(key)) return new RegExp(`^${code}(?:-[A-Z]{2})? \\S`).test(s) ? 2 : 0; // "NO 923609016"
  if (SPOKEN[code]?.test(s)) return 2;
  if (!where) return 0;
  if (new RegExp(`^${code}(?:-[A-Z\\d]{1,3})?$`).test(s) && (key || /^(place|country)$/.test(n.kind)))
    return twin && LAW.test(key) ? 1 : 2; // "Registered in: NO" and "US-DE"
  if (/^[A-Z]{2}(?:[,;/ ]+[A-Z]{2})+$/.test(s) && key) return s.split(/[,;/ ]+/).includes(code) ? 2 : 0;
  const end = /(?:^|[,;/(])\s*([^,;/()]*?)\s*\)?$/.exec(s)?.[1] || '', // the last part: "Oslo, NO" and "Acme (Oslo, NO)"
    before = /([^,;/(]*)[,;/]\s*[^,;/]*$/.exec(s)?.[1].trim() || '';
  if (code === 'US') {
    if (STATE_NAMES.has(words(end)) || (/^[A-Z]{2} \d{5}/.test(end) && end.slice(0, 2) in STATES)) return 2;
    return end !== s && end in STATES && !/^[A-Z\d]{2,3}$/.test(before) && !G.sources(n).includes('GLEIF') ? 1 : 0;
  }
  if (end !== code || end === s) return 0;
  // the register of legal entities always ends with the country, and "München, BY, DE" names the state before it
  return !twin || /^[A-Z\d]{2,3}$/.test(before) || G.sources(n).includes('GLEIF') ? 2 : 1;
}
const LANDS = new Map();
/** The same for all that is written about an item. */
function inLand(t, land) {
  if (!LANDS.has(land)) LANDS.set(land, [codeOf(land), landNames(land), longerNames(land)]);
  const [code, names, longer] = LANDS.get(land),
    text = longer.reduce((x, l) => x.replaceAll(` ${l} `, ' | '), t.own.t),
    named = names.some(l => text.includes(` ${l} `)),
    sure = Math.max(0, ...t.places.map(p => (code ? codeIn(code, p) : 0)));
  if (sure === 2 || (named && code !== 'GE')) return 2;
  const may = Math.max(sure, named ? 1 : 0); // Georgia is a US state as well
  return may && code !== 'US' && inLand(t, countryOf('united states')) === 2 ? 0 : may;
}
/** The same for a US state. Its letters can mean a country. */
function inState(t, code) {
  if (t.own.t.includes(` ${words(STATES[code])} `)) return 2;
  const end = new RegExp(`(?:^|[,;/(]\\s*)${code}( \\d{5}(?:-\\d{4})?)?\\)?$`),
    sure = Math.max(
      0,
      ...t.places.map(([, key, value]) => {
        const s = String(value).trim(),
          m = (!key || WHERE.test(key)) && end.exec(s);
        return s === 'US-' + code || m?.[1] ? 2 : !m || m[0] === s ? 0 : codeName(code) ? 1 : 2;
      }),
    );
  return sure === 1 && inLand(t, countryOf('united states')) === 2 ? 2 : sure;
}
/**
 * The words of the question that say something and were not used otherwise: { w: to look for, off: those that turn the meaning
 * round or compare, or: whether one of them is enough, here: those that stand after “in” or “from” and so are about the item itself }.
 * Names of countries and states stay together.
 */
function conditions(rest) {
  const l = rest.trim().split(/ +/).filter(Boolean),
    w = [],
    off = [],
    here = new Set();
  for (let i = 0, place = false; i < l.length; i++) {
    const two = l.slice(i, i + 2).join(' '),
      land = two === 'northern ireland' || (two.includes(' ') && STATE_NAMES.has(two)) ? { n: 2 } : landAt(l, i);
    if (/^(?:in|from|near)$/.test(l[i])) place = true;
    else if (EMPTY.has(l[i]) && !land) place &&= /^(?:the|a|an|of)$/.test(l[i]);
    else if (place) here.add(land ? l.slice(i, i + land.n).join(' ') : l[i]);
    if (land) {
      w.push(l.slice(i, i + land.n).join(' '));
      i += land.n - 1;
    } else if (TURNS.has(l[i])) off.push(l[i]);
    else if (!EMPTY.has(l[i]) && l[i] !== 'or' && (l[i].length > 1 || /\d/.test(l[i]))) w.push(l[i]);
  }
  return { w: [...new Set(w)], off, or: l.includes('or'), here };
}
/** A place as it is written, and any other word as it was typed. */
const placeName = x => (countryOf(x) || STATES[STATE_NAMES.get(x)] || x).replace(/ SAR China$/, ''),
  quote = l => l.map(x => `“${placeName(x)}”`).join(', ');
/* “owned by Siemens” is written on a link in several ways */
const OWN = { owner: /\b(?:owns?|owned|subsidiary)$/, owned: /\bowned by$|\bpart of$/ };
/**
 * A word that joins the items asked for to the one that is named, as in “owned by Siemens AG”: Map(id -> link), or null when no link
 * of that item has it. Who does it to whom is read from the question, where the word is a verb: the map is empty when the links only
 * say it the other way round.
 */
function told(s, n, word) {
  const own = /^own(?:s|ed|ing|ers?)?$/.test(word),
    root = own ? 'own' : word.replace(/(?<=.{3})(?:ing|ed|s)$/, ''),
    // “related to” and “worked with” are the same from both sides
    both = /^(?:relate|associat|affiliat|involv|marr|all(?:y|ied))/.test(word) || s.includes(` ${word} with `),
    verb = !both && (own || WEAK.has(word) || word.endsWith('ed')),
    [i, k] = [` ${word} `, ` ${words(n.label)} `].map(x => s.indexOf(x)),
    by = s.slice(i + 1 + word.length).startsWith(' by '),
    // “owned by it”, “it owns”; and the other way round “own it”, “it is owned by”
    its = k < i ? !by : / by /.test(s.slice(i, k + 1)),
    out = new Map();
  let any = false;
  if (root.length < 3) return null;
  for (const e of M.c.edges) {
    if (e.c < 2 || e.gone || (e.a !== n.id && e.b !== n.id)) continue;
    const done = own ? OWN.owned.test(e.label) : / by$/.test(e.label), // the item it starts from has it done to it
      says = own
        ? done || OWN.owner.test(e.label)
        : words(e.label)
            .split(' ')
            .some(w => w.startsWith(root)),
      doer = done ? e.b : e.a;
    any ||= says;
    if (says && (!verb || its === (doer === n.id))) out.set(e.a === n.id ? e.b : e.a, e);
  }
  return any ? out : null;
}
/**
 * The items of a list that fit the conditions: { l, used: words that were found, no: words that nothing was found for, let: verbs that
 * were let go, turned: those that the links only say the other way round, may: items that fit if two letters mean the country and not a
 * US state, or: one word was enough, by: links that say it }.
 */
function narrow(l, { w, or, here }, texts = new Map(), told = () => null) {
  // “registered in Norway”: the country says it all
  if (w.some(countryOf)) w = w.filter(x => !PLACED.test(x));
  if (!w.length) return { l, used: [], no: [], let: [], turned: [], may: [], by: new Map() };
  const turned = [],
    t = n => texts.get(n) || (texts.set(n, about(n)), texts.get(n)),
    by = new Map(),
    hit = w.map(x => {
      const land = countryOf(x),
        state = !land && STATE_NAMES.get(x),
        links = !land && !state && told(x),
        // “in Oslo” is about the item, and not about one that it is linked to
        own = PARTS.has(x) || (here.has(x) && l.some(n => holds(t(n).own, x))),
        level = n => {
          if (links) return links.has(n.id) ? 2 : 0;
          if (land) return inLand(t(n), land);
          if (state) return inState(t(n), state);
          if (/^subdomains?$/.test(x)) return n.kind === 'domain' && regBase(n.label) !== (ascii(n.label) || n.label) ? 2 : 0;
          return holds(t(n).own, x) || (!own && holds(t(n).far, x)) ? 2 : 0;
        },
        m = new Map(l.map(n => [n, level(n)]).filter(v => v[1]));
      if (links) for (const n of m.keys()) by.set(n.id, links.get(n.id));
      if (links && !links.size) turned.push(x);
      return [x, m, land];
    }),
    good = hit.filter(([, m]) => m.size),
    fit = (g, least, or) =>
      !g.length ? [] : l.filter(n => (or ? g.some(([, m]) => m.get(n) >= least) : g.every(([, m]) => m.get(n) >= least)));
  let used = good,
    out = fit(good, 2, or);
  // “worked at Bayer”: when nobody has both words, the name counts and the verb does not
  if (!out.length && good.some(([x]) => WEAK.has(x))) {
    used = good.filter(([x]) => !WEAK.has(x));
    out = fit(used, 2, or);
  }
  // nothing is in two countries at once: “in Norway and Germany” means both lists
  if (!out.length && !or && used.length > 1 && used.every(x => x[2])) {
    or = true;
    out = fit(used, 2, or);
  }
  const have = new Set(out),
    no = hit.filter(([x, m]) => !m.size && !turned.includes(x)).map(x => x[0]);
  return {
    l: out,
    used: used.map(x => x[0]),
    no: no.filter(x => !WEAK.has(x)),
    let: no.filter(x => WEAK.has(x)),
    turned,
    may: fit(used, 1, or).filter(n => !have.has(n)),
    or,
    by,
  };
}
const MAY = 'What is written there can mean a US state or a country';
/** Answers a simple question: { t: text, sure, show: ids to select }, or null when it needs written analysis. */
export function plain(q) {
  const s = spaced(q),
    has = re => re.test(s),
    inQ = named(q),
    nodes = M.c.nodes,
    hid = nodes.filter(n => n.hide).length,
    also = hid ? ` ${plural(hid, 'hidden item is', 'hidden items are')} counted too.` : '';
  if (!nodes.length) return { t: 'The graph is empty.', sure: true };
  const count = has(/ (how many|number of|count) /),
    list = has(/^ (list|show|which|name|what) /) || has(/ (list|show) (all|me|the) /),
    // a kind word that is part of an item's own name does not ask for the kind
    rest = plainly(
      inQ.reduce((x, n) => x.replaceAll(' ' + words(n.label) + ' ', ' '), s),
      q,
    ),
    ks = kindsIn(rest),
    k = ks.length > 0,
    kindWords = new Set(ks.flatMap(namesOf)),
    cond = conditions(
      rest
        .split(' ')
        .filter(x => !kindWords.has(x))
        .join(' '),
    ),
    // “women” is a part of the people: which of them is hardly ever written down
    part = cond.w.filter(x => PARTS.has(x) && ks.includes(KIND.get(x)) && !/^subdomain/.test(x)),
    ofKind = k
      ? ` of the ${ks.length > 1 ? 'kinds' : 'kind'} ${ks.map(x => `“${kindName(x).toLowerCase()}”`).join(' and ')}`
      : '';
  if (
    (inQ.length > 1 && !((count || list) && k)) ||
    (has(/ (connect|connected|link|linked|path|between|chain) /) && M.sel.size === 2 && !has(/ (most|many) /) && !k)
  ) {
    // of several items with one name, the ones that are joined are meant
    const pairs = inQ.length > 1 ? all2(inQ[0], inQ[1]) : [[...M.sel].map(node)],
      // one over a shared name is only given when there is no other, however long that is
      way = [2, 1].map(least => pairs.map(([a, b]) => [a, b, chain(a, b, least)]).find(x => x[2])).find(Boolean),
      [a, b, p] = way || pairs[0];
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
  const all = k ? nodes.filter(n => ks.includes(n.kind)) : nodes;
  if (has(/ (most (linked|connected|important)|central|key (player|players|item|items)) /)) {
    const c = {
        ...cond,
        w: cond.w.filter(x => !/^(key|player|players)$/.test(x)),
        off: cond.off.filter(x => !/^(most|important|central)$/.test(x)),
      },
      { l: fit, used, no } = narrow(all, c),
      l = used.length ? fit : all,
      out = [...no, ...c.off];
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
      sure: !out.length && !part.length,
    };
  }
  if (count && !k && has(/ (links|link|connections|connection|ties) /)) {
    if (inQ.length === 1) {
      const e = M.c.edges.filter(x => x.a === inQ[0].id || x.b === inQ[0].id),
        out = [...cond.w, ...cond.off];
      return {
        t: `${G.nameOf(inQ[0])} has ${plural(e.length, 'link')} to ${plural(G.linked(inQ[0].id).size, 'item')}.${out.length ? ` Not used: ${quote(out)}.` : ''}`,
        sure: !out.length,
        show: [inQ[0].id],
      };
    }
    const w = cond.w.filter(x => !/^(certain|sure|name|match|matches)$/.test(x)),
      text = e => textOf([line(e), e.note, ...G.sources(e), ...Object.entries(e.facts || {}).flat()]),
      l = w.length
        ? M.c.edges.filter(e => {
            const t = text(e);
            return w.every(x => holds(t, x) || t.t.includes(` ${x} `));
          })
        : M.c.edges,
      c = k => l.filter(e => e.c === k).length;
    return {
      t:
        `${plural(l.length, 'link')}${w.length ? ` ${l.length === 1 ? 'mentions' : 'mention'} ${quote(w)}` : ''}: ${c(3)} certain, ${c(2)} likely, ${c(1)} resting on a shared name only.` +
        (cond.off.length ? ` Not used: ${quote(cond.off)}.` : ''),
      sure: !cond.off.length && (!w.length || l.length > 0),
    };
  }
  if ((count || (list && k)) && (k || has(/ (item|items|things|nodes) /) || (inQ.length < 1 && !cond.w.length))) {
    // each item that is named is a condition: linked to it, or, for a place, linked to it or in its text
    let l = all;
    const texts = new Map(),
      text = x => texts.get(x) || (texts.set(x, about(x)), texts.get(x)),
      near = inQ.map(n => {
        const ns = ofName(n),
          land = n.kind === 'country' || n.kind === 'place',
          here = countryOf(n.label),
          says = x => (here ? inLand(text(x), here) === 2 : text(x).own.t.includes(` ${words(n.label)} `));
        l = l.filter(x => ns.some(o => G.linked(o.id).has(x.id)) || (land && !ns.includes(x) && says(x)));
        return `${land ? 'linked to or mentioning' : 'linked to'} ${ns.length > 1 ? `one of the ${ns.length} items called ${n.label}` : n.label}`;
      }),
      base = l.length,
      where = near.length ? ' ' + near.join(' and ') : ' on the graph',
      // “Which companies are linked?” asks for more than the companies
      bare = !near.length && !cond.w.length && has(/ (linked|connected|related|ties|tied) /) ? ['linked'] : [],
      off = [...cond.off, ...bare],
      {
        l: fit,
        used,
        no,
        let: loose,
        turned,
        may,
        or,
        by,
      } = narrow(l, cond, texts, v => (inQ.length === 1 ? told(s, inQ[0], v) : null)),
      names = (l, one = G.nameOf) =>
        list && l.length ? '\n' + l.slice(0, 60).map(one).join('\n') + (l.length > 60 ? `\nand ${l.length - 60} more` : '') : '';
    if (!base || (!cond.w.length && !off.length))
      return {
        t: `${plural(base, 'item')}${ofKind}${where}.${near.length ? '' : also}${names(l)}`,
        sure: true,
        show: l.map(n => n.id),
      };
    if (!used.length || (!fit.length && !may.length)) {
      const why = [
        no.length > 0 && `nothing about them mentions ${quote(no)}`,
        // a verb alone: the links that there are do not say it
        !no.length && !used.length && loose.length > 0 && `nothing about them says ${quote(loose)}`,
        !no.length && used.length > 1 && `none of them mentions all of ${quote(used)}`,
        turned.length > 0 && `the links say ${quote(turned)} only the other way round`,
        off.length > 0 && `${quote(off)} cannot be worked out by counting`,
      ].filter(Boolean);
      return {
        t: `This was not answered. There ${base === 1 ? 'is' : 'are'} ${plural(base, 'item')}${ofKind}${where}, but ${why.join(', and ') || 'the question cannot be worked out by counting'}. The details may use other words, or it may not have been looked up.`,
        sure: false,
        show: [],
      };
    }
    const left = [...no, ...turned, ...off],
      // the links themselves show which way round it is
      say = n => (by.has(n.id) ? line(by.get(n.id)) : G.nameOf(n)),
      link = used.every(x => !countryOf(x)) && fit.length > 0 && fit.every(n => by.has(n.id)),
      said = used.map(x => `“${placeName(x)}”`).join(or ? ' or ' : ' and '),
      // the only part of a kind that can be worked out from the name
      subs = used.length === 1 && /^subdomain/.test(used[0]);
    return {
      t:
        `${num(fit.length)} of ${plural(base, 'item')}${ofKind}${where} ` +
        (subs
          ? `${fit.length === 1 ? 'is a part' : 'are parts'} of another website, such as www.example.org of example.org.`
          : link && used.length === 1
            ? `${fit.length === 1 ? 'has a link that says' : 'have a link that says'} ${said}.`
            : `${fit.length === 1 ? 'mentions' : 'mention'} ${said} in the name, details, links or sources.`) +
        (left.length ? ` Not used, because nothing was found for it or it cannot be searched: ${quote(left)}.` : '') +
        (part.length && !left.some(x => part.includes(x))
          ? ` The graph hardly ever says such a thing, so there may be more ${quote([part[0]])}.`
          : '') +
        (near.length ? '' : also) +
        names(fit, say) +
        (may.length
          ? `\n${num(may.length)}${fit.length ? ' more' : ''} may belong here. ${MAY}: ${may.slice(0, 20).map(G.nameOf).join('; ')}${may.length > 20 ? ` and ${may.length - 20} more` : ''}.`
          : ''),
      // when some words had to be left out, or nobody can tell what is meant, this is only part of an answer
      sure: !left.length && !part.length && !may.length,
      show: fit.map(n => n.id),
    };
  }
  if (inQ.length === 1 && has(/ (what|who|tell|know|known|about|is|details) /)) {
    const l = ofName(inQ[0]).slice(0, 4),
      tell = n => {
        const e = M.c.edges.filter(x => x.a === n.id || x.b === n.id);
        return [
          `${G.nameOf(n)} (${kindName(n.kind).toLowerCase()}), from ${G.sources(n)
            .map(x => (x === 'You' ? 'you' : x))
            .join(', ')}.`,
          ...Object.entries(n.facts).map(([k, v]) => `${k}: ${v}`),
          ...e.slice(0, 30).map(x => line(x) + doubt(x)),
          e.length > 30 && `and ${e.length - 30} more links`,
          n.note && 'Your note: ' + n.note,
        ]
          .filter(Boolean)
          .join('\n');
      };
    return { t: l.map(tell).join('\n\n'), show: l.map(n => n.id) };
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
