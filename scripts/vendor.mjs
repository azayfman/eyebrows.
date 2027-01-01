// The libraries inside vendor/ and scripts/vendor/. They are files of the repository, so that the site needs nothing from elsewhere.
// This makes them from the packages of npm. vendor/package.json names the exact versions, which also lets GitHub see what is used.
//
//   npm ci --prefix vendor --ignore-scripts     fetches the packages
//   node scripts/vendor.mjs                     makes the files anew, with their versions and licences in vendor/LICENSES.txt
//   node scripts/vendor.mjs --check             changes nothing, says whether the files here are the ones that come out
//   node scripts/vendor.mjs --news              which libraries have a known fault, or a newer version since a month (asks npm)
//
// To take a newer version:   npm install --prefix vendor --ignore-scripts --save-dev --save-exact three@latest
// then make the files, run the tests and look at the pages that use the library.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  packages = path.join(root, 'vendor/node_modules');

/* file: what the site needs from the packages. esbuild makes one small file of it. */
export const MADE = {
  'vendor/anthropic.js': "export { default as Anthropic } from '@anthropic-ai/sdk';",
  'vendor/d3-force.js': "export { forceSimulation, forceManyBody, forceLink, forceCollide, forceX, forceY } from 'd3-force';",
  'vendor/exifr.js': "export { default as exifr } from 'exifr';",
  'vendor/hyparquet.js':
    "export { parquetMetadataAsync, parquetRead } from 'hyparquet'; export { compressors } from 'hyparquet-compressors';",
  'vendor/satellite.js': "export { json2satrec, propagate, gstime, eciToGeodetic, degreesLat, degreesLong } from 'satellite.js';",
  'vendor/three.mjs': "export * from 'three';",
  'vendor/zxing.mjs': "export { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';",
};
/* file: a file of a package, taken as it is, or packed when its name here ends in .gz. Only the line that points to its source map is
   left out. */
