// Where a case begins: the list of all cases, the menu on the name of the open one, the example, the help, and the tabs on a phone.
import { serve, browser, context, open, checks, together, told, phone, SLOW } from './lib.mjs';
const { check, done } = checks('desk-start'),
  { base, close } = await serve(),
  br = await browser();
const start = async (opts, hash = '#/investigate/graph') => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, hash);
    await p.waitForFunction(() => document.querySelector('.caseid')?.textContent.trim(), null, { timeout: 30000 });
    return { ctx, p, errs };
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  go = (p, hash) => p.evaluate(h => (location.hash = h), hash);
/** Waits until f gives true. */
const until = async (p, f, ms = 8000) => {
  for (const end = Date.now() + ms * SLOW; Date.now() < end; await p.waitForTimeout(80)) if (await f()) return true;
  return false;
};
/** Three cases: one with evidence, one on hold, one closed. */
const three = p =>
  p.evaluate(async () => {
    const G = await import('./js/inv/model.js'),
      { keep } = await import('./js/inv/media.js');
    for (const [name, status, age] of [
      ['Warehouse fire', 'Closed', 1],
      ['Who registered it', 'On hold', 5],
    ])
      await G.putCase({
        name,
        status,
        objective: 'A question',
        nodes: [{ id: 'a', kind: 'org', label: 'Example Ltd' }],
        edges: [],
        updated: Date.now() - age * 864e5,
      });
    G.add('org', 'Example Holding');
    G.add('person', 'Jane Roe');
    G.M.c.name = 'The harbour';
    G.changed();
    await keep(new File(['the contract'.repeat(5000)], 'contract.txt', { type: 'text/plain' }));
    await G.flush();
    return G.M.c.id;
  });
const row = (p, name) => p.locator(`.cases tr:has(b.name:text-is("${name}"))`),
  names = p => p.locator('.cases b.name').allTextContents();
