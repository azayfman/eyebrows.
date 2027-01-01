// What files say about themselves, worked out without a browser: the notes of AI programs in pictures and videos, how two pictures
// lie on each other, and lines on a flat map.
import zlib from 'node:zlib';
import { checks } from './lib.mjs';
import { aiNotes, textsOf } from '../js/inv/aimarks.js';
import { videoInfo } from '../js/inv/video.js';
import { bars, framed, shared } from '../js/inv/match.js';
import { mapLine } from '../js/inv/geotools.js';
const { check, done } = checks('media-notes');

/* ---- ComfyUI: what was asked for, and what was to be kept out ---- */
const step = (class_type, inputs, title) => ({ class_type, inputs, ...(title && { _meta: { title } }) }),
  words = (text, title) => step('CLIPTextEncode', { text, clip: ['9', 1] }, title),
  plan = o => aiNotes([['prompt', JSON.stringify(o)]]),
  is = (x, prompt, not = '', other = '') => x?.by === 'ComfyUI' && x.prompt === prompt && x.not === not && x.other === other;
let x = plan({
  3: step('KSampler', {
    seed: 5,
    sampler_name: 'euler',
    model: ['9', 0],
    positive: ['6', 0],
    negative: ['7', 0],
    latent_image: ['5', 0],
  }),
  5: step('EmptyLatentImage', { width: 512 }),
  6: words('a red fox in the snow, photo'),
  7: words('blurry, blood'),
  9: step('CheckpointLoaderSimple', { ckpt_name: 'dreamshaper_8.safetensors' }),
  10: step('VAELoader', { vae_name: 'ae.safetensors' }),
});
check('unwanted words are told apart from the wanted ones', is(x, 'a red fox in the snow, photo', 'blurry, blood'), x);
check('the model is named, without its helpers', x.model === 'dreamshaper_8.safetensors', x.model);
x = plan({
  1: step('KSampler', { positive: ['5', 0], negative: ['5', 1] }),
  5: step('ControlNetApplyAdvanced', { positive: ['2', 0], negative: ['3', 0], image: ['7', 0] }),
  2: words('a castle'),
  3: words(['4', 0]),
  4: step('PrimitiveStringMultiline', { value: 'people' }),
  7: step('LoadImage', { image: 'a.png' }),
});
check('also through steps in between, and for words kept in a step of their own', is(x, 'a castle', 'people'), x);
x = plan({
  1: step('SamplerCustomAdvanced', { guider: ['4', 0] }),
  4: step('BasicGuider', { conditioning: ['2', 0] }),
  2: words('a boat'),
  3: words('left over'),
});
check('words that lead nowhere are not given as asked for', is(x, 'a boat', '', 'left over'), x);
x = plan({
  1: step('KSampler', { positive: ['2', 0], negative: ['6', 0] }),
  6: step('ConditioningZeroOut', { conditioning: ['2', 0] }),
  2: words('a boat'),
});
check('"nothing at all" as the unwanted side does not make the wanted words unwanted', is(x, 'a boat'), x);
x = plan({ 1: step('WanVideoTextEncode', { positive_prompt: 'a cat walks', negative_prompt: 'static' }) });
check('a step that holds both by name', is(x, 'a cat walks', 'static'), x);
x = plan({ 1: step('Sender', { a: ['2', 0] }), 2: words('a hill', 'Positive'), 3: words('fog', 'Negative Prompt') });
check('without links their titles tell', is(x, 'a hill', 'fog'), x);
x = plan({ 1: words('a hill'), 2: words('a lake') });
check('and without any sign all words are shown as before', is(x, 'a hill\n\na lake'), x);
const drawn = {
  last_node_id: 4,
  nodes: [
    { id: 1, type: 'KSampler', inputs: [{ name: 'positive', link: 10 }, { name: 'negative', link: 11 }], widgets_values: [1, 'fixed', 'euler'] }, // prettier-ignore
    { id: 2, type: 'CLIPTextEncode', inputs: [{ name: 'clip', link: null }], widgets_values: ['a fox'] },
    { id: 3, type: 'CLIPTextEncode', widgets_values: ['watermark'] },
    { id: 4, type: 'VHS_VideoCombine', widgets_values: { frame_rate: 8, filename_prefix: 'x' } },
  ],
  links: [[10, 2, 0, 1, 0, 'CONDITIONING'], [11, 3, 0, 1, 1, 'CONDITIONING']], // prettier-ignore
};
x = aiNotes([['workflow', JSON.stringify(drawn)]]);
check('the plan as it is drawn on the screen says the same', is(x, 'a fox', 'watermark'), x);
const sent = '{"3":{"class_type":"KSampler","inputs":{"positive":["6",0]},"is_changed":[NaN]},"6":{"class_type":"CLIPTextEncode","inputs":{"text":"a red boat"}}}'; // prettier-ignore
check('a plan with NaN in it is read', is(aiNotes([['prompt', sent]]), 'a red boat'));
const packed = JSON.stringify({ prompt: sent, workflow: { nodes: [], links: [], last_node_id: 3 } });
check('and one that is packed once more, as in videos', is(aiNotes([['comment', packed]]), 'a red boat'));
check('one that is cut off is still recognised', aiNotes([['comment', packed.slice(0, 60)]])?.by === 'ComfyUI');

