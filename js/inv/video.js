// What a video says about itself (MP4, MOV, 3GP, WebM and MKV), and a player that goes picture by picture.
import { h, set, btn, plural } from '../core/dom.js';

const bytes = async (f, a, b) => new Uint8Array(await f.slice(Math.max(0, a), b).arrayBuffer()),
  latin = b => new TextDecoder('latin1').decode(b),
  utf8 = b => new TextDecoder().decode(b).replace(/\0+$/, ''),
  EPOCH = Date.UTC(1904, 0, 1);
/** "+52.5163+013.3777+034.000/" as phones write a place (ISO 6709): { lat, lon, up }, or null. */
export function isoPlace(t) {
  const m = /^\s*([+-]\d{2}(?:\d{2}){0,2}(?:\.\d+)?)([+-]\d{3}(?:\d{2}){0,2}(?:\.\d+)?)([+-]\d+(?:\.\d+)?)?/.exec(t || '');
  if (!m) return null;
  // degrees, degrees and minutes, or degrees, minutes and seconds, without anything between them
  const plain = (s, deg) => {
      const [whole, part = ''] = s.slice(1).split('.'),
        rest = whole.slice(deg),
        end = part ? '.' + part : '';
      const v = !rest
        ? +(whole + end)
        : rest.length === 2
          ? +whole.slice(0, deg) + +(rest + end) / 60
          : +whole.slice(0, deg) + +rest.slice(0, 2) / 60 + +(rest.slice(2) + end) / 3600;
      return s[0] === '-' ? -v : v;
    },
    lat = plain(m[1], 2),
    lon = plain(m[2], 3);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon, up: m[3] ? +m[3] : null } : null;
}

