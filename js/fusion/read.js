import { ago, plural, num, when, fold } from '../core/dom.js';
import { km } from '../core/geo.js';
import { countBy } from '../core/charts.js';
// What Fusion Center makes of the items it collected: links, alerts, the automatic assessment and the built-in analyst.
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
  ['gdelt', 'Conflict reports in the press', 'GDELT', 1, 'gdelt'],
  ['launches', 'Rocket launches', 'Launch Library', 2],
];
export const nameOf = id => SRC.find(s => s[0] === id)?.[1] || id;
const DAY = 864e5;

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
/** Something that stays the same when a headline is edited or a magnitude is revised. */
export const keyOf = x =>
  `${x.feed}|${x.id ?? (x.kind === 'News' || x.feed === 'gdelt' ? x.links?.[0]?.[1] : null) ?? `${x.title}|${Math.round(x.at / 6e4)}`}`;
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
    if (same) same.level = levelOf(x);
    return !same;
  });
}

/* ---- links between sources ---- */
/** The headline that says best what a group is about: the one that shares most names with the others. */
const typical = l => {
  const n = new Map();
  for (const x of l) for (const w of [...x.w, ...x.cc]) n.set(w, (n.get(w) || 0) + 1);
  const score = x => [...x.w, ...x.cc].reduce((s, w) => s + Math.min(6, n.get(w) - 1), 0) + x.at / 1e13;
  return [...l].sort((a, b) => score(b) - score(a));
};
/**
 * Items of different sources that belong together, newest three days. A country is enough for a country group. A shared name only
 * counts when the two items also share another name or a country, because one common name alone says little.
 */
/** "Putin, Vladimir" -> "Vladimir Putin", when the words stand side by side in at least half of the items that have both. */
function wholeNames(g) {
  const texts = g.items.map(x => fold(`${x.title} ${x.text || ''}`)),
    l = g.name.split(', ');
  for (let again = true; again;) {
    again = false;
    for (const a of l)
      for (const b of l) {
        const [x, y] = [fold(a), fold(b)],
          both = texts.filter(t => t.includes(x) && t.includes(y));
        if (a === b || !both.length || both.filter(t => t.includes(`${x} ${y}`)).length * 2 < both.length) continue;
        l[l.indexOf(a)] = `${a} ${b}`;
        l.splice(l.indexOf(b), 1);
        again = true;
        break;
      }
  }
  g.name = l.join(', ');
}
export function groups(items, hours = 72) {
  const now = Date.now(),
    l = items.filter(x => x.at <= now && now - x.at < hours * 36e5),
    by = new Map(),
    out = [];
  for (const x of l)
    for (const k of [...x.cc.map(c => 'c|' + c), ...[...x.w].map(w => 'w|' + w)]) (by.get(k) || by.set(k, []).get(k)).push(x);
  for (const [k, all] of by) {
    const kind = k[0],
      w = k.slice(2);
    let v = all;
    if (kind === 'w')
      v = all.filter(x =>
        all.some(y => y.src !== x.src && (x.cc.some(c => y.cc.includes(c)) || [...x.w].some(z => z !== w && y.w.has(z)))),
      );
    const srcs = new Set(v.map(x => x.src)),
      feeds = new Set(v.map(x => x.feed));
    if (srcs.size < 2) continue;
    out.push({
      k,
      kind,
      name: kind === 'c' ? w : w.replace(/(^|[\s-])\p{L}/gu, x => x.toUpperCase()),
      items: v.sort((a, b) => b.at - a.at),
      srcs,
      feeds,
      score: srcs.size * 2 + feeds.size * 2 + Math.min(12, v.length),
    });
  }
  out.sort((a, b) => b.score - a.score);
  // "Donald" and "Trump" are one group with two names
  const kept = [];
  for (const g of out) {
    const same =
      g.kind === 'w' &&
      kept.find(
        o => o.kind === 'w' && g.items.filter(x => o.items.includes(x)).length >= 0.7 * Math.min(g.items.length, o.items.length),
      );
    if (!same) kept.push(g);
    else if (same.name.split(', ').length < 3) same.name += ', ' + g.name;
  }
  kept.filter(g => g.kind === 'w').forEach(wholeNames);
  return kept;
}

