// "Compare pictures" in Media forensics, and the small preview that many photos carry inside.
import { h, set, panel, num, toast, modal, btn } from '../core/dom.js';
import { alikeAll, canvas, gist, openPicture, shrink } from './picture.js';
import { bars, framed, inverse } from './match.js';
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
/** How b lies on a when that is not known: in the middle, as large as it fits. */
const middling = (A, B) => {
  const f = Math.min(A.w / B.w, A.k / B.k);
  return [f, 0, (A.w - B.w * f) / 2, 0, f, (A.k - B.k * f) / 2];
};
const put = (t, x, y) => [t[0] * x + t[1] * y + t[2], t[3] * x + t[4] * y + t[5]];
/** Both pictures side by side, with what differs. a, b: { f, view, gist }, x: what alike() said. A press shows them large. */
function sideBySide(a, b, x) {
  const [A, B] = [a.gist.look, b.gist.look],
    t = x.t || middling(A, B),
    back = inverse(t),
    there = (u, v) => (([p, q]) => [p / B.w, q / B.k])(put(back, u * A.w, v * A.k)),
    here = (u, v) => (([p, q]) => [p / A.w, q / A.k])(put(t, u * B.w, v * B.k)),
    all = f => [f(0, 0), f(1, 0), f(1, 1), f(0, 1)],
    has = w => x.how.includes(w),
    one = (pic, c, second) =>
      h(
        'figure',
        h(
          'button',
          { type: 'button', class: 'larger', 'aria-label': `See ${pic.f.name} large`, onclick: () => closer(a, b, x, second) },
          c,
        ),
        h('figcaption', pic.f.name),
      );
  return h(
    'div',
    { class: 'imgbox pair' },
    one(
      a,
      marked(a.view, x.parts, (u, v) => [u, v], (has('cut') || has('moved')) && all(here)),
      false,
    ),
    one(b, marked(b.view, x.parts, there, (has('framed') || has('moved')) && all(there)), true),
  );
}
/**
 * Two pictures large, the second laid over the first exactly where it belongs. A press goes from one to the other, and what was
 * changed jumps to the eye, because nothing else moves.
 */
