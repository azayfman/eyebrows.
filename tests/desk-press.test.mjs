// What is pressed on the graph: messages, the menu of an item, folding panels, changing a detail, asking again what gave no answer, the
// list on a phone, and handing a copy to the phone.
import { serve, browser, context, open, checks, together, phone } from './lib.mjs';
const { check, done } = checks('desk-press'),
  { base, close } = await serve(),
  br = await browser(),
  all = [];
const start = async opts => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, '#/investigate/graph');
    await p.waitForSelector('.desk.graph canvas', { timeout: 30000 });
    all.push([ctx, errs]);
    await p.evaluate(async () => (await import('./js/inv/sample.js')).openSample());
    return p;
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  first = p => G(p, G => (G.pick([G.M.c.nodes[0].id]), G.M.c.nodes[0].label));

const messages = async () => {
  const p = await start(),
    r = await p.evaluate(async () => {
      const { toast } = await import('./js/core/dom.js'),
        box = document.querySelector('#toasts'),
        now = () => [...box.children].map(x => x.firstChild.textContent).join(),
        say = (...a) => (toast(...a), now());
      box.replaceChildren();
      const undo = { t: 'Undo', run() {} };
      return [
        say('One'),
        say('Two'),
        say('Went wrong', 'bad'),
        say('Went wrong', 'bad'),
        say('Three'),
        say('Deleted', undefined, undo),
        say('Four'),
        say('A newer version', 'stay'),
        say('Five'),
      ];
    });
  check('the next message takes the place of the last one', r[0] === 'One' && r[1] === 'Two', r);
  check('the same message does not stand there twice', r[3] === 'Went wrong', r);
  check('what went wrong stays above the next one', r[4] === 'Went wrong,Three', r);
  check('so does one with a button, and there are never more than two', r[6] === 'Deleted,Four', r);
  check('one that waits for an answer stays', r[8] === 'Deleted,A newer version,Five', r);
  /* the menu of an item */
  await first(p);
  await p.locator('.desk.graph canvas').focus();
  await p.keyboard.press('m');
  await p.waitForSelector('.menu');
  const menu = () =>
    p.evaluate(() => {
      const m = document.querySelector('.menu'),
        c = m.getBoundingClientRect(),
        // the messages are moved onto it, as if the menu had opened where they stand
        t = document.querySelector('#toasts');
      t.style.cssText += `;left:${c.x}px;top:${c.y}px;right:auto;bottom:auto;translate:none;transform:none`;
      const l = [...m.querySelectorAll('button')],
        free = b => {
          const r = b.getBoundingClientRect();
          return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        };
      return { names: l.map(b => b.firstChild.textContent), free: l.every(free), scroll: m.scrollHeight - m.clientHeight };
    });
  const m = await menu();
  check('messages do not lie over an open menu', m.free, m);
  check(
    'what can be done with an item stands in its menu, with the lookups behind one entry',
    m.names[0] === 'Look up…' && m.names.includes('Hide item') && m.names.includes('Delete') && m.names.length < 11,
    m.names,
  );
  await p.click('.menu button:has-text("Look up…")');
  await p.waitForSelector('.menu button:has-text("Run several")');
  const l = await menu();
  check('which opens the lookups', l.names.length > 2 && !l.names.includes('Delete'), l.names);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('.menu') && document.querySelector('#toasts').matches(':popover-open'));
  check('the messages are back above everything once the menu is closed', true);
  /* folding */
  const fold = p.locator('#view .panel > header .btn.fold').first(),
    body = p.locator('#view .panel > .body').first();
  check(
    'a panel is folded with an arrow',
    (await fold.textContent()) === '' && /^Hide /.test(await fold.getAttribute('aria-label')),
  );
  await fold.click();
  await body.waitFor({ state: 'hidden' });
  check('and says so', (await fold.getAttribute('aria-expanded')) === 'false');
  await fold.click();
  await body.waitFor({ state: 'visible' });
  const words = await p.evaluate(
    () => [...document.querySelectorAll('#view button')].filter(b => b.textContent === 'Hide').length,
  );
  check('no two buttons are called Hide', words === 0, words);
};

