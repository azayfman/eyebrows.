// Fingerprints of files, and all evidence of a case as one ZIP file (without compression, so any program opens it).
import { csv } from '../core/dom.js';
import { idb } from '../core/store.js';
import { inflate } from './inflate.js';

const STEP = 8 * 1024 * 1024, // read this much at a time
  WHOLE = 64 * 1024 * 1024, // up to this size the browser's own SHA-256 gets the file in one piece
  LIMIT = 4 * 1024 ** 3 - 64 * 1024 * 1024; // plain ZIP files end at 4 GB
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

/* The browser can only fingerprint a file that is in memory as a whole. Bigger ones go through this, piece by piece. */
const K = new Int32Array(64),
  START = new Int32Array(8);
{
  let n = 0;
  for (let p = 2; n < 64; p++) {
    let prime = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) prime = false;
    if (!prime) continue;
    if (n < 8) START[n] = (Math.sqrt(p) % 1) * 2 ** 32;
    K[n++] = (Math.cbrt(p) % 1) * 2 ** 32;
  }
}
export class Sha256 {
  h = START.slice();
  w = new Int32Array(64);
  rest = new Uint8Array(64);
  held = 0;
  size = 0;
  #block(d, o) {
    const { h, w } = this;
    for (let i = 0; i < 16; i++, o += 4) w[i] = (d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3];
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15],
        y = w[i - 2];
      w[i] =
        (w[i - 16] +
          w[i - 7] +
          (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) +
          (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) |
        0;
    }
    let a = h[0],
      b = h[1],
      c = h[2],
      e = h[3],
      f = h[4],
      g = h[5],
      j = h[6],
      k = h[7];
    for (let i = 0; i < 64; i++) {
      const s = (((f >>> 6) | (f << 26)) ^ ((f >>> 11) | (f << 21)) ^ ((f >>> 25) | (f << 7))) + ((f & g) ^ (~f & j)),
        t = (k + s + K[i] + w[i]) | 0,
        u = (((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c));
      k = j;
      j = g;
      g = f;
      f = (e + t) | 0;
      e = c;
      c = b;
      b = a;
      a = (t + u) | 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += e;
    h[4] += f;
    h[5] += g;
    h[6] += j;
    h[7] += k;
  }
  update(d) {
    this.size += d.length;
    let o = 0;
    if (this.held) {
      o = Math.min(64 - this.held, d.length);
      this.rest.set(d.subarray(0, o), this.held);
      this.held += o;
      if (this.held < 64) return this;
      this.#block(this.rest, 0);
      this.held = 0;
    }
    for (; o + 64 <= d.length; o += 64) this.#block(d, o);
    this.rest.set(d.subarray(o));
    this.held = d.length - o;
    return this;
  }
  hex() {
    const bits = this.size * 8,
      end = new Uint8Array(this.held < 56 ? 64 - this.held : 128 - this.held);
    end[0] = 0x80;
    new DataView(end.buffer).setUint32(end.length - 8, Math.floor(bits / 2 ** 32));
    new DataView(end.buffer).setUint32(end.length - 4, bits >>> 0);
    this.update(end);
    return [...this.h].map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
}

const pieces = async (blob, f) => {
  for (let i = 0; i < blob.size; i += STEP) await f(new Uint8Array(await blob.slice(i, i + STEP).arrayBuffer()));
};
/** SHA-256 of a file as text. A big file is read piece by piece; seen(bytes) tells how far it is. */
export async function sha256(blob, seen) {
  if (blob.size <= WHOLE && crypto.subtle) {
    const v = hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
    seen?.(blob.size);
    return v;
  }
  const s = new Sha256();
  await pieces(blob, d => {
    s.update(d);
    seen?.(s.size);
  });
  return s.hex();
}

const CRC = new Int32Array(256).map((_, i) => {
  for (let k = 0; k < 8; k++) i = i & 1 ? (i >>> 1) ^ 0xedb88320 : i >>> 1;
  return i;
});
async function crc32(blob, seen) {
  let c = -1,
    n = 0;
  await pieces(blob, d => {
    for (let i = 0; i < d.length; i++) c = (c >>> 8) ^ CRC[(c ^ d[i]) & 255];
    seen?.((n += d.length));
  });
  return ~c >>> 0;
}

/** One ZIP file from [path, text or Blob] pairs. seen(done, all) counts bytes. */
export async function zip(files, seen) {
  const all = files.map(([path, data]) => [path, data instanceof Blob ? data : new Blob([data])]),
    total = all.reduce((s, [, b]) => s + b.size, 0);
  if (total > LIMIT || all.length > 65000)
    throw new Error(
      'This is more than fits in one ZIP file (4 GB). Save the biggest files one by one and delete them here first.',
    );
  const now = new Date(),
    time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1),
    date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(),
    out = [],
    index = [];
  let at = 0,
    done = 0;
  for (const [path, blob] of all) {
    const name = new TextEncoder().encode(path),
      crc = await crc32(blob, n => seen?.(done + n, total)),
      head = (sig, more) => {
        const v = new DataView(new ArrayBuffer(more ? 46 : 30));
        let o = 0;
        const two = x => (v.setUint16(o, x, true), (o += 2)),
          four = x => (v.setUint32(o, x, true), (o += 4));
        four(sig);
        if (more) two(20);
        two(20);
        two(0x800); // names are UTF-8
        two(0); // stored as it is
        two(time);
        two(date);
        four(crc);
        four(blob.size);
        four(blob.size);
        two(name.length);
        two(0);
        if (more) {
          two(0);
          two(0);
          two(0);
          four(0);
          four(at);
        }
        return v.buffer;
      };
    index.push(head(0x02014b50, true), name);
    out.push(head(0x04034b50), name, blob);
    at += 30 + name.length + blob.size;
    done += blob.size;
  }
  const end = new DataView(new ArrayBuffer(22)),
    size = index.reduce((s, x) => s + x.byteLength, 0);
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, all.length, true);
  end.setUint16(10, all.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return new Blob([...out, ...index, end.buffer], { type: 'application/zip' });
}

