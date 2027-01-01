// Keeps the site working without a connection, and spares phones from loading the same files again.
// scripts/stamp.mjs fills these two in when the site is published. BUILD is a fingerprint of the code and of the Universe's files, so
// an hourly refresh of the data is not a new version. MARKS holds the fingerprint of each file: { 'js/main.js': '1f0c…' }.
const BUILD = '__BUILD__',
  MARKS = {};
// Other sites of the same GitHub account share this place, hence the name in front
const SHELL = 'highbrow-shell-' + BUILD, // the app itself
  DATA = 'highbrow-data-1', // copies that the timer refreshes
  SKY = 'highbrow-universe-1'; // the files of the Universe, which hardly ever change
// Every file of the app itself. tests/offline.test.mjs checks that none is missing.
const FILES = [
  './',
  'app.webmanifest',
  'assets/carbon.webp',
  'assets/icon.svg',
  'css/app.css',
  'css/astro.css',
  'css/universe.css',
  'css/crime.css',
  'css/fusion.css',
  'css/geo.css',
  'css/investigate.css',
  'css/light.css',
  'css/map.css',
  'js/astro/address.js',
  'js/astro/astro.js',
  'js/astro/comets.js',
  'js/astro/craft.js',
  'js/astro/ephem.js',
  'js/astro/events.js',
  'js/astro/lengths.js',
  'js/astro/night.js',
  'js/astro/objects.js',
  'js/astro/passes.js',
  'js/astro/pictures.js',
  'js/astro/series.js',
  'js/astro/view.js',
  'js/backup.js',
  'js/cams/big.js',
  'js/cams/camera.js',
  'js/cams/cams.js',
  'js/cams/wall.js',
  'js/check.js',
  'js/look.js',
  'js/core/charts.js',
  'js/core/claude.js',
  'js/core/coords.js',
  'js/core/disputed.js',
  'js/core/dom.js',
  'js/core/geo.js',
  'js/core/here.js',
  'js/core/keep.js',
  'js/core/lands.js',
  'js/core/maplink.js',
  'js/core/earth.js',
  'js/core/net.js',
  'js/core/numbers.js',
  'js/core/othernames.js',
  'js/core/placebox.js',
  'js/core/position.js',
  'js/core/saver.js',
  'js/core/sealed.js',
  'js/core/store.js',
  'js/core/units.js',
  'js/core/update.js',
  'js/crime/ask.js',
  'js/crime/board.js',
  'js/crime/groups.js',
  'js/crime/layer.js',
  'js/crime/live.js',
  'js/crime/more.js',
  'js/crime/search.js',
  'js/crime/sources.js',
  'js/crime/terms.js',
  'js/crime/tidy.js',
  'js/crime/time.js',
  'js/crime/trend.js',
  'js/crime/usa.js',
  'js/crime/words.js',
  'js/crime/world.js',
  'js/find-names.js',
  'js/find.js',
  'js/fusion/analyst.js',
  'js/fusion/fusion.js',
  'js/fusion/names.js',
  'js/fusion/read.js',
  'js/fusion/stories.js',
  'js/fusion/collect.js',
  'js/fusion/copies.js',
  'js/fusion/kept.js',
  'js/fusion/launches.js',
  'js/fusion/origin.js',
  'js/fusion/parts.js',
  'js/fusion/tools.js',
  'js/fusion/watch.js',
  'js/fusion/when.js',
  'js/fusion/words.js',
  'js/fusion/without.js',
  'js/help.js',
  'js/inv/accounts.js',
  'js/inv/addresses.js',
  'js/inv/aimarks.js',
  'js/inv/ask.js',
  'js/inv/bin.js',
  'js/inv/around.js',
  'js/inv/brief.js',
  'js/inv/case.js',
  'js/inv/chooser.js',
  'js/inv/claims.js',
  'js/inv/companies.js',
  'js/inv/comparing.js',
  'js/inv/copies.js',
  'js/inv/desk.js',
  'js/inv/diary.js',
  'js/inv/drafts.js',
  'js/inv/drawn.js',
  'js/inv/drawshadow.js',
  'js/inv/evidence.js',
  'js/inv/grids.js',
  'js/inv/inflate.js',
  'js/inv/filename.js',
  'js/inv/files.js',
  'js/inv/geofiles.js',
  'js/inv/geoint.js',
  'js/inv/geosat.js',
  'js/inv/geosun.js',
  'js/inv/geotools.js',
  'js/inv/table.js',
  'js/inv/magnetic.js',
  'js/inv/nearby.js',
  'js/inv/pastweather.js',
  'js/inv/shadows.js',
  'js/inv/shot.js',
  'js/inv/areas.js',
  'js/inv/sites.js',
  'js/inv/spots.js',
  'js/inv/streets.js',
  'js/inv/graph.js',
  'js/inv/graphtab.js',
  'js/inv/heic.js',
  'js/inv/heicworker.js',
  'js/inv/intel.js',
  'js/inv/itemside.js',
  'js/inv/jobbar.js',
  'js/inv/jobs.js',
  'js/inv/endings.js',
  'js/inv/kinds.js',
  'js/inv/linkform.js',
  'js/inv/letters.js',
  'js/inv/lists.js',
  'js/inv/lookups.js',
  'js/inv/match.js',
  'js/inv/matchworker.js',
  'js/inv/media.js',
  'js/inv/model.js',
  'js/inv/names.js',
  'js/inv/caselist.js',
  'js/inv/howto.js',
  'js/inv/intake.js',
  'js/inv/tables.js',
  'js/inv/onmap.js',
  'js/inv/savedlist.js',
  'js/inv/sample.js',
  'js/inv/proof.js',
  'js/inv/office.js',
  'js/inv/picture.js',
  'js/inv/questions.js',
  'js/inv/where.js',
  'js/inv/raw.js',
  'js/inv/reading.js',
  'js/inv/readings.js',
  'js/inv/readworker.js',
  'js/inv/report.js',
  'js/inv/branches.js',
  'js/inv/bring.js',
  'js/inv/results.js',
  'js/inv/risky.js',
  'js/inv/ships.js',
  'js/inv/startside.js',
  'js/inv/fold.js',
  'js/inv/stream.js',
  'js/inv/timeline.js',
  'js/inv/watch.js',
  'js/main.js',
  'js/settings.js',
  'js/caselock.js',
  'js/inv/rdap.js',
  'js/inv/rdw.js',
  'js/inv/registers.js',
  'js/inv/tabbar.js',
  'js/inv/toolbox.js',
  'js/inv/versions.js',
  'js/inv/video.js',
  'js/inv/viewer.js',
  'js/inv/wallets.js',
  'js/map/air.js',
  'js/map/area.js',
  'js/map/boards.js',
  'js/map/cells.js',
  'js/map/conflict.js',
  'js/map/draw.js',
  'js/map/feed.js',
  'js/map/fresh.js',
  'js/map/glow.js',
  'js/map/weather.js',
  'js/map/whereami.js',
  'js/map/layers.js',
  'js/map/layerfind.js',
  'js/map/map.js',
  'js/map/marks.js',
  'js/map/outages.js',
  'js/map/packed.js',
  'js/map/measure.js',
  'js/map/names.js',
  'js/map/near.js',
  'js/map/only.js',
  'js/map/flights.js',
  'js/map/harbours.js',
  'js/map/hazards.js',
  'js/map/launch.js',
  'js/map/look.js',
  'js/map/buttons.js',
  'js/map/card.js',
  'js/map/colours.js',
  'js/map/cover.js',
  'js/map/ground.js',
  'js/map/layerlist.js',
  'js/map/loading.js',
  'js/map/lost.js',
  'js/map/newslist.js',
  'js/map/pointer.js',
  'js/map/sheets.js',
  'js/map/tilt.js',
  'js/map/trace.js',
  'js/map/travel.js',
  'js/map/play.js',
  'js/map/aloft.js',
  'js/map/photos.js',
  'js/map/pickspot.js',
  'js/map/picture.js',
  'js/map/planes.js',
  'js/map/radio.js',
  'js/map/radiobar.js',
  'js/map/room.js',
  'js/map/route.js',
  'js/map/send.js',
  'js/map/side.js',
  'js/map/spot.js',
  'js/map/strip.js',
  'js/map/style.js',
  'js/map/trains.js',
  'js/map/usa.js',
  'js/map/views.js',
  'js/map/wall.js',
  'js/map/ways.js',
  'vendor/fonts/ibm-plex-mono-latin-400-normal.woff2',
  'vendor/fonts/ibm-plex-mono-latin-500-normal.woff2',
  'vendor/fonts/ibm-plex-sans-latin-400-normal.woff2',
  'vendor/fonts/ibm-plex-sans-latin-500-normal.woff2',
  'vendor/fonts/ibm-plex-sans-latin-600-normal.woff2',
  'vendor/fonts/saira-condensed-latin-500-normal.woff2',
  'vendor/fonts/saira-condensed-latin-600-normal.woff2',
  'vendor/d3-force.js',
  'vendor/maplibre-gl.css',
  'vendor/satellite.js',
];
// Larger files: stored quietly after the first visit, so that they do not slow it down. If one fails it is stored when first used.
// Those of the Universe wait until somebody has opened it, and some libraries until they are used: see later().
const LATER = [
  'js/core/borderlines.js', // where countries meet, for telling which one a spot is in
  'js/core/isles.js', // small islands and tips of land, for the same
  'js/core/districts.js', // names that are parts of a city
  'js/core/across.js', // where the closest town can be in another country
  'js/core/regions.js', // names of states, seas and deserts for the search
  'js/core/moreplaces.js', // lesser known places, for the look-ups of Claude
  'assets/levels-pasted.webp', // examples in Media forensics
  'assets/levels-untouched.webp',
  'vendor/maplibre-gl.mjs',
  'vendor/maplibre-gl-worker.mjs',
  'vendor/exifr.js',
  'vendor/libheif.mjs',
  'vendor/libheif.wasm',
  'vendor/tesseract.mjs',
  'vendor/tesseract.wasm.gz',
  'vendor/tesseract-eng.gz',
  'vendor/zxing.mjs',
  'vendor/zxing.wasm',
  'vendor/tz-lookup.js',
  'vendor/anthropic.js',
  'vendor/hls.mjs',
  'vendor/three.mjs',
  // universe: written by scripts/universe/offline.mjs
  'js/universe/core-files.js',
  'js/universe/engine.js',
  'js/universe/files.js',
  'js/universe/fly.js',
  'js/universe/glsl.js',
  'js/universe/hud.js',
  'js/universe/hud/coming.js',
  'js/universe/hud/compare.js',
  'js/universe/hud/credits.js',
  'js/universe/hud/facts.js',
  'js/universe/hud/famous.js',
  'js/universe/hud/find.js',
  'js/universe/hud/icons.js',
  'js/universe/hud/intro.js',
  'js/universe/hud/kinds.js',
  'js/universe/hud/labels.js',
  'js/universe/hud/layers.js',
  'js/universe/hud/line.js',
  'js/universe/hud/lists.js',
  'js/universe/hud/photos.js',
  'js/universe/hud/pick.js',
  'js/universe/hud/sheet.js',
  'js/universe/hud/side.js',
  'js/universe/hud/sound.js',
  'js/universe/hud/stops.js',
  'js/universe/hud/touch.js',
  'js/universe/hud/tours.js',
  'js/universe/hud/words.js',
  'js/universe/items.js',
  'js/universe/kept.js',
  'js/universe/layers.js',
  'js/universe/layers/blackholes.js',
  'js/universe/layers/clusters.js',
  'js/universe/layers/comets.js',
  'js/universe/layers/constellations.js',
  'js/universe/layers/craft.js',
  'js/universe/layers/galaxies.js',
  'js/universe/layers/milkyway.js',
  'js/universe/layers/nebulae-great.js',
  'js/universe/layers/nebulae-kinds.js',
  'js/universe/layers/nebulae.js',
  'js/universe/layers/planets.js',
  'js/universe/layers/pulsars.js',
  'js/universe/layers/rocks.js',
  'js/universe/layers/satellites.js',
  'js/universe/layers/stars-numbers.js',
  'js/universe/layers/stars.js',
  'js/universe/layers/streaks.js',
  'js/universe/layers/web.js',
  'js/universe/layers/worlds-made.js',
  'js/universe/layers/worlds-marks.js',
  'js/universe/layers/worlds.js',
  'js/universe/level.js',
  'js/universe/look/about.js',
  'js/universe/look/air.js',
  'js/universe/look/beacons.js',
  'js/universe/look/bodies.js',
  'js/universe/look/cloud.js',
  'js/universe/look/clouds.js',
  'js/universe/look/cosmos.js',
  'js/universe/look/craft.js',
  'js/universe/look/crowd.js',
  'js/universe/look/first.js',
  'js/universe/look/galaxy.js',
  'js/universe/look/galaxymap.js',
  'js/universe/look/ground.js',
  'js/universe/look/hole.js',
  'js/universe/look/jets.js',
  'js/universe/look/known.js',
  'js/universe/look/lens.js',
  'js/universe/look/maps.js',
  'js/universe/look/marks.js',
  'js/universe/look/nebula-shapes.js',
  'js/universe/look/noise-block.js',
  'js/universe/look/orbit.js',
  'js/universe/look/orbits.js',
  'js/universe/look/parts.js',
  'js/universe/look/places.js',
  'js/universe/look/relief-worker.js',
  'js/universe/look/rings.js',
  'js/universe/look/rock.js',
  'js/universe/look/shapes.js',
  'js/universe/look/shell.js',
  'js/universe/look/star.js',
  'js/universe/look/starfield.js',
  'js/universe/look/starkind.js',
  'js/universe/look/stroke.js',
  'js/universe/look/sunshadow.js',
  'js/universe/look/surface.js',
  'js/universe/look/swarm.js',
  'js/universe/look/tail.js',
  'js/universe/look/thread.js',
  'js/universe/look/threads.js',
  'js/universe/look/tiles.js',
  'js/universe/look/today.js',
  'js/universe/look/whirl.js',
  'js/universe/look/world-kind.js',
  'js/universe/look/world-land.js',
  'js/universe/look/world-style.js',
  'js/universe/look/world.js',
  'js/universe/memory.js',
  'js/universe/names.js',
  'js/universe/pace.js',
  'js/universe/post.js',
  'js/universe/route.js',
  'js/universe/small/comets.js',
  'js/universe/small/dots.js',
  'js/universe/small/notable.js',
  'js/universe/small/rockdata.js',
  'js/universe/small/rockworker.js',
  'js/universe/small/satellites.js',
  'js/universe/small/satworker.js',
  'js/universe/small/towns.js',
  'js/universe/space.js',
  'js/universe/universe.js',
  'js/universe/watch.js',
  // universe end
];
const root = new URL('./', location.href),
  at = f => new URL(f, root).href;