/* ---- MP4 and MOV: boxes inside boxes, each with its length and four letters ---- */
function boxes(v, from, to) {
  const out = [];
  for (let at = from; at + 8 <= to;) {
    let len = v.getUint32(at),
      head = 8;
    if (len === 1 && at + 16 <= to) {
      len = Number(v.getBigUint64(at + 8));
      head = 16;
    }
    if (len === 0) len = to - at;
    if (len < head) break;
    const kind = String.fromCharCode(...[4, 5, 6, 7].map(i => v.getUint8(at + i)));
    out.push({ kind, at: at + head, end: Math.min(to, at + len) });
    at += len;
  }
  return out;
}
const CODEC = {
  avc1: 'H.264', avc3: 'H.264', hvc1: 'HEVC (H.265)', hev1: 'HEVC (H.265)', dvh1: 'HEVC, Dolby Vision', av01: 'AV1', vp09: 'VP9',
  mp4v: 'MPEG-4', ap4h: 'ProRes', apcn: 'ProRes', apch: 'ProRes', jpeg: 'Motion JPEG', mp4a: 'AAC', alac: 'ALAC', opus: 'Opus', Opus: 'Opus',
  's263': 'H.263', samr: 'AMR', sowt: 'PCM', lpcm: 'PCM', 'ac-3': 'AC-3', 'ec-3': 'E-AC-3',
}; // prettier-ignore
async function mp4(f) {
  const o = { notes: {}, tracks: [], ids: new Set() };
  let moov = null;
  for (let at = 0; at + 8 <= f.size;) {
    const v = new DataView((await bytes(f, at, at + 16)).buffer);
    if (v.byteLength < 8) break;
    const kind = String.fromCharCode(...[4, 5, 6, 7].map(i => v.getUint8(i)));
    let len = v.getUint32(0),
      head = 8;
    if (len === 1 && v.byteLength >= 16) {
      len = Number(v.getBigUint64(8));
      head = 16;
    }
    if (len === 0) len = f.size - at;
    if (len < head) break;
    if (kind === 'ftyp') o.brand = latin(await bytes(f, at + 8, at + 12)).trim();
    if (kind === 'moov') {
      if (at + len > f.size) o.cut = true;
      if (len < 80e6) moov = new DataView(await f.slice(at + head, at + len).arrayBuffer());
    }
    if (kind === 'mdat' && at + len > f.size) o.cut = true;
    if (kind === 'uuid') {
      const id = [...(await bytes(f, at + head, at + head + 4))].map(x => x.toString(16).padStart(2, '0')).join('');
      o.ids.add(id);
      // the block of labels that Adobe's programs add
      if (id === 'be7acfcb' && len < 8e6) o.xmp ||= utf8(await bytes(f, at + head + 16, at + len));
    }
    at += len;
  }
  if (!moov) return o.cut || o.brand ? Object.assign(o, { cut: true }) : null;
  const text = (a, b) => utf8(new Uint8Array(moov.buffer, moov.byteOffset + a, Math.max(0, b - a))),
    time = at => {
      const wide = moov.getUint8(at) === 1,
        s = wide ? Number(moov.getBigUint64(at + 4)) : moov.getUint32(at + 4);
      return s ? EPOCH + s * 1e3 : null;
    },
    note = (k, v) => {
      if (v && !o.notes[k]) o.notes[k] = v;
    };
  /** Notes by name, as Apple and Android write them: a list of names, and a list of values that count into it. */
  const named = meta => {
      // in MOV files this box starts at once, in MP4 files four empty bytes come first
      const skip = boxes(moov, meta.at, meta.end).some(b => b.kind === 'hdlr') ? 0 : 4,
        inner = boxes(moov, meta.at + skip, meta.end),
        keys = inner.find(b => b.kind === 'keys'),
        list = inner.find(b => b.kind === 'ilst'),
        names = [];
      if (keys)
        for (let at = keys.at + 8; at + 8 <= keys.end;) {
          const len = moov.getUint32(at);
          if (len < 8) break;
          names.push(text(at + 8, at + len));
          at += len;
        }
      for (const b of list ? boxes(moov, list.at, list.end) : []) {
        const n = moov.getUint32(b.at - 4),
          name = names[n - 1] || b.kind,
          data = boxes(moov, b.at, b.end).find(x => x.kind === 'data');
        if (!data) continue;
        const type = moov.getUint32(data.at);
        if (type === 1) note(name, text(data.at + 8, data.end));
        else if (type === 2)
          note(
            name,
            new TextDecoder('utf-16be').decode(
              new Uint8Array(moov.buffer, moov.byteOffset + data.at + 8, data.end - data.at - 8),
            ),
          );
        else if (type === 23 && data.end - data.at >= 12) note(name, String(moov.getFloat32(data.at + 8)));
      }
    },
    old = box => {
      // the older way: a box for each note, whose name starts with ©
      for (const b of boxes(moov, box.at, box.end)) {
        if (b.kind === 'meta') named(b);
        else if (b.kind === 'XMP_') o.xmp ||= text(b.at, b.end);
        else if (b.kind[0] === '\u00a9' && b.end - b.at > 4) {
          // the length in front has two bytes, too few for a very long note: then the box itself says where it ends
          const room = b.end - b.at - 4;
          note(b.kind, text(b.at + 4, room > 0xffff ? b.end : Math.min(b.end, b.at + 4 + moov.getUint16(b.at))));
        } else if (b.kind === 'loci' && b.end - b.at > 20) {
          // the place as 3GP phones write it
          let at = b.at + 6;
          while (at < b.end && moov.getUint8(at)) at++;
          at += 2;
          if (at + 8 <= b.end) o.place ||= { lon: moov.getInt32(at) / 65536, lat: moov.getInt32(at + 4) / 65536 };
        }
      }
    };
  for (const b of boxes(moov, 0, moov.byteLength)) {
    if (b.kind === 'mvhd') {
      const wide = moov.getUint8(b.at) === 1,
        at = b.at + (wide ? 20 : 12),
        scale = moov.getUint32(at),
        len = wide ? Number(moov.getBigUint64(at + 4)) : moov.getUint32(at + 4);
      o.made = time(b.at);
      o.seconds = scale ? len / scale : 0;
    }
    if (b.kind === 'udta') old(b);
    if (b.kind === 'meta') named(b);
    if (b.kind !== 'trak') continue;
    const inner = boxes(moov, b.at, b.end),
      in2 = (from, ...path) =>
        path.reduce((x, k) => x && boxes(moov, x.at, x.end).find(y => y.kind === k), { at: from.at, end: from.end }),
      t = {},
      head = inner.find(x => x.kind === 'tkhd');
    for (const u of inner.filter(x => x.kind === 'udta')) old(u);
    if (head) {
      const wide = moov.getUint8(head.at) === 1,
        at = head.at + (wide ? 52 : 40),
        [a, c] = [moov.getInt32(at), moov.getInt32(at + 4)];
      t.w = moov.getUint32(at + 36) / 65536;
      t.k = moov.getUint32(at + 40) / 65536;
      t.turn = (((Math.round((Math.atan2(c, a) * 180) / Math.PI / 90) * 90) % 360) + 360) % 360;
    }
    const kind = in2(b, 'mdia', 'hdlr'),
      times = in2(b, 'mdia', 'mdhd'),
      table = in2(b, 'mdia', 'minf', 'stbl');
    t.kind = kind && latin(new Uint8Array(moov.buffer, moov.byteOffset + kind.at + 8, 4));
    if (kind && kind.end - kind.at > 25) {
      const n = text(kind.at + 24, kind.end).replace(/^[^\p{L}\p{N}]+/u, '');
      if (/[a-z]{3}/i.test(n)) t.by = n.slice(0, 60);
    }
    if (table) {
      const s = in2(table, 'stsd'),
        c = in2(table, 'stts');
      if (s && s.end - s.at > 16) {
        const four = latin(new Uint8Array(moov.buffer, moov.byteOffset + s.at + 12, 4));
        t.codec = CODEC[four] || four.trim();
      }
      if (c && times) {
        const wide = moov.getUint8(times.at) === 1,
          scale = moov.getUint32(times.at + (wide ? 20 : 12)),
          n = moov.getUint32(c.at + 4);
        let count = 0,
          sum = 0;
        for (let i = 0, at = c.at + 8; i < n && at + 8 <= c.end; i++, at += 8) {
          const m = moov.getUint32(at);
          count += m;
          sum += m * moov.getUint32(at + 4);
        }
        t.count = count;
        t.fps = scale && sum ? (count * scale) / sum : 0;
      }
    }
    o.tracks.push(t);
  }
  return o;
}

