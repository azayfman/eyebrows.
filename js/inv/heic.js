// Opens iPhone photos (HEIC) in browsers that cannot do it themselves. The decoder is large, so it is fetched only when such a
// photo is chosen, and it stops when it has had nothing to do for a while, because it keeps the memory it once needed.
let worker = null,
  jobs = 0,
  rest;
const waiting = new Map();
function start() {
  if (worker) return worker;
  worker = new Worker(new URL('./heicworker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { id, img, error } }) => {
    const w = waiting.get(id);
    waiting.delete(id);
    if (error) w?.no(new Error(error));
    else w?.ok(img);
    if (!waiting.size) rest = setTimeout(stop, 20000);
  };
  worker.onerror = () => {
    for (const w of waiting.values()) w.no(new Error('The decoder could not be loaded'));
    stop();
  };
  return worker;
}
function stop() {
  worker?.terminate();
  worker = null;
  waiting.clear();
}
/** The photo as an ImageBitmap. Throws when the file is damaged or the decoder does not arrive. */
export function decodeHeic(file) {
  clearTimeout(rest);
  return new Promise((ok, no) => {
    const id = ++jobs;
    waiting.set(id, { ok, no });
    start().postMessage({ id, file });
  });
}
