// The numbers of stars in the Henry Draper Catalogue (HD) and the Bright Star Catalogue (HR), out of core/stars-numbers.bin.gz. Written by
// scripts/universe/stars-numbers.mjs, which tells how it is packed. Only fetched when somebody opens the search.
export const BLOCK = 256,
  MID = 32768;

/** From the file: { hd(number), hr(number) } -> the numbers of Hipparcos of the stars that are called so. Two stars can share one. */
export function numbers(file) {
  const b = new Uint8Array(file),
    from = 4 + new DataView(file).getUint32(0, true),
    { n, base, more, hr } = JSON.parse(new TextDecoder().decode(b.subarray(4, from))),
    hd = new Uint32Array(n + 1); // by the number of Hipparcos
  let low = from + n,
    mid = 0,
    hip = 0;
  for (let i = 0; i < n; i++) {
    if (i % BLOCK === 0) mid += base[i / BLOCK];
    if (b[from + i]) hd[i + 1] = b[from + i] * 256 + b[low++] - MID + mid + 2 * (i % BLOCK);
  }
  more[0].forEach((step, i) => (hd[(hip += step)] = more[1][i]));
  const find = v => {
    const out = [];
    if (v) for (let i = hd.indexOf(v); i > 0; i = hd.indexOf(v, i + 1)) out.push(i);
    return out;
  };
  return {
    hd: find,
    hr: v => {
      if (!hr[v - 1]) return [];
      let sum = 0;
      for (let i = 0; i < v; i++) sum += hr[i];
      return find(sum);
    },
  };
}
