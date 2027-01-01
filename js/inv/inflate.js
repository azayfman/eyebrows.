// Unpacks compressed data out of a file, and stops when it grows too large: a few kilobytes can hold gigabytes of nothing.

const PART = 16e6;
/**
 * The unpacked data as a Blob, or null when there is more than `most` bytes of it. how: 'deflate', 'deflate-raw' or 'gzip'. Throws
 * when the data is damaged.
 */
export async function inflate(blob, how, most) {
  const r = blob.stream().pipeThrough(new DecompressionStream(how)).getReader(),
    done = [];
  let part = [],
    held = 0,
    all = 0;
  for (let x; !(x = await r.read()).done;) {
    all += x.value.length;
    if (all > most) {
      r.cancel().catch(() => {});
      return null;
    }
    part.push(x.value);
    if ((held += x.value.length) < PART) continue;
    done.push(new Blob(part)); // browsers keep large ones on the disk
    part = [];
    held = 0;
  }
  return new Blob([...done, ...part]);
}
