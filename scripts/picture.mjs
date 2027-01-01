// Tells a picture of a camera from a sign that somebody has drawn ("This image is currently unavailable"). Signs often carry the
// name of the camera and the time, so that no two files are equal; but they are made of large areas of one exact colour, which the
// picture of a real camera never has. For that only the average of every 8 x 8 points is needed, and a JPEG file holds just that.
import { constants, inflateSync } from 'node:zlib';

/**
 * The codes of a JPEG file, which begin at `at`: the last code of every length, and how far it is from a code of that length to its
 * value in the file. Gives [codes, where they end].
 */
function codes(b, at) {
  const last = new Int32Array(17).fill(-1),
    to = new Int32Array(17);
  let code = 0,
    i = at + 16;
  for (let n = 1; n <= 16; n++, code *= 2) {
    const many = b[at + n - 1];
    to[n] = i - code;
    i += many;
    code += many;
    if (many) last[n] = code - 1;
  }
  return [{ last, to }, i];
}
/**
 * Reads a JPEG file or only its start: { wide, high, grey, blue, red, plain }, for every 8 x 8 points, row by row, the average grey (0
 * black to 255 white, NaN where the file ends before), how far the colour leans to blue and to red (0 is none), and 1 where all
 * of these points are the same. null if it cannot be read.
 */
export function squares(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const step = [],
    first = [],
    rest = [];
  let frame,
    every = 0;
  for (let i = 2; i + 4 <= b.length;) {
    if (b[i] !== 0xff) return null;
    const kind = b[i + 1];
    if (kind === 0xff) {
      i++;
      continue;
    }
    let j = i + 4;
    i += 2 + b.readUInt16BE(i + 2);
    if (i > b.length) return null;
    if (kind === 0xdb) for (; j < i; j += b[j] >> 4 ? 129 : 65) step[b[j] & 15] = b[j] >> 4 ? b.readUInt16BE(j + 1) : b[j + 1];
    else if (kind === 0xc4)
      while (j < i) {
        const to = b[j] >> 4 ? rest : first,
          n = b[j] & 15;
        [to[n], j] = codes(b, j + 1);
      }
    else if (kind === 0xdd) every = b.readUInt16BE(j);
    else if (kind >= 0xc0 && kind <= 0xc2)
      frame = {
        high: b.readUInt16BE(j + 1),
        wide: b.readUInt16BE(j + 3),
        slow: kind === 0xc2, // a picture that gets sharper while it loads: its first part holds the averages only
        parts: Array.from({ length: b[j + 5] }, (_, k) => {
          const [id, size, q] = b.subarray(j + 6 + k * 3);
          return { id, across: size >> 4, down: size & 15, q };
        }),
      };
    else if (kind === 0xda) {
      const parts = Array.from({ length: b[j] }, (_, k) => {
        const [id, t] = b.subarray(j + 1 + k * 2);
        const p = frame?.parts.find(x => x.id === id);
        return { ...p, step: step[p?.q], first: first[t >> 4], rest: rest[t & 15], last: 0 };
      });
      if (!frame || parts.some(p => !p.step || !p.first || !(p.rest || frame.slow)) || parts[0].id !== frame.parts[0].id)
        return null;
      return drawing(b, i, frame, parts, every, 1 << (b[j + 3 + b[j] * 2] & 15));
    }
  }
  return null;
}
const END = Symbol('the file ends here');
function drawing(b, i, frame, parts, every, times) {
  // a drawing of one colour part alone is stored square by square
  if (parts.length === 1) parts[0].across = parts[0].down = 1;
  const most = k => Math.max(...parts.map(p => p[k])),
    { across, down } = parts[0],
    columns = Math.ceil(frame.wide / (8 * most('across'))),
    rows = Math.ceil(frame.high / (8 * most('down'))),
    wide = Math.ceil((frame.wide * across) / most('across') / 8),
    high = Math.ceil((frame.high * down) / most('down') / 8);
  if (!(wide * high < 1e6)) return null; // broken, or far larger than any camera's
  const out = {
    wide,
    high,
    grey: new Float32Array(wide * high).fill(NaN),
    blue: new Float32Array(wide * high),
    red: new Float32Array(wide * high),
    plain: new Uint8Array(wide * high),
  };
  let bits = 0,
    left = 0;
  const bit = () => {
      if (!left) {
        bits = b[i++];
        // 255 stands in the drawing only with a 0 behind it, else it begins something else
        if (bits === undefined || (bits === 0xff && b[i++] !== 0)) throw END;
        left = 8;
      }
      return (bits >> --left) & 1;
    },
    value = ({ last, to }) => {
      for (let n = 1, c = bit(); n <= 16; n++, c = (c << 1) | bit()) if (c <= last[n]) return b[to[n] + c];
      throw END;
    },
    number = n => {
      let v = 0;
      for (let k = n; k--;) v = (v << 1) | bit();
      return n && v < 1 << (n - 1) ? v - (1 << n) + 1 : v;
    },
    /** One square: its average, and whether that is all there is in it. */
    square = p => {
      p.last += number(value(p.first));
      let plain = 1;
      for (let k = 1; !frame.slow && k < 64; k++) {
        const v = value(p.rest);
        if (v & 15) {
          plain = 0;
          number(v & 15);
        } else if (v !== 0xf0) break;
        k += v >> 4;
      }
      return [(p.last * times * p.step) / 8, plain];
    };
  try {
    for (let m = 0; m < columns * rows; m++) {
      if (every && m && m % every === 0) {
        // the count begins anew here
        left = 0;
        if (b[i] !== 0xff || b[i + 1] >> 3 !== 0x1a) throw END;
        i += 2;
        for (const p of parts) p.last = 0;
      }
      const here = [];
      for (const [n, p] of parts.entries())
        for (let k = 0; k < p.across * p.down; k++) {
          const [v, plain] = square(p),
            x = (m % columns) * across + (k % p.across),
            y = Math.floor(m / columns) * down + Math.floor(k / p.across),
            at = y * wide + x;
          if (n) for (const a of here) out[n === 1 ? 'blue' : 'red'][a] = v;
          else if (x < wide && y < high) {
            here.push(at);
            out.grey[at] = Math.min(255, Math.max(0, 128 + v));
            out.plain[at] = plain;
          }
        }
    }
  } catch (e) {
    if (e !== END) throw e;
  }
  return out;
}

