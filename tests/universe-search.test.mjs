// The search of the universe: catalogue numbers in every spelling, planets with and without a space, everyday names, slips of the
// finger, and what the real search box does with them.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SLOW, browser, checks, context, open, serve } from './lib.mjs';
import { kindsFor } from '../js/universe/hud/kinds.js';
import { numbers as starNumbers } from '../js/universe/layers/stars-numbers.js';
import { ANSWERS, EVERYDAY, answer, asNumber, key, plain, query, rate, slips, starNumber } from '../js/universe/names.js';
import { CON } from '../scripts/universe/stars-names.mjs';
import { PLACES } from '../js/universe/look/places.js';
import { registry } from '../js/universe/items.js';
const { check, done } = checks('universe-search');

/* ---- how names are compared ---- */
for (const [a, b] of [
  ['M31', 'Messier 31'],
  ['M 31', 'messier31'],
  ['NGC4151', 'NGC 4151'],
  ['Kepler-186f', 'Kepler-186 f'],
  ['Gliese 667 Cc', 'GJ 667 C c'],
  ['Gl 581', 'GJ 581'],
  ['Sharpless 2-264', 'Sh2-264'],
  ['Sharpless 101', 'Sh 2-101'],
  ['Barnard 33', 'B33'],
  ["Barnard's Star", 'barnards star'],
  ['ʻOumuamua', "'oumuamua"],
  ['SMSS J0313−6708', 'SMSS J0313-6708'],
  ['α Centauri', 'Alpha Centauri'],
  ['Theta¹ Orionis C', 'Theta1 Orionis C'],
  ['Theta¹ Orionis C', 'θ1 Orionis C'],
  ['The Moon', 'moon'],
])
  check(`"${a}" and "${b}" are the same name`, key(a) === key(b), [key(a), key(b)]);
