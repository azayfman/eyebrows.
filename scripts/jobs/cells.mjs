// Phone cells: an overview for everyone, and detail tiles that are built on the server only.
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { DAY, get, placed, r } from '../helpers.mjs';

export const cells = {
  cells: {
    group: 'weekly',
    every: 30 * DAY,
    source: 'OpenCelliD (CC BY-SA 4.0), from a copy on Hugging Face by yuiseki',
    url: 'https://huggingface.co/datasets/yuiseki/opencellid',
    min: 1e6,
    limit: 15 * 60e3,
    v: 2,
    keep: 0.4,
    // the overview is in the repository, the tiles are not; both must be from the same snapshot
    async missing(out) {
      const read = f => fs.readFile(path.join(out, f), 'utf8').then(JSON.parse);
      const [a, b] = await Promise.all([read('cells/made.json'), read('cells.json')]).catch(() => [null, null]);
      return !a || a.snapshot !== b.data.snapshot;
    },
    async run({ extra, out }) {
      const { parquetMetadataAsync, parquetRead, compressors } = await import('../../vendor/hyparquet.js');
      const list = await get('https://huggingface.co/api/datasets/yuiseki/opencellid/tree/main?recursive=true');
      const f = list.filter(x => /cell_towers\.parquet$/.test(x.path)).sort((a, b) => b.path.localeCompare(a.path))[0];
      // OpenCelliD itself only gives its files to registered users, so this relies on one person's public copy
      if (!f) throw new Error('the copy of OpenCelliD on Hugging Face (yuiseki/opencellid) has moved or changed');
      const snapshot = f.path.split('/')[1];
      extra.asOf = snapshot;
      extra.note =
        'Positions are estimates, worked out from where phones heard each cell. Cells with only one or two reports are left out. The copy is made by a volunteer and may be months old.';
      const raw = await get('https://huggingface.co/datasets/yuiseki/opencellid/resolve/main/' + f.path, {
        as: 'buffer',
        timeout: 240e3,
      });
      const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
      const meta = await parquetMetadataAsync(ab);
      const grid = new Map(),
        tiles = new Map(),
        RAD = { GSM: 0, UMTS: 1, LTE: 2, NR: 3, CDMA: 4 };
      let start = 0,
        total = 0;
      for (const g of meta.row_groups) {
        const end = start + Number(g.num_rows);
        await parquetRead({
          file: ab,
          metadata: meta,
          compressors,
          rowStart: start,
          rowEnd: end,
          columns: ['radio', 'mcc', 'net', 'area', 'cell', 'lon', 'lat', 'range', 'samples', 'updated'],
          onComplete: rows => {
            for (const c of rows) {
              const [radio, mcc, net, area, cell, lon, lat, range, samples, upd] = c;
              // one or two phones that passed by say too little about where a cell is, or whether it exists
              if (!placed(lat, lon) || samples < 3) continue;
              total++;
              const k = Math.floor(lat * 4) + ',' + Math.floor(lon * 4);
              grid.set(k, (grid.get(k) || 0) + 1);
              const t = Math.floor(lat) + '_' + Math.floor(lon);
              let l = tiles.get(t);
              if (!l) tiles.set(t, (l = []));
              l.push(
                Math.round((lat - Math.floor(lat)) * 65535),
                Math.round((lon - Math.floor(lon)) * 65535),
                RAD[radio] ?? 5,
                mcc,
                net,
                area,
                Number(cell),
                range,
                samples,
                Math.floor(Number(upd) / 86400),
              );
            }
          },
        });
        start = end;
      }
      // 30 bytes a cell; js/map/layers.js reads them back.
      // Built beside the old ones and swapped at the end, so that a run that is cut off leaves the old ones whole.
      const dir = path.join(out, 'cells.new');
      await fs.rm(dir, { recursive: true, force: true });
      await fs.mkdir(dir, { recursive: true });
      for (const [t, l] of tiles) {
        const n = l.length / 10,
          b = Buffer.alloc(n * 30);
        for (let i = 0; i < n; i++) {
          const o = i * 30,
            v = l.slice(i * 10, i * 10 + 10);
          b.writeUInt16LE(v[0], o);
          b.writeUInt16LE(v[1], o + 2);
          b.writeUInt8(v[2], o + 4);
          b.writeUInt16LE(v[3] & 65535, o + 6);
          b.writeUInt16LE(v[4] & 65535, o + 8);
          b.writeUInt32LE(v[5] >>> 0, o + 10);
          b.writeDoubleLE(v[6], o + 14);
          b.writeUInt32LE(v[7] >>> 0, o + 22);
          b.writeUInt16LE(Math.min(v[8], 65535), o + 26);
          b.writeUInt16LE(v[9] & 65535, o + 28);
        }
        await fs.writeFile(path.join(dir, t + '.bin.gz'), zlib.gzipSync(b, { level: 9 }));
      }
      await fs.writeFile(path.join(dir, 'made.json'), JSON.stringify({ snapshot, tiles: tiles.size }));
      await fs.rm(path.join(out, 'cells'), { recursive: true, force: true });
      await fs.rename(dir, path.join(out, 'cells'));
      return {
        total,
        snapshot,
        rows: [...grid].map(([k, n]) => {
          const [a, o] = k.split(',').map(Number);
          return [r((a + 0.5) / 4), r((o + 0.5) / 4), n];
        }),
      };
    },
  },
};
