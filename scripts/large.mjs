// Keeps large files from filling the repository. Git keeps every version of a file for ever, and GitHub asks to stay under 1 GB. So the
// versions that were there on 1 January 2027 stay, a few more may come (ROOM), and every later version of a picture or a catalogue
// goes into a release of this repository instead, where an old one can be deleted. See docs/universe.md, Size.
//
//   node scripts/large.mjs               which large files are new, and how much room is left
//   node scripts/large.mjs put FILE ...  keeps these files outside of Git from now on: uploads them (needs GitHub's program gh, signed
//                                        in as somebody who may write here), writes them into large.json and takes them out of Git
//   node scripts/large.mjs keep          keeps the new versions in Git after all, and writes down what they cost
//   node scripts/large.mjs get           fetches the files that are kept outside. The workflows do this before tests and publishing.
//
// tests/size.test.mjs fails when a new version of a large file is in Git and nobody has decided about it, or when the room is used up.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOM = 25, // MB of new versions that may still go into Git, all together and for ever. Raising this is no way out.
  LARGE = 200e3; // bytes. Smaller files may change as often as they like
const TAG = 'large-files',
  MB = 1e6;
/* The libraries in vendor/ are code: they change a few times a year and are not counted. */
const watched = f => /^(data|assets)\//.test(f);
const sha = b => createHash('sha256').update(b).digest('hex');
/** The name in the release: the same content has the same name, so a version is never overwritten and older code finds its own. */
export const nameOf = (file, sum) => `${sum.slice(0, 16)}-${path.basename(file)}`;

/* large.json: { from: where the release is, start: { file: version }, added: { "file version": bytes }, outside: { file: { sha256, size } } }.
   A version is the beginning of the number that Git gives to the content. */
export const readList = root => JSON.parse(fs.readFileSync(path.join(root, 'scripts/large.json'), 'utf8'));
const sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
const writeList = (root, l) =>
  fs.writeFileSync(
    path.join(root, 'scripts/large.json'),
    JSON.stringify({ from: l.from, start: sorted(l.start), added: sorted(l.added), outside: sorted(l.outside) }, null, 2) + '\n',
  );
const git = (root, ...a) =>
  execFileSync('git', ['-c', 'safe.directory=*', '-C', root, ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });
/** The large files in Git: [{ file, version, size }]. */
export const inGit = root =>
  git(root, 'ls-files', '-s', '-z')
    .split('\0')
    .map(l => l.match(/^\d+ ([\da-f]{12})[\da-f]* \d\t(.+)$/s))
    .filter(m => m && watched(m[2]) && fs.existsSync(path.join(root, m[2])))
    .map(([, version, file]) => ({ file, version, size: fs.statSync(path.join(root, file)).size }))
    .filter(x => x.size >= LARGE);
/** What a list says about the files: { fresh: versions nobody has decided about, used: MB of new versions in Git so far }. */
export const weigh = (list, files) => ({
  fresh: files.filter(x => list.start[x.file] !== x.version && !(`${x.file} ${x.version}` in list.added)),
  used: Object.values(list.added).reduce((a, b) => a + b, 0) / MB,
});
const mb = n => (n / MB).toFixed(1) + ' MB';

/** Fetches the files that are kept outside, unless the right version is here already. */
export async function getAll(root, { tries = 4, wait = 3000 } = {}) {
  const { from, outside } = readList(root),
    queue = Object.entries(outside);
  let got = 0;
  const one = async ([file, { sha256 }]) => {
    const to = path.join(root, file);
    if (fs.existsSync(to) && sha(fs.readFileSync(to)) === sha256) return;
    for (let i = 1; ; i++) {
      let fault;
      try {
        const r = await fetch(from + nameOf(file, sha256), { signal: AbortSignal.timeout(120e3) });
        if (!r.ok) throw new Error(`error ${r.status}`);
        const b = Buffer.from(await r.arrayBuffer());
        if (sha(b) !== sha256) throw new Error('another content than expected');
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.writeFileSync(to, b);
        got++;
        return;
      } catch (e) {
        fault = e.message;
      }
      if (i >= tries) throw new Error(`${file} could not be fetched: ${fault}`);
      await new Promise(ok => setTimeout(ok, wait * i));
    }
  };
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (queue.length) await one(queue.shift());
    }),
  );
  return got;
}

