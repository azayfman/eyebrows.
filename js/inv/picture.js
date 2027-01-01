// Looks into files on this device: what kind they are, what they say about themselves, and whether two pictures are the same.
import { h } from '../core/dom.js';
import { inflate } from './inflate.js';
import { inverse, lay, reads } from './match.js';
import { insidePicture, isRaw, rawStart, tiffKind } from './raw.js';

/* ---- what kind of file it is, from its first bytes: phones and mail programs often leave the type out, and a name can be wrong ---- */
/** One of isPicture(), 'Video', 'Audio', 'PDF', 'SVG', 'ZIP' and some others, or '' when the contents say nothing that is known here. */
export async function kindOf(f) {
  const b = new Uint8Array(await f.slice(0, 64).arrayBuffer()),
    s = String.fromCharCode(...b),
    is = (...l) => l.some(x => s.startsWith(x));
  if (is('\xff\xd8')) return 'JPEG';
  if (is('\x89PNG')) return 'PNG';
  if (is('GIF8')) return 'GIF';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'WebP';
  if (/^(II[*+]\0|MM\0[*+])/.test(s)) return tiffKind(f);
  if (rawStart(s)) return rawStart(s);
  if (s.slice(0, 32).includes('%PDF-')) return 'PDF';
  if (s.slice(4, 8) === 'ftyp') {
    const brands = s.slice(8, 48);
    if (/avif|avis/.test(brands)) return 'AVIF';
    if (/hei[cxms]|hev[cxms]|mif1|msf1/.test(brands)) return 'HEIC';
    return /^(M4[ABP]|F4[AB]) /.test(brands) ? 'Audio' : 'Video';
  }
  if (is('\xff\x0a', '\0\0\0\x0cJXL ')) return 'JPEG XL';
  if (is('\0\0\0\x0cjP  ')) return 'JPEG 2000';
  if (is('\0\0\x01\0')) return 'Icon';
  if (is('8BPS')) return 'Photoshop file';
  // older QuickTime files begin without a name, WebM and MKV with these four bytes, WMV and MPEG with the last three
  if (
    /^(moov|mdat|wide|free|skip|pnot)$/.test(s.slice(4, 8)) ||
    is('\x1aE\xdf\xa3', 'FLV\x01', '0&\xb2u', '\0\0\x01\xba', '\0\0\x01\xb3')
  )
    return 'Video';
  if (s.startsWith('RIFF') && /^(AVI |WAVE)$/.test(s.slice(8, 12))) return s.startsWith('AVI', 8) ? 'Video' : 'Audio';
  // the last is an MP3 or AAC file without a list of what it is
  if (/^(ID3|OggS|fLaC|#!AMR|MThd|FORM....AIF[FC])/s.test(s) || /^\xff[\xe2-\xe7\xf1-\xfd]/.test(s)) return 'Audio';
  if (is('PK\x03\x04', 'PK\x05\x06')) return 'ZIP';
  if (is('Rar!', '7z\xbc\xaf', '\x1f\x8b')) return 'Packed file';
  if (is('\xd0\xcf\x11\xe0')) return 'Older Office file, or one locked with a password';
  if (is('MZ') && s.includes('\0')) return 'Windows program';
  if (s.startsWith('BM') && b[14] >= 12 && !b[15]) return 'BMP';
  // some recordings begin in the middle of a stream; for them only the name speaks
  return (await wordsOnly(f)) || (/^video\//.test(f.type) ? 'Video' : /^audio\//.test(f.type) ? 'Audio' : '');
}
/** 'Text', 'Web page' or 'SVG' when the file holds nothing but words, else ''. */
async function wordsOnly(f) {
  const b = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
  let s;
  try {
    // the last letter can be cut in two
    s = new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : 'utf-8', { fatal: true }).decode(b, { stream: true });
  } catch {
    return '';
  }
  // eslint-disable-next-line no-control-regex
  if (!s || /[\0-\x08\x0e-\x1a\x1c-\x1f]/.test(s)) return '';
  return /<svg[\s>]/i.test(s) && /^\s*</.test(s) ? 'SVG' : /^\s*<(!doctype html|html)/i.test(s) ? 'Web page' : 'Text';
}
const PICTURE = new Set(['JPEG', 'PNG', 'GIF', 'WebP', 'BMP', 'TIFF', 'AVIF', 'HEIC']);
export const isPicture = kind => PICTURE.has(kind) || isRaw(kind);

/**
 * The camera data of an iPhone photo (HEIC) or an AVIF picture, as a piece of the file, or null when it has none. Such a file is a
 * row of boxes that each give their own length. The bundled reader never comes back from a box of length 0, which would freeze
 * the page, and misses data that is placed in two steps, so the place is worked out here. Throws when the file is damaged.
 */
export async function boxedCameraData(f) {
  const text = (v, at) => String.fromCharCode(...[0, 1, 2, 3].map(i => v.getUint8(at + i))),
    // a number of 0, 2, 4 or 8 bytes
    int = (v, at, n) => (n === 8 ? Number(v.getBigUint64(at)) : n === 4 ? v.getUint32(at) : n === 2 ? v.getUint16(at) : 0);
  let meta = null;
  for (let at = 0; !meta;) {
    // a file that ends before this box throws here
    const v = new DataView(await f.slice(at, at + 16).arrayBuffer()),
      len = v.getUint32(0) === 1 ? int(v, 8, 8) : v.getUint32(0);
    if (len < 8) throw new Error('damaged');
    if (text(v, 4) === 'meta') {
      if (at + len > f.size || len > 32e6) throw new Error('damaged');
      meta = new DataView(await f.slice(at, at + len).arrayBuffer());
    }
    at += len;
  }
  const boxes = (v, from, to) => {
      const out = [];
      for (let at = from; at + 8 <= to;) {
        const len = v.getUint32(at);
        if (len < 8) break;
        out.push({ kind: text(v, at + 4), at: at + 8, end: Math.min(to, at + len) });
        at += len;
      }
      return out;
    },
    parts = boxes(meta, 12, meta.byteLength),
    names = parts.find(b => b.kind === 'iinf'),
    places = parts.find(b => b.kind === 'iloc');
  if (!names || !places) return null;
  // the list of parts gives the number of the one called Exif …
  let id = null;
  for (const b of boxes(meta, names.at + (meta.getUint8(names.at) ? 8 : 6), names.end)) {
    const version = meta.getUint8(b.at),
      wide = version === 3 ? 4 : 2;
    if (b.kind === 'infe' && version >= 2 && text(meta, b.at + 4 + wide + 2) === 'Exif') id = int(meta, b.at + 4, wide);
  }
  if (id === null) return null;
  // … and the list of places says where that one stands
  const version = meta.getUint8(places.at),
    sizes = meta.getUint16(places.at + 4),
    [offset, length, base, index] = [12, 8, 4, 0].map(shift => (sizes >> shift) & 15),
    wide = version === 2 ? 4 : 2;
  let at = places.at + 6;
  const n = int(meta, at, wide);
  at += wide;
  for (let i = 0; i < n; i++) {
    const mine = int(meta, at, wide) === id;
    at += wide + (version ? 2 : 0) + 2;
    const start = int(meta, at, base),
      pieces = meta.getUint16(at + base);
    at += base + 2;
    if (mine && pieces) {
      at += version ? index : 0;
      const from = start + int(meta, at, offset),
        to = from + int(meta, at + offset, length),
        // four bytes say how far the data proper is from here
        skip = new DataView(await f.slice(from, from + 4).arrayBuffer()).getUint32(0);
      if (to > f.size) throw new Error('damaged');
      return f.slice(from + 4 + skip, to);
    }
    at += pieces * ((version ? index : 0) + offset + length);
  }
  return null;
}

/** Which of the given texts stand somewhere in the file. Reads it piece by piece. */
export async function contains(blob, texts) {
  const left = new Set(texts),
    found = new Set(),
    step = 4e6,
    lap = Math.max(...texts.map(t => t.length)),
    dec = new TextDecoder('latin1');
  for (let i = 0; i < blob.size && left.size; i += step) {
    const s = dec.decode(await blob.slice(i, i + step + lap).arrayBuffer());
    for (const t of left)
      if (s.includes(t)) {
        found.add(t);
        left.delete(t);
      }
  }
  return found;
}

/* ---- PDF details ---- */
/** A PDF text in brackets or as hex digits, starting at i. */
function pdfText(s, i) {
  let out = '';
  if (s[i] === '<') {
    const x = s.slice(i + 1, s.indexOf('>', i)).replace(/\s/g, '');
    for (let k = 0; k < x.length; k += 2) out += String.fromCharCode(parseInt(x.slice(k, k + 2).padEnd(2, '0'), 16));
  } else {
    let deep = 1;
    for (i++; i < s.length && deep; i++) {
      let c = s[i];
      if (c === '\\') {
        c = s[++i];
        const oct = /^[0-7]{1,3}/.exec(s.slice(i, i + 3))?.[0];
        if (oct) {
          out += String.fromCharCode(parseInt(oct, 8) & 255);
          i += oct.length - 1;
        } else if (c === '\r' || c === '\n') {
          if (c === '\r' && s[i + 1] === '\n') i++;
        } else out += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[c] ?? c;
        continue;
      }
      if (c === '(') deep++;
      if (c === ')' && !--deep) break;
      out += c;
    }
  }
  const bytes = Uint8Array.from(out, c => c.charCodeAt(0));
  if (out.startsWith('\xfe\xff')) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  if (out.startsWith('\xff\xfe')) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (out.startsWith('\xef\xbb\xbf')) return new TextDecoder().decode(bytes.subarray(3));
  return out;
}
const unpack = async bytes => {
  const b = await inflate(new Blob([bytes]), 'deflate', 64e6);
  if (!b) throw new Error('too large');
  return new TextDecoder('latin1').decode(await b.arrayBuffer());
};
/** Object number n of a PDF as text, also when it is packed together with others. */
async function pdfObject(s, n) {
  const at = [...s.matchAll(new RegExp(`(?:^|[\\r\\n\\s])${n}\\s+\\d+\\s+obj\\b`, 'g'))].at(-1);
  if (at) return s.slice(at.index, s.indexOf('endobj', at.index));
  for (const m of s.matchAll(/\/Type\s*\/ObjStm\b/g)) {
    const from = s.indexOf('stream', m.index),
      to = s.indexOf('endstream', from),
      dict = s.slice(s.lastIndexOf('obj', m.index), from),
      first = +/\/First\s+(\d+)/.exec(dict)?.[1];
    if (from < 0 || to < 0 || !first || !/FlateDecode/.test(dict)) continue;
    const a = from + (s[from + 6] === '\r' ? 8 : 7);
    try {
      const t = await unpack(Uint8Array.from(s.slice(a, to), c => c.charCodeAt(0))),
        nums = t.slice(0, first).trim().split(/\s+/).map(Number);
      for (let i = 0; i < nums.length; i += 2)
        if (nums[i] === n) return t.slice(first + nums[i + 1], nums[i + 3] == null ? undefined : first + nums[i + 3]);
    } catch {
      /* damaged or packed in another way */
    }
  }
  return '';
}
const PDF_FIELDS = [
  ['Title', 'Title', 'title'],
  ['Author', 'Author', 'creator'],
  ['Creator', 'Made with', 'CreatorTool'],
  ['Producer', 'PDF software', 'Producer'],
  ['CreationDate', 'Created', 'CreateDate'],
  ['ModDate', 'Changed', 'ModifyDate'],
];
const pdfDate = t => {
  const m = /^D?:?(\d{4})-?(\d\d)?-?(\d\d)?T?(\d\d)?:?(\d\d)?(?::?\d\d)?(?:\.\d+)?(Z|[+-]\d\d)?'?:?(\d\d)?/.exec(t);
  if (!m) return t;
  const [, y, mo, d, hh, mm, z, zm] = m;
  return `${[y, mo, d].filter(Boolean).join('-')}${hh ? ` ${hh}:${mm || '00'}` : ''}${z === 'Z' ? ' UTC' : z ? ` UTC${z}:${zm || '00'}` : hh ? ' (no time zone given)' : ''}`;
};
const MOST = 64e6;
/** What a PDF says about itself: { rows: [[name, text]], notes: [sentence] }. */
export async function pdfInfo(f) {
  // the details stand at the start or the end, so the middle of a very big file can be left out
  const parts = f.size > MOST ? [f.slice(0, MOST / 4), f.slice(-MOST / 4)] : [f],
    s = (await Promise.all(parts.map(async p => new TextDecoder('latin1').decode(await p.arrayBuffer())))).join('\n'),
    rows = [],
    notes = [];
  if (f.size > MOST) notes.push('This PDF is very large. Only its first and last 16 MB were read.');
  const locked = /\/Encrypt\s+\d+\s+\d+\s+R/.test(s);
  if (locked) notes.push('This PDF is locked, so its title, author and dates cannot be read here.');
  const n = +[...s.matchAll(/\/Info\s+(\d+)\s+\d+\s+R/g)].at(-1)?.[1],
    info = n && !locked ? await pdfObject(s, n) : '',
    // the same facts often stand a second time in a block of XML, which may say something else
    xml = [...s.matchAll(/<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/g)].at(-1)?.[0] || '',
    dom =
      xml && new DOMParser().parseFromString(new TextDecoder().decode(Uint8Array.from(xml, c => c.charCodeAt(0))), 'text/xml');
  for (const [key, label, tag] of PDF_FIELDS) {
    const m = new RegExp(`/${key}\\s*(?=[(<])`).exec(info),
      fix = t => (/Date/.test(key) ? pdfDate(t.trim()) : t.trim()).slice(0, 300),
      a = m ? fix(pdfText(info, m.index + m[0].length)) : '',
      e = dom && [...dom.getElementsByTagName('*')].find(x => x.localName === tag),
      b = e ? fix(e.textContent) : '';
    if (a || b) rows.push([label, a || b]);
    if (a && b && a !== b && !/Date/.test(key)) rows.push([label + ', second entry', b]);
  }
  const ends = (s.match(/%%EOF/g) || []).length,
    // a PDF made for the web has two end marks from the start
    saves = ends - (ends > 1 && /\/Linearized/.test(s.slice(0, 2048)) ? 1 : 0);
  if (saves)
    rows.push(['Saved versions inside', saves > 1 ? `${saves}. Earlier versions may still be readable in the file.` : '1']);
  return { rows, notes };
}

/* ---- pictures ---- */
/** A picture file, opened for drawing. iPhone photos go through a decoder of our own where the browser has none. */
export async function openPicture(f, kind) {
  try {
    return await createImageBitmap(f);
  } catch (e) {
    kind ??= await kindOf(f);
    const img = isRaw(kind) && (await insidePicture(f).catch(() => null));
    if (img) return Object.assign(img, { inside: true });
    if (kind !== 'HEIC') throw e;
    return (await import('./heic.js')).decodeHeic(f);
  }
}
export const canvas = (w, k) => {
  const c = h('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(k));
  return c;
};
const pen = c => c.getContext('2d', { willReadFrequently: true });
/** A smaller copy. Goes down by halves, because one big step would skip most of the picture. */
export function shrink(src, w, k) {
  let from = src,
    a = src.width,
    b = src.height;
  while (a > w * 2 || b > k * 2) {
    const c = canvas(Math.max(w, a / 2), Math.max(k, b / 2));
    pen(c).drawImage(from, 0, 0, a, b, 0, 0, c.width, c.height);
    from = c;
    a = c.width;
    b = c.height;
  }
  const c = canvas(w, k);
  pen(c).drawImage(from, 0, 0, a, b, 0, 0, c.width, c.height);
  return c;
}

/**
 * A picture as 192 by 192 brightness steps (fine enough to tell two pages of text apart), each compared with its surroundings,
 * plus its rough colours. detail: how much there is to compare. Plain areas, blank pages and simple shapes have next to none,
 * and would otherwise look like each other. look: a larger copy in grey, on which cut and changed pictures are recognised.
 */
export function gist(img, N = 192) {
  const c = shrink(img, N, N),
    p = pen(c).getImageData(0, 0, N, N).data,
    g = new Float32Array(N * N),
    // see-through parts count as white
    v = i => (p[i] * p[i | 3]) / 255 + 255 - p[i | 3];
  for (let i = 0; i < g.length; i++) g[i] = v(i * 4) * 0.299 + v(i * 4 + 1) * 0.587 + v(i * 4 + 2) * 0.114;
  const fine = new Float32Array(N * N);
  let power = 0,
    marked = 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let s = 0,
        n = 0;
      for (let b = Math.max(0, y - 3); b <= Math.min(N - 1, y + 3); b++)
        for (let a = Math.max(0, x - 3); a <= Math.min(N - 1, x + 3); a++) {
          s += g[b * N + a];
          n++;
        }
      const d = g[y * N + x] - s / n;
      fine[y * N + x] = d;
      power += d * d;
      if (Math.abs(d) > 3) marked++;
    }
  const f = Math.min(1, LOOK / Math.max(img.width, img.height)),
    l = shrink(img, img.width * f, img.height * f),
    d = pen(l).getImageData(0, 0, l.width, l.height).data,
    look = { w: l.width, k: l.height, g: new Uint8Array(l.width * l.height) },
    // see-through parts count as white here too
    u = i => (d[i] * d[i | 3]) / 255 + 255 - d[i | 3];
  for (let i = 0; i < look.g.length; i++) look.g[i] = Math.round(u(i * 4) * 0.299 + u(i * 4 + 1) * 0.587 + u(i * 4 + 2) * 0.114);
  const q = pen(shrink(img, TINT, TINT)).getImageData(0, 0, TINT, TINT).data;
  return { fine, detail: Math.sqrt(power / fine.length), marked: marked / fine.length, colour: q, look };
}
const LOOK = 800,
  TINT = 24;
/** How far the colours are apart, from 0 to 255, where the two pictures lie on each other. */
function tint(a, b, t) {
  const back = inverse(t);
  let s = 0,
    n = 0;
  for (let y = 0; y < TINT; y++)
    for (let x = 0; x < TINT; x++) {
      const [X, Y] = [((x + 0.5) / TINT) * a.look.w, ((y + 0.5) / TINT) * a.look.k],
        u = Math.floor(((back[0] * X + back[1] * Y + back[2]) / b.look.w) * TINT),
        v = Math.floor(((back[3] * X + back[4] * Y + back[5]) / b.look.k) * TINT);
      if (u < 0 || v < 0 || u >= TINT || v >= TINT) continue;
      for (let c = 0; c < 3; c++) s += Math.abs(a.colour[(y * TINT + x) * 4 + c] - b.colour[(v * TINT + u) * 4 + c]);
      n += 3;
    }
  return n ? s / n : 0;
}
/** Whether there is anything in a picture to compare. */
const plain = x => x.detail < 1.5 || x.marked < 0.02;
/**
 * Compares two gists: { like: 0 to 1, verdict, how, parts, t, aShown, bShown, aOver, bOver }.
 * verdict: same, changed (the same, but parts differ), partly (much of it differs), similar, different, or plain (nothing to compare).
 * how: what else was done to b, as words. parts: where they differ, in shares of a. t: how b lies on a. aShown: how much of a is on b.
 * o: what lay() gave, when it was worked out elsewhere.
 */
export function alike(a, b, o) {
  if (plain(a) || plain(b)) {
    const all = [a.look.w / b.look.w, 0, 0, 0, a.look.k / b.look.k, 0];
    return { like: null, verdict: tint(a, b, all) > 40 ? 'different' : 'plain', how: [], parts: [] };
  }
  o = o === undefined ? lay(a.look, b.look) : o;
  if (!o) {
    let ab = 0,
      aa = 0,
      bb = 0;
    for (let i = 0; i < a.fine.length; i++) {
      ab += a.fine[i] * b.fine[i];
      aa += a.fine[i] ** 2;
      bb += b.fine[i] ** 2;
    }
    const like = Math.max(0, ab / Math.sqrt(aa * bb || 1));
    return { like, verdict: like > 0.75 ? 'similar' : 'different', how: [], parts: [] };
  }
  const r = reads(o.t),
    turn = Math.round(r.turn),
    how = [];
  // two pictures never fit to the dot, so a small one has to miss more than a line or two at an edge
  const less = (share, over) => share < 0.985 && over > 2;
  if (less(o.aShown, o.aOver)) how.push('cut');
  if (less(o.bShown, o.bOver)) how.push(how.length ? 'moved' : 'framed');
  if (r.mirror) how.push(Math.abs(turn) > 178 ? 'mirrored top to bottom' : 'mirrored');
  if (Math.abs(turn) > 1 && !(r.mirror && Math.abs(turn) > 178))
    how.push(Math.abs(turn) > 178 ? 'upside down' : `turned by ${Math.abs(turn)}°`);
  if (Math.abs(r.stretch - 1) > 0.03) how.push('stretched');
  if (tint(a, b, o.t) > 30 || o.gain < 0.6 || o.gain > 1.6) how.push('other colours');
  return {
    like: 1 - o.much,
    verdict: o.same < 0.7 || o.much > 0.3 ? 'partly' : o.parts.length ? 'changed' : 'same',
    how,
    parts: o.parts,
    t: o.t,
    aShown: o.aShown,
    bShown: o.bShown,
    aOver: o.aOver,
    bOver: o.bOver,
  };
}
/** The same for one gist against many, worked out beside the page so that it stays usable. seen(n): n are done. */
export async function alikeAll(a, list, seen) {
  let out = null;
  try {
    out = await new Promise((ok, no) => {
      const w = new Worker(new URL('./matchworker.js', import.meta.url), { type: 'module' }),
        got = [],
        end = f => (w.terminate(), f());
      w.onmessage = ({ data }) => {
        got.push(data);
        seen?.(got.length);
        if (got.length === list.length) end(() => ok(got));
      };
      w.onerror = e => end(() => no(e));
      w.postMessage({ a: a.look, list: list.map(b => b.look) });
    });
  } catch {
    /* no worker here: worked out in the page */
  }
  return list.map((b, i) => alike(a, b, out ? out[i] : undefined));
}
/**
 * Error levels: saves the picture once more and shows how much each part changes. Works at full size, because shrinking first
 * evens out the very traces it looks for, and in small tiles with pauses, so the page stays usable. goOn() may stop it.
 * Gives { canvas, mean, top }, the canvas no wider or taller than `max`, or null when it was stopped. mean: by how many of 255 steps a
 * colour changes on average. top: the change that is shown nearly white. Given again, it keeps the brightness of two checks comparable.
 */
export async function errorLevels(img, { quality = 0.9, max = 1100, top, seen, goOn = () => true } = {}) {
  const T = 512, // a multiple of 16, the block size of JPEG, so that tiles do not add edges of their own
    f = Math.max(1, Math.ceil(Math.max(img.width, img.height) / max)),
    w = Math.ceil(img.width / f),
    k = Math.ceil(img.height / f),
    sum = new Float32Array(w * k * 3),
    n = new Uint16Array(w * k),
    all = Math.ceil(img.width / T) * Math.ceil(img.height / T);
  let done = 0;
  for (let y = 0; y < img.height; y += T)
    for (let x = 0; x < img.width; x += T) {
      if (!goOn()) return null;
      const tw = Math.min(T, img.width - x),
        th = Math.min(T, img.height - y),
        c = canvas(tw, th),
        p = pen(c);
      p.fillStyle = '#fff';
      p.fillRect(0, 0, tw, th);
      p.drawImage(img, x, y, tw, th, 0, 0, tw, th);
      const A = p.getImageData(0, 0, tw, th).data,
        blob = await new Promise(r => c.toBlob(r, 'image/jpeg', quality)),
        again = await createImageBitmap(blob);
      p.drawImage(again, 0, 0);
      again.close();
      const B = p.getImageData(0, 0, tw, th).data;
      for (let b = 0, i = 0; b < th; b++) {
        const row = Math.floor((y + b) / f) * w;
        for (let a = 0; a < tw; a++, i += 4) {
          const o = row + Math.floor((x + a) / f);
          n[o]++;
          sum[o * 3] += Math.abs(A[i] - B[i]);
          sum[o * 3 + 1] += Math.abs(A[i + 1] - B[i + 1]);
          sum[o * 3 + 2] += Math.abs(A[i + 2] - B[i + 2]);
        }
      }
      seen?.(++done, all);
      await new Promise(r => setTimeout(r)); // lets the page answer clicks
    }
  for (let i = 0; i < sum.length; i++) sum[i] /= n[Math.floor(i / 3)] || 1;
  // the brightest hundredth sets the scale, so that weak traces show as well as strong ones
  top ||= Math.max(0.5, Float32Array.from(sum).sort()[Math.floor(sum.length * 0.99)]);
  const out = canvas(w, k),
    d = new ImageData(w, k);
  for (let i = 0; i < w * k; i++) {
    for (let j = 0; j < 3; j++) d.data[i * 4 + j] = Math.min(255, (sum[i * 3 + j] / top) * 230);
    d.data[i * 4 + 3] = 255;
  }
  pen(out).putImageData(d, 0, 0);
  return { canvas: out, mean: sum.reduce((a, x) => a + x, 0) / sum.length, top };
}
