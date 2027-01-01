// The scripts behind the publishing on GitHub (.github/scripts), run with a stand-in for GitHub's own program, and the rules that
// every workflow has to keep. Nothing here touches the network.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checks, root } from './lib.mjs';
const { check, done } = checks('publishing');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-publishing-')),
  scripts = path.join(root, '.github/scripts'),
  A = 'a'.repeat(40),
  B = 'b'.repeat(40);
// The stand-in writes down what it is asked and answers from answers.json: [[part of the question, answer or null for a failure], ...]
fs.writeFileSync(
  path.join(dir, 'gh'),
  `#!${process.execPath}
const fs = require('fs'), { execFileSync } = require('child_process'), a = process.argv.slice(2), dir = ${JSON.stringify(dir)};
fs.appendFileSync(dir + '/asked.txt', JSON.stringify(a) + '\\n');
const hit = JSON.parse(fs.readFileSync(dir + '/answers.json')).find(x => a.join(' ').includes(x[0]));
if (hit && hit[1] === null) { console.log('{"message":"Not Found"}'); process.exit(1); }
if (!hit) process.exit(0);
const q = a.indexOf('--jq'), out = typeof hit[1] === 'string' ? hit[1] : JSON.stringify(hit[1]);
process.stdout.write(q < 0 ? out : execFileSync('jq', ['-r', a[q + 1]], { input: out }).toString());
`,
  { mode: 0o755 },
);
function run(script, args, { answers = [], env = {}, files = {} } = {}) {
  const cwd = fs.mkdtempSync(path.join(dir, 'run-'));
  for (const f of ['asked.txt', 'out.txt']) fs.writeFileSync(path.join(dir, f), '');
  fs.writeFileSync(path.join(dir, 'answers.json'), JSON.stringify(answers));
  for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(cwd, f), t);
  const r = spawnSync('bash', [path.join(scripts, script), ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      GITHUB_OUTPUT: path.join(dir, 'out.txt'),
      GH_REPO: 'some/site.',
      GITHUB_SHA: A,
      GITHUB_RUN_ATTEMPT: '1',
      ...env,
    },
  });
  return {
    code: r.status,
    said: r.stdout + r.stderr,
    out: Object.fromEntries(
      fs
        .readFileSync(path.join(dir, 'out.txt'), 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(l => l.split('=')),
    ),
    asked: fs.readFileSync(path.join(dir, 'asked.txt'), 'utf8').split('\n').filter(Boolean).map(JSON.parse),
  };
}

/* which code is published */
{
  const which = (files, env) => run('which.sh', [], { files, env }).out,
    is = (o, ref, test, n = '1') => o.ref === ref && o.test === test && o.try === n,
    auto = { AUTO: 'true' };
  let o = which({}, {});
  check('new code is tested', is(o, A, 'yes'), o);
  o = which({ tested: A + '\n' }, auto);
  check('code that passed is not tested again', is(o, A, 'no'), o);
  o = which({ tested: B + '\n' }, auto);
  check('newer code than the last that passed is tested', is(o, A, 'yes'), o);
  o = which({ tested: B, failed: '1\n' }, auto);
  check('after a failure the timer goes on with the last good code and tests the new one once more', is(o, B, 'yes', '2'), o);
  o = which({ tested: B, failed: '2' }, auto);
  check('after two failures it is not tested every hour', is(o, B, 'no', '3'), o);
  o = which({ tested: B, failed: '2' }, { AUTO: 'false' });
  check('a person who starts a run gets the newest code tested', is(o, A, 'yes', '3'), o);
  o = which({ tested: B, failed: '2' }, { ...auto, GITHUB_RUN_ATTEMPT: '2' });
  check('so does one who starts a run again', is(o, A, 'yes', '3'), o);
  o = which({ failed: '2' }, auto);
  check('without a last good version nothing else can be published', is(o, A, 'yes', '3'), o);
  o = which({ tested: 'x; rm -rf /', failed: '1' }, auto);
  check('a note that holds no commit is not believed', is(o, A, 'yes', '2'), o);
}

