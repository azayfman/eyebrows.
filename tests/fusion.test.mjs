// Fusion Center: what it concludes, and that a source that fails is never read as good news.
import fs from 'node:fs/promises';
import path from 'node:path';
import { root, serve, browser, context, open, checks, phone } from './lib.mjs';
import { sse, stream } from './stream.mjs';
import { countryFinder, properNames } from '../js/fusion/names.js';
import { analyst, pickFor } from '../js/fusion/analyst.js';
import { SRC, assess, digest, gapText, gaps, keyBelow, keyOf, mergeQuakes, rhythmOf, sureOf } from '../js/fusion/read.js';
import { byCountry, stories } from '../js/fusion/stories.js';
import { timeIn } from '../js/fusion/when.js';
import { hasWord, inOrder, sameWatch, searchItems, searchTerms, subjectsOf, watched } from '../js/fusion/words.js';
import { apart, cuts, leftOut, listed, losses, measure, ofOne, sizeName, suspects, upTo, WITNESSES } from '../js/map/outages.js';
import { listedDrop, signal } from './ioda.mjs';
const { check, done } = checks('fusion'),
  now = Date.now(),
  hour = 36e5,
  iso = t => new Date(t).toISOString();

/* ---- countries and names in headlines ---- */
const land = countryFinder(JSON.parse(await fs.readFile(path.join(root, 'data/countries.json'))).data);
for (const [t, want] of [
  ['New Jersey governor signs a law', 'United States'],
  ['Fires in New Mexico', 'United States'],
  ['Georgia senate race: Kemp decides', 'United States'],
  ['Protest in Tbilisi, Georgia', 'Georgia'],
  ['Fighting in South Sudan', 'South Sudan'],
  ['Papua New Guinea landslide', 'Papua New Guinea'],
  ['Cholera in Guinea-Bissau', 'Guinea-Bissau'],
  ['Democratic Republic of the Congo: mpox', 'Democratic Republic of the Congo'],
  ['Cold turkey for many', ''],
  ['Let us go, say workers', ''],
  ['US strikes on Cuba', 'United States,Cuba'],
  ['Türkiye votes', 'Turkey'],
  ['Protest: Sydney, New South Wales', 'Australia'],
])
  check(`"${t}" is about ${want || 'no country'}`, String(land.find(t)) === want, land.find(t));

/* ---- a small made-up collection ---- */
const item = (feed, title, more = {}) => {
  const x = {
    feed,
    title,
    src: feed,
    kind: 'News',
    at: now - hour,
    links: [['Read', 'https://x.test/' + title]],
    text: '',
    ...more,
  };
  x.cc = more.cc || land.find(title);
  x.c = sureOf(x, SRC.find(s => s[0] === feed)[3]);
  x.w = new Set();
  return x;
};
const named = l => (properNames(l, land).forEach((w, i) => (l[i].w = w)), l);
const all = (more = {}) => ({ ...Object.fromEntries(SRC.map(s => [s[0], { n: 1, at: now }])), ...more });
const quake = (title, more = {}) => item('quakes', title, { kind: 'Earthquake', links: [], ...more });

const news = named([
  item('news', 'Moscow Station opens to the Public', { src: 'A' }),
  item('news', 'The Station Center Direct Line Closes for Good', {
    src: 'B',
    text: 'The station closed. A direct line from the center.',
  }),
  item('news', 'Talks on Cuba end as minister Bruno Rodriguez leaves the meeting early', { src: 'A' }),
  item('news', 'Cuba says that foreign minister Rodriguez will come back to the table', { src: 'B' }),
  item('news', 'Cuba: the island waits for news of the talks', { src: 'C' }),
  item('news', 'Football: striker Rodriguez wants to leave the club next summer', { src: 'D' }),
]);
// stories: the same event in several sources
const g = stories(news);
check(
  'ordinary words are no link',
  !g.some(x => /station|center|direct/i.test(x.name)),
  g.map(x => x.name),
);
check(
  'headlines with the same names and words are one story, and another man of that name is not in it',
  g.length === 1 && g[0].items.length >= 2 && g[0].items.every(x => /Cuba/.test(x.title)),
  g.map(x => x.items.map(y => y.title)),
);
{
  const place = (title, src, more = {}) => item('news', title, { src, ...more }),
    l = named([
      place('US strikes on Cuba hit three military sites near Havana', 'A'),
      place('Cuba counts its dead after US strikes near Havana', 'B'),
      place('Cuba strikes: US president defends attack on military sites', 'C'),
      place('Cuba strikes were unlawful, says the head of the UN', 'D'),
      place('Restaurant owner from Vietnam remembered in Adelaide', 'A'),
      place('Bank boss in Panama goes to prison over laundered money', 'A'),
      place('Red Square empty on New Year’s Eve in Moscow', 'A'),
      place('Crowds fill Times Square for the New Year in New York', 'B'),
      place('Strong earthquake shakes Colombia, many buildings damaged', 'A'),
      place('Colombia earthquake: damaged buildings are searched', 'B'),
      item('gdacs', 'Drought in Vietnam', { kind: 'Drought', level: 'Orange', src: 'GDACS' }),
      item('gdacs', 'Drought in Panama', { kind: 'Drought', level: 'Orange', src: 'GDACS' }),
      quake('M 6.2, 30 km S of Cali, Colombia', { mag: 6.2, src: 'USGS', at: now - 3 * hour, lat: 3.2, lon: -76.5 }),
      item('volcanoes', 'Galeras, Colombia: new unrest', { kind: 'Volcano', src: 'Smithsonian', lat: 1.2, lon: -77.4 }),
      item('ransom', 'Panama Bank named by Gang', { kind: 'Ransomware', src: 'ransomware.live' }),
    ]),
    s = stories(l),
    said = s.map(x => x.name);
  check('two events are two stories', s.length === 2, said);
  check('the biggest one comes first and has all its sides', s[0].land[0] === 'Cuba' && s[0].from.size === 4, s[0]?.name);
  check(
    'a measured earthquake joins the headlines about it, a volcano in the same country does not',
    s[1]?.items.length === 3 && s[1].items.some(x => x.feed === 'quakes') && !s[1].items.some(x => x.feed === 'volcanoes'),
    s[1]?.items.map(x => x.title),
  );
  check('a crime and a drought in one country are no story', !said.some(x => /Vietnam|Panama|Square/.test(x)), said);
  const c = byCountry(l).map(x => x.name);
  check('they still stand together in the list by country', c.includes('Panama') && c.includes('Vietnam'), c);
  const spot = stories(
    named([
      item('volcanoes', 'Mayon, Philippines: new unrest', { kind: 'Volcano', src: 'Smithsonian', lat: 13.25, lon: 123.69 }),
      item('gdacs', 'Eruption Mayon', {
        kind: 'Volcano',
        level: 'Orange',
        src: 'GDACS',
        lat: 13.2,
        lon: 123.7,
        cc: ['Philippines'],
      }),
      quake('M 4.9, Mindanao, Philippines', { mag: 4.9, src: 'USGS', lat: 7, lon: 126 }),
    ]),
  );
  check('two lists that measured the same thing in one place are a link', spot.length === 1 && spot[0].items.length === 2, spot);
}
{
  // another list joins a story by the event, never by a word in a place name
  const g_ = new Set(['news']),
    paper = (title, src, at = now - 5 * hour) => item('news', title, { src, at }),
    press = (title, path) =>
      item('gdelt', title, { kind: 'Possible', src: 'GDELT', links: [['Read the story', 'https://paper.test/' + path]] }),
    l = named([
      paper('Trump told that Cuban drones could target his Florida estate', 'A'),
      paper('Cuban drones may target Florida estate, Trump briefed', 'B'),
      paper('South Carolina senator doubts that Cuban drones could target the Florida estate', 'C'),
      paper('Gunmen kill villagers in attack on a church in Mozambique', 'A'),
      paper('Mozambique: church attack kills dozens of villagers', 'B'),
      paper('Mayon volcano erupts, villages in the Philippines evacuated', 'A'),
      paper('Philippines: thousands flee as Mayon volcano erupts', 'B'),
      paper('Talks on the Middle East begin in Qatar', 'A'),
      paper('Qatar hosts new talks on the Middle East', 'B'),
      paper('Drugmaker Takeda hit by ransomware attack', 'A'),
      paper('Ransomware attack stops production at Takeda', 'B'),
      press('Possible violent crime: Myrtle Beach, South Carolina, United States', 'news/local/3-murder-sentences-handed-down'),
      press(
        'Possible violent crime: Orange County, Florida, United States',
        'article/orange-county-family-murders-detective/748199',
      ),
      press('Possible arrest or seizure: Miami, Florida, United States', 'story/9415925/'),
      press(
        'Possible violent crime: Niassa, Niassa, Mozambique',
        'story/94157/gunmen-kill-at-least-34-in-mozambique-church-attack/',
      ),
      press('Possible fighting: Maputo, Maputo, Mozambique', '2027/01/port-of-maputo-opens-new-terminal.html'),
      item('volcanoes', 'Mayon, Philippines: new unrest', { kind: 'Volcano', src: 'Smithsonian' }),
      item('volcanoes', 'Kanlaon, Philippines: new unrest', { kind: 'Volcano', src: 'Smithsonian' }),
      item('who', 'Middle East respiratory syndrome (MERS) – Qatar', { kind: 'Outbreak', src: 'WHO' }),
      item('ransom', 'Takeda named by Red John', { kind: 'Ransomware', src: 'ransomware.live', cc: ['Japan'] }),
      item('ransom', 'Attack Gym named by Red John', { kind: 'Ransomware', src: 'ransomware.live', cc: ['Japan'] }),
    ]),
    s = stories(l),
    also = re =>
      s
        .find(g => re.test(g.name))
        ?.items.filter(x => !g_.has(x.feed))
        .map(x => x.title.replace(/^[^:]*: /, '').slice(0, 12))
        .join('|');
  check('a crime in a place with a word of the headline is no part of the story', also(/drones/) === '', also(/drones/));
  check('a press report joins the story that its article is about', also(/church/) === 'Niassa, Nias', also(/church/));
  check(
    'of several volcanoes only the one in the headlines',
    /^Mayon/.test(s.find(g => /Mayon/.test(g.name))?.items.find(x => x.feed === 'volcanoes')?.title) &&
      !also(/Mayon/).includes('|'),
    also(/Mayon/),
  );
  check('a disease with a region in its name is no part of talks there', also(/Middle East/) === '', also(/Middle East/));
  check('a ransomware claim joins when the headlines name the victim', also(/Takeda/) === 'Takeda named', also(/Takeda/));
}
const regions = q =>
  land
    .areas(q)
    .map(a => a.name)
    .join();
check(
  'the Middle East in the name of a disease is no place, and a hyphen changes nothing',
  regions('outbreaks of Middle East respiratory syndrome') === '' &&
    regions('outbreaks in the Middle East') === 'Middle East' &&
    regions('quakes in latin-america') === 'Latin America' &&
    regions('news from America Latina') === 'Latin America' &&
    !land.named('news from south-america, america latina').length &&
    land.named('news from america').length === 1,
  [regions('outbreaks of Middle East respiratory syndrome'), regions('quakes in latin-america'), land.named('south-america')],
);
check('a country in several sources is in the list by country', byCountry(news).find(x => x.name === 'Cuba')?.items.length === 3);

