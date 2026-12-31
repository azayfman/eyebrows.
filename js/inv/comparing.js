// "Compare pictures" in Media forensics, and the small preview that many photos carry inside.
import { h, set, panel, num, toast } from '../core/dom.js';
import { alikeAll, canvas, gist, openPicture, shrink } from './picture.js';
import { inverse } from './match.js';
import { sha256 } from './evidence.js';

const percent = v => (v > 0.994 && v < 1 ? 'more than 99%' : Math.round(v * 100) + '%'),
  SAID = {
    file: ['good', 'Same file'],
    same: ['good', 'Same picture'],
    changed: ['warn', 'Same picture, but parts differ'],
    partly: ['warn', 'Partly the same'],
    similar: ['warn', 'Similar, look yourself'],
    different: ['', 'Different'],
    plain: ['warn', 'Too little detail to compare'],
  };
/** What was done to the second picture, in words that go on after "Same picture". */
const HOW = { cut: 'cut', framed: 'with more around it', moved: 'another part of it' },
  told = x => x.how.map(w => HOW[w] || w);
/** Sentences about how much of one picture is on the other. a: what the first one is called. */
function shares(x, a) {
  const out = [];
  if (x.how.includes('moved')) out.push(`Both were cut from the same picture: ${percent(x.aShown)} of ${a} is on this one.`);
  else if (x.how.includes('cut')) out.push(`This one shows ${percent(x.aShown)} of ${a}.`);
  else if (x.how.includes('framed')) out.push(`${a[0].toUpperCase() + a.slice(1)} is ${percent(x.bShown)} of this one.`);
  if (x.verdict === 'changed')
    out.push(
      `${x.parts.length === 1 ? 'One part differs' : `${x.parts.length} parts differ`}, ${percent(Math.max(0.01, 1 - x.like))} of what both show.`,
    );
  if (x.verdict === 'partly') out.push('Large parts differ. Pages made from the same form look like this too.');
  return out.join(' ');
}
/** A copy of a picture with the parts that differ left bright and the rest darkened. to(x, y): from shares of the first picture to shares of this one. */
function marked(pic, parts, to, frame) {
  const c = canvas(pic.width, pic.height),
    p = c.getContext('2d'),
    path = l => {
      p.beginPath();
      l.forEach(([x, y], i) => (i ? p.lineTo(x * c.width, y * c.height) : p.moveTo(x * c.width, y * c.height)));
      p.closePath();
    },
    corners = ([x, y, w, k]) => [to(x, y), to(x + w, y), to(x + w, y + k), to(x, y + k)];
  p.drawImage(pic, 0, 0);
  if (parts.length) {
    p.fillStyle = '#0b0910b0';
    p.fillRect(0, 0, c.width, c.height);
    for (const part of parts) {
      p.save();
      path(corners([part.x, part.y, part.w, part.h]));
      p.clip();
      p.drawImage(pic, 0, 0);
      p.restore();
    }
  }
  p.lineJoin = 'round';
  const wide = Math.max(2, c.width / 180);
  if (frame) {
    p.strokeStyle = '#cfb6ff';
    p.lineWidth = wide;
    p.setLineDash([wide * 4, wide * 3]);
    path(frame);
    p.stroke();
    p.setLineDash([]);
  }
  for (const part of parts) {
    p.strokeStyle = '#ffd873';
    p.lineWidth = wide;
    path(corners([part.x, part.y, part.w, part.h]));
    p.stroke();
  }
  return c;
}
/** Both pictures side by side, with what differs. a, b: { view, gist }, x: what alike() said. */
export function sideBySide(a, b, x, names) {
  const back = inverse(x.t),
    [A, B] = [a.gist.look, b.gist.look],
    there = (u, v) => {
      const [p, q] = [u * A.w, v * A.k];
      return [(back[0] * p + back[1] * q + back[2]) / B.w, (back[3] * p + back[4] * q + back[5]) / B.k];
    },
    here = (u, v) => {
      const [p, q, t] = [u * B.w, v * B.k, x.t];
      return [(t[0] * p + t[1] * q + t[2]) / A.w, (t[3] * p + t[4] * q + t[5]) / A.k];
    },
    all = f => [f(0, 0), f(1, 0), f(1, 1), f(0, 1)];
  return h(
    'div',
    { class: 'imgbox pair' },
    h(
      'figure',
      marked(a.view, x.parts, (u, v) => [u, v], x.aShown < 0.985 && all(here)),
      h('figcaption', names[0]),
    ),
    h('figure', marked(b.view, x.parts, there, x.bShown < 0.985 && all(there)), h('figcaption', names[1])),
  );
}
const LARGE = 640,
  view = img => {
    const f = Math.min(1, LARGE / Math.max(img.width, img.height));
    return shrink(img, img.width * f, img.height * f);
  };

