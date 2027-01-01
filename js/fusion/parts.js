// Parts of a question that change what is counted: how strong an earthquake is, and two sides to compare.
// What is to be left out is read in without.js.

const SMALL = 'one two three four five six seven eight nine ten'.split(' ');
/* ---- "above 6.5", "M7+", "between 5 and 6", "below 3" ---- */
const NUM = `(\\d{1,2}(?:[.,]\\d{1,2})?|${SMALL.join('|')})(?![\\p{L}\\d]|[.,]\\d|[/:%])(?! ?(?:km|kilomet\\p{L}*|miles?|m|metres?|meters?|feet|ft|hours?|hrs?|minutes?|days?|weeks?|months?|years?|people|persons?|dead|deaths?|killed|injured|wounded|homes|houses|countries|times|per ?cent|(?:b|m|tr)illion|hundred|thousand|am|pm|o'?clock|jan\\p{L}*|feb\\p{L}*|march|april|may|june?|july?|aug\\p{L}*|sep\\p{L}*|oct\\p{L}*|nov\\p{L}*|dec\\p{L}*)(?![\\p{L}\\d]))`,
  MAG = '(?:(?:an? |the )?(?:magnitudes?|mag\\.?|strength|m)(?: ?(?:of|is|was|=))? ?)',
  TAIL =
    '(?: (?:on|in|by) (?:the )?richter(?: scale)?| on the (?:richter )?scale| richter(?: scale)?| (?:in )?(?:magnitude|strength|mag)(?![\\p{L}]))?',
  UP = '(?:up(?:wards?)?|more|above|higher|stronger|over|bigger|greater|larger|beyond)',
  DOWN = '(?:less|below|under|lower|weaker|smaller|down)';
const number = s => (SMALL.indexOf(s.toLowerCase()) + 1 || +s.replace(',', '.')) * 1;
const word = n => String(Math.round(n * 100) / 100);
const atLeast = n => ({ test: m => m >= n - 1e-6, text: `of M ${word(n)} or more`, min: n }),
  below = n => ({ test: m => m < n - 1e-6, text: `below M ${word(n)}`, max: n }),
  atMost = n => ({ test: m => m <= n + 1e-6, text: `of M ${word(n)} or less`, max: n }),
  // as the lists round to one decimal, 0.2 more or less is near enough
  near = n => ({ ...from(n - 0.2, n + 0.2), text: `around M ${word(n)} (M ${word(n - 0.2)} to ${word(n + 0.2)})` }),
  from = (a, b) => ({
    test: m => m >= Math.min(a, b) - 1e-6 && m <= Math.max(a, b) + 1e-6,
    text: `from M ${word(Math.min(a, b))} to M ${word(Math.max(a, b))}`,
    min: Math.min(a, b),
    max: Math.max(a, b),
  }),
  // a whole number is a class, as in "magnitude 7 quakes", and 7.1 is one certain strength
  exactly = (n, typed) =>
    /[.,]/.test(typed) ? { test: m => Math.abs(m - n) < 0.051, text: `of M ${word(n)}`, min: n, max: n } : atLeast(n);
const STRENGTH = [
  [`(?:between|from) ${MAG}?${NUM}${TAIL} ?(?:and|to|until|-|–) ?${MAG}?${NUM}`, m => from(number(m[1]), number(m[2]))],
  [
    `(?:${MAG}|(?<=(?:quakes?|tremors?)(?: (?:of|with|at))? ))${NUM} ?(?:to|-|–) ?${MAG}?${NUM}`,
    m => from(number(m[1]), number(m[2])),
  ],
  [`${NUM} ?(?:to|-|–) ?${NUM}(?= (?:earth)?quakes?(?!\\p{L}))`, m => from(number(m[1]), number(m[2]))],
  [
    `(?:(?:${MAG}|(?<=(?:quakes?|tremors?)(?: (?:of|with|at))? ))(?:around|about|roughly|approximately|near|close to)|(?:around|about|roughly|approximately) ${MAG}) ?${NUM}`,
    m => near(number(m[1])),
  ],
  [`(\\d[.,]\\d) ?(?:to|-|–) ?(\\d[.,]\\d)(?![\\d.,])`, m => from(number(m[1]), number(m[2]))],
  [`(?:no|not) (?:less|weaker|lower|smaller) than ${MAG}?${NUM}`, m => atLeast(number(m[1]))],
  [`(?:no|not) (?:more|stronger|higher|bigger|larger|greater) than ${MAG}?${NUM}|not (?:above|over) ${MAG}?${NUM}`, m => atMost(number(m[1] || m[2]))], // prettier-ignore
  [
    `(?!more than \\d+ (?:earth)?quakes)(?:above|over|(?:more|greater|higher|stronger|bigger|larger|worse) than|beyond|exceed(?:ing|s|ed)?|at least|(?:a )?min(?:imum)?(?: of)?|(?:bigger|larger) or equal to|>=?|≥) ?${MAG}?${NUM}(?: (?:and|or) ${UP})?`,
    m => atLeast(number(m[1])),
  ],
  [
    `(?:${MAG}|from |starting at )?${NUM}${TAIL} ?(?:\\+|plus(?![\\p{L}])|(?:and|or) ${UP}(?![\\p{L}])|upwards?(?![\\p{L}])|on ?wards?(?![\\p{L}]))`,
    m => atLeast(number(m[1])),
  ],
  [`(?:at most|up to|(?:a )?max(?:imum)?(?: of)?|<=|≤) ?${MAG}?${NUM}`, m => atMost(number(m[1]))],
  [`(?:below|under|(?:less|smaller|weaker|lower) than|<) ?${MAG}?${NUM}`, m => below(number(m[1]))],
  [`${MAG}?${NUM}${TAIL} (?:and|or) ${DOWN}(?![\\p{L}])`, m => atMost(number(m[1]))],
  [`${MAG}${NUM}`, m => exactly(number(m[1]), m[1])],
  [`${NUM}(?= (?:on (?:the )?)?richter(?!\\p{L}))`, m => exactly(number(m[1]), m[1])],
  [
    `(\\d[.,]\\d)(?=(?: richter| magnitude|-magnitude)?[ -](?:earth)?(?:quakes?|tremors?)(?![\\p{L}]))`,
    m => exactly(number(m[1]), m[1]),
  ],
  [`(?<=(?:quakes?|tremors?)(?: (?:of|with|at))? )(\\d[.,]\\d)(?![\\d.,])`, m => exactly(number(m[1]), m[1])],
  [`(?<=quakes? of )${NUM}`, m => exactly(number(m[1]), m[1])],
].map(([re, f]) => [new RegExp(`(?<![\\p{L}\\d.,])(?:${re})${TAIL}`, 'iu'), f]);
/** Whether a question is about earthquakes, also without the word: "anything above magnitude 6", "M7.1 Japan", "M5+". */
const SHAKES =
  /quakes?(?!\p{L})|seismic|tremors?(?!\p{L})|richter|(?<!\p{L})magnitudes? ?(?:(?:of|is|was|between|from|above|over|below|under|at least|at most|up to|around|about|(?:greater|higher|stronger|bigger|larger|more|less|lower|weaker|smaller) than|[<>=≥≤]+) ?)?(?:\d|(?:one|two|three|four|five|six|seven|eight|nine)(?!\p{L}))|(?<![\p{L}\d])m ?\d[.,]\d(?!\d)|(?<![\p{L}\d])m ?[1-9] ?(?:\+|plus(?!\p{L})|(?:and|or) (?:up|more|above|higher|stronger)(?!\p{L}))|(?<!\p{L})strength (?:of )?\d(?:[.,]\d)? ?(?:\+|(?:and|or) (?:up|more|above|higher|stronger)(?!\p{L}))/iu;