/* what is said when a source failed */
let a = assess([...news, quake('M 5.1, Fiji region')], all({ gdacs: { err: 'No answer in time' } }))
  .map(x => x[1])
  .join('\n');
check('no all-clear on disasters when the list failed', !/no .*disaster/i.test(a), a);
a = assess([...news], all({ quakes: { err: 'x' } }))
  .map(x => x[1])
  .join('\n');
check('no all-clear on earthquakes when that list failed', !/no earthquake/i.test(a), a);
check(
  'the gap is named',
  /Disaster alerts: no answer \(No answer in time\)/.test(gaps(all({ gdacs: { err: 'No answer in time' } }), new Set())[0].t),
);
check(
  'an old copy is named',
  /newest copy is from/.test(gaps(all({ news: { n: 3, at: now, late: now - 9e8 } }), new Set())[0].t),
);

/* order: a story many write about comes before a small quake or a drought */
const big = named([
  ...Array.from({ length: 12 }, (_, i) => item('news', `US strikes on Cuba, report number ${i}`, { src: 'S' + (i % 6) })),
  item('gdacs', 'Drought in Zambia', { kind: 'Drought', level: 'Orange', from: now - 90 * 24 * hour }),
  quake('M 5.1, Fiji region', { mag: 5.1 }),
]);
a = assess(big, all());
check('the big story leads, with what happened', /^Biggest story: “US strikes on Cuba/.test(a[0][1]), a[0]);
check('and with the number of outlets', /12 headlines from 6 news sources/.test(a[0][1]), a[0]);
check('without knowing how far back the outlets go it does not speak of three days', !/three days/.test(a[0][1]), a[0]);
{
  const from = h => Object.fromEntries(Array.from({ length: 6 }, (_, i) => ['S' + i, new Date(now - h * hour).toISOString()]));
  check(
    'three days are only named when all its outlets were kept that long',
    /news sources in the last three days/.test(assess(big, all({ news: { n: 1, at: now, from: from(90) } }))[0][1]) &&
      !/in the last three days/.test(assess(big, all({ news: { n: 1, at: now, from: from(20) } }))[0][1]),
  );
  // the countries of the last three days: only when all outlets go back that far
  const lands = named([
      item('news', 'Cuba talks', { src: 'A' }),
      item('news', 'Mali votes', { src: 'B' }),
      item('news', 'Chad floods', { src: 'C' }),
    ]),
    said = (from, off) =>
      assess(lands, all({ news: { n: 3, at: now, from }, cyber: { n: 1, at: now, from: { D: iso(now - hour) } } }), off).find(x =>
        /Countries named most/.test(x[1]),
      )?.[1];
  check(
    'the line on countries says which sources do not reach back',
    /collected so far, .*2 of the 4 news sources do not reach back 3 days yet/.test(
      said({ A: iso(now - 90 * hour), B: iso(now - 9 * hour), C: iso(now - 90 * hour) }),
    ),
    said({ A: iso(now - 90 * hour), B: iso(now - 9 * hour), C: iso(now - 90 * hour) }),
  );
  const whole = Object.fromEntries(['A', 'B', 'C'].map(k => [k, iso(now - 90 * hour)]));
  check(
    'and speaks of three days when all do. A list that is switched off does not count',
    /^Countries named most in the headlines of the last three days: [^.]*\.$/.test(said(whole, new Set(['cyber']))),
    said(whole, new Set(['cyber'])),
  );
  // the chart: outlet A goes back a week, outlet B only a few hours
  const r = rhythmOf(
    [
      ...Array.from({ length: 24 }, (_, i) => item('news', 'A ' + i, { src: 'A', at: now - (i * 3 + 3.5) * hour })),
      ...Array.from({ length: 30 }, (_, i) => item('news', 'B ' + i, { src: 'B', at: now - (i / 10) * hour - 4 * hour })),
    ],
    { A: iso(now - 170 * hour), B: iso(now - 8 * hour) },
  );
  check(
    'the chart only counts outlets that are complete for three days',
    r.whole === 1 &&
      r.all === 2 &&
      r.points.length === 23 &&
      Math.max(...r.points.map(p => p[1])) <= 2 &&
      r.points.reduce((s, p) => s + p[1], 0) >= 22,
    r,
  );
}
check('a drought that has lasted for months is not news of this week', !a.some(x => /Zambia/.test(x[1])), a);
check('a small quake is not called serious', /No earthquake of M 6\.5 or more.*M 5\.1/.test(a.map(x => x[1]).join('\n')), a);

/* the same quake from two lists */
const twice = mergeQuakes([
  quake('M 6.9, Fiji region', { mag: 6.9, lat: -18, lon: 178, at: now - 5 * hour }),
  item('gdacs', 'Earthquake in Fiji', {
    kind: 'Earthquake',
    level: 'Red',
    lat: -18.1,
    lon: 178.2,
    at: now - hour,
    from: now - 5 * hour,
  }),
]);
check('one quake counts once and keeps its alert level', twice.length === 1 && twice[0].level === 'Red', twice);
check(
  'a later headline is the same item',
  keyOf({ feed: 'news', kind: 'News', title: 'a', links: [['', 'u']] }) ===
    keyOf({ feed: 'news', kind: 'News', title: 'b', links: [['', 'u']] }),
);
check(
  'a revised magnitude is the same item',
  keyOf({ feed: 'quakes', id: 'us1', title: 'M 5.0' }) === keyOf({ feed: 'quakes', id: 'us1', title: 'M 5.2' }),
);
{
  // getting worse is news, getting better or a new number is not
  const v = (week, status) => keyOf({ feed: 'volcanoes', id: 'Kanlaon', title: 'Kanlaon', week, status });
  check('a new weekly report on a volcano is a new item', v('1-7 May', 'New Unrest') !== v('8-14 May', 'New Unrest'));
  check('so is a new state of it', v('1-7 May', 'New Unrest') !== v('1-7 May', 'New Eruptive Activity'));
  const d = level => ({ feed: 'gdacs', id: 'TC100', title: 'Storm', level });
  check('an alert that goes from orange to red is a new item', keyOf(d('Orange')) !== keyOf(d('Red')));
  check('and known to come from orange', keyBelow(d('Red')) === keyOf(d('Orange')));
  check('a green one has nothing below', keyBelow(d('Green')) === null);
}
check('a launch in the future is planned, not confirmed', item('launches', 'Rocket', { at: now + 9e8 }).c === 4);

/* watch words */
const w = (t, ...words) => watched([item('news', t)], words, land).length;
check('a watch word is a whole word', !w('Agency warns of malicious mail', 'war', 'mali'));
check('its plural counts too', w('Drones over the harbour', 'drone') === 1);
check('a star takes longer words', w('New sanctions agreed', 'sanction*') === 1);
check('a word without letters matches nothing', !w('Anything', '!!!'));
check('a country matches its people', w('Russian forces move', 'Russia') === 1);
check('WHO is not “who”', !w('The dogs who made headlines', 'WHO') && w('WHO warns of cholera', 'WHO') === 1);
check(
  'US is not “us”',
  !w('Stories that made us smile', 'US') && w('U.S. senate votes', 'US') === 1 && w('American farmers wait', 'US') === 1,
);
check('IT is not “it”', !w('It was late when it rained', 'IT') && w('New rules for IT firms', 'IT') === 1);
check('a headline in capitals says nothing about abbreviations', !w('MAN WHO SOLD THE WORLD', 'WHO'));
check('small letters find both', w('The dogs who made headlines', 'who') === 1 && w('WHO warns of cholera', 'who') === 1);
check('WHO and who are two watch words', !sameWatch('WHO', 'who') && sameWatch('Drone', 'drone'));

/* the order of a list */
check(
  'what is planned comes after what has happened, the soonest first',
  inOrder([{ at: now + 9e8 }, { at: now - 9e8 }, { at: now + 1e8 }, { at: now - 1e8 }], now)
    .map(x => (x.at - now) / 1e8)
    .join() === '-1,-9,1,9',
);

/* the search */
{
  const l = named([
      item('news', 'Why was the vice president missing when Trump announced the Cuba strikes?'),
      item('news', 'Trump talks about trade'),
      item('news', 'Havana after the strike', { text: 'Cuban families wait for news.' }),
      item('ransom', 'Takeda named by Red John', { kind: 'Ransomware', cc: ['Japan'], src: 'ransomware.live' }),
      item('launches', 'Falcon 9 Block 5', { kind: 'Launch', at: now + 9e7 }),
    ]),
    find = q => searchItems(l, searchTerms(q, land)),
    titles = r => r.map(x => x.title.slice(0, 12));
  check('words count in any order', find('cuba strikes trump').all.length === 1, titles(find('cuba strikes trump').all));
  check('items with some of the words stand below', find('cuba strikes trump').some.length >= 1);
  check(
    'a country is found by where the victim is',
    titles(find('japan ransomware').all)[0] === 'Takeda named',
    find('japan ransomware'),
  );
  check('and by its people', find('Japanese ransomware').all.length === 1 && find('cuba strike').all.length === 2);
  check('words in quotation marks stand together', find('"cuba strikes"').all.length === 1 && !find('"strikes cuba"').all.length);
  check('nothing found stays nothing', !find('zebra').all.length && !find('zebra').some.length);
  check(
    'a word that nobody writes does not hide the items with the others',
    find('cuba strikes trmup').some.length === 2 && String(find('cuba strikes trmup').none.map(t => t.say)) === 'trmup',
    find('cuba strikes trmup'),
  );
  check('also with one other word only', find('cuba zebra').some.length === 2, titles(find('cuba zebra').some));
  const typed = q => searchItems(l, searchTerms(q, land, { within: l, typing: true })).all;
  check('the word being typed may be unfinished', typed('hav').length === 1);
  check('until it is there as a whole word', typed('car').length === 0 && typed('fal').length === 1);
}
/* a finished word that stands nowhere is the beginning of longer ones */
{
  const l = [
      item('news', 'Zelenskyy meets ministers', { src: 'A' }),
      item('news', 'New airstrikes near the coast', { src: 'B' }),
      item('news', 'Hotels and hospitality grow', { src: 'B' }),
      item('news', 'An important day for the constructor', { src: 'B' }),
    ],
    of = q => searchTerms(q, land, { within: l }),
    found = q =>
      searchItems(l, of(q))
        .all.map(x => x.title.split(' ')[0])
        .join();
  check('"zelensk" finds Zelenskyy, and is marked as a beginning', found('zelensk talks ') === '' && of('zelensk')[0].begins);
  check('which does find him', found('zelensk') === 'Zelenskyy' && !of('zelenskyy')[0].begins, found('zelensk'));
  check('but never makes another word of one', found('hospital') === '' && found('import') === '', [
    found('hospital'),
    found('import'),
  ]);
  check(
    '"air strikes" is also found as one word',
    found('air strikes') === 'New' && found('strikes') === '',
    found('air strikes'),
  );
  check('a word that is also a name in the language of the code is a word', found('constructor') === 'An');
}
/* the forms of a word */
for (const [w, yes, no] of [
  ['hospital', 'hospitals', 'hospitality hospitable'],
  ['hospitals', 'hospital', 'hospitality'],
  ['store', 'stores stored', 'storm story storage'],
  ['mine', 'mines mining miners', 'minister minor min'],
  ['plane', 'planes', 'plan plans planet'],
  ['planned', 'plan plans planning', 'plane'],
  ['here', 'here', 'her heritage heroes'],
  ['strikes', 'strike striking', 'strict'],
  ['eruption', 'erupts erupted eruptions', ''],
  ['quake', 'earthquake earthquakes', ''],
  ['cyber', 'cyberattacks cybersecurity', ''],
  ['crypto', 'cryptocurrency cryptocurrencies cryptographic cryptomus', ''],
  ['cryptocurrency', 'crypto cryptocurrencies', ''],
  ['europe', 'european europeans', 'euro'],
  ['european', 'europe europeans', ''],
  ['africa', 'african africans', ''],
  ['finance', 'financial finances financing', 'final finished'],
  ['financial', 'finance finances', 'final'],
  ['crime', 'crimes criminal criminals', ''],
  ['globe', 'global', 'glove'],
  ['defence', 'defense', 'defendant'],
  ['strike', 'struck striking', 'strict'],
  ['ceasefire', 'ceasefires cease-fire', 'decease'],
  ['general', 'generals', 'generation generous generic'],
  ['press', '', 'pressure president'],
  ['official', 'officials', 'office'],
  ['several', '', 'severe'],
  ['republic', 'republics', 'republicans'],
  ['generous', '', 'generation generic'],
  ['health', 'healthcare', 'healing'],
  ['battle', 'battles battlefield', 'battery'],
  ['direct', 'directed', 'directory'],
  ['expert', 'experts', 'experiment'],
  ['bank', 'banks banking', 'bankrupt'],
  ['banned', 'ban bans banning', 'bank'],
  ['economy', 'economic economies', ''],
  ['war', 'wars wartime', 'warns warm'],
  ['news', 'news', 'new'],
  ['democracy', 'democracies democratic', 'democrats demography'],
  ['democrats', 'democrat', 'democracy'],
]) {
  const wrong = [
    ...yes.split(' ').filter(t => t && !hasWord(item('news', `The ${t} today`, { src: 'A' }), w)),
    ...no.split(' ').filter(t => t && hasWord(item('news', `The ${t} today`, { src: 'A' }), w)),
  ];
  check(`"${w}" finds its own forms and no other word`, !wrong.length, wrong);
}

