// Keeps large files from filling the repository. Git keeps every version of a file for ever, and GitHub asks to stay under 1 GB. So the
// versions that were there on 1 January 2027 stay, a few more may come (ROOM), and every later version of a picture or a catalogue
// goes into a release of this repository instead, where an old one can be deleted. See docs/universe.md, Size.
//
//   node scripts/large.mjs               which large files are new, and how much room is left
//   node scripts/large.mjs put FILE ...  keeps these files outside of Git from now on: uploads them (with GitHub's program gh), writes
//                                        them into large.json and takes them out of Git. Where GitHub does not let gh upload, as in
//                                        Claude's sessions, it says how the owner does that in the browser; then run it again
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
import { deflateSync } from 'node:zlib';

export const ROOM = 25, // MB of new versions that may still go into Git, all together and for ever. Raising this is no way out.
  LARGE = 200e3; // bytes. Smaller files may change as often as they like
const MB = 1e6;
/* The libraries in vendor/ are code: they change a few times a year and are not counted. */
const watched = f => /^(data|assets)\//.test(f);
const sha = b => createHash('sha256').update(b).digest('hex');
/** The name in the release: the same content has the same name, so a version is never overwritten and older code finds its own. */
export const nameOf = (file, sum) => `${sum.slice(0, 16)}-${path.basename(file).replace(/[^\w.-]+/g, '-')}`;

/* large.json: { from: where the release is, start: { file: version }, added: { "file version": bytes }, outside: { file: { sha256, size } } }.
   A version is the beginning of the number that Git gives to the content. The bytes in `added` are what it takes up in Git, which packs
   everything it keeps: a list takes a quarter of its size, a picture all of it. GitHub counts the same way. */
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
/** The large files on this computer that are not in Git as they are now: changed, or new. */
export const notInGit = root =>
  git(root, 'ls-files', '-m', '-o', '--exclude-standard', '-z')
    .split('\0')
    .filter((f, i, all) => watched(f) && all.indexOf(f) === i && fs.existsSync(path.join(root, f)))
    .filter(f => fs.statSync(path.join(root, f)).size >= LARGE);
/** What a content takes up in Git, in bytes. */
const packed = b => deflateSync(b).length;
const inside = (root, file) => packed(fs.readFileSync(path.join(root, file)));
const known = (list, file, version) => list.start[file] === version || `${file} ${version}` in list.added;
/** What a list says about the files: { fresh: versions nobody has decided about, used: MB of new versions in Git so far }. */
export const weigh = (list, files) => ({
  fresh: files.filter(x => !known(list, x.file, x.version)),
  used: Object.values(list.added).reduce((a, b) => a + b, 0) / MB,
});
const mb = n => (n / MB).toFixed(1) + ' MB';

/**
 * Fetches the files that are kept outside, unless the right version is here already. Another version that lies here may be a new
 * one that somebody is still making, so it is put aside and not lost. absent: fetches only what is not here at all.
 */
