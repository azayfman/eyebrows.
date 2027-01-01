// The part of the data builder that decides what is fetched, what is believed and what is kept. Nothing here touches the network.
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DAY, HOUR, cut, get, inParts, placed, plain, r, retryAfter, sleep, unscramble } from '../scripts/helpers.mjs';
import { alarmText, isDue, overdue, runJobs, summary, takeStored, tellActions, tooFew } from '../scripts/runner.mjs';
import { jobs, main } from '../scripts/build-data.mjs';
import { checks } from './lib.mjs';
const { check, done } = checks('data runner');
const quiet = { log: console.log, warn: console.warn, error: console.error };
const hush = () => Object.keys(quiet).forEach(k => (console[k] = () => {}));
const speak = () => Object.assign(console, quiet);

/* numbers and text */
check(
  'a blank number stays blank, zero stays zero',
  r('') === null && r(' ') === null && r(null) === null && r(undefined) === null && r('x') === null && r(0) === 0 && r('0') === 0,
);
check('numbers are rounded', r('12.34567') === 12.346 && r(12.34567, 0) === 12);
check('0, 0 and blanks are no place', !placed(0, 0) && !placed(null, 5) && !placed(91, 5) && placed(0, 5) && placed(-90, 180));
check(
  'text is cut after a whole word',
  cut('the quick brown fox jumps', 18) === 'the quick brown…' && cut('short', 12) === 'short',
  cut('the quick brown fox jumps', 18),
);
check(
  'entities are read once and twice',
  plain('Tom &amp;amp; Ann&#8217;s <b>caf&eacute;</b>') === 'Tom & Ann’s café',
  plain('Tom &amp;amp; Ann&#8217;s <b>caf&eacute;</b>'),
);
check(
  'letters garbled by a wrong encoding are repaired',
  unscramble('SÃ£o Paulo') === 'São Paulo' && unscramble('São Paulo') === 'São Paulo',
  unscramble('SÃ£o Paulo'),
);

