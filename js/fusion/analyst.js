import { countBy } from '../core/charts.js';
import { day, fold, num, plural, when } from '../core/dom.js';
import { SURE, assess, gangOf, gapText, magOf, nameOf, outlets, reach } from './read.js';
import { stories } from './stories.js';
import { SUBJECTS, capitals, inOrder, searchItems, searchTerms, subjectsOf, tradeOf, wordsIn } from './words.js';
// The built-in analyst: answers by matching and counting what was collected. It costs nothing and sends nothing.

const DAY = 864e5,
  HOUR = 36e5;
const the = n =>
  /^(United|Netherlands|Philippines|Bahamas|Central African|Republic of|Solomon|Marshall|Cook|Falkland|Faroe|Cayman)/.test(n)
    ? 'the ' + n
    : n;
const APPS =
  /\b(whats ?app|telegram|signal|facebook|instagram|messenger|tik ?tok|you ?tube|twitter|wikipedia|internet archive|discord|snapchat|roblox|viber|we ?chat|vpns?|tor|linkedin|reddit|netflix|spotify|zoom|skype|starlink|google|bluesky|threads)\b/g;
const BLOCKED =
  /\b(block\w*|bann(ed|ing)|bans?|censor\w*|restrict\w*|shut\w*|cut off|unavailable|forbid\w*|forbidden|outlaw\w*)\b/g;
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
/* Everything that flies to space: with these words a "launch" can be no other kind of launch. */
const SPACE =
  /\b(rockets?|lift ?offs?|space(craft|flights?)?|satellites?|orbit(al)?|missions?|spacex|nasa|esa|jaxa|isro|ula|roscosmos|arianespace|blue origin|rocket lab|falcon|starship|starlink|ariane|soyuz|long march|electron|vulcan|new glenn|atlas|vega)\b/;