/* ---- fingerprints ---- */
/** Whether these bytes are the file as this version has it. */
async function fits(bytes, mark) {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(sum, x => x.toString(16).padStart(2, '0'))
    .join('')
    .startsWith(mark);
}
/** The answer, if it is the file as this version has it. It is made anew from the bytes that were checked. */
async function exact(r, mark) {
  if (!r?.ok) return;
  const b = await r.arrayBuffer();
  if (await fits(b, mark))
    return new Response(b, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } });
}
/** What another site of the same address put into a store is not ours to read or to delete. */
const ours = async c => (await c.keys()).filter(q => q.url.startsWith(root.href));
/** The stores of earlier versions of this site, the newest first. Older versions gave them general names, which others may use too. */
async function stores(kind) {
  const names = (await caches.keys()).filter(k => k !== SHELL).reverse(),
    out = [];
  for (const k of names) {
    if (kind === 'shell' ? !/^(highbrow-)?shell-/.test(k) : k !== 'data-1') continue;
    const c = await caches.open(k);
    if ((await ours(c)).length) out.push([k, c]);
  }
  return out;
}
/** Deletes a store of an earlier version, or only what is ours in it when another site uses one of the same name. */
async function drop(name) {
  const c = await caches.open(name),
    all = (await c.keys()).length,
    mine = await ours(c);
  if (mine.length === all) return caches.delete(name);
  for (const q of mine) await c.delete(q);
}
/** A file as an earlier version stored it, if it has not changed since. */
async function carried(f, old) {
  if (MARKS[f])
    for (const [, c] of old) {
      const r = await exact(await c.match(at(f)), MARKS[f]);
      if (r) return r;
    }
}
/**
 * The file as this version has it. What the browser still has from this very visit is taken when its fingerprint is right, so that
 * nothing is loaded twice. Otherwise "reload" goes past the browser's own ten-minute copy, so files of two versions never mix.
 */
