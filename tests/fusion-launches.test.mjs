// Fusion Center: questions about rocket launches, in the words people use and the way they type on a phone. All on made-up lists, on 1 January 2027.
import fs from 'node:fs/promises';
import path from 'node:path';
import { root, checks } from './lib.mjs';
import { countryFinder } from '../js/fusion/names.js';
import { analyst } from '../js/fusion/analyst.js';
import { SRC, sureOf } from '../js/fusion/read.js';
import { timeIn } from '../js/fusion/when.js';
import { inFull, spoken } from '../js/fusion/words.js';
const { check, done } = checks('fusion-launches');
const NOW = +new Date(2027, 0, 1, 10);
Date.now = () => NOW;
const land = countryFinder(JSON.parse(await fs.readFile(path.join(root, 'data/countries.json'))).data),
  item = (feed, title, at, more = {}) => {
    const x = { feed, title, at, src: feed, kind: 'News', links: [], text: '', w: new Set(), ...more };
    x.cc = more.cc || land.find(title);
    x.c = sureOf(x, SRC.find(s => s[0] === feed)[3]);
    return x;
  },
  d = (m, n, h = 12) => +new Date(m > 6 ? 2026 : 2027, m - 1, n, h),
  fly = (title, at, run, cc, place, more = {}) =>
    item('launches', title, at, {
      kind: 'Launch',
      run,
      cc: [cc],
      status: at < NOW ? 'Launch Successful' : 'Go for Launch',
      tags: [run, place],
      facts: [
        ['By', run],
        ['Site', place],
      ],
      ...more,
    }),
  CAPE = 'Cape Canaveral SFS, Florida, USA',
  VAND = 'Vandenberg SFB, California, USA',
  US = 'United States',
  loose = said => ({ loose: true, said, status: 'To Be Determined' });
