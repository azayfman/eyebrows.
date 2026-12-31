// Keeps the site working without a connection, and spares phones from loading the same files again.
// The publishing job puts a fingerprint of the code into BUILD, so an hourly data refresh is not a new version.
const BUILD = '__BUILD__',
  SHELL = 'shell-' + BUILD,
  DATA = 'data-1';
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
  'css/map.css',
  'js/astro/astro.js',
  'js/astro/ephem.js',
  'js/astro/events.js',
  'js/astro/objects.js',
  'js/astro/pictures.js',
  'js/astro/series.js',
  'js/astro/view.js',
  'js/cams/camera.js',
  'js/cams/cams.js',
  'js/cams/wall.js',
  'js/check.js',
  'js/core/charts.js',
  'js/core/claude.js',
  'js/core/coords.js',
  'js/core/dom.js',
  'js/core/geo.js',
  'js/core/here.js',
  'js/core/keep.js',
  'js/core/net.js',
  'js/core/placebox.js',
  'js/core/store.js',
  'js/core/units.js',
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
  'js/crime/usa.js',
  'js/crime/world.js',
  'js/fusion/fusion.js',
  'js/fusion/names.js',
  'js/fusion/read.js',
  'js/inv/accounts.js',
  'js/inv/aimarks.js',
  'js/inv/ask.js',
  'js/inv/case.js',
  'js/inv/companies.js',
  'js/inv/comparing.js',
  'js/inv/desk.js',
  'js/inv/evidence.js',
  'js/inv/files.js',
  'js/inv/geofiles.js',
  'js/inv/geoint.js',
  'js/inv/geosat.js',
  'js/inv/geosun.js',
  'js/inv/geotools.js',
  'js/inv/graph.js',
  'js/inv/graphtab.js',
  'js/inv/heic.js',
  'js/inv/heicworker.js',
  'js/inv/intel.js',
  'js/inv/itemside.js',
  'js/inv/jobs.js',
  'js/inv/kinds.js',
  'js/inv/lookups.js',
  'js/inv/match.js',
  'js/inv/matchworker.js',
  'js/inv/media.js',
  'js/inv/model.js',
  'js/inv/picture.js',
  'js/inv/questions.js',
  'js/inv/report.js',
  'js/inv/ships.js',
  'js/inv/startside.js',
  'js/inv/timeline.js',
  'js/inv/watch.js',
  'js/inv/wmi.js',
  'js/main.js',
  'js/inv/rdap.js',
  'js/inv/registers.js',
  'js/inv/toolbox.js',
  'js/inv/video.js',
  'js/inv/wallets.js',
  'js/map/area.js',
  'js/map/boards.js',
  'js/map/conflict.js',
  'js/map/draw.js',
  'js/map/feed.js',
  'js/map/fresh.js',
  'js/map/layers.js',
  'js/map/map.js',
  'js/map/measure.js',
  'js/map/names.js',
  'js/map/near.js',
  'js/map/photos.js',
  'js/map/radio.js',
  'js/map/route.js',
  'js/map/strip.js',
  'js/map/style.js',
  'js/map/trains.js',
  'js/map/usa.js',
  'js/map/wall.js',
  'vendor/d3-force.js',
  'vendor/maplibre-gl.css',
  'vendor/satellite.js',
];
// Larger libraries: stored quietly after the first visit, so that they do not slow it down. If one fails it is stored when first used.
const LATER = [
  'vendor/maplibre-gl.mjs',
  'vendor/maplibre-gl-worker.mjs',
  'vendor/exifr.js',
  'vendor/libheif.mjs',
  'vendor/libheif.wasm',
  'vendor/tz-lookup.js',
  'vendor/hls.mjs',
  'vendor/three.mjs',
  // universe: written by scripts/universe/offline.mjs
  'js/universe/engine.js',
  'js/universe/fly.js',
  'js/universe/glsl.js',
  'js/universe/hud.js',
  'js/universe/hud/coming.js',
  'js/universe/hud/credits.js',
  'js/universe/hud/facts.js',
  'js/universe/hud/find.js',
  'js/universe/hud/icons.js',
  'js/universe/hud/intro.js',
  'js/universe/hud/labels.js',
  'js/universe/hud/layers.js',
  'js/universe/hud/line.js',
  'js/universe/hud/lists.js',
  'js/universe/hud/pick.js',
  'js/universe/hud/sheet.js',
  'js/universe/hud/side.js',
  'js/universe/hud/sound.js',
  'js/universe/hud/stops.js',
  'js/universe/hud/touch.js',
  'js/universe/hud/tours.js',
  'js/universe/hud/words.js',
  'js/universe/items.js',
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
  'js/universe/layers/stars.js',
  'js/universe/layers/streaks.js',
  'js/universe/layers/web.js',
  'js/universe/layers/worlds-made.js',
  'js/universe/layers/worlds-marks.js',
  'js/universe/layers/worlds.js',
  'js/universe/look/about.js',
  'js/universe/look/air.js',
  'js/universe/look/beacons.js',
  'js/universe/look/bodies.js',
  'js/universe/look/cloud.js',
  'js/universe/look/clouds.js',
  'js/universe/look/cosmos.js',
  'js/universe/look/craft.js',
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
  'js/universe/look/places.js',
  'js/universe/look/relief-worker.js',
  'js/universe/look/rings.js',
  'js/universe/look/rock.js',
  'js/universe/look/shapes.js',
  'js/universe/look/shell.js',
  'js/universe/look/star.js',
  'js/universe/look/starfield.js',
  'js/universe/look/starkind.js',
  'js/universe/look/sunshadow.js',
  'js/universe/look/surface.js',
  'js/universe/look/swarm.js',
  'js/universe/look/tail.js',
  'js/universe/look/thread.js',
  'js/universe/look/threads.js',
  'js/universe/look/tiles.js',
  'js/universe/look/whirl.js',
  'js/universe/look/world-kind.js',
  'js/universe/look/world-land.js',
  'js/universe/look/world-style.js',
  'js/universe/look/world.js',
  'js/universe/post.js',
  'js/universe/route.js',
  'js/universe/small/comets.js',
  'js/universe/small/dots.js',
  'js/universe/small/notable.js',
  'js/universe/small/rockdata.js',
  'js/universe/small/rockworker.js',
  'js/universe/small/satellites.js',
  'js/universe/small/satworker.js',
  'js/universe/space.js',
  'js/universe/universe.js',
  // universe end
];
const root = new URL('./', location.href);