/* ---- words to watch for ---- */
const plainText = s => ` ${fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
const noSpaces = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u; // scripts that do not put spaces between words
export const canWatch = w => /[\p{L}\p{N}]/u.test(w);
/** Items that name one of the words as a whole word (or its plural). A word that ends in * also takes longer ones. */
export function watched(items, words, countries) {
  const tests = words.filter(canWatch).map(w => {
    const k = plainText(w).trim(),
      land = countries?.has(w) && countries.name(w);
    return [
      w,
      (t, x) =>
        (land && x.cc.includes(land)) ||
        (noSpaces.test(k)
          ? t.replaceAll(' ', '').includes(k.replaceAll(' ', ''))
          : w.trim().endsWith('*')
            ? t.includes(` ${k}`)
            : t.includes(` ${k} `) || t.includes(` ${k}s `)),
    ];
  });
  return items.flatMap(x => {
    const t = plainText(`${x.title} ${x.text || ''}`),
      hit = tests.filter(([, f]) => f(t, x)).map(([w]) => w);
    return hit.length ? [{ ...x, hit }] : [];
  });
}

/* ---- what could not be checked ---- */
/** One sentence per source that did not answer, is switched off or only has an old copy. */
export function gaps(state, off, only) {
  const out = [];
  for (const [id, name] of SRC) {
    if (only && !only.includes(id)) continue;
    const s = state[id];
    if (off.has(id)) out.push({ id, off: true, t: `${name}: switched off by you.` });
    else if (s?.err)
      out.push({
        id,
        t: `${name}: no answer (${s.err})${s.n ? `. The ${plural(s.n, 'item')} of ${ago(s.at)} are still used` : ''}.`,
      });
    else if (s?.late) out.push({ id, t: `${name}: the newest copy is from ${ago(s.late)}.` });
    else if (s?.n == null) out.push({ id, t: `${name}: still being read.` });
  }
  return out;
}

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
      m => state[m.id]?.err && !m.off,
      m => `${nameOf(m.id)} (${state[m.id].err}${state[m.id].n ? `; still using what it said ${ago(state[m.id].at)}` : ''})`,
    ),
    say(
      'Only an older copy of',
      m => !m.off && state[m.id]?.late && !state[m.id].err,
      m => `${nameOf(m.id)} (${ago(state[m.id].late)})`,
    ),
    say('Still being read', m => !m.off && !state[m.id]?.err && state[m.id]?.n == null),
    say('Switched off by you', m => m.off),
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
/** Lines [how sure, text, weight], the weightiest first. state and off say which sources these items really come from. */
export function assess(items, state, off = new Set()) {
  const now = Date.now(),
    out = [],
    // an old answer still counts, a missing one does not
    has = id => !off.has(id) && state[id]?.n != null,
    of = (id, days) => items.filter(x => x.feed === id && x.at <= now && now - x.at < days * DAY);
  // news: the countries that most separate sources write about
  const G = groups(items),
    told = [];
  for (const g of G.filter(g => g.kind === 'c')) {
    const news = g.items.filter(x => x.kind === 'News'),
      from = new Set(news.map(x => x.src));
    if (from.size < 2) continue;
    // the war of one country against another is one story, not two
    const twin = told.find(o => g.items.filter(x => o.items.includes(x)).length > 0.6 * g.items.length);
    if (twin) {
      if (twin.with.length < 2 && g.items.length > Math.max(3, twin.items.length / 4)) twin.with.push(g.name);
      continue;
    }
    if (told.length === 3) continue;
    g.with = [];
    told.push(g);
    const heads = [];
    for (const x of typical(news)) if (heads.length < 2 && !heads.some(h => h.src === x.src)) heads.push(x);
    g.line = [
      2,
      `: ${plural(news.length, 'headline')} from ${plural(from.size, 'news source')} in three days${g.items.length > news.length ? `, and ${plural(g.items.length - news.length, 'item')} from other lists` : ''}. Typical: ${heads.map(x => `“${x.title}” (${x.src})`).join('; ')}.`,
      from.size + Math.min(8, news.length / 2),
    ];
  }
  for (const { name, with: also, line } of told) {
    line[1] = name + (also.length ? ` (often together with ${also.map(the).join(' and ')})` : '') + line[1];
    out.push(line);
  }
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
  const rw = of('ransom', 1),
    top = countBy(rw, gangOf)[0];
  if (rw.length)
    out.push([
      1,
      `Ransomware gangs claimed ${plural(rw.length, 'victim')} in 24 hours${top && top[1] > 1 ? `, ${top[1]} of them by ${top[0]}` : ''}. These are the gangs’ own claims.`,
      2,
    ]);
  const ws = G.filter(g => g.kind === 'w' && g.srcs.size > 2).slice(0, 3);
  if (ws.length)
    out.push([
      0,
      `Names that several separate sources mention together with the same country or person: ${ws.map(g => g.name).join('; ')}. They may be about one story. Read them before saying so.`,
      0,
    ]);
  return out.sort((a, b) => b[2] - a[2]);
}
const gangOf = x => x.title.split(' named by ')[1];

/* ---- the material for Claude ---- */
const LIMIT = 300000; // characters, a little under what js/core/claude.js sends at most
/**
 * All items as text, one per line, plus what is missing. When it is too much, the oldest headlines and press matches go first and
 * the text says how many. Gives { text, used, all }.
 */
export function digest(items, state, off, isNew) {
  const line = x =>
      [
        new Date(x.at).toISOString().slice(0, 16) + 'Z',
        x.src,
        SURE[x.c][0],
        isNew(x) ? 'NEW' : '-',
        x.title,
        x.feed === 'quakes' ? '' : (x.text || x.sub || '').slice(0, 220),
        x.cc.join(', '),
      ]
        .map(s => s.replace(/[\s|]+/g, ' ').trim())
        .join(' | '),
    rows = items.map(x => [x, line(x)]),
    bulky = new Set(['gdelt', 'ransom', 'news', 'cyber', 'aid']);
  let size = rows.reduce((s, r) => s + r[1].length + 1, 0);
  const out = new Set(rows);
  for (const r of rows.filter(r => bulky.has(r[0].feed)).sort((a, b) => a[0].at - b[0].at)) {
    if (size <= LIMIT) break;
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
        return `- ${bad ? bad.t : `${n} (${who}): answered, ${plural(state[id].n, 'item')}.`}`;
      }),
      gone && `The oldest ${num(gone)} headlines were left out because there were too many.`,
      'NEW marks items that arrived since the last visit.',
      '',
      ...SRC.flatMap(([id, n]) => {
        const l = [...out].filter(r => r[0].feed === id);
        return l.length ? [`## ${n}`, 'time | source | how sure | new | title | text | countries', ...l.map(r => r[1]), ''] : [];
      }),
    ]
      .filter(x => x !== 0)
      .join('\n'),
  };
}