export async function getAll(root, { tries = 4, wait = 3000, absent = false } = {}) {
  const { from, outside } = readList(root),
    queue = Object.entries(outside);
  let got = 0;
  const one = async ([file, { sha256 }]) => {
    const to = path.join(root, file);
    const here = fs.existsSync(to);
    if (here && (absent || sha(fs.readFileSync(to)) === sha256)) return;
    for (let i = 1; ; i++) {
      let fault;
      try {
        const r = await fetch(from + nameOf(file, sha256), { signal: AbortSignal.timeout(120e3) });
        if (!r.ok) throw new Error(`error ${r.status}`);
        const b = Buffer.from(await r.arrayBuffer());
        if (sha(b) !== sha256) throw new Error('another content than expected');
        if (here) {
          const aside = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'large-aside-')), path.basename(file));
          fs.copyFileSync(to, aside);
          console.log(`Another version of ${file} was here. It is in ${aside} now.`);
        }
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

/* ---------- the release ----------
   Everything goes through GitHub's REST addresses (gh api). The comfortable commands (gh release view, upload) also ask its other
   interface, GraphQL, which not every sign-in may use. */
/** Asks GitHub. An error says what GitHub answered, and its `status`. */
function api(root, ...a) {
  try {
    return execFileSync('gh', ['api', ...a], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 1 << 26,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    const said = e.code === 'ENOENT' ? "GitHub's program gh is not installed" : (e.stderr || e.message).trim();
    throw Object.assign(new Error(said), { status: +said.match(/HTTP (\d{3})/)?.[1] || 0 });
  }
}
/** The release with its files, or null when there is none yet. Only the answer "not found" means that; any other trouble is an error. */
function release(root, repo, tag) {
  let r;
  try {
    r = JSON.parse(api(root, `repos/${repo}/releases/tags/${tag}`));
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
  const assets = [];
  for (let page = 1, l; page === 1 || l.length === 100; page++) {
    l = JSON.parse(api(root, `repos/${repo}/releases/${r.id}/assets?per_page=100&page=${page}`));
    assets.push(...l);
  }
  return { ...r, assets };
}
/** Has this file arrived in the release as it is here? An upload that was cut off leaves a name without the content. */
const arrived = (r, x) =>
  !!r?.assets.some(
    a => a.name === x.name && a.state === 'uploaded' && a.size === x.size && (!a.digest || a.digest === `sha256:${x.sha256}`),
  );

/**
 * Uploads files to the release and takes them out of Git. The files themselves stay where they are. Only what has arrived is taken
 * out. What is there already is not uploaded again, so a run that broke off can simply be repeated, and the owner can upload the
 * files in the browser where gh may not: then the error says how, and where the files lie.
 */
export function putAll(root, files) {
  const list = readList(root),
    [, site, repo, tag] = list.from.match(/^(https?:\/\/[^/]+)\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/$/),
    l = files.map(f => {
      const file = path.relative(root, path.resolve(root, f)).replace(/\\/g, '/');
      if (!watched(file)) throw new Error(`${file} is not in data/ or assets/`);
      const b = fs.readFileSync(path.join(root, file)),
        sha256 = sha(b);
      return { file, name: nameOf(file, sha256), sha256, size: b.length };
    });
  let r = release(root, repo, tag);
  const missing = l.filter(x => !arrived(r, x));
  if (missing.length) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'large-files-'));
    for (const x of missing) fs.copyFileSync(path.join(root, x.file), path.join(dir, x.name));
    try {
      r ??= {
        assets: [],
        ...JSON.parse(
          api(
            ...[root, '-X', 'POST', `repos/${repo}/releases`, '-f', `tag_name=${tag}`, '-f', 'name=Large files'],
            ...['-f', 'body=Pictures and catalogues of the site that are kept outside of Git. See docs/universe.md, Size.'],
            ...['-f', 'make_latest=false'],
          ),
        ),
      };
      for (const x of missing) {
        const half = r.assets.find(a => a.name === x.name);
        if (half) api(root, '-X', 'DELETE', `repos/${repo}/releases/assets/${half.id}`);
        const now = api(
          ...[root, '-X', 'POST', '-H', 'Content-Type: application/octet-stream', '--input', path.join(dir, x.name)],
          `${r.upload_url.replace(/\{.*/, '')}?name=${encodeURIComponent(x.name)}`,
        );
        if (!arrived({ assets: [JSON.parse(now)] }, x)) throw new Error(`${x.file} did not arrive whole`);
      }
    } catch (e) {
      throw new Error(
        [
          `GitHub did not take the files from here: ${e.message}`,
          'Nothing has changed in Git. The owner of the repository can upload them in the browser:',
          `1. Open ${site}/${repo}/releases/${r ? `edit/${tag}` : `new?tag=${tag}&title=Large%20files`}`,
          `2. Drag the files from ${dir} into the box for attached files, and wait until all of them stand there.`,
          `3. ${r ? 'Press "Update release".' : 'Take away the tick at "Set as the latest release" and press "Publish release".'}`,
          'Then run the same command again: it sees that they have arrived, and takes them out of Git.',
        ].join('\n'),
        { cause: e },
      );
    }
    fs.rmSync(dir, { recursive: true });
  }
  for (const { file, sha256, size } of l) {
    list.outside[file] = { sha256, size };
    // a version that was committed before somebody thought of this stays in the history all the same, so it counts
    const version = git(root, 'ls-tree', 'HEAD', '--', file).split(/\s/)[2]?.slice(0, 12);
    if (version && !known(list, file, version))
      list.added[`${file} ${version}`] = packed(
        execFileSync('git', ['-c', 'safe.directory=*', '-C', root, 'cat-file', 'blob', version], { maxBuffer: 1 << 28 }),
      );
  }
  writeList(root, list);
  const ignored = path.join(root, '.gitignore'),
    lines = fs.readFileSync(ignored, 'utf8').split('\n').filter(Boolean);
  fs.writeFileSync(ignored, [...new Set([...lines, ...l.map(x => '/' + x.file)])].join('\n') + '\n');
  git(root, 'rm', '-q', '--cached', '--ignore-unmatch', '--', ...l.map(x => x.file));
  git(root, 'add', '--', '.gitignore', 'scripts/large.json');
  return l;
}

/** Writes the new versions down as kept in Git. Gives what they cost and what is left, in MB. */
export function keepAll(root) {
  const list = readList(root),
    { fresh, used } = weigh(list, inGit(root)),
    costs = fresh.map(x => inside(root, x.file)),
    cost = costs.reduce((a, b) => a + b, 0) / MB;
  if (used + cost > ROOM)
    throw new Error(
      `These ${fresh.length} files take up ${cost.toFixed(1)} MB in Git, and only ${Math.max(0, ROOM - used).toFixed(1)} MB are left. Keep them outside: node scripts/large.mjs put ${fresh.map(x => x.file).join(' ')}\nOr go back to the versions before, which cost nothing: git log --oneline -- FILE, then git checkout COMMIT -- FILE`,
    );
  for (const [i, x] of fresh.entries()) list.added[`${x.file} ${x.version}`] = costs[i];
  writeList(root, list);
  return { cost, left: ROOM - used - cost };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
    [what, ...files] = process.argv.slice(2),
    waiting = () => {
      const l = notInGit(root);
      if (l.length) console.log(`Not counted, because they are not in Git yet (git add): ${l.join(', ')}`);
    };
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
      waiting();
    } else if (!what) {
      const { fresh, used } = weigh(readList(root), inGit(root));
      for (const x of fresh) console.log(`${x.file} ${mb(x.size)}, ${mb(inside(root, x.file))} in Git`);
      console.log(
        `${fresh.length} new versions of large files that nobody has decided about. ${(ROOM - used).toFixed(1)} of ${ROOM} MB of room left.`,
      );
      waiting();
    } else throw new Error('Use: node scripts/large.mjs [put FILE ... | keep | get]');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