export function comparePanel(dropZone) {
  const cmp = h('div');
  let comparing = null;
  async function compare(fs) {
    if (fs.length < 2) return toast('Choose two or more pictures.');
    const me = (comparing = Symbol()),
      step = h('span', 'Reading the pictures…'),
      l = [],
      bad = [];
    set(cmp, h('p', { class: 'note', role: 'status' }, h('span', { class: 'spin' }), ' ', step));
    for (const [i, f] of fs.entries()) {
      step.textContent = `Reading picture ${i + 1} of ${fs.length}…`;
      try {
        const img = await openPicture(f);
        l.push({ f, w: img.width, k: img.height, gist: gist(img), view: view(img), sha: await sha256(f) });
        img.close(); // only small copies stay, so many pictures can be compared
      } catch {
        bad.push(f.name);
      }
      if (comparing !== me) return;
    }
    const [a, ...r] = l;
    step.textContent = 'Comparing…';
    const said = r.length
      ? await alikeAll(
          a.gist,
          r.map(x => x.gist),
          n => (step.textContent = `Comparing, ${n} of ${r.length} done…`),
        )
      : [];
    if (comparing !== me) return;
    set(
      cmp,
      bad.length > 0 &&
        h(
          'p',
          { class: 'err' },
          `Not compared, because this browser cannot open ${bad.length > 1 ? 'them' : 'it'}: ${bad.join(', ')}.`,
        ),
      r.length > 0 && [
        h('p', { class: 'note' }, `Compared with ${a.f.name}:`),
        h(
          'ul',
          { class: 'compared', 'aria-label': 'Result of the comparison' },
          r.map((b, i) => {
            const x = b.sha === a.sha ? { verdict: 'file', like: 1, how: [], parts: [], t: null } : said[i],
              [tone, name] = SAID[x.verdict],
              more = told(x),
              show = x.t && (x.parts.length > 0 || x.how.some(w => w in HOW));
            return h(
              'li',
              h(
                'div',
                { class: 'row nowrap top' },
                !show && shrink(b.view, 56, Math.min(80, (56 * b.k) / b.w)),
                h(
                  'div',
                  { class: 'grow' },
                  h(
                    'span',
                    { class: 'tag ' + tone },
                    name + (more.length && x.verdict !== 'changed' ? ', ' + more.join(', ') : ''),
                  ),
                  x.verdict === 'changed' && more.length > 0 && h('span', { class: 'tag' }, more.join(', ')),
                  h('div', { class: 'name' }, b.f.name),
                  h(
                    'div',
                    { class: 'fine' },
                    `${num(b.w)} × ${num(b.k)}${x.like == null || x.verdict === 'file' ? '' : `, likeness ${percent(x.like)}`}`,
                  ),
                  h('p', { class: 'note' }, shares(x, 'the first picture')),
                ),
              ),
              show && sideBySide(a, b, x, [a.f.name, b.f.name]),
            );
          }),
        ),
        h(
          'p',
          { class: 'fine' },
          'Copies are found that were made smaller, saved again, recoloured, cut, framed, turned, tilted or mirrored. Parts that differ stay bright, the rest is dark. Very small changes, and changes to a copy of poor quality, can be missed, so look at both yourself.',
        ),
      ],
    );
  }
  return panel(
    'Compare pictures',
    h(
      'div',
      { class: 'col' },
      h(
        'p',
        { class: 'note' },
        'Is it the same picture, even after cutting, resizing or saving again? And was something in it changed?',
      ),
      dropZone('Drop two or more pictures, or press to choose', 'image/*,.heic,.heif,.avif', compare, true),
      cmp,
    ),
    { hide: false },
  );
}

