// Internet outages: what IODA of Georgia Tech measured, without the faults of its measuring.
const region = new Intl.DisplayNames('en', { type: 'region' }),
  // where the browser's name is not the one used on the map
  OWN = {
    CD: 'DR Congo',
    CG: 'Republic of the Congo',
    CI: 'Ivory Coast',
    HK: 'Hong Kong',
    MM: 'Myanmar',
    MO: 'Macau',
    PS: 'Palestine',
    TR: 'Turkey',
  };
/** The name of a country as it stands on the map. */
export const landName = cc => OWN[cc] || region.of(cc);

/* ---- drops that are none ---- */
const TOGETHER = 900, // seconds: what begins within a quarter of an hour counts as one moment
  FEW = 5,
  MANY = 20,
  SHALLOW = 20; // per cent
/** Seconds. IODA does not see the end of some drops and lets them go on for months, long after everything is back. Its own lists look
 * back two weeks for the start of a drop, so no drop counts for longer than that. */
export const LONGEST = 14 * 86400;
/**
 * How deep a drop was in per cent, and how much of it lies between two moments: { deep, secs, h }, h in hours with everything down.
 * IODA's score of a drop is the share that was lost, in per cent, times the minutes it lasted.
 */
export function depth(x, from = -Infinity, until = Infinity) {
  const deep = Math.min(100, x.score / Math.max(1, x.duration / 60)),
    secs = Math.max(0, Math.min(until, x.start + Math.min(x.duration, LONGEST)) - Math.max(from, x.start));
  return { deep, secs, h: (deep / 100) * (secs / 3600) };
}
/**
 * Tells the drops of single countries from those that are only a fault of the measuring: { own, shared }. Every few days 50 to 190
 * countries all over the world "lose" something in the same minute: one of those who report the routes is silent, and sixty small
 * countries have 1 to 17% fewer, or the computer that sends the test signals has a fault, and everybody seems to be gone. So what
 * more than 20 countries share at one moment is left out, and what more than 5 share when it is shallow in all of them. A cut sea cable
 * is neither: it is deep, and in the countries of one coast. `others` says how many countries fell with this one.
 * far: the rows are of countries far apart from each other, so more than 5 of them together are enough.
 */
export function apart(rows, far) {
  const signals = new Map(),
    own = [],
    shared = [];
  for (const x of rows) (signals.get(x.datasource) || signals.set(x.datasource, []).get(x.datasource)).push(x);
  for (const l of signals.values()) {
    l.sort((a, b) => a.start - b.start);
    let a = 0,
      b = 0;
    for (const x of l) {
      while (l[a].start < x.start - TOGETHER) a++;
      while (b < l.length && l[b].start <= x.start + TOGETHER) b++;
      const near = l.slice(a, b),
        n = new Set(near.map(y => y.location)).size;
      if (n > FEW && (far || n > MANY || near.every(y => depth(y).deep < SHALLOW))) shared.push({ ...x, others: n - 1 });
      else own.push(n > FEW ? { ...x, others: n - 1 } : x);
    }
  }
  return { own, shared };
}
/** Countries far apart, to ask about together with one country: what most of them lose at the same moment is no outage. The first seven are so
 * small that one missing route shows, the others have enough computers that answer. */
export const WITNESSES = ['AD', 'BB', 'BT', 'CV', 'HT', 'SM', 'TO', 'BA', 'CI', 'CY', 'HR', 'IS', 'PA', 'RE', 'SD', 'ZM'];

/** What is said of a drop that a few other countries had at the same moment. */
export const withOthers = n => `${n} other countries fell at the same moment, as happens when a sea cable breaks.`;

/* ---- how much is much ---- */
const SIZES = ['Small', 'Medium', 'Large', 'Very large'];
/** 0 for a small drop to 3 for a very large one. */
export const sizeStep = x => Math.max(0, [5, 20, 50].filter(t => depth(x).deep >= t).length - (x.duration < 3600 ? 1 : 0));
export const sizeName = x => SIZES[sizeStep(x)];
export const SIZE =
  'Size is how much was gone: very large is half or more, large a fifth or more, medium 5% or more, and small is less. What lasted less than an hour counts one step lower. A drop in one signal only can be a fault of the measuring.';
export const percent = v => (v < 1 ? 'less than 1' : Math.round(v)) + '%';
/** How long, in words that fit in a list. */
export const lasted = secs =>
  secs < 5400
    ? `${Math.max(1, Math.round(secs / 60))} min`
    : secs < 72 * 3600
      ? `${Math.round(secs / 3600)} h`
      : `${Math.round(secs / 86400)} days`;
