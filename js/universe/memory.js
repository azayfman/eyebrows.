// Counts how much lies on the graphics chip. A browser does not tell, and a phone closes a page that takes too much.
// The calls that make room or give it back are counted in one place, so no part has to report what it holds.
const BYTES = new Map([
    // a dot takes so many bytes in each format that is used here
    [0x8229, 1], // R8
    [0x822b, 2], // RG8
    [0x822d, 2], // R16F
    [0x822f, 4], // RG16F
    [0x822e, 4], // R32F
    [0x8230, 8], // RG32F
    [0x881a, 8], // RGBA16F
    [0x8814, 16], // RGBA32F
    [0x81a5, 2], // DEPTH16
    [0x8cad, 5], // DEPTH32F_STENCIL8
    [0x1903, 1], // RED
    [0x8227, 2], // RG
  ]),
  CUBE = 0x8513,
  side = t => (t >= 0x8515 && t <= 0x851a ? CUBE : t);

/** most: bytes that may stay. Gives { now, most, tight }. tight: whatever is not looked at should go. */
export function memory(gl, most) {
  const sizes = new Map(), // textures, buffers and picture buffers: bytes
    bound = {},
    whole = new WeakSet(); // textures whose smaller copies are counted
  let now = 0,
    unit = 0;
  const set = (x, n) => {
      if (!x) return;
      now += n - (sizes.get(x) || 0);
      if (n) sizes.set(x, n);
      else sizes.delete(x);
    },
    dot = f => BYTES.get(f) || 4,
    /** Runs f with the arguments of a call before the call itself. */
    note = (name, f) => {
      const own = gl[name];
      gl[name] = (...a) => {
        f(...a);
        return own.apply(gl, a);
      };
    };
  note('activeTexture', u => (unit = u));
  note('bindTexture', (t, x) => (bound[unit + side(t)] = x));
  note('bindBuffer', (t, x) => (bound[t] = x));
  note('bindRenderbuffer', (t, x) => (bound[t] = x));
  // with its smaller copies a picture takes a third more, a box a seventh
  const BOX = 0x806f,
    picture = (t, bytes, copies) => {
      const x = bound[unit + side(t)];
      set(x, bytes * (side(t) === CUBE ? 6 : 1) * (copies ? (t === BOX ? 8 / 7 : 4 / 3) : 1));
      if (x) copies ? whole.add(x) : whole.delete(x);
    };
  note('texStorage2D', (t, levels, f, w, h) => picture(t, w * h * dot(f), levels > 1));
  note('texStorage3D', (t, levels, f, w, h, d) => picture(t, w * h * d * dot(f), levels > 1));
  note('texImage2D', (t, level, f, w, h, from) => {
    if (level) return;
    if (from?.width) [w, h] = [from.width, from.height]; // the short form, with a picture
    picture(t, w * h * dot(f));
  });
  note('texImage3D', (t, level, f, w, h, d) => level || picture(t, w * h * d * dot(f)));
  note('generateMipmap', t => {
    const x = bound[unit + side(t)];
    if (!sizes.has(x) || whole.has(x)) return;
    set(x, sizes.get(x) * (t === BOX ? 8 / 7 : 4 / 3));
    whole.add(x);
  });
  note('bufferData', (t, x) => set(bound[t], typeof x === 'number' ? x : x?.byteLength || 0));
  note('renderbufferStorage', (t, f, w, h) => set(bound[t], w * h * dot(f)));
  note('renderbufferStorageMultisample', (t, n, f, w, h) => set(bound[t], Math.max(1, n) * w * h * dot(f)));
  for (const name of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) note(name, x => set(x, 0));
  return {
    most,
    get now() {
      return now;
    },
    get tight() {
      return now > most;
    },
  };
}
