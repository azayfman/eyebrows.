// Runs through the pictures of the last two hours of the rain radar or of a weather satellite.
// Every picture is a layer of its own and all of them are there from the start, so that changing from one to the next is instant.

const STEP = 650, // how long each one stands, in milliseconds
  LAST = 1700, // and the newest, so that one sees where it ends
  SLOW = 9000; // after this it begins with what has arrived

/** The times of the pictures before this one, oldest first: one for every 20 minutes of the last two hours. t: milliseconds. */
export const before = t => Array.from({ length: 6 }, (_, i) => t - (6 - i) * 12e5);

/** map: the map. changed(): called when it starts, stops, or shows another picture. */
export function player(map, changed) {
  let now = null; // { id, d, at, made, timer, loading }
  const sid = (id, k) => `P-${id}-${k}`,
    base = id => 'L-' + id,
    see = (layer, v) => map.getLayer(layer) && map.setPaintProperty(layer, 'raster-opacity', v);
  function stop(quiet) {
    if (!now) return;
    const { id, d, made, timer } = now;
    clearTimeout(timer);
    for (const s of made) {
      if (map.getLayer(s)) map.removeLayer(s);
      if (map.getSource(s)) map.removeSource(s);
    }
    see(base(id), d.opacity);
    now = null;
    if (!quiet) changed();
  }
  function show(k) {
    const { id, d, made } = now;
    now.at = k;
    made.forEach((s, i) => see(s, i === k ? d.opacity : 0));
    see(base(id), k === made.length ? d.opacity : 0);
    changed();
  }
  function tick() {
    if (!now) return;
    if (document.hidden || !map.getLayer(base(now.id))) return stop();
    const k = (now.at + 1) % (now.made.length + 1);
    // one that did not arrive is left out
    if (k < now.made.length && !map.isSourceLoaded(now.made[k])) {
      now.at = k;
      now.timer = setTimeout(tick, 60);
      return;
    }
    show(k);
    now.timer = setTimeout(tick, k === now.made.length ? LAST : STEP);
  }
  async function start(id, d) {
    stop(true);
    if (!map.getLayer(base(id))) return;
    const me = (now = { id, d, at: d.frames.length, made: [], timer: 0, loading: true });
    d.frames.forEach((f, k) => {
      const s = sid(id, k);
      map.addSource(s, { type: 'raster', tiles: f.tiles, tileSize: 256, minzoom: d.minzoom || 0, maxzoom: d.maxzoom });
      map.addLayer(
        { id: s, type: 'raster', source: s, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 }, 'raster-fade-duration': 0 } }, // prettier-ignore
        base(id),
      );
      me.made.push(s);
    });
    map.setPaintProperty(base(id), 'raster-opacity-transition', { duration: 0 });
    changed();
    const t0 = Date.now();
    const wait = () => {
      if (now !== me) return;
      if (Date.now() - t0 < SLOW && !me.made.every(s => map.isSourceLoaded(s))) return void (me.timer = setTimeout(wait, 150));
      me.loading = false;
      tick();
    };
    me.timer = setTimeout(wait, 150);
  }
  return {
    /** Starts it, or stops it when it runs already. */
    press: (id, d) => (now?.id === id ? stop() : start(id, d)),
    /** After a newer picture came: goes on with the new ones. */
    renew: (id, d) => now?.id === id && (d?.frames ? start(id, d) : stop()),
    stop: id => (!id || now?.id === id) && stop(),
    /** What is on the map: nothing, or { loading, t }: the time of the picture that stands there. */
    at: id => (now?.id === id ? { loading: now.loading, t: now.d.frames[now.at]?.t ?? now.d.t } : null),
  };
}
