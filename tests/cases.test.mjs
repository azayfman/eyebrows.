// Cases and evidence must never be lost, overwritten or able to lock the section up.
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('cases'),
  { base, close } = await serve(),
  br = await browser();
const G = './js/inv/model.js',
  ready = p => p.waitForSelector('textarea', { timeout: 20000 }),
  labels = p => p.evaluate(async m => (await import(m)).M.c.nodes.map(n => n.label).sort(), G),
  addOne = (p, label, kind = 'topic') =>
    p.evaluate(
      async ([m, l, k]) => {
        const G = await import(m);
        G.step();
        G.add(k, l);
        G.changed();
      },
      [G, label, kind],
    ),
  stored = (p, id) => p.evaluate(async id => (await import('./js/core/store.js')).idb.get('cases', id), id),
  start = async (opts, hash = '#/investigate/graph') => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, hash);
    await ready(p);
    return { ctx, p, errs };
  };

await Promise.all([
  /* two tabs with the same case */
  (async () => {
    const { ctx, p, errs } = await start();
    await addOne(p, 'first');
    await p.evaluate(async m => (await import(m)).flush(), G);
    const { p: q, errs: errs2 } = await open(ctx, base, '#/investigate/graph');
    await ready(q);
    check('a second tab opens the same case', (await labels(q)).join() === 'first', await labels(q));
    // both change it within the same half second
    await Promise.all([addOne(p, 'from tab one'), addOne(q, 'from tab two')]);
    await p.waitForTimeout(1800);
    const want = 'first,from tab one,from tab two';
    check('two tabs: both changes are kept (tab one)', (await labels(p)).join() === want, await labels(p));
    check('two tabs: both changes are kept (tab two)', (await labels(q)).join() === want, await labels(q));
    // a deletion in one tab is not undone by the other
    await p.evaluate(async m => {
      const G = await import(m);
      G.remove([G.find('topic', 'first').id]);
    }, G);
    await p.waitForTimeout(1200);
    await addOne(q, 'later');
    await p.waitForTimeout(1500);
    check('two tabs: a deletion stays deleted', !(await labels(q)).includes('first') && !(await labels(p)).includes('first'));
    check('two tabs: later changes arrive', (await labels(p)).includes('later'), await labels(p));
    check('two tabs without errors', !errs.length && !errs2.length, errs.concat(errs2).join(' | '));
    await ctx.close();
  })(),
  /* leaving a case or the page straight after a change */
  (async () => {
    const { ctx, p, errs } = await start();
    await addOne(p, 'kept one');
    const id = await p.evaluate(async m => {
      const G = await import(m),
        id = G.M.c.id;
      await G.fresh(); // no waiting for the half second
      return id;
    }, G);
    check('a change just before starting a new case is saved', (await stored(p, id))?.nodes.length === 1);
    await addOne(p, 'typed just before closing');
    await p.reload(); // at once
    await ready(p);
    check('a change just before a reload is saved', (await labels(p)).join() === 'typed just before closing', await labels(p));
    await p.evaluate(async m => {
      const G = await import(m);
      await G.fresh();
      G.M.c.summary = 'Only a summary';
      G.touch();
      await G.flush();
    }, G);
    check(
      'a case with only a summary is saved',
      await p.evaluate(async m => (await (await import(m)).cases()).some(c => c.summary === 'Only a summary'), G),
    );
    check('leaving a case without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* storage full */
  (async () => {
    const { ctx, p } = await start();
    await p.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v) {
        if (!window.full) return put.call(this, v);
        const t = this.transaction,
          q = put.call(this, v);
        // what browsers do when the disk is full: the write is accepted, then the whole transaction is aborted
        q.addEventListener('success', () => t.abort());
        return q;
      };
      window.full = true;
    });
    await addOne(p, 'does not fit');
    await p.waitForSelector('.caseid:has-text("Not saved")', { timeout: 5000 }).catch(() => {});
    check('storage full: the case says it is not saved', (await p.innerText('.caseid')).includes('Not saved'));
    const kept = await p.evaluate(async () => {
      location.hash = '#/investigate/evidence';
      const dt = new DataTransfer();
      dt.items.add(new File(['abc'], 'proof.txt', { type: 'text/plain' }));
      let drop;
      for (let i = 0; i < 100 && !drop; i++) {
        await new Promise(r => setTimeout(r, 100));
        drop = [...document.querySelectorAll('.drop')].find(d => d.offsetParent);
      }
      drop.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 900));
      return document.querySelector('#toasts').textContent;
    });
    check('storage full: evidence says it was not kept', kept.includes('proof.txt') && kept.includes('NOT kept'), kept);
    await p.evaluate(async m => {
      window.full = false;
      await (await import(m)).flush();
    }, G);
    check('storage free again: the case is saved', (await p.innerText('.caseid')).includes('Saved'));
    await ctx.close();
  })(),
  /* damaged files */
  (async () => {
    const { ctx, p, errs } = await start();
    const r = await p.evaluate(async m => {
      const G = await import(m),
        out = [];
      const node = (id, more) => ({ id, kind: 'person', label: 'Ann', x: 0, y: 0, ...more });
      for (const o of [
        { nodes: [node('a', { facts: null })], edges: [], log: 'x', targets: null, qa: {}, posts: 5, name: { a: 1 } },
        { nodes: [node('a', { kind: 'constructor' }), node('a'), null, 7, { label: '' }], edges: [null, { a: 'a', b: 'zz' }] },
        {
          id: '../..',
          nodes: [node(5, { url: 'javascript:alert(1)', color: 'red;x', lat: 'x', lon: 4 })],
          edges: [],
          created: 'soon',
          log: [null, { text: 3 }],
        },
      ]) {
        await G.load(o);
        await G.flush();
        out.push(G.M.c);
      }
      const no = await G.load({ nodes: 1 }).catch(e => e.message);
      return { out, no };
    }, G);
    const [a, b, c] = r.out;
    check('damaged case: lists and facts are repaired', Array.isArray(a.log) && Array.isArray(a.targets) && a.nodes[0].facts, a);
    check(
      'damaged case: unknown kinds and doubled ids are repaired',
      b.nodes.length === 2 && b.nodes[0].kind === 'topic' && b.nodes[0].id !== b.nodes[1].id && !b.edges.length,
      b,
    );
    check(
      'damaged case: unsafe link, colour, place and id are dropped',
      !c.nodes[0].url && !c.nodes[0].color && c.nodes[0].lat == null && /^HB-/.test(c.id) && Number.isFinite(c.created),
      c,
    );
    check('not a case at all is refused', /not a saved investigation/.test(r.no), r.no);
    // a bad record that is already stored (from an older version) must not lock the section
    await p.evaluate(async () => {
      const s = await import('./js/core/store.js');
      await s.idb.put('cases', {
        id: 'HB-BAD',
        nodes: [{ id: 'q', kind: 'constructor', label: 'Old', facts: null }],
        edges: null,
        log: 'x',
      });
      sessionStorage.setItem('hb.case', 'HB-BAD');
      s.put('case', 'HB-BAD');
    });
    for (const h of ['graph', 'case', 'evidence']) {
      await p.goto(base + '#/investigate/' + h);
      await p.reload();
      await p.waitForSelector('#view .panel', { timeout: 15000 }).catch(() => {});
      check('a damaged stored case still opens: ' + h, (await p.locator('#view .panel').count()) > 0);
    }
    check('damaged cases without errors', !errs.length, errs.slice(0, 3).join(' | '));
    await ctx.close();
  })(),
]);
await br.close();
close();
done();