addEventListener('install', e => {
  // "reload" goes past the browser's own ten-minute copy, so files of two versions never mix
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(new URL(f, root), { cache: 'reload' })))));
});
addEventListener('activate', e => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k);
      await clients.claim();
    })(),
  );
});
// The page asks for the switch, so that it can reload itself at a good moment
addEventListener('message', e => {
  if (e.data === 'switch') skipWaiting();
  // The first visit loads its data before this worker is in charge, so the page names the files it already has
  if (Array.isArray(e.data?.had))
    e.waitUntil(
      Promise.all(
        e.data.had.map(async u => {
          const url = new URL(u, root);
          if (!url.href.startsWith(new URL('data/', root).href) || /\/data\/(cells|universe\/(?!core\/))/.test(url.pathname))
            return;
          const c = await caches.open(DATA);
          if (!(await c.match(url))) await dataFile(new Request(url), url).catch(() => {});
        }),
      ),
    );
  if (e.data === 'later')
    e.waitUntil(
      caches.open(SHELL).then(async c => {
        for (const f of LATER) if (!(await c.match(new URL(f, root)))) await c.add(new URL(f, root)).catch(() => {});
      }),
    );
});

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
    had = await c.match(page ? new URL('./', root).href : req, { ignoreSearch: page });
  if (had) return had;
  const r = await fetch(req);
  if (r.ok && !page && url.pathname.startsWith(root.pathname)) keep(SHELL, req, r.clone());
  return r;
}
addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
  if (e.request.headers.has('range')) return;
  const rel = url.pathname.slice(root.pathname.length);
  if (rel.startsWith('data/cells/') || rel === 'sw.js') return; // many small map pieces: left to the browser
  // so are the large maps and catalogues of the universe; what is under core/ is kept, so that it opens without a connection
  if (rel.startsWith('data/universe/') && !rel.startsWith('data/universe/core/')) return;
  if (rel.startsWith('data/')) return e.respondWith(dataFile(e.request, url));
  if (e.request.mode === 'navigate' && rel !== '' && rel !== 'index.html') return;
  e.respondWith(shellFile(e.request, url));
});
