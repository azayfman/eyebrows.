// Watched items are checked whatever part of the site is open, what changed stands on the button of Investigate, and locked cases wait.
import { serve, browser, context, open, checks, together, phone, SLOW } from './lib.mjs';
const { check, done } = checks('desk-watch'),
  { base, close } = await serve(),
  br = await browser(),
  all = [];
// the other lookups would only wait for sources that are switched off here
const few = p =>
    p.evaluate(async () => {
      for (const x of (await import('./js/inv/lookups.js')).LOOKUPS) if (x.id !== 'dns') x.fits = () => false;
    }),
  count = p => p.locator('nav .investigate .count');
const rounds = opts => async () => {
  let ip = '192.0.2.1',
    asked = 0;
  const dns = () => (asked++, { Status: 0, Answer: [{ type: 1, data: ip }] });
  const on = opts === phone ? 'phone: ' : '',
    ctx = await context(br, { kept: true, ...opts, answers: { 'dns.google': dns, 'cloudflare-dns.com': dns } }),
    a = await open(ctx, base, '#/investigate/graph');
  all.push([ctx, a.errs]);
  await a.p.waitForSelector('.desk.graph canvas', { timeout: 30000 });
  await few(a.p);
  const made = await a.p.evaluate(async () => {
    const G = await import('./js/inv/model.js'),
      W = await import('./js/inv/watch.js'),
      n = G.add('domain', 'watched.example');
    G.M.c.name = 'Watched case';
    G.M.c.targets = [n.id];
    G.changed();
    await W.check(G.M.c);
    G.M.c.auto = true;
    G.M.c.every = 24;
    G.M.c.checked = Date.now() - 25 * 36e5;
    G.touch();
    await G.flush();
    const id = G.M.c.id,
      next = JSON.parse(localStorage['hb.watch.next']);
    await G.fresh(); // another case is open now
    return { id, due: next <= Date.now(), first: n.changes[0].what };
  });
  check(on + 'when the next check is due is known without opening a case', made.due, made);
  check(on + 'a lookup that answered is told as done for the first time', /first time/.test(made.first), made.first);
  await a.p.close();
  ip = '192.0.2.77';
  /* somebody who only looks at the map */
  const { p, errs } = await open(ctx, base, '#/map');
  all.push([null, errs]);
  await p.waitForSelector('nav .investigate');
  check(on + 'nothing is on the button before', !(await count(p).count()));
  await few(p);
  await p.waitForFunction(() => document.querySelector('nav .investigate .count'), null, { timeout: 60000 * SLOW });
  check(
    on + 'a watched item is checked while the map is open',
    (await count(p).textContent()) === '1',
    await count(p).textContent(),
  );
  check(
    on + 'the button says it in words',
    /^Investigate, 1 watched item changed$/.test(await p.locator('nav .investigate').getAttribute('aria-label')),
  );
  const went = asked;
  await p.evaluate(async () => (await import('./js/inv/watch.js')).checkDue());
  check(on + 'and not again right away', asked === went);
  await p.locator('#toasts button:text-is("Show")').click();
  await p.locator('.watchbox .newtag').waitFor({ timeout: 30000 });
  const t = await p.innerText('.watchbox');
  check(on + '“Show” opens that case at what changed', /watched\.example.*New.*192\.0\.2\.77/s.test(t), t);
  await p.waitForFunction(() => !document.querySelector('nav .investigate .count'), null, { timeout: 15000 });
  check(on + 'once it was looked at, the number is gone', true);
  /* a change in a case that is not open */
  await p.evaluate(async () => {
    const G = await import('./js/inv/model.js');
    G.M.c.checked = 1;
    G.touch();
    await G.fresh();
  });
  ip = '192.0.2.78';
  await p.evaluate(async () => (await import('./js/inv/watch.js')).checkDue());
  await count(p).waitFor();
  await p.evaluate(async () => (await import('./js/inv/desk.js')).ask('case', 'hist'));
  await p.evaluate(async () => (await import('./js/inv/desk.js')).ask('case', 'over'));
  const other = p.locator('.watchbox button[aria-label="Show what changed in Watched case"]');
  await other.waitFor();
  await other.click();
  await p.locator('.watchbox .newtag').waitFor();
  check(on + 'another case says what changed in it', true);
  /* a case that is deleted takes its number along */
  await p.evaluate(async () => {
    localStorage['hb.watch.new'] = '{"INV-gone":["x"]}';
    await (await import('./js/inv/watch.js')).checkDue();
  });
  check(on + 'a case that is gone counts no more', !(await p.evaluate(() => localStorage['hb.watch.new'])));
};
/* many changed items: the list is higher than the screen, and the number goes away all the same */
const many = (on, opts, n) => async () => {
  const ctx = await context(br, opts),
    { p, errs } = await open(ctx, base, '#/investigate/case');
  all.push([ctx, errs]);
  await p.waitForFunction(() => document.querySelector('main').innerText.includes('No investigation yet'), null, {
    timeout: 30000 * SLOW,
  });
  /** n watched items, of which the last ones changed. */
  const fill = k =>
      p.evaluate(
        async ([n, k]) => {
          const G = await import('./js/inv/model.js');
          const l = Array.from({ length: n }, (_, i) => G.add('domain', `site-${i}.example`));
          for (const x of l) x.changes = [{ t: Date.now(), changed: true, what: 'Changed: IP address 192.0.2.1 to 192.0.2.77.' }];
          G.M.c.targets = l.map(x => x.id);
          G.changed();
          localStorage['hb.watch.new'] = JSON.stringify({ [G.M.c.id]: l.slice(-k).map(x => x.id) });
          dispatchEvent(new Event('hb:watched'));
        },
        [n, k],
      ),
    gone = () =>
      p
        .waitForFunction(() => !document.querySelector('nav .investigate .count'), null, { timeout: 15000 * SLOW })
        .then(() => true)
        .catch(() => false);
  await fill(n);
  await p.evaluate(async () => (await import('./js/inv/desk.js')).ask('case', 'over'));
  await p.waitForSelector('.watchbox li.new');
  await count(p).waitFor();
  const high = await p.evaluate(() => {
    const el = document.querySelector('.watchbox');
    return { box: el.offsetHeight, screen: innerHeight, top: el.getBoundingClientRect().top };
  });
  check(`${on}the list of ${n} is much higher than the screen`, high.box > high.screen * 1.5, high);
  if (high.top > high.screen) {
    await p.waitForFunction(() => new Promise(r => setTimeout(() => r(true), 2000)));
    check(on + 'as long as nobody has scrolled to it, the number stays', (await count(p).textContent()) === String(n));
  }
  // in one step: the list may be drawn anew at any moment
  await p.evaluate(() => document.querySelectorAll('.watchbox li.new')[3].scrollIntoView({ block: 'center' }));
  check(`${on}with ${n} changed items the number goes away too`, await gone());
  check(on + 'and the list still says which are new', (await p.locator('.watchbox .newtag').count()) === n);
  /* one of many: it stands first */
  await p.evaluate(async () => (await import('./js/inv/desk.js')).ask('case', 'hist'));
  await p.locator('.watchbox').waitFor({ state: 'detached' });
  await p.evaluate(async n => {
    const G = await import('./js/inv/model.js');
    localStorage['hb.watch.new'] = JSON.stringify({ [G.M.c.id]: [G.M.c.targets[n - 1]] });
    dispatchEvent(new Event('hb:watched'));
    await (await import('./js/inv/watch.js')).show(G.M.c.id);
  }, n);
  await p.locator('.watchbox .newtag').waitFor();
  const first = await p.locator('.watchbox li').first().innerText();
  check(on + 'what changed stands first in the list', first.includes(`site-${n - 1}.example`) && first.includes('New'), first);
  check(on + 'and is on the screen after “Show”', await gone());
  /* what changed is watched no more */
  await p.evaluate(async () => {
    const G = await import('./js/inv/model.js');
    localStorage['hb.watch.new'] = JSON.stringify({ [G.M.c.id]: [G.M.c.targets[0]] });
    G.M.c.targets = G.M.c.targets.slice(1);
    dispatchEvent(new Event('hb:watched'));
    (await import('./js/inv/desk.js')).ask('case', 'hist');
  });
  await p.locator('.watchbox').waitFor({ state: 'detached' });
  await p.evaluate(async () => (await import('./js/inv/desk.js')).ask('case', 'over'));
  check(on + 'nor does a number stay for an item that is watched no more', await gone());
};
/* “Show” on any screen, also when Investigate was open before: the case is there, its address too, and “back” leads to where one was */
const fromAnywhere = (on, opts) => async () => {
  const ctx = await context(br, opts),
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  all.push([ctx, errs]);
  await p.waitForSelector('.desk.graph canvas', { timeout: 30000 * SLOW });
  for (const [area, hash] of [
    ['cameras', '#/cameras'],
    ['map', '#/map/world'],
    ['investigate', '#/investigate/evidence'],
    ['investigate', '#/investigate/graph'],
  ]) {
    await p.evaluate(h => (location.hash = h), hash);
    await p.waitForFunction(
      ([a, h]) => document.body.dataset.area === a && (a === 'investigate') === !!document.querySelector('#view .caseid') && location.hash.startsWith(h), // prettier-ignore
      [area, hash],
      { timeout: 30000 * SLOW },
    );
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        W = await import('./js/inv/watch.js'),
        { toast } = await import('./js/core/dom.js');
      await G.fresh();
      const n = G.add('domain', 'watched.example');
      n.changes = [{ t: Date.now(), changed: true, what: 'Changed: IP address 192.0.2.1 to 192.0.2.77.' }];
      G.M.c.targets = [n.id];
      G.changed();
      await G.flush();
      localStorage['hb.watch.new'] = JSON.stringify({ [G.M.c.id]: [n.id] });
      dispatchEvent(new Event('hb:watched'));
      toast('Watched items: 1 of 1 changed', undefined, { t: 'Show', run: () => W.show(G.M.c.id) }); // as a check ends
    });
    await count(p).waitFor();
    await p.locator('#toasts button:text-is("Show")').click();
    await p.locator('.watchbox .newtag').waitFor({ timeout: 15000 * SLOW });
    const at = await p.evaluate(() => [location.hash, document.body.dataset.area]);
    check(`${on}“Show” leads from ${hash} to the case desk`, at.join() === '#/investigate/case,investigate', at);
    const gone = p.waitForFunction(() => !document.querySelector('nav .investigate .count'), null, { timeout: 15000 * SLOW });
    check(`${on}and the number goes away (${hash})`, await gone.then(() => true, () => false)); // prettier-ignore
  }
  await p.goBack();
  await p.waitForFunction(() => location.hash === '#/investigate/graph');
  check(on + '“back” leads to where one was', true);
};
const silent = async () => {
  const ctx = await context(br, { answers: { 'dns.google': { status: 503, body: 'x' }, 'cloudflare-dns.com': { status: 503, body: 'x' } } }), // prettier-ignore
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  all.push([ctx, errs]);
  await p.waitForSelector('.desk.graph canvas', { timeout: 30000 });
  await few(p);
  const what = await p.evaluate(async () => {
    const G = await import('./js/inv/model.js'),
      n = G.add('domain', 'silent.example');
    G.M.c.targets = [n.id];
    await (await import('./js/inv/watch.js')).check(G.M.c);
    return n.changes[0].what;
  });
  check('no answer is not told as done for the first time', !/first time/.test(what) && /did not answer/.test(what), what);
  /* locked cases are not asked about, and nobody is asked for the passphrase */
  const r = await p.evaluate(async () => {
    const S = await import('./js/core/store.js'),
      W = await import('./js/inv/watch.js');
    S.caseLock.closed = async () => true;
    let read = 0;
    const was = S.idb.all;
    S.idb.all = (...a) => (read++, was(...a));
    await W.checkDue();
    S.idb.all = was;
    return { read, dialog: !!document.querySelector('dialog') };
  });
  check('locked cases wait', r.read === 0 && !r.dialog, r);
};
await together(
  [
    rounds({}),
    rounds(phone),
    many('phone: ', phone, 30),
    many('low window: ', { viewport: { width: 1280, height: 620 } }, 16),
    fromAnywhere('', {}),
    fromAnywhere('phone: ', phone),
    silent,
  ],
  e => check('no step fails', false, e.stack.split('\n').slice(0, 6).join(' ')),
);
for (const [ctx, errs] of all) {
  check('no errors on the page', !errs.length, errs);
  await ctx?.close();
}
await br.close();
close();
done();