/* asking gently */
check(
  'Retry-After in seconds and as a date',
  retryAfter('30') === 30e3 &&
    retryAfter('Thu, 01 Jan 2026 00:01:00 GMT', Date.parse('2026-01-01')) === 60e3 &&
    retryAfter(null) === null,
);
{
  const hits = {};
  let busy = 0,
    most = 0;
  const srv = http.createServer((q, s) => {
    const p = q.url.split('?')[0],
      n = (hits[p] = (hits[p] || 0) + 1);
    most = Math.max(most, ++busy);
    setTimeout(() => {
      busy--;
      if (p === '/gone') s.writeHead(404);
      else if (p === '/shaky') s.writeHead(n < 3 ? 503 : 200);
      else if (p === '/slowdown') s.writeHead(n < 2 ? 429 : 200, { 'Retry-After': '1' });
      else if (p === '/tomorrow') s.writeHead(429, { 'Retry-After': '86400' });
      s.end(p === '/html' ? '<html>' : '{"ok":1}');
    }, 20);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const at = p => `http://127.0.0.1:${srv.address().port}${p}`,
    say = p =>
      p.then(
        () => 'fine',
        e => e.message,
      );
  const [gone, shaky, tomorrow, html] = await Promise.all([
    say(get(at('/gone'), { first: 5 })),
    say(get(at('/shaky'), { first: 5 })),
    say(get(at('/tomorrow'), { first: 5 })),
    say(get(at('/html'), { first: 5, tries: 1 })),
  ]);
  check('"not found" is not asked again', hits['/gone'] === 1 && /error 404/.test(gone), [hits, gone]);
  check('a passing fault is asked again', shaky === 'fine' && hits['/shaky'] === 3, [hits, shaky]);
  check('a source that says "tomorrow" is left alone', hits['/tomorrow'] === 1 && /error 429/.test(tomorrow), hits);
  check('an answer in the wrong format is called that', /something other than data/.test(html), html);
  const t = Date.now();
  await get(at('/slowdown'), { first: 5 });
  check('Retry-After is waited for', Date.now() - t >= 1000, Date.now() - t);
  most = 0;
  await Promise.all(Array.from({ length: 8 }, (_, i) => get(at('/many?' + i))));
  check('at most two requests at a time to one address', most <= 2, most);
  srv.close();
}

/* a job made of several sources */
{
  hush();
  const prev = { updated: new Date(Date.now() - DAY).toISOString(), data: [{ s: 'b', old: 1 }] },
    older = n => prev.data.filter(x => x.s === n),
    fail = async () => {
      throw new Error('down');
    },
    extra = {},
    l = await inParts(
      [
        ['a', async () => [{ s: 'a' }]],
        ['b', fail],
        ['c', async () => []],
      ],
      { prev, extra, older },
    );
  const all = await inParts([['a', fail]], { prev, extra: {}, older }).then(
      () => '',
      e => e.message,
    ),
    stale = await inParts(
      [
        ['a', async () => [1]],
        ['b', fail],
      ],
      { prev: { ...prev, updated: '2020-01-01T00:00:00Z' }, extra: {}, older },
    );
  speak();
  check('a failed part keeps its older rows and is named', l[1][0]?.old === 1 && extra.late.join() === 'b,c', [l, extra]);
  check(
    'the date of a failed part is that of its older rows',
    extra.parts.b === prev.updated && extra.parts.a > prev.updated,
    extra,
  );
  check('nothing answered: the job fails', /none of the sources/.test(all), all);
  check('very old rows are not kept for ever', stale[1].length === 0, stale);
}

/* when */
const now = Date.parse('2026-06-15T12:00:00Z'),
  past = ms => new Date(now - ms).toISOString(),
  hourly = { every: HOUR, source: 'H' },
  daily = { every: DAY, source: 'D' };
check(
  'an hourly source is due after 45 minutes',
  !isDue(hourly, { updated: past(40 * 60e3) }, now) && isDue(hourly, { updated: past(46 * 60e3) }, now),
);
check(
  'a daily source is due a little early',
  !isDue(daily, { updated: past(20 * HOUR) }, now) && isDue(daily, { updated: past(22 * HOUR) }, now),
);
check('a new shape is due at once', isDue({ ...daily, v: 2 }, { updated: past(HOUR) }, now));
{
  const m = (fails, ago, { source } = daily) => ({ updated: past(9 * DAY), ok: false, source, fails, tried: past(ago) });
  check(
    'a failing source is asked less and less often',
    isDue(hourly, m(1, HOUR, hourly), now) &&
      !isDue(hourly, m(4, HOUR, hourly), now) &&
      !isDue(daily, m(9, 5 * HOUR), now) &&
      isDue(daily, m(9, 23 * HOUR), now),
  );
  // DeFlock refused for a day, and then the list came from somewhere else
  check(
    'a job that asks another source now does not wait because of the old one',
    isDue({ ...daily, source: 'New' }, m(9, 60e3), now) && isDue({ ...daily, url: 'https://example.com/' }, m(9, 60e3), now),
  );
}

/* what is believed */
{
  const say = (...a) => {
      try {
        tooFew(...a);
        return '';
      } catch (e) {
        return e.message;
      }
    },
    old = { updated: past(DAY), data: Array(100).fill(1) };
  check('an empty answer is refused', /only 0 items/.test(say('x', hourly, 0, null, now)));
  check(
    'a much smaller answer is refused',
    /older copy has 100/.test(say('x', daily, 40, old, now)) && !say('x', daily, 80, old, now),
  );
  check('after two weeks a smaller answer is the truth', !say('x', daily, 40, { ...old, updated: past(15 * DAY) }, now));
  check(
    'every job says how few would be too few',
    Object.entries(jobs).every(([id, j]) => j.min != null || ['sats', 'craft', 'asteroids', 'sky'].includes(id)),
    Object.keys(jobs).filter(k => jobs[k].min == null),
  );
  check(
    'every job names its source and its interval',
    Object.values(jobs).every(j => j.source && j.every >= HOUR && j.group),
  );
}

/* running */
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'data-test-')),
  read = async f => JSON.parse(await fs.readFile(path.join(tmp, f), 'utf8'));
{
  hush();
  const base = { group: 'fast', every: HOUR, source: 'S', url: 'https://example.org/' },
    ran = [];
  const list = {
    good: { ...base, run: async ({ extra }) => ((extra.asOf = '2026-01-02'), (extra.note = 'A note.'), [1, 2, 3]) },
    late: {
      ...base,
      run: async ({ extra }) => ((extra.late = ['half']), (extra.parts = { half: '2026-01-01T00:00:00.000Z' }), [1]),
    },
    empty: { ...base, run: async () => [] },
    hangs: { ...base, limit: 60, run: () => sleep(60e3) },
    first: { ...base, group: 'daily', every: DAY, run: async () => (ran.push('first'), [1]) },
    second: {
      ...base,
      group: 'daily',
      every: DAY,
      after: 'first',
      run: async ({ out }) => (ran.push('second'), JSON.parse(await fs.readFile(path.join(out, 'first.json'))).data),
    },
  };
  const t = Date.now(),
    one = await runJobs(list, { out: tmp }),
    m = await read('manifest.json');
  check(
    'a good job is written with its date and note',
    m.good.ok && m.good.asOf === '2026-01-02' && m.good.note === 'A note.' && (await read('good.json')).data.length === 3,
    m.good,
  );
  check(
    'a part without an answer is in the manifest',
    m.late.ok && m.late.late.join() === 'half' && m.late.lateSince.half.startsWith('2026-01-01'),
    m.late,
  );
  check(
    'an empty answer is a failure, not a file',
    m.empty.ok === false && /only 0/.test(m.empty.error) && !(await fs.stat(path.join(tmp, 'empty.json')).catch(() => 0)),
    m.empty,
  );
  check(
    'a job that hangs is stopped',
    m.hangs.ok === false && /longer than/.test(m.hangs.error) && Date.now() - t < 5000,
    m.hangs,
  );
  check('a job made from another runs after it, once', ran.join() === 'first,second', ran);
  check('and is as old as the one it is made from', m.second.updated === m.first.updated && m.second.after === 'first', [
    m.first,
    m.second,
  ]);
  check('results say what happened', one.results.length === 6 && one.results.filter(x => x.ok).length === 4, one.results);
  const again = await runJobs(list, { out: tmp });
  check('nothing is asked twice in a row', again.results.length === 0, again.results);
  {
    // two days later the first one does not answer: what is made from it stays as it is, and does not pretend to be newer
    const both = { second: list.second, first: { ...list.first, run: () => Promise.reject(new Error('refused')) } },
      f = path.join(tmp, 'manifest.json'),
      old = JSON.parse(await fs.readFile(f, 'utf8')),
      then = new Date(Date.now() - 2 * DAY).toISOString();
    for (const id of ['first', 'second']) old[id].updated = then;
    await fs.writeFile(f, JSON.stringify(old));
    ran.length = 0;
    const r2 = await runJobs(both, { out: tmp }),
      m2 = await read('manifest.json');
    check(
      'a job made from another is not made again while that one fails',
      !ran.length && r2.results.map(x => x.id).join() === 'first' && m2.second.updated === then && m2.first.updated === then,
      r2.results,
    );
    check(
      'nobody is told about it twice',
      overdue(both, { ...m2, first: { ...m2.first, since: new Date(Date.now() - 20 * DAY).toISOString() } }).length === 1,
    );
    // a copy with another date than its source, as earlier versions made them, is made again once
    old.second.updated = new Date().toISOString();
    old.first.updated = new Date(Date.parse(old.second.updated) - 1000).toISOString();
    await fs.writeFile(f, JSON.stringify(old));
    const r3 = await runJobs(list, { out: tmp, only: [], group: 'daily' }),
      r4 = await runJobs(list, { out: tmp, group: 'daily' });
    check(
      'a copy with another date than its source is made again once',
      r3.results.map(x => x.id).join() === 'second' && !r4.results.length,
      [r3.results, r4.results],
    );
  }
  await runJobs(
    {
      good: {
        ...base,
        run: async () => {
          throw new Error('down');
        },
      },
    },
    { out: tmp, only: ['good'] },
  );
  const bad = await read('manifest.json');
  check(
    'after a failure the older copy and its date stay',
    bad.good.ok === false &&
      bad.good.updated === m.good.updated &&
      bad.good.fails === 1 &&
      bad.good.since &&
      (await read('good.json')).data.length === 3,
    bad.good,
  );
  {
    const down = async source =>
      (await runJobs({ good: { ...base, source, run: () => Promise.reject(new Error('down')) } }, { out: tmp, only: ['good'] }))
        .manifest.good;
    const again = await down(base.source),
      other = await down('Another');
    check(
      'the tries are counted for each source, the day since when something is wrong stays',
      again.fails === 2 && other.fails === 1 && other.since === bad.good.since,
      [again, other],
    );
  }
  {
    // a copy that was made before the list said how often its job runs, and that is not due for a year
    const file = path.join(tmp, 'manifest.json'),
      old = {
        ...(await read('manifest.json')),
        yearly: { updated: new Date().toISOString(), source: 'S', group: 'static', ok: true },
      };
    await fs.writeFile(file, JSON.stringify(old));
    await runJobs({ yearly: { ...base, every: 365 * DAY, group: 'static' } }, { out: tmp, group: 'static' });
    const m = (await read('manifest.json')).yearly;
    check(
      'how often a job runs is said at once, and not only when it runs again',
      m.every === 8760 && m.updated === old.yearly.updated,
      m,
    );
  }
  const slow = Object.fromEntries(['a', 'b', 'c'].map(k => [k, { ...base, run: () => sleep(60e3) }])),
    t2 = Date.now(),
    cutoff = await runJobs(slow, { out: tmp, limit: 80 });
  check(
    'the whole run has a limit too',
    Date.now() - t2 < 5000 && cutoff.results.every(x => !x.ok && /time for this run/.test(x.error)),
    cutoff.results,
  );
  check('an unknown name is an error', (await main(['nonsense'])) === 1);
  speak();
}

