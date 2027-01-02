// The borders of OpenStreetMap (ODbL), also those at sea, out of the map tiles of OpenFreeMap that the app shows. scripts/isles.mjs asks
// it on which country's side an island or a stretch of coast lies. Each tile is asked for once and kept in a folder; only those near the
// spots in question are read, some fifteen hundred small ones in the whole world.
import fs from 'node:fs';
import path from 'node:path';

const R = Math.PI / 180,
  get = fetch, // scripts/isles.mjs puts another one in its place, for the app
  text = b => Buffer.from(b).toString();
/* The fields of a message in the format of map tiles (Protocol Buffers): [number, value] */
function* fields(b) {
  let i = 0;
  const number = () => {
    let [v, by] = [0, 1],
      x;
    do {
      x = b[i++];
      v += (x & 127) * by;
      by *= 128;
    } while (x & 128);
    return v;
  };
  while (i < b.length) {
    const key = number(),
      kind = key & 7,
      n = kind === 0 ? 0 : kind === 2 ? number() : kind === 5 ? 4 : 8;
    yield [key >> 3, kind === 0 ? number() : b.subarray(i, (i += n))];
  }
}
const numbers = b => {
  const out = [];
  let [v, by] = [0, 1];
  for (const x of b) {
    v += (x & 127) * by;
    by *= 128;
    if (x < 128) (out.push(v), ([v, by] = [0, 1]));
  }
  return out;
};
/* Every stretch of a border between countries in a tile: [from, to, { left, right, disputed }], the spots as [longitude, latitude] */
function stretches(tile, z, col, row) {
  const out = [];
  for (const [what, layer] of fields(tile)) {
    if (what !== 3) continue;
    const keys = [],
      values = [],
      lines = [];
    let name,
      wide = 4096;
    for (const [n, v] of fields(layer)) {
      if (n === 1) name = text(v);
      else if (n === 2) lines.push(v);
      else if (n === 3) keys.push(text(v));
      else if (n === 4)
        for (const [k, x] of fields(v)) values.push(k === 1 ? text(x) : k === 6 ? x / 2 : x); // 6: with its sign in the last bit
      else if (n === 5) wide = v;
    }
    if (name !== 'boundary') continue;
    for (const line of lines) {
      const all = new Map([...fields(line)]),
        tags = numbers(all.get(2) || []),
        way = numbers(all.get(4) || []),
        is = {};
      for (let i = 0; i < tags.length; i += 2) is[keys[tags[i]]] = values[tags[i + 1]];
      if (is.admin_level !== 2) continue;
      const own = { left: is.adm0_l, right: is.adm0_r, disputed: !!is.disputed };
      let [x, y, last] = [0, 0];
      for (let i = 0; i < way.length;) {
        const [step, times] = [way[i] & 7, way[i++] >> 3];
        for (let k = 0; k < times && step !== 7; k++) {
          x += (way[i] >>> 1) ^ -(way[i++] & 1);
          y += (way[i] >>> 1) ^ -(way[i++] & 1);
          const at = [
            ((col + x / wide) / 2 ** z) * 360 - 180,
            Math.atan(Math.sinh(Math.PI * (1 - (2 * (row + y / wide)) / 2 ** z))) / R,
          ];
          if (step === 2) out.push([last, at, own]);
          last = at;
        }
      }
    }
  }
  return out;
}
/**
 * Gives f(lat, lon) -> { far: in km, side: the country on this side as three letters, if it is known, disputed } of the closest border
 * within 30 km, or nothing. folder: where to keep the tiles. spots: [[lat, lon], ...], near which f will be asked: within 5 km of one.
 */
export async function seaBorders(folder, spots) {
  const ask = async url => {
      for (let turn = 0; ; turn++) {
        const r = await get(url, { headers: { 'user-agent': 'Mozilla/5.0' } }).catch(() => {});
        if (r?.ok) return r;
        if (r?.status === 404 || turn > 3) throw new Error(`${url}: ${r?.status || 'no answer'}`);
        await new Promise(done => setTimeout(done, 5000));
      }
    },
    had = new Map();
  fs.mkdirSync(folder, { recursive: true });
  const at = (await (await ask('https://tiles.openfreemap.org/planet')).json()).tiles[0],
    column = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z),
    row = (lat, z) => Math.floor(((1 - Math.asinh(Math.tan(lat * R)) / Math.PI) / 2) * 2 ** z);
  /* f(number of the column, of the row) for the tiles within so many km of a spot */
  const around = (lat, lon, z, most, f) => {
    const [dx, dy] = [most / (Math.cos(lat * R) * 111.2), most / 111.2];
    for (let x = column(lon - dx, z); x <= column(lon + dx, z); x++)
      for (let y = row(lat + dy, z); y <= row(lat - dy, z); y++) f((x + 2 ** z) % 2 ** z, y);
  };
  async function load(z, l) {
    for (const name of l) {
      const [x, y] = name.split('-'),
        file = path.join(folder, `${z}-${name}`);
      if (!fs.existsSync(file)) {
        const url = at.replace('{z}', z).replace('{x}', x).replace('{y}', y);
        fs.writeFileSync(file, Buffer.from(await (await ask(url)).arrayBuffer()));
        await new Promise(done => setTimeout(done, 100));
      }
      had.set(`${z}-${name}`, stretches(fs.readFileSync(file), z, +x, +y));
    }
  }
  function closest(lat, lon, z, most) {
    const wide = Math.cos(lat * R) * 111.2,
      [dx, dy] = [most / wide, most / 111.2];
    let [far, beside, best] = [most, 0];
    around(lat, lon, z, most, (x, y) => {
      for (const [a, b, own] of had.get(`${z}-${x}-${y}`) || []) {
        if (
          Math.min(a[1], b[1]) > lat + dy ||
          Math.max(a[1], b[1]) < lat - dy ||
          Math.min(a[0], b[0]) > lon + dx ||
          Math.max(a[0], b[0]) < lon - dx
        )
          continue;
        const [ax, ay, bx, by] = [(a[0] - lon) * wide, (a[1] - lat) * 111.2, (b[0] - lon) * wide, (b[1] - lat) * 111.2],
          [ex, ey] = [bx - ax, by - ay],
          t = Math.max(0, Math.min(1, -(ax * ex + ay * ey) / (ex * ex + ey * ey || 1))),
          d = Math.hypot(ax + t * ex, ay + t * ey),
          side = (ax * by - ay * bx) / (Math.hypot(ex, ey) || 1);
        // at a corner two parts are equally near: the one that the spot lies further beside of knows the side
        if (d < far - 1e-6 || (d < far + 1e-6 && Math.abs(side) > Math.abs(beside))) [far, beside, best] = [d, side, own];
      }
    });
    return best && { far, side: beside > 0 ? best.left : best.right, disputed: best.disputed };
  }
  const need = { 7: new Set(), 10: new Set() };
  for (const [lat, lon] of spots) around(lat, lon, 7, 36, (x, y) => need[7].add(x + '-' + y));
  await load(7, need[7]);
  // roughly first, and exactly where it is near
  for (const [lat, lon] of spots) if (closest(lat, lon, 7, 8)) around(lat, lon, 10, 9, (x, y) => need[10].add(x + '-' + y));
  await load(10, need[10]);
  return (lat, lon) => {
    const rough = closest(lat, lon, 7, 3) || closest(lat, lon, 7, 30);
    return !rough || rough.far > 1.5 ? rough : closest(lat, lon, 10, 3) || rough;
  };
}