/* names made of everyday words: what somebody asks for is not the country, the party or the paper that is called so */
{
  const l = named([
      item('news', 'A new alternative for democracy: a Serbian story', { src: 'A' }),
      item('news', 'Thousands march for democratic reforms in Georgia', { src: 'B' }),
      item('who', 'Ebola disease in the Democratic Republic of the Congo', { kind: 'Outbreak' }),
      item('news', 'Drought grips Democratic Republic of Congo', { src: 'B' }),
      item('news', "Democratic People's Republic of Korea fires a missile", { src: 'B' }),
      item('news', 'Democrats question the strikes', { src: 'C' }),
      item('news', 'The incoming Democratic majority wants a vote', { src: 'C' }),
      item('news', 'Islamic Revolutionary Guard Corps seizes a tanker', { src: 'B' }),
      item('news', 'Islamist fighters attack a village', { src: 'B' }),
      item('news', 'United States sends ships', { src: 'B' }),
      item('news', 'Turkish state media name a new minister', { src: 'B' }),
      item('news', 'A book on birds', { src: 'Global Voices' }),
      item('news', 'The oldest map of the globe', { src: 'D' }),
    ]),
    at = (...n) => n.map(i => l[i].title).join('\n'),
    have = r => r.map(x => x.title).join('\n');
  for (const [q, ...n] of [
    ['democracy', 0, 1],
    ['democrats', 5, 6],
    ['islamist', 8],
    ['state', 10],
    ['globe', 12],
    // the word itself is still found in a name
    ['democratic', 0, 1, 2, 3, 4, 6],
    ['"democratic republic"', 2, 3],
    ['islamic', 7, 8],
    ['united', 9],
  ]) {
    const r = have(l.filter(x => searchTerms(q, land).every(t => t.test(x))));
    check(`"${q}" finds what is meant and no name that holds the word`, r === at(...n), r);
  }
  const a = analyst('Any news on democracy?', {
    items: l,
    back: [],
    state: all(),
    off: new Set(),
    fresh: [],
    first: true,
    countries: land,
  });
  check('so does the analyst', a.items.length === 2 && a.items.every(x => /for democra/.test(x.title)), a);
}
/* a state by its full name is that state and nothing more */
for (const [q, want] of [
  ['Democratic Republic of Congo', 'Democratic Republic of the Congo'],
  ['Dem. Rep. Congo', 'Democratic Republic of the Congo'],
  ['Republic of Congo', 'Republic of the Congo'],
  ['Congo-Brazzaville', 'Republic of the Congo'],
  ['DPRK', 'North Korea'],
  ['Federal Republic of Germany', 'Germany'],
  ['Kingdom of Saudi Arabia', 'Saudi Arabia'],
  ['Islamic Republic of Pakistan', 'Pakistan'],
  ['Republic of the Philippines', 'Philippines'],
])
  check(`"${q}" is ${want}`, String(land.named(q).map(x => x.land)) === want && !land.without(q).trim(), [
    land.named(q),
    land.without(q),
  ]);

check('the Islamic State of Iraq is a group', /islamic state/i.test(land.without('Islamic State of Iraq')));

/* the subject of a headline */
for (const [t, want] of [
  ['Israeli jets strike Beirut suburb', 'conflict'],
  ['Parliament votes on a new government', 'politics'],
  ['Inflation falls as oil prices drop', 'economy'],
  ['Floods and landslides after the storm', 'disaster'],
  ['Cholera outbreak spreads in the capital', 'health'],
])
  check(`"${t}" is about ${want}`, subjectsOf(item('news', t)).has(want), [...subjectsOf(item('news', t))]);
check('a heart attack is no fighting', !subjectsOf(item('news', 'Singer dies after heart attack')).has('conflict'));

/* internet outages: what IODA measures, without the noise */
{
  const t = Math.floor(now / 18e5) * 1800,
    drop = (cc, ago, minutes, source = 'bgp', deep = 30, more = {}) => ({ cc, ago, hours: minutes / 60, source, deep, ...more }),
    row = (...d) => listedDrop(drop(...d), t),
    // IODA's list, and what the signals show of it
    seen = (l, usual) => {
      const lines = new Set(l.map(d => d.source + ' ' + d.cc));
      return measure(
        l.map(d => listedDrop(d, t)),
        [...lines].map(k => signal(l, k.split(' ')[1], k.split(' ')[0], { until: t, from: t - 50 * 86400, usual })),
      );
    },
    codes = (n, from = 0) => Array.from({ length: n }, (_, i) => 'Z' + String.fromCharCode(65 + from + i)),
    l = cuts(
      seen([
        drop('LY', 30, 300),
        drop('LY', 24.5, 30),
        drop('AF', 40, 15),
        drop('PY', 50, 30),
        drop('PY', 50, 30, 'ping-slash24'),
        drop('BR', 60, 600, 'merit-nt', 90),
        drop('CO', 60, 600, 'gtr', 40), // a holiday does that
        drop('VE', 200, 600),
        drop('MO', 45, 600, 'bgp', 4), // a small part of it for long is no news
        // one who reports the routes is silent: a little less everywhere. Or the computer that asks has a fault: everybody seems gone
        ...['DE', 'FR', 'IT', 'ES', 'PL', 'NL', 'BE'].map((c, i) => drop(c, 70 + i / 60, 90, 'bgp', 5 + i)),
        ...codes(25).map(c => drop(c, 90, 90, 'ping-slash24', 92)),
        // back after an hour and a half, but still open in IODA's list
        drop('PF', 120, 120 * 60, 'ping-slash24', 26, { real: 1.5 }),
      ]),
      t,
    ),
    cc = l.map(x => x.cc[0]);
  check('an outage counts from an hour on, or when two measurements show it', String(cc.sort()) === 'LY,PF,PY', cc);
  const ly = l.find(x => x.cc[0] === 'LY'),
    pf = l.find(x => x.cc[0] === 'PF');
  check(
    'two drops shortly after each other are one outage, and it says how deep it was',
    /up to 30% fewer\), for 6 hours/.test(ly.text) && /Libya/.test(ly.title),
    ly,
  );
  check('what IODA leaves open ends when the signal is back', /up to 26% fewer\), for 2 hours/.test(pf.text), pf);
  const going = cuts(seen([drop('GA', 72, 72 * 60, 'ping-slash24', 97, { alarm: 40 })]), t);
  check(
    'one that goes on says so, with its worst moment',
    /up to 97% fewer\), still going on after 3 days/.test(going[0]?.text),
    going,
  );
  const cable = cuts(seen(['KE', 'TZ', 'SO', 'MW', 'NG', 'BI', 'KM'].map(c => drop(c, 20, 90, 'ping-slash24', 25))), t);
  check(
    'a deep drop that a few countries share is a broken cable, not a fault',
    cable.length === 7 && cable.every(x => /6 other countries fell at the same moment/.test(x.text)),
    cable[0],
  );
  const slow = cuts(seen(['KE', 'TZ', 'SO', 'MW', 'NG', 'BI', 'KM'].map(c => drop(c, 20, 90, 'bgp', 25, { alarm: 2 }))), t);
  check('also when it was shallow as the alarm went off', slow.length === 7, slow);
  const all = [
      ...codes(25).map((c, i) => drop(c, 238, 238 * 60, 'bgp', 1 + i / 2)), // began long before and goes on
      drop('LY', 30, 12 * 60, 'bgp', 90, { alarm: 40 }), // half of it lies in the last 24 hours
      drop('LY', 5, 20, 'bgp', 60),
      drop('PR', 50, 50 * 60, 'merit-nt', 80),
      drop('MK', 36 * 24, 36 * 24 * 60, 'ping-slash24', 26), // one whose end was not seen
      drop('PF', 10 * 24, 10 * 24 * 60, 'ping-slash24', 26, { real: 2 }),
    ],
    day = losses(seen(all), t - 86400, t);
  check(
    'only the part of a drop inside the period counts, at its worst, and what 25 countries share is left out',
    day.lands.map(x => x.cc + x.weak).join() === 'LYfalse,PRtrue' &&
      day.lands[0].drops.map(x => [sizeName(x), Math.round(x.deep), x.secs / 3600].join()).join(';') ===
        'Very large,90,6;Large,60,' + 1 / 3 &&
      day.shared.n === 25 &&
      !day.unread.length,
    day,
  );
  const said = leftOut(day.shared, x => new Date(x).getUTCDate());
  check('and that is told', /^Left out: 25 countries that fell by 1 to 13% together/.test(said), said);
  const raw = all.map(d => listedDrop(d, t));
  check(
    'only what can be a drop of its own is looked at in the signals',
    suspects(raw, t - 86400, t).map(x => x.location.slice(8)).sort().join() === 'LY,LY,PF,PR',
    suspects(raw, t - 86400, t),
  ); // prettier-ignore
  check(
    'a drop that could not be looked at is not told, and its signal is named',
    losses(raw, t - 86400, t).lands.length === 0 &&
      losses(raw, t - 86400, t)
        .unread.sort()
        .join() === 'bgp,merit-nt,ping-slash24',
    losses(raw, t - 86400, t),
  );
  const week = losses(seen(all), t - 7 * 86400, t).lands.map(x => x.cc);
  check('a drop ends after two weeks when nobody saw its end, or when the signal is back', !/MK|PF/.test(week), week);
  // Google is asked less at night, and some signals jump all the time
  const wave = x => 1000 + 800 * Math.sin((x % 86400) / 13750.98),
    jumpy = x => (Math.floor(x / 1800) % 5 ? 1000 : 600),
    google = listed(seen([drop('NI', 20, 300, 'gtr', 40)], wave)).drops,
    often = listed(seen([drop('NF', 20, 300, 'gtr', 0)], jumpy));
  check(
    'Google traffic is compared with the same time of other days',
    google.length === 1 && Math.round(google[0].deep) === 40 && google[0].duration === 5 * 3600,
    google,
  );
  check('a fall that the signal often has is none', !often.drops.length && often.usual === 1, often);
  const high = listed(seen([drop('IQ', 20, 300, 'merit-nt', 97)], x => (Math.floor(x / 1800) % 5 ? 1000 : 5000))).drops;
  check('one that often jumps up does not hide a fall', high.length === 1 && high[0].duration === 5 * 3600, high);
  const again = listed(
    seen([
      drop('SY', 100, 100 * 60, 'ping-slash24', 30, { real: 5 }),
      drop('SY', 50, 3 * 60, 'ping-slash24', 24),
      drop('SY', 20, 3 * 60, 'ping-slash24', 12),
    ]),
  ).drops;
  check(
    'a second fall counts when it is deep enough for an alarm of its own',
    again.filter(x => x.start === t - 100 * 3600 && x.duration === 5 * 3600).length === 1 &&
      again.every(x => x.start !== t - 100 * 3600 || Math.round(x.deep) === 30),
    again,
  );
  // down by 27% for twenty days, of which IODA lists pieces, the first of them two days late
  const low = x => (x >= t - 22 * 86400 && x < t - 2 * 86400 ? 730 : 1000),
    pieces = listed(
      seen(
        [
          drop('TN', 20 * 24, 19 * 60, 'ping-slash24', 0, { alarm: 21 }),
          drop('TN', 17 * 24, 20 * 60, 'ping-slash24', 0, { alarm: 21 }),
          drop('TN', 12 * 24, 5 * 24 * 60, 'ping-slash24', 0, { alarm: 21 }),
        ],
        low,
      ),
    ).drops;
  check(
    'a long fall that is listed in pieces keeps its length, and the low days before count as low',
    pieces.map(x => [x.duration / 3600, Math.round(x.deep) > 26].join()).join(';') === '120,true;20,true;19,true',
    pieces,
  );
  const peak = listed(
    seen([drop('EG', 20, 50, 'ping-slash24', 0, { alarm: 24 })], x => (Math.abs(x - t + 20 * 3600) < 3600 ? 1300 : 1000)),
  );
  check('an alarm while more than usual answered is no drop', !peak.drops.length && peak.usual === 1, peak);
  check(
    'the size goes by the number that is written',
    [4.4, 4.6, 19.5, 49.6].map(deep => sizeName({ deep, duration: 7200 }) + ' ' + upTo(deep)).join() ===
      'Small up to 4%,Medium up to 5%,Large up to 20%,Very large up to 50%',
  );
  // of one country: those asked about with it show what was no drop of its own
  const one = ofOne('ER', [...['ER', ...WITNESSES.slice(0, 7)].map(c => row(c, 900, 60, 'bgp', 12)), row('ER', 700, 60)]);
  check('the drops of one country do not hold those that all had', one.left === 1 && one.own.length === 1, one);
  check(
    'a country is counted once, however many drops it has',
    apart(Array.from({ length: 30 }, () => row('LY', 10, 60))).own.length === 30,
  );
}