/**
 * How strong the earthquakes in a question have to be: { test(magnitude), text, min, max, said, left: the question without it }, or null.
 * "over 5 but under 6" are two limits, and both count.
 */
export function strength(q) {
  if (!SHAKES.test(q)) return null;
  const find = (s, other) => {
    for (const [re, f] of STRENGTH) {
      const m = re.exec(s);
      if (!m) continue;
      const r = { ...f(m), said: m[0].trim(), left: `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}` };
      if (!other || (r.min == null) !== (r.max == null)) return r;
    }
    return null;
  };
  const a = find(q);
  if (!a || (a.min != null && a.max != null)) return a;
  const b = find(a.left, true);
  if (!b || (b.min == null) === (a.min == null)) return a;
  const [low, high] = a.min == null ? [b, a] : [a, b];
  // "above 5 or below 3"
  if (low.min > high.max)
    return {
      test: m => a.test(m) || b.test(m),
      text: `${low.text}, or ${high.text}`,
      said: `${a.said} ${b.said}`,
      left: b.left.replace(/ (?:but|and|or|,) +(?= |$)/i, ' '),
    };
  return {
    test: m => a.test(m) && b.test(m),
    text: `${low.text} and ${high.text.replace(/^of /, '')}`,
    min: low.min,
    max: high.max,
    said: `${a.said} ${b.said}`,
    left: b.left.replace(/ (?:but|and|yet|,) +(?= |$)/i, ' '),
  };
}

/* ---- "China or SpaceX", "the US versus China" ---- */
export const COMPARES =
  /\b(more|fewer|less|most|least|as many|compar\w*|vs|versus|differences?|ahead of|leads?|leading|winning|wins?|beat(s|ing)?|outpac\w*)\b/;
/* Between two words that are no names only these join: "Kourou or Baikonur", but no "mission to the moon". */
const JOINS = /^\s*(?:,|,? ?(?:or|vs\.?|versus|than|and|nor|&)|\/)\s*(?:(?:from|in|at|of|by|for|the)\s+)*$/i,
  LINK = /(?<!\p{L})(?:or|vs\.?|versus|than|and|to|with|against|ahead of|nor)(?!\p{L})|[,&/]/iu,
  // "launches from Florida by SpaceX": the second one only says more about the first
  BREAKS = /(?<!\p{L})(?:from|in|at|of|by|for)(?!\p{L})(?! (?:the )?$)/iu;
/**
 * The sides that stand next to each other in a question, with a word between them that joins or compares: at least two of them, or [].
 * Its or: "China or Japan", where one of them is enough.
 */
export function sidesIn(q, all) {
  const low = q.toLowerCase(),
    l = all
      .map(side => ({ ...side, at: low.indexOf(side.said.toLowerCase()) }))
      .filter(side => side.at >= 0)
      .sort((a, b) => a.at - b.at);
  let best = [],
    row = [];
  l.forEach((side, i) => {
    const between = i && q.slice(l[i - 1].at + l[i - 1].said.length, side.at),
      linked =
        i &&
        LINK.test(between) &&
        (!(side.words || l[i - 1].words) ||
          (JOINS.test(between) && ((side.words && l[i - 1].words) || !/\b(?:than|and)\b/i.test(between)))) &&
        !BREAKS.test(between.replace(LINK, ' ')),
      or = row.or || /(?<!\p{L})(?:or|vs\.?|versus|nor)(?!\p{L})|\//iu.test(between || '');
    row = Object.assign(linked ? [...row, side] : [side], { or: linked && or });
    if (row.length > best.length) best = row;
  });
  return best.length > 1 ? best : [];
}