/* the timer */
{
  // the scripts ask the computer for the time, whatever DAYS_AHEAD says
  const now = () => performance.timeOrigin + performance.now(),
    ago = min => new Date(now() - min * 6e4).toISOString().slice(0, 19) + 'Z',
    runs = (...l) => ['run list --workflow pages.yml', l.map(([status, min]) => ({ status, createdAt: ago(min) }))],
    pause = n => [
      'environments/hourly',
      n == null ? null : { protection_rules: n ? [{ type: 'wait_timer', wait_timer: n }] : [] },
    ],
    waiting = n => ['--status waiting', Array(n).fill({ databaseId: 1 })],
    look = (...answers) => {
      const r = run('timer.sh', [], { answers });
      return { ...r, started: r.asked.filter(a => a[0] === 'workflow').map(a => a.join(' ')) };
    };
  let r = look(runs(['completed', 51], ['completed', 300]), pause(null));
  check(
    'a refresh starts when the last one is 50 minutes old',
    r.code === 0 && r.started.join() === 'workflow run pages.yml --ref main -f timer=true' && r.out.wait === 'no',
    r,
  );
  r = look(runs(['completed', 300], ['completed', 20]), pause(null));
  check('not before', r.code === 0 && !r.started.length, r);
  r = look(runs(['in_progress', 70]), pause(null));
  check('not while one is running', r.code === 0 && !r.started.length, r);
  r = look(runs(), pause(0));
  check(
    'a new repository gets its first one, and no wait timer means no chain',
    r.started.length === 1 && r.out.wait === 'no',
    r,
  );
  r = look(runs(['completed', 60]), pause(55), waiting(0));
  check('with a wait timer the next look is arranged', r.started.length === 1 && r.out.wait === 'yes', r);
  r = look(runs(['completed', 60]), pause(55), waiting(1));
  check('but only one at a time', r.out.wait === 'no', r);
  r = look(runs(['completed', 60]), pause(1), waiting(0));
  check('a wait timer of a minute is not believed', r.out.wait === 'no', r);
  r = look(['run list --workflow pages.yml', null]);
  check('when GitHub does not answer nothing is started', r.code !== 0 && !r.started.length, r);
}

/* issues */
{
  const T = 'Some trouble',
    tell = (BODY, answers) => run('issue.sh', [T, 'Over.'], { env: { BODY }, answers }),
    list = (...l) => ['issue list', l.map((title, i) => ({ number: i + 5, title }))],
    did = r => r.asked.slice(1).map(a => a.slice(0, 3).join(' '));
  let r = tell('It broke', [list('Other')]);
  check('trouble opens an issue', r.code === 0 && did(r).join() === 'issue create --title' && r.asked[1].includes('It broke'), r);
  r = tell('It broke', [list('Other', T), ['issue view', { body: 'It broke' }]]);
  check('the same trouble writes nothing', r.code === 0 && did(r).join() === 'issue view 6', r);
  r = tell('It broke more', [list(T), ['issue view', { body: 'It broke' }]]);
  check('a change is written into the same issue', did(r).join() === 'issue view 5,issue edit 5', r);
  r = tell('', [list(T)]);
  check('the end of it closes the issue', did(r).join() === 'issue close 5' && r.asked[1].includes('Over.'), r);
  r = tell('', [list('Other')]);
  check('no trouble does nothing', r.code === 0 && !did(r).length, r);
}
{
  const DAY = 864e5,
    awake = days =>
      run('awake.sh', [], {
        answers: [
          [
            'commits/' + A,
            { commit: { committer: { date: new Date(performance.timeOrigin + performance.now() - days * DAY).toISOString() } } },
          ],
          ['issue list', []],
        ],
      }),
    made = r => r.asked.find(a => a[1] === 'create')?.join(' ') || '';
  let r = awake(3);
  check('with new code about nothing is said about the timers', r.code === 0 && !made(r), r);
  r = awake(44);
  check('nor on day 44', r.code === 0 && !made(r), r);
  r = awake(46);
  check('from day 45 on the owner is told what to press', r.code === 0 && /Enable workflow/.test(made(r)), r);
  check('and GitHub keeps its rule: nothing is switched on again by itself', !r.asked.some(a => a.includes('PUT')), r.asked);
  const size = (mb, kb) =>
    run('size.sh', [String(mb)], {
      answers: [
        ['repos/some/site. ', { size: kb }],
        ['issue list', []],
      ],
    });
  r = size(330, 460e3);
  check('a site of 330 MB is fine', r.code === 0 && !made(r), r);
  check('one of 810 MB is not', /published site/.test(made(size(810, 460e3))));
  check('nor is a repository of 950 MB', /repository has grown/.test(made(size(330, 973e3))));
}

