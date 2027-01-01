import { km } from '../core/geo.js';
import { inOrder, plainText, stem } from './words.js';
// Which items are about the same event. Headlines belong together when they share several words that are rare in the collection;
// a measured event joins them when the country and the kind of event are the same. Works on plain data.

const DAY = 864e5,
  HEADLINES = new Set(['news', 'aid', 'cyber']);
// words that say nothing about which story it is
const EMPTY = new Set(
  `about above after again against ahead all almost along already also although always am amid among an and another any anyone are around as
  ask asked asks at away back be became because become been before began begin behind being best better between beyond big bigger both but by
  call called calls came can case cases chief city come comes coming could country countries current currently day days deal despite did do
  does doing done down during each early end ended ends enough even ever every expect expected face faces fact far few find first five follow
  following for former found four from full further gave get gets getting give given gives go goes going gone good got great group groups had
  half happen happened hard has have he head her here high him his hit hits hold home hour hours how if in inside into is it its itself just
  keep key know known large last late later latest lead leader leaders least leave leaves leaving left less let life like likely live living local long longer look
  looks lot made main major make makes making man many may me mean means meet men might million month months more most move moves much must my
  near need needs never new news next night no nor not nothing now number of off official officials often old on once one only open or order
  other others our out outside over own part past people per place plan plans point possible power put question read ready real recent report
  reported reports rise right rule run said same saw say saying says second see seek seeks seen send set several she should show shows side
  since six small so some something soon start started state states statement still stop story such take taken takes taking tell ten than that
  the their them then there these they thing things think this those though thousand thousands three through time times to today together told
  too took top toward towards tries try turn two under until up update us use used using very via video want wants warn warned warns was watch
  way we week weeks well went were what when where whether which while who whom whose why will win with within without woman women won work
  working world would year years yes yesterday yet you young your billion percent dozens hundreds killed kills dead death dies died people
  december january february march april june july august september october november monday tuesday wednesday thursday friday saturday sunday
  2024 2025 2026 2027 2028 live explained analysis opinion exclusive breaking eve tribute pays`.split(/\s+/),
);
const EMPTY_STEMS = new Set([...EMPTY].map(stem));
const cache = new WeakMap();
/** The telling words of a headline, each with its weight: in the headline 1, only in the first lines 0.4. */
function wordsOf(x) {
  let m = cache.get(x);
  if (m) return m;
  m = new Map();
  for (const [t, v] of [
    [x.title, 1],
    [(x.text || '').slice(0, 260), 0.4],
  ])
    for (const w of plainText(t).trim().split(' ')) {
      const k = stem(w);
      if (w.length > 2 && !EMPTY.has(w) && !EMPTY_STEMS.has(k) && !/^\d{1,3}$/.test(w)) m.set(k, Math.max(m.get(k) || 0, v));
    }
  cache.set(x, m);
  return m;
}
const dot = (a, b) => {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0;
  for (const [k, v] of a) s += v * (b.get(k) || 0);
  return s;
};
/* The kinds of event a measured item can share with a headline. */
const EVENTS = {
  quake: /\b(earth)?quakes?\b|\bseismic\b|\btremors?\b/i,
  volcano: /\bvolcan(o|oes|ic)\b|\berupt(s|ed|ion|ions|ing)?\b/i,
  flood: /\bfloods?\b|\bflooding\b|\bflooded\b/i,
  storm: /\b(tropical )?(cyclones?|storms?)\b|\bhurricanes?\b|\btyphoons?\b/i,
  fire: /\b(wild|bush|forest )fires?\b/i,
  drought: /\bdroughts?\b/i,
  outage: /\binternet (shut ?down|blackout|outage|access|cut)|\b(power|nationwide) (cut|outage|blackout)s?\b|\bblackouts?\b/i,
};
const eventsOf = x =>
  x.feed === 'quakes'
    ? ['quake']
    : x.feed === 'volcanoes'
      ? ['volcano']
      : x.feed === 'outages'
        ? ['outage']
        : Object.keys(EVENTS).filter(k => EVENTS[k].test(`${x.title} ${x.feed === 'gdacs' ? x.kind : ''}`));
const HOUR = 36e5;
/** Two lists that measured the same thing in the same place. */
const sameSpot = (a, b) =>
  a.src !== b.src &&
  a.lat != null &&
  b.lat != null &&
  Math.abs(a.at - b.at) < 7 * DAY &&
  eventsOf(a).some(e => eventsOf(b).includes(e)) &&
  km(a.lat, a.lon, b.lat, b.lon) < 100;

/**
 * Stories: events that at least two separate sources write about, the biggest first. Each is
 * { k, name: the headline nearest to the middle of it, lead: that item, items, srcs, feeds, heads: headlines only, from: their sources, score }.
 */