/**
 * What a picture is made of, as shares from 0 to 1 of the part that could be read: `done` how much that is; `one` the most common exact
 * colour, whose grey is `tone` and whose colour is `tint` (0 is grey, above 60 is strong), and `other` all that differs clearly
 * from it; `black`; `white` in the emptier half of upper and lower half, `pale` the same but not as strict (a bright sky is white
 * above only); and `glare`, whether the white is one round spot that fades out, as when the lights of a car blind a camera at night.
 */
export function makeup({ wide, high, grey, blue, red, plain }) {
  const half = (high >> 1) * wide,
    count = new Map(),
    n = [0, 0],
    white = [0, 0],
    pale = [0, 0];
  let black = 0,
    top = [0, 0];
  for (let i = 0; i < grey.length; i++) {
    const v = grey[i],
      h = +(i >= half);
    if (Number.isNaN(v)) continue;
    n[h]++;
    if (v >= 250) white[h]++;
    if (v >= 240) pale[h]++;
    if (v <= 24) black++;
    if (!plain[i]) continue;
    const key = Math.round(v) * 1e6 + Math.round(blue[i] + 300) * 1e3 + Math.round(red[i] + 300),
      c = (count.get(key) || 0) + 1;
    count.set(key, c);
    if (c > top[0]) top = [c, i];
  }
  const all = n[0] + n[1],
    i = top[1],
    tone = grey[i],
    less = a => Math.min(...a.map((x, h) => (n[h] ? x / n[h] : 1)));
  let other = 0,
    rim = 0,
    soft = 0;
  for (let k = 0; k < grey.length; k++) {
    if (Math.abs(grey[k] - tone) > 25) other++;
    // what lies right beside the white
    if (!(grey[k] < 250)) continue;
    const beside = [k % wide ? k - 1 : -1, (k + 1) % wide ? k + 1 : -1, k - wide, k + wide];
    if (!beside.some(x => grey[x] >= 250)) continue;
    rim++;
    if (grey[k] > 225) soft++;
  }
  return {
    done: all / grey.length,
    one: top[0] / all,
    tone,
    tint: Math.max(Math.abs(blue[i]), Math.abs(red[i])),
    other: other / all,
    black: black / all,
    white: less(white),
    pale: less(pale),
    glare: soft > rim / 2 && rim < 0.07 * all,
  };
}
/** Whether the start of a picture is so even that the whole of it should be looked at. */
export const doubtful = m => m.one > 0.25 || m.pale > 0.2 || m.black > 0.6;
/**
 * Whether a whole picture shows nothing. Measured on all 22,200 pictures of 1 January 2027 and on 1,500 that were taken by day: signs
 * are white to 20 % or more in both halves, real pictures to 14 % at most, with snow too. On grey or yellow ground a sign has 72 % or
 * more of one colour, a real picture 66 % at most (Hong Kong covers all that lies beside the road with one grey); a picture of nothing
 * but fog has no letters. Blue and green fill the screen when a signal is lost. Black only counts by day, because a good camera may
 * see nothing at night.
 */
