// Fusion Center: what it concludes, and that a source that fails is never read as good news.
import fs from 'node:fs/promises';
import path from 'node:path';
import { root, serve, browser, context, open, checks, phone } from './lib.mjs';
import { sse, stream } from './stream.mjs';
import { countryFinder, properNames } from '../js/fusion/names.js';
import { SRC, analyst, assess, digest, gaps, groups, keyOf, mergeQuakes, sureOf, watched } from '../js/fusion/read.js';
const { check, done } = checks('fusion'),
  now = Date.now(),
  hour = 36e5;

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
  ['Democratic Republic of the Congo: mpox', 'DR Congo'],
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
let g = groups(news);
check(
  'ordinary words are no link',
  !g.some(x => /station|center|direct/i.test(x.name)),
  g.map(x => x.name),
);
const rod = g.find(x => /rodriguez/i.test(x.name));
check(
  'a shared name with a second match is a link',
  rod?.items.length === 2,
  g.map(x => x.name + x.items.length),
);
{
  const l = named([
      item('news', 'The meeting ends as Antonio Guterres of the council asks for calm in Cuba', { src: 'A' }),
      item('news', 'In Cuba the visit of Antonio Guterres brings some hope to people there', { src: 'B' }),
      item('news', 'Many people in Cuba wait while Antonio Guterres talks about the harbour', { src: 'C' }),
    ]),
    names = groups(l).map(x => x.name);
  check('first and last name are one name', names.includes('Antonio Guterres') && !names.some(x => /, /.test(x)), names);
}
check('a country in several sources is a link', g.find(x => x.name === 'Cuba')?.items.length === 3);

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
check('the big story leads', /Cuba/.test(a[0][1]), a[0]);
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
check('a launch in the future is planned, not confirmed', item('launches', 'Rocket', { at: now + 9e8 }).c === 4);

/* watch words */
const w = (t, ...words) => watched([item('news', t)], words, land).length;
check('a watch word is a whole word', !w('Agency warns of malicious mail', 'war', 'mali'));
check('its plural counts too', w('Drones over the harbour', 'drone') === 1);
check('a star takes longer words', w('New sanctions agreed', 'sanction*') === 1);
check('a word without letters matches nothing', !w('Anything', '!!!'));
check('a country matches its people', w('Russian forces move', 'Russia') === 1);

/* the built-in analyst */
const pile = named([
    ...news,
    quake('M 5.0, near Honshu, Japan', { mag: 5 }),
    quake('M 6.1, Tonga', { mag: 6.1 }),
    item('ooni', 'Gabon blocked social media', { kind: 'Censorship' }),
    item('news', 'Israeli jets shoot down drones', { src: 'A' }),
    item('news', 'US senate votes on a budget', { src: 'A' }),
    item('who', 'Cholera, Chad', { kind: 'Outbreak' }),
  ]),
  ask = (q, state = all()) =>
    analyst(q, { items: [...pile], state, off: new Set(), fresh: [], first: true, countries: land }) || { t: '' };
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
check('the economy is no outbreak', !r.items?.length && /Nothing collected mentions/.test(r.t), r);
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
const iso = t => new Date(t).toISOString();
let rows = Array.from({ length: 8 }, (_, i) => ({
    s: 'Paper ' + (i % 4),
    k: 'world',
    t: `Cuba talks go on, part ${i}`,
    d: '',
    u: 'https://news.test/' + i,
    at: iso(now - i * hour),
  })),
  stamp = iso(now - hour);
const file = (data, updated = stamp) => JSON.stringify({ updated, source: 'x', url: 'https://x.test/', data }),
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
    if (rel === 'data/news.json') return file(rows);
    if (rel === 'data/gdelt.json') return file({ kind: { 19: 'Armed fighting' }, rows: [] });
    if (rel === 'data/ooni.json') return file([]);
    if (rel === 'data/ransomware.json') return file([['Firm', 'Gang', 'DE', 'x', iso(now - hour), '']]);
    if (rel === 'data/volcanoes.json') return file([]);
  }),
  br = await browser();
let gdacsUp = false,
  quakesUp = true,
  answer = () => stream(sse(['## News\n', '1. **Reported** one\n2. **Reported** two']));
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
    'who.int': () => ({ value: [] }),
    'thespacedevs.com': () => ({ results: [] }),
    'api.anthropic.com': (u, q) => {
      if (q.method() === 'OPTIONS') return { status: 204, headers: { 'access-control-allow-methods': '*' } };
      sent.push(JSON.parse(q.postData()));
      return answer();
    },
  };
const parts = [];
parts.push(
  (async () => {
    const ctx = await context(br, { answers }),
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
    check('a failed source is named there', /Not compared.*Earthquakes/.test(t), t.slice(0, 400));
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
    check('the rhythm is the real one', /Every 6 hours/.test(await row('Events')) && /Every week/.test(await row('Volcanoes')));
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
    /For Claude: all \d+ items are sent to Anthropic with your key, about [\d,]+ tokens, roughly/.test(await mid.innerText()),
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
  await p.getByRole('button', { name: 'Ask', exact: true }).click();
  await p.waitForTimeout(300);
  check('a second question waits', sent.length === 1 && (await p.locator('.chat .msg').count()) === 0);
  free();
  await mid.locator('.brief ol li').nth(1).waitFor();
  check('a cut-off briefing says so', /Not complete.*cut off/.test(await mid.innerText()));
  check(
    'when and from what it was written stands above it',
    /Written by Claude on .* from all \d+ items/.test(await mid.innerText()),
  );
  await p.getByRole('tab', { name: 'Links' }).click();
  await p.getByRole('tab', { name: 'Overview' }).click();
  check('it still says so after a redraw', /Not complete/.test(await mid.innerText()));
  await p.reload();
  await p.getByRole('button', { name: /^Claude’s of/ }).click({ timeout: 20000 });
  check('and after a reload', /Not complete/.test(await mid.locator('.brief').innerText()));
  answer = () => stream(sse(['Nothing failed.']));
  await p.getByRole('button', { name: 'Is any source down?' }).click();
  await p.locator('.chat .bill').waitFor();
  check(
    'Claude is told the state of each source',
    /State of the sources:[\s\S]*Earthquakes, M 4\.5 and up \(USGS\): answered/.test(sent.at(-1).messages[0].content[0].text),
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
for (const [name, opts] of [
  ['phone', phone],
  ['tablet', { viewport: { width: 820, height: 1180 } }],
]) {
  const ctx = await context(br, { answers, ...opts }),
    { p } = await open(ctx, srv.base, '#/fusion');
  await p.waitForFunction(() => /Checked/.test(document.body.innerText), null, { timeout: 20000 });
  check(`nothing sticks out on a ${name}`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await ctx.close();
}
await br.close();
srv.close();
done();
