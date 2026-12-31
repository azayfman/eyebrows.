// Running lookups: into the right case, stopped at once, paced, announced, and nothing pasted gets lost.
import { serve, browser, context, open, checks, SLOW } from './lib.mjs';
const { check, done } = checks('desk-jobs'),
  { base, close } = await serve(),
  br = await browser();
/** A page on the graph tab. answers stand in for the sources. */
const start = async answers => {
  const ctx = await context(br, { answers }),
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  await p.waitForSelector('textarea', { timeout: 20000 });
  return { ctx, p, errs };
};
const later = ms => new Promise(r => setTimeout(r, ms)),
  dns = { Status: 0, Answer: [{ type: 1, data: '192.0.2.1' }] };

await Promise.all([
  /* the case is changed while a lookup runs */
  (async () => {
    const { ctx, p, errs } = await start({
      'dns.google': async () => (await later(1500), dns),
      'cloudflare-dns.com': async () => (await later(1500), dns),
    });
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { lookup, jobs } = await import('./js/inv/jobs.js');
      const n = G.add('domain', 'first.example');
      G.changed();
      const id = G.M.c.id,
        run = lookup([n], ['dns']);
      await new Promise(r => setTimeout(r, 300));
      const on = jobs.length;
      await G.fresh();
      G.add('topic', 'second case');
      G.changed();
      await run;
      await G.flush();
      const { idb } = await import('./js/core/store.js'),
        old = await idb.get('cases', id);
      return {
        on,
        off: jobs.length,
        now: G.M.c.nodes.map(x => x.label),
        old: old.nodes.map(x => x.label),
        log: old.log.map(x => x.text).join(' | '),
      };
    });
    check('a lookup writes to the case it was started in', r.old.includes('192.0.2.1') && r.log.includes('first.example'), r);
    check('the case that is open now stays as it was', r.now.join() === 'second case', r.now);
    check('the job is listed while it runs and gone afterwards', r.on === 1 && r.off === 0, r);
    check('changing cases without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* Stop */
  (async () => {
    let asked = 0;
    const slow = async () => (asked++, await later(8000), dns);
    const { ctx, p } = await start({ 'dns.google': slow, 'cloudflare-dns.com': slow });
    await p.fill('textarea', Array.from({ length: 6 }, (_, i) => `slow${i}.org`).join('\n'));
    await p.click('button:text-is("Add")');
    await p.waitForSelector('text=6 items added');
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { lookup } = await import('./js/inv/jobs.js');
      window.ran = lookup(G.M.c.nodes, ['dns']).then(r => (window.result = { ...r, at: Date.now() }));
    });
    await p.click('button:text-is("Stop")', { timeout: 5000 });
    const at = Date.now();
    await p.waitForFunction(() => window.result, null, { timeout: 4000 }).catch(() => {});
    const r = await p.evaluate(async () => ({
      stopped: window.result?.stopped,
      nodes: (await import('./js/inv/model.js')).M.c.nodes.length,
      log: (await import('./js/inv/model.js')).M.c.log.map(x => x.text).join(' | '),
    }));
    check('Stop ends the request that is running, at once', r.stopped && Date.now() - at < 3000, r);
    check('after Stop nothing more is asked or added', r.nodes === 6 && asked <= 8, { ...r, asked });
    check('the history says that it was stopped', /You stopped the lookups/.test(r.log), r.log);
    await ctx.close();
  })(),
  /* a source that says "too many" is left alone, one that fails is never "nothing found" */
  (async () => {
    let asked = 0;
    const { ctx, p } = await start({
      'haveibeenpwned.com': () => (asked++, { status: 429, body: '{}', contentType: 'application/json' }),
      'dns.google': { status: 503, body: 'down' },
      'cloudflare-dns.com': { status: 503, body: 'down' },
    });
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { lookup } = await import('./js/inv/jobs.js');
      const n = Array.from({ length: 6 }, (_, i) => G.add('domain', `b${i}.example`)),
        d = G.add('domain', 'down.example');
      G.changed();
      await lookup(n, ['breach']);
      await lookup([d], ['dns']);
      G.pick([d.id]);
      await new Promise(r => setTimeout(r, 200));
      return {
        log: G.M.c.log.map(x => x.text),
        bad: G.M.c.log.filter(x => x.bad).length,
        miss: !!d.miss?.dns,
        done: !!d.done?.dns,
        side: document.querySelector('.desk.graph').innerText,
      };
    });
    check(
      'after “too many requests” the rest is left out, and it is said',
      asked <= 3 && r.log.some(x => /asked for a pause/.test(x)),
      {
        asked,
        log: r.log,
      },
    );
    check('a failed lookup is not marked as done', r.miss && !r.done, r.log.at(-1));
    check(
      'a failed lookup never says that nothing was found',
      r.log.some(x => /did not work, so nothing is known/.test(x)) && !r.log.some(x => /nothing found/.test(x)),
      r.log,
    );
    check('the item shows what could not be checked', /Not fully checked/.test(r.side) && /No answer/.test(r.side));
    await ctx.close();
  })(),
  /* two at once */
  (async () => {
    const { ctx, p } = await start({
      'dns.google': async () => (await later(2500), dns),
      'cloudflare-dns.com': async () => (await later(2500), dns),
    });
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { lookup } = await import('./js/inv/jobs.js');
      const [a, b] = ['one.example', 'two.example'].map(x => G.add('domain', x));
      G.changed();
      const x = lookup([a], ['dns']),
        y = lookup([b], ['wayback']);
      await new Promise(r => setTimeout(r, 200));
      const both = document.querySelectorAll('.prog').length;
      await y;
      await new Promise(r => setTimeout(r, 50));
      const one = document.querySelectorAll('.prog').length;
      await x;
      return { both, one, none: document.querySelectorAll('.prog').length };
    });
    check('two lookups at once each keep their own line and Stop button', r.both === 2 && r.one === 1 && r.none === 0, r);
    await ctx.close();
  })(),
  /* a recipe, start to end */
  (async () => {
    const asked = [];
    const google = u => {
      asked.push(new URL(u).searchParams.get('name'));
      const type = new URL(u).searchParams.get('type');
      return {
        Status: 0,
        Answer: /^(1|A)$/.test(type)
          ? [{ type: 1, data: '192.0.2.7' }]
          : /^(15|MX)$/.test(type)
            ? [{ type: 15, data: '10 mx.othermail.org.' }]
            : [],
      };
    };
    const { ctx, p, errs } = await start({ 'dns.google': google, 'cloudflare-dns.com': google });
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { recipe } = await import('./js/inv/jobs.js'),
        { RECIPES } = await import('./js/inv/lookups.js');
      const deep = RECIPES.find(x => x.deep) || RECIPES.find(x => x.then?.domain);
      const x = await recipe(deep.id, 'https://www.acme-site.org/about');
      return { x, name: G.M.c.name, nodes: G.M.c.nodes.map(n => n.label), log: G.M.c.log.map(l => l.text) };
    });
    check(
      'a recipe reads the website out of a pasted address, and names the case',
      /acme-site\.org/.test(r.name) && r.nodes.some(n => /acme-site\.org$/.test(n)),
      r,
    );
    check(
      'a recipe runs to its end although some sources are down, and says so',
      r.log.some(l => /^Finished/.test(l)) && r.log.some(l => /did not work/.test(l)),
      r.log,
    );
    check(
      'a recipe finds the server and the mail server',
      r.nodes.includes('192.0.2.7') && r.nodes.includes('mx.othermail.org'),
      r.nodes,
    );
    check(
      'a recipe does not look up the websites of other companies',
      !asked.some(n => /othermail/.test(n)) && r.log.some(l => /were not looked up/.test(l)),
      { asked, log: r.log.at(-1) },
    );
    check('a recipe without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* every site a website connects to, as a tree */
  (async () => {
    const { ctx, p, errs } = await start({
      'dns.google': u => ({ Status: 0, Answer: /type=A$/.test(u) ? [{ type: 1, data: '192.0.2.7' }] : [] }),
      'api.microlink.io': {
        data: {
          url: 'https://acme-site.org/',
          script: Array.from({ length: 9 }, (_, i) => `https://cdn.maker${'abcdefghi'[i]}.com/x.js`),
          link: ['https://x.com/acme'],
        },
      },
      'observatory-api.mdn': { scan: { grade: 'B', response_headers: { 'content-security-policy': 'script-src tags.com' } } },
    });
    const box = p.locator('details[data-recipe="sites"]');
    await box.locator('summary').click();
    await box.locator('input').fill('acme-site.org');
    await box.locator('button').click();
    const tree = () =>
      p.evaluate(async () => {
        const { M } = await import('./js/inv/model.js'),
          me = M.c.nodes.find(n => n.label === 'acme-site.org'),
          rest = M.c.nodes.filter(n => n !== me);
        return {
          n: M.c.nodes.length,
          links: M.c.edges.length,
          layout: M.c.layout,
          below: rest.every(n => n.y > me.y + 40),
          rows: new Set(rest.map(n => Math.round(n.y))).size,
          done: M.c.log.some(l => /^Finished/.test(l.text)),
        };
      });
    let r;
    for (let i = 0; i < 60 && !(r?.done && r.below && r.n === 13); i++) {
      r = await tree();
      await p.waitForTimeout(200);
    }
    check(
      'a website’s connected sites come as branches below it',
      r.n === 13 && r.layout === 'branches' && r.below && r.rows > 1,
      r,
    );
    check(
      'the button for the branches is the one that is pressed',
      (await p.getAttribute('button:text-is("Branches")', 'aria-pressed')) === 'true',
    );
    // until the last item has come to rest: three looks in a row, because a slow computer may draw nothing between two
    for (let i = 0, was = '', calm = 0; i < 80; i++) {
      const is = await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.map(n => n.x + ',' + n.y).join());
      calm = is === was ? calm + 1 : 0;
      if (calm > 2) break;
      was = is;
      await p.waitForTimeout(250);
    }
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.M.c.hand = true;
      G.node(G.M.c.nodes[1].id).x = 4321;
    });
    await box.locator('input').fill('other-site.org');
    await box.locator('button').click();
    for (let i = 0; i < 60 * SLOW && (await p.evaluate(async () => (await import('./js/inv/jobs.js')).jobs.length)); i++)
      await p.waitForTimeout(200);
    check(
      'a second search leaves alone what was arranged by hand',
      await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes[1].x === 4321),
    );
    check('the tree without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* pasting, and asking before many questions go out */
  (async () => {
    const asked = [];
    const { ctx, p, errs } = await start({ '://': u => (asked.push(u), null) });
    await p.evaluate(() => {
      const t = document.querySelector('textarea');
      t.value = Array.from({ length: 5100 }, (_, i) => `paste-h${i}.org`).join('\n');
      t.dispatchEvent(new Event('input'));
    });
    await p.click('button:text-is("Add")');
    await p.waitForFunction(() => document.querySelector('textarea').value.split('\n').length === 100, null, { timeout: 15000 });
    const r = await p.evaluate(async () => ({
      n: (await import('./js/inv/model.js')).M.c.nodes.length,
      said: document.querySelector('.stack .panel').innerText,
    }));
    check(
      'a long list is added up to a limit, and the rest stays in the box',
      r.n === 5000 && /100 lines are left/.test(r.said),
      r,
    );
    await p.fill('textarea', 'new york\nnot a website');
    await p.selectOption('select[aria-label="Kind"]', 'domain');
    await p.click('button:text-is("Add")');
    await p.waitForTimeout(300);
    check('a word that does not fit the chosen kind is pointed out', /Not written like/.test(await p.innerText('.stack .panel')));
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.pick(G.M.c.nodes.slice(0, 400).map(n => n.id));
    });
    await p.click('button:has-text("Run all for the selection")');
    const d = await p.innerText('dialog');
    check(
      '“Run all” says how many lookups go to whom, and its limit',
      /400/.test(d) && /Google Public DNS/.test(d) && /One run does 300/.test(d),
      d.slice(0, 300),
    );
    check('nothing was asked before Start is pressed', !asked.some(u => /paste-h/.test(u)), asked.slice(0, 3));
    await p.click('dialog button:text-is("Cancel")');
    check('nothing was asked after Cancel', !asked.some(u => /paste-h/.test(u)));
    const quick = p.locator('details[data-recipe="quick"]');
    await quick.locator('summary').click();
    await quick.locator('input').fill('not a website');
    await quick.locator('button').click();
    await p.waitForTimeout(200);
    check(
      'a recipe says what is wrong and keeps what was typed',
      /does not look right/.test(await quick.innerText()) && (await quick.locator('input').inputValue()) === 'not a website',
    );
    check('pasting and asking without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
]);
await br.close();
close();
done();
