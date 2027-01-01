// Reads text and codes in a picture, away from the page, because it takes seconds. Used by letters.js only.
const own = f =>
    fetch(new URL('../../vendor/' + f, import.meta.url)).then(r =>
      r.ok ? r.arrayBuffer() : Promise.reject(new Error('The reader could not be loaded. Check the connection and try again.')),
    ),
  unpack = async b =>
    new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
  /** Keeps what was made once, and tries again after it failed. */
  once = make => {
    let was;
    return () =>
      (was ??= make().catch(() => {
        was = null;
        throw new Error('The reader could not be loaded. Check the connection and try again.');
      }));
  };
let tell = () => {}; // how far it is, in percent

/* ---- text ---- */
const tesseract = once(async () => {
    const [{ default: make }, wasm] = await Promise.all([import('../../vendor/tesseract.mjs'), own('tesseract.wasm.gz')]);
    return make({ wasmBinary: await unpack(wasm), print() {}, printErr() {}, TesseractProgress: n => tell(n) });
  }),
  known = new Set(); // what it has learned to read
/** lang: { code, url, sha256 }. English comes with the app, the others only when they are asked for. */
async function learn(M, { code, url, sha256 }) {
  if (known.has(code)) return;
  let b;
  if (!url) b = await own(`tesseract-${code}.gz`);
  else {
    const r = await fetch(url).catch(() => null);
    if (!r?.ok) throw new Error('The letters of this writing could not be fetched. Check the connection and try again.');
    b = await r.arrayBuffer();
    // nothing but the very file that was looked at when this was written
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
    if (hash !== sha256)
      throw new Error('The file with the letters of this writing is not the one that was expected, so it is not used.');
  }
  M.FS.writeFile(code + '.traineddata', await unpack(b));
  known.add(code);
}
/** The words that were found: [{ line, text, sure }]. */
const wordsOf = tsv =>
  tsv
    .split('\n')
    .map(l => l.split('\t'))
    .filter(x => x[0] === '5' && x[11]?.trim())
    .map(x => ({ line: x.slice(1, 5).join(), text: x[11].trim(), sure: +x[10] }));
/** How much was read, in letters. A sign of Chinese or Japanese says as much as three of ours. */
const much = w => w.text.replace(/[^\p{L}\p{N}]/gu, '').replace(/[\u3040-\u30ff\u3400-\u9fff]/g, '$&..').length;
/** The edge of a sign looks like a line or a bracket at the start or the end. */
const EDGE = /^[|_~=\\/\u2014\u2013\-.,:;'`"\u00ab\u00bb\u2039\u203a<>{}[\]*^\u00b0]+$/;
const trimmed = l => {
  const real = l.map(w => !EDGE.test(w.text)),
    a = real.indexOf(true);
  return a < 0 ? [] : l.slice(a, real.lastIndexOf(true) + 1);
};
/**
 * pictures: [{ w, h, grey }]: the same part in several sizes, because letters are read best at a certain height. whole: nobody has
 * marked where the text is, so what is not sure is left out: leaves and bricks look like letters too. Gives { text, sure }.
 */
async function text({ pictures, langs, whole }) {
  const M = await tesseract();
  for (const l of langs) await learn(M, l);
  const ways = pictures.flatMap(p => (whole ? [3, 11] : [6, 11]).map(mode => [p, mode])), // a page, or a block, or single words
    least = whole ? 65 : 30;
  let best = null;
  for (const [i, [p, mode]] of ways.entries()) {
    tell = n => postMessage({ step: Math.round(((i + n / 100) / ways.length) * 100) });
    const api = new M.TessBaseAPI();
    try {
      // 1: the newer way of reading, the only one in this build
      if (api.Init(null, langs.map(l => l.code).join('+'), 1)) throw new Error('The reader could not be started.');
      api.SetVariable('tessedit_pageseg_mode', String(mode));
      const head = new TextEncoder().encode(`P5\n${p.w} ${p.h}\n255\n`),
        file = new Uint8Array(head.length + p.grey.length);
      file.set(head);
      file.set(p.grey, head.length);
      M.FS.writeFile('/input', file);
      api.SetImageFile(1, 0);
      if (api.Recognize(null)) continue;
      const l = wordsOf(api.GetTSVText(0)).filter(w => w.sure >= least && (much(w) || w.sure > 85) && (!whole || much(w) > 2)),
        n = l.reduce((s, w) => s + much(w), 0),
        sure = n ? l.reduce((s, w) => s + w.sure * much(w), 0) / n : 0,
        score = l.reduce((s, w) => s + (w.sure - 50) * much(w), 0);
      if (n && (!best || score > best.score)) best = { score, sure, l };
    } finally {
      api.End();
      M.destroy(api);
    }
  }
  if (!best) return { text: '', sure: 0 };
  const lines = new Map();
  for (const w of best.l) lines.set(w.line, [...(lines.get(w.line) || []), w]);
  return {
    text: [...lines.values()]
      .map(trimmed)
      .filter(l => l.length)
      .map(l =>
        l
          .map(w => w.text)
          .join(' ')
          .replace(/(?<=[\u3040-\u30ff\u3400-\u9fff]) (?=[\u3040-\u30ff\u3400-\u9fff])/g, ''),
      ) // written without gaps
      .join('\n'),
    sure: Math.round(best.sure),
  };
}

/* ---- QR codes and barcodes ---- */
const zxing = once(async () => {
  const [{ prepareZXingModule, readBarcodes }, wasmBinary] = await Promise.all([
    import('../../vendor/zxing.mjs'),
    own('zxing.wasm'),
  ]);
  await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
  return readBarcodes;
});
async function codes({ dots }) {
  const read = await zxing(),
    l = await read(dots, { tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 12 });
  return l.filter(x => x.isValid && x.text).map(x => ({ text: x.text, form: x.format }));
}

let last = Promise.resolve(); // one after the other: each needs much memory
onmessage = ({ data: { id, what, ...job } }) => {
  last = last.then(async () => {
    try {
      postMessage({ id, answer: await (what === 'text' ? text : codes)(job) });
    } catch (e) {
      postMessage({ id, error: e?.message || 'It could not be read.' });
    }
  });
};
