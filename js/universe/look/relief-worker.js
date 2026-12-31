// Unpacks a map of heights (see docs/universe/planets.md) and works out how steep the ground is, away from the picture's own thread.
self.onmessage = async ({ data: { url, w, h, step, r, reach } }) => {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const b = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
      n = w * h,
      v = new Int16Array(n);
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const z = b[i] | (b[i + n] << 8),
          up = y ? v[i - w] : 0,
          left = x ? v[i - 1] : up;
        v[i] = (z >>> 1) ^ -(z & 1);
        v[i] += ((y ? left + up : left + left) >> 1) | 0;
      }
    // slopes to the east and to the north as square roots, so that gentle ground keeps its fine steps in 8 bits
    const s = new Uint8Array(n * 2),
      dy = (Math.PI * r * 1000) / h,
      code = t => {
        t = Math.max(-1, Math.min(1, t / reach));
        return Math.round((Math.sign(t) * Math.sqrt(Math.abs(t)) * 0.5 + 0.5) * 255);
      };
    for (let y = 0, i = 0; y < h; y++) {
      const c = Math.max(0.02, Math.cos((0.5 - (y + 0.5) / h) * Math.PI)),
        a = y ? -w : 0,
        d = y < h - 1 ? w : 0,
        kx = step / (2 * dy * c),
        ky = step / (((d ? 1 : 0) + (a ? 1 : 0)) * dy);
      for (let x = 0; x < w; x++, i++) {
        s[i * 2] = code((v[x < w - 1 ? i + 1 : i + 1 - w] - v[x ? i - 1 : i - 1 + w]) * kx);
        s[i * 2 + 1] = code((v[i + a] - v[i + d]) * ky);
      }
    }
    self.postMessage({ v, s }, [v.buffer, s.buffer]);
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
