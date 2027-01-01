// Gets a copy of the site ready to be published:   node scripts/stamp.mjs _site 2026-12-31T21:00:00Z
// It writes a fingerprint of every file into sw.js, so that a browser never loads a file again that did not change (GitHub Pages
// gives all files a new date at each publication, and the date is all a browser can ask about), the version into index.html, and
// there also the names of the scripts that every start needs, so that they are fetched together and not one after the other.
// The code in the repository works without all this; nothing has to be run while one is working on it.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mark = b => createHash('sha256').update(b).digest('hex'),
  walk = (root, d = '') =>
    fs
      .readdirSync(path.join(root, d), { withFileTypes: true })
      .flatMap(e => (e.isDirectory() ? walk(root, `${d}${e.name}/`) : d + e.name))
      .sort();
/** A module and all that it needs before it can run. What is imported later, with import(), is left out. */
export function needs(root, from, seen = new Set()) {
  if (seen.has(from)) return seen;
  seen.add(from);
  const text = fs.readFileSync(path.join(root, from), 'utf8');
  // libraries are single files; their text is not searched
  if (!from.startsWith('vendor/'))
    for (const m of text.matchAll(/^(?:import|export)\s(?:[^'";]*?\sfrom\s*)?'(\.[^']+)'/gm))
      needs(root, path.posix.join(path.posix.dirname(from), m[1]), seen);
  return seen;
}
/** The files that the worker stores, as its two lists name them. Words behind a name do not matter. */
export const lists = sw =>
  ['FILES', 'LATER'].flatMap(name => {
    const [, l] = sw.match(new RegExp(`^const ${name} = \\[\\n(.*?)^\\];`, 'ms')) || [];
    if (!l) throw new Error(`sw.js has no list ${name}`);
    return [...l.replace(/\/\/.*$/gm, '').matchAll(/'([^']+)'/g)].map(m => m[1]);
  });
export function stamp(root, date = '') {
  const read = f => fs.readFileSync(path.join(root, f)),
    write = (f, t) => fs.writeFileSync(path.join(root, f), t),
    // copies that the timer refreshes are not part of the version: they carry their date in the address
    own = walk(root).filter(f => (!f.startsWith('data/') || f.startsWith('data/universe/')) && !path.basename(f).startsWith('.')),
    marks = new Map(own.map(f => [f, mark(read(f))])),
    build = mark([...marks].flat().join('\n')).slice(0, 12);

  let page = read('index.html').toString();
  const first = [...new Set([...needs(root, 'js/main.js'), ...needs(root, 'js/map/map.js')])],
    lines = first.map(f => `    <link rel="modulepreload" href="${f}" />\n`).join('');
  if (!page.includes('</head>')) throw new Error('index.html has no head');
  page = page.replace('  </head>', `    <meta name="version" content="${build} ${date}" />\n${lines}  </head>`);
  write('index.html', page);

  let sw = read('sw.js').toString();
  const listed = new Set(lists(sw)),
    none = [...listed].filter(f => f !== './' && !marks.has(f));
  // without a fingerprint a file would quietly be loaded again with every new version
  if (none.length) throw new Error(`sw.js lists files that are not there: ${none.join(', ')}`);
  // the page itself holds the date, so it has none: it is always fetched
  const table = Object.fromEntries(
      [...marks].filter(([f]) => listed.has(f) || f.startsWith('data/universe/')).map(([f, m]) => [f, m.slice(0, 12)]),
    ),
    fill = (from, to) => {
      if (!sw.includes(from)) throw new Error(`sw.js has no place for ${to.slice(0, 40)}`);
      sw = sw.replace(from, to);
    };
  fill("BUILD = '__BUILD__'", `BUILD = '${build}'`);
  fill('MARKS = {}', 'MARKS = ' + JSON.stringify(table));
  write('sw.js', sw);
  return { build, marks: table, first };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, date] = process.argv.slice(2);
  if (!dir) throw new Error('Which folder?');
  const r = stamp(dir, date);
  console.log(`Version ${r.build}: ${Object.keys(r.marks).length} files marked, ${r.first.length} scripts named for the start`);
}
