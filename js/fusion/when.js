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
  UNIT = '(hour|day|week|month|year)s?',
  SEASONS = ['spring', 'summer', 'autumn', 'winter'],
  PART =
    '(early|mid|late|beginning|start|middle|end|first half|second half|(?:first|second|third|fourth|last|1st|2nd|3rd|4th) quarter)';
const month = s => MONTHS.findIndex(m => m.startsWith(s.slice(0, 3))),
  number = s => +s || NUMBERS.indexOf(s) + 1 || (/few/.test(s) ? 3 : /couple/.test(s) ? 2 : 1),
  SIZE = { hour: 1 / 24, day: 1, week: 7, month: 30, year: 365 };
/** Midnight of a day. Months and days may run over, as Date has it. */
const at = (y, m, d = 1) => +new Date(y, m, d);
const both = p => ({ back: p, ahead: p });

/** A part of a month or a year, with its days: "late January" is from the 21st on, "the second half of 2027" from July on. */
function partOf([from, to, text], part) {
  const a = new Date(from),
    year = to - from > 40 * DAY,
    [k, n] =
      { early: [0, 3], mid: [1, 3], middle: [1, 3], late: [2, 3], 'first half': [0, 2], 'second half': [1, 2] }[part] ||
      (/quarter/.test(part)
        ? [[/^(first|1)/, /^(second|2)/, /^(third|3)/, /./].findIndex(r => r.test(part)), 4]
        : /end/.test(part)
          ? [year ? 5 : 2, year ? 6 : 3] // the end of a year is its last two months
          : [0, year ? 6 : 3]),
    cut = i =>
      i === n
        ? to
        : year
          ? +new Date(a.getFullYear(), (12 / n) * i)
          : +new Date(a.getFullYear(), a.getMonth(), 1 + Math.round(30 / n) * i);
  const how = /^(early|mid|late)$/.test(part) ? `in ${part}` : `${/half|quarter|middle/.test(part) ? 'in' : 'at'} the ${part} of`;
  return [cut(k), cut(k + 1), `${how} ${text.replace(/^in /, '')} ${spanned(cut(k), cut(k + 1))}`];
}
const spanned = (a, b) => `(${day(a)} to ${day(b - HOUR)})`,
  /** The season of a year. Winter is that which ends in it. */
  season = (name, now) => y => {
    const k = SEASONS.indexOf(name === 'fall' ? 'autumn' : name),
      a = at(k === 3 ? y - 1 : y, 2 + 3 * k),
      b = at(k === 3 ? y - 1 : y, 5 + 3 * k);
    return [a, b, `in ${name === 'fall' ? 'fall' : SEASONS[k]} ${y} ${spanned(a, b)}`, now];
  };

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
    `\\b${D} ?(?:-|to|until|till|and) ?(?:the )?${D} (?:of )?${M}\\b(?:,? ${Y}\\b)?`,
    (m, now) =>
      dated(m[4], now, y => {
        const a = at(y, month(m[3]), +m[1]),
          b = at(y, month(m[3]), +m[2]);
        return [a, plus(b, 1), `from ${day(a)} to ${day(b)}`];
      }),
  ],
  // 30 December to 5 January, January 7 to January 12, January 7 to 12
  ...[
    [`\\b${D} (?:of )?${M},? ?(?:-|to|until|till|and) ?${D} (?:of )?${M}\\b(?:,? ${Y}\\b)?`, 1, 2, 3, 4],
    [`\\b${M} ${D},? ?(?:-|to|until|till|through|and) ?${M} ${D}(?!\\d)(?:,? ${Y}\\b)?`, 2, 1, 4, 3],
    [`\\b${M} ${D} ?(?:-|to|until|till|through|and) ?(?:the )?${D}(?!\\d)(?:,? ${Y}\\b)?`, 2, 1, 3, 1, 4],
  ].map(([re, d1, m1, d2, m2, yy = 5]) => [
    re,
    (m, now) =>
      dated(m[yy], now, y => {
        const a = month(m[m1]),
          b = month(m[m2]),
          from = at(b < a ? y - 1 : y, a, +m[d1]),
          to = at(y, b, +m[d2]);
        return [from, plus(to, 1), `from ${day(from)} to ${day(to)}`];
      }),
  ]),
  [`\\b${D} (?:of )?${M}\\b(?:,? ${Y}\\b)?`, (m, now) => oneDay(m[1], m[2], m[3], now)],
  // January and February 2027, from January to March
  [
    `\\b${M}(?:,? ${Y})? ?(?:-|to|until|till|through|and|or|&) ?${M}\\b(?:,? ${Y}\\b)?(?! \\d)`,
    (m, now) =>
      dated(m[4] || m[2], now, y => {
        const [a, b] = [month(m[1]), month(m[3])],
          from = at(b < a && !m[2] ? y - 1 : +m[2] || y, a),
          to = at(y, b + 1);
        const [one, two] = [from, at(y, b)].map(t => monthOf(new Date(t).getFullYear(), new Date(t).getMonth())[2].slice(3)),
          same = one.slice(-4) === two.slice(-4);
        return [from, to, `in ${same ? one.slice(0, -5) : one} ${(b - a + 12) % 12 === 1 ? 'and' : 'to'} ${two}`];
      }),
  ],
  // early February, the end of this month, the first quarter of 2027
  [
    `\\b(?:the )?${PART}(?: of)?[ -](?:the )?(?:${M}(?:,? ${Y}\\b)?\\b|${Y}\\b|(this |last |next )?(month|year)\\b)`,
    (m, now) => {
      const d = new Date(now),
        n = { last: -1, next: 1 }[m[5]?.trim()] || 0,
        part = m[1],
        cut = t => ({ back: partOf(t.back, part), ahead: partOf(t.ahead, part) });
      if (m[2]) {
        const f = y => partOf(monthOf(y, month(m[2])), part);
        return /quarter/.test(part) ? null : dated(m[3], now, f);
      }
      if (m[4]) return cut(both(yearOf(+m[4])));
      if (m[6] === 'month') return /quarter/.test(part) ? null : cut(both(monthOf(d.getFullYear(), d.getMonth() + n)));
      return cut(both(yearOf(d.getFullYear() + n)));
    },
  ],
  [
    `\\bq([1-4])(?:[ /-]?(?:of )?${Y})?\\b`,
    (m, now) => dated(m[2], now, y => [at(y, 3 * m[1] - 3), at(y, 3 * m[1]), `in the quarter ${spanned(at(y, 3 * m[1] - 3), at(y, 3 * m[1]))}`]), // prettier-ignore
  ],
  [
    '\\b(this|next|last|the current) quarter\\b(?! of)',
    (m, now) => {
      const d = new Date(now),
        k = Math.floor(d.getMonth() / 3) + ({ next: 1, last: -1 }[m[1]] || 0),
        [a, b] = [at(d.getFullYear(), 3 * k), at(d.getFullYear(), 3 * k + 3)];
      return both([a, b, `in the quarter ${spanned(a, b)}`]);
    },
  ],
  // seasons need a year or a small word, as "the Arab Spring" and "the fall of a city" are no times
  [
    `\\b(?:(this|next|last) |(?:early|late|in|during|for|by|until|till|since|before|after) (?:the )?)?(spring|summer|autumn|fall|winter)(?:(?: of)?,? ${Y})?\\b(?! (?:of|offensives?|breaks?|waters?|festivals?|olympics?|games|storms?|uprising|schools?|camps?|sales?|in|from|apart|under)\\b)`,
    (m, now) => {
      if (!/ /.test(m[0])) return null;
      const t = dated(m[3], now, season(m[2], now));
      if (m[1] === 'last' && t.back[1] > now) return both(season(m[2])(new Date(t.back[1]).getFullYear() - 1));
      return m[1] === 'next' ? both(t.ahead[0] > now ? t.ahead : season(m[2])(new Date(t.ahead[1]).getFullYear() + 1)) : t;
    },
  ],
  [
    '\\b(?:the )?(?:rest|remainder) of (?:the |this )?(week|month|year)\\b|\\blater (?:this|in the) (week|month|year)\\b',
    (m, now) => {
      const d = new Date(now),
        unit = m[1] || m[2],
        to = { week: plus(d.setHours(0, 0, 0, 0), 7 - ((d.getDay() + 6) % 7)), month: at(d.getFullYear(), d.getMonth() + 1), year: at(d.getFullYear() + 1, 0) }[unit]; // prettier-ignore
      return both([now, to, `in the rest of this ${unit}, until ${day(to - HOUR)}`]);
    },
  ],
  [
    '\\b(?:(?:on|since|after|before|by|until|till|(around|over)|at) (?:the )?)?(christmas(?: eve| day)?|boxing day|new years? (?:eve|day)|(?<=\\b(?:since|after|before|by|until|till) (?:the )?)new year)\\b',
    (m, now) => {
      if (m[0] === 'christmas') return null; // the Christmas market
      const [mon, d] = /^c/.test(m[2])
        ? [11, /eve/.test(m[2]) ? 24 : 25]
        : m[2] === 'boxing day'
          ? [11, 26]
          : /eve/.test(m[2])
            ? [11, 31]
            : [0, 1];
      return dated(0, now, y => {
        const t = at(y, mon, d);
        return m[1] ? [plus(t, -3), plus(t, 4), `around ${day(t)}`] : [t, plus(t, 1), `on ${day(t)}`];
      });
    },
  ],
  [
    '\\b(?:in|of|this|during) (?:the )?new year\\b',
    (m, now) => {
      const d = new Date(now);
      return both(yearOf(d.getFullYear() + (d.getMonth() > 5 ? 1 : 0)));
    },
  ],
  // between the 10th and the 20th
  [
    `\\b(?:between|from) the ${D} (?:and|to|until|till) (?:the )?${D}\\b(?! (?:of|\\p{L}+))`,
    (m, now) => {
      const d = new Date(now),
        l = [-1, 0, 1].map(k => {
          const a = at(d.getFullYear(), d.getMonth() + k, +m[1]),
            b = at(d.getFullYear(), d.getMonth() + k + (+m[2] < +m[1] ? 1 : 0), +m[2]);
          return [a, plus(b, 1), `from ${day(a)} to ${day(b)}`];
        });
      return { back: l.filter(p => p[0] <= now).at(-1), ahead: l.find(p => p[1] > now) };
    },
  ],
  // the 7th, without a month: the last one that was, or the next
  [
    `\\b(?:on|by|until|till|before|after|since|from|asfrom) the (0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)\\b(?! (?:of|(?!(?:and|but|or|on|onwards?|are|is|were|was|will|has|have|do|does|did|from|by|with|in|at|for|to|until|there|then|please|what|which|how|any|launch\\w*|rockets?)\\b)\\p{L}+))`,
    (m, now) => {
      const d = new Date(now),
        days = [-2, -1, 0, 1, 2]
          .map(k => at(d.getFullYear(), d.getMonth() + k, +m[1]))
          .filter(t => new Date(t).getDate() === +m[1])
          .map(t => [t, plus(t, 1), `on ${day(t)}`]);
      return { back: days.filter(p => p[0] <= now).at(-1), ahead: days.find(p => p[1] > now) };
    },
  ],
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
  // "launches jan": in short only at the end, as Jan is a name
  ['\\b(jan|feb|apr|aug|sept?|oct|nov|dec)\\b(?= launches\\b|\\W*$)', (m, now) => oneMonth(m[1], 0, now)],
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
  // the coming weeks, in recent days
  [
    '\\b(last|past|recent|previous|next|coming|following|upcoming) (day|week|month)s\\b',
    (m, now) => {
      const [n, text] = { day: [7, '7 days'], week: [30, '30 days'], month: [90, '3 months'] }[m[2]];
      return span(n, now, /last|past|recent|prev/.test(m[1]) ? 'back' : 'ahead', text);
    },
  ],
  [`\\b${N} ${UNIT} from now\\b`, (m, now) => span(number(m[1]) * SIZE[m[2]], now, 'ahead', amount(number(m[1]), m[2]))],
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
].map(([re, f]) => [new RegExp(re, 'u'), f]);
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

