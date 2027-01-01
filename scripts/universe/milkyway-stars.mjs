// The stars of this app for milkyway.mjs: it looks up which of them light a nebula or have thrown it off, and puts into their nebulae those
// that are measured worse than these. Two sorts: the exact ones of Hipparcos (core/stars-hip.bin.gz), and the 3.4 million of Gaia, which are
// only numbers in large files. Such a star that has to move leaves its file (`out` in core/stars-index.json) and stands from then on with its
// name in core/stars-names.json.gz. `placed` there says which ones these are, so that a second run starts from the same stars as the first.
// `as` in core/stars-index.json tells the app which stars stand as far away as their nebula or cluster, and not where they were measured.
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { kelvinOfType } from '../../js/universe/look/starkind.js';
import { planes, short } from './stars.mjs';
import { TYPES } from './stars-text.mjs';

const RAD = Math.PI / 180,
  BANDS = 4000; // strips of the sky from pole to pole
/** Numbers that lie in planes, all first bytes together, then all second ones. */
function unplane(b, at, n, Type) {
  const w = Type.BYTES_PER_ELEMENT,
    o = new Uint8Array(n * w);
  for (let k = 0; k < w; k++) for (let i = 0, j = at + k * n; i < n; i++) o[i * w + k] = b[j++];
  return new Type(o.buffer);
}
/** Degrees between a star and a direction. */
export const off = (o, to) => (2 * Math.asin(Math.min(1, Math.hypot(...[0, 1, 2].map(k => o.to[k] - to[k])) / 2))) / RAD;

/**
 * Reads them. core: the folder; hyg: the catalogue that knows their HD numbers; wanted: numbers of Gaia that will be asked for.
 * A star: { id, hip or gaia, d: parsecs, to: direction, v: brightness, type, name }.
 */
