// Evidence that belongs to items and proves links, the report with its pictures and parts, and the clocks of its dates.
import { readFile } from 'node:fs/promises';
import { serve, browser, context, open, checks, together, phone, SLOW } from './lib.mjs';
const { check, done } = checks('desk-proof'),
  { base, close } = await serve(),
  br = await browser();
const start = async (opts, hash = '#/investigate/graph') => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, hash);
    await p.waitForSelector('textarea', { timeout: 20000 });
    return { ctx, p, errs };
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  selected = p => p.locator('.panel', { has: p.locator('header span:text-is("Selected")') }),
  log = p => G(p, G => G.M.c.log.map(x => x.text).join('\n')),
  go = (p, hash) => p.evaluate(h => (location.hash = h), hash),
  report = async p => {
    await go(p, '#/investigate/case');
    await p.click('.casetab [role=tab]:text-is("Report")');
    await p.waitForSelector('.report');
  };
/** Waits until f gives true. */
const until = async (p, f, ms = 8000) => {
  for (const end = Date.now() + ms * SLOW; Date.now() < end; await p.waitForTimeout(80)) if (await f()) return true;
  return false;
};
/** A case with a company, its two owners and two files of evidence, a picture and a text. Gives their fingerprints. */
const small = p =>
  p.evaluate(async () => {
    const G = await import('./js/inv/model.js'),
      { keep } = await import('./js/inv/media.js'),
      a = G.add('org', 'Example Holding', { by: 'GLEIF' }),
      b = G.add('person', 'Jane Roe'),
      c = G.add('org', 'Example Works');
    G.connect(b, a, 'owns', { c: 2 });
    G.connect(c, a, 'owns', { c: 2 });
    G.M.c.name = 'Who owns it';
    G.changed();
    G.pick([a.id]);
    const cv = Object.assign(document.createElement('canvas'), { width: 600, height: 400 }),
      q = cv.getContext('2d');
    q.fillStyle = '#486';
    q.fillRect(0, 0, 600, 400);
    const img = await new Promise(ok => cv.toBlob(ok, 'image/png'));
    return [
      await keep(new File([img], 'gate.png', { type: 'image/png' })),
      await keep(new File(['the contract'], 'contract.txt', { type: 'text/plain' })),
    ];
  });