async function fetched(f) {
  if (MARKS[f]) {
    const had = await fetch(at(f), { cache: 'force-cache' })
      .then(r => exact(r, MARKS[f]))
      .catch(() => null);
    if (had) return had;
  }
  const r = await fetch(new Request(at(f), { cache: 'reload' }));
  if (!r.ok) throw new Error(`${f}: ${r.status}`);
  return r;
}

const PIECES = /^data\/(cells|surv)\//; // many small pieces of the map: left to the browser
const OPENED = at('universe-was-opened'); // a note in the store: whoever has been there gets all of its program for use offline
addEventListener('install', e => {
  e.waitUntil(
    (async () => {
      const old = await stores('shell'),
        c = await caches.open(SHELL);
      await Promise.all(FILES.map(async f => c.put(at(f), (await carried(f, old)) || (await fetched(f)))));
      // the larger ones are only carried over here; what is missing follows when the page asks for it
      await Promise.all(
        LATER.map(async f => {
          const r = await carried(f, old);
          if (r) await c.put(at(f), r);
        }),
      );
      for (const [, o] of old) if (await o.match(at('js/universe/engine.js'))) await c.put(OPENED, new Response(''));
    })(),
  );
});
addEventListener('activate', e => {
  e.waitUntil(
    (async () => {
      await moveIn().catch(() => {});
      for (const [k] of await stores('shell')) await drop(k);
      await clearSky().catch(() => {});
      await clients.claim();
    })(),
  );
});
/** Once: the data that an earlier version kept under a general name. */
async function moveIn() {
  for (const [k, c] of await stores('data')) {
    const to = await caches.open(DATA);
    for (const q of await ours(c)) {
      const f = new URL(q.url).pathname.slice(root.pathname.length),
        r = await c.match(q);
      if (f.startsWith('data/universe/')) await stash(f, r).catch(() => {});
      else if (!(await to.match(q))) await to.put(q, r);
    }
    await drop(k);
  }
}

