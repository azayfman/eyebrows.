// Fusion Center: questions about rocket launches, in the words people use and the way they type on a phone. All on made-up lists, on 1 January 2027.
import fs from 'node:fs/promises';
import path from 'node:path';
import { root, checks } from './lib.mjs';
import { countryFinder } from '../js/fusion/names.js';
import { analyst, pickFor } from '../js/fusion/analyst.js';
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
  ['launches except SpaceX', 'SatNet 10', 5, /^Left out, as you asked: “SpaceX”, 4 launches/i],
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
  ['EU launches mission in the Red Sea'],
  ["What's the EU launching this week?"],
  ['trade association launches without industry giant SpaceX'],
  ['Mars launches chocolate without sugar'],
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
  // ranges, two limits, and without the word
  ['earthquakes 5.5 to 6.1', 6.1, 5.5],
  ['earthquakes 5 to 6', 5.5, 5],
  ['earthquakes 5-6', 5.5, 5],
  ['5 to 6 earthquakes', 5.5, 5],
  ['quakes 4.6 to 5', 5, 4.6],
  ['earthquakes over 5 but under 6', 5.5, 5],
  ['earthquakes above 5 and below 6.1', 5.5, 5],
  ['quakes stronger than 5 but weaker than 6', 5.5, 5],
  ['earthquakes above 6.5 or below 3', 6.6, 6.5, 2.7],
  ['quakes around 5', 5],
  ['quakes of about 6.5', 6.6, 6.5],
  ['M5+', 6.6, 6.5, 6.1, 5.5, 5],
  ['M6+ Japan', 6.5],
  ['M 6+', 6.6, 6.5, 6.1],
  ['magnitude between 5 and 6', 5.5, 5],
  ['magnitude above 6', 6.6, 6.5, 6.1],
  ['quake 6 richter', 6.6, 6.5, 6.1],
  ['largest earthquake', 6.6, 6.5, 6.1, 5.5, 5, 4.6],
  ['seismic activity above 6', 6.6, 6.5, 6.1],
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

/* ---- what is to be left out is left out: for every subject and every way of saying it ---- */
const heads = (feed, l, more = {}) =>
    l.map(([title, text = '', cc], i) => {
      const x = item(feed, title, d(12, 31, 1 + i), { text, w: new Set(title.toLowerCase().match(/[\p{L}\d]+/gu)), ...more });
      return cc ? Object.assign(x, { cc }) : x;
    }),
  many = {
    ...view,
    items: [
      ...LISTS,
      ...heads('news', [
        ['Russia shells Kharkiv in Ukraine'],
        ['Parliament of Ukraine passes the budget', 'Kyiv agrees on its spending.'],
        ['Trump threatens Cuba over drones'],
        ['Polls open in Ghana', 'The election is the closest in years.'],
        ['Oil price rises'],
        ['Israel strikes Gaza City'],
        ['Brazil win the cup'],
        ['EU widens sanctions on Russia'],
        ['Sanctions on Iran bite'],
        ['Washington lifts sanctions on Syria'],
        ['Ships seized off Iran'],
        ['Ships collide near Singapore'],
      ]),
      ...[
        ['Honshu, Japan', 5.5],
        ['Talca, Chile', 5],
        ['Adak, Alaska', 4.7],
        ['Ridgecrest, CA', 4.6],
        ['Boyolangu, Indonesia', 6.1],
        ['Fry, Greece', 5.2],
      ].map(([where, mag], i) =>
        item('quakes', `M ${mag.toFixed(1)}, 12 km N of ${where}`, d(12, 31, i), {
          mag,
          ...(/Alaska|CA$/.test(where) && { cc: [US] }),
        }),
      ),
      ...heads('ransom', [
        ['Acme Corp named by qilin', 'Manufacturing.', [US]],
        ['Berger AG named by qilin', 'Technology.', ['Germany']],
        ['City Clinic named by Akira', 'Healthcare.', [US]],
        ['Toys Ltd named by Falcon', 'Retail.', ['France']],
      ]),
      ...heads('who', [
        ['Cholera - Sudan'],
        ['Measles - Bangladesh'],
        ['Ebola virus disease - Uganda'],
        ['Avian influenza - United States'],
        ['Nipah virus infection - India'],
        ['Dengue - Brazil'],
      ]),
      ...heads('volcanoes', [['Etna, Italy: new activity'], ['Ibu, Indonesia: new activity'], ['Sabancaya, Peru: new activity']]),
      ...heads('outages', [['Internet outage measured in Iran'], ['Internet outage measured in Ghana']]),
    ],
  },
  askMany = q => analyst(q, many) || { t: '', items: [] },
  names = a => (a.items || []).map(i => i.title),
  /* a subject, and what is left out of it: the name, a small word that goes with it, what belongs to it, and the word behind "non-" */
  LEAVE = [
    ['launches', 'SpaceX', 'by', /^(Falcon|Starship)/, 'SpaceX'],
    ['launches', 'China', 'from', /^Long March/, 'Chinese'],
    ['launches', 'Rocket Lab', 'by', /^Electron/, 'Rocket Lab'],
    ['launches', 'the US', 'from', /^(Falcon|Starship|New Glenn)/, 'US'],
    ['launches', 'Starlink', 'with', /Starlink/, 'Starlink'],
    ['launches', 'Florida', 'from', /Amazon Leo 5|Crew-14|Blue Moon/, 'Florida'],
    ['launches', 'Asia', 'from', /^(Long March|H3)/, 'Asian'],
    ['launches', 'Falcon 9', 'with', /^Falcon 9/, 'Falcon 9'],
    ['news on Ukraine', 'Russia', 'about', /Russia/, 'Russian'],
    ['news on Ukraine', 'the budget', 'about', /budget/, ''],
    ['earthquakes', 'Japan', 'in', /Japan/, 'Japanese'],
    ['earthquakes', 'the US', 'in', /Alaska|CA$/, 'American'],
    ['earthquakes', 'Alaska', 'in', /Alaska/, 'Alaska'],
    ['earthquakes', 'California', 'in', /CA$/, 'California'],
    ['earthquakes', 'Europe', 'in', /Greece/, 'European'],
    ['quakes', 'Asia', 'in', /Japan|Indonesia/, 'Asian'],
    ['ransomware', 'the US', 'in', /Acme|Clinic/, 'US'],
    ['ransomware', 'Qilin', 'by', /qilin/, 'Qilin'],
    ['ransomware', 'Europe', 'in', /Berger|Toys/, 'European'],
    ['ransomware', 'hospitals', 'in', /Clinic/, 'hospital'],
    ['outbreaks', 'Africa', 'in', /Sudan|Uganda/, 'African'],
    ['outbreaks', 'India', 'in', /India/, 'Indian'],
    ['outbreaks', 'cholera', 'of', /Cholera/, 'cholera'],
    ['outbreaks', 'the US', 'in', /United States/, 'American'],
    ['volcanoes', 'Indonesia', 'in', /Indonesia/, 'Indonesian'],
    ['internet outages', 'Iran', 'in', /Iran/, 'Iranian'],
    ['sanctions', 'Russia', 'on', /Russia/, 'Russian'],
    ['sanctions', 'Iran', 'on', /Iran/, 'Iranian'],
    ['ships', 'Iran', 'near', /Iran/, 'Iranian'],
  ];