const ROOM = 2e9, // bytes that a case copy may unpack to; what lies in it unpacked takes no room of its own and does not count
  TEXT = 100e6; // and the longest list of a case
/**
 * The files in a ZIP as Map(path -> Blob). Reads the index first, so a big file is not loaded as a whole.
 * only: unpacks just the files with such a path. most: bytes that they may have together.
 */
export async function unzip(blob, { only, most = Infinity } = {}) {
  const bad = () => new Error('This is not a ZIP file, or it is damaged.'),
    large = () => new Error('What is inside this ZIP file is too large to open here.'),
    from = Math.max(0, blob.size - 66000),
    tail = new DataView(await blob.slice(from).arrayBuffer());
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw bad();
  const start = tail.getUint32(e + 16, true),
    size = tail.getUint32(e + 12, true),
    n = tail.getUint16(e + 10, true);
  if (start + size > blob.size) throw bad();
  const v = new DataView(await blob.slice(start, start + size).arrayBuffer()),
    out = new Map();
  let room = ROOM;
  for (let i = 0, o = 0; i < n; i++) {
    if (o + 46 > v.byteLength || v.getUint32(o, true) !== 0x02014b50) throw bad();
    const how = v.getUint16(o + 10, true),
      packed = v.getUint32(o + 20, true),
      full = v.getUint32(o + 24, true),
      len = v.getUint16(o + 28, true),
      path = new TextDecoder().decode(new Uint8Array(v.buffer, o + 46, len)),
      at = v.getUint32(o + 42, true),
      local = new DataView(await blob.slice(at, at + 30).arrayBuffer());
    o += 46 + len + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
    if (path.endsWith('/') || (only && !only.test(path))) continue;
    if (local.byteLength < 30 || local.getUint32(0, true) !== 0x04034b50) throw bad();
    const body = at + 30 + local.getUint16(26, true) + local.getUint16(28, true),
      raw = blob.slice(body, body + packed);
    // a small ZIP can unpack to many times its size, and the size that it gives can be a lie
    if ((most -= Math.max(full, how ? 0 : raw.size)) < 0) throw large();
    // a ZIP that another program packed again is usually compressed
    if (how === 0) out.set(path, raw);
    else if (how === 8 && globalThis.DecompressionStream) {
      if ((room -= full) < 0)
        throw new Error('What is inside this ZIP file is too large to open here. Save the ZIP again without compression.');
      const b = await inflate(raw, 'deflate-raw', full);
      if (!b)
        throw new Error(
          `There is more in “${path}” than this ZIP file says. It is damaged, or it was made to bring down programs that open it, so it was not opened.`,
        );
      out.set(path, b);
    } else throw new Error(`“${path}” is packed in a way this page cannot read. Save the ZIP again without compression.`);
  }
  return out;
}
/** The text of a case out of a ZIP. */
export async function caseText(b) {
  if (b?.size > TEXT) throw new Error('The case in this file is too large to open here.');
  return b?.text();
}