/* ---- the other programs ---- */
x = aiNotes([['parameters', 'a sailor\nNegative prompt: blurry\nSteps: 20, Sampler: Euler a, Seed: 1, Model: v1-5']]);
check('Stable Diffusion', x.prompt === 'a sailor' && x.not === 'blurry' && x.model === 'v1-5', x);
x = aiNotes([['UserComment', 'a sailor Negative prompt: blurry, text Steps: 20, Sampler: Euler a, Seed: 1']]);
check('also when all stands in one line', x.prompt === 'a sailor' && x.not === 'blurry, text', x);
x = aiNotes([['prompt', 'a mayor and a robot'], ['negative_prompt', 'blurry'], ['seed', '42']]); // prettier-ignore
check(
  'a note called "prompt" in plain words, with its seed beside it, is the work of such a program',
  /program that makes pictures with AI/.test(x?.by) && x.prompt === 'a mayor and a robot' && x.not === 'blurry',
  x,
);
x = aiNotes([['prompt', 'a small house']]);
check('alone it is only named', x?.by === '' && x.prompt === 'a small house', x);
x = aiNotes([['parameters', '{"sui_image_params":{"prompt":"a teapot","negativeprompt":"cup","model":"flux1"}}']]);
check('SwarmUI', x.by === 'SwarmUI' && x.prompt === 'a teapot' && x.not === 'cup' && x.model === 'flux1', x);
x = aiNotes([['Description', 'a well-known robot --no text, signs --ar 16:9 --v 6.1 Job ID: 0a1b2c3d-1111-2222-3333-444455556666']]); // prettier-ignore
check('Midjourney', x.by === 'Midjourney' && x.prompt === 'a well-known robot' && x.not === 'text, signs', x);
for (const [what, ...l] of [
  ['a drawing with the numbers of a calculation', ['Comment', '{"seed":1,"steps":100,"scale":2}'], ['Software', 'Matplotlib']],
  ['a camera', ['Make', 'Canon'], ['Model', 'EOS R5'], ['ImageDescription', 'the prompt arrival of the train']],
  ['a remark', ['Comment', 'taken from the pier'], ['seed', '4']],
])
  check(`no alarm for ${what}`, aiNotes(l) === null, aiNotes(l));

/* ---- where the notes stand ---- */
const be = (n, v) => {
    const b = Buffer.alloc(n);
    b.writeUIntBE(v, 0, n);
    return b;
  },
  all = (...l) => Buffer.concat(l.map(v => Buffer.from(v))),
  box = (kind, ...b) => all(be(4, all(...b).length + 8), Buffer.from(kind, 'latin1'), ...b),
  say = async b => {
    const v = await videoInfo(new Blob([b]));
    return [v, aiNotes(v.notes)];
  },
  value = t => box('data', be(4, 1), be(4, 0), t);
