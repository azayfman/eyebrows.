// The graph on its own after a search, the saved picture, and choosing among many that share a name.
import { serve, browser, context, open, checks, together, phone, SLOW } from './lib.mjs';
const { check, done } = checks('desk-pick'),
  { base, close } = await serve(),
  br = await browser();
const start = async (opts, hash = '#/investigate/graph', sign = 'textarea') => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, hash);
    await p.waitForSelector(sign, { timeout: 20000 });
    return { ctx, p, errs };
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  selected = p => p.locator('.panel', { has: p.locator('header span:text-is("Selected")') });
const text = l => l.innerText();
/** Waits until f gives true. */
const until = async (p, f, ms = 8000) => {
  for (const end = Date.now() + ms * SLOW; Date.now() < end; await p.waitForTimeout(80)) if (await f()) return true;
  return false;
};
/** A company with 21 entries that may be it, some of them with a board of their own. */
const many = (p, k = 21) =>
  G(
    p,
    (G, k) => {
      const n = G.add('org', 'Example AG');
      n.done = { gleif: Date.now() };
      for (let i = 0; i < k; i++) {
        const o = G.add(
          'org',
          `Example AG (${['Slovakia', 'Norway', 'Germany'][i % 3]}, register ${1000 + i})`,
          {
            by: i % 2 ? 'GLEIF' : 'Business register',
            facts: {
              'Registered in': ['Slovakia', 'Norway', 'Germany'][i % 3],
              LEI: '5299000000000000' + String(1000 + i),
              Registered: `20${String(i).padStart(2, '0')}-03-04`,
              'Entity status': 'Active',
            },
          },
          { node: n, rel: 'may be', c: 1, via: 'gleif' },
        );
        if (i < 3) G.add('person', `Jane Roe ${i}`, { by: 'GLEIF' }, { node: o, rel: 'directed by', c: 3 });
      }
      G.changed();
      G.pick([n.id]);
      return n.id;
    },
    k,
  );
