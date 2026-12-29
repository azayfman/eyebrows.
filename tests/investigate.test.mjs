// Graph, report and evidence, with hostile text.
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('investigate'),
  { base, close } = await serve(),
  br = await browser();
const ctx = await context(br);
/* graph, evidence and hostile text */
{
  const { p, errs } = await open(ctx, base, '#/investigate/graph');
  await p.waitForSelector('textarea');
  await p.fill('textarea', 'example.org\n8.8.8.8\n<img src=x onerror=window.pwned=1>');
  await p.click('button:text-is("Add")');
  await p.waitForTimeout(700);
  const r = await p.evaluate(async () => {
    const { M } = await import('./js/inv/model.js');
    return { kinds: M.c.nodes.map(x => x.kind), pwned: !!window.pwned };
  });
  check(
    'graph: three items, kinds worked out',
    r.kinds.length === 3 && r.kinds[0] === 'domain' && r.kinds[1] === 'ip',
    JSON.stringify(r),
  );
  check('graph: text stays text', !r.pwned);
  await p.click('button:text-is("Undo")');
  check('graph: undo', (await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.length)) === 0);
  await p.click('button:text-is("Redo")');
  check('graph: redo', (await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.length)) === 3);
  await p.waitForTimeout(1500);
  await p.reload();
  await p.waitForSelector('textarea');
  await p.waitForTimeout(700);
  check('graph: saved over a reload', (await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.length)) === 3);
  await p.evaluate(() => {
    location.hash = '#/investigate/case';
  });
  await p.click('button[role=tab]:text-is("Report")');
  await p.waitForSelector('.report');
  check(
    'report lists the item',
    (await p.innerText('.report')).includes('example.org') && !(await p.evaluate(() => window.pwned)),
  );
  await p.evaluate(() => {
    location.hash = '#/investigate/evidence';
  });
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.drop:visible')]);
  await fc.setFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('abc') });
  await p
    .waitForSelector('text=ba7816bf8f01cfea', { timeout: 5000 })
    .then(() => check('evidence: fingerprint of “abc”', true))
    .catch(() => check('evidence: fingerprint of “abc”', false));
  check('graph and evidence without errors', !errs.length, errs.join(' | '));
  await p.close();
}
await br.close();
close();
done();
