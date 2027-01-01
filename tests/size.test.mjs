// The size of what is published and kept. Git keeps every version of a file for ever, and GitHub publishes at most 1 GB, so a file
// or a folder that grows a lot should be somebody's decision, and new versions of large files belong outside of Git. See
// docs/universe.md, Size, before raising a number here.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { getAll, inGit, keepAll, LARGE, nameOf, putAll, readList, ROOM, weigh } from '../scripts/large.mjs';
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
const list = readList(root),
  outside = Object.entries(list.outside);
files.push(...outside.map(([f, x]) => [f, x.size])); // they are published as well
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

/* The history stops growing: a new version of a large file stays outside of Git, or somebody writes down that it may come in. */
{
  const { fresh, used } = weigh(list, inGit(root));
  check(
    'no new version of a large file has come into Git unnoticed (node scripts/large.mjs put FILE keeps it outside, docs/universe.md, Size)',
    !fresh.length,
    fresh.map(x => x.file),
  );
  check(`at most ${ROOM} MB of new versions come into Git`, used <= ROOM && ROOM <= 25, used);
  const absent = outside.filter(([f, x]) => {
    const at = path.join(root, f);
    return !fs.existsSync(at) || createHash('sha256').update(fs.readFileSync(at)).digest('hex') !== x.sha256;
  });
  check('what is kept outside of Git is here (node scripts/large.mjs get)', !absent.length, absent);
  check(
    'and is not in Git as well',
    !outside.some(([f]) => inGit(root).some(x => x.file === f)),
    outside.map(x => x[0]),
  );
}
/* The same with a repository that was made for this, a stand-in for GitHub's program, and a server of its own. */
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'size-')),
    repo = path.join(dir, 'repo'),
    store = path.join(dir, 'store'),
    at = f => path.join(repo, f),
    write = (f, text) => (fs.mkdirSync(path.dirname(at(f)), { recursive: true }), fs.writeFileSync(at(f), text)),
    git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }),
    big = (c, n = LARGE) => c.repeat(n),
    was = process.env.PATH,
    srv = http.createServer((q, s) => {
      const f = path.join(store, path.basename(q.url));
      s.writeHead(fs.existsSync(f) ? 200 : 404);
      s.end(fs.existsSync(f) ? fs.readFileSync(f) : '');
    });
  try {
    await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
    fs.mkdirSync(path.join(dir, 'bin'));
    // gh release view | create | upload
    fs.writeFileSync(
      path.join(dir, 'bin/gh'),
      `#!/bin/bash
echo "$2" >> "${dir}/told"
case "$2" in
  view) [ -d "${store}" ] || exit 1; ls "${store}" | jq -R . | jq -s '{assets: map({name: .})}' ;;
  create) mkdir "${store}" ;;
  upload) shift 3; cp "$@" "${store}/" ;;
esac
`,
      { mode: 0o755 },
    );
    process.env.PATH = path.join(dir, 'bin') + path.delimiter + was;
    write('data/moon.jpg', big('a'));
    write('data/small.json', '{}');
    write('.gitignore', 'node_modules\n');
    git('init', '-q');
    git('add', '-A');
    const start = Object.fromEntries(inGit(repo).map(x => [x.file, x.version]));
    write(
      'scripts/large.json',
      JSON.stringify({ from: `http://127.0.0.1:${srv.address().port}/`, start, added: {}, outside: {} }),
    );
    git('add', '-A');
    const now = () => weigh(readList(repo), inGit(repo));
    check('only large files count', Object.keys(start).join() === 'data/moon.jpg' && !now().fresh.length, start);
    write('data/moon.jpg', big('b'));
    write('data/small.json', '{"a":1}');
    git('add', '-A');
    check(
      'a new version of one is noticed',
      now()
        .fresh.map(x => x.file)
        .join() === 'data/moon.jpg',
      now(),
    );
    const { cost, left } = keepAll(repo);
    check(
      'written down it may stay, and uses up room',
      cost === 0.2 && left === ROOM - 0.2 && !now().fresh.length && now().used === 0.2,
      now(),
    );
    write('data/mars.jpg', big('c', ROOM * MB));
    git('add', '-A');
    let no = '';
    try {
      keepAll(repo);
    } catch (e) {
      no = e.message;
    }
    check('when the room is used up nothing more may come in', /put data\/mars\.jpg/.test(no) && now().used === 0.2, no);

    putAll(repo, ['data/mars.jpg', 'data/moon.jpg']);
    check(
      'kept outside they leave Git, but not the folder',
      !inGit(repo).length &&
        fs.existsSync(at('data/mars.jpg')) &&
        fs.existsSync(at('data/moon.jpg')) &&
        !git('status', '--short', '--', 'data').includes('??'),
      git('status', '--short'),
    );
    for (const f of ['data/mars.jpg', 'data/moon.jpg']) fs.rmSync(at(f));
    check(
      'a new copy of the repository fetches them',
      (await getAll(repo)) === 2 && fs.readFileSync(at('data/moon.jpg'), 'utf8') === big('b'),
    );
    check('and not twice', (await getAll(repo)) === 0);
    write('data/moon.jpg', big('d'));
    putAll(repo, ['data/moon.jpg']);
    const sums = fs.readdirSync(store);
    check(
      'a later version stands beside the older one, which older code still finds',
      sums.length === 3 && sums.includes(nameOf('data/moon.jpg', readList(repo).outside['data/moon.jpg'].sha256)),
      sums,
    );
    check('the release is made once', fs.readFileSync(path.join(dir, 'told'), 'utf8').match(/create/g).length === 1);
    fs.writeFileSync(path.join(store, nameOf('data/mars.jpg', readList(repo).outside['data/mars.jpg'].sha256)), 'something else');
    fs.rmSync(at('data/mars.jpg'));
    const bad = await getAll(repo, { tries: 2, wait: 1 }).catch(e => e.message);
    check(
      'another content is refused',
      /mars\.jpg could not be fetched: another content/.test(bad) && !fs.existsSync(at('data/mars.jpg')),
      bad,
    );
  } finally {
    process.env.PATH = was;
    srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
done();