/* Where a time begins and where it ends, when a question says so: after the 5th, until March. */
const BEGINS = /^(since|after|asfrom)$/,
  /* Other ways to say the same. Each needs a time behind it, as in "up to 15 January": people can be "up to 200", too. */
  OTHERWISE = [
    ['(?:no|not) later than|not after|(?<!\\ball )through|up (?:un)?till?', 'until'],
    ['up to(?: and including)?', 'until'],
    ['(?:no|not) earlier than|not before|as from', 'asfrom'],
    // "launches starting on the 10th", but not "talks starting on the 10th"
    ['(?<=\\b(?:launch\\w*|flights|missions|headlines|news|items|everything) )(?:starting|beginning)(?: from)?', 'asfrom'],
    ['earlier than|prior to', 'before'],
    ['later than', 'after'],
    ['(?<!\\b(?:this|the|last|half) )past', 'after'],
  ].map(([re, edge]) => [
    new RegExp(
      `\\b(?:${re}) (?=(?:(?:on )?(?:the )?(?:\\d{1,2}(?:st|nd|rd|th)|\\d{1,2} (?:of )?${M}|${M}(?! \\p{L}+ed\\b)|christmas|new year)|${
        /up to|past/.test(re) ? '' : `${Y}|(?:next )?(?:${WEEK.join('|')})|next (?:week|month|year)|`
      }today|tomorrow)\\b)(?:on )?`,
      'gu',
    ),
    edge + ' ',
  ]),
  ONWARDS = /^,? (onwards?|forward|(and|or) (later|after|beyond|onwards?))\b/;