const jobs = [
  /* the same, faster than the screen can show them: nobody is stopped halfway */
  async () => {
    const { ctx, p } = await start();
    await G(p, async G => {
      const m = G.add('org', 'Example Holding AG');
      G.changed();
      for (let w = 0, k = 0; w < 6; w++) {
        for (let i = 0; i < 9; i++, k++) G.connect(m, G.add('person', `Jane Roe ${k}`), 'directed by');
        G.changed();
        await new Promise(r => setTimeout(r));
      }
    });
    const close = () =>
      G(p, G => {
        const l = G.M.c.nodes;
        return l.flatMap((a, i) => l.slice(0, i).filter(b => Math.hypot(a.x - b.x, a.y - b.y) < 34)).length;
      });
    check(
      'results that come at once do not lie on each other either',
      await until(p, async () => !(await close())),
      await close(),
    );
    await ctx.close();
  },
  /* many results in quick succession, and the picture of them */
  async () => {
    const { ctx, p, errs } = await start({ acceptDownloads: true });
    await p.evaluate(() => {
      const C = CanvasRenderingContext2D.prototype,
        { fillText } = C;
      C.fillText = function (t, ...a) {
        window.wrote?.push([String(t), a[0], this.canvas.width]);
        return fillText.call(this, t, ...a);
      };
    });
    await G(p, async G => {
      const kinds = ['org', 'person', 'place', 'domain', 'event', 'document'],
        m = G.add('org', 'Example Holding AG');
      G.changed();
      for (let w = 0, k = 0; w < 8; w++) {
        for (let i = 0; i < 9; i++, k++) {
          const n = G.add(kinds[k % 6], `Example ${['Works', 'Services', 'Trading'][k % 3]} ${k} of Slovakia, in the register`);
          G.connect(k > 30 && k % 3 === 0 ? G.M.c.nodes[1 + (k % 7)] : m, n, 'owns');
        }
        G.changed();
        await new Promise(r => setTimeout(r, 90));
      }
    });
    const overlap = () =>
      G(p, G => {
        const l = G.M.c.nodes;
        let k = 0;
        for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) k += Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y) < 34;
        return k;
      });
    check(
      'results that come in quickly do not lie on each other',
      await until(p, async () => !(await overlap())),
      await overlap(),
    );
    await p.evaluate(() => (window.wrote = []));
    await p.click('button:text-is("Save a copy")');
    const [file] = await Promise.all([p.waitForEvent('download'), p.locator('text=Picture of the graph').click()]);
    check('a picture is saved', /\.png$/.test(file.suggestedFilename()));
    const w = await p.evaluate(() => window.wrote.map(x => x[0])),
      names = await G(p, G => G.M.c.nodes.map(n => n.label)),
      there = x => w.some(t => t === x || (t.endsWith('…') && t.length > 12 && x.startsWith(t.slice(0, -1).trim())));
    check('the picture names the main item', w.includes('Example Holding AG'));
    const gone = names.filter(x => !there(x));
    check('and every other item, beside it or in the list of numbers', !gone.length, gone.slice(0, 5));
    check('picture: no errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* added from another page, with the graph never opened and with it out of sight: the report has a picture that can be read */
  ...[false, true].map(built => async () => {
    const t = built ? 'graph out of sight' : 'graph never opened',
      { ctx, p, errs } = await start({}, built ? undefined : '#/investigate/corporate', built ? undefined : 'main input'),
      go = h => p.evaluate(h => (location.hash = h), h),
      /** How many of these circles lie on each other. */
      over = l => l.flatMap(([x, y], i) => l.slice(0, i).filter(([a, b]) => Math.hypot(a - x, b - y) < 34)).length,
      spots = () => G(p, G => G.M.c.nodes.map(n => [n.x, n.y]));
    if (built) {
      await go('#/investigate/corporate');
      await p.locator('main input').first().waitFor();
    }
    await p.evaluate(() => {
      const C = CanvasRenderingContext2D.prototype,
        { arc } = C;
      window.circles = new Map();
      C.arc = function (x, y, r, ...a) {
        // each item has a ground of its own size under its symbol; the picture is drawn outside the page
        if (!this.canvas.isConnected && r >= 17) window.circles.set(`${x} ${y}`, [x, y]);
        return arc.call(this, x, y, r, ...a);
      };
    });
    await G(p, G => {
      const m = G.add('org', 'Example Holding AG');
      for (let i = 1; i < 46; i++) G.connect(m, G.add(i % 3 ? 'person' : 'org', `Example ${i}`), 'owns', { c: 1 + (i % 3) });
      G.changed();
    });
    await p.evaluate(() => window.circles.clear());
    await go('#/investigate/case');
    await p.click('.casetab [role=tab]:text-is("Report")');
    await p.locator('.graphpic img').waitFor();
    const seen = await p.evaluate(() => [...window.circles.values()]);
    check(`${t}: nothing lies on anything else in the picture of the report`, seen.length === 46 && !over(seen), [
      seen.length,
      over(seen),
    ]);
    await go('#/investigate/graph');
    await p.waitForSelector('textarea');
    check(`${t}: nor on the graph itself`, await until(p, async () => !over(await spots())), over(await spots()));
    check(`${t}: no errors`, !errs.length, errs.join(' | '));
    await ctx.close();
  }),
  /* the same with a graph that was arranged by hand */
  async () => {
    const { ctx, p } = await start({}, '#/investigate/corporate', 'main input');
    await G(p, G => {
      // as they lie in a case that was saved after the person had moved them, two of them half over each other
      for (let i = 0; i < 8; i++) Object.assign(G.add('org', `Example ${i}`), { x: (i % 4) * 25, y: i * 90 });
      G.M.c.hand = true;
      G.M.fresh.clear();
      G.add('org', 'Example Works');
      G.add('org', 'Example Services');
      G.changed();
    });
    await p.evaluate(() => (location.hash = '#/investigate/graph'));
    await p.waitForSelector('textarea');
    const free = () =>
      G(p, G => {
        const l = G.M.c.nodes;
        return l.slice(8).every(a => l.every(b => a === b || Math.hypot(a.x - b.x, a.y - b.y) >= 34));
      });
    check('what came to a graph arranged by hand finds a place', await until(p, free));
    check(
      'and everything else stays where the person put it',
      await G(p, G => G.M.c.nodes.slice(0, 8).every((n, i) => n.x === (i % 4) * 25 && n.y === i * 90)),
    );
    await ctx.close();
  },
  /* the end of a step-by-step search */
  async () => {
    const { ctx, p } = await start();
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        J = await import('./js/inv/jobs.js'),
        at = () => G.M.c.nodes.map(n => [Math.round(n.x), Math.round(n.y)]).join('|'),
        rest = async () => {
          for (let was = '', i = 0; i < 200 && was !== (was = at()); i++) await new Promise(r => setTimeout(r, 120));
        };
      window.fetch = async () =>
        new Response(
          JSON.stringify({ Status: 0, Answer: [...'12345678'].map(x => ({ type: 1, TTL: 1, data: '192.0.2.' + x })) }),
          {
            headers: { 'content-type': 'application/json' },
          },
        );
      let asked = 0;
      G.bus.addEventListener('arrange', () => asked++);
      await J.recipe('quick', 'example.org');
      await rest();
      const first = asked;
      G.M.c.hand = true;
      await J.recipe('quick', 'example.com');
      return { first, second: asked - first, n: G.M.c.nodes.length };
    });
    check('a search arranges everything once more when it ends', r.first > 0 && r.n > 1, r);
    check('but not what the person has arranged', r.second === 0, r);
    await ctx.close();
  },
  /* the right one among many */
  async () => {
    const { ctx, p, errs } = await start(),
      asked = [];
    p.on('request', r => /gleif\.org/.test(r.url()) && asked.push(r.url()));
    await many(p);
    const box = selected(p).locator('.asks');
    await box.waitFor();
    check('21 possible entries are one question', /^21 entries may be this one/.test(await text(box)));
    check('not 21 pairs of buttons', (await selected(p).locator('button:text-is("Not this one")').count()) === 0);
    await box.locator('button:text-is("Choose the right one")').click();
    const d = p.locator('dialog[open]'),
      row = d.locator('tbody tr').nth(4),
      go = d.locator('button.hot');
    await row.waitFor();
    check('the table lists all of them', (await d.locator('tbody tr').count()) === 21);
    check(
      'with place, number, date and source',
      /Norway/.test(await text(row)) &&
        /LEI: 52990000000000001004/.test(await text(row)) &&
        /2004-03-04/.test(await text(row)) &&
        /Business register/.test(await text(row)),
      await text(row),
    );
    const gap = await d.evaluate(d => {
      const i = d.querySelector('.in'),
        f = i.querySelector('.choosefoot');
      return [i.scrollHeight - i.clientHeight, Math.abs(i.getBoundingClientRect().bottom - f.getBoundingClientRect().bottom)];
    });
    check('below the fixed buttons nothing of the list shows through', gap[0] > 0 && gap[1] < 1.5, gap);
    check('nothing can be joined before one is ticked', await go.isDisabled());
    await row.locator('input').check();
    check('the button says what it does', /^Join it, remove the other 20$/.test(await text(go)), await text(go));
    await go.click();
    const left = await G(p, G => G.M.c.nodes.map(n => n.label)),
      n = await G(p, G => ({ ...G.node([...G.M.sel][0]), no: G.M.c.no.length }));
    check('the rest is gone, with what came along with it', left.length === 1 && left[0] === 'Example AG', left);
    check('the right one gave its number', n.facts.LEI === '52990000000000001004' && n.no >= 20, n.facts);
    check(
      'and the lookup is done again with it, by itself',
      await until(p, () => asked.some(u => u.includes('52990000000000001004'))),
      asked.slice(0, 2),
    );
    await G(p, G => {
      G.M.c.jobs = [];
    });
    await ctx.close();
    check('choosing: no errors', !errs.length, errs.join(' | '));
  },
  /* who said what, in new cases and in old ones */
  async () => {
    const { ctx, p } = await start();
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { put2graph } = await import('./js/inv/jobs.js'),
        n = G.add('org', 'Example Works'),
        old = G.add('org', 'Example Trading');
      put2graph(
        n,
        {
          facts: { 'US sites under environmental law': '490', Other: 'x' },
          from: { 'US sites under environmental law': 'EPA ECHO' },
          by: 'openFDA',
          items: [{ kind: 'list', label: 'A ruling', rel: 'named in', c: 2, by: 'Find Case Law (UK)' }],
        },
        { id: 'records', src: 'FDIC, openFDA, EPA, Find Case Law' },
      );
      // a case from before: all four names for a detail of one of them
      G.putFact(old, 'US sites under environmental law', '480', 'FDIC, openFDA, EPA, Find Case Law');
      G.putFact(old, 'US sites under environmental law', '490', 'EPA ECHO');
      G.M.c.no = [
        { id: 'a', t: 1, names: [['list', 'US: EXAMPLE']], facts: {}, by: ['OFAC, UN, UK Foreign Office, European Commission'] },
      ];
      return {
        n: n.said,
        from: G.sources(n),
        old: [old.facts, old.said],
        away: [
          G.refused({ kind: 'list', label: 'US: EXAMPLE', rel: 'same name on' }, 'OFAC'),
          G.refused({ kind: 'list', label: 'US: EXAMPLE', rel: 'same name on' }, 'ICIJ'),
        ],
      };
    });
    check(
      'each detail names the source that gave it',
      r.n['US sites under environmental law'].join() === 'EPA ECHO' &&
        r.n.Other.join() === 'openFDA' &&
        !r.from.some(x => /, /.test(x)),
      r.from,
    );
    check(
      'a joined name in an old case gives way to the right one',
      r.old[0]['US sites under environmental law'] === '490' &&
        Object.keys(r.old[0]).length === 1 &&
        r.old[1]['US sites under environmental law'].join() === 'EPA ECHO',
      r.old,
    );
    check('what was refused before stays away', r.away[0] === true && r.away[1] === false, r.away);
    await ctx.close();
  },
  /* none of them, and back again */
  async () => {
    const { ctx, p } = await start(phone);
    await many(p, 5);
    const box = selected(p).locator('.asks');
    await box.locator('button:text-is("Choose the right one")').click();
    const d = p.locator('dialog[open]');
    await d.locator('tbody tr').first().waitFor();
    check(
      'on a phone the table fits the screen',
      await d.evaluate(x => x.querySelector('.in').scrollWidth <= x.clientWidth + 1 && x.clientWidth <= innerWidth),
    );
    await d.locator('button:text-is("None of these")').click();
    check('none of these: all are gone', (await G(p, G => G.M.c.nodes.length)) === 1);
    await G(p, G => G.back());
    check('one undo brings them back', (await G(p, G => G.M.c.nodes.length)) === 9);
    await box.locator('button:text-is("Choose the right one")').click();
    await d.locator('tbody input').nth(1).check();
    await d.locator('button.hot').click();
    await G(p, G => G.back());
    check('one undo takes a whole choice back', (await G(p, G => G.M.c.nodes.length)) === 9);
    await ctx.close();
  },
];
await together(jobs, e => check('the run itself', false, String(e).slice(0, 400)));
await br.close();
close();
done();