/* ---- the built-in analyst ---- */
const the = n =>
  /^(United|Netherlands|Philippines|Bahamas|Central African|Republic of|Solomon|Marshall|Cook|Falkland|Faroe|Cayman)/.test(n)
    ? 'the ' + n
    : n;
const TOPICS = [
  ['quakes', /\b(earth)?quakes?\b|\bseismic\w*|\btremors?\b/g],
  ['who', /\b(disease )?outbreaks?\b|\bdiseases?\b|\bepidemics?\b|\bpandemics?\b/g],
  ['ransom', /\bransomware\b|\bransom\b|\b(cyber|hacker|ransomware) gangs?\b/g],
  [
    'ooni',
    /\bcensor\w*|\binternet (shut ?down|blackout|outage|cut)s?\b|\bblocked (web)?sites?\b|\bshut ?downs? of the internet\b/g,
  ],
  ['volcanoes', /\bvolcan\w*|\beruptions?\b/g],
  ['launches', /\brockets? launch\w*|\blaunch(es)? (of )?rockets?\b|\bspace launch\w*/g],
  ['gdacs', /\b(natural )?disasters?( alerts?)?\b/g],
];
const ASKING = new Set(
  `a about across after all am an and any anything anyone are around as at be been being big biggest between by can cases claims could
  countries country current currently day days did do does down during everything find for from get give going had happen happened happening
  has have headlines how i if in info information into is it items its latest list many me month most much my named new newest news now of on
  or our over past please quick recent recently said say show situation so some something strong stronger strongest tell than that the their there
  these they this those to today up us update updates was week were what whats when where which who whom why will with world worldwide
  would year yesterday you active across hours last reports report stories story matter matters state status`.split(/\s+/),
);
const stem = w => (w.length > 5 ? w.replace(/(ings?|ed|es|s)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);
/**
 * Answers by matching and counting only. x: { items, state, off, fresh, first, since, countries }.
 * Gives { t: what it found, items: the items meant, gap: what could not be checked }, and never answers a different question than the one asked without saying so.
 */
export function analyst(q, x) {
  const s = fold(q).replace(/[’']/g, ''),
    now = Date.now(),
    lands = x.countries.find(q, { loose: true }),
    topic = TOPICS.find(([, re]) => s.match(re)),
    left = topic ? s.replace(topic[1], ' ') : s,
    // the words to look for: everything that is not a country, a topic or part of the question itself
    rest = [
      ...new Set(
        fold(lands.length ? x.countries.without(left) : left)
          .split(/[^\p{L}\p{N}]+/u)
          .filter(w => w.length > 2 && !ASKING.has(w)),
      ),
    ],
    lack = ids => {
      const g = gapText(x.state, x.off, ids);
      return g.length ? `Not complete. ${g.join(' ')}` : '';
    };
  if (!lands.length && !topic) {
    if (/\b(sources?|feeds?)\b/.test(s) && /\b(down|work\w*|answer\w*|fail\w*|broken|missing|offline|old)\b/.test(s)) {
      const g = gapText(x.state, x.off);
      return { t: g.length ? g.join('\n') : 'Every source answered.' };
    }
    if (/\bwhat(s| is| has)? (new|changed)\b|\bsince (i|my) (was|last)\b|\bnew since\b/.test(s))
      return x.first
        ? { t: 'This is your first visit, so there is nothing to compare with yet.' }
        : { t: `${plural(x.fresh.length, 'item')} arrived since ${when(x.since)}.`, items: x.fresh, gap: lack() };
    if (
      /\b(matters?|important|biggest|summary|summari[sz]e|overview|briefing|going on|happening)\b/.test(s) &&
      rest.every(w => /^(important|summary|overview|briefing|summari[sz]e)$/.test(w))
    )
      return {
        t: assess(x.items, x.state, x.off)
          .map(l => `${SURE[l[0]][0]}: ${l[1]}`)
          .join('\n'),
        gap: lack(),
      };
  }
  const days = /\b(today|24 hours)\b/.test(s) ? 1 : /\byesterday\b/.test(s) ? 2 : /\bweek\b/.test(s) ? 7 : 0,
    place = lands.length ? ` ${topic && topic[0] !== 'ransom' ? 'in' : 'on'} ${lands.map(the).join(' or ')}` : '',
    span = days ? ` in the last ${days === 1 ? '24 hours' : `${days} days`}` : '';
  let pool = x.items.filter(i => i.at <= now || i.feed === 'launches');
  if (days) pool = pool.filter(i => now - i.at < days * DAY);
  if (topic) pool = pool.filter(i => i.feed === topic[0]);
  if (lands.length) pool = pool.filter(i => i.cc.some(c => lands.includes(c)));
  const found = () => {
    if (!rest.length) {
      if (!topic && !lands.length) return null;
      if (!pool.length)
        return {
          t: `${topic ? `No entry under “${nameOf(topic[0])}”` : 'Nothing collected is'}${place}${span}.${topic && x.state[topic[0]]?.n != null ? ` The list has ${plural(x.state[topic[0]].n, 'entry', 'entries')} in all.` : ''}`,
        };
      if (topic?.[0] === 'quakes') {
        const l = pool.sort((a, b) => magOf(b) - magOf(a)),
          from = Math.min(...pool.map(i => i.at));
        return {
          t: `${plural(l.length, 'earthquake')} of M 4.5 or more${place} since ${when(from)}. The strongest first:`,
          items: l,
        };
      }
      if (topic?.[0] === 'ransom') {
        const by = countBy(pool, gangOf);
        return {
          t: `${plural(pool.length, 'claim')}${place} since ${when(Math.min(...pool.map(i => i.at)))}, most by ${by
            .slice(0, 4)
            .map(b => `${b[0]} (${b[1]})`)
            .join(', ')}. These are the gangs’ own claims.`,
          items: pool,
        };
      }
      return {
        t: `${plural(pool.length, 'item')}${topic ? ` under “${nameOf(topic[0])}”` : ''}${place}${span}, newest first:`,
        items: pool,
      };
    }
    const want = rest.map(stem),
      scored = pool
        .map(i => {
          const w = new Set(
            plainText(`${i.title} ${i.text || ''}`)
              .trim()
              .split(' ')
              .map(stem),
          );
          return [i, want.filter(k => w.has(k)).length];
        })
        .filter(r => r[1]),
      full = scored.filter(r => r[1] === want.length).map(r => r[0]),
      said = rest.map(w => `“${w}”`).join(rest.length > 2 ? ', ' : ' and ');
    if (full.length) return { t: `${plural(full.length, 'item')}${place}${span} with ${said}, newest first:`, items: full };
    if (scored.length)
      return {
        t: `No item${place}${span} has ${rest.length > 2 ? 'all of ' : ''}${said}. These have ${rest.length > 2 ? 'some' : 'one'} of the words:`,
        items: scored.sort((a, b) => b[1] - a[1] || b[0].at - a[0].at).map(r => r[0]),
      };
    return {
      t: `Nothing collected${place}${span} mentions ${said}.${lands.length && pool.length ? ` ${plural(pool.length, 'item')} on ${lands.map(the).join(' or ')} without it, newest first:` : ''}`,
      items: lands.length ? pool : [],
    };
  };
  const r = found();
  return r && { ...r, gap: lack(topic ? [topic[0]] : null) };
}