const first = await say(
  all(box('ftyp', 'isom', be(4, 0)), box('moov', box('udta', box('meta', be(4, 0), box('hdlr', Buffer.alloc(24)), box('ilst', box('\u00a9cmt', value(packed))))))),
); // prettier-ignore
check('an MP4 video with the notes in its comment', is(first[1], 'a red boat') && first[0].text === packed, first);
const keys = ['prompt', 'workflow'];
let [, n] = await say(
  all(
    box('ftyp', 'isom', be(4, 0)),
    box(
      'moov',
      box(
        'meta',
        box('hdlr', Buffer.alloc(24)),
        box('keys', be(4, 0), be(4, 2), ...keys.map(k => box('mdta', k))),
        box('ilst', ...[sent, JSON.stringify(drawn)].map((t, i) => all(be(4, value(t).length + 8), be(4, i + 1), value(t)))),
      ),
    ),
  ),
);
check('one with notes called "prompt" and "workflow"', is(n, 'a red boat') && n.raw.length === 2, n);
// WebM: an identifier, the length in two bytes, then what is inside
const el = (id, ...b) => all(Buffer.from(id, 'hex'), be(2, 0x4000 + all(...b).length), ...b),
  tags = el('1254c367', el('7373', el('67c8', el('45a3', 'COMMENT'), el('4487', packed)))),
  head = el('1a45dfa3', el('4282', 'webm')),
  film = el('1f43b675', Buffer.alloc(40));
[, n] = await say(all(head, el('18538067', tags, film)));
check('a WebM video', is(n, 'a red boat'), n);
const seek = at => el('114d9b74', el('4dbb', el('53ab', Buffer.from('1254c367', 'hex')), el('53ac', be(4, at))));
[, n] = await say(all(head, el('18538067', seek(seek(0).length + film.length), film, tags)));
check('and one with its notes behind the pictures', is(n, 'a red boat'), n);
const gif = all(
  'GIF89a',
  [1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255],
  [0x21, 0xff, 11],
  'NETSCAPE2.0',
  [3, 1, 0, 0, 0],
  [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0],
  [0x21, 0xfe, 9],
  'made here',
  [0, 0x3b],
);
x = await textsOf(new Blob([gif]), 'GIF');
check('the remark in a GIF file, behind its first picture', String(x) === 'Comment,made here', x);
const note = (kind, b) => all(be(4, b.length), kind, b, be(4, 0)),
  png = (...l) => all(Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), ...l, note('IEND', Buffer.alloc(0)));
x = await textsOf(
  new Blob([
    png(
      note('tEXt', all('prompt\0', 'one')),
      note('zTXt', all('prompt\0', [0], zlib.deflateSync('two'))),
      note('iTXt', all('prompt\0', [1, 0], 'en\0Wort\0', zlib.deflateSync('drei ü'))),
    ),
  ]),
  'PNG',
);
check('all three kinds of PNG notes', x.map(r => r[1]).join() === 'one,two,drei ü', x);
// the step that saves moving pictures writes pieces of its own kind behind the picture
x = aiNotes(
  await textsOf(
    new Blob([
      png(
        note('IDAT', Buffer.alloc(30)),
        note('comf', all('prompt\0', sent)),
        note('comf', all('workflow\0', JSON.stringify(drawn))),
      ),
    ]),
    'PNG',
  ),
);
check('and the plan that ComfyUI puts behind a moving PNG', is(x, 'a red boat') && x.raw.length === 2, x);

