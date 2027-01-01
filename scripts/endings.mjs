// Writes js/inv/endings.js: the endings under which anybody can register a name, such as co.uk, ma.us and nsw.gov.au.
//
//   curl -o list.dat https://publicsuffix.org/list/public_suffix_list.dat
//   node scripts/endings.mjs list.dat
//
// From the Public Suffix List (Mozilla Public License 2.0), and a few that are missing there. What lies deeper than three parts, and the
// towns of Japan, are left out: no two sites are taken for one because of them that are not in the same town.
import { readFileSync, writeFileSync } from 'node:fs';
import { domainToASCII } from 'node:url';

// endings that the list leaves out because the state has a site there too, or because nobody asked for them
const MORE = {
    uk: 'mod judiciary parliament',
    'gov.au': 'act nsw nt',
    'gov.uk': 'service campaign',
    au: 'gov edu com net org asn id',
  },
  // names that a company lends out like endings of countries
  LENT =
    /^(?:(?:africa|br|cn|co|de|eu|gr|jpn|mex|ru|sa|uk|us|za)\.com|(?:gb|hu|in|jp|ru|se|uk)\.net|(?:ae|eu|us)\.org|com\.(?:de|se)|co\.(?:nl|no|dk)|za\.bz|[a-z]+\.ru)$/;
const [official, lent] = readFileSync(process.argv[2], 'utf8')
    .split('===BEGIN PRIVATE DOMAINS===')
    .map(t => t.split('\n').flatMap(l => (/^[^\s/!]/.test(l) ? [domainToASCII(l.trim().replace(/^\*\./, 'any.')) || ''] : []))),
  found = {},
  add = (end, name) => (found[end] ||= new Set()).add(name);
for (const r of [...official, ...lent.filter(x => LENT.test(x))]) {
  const p = r.split('.'),
    end = p.slice(1).join('.');
  if (p.length === 2 || (p.length === 3 && !/\.(jp|no|us)$/.test(r))) add(end, p[0] === 'any' ? '*' : p[0]);
  // “*.sch.uk” alone stands for sch.uk too
  if (p.length === 3 && p[0] === 'any') add(p[2], p[1]);
}
for (const [end, names] of Object.entries(MORE)) for (const n of names.split(' ')) add(end, n);
const lines = Object.keys(found)
  .sort()
  .map(k => `${/^[a-z]+$/.test(k) ? k : `'${k}'`}: '${[...found[k]].sort().join(' ')}',`);
writeFileSync(
  new URL('../js/inv/endings.js', import.meta.url),
  `// Made by scripts/endings.mjs from the Public Suffix List, publicsuffix.org.
// This file is subject to the terms of the Mozilla Public License, v. 2.0. They are at mozilla.org/MPL/2.0.
// What stands before the last part of a name and belongs to its ending: co.uk, com.au, nsw.gov.au. *: whatever stands there.
// prettier-ignore
export const UNDER = {
  ${lines.join('\n  ')}
};
`,
);
console.log(`${lines.length} endings, ${Object.values(found).reduce((n, s) => n + s.size, 0)} names`);
