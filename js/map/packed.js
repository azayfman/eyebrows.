// Cameras and other devices of OpenStreetMap as small files hold them: every "key=value" is written once, and each device names its own by
// number. Used by the script that makes the copies (scripts/jobs/surveillance.mjs) and by the map that reads them.

const FINE = 1e5; // positions in steps of a metre

/** list: [{ id, lat, lon, tags }]. Gives { t: the tags, r: [[lat, lon, id, number of a tag, ...], ...] }, the commonest tags first. */
export function pack(list) {
  const many = new Map(),
    words = x => Object.entries(x.tags).map(([k, v]) => `${k}=${v}`);
  for (const x of list) for (const w of words(x)) many.set(w, (many.get(w) || 0) + 1);
  const t = [...many].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0]),
    at = new Map(t.map((w, i) => [w, i]));
  return {
    t,
    r: list
      .map(x => [
        Math.round(x.lat * FINE),
        Math.round(x.lon * FINE),
        x.id,
        ...words(x)
          .map(w => at.get(w))
          .sort((a, b) => a - b),
      ])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]),
  };
}
/** The devices again, in the form in which OpenStreetMap's own servers send them. */
export function unpack({ t, r }) {
  const tags = t.map(w => [w.slice(0, w.indexOf('=')), w.slice(w.indexOf('=') + 1)]);
  return r.map(([lat, lon, id, ...l]) => ({
    type: 'node',
    id,
    lat: lat / FINE,
    lon: lon / FINE,
    tags: Object.fromEntries(l.map(i => tags[i])),
  }));
}
/** The file a place is in: one for each whole degree. */
export const square = (lat, lon) => `${Math.floor(lat)}_${Math.floor(lon)}`;
