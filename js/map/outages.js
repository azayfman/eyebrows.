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
/** Seconds. IODA does not see the end of some drops and lets them go on for months, long after everything is back. It ends the others
 * after two weeks, because by then the lower level is the usual one. So no drop counts for longer than that. */
export const LONGEST = 14 * 86400;
const isLand = x => /^country\/[A-Z]{2}$/.test(x.location);
/** When a drop is over at the latest. */
const over = x => x.start + Math.min(x.duration, LONGEST);
/** How much was missing when IODA's alarm went off, in per cent. Its score is this share times the minutes of the drop, and nothing in
 * it says how much was missing later: 40% for Iran on 28 February 2026, when 97% were gone in the end. See measure(). */
const alarm = x => Math.min(100, x.score / Math.max(1, x.duration / 60));
/** How deep a drop of IODA's list was at its worst, as far as that is known. */
const deepest = x => (x.spells ? Math.max(0, ...x.spells.map(y => depth(y).deep)) : alarm(x));
/** Each drop with those that began together with it in the same signal, and in how many countries: [{ x, near, n }]. */
function moments(rows) {
  const signals = new Map(),
    out = [];
  for (const x of rows) (signals.get(x.datasource) || signals.set(x.datasource, []).get(x.datasource)).push(x);
  for (const l of signals.values()) {
    l.sort((a, b) => a.start - b.start);
    let a = 0,
      b = 0;
    for (const x of l) {
      while (l[a].start < x.start - TOGETHER) a++;
      while (b < l.length && l[b].start <= x.start + TOGETHER) b++;
      const near = l.slice(a, b);
      out.push({ x, near, n: new Set(near.map(y => y.location)).size });
    }
  }
  return out;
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
  const own = [],
    shared = [];
  for (const { x, near, n } of moments(rows))
    if (n > FEW && (far || n > MANY || near.every(y => deepest(y) < SHALLOW))) shared.push({ ...x, others: n - 1 });
    else own.push(n > FEW ? { ...x, others: n - 1 } : x);
  return { own, shared };
}
/** What a drop was seen in: the signal of one country. */
const lineOf = x => x.datasource + x.location.slice(-2);
/** The drops of whole countries between two moments that are worth a look at the signal itself, and the other drops in the same signals,
 * because those tell what is usual there. So a drop reads the same in a list of one day and of four weeks. */
export function suspects(rows, from, until) {
  const alone = moments(rows.filter(isLand))
      .filter(o => o.n <= MANY && o.x.start < until)
      .map(o => o.x),
    lines = new Set(alone.filter(x => over(x) > from).map(lineOf));
  return alone.filter(x => lines.has(lineOf(x)));
}

/* ---- what the signals themselves say ---- */
/** How far back "usual" looks, in seconds. */
export const BEFORE = 7 * 86400;
/** IODA's alarm goes off when this much less than usual is there, in per cent. It gives no such limit for Google traffic, where half
 * of GOOGLE must be missing. */
const ALARM = { bgp: 1, 'ping-slash24': 20, 'merit-nt': 75 },
  GOOGLE = 20,
  PAUSE = 3 * 3600; // what comes back for less than three hours is not back
