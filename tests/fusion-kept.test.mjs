// Fusion Center: what it keeps between visits, one report in two lists, alerts on every screen, saving to a case, and the list of sources.
import { serve, browser, context, open, checks, phone, together, SLOW } from './lib.mjs';
import { sse, stream } from './stream.mjs';
import { newsItems } from '../scripts/news.mjs';
import { NAMES, rhythm, rowsOf } from '../js/fusion/copies.js';
import { SRC, digest, mergeSame, saidBy, sureOf } from '../js/fusion/read.js';
import { origin } from '../js/fusion/origin.js';
const { check, done } = checks('fusion-kept'),
  now = Date.now(),
  hour = 36e5,
  iso = t => new Date(t).toISOString();

/* ---- one report in two lists ---- */
const mers = 'Middle East respiratory syndrome (MERS) - China',
  item = (feed, title, src, at, more = {}) => ({ feed, title, src, at, cc: [], c: 2, links: [], ...more });
{
  const who = item('who', mers, 'WHO', now - 30 * hour),
    before = item('who', 'Middle East respiratory syndrome (MERS) – China', 'WHO', now - 290 * hour),
    passed = item('aid', mers, 'WHO', now - 20 * hour, { outlet: 'ReliefWeb', via: 'ReliefWeb' }),
    one = item('news', 'Storm hits the coast of Madagascar', 'Paper A', now - 5 * hour),
    two = item('news', 'Storm hits the coast of Madagascar', 'Paper B', now - 4 * hour),
    daily = [0, 24].map(t => item('news', 'The war in pictures today', 'Paper A', now - t * hour)),
    l = mergeSame([passed, before, who, two, one, ...daily]);
  check('a notice that is passed on counts once, as the one of its author', l.includes(who) && !l.includes(passed), l);
  check('and an earlier notice stays a notice of its own', l.includes(before));
  check('who passed it on is said', saidBy(who) === 'WHO, passed on by ReliefWeb', saidBy(who));
  check('one agency report in two papers counts once', l.includes(one) && !l.includes(two), l);
  check('and both are named', saidBy(one) === 'Paper A, the same text in Paper B', saidBy(one));
  check(
    'a title that returns every day is a new text each time',
    daily.every(x => l.includes(x)),
  );
}
{
  // what the builder takes out of ReliefWeb's feed, and how the page reads it
  const xml = `<rss><item><title>${mers}</title><link>https://reliefweb.test/mers</link><pubDate>${new Date(now - hour).toUTCString()}</pubDate>
    <description>&lt;div class="tag country"&gt;Country: China&lt;/div&gt; &lt;div class="tag source"&gt;Source: World Health Organization&lt;/div&gt;
    &lt;p&gt;Please refer to the attached file.&lt;/p&gt;&lt;p&gt;Since the last notice there is more &amp;amp; better news.&lt;/p&gt;</description></item></rss>`,
    [x] = newsItems(xml, 'ReliefWeb', 'aid');
  check(
    'the builder notes who wrote what ReliefWeb passes on',
    String(x.by) === 'World Health Organization' &&
      String(x.c) === 'China' &&
      /^Since the last notice there is more & better/.test(x.d),
    x,
  );
  const o = origin(x),
    old = origin({ s: 'ReliefWeb', d: 'Country: China Source: World Health Organization Since the last notice' });
  check('the page counts it as the WHO', o.source === 'WHO' && o.via === 'ReliefWeb' && o.outlet === 'ReliefWeb', o);
  check('also in copies made before that was noted', old.source === 'WHO' && old.text === 'Since the last notice', old);
  check('two lists of one newsroom are one source', origin({ s: 'UN humanitarian news', d: '' }).source === 'UN News');
}
{
  const state = Object.fromEntries(SRC.map(s => [s[0], { n: 1, at: now }]));
  state.gdelt = { n: 80, all: 365, at: now };
  const t = digest([], state, new Set(), () => false).text;
  check(
    'Claude is told that 80 of 365 press reports are used',
    /answered, 80 items, the 80 most written about, of 365\./.test(t),
    t,
  );
  check(
    'a launch that has flown is confirmed',
    sureOf({ feed: 'launches', at: now - hour, status: 'Launch Successful' }, 2) === 3,
  );
}