const LAUNCH = new RegExp(
  [
    '\\brockets?\\b|\\blift ?offs?\\b',
    '\\b(rockets?|space(craft)?|satellites?|orbital) launch\\w*',
    // "launch" on its own, when a time, a place or a plan stands in the question
    `\\blaunch(es|ed|ing)?\\b(?=.*\\b(next|upcoming|plan\\w*|schedul\\w*|due|expected|today|tonight|tomorrow|yesterday|weeks?|weekend|months?|years?|last|latest|previous|recent(ly)?|past|ago|space|orbit|satellites?|rockets?|from|in|by|${MONTHS.join('|')})\\b)`,
    `\\b(next|upcoming|planned|scheduled|last|latest|previous|most recent|first)\\b.{0,40}\\blaunch(es|ed)?\\b`,
    '\\blaunch(es|ed)?\\W*$|\\blaunch(es)? (news|dates?|calendar|list|schedule)\\b',
  ].join('|'),
  'g',
);
/* What a question can be about: id, the lists that hold it, the words that ask for it, and words that then say nothing more. */
const TOPICS = [
  [
    'launches',
    ['launches'],
    LAUNCH,
    'launch launches launched launching next upcoming plan plans planned scheduled schedule due expected soon space start starts lift flown flew fly past previous set fail failed fails failure failures success successful',
  ],
  [
    'quakes',
    ['quakes'],
    /\b(earth)?quakes?\b|\bseismic\w*|\btremors?\b/g,
    'magnitude above stronger felt shaking hit struck near',
  ],
  [
    'volcanoes',
    ['volcanoes'],
    /\bvolcan\w*|\berupt\w*|\blava\b|\bash clouds?\b/g,
    'erupting eruption eruptions activity unrest ash',
  ],
  [
    'who',
    ['who'],
    /\b(disease )?outbreaks?\b|\bdiseases?\b|\bepidemics?\b|\bpandemics?\b/g,
    'notice notices health disease diseases virus spreading',
  ],
  [
    'ransom',
    ['ransom'],
    /\bransomware\b|\bransom\b|\b(cyber|hacker|ransomware) gangs?\b|\bgangs?\b(?=.*\b(compan(y|ies)|firms?|hospitals?|business(es)?|banks?|schools?|victims?|data)\b)/g,
    'gang gangs victim victims company companies firm firms attack attacks attacked group groups claimed target targets targeted struck',
  ],
  [
    'hack',
    ['ransom', 'cyber'],
    /\bhack(s|ed|ers?|ing)?\b|\bcyber ?(attack(s|ed)?|security)\b|\bdata (breach|leak)(es|s)?\b|\bbreached\b/g,
    'gang gangs victim victims company companies firm firms business businesses attack attacks attacked group groups organisations organizations target targets targeted struck data',
  ],
  [
    'cut',
    ['outages', 'ooni'],
    /\binternet (is )?(shut ?down|blackout|outage|cut|down|off)s?\b|\bshut ?downs? of the internet\b|\boutages?\b/g,
    'internet network networks offline shutdown shutdowns blackout blackouts access online',
  ],
  [
    'ooni',
    ['ooni'],
    /\bcensor\w*|\b(blocked|banned) (web ?)?(sites?|apps?)\b|\b(web ?)?(sites?|apps?) (are |is )?(blocked|banned)\b/g,
    'internet website websites site sites app apps access social media block blocks blocked blocking banned bans ban',
  ],
  ['gdacs', ['gdacs'], /\b(natural )?disasters?( alerts?)?\b/g, 'alert alerts natural'],
];
/* The words every question is made of. None of them is ever something to look for. */
const ASKING = new Set(
  `a about above across after again against ago all almost alone along already also although always am among an and another any anybody anyone
  anything anywhere are around as at away back be because been before began being below besides best between beyond big biggest both but by
  can cannot cant case cases claims come comes coming could countries country current currently day days did didnt do does doesnt doing done
  dont down during each either else enough entry entries ever every everybody everyone everything everywhere exactly few find for from further
  get gets getting give given gives go goes going gone got had half happen happened happening happens has hasnt have havent having he
  headlines hear heard her here hers him his hit hits hour hours how however i id if ill im in info information instead into is isnt it item
  items its itself ive just keep kind know known last lately later latest least left less let lets like list listed lists little look lot
  main many may maybe me mean means might minute minutes moment month months more most much must my myself name named names near nearby
  neither never new newest newly news next no nobody none nor not nothing now of off often ok okay on once one ones only onto or other others
  our ours out over own past people perhaps place places please possible put quick quite rather really recent recently regarding report
  reports said same saw say says see seen shall she should show shown shows since situation so some somebody someone something sometimes
  somewhere soon start state status still stories story strong stronger strongest such sure take tell than thank thanks that the their them
  then there these they thing things think this those though through till time times to today together tomorrow tonight too top toward towards
  true two under until up update updates upon us use used using very via want wants was way we week weekend weeks well went were what
  whatever whats when whenever where wheres whether which while who whole whom whos whose why will with within without wont world
  worldwide would year years yesterday yet you your yours active matter matters`.split(/\s+/),
);
/* Asking what is new since the last visit, in the words people use for it. */
const AWAY =
    /\bsince (i|we)( last| have|ve| had)* (was|were|came|been|looked|checked|opened|visited)( last| away| gone| out| here| in| by| this)*|\bsince (my |our |the )?(last|previous) (visit|time|look|check)\b|\bwhile (i|we) (was|were) (away|gone|out|asleep|sleeping|offline)\b|\b(did|have|has|what) (i|we|ive) miss(ed)?\b|\bin the meantime\b/gi,
  CHANGED =
    /\bwhat(s| is| are| has| have| was)? (all )?(the )?(new|changed|changes)\b|\bwhat (did|has|have) .{0,12}\bchanged?\b|\b(any|some)(thing| ?one)? (new|changed|changes|updates)\b|\bhas anything changed\b|\bnew (since|items?|here)\b|\bshow( me)? .{0,12}\b(new|changes)\b/,
  /* Words that then say nothing more. */
  VISIT =
    /^(chang\w*|visit\w*|arriv\w*|check\w*|look\w*|open\w*|miss\w*|updates?|came|sleeping|asleep|offline|site|page|app|dashboard|highbrow|meantime|collected|added)$/;
