// Saving and opening: a full copy brings the evidence back, damage is noticed, and the other formats are well formed.
import fs from 'node:fs/promises';
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('desk-files'),
  { base, close } = await serve(),
  br = await browser();
const ctx = await context(br),
  { p, errs } = await open(ctx, base, '#/investigate/graph');
await p.waitForSelector('textarea', { timeout: 20000 });
await p.evaluate(async () => {
  const G = await import('./js/inv/model.js'),
    { idb } = await import('./js/core/store.js'),
    { sha256 } = await import('./js/inv/evidence.js');
  const a = G.add('org', 'Rök & Söner <AB>, "quoted"\u0007', {
      facts: { Country: 'Sweden', Formula: '=HYPERLINK("http://x")' },
      by: 'GLEIF',
    }),
    b = G.add('person', 'Ann Example', { note: 'line one\nline two', by: 'Wikidata' });
  G.connect(a, b, 'has director', { c: 2, by: 'GLEIF', about: { From: '2015-01-02' } });
  G.M.c.name = 'Export case';
  G.changed();
  for (const [name, text] of [
    ['proof.txt', 'abc'],
    ['second.txt', 'something else'],
  ]) {
    const blob = new Blob([text], { type: 'text/plain' });
    await idb.put('files', {
      id: name,
      case: G.M.c.id,
      name,
      type: 'text/plain',
      size: blob.size,
      sha: await sha256(blob),
      at: 1e12,
      note: 'n',
      blob,
    });
  }
  await G.flush();
});
/** Opens the menu “Save a copy” and gives what the entry saves. */
const save = async entry => {
  await p.click('button:text-is("Save a copy")');
  const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.menu button', { hasText: entry }).click()]);
  return { name: d.suggestedFilename(), data: await fs.readFile(await d.path()) };
};
await p.click('button:text-is("Save a copy")');
await p.waitForSelector('.menu');
const menu = await p.innerText('.menu');
check('the menu says that the full copy holds the evidence', /Full copy with evidence/.test(menu) && /2 files/.test(menu), menu);
await p.keyboard.press('Escape');
const zip = await save('Full copy'),
  json = await save('Case without evidence');
await p.waitForTimeout(100);
check(
  'a copy without the evidence says so',
  /without the 2 evidence files/.test(await p.innerText('#toasts')),
  await p.innerText('#toasts'),
);
const items = (await save('Items as a spreadsheet')).data.toString(),
  links = (await save('Links as a spreadsheet')).data.toString(),
  gexf = (await save('Gephi')).data.toString(),
  gml = (await save('yEd')).data.toString();
check(
  'spreadsheet of items: names, kinds, sources and details',
  /Ann Example/.test(items) && /Organisation/.test(items) && /GLEIF/.test(items) && /Country/.test(items),
);
check('spreadsheet: a detail that starts with = cannot run as a formula', !/(^|,)"?=HYPERLINK/m.test(items), items.slice(0, 600));
check(
  'spreadsheet of links: both ends, how sure and dates',
  /has director/.test(links) && /Likely/.test(links) && /2015-01-02/.test(links),
  links,
);
const xml = await p.evaluate(
  l =>
    l.map(t => {
      const d = new DOMParser().parseFromString(t, 'application/xml');
      return {
        bad: !!d.querySelector('parsererror'),
        nodes: d.querySelectorAll('nodes > node, graph > node').length,
        edges: d.querySelectorAll('edges > edge, graph > edge').length,
        text: [...d.querySelectorAll('node')].map(n => n.getAttribute('label') || n.textContent).join('|'),
      };
    }),
  [gexf, gml],
);
for (const [i, name] of ['GEXF', 'GraphML'].entries())
  check(
    `${name} is well formed, with every item and link and the names as they are`,
    !xml[i].bad && xml[i].nodes === 2 && xml[i].edges === 1 && xml[i].text.includes('Rök & Söner <AB>, "quoted"'),
    xml[i],
  );
/* opening them again, as on another computer */
const wipe = () =>
  p.evaluate(async () => {
    const G = await import('./js/inv/model.js'),
      { idb } = await import('./js/core/store.js');
    for (const c of await G.cases()) await G.dropCase(c.id);
    for (const f of await idb.all('files')) await idb.del('files', f.id);
  });
const load = async (name, buffer) => {
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:text-is("Open a file")')]);
  await fc.setFiles({ name, mimeType: 'application/octet-stream', buffer });
  await p.waitForTimeout(700);
  return p.evaluate(async () => {
    const G = await import('./js/inv/model.js'),
      { idb } = await import('./js/core/store.js'),
      f = (await idb.all('files')).filter(f => f.case === G.M.c.id);
    return {
      name: G.M.c.name,
      nodes: G.M.c.nodes.map(n => n.label),
      files: await Promise.all(f.map(async x => [x.name, await x.blob.text(), x.note])),
      dialog: document.querySelector('dialog')?.innerText || '',
      toast: document.querySelector('#toasts').innerText,
    };
  });
};
await wipe();
const back = await load(zip.name, zip.data);
check('a full copy brings back the case', back.name === 'Export case' && back.nodes.length === 2, back);
check(
  'and its evidence, with notes',
  back.files.length === 2 && back.files.some(f => f[0] === 'proof.txt' && f[1] === 'abc' && f[2] === 'n') && !back.dialog,
  back,
);
/* one byte of the stored evidence is changed */
await wipe();
const dented = Buffer.from(zip.data),
  at = dented.indexOf('something else');
check('evidence is stored readably in the copy', at > 0);
dented[at] ^= 1;
const hurt = await load('dented.zip', dented);
check(
  'evidence that was changed is named',
  /second\.txt/.test(hurt.dialog || hurt.toast) && !/proof\.txt/.test(hurt.dialog),
  hurt,
);
await p.evaluate(() => document.querySelector('dialog')?.close());
await wipe();
const plain = await load(json.name, json.data);
check('a copy without evidence opens too', plain.nodes.length === 2 && !plain.files.length, plain);
for (const [n, b] of [
  ['x.json', Buffer.from('{"a"')],
  ['x.zip', Buffer.from('not a zip at all')],
  ['photo.json', Buffer.from('[1,2]')],
]) {
  const r = await load(n, b);
  check(
    `${n}: a file that is no case is refused in plain words, and the open case stays`,
    r.nodes.length === 2 && !/JSON|undefined|token/i.test(r.toast.split('\n')[0]),
    r.toast,
  );
}
check('saving and opening without errors', !errs.length, errs.join(' | '));
await br.close();
close();
done();