/** Uploads files to the release and takes them out of Git. The files themselves stay where they are. */
export function putAll(root, files) {
  const list = readList(root),
    gh = (...a) => execFileSync('gh', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }),
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'large-'));
  try {
    const l = files.map(f => {
      const file = path.relative(root, path.resolve(root, f)).replace(/\\/g, '/');
      if (!watched(file)) throw new Error(`${file} is not in data/ or assets/`);
      const b = fs.readFileSync(path.join(root, file)),
        sum = sha(b),
        as = path.join(dir, nameOf(file, sum));
      fs.writeFileSync(as, b);
      return { file, as, sha256: sum, size: b.length };
    });
    let has = [];
    try {
      has = JSON.parse(gh('release', 'view', TAG, '--json', 'assets')).assets.map(a => a.name);
    } catch {
      gh(
        ...['release', 'create', TAG, '--latest=false', '--title', 'Large files'],
        ...['--notes', 'Pictures and catalogues of the site that are kept outside of Git. See docs/universe.md, Size.'],
      );
    }
    const missing = l.filter(x => !has.includes(path.basename(x.as)));
    if (missing.length) gh('release', 'upload', TAG, ...missing.map(x => x.as));
    // only what has arrived is taken out of Git
    for (const { file, sha256, size } of l) list.outside[file] = { sha256, size };
    writeList(root, list);
    const ignored = path.join(root, '.gitignore'),
      lines = fs.readFileSync(ignored, 'utf8').split('\n').filter(Boolean);
    fs.writeFileSync(ignored, [...new Set([...lines, ...l.map(x => '/' + x.file)])].join('\n') + '\n');
    git(root, 'rm', '-q', '--cached', '--ignore-unmatch', '--', ...l.map(x => x.file));
    git(root, 'add', '--', '.gitignore', 'scripts/large.json');
    return l;
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
}

/** Writes the new versions down as kept in Git. Gives what they cost and what is left, in MB. */
export function keepAll(root) {
  const list = readList(root),
    { fresh, used } = weigh(list, inGit(root)),
    cost = fresh.reduce((n, x) => n + x.size, 0) / MB;
  if (used + cost > ROOM)
    throw new Error(
      `These ${fresh.length} files have ${cost.toFixed(1)} MB, and only ${Math.max(0, ROOM - used).toFixed(1)} MB are left. Keep them outside: node scripts/large.mjs put ${fresh.map(x => x.file).join(' ')}`,
    );
  for (const x of fresh) list.added[`${x.file} ${x.version}`] = x.size;
  writeList(root, list);
  return { cost, left: ROOM - used - cost };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
    [what, ...files] = process.argv.slice(2);
  try {
    if (what === 'get') {
      const n = await getAll(root);
      if (n) console.log(`${n} large files fetched`);
    } else if (what === 'put' && files.length) {
      for (const x of putAll(root, files)) console.log(`${x.file} (${mb(x.size)}) is kept outside of Git now`);
      console.log('Commit large.json, .gitignore and the files that left.');
    } else if (what === 'keep') {
      const { cost, left } = keepAll(root);
      console.log(
        `${cost.toFixed(1)} MB of new versions written down, ${left.toFixed(1)} MB of room left. Commit scripts/large.json.`,
      );
    } else if (!what) {
      const { fresh, used } = weigh(readList(root), inGit(root));
      for (const x of fresh) console.log(`${x.file} ${mb(x.size)}`);
      console.log(
        `${fresh.length} new versions of large files that nobody has decided about. ${(ROOM - used).toFixed(1)} of ${ROOM} MB of room left.`,
      );
    } else throw new Error('Use: node scripts/large.mjs [put FILE ... | keep | get]');
  } catch (e) {
    console.error(e.stderr?.toString() || e.message);
    process.exitCode = 1;
  }
}