export function sky(core, hyg, wanted) {
  const json = f => JSON.parse((f.endsWith('.gz') ? gunzipSync : x => x)(fs.readFileSync(core + f))),
    /** "HD 1234", "HIP 1234" and "Gaia 1234" -> star. */
    called = new Map(),
    suns = [],
    names = json('stars-names.json.gz'),
    index = json('stars-index.json');

  /* ---- Hipparcos ---- */
  const packed = gunzipSync(fs.readFileSync(core + 'stars-hip.bin.gz')),
    count = packed.readUInt32LE(0),
    places = unplane(packed, 4, count * 3, Float32Array),
    steps = unplane(packed, 4 + count * 16, count, Uint16Array);
  for (let i = 0, hip = 0; i < count; i++) {
    hip += steps[i];
    const at = [0, 1, 2].map(k => places[k * count + i]),
      d = Math.hypot(...at),
      o = { id: 'HIP ' + hip, hip, no: i, d, was: d, to: at.map(x => x / d), v: 99, type: '' };
    suns.push(o);
    called.set(o.id, o);
  }
  const [head, ...l] = fs.readFileSync(hyg, 'utf8').split('\n').filter(Boolean).map(l => l.replaceAll('"', '').split(',')), // prettier-ignore
    col = Object.fromEntries(head.map((h, i) => [h, i]));
  for (const r of l) {
    const o = called.get('HIP ' + r[col.hip]);
    if (!o) continue;
    [o.v, o.type] = [+r[col.mag], TYPES[o.hip] || r[col.spect]];
    if (r[col.hd]) called.set('HD ' + r[col.hd], o);
  }

  /* ---- those with a name of their own that Hipparcos does not have ---- */
  const placed = new Set(names.placed || []);
  names.more = names.more.filter(m => !placed.has(m[0]));
  for (const id of placed) delete names.notes[id];
  const others = names.more.map(([id, name, , x, y, z, v, , type]) => {
    const d = Math.hypot(x, y, z);
    return { id, name, d, to: [x / d, y / d, z / d], v, type: type || '' };
  });

  /* ---- Gaia ---- */
  const n = index.n,
    to = new Float64Array(n * 3),
    dist = new Float64Array(n),
    light = new Float32Array(n),
    warm = new Uint8Array(n),
    where = new Uint32Array(n * 2), // cube, and which one of it
    ids = new BigUint64Array(n),
    bands = Array.from({ length: BANDS }, () => []),
    ask = new Set(wanted.map(BigInt)),
    row = new Map(),
    first = []; // the first star of every cube
  let at = 0;
  index.files.forEach(([, size], file) => {
    const b = gunzipSync(fs.readFileSync(`${core}../stars/stars/${file}.bin.gz`)),
      xyz = [0, 1, 2].map(k => unplane(b, k * 2 * size, size, Uint16Array)),
      id = unplane(gunzipSync(fs.readFileSync(`${core}../stars/ids/${file}.bin.gz`)), 0, size, BigUint64Array);
    index.cubes.forEach(([, of, from, many, ...c], no) => {
      if (of !== file) return;
      first[no] = at;
      for (let i = from; i < from + many; i++, at++) {
        const p = xyz.map((q, k) => c[k] + (q[i] / 65535) * c[3]),
          d = Math.hypot(...p);
        to.set(p.map(x => x / d), at * 3); // prettier-ignore
        dist[at] = d;
        light[at] = b[6 * size + i] / 8 - 11 + 5 * Math.log10(d) - 5;
        warm[at] = b[7 * size + i];
        where.set([no, i - from], at * 2);
        ids[at] = id[i];
        bands[Math.min(BANDS - 1, Math.floor(((to[at * 3 + 2] + 1) / 2) * BANDS))].push(at);
        if (ask.has(id[i])) row.set(id[i], at);
      }
    });
  });
  // (what this builder has taken out of the files the last time is there again; what stars.mjs has taken out is not)
  index.out = index.out.filter(([no, i]) => !placed.has('gaia:' + ids[first[no] + i]));
  for (const [no, i] of index.out) dist[first[no] + i] = 0;
  const dot = i => {
    const gaia = String(ids[i]);
    if (!dist[i]) return undefined;
    if (!called.has('Gaia ' + gaia))
      called.set('Gaia ' + gaia, {
        ...{ id: 'gaia:' + gaia, gaia, d: dist[i], was: dist[i], to: [...to.slice(i * 3, i * 3 + 3)], v: light[i], type: '' },
        ...{ warm: 1000 * 2 ** (warm[i] / 43), out: [where[i * 2], where[i * 2 + 1]] },
      });
    return called.get('Gaia ' + gaia);
  };
  for (const i of row.values()) dot(i);

  return {
    suns,
    others,
    called,
    /** The star nearest to this direction, and about so bright: one of Hipparcos, or else one of Gaia (at most `fine` degrees away). */
    near(dir, deg, v = 0, dv = 100, fine = deg) {
      const fits = o => off(o, dir) < deg && Math.abs(o.v - v) < dv,
        by = (a, b) => off(a, dir) - off(b, dir),
        known = suns.filter(fits).sort(by)[0];
      if (known || !fine) return known;
      const r = fine * RAD,
        found = [];
      for (let b = Math.floor(((dir[2] - r + 1) / 2) * BANDS); b <= ((dir[2] + r + 1) / 2) * BANDS; b++)
        for (const i of bands[b] || [])
          if (Math.abs(light[i] - v) < dv && Math.hypot(to[i * 3] - dir[0], to[i * 3 + 1] - dir[1], to[i * 3 + 2] - dir[2]) < r)
            found.push(dot(i));
      return found.filter(Boolean).sort(by)[0];
    },
    /** Writes those that have moved: their `d` is not what it was. as: star -> 'nebula' or 'cluster', where it stands. Returns how many. */
    write(as) {
      let moved = 0;
      for (const o of suns) {
        const by = o.d / o.was;
        if (Math.abs(by - 1) < 1e-5) continue;
        for (const k of [0, 1, 2]) places[k * count + o.no] = short(places[k * count + o.no] * by, 17);
        moved++;
      }
      planes([places]).copy(packed, 4);
      fs.writeFileSync(core + 'stars-hip.bin.gz', gzipSync(packed, { level: 9 }));
      const gone = [...new Set(called.values())].filter(o => o.gaia && o.name).sort((a, b) => (a.gaia < b.gaia ? -1 : 1));
      names.placed = gone.map(o => o.id);
      for (const o of gone) {
        names.more.push([
          ...[o.id, o.name, (o.also || []).join('|'), ...o.to.map(x => +(x * o.d).toPrecision(8)), +o.v.toFixed(2)],
          ...[kelvinOfType(o.type) || Math.round(o.warm), o.type],
        ]);
        if (o.text) names.notes[o.id] = o.text;
      }
      // the last one of a cube first: each leaves its place to the one after it
      index.out = [...index.out, ...gone.map(o => o.out)].sort((a, b) => a[0] - b[0] || b[1] - a[1]);
      for (const [no, i] of index.out)
        if (i + 1 >= index.cubes[no][3]) throw new Error(`Nobody can take the place of ${no}.${i}`);
      for (const [o, kind] of as) index.as[o.hip ? 'star:' + o.hip : o.id] = kind;
      index.as = Object.fromEntries(Object.entries(index.as).sort(([a], [b]) => (a < b ? -1 : 1)));
      fs.writeFileSync(core + 'stars-names.json.gz', gzipSync(JSON.stringify(names), { level: 9 }));
      fs.writeFileSync(core + 'stars-index.json', JSON.stringify(index));
      return [moved, gone.length];
    },
  };
}
