import { ago, day, num, plural } from '../core/dom.js';
import { km } from '../core/geo.js';
import { countBy } from '../core/charts.js';
import { stories } from './stories.js';
import { plainText } from './words.js';
// What Fusion Center makes of the items it collected: how sure they are, gaps, the automatic assessment and the material for Claude.
// Everything here works on plain data, so it can be tested without a page.

/* How sure an item is. The same words are used in the briefing Claude writes. */
export const SURE = {
  4: ['Planned', '', 'A date in the future. It can still change.'],
  3: ['Confirmed', 'good', 'Measured by instruments or taken from an official record.'],
  2: ['Reported', '', 'Said by a news outlet or an agency, or estimated by a warning system.'],
  1: ['Unverified', 'warn', 'A claim by criminals, or press articles sorted by a computer that often gets it wrong.'],
  0: ['Assessment', '', 'Worked out here from the items. A pointer, not a finding.'],
};
/** id, name, who it comes from, how sure, which copy of data/ it uses (nothing when it is asked directly). */
export const SRC = [
  ['news', 'World news', 'News feeds', 2, 'news'],
  ['aid', 'Aid and UN news', 'UN News, ReliefWeb', 2, 'news'],
  ['gdacs', 'Disaster alerts', 'GDACS', 2],
  ['quakes', 'Earthquakes, M 4.5 and up', 'USGS', 3],
  ['who', 'Disease outbreaks', 'WHO', 3],
  ['volcanoes', 'Volcanoes', 'Smithsonian', 3, 'volcanoes'],
  ['cyber', 'Security news', 'Security news sites', 2, 'news'],
  ['ransom', 'Ransomware claims', 'ransomware.live', 1, 'ransomware'],
  ['ooni', 'Censorship', 'OONI', 2, 'ooni'],
  ['outages', 'Internet outages', 'IODA', 2],
  ['gdelt', 'Conflict reports in the press', 'GDELT', 1, 'gdelt'],
  ['launches', 'Rocket launches', 'Launch Library', 2],
];
export const nameOf = id => SRC.find(s => s[0] === id)?.[1] || id;
const DAY = 864e5;
/** An item this old is no news any more. The search and the analyst still find it, but it is not counted and not sent anywhere. */
export const OLD = 90 * DAY;

export const magOf = x => x.mag ?? +(/\bM\s?(\d+(?:\.\d+)?)/.exec(x.title)?.[1] ?? NaN);
export const levelOf = x =>
  x.level || /\b(red|orange|green)\b/i.exec(`${x.sub || ''} ${JSON.stringify(x.facts || '')}`)?.[1] || '';
const begun = x => x.from || Date.parse(x.facts?.find?.(f => f[0] === 'From')?.[1]) || x.at;
/** How sure this one item is: its source decides, except for things that have not happened yet. */
export function sureOf(x, base) {
  if (x.at > Date.now() + 6e4) return 4;
  if (x.feed === 'launches' && /success|failure/i.test(x.status || JSON.stringify(x.facts || ''))) return 3;
  return base;
}
/** The alert level, when it is a serious one. */
const serious = x => /^(red|orange)$/i.exec(levelOf(x))?.[0].toLowerCase() || '';
/**
 * Something that stays the same when a headline is edited or a magnitude is revised, but changes when a thing gets worse: a new
 * week or state of a volcano, or a higher alert level.
 */
export function keyOf(x, level = ['gdacs', 'quakes'].includes(x.feed) ? serious(x) : '') {
  const id =
    x.id ?? (x.kind === 'News' || x.feed === 'gdelt' ? x.links?.[0]?.[1] : null) ?? `${x.title}|${Math.round(x.at / 6e4)}`;
  return [x.feed, id, x.feed === 'volcanoes' && `${x.week}|${x.status}`, level].filter(Boolean).join('|');
}
/** The key of the same event one alert level lower. Whoever has seen the red alert has seen the orange one. */
export const keyBelow = x =>
  !['gdacs', 'quakes'].includes(x.feed) || !serious(x) ? null : keyOf(x, serious(x) === 'red' ? 'orange' : '');
