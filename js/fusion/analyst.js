import { countBy } from '../core/charts.js';
import { day, fold, plural, when } from '../core/dom.js';
import { OLD, SURE, assess, gangOf, gapText, magOf, nameOf, outlets, reach } from './read.js';
import { stories } from './stories.js';
import { COMING, IDLE, LAUNCH, PAST, byRocket, canBe, launches, namesIn } from './launches.js';
import { strength } from './parts.js';
import { timeIn } from './when.js';
import { broad, atPlace, inArea, leftOut } from './without.js';
import { SUBJECTS, capitals, inFull, inOrder, searchItems, searchTerms, spoken, subjectsOf, tradeOf, wordsIn } from './words.js';
// The built-in analyst: answers by matching and counting what was collected. It costs nothing and sends nothing.

const DAY = 864e5,
  HOUR = 36e5,
  STRONG = 4.5; // earthquakes from here on are listed for the whole world
const the = n =>
  /^(United|Netherlands|Philippines|Bahamas|Central African|Republic of|Solomon|Marshall|Cook|Falkland|Faroe|Cayman)/.test(n)
    ? 'the ' + n
    : n;
const APPS =
  /\b(whats ?app|telegram|signal|facebook|instagram|messenger|tik ?tok|you ?tube|twitter|wikipedia|internet archive|discord|snapchat|roblox|viber|we ?chat|vpns?|tor|linkedin|reddit|netflix|spotify|zoom|skype|starlink|google|bluesky|threads)\b/g;
const BLOCKED =
  /\b(block\w*|bann(ed|ing)|bans?|censor\w*|restrict\w*|shut\w*|cut off|unavailable|forbid\w*|forbidden|outlaw\w*)\b/g;
