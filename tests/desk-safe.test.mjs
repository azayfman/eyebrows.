// Nothing gets lost: undo in two tabs and by keyboard, the bin, searches that were cut off, and copies of everything.
import fs from 'node:fs/promises';
import { serve, browser, context, open, checks, together, told, SLOW } from './lib.mjs';
const { check, done } = checks('desk-safe'),
  { base, close } = await serve(),
  br = await browser();
const start = async (opts, hash = '#/investigate/graph') => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, hash);
    await p.waitForSelector('textarea', { timeout: 20000 });
    return { ctx, p, errs };
  },
  later = ms => new Promise(r => setTimeout(r, ms));
/** Three items in a row, linked, in a case with a name. */
const three = p =>
  p.evaluate(async () => {
    const G = await import('./js/inv/model.js');
    await G.fresh();
    G.M.c.name = 'Case of three';
    const l = ['Alpha Ltd', 'Beta Ltd', 'Gamma Ltd'].map((t, i) =>
      Object.assign(G.add('org', t, { by: 'Register' }), { x: i * 200, y: 0 }),
    );
    l[0].note = 'my note';
    G.connect(l[0], l[1], 'owns', { by: 'Register' });
    G.connect(l[0], l[2], 'owns', { by: 'Register' });
    G.M.c.targets = [l[0].id];
    G.M.c.hand = true;
    G.changed();
    G.pick([]);
    await G.flush();
    return G.M.c.id;
  });
const state = p =>
  p.evaluate(async () => {
    const G = await import('./js/inv/model.js');
    return {
      n: G.M.c.nodes.map(n => n.label).join(),
      e: G.M.c.edges.length,
      undo: G.canUndo() && G.nextUndo(),
      layout: G.M.c.layout,
      bin: G.M.c.bin.length,
      watched: G.M.c.targets.length,
      note: G.M.c.nodes[0]?.note,
    };
  });

/** Asks again and again until the answer fits, and gives the last one. */
const until = async (ask, fits, seconds = 8) => {
  let a = await ask();
  for (const end = Date.now() + seconds * 1000 * SLOW; !fits(a) && Date.now() < end; a = await ask()) await later(100);
  return a;
};
/** The open case, as soon as it is as it should be. */
const when = (p, fits, seconds) => until(() => state(p), fits, seconds);

