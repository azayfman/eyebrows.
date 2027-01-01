// Cases from other people, pages that must not be opened, half-written text, and a history that tells all that was done.
import { serve, browser, context, open, checks, together, SLOW, until } from './lib.mjs';
const { check, done } = checks('desk-care'),
  { base, close } = await serve(),
  br = await browser();
const start = async (opts, hash = '#/investigate/graph') => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, hash);
    await p.waitForSelector(hash.endsWith('graph') ? 'textarea' : '.caseout > *', { timeout: 20000 });
    return { ctx, p, errs };
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  log = p => G(p, G => G.M.c.log.map(x => x.text)),
  selected = p => p.locator('.panel', { has: p.locator('header span:text-is("Selected")') });
/** Waits until the history has this line, and gives the whole of it. */
const line = async (p, re) => {
  for (const end = Date.now() + 5000 * SLOW; Date.now() < end; await p.waitForTimeout(60)) {
    const l = await log(p);
    if (l.some(x => re.test(x))) return l;
  }
  return log(p);
};
const jobs = [
  /* a case file from somebody else asks for leave before it looks anything up */
  async () => {
    const asked = [],
      { ctx, p, errs } = await start();
    p.on('request', r => /^https:/.test(r.url()) && asked.push(r.url()));
    const file = {
      id: 'HB-250101-XYZ',
      name: 'From elsewhere',
      auto: true,
      every: 1,
      targets: ['a', 'b'],
      nodes: [
        { id: 'a', kind: 'domain', label: 'example.org' },
        { id: 'b', kind: 'email', label: 'someone@example.org' },
      ],
      edges: [],
    };
    await p.evaluate(async o => {
      await (await import('./js/inv/files.js')).openFile(new File([JSON.stringify(o)], 'case.json'));
      // the check that comes by itself when a case is opened
      await (await import('./js/inv/watch.js')).checkDue();
    }, file);
    const ask = p.locator('.jobbar:visible').getByText('wants to check 2 items by itself, every hour');
    await ask.waitFor();
    await p.waitForTimeout(2500); // longer than the check waits after a case was opened
    check('opening a file asks nobody anything', !asked.length, asked.slice(0, 3));
    check(
      'the case keeps what it wanted, but it is off',
      await G(p, G => G.M.c.auto === false && G.M.c.asks === true && G.M.c.every === 1),
    );
    await p.locator('.jobbar:visible button:text-is("Do not allow")').click();
    await ask.waitFor({ state: 'detached' });
    await p.evaluate(async () => (await import('./js/inv/watch.js')).checkDue());
    check('said no, nothing is asked', !asked.length && (await G(p, G => !G.M.c.auto && !G.M.c.asks)), asked.slice(0, 3));
    // the same with a copy of all cases
    await G(p, (G, o) => G.putCase({ ...o, id: 'HB-250101-AAA' }), file);
    await p.evaluate(async () => (await import('./js/inv/watch.js')).checkDue());
    check('nor does a copy of all cases', !asked.length, asked.slice(0, 3));
    await G(p, G => G.open('HB-250101-AAA'));
    await p.locator('.jobbar:visible button:text-is("Allow")').click();
    const first = Date.now();
    while (!asked.length && Date.now() - first < 15000 * SLOW) await p.waitForTimeout(100);
    check('said yes, the checks begin', asked.length > 0 && (await G(p, G => G.M.c.auto && !G.M.c.asks)));
    check('opening files: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* an own copy that replaces the case here goes on as before */
  async () => {
    const { ctx, p } = await start();
    const r = await G(p, async G => {
      await G.fresh();
      const n = G.add('domain', 'example.org');
      Object.assign(G.M.c, { name: 'Mine', targets: [n.id], auto: true, checked: Date.now() });
      G.changed();
      await G.flush();
      const mine = JSON.parse(JSON.stringify(G.M.c)),
        id = mine.id;
      await G.putCase({ ...mine, summary: 'newer' }, 'instead');
      const same = [G.M.c.summary, G.M.c.auto, G.M.c.asks];
      const other = JSON.parse(JSON.stringify(mine));
      other.nodes[0].label = 'elsewhere.example';
      await G.putCase(other, 'instead');
      return { id, same, other: [G.M.c.id, G.M.c.nodes[0].label, G.M.c.auto, G.M.c.asks] };
    });
    check('a newer copy of a case that checks already goes on checking', r.same.join() === 'newer,true,false', r);
    check('but not when it watches something else', r.other.join() === `${r.id},elsewhere.example,false,true`, r);
    await ctx.close();
  },
  /* pages reported for phishing, and addresses that cannot be read */
  async () => {
    const { ctx, p, errs } = await start(),
      ids = await G(p, async G => {
        await G.fresh();
        const a = G.add('org', 'Good company', { facts: { Town: 'Bern' } }),
          b = G.add('org', 'Odd company', { facts: { Website: 'https://example.com:99999/', Phone: '123' } }),
          u = G.add('url', 'https://bad.example.com/login', {
            by: 'A mail',
            url: 'https://bad.example.com/login',
            facts: { 'Reported for phishing': 'Yes, 1 page on the list now' },
          }),
          v = G.add('url', 'https://bad.example.com/other', { facts: { Copy: 'https://bad.example.com/x' } }),
          w = G.add('url', 'https://fine.example.com/');
        G.changed();
        return [a, b, u, v, w].map(n => n.id);
      }),
      pick = i => G(p, (G, id) => G.pick([id]), ids[i]),
      B = selected(p);
    await pick(0);
    await B.getByText('Good company').waitFor();
    await pick(1);
    await B.locator('.seltitle:text-is("Odd company")').waitFor();
    const t = await B.textContent();
    check(
      'an address that cannot be read is plain text, and the rest is there',
      /example\.com:99999/.test(t) && /123/.test(t),
      t,
    );
    await pick(2);
    await B.locator('.alarm').waitFor();
    check(
      'a page reported for phishing has no link, a warning and a way to copy it',
      (await B.locator('a[href*="bad.example"]').count()) === 0 &&
        (await B.locator('button:text-is("Copy the address")').count()) === 1 &&
        /Do not open/.test(await B.locator('.alarm').textContent()),
      await B.textContent(),
    );
    await pick(3);
    await B.locator('.seltitle:text-is("https://bad.example.com/other")').waitFor();
    check('nor has another page of that site', (await B.locator('a[href*="bad.example"]').count()) === 0);
    await pick(4);
    await B.locator('.seltitle:text-is("https://fine.example.com/")').waitFor();
    check('other pages open as before', (await B.locator('a[href="https://fine.example.com/"]').count()) === 1);
    const rep = await p.evaluate(async () => {
      const { report } = await import('./js/inv/report.js'),
        { M } = await import('./js/inv/model.js');
      return [...report(M.c, [], true).querySelectorAll('a')].map(a => a.href).join();
    });
    check('the report does not link it either', !/bad\.example/.test(rep), rep);
    check('bad addresses: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* half-written text */
  async () => {
    const { ctx, p, errs } = await start({}, '#/investigate/case'),
      tab = t => p.locator(`.casehead [role=tab]:has-text("${t}")`).click(),
      B = selected(p);
    await tab('Timeline');
    const what = p.locator('input[aria-label="What happened"]');
    await what.fill('The meeting');
    await p.fill('input[aria-label="Date"]', '2020-03');
    await tab('Connections');
    await tab('Timeline');
    await what.waitFor();
    check(
      'an event that is half written is still there after a look at another tab',
      (await what.inputValue()) === 'The meeting' && (await p.inputValue('input[aria-label="Date"]')) === '2020-03',
    );
    await p.click('button:text-is("Add event")');
    await line(p, /^You added “The meeting”/);
    check('saved, the form is empty again', (await what.inputValue()) === '');
    await p.click('button[aria-label^="Edit"]');
    const edit = p.locator('.caseout li input[aria-label="What happened"]');
    await edit.fill('The long meeting');
    await tab('Connections');
    await tab('Timeline');
    check('so is a change of an event', (await edit.inputValue()) === 'The long meeting');
    await p.click('.caseout li button:text-is("Cancel")');
    await edit.waitFor({ state: 'detached' });
    await p.evaluate(() => (location.hash = '#/investigate/graph'));
    const ids = await G(p, G => {
      const l = ['Alpha Ltd', 'Beta Ltd'].map(t => G.add('org', t).id);
      G.changed();
      G.pick([l[0]]);
      return l;
    });
    await B.locator('.seltitle:text-is("Alpha Ltd")').waitFor();
    await B.locator('summary:text-is("Add a detail")').click();
    await G(p, (G, id) => (G.putFact(G.node(id), 'Street', 'Main Street', 'Register'), G.changed()), ids[0]);
    await B.getByText('Main Street').waitFor();
    check('a form that was just opened stays open when a result comes in', await B.locator('input[aria-label="Detail"]').isVisible()); // prettier-ignore
    await B.locator('input[aria-label="Name of the detail"]').fill('LEI');
    await B.locator('input[aria-label="Detail"]').fill('half a num');
    await p.locator('input[aria-label="Find on the graph"]').focus();
    // a result comes in
    await G(p, (G, id) => (G.putFact(G.node(id), 'Town', 'Bern', 'Register'), G.changed()), ids[0]);
    await B.getByText('Bern').waitFor();
    check(
      'a detail that is half written stays when a result comes in',
      (await B.locator('input[aria-label="Detail"]').inputValue()) === 'half a num' &&
        (await B.locator('input[aria-label="Detail"]').isVisible()),
    );
    await B.locator('button:text-is("Rename")').click();
    await B.locator('input[aria-label="Name"]').fill('Alpha Limited');
    await G(p, (G, id) => G.pick([id]), ids[1]);
    await B.locator('.seltitle:text-is("Beta Ltd")').waitFor();
    check('another item has its own empty form', (await B.locator('input[aria-label="Detail"]').inputValue()) === '');
    await G(p, (G, id) => G.pick([id]), ids[0]);
    await B.locator('input[aria-label="Name"]').waitFor();
    check(
      'back at the first item both are there',
      (await B.locator('input[aria-label="Detail"]').inputValue()) === 'half a num' &&
        (await B.locator('input[aria-label="Name"]').inputValue()) === 'Alpha Limited',
    );
    await B.locator('button:text-is("Save detail")').click();
    await line(p, /LEI: half a num/);
    await B.locator('button:text-is("Cancel")').click();
    await B.locator('.seltitle:text-is("Alpha Ltd")').waitFor();
    check('saved and cancelled, nothing is left over', await p.evaluate(() => sessionStorage['hb.drafts'] === '[]'));
    check('half-written text: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* the history */
  async () => {
    const { ctx, p, errs } = await start();
    await p.fill('textarea', 'example.org\n8.8.8.8');
    await p.click('button:text-is("Add")');
    let l = await line(p, /^You added/);
    check('adding is told with the names', l.includes('You added “example.org”, “8.8.8.8”'), l);
    const went = await G(p, async G => {
      const turn = () => new Promise(r => setTimeout(r)),
        [a, b] = G.M.c.nodes,
        did = async (what, f) => {
          G.step(what);
          f();
          G.changed();
          await turn();
        };
      await did('the new name', () => G.rename(a, 'example.com'));
      await did('the link', () => G.connect(a, b, 'runs at'));
      await did('a detail', () => (a.facts.Owner = 'Somebody'));
      await did('a detail', () => delete a.facts.Owner);
      await did('hiding', () => (a.hide = true));
      await did('showing', () => delete a.hide);
      await did('the colour', () => (a.color = '#ff5d6e'));
      await did('pinning', () => (a.pin = true));
      await did('the kind', () => G.rename(b, b.label, 'topic'));
      await did('watching', () => (G.M.c.targets = [a.id]));
      await did('the link', () => G.editLink(G.M.c.edges[0], { label: 'ran at', c: 2, note: 'seen' }));
      G.unlink([...G.M.c.edges]);
      await turn();
      const before = G.M.c.log.length;
      G.remove([a.id]);
      G.back();
      await turn();
      return { log: G.M.c.log.map(x => x.text).slice(1), last: G.M.c.log.slice(before).map(x => x.text) };
    });
    const want = [
      'You renamed “example.org” to “example.com”',
      'You linked “example.com” with “8.8.8.8”: runs at',
      'You wrote on “example.com”: Owner: Somebody',
      'You removed the detail “Owner” from “example.com”',
      'You hid “example.com”',
      'You showed again: “example.com”',
      'You changed the colour of “example.com”',
      'You pinned in place “example.com”',
      /^You changed the kind of “8\.8\.8\.8” from .+ to Topic$/,
      'You began to watch “example.com”',
      'You changed the link “runs at” between “example.com” and “8.8.8.8”: now “ran at”, likely, with a note',
      'You removed the link “ran at” between “example.com” and “8.8.8.8”',
    ];
    want.forEach((w, i) => check(`history line: ${w}`, w.test ? w.test(went.log[i]) : went.log[i] === w, went.log[i]));
    check(
      'a deletion that was taken back says so',
      went.last.join('|') === 'You deleted “example.com”|You took back: deleting “example.com”',
      went.last,
    );
    // through the panel: a note is one line for one visit
    await G(p, G => G.pick([G.M.c.nodes[0].id]));
    await selected(p).locator('textarea').pressSequentially('from the press');
    l = await line(p, /note on/);
    check('a note is one line', l.filter(x => x === 'You wrote a note on “example.com”').length === 1, l.slice(-3));
    // another part of the site adds something without saying so itself
    await G(p, G => {
      G.step();
      G.add('place', 'Bern', { by: 'Photos and files' });
      G.changed();
    });
    l = await line(p, /Bern/);
    check('what comes from another screen is told too', l.at(-1) === 'You added “Bern”, from Photos and files', l.at(-1));
    check('and the button knows what it takes back', (await G(p, G => G.nextUndo())) === 'adding “Bern”');
    check('history: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* what each line is taken for is shown before it is added */
  async () => {
    const { ctx, p, errs } = await start(),
      box = p.locator('.guessed'),
      kind = x => box.locator(`select[aria-label="What “${x}” is"]`);
    await p.fill(
      'textarea',
      'example.org, example.com; example.net\nAcme Holdings Ltd, Example AG\n9V-SMF\n10 Downing Street, London\nParis, Berlin\nParis, France',
    );
    await kind('Paris').waitFor();
    check(
      'each thing in the box is listed with its kind',
      (await box.locator('select').evaluateAll(l => l.map(s => s.selectedOptions[0].textContent).join())) ===
        'Website,Website,Website,Organisation,Organisation,Aircraft,Place,Place',
    );
    await p.click('button:text-is("List all 10")');
    await kind('Paris, France').waitFor();
    check(
      'what may be one thing or several can be taken either way, places too',
      (await box.locator('button:text-is("Keep as one")').count()) === 3 &&
        (await box.locator('button:text-is("Split")').evaluateAll(l => l.map(b => b.getAttribute('aria-label')).join('|'))) ===
          'Take “10 Downing Street, London” as a list|Take “Paris, France” as a list',
    );
    await kind('Acme Holdings Ltd').selectOption({ label: 'Topic' });
    await box.locator('.row', { hasText: 'example.org, example.com' }).locator('button:text-is("Keep as one")').click();
    await kind('example.org, example.com; example.net').waitFor();
    await p.click('button[aria-label="Take “example.org, example.com; example.net” as a list"]');
    await kind('example.net').waitFor();
    await p.click('button:text-is("Add")');
    await line(p, /^You added/);
    const got = await G(p, G => G.M.c.nodes.map(n => `${n.kind} ${n.label}`).join('|'));
    check(
      'and added as it was chosen',
      got ===
        'domain example.org|domain example.com|domain example.net|topic Acme Holdings Ltd|org Example AG|aircraft 9V-SMF|place 10 Downing Street, London|place Paris|place Berlin|place Paris, France',
      got,
    );
    check('the list is empty again', (await box.locator('select').count()) === 0);
    // words that say nothing about themselves: the question for them has the list as its first answer
    await p.fill('textarea', 'apple, banana, cherry');
    await p.click('.tries button:text-is("A list of 3")');
    await kind('cherry').waitFor();
    // with a kind chosen for all, it is still said what is taken apart
    await p.fill('textarea', 'octocat, torvalds');
    await p.locator('select[aria-label="Kind"]').selectOption({ label: 'Username' });
    await box.locator('text=“octocat, torvalds” is taken as a list.').waitFor();
    await p.fill('textarea', '');
    await p.locator('select[aria-label="Kind"]').selectOption('');
    await G(p, G => G.pick([G.M.c.nodes.at(-1).id]));
    await selected(p).locator('button:text-is("Find it on the map")').waitFor();
    check('kinds: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* two presses on an item */
  async () => {
    const asked = [],
      { ctx, p, errs } = await start();
    p.on('request', r => /^https:/.test(r.url()) && asked.push(r.url()));
    await G(p, async G => {
      await G.fresh();
      G.add('org', 'Example AG');
      G.changed();
    });
    await until(p, async () => !(await import('./js/inv/model.js')).M.c.nodes.some(n => 'vx' in n));
    await p.waitForTimeout(300);
    const r = await p.locator('.gwrap canvas').boundingBox();
    await p.mouse.dblclick(r.x + r.width / 2, r.y + r.height / 2);
    await selected(p).locator('.seltitle:text-is("Example AG")').waitFor();
    await p.waitForTimeout(1500);
    const busy = await p.evaluate(async () => (await import('./js/inv/jobs.js')).jobs.length);
    check('a double click shows the item and asks nobody', !busy && !asked.length, asked.slice(0, 3));
    check('double click: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
];
await together(jobs, e => check('the run itself', false, String(e).slice(0, 400)));
await br.close();
close();
done();
