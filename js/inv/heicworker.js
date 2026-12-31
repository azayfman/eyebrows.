// Turns an iPhone photo (HEIC) into plain dots, away from the page, because a large one takes seconds. Used by heic.js only.
import libheif from '../../vendor/libheif.mjs';

const ready = fetch(new URL('../../vendor/libheif.wasm', import.meta.url))
  .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('The decoder could not be loaded'))))
  .then(wasmBinary => libheif({ wasmBinary }));

async function decode(file) {
  const lib = await ready,
    all = new lib.HeifDecoder().decode(new Uint8Array(await file.arrayBuffer())),
    main = all.find(x => x.is_primary()) || all[0];
  if (!main) throw new Error('damaged');
  try {
    const w = main.get_width(),
      k = main.get_height(),
      dots = new ImageData(w, k);
    // it turns the picture the right way up by itself
    await new Promise((ok, no) => main.display(dots, d => (d ? ok() : no(new Error('damaged')))));
    return await createImageBitmap(dots);
  } finally {
    all.forEach(x => x.free());
  }
}
let last = Promise.resolve(); // one after the other: each needs much memory
onmessage = ({ data: { id, file } }) => {
  last = last.then(async () => {
    try {
      const img = await decode(file);
      postMessage({ id, img }, [img]);
    } catch (e) {
      postMessage({ id, error: e?.message || 'damaged' });
    }
  });
};
