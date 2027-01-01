// The size of what is published and kept. Git keeps every version of a file for ever, and GitHub publishes at most 1 GB, so a file
// or a folder that grows a lot should be somebody's decision. See docs/universe.md, Size, before raising a number here.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { checks, root } from './lib.mjs';
const { check, done } = checks('size');
const MB = 1e6,
  FOLDERS = { 'data/universe/': 290, 'data/': 330, 'vendor/': 12, 'assets/': 5, 'js/': 8 },
  FILE = 12;
// what is in Git, not what the data builder has put beside it on this computer
// (in a container the folder can belong to somebody else, and then Git wants to be told that it may look)
const files = execFileSync('git', ['-c', 'safe.directory=*', '-C', root, 'ls-files', '-z'], {
  encoding: 'utf8',
  maxBuffer: 1 << 26,
})
  .split('\0')
  .filter(f => f && fs.existsSync(path.join(root, f)))
  .map(f => [f, fs.statSync(path.join(root, f)).size]);
check('the files are found', files.length > 300, files.length);
const large = files.filter(([, n]) => n > FILE * MB);
check(`no file is larger than ${FILE} MB`, !large.length, large);
for (const [dir, most] of Object.entries(FOLDERS)) {
  const sum = files.reduce((s, [f, n]) => s + (f.startsWith(dir) ? n : 0), 0) / MB;
  check(`${dir} has at most ${most} MB`, sum <= most, Math.round(sum));
}
/* The same input must give the same bytes, or every run of a script adds a new version of all its files to the history. */
const loose = files
  .filter(([f]) => /^scripts\/universe\/.*\.py$/.test(f))
  .filter(([f]) => {
    const t = fs.readFileSync(path.join(root, f), 'utf8');
    return /gzip\.open\(|GzipFile\(/.test(t) || [...t.matchAll(/gzip\.compress\([^\n]*/g)].some(m => !/mtime=0/.test(m[0]));
  });
check('the scripts write no time of day into the files they make', !loose.length, loose);
done();