const jobs = [
  /* evidence on an item and on a link, undo, merge, copy and back */
  async () => {
    const { ctx, p, errs } = await start({ acceptDownloads: true }),
      B = selected(p),
      dialog = p.locator('dialog[open]'),
      [gate] = await small(p);
    check('keeping a file gives its fingerprint', /^[0-9a-f]{64}$/.test(gate), gate);
    await B.locator('button:text-is("Attach evidence")').click();
    await dialog.locator('label:has-text("gate.png") input').check();
    await dialog.locator('button:text-is("Save")').click();
    const row = B.locator('.proofs .look:has-text("gate.png")');
    await row.waitFor();
    check('the item shows its file with a small picture', (await B.locator('.proofs img.thumb').count()) === 1);
    check('the history says so', /^You attached “gate\.png” to “Example Holding”/m.test(await log(p)), await log(p));
    await G(p, G => G.back());
    await row.waitFor({ state: 'detached' });
    await G(p, G => G.forth());
    await row.waitFor();
    check('Undo takes it away, Redo brings it back', true);

    // the link is proved by the other file
    await B.locator('button:text-is("Change")').first().click();
    await dialog.locator('summary:has-text("Proved by")').click();
    await dialog.locator('label:has-text("contract.txt") input').check();
    await dialog.locator('button[type=submit]').click();
    await B.locator('.proofs .look:has-text("contract.txt")').waitFor();
    check('a link shows what proves it', /Proved by:/.test(await B.innerText()));

    // pressing the file shows it in the Evidence room
    await row.click();
    await p.waitForSelector('.evpic');
    check('a press opens the file', /evidence/.test(p.url()) && (await p.getAttribute('.evpic', 'alt')) === 'gate.png');
    const file = p.locator('.evlist tr:has-text("gate.png")');
    check('the file says what it belongs to', /Belongs to\s*Example Holding/.test(await file.innerText()));
    await file.locator('button[aria-label^="Choose what gate.png"]').click();
    await dialog.locator('label:has-text("Jane Roe") input').check();
    await dialog.locator('button:text-is("Save")').click();
    await file.locator('.owners button:text-is("Jane Roe")').waitFor();
    check('and can be given to another item there', await G(p, G => G.M.c.nodes.filter(n => n.files?.length).length === 2));

    // the report and the tables name them
    await report(p);
    const t = await p.innerText('.report');
    check(
      'the report names the file at the item and at the link',
      /Evidence: gate\.png/.test(t) && /Proved by contract\.txt/.test(t),
      t,
    );
    check('and says what each file belongs to', /gate\.png[\s\S]{0,40}Example Holding, Jane Roe/.test(t), t);
    const rows = await p.evaluate(async () => {
      const [f, G] = [await import('./js/inv/files.js'), await import('./js/inv/model.js')];
      return [f.itemRows(G.M.c), f.linkRows(G.M.c)].map(r => r.slice(1).map(x => x[r[0].indexOf('Evidence')]));
    });
    check('so do the spreadsheets', rows[0].join() === 'gate.png,gate.png,' && rows[1].includes('contract.txt'), rows);

    // two that turn out to be one keep the files of both
    await G(p, G => {
      const [a, b] = G.M.c.nodes;
      G.step('a test');
      b.files = [{ sha: 'f'.repeat(64), name: 'other.pdf' }];
      G.merge([a.id, b.id]);
    });
    const files = await G(p, G => G.M.c.nodes.map(n => (n.files || []).map(f => f.name).join()).join('|'));
    // and that of the link between the two, which has nowhere to lead any more
    check('joined items keep the evidence of both', files === 'gate.png,other.pdf,contract.txt|', files);

    // a full copy, opened again
    await go(p, '#/investigate/graph');
    await p.click('button:text-is("Save a copy")');
    const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.menu button:has-text("Full copy")').click()]),
      zip = [...(await readFile(await d.path()))];
    await p.evaluate(async b => {
      const G = await import('./js/inv/model.js');
      await (await import('./js/inv/files.js')).openFile(new File([new Uint8Array(b)], 'case.zip', { type: 'application/zip' }));
      G.pick([G.M.c.nodes[0].id]);
    }, zip);
    await B.locator('.proofs .look:has-text("gate.png")').waitFor();
    check('a copy that is opened again still knows what belongs to what', true);
    check(
      'a file that is not there is said, not hidden',
      await until(p, async () => /other\.pdf: this file is not in this browser/.test(await B.innerText())),
    );
    check('evidence: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* cases from before evidence could be tied to items, and files with nonsense in them */
  async () => {
    const { ctx, p, errs } = await start(),
      r = await G(p, async G => {
        const o = (files, more) => ({
            id: 'HB-250101-OLD',
            name: 'Old',
            nodes: [
              { id: 'a', kind: 'org', label: 'A', ...(files && { files }) },
              { id: 'b', kind: 'org', label: 'B' },
            ],
            edges: [{ id: 'e', a: 'a', b: 'b', label: 'owns', ...more }],
          }),
          out = [];
        for (const x of [
          o(),
          o('nonsense', { files: 5 }),
          o([null, { sha: 'ab' }, { sha: 'ab', name: 'twice' }, { name: 'no sha' }], {}),
        ]) {
          await G.load(x);
          out.push([G.M.c.nodes.length, G.M.c.nodes[0].files ?? null, G.M.c.edges[0].files ?? null]);
        }
        return out;
      });
    check(
      'older cases and damaged ones open',
      JSON.stringify(r) === '[[2,null,null],[2,null,null],[2,[{"sha":"ab","name":"file"}],null]]',
      r,
    );
    check('old cases: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* the report: pictures, parts, only the chosen ones */
  async () => {
    const { ctx, p, errs } = await start({ acceptDownloads: true }),
      [gate] = await small(p);
    await G(
      p,
      (G, sha) => {
        const [a, b] = G.M.c.nodes;
        a.files = [{ sha, name: 'gate.png' }];
        a.miss = { gleif: { error: 'The source did not answer', t: 1 } };
        for (let i = 0; i < 3; i++) G.log('The register did not answer', true);
        G.log('A register was asked');
        G.changed();
        G.pick([a.id, b.id]);
      },
      gate,
    );
    await report(p);
    const pic = p.locator('.graphpic img');
    await pic.waitFor();
    const first = await p.evaluate(() => {
      const [g, t] = ['.graphpic', '.report table'].map(s => document.querySelector(s));
      return (
        !!(g.compareDocumentPosition(t) & 4) && g.firstChild.naturalWidth > 1000 && /^data:image\/png/.test(g.firstChild.src)
      );
    });
    check('the graph is at the beginning of the report', first);
    await p.waitForSelector('.evpicture img[alt="gate.png"]');
    check('a picture that was kept is shown small', (await p.locator('.evpicture img').count()) === 1);
    const text = await p.innerText('.report'),
      often = text.split('The register did not answer').length - 1;
    check('what was not answered is told once', often === 1 && /The register did not answer \(3 times\)/.test(text), [
      often,
      text,
    ]);
    check('the rest of the history stays', /A register was asked/.test(text) && /3 lines about lookups/.test(text));

    const [d] = await Promise.all([p.waitForEvent('download'), p.click('button:text-is("Download page")')]),
      page = await readFile(await d.path(), 'utf8');
    check('the saved page has its pictures in it', (page.match(/<img[^>]+src="data:image\//g) || []).length === 2, page.length);

    // parts that are not wanted, and only what was chosen on the graph
    await p.click('.parts summary');
    await p.uncheck('.parts label:has-text("Picture of the graph") input');
    await pic.waitFor({ state: 'detached' });
    await p.uncheck('.parts label:has-text("History") input');
    await p.waitForFunction(() => !/A register was asked/.test(document.querySelector('.report').innerText));
    check('parts can be left out', !/^History$/m.test(await p.innerText('.report')));
    await p.check('.parts label:has-text("Picture of the graph") input');
    await p.check('.parts label:has-text("2 items chosen") input');
    await p.waitForFunction(() => /only about 2 chosen items of 3/.test(document.querySelector('.report').innerText));
    await pic.waitFor();
    const some = await p.innerText('.report');
    check(
      'a report about the chosen items only',
      /Jane Roe/.test(some) && !/Example Works/.test(some) && /gate\.png/.test(some),
      some,
    );
    check('a file that belongs to none of them stays out', !/contract\.txt/.test(some), some);
    check('the items on the graph did not move for the picture', await G(p, G => !G.M.c.nodes.some(n => !Number.isFinite(n.x))));
    check('report: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* whose clock the dates are from */
  async () => {
    const { ctx, p, errs } = await start({ timezoneId: 'America/New_York' });
    await G(p, G => {
      G.add('domain', 'example.org', {
        by: 'RDAP',
        facts: { Registered: '1995-08-31T02:00:00Z', Changed: '2019-02-03 10:00', Expires: '2031-08-30' },
      });
      G.add('event', 'The meeting', { facts: { Date: '2020-03-05 09:00' } });
      G.changed();
    });
    await report(p);
    const row = t => p.locator(`.report tr:has(td:text-matches("${t}"))`).last().innerText(),
      reg = await row('example.org: registered'),
      dates = await p.locator('.report h2:text-is("Timeline") + table').innerText();
    check('a time in UTC is turned into the reader’s', /^30 Aug 1995, 22:00/.test(reg), reg);
    check('a time without a zone is marked', /3 Feb 2019, 10:00\s*time zone not given/.test(dates), dates);
    check('own events keep the time that was typed', /5 Mar 2020, 09:00\s+The meeting/.test(dates), dates);
    check('a mere day stays that day', !/29 Aug 2031/.test(dates) && /30 Aug 2031/.test(dates), dates);
    check(
      'the head says which clock it is',
      /Dates from sources are in UTC where they say so/.test(await p.innerText('.report')),
    );
    await p.click('.casetab [role=tab]:text-is("Timeline")');
    const line = p.locator('.caseout li:has-text("example.org: registered")');
    await line.waitFor();
    check('the timeline shows the same', /1995-08-30 22:00/.test(await line.innerText()), await line.innerText());
    check('dates: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* on a phone */
  async () => {
    const { ctx, p, errs } = await start(phone);
    await small(p);
    await selected(p).locator('button:text-is("Attach evidence")').click();
    const dialog = p.locator('dialog[open]');
    await dialog.locator('label:has-text("gate.png") input').check();
    await dialog.locator('button:text-is("Save")').click();
    await selected(p).locator('.proofs .look:has-text("gate.png")').waitFor();
    await report(p);
    await p.locator('.graphpic img').waitFor();
    await p.click('.parts summary');
    const w = await p.evaluate(() => [
      document.documentElement.scrollWidth,
      innerWidth,
      document.querySelector('.graphpic img').clientWidth,
    ]);
    check('the report with its pictures fits on a phone', w[0] <= w[1] && w[2] > 250 && w[2] < w[1], w);
    // a file that belongs to something and proves a link, whose name is long
    await G(p, G => {
      const [a, b] = G.M.c.nodes,
        f = a.files[0];
      G.M.c.edges[0].files = [f];
      b.files = [f];
      a.label = 'Example Holding of the Northern and Southern Provinces';
      G.changed();
    });
    await go(p, '#/investigate/evidence');
    await p.locator('.evlist tbody tr').first().waitFor();
    const out = await p.evaluate(() => {
      const l = [...document.querySelectorAll('.evlist input, .evlist button, .evlist select')].filter(x => x.offsetWidth),
        cut = x => {
          const r = x.getBoundingClientRect();
          if (r.left < 0 || r.right > innerWidth) return true;
          for (let b = x.parentElement; b && b !== document.body; b = b.parentElement)
            if (b.scrollWidth > b.clientWidth + 1 && /auto|scroll|hidden/.test(getComputedStyle(b).overflowX)) return true;
          return false;
        };
      return [l.length, l.filter(cut).map(x => x.textContent || x.getAttribute('aria-label'))];
    });
    check('note, Save, Delete and what a file belongs to can all be reached', out[0] >= 8 && !out[1].length, out);
    check('phone: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
];
await together(jobs, e => check('a part of the test ran to its end', false, e));
await br.close();
close();
done();