const jobs = [
  /* undo while the case is open in a second tab */
  async () => {
    const { ctx, p, errs } = await start();
    await three(p);
    const { p: q } = await open(ctx, base, '#/investigate/graph');
    await q.waitForSelector('textarea', { timeout: 20000 });
    await when(q, a => a.n.startsWith('Alpha'));
    await p.bringToFront();
    await p.fill('textarea', 'delta.example');
    await p.click('button:text-is("Add")');
    await when(q, a => a.n.includes('delta'));
    await later(3000); // time for the other tab to arrange and save, which it must not do
    let a = await state(p);
    check('undo is still there after another tab took over the change', a.undo === 'adding 1 item', a);
    const wrote = await q.evaluate(async () => {
      const { idb } = await import('./js/core/store.js'),
        G = await import('./js/inv/model.js'),
        one = (await idb.get('cases', G.M.c.id)).rev;
      await new Promise(r => setTimeout(r, 2500));
      return (await idb.get('cases', G.M.c.id)).rev - one;
    });
    check('a tab in which nothing was done writes nothing', wrote === 0, wrote);
    // the other tab adds something: undoing here takes back the own step only
    await q.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.step('adding 1 item');
      G.add('topic', 'from the other tab');
      G.changed();
    });
    await when(p, a => a.n.includes('from the other tab'));
    const took = await p.evaluate(async () => (await import('./js/inv/model.js')).back());
    check('the step is still known by its name', took === 'adding 1 item', took);
    a = await state(p);
    check(
      'undo takes back the own step and leaves what the other tab added',
      a.n === 'Alpha Ltd,Beta Ltd,Gamma Ltd,from the other tab',
      a,
    );
    check('two tabs without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* undo: the button, the keyboard and the name of the arrangement */
  async () => {
    const { ctx, p, errs } = await start(),
      places = () =>
        p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.map(n => [n.x, n.y].map(Math.round)).join());
    await three(p);
    // the items drift into place first. A busy computer begins that late, and they carry a speed until they are there
    const first = await places(),
      moving = () => p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.some(n => 'vx' in n));
    let before = '';
    for (let i = 0; i < 40 && (before !== (before = await places()) || before === first || (await moving())); i++)
      await p.waitForTimeout(400);
    await p.click('.gbar button:text-is("Tree")');
    await when(p, a => a.layout === 'tree');
    check('the Undo button wakes up after a new arrangement', await p.locator('.gbar button:text-is("Undo")').isEnabled());
    await p.locator('h2:has-text("Step by step")').first().click(); // the keyboard is on the page, not on the picture
    await p.keyboard.press('Control+z');
    let a = await when(p, a => a.layout === 'organic');
    const on = await p.locator('.gbar .seg button[aria-pressed="true"]').innerText();
    check(
      'Ctrl+Z works beside the graph, and brings the name of the arrangement back',
      a.layout === 'organic' && on === 'Organic',
      [a, on],
    );
    const near = (a, b) => a.split(',').every((x, i) => Math.abs(x - b.split(',')[i]) < 3);
    check('and the places', near(await places(), before), [await places(), before]);
    await p.keyboard.press('Control+y');
    check('Ctrl+Y does it again', (await when(p, a => a.layout === 'tree')).layout === 'tree');
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.pick([G.find('org', 'Alpha Ltd').id]);
    });
    await p.locator('button[data-k="del"]').click();
    a = await when(p, a => !a.n.includes('Alpha'));
    check(
      'deleting says what went and offers to undo',
      a.n === 'Beta Ltd,Gamma Ltd' && /Deleted 1 item and 2 links/.test(await told(p)),
      a,
    );
    await p.locator('h2:has-text("Step by step")').first().click();
    await p.keyboard.press('Meta+z');
    a = await when(p, a => a.e === 2);
    check('Cmd+Z brings the item back with links, note and watch', a.e === 2 && a.watched === 1 && a.note === 'my note', a);
    // on the Case desk
    await p.evaluate(() => {
      location.hash = '#/investigate/case';
    });
    await p.waitForSelector('.casetab select');
    await p.locator('.casetab select').first().selectOption('Closed');
    await p.locator('.casetab h2').first().click();
    await p.keyboard.press('Control+z');
    const st = await until(
      () => p.evaluate(async () => (await import('./js/inv/model.js')).M.c.status),
      x => x === 'Open',
    );
    check(
      'Ctrl+Z works on the Case desk and says what it did',
      st === 'Open' && /Undone: changing the state/.test(await told(p)),
      st,
    );
    check('the Case desk has an Undo button', (await p.locator('.casetab button:text-is("Undo")').count()) === 1);
    // while typing, the keys belong to the text
    await p.locator('.casetab textarea').first().fill('some words');
    await p.keyboard.press('Control+z');
    await p.waitForTimeout(200);
    check('while typing, Ctrl+Z leaves the case alone', (await state(p)).n.startsWith('Alpha'));
    check('undo without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* the bin, after a reload */
  async () => {
    const { ctx, p, errs } = await start({ kept: true });
    const id = await three(p);
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.remove([G.find('org', 'Alpha Ltd').id]);
      G.remove([G.find('org', 'Beta Ltd').id]);
      await G.flush();
    });
    await p.reload();
    await p.waitForSelector('textarea');
    await p.locator('button:text-is("Bin (2)")').click();
    await p.waitForSelector('dialog button:text-is("Put back")');
    // the item first, then the one its link leads to: the link comes back with the second
    await p.locator('dialog button[aria-label*="Alpha"]').click();
    const mid = await when(p, a => a.e === 1);
    await p.locator('dialog button[aria-label*="Beta"]').click();
    const a = await when(p, a => a.e === 2 && !a.bin);
    await p.locator('dialog button:text-is("Close")').click();
    check(
      'deleted items come back from the bin after a reload, with their links',
      mid.e === 1 && a.e === 2 && a.bin === 0 && a.watched === 1,
      [mid, a],
    );
    // a whole case, with evidence
    await p.evaluate(async id => {
      const { idb } = await import('./js/core/store.js');
      await idb.put('files', {
        id: 'f1',
        case: id,
        name: 'proof.txt',
        type: 'text/plain',
        size: 3,
        sha: 'x',
        at: 1,
        blob: new Blob(['abc']),
      });
    }, id);
    await p.locator('.list button[aria-label="Delete Case of three"]').click();
    await p.click('dialog button:text-is("Delete it")');
    const gone = await until(
      () => p.evaluate(async () => (await (await import('./js/inv/model.js')).cases()).length),
      n => !n,
    );
    await p.reload();
    await p.waitForSelector('textarea');
    await p.locator('button:text-is("Bin")').first().click();
    await p.locator('dialog button[aria-label="Put back Case of three"]').click();
    await until(
      () => p.evaluate(async () => (await (await import('./js/inv/model.js')).cases()).length),
      n => n === 1,
    );
    const back = await p.evaluate(async id => {
      const G = await import('./js/inv/model.js'),
        { idb } = await import('./js/core/store.js');
      await G.open(id);
      return { n: G.M.c.nodes.length, name: G.M.c.name, files: (await idb.all('files')).length, dropped: G.M.c.dropped };
    }, id);
    check('a deleted case comes back with its evidence', gone === 0 && back.n === 3 && back.files === 1 && !back.dropped, [
      gone,
      back,
    ]);
    // after 30 days it is gone
    await p.evaluate(async id => {
      const { idb } = await import('./js/core/store.js'),
        G = await import('./js/inv/model.js');
      await G.dropCase(id);
      await idb.change('cases', id, c => ({ ...c, dropped: Date.now() - 31 * 864e5 }));
    }, id);
    await p.reload();
    await p.waitForSelector('textarea');
    const left = await until(
      () =>
        p.evaluate(async id => {
          const { idb } = await import('./js/core/store.js');
          return [!!(await idb.get('cases', id)), (await idb.all('files')).length];
        }, id),
      l => !l[0] && !l[1],
      20,
    );
    check('after 30 days the bin is emptied, evidence included', !left[0] && left[1] === 0, left);
    check('bin without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* a search that is cut off by a reload */
  async () => {
    let slow = 60000;
    const dns = async () => (await later(slow), { Status: 0, Answer: [{ type: 1, data: '192.0.2.7' }] });
    const { ctx, p, errs } = await start({ kept: true, answers: { 'dns.google': dns, 'cloudflare-dns.com': dns } });
    const bar = p.locator('.gwrap .jobbar');
    check('without a search there is no bar', !(await bar.isVisible()));
    await p
      .locator('details[data-recipe="who"] summary, details:has(summary:text-is("Quick footprint")) summary')
      .first()
      .click();
    await p.locator('details[open] input').first().fill('cut.example');
    await p.locator('details[open] button:text-is("Start")').first().click();
    await bar.waitFor({ state: 'visible' });
    const said = await bar.innerText(),
      where = await bar.boundingBox();
    check(
      'a running search shows over the graph: name, how far, and Stop',
      /cut\.example/.test(said) && /\d+ of \d+/.test(said) && /Stop/.test(said),
      said,
    );
    check('it is on the screen', where.y > 0 && where.y < 300, where);
    await until(
      () =>
        p.evaluate(async () => {
          const G = await import('./js/inv/model.js'),
            { idb } = await import('./js/core/store.js');
          return (await idb.get('cases', G.M.c.id))?.jobs.length;
        }),
      n => n === 1,
    );
    await p.reload();
    await p.waitForSelector('textarea');
    await bar.locator('button:text-is("Go on")').waitFor();
    const cut = await bar.innerText(),
      log = await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.log.map(x => x.text).join(' | '));
    check(
      'after a reload it says that the search was interrupted, and how far it was',
      /was interrupted after \d+ of \d+ lookups/.test(cut) && /was cut off/.test(log),
      [cut, log],
    );
    slow = 50;
    await bar.locator('button:text-is("Go on")').click();
    await until(
      () => told(p),
      t => /Finished/.test(t),
      40,
    );
    const end = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      return { ip: !!G.find('ip', '192.0.2.7'), jobs: G.M.c.jobs.length, log: G.M.c.log.slice(-3).map(x => x.text) };
    });
    check('and it goes on to the end', end.ip && end.jobs === 0 && /Finished/.test(end.log.join()), end);
    check(
      'the bar goes away with it',
      !(await until(
        () => bar.isVisible(),
        x => !x,
      )),
    );
    check('cut-off search without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* everything in one file */
  async () => {
    const { ctx, p, errs } = await start({ kept: true, acceptDownloads: true });
    const id = await three(p);
    await p.evaluate(async id => {
      const G = await import('./js/inv/model.js'),
        { idb } = await import('./js/core/store.js'),
        { sha256 } = await import('./js/inv/evidence.js'),
        blob = new Blob(['abc']);
      await idb.put('files', {
        id: 'f1',
        case: id,
        name: 'proof.txt',
        type: 'text/plain',
        size: 3,
        sha: await sha256(blob),
        at: 1,
        note: 'seen',
        blob,
      });
      await G.fresh();
      G.M.c.name = 'Second case';
      G.add('topic', 'second');
      G.changed();
      await G.flush();
    }, id);
    const box = p.locator('.stack:has(button:text-is("Save everything"))');
    const [d] = await Promise.all([p.waitForEvent('download'), box.locator('button:text-is("Save everything")').click()]),
      file = await d.path();
    check('all cases go into one ZIP', /^highbrow-\d{4}-\d\d-\d\d\.zip$/.test(d.suggestedFilename()), d.suggestedFilename());
    const said = await until(
      () => box.innerText(),
      t => /Last copy of everything: just now/.test(t),
    );
    check('it says when the last copy was made', /Last copy of everything: just now/.test(said), said);
    const data = await fs.readFile(file);
    // on another device
    const other = await start({ kept: true });
    const load = async q => {
      const [c] = await Promise.all([
        q.waitForEvent('filechooser'),
        q.locator('.stack button:text-is("Open everything")').click(),
      ]);
      await c.setFiles({ name: 'highbrow.zip', mimeType: 'application/zip', buffer: data });
      // the settings that are in the file too have a test of their own, tests/backup.test.mjs
      const ask = q.locator('dialog[aria-label="What should be loaded?"]');
      await ask.locator('label:has-text("Settings") input').uncheck();
      await ask.locator('button:text-is("Go on")').click();
      await ask.waitFor({ state: 'detached' });
    };
    const all = q =>
      q.evaluate(async () => {
        const G = await import('./js/inv/model.js'),
          { idb } = await import('./js/core/store.js');
        await G.flush();
        return {
          cases: (await G.cases()).map(c => `${c.name}:${c.nodes.length}`).sort(),
          files: (await idb.all('files')).map(f => f.name + f.note),
          bin: (await G.dropped()).length,
        };
      });
    await load(other.p);
    await until(
      () => told(other.p),
      t => /2 cases opened/.test(t),
    );
    let r = await all(other.p);
    check(
      'and open on another device, evidence included',
      r.cases.join() === 'Case of three:3,Second case:1' && r.files.join() === 'proof.txtseen',
      r,
    );
    // a second time nothing doubles
    await load(other.p);
    const again = await until(
      () => told(other.p),
      t => /here already/.test(t),
    );
    r = await all(other.p);
    check(
      'opened twice, nothing is doubled',
      /2 cases were here already/.test(again) && r.cases.length === 2 && r.files.length === 1,
      r,
    );
    // a case that was changed here since stays, and the person is asked
    await other.p.evaluate(async id => {
      const G = await import('./js/inv/model.js');
      await G.open(id);
      G.step('x');
      G.add('topic', 'added here');
      G.changed();
      await G.flush();
    }, id);
    await load(other.p);
    await other.p.locator('dialog button:text-is("Go on")').click();
    await until(
      () => told(other.p),
      t => /newer here and stayed/.test(t),
    );
    r = await all(other.p);
    check('a newer case is never written over', r.cases.includes('Case of three:4') && r.cases.length === 2, r);
    // changes without a copy are mentioned after the chosen time
    const t = await other.p.evaluate(async () => {
      const { remind } = await import('./js/inv/copies.js'),
        { idb } = await import('./js/core/store.js'),
        G = await import('./js/inv/model.js');
      for (const c of await G.cases())
        await idb.change('cases', c.id, x => ({ ...x, created: Date.now() - 40 * 864e5, updated: Date.now() - 30 * 864e5 }));
      await remind();
      return document.querySelector('#toasts').innerText;
    });
    check('it reminds of changes that are in no file', /changes that are in no file yet/.test(t), t);
    check('copies without errors', !errs.length && !other.errs.length, errs.concat(other.errs).join(' | '));
    await other.ctx.close();
    await ctx.close();
  },
  /* an older file that was opened here does not count as newer than the copy of everything */
  async () => {
    const { ctx, p, errs } = await start({ kept: true });
    const id = await three(p),
      stored = q =>
        q.evaluate(async id => {
          const { idb } = await import('./js/core/store.js');
          return idb.get('cases', id);
        }, id),
      old = await stored(p);
    await later(30);
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.step('x');
      G.add('org', 'Delta Ltd');
      G.changed();
      await G.flush();
    });
    const late = await stored(p);
    check('a change makes a case newer', late.updated > old.updated && late.nodes.length === 4, [old.updated, late.updated]);

    const other = await start({ kept: true }),
      q = other.p;
    await q.evaluate(
      async json => {
        const { openFile } = await import('./js/inv/files.js'),
          G = await import('./js/inv/model.js');
        await openFile(new File([json], 'old.json', { type: 'application/json' }));
        await G.flush();
        // the picture arranges itself, which is saved too
        G.M.c.hand = false;
        G.touch();
        await G.flush();
      },
      JSON.stringify({ ...old, hand: false }),
    );
    await q.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.M.c.nodes[1].x += 40;
      G.touch();
      await G.flush();
    });
    const opened = await stored(q);
    check(
      'a case from a file is as old as the file says, also after it was saved here',
      opened.updated === old.updated && opened.nodes.length === 3 && opened.rev > 1,
      [old.updated, opened.updated, opened.rev],
    );
    const all = c =>
      q.evaluate(async c => {
        const { openAll } = await import('./js/inv/copies.js'),
          file = o => new Blob([JSON.stringify(o)]);
        window.opening = openAll(
          new Map([
            ['highbrow.json', file({ cases: [{ id: c.id, name: c.name, dir: 'cases/001/' }] })],
            ['cases/001/case.json', file(c)],
          ]),
        );
      }, c);
    await all(late);
    const ask = q.locator('dialog[open]');
    await ask.waitFor();
    const words = await ask.evaluate(d => d.textContent);
    check(
      'the copy with the later change is called the newer one, with what is in each',
      /Newer in the file/.test(words) && !/Newer here/.test(words) && /In the file: 4 items.*Here: 3 items/.test(words),
      words,
    );
    await ask.locator('button:text-is("Go on")').click();
    await q.evaluate(() => window.opening);
    const now = await stored(q),
      bin = await q.evaluate(async () => (await (await import('./js/inv/model.js')).dropped()).map(c => c.nodes.length));
    check('and it is the one that is kept, with the other in the bin', now.nodes.length === 4 && bin.join() === '3', [
      now.nodes.length,
      bin,
    ]);
    // the other way round: the older file brings something that was deleted here since
    await q.evaluate(async id => {
      const G = await import('./js/inv/model.js');
      await G.open(id);
      G.step('x');
      G.remove([G.find('org', 'Gamma Ltd').id]);
      G.changed();
      await G.flush();
    }, id);
    await all(late);
    await ask.waitFor();
    const back = await ask.evaluate(d => d.textContent);
    check(
      'what only the older one has is named before anything is chosen',
      /Newer here/.test(back) && /Only in the older one: 1 item \(Gamma Ltd\) and 1 link/.test(back),
      back,
    );
    await ask.locator('button:text-is("Cancel")').click();
    await q.evaluate(() => window.opening);
    check('an older file without errors', !errs.length && !other.errs.length, errs.concat(other.errs).join(' | '));
    await other.ctx.close();
    await ctx.close();
  },
];
let broken = '';
await together(jobs, e => (broken += e.stack));
check('nothing broke off', !broken, broken);
await br.close();
close();
done();