/* ---- the list of copies ---- */
check('no two copies have the same name', new Set(Object.values(NAMES)).size === Object.keys(NAMES).length);
{
  const e = { source: 'X', url: 'https://x.test/', ok: true, updated: iso(now), every: 24 },
    l = rowsOf({
      cities: e,
      ports: { ...e, ok: false, error: 'No answer' },
      airports: { ...e, updated: iso(now - 99 * hour) },
      alprgrid: { ...e, after: 'alpr' },
    });
  check('those in trouble come first', l.map(r => r.id).join() === 'ports,airports,cities', l);
  check('the rhythm is said in words', rhythm({ every: 8760 }) === 'every year' && rhythm({ every: 6 }) === 'every 6 hours');
}

check(
  'a new one without a name stands under its supplier',
  rowsOf({ x: { source: 'Some office', ok: true, updated: iso(now) } })[0].name === 'Some office',
);

/* ---- the screen ---- */
const paper = (t, at = now - hour, more = {}) => ({
    s: 'Paper 1',
    k: 'world',
    t,
    d: '',
    u: 'https://news.test/' + t.length + t.slice(0, 9),
    at: iso(at),
    ...more,
  }),
  press = (n, from = 0) =>
    Array.from({ length: n }, (_, i) => [
      19,
      `Place ${from + i}, Ukraine`,
      49 + i / 100,
      36,
      900 - i,
      iso(now - 4 * hour)
        .replace(/\D/g, '')
        .slice(0, 14), // as GDELT writes it
      `https://paper.test/${from + i}`,
      'A',
      'B',
      0,
    ]);
/** A site whose copies can be changed, and the answers of the live sources. */
async function site(data = {}) {
  const S = {
      updated: iso(now - hour / 2),
      news: [paper('Ferry sinks near Zanzibar in heavy weather'), paper('Talks about grain in Geneva end early', now - 3 * hour)],
      gdelt: press(100),
      whoUp: true,
      coming: [], // rocket launches that lie ahead
      sent: [],
      ...data,
    },
    file = (d, more) => JSON.stringify({ updated: S.updated, source: 'x', url: 'https://x.test/', ...more, data: d }),
    entry = (source, more) => ({
      updated: S.updated,
      source,
      url: 'https://x.test/',
      group: 'fast',
      every: 1,
      count: 1,
      ok: true,
      ...more,
    });
  const srv = await serve(rel => {
    if (rel === 'data/manifest.json')
      return JSON.stringify({
        news: entry('News feeds'),
        gdelt: entry('GDELT'),
        ooni: entry('OONI'),
        ransomware: entry('ransomware.live', { ok: false, error: 'Time-out', since: iso(now - 5 * hour) }),
        volcanoes: entry('Smithsonian', { every: 168 }),
        cams: entry(Array.from({ length: 37 }, (_, i) => `Road office ${i + 1}`).join(', '), { every: 24 }),
        alpr: entry('OpenStreetMap', { every: 24 }),
        alprgrid: entry('OpenStreetMap', { every: 24, after: 'alpr' }),
      });
    if (rel === 'data/news.json') return file(S.news, { from: { 'Paper 1': iso(now - 100 * hour) } });
    if (rel === 'data/gdelt.json') return file({ kind: { 19: 'Armed fighting' }, rows: S.gdelt });
    if (rel === 'data/ooni.json') return file([]);
    if (rel === 'data/ransomware.json')
      return file([
        ['Example Motors', 'Gang', 'DE', 'Cars', iso(now - hour), 'example.com'],
        ['Ex***le', 'Gang', 'DE', '', iso(now - 2 * hour), ''],
      ]);
    if (rel === 'data/volcanoes.json') return file([]);
  });
  const answers = {
    'gdacs.org': () => ({ features: [] }),
    'earthquake.usgs.gov': () => ({
      features: [
        {
          id: 'q1',
          properties: { mag: 5.1, place: 'Fiji region', time: now - 2 * hour },
          geometry: { type: 'Point', coordinates: [178, -18, 10] },
        },
      ],
    }),
    'gatech.edu': () => ({ data: [] }),
    'who.int': () => (S.whoUp ? { value: [] } : null),
    'thespacedevs.com': u => ({
      results: /previous/.test(u)
        ? []
        : S.coming.map((t, i) => ({
            id: 'l' + i,
            name: `Falcon 9 | Test ${i}`,
            net: iso(t),
            status: { name: 'Go for Launch' },
            pad: { latitude: 28.6, longitude: -80.6, name: 'Pad', location: { name: 'Cape Canaveral SFS, FL, USA' } },
            launch_service_provider: { name: 'X' },
          })),
    }),
    'api.anthropic.com': (u, q) => {
      if (q.method() === 'OPTIONS') return { status: 204, headers: { 'access-control-allow-methods': '*' } };
      S.sent.push(JSON.parse(q.postData()));
      return stream(sse(['- **Reported:** the ferry (Paper 1).']));
    },
  };
  return { S, srv, answers };
}
const read = p =>
    p.waitForFunction(() => /Checked/.test(document.body.innerText) && !document.querySelector('.fus .hot:disabled')),
  later = (p, hours) =>
    p.evaluate(h => {
      const s = JSON.parse(localStorage['hb.fus.seen']);
      s.last -= h * 36e5;
      localStorage['hb.fus.seen'] = JSON.stringify(s);
    }, hours),
  tab = (p, n) => p.getByRole('tab', { name: n, exact: true }).click(),
  br = await browser({ maps: true }),
  stops = [];
