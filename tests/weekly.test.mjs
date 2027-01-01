// The weekly checks (.github/workflows/checks.yml): what they remember, and when they tell somebody. Nothing here asks a source.
import fs from 'node:fs';
import path from 'node:path';
import { addresses, DIRECT, fits, LISTED, UNASKED } from '../scripts/asked.mjs';
import { code, forgotten, remember, report, table } from '../scripts/live.mjs';
import { MADE, TAKEN, newsText } from '../scripts/vendor.mjs';
import { checks, root } from './lib.mjs';
const { check, done } = checks('weekly');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

/* sources */
{
  const run = (state, day, ...ok) =>
    remember(
      state,
      ['A', 'B'].map((id, i) => ({ id, name: 'Source ' + id, ok: ok[i], error: ok[i] ? undefined : 'Not found' })),
      day,
    );
  let s = run({}, '2026-06-02', true, false);
  check('a first run tells nobody anything', !report(s), s);
  s = run(s, '2026-06-09', false, false);
  check('nor does one bad week', !report(s), s);
  s = run(s, '2026-06-16', false, false);
  const t = report(s);
  check(
    'two bad weeks of something that has worked are told',
    /\*\*Source A\*\*: Not found\. It last worked on 2026-06-02\./.test(t),
    t,
  );
  check('what never answered from there is not', !/Source B/.test(t), t);
  check(
    'but it stands in the table of the run',
    /Source B \| Not found \| never here \| 3/.test(table(s, [{ id: 'B', name: 'Source B', ok: false, error: 'Not found' }])),
  );
  s = run(s, '2026-06-23', true, false);
  check('when it answers again there is nothing to tell', !report(s), s);
  check(
    'what the site no longer asks is forgotten',
    !('B' in remember(s, [{ id: 'A', name: 'A', ok: true }], '2026-06-30', true)),
  );
  const nasty = remember(
    { X: { worked: '2026-01-01', bad: 1 } },
    [{ id: 'X', name: 'X', ok: false, error: '@somebody\nEND <b>|`' }],
    '',
  );
  check(
    'an answer from outside cannot call people or break the text',
    !/[@<>`|]/.test(report(nasty)) && !/\nEND/.test(report(nasty)),
  );
}

/* no address is forgotten */
{
  const all = addresses(await code()),
    own = addresses([['scripts/asked.mjs', read('scripts/asked.mjs').split('/* ---------- every address in the code')[0]]]),
    // the sources in these files go through a list that the check asks as a whole, and its run names those that it did not reach
    lists =
      /^js\/(crime\/|inv\/(accounts|companies|lookups|rdap|rdw|registers|wallets)\.js|map\/(air|conflict|fresh|glow|hazards|layers|photos|radio|trains|usa|weather)\.js|universe\/look\/bodies\.js)/;
  check('addresses are found in the code of the page', all.size > 300, all.size);
  const alone = [...all].filter(([name, files]) => !(name in UNASKED) && !own.has(name) && !files.some(f => lists.test(f)));
  check('each is asked by the weekly check, or stands in scripts/asked.mjs with the reason why not', !alone.length, alone);
  const text = (await code()).map(([, t]) => t).join('\n'),
    gone = [...Object.keys(UNASKED), ...own.keys()].filter(
      h => ![...all.keys()].some(n => fits(h, n)) && !text.includes(h.replace(/^\*/, '')),
    );
  check('the weekly check names no address that is gone from the code', !gone.length, gone);
  const asks = Object.entries(UNASKED).filter(
    ([h, why]) =>
      /link/.test(why) &&
      new RegExp(`\\b(get|ask|fetch)\\(\\s*('[^'\n]*',\\s*)?[\`']https://${h.replace(/\./g, '\\.')}[/\`']`).test(text),
  );
  check('what is called a link is not asked', !asks.length, asks);

  const wrong = [];
  for (const [id, [name, what, good]] of Object.entries(DIRECT)) {
    if (!name || !what) wrong.push(id);
    for (const empty of [{}, [], '', null])
      if ((await good(async () => empty).catch(() => false)) === true)
        wrong.push(id + ' is content with ' + JSON.stringify(empty));
  }
  check('an answer without the fields that the app reads is not good enough', !wrong.length, wrong);

  const some = addresses([
    ['js/a.js', "get(`https://${host}.example.org/x`); // https://note.example.com\nget('https://new.example.net/')"],
    ['js/crime/b.js', "page: 'https://terms.example.com'"],
  ]);
  check(
    'a name that is put together counts with a star, a note does not',
    [...some.keys()].join() === '*.example.org,new.example.net,terms.example.com',
    [...some],
  );
  check(
    'what nobody asked is named with its file, but not the links of the crime lists',
    forgotten(some, ['one.example.org']).join() === 'new.example.net (js/a.js)' && LISTED.test('js/crime/b.js'),
    forgotten(some, ['one.example.org']),
  );
  check(
    'and stands on the page of the run',
    /did not ask them:\n\n- new\.example\.net/.test(table({}, [], ['new.example.net (js/a.js)'])),
  );
}

/* libraries */
{
  const calm = { a: { current: '1.0.0', latest: '1.0.0', days: 900 }, b: { current: '1.0.0', latest: '1.1.0', days: 5 } };
  check('nothing new, or new for a few days only: nothing to tell', newsText(calm, { vulnerabilities: {} }) === '');
  const old = newsText({ ...calm, b: { ...calm.b, days: 65 } }, {});
  check('a newer version is told after a month', /\*\*b\*\*: 1\.0\.0 is used, 1\.1\.0 has been out for 2 months/.test(old), old);
  const bad = newsText(calm, {
    vulnerabilities: {
      b: { name: 'b', severity: 'high', via: [{ title: 'Runs any code @you', url: 'https://github.com/advisories/GHSA-1' }] },
      c: { name: 'c', severity: 'high', via: ['b'] },
    },
  });
  check(
    'a known fault is told at once',
    /should not wait/.test(bad) &&
      /\*\*b\*\*: a known fault \(high\)\. Runs any code\s+you https:\/\/github\.com\/advisories\/GHSA-1/.test(bad),
    bad,
  );
  check('and only the library that has it', !/\*\*c\*\*/.test(bad), bad);

  const wanted = JSON.parse(read('vendor/package.json')).devDependencies,
    lock = JSON.parse(read('vendor/package-lock.json')).packages,
    named = Object.fromEntries([...read('vendor/LICENSES.txt').matchAll(/^== (\S+) (\d\S*)/gm)].map(m => [m[1], m[2]]));
  delete wanted.esbuild; // the tool that makes the files
  check(
    'the versions in the list, the lock file and the licences are the same',
    Object.entries(wanted).every(([n, v]) => /^\d/.test(v) && lock['node_modules/' + n]?.version === v && named[n] === v),
    [wanted, named],
  );
  const files = fs
      .readdirSync(path.join(root, 'vendor'), { recursive: true, withFileTypes: true })
      .filter(e => e.isFile() && !/node_modules/.test(e.parentPath))
      .map(e => path.relative(root, path.join(e.parentPath, e.name)).replace(/\\/g, '/'))
      .filter(f => !/(LICENSES\.txt|libheif-LICENSE\.txt|package(-lock)?\.json)$/.test(f)),
    made = [...Object.keys(MADE), ...Object.keys(TAKEN)];
  check(
    'every library file can be made again',
    files.every(f => made.includes(f)),
    files.filter(f => !made.includes(f)),
  );
  check(
    'and is there',
    made.every(f => fs.existsSync(path.join(root, f))),
    made,
  );
}
done();
