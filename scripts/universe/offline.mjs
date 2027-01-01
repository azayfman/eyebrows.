// Writes the files of the universe tab into sw.js, so that it opens without a connection, and the marks of its basic files into
// js/universe/core-files.js, so that a stored copy is used without asking. Run it after adding or removing a file of the universe,
// and whenever something under data/universe/core/ has changed:
//   node scripts/universe/offline.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(import.meta.dirname, '../..'),
  walk = d =>
    fs
      .readdirSync(path.join(root, d), { withFileTypes: true })
      .flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : `${d}/${e.name}`)),
  core = 'data/universe/core',
  marks = fs
    .readdirSync(path.join(root, core))
    .sort()
    .map(f => {
      const b = fs.readFileSync(path.join(root, core, f));
      return `  '${f}': ['${crypto.createHash('sha256').update(b).digest('hex').slice(0, 8)}', ${b.length}],\n`;
    });
fs.writeFileSync(
  path.join(root, 'js/universe/core-files.js'),
  `// Written by scripts/universe/offline.mjs: the files under ${core}/, each with a mark of what is in it and its size in bytes.
export const CORE = {
${marks.join('')}};
`,
);
const sw = path.join(root, 'sw.js'),
  text = fs.readFileSync(sw, 'utf8'),
  list = walk('js/universe')
    .sort()
    .map(f => `  '${f}',\n`)
    .join('');
fs.writeFileSync(
  sw,
  text.replace(/(\/\/ universe: [^\n]*\n)[^\]]*(\/\/ universe end)/, (_, a, b) => a + list + '  ' + b),
);
