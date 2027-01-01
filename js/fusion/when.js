import { day } from '../core/dom.js';
// The time a question asks about: "in March 2027", "on 28 December", "this year", "last week". Works on plain text.

const DAY = 864e5,
  HOUR = 36e5;
export const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const WEEK = 'sunday monday tuesday wednesday thursday friday saturday'.split(' '),
  NUMBERS = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
const M =
    '(?<!\\blong )(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)',
  D = '(0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?',
  Y = '((?:19|20)\\d\\d)',
  N = `(\\d{1,3}|${NUMBERS.join('|')}|a|an|few|a few|couple|a couple of|couple of)`,
  UNIT = '(hour|day|week|month|year)s?';
const month = s => MONTHS.findIndex(m => m.startsWith(s.slice(0, 3))),
  number = s => +s || NUMBERS.indexOf(s) + 1 || (/few/.test(s) ? 3 : /couple/.test(s) ? 2 : 1),
  SIZE = { hour: 1 / 24, day: 1, week: 7, month: 30, year: 365 };
/** Midnight of a day. Months and days may run over, as Date has it. */
const at = (y, m, d = 1) => +new Date(y, m, d);
const both = p => ({ back: p, ahead: p });

/* Each rule: a pattern, and what it means: { back, ahead } as [from, to, how to say it]. */
const RULES = [
  [
    `\\b${Y}-(\\d\\d)-(\\d\\d)\\b`,
    m => {
      const d = at(+m[1], m[2] - 1, +m[3]);
      return both([d, plus(d, 1), `on ${day(d)}`]);
    },
  ],
  // 10 to 20 January
  [
    `\\b${D} ?(?:-|to|until|till|and) ?${D} (?:of )?${M}\\b(?:,? ${Y}\\b)?`,
    (m, now) =>
      dated(m[4], now, y => {
        const a = at(y, month(m[3]), +m[1]),
          b = at(y, month(m[3]), +m[2]);
        return [a, plus(b, 1), `from ${day(a)} to ${day(b)}`];
      }),
  ],
  [`\\b${D} (?:of )?${M}\\b(?:,? ${Y}\\b)?`, (m, now) => oneDay(m[1], m[2], m[3], now)],
  [`\\b${M} (?:the )?${D}(?!\\d)\\b(?:,? ${Y}\\b)?`, (m, now) => oneDay(m[2], m[1], m[3], now)],
  [`\\b${M},? ${Y}\\b`, (m, now) => oneMonth(m[1], m[2], now)],
  [
    `\\b(?:in|of|during|for|by|since|until|till|before|after|early|late|mid|last|next|this)[ -]${M}\\b`,
    (m, now) => oneMonth(m[1], 0, now),
  ],
  // a month on its own, written out. "May" and "a march" are other words
  [
    `(?<!\\b(?:long|protest|a|the|to) )\\b(${MONTHS.filter(m => m !== 'may').join('|')})\\b(?<!\\bmarch(?= (?:on|for|against|to|through)\\b))`,
    (m, now) => oneMonth(m[1], 0, now),
  ],
  [
    '(?<!\\bthe )\\b(this|last|next) (year|month)\\b',
    (m, now) => {
      const d = new Date(now),
        n = { last: -1, this: 0, next: 1 }[m[1]],
        y = d.getFullYear();
      return both(m[2] === 'year' ? yearOf(y + n) : monthOf(y, d.getMonth() + n));
    },
  ],
  // a year, but not a number of something
  [
    `(?<!\\b(?:over|than|about|nearly|least|almost|around|some|to) )(?<![$€£])\\b${Y}\\b(?! (?:people|dead|deaths|troops|soldiers|homes|houses|miles|km|dollars|euros|migrants|refugees|flights|jobs|years)\\b)`,
    m => ({ ...both(yearOf(+m[1])), year: true }),
  ],
  [`\\b${N} ${UNIT} ago\\b`, (m, now) => ago(number(m[1]), m[2], now)],
  ['\\bday before yesterday\\b', (m, now) => dayFrom(now, -2, 'the day before yesterday')],
  ['\\bday after tomorrow\\b', (m, now) => dayFrom(now, 2, 'the day after tomorrow')],
  [
    '\\blast night\\b',
    (m, now) => {
      const d = new Date(now).setHours(0, 0, 0, 0);
      return both([d - 6 * HOUR, Math.min(now, d + 9 * HOUR), 'last night']);
    },
  ],
  ['\\byesterday\\b', (m, now) => dayFrom(now, -1, 'yesterday')],
  ['\\btomorrow\\b', (m, now) => dayFrom(now, 1, 'tomorrow')],
  [
    `\\b(?:(last|past|previous)|(next|coming|following)) ${N} ${UNIT}\\b`,
    (m, now) => span(number(m[3]) * SIZE[m[4]], now, m[1] ? 'back' : 'ahead', amount(number(m[3]), m[4])),
  ],
  [
    `\\b(?:in|within)(?: the)?(?: space of)? ${N} ${UNIT}\\b`,
    (m, now) => span(number(m[1]) * SIZE[m[2]], now, '', amount(number(m[1]), m[2])),
  ],
  ['\\b24 hours\\b|\\btoday\\b|\\btonight\\b|\\bthis (?:morning|afternoon|evening)\\b', (m, now) => span(1, now, '', '24 hours')],
  [
    '\\b(?:(last|past|previous)|next|this|on the|the|at the)? ?week ?ends?\\b',
    (m, now) => {
      const d = new Date(now),
        sat = plus(d.setHours(0, 0, 0, 0), -((new Date(now).getDay() + 1) % 7)), // the Saturday that was last, or today
        on = now < plus(sat, 2), // it is the weekend
        of = s => [s, plus(s, 2), `on the weekend, ${day(s)} to ${day(plus(s, 1))}`];
      if (m[1]) return both(of(on ? plus(sat, -7) : sat));
      return { back: of(sat), ahead: of(on ? sat : plus(sat, 7)) };
    },
  ],
  [
    '\\bnext week\\b',
    (m, now) => {
      const d = new Date(now),
        mon = plus(d.setHours(0, 0, 0, 0), 7 - ((new Date(now).getDay() + 6) % 7));
      return both([mon, plus(mon, 7), `next week, ${day(mon)} to ${day(plus(mon, 6))}`]);
    },
  ],
  ['\\b(?:(last|past|previous) )?(?:week|7 days)\\b', (m, now) => span(7, now, m[1] && 'back', '7 days')],
  [
    '\\b(?:last|past|previous) (month|year)\\b',
    (m, now) => span(SIZE[m[1]], now, 'back', m[1] === 'year' ? '12 months' : '30 days'),
  ],
  ['\\b(?:next|coming) (month|year)\\b', (m, now) => span(SIZE[m[1]], now, 'ahead', m[1] === 'year' ? '12 months' : '30 days')],
  [
    `\\b(last |next |past |this |on )?(${WEEK.join('|')})s?\\b`,
    (m, now) => {
      const d = new Date(now).setHours(0, 0, 0, 0),
        n = (WEEK.indexOf(m[2]) - new Date(now).getDay() + 7) % 7, // 0: today
        of = k => [plus(d, k), plus(d, k + 1), `on ${m[2][0].toUpperCase() + m[2].slice(1)}, ${day(plus(d, k))}`];
      if (/last|past/.test(m[1])) return both(of(n - 7));
      if (/next/.test(m[1])) return both(of(n || 7));
      return { back: of(n && n - 7), ahead: of(n) };
    },
  ],
].map(([re, f]) => [new RegExp(re), f]);
/** So many days later, also over the change to summer time. */
function plus(t, n) {
  const d = new Date(t);
  return +new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
const amount = (n, unit) => `${n === 1 ? '' : n + ' '}${unit}${n === 1 ? '' : 's'}`;
function span(days, now, way, text) {
  const back = [now - days * DAY, now, `in the last ${text}`],
    ahead = [now, now + days * DAY, `in the next ${text}`];
  return way ? both(way === 'back' ? back : ahead) : { back, ahead };
}
function dayFrom(now, n, text) {
  const d = plus(now, n);
  return both([d, plus(d, 1), text]);
}
function ago(n, unit, now) {
  if (unit === 'day') return dayFrom(now, -n, n === 1 ? 'yesterday' : `${n} days ago, on ${day(plus(now, -n))}`);
  // "two weeks ago" is a guess, so half a week more and less
  const t = now - n * SIZE[unit] * DAY,
    half = (SIZE[unit] * DAY) / 2,
    p = [t - half, Math.min(now, t + half)];
  return both([
    ...p,
    unit === 'hour'
      ? `about ${amount(n, unit).replace(/^(?=\D)/, 'one ')} ago`
      : `about ${amount(n, unit).replace(/^(?=\D)/, 'one ')} ago, ${day(p[0])} to ${day(p[1])}`,
  ]);
}
/** Something that comes every year: the last time, or the one going on, and the next. f(year) gives the time in that year. */
function dated(y, now, f) {
  if (+y) return both(f(+y));
  const n = new Date(now).getFullYear();
  return {
    back: [n, n - 1].map(f).find(p => p[0] <= now),
    ahead: [n, n + 1].map(f).find(p => p[1] > now),
  };
}
const oneDay = (d, m, y, now) =>
    +d <= new Date(2024, month(m) + 1, 0).getDate() && // no 30 February
    dated(y, now, y => {
      const t = at(y, month(m), +d);
      return [t, plus(t, 1), `on ${day(t)}`];
    }),
  monthOf = (y, m) => {
    const d = new Date(y, m, 1);
    return [+d, at(y, m + 1), `in ${MONTHS[d.getMonth()][0].toUpperCase() + MONTHS[d.getMonth()].slice(1)} ${d.getFullYear()}`];
  },
  oneMonth = (m, y, now) => dated(y, now, y => monthOf(y, month(m))),
  yearOf = y => [at(y, 0), at(y + 1, 0), `in ${y}`];

/**
 * The time in a question in small letters: { back, ahead, words, year }, or null. back is the time meant when the question is about the
 * past, ahead when it is about what comes: { from, to, text }. They only differ where the question leaves it open ("in March",
 * "this week"). words: the words it was written with. year: it is only a year, which can as well be a name ("the 2026 World Cup").
 */
export function timeIn(s, now = Date.now()) {
  for (const [re, f] of RULES) {
    const m = re.exec(s);
    if (!m) continue;
    const t = f(m, now);
    if (!t) continue;
    // since December, after the 5th, until March: from there on or up to there
    const edge =
        /\b(since|after|until|till|before|by)(?: the| last| this| next)? ?$/.exec(s.slice(0, m.index))?.[1] ||
        /^(since|after|until|till|before|by)\b/.exec(m[0])?.[1],
      turn = ([from, to, text], way) => {
        const name = text.replace(/^(?:in|on) /, '');
        if (!edge) return { from, to, text };
        if (edge === 'since') return { from, to: now, text: `since ${day(from)}` };
        if (edge === 'after') return { from: to, to: way === 'back' && to < now ? now : Infinity, text: `after ${name}` };
        const end = edge === 'before' ? from : to;
        return { from: end > now ? now : 0, to: end, text: `${edge === 'till' ? 'until' : edge} ${name}` };
      };
    return {
      back: turn(t.back, 'back'),
      ahead: edge === 'since' ? turn(t.back, 'back') : turn(t.ahead, 'ahead'),
      year: !!t.year,
      words: new Set(m[0].split(/[^\p{L}\p{N}]+/u).concat(edge || [])),
    };
  }
  return null;
}