export function stories(items, hours = 72, now = Date.now()) {
  const recent = items.filter(x => x.at <= now && now - x.at < hours * HOUR),
    heads = recent.filter(x => HEADLINES.has(x.feed)),
    bags = heads.map(wordsOf),
    df = new Map();
  for (const b of bags) for (const k of b.keys()) df.set(k, (df.get(k) || 0) + 1);
  const n = Math.max(heads.length, 60),
    idf = k => Math.log(n / df.get(k)),
    vec = bags.map((b, i) => {
      const v = new Map();
      // a name says more than another word
      for (const [k, w] of b) if (df.get(k) > 1) v.set(k, w * idf(k) * (heads[i].w?.has(k) ? 1.3 : 1));
      const all = [...b].reduce((s, [k, w]) => s + (w * idf(k)) ** 2, 0),
        len = Math.sqrt(all) || 1;
      for (const [k, w] of v) v.set(k, w / len);
      return v;
    }),
    by = new Map(),
    pairs = [];
  vec.forEach((v, i) => {
    for (const k of v.keys()) (by.get(k) || by.set(k, []).get(k)).push(i);
  });
  // every pair with a rare word in common
  const tried = new Set();
  for (const l of by.values()) {
    if (l.length > Math.max(12, n / 8)) continue;
    for (let a = 0; a < l.length; a++)
      for (let b = a + 1; b < l.length; b++) {
        const id = l[a] * heads.length + l[b];
        if (tried.has(id)) continue;
        tried.add(id);
        const x = heads[l[a]],
          y = heads[l[b]];
        if (Math.abs(x.at - y.at) > 2 * DAY) continue;
        const shared = [...vec[l[a]].keys()].filter(q => vec[l[b]].has(q)),
          land = x.cc.some(c => y.cc.includes(c));
        // one word in common is never enough, and two only within the same country or when one of them is a name
        if (shared.length < 2 || (shared.length === 2 && !land && !shared.some(q => x.w?.has(q) && y.w?.has(q)))) continue;
        // the same words about two different countries are mostly two stories
        const s =
          dot(vec[l[a]], vec[l[b]]) +
          (land ? 0.03 : x.cc.length && y.cc.length ? -0.12 : shared.length < 3 && x.cc.length + y.cc.length ? -0.1 : 0);
        if (s > 0.2) pairs.push([s, l[a], l[b]]);
      }
  }
  pairs.sort((a, b) => b[0] - a[0]);
  // the closest pairs first; two groups only join when they are close on the whole, so that a story does not run on into the next
  const at = heads.map((_, i) => i),
    sets = new Map(heads.map((_, i) => [i, { l: [i], sum: vec[i] }]));
  for (const [, a, b] of pairs) {
    const p = at[a],
      q = at[b];
    if (p === q) continue;
    const A = sets.get(p),
      B = sets.get(q);
    if (dot(A.sum, B.sum) / (A.l.length * B.l.length) < 0.13) continue;
    const sum = new Map(A.sum);
    for (const [k, v] of B.sum) sum.set(k, (sum.get(k) || 0) + v);
    for (const i of B.l) at[i] = p;
    sets.set(p, { l: [...A.l, ...B.l], sum });
    sets.delete(q);
  }
  const add = (m, v, by = 1) => {
      for (const [k, w] of v) m.set(k, (m.get(k) || 0) + w * by);
      return m;
    },
    named = new Map(); // country -> how many headlines name it
  for (const x of heads) for (const c of x.cc) named.set(c, (named.get(c) || 0) + 1);
  /** What a group is about: the countries that at least a third of it names, the telling one first, and the words in many of its headlines. */
  const about = l => {
    const c = [...new Set(l.flatMap(i => heads[i].cc))].filter(
        c => l.filter(i => heads[i].cc.includes(c)).length >= Math.max(2, l.length / 3),
      ),
      weight = c => l.filter(i => heads[i].cc.includes(c)).length * Math.log(n / named.get(c)),
      m = new Map();
    for (const i of l) for (const [k, v] of wordsOf(heads[i])) if (v === 1) m.set(k, (m.get(k) || 0) + 1);
    return {
      land: c.sort((a, b) => weight(b) - weight(a)),
      words: [...m]
        .filter(([k, v]) => v >= Math.max(2, l.length * 0.4) && !c.some(c => plainText(c).includes(` ${k}`)))
        .map(([k]) => k),
    };
  };
  let groups = [...sets.values()]
    .filter(g => g.l.length > 1)
    .map(({ l, sum }) => {
      // a headline that has little in common with all the others was only drawn in by one of them
      const keep = l.length < 4 ? l : l.filter(i => (dot(vec[i], sum) - dot(vec[i], vec[i])) / (l.length - 1) > 0.09);
      return { l: keep, sum: keep.reduce((m, i) => add(m, vec[i]), new Map()), ...about(keep) };
    })
    .filter(g => g.l.length > 1)
    .sort((a, b) => b.l.length - a.l.length);
  // the many sides of one event: the same country and the same event word. For the country in most headlines one word is not enough.
  const common = [...named].sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const g of groups) {
    if (!g.l.length || !g.land.length) continue;
    for (const o of groups)
      if (
        o !== g &&
        o.l.length &&
        o.land[0] === g.land[0] &&
        o.words.filter(w => g.words.includes(w)).length > (g.land[0] === common ? 1 : 0) &&
        dot(g.sum, o.sum) / (g.l.length * o.l.length) > 0.03
      ) {
        g.l = [...g.l, ...o.l];
        add(g.sum, o.sum);
        o.l = [];
      }
  }
  groups = groups.filter(g => g.l.length);
  // single headlines that name both the country and the event of a story belong to it as well
  const taken0 = new Set(groups.flatMap(g => g.l));
  heads.forEach((x, i) => {
    if (taken0.has(i)) return;
    const w = wordsOf(x),
      g = groups.find(
        g =>
          g.l.length > 3 &&
          x.cc.includes(g.land[0]) &&
          g.words.filter(k => w.get(k) === 1).length >= Math.min(2, g.words.length) &&
          g.words.length,
      );
    if (g) {
      g.l.push(i);
      add(g.sum, vec[i]);
    }
  });
  const out = groups.map(({ l, sum, land }) => {
    // nearest to the middle; a question or a comment is no good first line
    const close = i =>
        dot(vec[i], sum) *
        (/\?|^(opinion|analysis|watch|video|live|what|why|how|who)\b|\blive\b/i.test(heads[i].title) ? 0.6 : 1),
      ranked = [...l].sort((a, b) => close(b) - close(a)).map(i => heads[i]);
    return { lead: ranked[0], ranked, heads: ranked, land };
  });
  // what was measured joins the headlines about it
  const facts = recent.filter(x => !HEADLINES.has(x.feed) && x.feed !== 'launches');
  for (const g of out) {
    const kinds = Object.keys(EVENTS).filter(k => g.heads.filter(x => EVENTS[k].test(x.title)).length * 2 > g.heads.length),
      words = new Set(g.heads.flatMap(x => [...wordsOf(x)].filter(([, v]) => v === 1).map(([k]) => k))),
      last = Math.max(...g.heads.map(x => x.at)),
      first = Math.min(...g.heads.map(x => x.at));
    g.also = facts.filter(x => {
      if (x.at > last + DAY || x.at < first - 2 * DAY) return false;
      if (x.feed === 'ransom') return [...(x.w || [])].some(w => w.length > 4 && words.has(stem(w))) && words.has('ransomware');
      if (!x.cc.some(c => g.land.includes(c))) return false;
      if (eventsOf(x).some(e => kinds.includes(e))) return true;
      // a press report or an outbreak notice needs its town or its disease in the headlines as well
      return (
        ['gdelt', 'who', 'ooni'].includes(x.feed) &&
        plainText(x.feed === 'gdelt' ? x.title.replace(/^[^:]*:/, '') : x.title)
          .trim()
          .split(' ')
          .some(w => w.length > 3 && !x.cc.some(c => plainText(c).includes(` ${w} `)) && words.has(stem(w)) && !EMPTY.has(w))
      );
    });
  }
  // things that two lists measured in one place, without a headline
  const taken = new Set(out.flatMap(g => g.also));
  facts.forEach((x, i) => {
    if (taken.has(x) || x.feed === 'gdelt') return;
    const l = facts.filter((y, j) => j > i && !taken.has(y) && y.feed !== 'gdelt' && sameSpot(x, y));
    if (!l.length) return;
    for (const y of [x, ...l]) taken.add(y);
    out.push({ lead: x, ranked: [x], heads: [], also: [x, ...l], land: x.cc });
  });
  return out
    .map(g => {
      const all = inOrder([...new Set([...g.heads, ...g.also])], now),
        from = new Set(g.heads.map(x => x.src)),
        srcs = new Set(all.map(x => x.src)),
        first = all.at(-1);
      return {
        k: 's|' + (first.id0 || first.title),
        kind: 's',
        name: g.lead.title,
        lead: g.lead,
        ranked: g.ranked,
        heads: g.heads,
        land: g.land,
        items: all,
        srcs,
        feeds: new Set(all.map(x => x.feed)),
        from,
        score: from.size * 2 + Math.min(12, g.heads.length) + Math.min(3, g.also.length),
      };
    })
    .filter(g => g.srcs.size > 1)
    .sort((a, b) => b.score - a.score || b.lead.at - a.lead.at);
}

/** All items of the last three days that name a country, a list for each country that at least two sources name. */
export function byCountry(items, hours = 72, now = Date.now()) {
  const by = new Map();
  for (const x of items)
    if (x.at <= now && now - x.at < hours * HOUR && x.feed !== 'launches')
      for (const c of x.cc) (by.get(c) || by.set(c, []).get(c)).push(x);
  return [...by]
    .map(([name, l]) => ({
      k: 'c|' + name,
      kind: 'c',
      name,
      items: inOrder(l, now),
      srcs: new Set(l.map(x => x.src)),
      feeds: new Set(l.map(x => x.feed)),
    }))
    .filter(g => g.srcs.size > 1)
    .sort(
      (a, b) =>
        b.srcs.size * 2 +
        b.feeds.size * 2 +
        Math.min(12, b.items.length) -
        (a.srcs.size * 2 + a.feeds.size * 2 + Math.min(12, a.items.length)),
    );
}