/* What a question can be about: id, the lists that hold it, the words that ask for it, and words that then say nothing more. */
const TOPICS = [
  ['launches', ['launches'], LAUNCH, IDLE],
  [
    'quakes',
    ['quakes'],
    /\b(earth)?quakes?\b|\bseismic\w*|\btremors?\b/g,
    'activity magnitude strength richter above stronger largest biggest major greatest powerful highest severest felt shaking hit struck near',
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
/* What the two lists of a topic hold, for saying which of it is not known. */
const IN_LIST = { outages: 'outages', ooni: 'blocked sites and apps', ransom: 'claims by gangs', cyber: 'security headlines' };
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
  worldwide would year years yesterday yet you your yours active matter matters arent asking curious gonna gotta hello hey hi wanna interested isnt shouldnt couldnt wouldnt wasnt
  werent wonder wondering thatll therell itll youre theyre youll theyll youve theyve weve`.split(/\s+/),
);
/* Asking what is new since the last visit, in the words people use for it. */
const AWAY =
    /\bsince (i|we)( last| have|ve| had)* (was|were|came|been|looked|checked|opened|visited)( last| away| gone| out| here| in| by| this)*|\bsince (my |our |the )?(last|previous) (visit|time|look|check)\b|\bwhile (i|we) (was|were) (away|gone|out|asleep|sleeping|offline)\b|\b(did|have|has|what) (i|we|ive) miss(ed)?\b|\bin the meantime\b/gi,
  CHANGED =
    /\bwhat(s| is| are| has| have| was)? (all )?(the )?(new|changed|changes)\b|\bwhat (did|has|have) .{0,12}\bchanged?\b|\b(any|some)(thing| ?one)? (new|changed|changes|updates)\b|\bhas anything changed\b|\bnew (since|items?|here)\b|\bshow( me)? .{0,12}\b(new|changes)\b/,
  /* Words that then say nothing more. */
  VISIT =
    /^(chang\w*|visit\w*|arriv\w*|check\w*|look\w*|open\w*|miss\w*|updates?|came|sleeping|asleep|offline|site|page|app|dashboard|highbrow|meantime|collected|added)$/;
/** Rockets are fired at Ukraine and not launched from there: the words after "at", "into" or "against" begin with a country. */
const aimed = (s, countries) => {
  const to = /\b(?:rockets?|launch\w*)\b.*?\b(?:at|into|against|towards?) (?:the )?(.+)/.exec(s)?.[1];
  // at Haifa or Tel Aviv, but in Florida they start
  const there = to ? [...countries.named(to), ...(/\brockets?\b/.test(s) ? countries.places(to).filter(p => !p.code) : [])] : [];
  return there.some(c => to.startsWith(c.said)) && !/\bspace ?(port|center|centre|base)\b/.test(to);
};
const FAR =
  /(?<![\p{L}\d.,])(?:(?:under|over|above|below|within|(?:more|less|deeper|closer|further|farther) than|at) )?\d+(?:[.,]\d+)? ?(?:km|kilomet\p{L}*|miles?|met(?:re|er)s?)(?![\p{L}\d])(?: (?:deep|away|depth|from|of|around)(?!\p{L}))?/iu;
const PIECES = t => t.split(/[^\p{L}\p{N}.-]+/u).map(w => w.replace(/^[.-]+|[.-]+$/g, ''));
/** After something was left out, "no launch" and "the next one of all" only go for the others. none: there was none before, either. */
const others = (t, none) =>
  (none ? t : t.replace(/^No (?=(?:planned |failed )?(?:launch|earthquake|item|entry|claim)(?! on the list has))/gm, 'No other '))
    .replace(/^Nothing (?=collected|new )/gm, 'Nothing else ')
    .replace(/The (next|last) one(?: of all| planned)?(?=:)/g, 'The $1 of the others')
    .replace(/The (strongest|weakest) on the list(?=:)/g, 'The $1 of the others')
    .replace(/(\d) (entry|entries) in all/g, '$1 other $2');
const NOTHING = new Set(IDLE),
  /** A word that names nothing, for what a question wants to leave out. */
  plain = w => !capitals(w) && (ASKING.has(fold(w)) || NOTHING.has(fold(w))),
  /** The topic a few words stand for, when they say nothing else: "earthquakes", "rocket launches". */
  topicOf = text => TOPICS.find(([, , re]) => fold(text).match(re) && !/[a-z]/.test(fold(text).replace(re, '')));
const SEA = /\b(?:oceans?|seas?|gulf|pacific|atlantic|arctic|antarctic|caribbean|mediterranean|baltic)\b/i;
/* ---- "us" and "usa" as they are typed on a phone ---- */
const ABOUT_US =
  '(?:rockets?|space|satellites?|launch\\w*|(?:earth)?quakes?|volcano\\w*|outages?|outbreaks?|ransomware|victims?|hospitals?|compan(?:y|ies)|firms?|banks?|sanctions|tariffs|strikes?|troops|army|military|navy|president|government|election\\w*|economy|politics|news|citizens|dollar|senate|congress|supreme court)';
/** Writes the United States in capitals where small letters mean them: in "usa" always, in "us" by the words next to it. */
function america(q, countries) {
  const land = s => countries.named(s).length > 0;
  // a phone writes the first letter as a capital
  q = q.replace(/^Us(?= )/, 'us');
  return q
    .replace(/(?<![\p{L}\p{N}.])(?:usa|u\.s\.a\.?|u\.s\.)(?![\p{L}\p{N}])/giu, s => s.toUpperCase())
    .replace(/(?<![\p{L}\p{N}'.])us(?![\p{L}\p{N}'])/gu, (us, at) => {
      const before = q.slice(0, at),
        behind = q.slice(at + 2),
        // "tell us", "between us and them"
        we =
          /\b(?:let|lets|tell|tells|told|show|shows|give|gives|gave|help|helps|send|bring|remind|for|to|of|at|on|with|all|both) $/i.test(
            before,
          ),
        next = /^ (?:(or|vs\.?|versus|than|and|,) |, )?(?:the )?((?:[\p{L}]+ ?){1,3})/u.exec(behind),
        last = /((?:[\p{L}]+ ){0,2}[\p{L}]+),? (?:(or|vs\.?|versus|than|and) )?$/u.exec(before),
        first = next?.[2].trim().split(' ') || [],
        ahead = [1, 2, 3].some(n => first.length >= n && land(first.slice(0, n).join(' ')) && countries.without(first.slice(0, n).join(' ')).trim() === ''), // prettier-ignore
        ends = last?.[1].trim().split(' ') || [],
        behind_ = [1, 2, 3].some(n => ends.length >= n && countries.without(ends.slice(-n).join(' ')).trim() === '');
      if (/\bthe $/i.test(before)) return 'US';
      if (ahead && (next[1] ? next[1] !== 'and' || !we : !we)) return 'US';
      if (behind_ && (last[2] ? last[2] !== 'and' || !we : !we) && (last[2] || /^(?: launch\w*| rockets?|\W*$)/.test(behind)))
        return 'US';
      if (/\b(?:outside|anywhere but|everywhere but|except|excluding|without|in|from|non-) ?$/i.test(before) && /^(?:[?!.,]| (?:and|or|in|on|this|last|next|since|after|before|above|over)\b|$)/.test(behind)) return 'US'; // prettier-ignore
      if (!we && new RegExp(`^ (?:${ABOUT_US})\\b`).test(behind)) return 'US';
      return us;
    });
}

/**
 * x: { items, back: old and small entries that only count when asked for, state, off, fresh, first, since, countries, told: stories }.
 * Gives { t: what it found, items: the items meant, gap: what could not be checked }, and never answers a different question than the
 * one asked without saying so. null: there was nothing to match in the question.
 * no: a topic that the question turned out not to be about. x.cut: what it wants to leave out has been taken away already, x.whole: every
 * item there was before that, x.power: how strong its earthquakes have to be, when that was read already.
 */
export function analyst(q, x, no = '') {
  q = america(spoken(q, x.countries.whole).replace(/(?<!\p{L})w\/o(?!\p{L})/giu, 'without'), x.countries);
  // no list here says how deep or how far away something is
  const far = /quake|volcan|seismic|tremor/i.test(q) ? FAR.exec(q)?.[0].trim() : '',
    unused = far ? `I could not use “${far.replace(/ (from|of|around)$/, '')}”, so I left it out.\n` : '';
  if (far) q = q.replace(far, ' ');
  // "above 6.5" is read first and taken out, so that the number is no word to look for and no date
  const asked = q,
    power = x.power || (fold(q).match(LAUNCH) ? null : strength(q)),
    now = Date.now();
  if (power && !x.power) q = power.left;
  /* ---- what the question wants to leave out is taken away first, and then the rest of it is asked ---- */
  if (!x.cut) {
    const whole = [...x.items, ...(x.back || [])];
    for (const flights of !no &&
    (fold(q).match(LAUNCH) || namesIn(q).all.length || /\b(fl(y|ies|ying|ights?|own)|missions?)\b/i.test(q))
      ? [true, false]
      : [false]) {
      const o = leftOut(q, x, { all: whole, flights, plain, topicOf, now });
      if (!o) continue;
      const keep = l => (l || []).filter(i => !o.out.some(p => p.test(i))),
        less = { ...x, items: keep(x.items), back: keep(x.back), fresh: keep(x.fresh), told: null, whole, cut: true, power },
        r = analyst(o.q, less, no) || ((!o.q || broad(o.q)) && analyst('What is in the news?', less, no));
      // "without water" only counts for launches, and this is a question about something else
      if (!r || (flights && o.loose && r.of !== 'launches')) {
        // and when the rest of it is no launch to space, all of it is none
        if (r && fold(o.q).match(LAUNCH)) no = 'launches';
        continue;
      }
      // only what stands on the list that the answer is about can be left out of it, and of the launches only those that were asked for
      const flew = r.of === 'launches',
        list = whole.filter(i => (flew ? i.feed === 'launches' : !r.feeds || r.feeds.includes(i.feed))),
        all = flew ? analyst(o.q, { ...less, items: x.items, back: x.back }, no) : null,
        asked = all?.of === 'launches' ? all.asked || all.items || [] : [],
        own = asked.length ? asked : list,
        said = (l, and = 'and') =>
          l
            .map(p => `“${p.said}”`)
            .join(', ')
            .replace(/, (?=“[^”]*”$)/, ` ${and} `),
        hits = o.out.filter(p => own.some(p.test)),
        // an ocean is on no list, so an entry only counts for it when it has the word
        sea = o.out.filter(p => p.kind === 'region' || SEA.test(p.said)),
        rest = o.out.filter(p => !hits.includes(p) && !sea.includes(p)),
        // on the list, but not among those asked for: "launches next week except Tuesday", and none is on that day
        apart = rest.filter(p => own !== list && list.some(p.test)),
        none = rest.filter(p => !apart.includes(p)),
        unnamed = sea.filter(p => !hits.includes(p)),
        gone = flew || r.feeds ? hits : o.out.filter(p => !unnamed.includes(p)),
        n = own.filter(i => hits.some(p => p.test(i))).length,
        note = [
          gone.length && `Left out, as you asked: ${said(gone)}${own !== list ? `, ${plural(n, 'launch', 'launches')}` : ''}.`,
          apart.length && `None of the launches asked for fits ${said(apart, 'or')}, so there was nothing to leave out${hits.length ? ' for that' : ''}.`, // prettier-ignore
          none.length &&
            (flew || r.feeds
              ? `${flew ? 'No launch' : 'Nothing'} on ${flew ? 'the' : 'this'} list fits ${said(none, 'or')}, so there was nothing to leave out${hits.length ? ' for that' : ''}.`
              : `Nothing collected here fits ${said(none, 'or')} anyway.`),
          o.lost.length && `I could not use ${said(o.lost)}.`,
          unnamed.length && `No entry names ${said(unnamed, 'or')}, so I could not leave that out.`,
          sea.length > unnamed.length && `For ${said(sea.filter(p => hits.includes(p)))} I can only go by the words in an entry.`,
        ].filter(Boolean);
      return { ...r, t: `${unused}${note.join(' ')}\n${hits.length ? others(r.t, flew && own === list) : r.t}` };
    }
  }
  const s = fold(inFull(q)),
    given = no;
  // “Russia launches an attack” and “the launch of an app” are no launches to space, and are not looked for among them
  if (!no && !canBe(s, aimed(s, x.countries))) no = 'launches';
  if (no && s.match(LAUNCH)) {
    const others = (l = []) => l.filter(i => i.feed !== 'launches');
    x = { ...x, items: others(x.items), back: others(x.back) };
  }
  const away = s.match(AWAY),
    changed = away || CHANGED.test(s),
    back = x.back || [],
    told = () => (x.told ||= stories(x.items)),
    places = x.countries.places(q),
    whole = x.countries.named(q).map(n => n.land),
    lands = [...new Set(places.length ? [...places.map(p => p.land), ...whole] : whole)],
    loud = q === q.toUpperCase() && q.trim().split(/\s+/).length > 2, // all in capitals: then capitals mean nothing
    apps = [...new Set(s.match(APPS) || [])],
    // an app and a word for blocking: that is a question about censorship, whichever way round it is asked
    banned = apps.length > 0 && !!s.match(BLOCKED),
    names = namesIn(inFull(q)),
    // "Long March" is no month, and the 9 of "Falcon 9 in January" no day. "How many a week?" asks for no certain week
    time = timeIn(
      fold(names.left)
        .replace(/\b(per|each|every) (day|week|month|year)\b/g, ' ')
        .replace(/(\bhow (?:many|often)\b.*)\ba (day|week|month|year)\b(?! (?:ago|from|later|before))/g, '$1')
        .replace(/\b(launch\w*|rockets?|flights?) (of|in) the (?=(week|month|year)\b)/g, '$1 $2 this '),
      now,
    ),
    today = /24 hours$/.test(time?.back.text || ''),
    named = id => TOPICS.find(t => t[0] === id);
  let topic = banned
    ? named('ooni')
    : TOPICS.find(([id, , re]) => id !== no && (id === 'launches' ? fold(names.left) : s).match(re));
  if (!topic && !loud && /\bWHO\b/.test(q)) topic = named('who');
  if (!topic && power) topic = named('quakes');
  let regions = x.countries.regions(q); // Latin America and others that are no country
  const split = PIECES,
    // "so far this year": neither word is one to look for, but "far right" is
    whole_ = inFull(x.countries.without(q)).replace(/\b(so far|thus far|to date|(up |un)?till? now|up to now)\b/gi, ' ');
  let bare = whole_,
    left = split(bare);
  const /** The words to look for: everything that is not a country, the topic, the time or part of the question itself. */
    toFind = (topic, dated) => {
      const idle = new Set([topic?.[3] || ''].flat().flatMap(w => w.split(' '))),
        // the names of rockets are kept apart
        l = (topic?.[0] === 'launches' ? split(namesIn(bare).left) : left).filter(w => {
          const k = fold(w);
          if (topic && k.replace(topic[2], '') !== k && !apps.includes(k)) return false;
          if (topic?.[0] === 'launches' && /^\d+(st|nd|rd|th)$/.test(k)) return false; // the 2nd launch of the year
          if (banned && k.replace(BLOCKED, '') !== k) return false;
          if (dated && k.split(/[.-]/).every(w => time?.words.has(w))) return false;
          if (changed && VISIT.test(k)) return false;
          if (!loud && capitals(w) && k !== 'who') return true;
          return (
            (k.length > 2 || /^(ai|[3-9]g)$/.test(k) || k === 'eu' || (!dated && time?.words.has(k))) &&
            !ASKING.has(k) &&
            !idle.has(k)
          );
        });
      return [...new Map([...l, ...regions].map(w => [fold(w), w])).values()];
    };
  // "next Starship flight", "When does Electron fly?": a rocket by its name, without the word launch
  const byName =
    !topic && !no && byRocket(s, { names, words: () => toFind(named('launches'), true).map(fold), time, items: x.items, now });
  if (byName) topic = named('launches');
  // "earthquakes in Europe" are those in its countries. In the news "European Commission" is a name like any other
  const areas = topic ? x.countries.areas(q) : [],
    somewhere = lands.length + areas.length > 0;
  if (areas.length) {
    regions = regions.filter(r => !areas.some(a => a.said === r));
    bare = areas.reduce((t, a) => t.replace(a.said, ' '), bare);
    left = split(bare);
  }
  // "Which rockets have not launched yet?": those that are planned. "Iran has not launched missiles" is asked as it stands
  if ((!topic || topic[0] === 'launches') && !x.planned) {
    const never =
        /(?<!^(?:has|have|had|did|is|are|was|were|why)\b.*)(?<![\p{L}\d])(?:(?:that|which|have|has|are|were) )*(?:not|never)(?: been| yet)*(?: launched| flown)(?: yet)?(?![\p{L}\d])/iu,
      r =
        never.test(q) &&
        (/\byet\b/i.test(q) || /\b(compan(?:y|ies)|rockets?|launches|flights?|missions?|satellites?|spacecraft)\b/i.test(q)) &&
        analyst(
          q.replace(never, said => (/launch|rocket|flight/i.test(q.replace(said, '')) ? ' planned ' : ' planned launches ')),
          { ...x, cut: true, planned: true },
          given,
        );
    if (r?.of === 'launches') return r;
  }
  const hacked = ['ransom', 'hack'].includes(topic?.[0]), // then “hospitals” are also the victims filed under healthcare
    termsOf = (l, within = [...x.items, ...back]) => [
      ...searchTerms(
        l
          .filter(w => !regions.includes(w))
          .map(w => (/ /.test(w) ? `“${w}”` : w))
          .join(' '),
        null,
        { hacked, within },
      ),
      // “South American” is also found as South America
      ...regions.map(say => ({ say, test: i => wordsIn(i).text.includes(' ' + fold(say).replace(/n?s?$/, '')) })),
    ],
    here = i => areas.some(a => inArea(i, a, x.countries)) || (!lands.length && areas.length > 0 ? false : inLand(i)),
    inLand = i =>
      places.length
        ? places.some(p => atPlace(i, p)) || (whole.length && i.cc.some(c => whole.includes(c)))
        : !lands.length || i.cc.some(c => lands.includes(c)),
    within = (i, p) => !p || (i.at >= p.from && i.at < p.to);
  const lack = (ids, state = x.state) => {
      const g = gapText(state, x.off, ids);
      return g.length ? `Not complete. ${g.join(' ')}` : '';
    },
    big = w => (w === w.toLowerCase() ? w.replace(/(?<![\p{L}'.])\p{L}(?!f )/gu, c => c.toUpperCase()) : w), // as typed on a phone
    where = [
      ...(places.length ? places.map(p => big(p.said)) : lands.map(the)),
      ...areas.map(a => a.name.replace(/^(?=Middle|Caribbean|Balkans|European|Americas)/, 'the ')),
    ].join(' or ');
  if (topic?.[0] === 'launches') {
    // the only list that looks ahead as well as back, so it has its own ways
    const rest = toFind(topic, true),
      /* Figures that were no date, no part of a name and no number of launches: they are named, and not dropped without a word. */
      plainLeft = namesIn(bare).left,
      figures = [...plainLeft.matchAll(/(?<![\p{L}\d.,/:-])\d[\d.,/:-]*(?![\p{L}\d])/gu)]
        .map(m => [m[0].replace(/[.,/:-]+$/, ''), m.index])
        .filter(
          ([w, at]) =>
            !rest.includes(w) &&
            !w.split(/\D+/).every(d => time?.words.has(d)) &&
            (/[./:]/.test(w) ||
              /\b(on|by|before|after|since|until|till|from|between|to|at)( the)? $/i.test(plainLeft.slice(0, at))),
        )
        .map(([w]) => `“${w}”`),
      sides = [
        ...places.map(p => ({ said: p.said, say: big(p.said), test: i => atPlace(i, p) })),
        ...x.countries.named(q).map(n => ({ said: n.said, say: the(n.land), test: i => i.cc.includes(n.land) })),
        ...areas.map(a => ({ said: a.said, say: a.name, test: i => inArea(i, a, x.countries) })),
      ],
      on = { s, q, x, now, names, rest, figures, sides, terms: termsOf, byName, time, today, here, lack },
      r = launches({ ...on, at: where && ` from ${where}` });
    if (r) return { ...r, of: 'launches' };
    // “What did Apple launch in China?” is about something else
    const other = analyst(q, x, 'launches');
    return other && !other.items?.length && /^Nothing collected/m.test(other.t)
      ? { ...other, t: `${other.t} The list of rocket launches does not have it either.` }
      : other;
  }
  // “Uganda launches oil exports”: what is launched matters, and few reports on it have the word “launch” as well
  if (no === 'launches' && left.some(w => /^launch/i.test(w))) {
    const all = left,
      l = termsOf(toFind(topic, true));
    if (!x.items.some(i => here(i) && l.every(t => t.test(i)))) {
      left = left
        .filter(w => !/^(launch\w*|dates?|upcoming)$/i.test(w))
        // “Switch 2” is the name, and not “switch”
        .flatMap((w, i, l) =>
          /^\d\d?$/.test(w) ? [] : /^\d\d?$/.test(l[i + 1]) && toFind(topic, true).includes(w) ? `${w} ${l[i + 1]}` : w,
        );
      if (!topic && !toFind(topic, true).length) left = all;
    }
  }
  let rest = toFind(topic, true),
    past = time?.back || null, // the time meant
    first_ = ''; // what has to be said before the answer
  if (past) {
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
  // a count over some days is not complete when some papers only offer their last hours
  const thinOf = p => {
    // "before Christmas" has no beginning: there the day before it says enough
    const from = p && (p.from || p.to - DAY),
      short = p && from < now - 25 * HOUR ? reach(outlets(x.state, x.off), (now - from) / HOUR, now).short : '';
    return short && short + '\n';
  };
  /** What several papers wrote about in a time, and only what they wrote then. */
  const storiesIn = p =>
    (p
      ? told().map(g => {
          const heads = g.heads.filter(i => within(i, p));
          return { ...g, heads, lead: g.ranked.find(i => within(i, p)), from: new Set(heads.map(i => i.src)) };
        })
      : told()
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
          t: assess(x.items, x.state, x.off, told())
            .map(l => `${SURE[l[0]][0]}: ${l[1]}`)
            .join('\n'),
          gap: lack(),
          all: true,
        };
    }
  }
  if (!topic && !lands.length && !rest.length) return null;
  // “What changed in Ukraine since I was last here?”: the same question, asked of the new items only
  if (away) {
    const r = analyst(
      inFull(asked).replace(AWAY, ' '),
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
    at = where && ` ${topic && !hacked ? 'in' : 'on'} ${where}`,
    ago = past ? ` ${past.text}` : '',
    // entries of the lists meant; the old ones too, as somebody who asks for a list wants all of it
    everything = [...x.items, ...back].filter(i =>
      topic ? topic[1].includes(i.feed) : !i.back || (i.back === 'old' && past?.from < now - OLD),
    ),
    pool = power ? everything.filter(i => i.feed !== 'quakes' || power.test(magOf(i))) : everything,
    since = l => when(Math.min(...l.map(i => i.at))),
    /* From when on the lists meant have anything, when the question is about an earlier time. One that is empty now, as the
       internet outages often are, says nothing about days gone by either. */
    begin = ((past && topic?.[1]) || [])
      .map(id => [id, Math.min(...everything.filter(i => i.feed === id).map(i => i.at))])
      .filter(([id, t]) => t < Infinity || (x.state[id]?.n === 0 && past.to < now - DAY)),
    from = ([id, t]) => `he list “${nameOf(id)}” ${t < Infinity ? `goes back to ${day(t)} only` : 'has no entries now'}`,
    // those that begin after all of the time meant: then it says nothing that they have nothing
    late = begin.filter(([, t]) => t >= past.to),
    unknown = late.length > 0 && late.length === begin.length,
    // where only one of two lists begins too late, the other one can still answer
    // and a list that is left out as a whole is not named
    gone = id => !!x.cut && !!x.whole?.some(i => i.feed === id) && !everything.some(i => i.feed === id),
    lists =
      topic && (unknown || topic[1].every(gone) ? topic[1] : topic[1].filter(id => !late.some(b => b[0] === id) && !gone(id))),
    goes = begin
      .map(b =>
        late.includes(b)
          ? `T${from(b)}, so I cannot say which ${IN_LIST[b[0]] || 'entries'} there were${at}${ago}.\n`
          : b[1] > past.from + DAY && (past.from || b[1] > now - 730 * DAY)
            ? `T${from(b)}${b[1] < Infinity ? ', so nothing from before that is counted here' : ''}.\n`
            : '',
      )
      .join(''),
    cannot = () => ({
      t: `${first_}T${begin.map(from).join(' and t')}, so I cannot say what there was${at}${ago}${rest.length ? ` with ${said}` : ''}.`,
      gap: lack(topic[1]),
    }),
    /* A date in figures can mean two days, so it is said how it was read. */
    read = (time?.read || []).map(([typed, as]) => `I read “${typed}” as ${as}, with the day first.\n`).join(''),
    done = r =>
      r && {
        ...r,
        t: unused + read + first_ + goes + r.t,
        gap: lack(topic ? topic[1] : null),
        ...(topic && { feeds: topic[1] }),
      };

  const inTime = i => i.at <= now && within(i, past),
    all = pool.filter(i => inTime(i) || (!topic && !past && i.feed === 'launches')),
    near = all.filter(here),
    list = topic && lists.map(id => `“${nameOf(id)}”`).join(' and ') + (power ? `, only those ${power.text},` : ''),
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
    if (unknown) return cannot();
    const id = topic[0];
    if (id === 'quakes') {
      const by = (a, b) => magOf(b) - magOf(a),
        quakes = [...x.items, ...back].filter(i => i.feed === 'quakes' && inTime(i) && here(i)).sort(by),
        what = power || { test: m => m >= STRONG, text: `of M ${STRONG} or more`, min: STRONG },
        l = quakes.filter(i => what.test(magOf(i))),
        small = quakes.filter(i => magOf(i) < what.min),
        // USGS has the small ones of the United States only
        few =
          (what.min || 0) < STRONG && !(lands.length && !areas.length && lands.every(l => l === x.countries.name('US')))
            ? ` Below M ${STRONG} the list is only complete for the United States, from M 2.5 on.`
            : '';
      if (l.length)
        return done({
          t: `${plural(l.length, 'earthquake')} ${what.text}${at}${ago || ` since ${since(l)}`}.${few}${l.length > 1 ? ' The strongest first:' : ''}`,
          items: l,
        });
      return done({
        t: `No earthquake ${what.text}${at}${ago || ' in the last 7 days'}.${few}${somewhere && small.length ? ` ${plural(small.length, 'smaller one', 'smaller ones')}, the strongest first:` : power && quakes.length ? ` The ${what.min ? 'strongest' : 'weakest'} on the list: M ${magOf(quakes.at(what.min ? 0 : -1))}.` : quakes.length || all.length ? ` The list has ${plural(x.items.filter(i => i.feed === 'quakes').length, 'entry', 'entries')} in all.` : ''}`,
        items: somewhere ? small : power && what.min ? small.slice(0, 5) : [],
      });
    }
    const entries = pool.filter(i => lists.includes(i.feed));
    if (!near.length)
      return done(
        wider(near)?.items?.length
          ? wider(near)
          : {
              t: `${old(near, id)}No entry under ${list}${at}${ago}.${entries.length && lists.some(k => x.state[k]?.n != null) ? ` The ${lists.length > 1 ? 'lists have' : 'list has'} ${plural(entries.length, 'entry', 'entries')} in all.` : ''}`,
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
    if (!near.length) return done(wider(near)) || done({ t: `${thin}Nothing collected is${at}${ago}.` });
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
      t: `${thin}Nothing collected${topic ? ` under ${list}` : ''}${at}${ago} mentions ${said}. ${plural(ever.length, 'item')} from other days, newest first:`,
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
      t: `${thin}No item${at}${ago} has ${rest.length > 2 ? 'all of ' : ''}${said}. These have ${rest.length > 2 ? 'some' : 'one'} of the words:`,
      items: some,
    });
  if (unknown) return cannot();
  const left_ = near.filter(i => !i.back);
  return done({
    t: `${thin}Nothing collected${topic ? ` under ${list}` : ''}${at}${ago} mentions ${said}.${somewhere && left_.length ? ` ${plural(left_.length, 'item')} on ${where} without it, newest first:` : ''}`,
    items: somewhere ? inOrder(left_, now) : [],
  });
}

/**
 * The items Claude needs for one question, at most max of them: those the built-in analyst found, or the biggest stories and the
 * alerts when the question is a general one. Sending everything would cost many times as much and answer nothing better.
 */
export function pickFor(q, x, max = 150) {
  let a = null;
  try {
    a = analyst(q, x);
  } catch (e) {
    console.error(e); // then Claude gets the biggest stories, and the button for it keeps its price
  }
  const told = x.told || stories(x.items),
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