/** The same quake comes from USGS and from GDACS. It counts once: the measurement stays and takes over the alert level. */
export function mergeQuakes(items) {
  const q = items.filter(x => x.feed === 'quakes');
  return items.filter(x => {
    if (x.feed !== 'gdacs' || !/quake/i.test(x.kind + x.title)) return true;
    const t = begun(x),
      same = q.find(
        y =>
          km(x.lat, x.lon, y.lat, y.lon) < 150 &&
          (Math.abs(y.at - t) < 18e5 || (Math.abs(y.at - t) < 1.5 * DAY && Math.abs(magOf(y) - magOf(x)) < 0.25)),
      );
    if (same) {
      same.level = levelOf(x);
      same.twin = x;
    }
    return !same;
  });
}
/** The paper or agency whose list an item stands in. For what is only passed on, this is not the one who says it (src). */
export const outletOf = x => x.outlet || x.src;
const TITLED = new Set(['news', 'aid', 'cyber', 'who']);
/**
 * The same text under the same title counts once, however many lists it stands in: a notice of the WHO that an aid service passes on,
 * or a report of a news agency in two papers. The one who wrote it stays, else the first one, and its "same" holds the others.
 */
export function mergeSame(items) {
  const by = new Map(),
    gone = new Set();
  for (const x of items) {
    if (!TITLED.has(x.feed)) continue;
    delete x.same;
    const k = plainText(x.title).trim();
    if (k.split(' ').length > 2) (by.get(k) || by.set(k, []).get(k)).push(x);
  }
  const rank = x => (x.feed === 'who' ? 0 : x.via ? 2 : 1);
  for (const l of by.values()) {
    if (l.length < 2) continue;
    const kept = [];
    for (const x of l.sort((a, b) => rank(a) - rank(b) || a.at - b.at)) {
      const gap = y => Math.abs(y.at - x.at),
        // a title that one paper uses every day, or a second notice on the same outbreak, is a new text
        near = kept.filter(y => gap(y) < (outletOf(y) === outletOf(x) ? 0.5 : 4) * DAY).sort((a, b) => gap(a) - gap(b))[0];
      if (!near) kept.push(x);
      else {
        (near.same ||= []).push(x);
        gone.add(x);
      }
    }
  }
  return gone.size ? items.filter(x => !gone.has(x)) : items;
}
/** Who says it, and who only passes it on: "WHO, also passed on by ReliefWeb". */
export function saidBy(x) {
  const others = [...new Set((x.same || []).map(outletOf))].filter(s => s !== outletOf(x)),
    passed = [...new Set([x.via, ...(x.same || []).map(y => y.via)].filter(Boolean))],
    also = others.filter(s => !passed.includes(s) && s !== x.src);
  return [x.src, passed.length && `passed on by ${passed.join(' and ')}`, also.length && `the same text in ${also.join(' and ')}`]
    .filter(Boolean)
    .join(', ');
}

/* ---- what could not be checked ---- */
const flownOld = t => (t ? `those that have flown are as of ${ago(t)}` : 'the list of those that have flown did not answer');
/**
 * One sentence per source that did not answer, is switched off or only has an old copy. why: 'off', 'err' (no answer), 'late' (only an
 * older copy), 'busy' (still being read) or 'part' (most of it is there).
 */
