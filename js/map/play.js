// Runs through the pictures of the last two hours of the rain radar or of a weather satellite.
// Every picture is a layer of its own and all of them stay on the map, so that changing from one to the next is instant. They are asked
// for one after the other, the newest first, so that what has come is always the last stretch of time without a gap.

const STEP = 650, // how long each one stands, in milliseconds
  LAST = 1700, // and the newest, so that one sees where it ends
  SLOW = 9000, // after this it begins with what has come,
  FEW = 2, // if that is at least so many before the newest
  ATONCE = 3; // so many are asked for at the same time

/** The times of the pictures before this one, oldest first: one for every 20 minutes of the last two hours. t: milliseconds. */
export const before = t => Array.from({ length: 6 }, (_, i) => t - (6 - i) * 12e5);

/**
 * Which pictures can be shown. got: for each picture, oldest first, null while it is on its way, otherwise { square: whether it came }
 * for the squares in view. A picture that is not there looks like a clear sky, and one with a hole like a clear patch, so such are left
 * out. A square that no picture has is none of the source's: there is nothing to see.
 * Gives { l: the numbers of those to show, have: how many have come, lost: the numbers of those that are missing }.
 */
export function playable(got) {
  const has = new Set(got.flatMap(g => (g ? Object.keys(g).filter(k => g[k]) : []))),
    good = g => {
      const all = Object.keys(g),
        gone = all.filter(k => !g[k]);
      return !gone.length || (gone.length < all.length && !gone.some(k => has.has(k)));
    },
    from = got.lastIndexOf(null) + 1, // those before one that is on its way would jump
    l = [],
    lost = [];
  got.forEach((g, k) => g && (good(g) ? k >= from && l.push(k) : lost.push(k)));
  return { l, have: got.filter(Boolean).length, lost };
}

/** map: the map. changed(): called when it starts, stops, or shows another picture. missing(times): these are not there, said once. */
export function player(map, changed, missing = () => {}) {
  let now = null; // { id, d, at, next, got, timer, going, begun, told }
  const sid = (id, k) => `P-${id}-${k}`,
    base = id => 'L-' + id,
    made = () => now.d.frames.map((_, k) => sid(now.id, k)).filter(s => map.getSource(s)),
    see = (layer, v) => map.getLayer(layer) && map.setPaintProperty(layer, 'raster-opacity', v);
  /* What becomes of each square. One that is not there (404) is told like one that came, any other fault as an error. */
  const note = e => {
    const s = e.tile && now && String(e.sourceId || e.source?.id || '');
    if (!s || !s.startsWith(`P-${now.id}-`)) return;
    const { state, tileID } = e.tile;
    if (state === 'loaded' || state === 'errored') now.got[+s.split('-').pop()].set(tileID.canonical.key, state === 'loaded');
  };
  map.on('sourcedata', note);
  map.on('error', note);
  /* The squares of one picture that are in view now, or null while some of them are on their way. */
  function squares(k) {
    const s = sid(now.id, k),
      src = map.getSource(s);
    if (!src || !map.isSourceLoaded(s)) return null;
    const { tileSize, minzoom, maxzoom } = src,
      want = map.coveringTiles({ tileSize, minzoom, maxzoom, roundZoom: true }).map(t => t.canonical.key);
    return Object.fromEntries([...now.got[k]].filter(([key]) => want.includes(key)));
  }
  const look = () => playable(now.d.frames.map((_, k) => squares(k)));
  function stop(quiet) {
    if (!now) return;
    const { id, d, timer } = now;
    clearTimeout(timer);
    for (const s of made()) {
      if (map.getLayer(s)) map.removeLayer(s);
      map.removeSource(s);
    }
    see(base(id), d.opacity);
    now = null;
    if (!quiet) changed();
  }
  function show(k) {
    const { id, d } = now;
    now.at = k;
    for (const s of made()) see(s, s === sid(id, k) ? d.opacity : 0);
    see(base(id), k === d.frames.length ? d.opacity : 0);
  }
  /* Asks for the next pictures, as soon as those before them have come. */
  function ask() {
    const { id, d } = now;
    while (now.next >= 0 && made().filter(s => !map.isSourceLoaded(s)).length < ATONCE) {
      const k = now.next--,
        s = sid(id, k),
        f = d.frames[k];
      map.addSource(s, {
        type: 'raster',
        tiles: f.tiles,
        tileSize: f.tileSize || 256,
        minzoom: d.minzoom || 0,
        maxzoom: d.maxzoom,
      });
      map.addLayer(
        { id: s, type: 'raster', source: s, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 }, 'raster-fade-duration': 0 } }, // prettier-ignore
        base(id),
      );
    }
  }
  function tick() {
    if (!now) return;
    if (document.hidden || !map.getLayer(base(now.id))) return stop();
    ask();
    const { l, have, lost } = look(),
      n = now.d.frames.length,
      all = have === n,
      was = now.going;
    Object.assign(now, { have, all });
    if (all && lost.length && !now.told) {
      now.told = true;
      missing(lost.map(k => now.d.frames[k].t));
    }
    if (all && !l.length) return stop(); // there is nothing to run through
    now.going ||= all || (Date.now() - now.begun > SLOW && l.length >= FEW);
    if (!now.going) {
      if (now.said !== have) changed();
      now.said = have;
      now.timer = setTimeout(tick, 150);
      return;
    }
    if (!l.length) {
      // the map was moved: until the pictures of this part are here, the newest stands
      if (now.at !== n) show(n);
      changed();
      now.timer = setTimeout(tick, 300);
      return;
    }
    const k = was ? (l.find(k => k > now.at) ?? (now.at === n ? l[0] : n)) : l[0];
    show(k);
    changed();
    now.timer = setTimeout(tick, k === n ? LAST : STEP);
  }
  function start(id, d) {
    const told = now?.told;
    stop(true);
    if (!map.getLayer(base(id))) return;
    now = { id, d, at: d.frames.length, next: d.frames.length - 1, got: d.frames.map(() => new Map()), timer: 0, going: false, begun: Date.now(), have: 0, all: false, told }; // prettier-ignore
    map.setPaintProperty(base(id), 'raster-opacity-transition', { duration: 0 });
    changed();
    tick();
  }
  return {
    /** Starts it, or stops it when it runs already. */
    press: (id, d) => (now?.id === id ? stop() : start(id, d)),
    /** After a newer picture came: goes on with the new ones. */
    renew: (id, d) => now?.id === id && (d?.frames ? start(id, d) : stop()),
    stop: id => (!id || now?.id === id) && stop(),
    /**
     * What is on the map: nothing, or { going, t, have, of }: whether it runs, the time of the picture that stands there, and how many
     * of all have come, the newest among them. of is 0 when none is on its way any more.
     */
    at: id =>
      now?.id === id
        ? {
            going: now.going,
            t: now.d.frames[now.at]?.t ?? now.d.t,
            have: now.have + 1,
            of: now.all ? 0 : now.d.frames.length + 1,
          }
        : null,
  };
}