/* ---- WebM and MKV: numbers of any length stand for the names and the lengths ---- */
async function webm(f) {
  let b = await bytes(f, 0, Math.min(f.size, 4e6)),
    v = new DataView(b.buffer);
  const o = { notes: {}, tracks: [], ids: new Set(), brand: /webm/.test(latin(b.subarray(0, 80))) ? 'webm' : 'matroska' };
  let at = 0;
  const number = keep => {
      let n = 1,
        m = 0x80;
      while (n <= 8 && !(b[at] & m)) {
        n++;
        m >>= 1;
      }
      if (n > 8) throw new Error('damaged');
      let x = keep ? b[at] : b[at] & (m - 1),
        all = !keep && x === m - 1;
      for (let i = 1; i < n; i++) {
        x = x * 256 + b[at + i];
        all &&= b[at + i] === 255;
      }
      at += n;
      return all ? Infinity : x;
    },
    whole = (a, n) => {
      let x = 0;
      for (let i = 0; i < n; i++) x = x * 256 + b[a + i];
      return x;
    },
    TAGS = 0x1254c367,
    INTO = new Set([0x18538067, 0x1549a966, 0x1654ae6b, 0xae, 0xe0, TAGS, 0x7373, 0x67c8, 0x114d9b74, 0x4dbb]);
  let scale = 1e6,
    t = null,
    tag = '',
    start = 0, // of the part that everything else is counted from
    what = 0,
    late = 0; // where the notes stand when they come after the pictures
  const walk = () => {
    while (at < b.length - 2) {
      const id = number(true),
        len = number(false),
        a = at;
      if (id === 0x1f43b675 || id === 0x1c53bb6b) break; // the pictures themselves start here
      if (id === 0xae) o.tracks.push((t = {}));
      if (id === 0x18538067) start = a;
      if (id === TAGS) late = 0;
      if (id === 0x53ab) what = whole(a, len);
      if (id === 0x53ac && what === TAGS) late = start + whole(a, len);
      if (INTO.has(id)) continue;
      if (id === 0x2ad7b1) scale = whole(a, len);
      if (id === 0x4489) o.ticks = len === 4 ? v.getFloat32(a) : v.getFloat64(a);
      if (id === 0x4461) o.made = Date.UTC(2001, 0, 1) + Number(v.getBigInt64(a)) / 1e6;
      if (id === 0x4d80) o.notes.Muxer = utf8(b.subarray(a, a + len));
      if (id === 0x5741) o.notes.Writer = utf8(b.subarray(a, a + len));
      if (id === 0x7ba9) o.notes.Title = utf8(b.subarray(a, a + len));
      if (id === 0x45a3) tag = utf8(b.subarray(a, a + len));
      if (id === 0x4487 && tag) o.notes[tag] ||= utf8(b.subarray(a, a + len));
      if (t && id === 0x83) t.kind = { 1: 'vide', 2: 'soun' }[whole(a, len)];
      if (t && id === 0x86) t.codec = utf8(b.subarray(a, a + len)).replace(/^[VA]_/, '');
      if (t && id === 0xb0) t.w = whole(a, len);
      if (t && id === 0xba) t.k = whole(a, len);
      if (t && id === 0x23e383) t.fps = 1e9 / whole(a, len);
      if (len === Infinity) continue;
      at = a + len;
    }
  };
  try {
    walk();
    if (late) {
      b = await bytes(f, late, Math.min(f.size, late + 4e6));
      v = new DataView(b.buffer);
      at = 0;
      walk();
    }
  } catch {
    /* cut off: what was read before still counts */
  }
  if (o.ticks) o.seconds = (o.ticks * scale) / 1e9;
  return o;
}