/** How much room something takes, as 12 kB or 3.4 MB. */
export const bytes = n =>
  n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' kB';
/** The file that the Evidence room shows next, by its fingerprint. */
export const wanted = { sha: '' };
/** Evidence of one case, newest first. */
export const evidenceOf = async id => (await idb.files(id)).sort((a, b) => b.at - a.at);

const safe = s => {
  const t = s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  return t.length > 90 ? t.slice(0, 80) + t.slice(-10) : t || 'file';
};
export const listCsv = files =>
  csv([
    ['File', 'Name', 'Kind', 'Size in bytes', 'SHA-256', 'Kept (UTC)', 'Note'],
    ...files.map(f => [f.path || '', f.name, f.type, f.size, f.sha, new Date(f.at).toISOString(), f.note]),
  ]);
/** The evidence of a case as ZIP entries: list.json, list.csv and files/001-name, all under dir. l: the files, newest first. */
export function evidenceEntries(l, dir = '') {
  l = [...l].reverse(); // numbered in the order they were kept
  const list = l.map(({ id, name, type, size, sha, at, note }, i) => ({
    id,
    name,
    type,
    size,
    sha,
    at,
    note,
    path: `evidence/files/${String(i + 1).padStart(3, '0')}-${safe(name)}`,
  }));
  return [
    [dir + 'evidence/list.json', JSON.stringify(list, null, 1)],
    [dir + 'evidence/list.csv', listCsv(list)],
    ...list.map((f, i) => [dir + f.path, l[i].blob]),
  ];
}
/**
 * Everything kept for a case as one ZIP: evidence/list.json, evidence/list.csv, evidence/files/001-name.
 * more: [[path, text or Blob]] puts further files in, such as case.json.
 */
export const pack = async (id, more = [], seen) => zip([...more, ...evidenceEntries(await evidenceOf(id))], seen);
/** Reads such a ZIP. files are ready for idb.put('files', { ...f, case: id }); bad: names that are missing or no longer fit their fingerprint. */
export async function unpack(blob, seen) {
  const all = await unzip(blob),
    { files, bad } = await evidenceIn(all, '', seen);
  return { all, text: await caseText(all.get('case.json')), files, bad };
}
/** The evidence under dir among the unpacked files of a ZIP. */
export async function evidenceIn(all, dir = '', seen) {
  const files = [],
    bad = [];
  let list;
  try {
    list = JSON.parse((await all.get(dir + 'evidence/list.json')?.text()) || '[]');
  } catch {
    throw new Error('The list of evidence in this ZIP cannot be read.');
  }
  if (!Array.isArray(list)) throw new Error('The list of evidence in this ZIP cannot be read.');
  for (const [i, f] of list.entries()) {
    const b = all.get(dir + f.path);
    seen?.(i, list.length);
    if (!b) {
      bad.push(String(f.name));
      continue;
    }
    if ((await sha256(b)) !== f.sha) bad.push(String(f.name));
    files.push({
      id: crypto.randomUUID(), // the same file may also still be in the case it came from
      name: String(f.name || 'file'),
      type: String(f.type || ''),
      size: b.size,
      sha: String(f.sha || ''),
      at: +f.at || Date.now(),
      note: String(f.note || ''),
      blob: b.slice(0, b.size, String(f.type || '')),
    });
  }
  return { files, bad };
}
