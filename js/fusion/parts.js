// Parts of a question that change what is counted: how strong an earthquake is, what is to be left out, and two sides to compare.

const SMALL = 'one two three four five six seven eight nine ten'.split(' ');
/* ---- "above 6.5", "M7+", "between 5 and 6", "below 3" ---- */
const NUM = `(\\d{1,2}(?:[.,]\\d{1,2})?|${SMALL.join('|')})(?![\\p{L}\\d]|[.,]\\d|[/:%])(?! ?(?:km|kilomet\\p{L}*|miles?|m|metres?|meters?|feet|ft|hours?|hrs?|minutes?|days?|weeks?|months?|years?|people|persons?|dead|deaths?|killed|injured|wounded|homes|houses|countries|times|per ?cent|(?:b|m|tr)illion|hundred|thousand|am|pm|o'?clock|jan\\p{L}*|feb\\p{L}*|march|april|may|june?|july?|aug\\p{L}*|sep\\p{L}*|oct\\p{L}*|nov\\p{L}*|dec\\p{L}*)(?![\\p{L}\\d]))`,
  MAG = '(?:(?:an? |the )?(?:magnitudes?|mag\\.?|m)(?: ?(?:of|is|was|=))? ?)',
  TAIL =
    '(?: (?:on|in|by) (?:the )?richter(?: scale)?| on the (?:richter )?scale| richter(?: scale)?| (?:in )?(?:magnitude|strength|mag)(?![\\p{L}]))?',
  UP = '(?:up(?:wards?)?|more|above|higher|stronger|over|bigger|greater|larger|beyond)',
  DOWN = '(?:less|below|under|lower|weaker|smaller|down)';
const number = s => (SMALL.indexOf(s.toLowerCase()) + 1 || +s.replace(',', '.')) * 1;
const word = n => String(Math.round(n * 100) / 100);
const atLeast = n => ({ test: m => m >= n - 1e-6, text: `of M ${word(n)} or more`, min: n }),
  below = n => ({ test: m => m < n - 1e-6, text: `below M ${word(n)}`, max: n }),
  atMost = n => ({ test: m => m <= n + 1e-6, text: `of M ${word(n)} or less`, max: n }),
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
  [`${MAG}${NUM} ?(?:to|-|–) ?${MAG}?${NUM}`, m => from(number(m[1]), number(m[2]))],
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
  [
    `(\\d[.,]\\d)(?=(?: richter| magnitude|-magnitude)?[ -](?:earth)?(?:quakes?|tremors?)(?![\\p{L}]))`,
    m => exactly(number(m[1]), m[1]),
  ],
  [`(?<=(?:quakes?|tremors?)(?: (?:of|with|at))? )(\\d[.,]\\d)(?![\\d.,])`, m => exactly(number(m[1]), m[1])],
  [`(?<=quakes? of )${NUM}`, m => exactly(number(m[1]), m[1])],
].map(([re, f]) => [new RegExp(`(?<![\\p{L}\\d.,])(?:${re})${TAIL}`, 'iu'), f]);
/** Whether a question is about earthquakes, also without the word: "anything above magnitude 6", "M7.1 Japan". */
const SHAKES =
  /quakes?(?!\p{L})|seismic|tremors?(?!\p{L})|richter|(?<!\p{L})magnitudes? ?(?:of |above |over )?(?:\d|(?:one|two|three|four|five|six|seven|eight|nine)(?!\p{L}))|(?<![\p{L}\d])m ?\d[.,]\d(?!\d)/iu;
/** How strong the earthquakes in a question have to be: { test(magnitude), text, min, max, said, left: the question without it }, or null. */
export function strength(q) {
  if (!SHAKES.test(q)) return null;
  for (const [re, f] of STRENGTH) {
    const m = re.exec(q);
    if (m) return { ...f(m), said: m[0].trim(), left: `${q.slice(0, m.index)} ${q.slice(m.index + m[0].length)}` };
  }
  return null;
}

/* ---- "without Starlink", "not in January", "except SpaceX" ---- */
const LISTS =
    '(?:launch\\p{L}*|rockets?|flights?|news|headlines|stories|items|reports|everything|anything|all|(?:earth)?quakes?|outages?|claims|alerts?|disasters?|eruptions?|volcanoes|outbreaks?)',
  // these always leave something out
  CLEAR = `(?:but )?(?:except(?:ing)?(?: for| from| in| on| by| of)?|excluding|exclusive of|other than|apart from|aside from|not counting|not including|leav(?:e|ing) out|(?:every|any)(?:thing|one|body) but|all but)`,
  // these can also say something about the world: "homes without power"
  OFTEN = `(?:but )?(?:without(?: any| the)?|with no|minus|besides|exclude|skip|ignor(?:e|ing)|(?:by )?neither)`,
  // and these only together with a name, a place or a time behind them
  NOT = `(?:but |and )?(?:(?:that|which|who) )?(?:(?:(?:is|are|was|were|do|does|did) )?not|(?:is|are|was|were)n'?t)(?: (?:launch(?:ed|ing)|flown|flying|planned|scheduled|made|built|operated))?`,
  ENDS =
    /[?!;]| (?:and |but |or )?(?:not|without|except|excluding)(?![\p{L}-])|\.(?=\s|$)|,|(?<![\p{L}-])(?:launch\p{L}*|rockets?|flights?|missions?|quakes?|earthquakes?|news|headlines)(?![\p{L}-])/iu,
  // where the part can already be over, when what stands before it says enough
  MAYBE =
    / (?=(?:in|on|from|at|by|during|this|next|last|after|before|since|until|till|today|tomorrow|tonight|yesterday|are|is|was|were|do|does|did|has|have|what|which|who|when|how|where|planned|scheduled|that|with)(?![\p{L}-]))/iu;
