// The case desk: questions answered by counting, timeline, report, watched items, collections, search and history.
import { serve, browser, context, open, checks, phone } from './lib.mjs';
const { check, done } = checks('desk-case'),
  { base, close } = await serve(),
  br = await browser();
const start = async (opts, hash = '#/investigate/graph') => {
  const ctx = await context(br, opts),
    { p, errs } = await open(ctx, base, hash);
  await p.waitForSelector('textarea', { timeout: 20000 });
  return { ctx, p, errs };
};
const tab = async (p, name) => {
  await p.evaluate(() => {
    location.hash = '#/investigate/case';
  });
  await p.click(`.casetab [role=tab]:text-is("${name}")`);
  await p.waitForTimeout(250);
};
const small = p =>
  p.evaluate(async () => {
    const G = await import('./js/inv/model.js');
    const acme = G.add('org', 'Acme', {
        facts: { Founded: '2009-03-05', Stars: '2019', Country: 'Norway' },
        by: 'GLEIF',
        url: 'https://gleif.example/1',
      }),
      bank = G.add('org', 'Acme Bank', { by: 'Wikidata' }),
      ann = G.add('person', 'Ann Example', { by: 'Wikidata' }),
      list = G.add('list', 'OFAC SDN list', { by: 'OFAC' }),
      far = G.add('person', 'Someone Else', { by: 'You' });
    G.putFact(acme, 'Country', 'Sweden', 'Wikidata');
    G.connect(acme, ann, 'has director', { c: 3, by: 'GLEIF', about: { From: '2015-01-02' } });
    G.connect(ann, list, 'shares a name on', { c: 1, by: 'OFAC' });
    G.connect(acme, bank, 'may bank with', { c: 2, by: 'Wikidata' });
    G.connect(acme, far, 'met');
    G.M.c.name = 'Case one';
    G.changed();
    G.pick([]);
  });