/* ---- how much of one picture lies on the other ---- */
const near = (a, b, by = 1e-9) => Math.abs(a - b) <= by;
{
  const f = 1600 / 160;
  let [part, over] = shared(160, 72, 1600, 720, [f, 0, 0, 0, f, 0]);
  check('a small preview of the whole picture lies on it to the last line', near(part, 1) && near(over, 0), [part, over]);
  [part, over] = shared(160, 72, 1440, 720, [f, 0, 0, 0, f, 0]);
  check('a tenth cut off at the right', near(part, 0.9) && near(over, 160), [part, over]);
  [part, over] = shared(100, 100, 100, 100, [0, -1, 90, 1, 0, 0]);
  check('turned by a quarter and moved by ten', near(part, 0.9) && near(over, 10), [part, over]);
  // a square turned by 45 degrees on one of the same size: an octagon stays, 2(√2 − 1) of it
  const s = Math.SQRT1_2;
  [part] = shared(2, 2, 2, 2, [s, -s, 1, s, s, 1 - Math.SQRT2]);
  check('turned by an eighth', near(part, 2 * (Math.SQRT2 - 1)), part);
  check('beside each other', shared(10, 10, 10, 10, [1, 0, 30, 0, 1, 0])[0] === 0);
}

/* ---- a small preview between black bars ---- */
{
  // 160 × 120 dots: bar(x, y) says whether there is black, with the traces that JPEG leaves in it
  const view = (bar, black = 0) => {
      const data = new Uint8ClampedArray(160 * 120 * 4);
      for (let y = 0, i = 0; y < 120; y++)
        for (let x = 0; x < 160; x++, i += 4) {
          const v = !bar(x, y) ? 120 + ((x * 7 + y * 13) % 90) : (x * 31 + y * 17) % 23 ? black + ((x + y) % 6) : 33;
          data.set([v, v, v, 255], i);
        }
      return { width: 160, height: 120, data };
    },
    of = (b, shape) => framed(160, 120, b, shape),
    wide = bars(view((x, y) => y < 6 || y > 112));
  check('bars with traces of the picture are counted to their last line', String(Object.values(wide)) === '0,6,0,7', wide);
  check('what stands between them has the shape of the photo', String(of(wide, 1.5)) === '0,6,160,107', of(wide, 1.5));
  check('the black of videos is black too', String(Object.values(bars(view((x, y) => y < 6 || y > 112, 16)))) === '0,6,0,7');
  const tall = bars(view(x => x < 53 || x > 106));
  check('bars wider than the picture', String(of(tall, 0.45)) === '53,0,54,120', [tall, of(tall, 0.45)]);
  const pano = bars(view((x, y) => y < 46 || y > 72));
  check('and higher', String(of(pano, 6)) === '0,46,160,27', [pano, of(pano, 6)]);
  check('a dark ground below does not move it', String(of({ l: 0, t: 6, r: 0, b: 40 }, 1.5)) === '0,6,160,107');
  check('a picture that was cut has another shape than what stands there', !of(wide, 16 / 9) && !of(tall, 0.35));
  check('and so has one from a preview without bars', !of({ l: 0, t: 0, r: 0, b: 0 }, 1.4));
}

/* ---- the lines of Sun and shadow on a flat map ---- */
{
  // the same projection written in another way (EPSG:3857), against which the direction on the map is measured
  const flat = ([lon, lat]) => [(lon * 20037508.342789244) / 180, (Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) * 20037508.342789244) / Math.PI], // prettier-ignore
    bad = [];
  for (const lat of [-77, -33.8568, 0, 48.8583, 69.65])
    for (const zoom of [1.6, 9, 16, 21])
      for (const az of [0, 12.5, 77.1, 90, 180, 257.1, 359]) {
        const [a, b] = mapLine(lat, 2.2945, az, 130, zoom).map(flat),
          [dx, dy] = [b[0] - a[0], b[1] - a[1]],
          turn = (((Math.atan2(dx, dy) * 180) / Math.PI - az + 540) % 360) - 180,
          long = (Math.hypot(dx, dy) / 40075016.68557849) * 512 * 2 ** zoom;
        if (Math.abs(turn) > 0.01 || Math.abs(long - 130) > 0.01) bad.push([lat, zoom, az, turn, long]);
      }
  check('a line leaves the pin in its direction and is as long from every height', !bad.length, bad.slice(0, 4));
}
done();
