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
/* ---- lines that lean ---- */
/**
 * How many degrees the lines rise to the right, at most 40: seen along them, the light and dark edges of letters and of the sign itself
 * lie on top of each other.
 */
function leaning({ w, h, grey }) {
  const k = Math.max(1, Math.ceil(Math.max(w, h) / 400)),
    W = Math.floor(w / k),
    H = Math.floor(h / k),
    small = new Float32Array(W * H),
    edges = [];
  for (let y = 0; y < H * k; y++)
    for (let x = 0; x < W * k; x++) small[Math.floor(y / k) * W + Math.floor(x / k)] += grey[y * w + x] / k / k;
  for (let y = 1; y < H; y++)
    for (let x = 0; x < W; x++) {
      const e = small[y * W + x] - small[(y - 1) * W + x];
      if (Math.abs(e) > 20) edges.push([x, y, e]);
    }
  let best = 0,
    most = 0;
  for (let deg = -40; deg <= 40; deg++) {
    const sin = Math.sin((deg * Math.PI) / 180),
      cos = Math.cos((deg * Math.PI) / 180),
      rows = new Float64Array(2 * W + H + 2);
    for (const [x, y, e] of edges) rows[Math.round(y * cos + x * sin + W)] += e;
    const sharp = rows.reduce((a, b) => a + b * b, 0) * (1 - Math.abs(deg) / 400); // upright when it makes no difference
    if (sharp > most) [best, most] = [deg, sharp];
  }
  return best;
}
/** The picture turned to the right by some degrees, with the grey of its edge round it. */
function turned({ w, h, grey }, deg) {
  const sin = Math.sin((deg * Math.PI) / 180),
    cos = Math.cos((deg * Math.PI) / 180),
    W = Math.ceil(w * cos + h * Math.abs(sin)),
    H = Math.ceil(h * cos + w * Math.abs(sin)),
    rim = [];
  for (let x = 0; x < w; x += 3) rim.push(grey[x], grey[(h - 1) * w + x]);
  for (let y = 0; y < h; y += 3) rim.push(grey[y * w], grey[y * w + w - 1]);
  const out = new Uint8Array(W * H).fill(rim.sort((a, b) => a - b)[rim.length >> 1]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = x - W / 2,
        dy = y - H / 2,
        u = dx * cos + dy * sin + w / 2,
        v = dy * cos - dx * sin + h / 2,
        a = Math.floor(u),
        b = Math.floor(v);
      if (a < 0 || b < 0 || a >= w - 1 || b >= h - 1) continue;
      const i = b * w + a,
        s = u - a,
        t = v - b;
      out[y * W + x] = (grey[i] * (1 - s) + grey[i + 1] * s) * (1 - t) + (grey[i + w] * (1 - s) + grey[i + w + 1] * s) * t;
    }
  return { w: W, h: H, grey: out };
}
/** Letters and numbers only, to compare what two tries have read. */
const bare = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/**
 * pictures: [{ w, h, grey }]: the same part in several sizes, because letters are read best at a certain height. whole: nobody has
 * marked where the text is, so what is not sure is left out: leaves and bricks look like letters too. Gives { text, sure, turn: by how
 * many degrees it was turned for that, missed: words that only another try has read }.
 */
async function text({ pictures, langs, whole }) {
  const M = await tesseract();
  for (const l of langs) await learn(M, l);
  const modes = whole ? [3, 11] : [6, 11], // a page, or a block, or single words
    least = whole ? 65 : 30,
    tries = [];
  let best = null,
    done = 0,
    all = pictures.length * modes.length;
  const look = (p, mode, turn = 0) => {
    tell = n => postMessage({ step: Math.min(99, Math.round(((done + n / 100) / all) * 100)) });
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
      if (api.Recognize(null)) return;
      const l = wordsOf(api.GetTSVText(0)).filter(w => w.sure >= least && (much(w) || w.sure > 85) && (!whole || much(w) > 2)),
        n = l.reduce((s, w) => s + much(w), 0),
        sure = n ? l.reduce((s, w) => s + w.sure * much(w), 0) / n : 0,
        // level lines are read without gaps, so they count more when it is close
        score = l.reduce((s, w) => s + (w.sure - 50) * much(w), 0) * (turn ? 1.15 : 1);
      if (!n) return;
      tries.push(l);
      if (!best || score > best.score) best = { score, sure, l, p, mode, turn };
    } finally {
      done++;
      api.End();
      M.destroy(api);
    }
  };
  // the lines of a sign may lean, and the reader wants them level
  const lean = leaning(pictures[0]),
    far = Math.abs(lean) > 1;
  if (far) all *= 2;
  for (const p of pictures) for (const mode of modes) look(p, mode);
  if (far) for (const p of pictures) for (const mode of modes) look(turned(p, lean), mode, lean);
  if (!best) return { text: '', sure: 0, turn: 0, missed: [] };
  const lines = new Map();
  for (const w of best.l) lines.set(w.line, [...(lines.get(w.line) || []), w]);
  // a word that another try was sure of, and that is in none of the words that were taken
  const have = bare(best.l.map(w => w.text).join('')),
    missed = [
      ...new Set(
        tries
          .flat()
          .filter(w => w.sure > 80 && much(w) > 1 && !have.includes(bare(w.text)))
          .map(w => w.text),
      ),
    ];
  return {
    turn: best.turn,
    missed,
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
