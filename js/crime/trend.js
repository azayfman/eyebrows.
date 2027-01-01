// What the reports on screen look like as a whole: how many there were on each day and at each hour, whether that is more than before, and
// all of them as a table to keep.
import { csv, download, h, num, plural, set } from '../core/dom.js';
import { GROUPS } from './groups.js';
import { ask, clocked, filtered, newestOf, now, ofKind, reachOf, shown } from './search.js';
import { there, write } from './time.js';

const DAY = 864e5,
  /* A date as a number of days, and back. */
  number = date => Date.parse(date) / DAY,
  date = n => new Date(n * DAY).toISOString().slice(0, 10),
  /* "Mon 21 December" */
  said = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' }),
  brief = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** The days chosen, in words: "Mon 21 December", or "15 Dec to 21 Dec". */
export const daysSaid = key => {
  const [a, b] = key.split('/');
  return b ? `${brief(a)} to ${brief(b)}` : said(a);
};
export const hourSaid = hour => `${hour}:00 to ${String((+hour + 1) % 24).padStart(2, '0')}:00`;

/**
 * Bars side by side, each a button. l: [{ key, name, n }]. on: the key that is chosen. marks: [[place from 0 to 1, text]] under them.
 * With the keyboard they are one stop, and the arrows go from one to the next.
 */
function bars(label, l, on, pick, marks) {
  const most = Math.max(1, ...l.map(x => x.n)),
    words = x => `${x.name}: ${plural(x.n, 'report')}`,
    note = h('span', { class: 'fine' }),
    say = x =>
      set(note, x ? words(x) : on ? words(l.find(x => x.key === on) || { name: 'Nothing', n: 0 }) : `up to ${num(most)}`),
    first = Math.max(
      0,
      l.findIndex(x => x.key === on),
    ),
    el = h(
      'div',
      {
        class: 'crimebars' + (on ? ' some' : ''),
        role: 'group',
        'aria-label': label,
        onpointerleave: () => say(),
        onkeydown: e => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key],
            at = [...el.children].indexOf(e.target),
            next = el.children[at + step];
          if (!step || !next) return;
          e.preventDefault();
          next.focus();
        },
      },
      l.map((x, i) =>
        h(
          'button',
          {
            type: 'button',
            tabindex: i === first ? 0 : -1,
            'data-k': x.key,
            'aria-pressed': x.key === on,
            'aria-label': words(x),
            onclick: () => pick(x.key === on ? '' : x.key),
            onpointerenter: () => say(x),
            onfocus: () => say(x),
          },
          h('i', { style: { height: `${x.n ? Math.max(3, (x.n / most) * 100) : 0}%` } }),
        ),
      ),
    );
  say();
  return h(
    'figure',
    { class: 'crimechart' },
    h('figcaption', h('b', label), note),
    el,
    h(
      'div',
      { class: 'marks', 'aria-hidden': 'true' },
      marks.map(([at, t]) => h('span', { style: { left: `${at * 100}%` } }, t)),
    ),
  );
}
/**
 * The pictures of the days and of the hours. Each leaves its own choice out, so that the chosen bar stands among the others.
 * pick(what, key): what is 'day' or 'hour'.
 */
export function pictures(pick) {
  const dated = shown('crime', 'day').filter(r => r.only !== 'month'),
    timed = shown('crime', 'hour').filter(r => r.only !== 'month'),
    days = dated.map(r => number(clocked(r).day)),
    hours = Array(24).fill(0);
  if (!days.length) return null;
  const last = Math.max(
      now.parts.some(p => p.moved) ? 0 : number(there(Date.now(), dated[0].s.tz).slice(0, 10)),
      ...minmax(days),
    ),
    first = Math.min(...minmax(days)),
    // a bar for every day, or for every seven days where there would be too many to press
    wide = last - first > 45 ? 7 : 1,
    n = Math.ceil((last - first + 1) / wide),
    all = Array.from({ length: n }, (_, i) => {
      const to = last - (n - 1 - i) * wide;
      return { key: wide > 1 ? `${date(to - wide + 1)}/${date(to)}` : date(to), n: 0 };
    });
  for (const d of days) all[n - 1 - Math.floor((last - d) / wide)].n++;
  for (const x of all) x.name = daysSaid(x.key);
  let without = 0;
  for (const r of timed) r.only ? without++ : hours[+clocked(r).hour]++;
  const label = i => brief(all[i].key.split('/')[0]),
    mid = (n - 1) >> 1;
  return h(
    'div',
    { class: 'crimecharts' },
    n > 1 &&
      bars(wide > 1 ? 'Reports per week' : 'Reports per day', all, now.day, k => pick('day', k), [
        [0, label(0)],
        ...(n > 6 ? [[(mid + 0.5) / n, label(mid)]] : []),
        [1, wide > 1 ? brief(date(last)) : label(n - 1)],
      ]),
    timed.length > without &&
      bars(
        'By hour of the day',
        hours.map((n, i) => {
          const key = String(i).padStart(2, '0');
          return { key, n, name: hourSaid(key) };
        }),
        now.hour,
        k => pick('hour', k),
        [0, 6, 12, 18, 24].map(x => [x / 24, `${x}`]),
      ),
    h(
      'p',
      { class: 'fine' },
      'Press a bar to see only its reports. The newest days fill up later, because reports come in with some delay.',
      without > 0 &&
        ` ${num(without)} ${without === 1 ? 'report has' : 'reports have'} no time of day and ${without === 1 ? 'is' : 'are'} missing in the picture of the hours.`,
    ),
  );
}
/* Smallest and largest of a long list; spreading thousands of them into Math.max() is too much for some browsers. */
const minmax = l => l.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity]);