const details = on => async () => {
  const p = await start(on === 'phone' ? phone : {}),
    say = t => `${on}: ${t}`,
    facts = () => G(p, G => G.M.c.nodes[0].facts),
    press = t => p.locator(`.facts.own button:text-is("${t}")`).click();
  await first(p);
  if (on === 'phone') await p.click('.selbar button:text-is("Details")');
  const pen = k => p.locator(`.facts.own button[aria-label="Change ${k}"]`);
  await pen('Flag').click();
  const field = p.locator('.facts.own textarea');
  check(say('a press on the pencil opens a detail with what it says'), (await field.inputValue()) === 'Malta');
  if (on === 'phone') {
    const b = await pen('Type').boundingBox();
    check(say('the pencil is large enough for a finger'), b.width >= 40 && b.height >= 40, b);
    await field.press('Escape');
    await field.waitFor({ state: 'detached' });
    // a press near the edge of one must not open the next
    const wrong = await p.evaluate(() => {
      const l = [];
      for (const el of document.querySelectorAll('.facts.own .pen')) {
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect();
        for (const y of [r.top + 2, r.y + r.height / 2, r.bottom - 2])
          // not in the round corners
          for (const x of [r.left + 10, r.right - 10]) {
            const on = document.elementFromPoint(x, y)?.closest('.pen');
            if (on !== el)
              l.push([el.getAttribute('aria-label'), on?.getAttribute('aria-label') || 'nothing', Math.round(y - r.top)]);
          }
      }
      return l;
    });
    check(say('each pencil answers over its whole height'), !wrong.length, wrong);
    await pen('Flag').click();
  }
  await field.fill('Panama');
  await field.press('Enter');
  await p.locator('.facts.own dd', { hasText: 'Panama' }).waitFor();
  check(say('the form is gone after Enter'), !(await field.count()));
  const said = await G(p, G => G.M.c.nodes[0].said.Flag);
  check(say('it is changed and marked as yours'), (await facts()).Flag === 'Panama' && said.join() === 'You', said);
  await pen('Built').click();
  await press('Remove');
  await field.waitFor({ state: 'detached' });
  check(say('a detail can be removed where it stands'), !('Built' in (await facts())));
  await pen('Flag').click();
  await field.fill('Nonsense');
  await field.press('Escape');
  await field.waitFor({ state: 'detached' });
  await G(p, G => G.changed());
  await p.evaluate(() => new Promise(ok => setTimeout(ok, 200)));
  check(say('and the form does not come back'), !(await field.count()));
  check(say('Escape leaves it as it was'), (await facts()).Flag === 'Panama');
  await p.click('summary:text-is("Add a detail")');
  const name = p.locator('input[aria-label="Name of the detail"]'),
    value = p.locator('input[aria-label="Detail"]');
  await name.click();
  await name.fill(' fLAG ');
  await value.focus();
  await p.waitForFunction(() => document.querySelector('input[aria-label="Detail"]').value === 'Panama');
  check(say('the same name typed differently finds the detail'), (await name.inputValue()) === 'Flag');
  await value.fill('Liberia');
  await p.click('button:text-is("Save detail")');
  await p.locator('.facts.own dd', { hasText: 'Liberia' }).waitFor();
  const f = await facts();
  /* a detail of several lines */
  await G(p, G => {
    G.M.c.nodes[0].facts.Status =
      'Active\nsince 2010\nand since 2014 under a name that is much longer than one line of this panel can hold';
    G.changed();
  });
  const status = p.locator('.facts.own dd', { hasText: 'since 2010' });
  await status.waitFor();
  const lines = (await status.innerText()).trim().split('\n');
  check(say('a detail of several lines stands there in as many lines'), lines[0] === 'Active' && lines[1] === 'since 2010', lines); // prettier-ignore
  await pen('Status').click();
  const fits = () => field.evaluate(t => t.scrollHeight - t.clientHeight);
  await p.waitForFunction(() => document.querySelector('.facts.own textarea').style.height);
  check(say('a detail of several lines is shown whole while it is changed'), (await fits()) <= 1, await fits());
  const before = await field.evaluate(t => t.clientHeight);
  await field.press('End');
  await field.press('Shift+Enter');
  check(say('and the field grows with it'), (await fits()) <= 1 && (await field.evaluate(t => t.clientHeight)) > before, [before, await fits()]); // prettier-ignore
  await field.press('Escape');
  await field.waitFor({ state: 'detached' });
  check(say('and makes no second one'), f.Flag === 'Liberia' && Object.keys(f).filter(k => /flag/i.test(k)).length === 1, f);
  await G(p, G => (G.back(), G.back(), G.back()));
  check(say('Undo takes all of it back'), (await facts()).Built === '2009' && (await facts()).Flag === 'Malta', await facts());
  /* what gave no answer */
  await G(p, G => {
    const n = G.M.c.nodes[0];
    n.miss = { news: { t: 1, error: 'no answer' }, wiki: { t: 1, error: 'one of two', part: true } };
    G.log('Kept a file, SHA-256 ' + 'ab12'.repeat(16));
    G.changed();
  });
  const ask = p.locator('button[data-k="again"]');
  await ask.waitFor();
  check(say('what gave no answer can be asked again with one press'), /^Ask (this|these) again$/.test(await ask.textContent()), await ask.textContent()); // prettier-ignore
  await ask.click();
  const again = p.locator('#toasts button:text-is("Ask these again")');
  await again.waitFor({ timeout: 40000 });
  const log = await G(p, G => G.M.c.log.slice(-4).map(x => x.text).join(' | ')); // prettier-ignore
  check(say('only those are asked'), /In the news for/.test(log) && /Wikipedia article for/.test(log), log);
  if (on === 'phone') await p.click('.sheet button:text-is("Log")');
  const wide = await p.evaluate(() => {
    const l = document.querySelector('.log');
    return [l.scrollWidth - l.clientWidth, /SHA-256/.test(l.textContent)];
  });
  check(say('a long code stays inside the log'), wide[1] && wide[0] <= 0, wide);
};

