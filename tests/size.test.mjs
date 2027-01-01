// The size of what is published and kept. Git keeps every version of a file for ever, and GitHub publishes at most 1 GB, so a file
// or a folder that grows a lot should be somebody's decision, and new versions of large files belong outside of Git. See
// docs/universe.md, Size, before raising a number here.
import { execFileSync } from 'node:child_process';
import { createCipheriv, createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { getAll, inGit, keepAll, LARGE, nameOf, notInGit, putAll, readList, ROOM, weigh } from '../scripts/large.mjs';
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
// the numbers of the stars are fetched by everybody who opens the search of the universe
const stars = files.find(([f]) => f === 'data/universe/core/stars-numbers.bin.gz')?.[1];
check('the HD and HR numbers of the stars stay a small file', stars > 0 && stars < LARGE, stars);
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
    'no new version of a large file has come into Git unnoticed (run "node scripts/large.mjs keep" and commit, or "put FILE" to keep it outside: docs/universe.md, Size)',
    !fresh.length,
    fresh.map(x => x.file),
  );
  check('the room for new versions is not made larger', ROOM <= 25, ROOM);
  // No failure: what is in the history cannot be taken out, and "keep" lets nothing more in
  if (used > ROOM) console.log(`The ${ROOM} MB for new versions of large files are used up (${used.toFixed(1)} MB).`);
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
    git = (...a) =>
      execFileSync('git', ['-C', repo, '-c', 'user.name=a', '-c', 'user.email=a@example.com', ...a], { encoding: 'utf8' }),
    // like a picture: always the same for one letter, and it cannot be packed
    big = (c, n = LARGE) => createCipheriv('aes-128-ctr', c.repeat(16), Buffer.alloc(16)).update(Buffer.alloc(n)),
    was = [process.env.PATH, process.env.TMPDIR],
    // what the stand-in knows: release, assets, and how it behaves. told: what it was asked
    github = path.join(dir, 'github.json'),
    hub = change => {
      const g = JSON.parse(fs.readFileSync(github, 'utf8'));
      if (change) fs.writeFileSync(github, JSON.stringify({ ...g, ...change }));
      return g;
    },
    asked = () => hub({ told: [] }).told,
    failed = f => {
      try {
        f();
        return '';
      } catch (e) {
        return e.message;
      }
    },
    srv = http.createServer((q, s) => {
      const f = path.join(store, path.basename(q.url));
      s.writeHead(fs.existsSync(f) ? 200 : 404);
      s.end(fs.existsSync(f) ? fs.readFileSync(f) : '');
    });
  try {
    await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
    for (const d of ['bin', 'tmp', 'store']) fs.mkdirSync(path.join(dir, d));
    fs.writeFileSync(github, JSON.stringify({ release: false, assets: [], told: [] }));
    // It answers as GitHub did on 1 January 2027, also as it answers one of Claude's sessions (session): no GraphQL at all, which is
    // what "gh release ..." uses, and releases can be read but not made or filled. cut: an upload breaks off. down: out of order.
    fs.writeFileSync(
      path.join(dir, 'bin/gh'),
      `#!${process.execPath}
const fs = require('node:fs'), file = ${JSON.stringify(github)}, store = ${JSON.stringify(store)},
  a = process.argv.slice(2), g = JSON.parse(fs.readFileSync(file, 'utf8')),
  end = (code, o) => {
    fs.writeFileSync(file, JSON.stringify(g));
    if (o) console.log(JSON.stringify(o));
    if (code < 300) return;
    console.error('gh: ' + o.message + ' (HTTP ' + code + ')');
    process.exitCode = 1;
  },
  opt = k => a[a.indexOf(k) + 1], how = a.includes('-X') ? opt('-X') : 'GET', url = a.find(x => /^(repos|https:)[/]/.test(x)) || '',
  page = +(url.match(/[&?]page=(\\d+)/) || [0, 1])[1];
g.told.push(a[0] === 'api' ? how + ' ' + url : a.join(' '));
if (a[0] !== 'api') end(403, { message: 'GitHub GraphQL is not available from Claude Code sessions; use the REST API' });
else if (g.down) end(503, { message: 'No server is currently available' });
else if (g.session && how !== 'GET' && /uploads/.test(url)) end(415, { message: 'Request bodies must declare Content-Type: application/json.' });
else if (g.session && how !== 'GET') end(403, { message: 'Creating, editing, or deleting releases is not permitted for this session type.' });
else if (url === 'repos/some/site./releases/tags/large-files' && how === 'GET')
  g.release ? end(200, { id: 7, upload_url: 'https://uploads.example.com/repos/some/site./releases/7/assets{?name,label}' }) : end(404, { message: 'Not Found' });
else if (url === 'repos/some/site./releases' && how === 'POST' && a.includes('tag_name=large-files') && !g.release) {
  g.release = true;
  end(201, { id: 7, upload_url: 'https://uploads.example.com/repos/some/site./releases/7/assets{?name,label}' });
} else if (url.startsWith('repos/some/site./releases/7/assets?per_page=100') && how === 'GET')
  end(200, g.assets.slice(page * 100 - 100, page * 100));
else if (url.startsWith('repos/some/site./releases/assets/') && how === 'DELETE') {
  g.assets = g.assets.filter(x => x.id !== +url.split('/').pop());
  end(204);
} else if (url.startsWith('https://uploads.example.com/repos/some/site./releases/7/assets?name=') && how === 'POST') {
  const name = decodeURIComponent(url.split('name=')[1]), b = fs.readFileSync(opt('--input'));
  if (g.assets.some(x => x.name === name)) end(422, { message: 'Validation Failed: already_exists' });
  else {
    const x = { id: Date.now() + g.assets.length, name, state: g.cut ? 'starter' : 'uploaded', size: g.cut ? 0 : b.length };
    if (!g.cut) fs.writeFileSync(store + '/' + name, b);
    g.assets.push(x);
    g.cut ? end(502, { message: 'Server Error' }) : end(201, x);
  }
} else end(422, { message: 'Validation Failed' });
`,
      { mode: 0o755 },
    );
    process.env.PATH = path.join(dir, 'bin') + path.delimiter + was[0];
    process.env.TMPDIR = path.join(dir, 'tmp');
    write('data/moon.jpg', big('a'));
    write('data/small.json', '{}');
    write('.gitignore', 'node_modules\n');
    git('init', '-q');
    git('add', '-A');
    const start = Object.fromEntries(inGit(repo).map(x => [x.file, x.version])),
      from = `http://127.0.0.1:${srv.address().port}/some/site./releases/download/large-files/`;
    write('scripts/large.json', JSON.stringify({ from, start, added: {}, outside: {} }));
    git('add', '-A');
    git('commit', '-qm', 'start');
    const now = () => weigh(readList(repo), inGit(repo)),
      near = (a, b) => Math.abs(a - b) < 0.001;
    check('only large files count', Object.keys(start).join() === 'data/moon.jpg' && !now().fresh.length, start);
    write('data/moon.jpg', big('b'));
    write('data/small.json', '{"a":1}');
    check('a new version is seen before it is added', notInGit(repo).join() === 'data/moon.jpg', notInGit(repo));
    git('add', '-A');
    check(
      'a new version of one is noticed',
      now()
        .fresh.map(x => x.file)
        .join() === 'data/moon.jpg' && !notInGit(repo).length,
      now(),
    );
    const { cost, left } = keepAll(repo);
    check(
      'written down it may stay, and uses up room',
      near(cost, 0.2) && near(left, ROOM - 0.2) && !now().fresh.length && near(now().used, 0.2),
      now(),
    );
    write('data/list.json', JSON.stringify(Array.from({ length: 1e5 }, (_, i) => ({ place: 'somewhere', n: i % 100 }))));
    git('add', '-A');
    const list = keepAll(repo).cost,
      packed = git('ls-files', '-s', 'data/list.json').split(/\s/)[1],
      disk = +execFileSync('git', ['-C', repo, 'cat-file', '--batch-check=%(objectsize:disk)'], { input: packed }) / MB;
    check(
      'a list counts as what it takes up in Git, which packs it',
      fs.statSync(at('data/list.json')).size > 2e6 && list < 0.1 && disk < 0.1,
      [list, disk],
    );
    const room = now().used;
    write('data/mars.jpg', big('c', ROOM * MB));
    git('add', '-A');
    const no = failed(() => keepAll(repo));
    check('when the room is used up nothing more may come in', /put data\/mars\.jpg/.test(no) && now().used === room, no);

    // out of order is not "there is no release yet"
    const same = () => git('status', '--short') + fs.readFileSync(at('scripts/large.json'), 'utf8'),
      before = same();
    hub({ down: true });
    const down = failed(() => putAll(repo, ['data/mars.jpg']));
    check(
      'when GitHub is out of order nothing is made',
      /HTTP 503/.test(down) && asked().length === 1 && same() === before,
      down,
    );
    // an upload that breaks off
    hub({ down: false, cut: true });
    const cut = failed(() => putAll(repo, ['data/mars.jpg', 'data/moon.jpg']));
    check(
      'an upload that breaks off changes nothing in Git',
      /HTTP 502/.test(cut) && cut.includes('/some/site./releases/edit/large-files') && same() === before,
      cut,
    );
    hub({ cut: false });
    putAll(repo, ['data/mars.jpg', 'data/moon.jpg']);
    check('and can be repeated', hub().assets.length === 2 && hub().assets.every(x => x.state === 'uploaded'), hub().assets);
    const told = asked();
    check('the release is made once', told.filter(x => x === 'POST repos/some/site./releases').length === 1, told);
    check('only addresses are asked that every sign-in may use', !told.some(x => !/^(GET|POST|DELETE) /.test(x)), told);
    check(
      'kept outside they leave Git, but not the folder',
      inGit(repo)
        .map(x => x.file)
        .join() === 'data/list.json' &&
        fs.existsSync(at('data/mars.jpg')) &&
        fs.existsSync(at('data/moon.jpg')) &&
        !git('status', '--short', '--', 'data').includes('??'),
      git('status', '--short'),
    );
    git('add', '-A');
    git('commit', '-qm', 'outside');
    for (const f of ['data/mars.jpg', 'data/moon.jpg']) fs.rmSync(at(f));
    check(
      'a new copy of the repository fetches them',
      (await getAll(repo)) === 2 && big('b').equals(fs.readFileSync(at('data/moon.jpg'))),
    );
    check('and not twice', (await getAll(repo)) === 0);
    write('data/moon.jpg', big('d'));
    check(
      'the tests fetch only what is not there',
      (await getAll(repo, { absent: true })) === 0 && big('d').equals(fs.readFileSync(at('data/moon.jpg'))),
    );
    putAll(repo, ['data/moon.jpg']);
    const sums = fs.readdirSync(store);
    check(
      'a later version stands beside the older one, which older code still finds',
      sums.length === 3 && sums.includes(nameOf('data/moon.jpg', readList(repo).outside['data/moon.jpg'].sha256)),
      sums,
    );

    // one of Claude's sessions: GitHub lets it read the release, but not fill it
    asked();
    hub({ session: true, assets: [...Array.from({ length: 150 }, (_, i) => ({ id: i, name: `old-${i}` })), ...hub().assets] });
    write('data/venus.jpg', big('e'));
    git('add', '-A');
    git('commit', '-qm', 'committed before anybody thought of it');
    const used = now().used,
      then = same(),
      said = failed(() => putAll(repo, ['data/venus.jpg', 'data/moon.jpg'])),
      folder = said.match(/Drag the files from (\S+)/)?.[1],
      lie = folder ? fs.readdirSync(folder) : [];
    check(
      'where GitHub takes nothing, it says what the owner can do',
      /not permitted|must declare/.test(said) && said.includes('/some/site./releases/edit/large-files') && same() === then,
      said,
    );
    check(
      'and the files lie ready under their right names, without those that are there',
      lie.length === 1 && /^[\da-f]{16}-venus\.jpg$/.test(lie[0]) && big('e').equals(fs.readFileSync(path.join(folder, lie[0]))),
      lie,
    );
    // the owner has uploaded it in the browser
    fs.copyFileSync(path.join(folder, lie[0]), path.join(store, lie[0]));
    const digest = 'sha256:' + createHash('sha256').update(big('e')).digest('hex');
    hub({ assets: [...hub().assets, { id: 999, name: lie[0], state: 'uploaded', size: LARGE, digest }] });
    asked();
    putAll(repo, ['data/venus.jpg']);
    const reads = asked();
    check(
      'after that the same command takes it out of Git, and only reads',
      !inGit(repo).some(x => x.file === 'data/venus.jpg') && reads.length === 3 && reads.every(x => x.startsWith('GET ')),
      reads,
    );
    check('what was committed before counts, for it stays in the history', near(now().used, used + 0.2), now().used);
    hub({ release: false, assets: [] });
    const first = failed(() => putAll(repo, ['data/venus.jpg']));
    check('without a release it says how to make one', first.includes('/releases/new?tag=large-files&title='), first);

    // another version lies here: perhaps somebody is still working on it
    write('data/venus.jpg', big('f'));
    const log = console.log,
      lines = [];
    console.log = l => lines.push(l);
    const got = await getAll(repo).finally(() => (console.log = log)),
      aside = lines.join().match(/It is in (\S+) now/)?.[1];
    check(
      'a version that is only on this computer is put aside, not lost',
      got === 1 && big('e').equals(fs.readFileSync(at('data/venus.jpg'))) && aside && big('f').equals(fs.readFileSync(aside)),
      lines,
    );
    fs.writeFileSync(path.join(store, nameOf('data/mars.jpg', readList(repo).outside['data/mars.jpg'].sha256)), 'something else');
    fs.rmSync(at('data/mars.jpg'));
    const bad = await getAll(repo, { tries: 2, wait: 1 }).catch(e => e.message);
    check(
      'another content is refused',
      /mars\.jpg could not be fetched: another content/.test(bad) && !fs.existsSync(at('data/mars.jpg')),
      bad,
    );
  } finally {
    process.env.PATH = was[0];
    if (was[1] === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = was[1];
    srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
done();