export function gaps(state, off, only) {
  const out = [];
  for (const [id, name] of SRC) {
    if (only && !only.includes(id)) continue;
    const s = state[id];
    if (off.has(id)) out.push({ id, why: 'off', t: `${name}: switched off by you.` });
    else if (s?.err)
      out.push({
        id,
        why: 'err',
        t: `${name}: no answer (${s.err})${s.n ? `. The ${plural(s.n, 'item')} of ${ago(s.at)} are still used` : ''}.`,
      });
    else if (s?.late) out.push({ id, why: 'late', t: `${name}: the newest copy is from ${ago(s.late)}.` });
    else if (s?.n == null) out.push({ id, why: 'busy', t: `${name}: still being read.` });
    else if (s.flown != null && s.flown !== true) out.push({ id, why: 'part', t: `${name}: ${flownOld(s.flown)}.` });
  }
  return out;
}

/** "the 80 most written about, of 365", when a source holds more than is used here. */
export const partOf = s =>
  s?.all > s?.n + (s?.old || 0) ? `the ${num(s.n + (s.old || 0))} most written about, of ${num(s.all)}` : '';
/** The same as one to four short sentences. */
export function gapText(state, off, only) {
  const l = gaps(state, off, only),
    say = (head, f, more = m => nameOf(m.id)) => {
      const k = l.filter(f);
      return k.length ? `${head}: ${k.map(more).join(', ')}.` : '';
    };
  return [
    say(
      'No answer from',
      m => m.why === 'err',
      m => `${nameOf(m.id)} (${state[m.id].err}${state[m.id].n ? `; still using what it said ${ago(state[m.id].at)}` : ''})`,
    ),
    say(
      'Only an older copy of',
      m => m.why === 'late',
      m => `${nameOf(m.id)} (${ago(state[m.id].late)})`,
    ),
    say(
      'Only part of',
      m => m.why === 'part',
      m => `${nameOf(m.id)} (${flownOld(state[m.id].flown)})`,
    ),
    say('Still being read', m => m.why === 'busy'),
    say('Switched off by you', m => m.why === 'off'),
  ].filter(Boolean);
}

/* ---- the automatic assessment: made from counts, never invented ---- */
const short = t => {
  const p = t.replace(/(, )+/g, ', ').split(', ');
  return p.length > 4 ? `${p.slice(0, 2).join(', ')} and ${p.length - 2} more` : t;
};
export { short };
const names = (l, n = 4) =>
  l
    .slice(0, n)
    .map(x => short(x.title))
    .join('; ') + (l.length > n ? `; and ${l.length - n} more` : '');
const HOUR = 36e5;
/** Since when the headlines of each outlet that is read here are complete: { outlet: date }, of the news lists that are switched on. */
export const outlets = (state, off = new Set()) =>
  Object.assign({}, ...['news', 'aid', 'cyber'].map(id => (off.has(id) ? null : state[id]?.from)));
/**
 * How far back the headlines of the news sources go. from: see outlets(). The feeds of many papers hold a few hours only, so a count
 * over three days is only true for those whose older headlines were kept. short: what to say about the others, or an empty text.
 */