const list = async () => {
  const p = await start(phone);
  await p.click('.laym');
  await p.click('.menu button:has-text("List")');
  await p.waitForSelector('.listv tbody tr');
  const r = await p.evaluate(() => {
    const v = document.querySelector('.listv'),
      l = [...v.querySelectorAll('tbody tr')];
    return {
      side: v.scrollWidth - v.clientWidth,
      high: Math.max(...l.map(x => x.offsetHeight)),
      text: l[0].innerText,
      mark: l[0].querySelector('label').getBoundingClientRect().height,
    };
  });
  check('phone: an item of the list is a card, nothing lies at the side', r.side <= 0 && r.high < 130, r);
  check(
    'phone: with its name, kind, surest link and details',
    /Example Shipping.*Organisation.*Certain.*Malta/s.test(r.text),
    r.text,
  );
  check('phone: and a mark that a finger hits', r.mark >= 40, r.mark);
  /* a copy on a phone */
  await p.evaluate(() => {
    window.SENT = [];
    navigator.canShare = x => x.files?.length > 0;
    navigator.share = async x => {
      if (window.SENT.push(x.files[0].name) === 1) throw new DOMException('Closed', 'AbortError');
    };
  });
  const copied = () => G(p, async G => (await G.flush(), G.M.c.copied || null));
  const save = async () => {
    await p.evaluate(async () => {
      const m = await import('./js/inv/copies.js');
      window.DONE = false;
      m.saveAll().then(() => (window.DONE = true));
    });
    await p.locator('dialog button:text-is("Save or send")').waitFor();
  };
  await save();
  await p.click('dialog button:text-is("Save or send")');
  await p.waitForFunction(() => window.SENT.length === 1);
  check('phone: closing the sheet without a choice keeps the file at hand', await p.locator('dialog').isVisible());
  await p.click('dialog button:text-is("Save or send")');
  await p.waitForFunction(() => window.DONE && !document.querySelector('dialog'));
  check('phone: a copy of everything goes to “Save to Files”', (await p.evaluate(() => window.SENT[1])).endsWith('.zip'));
  await save();
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => window.DONE && /Nothing was saved/.test(document.querySelector('#toasts').textContent));
  check('phone: and leaving the window is not taken for a copy', true, await copied());
};
await together([messages, details('desktop'), details('phone'), list], e =>
  check('no step fails', false, e.stack.split('\n').slice(0, 6).join(' ')),
);
for (const [ctx, errs] of all) {
  check('no errors on the page', !errs.length, errs);
  await ctx.close();
}
await br.close();
close();
done();