// The page asks for the switch, so that it can reload itself at a good moment
addEventListener('message', e => {
  if (e.data === 'switch') skipWaiting();
  // The first visit loads its files before this worker is in charge, so the page names those it already has
  if (Array.isArray(e.data?.had)) e.waitUntil(Promise.all(e.data.had.map(u => had(new URL(u, root)).catch(() => {}))));
  if (e.data === 'later') e.waitUntil(later());
});
async function had(url) {
  if (!url.href.startsWith(root.href)) return;
  const f = url.pathname.slice(root.pathname.length);
  if (f === 'js/universe/engine.js') return (await caches.open(SHELL)).put(OPENED, new Response(''));
  if (f.startsWith('data/universe/')) {
    if (!MARKS[f]) return;
    // only from the browser's own copy: nothing is loaded a second time for this
    const r = await fetch(url, { cache: 'only-if-cached', mode: 'same-origin' });
    return r.ok && stash(f, r);
  }
  if (!f.startsWith('data/') || PIECES.test(f)) return;
  if (!(await (await caches.open(DATA)).match(url))) await dataFile(new Request(url), url);
}
/* Large and of no use to most: live video and Claude need a connection anyway, and few people open a photo of an iPhone's own kind
   or have the text in a picture read.
   They are kept from the first time they are used, and carried over to new versions like the rest. */