/* the copy in the repository against the copy of the last run */
{
  const out = path.join(tmp, 'out'),
    stored = path.join(tmp, 'stored');
  await Promise.all([fs.mkdir(out), fs.mkdir(stored)]);
  const put = (dir, id, updated, data, v) =>
      fs.writeFile(path.join(dir, id + '.json'), JSON.stringify({ updated, source: 'S', v, data })),
    A = '2026-06-01T00:00:00.000Z',
    B = '2026-06-02T00:00:00.000Z',
    list = Object.fromEntries(
      ['cachenew', 'reponew', 'reshaped', 'onlycache'].map(k => [
        k,
        { ...daily, group: 'daily', v: k === 'reshaped' ? 2 : undefined },
      ]),
    );
  await Promise.all([
    put(out, 'cachenew', A, ['repo']),
    put(stored, 'cachenew', B, ['cache']),
    put(out, 'reponew', B, ['repo']),
    put(stored, 'reponew', A, ['cache']),
    put(out, 'reshaped', A, ['repo'], 2),
    put(stored, 'reshaped', B, ['cache']),
    put(stored, 'onlycache', A, ['cache']),
    fs.writeFile(path.join(stored, 'broken.json'), '{"upd'),
    fs.writeFile(
      path.join(out, 'manifest.json'),
      JSON.stringify({ cachenew: { updated: A }, reponew: { updated: B }, reshaped: { updated: A, v: 2 } }),
    ),
    fs.writeFile(
      path.join(stored, 'manifest.json'),
      JSON.stringify({
        cachenew: { updated: B, ok: false, error: 'down', since: B, fails: 3 },
        reponew: { updated: A, ok: false, error: 'down', since: B, tried: B, fails: 4, source: 'Old' },
        reshaped: { updated: B },
      }),
    ),
  ]);
  await takeStored(list, out, stored);
  const who = async id => JSON.parse(await fs.readFile(path.join(out, id + '.json'), 'utf8')).data[0],
    m = JSON.parse(await fs.readFile(path.join(out, 'manifest.json'), 'utf8'));
  check('a newer copy of an earlier run is used', (await who('cachenew')) === 'cache' && m.cachenew.fails === 3, m.cachenew);
  check('a newer file in the repository wins', (await who('reponew')) === 'repo' && m.reponew.updated === B, m.reponew);
  check('and it is known whose refusal is noted there', m.reponew.fails === 4 && m.reponew.source === 'Old', m.reponew);
  check(
    'a file in the new shape wins over a newer one in the old shape',
    (await who('reshaped')) === 'repo' && m.reshaped.v === 2,
    m.reshaped,
  );
  check(
    'a copy the repository does not have is taken over',
    (await who('onlycache')) === 'cache' && m.onlycache?.updated === A,
    m.onlycache,
  );
}