const start = async (opts = {}, hash = '#/fusion', data) => {
  const { S, srv, answers } = await site(data),
    ctx = await context(br, { answers, ...opts });
  stops.push(() => srv.close());
  return { S, ctx, ...(await open(ctx, srv.base, hash)) };
};
await together(
  [
    async () => {
      // visits: copies that are two days old, then a source without an answer
      const { S, ctx, p, errs } = await start({}, '#/fusion/new', { updated: iso(now - 48 * hour) }),
        mid = p.locator('.stack.first');
      await read(p);
      await mid.getByText('This is your first visit').waitFor();
      let t = await mid.innerText();
      check('a first visit says nothing about what was not compared', !/ompared|no answer/.test(t), t);
      await later(p, 5);
      S.whoUp = false;
      // a place that moves from 81 to 79 has been there all the time; only what was in no list is new
      S.gdelt = [...press(1, 500), ...S.gdelt.slice(85), ...S.gdelt.slice(0, 85)];
      await p.reload();
      await read(p);
      await mid.getByText('when you were last here').waitFor();
      t = await mid.innerText();
      check(
        'later the old copies are named as old, with their age',
        /older copy, because there is no newer one: World news \(2 days ago\)/.test(t),
        t,
      );
      check('and not as unanswered', !/no answer: [^.]*World news/.test(t), t);
      check(
        'a report that only moved up is not new',
        /1 new item since/.test(t) && /Place 500/.test(t) && !/Place 9\d/.test(t),
        t,
      );
      await p.getByText('These are the 80 most written about, of 101.').waitFor();
      check('the list of sources says how many it leaves out', true);
      check('no page errors while comparing', !errs.length, errs);
      await ctx.close();
    },
    async () => {
      // saving, looking up and opening
      const bad = { ...paper('Bridge in Zanzibar is closed'), u: 'javascript:alert(1)' },
        { ctx, p, errs } = await start({}, '#/fusion', {
          news: [
            paper('Ferry sinks near Zanzibar in heavy weather'),
            bad,
            { ...paper(mers), s: 'ReliefWeb', k: 'aid', by: ['World Health Organization'], c: ['China'] },
          ],
        }),
        mid = p.locator('.stack.first'),
        row = t => mid.locator('.entry', { hasText: t });
      await read(p);
      check(
        'what ReliefWeb passes on is named after its author',
        /WHO, passed on by ReliefWeb/.test(await row(mers).innerText()),
        await row(mers).innerText(),
      );
      await p.getByRole('button', { name: 'Save to case: Ferry sinks near Zanzibar' }).click();
      await row('Ferry sinks').getByText('Saved').waitFor();
      const kept = await p.evaluate(async () => {
        const { state } = await import('./js/inv/model.js'),
          M = await import('./js/inv/model.js');
        return [state.ok, M.M.c.nodes.map(n => ({ label: n.label, kind: n.kind, url: n.url, facts: n.facts, by: n.by }))];
      });
      check(
        'a headline goes into the case with its link, time and source',
        kept[1].length === 1 &&
          /Ferry sinks/.test(kept[1][0].label) &&
          /news\.test/.test(kept[1][0].url) &&
          kept[1][0].facts.Date &&
          /Paper 1/.test(JSON.stringify(kept[1][0])),
        kept,
      );
      await p.evaluate(() => {
        window.OPENED = [];
        window.open = (...a) => void window.OPENED.push(a[0]);
      });
      await p.getByLabel('Word, name or country to watch for').fill('Zanzibar');
      await p.getByRole('button', { name: 'Watch', exact: true }).click();
      await tab(p, 'Alerts');
      await mid.locator('tr.pick', { hasText: 'Bridge in Zanzibar' }).click();
      await mid.locator('tr.pick', { hasText: 'Ferry sinks' }).click();
      const opened = await p.evaluate(() => window.OPENED);
      check(
        'an alert opens its page, but no address that is a program',
        opened.length === 1 && /news\.test/.test(opened[0]),
        opened,
      );
      await mid
        .locator('tr', { hasText: 'Ferry sinks' })
        .getByRole('button', { name: /^Save to case/ })
        .click();
      await mid.locator('tr', { hasText: 'Ferry sinks' }).getByText('Saved').waitFor();
      check('a button in a row does not open the row', (await p.evaluate(() => window.OPENED.length)) === 1);
      await tab(p, 'Overview');
      check(
        'a name that the gang hides is not offered for a look-up',
        (await row('Ex***le')
          .getByRole('button', { name: /^Look up/ })
          .count()) === 0,
      );
      await row('Example Motors').getByRole('button', { name: 'Look up the company' }).click();
      await p.waitForFunction(() => location.hash === '#/investigate/corporate');
      await p.waitForFunction(() => [...document.querySelectorAll('input')].some(i => i.value === 'Example Motors'));
      check('the name of a victim goes straight into the lookups', true);
      check('no page errors while saving', !errs.length, errs);
      await ctx.close();
    },
    async () => {
      // briefings and the conversation stay
      const { S, ctx, p, errs } = await start({}, '#/fusion', { coming: [20, 50, 90].map(h => now + h * hour) }),
        mid = p.locator('.stack.first'),
        chat = p.locator('.chat'),
        /** Each list of briefings on the screen: [open, its arrow shows up], once every arrow has turned as it should or after a while. */
        arrows = async () => {
          const way = wait => {
            const l = [...document.querySelectorAll('.stack.first details.grp')]
              .filter(d => !d.hidden && d.checkVisibility() && /briefings|\d\d:\d\d/.test(d.firstChild.textContent))
              .map(d => [d.open, new DOMMatrix(getComputedStyle(d.firstChild, '::after').transform).a < 0]);
            return !wait || l.every(x => x[0] === x[1]) ? l : null;
          };
          await p.waitForFunction(way, true, { timeout: 5000 * SLOW }).catch(() => {});
          return p.evaluate(way, false);
        };
      await p.evaluate(() => {
        localStorage['hb.fus.brief'] = JSON.stringify({
          text: 'The first briefing of all.',
          at: Date.now() - 60 * 36e5,
          used: 5,
          all: 9,
        });
        sessionStorage['hb.key.claude'] = 'sk-ant-made-up';
      });
      await p.reload();
      await read(p);
      const old = mid.locator('details', { hasText: /^Earlier briefings, 1/ });
      await old.locator('summary').first().click();
      let ways = await arrows();
      check('a closed briefing in the open list has the arrow of a closed one', ways + '' === 'true,true,false,false', ways);
      await old.locator('details summary').click();
      ways = await arrows();
      check('and that of an open one once it is open', ways + '' === 'true,true,true,true', ways);
      await old.getByRole('button', { name: 'Delete' }).waitFor();
      check(
        'a briefing of days ago is still there',
        /The first briefing of all/.test(await old.innerText()),
        await old.innerText(),
      );
      await p.getByRole('button', { name: /^Write it with Claude/ }).click();
      await mid.locator('.brief .bill').waitFor();
      const since = mid.getByText(/^Written by Claude on/),
        fresh = await since.innerText();
      check(
        'right after it is written nothing has come in since, also when launches lie ahead',
        /from all \d+ items collected until then\. Check/.test(fresh) &&
          (await p.evaluate(() => JSON.parse(localStorage['hb.fus.seen']).known.launches.length)) === 3,
        fresh,
      );
      // a headline of this morning that only arrives now
      S.news = [...S.news, paper('Bridge closed in Bergen after a landslide', now - 6 * hour)];
      S.updated = iso(now);
      await p.getByRole('button', { name: 'Check now' }).click();
      await mid.getByText(/1 new item has come in since\./).waitFor();
      check('what arrives later counts, whatever its own date', true);
      await p.reload();
      await read(p);
      await mid.getByRole('button', { name: /^Claude’s of/ }).click();
      check('and still after a reload', /1 new item has come in since\./.test(await since.innerText()), await since.innerText());
      await p.evaluate(() => {
        const l = JSON.parse(localStorage['hb.fus.briefs']);
        l[0].at -= 13 * 36e5;
        localStorage['hb.fus.briefs'] = JSON.stringify(l);
      });
      await p.getByLabel('Ask the analyst').fill('What happened in Zanzibar?');
      await p.getByRole('button', { name: 'Ask', exact: true }).click();
      await chat.getByRole('button', { name: /^Ask Claude/ }).click();
      await chat.locator('.bill').waitFor();
      await p.reload();
      await read(p);
      await mid.getByText('Earlier briefings, 2').click();
      const two = mid.locator('details details');
      await two.first().locator('summary').click();
      await two.first().getByRole('button', { name: 'Delete' }).waitFor();
      check('the newest stands first', /the ferry/.test(await two.first().innerText()), await two.first().innerText());
      await two.first().getByRole('button', { name: 'Save to case' }).click();
      await two.first().getByText('Saved').waitFor();
      const note = await p.evaluate(async () =>
        (await import('./js/inv/model.js')).M.c.nodes.map(n => [n.kind, n.label, n.note]),
      );
      check('a briefing goes into the case as a note', note[0]?.[0] === 'note' && /the ferry/.test(note[0][2]), note);
      await two.first().getByRole('button', { name: 'Delete' }).click();
      await mid.getByText('Earlier briefings, 1').waitFor();
      await p.locator('#toasts').getByRole('button', { name: 'Undo' }).last().click();
      await mid.getByText('Earlier briefings, 2').waitFor();
      check('one can be deleted, and that can be undone', true);
      let t = await chat.innerText();
      check(
        'the conversation is there after a reload, with the answer of Claude',
        /What happened in Zanzibar\?[\s\S]*Ferry sinks[\s\S]*the ferry \(Paper 1\)[\s\S]*By Claude/.test(t),
        t,
      );
      await p.getByRole('button', { name: 'New conversation' }).click();
      check('a new conversation begins empty', (await chat.innerText()) === '');
      await p.locator('#toasts').getByRole('button', { name: 'Undo' }).last().click();
      check('and the last one can be had back', /Zanzibar/.test(await chat.innerText()));
      await p.getByRole('button', { name: 'New conversation' }).click();
      await p.reload();
      await read(p);
      t = await chat.innerText();
      check('once it is gone it stays away', t === '', t);
      check('no page errors with what was kept', !errs.length, errs);
      await ctx.close();
    },
    async () => {
      // watch words on another screen
      const { S, ctx, p, errs } = await start(),
        button = p.locator('.nav.areas a.fusion');
      await read(p);
      await p.getByLabel('Word, name or country to watch for').fill('Zanzibar');
      await p.getByRole('button', { name: 'Watch', exact: true }).click();
      check(
        'what matches a new word at once is no news',
        (await button.innerText()) === 'Fusion Center',
        await button.innerText(),
      );
      await p.goto(p.url().replace(/#.*/, '#/investigate'));
      await p.locator('.caseid').waitFor();
      S.news = [paper('Second ferry in trouble off Zanzibar', now), ...S.news];
      S.updated = iso(now + 1000);
      // the last look was a while ago, and the page has been open for half a minute
      await p.evaluate(() => {
        const t = JSON.parse(localStorage['hb.fus.told']);
        localStorage['hb.fus.told'] = JSON.stringify({ ...t, at: t.at - 16 * 6e4 });
      });
      await p.reload();
      await p.locator('#toasts').getByText('1 new alert for your watch words').waitFor({ timeout: 90000 });
      check('a match is told on another screen', true);
      check(
        'and counted on the button',
        /Fusion Center\s*1$/.test(await button.innerText()) &&
          (await button.getAttribute('aria-label')) === 'Fusion Center, 1 new alert',
        await button.innerText(),
      );
      await p.locator('#toasts').getByRole('button', { name: 'Show' }).click();
      await p.locator('tr', { hasText: 'Second ferry' }).waitFor();
      check(
        'its button leads to the list, where it is marked',
        /New/.test(await p.locator('tr', { hasText: 'Second ferry' }).innerText()),
      );
      await p.waitForFunction(() => !document.querySelector('.nav .count'));
      check('once seen it is counted no more', (await button.getAttribute('aria-label')) === null);
      const news = await p.evaluate(async () => {
        const { note } = await import(new URL('js/fusion/watch.js', document.baseURI)),
          t = Date.now(),
          l = [
            { id0: 'seen', at: t - 9 * 36e5 },
            { id0: 'since', at: t - 36e5 },
            { id0: 'ahead', at: t + 50 * 36e5 },
          ];
        localStorage['hb.fus.seen'] = JSON.stringify({ ...JSON.parse(localStorage['hb.fus.seen'] || '{}'), last: t - 5 * 36e5 });
        delete localStorage['hb.fus.told'];
        const first = note(l).map(x => x.id0);
        return [first, note([...l, { id0: 'later', at: t + 60 * 36e5 }]).map(x => x.id0)];
      });
      check(
        'the first look tells what came since the last visit, not launches that lie ahead; one that is new later is told',
        JSON.stringify(news) === '[["since"],["later"]]',
        news,
      );
      check('no page errors with the watch', !errs.length, errs);
      await ctx.close();
    },
    async () => {
      // a phone: states first, one line of numbers, and the map that says what was opened
      const { ctx, p, errs } = await start(phone),
        boxes = sel => p.evaluate(s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect().toJSON()), sel);
      await read(p);
      await p.locator('.mini button').first().waitFor();
      let l = await boxes('.mini button');
      check(
        'the numbers stand in one line',
        l.length === 6 && l.every(b => b.top === l[0].top && b.right <= 390 && b.height >= 40),
        l,
      );
      l = await boxes('.entry .btn');
      check(
        'the buttons beside the items are large enough for a finger',
        l.length > 3 && l.every(b => b.height >= 40 && b.width >= 40),
        l,
      );
      await p.evaluate(() => (location.hash = '#/fusion/src'));
      await p.getByText('Copies made on a schedule').waitFor();
      const copies = p.locator('.states').last().locator('li'),
        names = await copies.locator('b').allInnerTexts();
      check('the copy in trouble stands first, under a plain name', names[0] === 'Ransomware claims, the newest', names);
      check(
        'no supplier stands there twice without a word on why',
        names.filter(n => /plate/.test(n)).length === 1 && new Set(names).size === names.length,
        names,
      );
      l = await boxes('.states .tag');
      check('each state is on the screen, in front of the name', l.length > 6 && l.every(b => b.left < 40 && b.right <= 390), l);
      const cams = await copies.filter({ hasText: 'Cameras of cities' }).innerText();
      check(
        'a long list of suppliers is folded up',
        /From Road office 1, Road office 2 and 35 more/.test(cams) && !/Road office 9/.test(cams),
        cams,
      );
      check(
        'the open tab is in sight',
        (await boxes('[role=tab][aria-selected=true]')).every(b => b.left >= 0 && b.right <= 390),
      );
      check('nothing sticks out', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await p.setViewportSize({ width: 844, height: 390 });
      await tab(p, 'Overview');
      await p.evaluate(() => (document.querySelector('.fus .desk').scrollTop = 0));
      l = await boxes('.judge li:first-child');
      check('held sideways the first sentence of the assessment is on the first screen', l[0].bottom < 390, l);
      await p.setViewportSize(phone.viewport);
      const quake = p.locator('.entry', { hasText: 'Fiji' });
      // the list is drawn anew when the phone is turned, so this looks for the line until it stands in the middle
      await p.waitForFunction(() => {
        const e = [...document.querySelectorAll('.entry')].find(e => /Fiji/.test(e.textContent)),
          r = e?.getBoundingClientRect();
        if (r && r.top > 200 && r.bottom < innerHeight - 100) return true;
        e?.scrollIntoView({ block: 'center' });
        return false;
      });
      const at = await p.evaluate(() => document.querySelector('.fus .desk').scrollTop);
      await quake.locator('button.item').click();
      const card = p.locator('.seltitle');
      await card.waitFor();
      check(
        'the map says what was opened',
        /Fiji region/.test(await card.innerText()) && (await card.boundingBox()).y < 660,
        await card.innerText(),
      );
      await p.getByRole('button', { name: 'Back to the Fusion Center' }).click();
      await quake.waitFor();
      await p.waitForFunction(at => Math.abs(document.querySelector('.fus .desk').scrollTop - at) < 60, at);
      check('and leads back to where one was', true);
      check('no page errors on a phone', !errs.length, errs);
      await ctx.close();
    },
  ],
  e => check('it runs to the end', false, String(e.stack || e)),
);
for (const f of stops) f();
await br.close();
done();