const WHEN_USED = /^vendor\/(hls|anthropic|libheif|tesseract|zxing)/;
async function later() {
  const c = await caches.open(SHELL),
    all = !!((await c.match(OPENED)) || (await c.match(at('js/universe/engine.js'))));
  for (const f of LATER) {
    if (WHEN_USED.test(f) || (!all && (f.startsWith('js/universe/') || f === 'vendor/three.mjs'))) continue;
    if (!(await c.match(at(f))))
      await fetched(f).then(
        r => c.put(at(f), r),
        () => {},
      );
  }
}

const keep = async (name, req, res) => {
  try {
    await (await caches.open(name)).put(req, res);
  } catch {
    /* no room: the page still gets its answer */
  }
};
/** Data files carry their date in the address (?v=...), so a stored one never goes stale. Only the newest of each is stored. */
async function dataFile(req, url) {
  const c = await caches.open(DATA),
    had = await c.match(req);
  if (had && url.search) return had;
  try {
    const r = await fetch(req);
    if (r.ok) {
      const copy = r.clone();
      (async () => {
        for (const k of await c.keys()) if (new URL(k.url).pathname === url.pathname && k.url !== req.url) await c.delete(k);
        await keep(DATA, req, copy);
      })();
      return r;
    }
    return (await c.match(req, { ignoreSearch: true })) || r;
  } catch (e) {
    const old = await c.match(req, { ignoreSearch: true });
    if (old) return old;
    throw e;
  }
}
async function shellFile(req, url) {
  const c = await caches.open(SHELL),
    page = req.mode === 'navigate',
    had = await c.match(page ? root.href : req, { ignoreSearch: page });
  if (had) return had;
  const r = await fetch(req);
  if (r.ok && !page && url.pathname.startsWith(root.pathname)) keep(SHELL, req, r.clone());
  return r;
}

/* ---- the Universe ----
   Its maps and catalogues are large and hardly ever change. Each is stored under an address with its fingerprint, and then never
   asked for again. When they take too much room, those that were not used for longest go first, but not what is under core/,
   with which it opens without a connection. */
