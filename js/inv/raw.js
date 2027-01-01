// TIFF scans and the raw photos of cameras, which no browser shows: what kind they are, what they say about themselves, and the
// ordinary picture that nearly every raw photo carries inside. Only the lists in the file are read, never the picture data.
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 },
  read = async (f, at, n) => {
    const v = new DataView(await f.slice(at, at + n).arrayBuffer());
    if (v.byteLength < n) throw new Error('cut');
    return v;
  },
  text = (v, at, n) => String.fromCharCode(...Array.from({ length: n }, (_, i) => v.getUint8(at + i)));

/** One list of tags of a TIFF: a Map of number -> { type, count, at }, with next: where the next list stands. */
async function list(f, at, le) {
  const n = (await read(f, at, 2)).getUint16(0, le),
    v = await read(f, at + 2, n * 12 + 4),
    out = new Map();
  for (let i = 0; i < n * 12; i += 12) {
    const type = v.getUint16(i + 2, le),
      count = v.getUint32(i + 4, le);
    // what fits into four bytes stands in the list itself
    out.set(v.getUint16(i, le), { type, count, at: SIZE[type] * count <= 4 ? at + 10 + i : v.getUint32(i + 8, le) });
  }
  return Object.assign(out, { next: v.getUint32(n * 12, le) });
}
/** The values of a tag: a text, or a list of at most `most` numbers. */
async function value(f, e, le, most = 400) {
  if (!e || !SIZE[e.type]) return undefined;
  const n = Math.min(e.count, most),
    v = await read(f, e.at, n * SIZE[e.type]);
  if (e.type === 2) return text(v, 0, n).replace(/\0[\s\S]*$/, '').trim(); // prettier-ignore
  return Array.from({ length: n }, (_, i) => {
    const at = i * SIZE[e.type];
    if (e.type === 5) return v.getUint32(at, le) / v.getUint32(at + 4, le);
    if (e.type === 10) return v.getInt32(at, le) / v.getInt32(at + 4, le);
    if (e.type === 9) return v.getInt32(at, le);
    return SIZE[e.type] === 1 ? v.getUint8(at) : SIZE[e.type] === 2 ? v.getUint16(at, le) : v.getUint32(at, le);
  });
}
const endian = v => v.getUint16(0) === 0x4949;
/** All lists of a TIFF: the first, those after it and those below them. */
async function lists(f) {
  const head = await read(f, 0, 8),
    le = endian(head),
    todo = [head.getUint32(4, le)],
    out = [],
    seen = new Set();
  while (todo.length && out.length < 12) {
    const at = todo.shift();
    if (!at || seen.has(at)) continue;
    seen.add(at);
    const l = await list(f, at, le);
    out.push(l);
    todo.push(l.next, ...((await value(f, l.get(330), le)) || []));
  }
  return { le, out };
}
const MAKERS = [
  [/^nikon/i, 'Nikon NEF'],
  [/^sony/i, 'Sony ARW'],
  [/^(pentax|ricoh)/i, 'Pentax PEF'],
  [/^samsung/i, 'Samsung SRW'],
  [/^hasselblad/i, 'Hasselblad 3FR'],
  [/^(phase one|leaf)/i, 'Phase One IIQ'],
  [/^kodak|^eastman/i, 'Kodak'],
  [/^canon/i, 'Canon'],
];
const raw = s => `Raw photo (${s})`;
export const isRaw = kind => /^Raw photo/.test(kind || '');
/** What a file is that begins like a TIFF: 'TIFF', or 'Raw photo (…)' when it holds the bare dots of a sensor. */
export async function tiffKind(f) {
  try {
    if (text(await read(f, 8, 2), 0, 2) === 'CR') return raw('Canon CR2');
    if (text(await read(f, 8, 4), 0, 4) === 'IIII') return raw('Phase One IIQ');
    const { le, out } = await lists(f);
    if (out.some(l => l.has(50706))) return raw('DNG');
    for (const l of out) {
      const [look] = (await value(f, l.get(262), le)) || [],
        [packed] = (await value(f, l.get(259), le)) || [];
      if (look === 32803 || look === 34892 || [32767, 32769, 32770, 34713, 65535].includes(packed)) {
        const make = (await value(f, out[0].get(271), le)) || '';
        return raw(MAKERS.find(([re]) => re.test(make))?.[1] || make || 'of a camera');
      }
    }
  } catch {
    /* cut off or damaged: said when it is opened */
  }
  return 'TIFF';
}
/** The same for raw photos with a beginning of their own, or ''. s: the first bytes as text. */
export const rawStart = s =>
  /^(II(RO|RS)|MMOR)/.test(s)
    ? raw('Olympus ORF')
    : s.startsWith('IIU\0')
      ? raw('Panasonic RW2')
      : s.slice(6, 14) === 'HEAPCCDR'
        ? raw('Canon CRW')
        : s.startsWith('FUJIFILMCCD-RAW')
          ? raw('Fujifilm RAF')
          : s.startsWith('FOVb')
            ? raw('Sigma X3F')
            : s.slice(4, 12) === 'ftypcrx '
              ? raw('Canon CR3')
              : '';