/* the folder that is published, made by the very lines of pages.yml */
{
  const lines = fs
      .readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8')
      .match(/- id: site\n {8}run: \|\n((?: {10}.*\n|\n)+)/)[1]
      .replace(/^ {10}/gm, ''),
    git = (cwd, ...a) =>
      execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.com', ...a], { cwd, encoding: 'utf8' }).trim(),
    make = more => {
      const cwd = fs.mkdtempSync(path.join(dir, 'site-'));
      for (const d of ['assets', 'css', 'js/map', 'vendor', 'data', 'scripts'])
        fs.mkdirSync(path.join(cwd, d), { recursive: true });
      const files = {
        'index.html': fs.readFileSync(path.join(root, 'index.html'), 'utf8'),
        'app.webmanifest': '{}',
        'js/main.js': "import './map/map.js';\n",
        'js/map/map.js': "const a = 'https://github.com/azayfman/eyebrows./blob/main/README.md';\n",
        'vendor/a.js': '',
        'data/manifest.json': '{}',
        ...more,
      };
      for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(cwd, f), t);
      git(cwd, 'init', '-q');
      git(cwd, 'add', '-A');
      git(cwd, 'commit', '-qm', 'x');
      const r = spawnSync('bash', ['-eo', 'pipefail', '-c', lines], {
        cwd,
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH,
          HOME: dir,
          GITHUB_OUTPUT: path.join(cwd, 'out'),
          GITHUB_REPOSITORY_OWNER: 'Some',
          GITHUB_REPOSITORY: 'Some/site',
        },
      });
      return {
        code: r.status,
        said: r.stdout + r.stderr,
        sw: r.status ? '' : fs.readFileSync(path.join(cwd, '_site/sw.js'), 'utf8'),
        cwd,
      };
    },
    now = make({
      'sw.js':
        "const BUILD = '__BUILD__',\n  MARKS = {};\nconst FILES = [\n  'js/main.js',\n];\nconst LATER = [\n  'js/map/map.js',\n];\n",
      'vendor/hyparquet.js': '',
      'scripts/stamp.mjs': fs.readFileSync(path.join(root, 'scripts/stamp.mjs'), 'utf8'),
    }),
    then = make({ 'sw.js': "const BUILD = '__BUILD__',\n  SHELL = 'shell-' + BUILD;\n" });
  check(
    'the published folder is made and has a version',
    now.code === 0 && /BUILD = '[0-9a-f]{12}'/.test(now.sw) && !fs.existsSync(path.join(now.cwd, '_site/vendor/hyparquet.js')),
    now.said,
  );
  const out = f => fs.readFileSync(path.join(now.cwd, '_site', f), 'utf8');
  check(
    'its own addresses follow the name of the repository',
    out('index.html').includes('content="https://some.github.io/site/assets/share.jpg"') &&
      out('js/map/map.js').includes("'https://github.com/Some/site/blob/main/README.md'") &&
      !/eyebrows/.test(out('index.html')),
    out('js/map/map.js'),
  );
  check(
    'also from older good code, which does not have every script of today',
    then.code === 0 && /BUILD = '[0-9a-f]{12}'/.test(then.sw),
    then.said,
  );
}