export const TAKEN = {
  'vendor/maplibre-gl.mjs': 'maplibre-gl/dist/maplibre-gl.mjs',
  'vendor/maplibre-gl-worker.mjs': 'maplibre-gl/dist/maplibre-gl-worker.mjs',
  'vendor/maplibre-gl.css': 'maplibre-gl/dist/maplibre-gl.css',
  'vendor/hls.mjs': 'hls.js/dist/hls.light.min.mjs',
  'scripts/vendor/h3.cjs': 'h3-js/dist/h3-js.umd.js',
  'vendor/libheif.mjs': 'libheif-js/libheif-wasm/libheif.js',
  'vendor/libheif.wasm': 'libheif-js/libheif-wasm/libheif.wasm',
  'vendor/tesseract.mjs': 'tesseract.js-core/tesseract-core-simd-lstm.js',
  'vendor/tesseract.wasm.gz': 'tesseract.js-core/tesseract-core-simd-lstm.wasm',
  'vendor/tesseract-eng.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  'vendor/tz-lookup.js': '@photostructure/tz-lookup/tz.js',
  'vendor/zxing.wasm': 'zxing-wasm/dist/reader/zxing_reader.wasm',
  ...Object.fromEntries(
    ['ibm-plex-mono 400', 'ibm-plex-mono 500', 'ibm-plex-sans 400', 'ibm-plex-sans 500', 'ibm-plex-sans 600']
      .concat('saira-condensed 500', 'saira-condensed 600')
      .map(x => x.split(' '))
      .map(([f, w]) => [`vendor/fonts/${f}-latin-${w}-normal.woff2`, `@fontsource/${f}/files/${f}-latin-${w}-normal.woff2`]),
  ),
};
/* Files that are no modules get a last line that makes them one: [what goes, what comes]. */
const MODULE = {
  'vendor/libheif.mjs': [/$/, '\nexport default libheif;\n'],
  'vendor/tesseract.mjs': [/if\(typeof exports===.*$/s, 'export default TesseractCore;\n'],
  'vendor/tz-lookup.js': [/"undefined"!=typeof module&&.*$/s, 'export default tzlookup;\n'],
};
/* Their part of LICENSES.txt is written by hand; the whole text of libheif's licence has its own file. */
const OWN_WORDS = ['libheif-js', '@photostructure/tz-lookup', '@tesseract.js-data/eng'];
const HEAD = /^== (\S+) (\d\S*)(.*)$/;

/** All files as they come out: [Map of name to bytes, Map of package to version]. */
async function make() {
  const { build } = await import(path.join(packages, 'esbuild/lib/main.js')),
    out = new Map(),
    used = new Map(),
    use = async p =>
      used.has(p) || used.set(p, JSON.parse(await fs.readFile(path.join(packages, p, 'package.json'), 'utf8')).version);
  for (const [f, contents] of Object.entries(MADE)) {
    const r = await build({
      stdin: { contents, resolveDir: path.join(root, 'vendor') },
      bundle: true,
      minify: true,
      format: 'esm',
      legalComments: 'none', // they are in LICENSES.txt
      external: ['node:*'],
      logLevel: 'error',
      metafile: true,
      write: false,
    });
    out.set(f, Buffer.from(r.outputFiles[0].contents));
    for (const [name, x] of Object.entries(Object.values(r.metafile.outputs)[0].inputs)) {
      const p = name.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1];
      if (p && x.bytesInOutput) await use(p);
    }
  }
  for (const [f, from] of Object.entries(TAKEN)) {
    const b = await fs.readFile(path.join(packages, from));
    out.set(
      f,
      /\.(woff2|wasm)$/.test(f) || from.endsWith('.gz')
        ? b
        : f.endsWith('.gz')
          ? gzipSync(b, { level: 9 })
          : Buffer.from(
              b
                .toString()
                .replace(/\/\/# sourceMappingURL=\S*\s*$/, '')
                .replace(...(MODULE[f] || ['', ''])),
            ),
    );
    await use(from.match(/^(?:@[^/]+\/)?[^/]+/)[0]);
  }
  out.set('vendor/LICENSES.txt', Buffer.from(await licences(used)));
  return [out, used];
}
/** The list of licences with the versions of today, and with a new part for every package that had none. */
async function licences(used) {
  const had = await fs.readFile(path.join(root, 'vendor/LICENSES.txt'), 'utf8'),
    named = new Set(),
    lines = had.split('\n').map(l => {
      const m = l.match(HEAD);
      if (m) named.add(m[1]);
      return m && used.has(m[1]) ? `== ${m[1]} ${used.get(m[1])}${m[3]}` : l;
    }),
    even = s => s.replace(/\s+/g, ' ').trim(),
    all = even(had);
  let text = lines.join('\n').trimEnd();
  for (const [p, version] of used) {
    const d = path.join(packages, p),
      file = (await fs.readdir(d)).find(f => /^licen[cs]e(\.\w+)?$/i.test(f)),
      licence = file ? (await fs.readFile(path.join(d, file), 'utf8')).trim() : '';
    if (!named.has(p)) {
      const { license, author } = JSON.parse(await fs.readFile(path.join(d, 'package.json'), 'utf8'));
      text += `\n\n== ${p} ${version}\n${licence || `Licence: ${license}. ${author?.name || author || ''}`.trim()}`;
    } else if (licence && !OWN_WORDS.includes(p) && !all.includes(even(licence)))
      console.warn(`The licence of ${p} reads differently now: look at vendor/LICENSES.txt`);
  }
  return text + '\n';
}

/** Text for an issue, or nothing. outdated: { name: { current, latest, days } }, faults: npm's answer to "audit". */
export function newsText(outdated, faults, patience = 30) {
  const bad = Object.values(faults?.vulnerabilities || {}).filter(v => v.via.some(x => typeof x === 'object')),
    old = Object.entries(outdated).filter(
      ([n, x]) => x.latest !== x.current && x.days >= patience && !bad.some(b => b.name === n),
    ),
    l = [
      ...bad.map(v => {
        const x = v.via.find(q => typeof q === 'object');
        return `- **${v.name}**: a known fault (${v.severity}). ${String(x.title).replace(/[<>@`|\r\n]+/g, ' ')} ${/^https:\/\/github\.com\/advisories\/[\w-]+$/.test(x.url) ? x.url : ''}`.trim();
      }),
      ...old.map(
        ([n, x]) =>
          `- **${n}**: ${x.current} is used, ${x.latest} has been out for ${Math.floor(x.days / 30)} month${x.days >= 60 ? 's' : ''}.`,
      ),
    ];
  if (!l.length) return '';
  return [
    bad.length
      ? 'Libraries that are part of the site need an update. At least one of them has a known fault, so this should not wait:'
      : 'There are newer versions of libraries that are part of the site. No fault is known, so there is no hurry:',
    '',
    ...l,
    '',
    'How it is done stands at the top of `scripts/vendor.mjs`. Afterwards the tests show whether everything still works. This issue closes itself when the versions are up to date.',
  ].join('\n');
}
/* What npm says about the versions in vendor/package.json. */
async function news() {
  const run = promisify(execFile),
    json = async (...a) => {
      // "audit" ends with an error when it finds something, and still answers
      const { stdout } = await run('npm', [...a, '--json'], { maxBuffer: 1 << 28 }).catch(e => e);
      return JSON.parse(stdout);
    },
    used = JSON.parse(await fs.readFile(path.join(root, 'vendor/package.json'), 'utf8')).devDependencies,
    outdated = {};
  for (const [n, current] of Object.entries(used)) {
    if (/^@fontsource\/|^esbuild$/.test(n)) continue; // fonts do not age, and esbuild is only a tool
    const x = await json('view', n, 'version', 'time'),
      days = (Date.now() - Date.parse(x.time[x.version])) / 864e5;
    if (!(days >= 0)) throw new Error('npm did not say when ' + n + ' came out');
    outdated[n] = { current, latest: x.version, days };
  }
  const faults = await json('audit', '--package-lock-only', '--prefix', path.join(root, 'vendor'));
  if (!faults.metadata) throw new Error('npm did not answer the question about faults');
  return newsText(outdated, faults);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--news')) console.log(await news());
  else {
    const [out] = await make(),
      changed = [];
    for (const [f, b] of out) {
      const had = await fs.readFile(path.join(root, f)).catch(() => null);
      if (had?.equals(b)) continue;
      // another version of Node may pack the same thing differently
      if (had && f.endsWith('.gz') && gunzipSync(had).equals(gunzipSync(b))) continue;
      changed.push(f);
      if (!process.argv.includes('--check')) await fs.writeFile(path.join(root, f), b);
    }
    console.log(
      changed.length ? `Different: ${changed.join(', ')}` : `All ${out.size} files are the ones that come out of the packages`,
    );
    if (process.argv.includes('--check') && changed.length) process.exitCode = 1;
  }
}
