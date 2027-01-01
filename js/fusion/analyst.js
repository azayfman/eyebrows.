import { countBy } from '../core/charts.js';
import { day, fold, plural, when } from '../core/dom.js';
import { SURE, assess, gangOf, gapText, magOf, nameOf } from './read.js';
import { stories } from './stories.js';
import { SUBJECTS, capitals, inOrder, searchItems, searchTerms, subjectsOf, wordsIn } from './words.js';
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
/* What a question can be about: id, the lists that hold it, the words that ask for it, and words that then say nothing more. */
const TOPICS = [
  [
    'launches',
    ['launches'],
    /\b(rockets?|space(craft)?|satellites?) launch\w*|\blaunch(es)? (of )?(a )?rockets?\b|\brockets?\b|\blift ?offs?\b|\b(next|upcoming|planned|scheduled)\b.{0,30}\blaunch(es)?\b|\blaunch(es)? (today|tomorrow|this|next|in|from|by)\b|\blaunch(es)?\W*$/g,
    'launch launches launched next upcoming planned scheduled schedule soon space start starts',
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
    'gang gangs victim victims company companies firm firms attack attacks attacked group groups claimed',
  ],
  [
    'hack',
    ['ransom', 'cyber'],
    /\bhack(s|ed|ers?|ing)?\b|\bcyber ?(attacks?|security)\b|\bdata (breach|leak)(es|s)?\b|\bbreached\b/g,
    'gang gangs victim victims company companies firm firms business businesses attack attacks attacked group groups organisations',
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
/* How ransomware.live files the victims, by the words people use for them. */
const TRADES = [
  [/^(hospitals?|clinics?|doctors?|medical)$/, 'Healthcare'],
  [/^(banks?|insurers?|insurance)$/, 'Financial Services'],
  [/^(schools?|universit(y|ies)|colleges?)$/, 'Education'],
  [/^(factor(y|ies)|makers?)$/, 'Manufacturing'],
  [/^(shops?|stores?)$/, 'Retail'],
  [/^(hotels?|restaurants?)$/, 'Hospitality'],
];
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const ASKING = new Set(
  `a about across after all am an and any anything anyone anywhere are around as at be been being big biggest between by can cases claims could
  countries country current currently day days did do does down during each else ever everything everywhere find for from get give going had
  happen happened happening happens has have headlines heard hear hours how i if in info information into is it items its latest list lists
  many me month months more most much must my name named near new newest news now of off on one ones or our over past people place places please
  quick recent recently said say show since situation so some somebody someone something somewhere soon still strong stronger strongest tell
  than that the their them then there these they this those time to today tomorrow top up us update updates was week weekend weeks well went
  were what whats when where which while who whom whose why will with world worldwide would year yesterday yet you your active last left next
  other reports report stories story matter matters state status true went mean means start main`.split(/\s+/),
);

/** The time a question asks about: { days: how far, text, ahead: the day after today }. */
function spanOf(s) {
  const m = /\b(?:last|past|next) (\d+|two|three) (hour|day|week)s?\b/.exec(s);
  if (m) {
    const n = { two: 2, three: 3 }[m[1]] || +m[1];
    return { days: (n * { hour: 1, day: 24, week: 168 }[m[2]]) / 24, text: `${n} ${m[2]}${n > 1 ? 's' : ''}` };
  }
  if (/\btomorrow\b/.test(s)) return { days: 2, text: '2 days', tomorrow: true };
  if (/\b(today|tonight|24 hours)\b/.test(s)) return { days: 1, text: '24 hours' };
  if (/\byesterday\b/.test(s)) return { days: 2, text: '2 days' };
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
 */
export function analyst(q, x) {
  const s = fold(q).replace(/[’']/g, ''),
    now = Date.now(),
    back = x.back || [],
    told = x.told || stories(x.items),
    places = x.countries.places(q),
    whole = x.countries.named(q).map(n => n.land),
    lands = [...new Set(places.length ? [...places.map(p => p.land), ...whole] : whole)],
    loud = q === q.toUpperCase() && q.trim().split(/\s+/).length > 2, // all in capitals: then capitals mean nothing
    apps = [...new Set(s.match(APPS) || [])],
    // an app and a word for blocking: that is a question about censorship, whichever way round it is asked
    banned = apps.length > 0 && !!s.match(BLOCKED);
  let topic = banned ? TOPICS.find(t => t[0] === 'ooni') : TOPICS.find(([, , re]) => s.match(re));
  // “Russia launches an attack” is no launch of that kind
  if (topic?.[0] === 'launches' && /\b(missiles?|drones?|attacks?|strikes?|offensive|operation|war|campaign)\b/.test(s))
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
            if (!loud && capitals(w) && k !== 'who') return true;
            return k.length > 2 && !ASKING.has(k) && !idle.has(k);
          })
          .map(w => [fold(w), w]),
      ).values(),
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
    if (
      /\bwhat(s| is| has)? (new|changed)\b|\bsince (i|my) (was|last)\b|\bnew since\b/.test(s) &&
      rest.every(w => /^(chang\w*|visit\w*|arriv\w*|check\w*|look\w*|open\w*)$/i.test(w))
    )
      return x.first
        ? { t: 'This is your first visit, so there is nothing to compare with yet.' }
        : { t: `${plural(x.fresh.length, 'item')} arrived since ${when(x.since)}.`, items: inOrder(x.fresh, now), gap: lack() };
    if (
      /\b(matters?|important|biggest|top|main|summary|summari[sz]e|overview|briefing|going on|happen(ing|ed|s)?|news)\b/.test(
        s,
      ) &&
      rest.every(w => /^(important|summary|overview|briefing|summari[sz]e)$/i.test(w))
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

  const span = spanOf(s),
    said = rest
      .map(w => {
        const trade = topic?.[0] === 'ransom' && TRADES.find(([re]) => re.test(fold(w)))?.[1];
        return trade ? `“${w}” or in the line of business “${trade}”` : `“${w}”`;
      })
      .join(rest.length > 2 ? ', ' : ' and '),
    where = places.length ? places.map(p => p.said).join(' or ') : lands.map(the).join(' or '),
    at =
      where && ` ${topic && !['ransom', 'hack'].includes(topic[0]) ? (topic[0] === 'launches' ? 'from' : 'in') : 'on'} ${where}`,
    ago = span ? ` in the last ${span.text}` : '',
    inLand = i => !lands.length || i.cc.some(c => lands.includes(c)),
    here = i =>
      places.length ? places.some(p => atPlace(i, p)) || (whole.length && i.cc.some(c => whole.includes(c))) : inLand(i),
    trades = topic?.[0] === 'ransom' ? TRADES.filter(([re]) => rest.some(w => re.test(fold(w)))) : [],
    terms = searchTerms(rest.join(' '), null).map(t => {
      const trade = trades.find(([re]) => re.test(fold(t.say)))?.[1];
      return trade ? { ...t, test: i => t.test(i) || (i.text || '').startsWith(trade) } : t;
    }),
    // entries of the lists meant; the old ones too, as somebody who asks for a list wants all of it
    pool = [...x.items, ...back].filter(i => (!topic || topic[1].includes(i.feed)) && (topic || !i.back)),
    since = l => when(Math.min(...l.map(i => i.at))),
    done = r => r && { ...r, gap: lack(topic ? topic[1] : null) };

  /* ---- launches: the only list that looks ahead ---- */
  if (topic?.[0] === 'launches') {
    const plan = pool.filter(i => i.at > now - HOUR).sort((a, b) => a.at - b.at),
      month = MONTHS.findIndex(m => new RegExp(`\\b${m}\\b`).test(s)),
      l = plan.filter(i => here(i) && terms.every(t => t.test(i)) && (month < 0 || new Date(i.at).getMonth() === month)),
      with_ = `${rest.length ? ` with ${said}` : ''}${month < 0 ? '' : ` in ${MONTHS[month][0].toUpperCase()}${MONTHS[month].slice(1)}`}`,
      line = i => `${i.title}, ${i.loose ? `around ${day(i.at)}, day not fixed yet` : when(i.at)}`,
      start = new Date(now).setHours(24, 0, 0, 0),
      soon = span && l.filter(i => (span.tomorrow ? i.at >= start && i.at < start + DAY : i.at < now + span.days * DAY)),
      ahead = span?.tomorrow ? 'tomorrow' : span && `in the next ${span.text}`;
    if (!plan.length) return done({ t: 'No launch is on the list.' });
    if (!l.length)
      return done({
        t: `No launch${at}${with_} is on the list. The next one of all: ${line(plan[0])}.`,
        items: plan.slice(0, 1),
      });
    if (soon?.length)
      return done({
        t: `${plural(soon.length, 'launch', 'launches')}${at}${with_} planned ${ahead}, the soonest first:`,
        items: soon,
      });
    if (soon) return done({ t: `No launch${at}${with_} is planned ${ahead}. The next one: ${line(l[0])}.`, items: l });
    return done({
      t: `The next launch${at}${with_}: ${line(l[0])}.${l.length > 1 ? ` ${plural(l.length, 'launch', 'launches')} on the list, the soonest first:` : ''}`,
      items: l,
    });
  }

  const inTime = i => i.at <= now && (!span || now - i.at < span.days * DAY),
    all = pool.filter(i => (topic || i.feed !== 'launches' ? inTime(i) : !span)),
    near = all.filter(here),
    list = topic && topic[1].map(id => `“${nameOf(id)}”`).join(' and ');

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
        t: `${plural(l.length, 'headline')} on the subject “${sub[1]}”${at}${ago}, found by the words in them, newest first:`,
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
      t: `${g ? `Biggest story: “${g.lead.title}” (${g.lead.src}), ${plural(g.heads.length, 'headline')} from ${plural(g.from.size, 'news source')}.\n` : ''}${plural(near.length, 'item')}${at}${ago}, newest first${ahead && ahead < near.length ? ', what is only planned at the end' : ''}:`,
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
      t: `${plural(l.length, 'item')}${topic ? ` under ${list}` : ''}${at}${ago} with ${said}, newest first:`,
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
  const some = r.some.filter(i => i.feed !== 'launches');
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
