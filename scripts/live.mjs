// Asks every source that the page itself asks, once, the way a reader's browser does: the crime lists, the lookups, the live map
// layers and the maps of the planets in the universe, with neutral examples. For the weekly check on GitHub
// (.github/workflows/checks.yml), because the tests never leave this computer and nobody would notice when a source changes or stops.
//
//   node scripts/live.mjs [--state=sources.json] [part of a name ...]
//
// What fails is asked once more at the end. sources.json remembers how each one did before: only what has worked and then fails, or
// finds nothing, in two runs in a row goes into the report. A source that has never answered here may refuse the machines of GitHub
// and still work for readers, so it is only listed on the page of the run.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const PATIENCE = 2; // runs in a row

/* What the lookups are tried with: large companies, public places and the examples that such services name themselves. */
const EXAMPLES = {
  domain: 'wikipedia.org',
  url: 'https://www.wikipedia.org/',
  ip: '8.8.8.8',
  asn: 'AS13335',
  email: 'info@example.com',
  username: 'octocat',
  account: 'GitHub: octocat',
  org: 'Siemens',
  topic: 'earthquake',
  place: { label: 'Berlin', lat: 52.52, lon: 13.405 },
  country: 'Germany',
  person: 'Albert Einstein',
  vessel: 'IMO 9811000',
  aircraft: 'G-STBA',
  vehicle: '1HGCM82633A004352',
  phone: '+44 20 7946 0000',
  crypto: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
  hash: '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f',
  cve: 'CVE-2021-44228',
  malware: 'Emotet',
};

/* ---------- what the results mean ---------- */
/**
 * was: { id: { name, worked: day or null, bad: runs in a row, error } }. seen: [{ id, name, ok, error }] of this run.
 * Gives the same list anew. What was not asked this time stays as it was; what the site no longer uses is dropped by `all`.
 */
export function remember(was, seen, day, all = false) {
  const now = all ? {} : { ...was };
  for (const { id, name, ok, error } of seen) {
    const old = was[id] || { worked: null, bad: 0 };
    now[id] = ok ? { name, worked: day, bad: 0 } : { name, worked: old.worked, bad: old.bad + 1, error };
  }
  return now;
}
const cell = s =>
  String(s ?? '')
    .replace(/[|`<>@\r\n]+/g, ' ')
    .slice(0, 160);
/** The text of the issue, or nothing. */
export function report(state) {
  const l = Object.values(state)
    .filter(x => x.worked && x.bad >= PATIENCE)
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!l.length) return '';
  return [
    'The page asks these sources itself. They used to answer the weekly check, and have failed it twice in a row:',
    '',
    ...l.map(x => `- **${cell(x.name)}**: ${cell(x.error).replace(/[.!?]?$/, '.')} It last worked on ${x.worked}.`),
    '',
    'The rest of the page goes on working and says what is missing. A source may have moved, changed its form or shut down; its own site usually says so. This issue closes itself when all of them answer again.',
  ].join('\n');
}
/** The table on the page of the run. */
export function table(state, seen) {
  const bad = seen.filter(x => !x.ok);
  return [
    `## Sources that the page asks itself: ${seen.length - bad.length} of ${seen.length} answered`,
    '',
    ...(bad.length ? ['| Source | This time | Last worked | Runs in a row |', '| --- | --- | --- | ---: |'] : []),
    ...bad.map(x => `| ${cell(x.name)} | ${cell(x.error)} | ${state[x.id].worked || 'never here'} | ${state[x.id].bad} |`),
    '',
  ].join('\n');
}

