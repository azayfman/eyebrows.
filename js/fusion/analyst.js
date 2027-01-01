import { countBy } from '../core/charts.js';
import { day, fold, num, plural, when } from '../core/dom.js';
import { OLD, SURE, assess, gangOf, gapText, magOf, nameOf, outlets, reach } from './read.js';
import { stories } from './stories.js';
import { MONTHS, timeIn } from './when.js';
import {
  SUBJECTS,
  capitals,
  hasWord,
  inOrder,
  plainText,
  searchItems,
  searchTerms,
  subjectsOf,
  tradeOf,
  wordsIn,
} from './words.js';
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
/* Rockets and ships go by their names, so "When is the next Falcon 9?" is a question about launches as well. The number is part of the
   name: 9, V, 2.1b, Heavy. It is no day of a month. */
const ROCKETS = new RegExp(
    `\\b(falcon|starship|starliner|ariane|soyuz|long march|electron|neutron|vulcan|new glenn|new shepard|atlas(?=[ -]?v\\b)|vega|h3|pslv|gslv|lvm ?3|sslv|angara|proton(?=[ -]?m\\b)|kuaizhou|zhuque|tianlong|kinetica|ceres(?=[ -]?\\d)|smart dragon|gravity(?=[ -]?\\d)|firefly alpha|minotaur|antares|artemis|space launch system|sls|crew dragon|cargo dragon|shenzhou|tianzhou|cygnus|gaganyaan)(?:[ -]?(\\d{1,2}[a-z]?|heavy|v|c)(?! (?:of )?(?:${MONTHS.map(m => m.slice(0, 3)).join('|')}))\\b)?(?![\\p{L}\\d])`,
    'gu',
  ),
  // Who flies them, and as the list writes it. They have other news too, so they only count together with a word for flying
  FLYERS = {
    spacex: 0,
    starlink: 0,
    'blue origin': 0,
    'rocket lab': 0,
    arianespace: 0,
    roscosmos: 0,
    nasa: 'national aeronautics',
    ula: 'united launch alliance',
    isro: 'indian space research',
    jaxa: 'japan aerospace exploration',
    esa: 'european space agency',
  },
  FLYER = new RegExp(`\\b(${Object.keys(FLYERS).join('|')})\\b`, 'g'),
  FLY = /\b(fl(y|ies|ew|own|ying|ights?)|missions?|lifts? ?off|lifted ?off|(take|takes|took) ?off|(go|goes|going|went) up)\b/,
  ASKS_WHEN =
    /\b(next|when|upcoming|coming|last|latest|previous|first|soon|will|schedul\w*|plan(s|ned)?|due|expected|today|tonight|tomorrow|yesterday)\b/,
  // parts of rocket names that say nothing alone
  PLAIN = new Set('block heavy long march smart alpha rocket flight small maiden new launch vehicle space'.split(' '));