/* "after the 20th" and "before Friday", and the month or the week that stands elsewhere in the question */
const FRONT = '\\b(on|by|until|till|before|after|since|from|asfrom|between|to|and) ',
  NTH = new RegExp(
    `${FRONT}(?:the )?(\\d{1,2})(?:st|nd|rd|th)\\b(?! (?:of )?${M}\\b)(?! (?!(?:and|but|or|on|onwards?|are|is|to|until|till|before|after|this|next|last|in|of|during|from|with|there|by|for)\\b)\\p{L})`,
    'gu',
  ),
  DAYNAME = new RegExp(`${FRONT}(${WEEK.join('|')})s?\\b`, 'gu'),
  IN_MONTH = new RegExp(
    `,? ?\\b(?:(?:in |of |during )?(this|next|last) month|(?:in|during) (?:the month of )?${M}(?:,? ${Y})?)\\b(?! \\d)`,
    'u',
  ),
  IN_WEEK = /,? ?\b(?:in |of |during )?(this|next|last) week\b/;
/**
 * "in February before the 10th", "next week after Tuesday", "on the 15th of next month": the day belongs to that month or week, and not
 * to the one that is nearest. Returns the question with whole dates, or null when it is not of this kind.
 */
function inThat(s, now) {
  const d = new Date(now),
    step = { last: -1, this: 0, next: 1 };
  for (const [whole, part] of [
    [IN_MONTH, NTH],
    [IN_WEEK, DAYNAME],
  ]) {
    const m = whole.exec(s),
      rest = m && `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)} `,
      l = m ? [...rest.matchAll(part)] : [];
    if (!l.length) continue;
    const monthly = whole === IN_MONTH,
      monday = plus(at(d.getFullYear(), d.getMonth(), d.getDate()), -((d.getDay() + 6) % 7) + 7 * (step[m[1]] || 0)),
      first = new Date(monthly ? at(d.getFullYear(), d.getMonth() + (step[m[1]] || 0)) : monday),
      said = t => `${new Date(t).getDate()} ${MONTHS[new Date(t).getMonth()]} ${new Date(t).getFullYear()}`,
      // a month by its name keeps its year open, as it does alone
      name = monthly && !m[1] ? m[0].replace(/^,? ?(in|during) (the month of )?/, '') : '',
      day_ = w => (name ? `${w} ${name}` : said(monthly ? plus(+first, w - 1) : plus(monday, (WEEK.indexOf(w) + 6) % 7))),
      end = name && new Date(+/\d{4}/.exec(name)?.[0] || d.getFullYear(), month(name) + 1, 0),
      last = name
        ? `${end.getDate()} ${name}`
        : said(monthly ? at(first.getFullYear(), first.getMonth() + 1, 0) : plus(monday, 6));
    let text = rest.replace(part, (x, edge, w) => `${edge} ${day_(w)} `).replace(/\s+/g, ' ');
    // "from 10 February to 20 February 2027"
    if (l.length > 1) text = text.replace(/ \d{4}(?= (to|and|until|till) \d)/, '');
    // the month or the week is the other limit
    if (l.length === 1 && (/^(after|asfrom)$/.test(l[0][1]) || /\bfrom \d[\p{L}\d ]*? on(wards?)?\b/u.test(text)))
      text += ` until ${last}`;
    if (l.length === 1 && /^(by|until|till|before)$/.test(l[0][1])) text += ` asfrom ${name ? `1 ${name}` : said(first)}`;
    return { text, words: [m[0], ...l.map(x => x[0])] };
  }
  return null;
}
/** The first time in a text and how it is limited: { t: what its rule gives, m: where it stands, edge, tail: words behind it that belong to it }. */
function findTime(s, now) {
  for (const [re, f] of RULES) {
    const m = re.exec(s);
    if (!m) continue;
    const front = s.slice(0, m.index),
      back = s.slice(m.index + m[0].length);
    // "after 10 January until 20 January" are two limits, and no days from the 10th to the 20th after which something is
    if (/\b(after|since)(?: the)? ?$/.test(front) && /\d.* (until|till) .*\d/.test(m[0])) continue;
    let t = f(m, now);
    if (!t) continue;
    let edge =
      /\b(since|after|until|till|before|by|asfrom)(?: the| last| this| next)? ?$/.exec(front)?.[1] ||
      /^(since|after|until|till|before|by|asfrom)\b/.exec(m[0])?.[1];
    if (edge === 'asfrom' && /^(in|this)\b/.test(m[0])) edge = '';
    // the day itself is the limit, and not the 24 hours that "today" means for headlines
    if (edge && m[0] === 'today') t = dayFrom(now, 0, 'today');
    // from the 10th on, 10 January or later
    const from = /\bfrom(?: the)? $/.test(front) || m[0].startsWith('from '),
      on =
        !edge &&
        (ONWARDS.exec(back) ||
          (from && /^ on\b(?=\s*(?:$|[^\p{L}\p{N}\s]|(?:and|but|with|in|for|by|until|till|before)\b))/u.exec(back)));
    if (on) edge = 'asfrom';
    return { t, m, edge, front, back: on ? back.slice(on[0].length) : back, tail: on ? on[0] : '' };
  }
  return null;
}
/**
 * The time in a question in small letters: { back, ahead, words, year }, or null. back is the time meant when the question is about the
 * past, ahead when it is about what comes: { from, to, text }. They only differ where the question leaves it open ("in March",
 * "this week"). words: the words it was written with, left: the question without them. year: it is only a year, which can as well be a name ("the 2026 World Cup").
 */