/* ---------- asking ---------- */
/* Runs in the page. Gives the names of all things to try. */
const listing = async examples => {
  const load = n => import(new URL('js/' + n, document.baseURI).href),
    [lookups, layers, crime, search, net, bodies] = await Promise.all(
      ['inv/lookups.js', 'map/layers.js', 'crime/sources.js', 'crime/search.js', 'core/net.js', 'universe/look/bodies.js'].map(
        load,
      ),
    ),
    run = {},
    // the part of a city that somebody could be looking at
    bounds = {
      getNorth: () => 52.54,
      getSouth: () => 52.5,
      getEast: () => 13.44,
      getWest: () => 13.36,
      getCenter: () => ({ lat: 52.52, lng: 13.4, wrap: () => ({ lat: 52.52, lng: 13.4 }) }),
      contains: () => true,
    },
    names = {};
  for (const s of crime.SOURCES) {
    names['crime ' + s.id] = `Crime: ${s.name}`;
    run['crime ' + s.id] = async signal => {
      const at = { name: s.area, lat: s.lat, lon: s.lon },
        // a list for a whole country has no middle, so all of it is taken; police.uk gives only so many for one circle; for the others
        // the widest circle that the page offers, because a longer list of areas could be refused where the page never is
        km = s.id === 'uk' ? 2 : s.reach > 100 ? s.reach : Math.max(...search.RADII, s.wide || 0),
        r = await search.ask(s, signal, s.kind === 'live' ? 2 : 30 + (s.lag || 0), { at, km }, 4e4);
      if (r.made) return null;
      // on a good day nothing burns and nobody is warned
      return r.rows.length || (/fire|warning/.test(s.id) ? 1 : 0);
    };
  }
  for (const L of lookups.LOOKUPS) {
    const n = L.kinds
      .filter(k => examples[k])
      .map(k => ({ id: 'x', kind: k, facts: {}, ...(examples[k].label ? examples[k] : { label: examples[k] }) }))
      .find(L.fits);
    if (!n) continue;
    names['lookup ' + L.id] = `Lookup: ${L.name}`;
    run['lookup ' + L.id] = async signal => {
      const r = await L.run(n, { signal });
      if (r.skipped) return null;
      if (r.failed?.length) throw new Error(r.failed.map(f => `${f.site}: ${f.error}`).join('; '));
      return (r.items?.length || 0) + Object.values(r.facts || {}).filter(Boolean).length + (r.at ? 1 : 0) + (r.note ? 1 : 0);
    };
  }
  // these wait for a place or a key of the reader; the crime lists are asked above
  const later = ['devices', 'crime', 'crimelive', 'flockother'];
  for (const [id, l] of Object.entries(layers.LAYERS))
    for (const [how, f] of [
      ['', () => l.load],
      [' close up', () => l.view?.load],
    ]) {
      if (!f() || later.includes(id)) continue;
      names[`layer ${id}${how}`] = `Map: ${l.name}${how}`;
      run[`layer ${id}${how}`] = async signal => {
        const d = how ? await l.view.load(bounds, 15, { signal }) : await l.load({ signal });
        if (!d || d.mode === 'copy') return null; // the builder looks after those
        return d.n ?? d.fc?.features.length ?? (d.tiles ? 1 : 0);
      };
    }
  // one picture from the middle of the coarsest and of the finest level of each map
  const maps = Object.entries(bodies.LOOK).map(([id, l]) => [id, l.tiles]);
  for (const [id, tiles] of [...maps, ['earth at night', bodies.night()]])
    for (const [how, t] of tiles?.length ? Object.entries({ 'from afar': tiles[0], 'close up': tiles.at(-1) }) : []) {
      names[`ground ${id} ${how}`] = `Universe: ground of ${id[0].toUpperCase() + id.slice(1)}, ${how}`;
      run[`ground ${id} ${how}`] = async signal => {
        const wide = t.nx / (t.cut || 1),
          r = await fetch(t.url(Math.floor(wide / 2), Math.floor(wide / 4)), { signal });
        if (!r.ok) throw new Error(`It answers with error ${r.status}`);
        return (await createImageBitmap(await r.blob())).width > 1 ? 1 : 0;
      };
    }
  window.tried = { run, health: net.health };
  return names;
};
/* Runs in the page. Tries one thing: { n } (null: nothing to ask here) or { error }. */
const trying = id => {
  const stop = AbortSignal.timeout(6e4);
  return Promise.race([
    window.tried.run[id](stop).then(n => ({ n })),
    new Promise(ok => setTimeout(() => ok({ error: 'No answer in a minute' }), 61e3)),
  ]).catch(e => ({ error: e?.message || String(e) }));
};
// Things that are missing on purpose, not faults
const NEEDS = /needs a relay|relay \(see Settings\)|\bkey\b|has not been able to renew its copy|is not on this site/i;

export async function askAll(only = []) {
  const { browser, serve } = await import('../tests/lib.mjs'),
    site = await serve(rel => (rel === 'blank.html' ? '<!doctype html><title>.</title>' : undefined)),
    br = await browser(),
    p = await (await br.newContext()).newPage();
  try {
    await p.goto(site.base + 'blank.html');
    const names = await p.evaluate(listing, EXAMPLES),
      ids = Object.keys(names).filter(
        id => !only.length || only.some(o => (id + names[id]).toLowerCase().includes(o.toLowerCase())),
      ),
      got = {},
      round = async list => {
        const queue = [...list];
        await Promise.all(
          Array.from({ length: 5 }, async () => {
            while (queue.length) {
              const id = queue.shift();
              got[id] = await p.evaluate(trying, id);
            }
          }),
        );
      };
    await round(ids);
    const again = ids.filter(id => got[id].error || got[id].n === 0);
    if (again.length) {
      await new Promise(ok => setTimeout(ok, 45e3));
      await round(again);
    }
    return ids
      .filter(id => got[id].n !== null && !NEEDS.test(got[id].error || ''))
      .map(id => ({
        id,
        name: names[id],
        ok: got[id].n > 0,
        n: got[id].n,
        error: got[id].error || (got[id].n > 0 ? undefined : 'It answers, but nothing is found in the answer'),
      }));
  } finally {
    await br.close();
    site.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2),
    file = args.find(a => a.startsWith('--state='))?.slice(8),
    only = args.filter(a => !a.startsWith('--')),
    was = file ? JSON.parse(await fs.readFile(file, 'utf8').catch(() => '{}')) : {},
    seen = await askAll(only),
    state = remember(was, seen, new Date().toISOString().slice(0, 10), !only.length);
  if (file) await fs.writeFile(file, JSON.stringify(state, null, 1));
  const text = table(state, seen);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, text);
  if (process.env.GITHUB_OUTPUT)
    await fs.appendFile(process.env.GITHUB_OUTPUT, `report<<END-OF-REPORT\n${report(state)}\nEND-OF-REPORT\n`);
  // when hardly anything answers, the fault is on this side
  if (seen.filter(x => x.ok).length < seen.length / 2) process.exitCode = 1;
}