/** Whether a TIFF, or a raw photo built like one, ends before the picture that it announces does, or its lists lead nowhere. */
export async function isCut(f, kind) {
  if (/RAF|ORF|RW2|X3F|CR3|CRW/.test(kind)) return false; // these have rules of their own
  try {
    if ((await read(f, 2, 1)).getUint8(0) % 43 === 0) return false; // the kind for files of more than 4 GB is not looked into
    const { le, out } = await lists(f);
    if (!out.length) return true;
    for (const l of out)
      for (const [a, b] of [
        [273, 279],
        [324, 325],
      ]) {
        // prettier-ignore
        const [at, n] = await Promise.all([value(f, l.get(a), le, 1e5), value(f, l.get(b), le, 1e5)]);
        if (at && n && at.some((x, i) => x + n[i] > f.size)) return true;
      }
    return false;
  } catch {
    return true;
  }
}

/* ---- the camera data ---- */
const TAGS = {
  271: 'Make',
  272: 'Model',
  305: 'Software',
  315: 'Artist',
  33434: 'ExposureTime',
  33437: 'FNumber',
  34855: 'ISO',
  36867: 'DateTimeOriginal',
  36881: 'OffsetTimeOriginal',
  42036: 'LensModel',
};
/** The boxes of a file like MP4 between two places: [{ kind, at, end }]. */
async function boxes(f, from, to) {
  const out = [];
  for (let at = from; at + 8 <= to && out.length < 200;) {
    const v = await read(f, at, Math.min(16, to - at)),
      n = v.getUint32(0) === 1 ? Number(v.getBigUint64(8)) : v.getUint32(0) || to - at;
    if (n < 8) break;
    out.push({ kind: text(v, 4, 4), at: at + (v.getUint32(0) === 1 ? 16 : 8), end: Math.min(to, at + n) });
    at += n;
  }
  return out;
}
/** Canon's CR3 keeps its data in small TIFFs of its own, each with one list. */
async function canon(f) {
  const ex = {},
    moov = (await boxes(f, 0, f.size)).find(b => b.kind === 'moov'),
    own = moov && (await boxes(f, moov.at, moov.end)).find(b => b.kind === 'uuid');
  for (const b of own ? await boxes(f, own.at + 16, own.end) : []) {
    if (!/^CMT[124]$/.test(b.kind)) continue;
    const t = f.slice(b.at, b.end),
      { le, out } = await lists(t),
      get = n => value(t, out[0].get(n), le);
    if (b.kind === 'CMT4') {
      const [ns, la, ew, lo, below, up, clock, ref, dir, day, near] = await Promise.all(
          [1, 2, 3, 4, 5, 6, 7, 16, 17, 29, 31].map(get),
        ),
        deg = l => l[0] + l[1] / 60 + l[2] / 3600;
      if (la?.length === 3 && lo?.length === 3 && !isNaN(deg(la) + deg(lo)))
        Object.assign(ex, { latitude: deg(la) * (ns === 'S' ? -1 : 1), longitude: deg(lo) * (ew === 'W' ? -1 : 1) });
      if (up) Object.assign(ex, { GPSAltitude: up[0], GPSAltitudeRef: below?.[0] || 0 });
      if (clock && day) Object.assign(ex, { GPSTimeStamp: clock, GPSDateStamp: day });
      if (dir) Object.assign(ex, { GPSImgDirection: dir[0], GPSImgDirectionRef: ref || '' });
      if (near) ex.GPSHPositioningError = near[0];
    } else
      for (const [n, name] of Object.entries(TAGS)) {
        const v = await get(+n);
        if (v != null && v !== '') ex[name] = Array.isArray(v) ? v[0] : v;
      }
  }
  return Object.keys(ex).length ? ex : null;
}
/** { source }: a file that the reader of camera data understands, or { ex }: the data itself. */
export async function rawData(f, kind) {
  if (/CR3/.test(kind)) return { ex: await canon(f) };
  if (/X3F|CRW/.test(kind)) return {};
  if (/RAF/.test(kind)) {
    const v = await read(f, 84, 8);
    return { source: f.slice(v.getUint32(0), v.getUint32(0) + v.getUint32(4), 'image/jpeg') };
  }
  // these two are TIFFs with another number at the start
  if (/ORF|RW2/.test(kind)) {
    const le = endian(await read(f, 0, 2));
    return { source: new Blob([new Uint8Array(le ? [73, 73, 42, 0] : [77, 77, 0, 42]), f.slice(4)]) };
  }
  return { source: f };
}

/* ---- the picture inside ---- */
/** The width and height of a JPEG that a browser can show, from its first bytes, or null. */
function measure(b) {
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) {
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xc2) return { w: b[i + 7] * 256 + b[i + 8], k: b[i + 5] * 256 + b[i + 6] };
    if (m === 0xc3 || m === 0xda || m === 0xd9) return null; // the dots of the sensor are packed in a kind of their own
    i += 2 + b[i + 2] * 256 + b[i + 3];
  }
  return null;
}
/** The largest ordinary picture inside a raw photo, opened for drawing, or null. */
export async function insidePicture(f) {
  const STEP = 8e6,
    found = [];
  for (let from = 0; from < f.size && from < 2e8; from += STEP) {
    const b = new Uint8Array(await f.slice(from, from + STEP + 2).arrayBuffer());
    for (let i = b.indexOf(0xd8); i > 0; i = b.indexOf(0xd8, i + 1))
      if (b[i - 1] === 0xff && b[i + 1] === 0xff && found.length < 60) {
        const at = from + i - 1,
          m = measure(new Uint8Array(await f.slice(at, at + 2e5).arrayBuffer()));
        if (m) found.push({ at, ...m });
      }
  }
  for (const x of found.sort((a, b) => b.w - a.w).slice(0, 4))
    try {
      return await createImageBitmap(f.slice(x.at, x.at + 1e8, 'image/jpeg'));
    } catch {
      /* not a whole picture: the next smaller one */
    }
  return null;
}
