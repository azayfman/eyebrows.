// Things of one case brought into another: what is the same becomes one item that has all of it, what differs stays two, evidence and
// sources go along, nothing is lost in either case, and it can be taken back.
import { serve, browser, context, open, checks, together, phone, until } from './lib.mjs';
const { check, done } = checks('desk-bring'),
  { base, close } = await serve(),
  br = await browser(),
  all = [];
const start = async opts => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, '#/investigate/graph');
    await p.waitForSelector('.desk.graph canvas', { timeout: 30000 });
    all.push([ctx, errs]);
    return p;
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  /** Two cases, “Target” and “Source”, which is open. */
  two = p =>
    G(p, async G => {
      const { idb } = await import('./js/core/store.js'),
        ids = {};
      G.M.c.name = 'Target';
      const acme = G.add('org', 'Acme Ltd', { facts: { LEI: '5493001KJTIIGC8Y1R12', Country: 'Malta' }, by: 'GLEIF' });
      G.add('person', 'Jane Roe', { facts: { Born: '1975-02-03' }, by: 'You' });
      G.add('person', 'Sam Poe', { by: 'Some register' });
      G.add('domain', 'example.org', { note: 'old note' });
      G.connect(acme, G.add('place', 'Valletta', { lat: 35.9, lon: 14.51 }), 'located in', { by: 'GLEIF', about: { Since: '2009' } }); // prettier-ignore
      G.changed();
      await G.flush();
      ids.target = G.M.c.id;
      await G.fresh();
      G.M.c.name = 'Source';
      G.M.c.summary = 'What was known there.';
      const a = G.add('org', 'ACME Limited', { facts: { LEI: '5493001KJTIIGC8Y1R12', Country: 'Cyprus', Founded: '2009' }, by: 'Other register' }), // prettier-ignore
        jane = G.add('person', 'Jane Roe', { facts: { Born: '1961-05-05' } }),
        sam = G.add('person', 'Sam Poe', { by: 'Another register' }),
        site = G.add('domain', 'example.org', { note: 'new note' }),
        extra = G.add('topic', 'Only there');
      G.connect(a, jane, 'director', { by: 'Other register', c: 2 });
      G.connect(a, site, 'website');
      G.connect(extra, site, 'about');
      G.connect(a, G.add('place', 'Valletta', { lat: 35.9, lon: 14.51 }), 'located in', { by: 'Other register', about: { Since: '2011' } }); // prettier-ignore
      a.files = [{ sha: 'aa', name: 'proof.txt' }];
      G.M.c.targets = [site.id];
      G.answer('Who is it?', 'Jane Roe.', 'Claude');
      const file = { type: 'text/plain', size: 3, at: 1e12, note: '', blob: new Blob(['abc']) };
      await idb.put('files', { ...file, id: 'f1', case: G.M.c.id, name: 'proof.txt', sha: 'aa' });
      await idb.put('files', { ...file, id: 'f2', case: G.M.c.id, name: 'other.txt', sha: 'bb' });
      G.changed();
      await G.flush();
      return { ...ids, source: G.M.c.id, items: [a.id, jane.id, sam.id, site.id] };
    }),
  look = (p, id) =>
    G(
      p,
      async (G, id) => {
        const { idb } = await import('./js/core/store.js'),
          c = await idb.get('cases', id),
          name = i => c.nodes.find(n => n.id === i)?.label;
        return {
          names: c.nodes.map(n => n.label).sort(),
          nodes: c.nodes,
          links: c.edges.map(e => `${name(e.a)} ${e.label} ${name(e.b)}`).sort(),
          files: (await idb.files(id)).map(f => f.name).sort(),
          watched: c.targets.map(name),
          qa: c.qa.length,
          summary: c.summary,
          log: c.log.at(-1)?.text,
        };
      },
      id,
    );