/**
 * What a question wants to leave out: [{ q: the question without it, sure: whether the words always mean that, parts: what it can be, the
 * shortest first }], in the order to be tried. about: the topic it asks about, if any.
 */
export function leftOut(q, launches) {
  const out = [],
    add = (re, sure) => {
      for (const m of q.matchAll(re)) {
        const behind = q.slice(m.index + m[0].length),
          end = ENDS.exec(behind)?.index ?? behind.length,
          part = behind.slice(0, end).trimEnd(),
          cuts = [];
        if (!part.trim()) continue;
        for (let i = 1; i < part.length; i++)
          if (
            !/ (and|or|nor|&)$/.test(part.slice(0, i)) &&
            MAYBE.test(part.slice(i, i + 12)) &&
            part[i] === ' ' &&
            MAYBE.exec(part.slice(i)).index === 0
          )
            cuts.push(i);
        for (const size of [...cuts, part.length])
          out.push({
            part: part.slice(0, size).trim(),
            sure,
            q: `${q.slice(0, m.index)} ${behind.slice(size)}`.replace(/\s+/g, ' ').trim(),
          });
      }
    };
  const B = '(?<![\\p{L}\\d-])';
  add(new RegExp(`,? ?${B}${CLEAR} (?=\\S)`, 'giu'), true);
  if (launches) {
    add(new RegExp(`,? ?${B}${OFTEN} (?=\\S)`, 'giu'), true);
    // "non-SpaceX launches"
    for (const m of q.matchAll(
      /(?<![\p{L}\d-])non[- ]?(?!stop|profit|fiction|existent)(?=\p{Lu}|(?<=[- ])\p{L})((?:blue origin|rocket lab|falcon 9|falcon heavy|amazon leo|new glenn)|[\p{L}\d]+)/giu,
    ))
      out.push({
        part: m[1],
        sure: true,
        q: `${q.slice(0, m.index)} ${q.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim(),
      });
    add(new RegExp(`,? ?${B}${NOT} (?!(?:before|after|later|earlier|until|till|yet|only|just)(?!\\p{L}))(?=\\S)`, 'giu'), false);
  } else {
    add(new RegExp(`,? ?${B}but not(?: (?:in|from|about|on|by))? (?=\\S)`, 'giu'), false);
    add(new RegExp(`(?<=${B}${LISTS}),? (?:but )?without(?: any| the)? (?=\\S)`, 'giu'), true);
    add(
      new RegExp(
        `(?<=${B}${LISTS}),? (?:but )?(?:(?:that|which) )?(?:(?:is|are|was|were) )?not (?=(?:in|from|about|on|by) )`,
        'giu',
      ),
      true,
    );
  }
  return out;
}

/* ---- "China or SpaceX", "the US versus China" ---- */
export const COMPARES =
  /\b(more|fewer|less|most|least|as many|compar\w*|vs|versus|differences?|ahead of|leads?|leading|winning|wins?|beat(s|ing)?|outpac\w*)\b/;
const LINK = /(?<!\p{L})(?:or|vs\.?|versus|than|and|to|with|against|ahead of|nor)(?!\p{L})|[,&/]/iu,
  // "launches from Florida by SpaceX": the second one only says more about the first
  BREAKS = /(?<!\p{L})(?:from|in|at|of|by|for)(?!\p{L})(?! (?:the )?$)/iu;
/** The sides that stand next to each other in a question, with a word between them that joins or compares: at least two of them, or []. */
export function sidesIn(q, all) {
  const low = q.toLowerCase(),
    l = all
      .map(side => ({ ...side, at: low.indexOf(side.said.toLowerCase()) }))
      .filter(side => side.at >= 0)
      .sort((a, b) => a.at - b.at);
  let best = [],
    row = [];
  l.forEach((side, i) => {
    const between = i && q.slice(l[i - 1].at + l[i - 1].said.length, side.at);
    row = i && LINK.test(between) && !BREAKS.test(between.replace(LINK, ' ')) ? [...row, side] : [side];
    if (row.length > best.length) best = row;
  });
  return best.length > 1 ? best : [];
}