/* the built-in analyst */
const pile = named([
    ...news,
    quake('M 5.0, near Honshu, Japan', { mag: 5 }),
    quake('M 6.1, Tonga', { mag: 6.1 }),
    item('news', 'Israeli jets shoot down drones', { src: 'A' }),
    item('news', 'US senate votes on a budget', { src: 'A' }),
    item('who', 'Cholera, Chad', { kind: 'Outbreak' }),
    item('news', 'Dam in northern California holds after the floods', { src: 'A' }),
    item('ransom', 'Takeda named by Red John', { kind: 'Ransomware', cc: ['Japan'] }),
    item('ransom', 'Clinic Nord named by Red John', {
      kind: 'Ransomware',
      cc: ['Denmark'],
      text: 'Healthcare. The gang’s own claim.',
    }),
    item('volcanoes', 'Kanlaon, Philippines: new unrest', { kind: 'Volcano', status: 'New Unrest', id: 'Kanlaon' }),
    item('volcanoes', 'Etna, Italy: continuing eruptive activity', {
      kind: 'Volcano',
      status: 'Continuing Eruptive Activity',
      id: 'Etna',
    }),
    item('launches', 'Falcon 9 Block 5, Far away', { kind: 'Launch', at: now + 90 * 24 * hour, cc: ['United States'] }),
    item('launches', 'Falcon 9 Block 5, Soon', { kind: 'Launch', at: now + 3 * 24 * hour, cc: ['United States'] }),
    item('launches', 'H3, Someday', { kind: 'Launch', at: now + 40 * 24 * hour, cc: ['Japan'], loose: true }),
  ]),
  // too old or too small to count, but there for those who ask
  past = [
    item('ooni', 'Gabon blocked social media', {
      kind: 'Censorship',
      at: now - 300 * 24 * hour,
      text: 'Blocking of WhatsApp, Facebook and TikTok',
      back: 'old',
    }),
    item('ooni', 'Iran blocked WhatsApp', { kind: 'Censorship', at: now - 500 * 24 * hour, back: 'old' }),
    quake('M 3.4, 12 km WSW of Rio Dell, CA', { mag: 3.4, back: 'small', cc: ['United States'] }),
    quake('M 3.9, 40 km N of Nikolski, Alaska', { mag: 3.9, back: 'small', cc: ['United States'] }),
  ],
  view = (state = all()) => ({ items: [...pile], back: past, state, off: new Set(), fresh: [], first: true, countries: land }),
  ask = (q, state = all()) => analyst(q, view(state)) || { t: '' };