const rules = async () => {
  const p = await start(),
    k = await two(p),
    there = await look(p, k.source),
    r = await G(
      p,
      async (G, k) => {
        const B = await import('./js/inv/bring.js'),
          r = await B.bring(G.M.c, k.target, k.items);
        window.BACK = r.back;
        return { added: r.added, met: r.met, files: r.files, open: G.M.c.name };
      },
      k,
    ),
    t = await look(p, k.target),
    acme = t.nodes.filter(n => n.kind === 'org'),
    site = t.nodes.filter(n => n.label === 'example.org');
  check('what is the same is one item, by its number too', r.met === 2 && acme.length === 1 && site.length === 1, [r, t.names]);
  check(
    'it has the details of both, and an answer that differs says where it is from',
    acme[0].facts.Country === 'Malta' && acme[0].facts['Country (in “Source”)'] === 'Cyprus' && acme[0].facts.Founded === '2009',
    acme[0].facts,
  );
  check('with who said so', acme[0].said.Founded.join() === 'Other register' && acme[0].said.Country.join() === 'GLEIF', acme[0].said); // prettier-ignore
  check('notes of both are kept', site[0].note === 'old note\nnew note', site[0].note);
  const janes = t.nodes.filter(n => n.label === 'Jane Roe');
  check('two people of one name with other birthdays stay two', janes.length === 2, janes);
  const sams = t.nodes.filter(n => n.label === 'Sam Poe');
  check(
    'two of whom nothing more is known stay two, with an offer to join them',
    sams.length === 2 && t.links.includes('Sam Poe same name Sam Poe'),
    t.links,
  );
  check(
    'the links between the items came along, those to others did not',
    t.links.includes('Acme Ltd director Jane Roe') && t.links.includes('Acme Ltd website example.org') && !t.names.includes('Only there'), // prettier-ignore
    t.links,
  );
  check(
    'the evidence of these items came along, and no other',
    t.files.join() === 'proof.txt' && acme[0].files[0].sha === 'aa',
    t,
  );
  check('the history says so', /copied items from “Source”/.test(t.log), t.log);
  const now = await look(p, k.source);
  check('the other case is as it was', JSON.stringify(now.nodes) === JSON.stringify(there.nodes) && now.files.length === 2 && r.open === 'Source'); // prettier-ignore
  const back = await p.evaluate(() => window.BACK()),
    u = await look(p, k.target);
  check('all of it can be taken back', back && u.names.length === 5 && u.links.length === 1 && !u.files.length, u);
  check('and the note is the old one', u.nodes.find(n => n.label === 'example.org').note === 'old note');
  /* twice */
  const again = await G(
    p,
    async (G, k) => {
      const B = await import('./js/inv/bring.js');
      await B.bring(G.M.c, k.target, k.items);
      const r = await B.bring(G.M.c, k.target, k.items);
      window.BACK = r.back;
      return { added: r.added, files: r.files };
    },
    k,
  );
  const w = await look(p, k.target);
  check('copying the same twice adds nothing', again.added === 0 && w.names.length === 7 && w.files.length === 1, [
    again,
    w.names,
  ]);
  await G(p, async (G, k) => (await G.open(k.target), G.add('topic', 'Later'), G.changed(), G.flush()), k);
  check('it is not taken back over a later change', (await p.evaluate(() => window.BACK())) === false);
  check('and that change is there', (await look(p, k.target)).names.includes('Later'));
  /* from a case that came in a file */
  const file = await G(
    p,
    async (G, k) => {
      const c = { id: 'HB-FILE', name: 'Shared', nodes: [{ id: 'a', kind: 'org', label: 'Filed AG', by: 'GLEIF', facts: { Seat: 'Bern' } }], edges: [], log: [], qa: [{ q: 'Q', a: 'A', by: 'Claude', t: 1 }] }; // prettier-ignore
      await G.load(c, 'shared.json');
      await G.flush();
      const B = await import('./js/inv/bring.js');
      await B.bring(G.M.c, k.target);
      await G.open(k.target);
      const n = G.M.c.nodes.find(n => n.label === 'Filed AG');
      return { by: n.by, said: n.said.Seat, qa: G.M.c.qa.find(x => x.q === 'Q') };
    },
    k,
  );
  check(
    'what only a file says is told as that in the other case too',
    file.by === 'GLEIF, as the file “shared.json” says' && file.said[0] === file.by && file.qa.file === 'shared.json',
    file,
  );
};
const hands = on => async () => {
  const p = await start(on === 'phone' ? phone : {}),
    say = t => `${on}: ${t}`,
    k = await two(p);
  await G(p, (G, k) => G.pick(k.items.slice(0, 2)), k);
  if (on === 'phone') await p.click('.selbar button:text-is("Details")');
  await p.click('button[data-k="bring"]');
  const d = p.locator('dialog');
  await d.locator('.caselist button', { hasText: 'Target' }).click();
  await d.getByText('“Target” got 1 new item, 1 item that was there already').waitFor();
  check(say('chosen items go to another case, and the window says what came of it'), true);
  await d.locator('button:text-is("Take it back")').click();
  await d.getByText('is as it was before').waitFor();
  check(say('which can be taken back'), (await look(p, k.target)).names.length === 5);
  await d.locator('button:text-is("Done")').click();
  await p.click('button[data-k="bring"]');
  await d.locator('input[name=name]').fill('Third');
  await d.locator('button:text-is("Copy to a new case")').click();
  await d.locator('button:text-is("Open that case")').click();
  await until(p, async () => (await import('./js/inv/model.js')).M.c.name === 'Third');
  const third = await G(p, G => G.M.c.nodes.map(n => n.label).join());
  check(say('or to a new case, which opens'), third === 'ACME Limited,Jane Roe', third);
  /* a whole case */
  await G(p, (G, k) => G.open(k.target), k);
  const entry = async t => {
    await p.click('.savebtn, .casename, [aria-haspopup=menu][class*=case]').catch(() => {});
    await p.locator('.menu button', { hasText: t }).click();
  };
  await entry('Join another case into this one');
  await d.locator('.caselist button', { hasText: 'Source' }).click();
  await p.locator('#toasts', { hasText: 'came' }).waitFor();
  const now = () =>
    G(p, G => ({ n: G.M.c.nodes.length, qa: G.M.c.qa.length, summary: G.M.c.summary, watched: G.M.c.targets.map(i => G.node(i)?.label), undo: G.nextUndo() })); // prettier-ignore
  const j = await now();
  check(
    say('a whole case comes with its questions, summary and watched items'),
    j.n === 8 && j.qa === 1 && j.summary === 'What was known there.' && j.watched.join() === 'example.org',
    j,
  );
  const line = await G(p, G => G.M.c.edges.filter(e => e.label === 'located in').map(e => e.facts));
  check(
    say('a link that both cases have keeps what each of them says'),
    line.length === 1 && line[0].Since === '2009' && line[0]['Since (in “Source”)'] === '2011',
    line,
  );
  await p.click('#toasts button:text-is("Undo")');
  const u = await now();
  check(say('one Undo takes all of it back'), u.n === 5 && u.qa === 0 && !u.summary && !u.watched.length, u);
  await G(p, G => G.forth());
  const f = await now();
  check(say('and it can be done again'), f.n === 8 && f.qa === 1, f);
  await G(p, G => G.back());
  await entry('Duplicate this case');
  await until(p, async () => (await import('./js/inv/model.js')).M.c.name === 'Target (copy)');
  const c = await G(p, async G => (await G.cases()).map(c => `${c.name} ${c.nodes.length}`).sort().join()); // prettier-ignore
  check(say('the open case can be duplicated, and its copy opens'), c === 'Source 6,Target (copy) 5,Target 5,Third 2', [
    c,
    await G(p, G => [G.M.c.name, G.M.c.id, G.state.ok]),
    await p.innerText('#toasts'),
  ]);
};
await together([rules, hands('desktop'), hands('phone')], e =>
  check('no step fails', false, e.stack.split('\n').slice(0, 6).join(' ')),
);
for (const [ctx, errs] of all) {
  check('no errors on the page', !errs.length, errs);
  await ctx.close();
}
await br.close();
close();
done();