/** Whether a question is about what has been and not about what comes. */
const PAST =
    /\b(was|were|did|had|has|have|been|happened|yesterday|last|latest|previous|past|recent(ly)?|ago|launched|flew|flown|so far)\b/,
  COMING = /\b(next|upcoming|coming|tomorrow|will|plan\w*|schedul\w*|expected|due|soon)\b/;

/** The time a question asks about: { days: how far, text, ahead: the day after today }. */
function spanOf(s) {
  const m = /\b(?:last|past|next) (\d+|two|three) (hour|day|week)s?\b/.exec(s);
  if (m) {
    const n = { two: 2, three: 3 }[m[1]] || +m[1];
    return { days: (n * { hour: 1, day: 24, week: 168 }[m[2]]) / 24, text: `${n} ${m[2]}${n > 1 ? 's' : ''}` };
  }
  if (/\btomorrow\b/.test(s)) return { days: 2, text: '2 days', tomorrow: true };
  if (/\b(today|tonight|24 hours)\b/.test(s)) return { days: 1, text: '24 hours' };
  if (/\byesterday\b/.test(s)) return { days: 2, text: '2 days', yesterday: true };
  if (/\bnext week\b/.test(s)) return { days: 14, text: '14 days' };
  if (/\bweek(end)?\b/.test(s)) return { days: 7, text: '7 days' };
  if (/\bmonth\b/.test(s)) return { days: 30, text: '30 days' };
  return null;
}
/** Whether an item is about a place inside a country: its text names it, or USGS wrote "Ridgecrest, CA". */
const atPlace = (i, p) =>
  p.names.some(n => wordsIn(i).text.includes(` ${n} `)) || (!!p.code && new RegExp(`, ${p.code}(?![\\p{L}])`, 'u').test(i.title));

/**
 * x: { items, back: old and small entries that only count when asked for, state, off, fresh, first, since, countries, told: stories }.
 * Gives { t: what it found, items: the items meant, gap: what could not be checked }, and never answers a different question than the
 * one asked without saying so. null: there was nothing to match in the question.
 * no: a topic that the question turned out not to be about.
 */