export const empty = (m, day) =>
  m.done > 0.95 &&
  (m.white > 0.18 ||
    m.pale > 0.28 ||
    (m.one > 0.71 && m.tone > 40 && m.other > 0.003) ||
    (m.one > 0.4 && m.tint > 60) ||
    (day && (m.black > 0.85 || (m.one > 0.55 && m.tone < 25))));

/** The size in points of a PNG or GIF file. */
function points(b) {
  const four = b.toString('latin1', 0, 4);
  if (b.length > 24 && four === '\x89PNG') return b.readUInt32BE(16) * b.readUInt32BE(20);
  return b.length > 10 && four === 'GIF8' ? b.readUInt16LE(6) * b.readUInt16LE(8) : 0;
}
/** How much of a PNG file is black, from 0 to 1; what cannot be read is not. */
export function blackness(b) {
  const [wide, high] = [b.readUInt32BE(16), b.readUInt32BE(20)],
    [depth, kind, , , laced] = b.subarray(24, 29),
    n = { 0: 1, 2: 3, 4: 2, 6: 4 }[kind], // bytes for each point
    long = wide * n,
    parts = [];
  if (depth !== 8 || !n || laced || wide * high > 1e7) return 0;
  for (let i = 8; i + 8 < b.length; i += 12 + b.readUInt32BE(i))
    if (b.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(b.subarray(i + 8, i + 8 + b.readUInt32BE(i)));
  let data,
    black = 0,
    above = new Uint8Array(long);
  try {
    data = inflateSync(Buffer.concat(parts), { finishFlush: constants.Z_SYNC_FLUSH });
  } catch {
    return 0;
  }
  // every row holds how far its bytes are from those on the left, above, or both
  for (let at = 0; at + long < data.length; at += long + 1) {
    const how = data[at],
      row = data.subarray(at + 1, at + 1 + long);
    for (let x = 0; x < long; x++) {
      const left = x < n ? 0 : row[x - n],
        up = above[x],
        corner = x < n ? 0 : above[x - n],
        [a, c, d] = [up - corner, left - corner, left + up - 2 * corner].map(Math.abs),
        near = a <= c && a <= d ? left : c <= d ? up : corner;
      row[x] += [0, left, up, (left + up) >> 1, near][how];
      if (x % n === (n > 2 ? 1 : 0) && row[x] <= 24) black++;
    }
    above = row;
  }
  return black / (wide * high);
}
/**
 * PNG and GIF files store areas of one colour in almost no room: a real picture needs at least three times as much as a sign. Only a
 * black night takes as little, but still more than letters on even ground.
 */
export const drawn = (b, size, day = true) => {
  const room = size / points(b);
  return room > 0 && room < 0.1 && (day || room < 0.03 || b[0] !== 0x89 || blackness(b) < 0.6);
};