/** 1:02:03 or 0:04.5, for a length in seconds. */
export const clock = (s, digits = 0) => {
  // rounded first and split after, so that it never shows 60 seconds
  const t = Math.round(s * 10 ** digits) / 10 ** digits,
    hh = Math.floor(t / 3600),
    mm = Math.floor(t / 60) % 60;
  return `${hh ? hh + ':' + String(mm).padStart(2, '0') : mm}:${(t % 60).toFixed(digits).padStart(digits ? 3 + digits : 2, '0')}`;
};
/**
 * What a video says about itself, or null when it is of a kind that is not read:
 * { seconds, made, w, k, turn, fps, codec, sound, make, model, software, taken, place: { lat, lon, up, near }, cut, handler, ids, raw }.
 * made: when the file says it was made, in ms. taken: the same on the camera's own clock, as it is written in the file.
 * raw: every note as [name in the file, text]. notes: the same with plain names, as aiNotes() in aimarks.js reads them. xmp: the block of labels.
 */
export async function videoInfo(f) {
  const head = await bytes(f, 0, 4),
    o = head[0] === 0x1a && head[1] === 0x45 ? await webm(f) : await mp4(f);
  if (!o) return null;
  const n = o.notes,
    q = k => n['com.apple.quicktime.' + k],
    pic = o.tracks.find(t => t.kind === 'vide'),
    snd = o.tracks.find(t => t.kind === 'soun'),
    where = isoPlace(q('location.ISO6709') || n['\u00a9xyz'] || n['com.android.location'] || n.LOCATION || n.location),
    near = parseFloat(q('location.accuracy.horizontal')),
    side = pic?.turn % 180 === 90;
  return {
    brand: o.brand,
    seconds: o.seconds || 0,
    made: o.made > Date.UTC(1990, 0, 1) ? o.made : null,
    w: side ? pic.k : pic?.w,
    k: side ? pic.w : pic?.k,
    turn: pic?.turn || 0,
    fps: pic?.fps || 0,
    codec: pic?.codec,
    sound: snd && (snd.codec || 'yes'),
    make: q('make') || n['\u00a9mak'] || n['com.android.manufacturer'],
    model: q('model') || n['\u00a9mod'] || n['com.android.model'],
    software: q('software') || n['\u00a9too'] || n['\u00a9swr'] || n['com.apple.quicktime.encoder'] || n.Writer || n.ENCODER,
    android: n['com.android.version'],
    title: n['\u00a9nam'] || n.Title || q('title'),
    author: n['\u00a9ART'] || q('author') || q('artist'),
    text: ['\u00a9cmt', '\u00a9des', 'desc', 'comment', 'description', 'COMMENT', 'DESCRIPTION']
      .map(k => n[k] || q(k))
      .find(Boolean),
    taken: q('creationdate') || n['\u00a9day'],
    place: where || o.place ? { ...(where || o.place), near: near > 0 ? near : null } : null,
    cut: !!o.cut,
    handler: pic?.by,
    ids: o.ids,
    raw: Object.entries(n),
    notes: Object.entries(n).map(([k, v]) => [PLAIN[k] || k.replace(/^com\.apple\.quicktime\./, ''), v]),
    xmp: o.xmp || '',
  };
}
const PLAIN = {
  '\u00a9cmt': 'comment',
  '\u00a9des': 'description',
  desc: 'description',
  '\u00a9nam': 'title',
  '\u00a9ART': 'artist',
  '\u00a9too': 'software',
  '\u00a9swr': 'software',
};