for (const [about, name, small, own, non] of LEAVE) {
  const place = /^(from|in|on|near)$/.test(small) && name !== 'hospitals',
    rest = names(askMany(about)).filter(t => !own.test(t)),
    bare = name.replace(/^the /, ''),
    ways = [
      `not ${small} X`,
      `that are not ${small} X`,
      `but not ${small} X`,
      'but not X',
      'without X',
      'except X',
      'except for X',
      `except ${small} X`,
      'other than X',
      'apart from X',
      'excluding X',
      'not including X',
      ', no X',
      ...(place ? ['anywhere but X', `everywhere except ${small} X`, 'outside X', 'outside of X'] : []),
    ].map(w => `${about} ${w.replace('X', name)}`.replace(' ,', ',')),
    l = [...ways, ...ways.map(w => w.toLowerCase())];
  if (!/ on /.test(about)) l.push(`all ${about} but ${name}`);
  if (non) l.push(`non-${non} ${about}`);
  check(`"${about}" has something with and something without ${name}`, rest.length > 0 && names(askMany(about)).some(t => own.test(t)), names(askMany(about))); // prettier-ignore
  for (const q of l) {
    const a = askMany(q),
      got = names(a),
      said = a.t.split('\n')[0];
    check(
      `"${q}" has nothing of it, all of the others, and says so`,
      !got.some(t => own.test(t)) &&
        rest.every(t => got.includes(t)) &&
        /^Left out, as you asked: /.test(said) &&
        new RegExp(`“[^”]*${q.startsWith('non-') ? non : bare}[^”]*”`, 'i').test(said),
      [a.t, got],
    );
  }
}
/* lists of names, and more than one thing */
for (const [q, gone, ...says] of [
  ['launches without SpaceX, China and Rocket Lab', /^(Falcon|Starship|Long March|Electron)/, 'SpaceX', 'China', 'Rocket Lab'],
  ['launches except SpaceX, China or Rocket Lab', /^(Falcon|Starship|Long March|Electron)/, 'SpaceX', 'China', 'Rocket Lab'],
  ['launches not by SpaceX, Rocket Lab or Blue Origin', /^(Falcon|Starship|New Glenn|Electron)/, 'by SpaceX', 'Blue Origin'],
  ['launches excluding China, Japan, and the US', /^(Falcon|Starship|New Glenn|Long March|H3)/, 'China', 'Japan', 'the US'],
  ['launches neither from China nor by SpaceX', /^(Falcon|Starship|Long March)/, 'from China', 'by SpaceX'],
  ['launches neither SpaceX nor Rocket Lab', /^(Falcon|Starship|Electron)/, 'SpaceX', 'Rocket Lab'],
  ['launches except SpaceX/China', /^(Falcon|Starship|Long March)/, 'SpaceX', 'China'],
  ['launches without SpaceX and without China', /^(Falcon|Starship|Long March)/, 'SpaceX', 'China'],
  ['earthquakes except Japan, Chile and Greece', /Japan|Chile|Greece/, 'Japan', 'Chile', 'Greece'],
  ['earthquakes not in Japan, Chile or the US', /Japan|Chile|Alaska|CA$/, 'in Japan', 'Chile', 'the US'],
  ['outbreaks except Sudan, India and Brazil', /Sudan|India|Brazil/, 'Sudan', 'India', 'Brazil'],
  ['ransomware without Qilin, France', /qilin|Toys/, 'Qilin', 'France'],
  // in small letters, as a phone writes them, and with names that no list has
  ['outbreaks except cholera, dengue', /Cholera|Dengue/, 'cholera', 'dengue'],
  ['outbreaks except cholera, ebola and measles', /Cholera|Ebola|Measles/, 'cholera', 'ebola', 'measles'],
  ['outbreaks without mers, dengue', /Dengue/, 'dengue'],
  ['outbreaks excluding avian influenza, nipah', /Avian|Nipah/, 'avian influenza', 'nipah'],
  ['outbreaks, not cholera, not ebola', /Cholera|Ebola/, 'cholera', 'ebola'],
  ['volcanoes except etna, ibu', /Etna|Ibu/, 'etna', 'ibu'],
  ['volcanoes except etna, mayon and sabancaya', /Etna|Sabancaya/, 'etna', 'sabancaya'],
  ['ransomware except acme, berger', /Acme|Berger/, 'acme', 'berger'],
  ['launches except starlink, galileo', /Starlink|Galileo/, 'starlink', 'galileo'],
  ['launches except spacex, electron, galileo', /^(Falcon|Starship|Electron)|Galileo/, 'spacex', 'electron', 'galileo'],
  ['launches except night owl, blue moon and aspera', /Night Owl|Blue Moon|Aspera/, 'blue moon', 'aspera'],
  ['launches except Chinese rockets and SpaceX', /^(Falcon|Starship|Long March)/, 'Chinese rockets', 'SpaceX'],
]) {
  const a = askMany(q),
    all = names(askMany(q.split(' ')[0]));
  check(
    `"${q}" has none of them, and all of the others`,
    all.every(t => names(a).includes(t) === !gone.test(t)) && says.every(s => a.t.split('\n')[0].includes(`“${s}”`)),
    [a.t, names(a)],
  );
}
for (const [q, gone] of [
  ['news except trump, cup', /Trump|cup/],
  ['news except trump, oil and ghana', /Trump|Oil|Ghana/],
  ['news without trump, sanctions', /Trump|sanctions/i],
]) {
  const a = askMany(q),
    words = q.match(/(?:except|without) (.+)/)[1].split(/, | and /);
  check(
    `"${q}" has none of them and names all`,
    words.every(w => a.t.split('\n')[0].includes(`“${w}”`)) && a.t.split('\n')[0].startsWith('Left out') && !gone.test(a.t.split('\n').slice(1).join(' ')), // prettier-ignore
    a.t,
  );
}
for (const [q, left, n] of [
  ['outbreaks except cholera, newest first', ['cholera'], 5],
  ['outbreaks except cholera, please', ['cholera'], 5],
  ['outbreaks except cholera, ebola please', ['cholera', 'ebola'], 4],
  ['launches except spacex, soonest first', ['spacex'], 5],
  ['launches except spacex, which ones are in january', ['spacex'], 2],
]) {
  const a = askMany(q),
    first = a.t.split('\n')[0];
  check(
    `"${q}" leaves out ${left.join(' and ')} and no more`,
    left.every(w => first.includes(`“${w}”`)) && first.split('“').length === left.length + 1 && a.items.length === n, // prettier-ignore
    [a.t, names(a)],
  );
}
/* ---- days and weeks that are left out ---- */
for (const [q, gone] of [
  ['launches in January except on the 7th', /Amazon Leo 5/],
  ['launches this month except the 7th', /Amazon Leo 5/],
  ['launches this month but not on the 7th', /Amazon Leo 5/],
  ['launches in January except on January 7', /Amazon Leo 5/],
  ['launches in January not on the 9th', /Weather 2/],
  ['launches in January except on Fridays', /SatNet 10|Aspera/],
  ['launches in January except on Friday', /SatNet 10|Aspera/],
  ['launches in January except weekends', /Weather 2/],
  ['launches in January except the first week', /Amazon Leo 5/],
  ['launches in January except before January 10', /Amazon Leo 5|Weather 2/],
  ['launches in January except this week', /Amazon Leo 5/],
  ['launches in December except on the 12th', /Starlink Group 1-2/],
  ['launches in December except the last week', /SatNet 9|Night Owl|Iride/],
  // two days and more, and what lies between two days
  ['launches in January except on the 7th and the 9th', /Amazon Leo 5|Weather 2/],
  ['launches in January except on the 7th and 9th', /Amazon Leo 5|Weather 2/],
  ['launches in January except on the 7th and on the 15th', /Amazon Leo 5|SatNet 10/],
  ['launches in January except the 7th, the 9th and the 15th', /Amazon Leo 5|Weather 2|SatNet 10/],
  ['launches in January except January 7 and 15', /Amazon Leo 5|SatNet 10/],
  ['launches in January except January 7, 9 and 15', /Amazon Leo 5|Weather 2|SatNet 10/],
  ['launches in January except on 7 and 15 January', /Amazon Leo 5|SatNet 10/],
  ['launches in January except 7 January 2027 and 15 January 2027', /Amazon Leo 5|SatNet 10/],
  ['launches in January except 7, 9 and 15 January 2027', /Amazon Leo 5|Weather 2|SatNet 10/],
  ['launches in January except on January 7 and on January 15', /Amazon Leo 5|SatNet 10/],
  ['launches in January not on the 7th or the 15th', /Amazon Leo 5|SatNet 10/],
  ['launches in January except on Thursdays and Saturdays', /Amazon Leo 5|Weather 2/],
  ['launches in January except Fridays and weekends', /Weather 2|SatNet 10|Aspera/],
  ['launches in January except from the 7th to the 15th', /Amazon Leo 5|Weather 2|SatNet 10/],
  ['launches in January except the 7th to the 15th', /Amazon Leo 5|Weather 2|SatNet 10/],
  ['launches in January except between the 7th and the 15th', /Amazon Leo 5|Weather 2|SatNet 10/],
  ['launches in January except January 7 to 15', /Amazon Leo 5|Weather 2|SatNet 10/],
  ['launches in January except on the 7th and Rocket Lab', /Amazon Leo 5|Aspera/],
  ['launches in December except on 6 and 24 December', /Starlink Group 1-1|SatNet 9/],
]) {
  const a = ask(q),
    month = /December/.test(q) ? 12 : 1,
    all = LISTS.filter(i => new Date(i.at).getMonth() === month - 1).map(i => i.title);
  // the 24th is a Thursday of the week before
  const want = all.filter(t => !(gone.test(t) && !(/last week/.test(q) && /SatNet 9/.test(t))));
  check(
    `"${q}" leaves out that day and no other`,
    /^Left out, as you asked: /.test(a.t) && names(a).length === want.length && want.every(t => names(a).includes(t)),
    [a.t, names(a)],
  );
}
for (const q of [
  'launches except in January and February',
  'launches not in January or February',
  'launches except January, February',
]) {
  const a = ask(q);
  check(
    `"${q}" leaves only March`,
    a.items.length === 2 && names(a).every(t => /Crew-14|Blue Moon/.test(t)) && /“(in )?January” and “February”, 7 launches\./.test(a.t), // prettier-ignore
    [a.t, names(a)],
  );
}
{
  const day = n => item('quakes', `M 5.${n % 10}, 9 km N of Town ${n}`, d(12, n), { mag: 5 + (n % 10) / 10 }),
    old = { ...view, items: [27, 28, 30, 31].map(day) };
  for (const [q, ...left] of [
    ['earthquakes except on 27 and 30 December', 28, 31],
    ['earthquakes not on 27 or 30 December', 28, 31],
    ['earthquakes this week except on December 27 and December 30', 28, 31],
    ['earthquakes except December 27, 28 and 30', 31],
    ['earthquakes except from December 27 to December 30', 31],
    ['earthquakes except yesterday and on December 28', 27, 30],
  ]) {
    const a = analyst(q, old);
    check(`"${q}" leaves ${left.join(' and ')}`, left.length === a.items.length && left.every(n => names(a).some(t => t.endsWith(` ${n}`))), [a.t, names(a)]); // prettier-ignore
  }
}
/* ---- how many are left out: of those that were asked for, and of no others ---- */
for (const [q, says] of [
  ['launches in January except SpaceX', /^Left out, as you asked: “SpaceX”, 3 launches\.\n/],
  ['launches in December except SpaceX', /^Left out, as you asked: “SpaceX”, 3 launches\.\n/],
  ['launches in February except Ariane', /^Left out, as you asked: “Ariane”, 1 launch\.\n/],
  ['US launches except Starlink', /^Left out, as you asked: “Starlink”, 1 launch\.\n/],
  ['past launches except China', /^Left out, as you asked: “China”, 2 launches\.\n/],
  ['next 2 launches except SpaceX', /^Left out, as you asked: “SpaceX”, 4 launches\.\nThe next 2 launches/],
  ['how many launches in January without SpaceX and China', /^Left out, as you asked: “SpaceX” and “China”, 4 launches\.\n/],
  ['launches next week except SpaceX', /^Left out, as you asked: “SpaceX”, 2 launches\.\nNo other launch is planned /],
  [
    'launches in February except SpaceX',
    /^None of the launches asked for fits “SpaceX”, so there was nothing to leave out\.\n2 launches /,
  ],
  [
    'launches in February except SpaceX and Japan',
    /^Left out, as you asked: “Japan”, 1 launch\. None of the launches asked for fits “SpaceX”, so there was nothing to leave out for that\.\n1 launch /,
  ],
  ['launches except Iran', /^No launch on the list fits “Iran”, so there was nothing to leave out\.\n/],
  // nothing was there to begin with, so there is no number
  ['launches tomorrow except SpaceX', /^Left out, as you asked: “SpaceX”\.\nNo launch is planned /],
]) {
  check(`"${q}" says how many of those asked for`, says.test(ask(q).t), ask(q).t);
}
/* ---- America alone is the United States for those who ask ---- */
for (const [q, same] of [
  ['launches from America', 'launches from the United States'],
  ['launches from america', 'launches from the United States'],
  ['america launches', 'launches from the United States'],
  ['launches not from America', 'launches not from the United States'],
  ['launches not from america', 'launches not from the United States'],
  ['launches outside America', 'launches outside the United States'],
  ['earthquakes in America', 'earthquakes in the United States'],
  ['earthquakes except in america', 'earthquakes except in the United States'],
  ['ransomware in America', 'ransomware in the United States'],
  ['outbreaks not in America', 'outbreaks not in the United States'],
  ['ransomware except America and Germany', 'ransomware except the United States and Germany'],
]) {
  const a = askMany(q),
    b = askMany(same);
  check(
    `"${q}" is answered like "${same}"`,
    b.items.length > 0 && names(a).join() === names(b).join() && /left out/i.test(a.t) === /left out/i.test(b.t),
    [a.t, b.t, names(a), names(b)],
  );
}
for (const q of [
  'earthquakes in South America',
  'news from Latin America',
  'Bank of America',
  'Voice of America',
  'Copa America',
]) {
  const a = askMany(q);
  check(`"${q}" is not the United States`, !/United States/.test(a.t) && !a.items.some(i => i.cc?.includes(US) && !/America/.test(i.title)), [a.t, names(a)]); // prettier-ignore
}
check('In a headline, America alone is no country', !view.countries.find('Miss America opens in Paris').length && !view.countries.find('America’s Cup sails on').length, view.countries.find('Miss America opens in Paris')); // prettier-ignore
/* ---- "no" and "nothing" in front, and what stands outside of a house ---- */
for (const [q, same] of [
  ['No SpaceX launches', 'launches except SpaceX'],
  ['no spacex launches please', 'launches except spacex'],
  ['no launches from China', 'launches except from China'],
  ['No cholera outbreaks', 'outbreaks except cholera'],
  ['No Trump news', 'news except Trump'],
  ['No Ukraine or Russia news', 'news except Ukraine or Russia'],
  ['no Starlink or Galileo launches', 'launches except Starlink or Galileo'],
  ['no cholera, ebola outbreaks', 'outbreaks except cholera, ebola'],
  ['outbreaks and not cholera', 'outbreaks except cholera'],
  ['outbreaks, not cholera', 'outbreaks except cholera'],
  ['outbreaks but not cholera', 'outbreaks except cholera'],
  ['outbreaks not cholera', 'outbreaks except cholera'],
  ['news but nothing about Trump', 'news except about Trump'],
  ['news, nothing about Trump', 'news except about Trump'],
  ['news with nothing on Trump', 'news except on Trump'],
  ['Nothing about Trump', 'news except about Trump'],
  ["I don't want news about Trump", 'news except about Trump'],
  ['i don’t want to hear anything about trump', 'news except about trump'],
  ['something other than Trump', 'news except Trump'],
  ['anything but Trump please', 'news except Trump'],
]) {
  const a = askMany(q),
    b = askMany(same);
  check(`"${q}" is answered like "${same}"`, /^Left out, as you asked: /.test(a.t) && a.t === b.t && names(a).join() === names(b).join(), [a.t, b.t]); // prettier-ignore
}
/* with a place or a time behind it, "no ..." rather asks whether there are any. Weekdays have short names, and dates a dot at the end */
for (const [q, same] of [
  ['No Chinese launches in January', 'Chinese launches in January'],
  ['no launches from China in January', 'launches from China in January'],
  ['No cholera outbreaks in Sudan', 'cholera outbreaks in Sudan'],
  ['No news from Russia?', 'news from Russia'],
  ['no news about Trump?', 'news about Trump'],
  ['launches except sat and sun', 'launches except saturday and sunday'],
  ['launches except mon-fri', 'launches except monday, tuesday, wednesday, thursday and friday'],
  ['launches except Monday to Friday', 'launches except monday, tuesday, wednesday, thursday and friday'],
  ['launches except 7.1. and 15.1.', 'launches except 7 January and 15 January'],
  ['earthquakes in south-america', 'earthquakes in South America'],
  ['What is the EU launching next?', 'next launch from the EU'],
  ['what is the eu launching in january', 'launches from the eu in january'],
]) {
  const a = askMany(q),
    b = askMany(same);
  check(
    `“${q}” is answered like “${same}”`,
    names(a).join() === names(b).join() && /^Left out/.test(a.t) === /^Left out/.test(b.t) && !/“(?:sat|sun|mon-fri)”/.test(a.t),
    [a.t, b.t],
  );
}
check(
  '“except SpaceX, crewed” leaves out SpaceX only and looks for crewed ones',
  askMany('launches except SpaceX, crewed').t.startsWith('Left out, as you asked: “SpaceX”,') &&
    /“crewed”/.test(askMany('launches except SpaceX, crewed').t.split('\n')[1]),
  askMany('launches except SpaceX, crewed').t,
);
check('“no news about Trump” without a question mark leaves it out', /^Left out, as you asked: /.test(askMany('no news about Trump').t), askMany('no news about Trump').t); // prettier-ignore
check('“Sun” alone is no day', !/sunday/i.test(askMany('launches except sun').t), askMany('launches except sun').t);
/* what begins anew behind a comma is what is wanted, and a continent or a line of business is no house to stand in front of */
for (const [q, left, want] of [
  ['ransomware except Qilin, hospitals only', 'Qilin', /Clinic/],
  ['launches except SpaceX, only from Florida', 'SpaceX', /Blue Moon/],
  ['launches, except on weekends, from Florida', 'on weekends', /Amazon Leo 5|Crew-14|Blue Moon/],
  ['launches except on weekends, in February', 'on weekends', /Radar 4|Galileo/],
  ['outbreaks outside the African continent', 'the African continent', /Bangladesh|United States|India|Brazil/],
  ['ransomware outside US hospitals', 'US hospitals', /Acme|Berger|Toys/],
]) {
  const a = askMany(q),
    first = a.t.split('\n')[0];
  check(
    `"${q}" leaves out ${left} and answers the rest`,
    first.includes(`“${left}”`) && first.split('“').length === 2 && a.items.length > 0 && names(a).every(t => want.test(t)),
    [a.t, names(a)],
  );
}
for (const q of [
  'No SpaceX launches this week?',
  'No launches today?',
  'No Iran news conference after talks',
  'No news is good news',
  'no breaking news',
  'why is there nothing about Haiti',
  'Protest outside the US embassy',
  'Protest outside the Russian embassy in Kyiv',
  'Shots fired outside the White House',
  'news about people without water',
]) {
  const a = askMany(q);
  check(`"${q}" leaves nothing out`, !/left out/i.test(a.t), a.t);
}
check('“Launches outside the US next week” are still those of the others', /^Left out, as you asked: “the US”/.test(ask('launches outside the US in January').t), ask('launches outside the US in January').t); // prettier-ignore
check('“except the first week” without a month cannot be used, and that is said', /^I could not use “the first week”/.test(ask('launches except the first week').t), ask('launches except the first week').t); // prettier-ignore
/* ---- what only looks like it ---- */
for (const [q, says] of [
  ['Doctors Without Borders', /^(?!Left out)/],
  ['non-aligned movement', /^(?!Left out)/],
  ['homes without power', /^(?!Left out)/],
  ['why has Starship not launched', /^The last launch with “Starship”/],
  ['which rockets have not launched', /^The next launch: /],
  ['which missions have not flown yet', /^The next launch: /],
  ['what is not launching this month', /launches? .*in January 2027/],
  ['launches no later than January 15', /^3 launches planned until 15 Jan 2027/],
  ['launches not before February', /^4 launches planned from 1 Feb 2027 on/],
]) {
  check(`"${q}" leaves nothing out`, says.test(ask(q).t), ask(q).t);
}
{
  const news = (title, ...more) => analyst(title, { ...view, items: [...view.items, ...heads('news', [[title], ...more.map(t => [t])])] }); // prettier-ignore
  for (const title of [
    'All but one hostage released in Nigeria',
    'News without borders conference opens in Oslo',
    'Ceasefire holds except in Khartoum',
    'Anything but politics: festival opens in Lagos',
    'Iran says it has never launched a strike on Israel',
    'Planes that have not flown since Christmas return to service',
    'Town without water after the storm in Kenya',
    'Peace plan without Russia is worthless, minister says',
  ]) {
    const a = news(title);
    check(`the headline “${title}” is found as it stands`, a?.items?.[0]?.title === title && !/^Left out/.test(a.t), [a?.t, a?.items?.map(i => i.title)]); // prettier-ignore
  }
}
/* ---- more ways of saying it, and two words that belong together ---- */
for (const [q, left, never] of [
  ['launches bar Starlink', 'Starlink', /Starlink/],
  ['launches barring Starlink', 'Starlink', /Starlink/],
  ['launches save for Starlink', 'Starlink', /Starlink/],
  ['launches with the exception of Starlink', 'Starlink', /Starlink/],
  ['no launches from China', 'from China', /Long March/],
  ['except for SpaceX, which launches are in January', 'SpaceX', /Falcon|Starship/],
  ['news without the sanctions on Iran', 'the sanctions on Iran', /Sanctions on Iran/],
  ['tell me everything except the sanctions on Iran', 'the sanctions on Iran', /Sanctions on Iran/],
  ['give us the news without Cuba', 'Cuba', /Cuba/],
  [
    'everything except the sanctions on Russia and the strikes on Cuba',
    'the strikes on Cuba',
    /sanctions on Russia|strikes? .*Cuba/i,
  ],
]) {
  const a = askMany(q);
  check(
    `"${q}" leaves it out and names it`,
    a.t.startsWith('Left out, as you asked: ') && a.t.split('\n')[0].includes(`“${left}”`),
    a.t,
  );
  check(`"${q}": none of it is in the answer`, !names(a).some(t => never.test(t)), names(a));
}
for (const q of [
  'US without allies',
  'how to save for retirement',
  'Barring surprises, parliament votes today',
  'news bar fight',
])
  check(`"${q}" leaves nothing out`, !/Left out, as you asked/.test(askMany(q).t), askMany(q).t);