let r = ask('Any earthquakes in Japan?');
check('quakes in Japan are only those in Japan', r.items.length === 1 && /Honshu/.test(r.items[0].title), r);
r = ask('Which countries had an internet shutdown?');
check('an internet shutdown is no question about sources', /Gabon/.test(r.items?.[0]?.title), r);
r = ask('Is Israel striking down drones?');
check('nor are drones over Israel', r.items?.length === 1 && /drones/.test(r.items[0].title), r);
r = ask('What is happening in the US?');
check(
  'the US is understood',
  r.items?.every(x => x.cc.includes('United States')),
  r,
);
r = ask('health of the economy');
check(
  'the economy is no outbreak',
  !r.items?.some(i => i.feed === 'who') && /(No item has|Nothing collected mentions) “health” and “economy”/.test(r.t),
  r,
);
r = ask('Ransomware in Japan');
check('ransomware in Japan finds the victims there', r.items?.length === 1 && /Takeda/.test(r.items[0].title), r);
// a time from before a list begins: that nothing is there says nothing
{
  const day = 24 * hour,
    old = new Date(now - 400 * day),
    then = `${old.toLocaleString('en', { month: 'long' })} ${old.getFullYear()}`,
    low = [
      quake('M 5.2, near Town', { at: now - 3 * day, mag: 5.2 }),
      quake('M 4.9, near Town', { at: now - 2 * hour, mag: 4.9 }),
    ],
    x = (items, state = all()) => ({ ...view(state), items, back: [] });
  for (const q of [
    'Any earthquakes',
    'Any earthquakes in Japan',
    'How many ransomware attacks',
    'Any hacks',
    'Any cholera outbreaks',
  ]) {
    r = analyst(
      `${q} in ${then}?`,
      x([
        ...low,
        item('ransom', 'Shop named by qilin', { kind: 'Ransomware', at: now - 2 * day }),
        item('cyber', 'A hole in a program', { at: now - 9 * day }),
        item('who', 'Measles in Chad', { kind: 'Outbreak', at: now - 90 * day }),
      ]),
    );
    check(
      `"${q}" before the list begins is no "none"`,
      /^The list “.*” goes back to .* only.*, so I cannot say what there was .*\.$/.test(r.t) &&
        !/\bNo\b/.test(r.t) &&
        !r.items?.length,
      r,
    );
  }
  r = analyst('Any earthquakes above 7 in the last 30 days?', x(low));
  check(
    'a list that begins inside the time says so before it says "no"',
    /^The list “Earthquakes.*” goes back to .* only, so nothing from before that is counted here\.\nNo earthquake of M 7 or more in the last 30 days/.test(
      r.t,
    ),
    r,
  );
  r = analyst('Any earthquakes above 7 in the last 2 days?', x(low));
  check('a time the list holds is answered without that', /^No earthquake of M 7 or more/.test(r.t), r);
  r = analyst(`Any internet outages in ${then}?`, x(low, all({ outages: { n: 0, at: now }, ooni: { n: 0, at: now } })));
  check('a list that is empty now cannot tell either', /has no entries now.* so I cannot say what there was/.test(r.t), r);

  // one of two lists begins too late: it is unknown, and only the other one is answered for
  const block = ago => item('ooni', 'Gabon blocked WhatsApp', { kind: 'Censorship', at: now - ago * day, cc: ['Gabon'] }),
    cut = item('outages', 'Internet outage measured in Chad', { kind: 'Outage', at: now - 2 * day }),
    hole = ago => item('cyber', 'A hole in a program', { at: now - ago * day });
  for (const [q, l, says] of [
    [
      'Any outages',
      [cut, block(800), block(150)],
      /^The list “Internet outages” goes back to .* only, so I cannot say which outages there were in .*\.\nOONI writes .*\nNo entry under “Censorship” in .*\. The list has 2 entries in all\.$/,
    ],
    [
      'Any internet outages in Gabon',
      [cut, block(800), block(150)],
      /^The list “Internet outages” .* so I cannot say which outages there were in Gabon in .*\n.*\nNo entry under “Censorship” in Gabon/,
    ],
    [
      'Any outages',
      [cut, block(800), block(400)],
      /^The list “Internet outages” .* so I cannot say which outages .*\nOONI writes .*\n1 item under “Censorship” in /,
    ],
    [
      'Any hacks',
      [item('ransom', 'Shop named by qilin', { kind: 'Ransomware', at: now - 2 * day }), hole(900), hole(3)],
      /^The list “Ransomware claims” .* so I cannot say which claims by gangs there were in .*\nNo entry under “Security news” in .*\. The list has 2 entries in all\.$/,
    ],
  ]) {
    r = analyst(`${q} in ${then}?`, x([...low, ...l]));
    check(`"${q}": a list that begins too late is unknown, and no "none"`, says.test(r.t), r);
  }

  // the same for headlines: from when on they are complete
  const from = h => ({
      news: { n: 2, at: now, from: Object.fromEntries(h.map((n, i) => ['S' + i, new Date(now - n * day).toISOString()])) },
    }),
    killed = [item('news', 'Ten killed in a fire', { src: 'S0' }), item('news', 'Two killed on a road', { src: 'S1' })];
  r = analyst('How many people were killed in the last 30 days?', x(killed, all(from([7, 2, 1]))));
  check(
    'where no news source goes back that far, the day is named from which on they do',
    /^No news source reaches back 30 days yet: their headlines are complete from .* at the earliest\.\n2 items/.test(r.t) &&
      !/count for less/.test(r.t),
    r,
  );
  r = analyst('How many people were killed in the last 30 days?', x(killed, all(from([40, 2, 1]))));
  check(
    'where some do, the others are counted',
    /^2 of the 3 news sources do not reach back 30 days yet, so they count for less/.test(r.t),
    r,
  );
  r = analyst('Any protests in the last 30 days?', x(killed, all(from([7, 2, 1]))));
  check('and it is said too when nothing is found', /^No news source reaches back 30 days yet.*\nNothing collected/.test(r.t), r);
  const early = new Date(now - 20 * day),
    before = `${early.getDate()} ${early.toLocaleString('en', { month: 'long' })} ${early.getFullYear()}`;
  r = analyst(
    `What happened before ${before}?`,
    x([item('news', 'A flood in Chad', { at: now - 30 * day, src: 'S0' }), ...killed], all(from([7, 2, 1]))),
  );
  check(
    'nor is the time before a day complete',
    /^No news source reaches back 2\d days yet: .*\n1 item before /.test(r.t) && r.items.length === 1,
    r,
  );
}
r = ask('When is the next rocket launch?');
check('the next launch is the soonest one', /^The next launch: .*Soon/.test(r.t) && /Soon/.test(r.items[0].title), r);
r = ask('rocket launches this week');
check('a week of launches counts ahead', r.items?.length === 1 && /1 launch planned in the next 7 days/.test(r.t), r);
r = ask('rocket launches tomorrow');
check('no launch in that time: the next one is named', /No launch is planned tomorrow\. The next one: .*Soon/.test(r.t), r);
r = ask('Japanese rocket launches');
check('a day that is not fixed is said to be so', /around .*day not fixed yet/.test(r.t) && r.items.length === 1, r);
{
  const m = new Date(now + 90 * 24 * hour).toLocaleString('en', { month: 'long' });
  for (const q of [`launches in ${m}`, `How many launches are planned in ${m}?`]) {
    r = ask(q);
    check(
      `a month is understood: ${q}`,
      r.items?.length === 1 && /Far away/.test(r.items[0].title) && r.t.includes(`planned in ${m}`),
      r,
    );
  }
}
// the past: the list of launches that have flown, and what is said without it
r = ask('Was there a rocket launch yesterday?');
check(
  'a question about the past is not answered with the future',
  /^The list only holds launches that are still planned, so I cannot say what has flown\. The next one planned: .*Soon/.test(r.t),
  r,
);
r = ask('rocket launches in the last week', all({ launches: { n: 3, at: now, flown: false } }));
check('a list that could not be read is no "none"', /could not be read, so I cannot say/.test(r.t), r);
{
  const day = 24 * hour,
    noon = new Date(now).setHours(12, 0, 0, 0) - day, // yesterday
    flew = (title, at, more = {}) =>
      item('launches', title, { kind: 'Launch', at, status: 'Launch Successful', cc: ['China'], ...more }),
    with_ =
      (...l) =>
      q =>
        analyst(q, { ...view(), items: [...pile, ...l] }),
    q = with_(
      flew('Vega-C, First', noon),
      flew('Electron, Second', now - 5 * day, { status: 'Launch Failure', cc: ['New Zealand'] }),
      flew('Long March, Third', now - 20 * day),
    );
  const part = more => gapText(all({ launches: { n: 3, at: now, ...more } }), new Set()).join(' ');
  check(
    'what is missing of the launches is a gap',
    /^Only part of: Rocket launches \(.*did not answer/.test(part({ flown: false })),
    part({ flown: false }),
  );
  check(
    'so is an older copy of it',
    /those that have flown are as of 2 days ago/.test(part({ flown: now - 50 * hour })),
    part({ flown: now - 50 * hour }),
  );
  check('and nothing when all is there', part({ flown: true }) === '', part({ flown: true }));
  let a = ask('When is the next rocket launch?', all({ launches: { n: 3, at: now, flown: false } }));
  check('which says nothing about the next one', /^The next launch/.test(a.t) && !a.gap, a);
  a = q('Was there a rocket launch yesterday?');
  check('yesterday is yesterday', a.items.length === 1 && /^1 launch yesterday, successful\./.test(a.t), a);
  a = q('rocket launches in the last week');
  check(
    'a past week counts back',
    a.items.length === 2 && /^2 launches in the last 7 days, 1 of them not a full success/.test(a.t),
    a,
  );
  a = q('When was the last launch from New Zealand?');
  check('the last one from a country', /^The last launch from New Zealand: Electron, Second/.test(a.t), a);
  a = q('Any failed launches?');
  check('failures', a.items.length === 1 && /Electron/.test(a.t), a);
  a = with_(flew('Long March, Third', now - 4 * day))('Was there a rocket launch yesterday?');
  check('none yesterday, and the last one is named', /^No launch yesterday.*The last one: Long March, Third/.test(a.t), a);
  a = q('When is the next rocket launch?');
  check(
    'the next launch is still the soonest to come',
    /^The next launch: .*Soon/.test(a.t) && !a.items.some(x => x.at < now),
    a,
  );
  a = q('What did Apple launch this week?');
  check('a launch of another kind is no rocket', !a.items?.some(x => x.feed === 'launches') && /Apple/.test(a.t), a);
}
/* times and names of rockets */
{
  const y = new Date(now).getFullYear(),
    M = (t, o = { month: 'long' }) => new Date(t).toLocaleString('en', o),
    at = (yy, m, d = 15) => +new Date(yy, m, d, 12),
    fly = (title, t, more = {}) =>
      item('launches', title, { kind: 'Launch', at: t, cc: [], ...(t < now ? { status: 'Launch Successful' } : {}), ...more }),
    q = (s, ...l) =>
      analyst(s, {
        ...view(),
        items: [
          item('ransom', 'Chewy named by Falcon', { kind: 'Ransomware', cc: [], text: 'Retail. An attack.' }),
          item('aid', `Food aid planned for March ${y + 1}, launches later`, { src: 'A' }),
          ...l,
        ],
      }),
    flown = [
      fly('Falcon 9 Block 5 | Starlink Group 1', now - 2 * 24 * hour),
      fly('Starship | Flight 16', now - 9 * 24 * hour),
      fly('Long March 2C | Yaogan', now - 12 * 24 * hour),
    ],
    plan = [
      fly('Falcon 9 Block 5 | Crew-14', now + 5 * 24 * hour),
      fly('Ariane 62 | Galileo L15', now + 20 * 24 * hour),
      fly('Long March 12 | SatNet', now + 21 * 24 * hour),
      fly('Starship | Flight 17', now + 30 * 24 * hour, { loose: true }),
      fly('Electron | Aspera', at(y + 1, 2)),
      fly('New Glenn | Blue Moon', at(y + 1, 2, 20)),
    ],
    all_ = [...flown, ...plan],
    names = a => (a.items || []).map(x => x.title.split(' | ')[0]).join();
  let a = q(`How many launches are planned in March ${y + 1}?`, ...all_);
  check(
    'a month with its year is understood',
    names(a) === 'Electron,New Glenn' && a.t.startsWith(`2 launches planned in March ${y + 1}`),
    a,
  );
  a = q(`launch on March 20, ${y + 1}`, ...all_);
  check('so is a date', names(a) === 'New Glenn', a);
  a = q(`How many launches were there in ${M(now - 400 * 24 * hour)} ${new Date(now - 400 * 24 * hour).getFullYear()}?`, ...all_);
  check('a time before the list begins is no "none"', /goes back to .* only, so I cannot say what flew/.test(a.t), a);
  a = q(`launches in ${y + 1}`, ...all_);
  check('a year alone', /New Glenn/.test(names(a)) && /The list ends on .*so there can be more/.test(a.t), a);
  const then = new Date(now - 2 * 24 * hour);
  a = q(`How many rockets flew on ${then.getDate()} ${M(then)}?`, ...all_);
  check('a day that is over', names(a) === 'Falcon 9 Block 5' && /^1 launch on .*successful/.test(a.t), a);
  for (const [s, want] of [
    ['When is the next Falcon 9?', 'Falcon 9 Block 5 | Crew-14'],
    ['next Starship flight', 'Starship | Flight 17'],
    ['When is the next Starship?', 'Starship | Flight 17'],
    ['When does Starship fly?', 'Starship | Flight 17'],
    ['When may Starship fly?', 'Starship | Flight 17'],
    ['next Electron', 'Electron | Aspera'],
    ['next Long March', 'Long March 12 | SatNet'],
    ['next Ariane 6', 'Ariane 62 | Galileo L15'],
    ['next Galileo', 'Ariane 62 | Galileo L15'],
  ]) {
    a = q(s, ...all_);
    check(
      `"${s}" gives the next one first`,
      a.items?.[0]?.title === want && /^The next launch with/.test(a.t) && !a.items.some(i => i.at < now),
      a,
    );
  }
  a = q('last Starship', ...all_);
  check(
    'the last one of a rocket',
    names(a) === 'Starship' && /^The last launch with “Starship”: Starship \| Flight 16/.test(a.t),
    a,
  );
  a = q('next Falcon Heavy', ...all_);
  check('another rocket of that family is not taken for it', /^No planned launch with “Falcon Heavy”/.test(a.t), a);
  a = q('last Falcon attack', ...all_);
  check('a gang with the name of a rocket stays a gang', /Chewy/.test(a.items[0].title), a);
  a = q('rocket fire from Lebanon', ...all_);
  check('rocket fire is no launch to space', !a.items?.some(i => i.feed === 'launches'), a);
}
/* the time in a question, on a fixed day: Friday, 1 January 2027 */
{
  const day = +new Date(2027, 0, 1, 10),
    d = t => (t === Infinity ? 'open' : new Date(t).toLocaleDateString('sv')); // 2027-01-31
  for (const [q, back, ahead = back] of [
    ['launches in march 2027', '2027-03-01 2027-04-01'],
    ['in december', '2026-12-01 2027-01-01', '2027-12-01 2028-01-01'],
    ['january', '2027-01-01 2027-02-01'],
    ['how many flew in 2026', '2026-01-01 2027-01-01'],
    ['last month', '2026-12-01 2027-01-01'],
    ['next year', '2028-01-01 2029-01-01'],
    ['on january 7', '2026-01-07 2026-01-08', '2027-01-07 2027-01-08'],
    ['the 7th of march 2027', '2027-03-07 2027-03-08'],
    ['2026-12-28', '2026-12-28 2026-12-29'],
    ['from 3 to 5 march 2027', '2027-03-03 2027-03-06'],
    ['on monday', '2026-12-28 2026-12-29', '2027-01-04 2027-01-05'],
    ['last friday', '2026-12-25 2026-12-26'],
    ['this weekend', '2026-12-26 2026-12-28', '2027-01-02 2027-01-04'],
    ['next week', '2027-01-04 2027-01-11'],
    ['yesterday', '2026-12-31 2027-01-01'],
    ['3 days ago', '2026-12-29 2026-12-30'],
    ['in the last two weeks', '2026-12-18 2027-01-01'],
    ['since 30 december', '2026-12-30 2027-01-01'],
    ['after february 2027', '2027-03-01 open'],
    ['next long march'],
    ['when may starship fly'],
    ['a protest march in paris'],
    ['march on washington'],
    ['over 2000 people'],
  ]) {
    const t = timeIn(q, day),
      got = t && [t.back, t.ahead].map(p => `${d(p.from)} ${d(p.to)}`);
    check(`"${q}" is the right time`, back ? got && got[0] === back && got[1] === ahead : t === null, got);
  }
}
r = ask('upcoming Falcon launches');
check('so are other ways to ask for launches', r.items?.length === 2 && /Soon/.test(r.items[0].title), r);
r = ask('Russia launches attack');
check('an army that launches an attack is no rocket launch', !r.items?.some(x => x.feed === 'launches'), r);
r = ask('Which gangs attacked hospitals?');
check(
  'gangs and hospitals: a question about ransomware, by the line of business',
  r.items?.length === 1 && /Clinic/.test(r.items[0].title) && /line of business “Healthcare”/.test(r.t),
  r,
);
r = ask('Which hospitals were hacked?');
check(
  'the same when the question says hacked',
  r.items?.length === 1 && /Clinic/.test(r.items[0].title) && /line of business “Healthcare”/.test(r.t),
  r,
);
r = analyst('Which hospitals were hacked?', {
  ...view(),
  items: [...pile, item('ransom', 'Blue Inn named by Red John', { kind: 'Ransomware', cc: [], text: 'Hospitality. The claim.' })],
});
check('a hotel is no hospital', r.items.length === 1 && /Clinic/.test(r.items[0].title), r);
for (const q of ['Was a hospital hit by a cyberattack?', 'ransomware against hospitals']) {
  r = ask(q);
  check(`so is "${q}"`, r.items?.length === 1 && /Clinic/.test(r.items[0].title), r);
}
/* what is new: in the words people use, with and without a subject */
{
  const back = { ...view(), first: false, since: now - 5 * hour, fresh: pile.slice(0, 3) };
  for (const q of [
    'What changed since I was last here?',
    'What is new here?',
    'What’s new?',
    'what did I miss?',
    'Has anything changed?',
    'What came in while I was away?',
    'What is new since my last visit?',
  ]) {
    const a = analyst(q, back);
    check(`"${q}" gives what arrived since the last visit`, /^3 items arrived since /.test(a?.t) && a.items.length === 3, a);
    check(`"${q}" on the first visit`, /^This is your first visit/.test(ask(q).t) && !ask(q).items, ask(q));
  }
  const a = analyst('What changed in Cuba since I was last here?', { ...back, fresh: pile.slice(2, 4) });
  check('with a country: only the new items on it', /^Only what arrived since/.test(a.t) && a.items.length === 2, a);
}
r = ask('What is new with cholera?');
check('what is new with one thing is a question about that thing', r.items?.length === 1 && /Cholera/.test(r.items[0].title), r);
r = ask('What matters most today?');
check('what matters today is the assessment', r.all && /Biggest story|Confirmed|Reported/.test(r.t), r);
{
  const days = n => new Date(now).setHours(12, 0, 0, 0) - n * 24 * hour,
    l = [
      item('news', 'Harbour closed after the storm', { src: 'A', at: days(1) }),
      item('news', 'Parliament in Oslo meets', { src: 'A', at: days(4) }),
    ],
    on = new Date(days(4)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    q = s => analyst(s, { ...view(), items: l, told: null });
  let a = q('What happened yesterday?');
  check('a day alone gets what was reported on it', String(a.items) === String([l[0]]) && /^1 item yesterday/m.test(a.t), a);
  a = q(`What happened on ${on}?`);
  check('so does a date', a.items?.length === 1 && /Oslo/.test(a.items[0].title), [on, a]);
  a = q('What happened in 1999?');
  check('and a time before everything says so', !a.items && /from that time: in 1999\. The oldest item is from/.test(a.t), a);
  a = q('storm yesterday');
  check('a time and a word', a.items.length === 1 && /1 item yesterday with “storm”/.test(a.t), a);
  a = q('Oslo yesterday');
  check('a word of another day is not hidden', /No item|Nothing|other days/.test(a.t) && !/^1 item yesterday/m.test(a.t), a);
}
r = ask('What is happening in Latin America?');
check('a region that is no country is looked for and not dropped', /Latin America/.test(r.t) && !r.all, r);
r = ask('Any news on Japan?');
check('news first, planned launches last', r.items.length === 3 && /H3/.test(r.items.at(-1).title), r);
r = ask('Any volcano erupting?');
check('erupting volcanoes are found', /2 volcanoes.*1 with eruptive/.test(r.t) && /Etna/.test(r.items[0].title), r);
for (const q of ['Which countries block WhatsApp?', 'Is WhatsApp blocked anywhere?']) {
  r = ask(q);
  check(
    `"${q}" finds what only the text of a report says`,
    r.items?.length === 2 && /Gabon/.test(r.items[0].title) && /newest report is from/.test(r.t),
    r,
  );
}
r = ask('Earthquakes in California');
check(
  'California is not the whole country',
  r.items?.length === 1 && /Rio Dell/.test(r.items[0].title) && /No earthquake of M 4\.5/.test(r.t),
  r,
);
r = ask('floods in California');
check('nor in the news', r.items?.length === 1 && /Dam/.test(r.items[0].title), r);
r = ask('What happened in Kashmir?');
check('a place nobody names is said to be missing', !r.items?.length && /names Kashmir/.test(r.t), r);
r = ask('WHO');
check('WHO in capitals is the health organisation', /Cholera/.test(r.items?.[0]?.title), r);
check(
  'what Claude gets fits the question',
  pickFor('Ransomware in Japan', view()).some(x => /Takeda/.test(x.title)),
);
check(
  'and is a small part of a large collection',
  pickFor('cuba', { ...view(), items: Array.from({ length: 900 }, (_, i) => item('news', `Cuba story ${i}`)) }).length <= 150,
);
r = ask('Is any source down?', all({ who: { err: 'Could not be reached' } }));
check('a source that failed is named', /No answer from: Disease outbreaks/.test(r.t), r);
r = ask('disease outbreaks in Uganda', all({ who: { err: 'Could not be reached' } }));
check('an empty answer says that the source failed', /Not complete\. No answer from: Disease/.test(r.gap), r);

/* what Claude is given */
const d = digest(pile, all({ gdacs: { err: 'No answer in time' } }), new Set(['launches']), x => /Tonga/.test(x.title));
check('Claude gets every item', d.used === pile.length && pile.every(x => d.text.includes(x.title)));
check('and which sources failed or are off', /Disaster alerts: no answer/.test(d.text) && /launches: switched off/i.test(d.text));
check('and what is new', /Reported|Confirmed/.test(d.text) && /\| NEW \| M 6\.1/.test(d.text));
const many = digest(
  Array.from({ length: 4000 }, (_, i) => item('news', `Headline ${i} ${'long '.repeat(30)}`, { at: now - i * 1000 })),
  all(),
  new Set(),
  () => false,
);
check(
  'too many items: the text says how many are missing',
  many.used < many.all && /oldest [\d,]+ headlines were left out/.test(many.text) && many.text.length < 320000,
);

/* ---- the screen ---- */
let rows = Array.from({ length: 8 }, (_, i) => ({
    s: 'Paper ' + (i % 4),
    k: 'world',
    t: `Cuba talks go on, part ${i}`,
    d: '',
    u: 'https://news.test/' + i,
    at: iso(now - i * hour),
  })),
  stamp = iso(now - hour);
const file = (data, updated = stamp, more = {}) =>
    JSON.stringify({ updated, source: 'x', url: 'https://x.test/', ...more, data }),
  entry = (more = {}) => ({
    updated: stamp,
    source: 'News feeds',
    url: 'https://x.test/',
    group: 'fast',
    count: 1,
    ok: true,
    ...more,
  }),
  srv = await serve(rel => {
    if (rel === 'data/manifest.json')
      return JSON.stringify({
        news: entry(),
        gdelt: entry({ source: 'Events', every: 6 }),
        ooni: entry({ source: 'Blocked', updated: iso(now - 40 * 24 * hour) }),
        ransomware: entry({ source: 'Gangs', ok: false, error: 'Time-out', since: iso(now - 5 * hour) }),
        volcanoes: entry({ source: 'Volcanoes', group: 'weekly', every: 168 }),
        fires: entry({ source: 'Fire map', every: 1, updated: iso(now - 7 * hour) }),
        calls: entry({ source: 'Police calls', every: 1, updated: iso(now - 0.6 * hour) }),
      });
    if (rel === 'data/news.json')
      return file(rows, stamp, { from: Object.fromEntries(rows.map(r => [r.s, iso(now - 100 * hour)])) });
    if (rel === 'data/gdelt.json') return file({ kind: { 19: 'Armed fighting' }, rows: [] });
    if (rel === 'data/ooni.json')
      return file([
        {
          id: '1',
          t: 'Gabon blocked social media',
          d: 'Blocking of WhatsApp',
          s: iso(now - 200 * 24 * hour),
          cc: ['GA'],
          tags: [],
        },
      ]);
    if (rel === 'data/ransomware.json') return file([['Firm', 'Gang', 'DE', 'x', iso(now - hour), '']]);
    if (rel === 'data/volcanoes.json') return file([]);
  }),
  br = await browser();
let gdacsUp = false,
  quakesUp = true,
  answer = () => stream(sse(['## News\n', '1. **Reported** one\n2. **Reported** two']));
const rocket = (name, at, status, place, [latitude, longitude]) => ({
  id: name,
  name,
  net: iso(at),
  status: { name: status },
  pad: { name: 'Pad 1', latitude, longitude, location: { name: place } },
});
const sent = [],
  answers = {
    'gdacs.org': () => (gdacsUp ? { features: [] } : null),
    'earthquake.usgs.gov': () =>
      quakesUp
        ? {
            features: [
              {
                id: 'q1',
                properties: { mag: 5.1, place: 'Fiji region', time: now - hour },
                geometry: { type: 'Point', coordinates: [178, -18, 10] },
              },
            ],
          }
        : null,
    'gatech.edu': () => ({ data: [] }),
    'who.int': () => ({ value: [] }),
    'thespacedevs.com': u => ({
      results: String(u).includes('/previous/')
        ? [rocket('Electron | Flown', now - 50 * hour, 'Launch Successful', 'Mahia Peninsula, New Zealand', [-39.3, 177.9])]
        : [
            rocket('Long March | Sooner', now + 50 * hour, 'Go for Launch', 'Jiuquan, China', [41, 100.3]),
            rocket('Falcon 9 | Later', now + 90 * hour, 'Go for Launch', 'Cape Canaveral SFS, FL, USA', [28.6, -80.6]),
          ],
    }),
    'api.anthropic.com': (u, q) => {
      if (q.method() === 'OPTIONS') return { status: 204, headers: { 'access-control-allow-methods': '*' } };
      sent.push(JSON.parse(q.postData()));
      return answer();
    },
  };
const parts = [];
parts.push(
  (async () => {
    const ctx = await context(br, { answers, kept: true }), // a source that fails later is stood in for by its last answer
      { p, errs } = await open(ctx, srv.base, '#/fusion'),
      mid = p.locator('.stack.first');
    await p.waitForFunction(() => /No answer from: Disaster alerts/.test(document.querySelector('.gaps')?.innerText), null, {
      timeout: 20000,
    });
    let t = await mid.innerText();
    check(
      'the page says that disaster alerts were not checked',
      /Gaps[\s\S]*No answer from: Disaster alerts/.test(t),
      t.slice(0, 600),
    );
    check('and gives no all-clear', !/no new red or orange/i.test(t));
    check('headlines carry their label', (await mid.locator('.item .tag').count()) >= 8);
    check('the first line says what happened', /Biggest story: “Cuba talks go on/.test(t), t.slice(0, 900));
    check(
      'an old report is not counted, but the list says so',
      !/Gabon/.test(await mid.innerText()) &&
        /Censorship\s*0\s*No new report since/.test(await p.locator('.stack').first().innerText()),
      await p.locator('.stack').first().innerText(),
    );
    check(
      'the chart says which sources it counts',
      /Counted from the 4 of 4 news sources whose headlines are complete/.test(t) &&
        /Countries named most, last three days/.test(t),
      t.slice(-900),
    );
    // the search: any order, and old reports under their own heading
    const left = p.locator('.stack').first(),
      find = async q => {
        await p.getByLabel('Search every source').fill(q);
        await p.waitForTimeout(500);
        return left.innerText();
      };
    check(
      'the search takes words in any order',
      /8 results with all the words/.test(await find('talks cuba')),
      await find('talks cuba'),
    );
    check(
      'it finds what only a report says',
      /Nothing recent\.[\s\S]*Older or small, 1[\s\S]*Gabon/.test(await find('whatsapp')),
      await find('whatsapp'),
    );
    t = await find('cuba talks tlaks');
    check(
      'a typing error does not empty the search, and is named',
      /Nothing has all the words\. No item has “tlaks”\.[\s\S]*With only some of the words, 8/.test(t),
      t.slice(0, 400),
    );
    check(
      'not even when only an old entry is left',
      /Older or small, with only some of the words, 1[\s\S]*Gabon/.test(await find('whatsapp tlaks')),
      await find('whatsapp tlaks'),
    );
    await find('');
    // launches: both lists are read, and the site is known with its state
    const reply = async q => {
      const n = await p.locator('.chat .answer').count();
      await p.getByLabel('Ask the analyst').fill(q);
      await p.getByRole('button', { name: 'Ask', exact: true }).click();
      await p.locator('.chat .answer').nth(n).waitFor();
      return p.locator('.chat .turn').last().innerText();
    };
    t = await reply('Any rocket launches in the last week?');
    check('launches that have flown are read', /1 launch in the last 7 days, successful[\s\S]*Electron \| Flown/.test(t), t);
    t = await reply('When is the next launch from Florida?');
    check('the next launch from a state', /The next launch from Florida: Falcon 9 \| Later/.test(t), t);
    // one subject only
    await p.getByRole('button', { name: 'Economy', exact: true }).click();
    check('a subject without items says so', /Nothing collected on this subject/.test(await mid.innerText()));
    await p.getByRole('button', { name: 'All', exact: true }).click();

    // Check now reads a newly published copy
    rows = [
      { s: 'Paper 9', k: 'world', t: 'Fresh from the press: Mali vote', d: '', u: 'https://news.test/new', at: iso(now) },
      ...rows,
    ];
    stamp = iso(now);
    gdacsUp = true;
    await p.getByPlaceholder('Word, name or country').fill('mali');
    await p.getByRole('button', { name: 'Watch', exact: true }).click();
    await p.getByRole('button', { name: 'Check now' }).click();
    await p.getByText('Fresh from the press').first().waitFor({ timeout: 15000 });
    check('Check now shows what was published since', true);
    check('a new match is announced', await p.getByText('1 new alert for your watch words').isVisible());
    await p.waitForFunction(() => !/Disaster alerts/.test(document.querySelector('.gaps').innerText));
    check(
      'an old copy stays named among the gaps',
      /Only an older copy of: Censorship \(40 days ago\)/.test(await mid.innerText()),
    );
    check('an answered list may give the all-clear', /no new red or orange/i.test(await mid.innerText()));
    await p.getByText('1 new alert').click();
    await p.getByRole('button', { name: 'Check now' }).click();
    await p.waitForTimeout(1500);
    check('the same match is not announced again', !(await p.getByText('1 new alert').count()));
    await p.getByRole('tab', { name: 'Alerts' }).click();
    check('one item matches', /1 item matches “mali”/.test(await mid.innerText()), (await mid.innerText()).slice(0, 200));

    // a second visit, hours later, with one source failing
    await p.evaluate(() => {
      const s = JSON.parse(localStorage['hb.fus.seen']);
      s.last -= 5 * 36e5;
      localStorage['hb.fus.seen'] = JSON.stringify(s);
    });
    rows = [{ s: 'Paper 9', k: 'world', t: 'Second visit story', d: '', u: 'https://news.test/new2', at: iso(now) }, ...rows];
    stamp = iso(now + 1000);
    quakesUp = false;
    await p.reload();
    const fresh = async () => {
      await p.getByRole('tab', { name: 'Changes' }).click();
      await p.waitForFunction(() => /Checked/.test(document.body.innerText), null, { timeout: 20000 });
      await p.waitForTimeout(700);
      return mid.innerText();
    };
    t = await fresh();
    check('only the new item is new', /^[\s\S]*1 new item since/.test(t) && /Second visit story/.test(t), t.slice(0, 300));
    check(
      'a failed source is named there, with the age of what stands in for it',
      /Compared only up to an older copy, because there is no newer one: Earthquakes, M 4\.5 and up \(([^)]* ago|just now)\)/.test(
        t,
      ),
      t.slice(0, 400),
    );
    await p.reload();
    t = await fresh();
    check('a reload is not a new visit', /1 new item since/.test(t), t.slice(0, 300));
    quakesUp = true;
    await p.getByRole('button', { name: 'Check now' }).click();
    await p.waitForTimeout(1500);
    t = await mid.innerText();
    check('a source that comes back is not all new', /1 new item since/.test(t), t.slice(0, 300));

    // the Sources tab
    await p.getByRole('tab', { name: 'Sources' }).click();
    await p.getByText('Copies made on a schedule').waitFor();
    const row = n => mid.locator('tr', { hasText: n }).innerText();
    check('an old copy is late, not working', /Late/.test(await row('Blocked')), await row('Blocked'));
    check(
      'a copy that should be an hour old and is seven is not called up to date',
      /7 h old/.test(await row('Fire map')) &&
        !/Up to date/.test(await row('Fire map')) &&
        /Up to date/.test(await row('Police calls')),
      await row('Fire map'),
    );
    check(
      'a failed job says why and since when',
      /Last try failed[\s\S]*Time-out[\s\S]*Failing since/.test(await row('Gangs')),
      await row('Gangs'),
    );
    check('the rhythm is the real one', /every 6 hours/.test(await row('Events')) && /every week/.test(await row('Volcanoes')));
    check('no page errors', !errs.length, errs);
    await ctx.close();
  })(),
);
await Promise.all(parts);
{
  // Claude
  const ctx = await context(br, { answers });
  await ctx.addInitScript(() => sessionStorage.setItem('hb.key.claude', 'sk-ant-made-up'));
  const { p, errs } = await open(ctx, srv.base, '#/fusion'),
    mid = p.locator('.stack.first');
  await p.waitForFunction(() => /For Claude/.test(document.body.innerText) && /Checked/.test(document.body.innerText), null, {
    timeout: 20000,
  });
  check(
    'the cost is estimated beforehand',
    /For Claude: \d+ of the \d+ items.* are sent to Anthropic with your key, about [\d,]+ tokens, roughly/.test(
      await mid.innerText(),
    ) ||
      /For Claude: all \d+ items are sent to Anthropic with your key, about [\d,]+ tokens, roughly/.test(await mid.innerText()),
    (await mid.innerText()).match(/For Claude.*/)?.[0],
  );
  check(
    'the price stands on the buttons',
    /^Write it with Claude, about \$0\.\d\d$/.test(await p.getByRole('button', { name: 'Write it with Claude' }).innerText()) &&
      /^Ask Claude instead, about \$0\.\d\d$/.test(await p.getByRole('button', { name: 'Ask Claude instead' }).innerText()),
  );
  let free;
  answer = () =>
    new Promise(
      ok => (free = () => ok(stream(sse(['1. **Reported** first\n2. **Reported** half a sent'], { end: 'max_tokens' })))),
    );
  await p.getByRole('button', { name: 'Write it with Claude' }).click();
  await mid.getByRole('button', { name: 'Stop' }).waitFor();
  await p.getByRole('button', { name: 'Check now' }).click();
  await p.waitForTimeout(1200);
  check('a refresh leaves the Stop button', await mid.getByRole('button', { name: 'Stop' }).isVisible());
  await p.getByLabel('Ask the analyst').fill('second question');
  await p.getByRole('button', { name: 'Ask Claude instead' }).click();
  await p.waitForTimeout(300);
  check('a second question waits', sent.length === 1 && (await p.locator('.chat .msg').count()) === 0);
  await p.getByRole('button', { name: 'Ask', exact: true }).click();
  await p.locator('.chat .msg').nth(1).waitFor();
  check('a free question need not wait', sent.length === 1);
  free();
  await mid.locator('.brief ol li').nth(1).waitFor();
  check('a cut-off briefing says so', /Not complete.*cut off/.test(await mid.innerText()));
  check(
    'when and from what it was written stands above it',
    /Written by Claude on .* from (all )?\d+ (of \d+ )?items/.test(await mid.innerText()),
  );
  await p.getByRole('tab', { name: 'Links' }).click();
  await p.getByRole('tab', { name: 'Overview' }).click();
  check('it still says so after a redraw', /Not complete/.test(await mid.innerText()));
  await p.reload();
  check(
    'the free question of before is still there',
    await p
      .locator('.chat .msg.me', { hasText: 'second question' })
      .waitFor()
      .then(() => true),
  );
  await p.getByRole('button', { name: 'New conversation' }).click();
  await p.getByRole('button', { name: /^Claude’s of/ }).click({ timeout: 20000 });
  check('and after a reload', /Not complete/.test(await mid.locator('.brief').innerText()));
  answer = () => stream(sse(['Nothing failed.']));
  const before = sent.length;
  await p.getByRole('button', { name: 'Is any source down?' }).click();
  await p.locator('.chat .answer').waitFor();
  check(
    'with a key the free answer still comes first and nothing is sent',
    /Every source answered|No answer from|Only an older copy/.test(await p.locator('.chat').innerText()) &&
      sent.length === before,
    await p.locator('.chat').innerText(),
  );
  await p.getByRole('button', { name: /^Ask Claude, (about \$|less)/ }).click();
  await p.locator('.chat .bill').waitFor();
  const data = () => sent.at(-1).messages[0].content[0].text;
  check(
    'Claude is told the state of each source',
    /State of the sources:[\s\S]*Earthquakes, M 4\.5 and up \(USGS\): answered/.test(data()),
  );
  // a question about one thing sends that thing, and the next one about it the same text again
  await p.reload();
  await p.waitForFunction(() => /Ask Claude instead/.test(document.body.innerText) && /Checked/.test(document.body.innerText));
  await p.getByRole('button', { name: 'New conversation' }).click();
  const askClaude = async q => {
    const n = (await p.locator('.chat .bill').count()) + 1;
    await p.getByLabel('Ask the analyst').fill(q);
    await p.getByRole('button', { name: 'Ask Claude instead' }).click();
    await p.waitForFunction(n => document.querySelectorAll('.chat .bill').length === n, n);
  };
  await askClaude('Which ransomware gangs hit Germany?');
  check(
    'the items that fit are among them',
    /Firm named by Gang/.test(data()) && /Picked out for this question/.test(data()),
    data().slice(0, 500),
  );
  const first = data();
  await askClaude('And which of them hit Germany?');
  check(
    'a second question sends the same material, which is read again at a lower price',
    data() === first && sent.at(-1).messages.length === 3,
    sent.at(-1).messages.length,
  );
  // a key that is taken away changes the words on screen
  await p.evaluate(() => {
    sessionStorage.removeItem('hb.key.claude');
    dispatchEvent(new Event('hb:keys'));
  });
  check(
    'without the key the panel says how it answers',
    await p.getByText('Answers come from matching and counting').isVisible(),
  );
  check('no page errors with Claude', !errs.length, errs);
  await ctx.close();
}
for (const [what, more] of [
  ['a desktop', { viewport: { width: 1360, height: 820 } }],
  ['a phone', phone],
]) {
  // Claude's answer starts where it can be read, however long it gets
  const ctx = await context(br, { answers, ...more });
  await ctx.addInitScript(() => sessionStorage.setItem('hb.key.claude', 'sk-ant-made-up'));
  const { p, errs } = await open(ctx, srv.base, '#/fusion'),
    on = more === phone;
  await p.waitForFunction(() => /Checked/.test(document.body.innerText), null, { timeout: 20000 });
  if (on) await p.getByRole('tab', { name: 'Ask', exact: true }).click();
  // where the newest element stands in the box that scrolls, in points
  const place = sel =>
      p.evaluate(sel => {
        const e = [...document.querySelectorAll(sel)].at(-1);
        let box = e.parentElement;
        while (box.scrollHeight < box.clientHeight + 3 || !/auto|scroll/.test(getComputedStyle(box).overflowY))
          box = box.parentElement;
        const a = e.getBoundingClientRect(),
          b = box.getBoundingClientRect();
        return { top: a.top - b.top, under: b.bottom - a.bottom, high: a.height, box: b.height, at: box.scrollTop };
      }, sel),
    // on a phone the question box stays above the answers
    stands = a => a.top >= -1 && a.top < (on ? 180 : 30),
    long = ['- **Reported:** a line of an answer with the words that it takes to fill a line of it (Paper 1).\n'],
    ask = async (q, paid) => {
      await p.getByLabel('Ask the analyst').fill(q);
      await p.getByRole('button', paid ? { name: 'Ask Claude instead' } : { name: 'Ask', exact: true }).click();
    },
    bills = n => p.waitForFunction(n => document.querySelectorAll('.chat .bill').length === n, n),
    settled = () =>
      p.evaluate(() => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(f)))));
  let free;
  answer = () => new Promise(ok => (free = () => ok(stream(sse(Array(24).fill(long[0]))))));
  const write = async n => {
    await p.waitForFunction(() => document.querySelector('.chat .spin'));
    while (!free) await p.waitForTimeout(50);
    const stop = await place('.chat .row:has(.spin) button');
    free();
    free = null;
    await bills(n);
    await settled();
    return stop;
  };
  await ask('What happened in Cuba?');
  await p.getByRole('button', { name: /^Ask Claude, (about \$|less)/ }).click();
  let stop = await write(1),
    a = await place('.chat .viaclaude');
  check(`${what}: the Stop button is in sight while Claude works`, stop.top >= 0 && stop.under >= 0, stop);
  check(`${what}: an answer under a free one is shown from its start`, a.high > a.box / 2 && stands(a), a);
  await ask('What happened in Mali?', true);
  stop = await write(2);
  a = await place('.chat .turn');
  check(`${what}: also when Claude is asked at once`, stop.top >= 0 && stop.under >= 0 && a.high > a.box / 2 && stands(a), [
    stop,
    a,
  ]);
  if (!on) {
    // whoever scrolls away in the meantime is left there
    await ask('What happened in Chad?', true);
    await p.waitForFunction(() => document.querySelector('.chat .spin'));
    await p.locator('.chat .turn').last().hover();
    await p.mouse.wheel(0, -400);
    const was = (await place('.chat .turn')).at;
    await p.waitForFunction(was => {
      let box = document.querySelector('.chat');
      while (!/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
      return box.scrollTop < was - 100 || box.scrollTop === 0;
    }, was);
    // Safari's engine glides on for a while, longer on a busy machine: wait until the box stands still
    await p.evaluate(() => {
      let box = document.querySelector('.chat'),
        last = -1,
        same = 0;
      while (!/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
      return new Promise(done => {
        const look = () => {
          same = box.scrollTop === last ? same + 1 : 0;
          last = box.scrollTop;
          if (same < 20) requestAnimationFrame(look);
          else done();
        };
        look();
      });
    });
    const at = (await place('.chat .turn')).at;
    await write(3);
    check('a reader who scrolls is left alone', Math.abs((await place('.chat .turn')).at - at) < 60, [
      at,
      await place('.chat .turn'),
    ]);
  }
  check(`no page errors with a long answer on ${what}`, !errs.length, errs);
  await ctx.close();
}
{
  // an alert that gets worse is new again, and says so
  let level = 'Orange';
  const day = t => iso(t).slice(0, 19),
    storm = () => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [150, 12] },
      properties: {
        eventtype: 'TC',
        eventid: 77,
        episodeid: 1,
        name: 'Tropical Cyclone TEST-27',
        alertlevel: level,
        iscurrent: 'true',
        country: 'Guam',
        fromdate: day(now - 30 * hour),
        todate: day(now + hour),
        datemodified: day(now - hour),
        url: { report: 'https://www.gdacs.org/report' },
        severitydata: { severitytext: 'Strong' },
      },
    }),
    ctx = await context(br, { answers: { ...answers, 'gdacs.org': () => ({ features: [storm()] }) } }),
    { p } = await open(ctx, srv.base, '#/fusion'),
    mid = p.locator('.stack.first');
  await p.waitForFunction(() => /Checked/.test(document.body.innerText), null, { timeout: 20000 });
  await p.evaluate(() => {
    const s = JSON.parse(localStorage['hb.fus.seen']);
    s.last -= 5 * 36e5;
    localStorage['hb.fus.seen'] = JSON.stringify(s);
  });
  level = 'Red';
  await p.reload();
  await p.waitForFunction(() => /Checked/.test(document.body.innerText), null, { timeout: 20000 });
  await p.getByRole('tab', { name: 'Changes' }).click();
  await p.waitForTimeout(500);
  const t = await mid.innerText();
  check(
    'a raised alert is new, and says from what',
    /1 new item since[\s\S]*TEST-27[\s\S]*Raised from orange to red/.test(t),
    t.slice(0, 500),
  );
  await ctx.close();
}
{
  // a phone: search, watch words and questions are tabs, not six screens further down
  const ctx = await context(br, { answers, ...phone }),
    { p, errs } = await open(ctx, srv.base, '#/fusion'),
    tab = n => p.getByRole('tab', { name: n, exact: true }).click();
  await p.waitForFunction(() => /Checked/.test(document.body.innerText), null, { timeout: 20000 });
  await p.locator('.judge li').first().waitFor();
  check('nothing sticks out on a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  check(
    'the first sentence of the assessment is on the first screen',
    await p.evaluate(() => document.querySelector('.judge li').getBoundingClientRect().bottom < innerHeight),
  );
  await tab('Ask');
  await p.getByLabel('Ask the analyst').fill('What happened in Cuba?');
  await p.getByRole('button', { name: 'Ask', exact: true }).click();
  await p.locator('.chat .answer').waitFor();
  const box = await p.evaluate(() => {
    const chat = document.querySelector('.chat');
    let cut = false;
    for (let e = chat; e && e !== document.body; e = e.parentElement)
      if (
        e.scrollHeight > e.clientHeight + 2 &&
        /auto|scroll|hidden/.test(getComputedStyle(e).overflowY) &&
        e.clientHeight < innerHeight * 0.6
      )
        cut = true;
    return {
      cut,
      open: document.querySelector('.ready').open,
      top: document.querySelector('.turn').getBoundingClientRect().top,
      high: innerHeight,
    };
  });
  check('the answer is not squeezed into a small box', !box.cut && box.top > 0 && box.top < box.high / 2, box);
  check('the ready-made questions make room', !box.open);
  await tab('Search');
  await p.getByLabel('Search every source').fill('talks cuba');
  await p.getByText('8 results').or(p.getByText('results with all the words')).first().waitFor();
  check('the search is one tab away', true);
  await tab('Alerts');
  await p.getByLabel('Word, name or country to watch for').fill('Cuba');
  await p.getByRole('button', { name: 'Watch', exact: true }).click();
  check('the watch box is in the Alerts tab', await p.getByText(/items match “Cuba”/).isVisible());
  // each tab is found as far down as it was left
  await tab('Overview');
  await p.evaluate(() => (document.querySelector('.fus .desk').scrollTop = 300));
  // not by a press, for which the page would have to go up first
  await p.evaluate(() => (location.hash = '#/fusion/links'));
  await p.getByText(/Stories in several sources, \d/).waitFor();
  await p.goBack();
  await p.locator('.judge li').first().waitFor();
  await p.waitForTimeout(400);
  check(
    'a tab returns as far down as it was left',
    (await p.evaluate(() => document.querySelector('.fus .desk').scrollTop)) === 300,
  );
  // turned or put beside a larger window: everything goes back to its column
  await p.setViewportSize({ width: 1300, height: 800 });
  await p.waitForTimeout(400);
  check(
    'on a wide window the columns are back',
    (await p.getByRole('tab', { name: 'Ask', exact: true }).count()) === 0 &&
      (await p.getByLabel('Ask the analyst').isVisible()) &&
      (await p.getByLabel('Search every source').isVisible()),
  );
  check('no page errors on a phone', !errs.length, errs);
  await ctx.close();
}
{
  const ctx = await context(br, { answers, viewport: { width: 820, height: 1180 } }),
    { p } = await open(ctx, srv.base, '#/fusion');
  await p.waitForFunction(() => /Checked/.test(document.body.innerText), null, { timeout: 20000 });
  check('nothing sticks out on a tablet', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await ctx.close();
}
await br.close();
srv.close();
done();