/* telling the owner */
{
  const list = { a: hourly, b: daily, c: { ...daily, every: 30 * DAY } },
    m = {
      a: { updated: past(2 * DAY), ok: false, since: past(30 * HOUR), error: 'host answered with error 503' },
      b: { updated: past(HOUR), ok: true, lateSince: { Half: past(4 * DAY) } },
      c: { updated: past(20 * DAY), ok: false, since: past(5 * DAY), error: 'x' },
    },
    late = overdue(list, m, now);
  check(
    'long failures and long missing parts are reported, short ones are not',
    late.map(x => x.source).join() === 'H,Half (b)',
    late,
  );
  const text = alarmText(late);
  check(
    'the message says what, since when and why',
    text.includes('**H**, since 2026-06-14') && text.includes('error 503'),
    text,
  );
  check('nothing wrong: no message', alarmText([]) === '');
  const evil = summary({ a: hourly }, {}, [{ id: 'a', ok: false, error: 'x | `y` <img> @someone\n# z' }], now);
  check('the text of an error cannot change the table or call people', !/<img>|@someone|\n# z/.test(evil), evil);
  const files = { GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: path.join(tmp, 'sum'), GITHUB_OUTPUT: path.join(tmp, 'outp') };
  hush();
  await tellActions(list, m, [{ id: 'a', ok: false, error: 'down' }], files);
  speak();
  const o = await fs.readFile(files.GITHUB_OUTPUT, 'utf8');
  check(
    'later steps get the values',
    /^changed=yes$/m.test(o) &&
      /^alarm<</m.test(o) &&
      (await fs.readFile(files.GITHUB_STEP_SUMMARY, 'utf8')).includes('## Sources'),
    o,
  );
}
await fs.rm(tmp, { recursive: true, force: true });
done();
