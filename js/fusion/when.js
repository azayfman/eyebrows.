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
  N = `((?<![\\d.,])\\d{1,3}(?:[.,]\\d)?|${NUMBERS.join('|')}|a|an|few|a few|couple|a couple of|couple of)`,
  UNIT = '(hour|day|week|month|year)s?',
  SEASONS = ['spring', 'summer', 'autumn', 'winter'],
  PART =
    '(early|mid|late|beginning|start|middle|end|first half|second half|(?:first|second|third|fourth|last|1st|2nd|3rd|4th) quarter)';
const month = s => MONTHS.findIndex(m => m.startsWith(s.slice(0, 3))),
  number = s => +s.replace(',', '.') || NUMBERS.indexOf(s) + 1 || (/few/.test(s) ? 3 : /couple/.test(s) ? 2 : 1),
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
    `\\b${Y}([-/.])(\\d\\d?)\\2(\\d\\d?)\\b`,
    ([, y, , m_, d_]) => {
      const m = [0, y, m_, d_];
      if (!+m_ || +m_ > 12 || !+d_ || +d_ > new Date(+y, +m_, 0).getDate()) return null;
      const d = at(+m[1], m[2] - 1, +m[3]);
      return both([d, plus(d, 1), `on ${day(d)}`]);
    },
  ],
  // a week from today is a day, a week from now can be all of the week
  [
    `\\b${N} (day|week|month|year)s? from (?:today|tomorrow)\\b`,
    (m, now) => {
      const d = new Date(now),
        n = Math.round(number(m[1])),
        k = /tomorrow$/.test(m[0]) ? 1 : 0,
        t = {
          day: plus(now, n + k),
          week: plus(now, 7 * n + k),
          month: at(d.getFullYear(), d.getMonth() + n, d.getDate() + k),
          year: at(d.getFullYear() + n, d.getMonth(), d.getDate() + k),
        }[m[2]];
      return both([t, plus(t, 1), `on ${day(t)}`]);
    },
  ],
  // Tuesday the 12th: the 12th that is a Tuesday
  [
    `\\b(?:on )?(${WEEK.join('|')}),? the (0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)\\b(?! (?:of )?(?:${M}))`,
    (m, now) => {
      const d = new Date(now),
        name = m[1][0].toUpperCase() + m[1].slice(1),
        days = [...Array(37).keys()]
          .map(k => at(d.getFullYear(), d.getMonth() + k - 18, +m[2]))
          .filter(t => new Date(t).getDate() === +m[2] && new Date(t).getDay() === WEEK.indexOf(m[1]))
          .map(t => [t, plus(t, 1), `on ${name}, ${day(t)}`]),
        back = days.filter(p => p[0] <= now).at(-1),
        ahead = days.find(p => p[1] > now);
      return (back || ahead) && { back: back || ahead, ahead: ahead || back };
    },
  ],
  // the week of Christmas
  [
    '\\b(?:in |on |over |during )?(?:the )?(?:christmas week|week of christmas)\\b',
    (m, now) =>
      dated(0, now, y => {
        const a = mondayOf(at(y, 11, 25));
        return [a, plus(a, 7), `in the week of Christmas, ${day(a)} to ${day(plus(a, 6))}`];
      }),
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
  // the week after next
  [
    '\\b(?:the )?(week|month) after next\\b',
    (m, now) => {
      const d = new Date(now),
        mon = mondayOf(now, 2);
      return both(
        m[1] === 'month'
          ? monthOf(d.getFullYear(), d.getMonth() + 2)
          : [mon, plus(mon, 7), `in the week after next, ${day(mon)} to ${day(plus(mon, 6))}`],
      );
    },
  ],
  // the week of January 10
  [
    `\\bweek (?:of|from|starting|beginning)(?: on)? (?:the )?(?:${D} (?:of )?${M}|${M} ${D}(?!\\d))\\b(?:,? ${Y}\\b)?`,
    (m, now) =>
      dated(m[5], now, y => {
        const d = at(y, month(m[2] || m[3]), +(m[1] || m[4])),
          a = / of /.test(m[0].slice(0, 8)) ? mondayOf(d) : d;
        return [a, plus(a, 7), `in the week from ${day(a)} to ${day(plus(a, 6))}`];
      }),
  ],
  // the first week of January, the last ten days of the month
  [
    `\\b(?:the )?(first|second|third|fourth|last|final|1st|2nd|3rd|4th)(?: (?:(\\d{1,2})|(${NUMBERS.join('|')})))? (week|day)(s?) (?:of|in) (?:the )?(?:${M}(?:,? ${Y}\\b)?\\b|(?:(this|last|next) )?month\\b)`,
    (m, now) => {
      const few = +m[2] || NUMBERS.indexOf(m[3]) + 1 || 1,
        k = { first: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2, fourth: 3, '4th': 3 }[m[1]],
        size = (m[4] === 'week' ? 7 : 1) * few,
        // "the first day of January" is a single day, and "the second two weeks" is nothing that anybody says
        cut = ([from, to]) => {
          const a = k === undefined ? plus(to, -size) : plus(from, k * size),
            b = Math.min(to, plus(a, size));
          return [a, b, size === 1 ? `on ${day(a)}` : `from ${day(a)} to ${day(b - HOUR)}`];
        };
      if (m[5] && few === 1) return null;
      if (m[6]) return dated(m[7], now, y => cut(monthOf(y, month(m[6]))));
      const d = new Date(now);
      return both(cut(monthOf(d.getFullYear(), d.getMonth() + ({ last: -1, next: 1 }[m[8]] || 0))));
    },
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
    '\\b(?:(?:on|since|after|before|by|until|till|(around|over)|at) (?:the )?)?(christmas(?: eve| day)?|boxing day|new years? (?:eve|day)|(?<=\\b(?:since|after|before|by|until|till|around|over|at|on) (?:the )?)new year)\\b(?!\\W?s |s? (?:eve|day)| (?:attack|truce|ceasefire|honours?|celebrations?|message|speech|address))',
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
    '\\b(?:(last|past|previous)|(next)|this|on the|the|at the)? ?week ?ends?\\b',
    (m, now) => {
      const d = new Date(now),
        sat = plus(d.setHours(0, 0, 0, 0), -((new Date(now).getDay() + 1) % 7)), // the Saturday that was last, or today
        on = now < plus(sat, 2), // it is the weekend
        of = s => [s, plus(s, 2), `on the weekend, ${day(s)} to ${day(plus(s, 1))}`];
      if (m[1]) return both(of(on ? plus(sat, -7) : sat));
      if (m[2]) return both(of(plus(sat, 7)));
      return { back: of(sat), ahead: of(on ? sat : plus(sat, 7)) };
    },
  ],
  [
    '\\bnext week\\b',
    (m, now) => {
      const mon = mondayOf(now, 1);
      return both([mon, plus(mon, 7), `next week, ${day(mon)} to ${day(plus(mon, 6))}`]);
    },
  ],
  // as a limit it is the week by the calendar: "after this week"
  [
    '(?<=\\b(?:since|after|before|by|until|till|asfrom) )this week\\b',
    (m, now) => {
      const mon = mondayOf(now);
      return both([mon, plus(mon, 7), `this week, ${day(mon)} to ${day(plus(mon, 6))}`]);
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
      // "before Friday", asked on a Friday, is the next one
      const before = /\b(before|by|until|till) $/.test(m.input.slice(0, m.index));
      return { back: of(n && n - 7), ahead: of(before ? n || 7 : n) };
    },
  ],
].map(([re, f]) => [new RegExp(re, 'u'), f]);
/** So many days later, also over the change to summer time. */
function plus(t, n) {
  const d = new Date(t);
  return +new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
/** The Monday of the week of a time, or of one some weeks later. */
function mondayOf(t, weeks = 0) {
  const d = new Date(t);
  return at(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + 7 * weeks);
}
const amount = (n, unit) => `${n === 1 ? '' : n + ' '}${unit}${n === 1 ? '' : 's'}`;
function span(days, now, way, text) {
  const back = [now - days * DAY, now, `in the last ${text}`],
    ahead = [now, now + days * DAY, `in the next ${text}`];
  return way ? both(way === 'back' ? back : ahead) : { back, ahead };
}
function dayFrom(now, n, text) {
  const d = plus(now, Math.round(n));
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
  const n = new Date(now).getFullYear(),
    // 29 February is not there every year
    of = l => l.map(k => f(n + k)).filter(Boolean);
  return {
    back: of([0, -1, -2, -3, -4, -5, -6, -7, -8]).find(p => p[0] <= now),
    ahead: of([0, 1, 2, 3, 4, 5, 6, 7, 8]).find(p => p[1] > now),
  };
}
const oneDay = (d, m, y, now) =>
    // 30 February, and 29 February 2027: the month is meant, and it is said that it has no such day
    +d > new Date(+y || 2024, month(m) + 1, 0).getDate()
      ? dated(y, now, y => {
          const l = monthOf(y, month(m));
          return [l[0], l[1], `${l[2]}, which has no ${+d}${+d === 31 ? 'st' : 'th'}`];
        })
      : dated(y, now, y => {
          const t = at(y, month(m), +d);
          return new Date(t).getDate() === +d && [t, plus(t, 1), `on ${day(t)}`];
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
    // the month or the week is the other limit, but not in "after the 20th of next month"
    const other = l.length === 1 && !/^,? ?of /.test(m[0]);
    if (other && (/^(after|asfrom)$/.test(l[0][1]) || /\bfrom \d[\p{L}\d ]*? on(wards?)?\b/u.test(text)))
      text += ` until ${last}`;
    if (other && /^(by|until|till|before)$/.test(l[0][1])) text += ` asfrom ${name ? `1 ${name}` : said(first)}`;
    return { text, words: [m[0], ...l.map(x => x[0])] };
  }
  return null;
}
/** Each beginning with the next end after it, as [beginning, end]. An end that is there only once, as "the end of the month", goes with
    the last beginning before it: after the 10 January that comes next, and not after the one a year earlier. Both are lists of [time, text]. */
function paired(begins, ends) {
  const l = begins
    .sort((a, b) => a[0] - b[0])
    .flatMap(a => {
      const e = ends.find(e => e[0] > a[0]);
      return e ? [[a, e]] : [];
    });
  return l.filter(([, e], i) => l[i + 1]?.[1][0] !== e[0]);
}
/* "31/12", "7.1.", "10.01.2027" and "31-12-26" are written out before anything is read, the day first. After a word such as "from" or
   "on", or with a year: "above 6.5" is no date, nor are "24/7" and "since 9/11". */
const FIGURES = new RegExp(
  `(\\b(?:on|by|until|till|before|after|since|from|asfrom|between|to|and|or|of|past|than|for|through|launch\\w*) (?:the )?|^| - ?)?(?<![\\d.,/:-]|\\bm ?)(\\d{1,2})([./-])(\\d{1,2})(?:\\3((?:19|20)?\\d\\d))?(\\.?)(?![\\d/:]|[.,-]\\d|[%€$£]| ?(?:(?:m|b|tr)illion|percent|per cent|km|kilomet|miles?|metres?|meters?|hours?|days?|weeks?|months?|years?|magnitude|and up|or more|or (?:above|higher|stronger)|quakes?|earthquakes?|tons?|points?|degrees?)\\b)`,
  'gu',
);
function inWords(s) {
  const read = [],
    words = [],
    text = s.replace(FIGURES, (said, front = '', a, sign, b, y, dot) => {
      // 12/31 can only be the month first
      const [d, m] = +b > 12 && +a <= 12 && sign === '/' ? [b, a] : [a, b],
        flies = /\blaunch|\brocket/.test(s);
      if (/^\W*24\/7\W*$/.test(said.slice(front.length)) && !/\bon (the )?$/.test(front)) return said;
      if (!+d || !+m || +m > 12 || +d > new Date(+y || 2024, +m, 0).getDate()) return said;
      if (!y) {
        if (sign === '-' || !front.trim() || said.trim().endsWith('9/11')) return said;
        // "from 4.5 to 5.5" can be the strength of earthquakes: a day has a dot behind the month, a 0 in front of it, or comes after "on"
        if (sign === '.' && !dot && b.length < 2 && +a < 10 && !flies && !/\bon (the )?$/.test(front)) return said;
        if (/\bquake|earthquake|magnitude|seismic/.test(s) && sign === '.' && !dot && b.length < 2) return said;
      }
      const name = `${+d} ${MONTHS[m - 1]}`,
        typed = said.slice(front.length);
      if (sign === '/' && +a <= 12 && +b <= 12 && +a !== +b) read.push([typed, `${+d} ${MONTHS[m - 1][0].toUpperCase()}${MONTHS[m - 1].slice(1)}`]); // prettier-ignore
      words.push(a, b, y || '', typed);
      return `${front}${name}${y ? ` ${y.length < 4 ? 20 + y : y}` : ''}`;
    });
  return { text, read, words };
}
/** A time at the very beginning of a text, as its rule gives it, and how long it is: { t, size }. */
function timeAt(text, now) {
  if (/^(now|right now|today|tonight|this moment)\b/.test(text))
    return { t: both([now, now, 'now']), now: true, size: /^(now|right now|today|tonight|this moment)/.exec(text)[0].length };
  // some are only known after a small word: on Christmas, on the 10th
  for (const front of ['', 'on ', 'on the ', 'before ', 'in '])
    for (const [re, f] of RULES) {
      const m = re.exec(front + text);
      if (!m || m.index > front.length || m[0].length <= front.length || (front && !(front + text).startsWith(m[0]))) continue;
      const t = (m.index === front.length || m[0].startsWith(front)) && f(m, now);
      if (t) return { t, size: m.index + m[0].length - front.length };
    }
  return null;
}
/**
 * "between Christmas and New Year", "from Monday to Friday", "between now and 15 January": any two times with a word between them.
 * { back, ahead, words, left }, or null when one of them is none, or when a rule knows the whole of it.
 */
function fromTo(s, now) {
  for (const m of s.matchAll(/\b(between|from|starting|asfrom) (?:the )?(?=(.+))/gu)) {
    const a = timeAt(m[2], now),
      link = a && /^(?: on)?,? (?:and|to|until|till|through|up to) (?:the )?/.exec(m[2].slice(a.size));
    if (!link) continue;
    const behind = m[2].slice(a.size + link[0].length),
      b = timeAt(behind, now);
    if (!b) continue;
    const ends = (b.now ? [now] : [b.t.back[1], b.t.ahead[1]]).sort((x, y) => x - y).map(e => [e]),
      begins = [a.t.back, a.t.ahead].map(p => [p[0]]),
      // "from Monday to Friday" is the Friday of the same week
      weekday = new RegExp(`^(${WEEK.join('|')})s?\\b`).exec(behind),
      pairs = weekday
        ? begins.map(([from]) => [[from], [plus(from, ((WEEK.indexOf(weekday[1]) - new Date(from).getDay() + 7) % 7 || 7) + 1)]])
        : paired(begins, ends),
      l = pairs.map(([[from], [to]]) => ({
        from,
        to,
        text: a.now ? `until ${day(to - HOUR)}` : b.now ? `since ${day(from)}` : `from ${day(from)} to ${day(to - HOUR)}`,
      })),
      said = s.slice(m.index, m.index + m[0].length + a.size + link[0].length + b.size),
      // on its last day the week that comes is meant
      last = weekday ? plus(now, 1) : now;
    if (l.length)
      return {
        back: l.filter(p => p.from <= now).at(-1) || l[0],
        ahead: l.find(p => p.to > last) || l.at(-1),
        said,
        left: s.replace(said, ' '),
      };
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
 * soon: a limit that is close, so that what comes is meant. read: dates in figures that could also be read the other way round, as [typed, in words]. also: another time in the question, which is
 * not in back and ahead.
 */
export function timeIn(s, now = Date.now()) {
  // "by the end of January" is until January is over
  const whole = / end of /.test(s),
    figures = inWords(s),
    typed = s;
  s = figures.text
    .replace(/\b(by|until|till|before|through|to) (?:the )?(?:very )?end of (?:the )?(?=(month|year|week)\b)/g, '$1 end of this ')
    .replace(/\b(?:by|until|till|before|through|to) (?:the )?(?:very )?end of (?:the )?/g, 'until ');
  for (const [re, edge] of OTHERWISE) s = s.replace(re, edge);
  // "on the 12th and 19th" are two days, "on Tuesday, 12 January" is one
  s = s.replace(/\b(on the \d{1,2}(?:st|nd|rd|th)(?:,? (?:and|or|&)|,)) (?:the )?(?=\d{1,2}(?:st|nd|rd|th)\b)/g, '$1 on the ');
  const weekdays = [];
  s = s.replace(
    new RegExp(`\\b(${WEEK.join('|')}),? (?:the )?(?=${D} (?:of )?${M}\\b|${M} ${D}(?!\\d))`, 'gu'),
    (_, w) => (weekdays.push(w), ''),
  );
  /* Another time in what is left of the question, which nothing here looks at: "in January on a Friday". */
  const also = (left, p) => {
    const o = findTime(left.replace(/\s+/g, ' '), now),
      same =
        o &&
        [o.t.back, o.t.ahead].some(
          t => t[0] === p.back.from || t[0] === p.ahead.from || t[1] === p.ahead.to || t[1] === p.back.to,
        );
    return o && !same ? o : null;
  };
  /* "this week and next week": two times that follow each other are one. */
  const joined = (one, two) => {
    const at = one.front.length,
      end = at + one.m[0].length,
      word = two.m[0].trim(),
      link = /^ ?,? ?(?:and|or|&|as well as) (?:(?:in|on|the|this) )*$/,
      before = s.slice(0, at).lastIndexOf(word),
      behind = s.indexOf(word, end);
    if (
      one.edge ||
      two.edge ||
      !((before >= 0 && link.test(s.slice(before + word.length, at))) || (behind >= 0 && link.test(s.slice(end, behind))))
    )
      return null;
    const l = ['back', 'ahead'].map(way => {
      const [a, b] = [one.t[way], two.t[way]].sort((a, b) => a[0] - b[0]);
      return b[0] - a[1] < DAY && { from: a[0], to: Math.max(a[1], b[1]), text: `${a[2]} and ${b[2]}` };
    });
    return l[0] || l[1] ? [l[0] || l[1], l[1] || l[0]] : null;
  };
  const wordsOf = l => new Set([...l, ...figures.words, ...weekdays].flatMap(w => w.split(/[^\p{L}\p{N}]+/u)).filter(Boolean)),
    read = figures.read,
    both_ = fromTo(s, now);
  if (both_)
    return {
      back: both_.back,
      ahead: both_.ahead,
      year: false,
      left: both_.left,
      read,
      also: also(both_.left, both_)?.m[0].trim() || '',
      words: wordsOf([both_.said]),
    };
  const exact = inThat(s, now);
  if (exact) s = exact.text;
  const one = findTime(s, now);
  if (!one) return null;
  const { t, m, edge } = one,
    bare = text => text.replace(/^(?:in|on|at) /, ''),
    turn = ([from, to, text], way) => {
      const both = /^from (.+) to (.+)$/.exec(text), // after the last day of them, and before the first one
        name = both ? both[/before|since/.test(edge) ? 1 : 2] : bare(text);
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
    out = {
      year: !!t.year,
      left: `${one.front} ${one.back}`,
      // "until Sunday" and "from the 20th on" are about the days that come, when nothing else in the question says otherwise
      soon:
        (/^(until|till|by)$/.test(edge || '') && t.ahead[0] > now && t.ahead[1] - now < 32 * DAY) ||
        (edge === 'before' && new RegExp(`\\b(${WEEK.join('|')})`).test(m[0])) ||
        (edge === 'asfrom' && t.ahead[0] > now && t.ahead[0] - now < 32 * DAY),
    };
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
      l = paired([a.t.back, a.t.ahead].map(begin), ends).map(([[from, says], [to, ends_]]) => ({
        from,
        to,
        text: a.edge === 'asfrom' ? `${says} to ${day(to - HOUR)}` : `${says}${/^until/.test(ends_) ? '' : ' and'} ${ends_}`,
      }));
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
  const more = also(out.left, { back, ahead }),
    both = more && joined(one, more);
  if (both) {
    [back, ahead] = both;
    words.push(more.m[0]);
    out.year = false;
    out.left = out.left.replace(/\s+/g, ' ').replace(more.m[0], ' ');
  }
  return { back, ahead, ...out, read, also: more && !both ? more.m[0].trim() : '', words: wordsOf(words) };
}