/**
 * The countries with drops between two moments, the largest drop first: { lands: [{ cc, weak, drops }], shared }.
 * Only the part of a drop inside the period counts. drops are those of one country, the largest first, each with what depth() gives.
 * weak: only the background traffic fell, which happens all the time without an outage; it counts for a country only when nothing else
 * fell there. shared: what was left out as a fault of the measuring, { n: countries, at: when most of them fell, least, most }, or null.
 */
export function losses(rows, from, until) {
  const { own, shared } = apart(rows.filter(x => /^country\/[A-Z]{2}$/.test(x.location))),
    inside = l => l.map(x => ({ ...x, ...depth(x, from, until) })).filter(x => x.secs > 0),
    by = new Map();
  for (const x of inside(own)) {
    const cc = x.location.slice(8);
    (by.get(cc) || by.set(cc, []).get(cc)).push(x);
  }
  const first = (a, b) => sizeStep(b) - sizeStep(a) || b.h - a.h;
  return {
    lands: [...by]
      .map(([cc, l]) => {
        const sure = l.filter(x => !x.datasource.startsWith('merit'));
        return { cc, weak: !sure.length, drops: (sure.length ? sure : l).sort(first) };
      })
      .sort((a, b) => a.weak - b.weak || first(a.drops[0], b.drops[0])),
    shared: together(inside(shared)),
  };
}
function together(l) {
  if (!l.length) return null;
  const at = new Map(),
    deep = l.map(x => x.deep);
  for (const x of l) at.set(x.start, (at.get(x.start) || 0) + 1);
  return {
    n: new Set(l.map(x => x.location)).size,
    at: [...at].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0],
    least: Math.min(...deep),
    most: Math.max(...deep),
  };
}
/**
 * The drops of one country without those that many others had at the same moment: { own, left }, left says how many those were.
 * asked: its drops together with those of the WITNESSES; recent: those of all countries in the last weeks.
 */
export function ofOne(cc, asked, recent = []) {
  const mine = l => l.filter(x => x.location === 'country/' + cc),
    key = x => x.datasource + x.start,
    shared = new Set(mine([...apart(asked, true).shared, ...apart(recent).shared]).map(key)),
    all = mine(asked),
    own = all.filter(x => !shared.has(key(x)));
  return { own, left: all.length - own.length };
}
/** Says what losses() left out, or nothing. when: writes a moment. */
export const leftOut = (o, when) =>
  o
    ? `Left out: ${o.n} countries that fell by ${[...new Set([o.least, o.most].map(percent))].join(' to ').replace('% to', ' to')} together with many others, most of them on ${when(o.at * 1e3)}. When so many fall at once the fault is with the measuring`
    : '';

/* ---- for the list of what happens now ---- */
/**
 * Internet outages of whole countries, from the drops IODA measured. Only what shows in the routes of the networks or in their
 * answers to test signals counts, only when it lasted an hour or shows in both, and only when at least a twentieth was gone: less is no news.
 */
export function cuts(rows, now = Date.now() / 1e3) {
  const { own } = apart(
      rows.filter(x => ['bgp', 'ping-slash24'].includes(x.datasource) && /^country\/[A-Z]{2}$/.test(x.location)),
    ),
    out = [];
  for (const x of own.sort((a, b) => a.start - b.start)) {
    const cc = x.location.slice(8),
      end = x.start + x.duration,
      same = out.find(o => o.cc === cc && x.start < o.end + 3 * 3600);
    if (same) {
      same.end = Math.max(same.end, end);
      same.by.add(x.datasource);
      same.deep = Math.max(same.deep, depth(x).deep);
      same.others = Math.max(same.others, x.others || 0);
    } else out.push({ cc, start: x.start, end, by: new Set([x.datasource]), deep: depth(x).deep, others: x.others || 0 });
  }
  return out
    .filter(o => o.start > now - 7 * 86400 && o.deep >= 5 && (o.end - o.start >= 3600 || o.by.size > 1))
    .map(o => {
      const h = Math.round((o.end - o.start) / 3600),
        going = o.end > now - 1800;
      return {
        id: `${o.cc}${o.start}`,
        title: `Internet outage measured in ${landName(o.cc)}`,
        at: o.start * 1e3,
        cc: [o.cc],
        source: 'IODA',
        kind: 'Internet outage',
        text: [
          `${o.by.size > 1 ? 'Routes of its networks disappeared and fewer computers answered' : o.by.has('bgp') ? 'Routes of its networks disappeared' : 'Fewer computers answered test signals'} (${percent(o.deep)} fewer), ${going ? 'still going on after' : 'for'} ${h > 48 ? `${Math.round(h / 24)} days` : h > 1 ? `${h} hours` : 'about an hour'}.`,
          o.others && withOthers(o.others),
          'The measurement does not say why, and part of the country may be affected.',
        ]
          .filter(Boolean)
          .join(' '),
        links: [['IODA', `https://ioda.inetintel.cc.gatech.edu/country/${o.cc}`]],
      };
    });
}