check(
  'what is not on the list that the answer is about is not said to be left out of it',
  askMany('ransomware without Akira and Conti').t.startsWith(
    'Left out, as you asked: “Akira”. Nothing on this list fits “Conti”, so there was nothing to leave out for that.',
  ),
  askMany('ransomware without Akira and Conti').t,
);
check(
  'an ocean that no entry names is not said to have nothing in it',
  /^No entry names “in the Pacific”, so I could not leave that out\./.test(askMany('earthquakes except in the Pacific').t),
  askMany('earthquakes except in the Pacific').t,
);
/* ---- a capital at the beginning, as phones write it ---- */
for (const q of ['us launches', 'us launches vs china launches', 'us news'])
  check(`"Us ..." is answered like "${q}"`, askMany('U' + q.slice(1)).t === askMany(q).t && /United States/.test(askMany(q).t), [askMany('U' + q.slice(1)).t, askMany(q).t]); // prettier-ignore
for (const q of [
  'launches without a fixed date',
  'launches with no fixed date',
  'launches bar Starlink',
  'launches this month except on the 7th',
]) {
  const big = q[0].toUpperCase() + q.slice(1);
  check(`"${big}" is answered like "${q}"`, askMany(big).t === askMany(q).t && /^Left out/.test(askMany(q).t), [
    askMany(big).t,
    askMany(q).t,
  ]);
}
/* ---- a launch for the armed forces is a military one, whatever words it is described with ---- */
{
  const plane = (title, text, run = 'SpaceX') => item('launches', title, d(1, 20), { text, run, cc: [US] }),
    arms = { ...many, items: [...many.items, plane('Falcon 9 | USSF-9', 'A classified mission for the United States Space Force.'), plane('Falcon 9 | Weather 7', 'Lifts off next to Cape Canaveral Space Force Station.')] }, // prettier-ignore
    only = analyst('military launches', arms),
    none = analyst('launches without military', arms);
  check('a mission for the Space Force is military', names(only).includes('Falcon 9 | USSF-9'), [only.t, names(only)]);
  check('and one that only starts at its base is not', !names(only).includes('Falcon 9 | Weather 7') && names(none).includes('Falcon 9 | Weather 7'), names(none)); // prettier-ignore
  check(
    '"without military" leaves it out',
    !names(none).includes('Falcon 9 | USSF-9') && /^Left out, as you asked: “military”/.test(none.t),
    none.t,
  );
}
/* ---- an answer says nothing that its own list, or what was left out, contradicts ---- */
for (const [q, says, never] of [
  [
    'launches from New Zealand except Rocket Lab',
    /No other planned launch from New Zealand is on the list\. The next of the others: /,
    /next one of all/,
  ],
  [
    'earthquakes above 6 except in Indonesia',
    /No other earthquake of M 6 or more .*The strongest of the others: M 5\.5\./,
    /strongest on the list/,
  ],
  // none of the earthquakes on the made-up list is from today, they are all from 31 December
  [
    'earthquakes in Iceland except today',
    /^Nothing on this list fits “today”, so there was nothing to leave out\.\nNo earthquake /,
    /other entr|Left out/,
  ],
  [
    'earthquakes in Iceland except Greece',
    /^Left out, as you asked: “Greece”\.\nNo other earthquake of M 4\.5 or more in Iceland .* other entr/,
    /in all/,
  ],
  ['launches not in 2027', /No other planned launch is on the list\./, /^No planned/m],
  ['cyber attacks not ransomware', /^Left out, as you asked: “ransomware”\./, /“Ransomware claims”/],
]) {
  const t = askMany(q).t;
  check(`"${q}" does not contradict itself`, says.test(t) && !never.test(t), t);
}
/* ---- "not launched" is only about rockets where the question is ---- */
for (const q of ['Iran has not launched any missiles', 'Israel has not launched strikes on Gaza', 'Boeing never launched']) {
  const a = ask(q);
  check(`"${q}" is not asked as “planned”`, !/planned/.test(a.t) && !a.items?.some(i => i.feed === 'launches'), a.t);
}
/* ---- the United States in small letters ---- */
for (const [q, says] of [
  ['usa vs china launches', /^Flown .*: the United States 3, China 2\. The United States had more\./],
  ['launches usa vs china', /^Flown .*: the United States 3, China 2\./],
  ['who launches more us or china', /^Flown .*: the United States 3, China 2\./],
  ['who launched more, usa or japan', /^Flown .*: the United States 3, Japan 0\./],
  ['usa launches', /^The next launch from the United States: /],
  ['launches outside the us', /^Left out, as you asked: “the US”, \d+ launches\./],
  ['launches from the us or japan', /^The next launch from the United States or Japan: /],
  ['tell us the next launch', /^The next launch: /],
  ['show us launches in january', /^5 launches planned in January 2027/],
]) {
  check(`"${q}" is read right`, says.test(ask(q).t), ask(q).t);
}
/* ---- two launch sites or payloads, and more small things ---- */
for (const [q, says, n] of [
  ['launches from Cape Canaveral or Vandenberg', /“Cape Canaveral”: 2, “Vandenberg”: 1\./, 3],
  ['launches from Tanegashima or Wenchang', /“Tanegashima”: 1, “Wenchang”: 1\./, 2],
  ['launches of Starlink or Amazon Leo', /“Starlink”: 1, “Amazon Leo”: 1\./, 2],
  ['launches by rocket lab and blue origin', /^The next launch of “rocket lab” or “blue origin”: Electron/, 2],
  ['Starlink vs Amazon Leo launches', /“Starlink” 3, “Amazon Leo” 0/],
  ['launches by SpaceX or Rocket Lab', /“SpaceX”: 4, “Rocket Lab”: 1\./],
  ['China launches more satellites than the US', /^Flown since .*: the United States 3, China 2\./m],
  ['who launches the most rockets', /By company or agency: SpaceX \(3\)/],
  ['most used rocket', /By rocket: /],
  ['which launches were not successful', /^No failed launch since 6 Dec 2026/],
  ['success rate of launches', /^7 of 7 launches since 6 Dec 2026, .* went well, 100 percent\./, 7],
  ['success rate of SpaceX launches', /^3 of 3 launches with “SpaceX” since 6 Dec 2026/, 3],
  ['launches in December vs January', /^In December 2026: 7 flown\..*\nIn January 2027: 0 flown, 5 planned\./, 12],
  ['more launches this year than last year', /^In 2026: 7 flown\..*\nIn 2027: 0 flown, 9 planned\./, 16],
  ['launches without a fixed date', /^Left out, as you asked: “fixed date”, 6 launches\./, 3],
  ['India launches 6G', /6G/],
  ['launches from Europe', /^(?!.*“Europe”)/],
]) {
  const a = ask(q);
  check(`"${q}" is answered`, says.test(a.t) && (n == null || a.items.length === n), [a.t, names(a)]);
}
{
  const launches = [...LISTS, fly('Electron | Lost One', d(12, 30), 'Rocket Lab', 'New Zealand', 'Mahia Peninsula, New Zealand', { status: 'Launch Failure' })], // prettier-ignore
    a = analyst('which launches were not successful', { ...view, items: launches }),
    b = analyst('success rate of launches', { ...view, items: launches });
  check('the launch that failed is the one that was not successful', names(a).join() === 'Electron | Lost One', [a.t, names(a)]);
  check('it counts in the success rate', /^7 of 8 launches .* went well, 87 percent\./.test(b.t), b.t);
}
/* ---- parts of the world ---- */
for (const [q, want] of [
  ['outbreaks in Africa', /Sudan|Uganda/],
  ['outbreaks not in Africa', /Bangladesh|United States|India|Brazil/],
  ['earthquakes in Europe', /Greece/],
  ['earthquakes in Asia', /Japan|Indonesia/],
  ['earthquakes in South America', /Chile/],
  ['volcanoes in Asia', /Indonesia/],
]) {
  const a = askMany(q),
    all = names(askMany(q.split(' ')[0]));
  check(`"${q}" are those of its countries`, a.items.length > 0 && all.every(t => names(a).includes(t) === want.test(t)), [a.t, names(a)]); // prettier-ignore
}
/* ---- the EU: rockets that start there, and what the EU itself launches ---- */
for (const [q, ...want] of [
  ['EU launches', 'Ariane 62 | Galileo L15'],
  ['EU rocket launches', 'Ariane 62 | Galileo L15'],
  ['eu rocket launches', 'Ariane 62 | Galileo L15'],
  ['Launches in the EU', 'Ariane 62 | Galileo L15'],
  ['launches by the EU', 'Ariane 62 | Galileo L15'],
  ['launches from the EU', 'Ariane 62 | Galileo L15'],
  ['European Union launches', 'Ariane 62 | Galileo L15'],
  ['next EU launch', 'Ariane 62 | Galileo L15'],
  ['When does the EU launch next?', 'Ariane 62 | Galileo L15'],
  ['EU launch schedule', 'Ariane 62 | Galileo L15'],
  ['EU launches in February', 'Ariane 62 | Galileo L15'],
  ['EU launches Galileo satellites', 'Ariane 62 | Galileo L15'],
  ['EU launches in December', 'Vega-C | Iride 1'],
  ['last EU launch', 'Vega-C | Iride 1'],
]) {
  const a = ask(q);
  check(`"${q}" are the rockets that start in the EU`, names(a).join() === want.join() && !/has “E/i.test(a.t), [a.t, names(a)]); // prettier-ignore
}
for (const q of [
  'EU launches mission',
  'EU launches mission to the Red Sea',
  'eu launches naval mission',
  'European Union launches mission in the Red Sea',
  'African Union launches mission in Somalia',
  'EU mission launches in Armenia',
  'EU launches strategy for AI',
  'EU launches probe into Meta',
]) {
  const a = ask(q);
  check(`"${q}" is about no rocket`, !a.items?.some(i => i.feed === 'launches'), [a.t, names(a)]);
}
/* ---- a saved key: what Claude gets is picked out even when a question cannot be worked out ---- */
{
  const broken = { ...view, countries: { ...land, named: () => { throw new Error('made up'); } } }, // prettier-ignore
    log = console.error;
  console.error = () => {};
  let l = null;
  try {
    l = pickFor('launches', broken);
  } catch {
    // stays null
  }
  console.error = log;
  check('a question that fails does not stop what is picked out for Claude', Array.isArray(l), l);
}