const LISTS = [
  fly('Falcon 9 Block 5 | Starlink Group 1-1', d(12, 6), 'SpaceX', US, CAPE),
  fly('Long March 2C | Yaogan 50', d(12, 9), 'China Aerospace Science and Technology Corporation', 'China', 'Jiuquan'),
  fly('Falcon 9 Block 5 | Starlink Group 1-2', d(12, 12), 'SpaceX', US, VAND),
  fly('Starship | Starlink Group 30-1 (Starship Flight 16)', d(12, 20), 'SpaceX', US, 'SpaceX Starbase, Texas, USA'),
  fly('Long March 12 | SatNet 9', d(12, 24), 'China Aerospace Science and Technology Corporation', 'China', 'Wenchang'),
  fly('Electron | Night Owl', d(12, 27), 'Rocket Lab', 'New Zealand', 'Mahia Peninsula, New Zealand'),
  fly('Vega-C | Iride 1', d(12, 28), 'Avio S.p.A', 'France', 'Guiana Space Centre, French Guiana'),
  fly('Falcon 9 Block 5 | Amazon Leo 5', d(1, 7), 'SpaceX', US, CAPE),
  fly('Falcon 9 Block 5 | Weather 2', d(1, 9), 'SpaceX', US, VAND),
  fly('Long March 8A | SatNet 10', d(1, 15), 'China Aerospace Science and Technology Corporation', 'China', 'Wenchang'),
  fly('Electron | Aspera', d(1, 29), 'Rocket Lab', 'New Zealand', 'Mahia Peninsula, New Zealand'),
  fly(
    'Starship | Starlink Group 30-2 (Starship Flight 17)',
    d(1, 31),
    'SpaceX',
    US,
    'SpaceX Starbase, Texas, USA',
    loose('January 2027'),
  ),
  fly('H3-22 | Radar 4', d(2, 20), 'Mitsubishi Heavy Industries', 'Japan', 'Tanegashima, Japan'),
  fly('Ariane 62 | Galileo L15', d(2, 28), 'Arianespace', 'France', 'Guiana Space Centre, French Guiana', loose('February 2027')),
  fly('Falcon 9 Block 5 | Crew-14', d(3, 5), 'SpaceX', US, 'Kennedy Space Center, Florida, USA', {
    text: 'Four astronauts for NASA.',
  }),
  fly('New Glenn | Blue Moon 2', d(3, 31), 'Blue Origin', US, CAPE, loose('March 2027')),
];
const REST = [
  item('ransom', 'Chewy named by Falcon', d(12, 30), { kind: 'Ransomware', text: 'Retail. An attack.' }),
  item('news', 'North Korea fires a missile after the launch of its destroyer', d(12, 31)),
  item('news', 'Apple launches a new iPhone', d(12, 31)),
  item('news', 'A man called Starship is arrested in London', d(12, 30)),
  item('news', 'Police launch an investigation into a fire in Madrid', d(12, 29)),
  item('news', 'Rocket fire from Lebanon', d(12, 30)),
  item('news', 'Uganda to start pumping crude oil for export on 22 January', d(12, 31)),
  item('news', 'Cuban envoy warns of an invasion', d(12, 30), { cc: ['Cuba'] }),
  item('news', 'How to switch your bank', d(12, 30)),
  item('quakes', 'M 5.5, near Honshu, Japan', d(12, 29), { kind: 'Earthquake', mag: 5.5 }),
];
/* A country launches something, and it does fly to space; words next to "launch" that no launch has and that only describe them. */
const ROCKETS = [
  ['SpaceX launches secret satellite', 'Amazon Leo 5'],
  ['SpaceX launches 21 satellites for the military', 'Amazon Leo 5'],
  ['SpaceX launches cargo mission to the space station', 'Amazon Leo 5'],
  ['NASA launches moon rover', ''],
  ['China launches weather satellite', ''],
  ['China launches satellite internet', 'SatNet 10'],
  ['Russia launches Progress cargo ship', ''],
  ['Norway launches satellite', ''],
  ['Europe launches climate satellite into orbit', ''],
  ['Vega launches Biomass satellite', 'Iride 1'],
  ['Starlink launches from Florida', ''],
  ['Starlink launches tracker', ''],
  ['rideshare mission launches', ''],
  ['Transporter-17 launch', ''],
  ['Transporter-17 launches', ''],
  ['Transporter 17 launches', ''],
  ['Japan launches rocket', 'Radar 4'],
  ['Japan launches spy satellite', 'Radar 4'],
  ['China launches satellites', 'SatNet 10'],
  ['China launches lunar probe', 'SatNet 10'],
  ['China launches mission to the moon', 'Amazon Leo 5'],
  ['China launches SatNet', 'SatNet 10'],
  ['US launches crew to the space station', 'Crew-14'],
  ['SpaceX launches Starlink satellites', 'Flight 17'],
  ['SpaceX launches delayed', 'Amazon Leo 5'],
  ['SpaceX launch cost', 'Amazon Leo 5'],
  ['Rocket Lab launches Aspera', 'Aspera'],
  ['US launches this month', 'Amazon Leo 5'],
  ['US launches visible from Florida', 'Amazon Leo 5'],
  ['US launches photos', 'Amazon Leo 5'],
  ['US launches janury', 'Amazon Leo 5'],
  ['Japanese launches compared', 'Radar 4'],
  ['Japan launch industry', 'Radar 4'],
  ['Does China launch this month?', 'SatNet 10'],
  ['What does Japan launch next?', 'Radar 4'],
  ['When is Japan launching?', 'Radar 4'],
  ['weird launches', 'Amazon Leo 5'],
  ['any expensive launches in January?', 'Amazon Leo 5'],
  ['How loud are launches?', 'Amazon Leo 5'],
  ['best beach to watch the next launch', 'Amazon Leo 5'],
];
const view = {
    items: [...LISTS, ...REST],
    back: [],
    state: Object.fromEntries(SRC.map(s => [s[0], { n: 1, at: NOW, flown: true }])),
    off: new Set(),
    fresh: [],
    first: true,
    countries: land,
  },
  ask = q => {
    try {
      return analyst(q, view) || { t: '' };
    } catch (e) {
      return { t: `no answer: ${e}` };
    }
  },
  LEO = 'Amazon Leo 5',
  S17 = 'Flight 17',
  VEGA = 'Iride 1';

