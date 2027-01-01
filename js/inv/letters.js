// Reads text and codes in a picture. The reader is large, so it is fetched only when somebody asks for it, and it stops when it has had
// nothing to do for a while, because it keeps the memory it once needed. The picture never leaves the device.

/** Writings that are fetched when they are chosen: [code, name, size in MB, fingerprint of the file]. */
export const WRITINGS = [
  ['ara', 'Arabic', 1.7, 'f4746c44b02342dd5b3d4f0198000f47d7c49f1a229e63e0f436c0592dcd9639'],
  ['ben', 'Bengali', 1.4, 'a7c1fd170b796d6b8d01b401d4bfcc54409f47b313a200e9e3756ce20d742725'],
  ['bul', 'Bulgarian', 1.4, 'a38fdba9367316dad1d595427a975756e8c31367fc94a6530d012827833db8d7'],
  ['chi_sim', 'Chinese (simplified)', 1.7, 'b8a23f10c7de500891eb458a8adc9cc58ab7f242f08b7d149f5e9aea4ad5db7c'],
  ['chi_tra', 'Chinese (traditional)', 1.7, '11fe2610dab05d8a880d02f193ce70203f4c4bbe061b987d5529a2c038a22743'],
  ['ces', 'Czech', 2.2, '1ea33a8b6f9a9c18a6aae44a71eda06bbfdc206fe53cf1fc8121fb74def99166'],
  ['nld', 'Dutch', 3.0, 'a2d904b6ddc4feb0d31ecfcd7361a554102e7aa2e278c54f4fc029e0d0815571'],
  ['fra', 'French', 0.7, 'd611139672b3752c7097e671e4a1d9209dfd37f2aeb081ef6487fba3351e9255'],
  ['kat', 'Georgian', 1.1, '74505e238b208fc30471654b9f694bda08e521cdc7c8a5e0846d1340ed585899'],
  ['deu', 'German', 1.3, '306c4280d0cbed46fbff727486bd43b92730181bae80f56941a091f363bdf28b'],
  ['ell', 'Greek', 1.3, 'e8a293abb398ec479176c1575aef24e2bacb0611c713f3fa996f97f0cd996fb3'],
  ['heb', 'Hebrew', 0.6, '9c70b524200dae77fb25e3567566eee600ccbcae9aeb89722990ccae0e84e805'],
  ['hin', 'Hindi', 1.4, 'f3b6a0d320df38d886178cdd727b90dbf9df3db053adb32bd9cf73f0463cda07'],
  ['hun', 'Hungarian', 2.9, '99feb1ac618ddd39942d646f1df792e5bd4504df45e1ef68e47df51db476a2ed'],
  ['ind', 'Indonesian', 1.2, 'a8896d2f584a5baae73d658b86b765acc7b15b7ba05e014f62b1a2a23b699a91'],
  ['ita', 'Italian', 1.7, 'f702fcfad297ce028ede3626d1467b67939f23ff23595f9badd54681cf25a4d3'],
  ['jpn', 'Japanese', 2.0, '2b63ebfbf1484de4a08ce53b29ef98a1c17658a93cbd38acb665d7d316d0be88'],
  ['kor', 'Korean', 1.6, '78c21276ab14c9bb734d83be1055d9fe5469a4e7e977c51ad385be5737e61126'],
  ['fas', 'Persian', 0.4, 'b5847360e25f646c55449f1fe93eee57d53e406a265ead2374e7320bf0b82025'],
  ['pol', 'Polish', 2.6, 'a20fdec4ff99d8f8e84c708da3e42a4e935c26863055a0ed88aef5c66a59b91b'],
  ['por', 'Portuguese', 1.4, 'dacebc1386ddaaf8389f81094236cca0d690897cde693d48cbdaa881c86e2b4c'],
  ['ron', 'Romanian', 1.7, '3c2f550b6369f43254adf637cfe1088c7b6faff3d0382555219315112a24582a'],
  ['rus', 'Russian', 2.7, 'f51f5edc992249ff9b70a227b22f242dfa47b2b1bbc7ae0ea74908640c101f6a'],
  ['srp', 'Serbian (Cyrillic)', 1.5, '4a864eba46de4a7c264fc3c34b63db6889218eb51eefc5d38c5eaac548d58c96'],
  ['spa', 'Spanish', 2.1, '40be52f97b5d4eb7460073dc1f94cd546b27150333c0bf854ed7e7132db6bceb'],
  ['swe', 'Swedish', 2.5, 'b60d9fea7e570d11d6fdf26c8d0ef1d63b49222313773ce66777ed08fa20dc5a'],
  ['tha', 'Thai', 0.9, '4550a5505184d1b79cf10416d5b19e643001d95411d5e717954dd26feef3ae74'],
  ['tur', 'Turkish', 2.1, '384ba0dc28040451b7818d7d60e0a88df0d3003fa5a01d713a468779bc3d8c04'],
  ['ukr', 'Ukrainian', 2.1, 'ea2789a0ad99ff84bfd252a7410a1e8661a7bc5acaa41573d23b54b71446aa4c'],
  ['urd', 'Urdu', 1.0, '9e1860440339543c935fca7cee2ce5ac742b1d1249c4ba5982385ce19d23096f'],
  ['vie', 'Vietnamese', 1.4, '2284f610f262a1b19ec8df9f196b9ff6ce38ddb4a66329e998941df4b8961c8d'],
];
/** Where their files are: packages of the Tesseract.js project, with a fixed version. */
const FROM = code => `https://cdn.jsdelivr.net/npm/@tesseract.js-data/${code}@1.0.0/4.0.0_best_int/${code}.traineddata.gz`;