export function reach(from, hours = 72, now = Date.now()) {
  const l = Object.keys(from || {}),
    whole = l.filter(k => Date.parse(from[k]) <= now - hours * HOUR + 3 * HOUR),
    less = l.length - whole.length,
    far = hours > 48 ? `${num(Math.round(hours / 24))} days` : `${num(Math.round(hours))} hours`,
    first = Math.min(...l.map(k => Date.parse(from[k])));
  return {
    whole: new Set(whole),
    all: l.length,
    // where no source goes back that far, none counts for less than the others, and it helps to know from when on they do
    short: !less
      ? ''
      : whole.length
        ? `${num(less)} of the ${num(l.length)} news sources do not reach back ${far} yet, so they count for less.`
        : `No news source reaches back ${far} yet: their headlines are complete from ${day(first)} at the earliest.`,
  };
}
/** Headlines per three hours over the last three days, only of sources that are complete for that time: [[time, number], ...]. */
export function rhythmOf(items, from, now = Date.now()) {
  const { whole, all } = reach(from, 72, now),
    step = 3 * HOUR,
    end = Math.floor(now / step) * step, // the running three hours are not over yet
    n = new Map();
  for (let t = end - 72 * HOUR + step; t < end; t += step) n.set(t, 0);
  for (const x of items) {
    const t = Math.floor(x.at / step) * step;
    if (x.kind === 'News' && whole.has(outletOf(x)) && n.has(t)) n.set(t, n.get(t) + 1);
  }
  return { points: [...n], whole: whole.size, all };
}
/** Lines [how sure, text, weight], the weightiest first. state and off say which sources these items really come from. */
export function assess(items, state, off = new Set(), told = stories(items)) {
  const now = Date.now(),
    out = [],
    // an old answer still counts, a missing one does not
    has = id => !off.has(id) && state[id]?.n != null,
    of = (id, days) => items.filter(x => x.feed === id && x.at <= now && now - x.at < days * DAY),
    { whole, all, short: less } = reach(outlets(state, off), 72, now);
  // what most separate news sources write about
  let weight = Infinity; // the biggest story stays the first of them
  told
    .filter(g => g.from.size > 1)
    .slice(0, 3)
    .forEach((g, i) => {
      const other = g.ranked.find(x => x.src !== g.lead.src),
        more = g.items.length - g.heads.length;
      out.push([
        2,
        `${i ? '' : 'Biggest story: '}“${g.lead.title}” (${g.lead.src}). ${plural(g.heads.length, 'headline')} from ${plural(g.from.size, 'news source')} ${g.heads.every(x => whole.has(outletOf(x))) ? 'in the last three days' : 'among those collected so far'}${more ? `, and ${plural(more, 'item')} from other lists` : ''}.${other ? ` Also: “${other.title}” (${other.src}).` : ''}`,
        (weight = Math.min(weight - 0.1, g.from.size + Math.min(8, g.heads.length / 2))),
      ]);
    });
  const lands = countBy(
    items.filter(x => x.kind === 'News' && x.at <= now && now - x.at < 3 * DAY).flatMap(x => x.cc),
    c => c,
  ).slice(0, 5);
  if (lands.length > 2)
    out.push([
      2,
      `Countries named most in the headlines ${all && !less ? 'of the last three days' : 'collected so far, from three days at most'}: ${lands.map(([c, n]) => `${c} (${n})`).join(', ')}.${less ? ' ' + less : ''}`,
      2.5,
    ]);
  const strong = of('quakes', 7)
      .filter(x => magOf(x) >= 6.5 || /red/i.test(x.level || ''))
      .sort((a, b) => magOf(b) - magOf(a)),
    alarm = items.filter(x => x.feed === 'gdacs' && x.at <= now && now - x.at < 7 * DAY),
    red = alarm.filter(x => /red/i.test(levelOf(x))),
    // droughts stay on the orange list for months: that is no news of this week
    orange = alarm.filter(x => /orange/i.test(levelOf(x)) && !/drought/i.test(x.kind + x.title) && now - begun(x) < 10 * DAY);
  if (strong.length)
    out.push([
      3,
      `Strong ${strong.length > 1 ? 'earthquakes' : 'earthquake'} this week: ${names(strong)}.`,
      10 + 3 * (magOf(strong[0]) - 6.5),
    ]);
  if (red.length) out.push([2, `Red disaster ${red.length > 1 ? 'alerts' : 'alert'} on the GDACS list: ${names(red)}.`, 12]);
  if (orange.length)
    out.push([2, `Orange disaster ${orange.length > 1 ? 'alerts' : 'alert'} on the GDACS list: ${names(orange)}.`, 5]);
  if (!strong.length && has('quakes')) {
    const top = of('quakes', 7).sort((a, b) => magOf(b) - magOf(a))[0];
    out.push([
      3,
      top
        ? `No earthquake of M 6.5 or more in the last week. The strongest was ${top.title}.`
        : 'USGS lists no earthquake of M 4.5 or more in the last week.',
      1,
    ]);
  }
  if (!red.length && !orange.length && has('gdacs')) out.push([2, 'GDACS lists no new red or orange disaster alert.', 1]);
  const who = of('who', 30);
  if (who.length)
    out.push([
      3,
      `WHO published ${plural(who.length, 'outbreak notice')} in the last 30 days, the newest on ${who.sort((a, b) => b.at - a.at)[0].title}.`,
      4,
    ]);
  const cut = of('ooni', 14);
  if (cut.length)
    out.push([2, `OONI published ${plural(cut.length, 'report')} on blocked sites or apps in two weeks: ${names(cut, 3)}.`, 3]);
  const down = of('outages', 3);
  if (down.length)
    out.push([
      2,
      `IODA measured ${plural(down.length, 'internet outage')} of whole countries or parts of them in three days: ${[...new Set(down.flatMap(x => x.cc))].join(', ')}.`,
      3,
    ]);
  const rw = of('ransom', 1),
    top = countBy(rw, gangOf)[0];
  if (rw.length)
    out.push([
      1,
      `Ransomware gangs claimed ${plural(rw.length, 'victim')} in 24 hours${top && top[1] > 1 ? `, ${top[1]} of them by ${top[0]}` : ''}. These are the gangs’ own claims.`,
      2,
    ]);
  return out.sort((a, b) => b[2] - a[2]);
}
export const gangOf = x => x.title.split(' named by ')[1];