await Promise.all([
  /* questions */
  (async () => {
    const { ctx, p, errs } = await start();
    await small(p);
    const ask = q => p.evaluate(async q => (await import('./js/inv/questions.js')).plain(q), q);
    let a = await ask('How many companies are there?');
    check('counting a kind by the word people use', /^2 items/.test(a?.t), a);
    a = await ask('how many people are linked to Acme?');
    check('counting a kind around one item', /^2 items.*linked to Acme\./.test(a?.t), a);
    a = await ask('How many links are there?');
    check('counting links is not counting items', /^4 links: 2 certain, 1 likely, 1 /.test(a?.t), a);
    a = await ask('How are Acme and OFAC SDN list connected?');
    check('a chain of links says where it is weak', /^2 steps/.test(a?.t) && /shared name/.test(a.t), a);
    a = await ask('What is known about Acme Bank?');
    check('“Acme” inside “Acme Bank” is not a second item', /^Acme Bank/.test(a?.t), a);
    a = await ask('What is Acme?');
    check('what is known names its sources', /GLEIF/.test(a?.t) && /Sweden/.test(a.t) && /Norway/.test(a.t), a);
    check('a question that needs thought is not guessed at', (await ask('Is this a fraud?')) === null);
    await p.fill('.ask input', 'who is most linked?');
    await p.click('.ask button:text-is("Ask")');
    await p.waitForTimeout(200);
    const r = await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.qa[0]);
    check('an answer is kept with who gave it', r.by === 'Highbrow' && /1\. Acme/.test(r.a), r);
    // large cases say what is not read
    const cut = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { brief, briefCut } = await import('./js/inv/questions.js');
      for (let i = 0; i < 800; i++) G.add('topic', 'filler ' + i);
      G.changed();
      const b = JSON.parse(brief());
      return { said: briefCut(), in: b.incomplete, first: b.items[0].name, sure: b.links.map(l => l.sure) };
    });
    check(
      'a large case says that only part of it is read, the most linked first',
      /700/.test(cut.said) && cut.in && cut.first === 'Acme',
      cut,
    );
    check('certainty goes along with the links', cut.sure.includes('certain') && cut.sure.includes('name match only'), cut.sure);
    check('questions without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* questions for Claude: the answer goes to the case it was asked in */
  (async () => {
    let sent = '';
    const say = (type, more) => `event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`;
    const { ctx, p, errs } = await start({
      answers: {
        'api.anthropic.com': async (u, req) => {
          sent = req.postData();
          await new Promise(r => setTimeout(r, 700));
          return {
            status: 200,
            contentType: 'text/event-stream',
            body:
              say('message_start', {
                message: {
                  id: 'm',
                  type: 'message',
                  role: 'assistant',
                  model: 'x',
                  content: [],
                  usage: { input_tokens: 5, output_tokens: 0 },
                },
              }) +
              say('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) +
              say('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Nothing points to it.' } }) +
              say('content_block_stop', { index: 0 }) +
              say('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }) +
              say('message_stop', {}),
          };
        },
      },
    });
    await small(p);
    const id = await p.evaluate(async () => {
      (await import('./js/core/store.js')).secret.set('claude', 'sk-ant-test');
      return (await import('./js/inv/model.js')).M.c.id;
    });
    await p.fill('.ask input', 'Is this a fraud?');
    await p.click('.ask button:text-is("Ask")');
    const ask = p.getByRole('button', { name: /^Ask Claude, (about \$\d|less than)/ });
    await ask.waitFor();
    check('a question that costs something says what, and is not sent before that', !sent, sent.slice(0, 200));
    await ask.click();
    await p.waitForTimeout(200);
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      await G.fresh();
    });
    await p.waitForTimeout(1500);
    const r = await p.evaluate(async id => {
      const G = await import('./js/inv/model.js');
      await G.flush();
      return { now: G.M.c.qa.length, old: (await (await import('./js/core/store.js')).idb.get('cases', id)).qa[0] };
    }, id);
    check('Claude is told how sure each link is', /name match only/.test(sent), sent.slice(0, 200));
    check(
      'an answer by Claude lands in the case it was asked in',
      r.now === 0 && r.old?.by === 'Claude' && /Nothing points to it/.test(r.old.a),
      r,
    );
    check('asking Claude without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* timeline */
  (async () => {
    const { ctx, p, errs } = await start();
    await small(p);
    await tab(p, 'Timeline');
    let t = await p.innerText('.caseout');
    check(
      'timeline: dates of items and of links, and no number that only looks like a year',
      /founded/.test(t) && /2015-01-02/.test(t) && !/stars/i.test(t),
      t,
    );
    const add = async (d, w) => {
      await p.fill('.caseout form input[aria-label="Date"]', d);
      await p.fill('.caseout form input[aria-label="What happened"]', w);
      await p.click('.caseout form button:text-is("Add event")');
      await p.waitForTimeout(250);
    };
    await add('03/04/2020', 'Unclear');
    check(
      'timeline: a date that can be read two ways is not guessed',
      /cannot be told apart/.test(await p.innerText('.caseout')),
    );
    await add('2020', 'Meeting');
    await add('2021-05', 'Meeting');
    const n = await p.evaluate(async () =>
      (await import('./js/inv/model.js')).M.c.nodes.filter(n => n.kind === 'event').map(n => n.facts.Date),
    );
    check('timeline: two events of the same name on different dates stay two', n.sort().join() === '2020,2021-05', n);
    await p.click('button[aria-label="Edit Meeting"]');
    await p.locator('.caseout .list form input[aria-label="What happened"]').fill('First meeting');
    await p.click('.caseout .list form button:text-is("Save")');
    await p.waitForTimeout(250);
    await p.locator('button[aria-label="Delete Meeting"]').first().click();
    await p.waitForTimeout(250);
    t = await p.innerText('.caseout');
    check('timeline: an event can be changed and deleted', /First meeting/.test(t) && !/^Meeting$/m.test(t), t);
    await p.click('.caseout button:has-text("Undo")');
    await p.waitForTimeout(250);
    check('timeline: and a deletion undone', /^Meeting$/m.test(await p.innerText('.caseout')));
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      for (let i = 0; i < 300; i++) G.add('event', 'Event ' + i, { facts: { Date: `19${10 + (i % 80)}-01-01` }, by: 'x' });
      G.changed();
    });
    await p.waitForTimeout(400);
    check('timeline: a long one says how much is shown', /250 of 30\d shown/.test(await p.innerText('.caseout')));
    check('timeline without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* report */
  (async () => {
    const { ctx, p, errs } = await start();
    await small(p);
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { idb } = await import('./js/core/store.js');
      G.M.c.summary = 'What we know.';
      G.putFact(G.find('person', 'Someone Else'), 'Employees', '12', 'GLEIF');
      G.M.c.targets = [G.find('org', 'Acme').id];
      G.find('org', 'Acme').miss = { icij: { t: Date.now(), error: 'The source has a fault right now (503).' } };
      G.log('Offshore Leaks for Acme did not work', true);
      G.log('Company register for Acme: 1 result');
      G.answer('Who is linked?', 'Acme', 'Claude');
      for (let i = 0; i < 40; i++) G.add('topic', 'Filler ' + i, { by: 'x' });
      G.add('topic', 'Put away').hide = true;
      G.changed();
      await idb.put('files', {
        id: 'f1',
        case: G.M.c.id,
        name: 'proof.txt',
        type: 'text/plain',
        size: 3,
        sha: 'ba7816bf8f01cfea',
        at: 1e12,
        note: '',
        blob: new Blob(['abc']),
      });
      await G.flush();
    });
    await tab(p, 'Report');
    const all = await p.innerText('.report');
    const cell = l => p.locator('.report tr', { hasText: l }).first().innerText();
    check(
      'report: each item names the sources it comes from',
      /GLEIF/.test(await cell('Founded: 5 Mar 2009')) && !/\bYou\b/.test(await cell('Founded: 5 Mar 2009')),
      await cell('Founded: 5 Mar 2009'),
    );
    check(
      'report: answers that differ name who gave them',
      /Sweden/.test(await cell('Founded: 5 Mar 2009')) && /Wikidata/.test(await cell('Founded: 5 Mar 2009')),
    );
    const heads = await p.locator('.report h2').allInnerTexts();
    for (const h of [
      'Links a source states as certain',
      'Likely links',
      'Name matches only',
      'Links you drew yourself',
      'Timeline',
      'Watched items',
      'Questions and answers',
      'Evidence',
      'What could not be checked',
      'History',
      'Sources',
    ])
      check('report has the section: ' + h, heads.includes(h), heads);
    check('report: a name match stands under its own heading, with a warning', /proves nothing by itself/.test(all));
    check(
      'report: what a source said about an item you typed is not credited to you',
      /Employees: 12 \(GLEIF\)/.test(await cell('Employees: 12')) && /You, GLEIF/.test(await cell('Employees: 12')),
      await cell('Employees: 12'),
    );
    check('report: hidden items are said to be left out', /1 item is hidden/.test(all) && !/Put away/.test(all));
    check('report: fingerprints and who wrote an answer', /ba7816bf8f01cfea/.test(all) && /Written by Claude/.test(all));
    check('report: everything means everything', /Filler 39/.test(all));
    await p.selectOption('select[aria-label="Length of the report"]', 'main');
    await p.waitForTimeout(300);
    const main = await p.innerText('.report');
    check(
      'report: the short one says what is missing',
      /30 of 44 items/.test(main) &&
        /1 item is left out here, because it only shares a name/.test(main) &&
        /history are left out/.test(main) &&
        !/Filler 39/.test(main),
      main.slice(0, 900),
    );
    await p.emulateMedia({ media: 'print' });
    const paper = await p.evaluate(() => {
      const s = getComputedStyle(document.querySelector('.report')),
        seen = e => e && e.offsetParent !== null;
      return {
        color: s.color,
        bar: seen(document.querySelector('.subbar')) || seen(document.querySelector('.casetab > .tabs')),
        tools: seen(document.querySelector('.noprint')),
        h: document.querySelector('.report').scrollHeight,
        page: document.documentElement.scrollHeight,
      };
    });
    check('report on paper: only the report, all of it', !paper.bar && !paper.tools && paper.page >= paper.h, paper);
    await p.emulateMedia({ media: 'screen' });
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('button:text-is("Download page")')]);
    const page = await (await import('node:fs/promises')).readFile(await d.path(), 'utf8');
    check('report as a page of its own', /<meta charset="utf-8">/.test(page) && /Case one/.test(page) && !/<script/i.test(page));
    check('report without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* watched items */
  (async () => {
    let ip = '192.0.2.1',
      down = false;
    const dns = () => (down ? { status: 503, body: 'x' } : { Status: 0, Answer: [{ type: 1, data: ip }] });
    const { ctx, p, errs } = await start({ answers: { 'dns.google': dns, 'cloudflare-dns.com': dns } });
    const check1 = () =>
      p.evaluate(async () => {
        const G = await import('./js/inv/model.js'),
          { check } = await import('./js/inv/watch.js');
        const n = G.find('domain', 'watched.org');
        await new Promise(r => setTimeout(r, 2100)); // an answer from the last two seconds is shared
        const r = await check(G.M.c);
        return { r, last: n.changes?.[0], had: n.changes?.length, gone: G.M.c.edges.filter(e => e.gone).length };
      });
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        L = await import('./js/inv/lookups.js');
      const n = G.add('domain', 'watched.org');
      // the other lookups would only wait for sources that are switched off
      for (const x of L.LOOKUPS) if (x.id !== 'dns') x.fits = () => false;
      G.M.c.targets = [n.id];
      G.changed();
    });
    let r = await check1();
    check('watch: the first look is not a change', r.last && /first time/.test(r.last.what), r);
    r = await check1();
    check('watch: the same answer is no change', /No change/.test(r.last.what) && r.r === 0, r);
    ip = '192.0.2.99';
    r = await check1();
    check(
      'watch: what is new and what is gone are both told',
      /New: .*192\.0\.2\.99/.test(r.last.what) && /No longer listed: .*192\.0\.2\.1\b/.test(r.last.what) && r.gone === 1,
      r,
    );
    down = true;
    r = await check1();
    check(
      'watch: no answer is not “no change”',
      !/No change/.test(r.last.what) && /did not answer|Could not be checked/.test(r.last.what) && r.last.bad,
      r,
    );
    check('watch: earlier checks are kept', r.had === 4, r);
    // a case that is not open is checked too, once its time has come
    down = false;
    const other = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { checkDue } = await import('./js/inv/watch.js'),
        { idb } = await import('./js/core/store.js'),
        id = G.M.c.id;
      G.M.c.auto = true;
      G.M.c.every = 24;
      G.M.c.checked = Date.now() - 25 * 36e5;
      G.touch();
      await G.fresh();
      await new Promise(r => setTimeout(r, 2100));
      await checkDue();
      const c = await idb.get('cases', id);
      const first = c.checked;
      await checkDue();
      return {
        fresh: Date.now() - first < 20000,
        n: c.nodes.find(n => n.label === 'watched.org').changes.length,
        again: (await idb.get('cases', id)).checked === first,
      };
    });
    check(
      'watch: another case is checked when it is due, and not again right away',
      other.fresh && other.n === 5 && other.again,
      other,
    );
    check('watching without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* collections, search, history */
  (async () => {
    const { ctx, p, errs } = await start();
    await small(p);
    const ids = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      const one = G.M.c.id;
      await G.fresh();
      G.M.c.name = 'Case two';
      G.M.c.summary = 'A long text about ' + 'many things '.repeat(20) + 'and the flamingo at the end';
      G.add('org', 'ACME', { by: 'You' });
      G.add('domain', 'other.example', { note: 'flamingo' });
      G.changed();
      await G.flush();
      return [one, G.M.c.id];
    });
    await tab(p, 'Collections');
    for (const b of await p.locator('.caseout form input[type=checkbox]').all()) await b.check();
    await p.fill('.caseout form input[aria-label="Name of the new collection"]', 'Ports');
    await p.click('.caseout form button');
    await p.waitForTimeout(500);
    const t = await p.innerText('.caseout');
    check(
      'collections: the cases stand together, with what they share',
      /Case one/.test(t) && /Case two/.test(t) && /Items in several of these cases\s+(Acme|ACME)/.test(t),
      t,
    );
    const saved = await p.evaluate(async ids => {
      const { idb } = await import('./js/core/store.js');
      return Promise.all(ids.map(async i => (await idb.get('cases', i)).group));
    }, ids);
    check('collections: kept with both cases', saved.join() === 'Ports,Ports', saved);
    await tab(p, 'Search all cases');
    await p.fill('.caseout input[type=search]', 'flamingo');
    await p.waitForTimeout(700);
    let s = await p.innerText('.caseout');
    check(
      'search: summaries and notes are searched, and the place is shown',
      /2 matches in 2 cases/.test(s) && /In your note/.test(s) && /flamingo at the end/.test(s),
      s,
    );
    await p.fill('.caseout input[type=search]', 'acme');
    await p.waitForTimeout(700);
    s = await p.innerText('.caseout');
    check('search: an item that stands in two cases is marked', /In 2 cases/.test(s), s);
    // what is typed last wins, also when an earlier search takes longer
    await p.locator('.caseout input[type=search]').fill('acme b');
    await p.waitForTimeout(260);
    await p.locator('.caseout input[type=search]').fill('zzz');
    await p.waitForTimeout(700);
    check('search: the last words count', /^0 matches/m.test(await p.innerText('.caseout')), await p.innerText('.caseout'));
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      for (let i = 0; i < 5200; i++) G.log('line ' + i, i % 1000 === 0);
    });
    await tab(p, 'History');
    const hi = await p.innerText('.caseout');
    check(
      'history: says how long it is kept and what was dropped',
      /newest 5,000 lines/.test(hi) && /500 older ones were dropped/.test(hi),
      hi.slice(0, 300),
    );
    await p.check('.caseout input[type=checkbox]');
    await p.waitForTimeout(200);
    check(
      'history: only what did not work',
      (await p.locator('.caseout .log li').count()) === 5,
      await p.locator('.caseout .log li').count(),
    );
    check('collections and search without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* overview: typing, state, phone */
  (async () => {
    const { ctx, p, errs } = await start(phone);
    await small(p);
    await tab(p, 'Overview');
    await p.locator('textarea[aria-label="Summary"]').pressSequentially('Typed ');
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.add('topic', 'arrives');
      G.changed();
      await new Promise(r => setTimeout(r, 400));
    });
    await p.keyboard.type('on');
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      await G.flush();
      const s = (await (await import('./js/core/store.js')).idb.get('cases', G.M.c.id)).summary;
      G.back(); // the item that arrived is undone, and then the whole visit to the field
      while (G.M.c.summary && G.canUndo()) G.back();
      return { s, after: G.M.c.summary };
    });
    check('overview: a summary is saved while typing, and not disturbed', r.s === 'Typed on', r);
    check('overview: one can take a summary back with Undo', r.after === '', r);
    for (const t of ['Overview', 'Connections', 'Timeline', 'Report', 'Collections', 'Search all cases', 'History']) {
      await tab(p, t);
      check(
        `phone: ${t} is no wider than the screen`,
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      );
    }
    check('phone without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
]);
await br.close();
close();
done();
