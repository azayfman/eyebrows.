// Fetches the public sources a browser is not allowed to read directly (no CORS)
// and writes compact JSON files into data/. Runs on a schedule in GitHub Actions (.github/workflows/pages.yml).
//
//   node scripts/build-data.mjs                  every job that is due
//   node scripts/build-data.mjs fires volcanoes  only these jobs, due or not
//   node scripts/build-data.mjs --group=fast     only jobs of one group
//   node scripts/build-data.mjs --force          every job, due or not
//   --fresh=fires,news   treat these as due as well (or "all")
//   --stored=folder      first take over newer copies kept there from earlier runs
//   --limit=25           stop after 25 minutes; what is not ready keeps its older copy
//
// A job that fails leaves the previous file in place; data/manifest.json records it.
// The jobs themselves are in jobs/, one file for each subject. What says that something is still to come is in missions.mjs.
//
// What belongs in the repository: one copy of every file, so that a fresh clone and the tests work without a connection.
// They are starting copies, not a history. The hourly copies live in the cache of the workflow and are never committed.
// Commit a file again only when its shape changes (raise `v`) or its content was wrong. The cell-tower tiles are never committed.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cells } from './jobs/cells.mjs';
import { companies } from './jobs/companies.mjs';
import { earth } from './jobs/earth.mjs';
import { events } from './jobs/events.mjs';
import { internet } from './jobs/internet.mjs';
import { reference } from './jobs/reference.mjs';
import { space } from './jobs/space.mjs';
import { surveillance } from './jobs/surveillance.mjs';
import { runJobs, takeStored, tellActions } from './runner.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');

/** Every job by its name, which is also the name of its file in data/. Each file in jobs/ holds those that belong together. */
export const jobs = { ...reference, ...surveillance, ...companies, ...internet, ...earth, ...events, ...space, ...cells };

/* ---------- start ---------- */
/** Returns the exit code. A failing source is not a failing run: the site is published with the older copy, and tellActions() reports it. */
export async function main(argv) {
  const opt = k => argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) || '',
    list = s => s.split(/[\s,]+/).filter(Boolean),
    only = argv.filter(a => !a.startsWith('--')),
    fresh = argv.includes('--force') ? ['all'] : list(opt('fresh'));
  const odd = [...only, ...fresh].filter(x => !jobs[x] && x !== 'all');
  if (odd.length) {
    console.error(`There is no source called ${odd.join(', ')}. Choose from: ${Object.keys(jobs).join(', ')}`);
    return 1;
  }
  if (opt('stored')) {
    const took = await takeStored(jobs, OUT, path.resolve(opt('stored')));
    console.log(took.length ? `Newer copies from earlier runs: ${took.join(', ')}` : 'No newer copies from earlier runs');
  }
  const { results, manifest } = await runJobs(jobs, {
    out: OUT,
    only,
    fresh,
    group: opt('group'),
    limit: opt('limit') ? +opt('limit') * 60e3 : Infinity,
  });
  await tellActions(jobs, manifest, results);
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(await main(process.argv.slice(2)));