function closer(a, b, x, second) {
  const [A, B] = [a.gist.look, b.gist.look],
    t = x.t || middling(A, B),
    c = canvas(1, 1),
    stage = h('button', { type: 'button', class: 'flip', onclick: () => flip() }, c),
    which = [a, b].map((v, i) => btn(`${i ? 'Second' : 'First'}: ${v.f.name}`, () => flip(i === 1), 'sm')),
    part = h(
      'select',
      { 'aria-label': 'What to look at', onchange: () => draw() },
      h('option', { value: -1 }, 'The whole picture'),
      x.parts.map((_, i) =>
        h('option', { value: i, selected: !i }, x.parts.length > 1 ? `Part ${i + 1} that differs` : 'The part that differs'),
      ),
    ),
    pics = [a.view, b.view];
  /** What is shown, in dots of the first picture. */
  const region = () => {
    const q = x.parts[+part.value];
    if (!q) {
      // all of both
      const l = [[0, 0], [A.w, A.k], ...[[0, 0], [B.w, 0], [B.w, B.k], [0, B.k]].map(([u, v]) => put(t, u, v))], // prettier-ignore
        [u, v] = [0, 1].map(n => l.map(p => p[n]));
      return [Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v)];
    }
    // the part with enough around it to know where one is
    const room = Math.max(0.6 * Math.max(q.w * A.w, q.h * A.k), 0.06 * Math.max(A.w, A.k));
    return [
      Math.max(0, q.x * A.w - room),
      Math.max(0, q.y * A.k - room),
      Math.min(A.w, (q.x + q.w) * A.w + room),
      Math.min(A.k, (q.y + q.h) * A.k + room),
    ];
  };
  function draw() {
    const [l, o, r, u] = region(),
      wide = Math.min(stage.parentElement.clientWidth || 600, (innerHeight * 0.66 * (r - l)) / (u - o)),
      f = (wide * Math.min(2, devicePixelRatio || 1)) / (r - l),
      p = c.getContext('2d');
    c.width = Math.max(1, Math.round((r - l) * f));
    c.height = Math.max(1, Math.round((u - o) * f));
    c.style.width = wide + 'px';
    p.imageSmoothingQuality = 'high';
    p.setTransform(f, 0, 0, f, -l * f, -o * f);
    p.save();
    if (second) p.transform(t[0], t[3], t[1], t[4], t[2], t[5]);
    p.drawImage(pics[+second], 0, 0, second ? B.w : A.w, second ? B.k : A.k);
    p.restore();
    p.strokeStyle = '#ffd873';
    p.lineWidth = (2 * c.width) / wide / f;
    for (const q of x.parts) p.strokeRect(q.x * A.w, q.y * A.k, q.w * A.w, q.h * A.k);
    stage.setAttribute('aria-label', `${[a, b][+second].f.name}. Press for the other one`);
    which.forEach((w, i) => w.setAttribute('aria-pressed', i === +second));
  }
  function flip(to = !second) {
    second = to;
    draw();
  }
  const d = modal(
    'Look closely',
    h('div', { class: 'row closerow' }, which, x.parts.length > 0 && part),
    h('div', { class: 'flipbox' }, stage),
    h(
      'p',
      { class: 'fine' },
      `Press the picture to go from one to the other.${x.t ? ' Both lie exactly on each other, so only what was changed moves.' : ''}`,
    ),
  );
  d.classList.add('closer');
  draw();
  addEventListener('resize', draw);
  d.addEventListener('close', () => removeEventListener('resize', draw));
  // small copies first, then sharper ones from the files
  for (const [i, v] of [a, b].entries())
    openPicture(v.f)
      .then(img => {
        const f = Math.min(1, SHARP / Math.max(img.width, img.height));
        if (d.isConnected) pics[i] = shrink(img, img.width * f, img.height * f);
        img.close();
        if (d.isConnected) draw();
      })
      .catch(() => 0); // the small copy stays
}
const SHARP = 2400;
const LARGE = 640,
  view = img => {
    const f = Math.min(1, LARGE / Math.max(img.width, img.height));
    return shrink(img, img.width * f, img.height * f);
  };

/** stage(): makes the large field beside the panel free and gives { box, mine }. mine() is false once something else was put there. */
export function comparePanel(dropZone, stage) {
  async function compare(fs) {
    if (fs.length < 2) return toast('Choose two or more pictures.');
    const { box, mine } = stage(),
      step = h('span', 'Reading the pictures…'),
      l = [],
      bad = [];
    set(box, h('p', { class: 'note', role: 'status' }, h('span', { class: 'spin' }), ' ', step));
    for (const [i, f] of fs.entries()) {
      step.textContent = `Reading picture ${i + 1} of ${fs.length}…`;
      try {
        const img = await openPicture(f);
        l.push({ f, w: img.width, k: img.height, gist: gist(img), view: view(img), sha: await sha256(f) });
        img.close(); // only small copies stay, so many pictures can be compared
      } catch {
        bad.push(f.name);
      }
      if (!mine()) return;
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
    if (!mine()) return;
    set(
      box,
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
              // "look yourself" needs something to look at
              show = x.verdict === 'similar' || (x.t && (x.parts.length > 0 || x.how.some(w => w in HOW)));
            return h(
              'li',
              h(
                'div',
                { class: 'row nowrap top' },
                !show &&
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'larger',
                      'aria-label': `See ${b.f.name} large`,
                      onclick: () => closer(a, b, x, true),
                    },
                    shrink(b.view, 56, Math.min(80, (56 * b.k) / b.w)),
                  ),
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
              show && sideBySide(a, b, x),
            );
          }),
        ),
        h(
          'p',
          { class: 'fine' },
          'Press a picture to see both large, one exactly over the other. Copies are found that were made smaller, saved again, recoloured, cut, framed, turned, tilted or mirrored. Parts that differ stay bright, the rest is dark. Very small changes, and changes to a copy of poor quality, can be missed, so look at both yourself.',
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
    ),
    { hide: false },
  );
}