/* ---- the question, which launch stands first, how many the answer is about, and what it says ---- */
const TABLE = [
  // the next one
  ["When's the next launch?", LEO, 9],
  ["When'll the next rocket launch?", LEO, 9],
  ["What's launching next?", LEO, 9],
  ['date of the next launch', LEO, 9],
  ["What's the date of the next launch?", LEO, 9],
  ['countdown to the next rocket launch', LEO, 9],
  ['How long until the next lift-off?', LEO, 9],
  ["Could you tell me when the next rocket's going up, please?", LEO, 9],
  ['When is the next space flight?', LEO, 9],
  ['launch calendar', LEO, 9],
  ['launch after the next one', 'Weather 2'],
  ['next three launches', LEO, 3],
  // by name
  ["When's the next Falcon 9?", LEO, 3],
  ['date of the next Falcon 9 launch', LEO, 3],
  ['countdown to the next Falcon 9', LEO, 3],
  ["Falcon 9's next flight", LEO, 3],
  ["How's the next Starship flight looking?", S17, 1],
  ["When'll Starship fly again?", S17, 1],
  ['countdown to Starship flight 17', S17, 1],
  ["When's the next Electron?", 'Aspera', 1],
  ["What's the date of the next Ariane 6?", 'Galileo', 1],
  ["When's SpaceX's next launch?", LEO, 4],
  ["What's Rocket Lab launching next?", 'Aspera', 1],
  ["When's Crew-14?", 'Crew-14', 1],
  ["When's the next launch from Florida?", LEO, 3],
  ["When's China's next launch?", 'SatNet 10', 1],
  ["When's the next Vulcan?", LEO, 0, /^No planned launch with “Vulcan” is on the list/i],
  // the first and the last, how many, and several of one kind
  ["What's the first launch of 2027?", LEO, 9, /^The first launch in 2027 with a fixed day/],
  ['first launch of the year', LEO, 9, /^The first launch in 2027/],
  ['first Falcon 9 of 2027', LEO, 3, /^The first launch with “Falcon 9” in 2027/i],
  ['second launch in January', 'Weather 2', 5],
  ['last launch in January', 'Aspera', 5, /1 of them without a fixed day yet/],
  ['first launch of 2026', 'Starlink Group 1-1', 7, /goes back to 6 Dec 2026 only, so I cannot say which launch was the first/],
  ['last launch of the year', 'Crew-14', 9, /The list ends on 31 Mar 2027, so I cannot say/],
  ["What's the last launch of 2026?", VEGA, 7],
  ['How many Falcon 9s flew in 2026?', 'Starlink Group 1-2', 2, /^2 launches with “Falcon 9” in 2026/i],
  ['How many Falcon 9s are planned in January?', LEO, 2, /^2 launches with “Falcon 9” planned in January 2027/i],
  ['How many Starships flew in December?', 'Flight 16', 1],
  ['How many Long Marches flew in December?', 'SatNet 9', 2],
  ['total number of launches in 2026', VEGA, 7, /^7 launches in 2026/],
  ['number of launches in January', LEO, 5, /^5 launches planned in January 2027/],
  ['How many launches can we expect in February?', 'Radar 4', 2],
  ['How many times has Falcon 9 flown?', 'Starlink Group 1-2', 2],
  ['How many launches a week?', VEGA, 7, /^About 1\.9 a week: 7 launches/],
  ['Which country had the most launches in December?', VEGA, 7, /United States \(3\), China \(2\)/],
  // times
  ['launches in spring 2027', 'Crew-14', 2],
  ['launches in Q1 2027', LEO, 9],
  ['launches in the first quarter of 2027', LEO, 9],
  ['launches in the second half of January', 'Aspera', 2],
  ['launches in early January', LEO, 2],
  ['launches between 7 and 12 January', LEO, 2],
  ['launches from January to February', LEO, 7],
  ['launch on the 7th', LEO, 1],
  ['launches on 2027-01-07', LEO, 1],
  ["next week's launches", LEO, 2, /planned next week/],
  ["today's launches", LEO, 9, /^No launch is planned in the next 24 hours/],
  ["yesterday's launch", VEGA, 5, /^No launch yesterday/],
  ['launches before Christmas', 'SatNet 9', 5],
  ['launches around Christmas', VEGA, 3],
  // after a day that is still to come, not after the same day a year ago
  ['launches after January 20', 'Aspera', 6, /planned after 20 Jan(uary)? 2027/],
  ['How many launches after January 20?', 'Aspera', 6, /^6 launches/],
  ['launches after February', 'Crew-14', 2],
  ['SpaceX launches after January 15', 'Flight 17', 2],
  ['launches after Christmas', VEGA, 2, /after 25 Dec(ember)? 2026/],
  ['launches after December 10', VEGA, 5],
  // the present tense is about what comes, and so is a day after which nothing has flown yet
  ['Is anything launching after the 25th?', 'Aspera', 6, /planned after 25 Jan 2027/],
  ["What's launching after the 20th?", 'Aspera', 6, /planned after 20 Jan 2027/],
  ['Which rockets launch after the 20th?', 'Aspera', 6, /planned after 20 Jan 2027/],
  ['Does anything launch after the 18th?', 'Aspera', 6, /planned after 18 Jan 2027/],
  ['Are there launches after the 25th?', 'Aspera', 6, /planned after 25 Jan 2027/],
  ['Will anything launch past the 25th?', 'Aspera', 6, /planned after 25 Jan 2027/],
  ['Is anything launching on the 27th?', LEO, 9, /^No launch is planned on 27 Jan 2027/],
  ['Did anything launch on the 27th?', 'Night Owl', 1, /^1 launch on 27 Dec 2026/],
  ['What launched after the 20th?', VEGA, 3, /^3 launches after 20 Dec 2026/],
  [
    'Are any launches planned after December 20?',
    LEO,
    12,
    /^9 launches planned after 20 Dec 2026.* Flown in that time so far: 3\./,
  ],
  ['launches after December 31', LEO, 9, /^9 launches planned after 31 Dec 2026/],
  ['launches after December', LEO, 9, /^9 launches planned after December 2026/],
  ['launches after New Year', LEO, 9, /^9 launches planned after 1 Jan 2027/],
  ['launches after March', LEO, 9, /^No launch is planned after March 2027\. The list ends on 31 Mar 2027/],
  ['launches past January 20', 'Aspera', 6, /planned after 20 Jan 2027/],
  ['launches from January 10 on', 'SatNet 10', 7, /planned from 10 Jan 2027 on/],
  ['launches no earlier than January 10', 'SatNet 10', 7, /planned from 10 Jan 2027 on/],
  ['launches starting on January 10', 'SatNet 10', 7, /planned from 10 Jan 2027 on/],
  ['launches up to January 15', LEO, 3, /planned until 15 Jan 2027/],
  ['launches no later than January 15', LEO, 3, /planned until 15 Jan 2027/],
  ['launches until today', VEGA, 7, /^7 launches until today/],
  // a beginning and an end
  [
    'launches after January 8 and before January 20',
    'Weather 2',
    2,
    /^2 launches planned after 8 Jan 2027 and before 20 Jan 2027/,
  ],
  [
    'launches before January 20 but after January 8',
    'Weather 2',
    2,
    /^2 launches planned after 8 Jan 2027 and before 20 Jan 2027/,
  ],
  ['Is anything launching after the 8th and before the 20th?', 'Weather 2', 2, /after 8 Jan 2027 and before 20 Jan 2027/],
  ['launches after January 10 but before February', 'SatNet 10', 3, /after 10 Jan 2027 and before February 2027/],
  ['launches since December 9 and before December 21', 'Flight 16', 3, /^3 launches since 9 Dec 2026 and before 21 Dec 2026/],
  ['launches after December 24 and before January 9', LEO, 3, /^1 launch planned .* Flown in that time so far: 2\./],
  ['SpaceX launches after January 8 and before January 20', 'Weather 2', 1],
  // a day of the month that is named as well
  ['launches in February before the 22nd', 'Radar 4', 1, /^1 launch planned from 1 Feb 2027 to 21 Feb 2027/],
  ['launches this month after the 20th', 'Aspera', 2, /planned after 20 Jan 2027 until 31 Jan 2027/],
  ['launches on the 20th of next month', 'Radar 4', 1, /planned on 20 Feb 2027/],
  ['launches between the 10th and the 20th', 'SatNet 10', 1, /planned from 10 Jan 2027 to 20 Jan 2027/],
  // everyday words
  ['How many launches so far this year?', VEGA, 5, /^No launch in 2027 so far/],
  ['How many launches have there been so far in December?', VEGA, 7, /^7 launches in December 2026/],
  ['SpaceX launches to date', 'Flight 16', 3, /^The last launch with “SpaceX”/i],
  ['2nd launch of the year', 'Weather 2', 9, /^The second launch in 2027 with a fixed day/],
  ['1st launch of 2027', LEO, 9, /^The first launch in 2027 with a fixed day/],
  ['5th launch of the year', 'Radar 4', 9, /^The fifth launch in 2027 with a fixed day/],
  [
    '20th launch of the year',
    LEO,
    9,
    /^9 launches in 2027 are on the list, \d of them with a fixed day, so I cannot say which one is the twentieth\.$/,
  ],
  ['23rd launch in January', LEO, 5, /so I cannot say which one is the 23rd\.$/],
  ['second to last launch of 2026', 'Night Owl', 7, /^The second to last launch in 2026/],
  ['penultimate launch', 'Night Owl', 7, /^The second to last launch: .* 7 launches since 6 Dec 2026/],
  [
    'How often does SpaceX launch?',
    'Flight 16',
    3,
    /^About one every 9 days: 3 launches with “SpaceX” in the 26 days from 6 Dec 2026/i,
  ],
  ['How often are rockets launched?', VEGA, 7, /^About one every 4 days: 7 launches/],
  ['launch rate of China', 'SatNet 9', 2, /^About one every 13 days: 2 launches from China/],
  [
    'How often does Electron fly?',
    'Night Owl',
    1,
    /^1 launch with “Electron” .* One is too few to say how often\. The next one planned: .*Aspera/i,
  ],
  [
    'How often does Ariane 6 launch?',
    'Galileo',
    1,
    /^No launch with “Ariane 6” .* so I cannot say how often there is one\. The next one planned/i,
  ],
  ['How many launches a year?', VEGA, 7, /^About 98 a year at this pace: 7 launches/],
  [
    'launches in summer',
    LEO,
    9,
    /No launch is planned in summer 2027 \(1 Jun 2027 to 31 Aug 2027\)\. The list ends on 31 Mar 2027/,
  ],
  // what went wrong, and words that stand in no launch: left out and said so
  ['Did Starship explode?', 'Flight 16', 1, /^No failed launch with “Starship” since 6 Dec 2026/i],
  ['Any failed launches in December?', VEGA, 1, /^No failed launch in December 2026/],
  ['exciting launches in January', LEO, 5, /^No launch on the list has “exciting”, so I left that word out\.\n5 launches/],
  ['How many boring launches were there in 2026?', VEGA, 7, /“boring”, so I left that word out/],
  ['How much does the next Falcon 9 launch cost?', LEO, 3, /“cost”, so I left that word out/],
  ['What flies after the 8th?', 'Weather 2', 8],
  ['What goes up after the 20th?', 'Aspera', 6],
  // short forms and figures, which are no words on their own
  ['launches on 7.1.', LEO, 1, /^1 launch planned on 7 Jan 2027\.$/i],
  ['launches on 7/1', LEO, 1, /^I read “7\/1” as 7 January, with the day first\.\n1 launch planned on 7 Jan 2027\./i],
  ['launch T-0', LEO, 9],
  ['launches in L.A.', LEO, 9, /^No launch on the list has “L\.A\.”, so I left that word out/i],
  ['launch in 2.5 hours', LEO, 9, /^No launch is planned in the next 2\.5 hours/i],
  ['launches on 31/13', LEO, 9, /^I could not use “31\/13”, so I left it out/i],
  ['launches at 9:30', LEO, 9, /^I could not use “9:30”, so I left it out/i],
  // what is to be left out
  ['launches without Amazon Leo', 'Weather 2', 8, /^Left out, as you asked: “Amazon Leo”, 1 launch\.\nThe next launch/i],
  ['launches not in January', 'Radar 4', 4, /^Left out, as you asked: “in January”/i],
  ['launches except SpaceX', 'SatNet 10', 5, /^Left out, as you asked: “SpaceX”, 7 launches/i],
  ['non-SpaceX launches', 'SatNet 10', 5, /^Left out, as you asked: “SpaceX”/i],
  ["next launch that isn't SpaceX", 'SatNet 10', 5],
  ['launches this month but not from China', LEO, 4, /^Left out, as you asked: “from China”/i],
  [
    'SpaceX launches without Starlink in January',
    LEO,
    2,
    /^Left out, as you asked: “Starlink”.*\n2 launches with “SpaceX” planned in January/i,
  ],
  ['launches not between the 8th and the 20th', LEO, 7],
  ['launches without cheese', LEO, 9, /^No launch on the list fits “cheese”, so there was nothing to leave out/i],
  ['What launches in January and on a Friday?', LEO, 5, /“(on )?(a )?Friday”/i],
  ['launches today and tomorrow', LEO, 9, /^No launch is planned in the next 24 hours and tomorrow/i],
  ['launches neither from China nor by SpaceX', 'Aspera', 4, /^Left out, as you asked/],
  ['which rockets have not launched yet?', LEO, 9, /^The next launch/],
  // a series of satellites that the list does not have now
  ['Sentinel-3 launches', LEO, 1, /^No planned launch with “Sentinel-3” is on the list\. The next one of all/i],
  ['Progress launch', LEO, 1, /^No planned launch with “Progress” is on the list/i],
  ['when does GPS launch?', LEO, 1, /^No planned launch with “GPS” is on the list/i],
  // two sides
  ['Who launched more, China or SpaceX', '', 5, /^Flown since 6 Dec 2026, .*: “SpaceX” 3, China 2\. “SpaceX” had more\.$/i],
  ['did China launch more than SpaceX?', '', 5, /: “SpaceX” 3, China 2\. “SpaceX” had more/i],
  ['us vs china launches', '', 11, /the United States 3, China 2/i],
  [
    'China vs US launches',
    '',
    11,
    /the United States 3, China 2.*\nPlanned until 31 Mar 2027, .*: the United States 5, China 1\. The United States has more/i,
  ],
  [
    'who launched more in December, Russia or China',
    '',
    2,
    /^Flown in December 2026: China 2, Russia 0\. China had more\. The list goes back to 6 Dec 2026 only/i,
  ],
  ['who has more launches in January, China or Japan?', '', 1, /Planned in January 2027: China 1, Japan 0\. China has more/i],
  ['launches by SpaceX or Rocket Lab in January', LEO, 4, /^4 launches of “SpaceX” or “Rocket Lab” planned in January/i],
  ['what share of launches is Chinese', '', 3, /^Flown since 6 Dec 2026: 2 of 7 launches from China, 29 percent/i],
  ['second last launch', 'Night Owl', 7, /^The second to last launch/i],
];
/* As it is typed on a phone or by somebody in a hurry: a curly apostrophe or none, and small letters. */
const forms = q => [
  ...new Set([q, q.replace(/'/g, '’'), q.replace(/['’]/g, ''), q.toLowerCase(), q.toLowerCase().replace(/['’?]/g, '')]),
];
for (const [q, first, n, says] of TABLE) {
  const bad = forms(q)
    .map(f => [f, ask(f)])
    .filter(
      ([, a]) =>
        !a.items?.[0]?.title.includes(first) ||
        a.items.some(i => i.feed !== 'launches') ||
        (n && a.items.length !== n) ||
        (says ? !says.test(a.t) : /so I left/.test(a.t)),
    );
  check(
    `"${q}"`,
    !bad.length,
    bad.map(([f, a]) => [f, a.t, a.items?.map(i => i.title)]),
  );
}
for (const [q, first] of ROCKETS)
  for (const f of forms(q)) {
    const a = ask(f);
    check(`a rocket: "${f}"`, a.items?.[0]?.feed === 'launches' && a.items[0].title.includes(first), [
      a.t,
      a.items?.map(i => i.title),
    ]);
  }
/* With the article itself in the news: it is found, although those who launch something there fly rockets too. */
const told = {
  ...view,
  items: [
    ...view.items,
    item('news', 'Blue Origin to lay off 1,400 workers', d(12, 31), { text: 'The rocket company announced layoffs on Friday.' }),
    item('news', 'SpaceX tender offer values the company at a record', d(12, 31), { text: 'Employees can sell shares.' }),
    item('news', 'Norway opens new forecast centre in Tromso', d(12, 31), {
      text: 'Norway launched the forecast centre on Friday.',
    }),
    item('news', 'Starlink goes live in India', d(12, 31), { text: 'The internet service launched today.' }),
  ],
};
for (const [q, has] of [
  ['Blue Origin launches layoffs', /lay off/],
  ['SpaceX launches tender offer', /tender/],
  ['Norway launches forecast centre', /forecast/],
  ['Starlink launches in India', /goes live/],
]) {
  const a = analyst(q, told);
  check(`"${q}" finds the news on it`, has.test(a?.items?.[0]?.title), [a?.t, a?.items?.map(i => i.title)]);
}
check('“Switch 2” is looked for as a name', /mentions “Switch 2”/.test(ask('Switch 2 launches').t), ask('Switch 2 launches').t);
/* ---- what is no question about rockets ---- */
for (const [q, has] of [
  ['last Falcon attack', /Chewy/],
  ['Who is the gang Falcon?', /Chewy/],
  ['Was a man called Starship arrested?', /called Starship/],
  ['missile launch', /missile/],
  ['When was the last missile launch?', /missile/],
  ['rocket fire from Lebanon', /Rocket fire/],
  ['Did Russia launch rockets at Ukraine yesterday?'],
  ['launch of an app'],
  ["When's the app launch?"],
  ['launch of Windows 12 in 2027'],
  ["When's the next iPhone launch?", /iPhone/],
  ['What did Apple launch this week?', /Apple/],
  ['Did police launch an investigation last week?', /investigation/],
  ['Starlink launches a phone service'],
  ['SpaceX stock price'],
  ['Electron microscope'],
  ['Atlas mountains'],
  ["How's the war in Sudan going?"],
  ['date of the next election'],
  ['countdown to the next summit'],
  ['When was the last earthquake in Japan?', /Honshu/],
  // headlines: what is launched there stands in no list of words, and so it goes by where it stands
  ['US launches invasion of Cuba', /invasion/],
  ['US to launch invasion of Cuba', /invasion/],
  ['Invasion of Cuba launched', /invasion/],
  ['Uganda launches oil exports', /crude oil/],
  ['When does Uganda launch its oil exports?', /crude oil/],
  ['launch of oil exports in Uganda', /crude oil/],
  ['Japan launches stimulus package'],
  ['Japan launched its stimulus package in December'],
  ['Did Japan launch a big stimulus package?'],
  ['Stimulus package launched in Japan'],
  ['What did Japan launch to help its economy?'],
  ['China launches drills near Taiwan'],
  ['China launches military drills'],
  ['Germany launches border checks'],
  ['France launches national service'],
  ['France launches military mission in Chad'],
  ['NATO launches Baltic mission'],
  ['EU launches naval mission'],
  ['WHO launches emergency plan'],
  ['Mexico launches plan'],
  ['Japan launches insurance scheme'],
  ['Referendum in Hungary launched'],
  ['Ukraine launches counterattack'],
  ['rockets launched at Haifa'],
  ['rockets launched at Tel Aviv'],
  ['How many rockets did Russia launch at Kyiv?'],
  ['GTA 6 launches'],
  ['When does GTA 6 launch?'],
  ['any GTA 6 launches this week?'],
  ['any Fortnite launches this week?'],
  ['Switch 2 launches'],
  ['PS6 launches'],
  ['F1 launches'],
  // the last word of what is launched is no thing that flies, whoever launches it and whatever else is in the headline
  ['Blue Origin launches layoffs'],
  ['SpaceX launches tender offer'],
  ['SpaceX launches legal battle'],
  ['Rocket Lab launches share sale'],
  ['NASA launches student contest'],
  ['ISRO launches recruitment'],
  ['Space Force launches cyber unit'],
  ['Vulcan launches steel plant'],
  ['Vega launches perfume'],
  ['Falcon launches airline'],
  ['Norway launches forecast centre'],
  ['China launches space law'],
  ['Iran launches satellite internet jamming'],
  ['India launches moon bakery'],
  ['Mars launches new chocolate bar'],
  ['Kenya launches test flights'],
  ['satellite phone launches'],
  ['satellite TV launches'],
  ['Range Rover launches'],
  ['UN mission launches in Haiti'],
  ['Starlink launches in India'],
  ['When will Starlink launch in South Africa?'],
  ['nuclear launch codes'],
])
  for (const f of forms(q)) {
    const a = ask(f);
    check(
      `no rocket: "${f}"`,
      !a.items?.some(i => i.feed === 'launches') &&
        !/\d launch|next launch|planned launch/.test(a.t) &&
        (!has || has.test(a.items?.[0]?.title)),
      [a.t, a.items?.map(i => i.title)],
    );
  }
check(
  'a week ago is a time',
  /^\d+ items about one week ago/.test(ask('What happened a week ago?').t),
  ask('What happened a week ago?').t,
);
/* ---- the short forms ---- */
for (const [q, want] of [
  ['whens the next launch', "when's the next launch"],
  ['When’s it?', "When's it?"],
  ['whatll happen', "what'll happen"],
  ['todays launches', "today's launches"],
  ['wells in Texas', 'wells in Texas'],
])
  check(`"${q}" is read as "${want}"`, spoken(q, land.whole) === want, spoken(q, land.whole));
for (const [q, want] of [
  ["when's the next one", 'when is the next one'],
  ["when'll it fly", 'when will it fly'],
  ["china's next launch", 'china next launch'],
])
  check(`"${q}" in full`, inFull(q).replace(/ +/g, ' ') === want, inFull(q));
{
  const a = ask('Launches after January 10 until the end of the month');
  check(
    'two limits, the second of them there only once: the year is the right one, and nothing that has flown is listed',
    /after 10 Jan 2027 until 31 Jan 2027/.test(a.t) &&
      !/2026|Flown/.test(a.t) &&
      a.items.every(i => i.at > d(1, 11, 0) && i.at < d(2, 1, 0)),
    [a.t, a.items.map(i => i.title)],
  );
}
/* ---- times that were not known before ---- */
/* ---- short forms in the news: each has to stand in what is listed for it ---- */
const short = {
  ...view,
  items: [...view.items, item('news', 'Court rules on AI models', d(12, 31)), item('news', 'A U-2 plane lands', d(12, 31))],
};
for (const [q, n, first] of [
  ['A.I. news', 1, /AI models/],
  ['U-2', 1, /U-2/],
  ['T-72', 0],
  ['X-9', 0],
]) {
  const a = analyst(q, short);
  check(`"${q}" finds only what has it`, (a?.items?.length || 0) === n && (!n || first.test(a.items[0].title)), [
    a?.t,
    a?.items?.map(i => i.title),
  ]);
}

/* ---- how strong the earthquakes asked about have to be ---- */
const MAGS = [6.6, 6.5, 6.1, 5.5, 5, 4.6, 3.1, 2.7],
  shakes = {
    ...view,
    items: [
      ...view.items.filter(i => i.feed !== 'quakes'),
      ...MAGS.map((mag, i) =>
        item('quakes', `M ${mag.toFixed(1)}, ${10 + i} km N of ${i % 2 ? 'Town, Japan' : 'Place, Chile'}`, d(12, 31, i), { mag }),
      ),
    ],
  };
for (const [q, ...want] of [
  ['Earthquakes above 6.5', 6.6, 6.5],
  ['earthquakes above 6', 6.6, 6.5, 6.1],
  ['earthquakes over 6,5', 6.6, 6.5],
  ['M6.5+', 6.6, 6.5],
  ['M6.5+ quakes', 6.6, 6.5],
  ['quakes stronger than 5.5', 6.6, 6.5, 6.1, 5.5],
  ['quakes > 6', 6.6, 6.5, 6.1],
  ['anything above magnitude 6?', 6.6, 6.5, 6.1],
  ['magnitude 6 or more', 6.6, 6.5, 6.1],
  ['earthquakes with a magnitude of 6.5 or higher', 6.6, 6.5],
  ['earthquakes of at least 6.5 on the Richter scale', 6.6, 6.5],
  ['earthquakes bigger than six', 6.6, 6.5, 6.1],
  ['6+ quakes', 6.6, 6.5, 6.1],
  ['magnitude 6 earthquakes', 6.6, 6.5, 6.1],
  ['M 6.1 earthquake', 6.1],
  ['quakes between 5 and 6', 5.5, 5],
  ['quakes from magnitude 4.5 to 5.5', 5.5, 5, 4.6],
  ['earthquakes below 3', 2.7],
  ['quakes weaker than 3.5', 3.1, 2.7],
  ['earthquakes above 6.5 in Japan', 6.5],
  ['earthquakes above 6 not in Japan', 6.6, 6.1],
  ['earthquakes above 6 yesterday', 6.6, 6.5, 6.1],
  ['earthquakes', 6.6, 6.5, 6.1, 5.5, 5, 4.6],
]) {
  const a = analyst(q, shakes),
    got = (a?.items || []).filter(i => i.feed === 'quakes').map(i => i.mag);
  check(`"${q}" are the right ones`, got.join() === want.join(), [a?.t, got.join()]);
}
for (const [q, says] of [
  ['earthquakes above 7', /^No earthquake of M 7 or more .*The strongest on the list: M 6\.6\.$/],
  ['any 7.1 quakes?', /^No earthquake of M 7\.1 .*The strongest on the list: M 6\.6\.$/],
  [
    'earthquakes below 3',
    /^1 earthquake below M 3 .*Below M 4\.5 the list is only complete for the United States, from M 2\.5 on/,
  ],
  ['earthquakes not in Japan', /^Left out, as you asked: “in Japan”\.\n3 earthquakes of M 4\.5 or more/],
  ['headlines without Chewy', /^Left out, as you asked: “Chewy”/],
  ['homes without power', /^(?!Left out)/],
  ['news on Iran but not Israel', /^Left out, as you asked: “Israel”/],
  ['earthquakes within 100 km of Tokyo', /^I could not use “within 100 km”, so I left it out/],
  ['magnitude seven', /^No earthquake of M 7 or more/],
]) {
  const a = analyst(q, shakes);
  check(`"${q}" says so`, says.test(a?.t), a?.t);
}

const say = t => (t === Infinity ? 'open' : new Date(t).toLocaleDateString('sv'));
for (const [q, want] of [
  ['from january to march 2027', '2027-01-01 2027-04-01'],
  ['between 28 january and 3 february', '2027-01-28 2027-02-04'],
  ['early february 2027', '2027-02-01 2027-02-11'],
  ['the second half of january', '2027-01-16 2027-02-01'],
  ['q2 2027', '2027-04-01 2027-07-01'],
  ['this quarter', '2027-01-01 2027-04-01'],
  ['next quarter', '2027-04-01 2027-07-01'],
  ['this winter', '2026-12-01 2027-03-01'],
  ['in summer 2027', '2027-06-01 2027-09-01'],
  ['on the 7th', '2027-01-07 2027-01-08'],
  ['after 10 january until 20 january', '2027-01-11 2027-01-21'],
  ['before the 20th and after the 10th', '2027-01-11 2027-01-20'],
  ['between january 10 and the 20th', '2027-01-10 2027-01-21'],
  ['after next week', '2027-01-11 open'],
  ['next week after tuesday', '2027-01-06 2027-01-11'],
  ['from the 10th to the 20th of next month', '2027-02-10 2027-02-21'],
  ['in march from the 10th on', '2027-03-10 2027-04-01'],
  // an end that is there only once goes with the beginning right before it, and not with the one a year earlier
  ['after january 10 until the end of the month', '2027-01-11 2027-02-01'],
  ['after january 10 and before february 2027', '2027-01-11 2027-02-01'],
  ['after jan 15 but before the end of january', '2027-01-16 2027-02-01'],
  ['after january 5 until next friday', '2027-01-06 2027-01-09'],
  ['after january 10 and before january 20, 2027', '2027-01-11 2027-01-20'],
  // any two times with a word between them
  ['between christmas and new year', '2026-12-25 2027-01-02'],
  ['between boxing day and new years eve', '2027-12-26 2028-01-01'],
  ['from monday to friday', '2027-01-04 2027-01-09'],
  ['from tomorrow to the 10th', '2027-01-02 2027-01-11'],
  // dates in figures
  ['launches on 7.1.', '2027-01-07 2027-01-08'],
  ['launches on 8.1', '2027-01-08 2027-01-09'],
  ['after 31/12/2026', '2027-01-01 open'],
  ['after 10.01', '2027-01-11 open'],
  ['on 07/01/2027', '2027-01-07 2027-01-08'],
  ['on 1/15', '2027-01-15 2027-01-16'],
  ['before 15.01.27', '2027-01-01 2027-01-15'],
  ['between 10/01 and 20/01', '2027-01-10 2027-01-21'],
  ['from 10.1. to 20.1.', '2027-01-10 2027-01-21'],
  ['above 6.5'],
  ['earthquakes from 4.5 to 5.5'],
  ['since 9/11'],
  ['open 24/7'],
  ['after 31/13'],
  // parts of a month, and weeks
  ['in the first week of january', '2027-01-01 2027-01-08'],
  ['in the last week of january', '2027-01-25 2027-02-01'],
  ['in the first two weeks of january', '2027-01-01 2027-01-15'],
  ['in the week of january 10', '2027-01-04 2027-01-11'],
  ['the week after next', '2027-01-11 2027-01-18'],
  ['after this week', '2027-01-04 open'],
  ['before friday', '2027-01-01 2027-01-08'],
  ['after the 20th of next month', '2027-02-21 open'],
  ['up to 2000 people killed'],
  ['on the 7th fleet'],
  ['launches jan', '2027-01-01 2027-02-01'],
  ['a march in paris'],
  ['the quarter final'],
  ['the fall of kabul'],
]) {
  const t = timeIn(q, NOW),
    got = t && `${say(t.ahead.from)} ${say(t.ahead.to)}`;
  check(`"${q}" is the right time`, want ? got === want : t === null, got);
}
await done();
