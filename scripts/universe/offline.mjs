// Writes the files of the universe tab into sw.js, so that it opens without a connection. Run it after adding or removing one:
//   node scripts/universe/offline.mjs
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(import.meta.dirname, '../..'),
  walk = d =>
    fs
      .readdirSync(path.join(root, d), { withFileTypes: true })
      .flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : `${d}/${e.name}`)),
  sw = path.join(root, 'sw.js'),
  text = fs.readFileSync(sw, 'utf8'),
  list = walk('js/universe')
    .sort()
    .map(f => `  '${f}',\n`)
    .join('');
fs.writeFileSync(
  sw,
  text.replace(/(\/\/ universe: [^\n]*\n)[^\]]*(\/\/ universe end)/, (_, a, b) => a + list + '  ' + b),
);