let worker = null,
  jobs = 0,
  rest;
const waiting = new Map();
function start() {
  if (worker) return worker;
  worker = new Worker(new URL('./readworker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { id, answer, error, step } }) => {
    if (step != null) return waiting.values().next().value?.seen?.(step);
    const w = waiting.get(id);
    waiting.delete(id);
    if (error) w?.no(new Error(error));
    else w?.ok(answer);
    // after a failure it starts afresh the next time: a browser may remember that a part could not be fetched
    if (!waiting.size) error ? stop() : (rest = setTimeout(stop, 60000));
  };
  worker.onerror = () => {
    for (const w of waiting.values()) w.no(new Error('The reader could not be loaded. Check the connection and try again.'));
    stop();
  };
  return worker;
}
function stop() {
  worker?.terminate();
  worker = null;
  waiting.clear();
}
const ask = (job, give, seen) => {
  clearTimeout(rest);
  return new Promise((ok, no) => {
    const id = ++jobs;
    waiting.set(id, { ok, no, seen });
    start().postMessage({ id, ...job }, give);
  });
};
/** A canvas in steps of grey. */
const grey = c => {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data,
    g = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114;
  return { w: c.width, h: c.height, grey: g };
};
/**
 * The text in a picture: { text, sure: 0 to 100, turn: how many degrees it was turned to be level, missed: words that are not in it, though
 * another try has read them }. canvases: the same part in several sizes. writing: a code of WRITINGS, or '' for
 * Latin letters. seen(percent) tells how far it is.
 */
export function readText(canvases, { writing = '', whole = false, seen } = {}) {
  const pictures = canvases.map(grey),
    w = WRITINGS.find(x => x[0] === writing),
    langs = [...(w ? [{ code: w[0], url: FROM(w[0]), sha256: w[3] }] : []), { code: 'eng' }];
  return ask(
    { what: 'text', pictures, langs, whole },
    pictures.map(p => p.grey.buffer),
    seen,
  );
}
/** The QR codes and barcodes in a picture: [{ text, form }]. */
export function readCodes(c) {
  const dots = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
  return ask({ what: 'codes', dots }, [dots.data.buffer]);
}