const NOTES = at('data/universe/used'), // when each was last used, and how large it is: { file: [time, bytes] }
  isCore = f => f.startsWith('data/universe/core/'),
  marked = f => `${at(f)}?v=${MARKS[f]}`,
  fileOf = url => new URL(url).pathname.slice(root.pathname.length);
let notes, writing;
const usedAt = () =>
  (notes ||= (async () => {
    const c = await caches.open(SKY),
      n = (await (await c.match(NOTES))?.json().catch(() => null)) || {},
      there = new Set();
    for (const q of await c.keys()) {
      if (q.url === NOTES) continue;
      const f = fileOf(q.url);
      there.add(f);
      // the browser may have stopped this worker before it wrote the notes
      n[f] ||= [0, +(await c.match(q)).headers.get('content-length') || 0];
    }
    for (const f of Object.keys(n)) if (!there.has(f)) delete n[f];
    return n;
  })());
/** Notes that a file was used. Written down a little later, many at a time. */
async function use(f, bytes) {
  const n = await usedAt();
  n[f] = [Date.now(), bytes ?? n[f]?.[1] ?? 0];
  await (writing ||= new Promise(ok => setTimeout(ok, 2000)).then(async () => {
    writing = null;
    await keep(SKY, NOTES, new Response(JSON.stringify(n)));
  }));
}
/** As much as it may take: at most 300 MB, and never more than a tenth of what the browser gives this site. */
const most = async () => Math.min(3e8, ((await navigator.storage?.estimate?.().catch(() => null))?.quota || 1e9) / 10);
let turn = Promise.resolve(); // one at a time, so that the sums are right
/** Stores a file of the Universe, if it is the one this version means, and makes room for it. */
const stash = (f, res) =>
  (turn = turn
    .catch(() => {})
    .then(async () => {
      const b = await res.arrayBuffer(),
        room = await most();
      if (!MARKS[f] || b.byteLength > room / 2 || !(await fits(b, MARKS[f]))) return;
      const c = await caches.open(SKY),
        n = await usedAt(),
        sum = () => Object.values(n).reduce((s, x) => s + x[1], 0);
      delete n[f];
      for (const [k] of Object.entries(n)
        .filter(([k]) => !isCore(k))
        .sort((x, y) => x[1][0] - y[1][0])) {
        if (sum() + b.byteLength <= room) break;
        await c.delete(at(k), { ignoreSearch: true });
        delete n[k];
      }
      await c.delete(at(f), { ignoreSearch: true }); // an older version of it
      await c.put(
        marked(f),
        new Response(b, {
          headers: {
            'content-type': res.headers.get('content-type') || 'application/octet-stream',
            'content-length': b.byteLength,
          },
        }),
      );
      use(f, b.byteLength);
    }));
async function skyFile(e, url, f) {
  const c = await caches.open(SKY),
    had = await c.match(marked(f));
  if (had) {
    e.waitUntil(use(f));
    return had;
  }
  try {
    // the fingerprint in the address goes past an older copy on the way
    const r = await fetch(marked(f), { signal: e.request.signal });
    if (r.ok) e.waitUntil(stash(f, r.clone()).catch(() => {})); // no room: the page still gets its answer
    return r;
  } catch (err) {
    const old = await c.match(at(f), { ignoreSearch: true }); // without a connection the one of an earlier version is better than none
    if (old) return old;
    throw err;
  }
}
/** What this version does not have any more goes. Older versions of what is needed at the start stay until the new ones are here. */
async function clearSky() {
  if (!Object.keys(MARKS).length) return;
  const c = await caches.open(SKY);
  for (const q of await c.keys()) {
    const f = fileOf(q.url);
    if (q.url !== NOTES && q.url !== marked(f) && !(MARKS[f] && isCore(f))) await c.delete(q);
  }
  notes = null;
}

addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
  if (e.request.headers.has('range')) return;
  const rel = url.pathname.slice(root.pathname.length);
  if (PIECES.test(rel) || rel === 'sw.js') return;
  if (rel.startsWith('data/universe/')) {
    if (MARKS[rel]) return e.respondWith(skyFile(e, url, rel));
    // without fingerprints, while one works on the code, only the small files needed at the start are kept
    if (!isCore(rel)) return;
  }
  if (rel.startsWith('data/')) return e.respondWith(dataFile(e.request, url));
  if (e.request.mode === 'navigate' && rel !== '' && rel !== 'index.html') return;
  e.respondWith(shellFile(e.request, url));
});