/* ---- a limit that is close is about what comes ---- */
for (const [q, says] of [
  ['launches until Sunday', /^No launch is planned until Sunday, 3 Jan 2027\./],
  ['launches by Friday', /^1 launch planned by Friday, 8 Jan 2027|^No launch is planned by Friday/],
  ['launches before Friday', /planned before Friday, 8 Jan 2027/],
  ['launches from the 10th onwards', /^7 launches planned from 10 Jan 2027 on/],
  ['launches until today', /^7 launches until/],
  ['launches after Christmas', /^2 launches after 25 Dec 2026/],
  ['which launches flew until Sunday', /^6 launches until Sunday, 27 Dec 2026/],
  ['launches on February 29, 2027', /^2 launches planned in February 2027, which has no 29th/],
  ['launches on Tuesday the 12th', /^No launch is planned on Tuesday, 12 Jan 2027\./],
  ['launches on the 7th and 9th', /^I only looked at one time, on 7 Jan 2027, and left “on the 9th” out\./],
]) {
  check(`"${q}" means the right side of today`, says.test(ask(q).t), ask(q).t);
}
{
  // the weekend after, when it is one already
  const t = timeIn('next weekend', +new Date(2027, 0, 2, 10));
  check('“next weekend” on a weekend is the one after', t.ahead.from === +new Date(2027, 0, 9) && t.ahead.to === +new Date(2027, 0, 11), t); // prettier-ignore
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
  // a weekday with its date, and dates that are not there every year
  ['on tuesday the 12th', '2027-01-12 2027-01-13'],
  ['launches on friday the 15th', '2027-01-15 2027-01-16'],
  ['on friday the 13th', '2027-08-13 2027-08-14'],
  ['on friday, 15 january', '2027-01-15 2027-01-16'],
  ['on 2027/01/12', '2027-01-12 2027-01-13'],
  ['on 2027.01.12', '2027-01-12 2027-01-13'],
  ['on february 29', '2028-02-29 2028-03-01'],
  ['on february 29, 2027', '2027-02-01 2027-03-01'],
  ['a week from today', '2027-01-08 2027-01-09'],
  ['two weeks from tomorrow', '2027-01-16 2027-01-17'],
  ['around new year', '2026-12-29 2027-01-05'],
  ['at new year', '2027-01-01 2027-01-02'],
  ['christmas week', '2027-12-20 2027-12-27'],
  ['in the week of christmas', '2027-12-20 2027-12-27'],
  ['a march in paris'],
  ['the quarter final'],
  ['the fall of kabul'],
]) {
  const t = timeIn(q, NOW),
    got = t && `${say(t.ahead.from)} ${say(t.ahead.to)}`;
  check(`"${q}" is the right time`, want ? got === want : t === null, got);
}
await done();