export function analyst(q, x, no = '') {
  const s = fold(q).replace(/[’']/g, ''),
    now = Date.now(),
    away = s.match(AWAY),
    changed = away || CHANGED.test(s),
    back = x.back || [],
    told = x.told || stories(x.items),
    places = x.countries.places(q),
    whole = x.countries.named(q).map(n => n.land),
    lands = [...new Set(places.length ? [...places.map(p => p.land), ...whole] : whole)],
    loud = q === q.toUpperCase() && q.trim().split(/\s+/).length > 2, // all in capitals: then capitals mean nothing
    apps = [...new Set(s.match(APPS) || [])],
    // an app and a word for blocking: that is a question about censorship, whichever way round it is asked
    banned = apps.length > 0 && !!s.match(BLOCKED);
  let topic = banned ? TOPICS.find(t => t[0] === 'ooni') : TOPICS.find(([id, , re]) => id !== no && s.match(re));
  // “Russia launches an attack” is no launch of that kind
  if (
    topic?.[0] === 'launches' &&
    /\b(missiles?|drones?|attacks?|strikes?|offensive|operations?|war|campaign|fired|firing|barrage|militants?|hamas|hezbollah|houthis?)\b/.test(
      s,
    )
  )
    topic = null;
  if (!topic && !loud && /\bWHO\b/.test(q)) topic = TOPICS.find(t => t[0] === 'who');
  const idle = new Set((topic?.[3] || '').split(' ')),
    // the words to look for: everything that is not a country, a topic or part of the question itself
    left = x.countries
      .without(q)
      .replace(/(?<=\p{L})['’](?=\p{L})/gu, '')
      .split(/[^\p{L}\p{N}.-]+/u)
      .map(w => w.replace(/^[.-]+|[.-]+$/g, '')),
    rest = [
      ...new Map(
        left
          .filter(w => {
            const k = fold(w);
            if (topic && k.replace(topic[2], '') !== k && !apps.includes(k)) return false;
            if (banned && k.replace(BLOCKED, '') !== k) return false;
            if (topic?.[0] === 'launches' && MONTHS.includes(k)) return false;
            if (changed && VISIT.test(k)) return false;
            if (!loud && capitals(w) && k !== 'who') return true;
            return (k.length > 2 || k === 'ai' || k === 'eu') && !ASKING.has(k) && !idle.has(k);
          })
          .map(w => [fold(w), w]),
      ).values(),
    ],
    lack = (ids, state = x.state) => {
      const g = gapText(state, x.off, ids);
      return g.length ? `Not complete. ${g.join(' ')}` : '';
    };
  if (!lands.length && !topic) {
    if (/\b(sources?|feeds?)\b/.test(s) && /\b(down|work\w*|answer\w*|fail\w*|broken|missing|offline|old)\b/.test(s)) {
      const g = gapText(x.state, x.off);
      return { t: g.length ? g.join('\n') : 'Every source answered.' };
    }
    if (changed && !rest.length)
      return x.first
        ? { t: 'This is your first visit, so there is nothing to compare with yet.' }
        : { t: `${plural(x.fresh.length, 'item')} arrived since ${when(x.since)}.`, items: inOrder(x.fresh, now), gap: lack() };
    if (
      /\b(matters?|important|biggest|top|main|summary|summari[sz]e|overview|brief|briefing|going on|happen(ing|ed|s)?|news)\b/.test(
        s,
      ) &&
      rest.every(w => /^(important|summary|overview|brief|briefing|summari[sz]e)$/i.test(w))
    )
      return {
        t: [
          /\byesterday\b/.test(s) && 'This is about the last three days. It does not tell single days apart.',
          ...assess(x.items, x.state, x.off, told).map(l => `${SURE[l[0]][0]}: ${l[1]}`),
        ]
          .filter(Boolean)
          .join('\n'),
        gap: lack(),
        all: true,
      };
  }
  if (!topic && !lands.length && !rest.length) return null;
  // “What changed in Ukraine since I was last here?”: the same question, asked of the new items only
  if (away && topic?.[0] !== 'launches') {
    const r = analyst(
      q.replace(/[’']/g, '').replace(AWAY, ' '),
      x.first
        ? x
        : { ...x, items: x.items.filter(i => x.fresh.includes(i)), back: back.filter(i => x.fresh.includes(i)), told: null },
    );
    return (
      r && {
        ...r,
        t: `${x.first ? 'This is your first visit, so this is everything collected and not only what is new.' : `Only what arrived since ${when(x.since)}.`}\n${r.t}`,
      }
    );
  }

  const span = spanOf(s),
    hacked = ['ransom', 'hack'].includes(topic?.[0]), // then “hospitals” are also the victims filed under healthcare
    said = rest
      .map(w => {
        const trade = hacked && tradeOf(w);
        return trade ? `“${w}” or in the line of business “${trade}”` : `“${w}”`;
      })
      .join(rest.length > 2 ? ', ' : ' and '),
    where = places.length ? places.map(p => p.said).join(' or ') : lands.map(the).join(' or '),
    at = where && ` ${topic && !hacked ? (topic[0] === 'launches' ? 'from' : 'in') : 'on'} ${where}`,
    ago = span ? ` in the last ${span.text}` : '',
    inLand = i => !lands.length || i.cc.some(c => lands.includes(c)),
    here = i =>
      places.length ? places.some(p => atPlace(i, p)) || (whole.length && i.cc.some(c => whole.includes(c))) : inLand(i),
    terms = searchTerms(rest.join(' '), null, { hacked }),
    // entries of the lists meant; the old ones too, as somebody who asks for a list wants all of it
    pool = [...x.items, ...back].filter(i => (!topic || topic[1].includes(i.feed)) && (topic || !i.back)),
    since = l => when(Math.min(...l.map(i => i.at))),
    done = r => r && { ...r, gap: lack(topic ? topic[1] : null) };

  /* ---- launches: the only list that looks ahead as well as back ---- */
  if (topic?.[0] === 'launches') {
    // that what has flown could not be read says nothing about what is planned, unless the question is about today
    const coming = r =>
        span?.days === 1
          ? done(r)
          : { ...r, gap: lack(['launches'], { ...x.state, launches: { ...x.state.launches, flown: true } }) },
      month = MONTHS.findIndex(m => new RegExp(`\\b${m}\\b`).test(s)),
      name = month < 0 ? '' : MONTHS[month][0].toUpperCase() + MONTHS[month].slice(1),
      up = i => i.at <= now && (i.at < now - HOUR || /success|failure/i.test(i.status || '')),
      plan = pool.filter(i => !up(i)).sort((a, b) => a.at - b.at),
      flown = pool.filter(up).sort((a, b) => b.at - a.at),
      lost = /\bfail/.test(s), // “Any failed launches?”
      fits = i => here(i) && terms.every(t => t.test(i)) && (!lost || /failure/i.test(i.status || '')),
      inMonth = i => month < 0 || new Date(i.at).getMonth() === month,
      with_ = rest.length ? ` with ${said}` : '',
      line = i =>
        `${i.title}, ${i.loose ? `around ${day(i.at)}, day not fixed yet` : when(i.at)}${/failure/i.test(i.status || '') ? `, ${i.status.toLowerCase()}` : ''}`,
      next = plan.find(i => fits(i) && inMonth(i)) || plan[0];
    // “What did Apple launch in China?” is about something else
    if (!SPACE.test(s) && rest.length && !pool.some(fits)) return analyst(q, x, 'launches');
    const back_ = (PAST.test(s) && !COMING.test(s)) || lost || /\bsuccess/.test(s);
    if (back_ || (month >= 0 && !COMING.test(s) && !plan.some(inMonth) && flown.some(inMonth))) {
      const ahead = next ? ` The next one planned: ${line(next)}.` : '';
      if (!flown.length)
        return coming({
          t: `${x.state.launches?.flown === false ? 'The list of launches that have flown could not be read' : 'The list only holds launches that are still planned'}, so I cannot say what has flown.${ahead}`,
          items: next ? [next] : [],
        });
      const today = new Date(now).setHours(0, 0, 0, 0),
        first = flown.at(-1).at, // as far back as the list goes
        fit = flown.filter(fits),
        l = fit.filter(i =>
          month >= 0
            ? inMonth(i)
            : span?.yesterday
              ? i.at < today && i.at >= new Date(now).setHours(-24, 0, 0, 0)
              : !span || i.at > now - span.days * DAY,
        ),
        time = month >= 0 ? ` in ${name}` : span?.yesterday ? ' yesterday' : span ? ` in the last ${span.text}` : '',
        what = lost ? 'failed launch' : 'launch',
        from = month >= 0 ? +new Date(new Date(first).getFullYear(), month, 1) : span ? now - span.days * DAY : 0,
        short = first > from ? ` The list goes back to ${day(first)} only.` : '';
      if (!l.length)
        return done({
          t: `No ${what}${at}${with_}${time || ` since ${day(first)}`}, as far as the list knows.${time && short}${fit.length ? ` The last one: ${line(fit[0])}.` : ''}${fits(next || { cc: [] }) ? ahead : ''}`,
          items: fit.slice(0, 5),
        });
      if (!time)
        return done({
          t: `The last ${what}${at}${with_}: ${line(l[0])}.${l.length > 1 ? ` ${plural(l.length, what, what + 'es')} since ${day(first)}, newest first:` : ''}`,
          items: l,
        });
      const bad = l.filter(i => /failure/i.test(i.status || '')).length;
      return done({
        t: `${plural(l.length, 'launch', 'launches')}${at}${with_}${time}, ${bad ? `${num(bad)} of them not a full success` : l.every(i => /success/i.test(i.status || '')) ? (l.length > 1 ? 'all successful' : 'successful') : 'newest first'}.${short}`,
        items: l,
      });
    }
    const l = plan.filter(i => fits(i) && inMonth(i)),
      start = new Date(now).setHours(24, 0, 0, 0),
      soon = span && l.filter(i => (span.tomorrow ? i.at >= start && i.at < start + DAY : i.at < now + span.days * DAY)),
      ahead = span?.tomorrow ? 'tomorrow' : span && `in the next ${span.text}`,
      just = span?.days === 1 ? flown.filter(i => fits(i) && now - i.at < DAY) : [],
      gone = just.length ? ` Flown in the last 24 hours: ${just.map(line).join('; ')}.` : '',
      to = plan.at(-1)?.at;
    if (!plan.length) return coming({ t: 'No planned launch is on the list.' });
    if (month >= 0) {
      // the list ends somewhere, and a month at its end is not complete
      const end = l.length && l.at(-1).at === to ? ` The list ends on ${day(to)}, so there can be more.` : '';
      return coming(
        l.length
          ? {
              t: `${plural(l.length, 'launch', 'launches')}${at}${with_} planned in ${name}, the soonest first.${end}`,
              items: l,
            }
          : {
              t: `No launch${at}${with_} in ${name} is on the list, which goes to ${day(to)}. The next one of all: ${line(plan[0])}.`,
              items: plan.slice(0, 1),
            },
      );
    }
    if (!l.length)
      return coming({
        t: `No planned launch${at}${with_} is on the list. The next one of all: ${line(plan[0])}.`,
        items: plan.slice(0, 1),
      });
    if (soon?.length)
      return coming({
        t: `${plural(soon.length, 'launch', 'launches')}${at}${with_} planned ${ahead}, the soonest first${gone ? `.${gone}` : ':'}`,
        items: [...soon, ...just],
      });
    if (soon)
      return coming({
        t: `No launch${at}${with_} is planned ${ahead}. The next one: ${line(l[0])}.${gone}`,
        items: [...l, ...just],
      });
    return coming({
      t: `The next launch${at}${with_}: ${line(l[0])}.${l.length > 1 ? ` ${plural(l.length, 'launch', 'launches')} on the list, the soonest first:` : ''}`,
      items: l,
    });
  }

  const inTime = i => i.at <= now && (!span || now - i.at < span.days * DAY),
    all = pool.filter(i => inTime(i) || (!topic && !span && i.feed === 'launches')),
    near = all.filter(here),
    list = topic && topic[1].map(id => `“${nameOf(id)}”`).join(' and '),
    // a count over a week is not complete when some papers only offer their last hours
    short = !topic && span?.days > 1 ? reach(outlets(x.state, x.off), span.days * 24, now).short : '',
    thin = short && short + '\n';

  /* ---- a place inside a country that no entry names: the country is another answer, and is called so ---- */
  const wider = l => {
    if (!places.length || l.length) return null;
    const c = [...new Set(places.map(p => p.land))],
      wide = all.filter(i => i.cc.some(k => c.includes(k)) && !i.back && terms.every(t => t.test(i)));
    return {
      t: `${topic ? `No entry under ${list}` : 'Nothing collected'} names ${where}${rest.length ? ` together with ${said}` : ''}${ago}.${wide.length ? ` For all of ${c.map(the).join(' and ')}: ${plural(wide.length, 'item')}, newest first:` : ''}`,
      items: inOrder(wide, now),
    };
  };

  /* ---- one list, no other words ---- */
  if (topic && !rest.length) {
    const id = topic[0];
    if (id === 'quakes') {
      const min = +(/\b(?:m|mag|magnitude|above|over|than)\s*(\d(?:\.\d)?)\b/.exec(s)?.[1] || 4.5),
        by = (a, b) => magOf(b) - magOf(a),
        big = near.filter(i => magOf(i) >= min).sort(by),
        small = near.filter(i => magOf(i) < min).sort(by);
      if (big.length)
        return done({
          t: `${plural(big.length, 'earthquake')} of M ${min} or more${at} since ${since(big)}. The strongest first:`,
          items: big,
        });
      return done({
        t: `No earthquake of M ${min} or more${at}${span ? ago : ' in the last 7 days'}.${lands.length && small.length ? ` ${plural(small.length, 'smaller one', 'smaller ones')}, the strongest first:` : all.length ? ` The list has ${plural(all.filter(i => !i.back).length, 'entry', 'entries')} in all.` : ''}`,
        items: lands.length ? small : [],
      });
    }
    if (!near.length)
      return done(
        wider(near)?.items?.length
          ? wider(near)
          : {
              t: `No entry under ${list}${at}${ago}.${pool.length && topic[1].some(k => x.state[k]?.n != null) ? ` The ${topic[1].length > 1 ? 'lists have' : 'list has'} ${plural(pool.length, 'entry', 'entries')} in all.` : ''}`,
            },
      );
    if (id === 'volcanoes') {
      const hot = i => /erupti/i.test(i.status || '') || (!i.status && /\berupt|\blava\b/i.test(i.text || '')),
        l = [...near].sort((a, b) => hot(b) - hot(a) || b.at - a.at),
        n = near.filter(hot).length;
      return done({
        t: `${plural(l.length, 'volcano', 'volcanoes')}${at} in the newest weekly report, ${n === l.length ? (n > 1 ? 'all of them' : 'it is') : n || 'none'} with eruptive activity:`,
        items: l,
      });
    }
    if (id === 'ransom') {
      const by = countBy(near, gangOf);
      return done({
        t: `${plural(near.length, 'claim')}${where && ` about victims in ${where}`} since ${since(near)}, ${by.length > 4 ? 'most ' : ''}by ${by
          .slice(0, 4)
          .map(b => `${b[0]} (${b[1]})`)
          .join(', ')}. These are the gangs’ own claims.`,
        items: inOrder(near, now),
      });
    }
    if (id === 'hack') {
      const n = near.filter(i => i.feed === 'ransom').length,
        m = near.length - n;
      return done({
        t: `${[n && `${plural(n, 'claim')} by ransomware gangs`, m && plural(m, 'security headline')].filter(Boolean).join(' and ')}${at}${ago}, newest first.${n ? ' What a gang claims is not confirmed.' : ''}`,
        items: inOrder(near, now),
      });
    }
    return done({
      t: `${old(near, id)}${plural(near.length, 'item')} under ${list}${at}${ago}, newest first:`,
      items: inOrder(near, now),
    });
  }
  /** Says so when a list has nothing recent, as an empty month in it does not mean that nothing happened. */
  function old(l, id) {
    if (!['ooni', 'cut'].includes(id)) return '';
    const newest = Math.max(...pool.filter(i => i.feed === 'ooni').map(i => i.at));
    return newest > 0 && now - newest > 90 * DAY
      ? `OONI writes about large cases only, and its newest report is from ${day(newest)}. A newer block can be missing here.\n`
      : '';
  }

  /* ---- a subject by its name: “What about the economy?” ---- */
  if (rest.length === 1 && !topic) {
    const w = fold(rest[0]),
      sub = SUBJECTS.find(
        ([id, name]) =>
          w === id ||
          w === id + 's' ||
          w === fold(name) ||
          (id === 'economy' && w === 'economic') ||
          (id === 'politics' && w === 'political') ||
          (id === 'conflict' && /^wars?$/.test(w)),
      );
    const l = sub && near.filter(i => i.kind === 'News' && subjectsOf(i).has(sub[0]));
    if (l?.length)
      return done({
        t: `${thin}${plural(l.length, 'headline')} on the subject “${sub[1]}”${at}${ago}, found by the words in them, newest first:`,
        items: inOrder(l, now),
      });
  }

  /* ---- a country or place, no other words ---- */
  if (!rest.length) {
    if (!near.length) return done(wider(near)) || done({ t: `Nothing collected is${at}${ago}.` });
    const g = told.find(
        g =>
          g.from.size > 1 &&
          (places.length ? g.heads.filter(here).length * 2 > g.heads.length : g.land.slice(0, 2).some(c => lands.includes(c))),
      ),
      ahead = near.filter(i => i.at > now).length;
    return done({
      t: `${g ? `Biggest story: “${g.lead.title}” (${g.lead.src}), ${plural(g.heads.length, 'headline')} from ${plural(g.from.size, 'news source')}.\n` : ''}${thin}${plural(near.length, 'item')}${at}${ago}, newest first${ahead && ahead < near.length ? ', what is only planned at the end' : ''}:`,
      items: inOrder(near, now),
    });
  }

  /* ---- words to look for ---- */
  const extra = banned ? x.items.filter(i => i.kind === 'News' && inTime(i) && here(i) && wordsIn(i).text.match(BLOCKED)) : [],
    r = searchItems([...near, ...extra], terms);
  if (r.all.length) {
    const l = inOrder(r.all, now);
    if (banned) {
      const n = l.filter(i => i.feed === 'ooni').length;
      return done({
        t: `${old(l, 'ooni')}${plural(n, 'censorship report')}${n < l.length ? ` and ${plural(l.length - n, 'headline')}` : ''}${at} with ${said}, newest first:`,
        items: l,
      });
    }
    return done({
      t: `${thin}${plural(l.length, 'item')}${topic ? ` under ${list}` : ''}${at}${ago} with ${said}, newest first${hacked && l.some(i => i.feed === 'ransom') ? '. What a gang claims is not confirmed' : ''}:`,
      items: l,
    });
  }
  // the lists meant do not have it, but another one may
  if (topic) {
    const other = inOrder(
      x.items.filter(
        i => !topic[1].includes(i.feed) && i.feed !== 'launches' && inTime(i) && here(i) && terms.every(t => t.test(i)),
      ),
      now,
    );
    if (other.length)
      return done({
        t: `No entry under ${list}${at}${ago} has ${said}. ${plural(other.length, 'item')} in the other lists:`,
        items: other,
      });
  } else {
    const older = back.filter(i => i.at <= now && (!span || inTime(i)) && here(i) && terms.every(t => t.test(i)));
    if (older.length)
      return done({
        t: `Nothing new${at} has ${said}. ${plural(older.length, 'older or smaller entry', 'older or smaller entries')}:`,
        items: inOrder(older, now),
      });
  }
  const w = wider(r.all);
  if (w?.items.length) return done(w);
  const some = (
    r.some.length || topic
      ? r
      : searchItems(
          back.filter(i => i.at <= now && here(i)),
          terms,
        )
  ).some.filter(i => i.feed !== 'launches');
  if (some.length)
    return done({
      t: `No item${at}${ago} has ${rest.length > 2 ? 'all of ' : ''}${said}. These have ${rest.length > 2 ? 'some' : 'one'} of the words:`,
      items: some,
    });
  const left_ = near.filter(i => !i.back);
  return done({
    t: `Nothing collected${topic ? ` under ${list}` : ''}${at}${ago} mentions ${said}.${lands.length && left_.length ? ` ${plural(left_.length, 'item')} on ${where} without it, newest first:` : ''}`,
    items: lands.length ? inOrder(left_, now) : [],
  });
}

/**
 * The items Claude needs for one question, at most max of them: those the built-in analyst found, or the biggest stories and the
 * alerts when the question is a general one. Sending everything would cost many times as much and answer nothing better.
 */
export function pickFor(q, x, max = 150) {
  const a = analyst(q, x),
    told = x.told || stories(x.items),
    out = new Set((a?.items || []).filter(i => i.at <= Date.now() || i.feed === 'launches').slice(0, max));
  if (!a || a.all || out.size < 15) {
    // the first headlines of each story, then what was measured
    for (const g of told.slice(0, 12))
      for (const i of [...g.ranked.slice(0, 5), ...g.items.filter(i => i.kind !== 'News').slice(0, 2)]) out.add(i);
    for (const i of x.items)
      if (['gdacs', 'who', 'outages'].includes(i.feed) || (i.feed === 'quakes' && magOf(i) >= 6)) out.add(i);
  }
  return [...out].slice(0, max);
}