check('M 1-2 is not M 12', key('M 1-2') !== key('M 12'));
check('M87* is not M87', key('M 87*') !== key('M87'));
check(
  'accents and dashes do not count',
  plain('Chang’e 4, Von Kármán') === 'change 4 von karman',
  plain('Chang’e 4, Von Kármán'),
);
const better = (q, a, b) => rate(query(q), a) > rate(query(q), b);
check('a whole number beats a longer one', better('M1', 'M1', 'M104') && rate(query('M1'), 'M104') < 10);
check('a whole word beats the start of one', better('mars', 'Mars Orbiter', 'Marsden'));
check('nothing is found in the middle of a word from three letters', !rate(query('MRO'), 'Timrose'));
check('but from more', rate(query('mroses'), 'Timroses') > 0);
// "T Tauri" found Proxima Centauri and its neighbours, where both words stand in the middle of "Centauri", and "U Cephei" found Mu Cephei
check(
  'with a word of one or two letters nothing is found in the middle of a word',
  ['Proxima Centauri', 'Alpha Centauri A', 'Omega Centauri', 'T Centauri'].every(n => !rate(query('T Tauri'), n)) &&
    !rate(query('U Cephei'), 'Mu Cephei') &&
    rate(query('T Tauri'), 'T Tauri') > 100 &&
    rate(query('m orion'), 'M Orionis') > 0 &&
    rate(query('tauri'), 'T Tauri') > 0,
);
/* ---- who comes first: things as the app has them, with how well known they are ---- */
{
  const items = registry(),
    put = (id, rank, name, ...also) => ({ id, name, also, rank, kind: 'star' });
  items.add([
    put('puebla', 29.8, 'Puebla', 'Puebla, Mexico'),
    put('hamlet', 4.5, 'Puebla, Mexico', 'Puebla, Mexico'),
    put('mira', 61, 'Mira', 'Omicron Ceti'),
    put('t', 20, 'T Ceti', 'HR 85'),
    put('tau', 42, 'Tau Ceti', '52 Ceti'),
    put('fo', 9, 'FO Ceti'),
    put('betelgeuse', 85, 'Betelgeuse', 'Alpha Orionis'),
    put('theta', 30, 'Theta¹ Orionis A'),
    put('albireo', 55, 'Albireo', 'Beta¹ Cygni'),
    put('61b', 40, '61 Cygni B'),
    put('beta', 50, 'Beta Pictoris'),
    put('planet', 62, 'Beta Pictoris b'),
    put('bp', 15, 'B Persei'),
    put('algol', 63, 'Algol', 'Beta Persei'),
    put('tt', 30, 'T Tauri', 'HIP 20390'),
    put('hind', 38, "Hind's Variable Nebula", 'T Tauri Nebula'),
    put('u', 14, 'U Cephei'),
    put('mu', 45, 'Mu Cephei'),
    put('ep', 20, 'EP Eridani'),
    put('epsilon', 72, 'Epsilon Eridani'),
    put('keid', 40, 'Keid', 'Omicron² Eridani'),
    put('m87', 70, 'M87', 'Virgo A'),
    put('virgo', 60, 'Virgo'),
  ]);
  for (const [typed, ...want] of [
    ['Puebla, Mexico', 'puebla', 'hamlet'],
    ['Puebla', 'puebla'],
    ['o Ceti', 'mira'], // without Greek letters
    ['a Orionis', 'betelgeuse'],
    ['b Cygni', 'albireo'],
    ['b Cyg', 'albireo'],
    ['b Pictoris', 'beta', 'planet'],
    ['e Eridani', 'epsilon'],
    ['o2 Eridani', 'keid'],
    ['t Ceti', 't', 'tau'], // what has the Latin letter itself comes first
    ['b Persei', 'bp', 'algol'],
    ['U Cephei', 'u', 'mu'],
    ['T Tauri', 'tt'],
    ['EP Eridani', 'ep', 'epsilon'],
    ['Algol A', 'algol'],
    ['Virgo A', 'm87', 'virgo'],
  ]) {
    const got = (await items.search(typed, 5)).map(x => x.id);
    check(
      `"${typed}" gives ${want.join(', then ')}`,
      want.every((id, i) => got[i] === id),
      got,
    );
  }
}
// "Cynus A" flew to a rock called Cynus: what is read as the first star of a pair has to be a star, or a slip of Cygnus A was never asked about
{
  const items = registry(),
    rock = { id: '5123 Cynus', name: 'Cynus', also: [], rank: 10, kind: 'trojan' };
  items.add([
    { id: 'CygnusA', name: 'Cygnus A', also: [], rank: 50, kind: 'galaxy' },
    { id: 'algol', name: 'Algol', also: [], rank: 63, kind: 'star' },
  ]);
  items.source({ kinds: { trojan: 1 }, named: { n: 1, of: () => ['Cynus'], rank: () => 10, item: () => rock } });
  const l = async w => (await items.search(w, 5)).map(x => x.id),
    got = [await l('cynus a'), (await items.close('cynus a')).map(x => x.id), await l('cynus'), await l('algol a')];
  check(
    '"cynus a" is no rock called Cynus: Cygnus A is offered for it',
    JSON.stringify(got) === '[[],["CygnusA"],["5123 Cynus"],["algol"]]',
    got,
  );
}
/* ---- star names with the official short forms of the constellations and the usual ones of the Greek letters ---- */
{
  const long = w => query(w).long?.key,
    bad = Object.entries(CON).filter(([id, { of }]) => ['R', 'Alpha', 'α', 'alf', '12', 'V345'].some(x => long(`${x} ${id}`) !== key(`${x === 'α' || x === 'alf' ? 'Alpha' : x} ${of}`))); // prettier-ignore
  check('all 88 constellations are known by their short form', Object.keys(CON).length === 88 && !bad.length, bad);
  for (const [typed, name] of [
    ['bet Ori', 'Beta Orionis'],
    ['ksi UMa', 'Xi Ursae Majoris'],
    ['tau Tau', 'Tau Tauri'],
    ['* alf CMa', 'Alpha Canis Majoris'],
    ['tet01 Ori C', 'Theta¹ Orionis C'],
    ['51 Peg b', '51 Pegasi b'],
    ['eps Eridani', 'Epsilon Eridani'],
  ])
    check(`"${typed}" is short for ${name}`, long(typed) === key(name), long(typed));
  for (const typed of ['Alphasat', 'Mars', 'Leo', 'Col', 'M 31', 'Cen A', 'New Del', 'Alpha Centauri', 'Tau Ceti', 'constructor', 'a constructor'])
    check(`"${typed}" is not short for a star`, !long(typed), long(typed)); // prettier-ignore
}
/* ---- HD and HR numbers ---- */
{
  const open = f => gunzipSync(readFileSync(new URL(`../data/universe/core/${f}.gz`, import.meta.url))),
    b = open('stars-numbers.bin'),
    no = starNumbers(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  for (const [of, n, hip] of [
    ['hd', 48915, 32349], // Sirius
    ['hr', 2491, 32349],
    ['hd', 34085, 24436], // Rigel
    ['hd', 34, 435],
    ['hd', 150136, 81702],
    ['hd', 226868, 98298], // from the later part of the catalogue
    ['hr', 1, 424],
    ['hr', 9110, 418],
  ])
    check(`${of.toUpperCase()} ${n} is HIP ${hip}`, no[of](n).join() === String(hip), no[of](n));
  check(
    'a number that no star here has gives none',
    !no.hd(35).length && !no.hd(0).length && !no.hr(0).length && !no.hr(99999).length,
  );
  // many bright stars have such a number among their names: made another way, and they must agree
  let same = 0;
  const other = [];
  for (const [hip, ...names] of JSON.parse(open('stars-names.json')).names)
    for (const x of names.slice(0, 2).join('|').split('|')) {
      const [, of, n] = /^(HD|HR) (\d+)$/.exec(x) || [],
        l = of && no[of.toLowerCase()](+n);
      if (l?.includes(hip)) same++;
      else if (l?.length) other.push([x, hip, l]);
    }
  check('the numbers agree with those among the names', same > 12000 && !other.length, [same, other.slice(0, 9)]);
  check(
    'what is such a number',
    ['HD 150136', 'hd150136', 'HD 150,136', 'HDE 226868', 'HR 2491', 'HIP 32349'].every(starNumber) &&
      !['HD 189733 b', 'HDF 2', 'M31', '34', 'HD'].some(starNumber),
  );
}
check(
  'slips are counted',
  slips('andromida', 'andromeda', 2) === 1 && slips('sautrn', 'saturn', 2) === 1 && slips('abc', 'xyz', 1) > 1,
);
// the card says "Asteroid 50,001", and whoever types just that must find it
for (const [typed, want] of [
  ['Asteroid 50,001', 'asteroid 50001'],
  ['50,001', '50001'],
  ['50 001', '50001'],
  ['50.001', '50001'],
  ['50’001', '50001'],
  ['asteroid no. 433', 'asteroid 433'],
  ['Asteroid number 99,942', 'asteroid 99942'],
  ['minor planet 433', 'asteroid 433'],
  ['#433', '433'],
  ['(99,942) Apophis', '99942 Apophis'],
  ['HD 209,458 b', 'HD 209458 b'],
  // and these stay as they are
  ...['(2024 YR4)', '2024 YR4', '47 Tucanae', 'M 1-2', 'PSR B1257+12', 'Kepler-186 f', '55 Cancri e', '12,34', 'no'].map(x => [
    x,
    x,
  ]),
])
  check(`"${typed}" is read as "${want}"`, asNumber(typed) === want, asNumber(typed));

/* ---- in the running app ---- */
const site = await serve(),
  br = await browser({ maps: true }),
  ctx = await context(br, { viewport: { width: 900, height: 600 }, reducedMotion: 'reduce' });
await ctx.addInitScript(() => {
  localStorage.setItem('hb.universe.level', '"low"');
  localStorage.setItem('hb.universe.met', 'true');
});
const { p: page, errs } = await open(ctx, site.base, '#/astro/universe');
await page.waitForFunction(() => document.querySelector('canvas.space')?.universe, null, { timeout: 30000 });
const uni = (code, x) =>
  page.evaluate(
    ([code, x]) =>
      new (Object.getPrototypeOf(async () => {}).constructor)('U', 'x', code)(document.querySelector('canvas.space').universe, x),
    [code, x],
  );
await uni('await U.complete; U.play(false);');
// the satellites come a moment after the rest
await page.waitForFunction(() => document.querySelector('canvas.space').universe.items.find('sat:25544'), null, {
  timeout: 15000,
});

/* ---- lists whose file is only fetched when they are opened ---- */
{
  const row = id => page.locator(`.uleft [data-list="${id}"]`),
    soon = () => uni(`return U.items.kinds().filter(k => k.soon).map(k => k.id).sort().join()`),
    first = async id => {
      await row(id).click();
      await page.waitForSelector(`.uleft [data-id^="${id}:"]`, { timeout: 30000 * SLOW });
      return page.locator('.uleft .urow .t').first().innerText();
    };
  await page.locator('.ubuttons button', { hasText: 'Places' }).click();
  check(
    'cities and countries stand among the places before anybody has looked for one',
    (await row('land').isVisible()) && (await row('town').isVisible()) && (await soon()) === 'land,town',
    await soon(),
  );
  // the file does not come: the panel says so, and asks for it again only when somebody presses the button
  const asked = { town: 0, land: 0 };
  let cut = true;
  const list = page.locator('.uleft:not([hidden])'),
    sorry = () => page.waitForFunction(() => /could not be loaded/.test(document.querySelector('.uend')?.textContent), null, { timeout: 20000 * SLOW }); // prettier-ignore
  await page.route(/data\/(cities|countries)\.json/, r => (asked[/cities/.test(r.request().url()) ? 'town' : 'land']++, cut ? r.abort() : r.fallback())); // prettier-ignore
  for (const id of ['town', 'land']) {
    await row(id).click();
    await sorry();
    const once = asked[id];
    await list.locator('.ubody').evaluate(async b => {
      // whatever brings the end of the list into sight once more is no reason to ask again
      for (const px of [80, 1, '']) {
        b.style.maxHeight = px && px + 'px';
        await new Promise(ok => setTimeout(ok, 400));
      }
    });
    check(`a list that does not come says so and stands still (${id})`, asked[id] === once && once > 0 && /could not be loaded/.test(await list.innerText()), [once, asked]); // prettier-ignore
    await page.focus('.uend button');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.uend .spin'), null, { timeout: 5000 * SLOW });
    await sorry();
    check('the button asks once more, and the keys stay at it', asked[id] > once && asked[id] <= 2 * once && (await page.evaluate(() => document.activeElement.textContent)) === 'Try again', [once, asked]); // prettier-ignore
    await page.click('.uleft >> text="All lists"');
  }
  await page.keyboard.press('/');
  await page.keyboard.type('Chengdu');
  const told = /Not loaded, and so missing here: Countries of the Earth, Cities of the Earth/;
  await page.waitForFunction(s => new RegExp(s).test(document.querySelector('.ufoot')?.textContent), told.source, { timeout: 20000 * SLOW }).catch(() => {}); // prettier-ignore
  check('the search says what is missing in it', told.test(await page.textContent('.ufoot')), await page.textContent('.ures'));
  await page.fill('.ufield', 'Mars');
  await page.waitForFunction(() => /Mars/.test(document.querySelector('.ures [role=option]')?.textContent), null, { timeout: 20000 * SLOW }); // prettier-ignore
  const quiet = await page.waitForFunction(() => document.querySelector('.ufoot').hidden, null, { timeout: 20000 * SLOW }).catch(() => {}); // prettier-ignore
  check('but not to somebody who has found what he wanted', !!quiet, await page.textContent('.ufoot'));
  await page.fill('.ufield', '');
  await page.locator('.ubuttons button', { hasText: 'Places' }).click();
  await row('land').click();
  await sorry();
  cut = false;
  await page.focus('.uend button');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.uleft [data-id^="land:"]', { timeout: 30000 * SLOW });
  check('and with the file there again the button brings the list, and the keys are at its first row', /^land:/.test(await page.evaluate(() => document.activeElement.dataset.id))); // prettier-ignore
  await page.click('.uleft >> text="All lists"');
  check('the largest country stands first', /^(China|India)\s+Asia$/.test(await first('land')), await page.locator('.uleft .urow .t').first().innerText()); // prettier-ignore
  check('and the cities were not fetched for that', (await soon()) === 'town', await soon());
  await page.click('.uleft >> text="All lists"');
  check('now one sees how many there are', +(await row('land').locator('.s').innerText()) > 190, await row('land').innerText());
  check('so does the largest city, with its country', /^Shanghai\s+China$/.test(await first('town')), await page.locator('.uleft .urow .t').first().innerText()); // prettier-ignore
  await page.locator('.uleft [data-id^="town:"]').nth(3).click();
  check('and a press leads there', /^town:/.test(await uni('return U.chosen?.id')), await uni('return U.chosen?.id'));
  const broken = await uni(
    `const R = (await import('./js/universe/items.js')).registry(); let n = 0;
     R.kind('x', 'Xs'); R.later(async () => { if (!n++) throw new Error('a test: no network'); return { kinds: { x: 1 }, list: () => [{ id: 'a' }] }; }, ['x']);
     return [await R.list('x').catch(e => e.message), R.kinds()[0].soon, (await R.list('x')).length, R.kinds()[0].soon];`,
  );
  check('a list that did not come says so and can be asked for again', broken.join() === 'No list of x,true,1,', broken);
  await uni(`U.jump('earth'); U.choose(null);`);
}

/* ---- an id belongs to one thing ---- */
// the moon Hyperion was gone once because a supercluster had the same id and came later
const MOONS = JSON.parse(readFileSync(new URL('../data/universe/core/planets-moons.json', import.meta.url))).moons.map(m => m[0]),
  ids = await uni(
    `const by = new Map([...U.items.all()].map(x => [x.id, x])), twice = U.items.doubles.map(String), nowhere = [];
     let n = by.size;
     await U.items.warm();
     for (const { named } of U.items.sources())
       for (let i = 0; i < (named?.n || 0); i++, n++) {
         const y = named.item(i), was = y && by.get(y.id);
         if (!y) nowhere.push(named.of(i)[0]);
         else if (!was) by.set(y.id, y);
         else if (was.name !== y.name || was.kind !== y.kind) twice.push([y.id, was.name, y.name].join());
       }
     return { n, twice, nowhere, moons: x.moons.filter(id => U.items.find(id)?.kind !== 'moon'), lost: x.everyday.filter(id => !U.items.find(id)) };`,
    // the list of satellites of this test is a short one
    { moons: MOONS, everyday: EVERYDAY.map(e => e[0]).filter(id => !id.startsWith('sat:')) },
  );
check('no two things of the universe have the same id', ids.n > 80000 && !ids.twice.length, [ids.n, ids.twice.slice(0, 20)]);
check('every moon is still there when all parts have come', MOONS.length > 400 && !ids.moons.length, ids.moons);
check('everyday words all lead somewhere', !ids.lost.length, ids.lost);

const first = words =>
  uni(
    `const out = {};
     for (const w of x) { const i = (await U.items.search(w, 3))[0]; out[w] = i ? { id: i.id, name: i.name, all: [i.id, i.name, ...(i.also || [])] } : null; }
     return out;`,
    words,
  );

const numbers = Array.from({ length: 110 }, (_, i) => i + 1),
  M = await first(numbers.flatMap(n => [`M${n}`, `m ${n}`, `Messier ${n}`])),
  // a cloud of stars, a pair of stars and four stars, which not every catalogue counts
  hard = new Set([24, 40, 73]);
const wrong = Object.entries(M)
  .filter(([w, x]) => {
    const n = w.match(/\d+/)[0];
    return (
      !hard.has(+n) &&
      !x?.all.some(a =>
        plain(a)
          .split(' ')
          .concat(key(a))
          .includes('m' + n),
      )
    );
  })
  .map(([w, x]) => `${w}: ${x?.name}`);
check('all numbers of Messier lead to the right thing in three spellings', !wrong.length, wrong.slice(0, 12));
for (const [w, id] of [
  ['M1', 'M1'],
  ['M 1', 'M1'],
  ['Messier 1', 'M1'],
  ['M8', 'M8'],
  ['M16', 'M16'],
  ['M 31', 'M31'],
  ['M87*', 'M87*'],
])
  check(`"${w}" gives ${id} first`, (await first([w]))[w]?.id === id, (await first([w]))[w]);

const PLANETS =
    'Kepler-186f Kepler-452b Kepler-22b Kepler-16b Kepler-1649c TRAPPIST-1e K2-18b WASP-12b WASP-39b WASP-76b WASP-96b WASP-107b WASP-121b HAT-P-7b TrES-2b CoRoT-7b J1407b HD189733b TOI-700d'.split(
      ' ',
    ),
  got = await first([...PLANETS, 'Wolf 1061c', 'Gliese 667 Cc', '2M1207b', 'kepler 186 f']);
check(
  'planets are found the way they are usually written',
  Object.values(got).every(x => x?.id.startsWith('planet:')),
  Object.entries(got).filter(([, x]) => !x?.id.startsWith('planet:')),
);
check('and it is the right one', got['Kepler-186f']?.name === 'Kepler-186 f', got['Kepler-186f']);

const WANT = {
    NGC4151: 'NGC4151',
    'NGC 4151': 'NGC4151',
    'galaxy NGC 4151': 'NGC4151',
    'IC 1805': 'IC1805',
    'Barnard 33': 'B33',
    'Pole star': 'star:11767',
    'north star': 'star:11767',
    'dog star': 'star:32349',
    'closest star': 'star:70890',
    'evening star': 'venus',
    'planet mars': 'mars',
    'the plough': 'con:UMa',
    "Orion's Belt": 'con:Ori',
    'southern cross': 'con:Cru',
    'moon landing': 'moon-apollo-11-sea-of-tranquility',
    'mars rover': 'mars-gale-crater-curiosity',
    crab: 'M1',
    orion: 'con:Ori',
    Hyperion: 'Hyperion',
    'Hyperion supercluster': 'HyperionSupercluster',
    'IM-2': 'moon-athena-failed',
    'IM 1': 'moon-odysseus',
    'Luna 21': 'moon-lunokhod-2',
    andromeda: 'M31',
    hubble: 'sat:20580',
    webb: '-170',
    iss: 'sat:25544',
    halley: '1P/Halley',
    io: 'Io',
    moon: 'moon',
    sun: 'sun',
    galaxy: 'milkyway',
    'HIP 11767': 'star:11767',
    'trappist 1': 'gaia:2635476908753563008',
    'T Tauri': 'star:20390',
    'U Cephei': 'star:4843',
    'R Leonis': 'star:48036',
    'G191-B2B': 'star:23692',
    'BD+60 2522': 'gaia:2014149897293278848',
    'Cyg A': 'CygnusA',
    'Cen A': 'NGC5128',
    tau: 'star:8102', // and nobody who begins to type means the galaxy or the cloud there
    vir: 'con:Vir',
    'o Ceti': 'star:10826',
    'e Eridani': 'star:16537',
    'a Lyrae': 'star:91262',
    'u Andromedae': 'star:7513',
    'd Cephei': 'star:110991',
  },
  have = await first(Object.keys(WANT));
for (const [w, id] of Object.entries(WANT)) check(`"${w}" gives ${id} first`, have[w]?.id === id, have[w]);
// two towns of one name: the large one is called Puebla here, and only the small one needs its country
for (const town of ['Puebla, Mexico', 'Kawasaki, Japan', 'Campinas, Brazil', 'Jodhpur, India']) {
  const l = await uni(`return (await U.items.search(x, 2)).map(i => [i.name, i.rank])`, town);
  check(`"${town}" gives the city first and then the village`, l[0]?.[0] === town.split(',')[0] && l[0][1] > l[1]?.[1] + 10, l);
}
// what a town is called in other languages or was called before, and what stands first is never lost to such a name
const SECOND = {
    Cologne: 'Köln',
    Mecca: 'Makkah',
    Bombay: 'Mumbai',
    Bangalore: 'Bengaluru',
    Saigon: 'Ho Chi Minh City',
    Constantinople: 'Istanbul',
    Kiev: 'Kyiv', // these six are small asteroids as well
    Tokio: 'Tokyo',
    Peking: 'Beijing',
    Praha: 'Prague',
    Medina: 'Madinah',
    'Den Bosch': "'s-Hertogenbosch",
    münchen: 'Munich', // and not Ottobrunn bei München
    'New York, USA': 'New York City',
    'London, England': 'London',
    'Cardiff Wales': 'Cardiff',
    'Glasgow, Scotland': 'Glasgow',
    'Cologne, Germany': 'Köln',
    'Prague, Czechia': 'Prague',
    Praga: 'Prague', // and not a part of Warsaw
    Tanger: 'Tangier',
    Logos: 'Logos',
    Icel: 'Iceland', // also Mersin
    Portu: 'Portugal', // also Porto
    Rige: 'Rigel', // also Riga
    Sol: 'The Sun',
    Victoria: 'Victoria',
    Pekin: 'Pekin',
    Canton: 'Canton',
    Calcutta: 'Kolkata', // and not the small one in South Africa
    Tibet: 'Lhasa',
    UAE: 'United Arab Emirates',
    東京: 'Tokyo',
    Москва: 'Moscow',
    Mond: 'The Moon', // these two began like the names of asteroids
    Sonne: 'The Sun',
    Beetlejuice: 'Betelgeuse',
    'London, Canada': 'London, Canada',
  },
  called = await uni(
    `const out = {}; for (const w of x) { const l = await U.items.hits(w, 9); out[w] = l.map(h => [h.item.name, h.item.kind, h.by, h.whole]); } return out;`,
    [...Object.keys(SECOND), 'Barrow in Furness, Wales'],
  );
for (const [w, name] of Object.entries(SECOND))
  check(`"${w}" gives ${name} first`, called[w][0]?.[0] === name, called[w].slice(0, 3));
check('and the list says by which name', called.Cologne[0]?.join() === 'Köln,town,Cologne,true', called.Cologne[0]);
check('the town comes after the thing that bears the name itself', called.Logos.some(h => h[0] === 'Lagos') && called.Canton.some(h => h[0] === 'Guangzhou'), [called.Logos, called.Canton]); // prettier-ignore
check(
  'an English town does not lie in Wales',
  !called['Barrow in Furness, Wales'].some(h => h[3]),
  called['Barrow in Furness, Wales'],
);
const others = PLACES.flatMap(([, name, , , , , , also = []]) => also.map(w => [w, name])),
  missed = await uni(
    `const out = []; for (const [w, name] of x) if (!(await U.items.search(w, 3)).some(i => i.name === name)) out.push(w); return out;`,
    others,
  );
check('places are found by their other names, such as the number of the flight', others.length > 50 && !missed.length, missed);
check('"MRO" does not find everybody with these letters', !/imr/i.test((await first(['MRO'])).MRO?.name || ''));
const slip = await uni(`return (await U.items.close('andromida')).map(i => i.id)`);
check('a slip of the finger offers what was meant', slip[0] === 'M31', slip);

// Enter does not wait for parts that are still loading when something this well known is called so (hud/find.js)
const shared = await uni(
  `const bad = [];
   for (const x of [...U.items.all()].filter(x => x.rank >= 80)) {
     const [top] = await U.items.hits(x.name, 1);
     if (top?.item !== x && top?.item.kind !== x.kind) bad.push([x.id, top?.item.id]);
   }
   return bad;`,
);
check('the best known things share their name with nothing better known', !shared.length, shared);

const given = await uni(
  `let n = 0; const all = await U.items.hits('m', 40), none = await U.items.hits('m', 40, () => ++n > 3); return [all.length, none.length, n];`,
);
check('a search that nobody waits for any more stops in the middle', given[0] === 40 && !given[1] && given[2] < 50, given);

/* ---- lists of a kind: the best known first, whichever catalogue it comes from ---- */
const stars = await uni(
  `await U.items.warm();
   const all = await U.items.list('star', 0, 90), on = await U.items.list('star', 60, 30), names = all.map(x => x.name);
   return { names, ranks: all.map(x => x.rank || 0), twice: names.length - new Set(all.map(x => x.id)).size, on: on.map(x => x.id).join() === all.slice(60).map(x => x.id).join() };`,
);
check(
  'the list of stars begins with the best known ones',
  ['The Sun', 'Sirius', 'Polaris', 'Betelgeuse', 'Vega'].every(n => stars.names.indexOf(n) >= 0 && stars.names.indexOf(n) < 20),
  stars.names.slice(0, 20),
);
check(
  'and goes down from there, without gaps and doubles',
  stars.ranks.every((r, i) => !i || r <= stars.ranks[i - 1]) && !stars.twice && stars.on,
  stars,
);

/* ---- asteroids by their numbers, in every way that a number is written ---- */
{
  // as long as the rest of the catalogue has not come, a satellite that has this number too is no answer
  const early = await uni(`return (await U.items.hits('Asteroid 50,001', 9)).map(h => h.item.id)`);
  check('"Asteroid 50,001" gives no satellite', !early.some(id => id.startsWith('sat:')), early);
  await page.waitForFunction(
    () => ['asteroid 50001', 'asteroid 60123'].every(id => document.querySelector('canvas.space').universe.items.find(id)),
    null,
    { timeout: 20000 * SLOW },
  );
  const ROCKS = {
      'Asteroid 50001': 'asteroid 50001',
      'Asteroid 50,001': 'asteroid 50001',
      'asteroid number 50,001': 'asteroid 50001',
      'asteroid 5000': '5000 IAU',
      '99,942': '99942 Apophis',
      '(99,942) Apophis': '99942 Apophis',
      'asteroid no. 433': '433 Eros',
      '#433': '433 Eros',
      'minor planet 433': '433 Eros',
    },
    found = await first(Object.keys(ROCKS));
  for (const [w, id] of Object.entries(ROCKS)) check(`"${w}" gives ${id} first`, found[w]?.id.startsWith(id), found[w]);
  // the number alone can also be that of a satellite: both are offered
  for (const w of ['50001', '50,001', '50 001']) {
    const ids = await uni(`return (await U.items.search(x, 4)).map(i => i.id)`, w);
    check(`"${w}" offers the asteroid`, ids.includes('asteroid 50001'), ids);
  }
  // whatever is written on a card is found by it, and the number needs no second time beside it
  const cards = ['Asteroid 50,001', 'Asteroid 60,123'],
    got = await uni(`const out = []; for (const w of x) { const [h] = await U.items.hits(w, 3); out.push([h?.item.name, h?.by || '', h?.whole].join()); } return out;`, cards); // prettier-ignore
  check('the name on the card of an asteroid finds it', got.join('|') === cards.map(n => `${n},,true`).join('|'), got);
}

/* ---- what people type who do not know how a thing is called here ---- */
const EASY = {
    'biggest star': 'gaia:4253084565963481856',
    'north pole': 'earth-north-pole',
    'great red spot': 'jupiter-great-red-spot',
    'red spot': 'jupiter-great-red-spot',
    'dark side of the moon': 'moon-far-side-of-the-moon',
    'far side of the moon': 'moon-far-side-of-the-moon',
    sunspots: 'sun',
    heliopause: 'heliosphere',
    'van allen belts': 'van-allen-belts',
    giotto: '1P/Halley',
    sputnik: 'earth-baikonur',
    skylab: 'earth-cape-canaveral',
    '2024 YR4': '(2024 YR4)',
    'space station': 'sat:25544',
  },
  easy = await first(Object.keys(EASY));
for (const [w, id] of Object.entries(EASY)) check(`"${w}" leads to ${id}`, easy[w]?.id === id, easy[w]);
for (const [w, ids] of [
  ['GPS', 'sat-nav'],
  ['comet', 'comet'],
  ['galaxies', 'galaxy'],
  ['nebulas', 'nebula'],
  ['exoplanets', 'world-mild'],
  ['space junk', 'sat-debris'],
  ['cities', 'town'],
  ['country', 'land'],
]) {
  const got = kindsFor(w, await uni('return U.items.kinds()')).map(k => k.id);
  check(`"${w}" means a whole list`, got[0] === ids, got);
}
const nowhere = await uni(
  'return x.filter(id => !U.items.find(id))',
  ANSWERS.flatMap(a => a.ids),
);
check('what nobody has found has an answer that leads somewhere', !!answer('Wormholes') && !nowhere.length, nowhere);

/* ---- the search box itself ---- */
const rows = () => page.locator('.ures [role=option] .t').allInnerTexts(),
  type = async words => {
    await page.keyboard.press('/');
    await page.fill('.ufield', words);
    await page.waitForFunction(() => document.querySelector('.ures').textContent, null, { timeout: 8000 });
    await page.waitForTimeout(400);
  };
await type('M1');
check('the box shows the Crab Nebula for M1', /Crab/.test((await rows())[0]), await rows());
await page.keyboard.press('Enter');
check('and Enter goes there', (await uni('return U.chosen?.id')) === 'M1');
await type('Kepler-186f');
check('the box finds Kepler-186f', /Kepler-186 f/.test((await rows())[0]), await rows());
await type('pole star');
check('it says why Polaris was found', /Polaris\s*Pole star/.test((await rows())[0]), await rows());
// What another reading of the words finds stood below "Did you mean?", and Enter flew to the first guess: from "Algol A" to the country Angola.
// So these ask the rows that one sees, and where Enter really goes
for (const [words, id] of [
  ['Algol A', 'star:14576'],
  ['Antares A', 'star:80763'],
  ['m Cephei', 'star:107259'],
  ['o Ceti', 'star:10826'],
  ['van Maanen', 'star:3829'], // and not the asteroid van Baalen
  ['a Orionis', 'star:27989'],
  ['w Scorpii', 'star:78933'],
  ['Beta Cygni', 'star:95947'],
  ['Sirius A', 'star:32349'], // and no satellite called Sirius-A
  // with the short forms of the constellations: some were not found at all, and "Alpha Sco" led to the satellite Alphasat
  ['VY CMa', 'star:35793'],
  ['UY Sct', 'gaia:4152993273702130432'],
  ['Alpha UMa', 'star:54061'],
  ['α Sco', 'star:80763'],
  ['Alpha Gem', 'star:36850'],
  ['bet Ori', 'star:24436'],
  ['61 Cyg', 'star:104214'],
  // the numbers of two older catalogues. "HD 34" is a star of its own and led to Rigel, HD 34085
  ['HD 150136', 'star:81702'],
  ['HD 34', 'star:435'],
  ['HR 2491', 'star:32349'],
  ['HD 93308', 'gaia:5350358584482202880'], // Eta Carinae has no number of Hipparcos here
  // a letter behind the number is no other number: "No star here has the number" stood there, and Enter led nowhere
  ['HD 93129', 'gaia:5350363910256783488'],
  ['HD 135344', 'gaia:6199395656645840384'], // the star, and not its planet
]) {
  await type(words);
  const top = page.locator('.ures [role=option]').first();
  await page
    .waitForFunction(id => document.querySelector('.ures [role=option]')?.dataset.id === id, id, { timeout: 8000 * SLOW })
    .catch(() => {});
  const shown = [await top.getAttribute('data-id'), await page.innerText('.ures')];
  check(`the first row for "${words}" is ${id}, above every guess`, shown[0] === id, shown);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.ures').hidden, null, { timeout: 8000 * SLOW }).catch(() => {});
  const there = await uni('return U.chosen?.id');
  check(`and Enter goes there from "${words}"`, there === id, there);
}
await type('HD 35');
await page.waitForFunction(() => /No star here has/.test(document.querySelector('.ures').textContent), null, { timeout: 8000 * SLOW }).catch(() => {}); // prettier-ignore
check('a number that no star here has: the box says so', /No star here has the number “HD 35”/.test(await page.innerText('.ures')), await page.innerText('.ures')); // prettier-ignore
await type('HD 135344');
await page.waitForFunction(() => /HD 135344 A b/.test(document.querySelector('.ures').textContent), null, { timeout: 8000 * SLOW }).catch(() => {}); // prettier-ignore
check('but not for a number that stands here with a letter', !/No star here has/.test(await page.innerText('.ures')) && /^HD 135344 A\b/.test((await rows())[0]), await page.innerText('.ures')); // prettier-ignore
await type('HD 35');
await page.waitForFunction(() => /No star here has/.test(document.querySelector('.ures').textContent), null, { timeout: 8000 * SLOW }).catch(() => {}); // prettier-ignore
await uni('U.choose(null)');
await page.keyboard.press('Enter');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
check('and Enter does not lead to another star', !(await uni('return U.chosen?.id')), await uni('return U.chosen?.id'));
await type('andromida');
check(
  'it asks whether something else was meant',
  /Did you mean/i.test(await page.innerText('.ures')),
  await page.innerText('.ures'),
);

/* ---- Enter before the list is there: it waits for the one that belongs to the words ---- */
await uni(
  `const I = U.items, { hits, warm } = I;
   window.held = { asked: 0, list: 0, names: 0 };
   I.hits = async (...a) => { held.asked++; const l = await hits(...a); await new Promise(r => setTimeout(r, held.list)); return l; };
   I.warm = async () => {
     if (!held.names) return warm();
     await new Promise(r => setTimeout(r, held.names));
     I.add({ ...I.find('M1'), id: 'zorkville', name: 'Zorkville', also: [], rank: 20 });
     return true;
   };`,
);
/** Types into the empty box and presses Enter. list: ms until a list is there, names: until more names come, begun: Enter falls while a list is made. */
const dash = async (words, { list = 0, names = 0, begun, then = '' } = {}) => {
  await uni('U.choose(null); U.canvas.focus(); held.list = x[0]; held.names = x[1]; held.asked = 0;', [list, names]);
  await page.keyboard.press('/');
  await page.waitForFunction(() => !document.querySelector('.ures').hidden); // what is offered at the start
  await page.keyboard.type(words);
  if (begun) await page.waitForFunction(() => window.held.asked);
  await page.keyboard.press('Enter');
  await page.keyboard.type(then);
  await page
    .waitForFunction(() => document.querySelector('canvas.space').universe.chosen, null, {
      timeout: then || !words ? 1200 : 8000,
    })
    .catch(() => {});
  const id = await uni('return U.chosen?.id || null');
  await page.fill('.ufield', '');
  return id;
};
for (const [when, words, id, how] of [
  ['at once', 'Mars', 'mars', { list: 300 }],
  ['while the list is made', 'Venus', 'venus', { list: 500, begun: true }],
  ['and more names arrive meanwhile', 'Saturn', 'saturn', { list: 500, names: 200, begun: true }],
  ['for something whose name has not come yet', 'Zorkville', 'zorkville', { names: 600 }],
]) {
  const got = await dash(words, how);
  check(`Enter pressed ${when} goes to ${words}, never to what was offered before`, got === id, got);
}
check('whoever types on after Enter is not taken away', (await dash('Mars', { list: 400, then: ' Ex' })) === null);
check('Enter in an empty box leads nowhere', (await dash('')) === null);

/* ---- where there is nothing to fly to ---- */
await type('wormhole');
check(
  'the box says that nobody has found a wormhole and offers what comes closest',
  /Nobody has ever found one/.test(await page.innerText('.ures')) && /Sagittarius/.test((await rows())[0]),
  await page.innerText('.ures'),
);
await type('ISS');
check(
  'the space station stands there once, without its parts',
  (await rows()).filter(t => /^(International Space Station|ISS \()/.test(t)).length === 1,
  await rows(),
);
check(
  'its parts stand in its facts',
  /Zvezda/.test(await uni(`const i = U.items.find('sat:25544'); return JSON.stringify(i.facts(U.days()))`)),
);
await type('qqqxyz');
await page.waitForFunction(() => /Look through the lists/.test(document.querySelector('.ures').textContent));
await page.keyboard.press('Enter');
check('Enter leads nowhere when nothing is found', await page.locator('.uleft').first().isHidden());
await page.click('.ures [role=option]');
check(
  'but a click leads to the lists, which go from the Earth outwards',
  /On the Earth and around it[^]*The solar system[^]*Stars and their planets[^]*Black holes[^]*Galaxies and beyond/.test(
    await page.innerText('.uleft:not([hidden])'),
  ),
);
await type('gps');
await page.keyboard.press('Enter');
await page.waitForSelector('.uleft:not([hidden]) .uplain [data-id]');
check(
  'a word for a whole kind opens its list',
  (await page.innerText('.uleft:not([hidden]) .utitle')) === 'Navigation satellites',
  await page.innerText('.uleft:not([hidden]) .utitle'),
);
check('no errors on the page', !errs.length, errs);
await br.close();
site.close();
done();