/* ---- more or less than before ---- */
const LITTLE = 20; // from fewer reports than this nobody should work out a percentage
/*
 * Whether a list goes back to a time. Most publishers do not say how far theirs goes, but when it is silent for ten times as long as it
 * usually is between two reports, and only then begins, it did not go back that far.
 */
function reaches(rows, from, to) {
  const silent = rows.reduce((t, r) => Math.min(t, r.when), to) - from;
  return silent <= 2 * DAY + (10 * (to - from - silent)) / rows.length;
}
/**
 * Counts the same number of days before the time on screen. Each publisher is late by some days, so its time ends with its newest report.
 * Gives { days, here, before, left }, where left names those that could not be compared.
 */
export async function compare(signal) {
  const start = Date.now() - now.days * DAY,
    parts = now.parts.filter(p => p.s.kind === 'crime'),
    able = p => p.at && !p.err && !p.busy && !p.cut && !p.partly && !p.moved && p.rows.length && p.s.coarse !== 'month',
    far = p => !(p.s.holds < 2 * now.days),
    count = l => filtered(ofKind(l), 'day').length,
    ready = parts.filter(p => able(p) && far(p)),
    done = await Promise.allSettled(
      ready.map(async p => {
        const span = newestOf(p) - start,
          from = start - span,
          got = await ask(p.s, signal, now.days + span / DAY + 1, { at: now.at, km: reachOf(p.s) }),
          before = got.rows.filter(r => r.when >= from && r.when < start),
          // a busy place with nothing at all before has a list that does not go back that far either
          whole = before.length ? reaches(before, from, start) : p.rows.length <= 10;
        if (got.cut || got.partly || got.begins > from || !whole) throw new Error('not complete');
        return { days: span / DAY, here: count(p.rows), before: count(before) };
      }),
    );
  signal?.throwIfAborted();
  const ok = done.filter(d => d.status === 'fulfilled').map(d => d.value),
    sum = k => ok.reduce((n, x) => n + x[k], 0);
  return {
    days: Math.round(Math.max(0, ...ok.map(x => x.days))),
    here: sum('here'),
    before: sum('before'),
    left: parts
      .filter(p => p.rows.length && !(ready.includes(p) && done[ready.indexOf(p)].status === 'fulfilled'))
      .map(p => p.s.name),
  };
}
/** That in a sentence. */
export function compared({ days, here, before, left }) {
  const names =
    left.length > 0 && ` Not compared: ${left.join(', ')}, because that list does not go back far enough or is not complete.`;
  if (!days) return ['There is nothing that could be compared.', names];
  const more = Math.round((here / before - 1) * 100);
  return [
    h('b', num(here)),
    ` in the ${plural(days, 'day')} up to the newest report, `,
    h('b', num(before)),
    ` in the ${plural(days, 'day')} before. `,
    Math.min(here, before) >= LITTLE &&
      (more ? `That is ${Math.abs(more)}% ${more > 0 ? 'more' : 'fewer'}. ` : 'That is about the same. '),
    names,
  ];
}

/* ---- a table to keep ---- */
/** Everything on screen as a file for a table program. */
export function saveTable() {
  const name = Object.fromEntries(GROUPS.map(g => [g[0], g[1]])),
    rows = [...shown('crime'), ...shown('live')].map(r => [
      r.only === 'month' ? there(r.when, r.s.tz).slice(0, 7) : clocked(r).day,
      r.only ? '' : write(r.when, 'clock', r.s.tz),
      r.s.tz,
      r.s.kind === 'live' ? 'Emergency call' : r.s.calls ? 'Call to the police' : 'Reported crime',
      name[r.group],
      r.what,
      r.also?.join('; '),
      r.detail,
      r.where,
      r.lat.toFixed(5),
      r.lon.toFixed(5),
      r.k.toFixed(2),
      r.state,
      r.s.name,
      r.s.page,
      r.s.terms[0],
    ]),
    head =
      'Date,Time,Clock,What it is,Kind,Title,Other offences,Details,Where,Latitude,Longitude,Distance in km,Outcome,Published by,Data set,Terms';
  download(
    `reports ${now.at.name} ${there(Date.now(), 'UTC').slice(0, 10)}.csv`.replace(/[\\/:*?"<>|,]+/g, '').replace(/\s+/g, '-'),
    csv([head.split(','), ...rows]),
    'text/csv',
  );
  return rows.length;
}