export function timeIn(s, now = Date.now()) {
  // "by the end of January" is until January is over
  const whole = / end of /.test(s),
    typed = s;
  s = s
    .replace(/\b(by|until|till|before|through|to) (?:the )?(?:very )?end of (?:the )?(?=(month|year|week)\b)/g, '$1 end of this ')
    .replace(/\b(?:by|until|till|before|through|to) (?:the )?(?:very )?end of (?:the )?/g, 'until ');
  for (const [re, edge] of OTHERWISE) s = s.replace(re, edge);
  const exact = inThat(s, now);
  if (exact) s = exact.text;
  const one = findTime(s, now);
  if (!one) return null;
  const { t, m, edge } = one,
    bare = text => text.replace(/^(?:in|on|at) /, ''),
    turn = ([from, to, text], way) => {
      const name = bare(text);
      if (!edge) return { from, to, text };
      if (edge === 'since') return { from, to: now, text: `since ${day(from)}` };
      if (edge === 'after') return { from: to, to: way === 'back' && to < now ? now : Infinity, text: `after ${name}` };
      if (edge === 'asfrom') return { from, to: way === 'back' && from < now ? now : Infinity, text: `from ${day(from)} on` };
      const end = edge === 'before' ? from : to;
      if (way === 'back' && name === 'today' && end > now) return { from: 0, to: now, text: 'until today' };
      return {
        from: end > now ? now : 0,
        to: end,
        text: `${edge === 'till' ? 'until' : edge} ${whole && edge !== 'before' ? 'the end of ' : ''}${name}`,
      };
    };
  let back = turn(t.back, 'back'),
    ahead = edge === 'since' ? back : turn(t.ahead, 'ahead');
  const words = [m[0], one.tail, edge || '', whole ? 'end' : '', ...(exact?.words || [])],
    out = { year: !!t.year, left: `${one.front} ${one.back}` };
  // "after January 10 and before January 20": a beginning and an end
  const rest =
      edge && `${one.front.replace(/\b(\w+)(?: the| last| this| next)? ?$/, (x, w) => (w === edge ? '' : x))} ${one.back}`,
    two = edge && findTime(rest, now);
  if (two?.edge && BEGINS.test(two.edge) !== BEGINS.test(edge)) {
    const [a, b] = BEGINS.test(edge) ? [one, two] : [two, one],
      begin = ([from, to, text]) =>
        a.edge === 'after' ? [to, `after ${bare(text)}`] : [from, `${a.edge === 'since' ? 'since' : 'from'} ${day(from)}`],
      end = ([from, to, text]) => (b.edge === 'before' ? [from, `before ${bare(text)}`] : [to, `until ${day(to - HOUR)}`]),
      ends = [b.t.back, b.t.ahead].map(end).sort((x, y) => x[0] - y[0]),
      // each beginning goes with the next end after it
      l = [a.t.back, a.t.ahead].map(begin).flatMap(([from, says]) => {
        const e = ends.find(e => e[0] > from);
        if (!e) return [];
        const span =
          a.edge === 'asfrom' ? `${says} to ${day(e[0] - HOUR)}` : `${says}${/^until/.test(e[1]) ? '' : ' and'} ${e[1]}`;
        return [{ from, to: e[0], text: span }];
      });
    if (l.length) {
      back = l.filter(p => p.from <= now).at(-1) || l[0];
      ahead = a.edge === 'since' ? back : l.find(p => p.to > now) || l.at(-1);
      words.push(two.m[0], two.edge, two.tail);
      out.year = false;
      out.left = `${two.front} ${two.back}`;
    }
  }
  // the words of a limit as they were typed
  if (edge) words.push(...(typed.match(/\b(onwards?|forward|starting|beginning|earlier|later|prior|through|including|until|till|before|after|past)\b/g) || [])); // prettier-ignore
  return { back, ahead, ...out, words: new Set(words.flatMap(w => w.split(/[^\p{L}\p{N}]+/u)).filter(Boolean)) };
}