/* ---- the small preview inside a photo ---- */
/** The preview that Photoshop keeps in a part of its own, as the bytes of a JPEG, or null. */
async function photoshopPreview(f) {
  const head = f.slice(0, 1e6), // f: a file, or its camera data as bytes
    b = new Uint8Array(head.arrayBuffer ? await head.arrayBuffer() : head);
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
/* The preview in camera data that is there as a whole, as bytes. The reader of camera data looks at the first 65,536 of them only, and
   long notes of a camera or a program push the preview further back. Its place and length stand in the second list, as numbers 513 and 514. */
function farPreview(data) {
  if (!data || data instanceof Blob) return null;
  const b = new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength),
    v = new DataView(b.buffer, b.byteOffset, b.byteLength),
    low = b[0] === 0x49,
    two = at => v.getUint16(at, low),
    four = at => v.getUint32(at, low);
  try {
    const first = four(4),
      second = four(first + 2 + 12 * two(first)),
      found = {};
    if (!second) return null;
    for (let i = 0, at = second + 2; i < two(second); i++, at += 12)
      found[two(at)] = two(at + 2) === 3 ? two(at + 8) : four(at + 8);
    const { 513: at, 514: len } = found,
      cut = at && len ? b.subarray(at, at + len) : [];
    return cut.length === len && cut[0] === 0xff && cut[1] === 0xd8 ? cut : null;
  } catch {
    return null; // a list that leads outside
  }
}
/** What of a preview is compared with its photo: all of it, or what stands between its bars. shape: that of the photo. */
function insides(c, shape) {
  const { width: w, height: k } = c;
  // without another shape there are no bars, and a dark edge is part of the picture
  if (Math.abs(Math.log(w / k / shape)) < 0.02) return [c];
  const black = bars(c.getContext('2d').getImageData(0, 0, w, k)),
    piece = ([x, y, W, K]) => {
      const o = canvas(W, K);
      o.getContext('2d').drawImage(c, -x, -y);
      return o;
    },
    // some programs turn the photo and forget its preview
    whole = framed(w, k, black, shape) || framed(w, k, black, 1 / shape);
  if (whole) return [piece(whole)];
  // the photo was cut, so its shape says nothing about the bars. They are alike on both sides; what is dark on one is picture
  const both = (a, b) => [Math.min(a, b + 1), Math.min(b, a + 1)],
    [x, r] = both(black.l, black.r),
    [y, b] = both(black.t, black.b);
  return x + r + y + b && w - x - r > 8 && k - y - b > 8 ? [piece([x, y, w - x - r, k - y - b]), c] : [c];
}
/**
 * The preview inside a photo, compared with the photo: { canvas, text, said }, or null when there is none. said: [strong, sentence]
 * for the list of what stands out. source: the file, or the piece of it with the camera data. img: the opened photo.
 */
export async function previewOf(source, exifr, img) {
  const data = (await exifr.thumbnail(source).catch(() => null)) || farPreview(source) || (await photoshopPreview(source));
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
    tries = insides(c, img.width / img.height),
    fits = await Promise.all(tries.map(async t => (await alikeAll(gist(t), [b.gist]))[0])),
    rank = x =>
      ['same', 'plain', 'changed', 'partly', 'similar', 'different'].indexOf(x.verdict) * 2 + (x.how.includes('cut') ? 1 : 0),
    best = fits.reduce((m, f, i) => (rank(f) < rank(fits[m]) ? i : m), 0),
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
      text: `${base} It shows more than the picture, as far as its few pixels tell.`,
      said: [
        2,
        'The preview inside shows more than the picture, so the picture was probably cut after the preview was made. The preview is shown below.',
      ],
    };
  return { canvas: clean, text: x.verdict === 'plain' ? base : `${base} It shows the same as the picture.`, said: null };
}