/* What a question can be about: id, the lists that hold it, the words that ask for it, and words that then say nothing more. */
const TOPICS = [
  [
    'launches',
    ['launches'],
    LAUNCH,
    'launch launches launched launching next upcoming plan plans planned scheduled schedule due expected soon space start starts lift flown flew fly flies flying flight flights mission missions past previous block set fail failed fails failure failures success successful',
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
    banned = apps.length > 0 && !!s.match(BLOCKED),
    rockets = [...s.matchAll(ROCKETS)].map(m => m[0]),
    flyers = s.match(FLYER) || [],
    // "Long March" is no month, and the 9 of "Falcon 9 in January" no day
    time = timeIn(s.replace(ROCKETS, ' rocket '), now),
    today = /24 hours$/.test(time?.back.text || ''),
    named = id => TOPICS.find(t => t[0] === id);
  let topic = banned ? named('ooni') : TOPICS.find(([id, , re]) => id !== no && s.match(re));
  if (!topic && !no && time && /\blaunch(es|ed|ing)?\b/.test(s)) topic = named('launches');
  // “Russia launches an attack” is no launch of that kind
  if (
    topic?.[0] === 'launches' &&
    /\b(missiles?|drones?|attacks?|strikes?|offensive|operations?|war|campaign|fired?|firing|barrage|militants?|hamas|hezbollah|houthis?)\b/.test(
      s,
    )
  )
    topic = null;
  if (!topic && !loud && /\bWHO\b/.test(q)) topic = named('who');
  const regions = x.countries.regions(q), // Latin America and others that are no country
    left = x.countries
      .without(q)
      .replace(/(?<=\p{L})['’](?=\p{L})/gu, '')
      .split(/[^\p{L}\p{N}.-]+/u)
      .map(w => w.replace(/^[.-]+|[.-]+$/g, '')),
    /** The words to look for: everything that is not a country, the topic, the time or part of the question itself. */
    toFind = (topic, dated) => {
      const idle = new Set((topic?.[3] || '').split(' ')),
        flies = topic?.[0] === 'launches',
        l = left.filter(w => {
          const k = fold(w);
          if (topic && k.replace(topic[2], '') !== k && !apps.includes(k)) return false;
          if (banned && k.replace(BLOCKED, '') !== k) return false;
          if (dated && time?.words.has(k)) return false;
          if (changed && VISIT.test(k)) return false;
          if (flies && [...rockets, ...flyers].some(n => n === k || n.split(/[ -]/).includes(k))) return false;
          if (!loud && capitals(w) && k !== 'who') return true;
          return (k.length > 2 || k === 'ai' || k === 'eu' || (!dated && time?.words.has(k))) && !ASKING.has(k) && !idle.has(k);
        });
      return [...new Map([...l, ...regions].map(w => [fold(w), w])).values()];
    };
  /** "next Starship flight", "When does Electron fly?": a rocket by its name, without the word launch. */
  const byRocket = () => {
    const flies = FLY.test(s) || flyers.some(f => s.includes(`next ${f}`));
    if (!flies && !time && !ASKS_WHEN.test(s)) return false;
    if (rockets.length || (flies && flyers.length)) {
      const l = toFind(named('launches'), true);
      // with other words, as in "last Falcon attack", only when a flight fits them all
      return !l.length || flies || x.items.some(i => i.feed === 'launches' && l.every(w => hasWord(i, w)));
    }
    // the list knows more rockets than this file
    const l = toFind(named('launches'), true).map(fold),
      list = x.items.filter(i => i.feed === 'launches');
    const all = i => l.every(w => hasWord(i, w)),
      next = /\b(next|when|upcoming)\b/.test(s);
    if (!l.length || !list.some(all)) return false;
    return (
      l.some(w => !PLAIN.has(w) && list.some(i => plainText(i.title.split('|')[0]).includes(` ${w} `))) ||
      // "next Galileo": what the rocket carries, when nothing else here has that name
      (next && list.some(i => i.at > now && all(i)) && !x.items.some(i => i.feed !== 'launches' && all(i)))
    );
  };
  const byName = !topic && !no && byRocket();
  if (byName) topic = named('launches');
  const hacked = ['ransom', 'hack'].includes(topic?.[0]), // then “hospitals” are also the victims filed under healthcare
    termsOf = l => [
      ...searchTerms(l.filter(w => !regions.includes(w)).join(' '), null, { hacked, within: [...x.items, ...back] }),
      // “South American” is also found as South America
      ...regions.map(say => ({ say, test: i => wordsIn(i).text.includes(' ' + fold(say).replace(/n?s?$/, '')) })),
    ],
    here = i =>
      places.length
        ? places.some(p => atPlace(i, p)) || (whole.length && i.cc.some(c => whole.includes(c)))
        : !lands.length || i.cc.some(c => lands.includes(c)),
    within = (i, p) => !p || (i.at >= p.from && i.at < p.to);
  let rest = toFind(topic, true),
    past = time?.back || null, // the time meant, in every list but the launches
    first_ = ''; // what has to be said before the answer
  if (past && topic?.[0] !== 'launches') {
    // "protests on 30 December" asks about a day, "the 2026 World Cup" has a name. What is there decides
    const as = toFind(topic, false);
    if (!topic && rest.length && as.length > rest.length) {
      const has = (l, p) => {
          const t = termsOf(l);
          return x.items.some(i => i.at <= now && within(i, p) && here(i) && t.every(t => t.test(i)));
        },
        name = has(as, null);
      if (name && ((time.year && !/\b(in|during|since|until|till|before|after|by) (19|20)\d\d\b/.test(s)) || !has(rest, past)))
        [rest, past] = [as, null];
    }
    // what is written about a year is often older than the year
    if (!topic && rest.length && past && time.year && past.to > now && !PAST.test(s)) {
      first_ = `Not only what was reported ${past.text}, as reports about that year can be older.\n`;
      past = null;
    }
    if (past?.from >= now) {
      first_ = `What comes is not collected here, except for rocket launches. This is what was reported so far.\n`;
      past = null;
    }
  }
  const lack = (ids, state = x.state) => {
      const g = gapText(state, x.off, ids);
      return g.length ? `Not complete. ${g.join(' ')}` : '';
    },
    // a count over some days is not complete when some papers only offer their last hours
    thinOf = p => {
      const short = p?.from && p.from < now - 25 * HOUR ? reach(outlets(x.state, x.off), (now - p.from) / HOUR, now).short : '';
      return short && short + '\n';
    };
  /** What several papers wrote about in a time, and only what they wrote then. */
  const storiesIn = p =>
    (p
      ? told.map(g => {
          const heads = g.heads.filter(i => within(i, p));
          return { ...g, heads, lead: g.ranked.find(i => within(i, p)), from: new Set(heads.map(i => i.src)) };
        })
      : told
    ).filter(g => g.lead && g.from.size > 1);
  /** “What happened on 30 December?”: no subject, only a time. */
  const ofTime = () => {
    const p = time.back;
    if (p.from >= now || (COMING.test(s) && !PAST.test(s))) {
      const r = analyst(`rocket launches ${q}`, x);
      return { ...r, t: `What comes is not collected here, except for rocket launches.\n${r.t}` };
    }
    const from = [...x.items, ...(p.from < now - OLD ? back.filter(i => i.back === 'old') : [])].filter(i => i.at <= now),
      l = from.filter(i => within(i, p)),
      big = storiesIn(p)
        .sort((a, b) => b.from.size - a.from.size || b.heads.length - a.heads.length)
        .slice(0, 3);
    if (!l.length)
      return {
        t: `Nothing collected here is from that time: ${p.text}.${from.length ? ` The oldest item is from ${day(Math.min(...from.map(i => i.at)))}.` : ''}`,
        gap: lack(),
      };
    return {
      t: `${big.map((g, i) => `${i ? '' : 'Biggest story: '}“${g.lead.title}” (${g.lead.src}), ${plural(g.heads.length, 'headline')} from ${plural(g.from.size, 'news source')}.\n`).join('')}${thinOf(p)}${plural(l.length, 'item')} ${p.text}, newest first:`,
      items: inOrder(l, now),
      gap: lack(),
    };
  };
  if (!lands.length && !topic) {
    if (/\b(sources?|feeds?)\b/.test(s) && /\b(down|work\w*|answer\w*|fail\w*|broken|missing|offline|old)\b/.test(s)) {
      const g = gapText(x.state, x.off);
      return { t: g.length ? g.join('\n') : 'Every source answered.' };
    }
    if (changed && !rest.length && (away || !time || today))
      return x.first
        ? { t: 'This is your first visit, so there is nothing to compare with yet.' }
        : { t: `${plural(x.fresh.length, 'item')} arrived since ${when(x.since)}.`, items: inOrder(x.fresh, now), gap: lack() };
    if (
      rest.every(w =>
        /^(important|summary|overview|brief|briefing|summari[sz]e|planned|expected|scheduled|due|coming|upcoming)$/i.test(w),
      )
    ) {
      if (time && !today) return ofTime();
      if (
        time ||
        /\b(matters?|important|biggest|top|main|summary|summari[sz]e|overview|brief|briefing|going on|happen(ing|ed|s)?|news)\b/.test(
          s,
        )
      )
        return {
          t: assess(x.items, x.state, x.off, told)
            .map(l => `${SURE[l[0]][0]}: ${l[1]}`)
            .join('\n'),
          gap: lack(),
          all: true,
        };
    }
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

  const terms = termsOf(rest),
    begins = terms.filter(t => t.begins).map(t => t.say),
    wordy = l => l.join(l.length > 2 ? ', ' : ' and '),
    said = wordy(
      rest.map(w => {
        const trade = hacked && tradeOf(w);
        return trade
          ? `“${w}” or in the line of business “${trade}”`
          : begins.includes(w)
            ? `a word that begins with “${w}”`
            : `“${w}”`;
      }),
    ),
    where = places.length ? places.map(p => p.said).join(' or ') : lands.map(the).join(' or '),
    at = where && ` ${topic && !hacked ? (topic[0] === 'launches' ? 'from' : 'in') : 'on'} ${where}`,
    ago = past ? ` ${past.text}` : '',
    // entries of the lists meant; the old ones too, as somebody who asks for a list wants all of it
    pool = [...x.items, ...back].filter(i =>
      topic ? topic[1].includes(i.feed) : !i.back || (i.back === 'old' && past?.from < now - OLD),
    ),
    since = l => when(Math.min(...l.map(i => i.at))),
    /** Says from when on a list has anything, when the question is about an earlier time. */
    goes = ((past && topic?.[0] !== 'launches' && topic?.[1]) || [])
      .map(id => [id, Math.min(...pool.filter(i => i.feed === id).map(i => i.at))])
      .filter(([, t]) => t < Infinity && t > past.from + DAY)
      .map(([id, t]) => `The list “${nameOf(id)}” goes back to ${day(t)} only.\n`)
      .join(''),
    done = r => r && { ...r, t: first_ + goes + r.t, gap: lack(topic ? topic[1] : null) };

  /* ---- launches: the only list that looks ahead as well as back ---- */
  if (topic?.[0] === 'launches') {
    // that what has flown could not be read says nothing about what is planned, unless the question is about today
    const coming = r =>
        today ? done(r) : { ...r, gap: lack(['launches'], { ...x.state, launches: { ...x.state.launches, flown: true } }) },
      up = i => i.at <= now && (i.at < now - HOUR || /success|failure/i.test(i.status || '')),
      plan = pool.filter(i => !up(i)).sort((a, b) => a.at - b.at),
      flown = pool.filter(up).sort((a, b) => b.at - a.at),
      names = [...new Set([...rockets, ...flyers])].map(n => {
        // Ariane 6 flies as 62 and 64, Long March 2 as 2C and 2D
        const k = plainText(n).trim(),
          re = new RegExp(` ${k.replace(/ ?(?=\d)/, ' ?')}${/^ariane \d$/.test(k) ? '\\d?' : /\d$/.test(k) ? '[a-z]?' : ''} `),
          inName = i => re.test(plainText(i.title)),
          inText = i => wordsIn(i).text.includes(` ${k} `) || (!!FLYERS[k] && wordsIn(i).text.includes(FLYERS[k]));
        return {
          say: new RegExp(n.replace(/[^\p{L}\d]/gu, '.'), 'i').exec(q)?.[0] || n,
          test: !(k in FLYERS) && pool.some(inName) ? inName : inText,
        };
      }),
      lost = /\bfail/.test(s), // “Any failed launches?”
      fits = i => here(i) && [...names, ...terms].every(t => t.test(i)) && (!lost || /failure/i.test(i.status || '')),
      with_ =
        names.length || rest.length ? ` with ${wordy([...names.map(n => `“${n.say}”`), ...(rest.length ? [said] : [])])}` : '',
      line = i =>
        `${i.title}, ${i.loose ? `${i.said || `around ${day(i.at)}`}, day not fixed yet` : i.said || when(i.at)}${/failure/i.test(i.status || '') ? `, ${i.status.toLowerCase()}` : ''}`,
      next = plan.find(fits) || plan[0];
    // “What did Apple launch in China?” is about something else
    if ((byName || !SPACE.test(s)) && rest.length && !pool.some(fits)) return analyst(q, x, 'launches');
    // ahead or back: what the question says, then which of the two lists knows that time
    const before = (PAST.test(s) && !COMING.test(s)) || lost || /\bsuccess/.test(s),
      knows = (l, p) => l.some(i => within(i, p)),
      p =
        time &&
        (before || (!today && !COMING.test(s) && !/\bthis\b/.test(s) && !knows(plan, time.ahead) && knows(flown, time.back))
          ? time.back
          : time.ahead);
    if (p && p.from < now ? before || p.to <= now : !p && before) {
      const ahead = next ? ` The next one planned: ${line(next)}.` : '';
      if (!flown.length)
        return coming({
          t: `${x.state.launches?.flown === false ? 'The list of launches that have flown could not be read' : 'The list only holds launches that are still planned'}, so I cannot say what has flown.${ahead}`,
          items: next ? [next] : [],
        });
      const first = flown.at(-1).at, // as far back as the list goes
        fit = flown.filter(fits),
        l = fit.filter(i => within(i, p)),
        what = lost ? 'failed launch' : 'launch',
        more = p?.to > now ? plan.filter(i => fits(i) && within(i, p)).length : 0,
        short = p && first > p.from ? ` The list goes back to ${day(first)} only.` : '';
      if (p?.to <= first)
        return done({
          t: `The list of launches that have flown goes back to ${day(first)} only, so I cannot say what flew ${p.text}.`,
        });
      if (!l.length)
        return done({
          t: `No ${what}${at}${with_}${p ? ` ${p.text}` : ` since ${day(first)}`}, as far as the list knows.${short}${fit.length ? ` The last one: ${line(fit[0])}.` : ''}${next && fits(next) ? ahead : ''}`,
          items: fit.slice(0, 5),
        });
      if (!p)
        return done({
          t: `The last ${what}${at}${with_}: ${line(l[0])}.${l.length > 1 ? ` ${plural(l.length, what, what + 'es')} since ${day(first)}, newest first:` : ''}`,
          items: l,
        });
      const bad = l.filter(i => /failure/i.test(i.status || '')).length;
      return done({
        t: `${plural(l.length, 'launch', 'launches')}${at}${with_} ${p.text}${p.to > now ? ' so far' : ''}, ${bad ? `${num(bad)} of them not a full success` : l.every(i => /success/i.test(i.status || '')) ? (l.length > 1 ? 'all successful' : 'successful') : 'newest first'}.${more ? ` ${num(more)} more planned in that time.` : ''}${short}`,
        items: l,
      });
    }
    if (!plan.length) return coming({ t: 'No planned launch is on the list.' });
    const all = plan.filter(fits),
      // a launch whose day is not fixed is no launch of a certain day or week
      days = p && p.to - p.from < 27 * DAY,
      l = all.filter(i => within(i, p) && !(days && i.loose)),
      loose = days ? all.filter(i => i.loose && within(i, p)) : [],
      just = p?.from <= now ? flown.filter(i => fits(i) && within(i, today ? time.back : p) && (!today || now - i.at < DAY)) : [],
      to = plan.at(-1).at,
      more = [
        loose.length &&
          ` ${l.length ? `${num(loose.length)} more` : plural(loose.length, 'launch', 'launches')} around then, day not fixed yet.`,
        just.length &&
          (today
            ? ` Flown in the last 24 hours: ${just.map(line).join('; ')}.`
            : ` Flown in that time so far: ${num(just.length)}.`),
        // the list ends somewhere, and a time beyond that is not complete
        p?.to > to && ` The list ends on ${day(to)}${l.length ? ', so there can be more' : ''}.`,
      ]
        .filter(Boolean)
        .join('');
    if (!all.length) {
      const last = flown.find(fits);
      return coming({
        t: `No planned launch${at}${with_} is on the list.${last ? ` The last one: ${line(last)}.` : ''} The next one of all: ${line(plan[0])}.`,
        items: [...(last ? [last] : []), plan[0]],
      });
    }
    if (!p)
      return coming({
        t: `The next launch${at}${with_}: ${line(l[0])}.${l.length > 1 ? ` ${plural(l.length, 'launch', 'launches')} on the list, the soonest first:` : ''}`,
        items: l,
      });
    return coming(
      l.length
        ? {
            t: `${plural(l.length, 'launch', 'launches')}${at}${with_} planned ${p.text}${l.length > 1 ? ', the soonest first' : ''}.${more}`,
            items: [...l, ...loose, ...just],
          }
        : {
            t: `No launch${at}${with_} is planned ${p.text}.${more} The next one: ${line(all[0])}.`,
            items: [...new Set([...loose, ...all, ...just])],
          },
    );
  }

  const inTime = i => i.at <= now && within(i, past),
    all = pool.filter(i => inTime(i) || (!topic && !past && i.feed === 'launches')),
    near = all.filter(here),
    list = topic && topic[1].map(id => `“${nameOf(id)}”`).join(' and '),
    thin = topic ? '' : thinOf(past);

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
          t: `${plural(big.length, 'earthquake')} of M ${min} or more${at}${ago || ` since ${since(big)}`}. The strongest first:`,
          items: big,
        });
      return done({
        t: `No earthquake of M ${min} or more${at}${ago || ' in the last 7 days'}.${lands.length && small.length ? ` ${plural(small.length, 'smaller one', 'smaller ones')}, the strongest first:` : all.length ? ` The list has ${plural(all.filter(i => !i.back).length, 'entry', 'entries')} in all.` : ''}`,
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
        t: `${plural(near.length, 'claim')}${where && ` about victims in ${where}`}${ago || ` since ${since(near)}`}, ${by.length > 4 ? 'most ' : ''}by ${by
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
    const g = storiesIn(past).find(g =>
        places.length ? g.heads.filter(here).length * 2 > g.heads.length : g.land.slice(0, 2).some(c => lands.includes(c)),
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
    const older = back.filter(i => inTime(i) && here(i) && terms.every(t => t.test(i)));
    if (older.length)
      return done({
        t: `Nothing new${at} has ${said}. ${plural(older.length, 'older or smaller entry', 'older or smaller entries')}:`,
        items: inOrder(older, now),
      });
  }
  const w = wider(r.all);
  if (w?.items.length) return done(w);
  const ever = past && pool.filter(i => i.at <= now && here(i) && terms.every(t => t.test(i)));
  if (ever?.length)
    return done({
      t: `Nothing collected${topic ? ` under ${list}` : ''}${at}${ago} mentions ${said}. ${plural(ever.length, 'item')} from other days, newest first:`,
      items: inOrder(ever, now),
    });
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