/** Google and background traffic: they fall on every holiday, and when somebody far away stops scanning. */
const weakly = x => /^(merit|gtr)/.test(x.datasource);
function middle(l) {
  const s = [...l].sort((a, b) => a - b),
    m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/**
 * What the signal shows of one drop: the spells in which it really was down, [{ start, duration, parts: [{ a, b, deep }] }], each part
 * with the share that was missing. null when the signal does not reach that far.
 * Usual is the middle value of the week before; for routes, which change in steps, of the last day, as IODA does it; for Google traffic
 * that of the same time of day. A spell lasts until less than half of what sets off the alarm is missing, and nothing counts that the
 * signal does in one of ten cases anyway. IODA's list may let a drop go on long after that. What falls again counts when it is deep
 * enough for an alarm of its own, and never in Google traffic, which has no such limit. down: the places of earlier drops in the signal,
 * which are not usual.
 */
function spellsOf(x, s, down) {
  const day = Math.round(86400 / s.step),
    google = x.datasource.startsWith('gtr'),
    first = Math.floor((x.start - s.from) / s.step),
    end = over(x),
    limit = ALARM[x.datasource] ?? GOOGLE,
    at = i => (google ? i % day : 0);
  let before, usual;
  const loss = i => (s.values[i] == null || !usual.get(at(i)) ? null : 100 * (1 - s.values[i] / usual.get(at(i)))),
    compare = () => {
      before = [];
      // the week before, without what was down then; for that, as much more before it
      for (let i = first - 1, n = 0; i >= Math.max(0, first - 21 * day) && n < 7 * day; i--)
        if (!down.has(i) && ++n && s.values[i] != null) before.unshift(i);
      // down for longer than that: by now this is what is usual
      if (!before.length) for (let i = Math.max(0, first - 7 * day); i < first; i++) if (s.values[i] != null) before.push(i);
      if (x.datasource === 'bgp') before.splice(0, before.length - day);
      const groups = new Map();
      for (const i of before) (groups.get(at(i)) || groups.set(at(i), []).get(at(i))).push(s.values[i]);
      usual = new Map([...groups].map(([k, l]) => [k, middle(l)]));
    };
  compare();
  if (!before.length) return null;
  if (x.datasource === 'ping-slash24') {
    // IODA may be late: hours in which the signal was already down are not what is usual
    let a = first;
    while (a > 0 && (s.values[a - 1] == null || loss(a - 1) >= limit / 2)) a--;
    if ((first - a) * s.step > PAUSE) {
      for (let i = a; i < first; i++) down.add(i);
      compare();
    }
  }
  const falls = before.map(i => Math.max(0, loss(i) ?? 0)).sort((a, b) => a - b),
    noise = falls[Math.floor(falls.length * 0.9)],
    spells = [];
  let held = [], // what may still belong to the spell: moments without a value, and short ones in which all seemed back
    spell = null,
    last = 0,
    known = 0;
  const add = (...l) => spell.parts.push(...l);
  for (let i = first; s.from + i * s.step < end; i++) {
    const a = Math.max(x.start, s.from + i * s.step),
      b = Math.min(end, s.from + (i + 1) * s.step);
    let deep = loss(i);
    if (deep != null) known++;
    // the alarm itself was a value of five or ten minutes, which half an hour may hide, but not where more than usual is there
    if (!google && !(deep != null && deep <= 0) && a < x.start + Math.min(x.duration, s.step))
      deep = Math.max(deep ?? 0, alarm(x));
    const isDown = deep >= limit / 2 && deep > noise;
    last = Math.max(0, deep ?? last);
    const part = { a, b, deep: last, up: deep != null && !isDown };
    if (!isDown) {
      held.push(part);
      continue;
    }
    down.add(i);
    if (!spell || held.reduce((n, p) => n + (p.up ? p.b - p.a : 0), 0) > PAUSE)
      spells.push((spell = { parts: [], first: a < x.start + (google ? PAUSE : 1) }));
    else add(...held);
    held = [];
    add(part);
  }
  if (!known) return null;
  // IODA ends a drop after a while and begins another one, also where nothing came back in between. So what is as low next to it is no
  // usual value either, for the two weeks after which the lower level is the usual one
  if (!weakly(x) && spell) {
    const low = i => loss(i) >= limit / 2 && loss(i) > noise;
    for (let i = first + 1, up = 0; i < Math.min(s.values.length, first + 14 * day) && up * s.step <= PAUSE; i++)
      if (s.values[i] == null) continue;
      else if (low(i)) {
        down.add(i);
        up = 0;
      } else up++;
  }
  // no newer value than the last low one: as far as anybody knows it goes on
  if (spell && !held.some(p => p.up)) add(...held);
  return spells
    .filter(y => y.first || (!google && y.parts.some(p => p.deep >= limit)))
    .map(({ parts }) => ({ start: parts[0].a, duration: parts.at(-1).b - parts[0].a, parts }));
}
/**
 * IODA's drops, each with what the signal itself shows of it: `spells`, which is empty when it never was lower than it often is.
 * A drop without `spells` has not been looked at. signals: the answers of signals/raw, several for one signal when they follow each other.
 */
export function measure(rows, signals) {
  const lines = new Map(),
    down = new Map(),
    found = new Map();
  for (const s of signals) {
    const key = s.datasource + s.entityCode,
      o = lines.get(key);
    if (!o) lines.set(key, { from: s.from, step: s.step, values: [...s.values] });
    else if (o.step === s.step) s.values.forEach((v, i) => (o.values[Math.round((s.from - o.from) / o.step) + i] ??= v));
  }
  for (const x of rows.filter(x => lines.has(lineOf(x))).sort((a, b) => a.start - b.start)) {
    const key = lineOf(x),
      l = spellsOf(x, lines.get(key), down.get(key) || down.set(key, new Set()).get(key));
    if (l) found.set(x, l);
  }
  return rows.map(x => (found.has(x) ? { ...x, spells: found.get(x) } : x));
}
/** The measured spells of these drops, as rows of their own. */
const spelled = l =>
  l.flatMap(({ spells = [], location, datasource, others }) =>
    spells.map((s, i) => ({ ...s, location, datasource, others: i ? 0 : others || 0 })),
  );
/** How much was missing at the worst moment between two others, in per cent, and how much of the spell lies between them:
 * { deep, secs, h }, h in hours with everything down. */
export function depth(x, from = -Infinity, until = Infinity) {
  let deep = 0,
    secs = 0,
    h = 0;
  for (const p of x.parts) {
    const s = Math.min(until, p.b) - Math.max(from, p.a);
    if (s <= 0) continue;
    deep = Math.max(deep, p.deep);
    secs += s;
    h += (p.deep / 100) * (s / 3600);
  }
  return { deep, secs, h };
}
/** Countries far apart, to ask about together with one country: what most of them lose at the same moment is no outage. The first seven are so
 * small that one missing route shows, the others have enough computers that answer. */
export const WITNESSES = ['AD', 'BB', 'BT', 'CV', 'HT', 'SM', 'TO', 'BA', 'CI', 'CY', 'HR', 'IS', 'PA', 'RE', 'SD', 'ZM'];

/** What is said of a drop that a few other countries had at the same moment. */
export const withOthers = n => `${n} other countries fell at the same moment, as happens when a sea cable breaks.`;

/* ---- how much is much ---- */
const SIZES = ['Small', 'Medium', 'Large', 'Very large'];
/** 0 for a small drop to 3 for a very large one, by the number that is written next to it. */
export const sizeStep = x =>
  Math.max(0, [5, 20, 50].filter(t => Math.round(x.deep ?? depth(x).deep) >= t).length - (x.duration < 3600 ? 1 : 0));
export const sizeName = x => SIZES[sizeStep(x)];
export const SIZE =
  'Size is how much was gone at the worst moment, compared with the days before: very large is half or more, large a fifth or more, medium 5% or more, and small is less. What lasted less than an hour counts one step lower. After two weeks the lower level counts as the usual one. A drop in one signal only can be a fault of the measuring.';
export const percent = v => (v < 1 ? 'less than 1' : Math.round(v)) + '%';
/** "up to 82%", because that is the worst moment and not the whole time. */
export const upTo = v => (v < 1 ? '' : 'up to ') + percent(v);
/** Why a drop is not counted like the others: what only Google or background traffic shows. */
export const weakName = x => (!weakly(x) ? '' : x.datasource.startsWith('gtr') ? 'Google traffic only' : 'Background only');
/** How long, in words that fit in a list. */
export const lasted = secs =>
  secs < 5400
    ? `${Math.max(1, Math.round(secs / 60))} min`
    : secs < 72 * 3600
      ? `${Math.round(secs / 3600)} h`
      : `${Math.round(secs / 86400)} days`;
/**
 * The countries with drops between two moments, the largest drop first: { lands: [{ cc, weak, drops }], shared, unread }.
 * rows: from measure(). Only the part of a drop inside the period counts. drops are those of one country, the largest first, each with
 * what depth() gives. weak: only Google or background traffic fell, which happens all the time without an outage; it counts for a
 * country only when nothing else fell there. shared: what was left out as a fault of the measuring, { n: countries, at: when most of them
 * fell, least, most }, or null. unread: the signals that could not be looked at, so that what fell in them is not in the list.
 */
export function losses(rows, from, until) {
  const { own, shared } = apart(rows.filter(isLand)),
    inside = x => Math.min(until, over(x)) > Math.max(from, x.start),
    by = new Map();
  for (const y of spelled(own)) {
    const x = { ...y, ...depth(y, from, until) },
      cc = x.location.slice(8);
    if (x.secs > 0) (by.get(cc) || by.set(cc, []).get(cc)).push(x);
  }
  return {
    lands: [...by]
      .map(([cc, l]) => {
        const sure = l.filter(x => !weakly(x));
        return { cc, weak: !sure.length, drops: (sure.length ? sure : l).sort(largestFirst) };
      })
      .sort((a, b) => a.weak - b.weak || largestFirst(a.drops[0], b.drops[0])),
    shared: together(shared.filter(inside)),
    unread: [...new Set(own.filter(x => !x.spells && inside(x)).map(x => x.datasource))],
  };
}
const largestFirst = (a, b) => weakly(a) - weakly(b) || sizeStep(b) - sizeStep(a) || b.h - a.h;
function together(l) {
  if (!l.length) return null;
  const at = new Map(),
    deep = l.map(alarm);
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
/** The drops of one country after measure(): { drops, usual, unread }, the largest first. usual: how many of IODA's list were none, because
 * the signal is often that low; unread: how many could not be looked at. */
export const listed = rows => ({
  drops: spelled(rows)
    .map(x => ({ ...x, ...depth(x) }))
    .sort(largestFirst),
  usual: rows.filter(x => x.spells?.length === 0).length,
  unread: rows.filter(x => !x.spells).length,
});
/** Says what losses() left out, or nothing. when: writes a moment. */
export const leftOut = (o, when) =>
  o
    ? `Left out: ${o.n === 1 ? '1 country' : o.n + ' countries'} that fell by ${[...new Set([o.least, o.most].map(percent))].join(' to ').replace('% to', ' to')} together with many others, ${o.n === 1 ? '' : 'most of them '}on ${when(o.at * 1e3)}. When so many fall at once the fault is with the measuring`
    : '';

/* ---- for the list of what happens now ---- */
/**
 * Internet outages of whole countries, from IODA's drops after measure(). Only what shows in the routes of the networks or in their
 * answers to test signals counts, only when it lasted an hour or shows in both, and only when at least a twentieth was gone: less is no news.
 */
export function cuts(rows, now = Date.now() / 1e3) {
  const { own } = apart(rows.filter(x => !weakly(x) && isLand(x))),
    out = [];
  for (const x of spelled(own).sort((a, b) => a.start - b.start)) {
    const cc = x.location.slice(8),
      end = x.start + x.duration,
      same = out.find(o => o.cc === cc && x.start < o.end + PAUSE);
    if (same) {
      same.end = Math.max(same.end, end);
      same.by.add(x.datasource);
      same.deep = Math.max(same.deep, depth(x).deep);
      same.others = Math.max(same.others, x.others);
    } else out.push({ cc, start: x.start, end, by: new Set([x.datasource]), deep: depth(x).deep, others: x.others });
  }
  return out
    .filter(o => o.start > now - 7 * 86400 && Math.round(o.deep) >= 5 && (o.end - o.start >= 3600 || o.by.size > 1))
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
          `${o.by.size > 1 ? 'Routes of its networks disappeared and fewer computers answered' : o.by.has('bgp') ? 'Routes of its networks disappeared' : 'Fewer computers answered test signals'} (${upTo(o.deep)} fewer), ${going ? 'still going on after' : 'for'} ${h > 48 ? `${Math.round(h / 24)} days` : h > 1 ? `${h} hours` : 'about an hour'}.`,
          o.others && withOthers(o.others),
          'The measurement does not say why, and part of the country may be affected.',
        ]
          .filter(Boolean)
          .join(' '),
        links: [['IODA', `https://ioda.inetintel.cc.gatech.edu/country/${o.cc}`]],
      };
    });
}