const jobs = [
  /* the list */
  async () => {
    const { ctx, p, errs } = await start(),
      id = await three(p);
    await go(p, '#/investigate/case');
    await row(p, 'The harbour').waitFor();
    check('the Case desk opens on the list of all cases', true);
    const first = await names(p);
    check('closed ones come last', first.join() === 'The harbour,Who registered it,Warehouse fire', first);
    const mine = await row(p, 'The harbour').innerText();
    check('a case shows its state, items, size and last change', /Open/.test(mine) && /2/.test(mine) && /\d kB/.test(mine), mine);
    check('the size counts the evidence', /6\d kB/.test(mine), mine);
    check('the open one is marked', /Current/.test(mine), mine);
    check('others say their state', /On hold/.test(await row(p, 'Who registered it').innerText()));

    await p.selectOption('select[aria-label="Which cases"]', 'Closed');
    check('only the closed ones', await until(p, async () => (await names(p)).join() === 'Warehouse fire'), await names(p));
    await p.selectOption('select[aria-label="Which cases"]', '');
    await p.fill('input[aria-label="Find a case"]', 'registered');
    check('a case is found by its name', await until(p, async () => (await names(p)).join() === 'Who registered it'));
    await p.fill('input[aria-label="Find a case"]', '');
    await row(p, 'The harbour').waitFor();

    await p.click('.cases th button:has-text("Items")');
    const sized = await names(p);
    await row(p, 'The harbour').locator('button:text-is("Duplicate")').focus();
    await p.keyboard.press('Enter');
    await row(p, 'The harbour (copy)').waitFor();
    check(
      'the keyboard stays where it was',
      await until(p, () => p.evaluate(() => document.activeElement.getAttribute('aria-label') === 'Duplicate The harbour')),
      await p.evaluate(() => document.activeElement.outerHTML.slice(0, 200)),
    );
    check(
      'and the order that was chosen too',
      sized[0] === 'The harbour' && (await p.locator('.cases th[aria-sort]').innerText()).startsWith('Items'),
      sized,
    );
    const twin = await G(
      p,
      async (G, id) => {
        const { idb } = await import('./js/core/store.js'),
          c = (await G.cases()).find(c => c.name === 'The harbour (copy)'),
          files = (await idb.all('files')).map(f => [f.case === c.id ? 'copy' : f.case === id ? 'first' : '?', f.name, f.size]);
        return { other: c.id !== id, n: c.nodes.length, files: files.sort(), open: G.M.c.id === id };
      },
      id,
    );
    check(
      'a duplicate is a case of its own, with its evidence',
      twin.other &&
        twin.n === 2 &&
        twin.open &&
        JSON.stringify(twin.files) === '[["copy","contract.txt",60000],["first","contract.txt",60000]]',
      twin,
    );

    await row(p, 'The harbour (copy)').locator('button:text-is("Delete")').click();
    const ask = await p.innerText('dialog[open]');
    check('deleting says what goes', /2 items and 1 evidence file/.test(ask) && /30 days/.test(ask), ask);
    await p.click('dialog[open] button:text-is("Delete it")');
    check('deleted, it is off the list', await until(p, async () => !(await names(p)).includes('The harbour (copy)')));
    await p.click('#toasts button:text-is("Undo")');
    check(
      'Undo brings it back and opens it',
      await until(p, () => G(p, G => G.M.c.name === 'The harbour (copy)' && G.M.c.nodes.length === 2)),
    );
    await p.click('.casetab [role=tab]:text-is("Cases")');
    await row(p, 'Warehouse fire').locator('b.name').click();
    check(
      'a press on a case opens it on its overview',
      await until(p, () => p.evaluate(() => document.querySelector('.casetab input')?.value === 'Warehouse fire')),
    );
    check('the first case is as it was', await G(p, async (G, id) => (await G.grab(id)).nodes.length === 2, id));
    check('list without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* the menu on the name */
  async () => {
    const { ctx, p, errs } = await start();
    await three(p);
    await go(p, '#/map/world');
    await go(p, '#/investigate/graph');
    await p.click('.caseid');
    const words = await p.innerText('.menu');
    check(
      'the name of the case is a menu with the other cases',
      /The harbour/.test(words) && /Who registered it/.test(words) && /Warehouse fire\s*Closed/.test(words),
      words,
    );
    await p.click('.menu button:has-text("Who registered it")');
    check('it opens another case', await until(p, () => G(p, G => G.M.c.name === 'Who registered it')));
    await until(p, async () => /Who registered it/.test(await p.innerText('.caseid')));
    await p.click('.caseid');
    await p.click('.menu button:has-text("Save a copy")');
    await p.waitForSelector('.menu button:has-text("PNG")');
    check('copies can be saved from there', /KML/.test(await p.innerText('.menu')), await p.innerText('.menu'));
    await p.keyboard.press('Escape');
    await p.click('.caseid');
    await p.click('.menu button:has-text("All cases")');
    await p.waitForSelector('.cases');
    check('and the whole list', (await names(p)).length === 3, await names(p));
    check('menu without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* the first look around */
  async () => {
    const { ctx, p, errs } = await start();
    const begin = p.locator('.begin');
    await begin.waitFor();
    check('the empty graph says how to begin', /Look up a company/.test(await begin.innerText()), await begin.innerText());
    await begin.locator('button:text-is("What do the buttons do?")').click();
    const help = await p.innerText('dialog[open]');
    check(
      'the help tells what the buttons do',
      ['Organic', 'Watch', 'Merge', 'Dotted'].every(w => help.includes(w)) && help.length > 900,
      help.slice(0, 300),
    );
    await p.click('dialog[open] button:text-is("Open an example case")');
    check('the example opens', await until(p, () => G(p, G => G.M.c.nodes.length > 8 && /^Example case/.test(G.M.c.name))));
    check('nothing in it asks a source', !(await G(p, G => G.M.c.nodes.some(n => n.watch) || G.M.c.auto)));
    // what the reader did in it stays his when he opens it again
    await G(p, G => {
      G.add('org', 'My own company');
      G.changed();
      return G.flush();
    });
    await p.click('.gbar button:text-is("How it works")');
    await p.click('dialog[open] button:text-is("Open an example case")');
    await p.waitForFunction(() => !document.querySelector('dialog[open]'));
    await p.waitForTimeout(400);
    check(
      'opening it again loses nothing',
      await G(p, async G => (await G.cases()).some(c => c.nodes.some(n => n.label === 'My own company'))),
    );
    await G(p, G => G.fresh());
    await begin.locator('button:text-is("Look up a website")').click();
    await p.waitForFunction(() => document.activeElement?.closest('details[data-recipe]')?.open);
    check(
      '“Look up a website” leads to its field',
      (await p.evaluate(() => document.activeElement.closest('details').dataset.recipe)) === 'quick',
    );
    check('first look without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* a phone */
  async () => {
    const { ctx, p, errs } = await start(phone),
      tab = () => p.locator('.sheet [aria-selected="true"]').textContent(),
      seen = s => p.evaluate(s => !!document.querySelector(s)?.checkVisibility(), s);
    await three(p);
    const tall = await p.evaluate(() => Math.min(...[...document.querySelectorAll('.sheet button')].map(b => b.offsetHeight)));
    check('phone: the panels are tabs, high enough for a finger', tall >= 40, tall);
    const len = await p.evaluate(() => document.documentElement.scrollHeight);
    check('phone: only one of them is there at a time', len < 2600, len);
    await p.locator('.sheet button:text-is("Log")').tap();
    check('phone: the log', (await tab()) === 'Log' && !(await seen('textarea[aria-label]')));
    await p.evaluate(() => scrollTo(0, 0));
    await p.locator('.plus').tap();
    const box = p.locator('.desk.graph textarea').first();
    check('phone: the round button leads to the field', (await tab()) === 'Add' && (await box.isVisible()));
    await box.fill('Example Bank');
    await p.locator('.panel button:text-is("Add")').tap();
    check('phone: added', await until(p, () => G(p, G => G.M.c.nodes.some(n => n.label === 'Example Bank'))));
    check('phone: one can go on adding', (await tab()) === 'Add', await tab());
    await p.locator('.sheet button:text-is("Cases")').tap();
    await p.locator('.sheet button:text-is("Log")').tap();
    await G(p, G => G.pick([G.find('person', 'Jane Roe').id]));
    check('phone: what is chosen shows its details', await until(p, async () => (await tab()) === 'Selected'), await tab());
    const bar = p.locator('.selbar');
    check('phone: its name stands over the graph', /Jane Roe/.test(await bar.innerText()), await bar.innerText());
    const size = await p.evaluate(() => document.querySelector('.gcan').getBoundingClientRect().height);
    await G(p, G => G.pick([]));
    await bar.waitFor({ state: 'hidden' });
    check(
      'phone: and the graph does not move for it',
      size === (await p.evaluate(() => document.querySelector('.gcan').getBoundingClientRect().height)),
    );
    check(
      'phone: nothing is wider than the screen',
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    );
    await go(p, '#/investigate/case');
    await p.waitForSelector('.cases');
    check('phone: the list of cases fits', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    check('phone without errors', !errs.length, errs.join(' | '));
    check('phone: no message about a failure', !/could not|failed/i.test(await told(p)), await told(p));
    await ctx.close();
  },
];
await together(jobs, e => check('a part of the test ran to its end', false, e));
await br.close();
close();
done();