/**
 * The video with buttons that go picture by picture. fps: pictures a second, as the file says. still(file, seconds): called with
 * a picture of the moment shown. Gives { el, stop }.
 */
export function player(f, { fps, still }) {
  const url = URL.createObjectURL(f),
    step = 1 / (fps > 1 && fps < 500 ? fps : 25),
    v = h('video', {
      src: url,
      controls: true,
      playsinline: true,
      preload: 'auto',
      class: 'evpic',
      'aria-label': `Video ${f.name}`,
    }),
    at = h('span', { class: 'mono' }, '0:00.000'),
    said = h('p', { class: 'fine', role: 'status' });
  let seen = 0; // the time of the picture on screen, which is more exact than that of the player
  const tell = () => (at.textContent = clock(seen, 3)),
    watch = () =>
      v.requestVideoFrameCallback?.((_, m) => {
        seen = m.mediaTime;
        tell();
        watch();
      }),
    go = n => {
      v.pause();
      // the middle of a picture's time, so that rounding cannot give its neighbour
      const now = Math.round(seen / step) + n;
      v.currentTime = Math.max(0, Math.min((v.duration || 1e9) - step / 4, (now + 0.5) * step));
    },
    jump = s => {
      v.pause();
      v.currentTime = Math.max(0, Math.min(v.duration || 1e9, v.currentTime + s));
    },
    b = (label, name, f2) => btn(label, f2, 'sm', { 'aria-label': name, title: name });
  if (!v.requestVideoFrameCallback)
    v.ontimeupdate = v.onseeked = () => {
      seen = v.currentTime;
      tell();
    };
  watch();
  const take = async () => {
    if (v.readyState < 2) return set(said, 'The video is still loading. Try again in a moment.');
    v.pause();
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    const p = await new Promise(r => c.toBlob(r, 'image/png'));
    if (!p) return set(said, 'This picture could not be taken from the video.');
    const name = `${f.name.replace(/\.[^.]+$/, '')} at ${clock(seen, 3).replace(/:/g, '-')}.png`;
    still(new File([p], name, { type: 'image/png' }), seen);
  };
  const row = h(
    'div',
    { class: 'row vstep' },
    b('−1 s', 'One second back', () => jump(-1)),
    b('‹ Picture', 'One picture back', () => go(-1)),
    at,
    b('Picture ›', 'One picture on', () => go(1)),
    b('+1 s', 'One second on', () => jump(1)),
    btn('Take this picture', take, 'sm hot', { title: 'Look into the picture shown now, keep it or search for it' }),
  );
  const el = h('figure', { class: 'vbox' }, v, row, said);
  v.onerror = () => {
    v.remove();
    row.remove();
    set(said, 'This browser cannot play this video. What the file says about itself is read all the same.');
  };
  return {
    el,
    stop: () => {
      v.pause();
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
    },
    /** For the still: how many pictures a second were counted. */
    info: `${plural(Math.round((1 / step) * 100) / 100, 'picture')} a second`,
  };
}
