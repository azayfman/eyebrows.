#!/usr/bin/env node
// The numbers that the stars of the universe tab have in the Henry Draper Catalogue (HD) and in the Bright Star Catalogue (HR), for its
// search: core/stars-numbers.bin.gz. Made from the HYG catalogue and from the stars that core/stars-hip.bin.gz holds, so run it after
// stars.mjs, and node scripts/universe/offline.mjs after it. The same input gives the same file.
//   node scripts/universe/stars-numbers.mjs <download folder>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { BLOCK, MID, numbers } from '../../js/universe/layers/stars-numbers.js';
import { OUT, save, table } from './stars.mjs';

/*
 * Both catalogues go around the sky as that of Hipparcos does, so the HD number of a star lies near that of its neighbours: in every BLOCK of
 * stars only the difference to the middle one is kept, in two bytes, of which the first ones are nearly all alike and pack well. Stars of
 * the later parts of the catalogue, from 225301 on, are far from that: they stand in a list. HR numbers go up with the HD numbers.
 */
/** hd: number of Hipparcos -> HD number. hr: [HR number, HD number]. */
export function pack(hd, hr) {
  const n = Math.max(...hd.keys()),
    base = [],
    hi = new Uint8Array(n),
    lo = [],
    more = [];
  for (let from = 0; from < n; from += BLOCK) {
    const l = [];
    for (let i = 0; i < BLOCK; i++) if (hd.get(from + i + 1) <= 225300) l.push(hd.get(from + i + 1) - 2 * i);
    base.push(l.sort((a, b) => a - b)[l.length >> 1] || 0);
  }
  for (let i = 0; i < n; i++) {
    const v = hd.get(i + 1);
    if (!v) continue;
    const code = v - base[Math.floor(i / BLOCK)] - 2 * (i % BLOCK) + MID;
    if (code >= 256 && code < 65536) ((hi[i] = code >> 8), lo.push(code & 255));
    else more.push([i + 1, v]);
  }
  const steps = l => l.map((v, i) => v - (l[i - 1] || 0)),
    byHr = new Map(hr),
    top = Math.max(...byHr.keys());
  let was = 0;
  const head = Buffer.from(
      JSON.stringify({
        n,
        base: steps(base),
        more: [steps(more.map(m => m[0])), more.map(m => m[1])],
        hr: Array.from({ length: top }, (_, i) => {
          const v = byHr.get(i + 1);
          return v ? -was + (was = v) : 0;
        }),
      }),
    ),
    size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return Buffer.concat([size, head, hi, Buffer.from(lo)]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const b = gunzipSync(readFileSync(join(OUT, 'core/stars-hip.bin.gz'))),
    here = new Set(),
    n = b.readUInt32LE(0);
  for (let i = 0, h = 0; i < n; i++) here.add((h += b[4 + n * 16 + i] + 256 * b[4 + n * 17 + i]));
  const rows = table(join(process.argv[2], 'hyg/hyg41.csv')).filter(r => r.hd && here.has(+r.hip)),
    hd = new Map(rows.map(r => [+r.hip, +r.hd])),
    body = pack(
      hd,
      rows.filter(r => r.hr).map(r => [+r.hr, +r.hd]),
    ),
    size = save('core/stars-numbers.bin.gz', body),
    find = numbers(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)),
    wrong = rows.filter(r => !find.hd(+r.hd).includes(+r.hip) || (r.hr && !find.hr(+r.hr).includes(+r.hip)));
  if (wrong.length) throw new Error(`${wrong.length} stars are not found again: ${wrong.slice(0, 5).map(r => 'HD ' + r.hd)}`);
  console.log(
    `${hd.size} stars with an HD number, ${rows.filter(r => r.hr).length} with an HR number, ${Math.round(size / 1e3)} kB`,
  );
}