/* ---- the small preview inside a photo ---- */
/** The preview that Photoshop keeps in a part of its own, as the bytes of a JPEG, or null. */
async function photoshopPreview(f) {
  const b = new Uint8Array(await f.slice(0, 1e6).arrayBuffer());
  for (let i = 0; i + 40 < b.length; i++) {
    // 8BIM, then number 1036
    if (b[i] !== 0x38 || b[i + 1] !== 0x42 || b[i + 2] !== 0x49 || b[i + 3] !== 0x4d || b[i + 4] !== 4 || b[i + 5] !== 0x0c)
      continue;
    const name = b[i + 6],
      at = i + 7 + name + ((name + 1) % 2),
      len = ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
    if (len > 100 && at + 4 + len <= b.length && b[at + 32] === 0xff) return b.slice(at + 32, at + 4 + len);
  }
  return null;
}
/** Cameras put a preview of another shape between black bars. They are cut off. */
function unbarred(c) {
  const { width: w, height: k } = c,
    d = c.getContext('2d').getImageData(0, 0, w, k).data,
    dark = (n, m, at) => {
      let s = 0;
      for (let i = 0; i < m; i++) s = Math.max(s, d[at(n, i)] + d[at(n, i) + 1] + d[at(n, i) + 2]);
      return s < 60;
    },
    row = (y, x) => (y * w + x) * 4,
    col = (x, y) => (y * w + x) * 4;
  let [t, b, l, r] = [0, k, 0, w];
  while (t < k * 0.3 && dark(t, w, row)) t++;
  while (k - b < k * 0.3 && dark(b - 1, w, row)) b--;
  while (l < w * 0.3 && dark(l, k, col)) l++;
  while (w - r < w * 0.3 && dark(r - 1, k, col)) r--;
  if (!t && b === k && !l && r === w) return c;
  const o = canvas(r - l, b - t);
  o.getContext('2d').drawImage(c, -l, -t);
  return o;
}
/**
 * The preview inside a photo, compared with the photo: { canvas, text, said }, or null when there is none. said: [strong, sentence]
 * for the list of what stands out. source: the file, or the piece of it with the camera data. img: the opened photo.
 */
export async function previewOf(source, exifr, img) {
  const data = (await exifr.thumbnail(source).catch(() => null)) || (await photoshopPreview(source));
  if (!data?.length) return null;
  const t = await createImageBitmap(new Blob([data], { type: 'image/jpeg' })),
    turn = (await exifr.orientation(source).catch(() => 1)) || 1,
    side = turn > 4,
    c = canvas(side ? t.height : t.width, side ? t.width : t.height),
    p = c.getContext('2d');
  // the preview is stored as the camera held it, like the photo itself
  p.setTransform(
    ...[
      [1, 0, 0, 1, 0, 0],
      [-1, 0, 0, 1, c.width, 0],
      [-1, 0, 0, -1, c.width, c.height],
      [1, 0, 0, -1, 0, c.height],
      [0, 1, 1, 0, 0, 0],
      [0, 1, -1, 0, c.width, 0],
      [0, -1, -1, 0, c.width, c.height],
      [0, -1, 1, 0, 0, c.height],
    ][turn - 1],
  );
  p.drawImage(t, 0, 0);
  t.close();
  const b = { gist: gist(img), view: view(img) },
    // black bars are only there when the preview has another shape than the photo; a dark edge is part of the picture
    bars = Math.abs(Math.log(c.width / c.height / (img.width / img.height))) > 0.02 && unbarred(c),
    tries = [c, bars && bars !== c && bars].filter(Boolean),
    fits = await Promise.all(tries.map(async t => (await alikeAll(gist(t), [b.gist]))[0])),
    rank = x =>
      ['same', 'plain', 'changed', 'partly', 'similar', 'different'].indexOf(x.verdict) * 2 + (x.how.includes('cut') ? 1 : 0),
    best = fits.length > 1 && rank(fits[1]) < rank(fits[0]) ? 1 : 0,
    [clean, x] = [tries[best], fits[best]],
    odd = x.verdict === 'changed' || x.verdict === 'partly' || x.verdict === 'different' || x.verdict === 'similar',
    cut = x.how.includes('cut') || x.how.includes('moved'),
    base = `The small preview inside the file, ${c.width} × ${c.height} pixels, made when the photo was taken or first saved.`;
  if (odd)
    return {
      canvas: x.t ? marked(clean, x.parts, (u, v) => [u, v]) : clean,
      text: `${base} It shows something else than the picture${x.t ? ': the bright part' : ''}.`,
      said: [
        2,
        'The preview inside shows something else than the picture. The picture was probably changed after the preview was made. Both are shown below.',
      ],
    };
  if (cut)
    return {
      canvas: clean,
      text: `${base} It shows more than the picture.`,
      said: [2, 'The preview inside shows more than the picture: the picture was cut later. The preview is shown below.'],
    };
  return { canvas: clean, text: x.verdict === 'plain' ? base : `${base} It shows the same as the picture.`, said: null };
}