/* the workflows themselves */
for (const f of fs.readdirSync(path.join(root, '.github/workflows'))) {
  const t = fs.readFileSync(path.join(root, '.github/workflows', f), 'utf8'),
    uses = [...t.matchAll(/uses: (\S+)( # v[\d.]+)?/g)];
  check(`${f}: nothing is allowed that a job does not ask for`, /^permissions: \{\}$/m.test(t));
  check(`${f}: no job may write to the code`, !/contents: write/.test(t));
  check(
    `${f}: actions are pinned to a commit, with their version beside it`,
    uses.every(m => /@[0-9a-f]{40}$/.test(m[1]) && m[2]),
    uses.map(m => m[0]),
  );
  // every checkout but those that need the token leaves no key behind
  check(
    `${f}: no key is left in the working folder`,
    (t.match(/uses: actions\/checkout/g) || []).length === (t.match(/persist-credentials: false/g) || []).length,
  );
  for (const [, s] of t.matchAll(/bash \.github\/scripts\/([\w.]+)/g))
    check(`${f}: ${s} exists`, fs.existsSync(path.join(scripts, s)));
  for (const [, m] of t.matchAll(/cron: '([\d,]+) /g)) {
    const at = m.split(',').map(Number);
    check(
      `${f}: the timer keeps away from the start of the hour, and 5 minutes between two starts`,
      at.every((x, i) => x > 2 && x < 58 && (!i || x - at[i - 1] >= 5)),
      m,
    );
  }
}
for (const f of fs.readdirSync(scripts))
  check(`${f} can be read by the shell`, !execFileSync('bash', ['-n', path.join(scripts, f)]).length);
{
  // The image with the browsers and the library that steers them only work together when they are of one version. So the image is
  // named from package-lock.json, and accepting a new version there cannot part them.
  const lock = fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'),
    now = JSON.parse(lock).packages['node_modules/playwright'].version,
    image = l => run('playwright.sh', [], { files: { 'package-lock.json': l } }),
    newer = JSON.parse(lock);
  newer.packages['node_modules/playwright'].version = '9.8.7';
  check('the image is that of the library', image(lock).out.image === `mcr.microsoft.com/playwright:v${now}-noble`, image(lock));
  check('also after a newer one has been accepted', /:v9\.8\.7-noble$/.test(image(JSON.stringify(newer)).out.image));
  newer.packages['node_modules/playwright'].version = '1 && x';
  const odd = image(JSON.stringify(newer));
  check('what is no version names no image', odd.code !== 0 && !odd.out.image, odd);
  const dirW = path.join(root, '.github/workflows'),
    all = Object.fromEntries(fs.readdirSync(dirW).map(f => [f, fs.readFileSync(path.join(dirW, f), 'utf8')])),
    images = Object.entries(all).flatMap(([f, t]) => [...t.matchAll(/^ +image: (.*)$/gm)].map(m => `${f}: ${m[1]}`)),
    fixed = images.filter(
      x => !/: \$\{\{ (needs\.(image\.outputs\.name|(code|plan)\.outputs\.image)|steps\.browsers\.outputs\.image) \}\}$/.test(x),
    );
  check('no workflow names an image by itself', images.length >= 4 && !fixed.length, images);
  check(
    'a change that is offered is tested before anybody accepts it',
    /^ {2}pull_request:$/m.test(all['browsers.yml']) &&
      /TRIAL: \$\{\{ github\.event_name == 'workflow_dispatch' \}\}/.test(all['browsers.yml']),
  );

  // what is kept outside of Git has to be there before anything is tested or published
  const steps = all['pages.yml'].split(/^ {2}build:$/m)[1].split(/^ {2}deploy:$/m)[0];
  check(
    'large files that are kept outside of Git are fetched before the site is put together',
    steps.indexOf('scripts/large.mjs get') > 0 && steps.indexOf('scripts/large.mjs get') < steps.indexOf('build-data.mjs'),
  );
  check(
    'and before every test',
    /^node scripts\/large\.mjs get \|\| exit 1$/m.test(fs.readFileSync(path.join(scripts, 'image.sh'), 'utf8')) &&
      Object.entries(all).every(([, t]) => [...t.matchAll(/npm test|tests\/run\.mjs/g)].length === 0 || t.includes('image.sh')),
  );

  // every test file goes to exactly one of the machines, and each has about as much to do
  for (const of of [1, 2, 3, 4]) {
    const parts = [...all['pages.yml'].matchAll(/PART: \$\{\{ matrix\.part \}\}\/(\d)/g)].map(m => +m[1]),
      said = execFileSync(process.execPath, [path.join(root, 'tests/run.mjs')], {
        encoding: 'utf8',
        env: { ...process.env, CI: '1', DEAL: '1', PART: `1/${of}` },
      }),
      lines = said.trim().split('\n'),
      dealt = lines.flatMap(l => l.replace(/^.*? s: /, '').split('; ')),
      files = fs.readdirSync(path.join(root, 'tests')).filter(f => f.endsWith('.test.mjs')),
      time = lines.map(l => +l.match(/, (\d+) s: /)[1]);
    check(
      `tests on ${of} machine${of > 1 ? 's' : ''}: all of them, each once, and nobody waits for the slowest`,
      lines.length === of &&
        new Set(dealt).size === dealt.length &&
        files.every(f => dealt.some(d => d.startsWith(f))) &&
        Math.max(...time) < Math.min(...time) * 1.15,
      said,
    );
    if (of === 4)
      check(
        'publishing uses as many machines as it deals the tests out to',
        parts.length === 1 &&
          all['pages.yml'].includes(`part: [${Array.from({ length: parts[0] }, (_, i) => i + 1).join(', ')}]`),
        parts,
      );
  }
}
fs.rmSync(dir, { recursive: true, force: true });
done();