/* ---- the material for Claude ---- */
/** One item as a line of text. Its columns: time, source, how sure, new, title, text, countries. */
export const lineOf = (x, isNew = () => false) =>
  [
    new Date(x.at).toISOString().slice(0, 16) + 'Z',
    saidBy(x),
    SURE[x.c][0],
    isNew(x) ? 'NEW' : '-',
    x.title,
    x.feed === 'quakes' ? '' : (x.text || x.sub || '').slice(0, 220),
    x.cc.join(', '),
  ]
    .map(s => s.replace(/[\s|]+/g, ' ').trim())
    .join(' | ');
const LIMIT = 300000; // characters, a little under what js/core/claude.js sends at most
/**
 * All items as text, one per line, plus what is missing. When it is too much, the oldest headlines and press matches go first and
 * the text says how many. Gives { text, used, all }.
 */
export function digest(items, state, off, isNew, { head, limit = LIMIT } = {}) {
  const rows = items.map(x => [x, lineOf(x, isNew)]),
    bulky = new Set(['gdelt', 'ransom', 'news', 'cyber', 'aid']);
  let size = rows.reduce((s, r) => s + r[1].length + 1, 0);
  const out = new Set(rows);
  for (const r of rows.filter(r => bulky.has(r[0].feed)).sort((a, b) => a[0].at - b[0].at)) {
    if (size <= limit) break;
    size -= r[1].length + 1;
    out.delete(r);
  }
  const gone = rows.length - out.size,
    missing = gaps(state, off);
  return {
    used: out.size,
    all: rows.length,
    text: [
      'State of the sources:',
      ...SRC.map(([id, n, who]) => {
        const bad = missing.find(m => m.id === id);
        return `- ${bad ? bad.t : `${n} (${who}): answered, ${plural(state[id].n, 'item')}${partOf(state[id]) && `, ${partOf(state[id])}`}.${state[id].quiet ? ` It has published nothing since ${new Date(state[id].quiet).toISOString().slice(0, 10)}.` : ''}`}`;
      }),
      head,
      gone && `The oldest ${num(gone)} headlines were left out because there were too many.`,
      'NEW marks items that arrived since the last visit.',
      '',
      ...SRC.flatMap(([id, n]) => {
        const l = [...out].filter(r => r[0].feed === id);
        return l.length ? [`## ${n}`, 'time | source | how sure | new | title | text | countries', ...l.map(r => r[1]), ''] : [];
      }),
    ]
      .filter(x => x !== 0 && x != null)
      .join('\n'),
  };
}
