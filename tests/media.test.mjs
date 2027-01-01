// Media forensics and the evidence room, with pictures and files made up here.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { serve, browser, context, open, checks, phone, chromium, SLOW } from './lib.mjs';
import { Sha256, unzip } from '../js/inv/evidence.js';
import { HEIC, MOV, WEBM, withData } from './media-files.mjs';
const { check, done } = checks('media'),
  srv = await serve(),
  br = await browser();

/* fingerprints of big files are worked out piece by piece */
for (const n of [0, 55, 56, 64, 100001]) {
  const b = crypto.randomBytes(n),
    s = new Sha256();
  for (let i = 0; i < n; i += 777) s.update(b.subarray(i, i + 777));
  check(`the fingerprint of ${n} bytes is right`, s.hex() === crypto.createHash('sha256').update(b).digest('hex'));
}

const ctx = await context(br, { acceptDownloads: true }),
  { p, errs } = await open(ctx, srv.base, '#/investigate/media');
await p.locator('.drop:visible').first().waitFor();

/* ---- pictures ---- */
const r = await p.evaluate(async () => {
  const P = await import(new URL('js/inv/picture.js', document.baseURI)),
    o = {};
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    draw = (w, k, f) => {
      const c = P.canvas(w, k),
        x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, w, k);
      f(x);
      return c;
    },
    save = async (c, s, q, type = 'image/jpeg') => {
      const d = P.canvas(c.width * s, c.height * s);
      d.getContext('2d').drawImage(c, 0, 0, d.width, d.height);
      return createImageBitmap(await new Promise(r => d.toBlob(r, type, q)));
    },
    plain = colour => draw(400, 300, x => ((x.fillStyle = colour), x.fillRect(0, 0, 400, 300))),
    page = () =>
      draw(1200, 1600, x => {
        x.fillStyle = '#111';
        x.font = '28px serif';
        for (let l = 0; l < 30; l++) {
          let s = '';
          for (let w = 0; w < 6 + rnd() * 8; w++) {
            for (let i = 0; i < 2 + rnd() * 8; i++) s += String.fromCharCode(97 + rnd() * 26);
            s += ' ';
          }
          x.fillText(s, 100, 140 + l * 44);
        }
      }),
    scene = () =>
      draw(1600, 1200, x => {
        for (let i = 0; i < 60; i++) {
          x.fillStyle = `hsl(${rnd() * 360} 60% ${20 + rnd() * 60}%)`;
          x.fillRect(rnd() * 1500, rnd() * 1100, 40 + rnd() * 400, 40 + rnd() * 300);
        }
      }),
    say = (a, b) => P.alike(P.gist(a), P.gist(b)).verdict;
  const red = plain('#c81e1e'),
    a = page(),
    s = scene();
  o.plain = say(red, plain('#1e1ec8'));
  o.blank = say(red, plain('#c91f1f'));
  o.pages = say(a, page());
  o.page = say(a, await save(a, 0.5, 0.6));
  o.scenes = say(s, scene());
  o.scene = say(s, await save(s, 0.3, 0.4));
  o.docRed = say(a, red);

  // an edited photo at phone size: saved once, one part pasted in from the unsaved original, saved again
  const big = draw(4000, 3000, x => {
      const d = x.createImageData(4000, 3000);
      for (let i = 0; i < d.data.length; i += 4) {
        const v = 110 + 50 * Math.sin(i / 397) + (rnd() - 0.5) * 34;
        d.data[i] = v;
        d.data[i + 1] = v * 0.9;
        d.data[i + 2] = v * 0.8;
        d.data[i + 3] = 255;
      }
      x.putImageData(d, 0, 0);
    }),
    once = await save(big, 1, 0.75),
    mix = draw(4000, 3000, x => {
      x.drawImage(once, 0, 0);
      x.drawImage(big, 1500, 1100, 800, 600, 1500, 1100, 800, 600);
    }),
    photo = await save(mix, 1, 0.95);
  let gap = 0,
    last = performance.now();
  const iv = setInterval(() => {
    const n = performance.now();
    gap = Math.max(gap, n - last);
    last = n;
  }, 5);
  const { canvas: c, mean: all, top } = await P.errorLevels(photo);
  clearInterval(iv);
  const mean = (x, y) => {
    const f = c.width / 4000,
      d = c.getContext('2d').getImageData(x * f, y * f, 500 * f, 400 * f).data;
    let t = 0;
    for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2];
    return t / d.length;
  };
  o.ela = { patch: mean(1650, 1200), round: mean(2700, 1200), all, top, gap, width: c.width };
  o.stopped = await P.errorLevels(photo, { goOn: () => false });
  return o;
});
check('red and blue are not the same picture', r.plain === 'different', r.plain);
check('two plain pictures cannot be compared', r.blank === 'plain', r.blank);
check('two different pages are not the same', r.pages === 'different' || r.pages === 'similar', r.pages);
check('a smaller copy of a page is the same', r.page === 'same', r.page);
check('two scenes differ', r.scenes === 'different', r.scenes);
check('a small, badly saved copy of a scene is the same', r.scene === 'same', r.scene);
check('a page is not a red square', r.docRed === 'different', r.docRed);
check('a pasted part of a phone-size photo stands out', r.ela.patch > r.ela.round * 1.5, r.ela);
check('how strong the changes are is told in steps', r.ela.all > 0.5 && r.ela.all < r.ela.top && r.ela.top < 40, r.ela);
check('the page stays usable meanwhile', r.ela.gap < (chromium ? 400 : 900) * SLOW, r.ela);
check('the check can be stopped', r.stopped === null);

/* ---- the screen ---- */
const drop = async (n, ...files) => {
    const [c] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.drop:visible').nth(n).click()]);
    await c.setFiles(files.map(([name, mimeType, buffer]) => ({ name, mimeType, buffer: Buffer.from(buffer) })));
  },
  result = p.locator('.panel', { has: p.getByRole('heading', { name: 'Result' }) }).locator('.body'),
  shows = async re => {
    await p
      .waitForFunction(
        ([s]) => new RegExp(s, 's').test(document.querySelector('.desk.two .stack:last-child')?.innerText.trim()),
        [re.source],
        { timeout: 8000 },
      )
      .catch(() => {});
    const t = await result.innerText();
    return re.test(t.trim()) || t.slice(0, 900);
  };
const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic\0\0\0\0mif1heic'), Buffer.alloc(200)]);
await drop(0, ['IMG_1.HEIC', '', heic]);
let t = await shows(/iPhone photo \(HEIC\)/);
check('an iPhone photo without a type is recognised and explained', t === true, t);
t = await shows(/damaged or cut off/);
check('a damaged iPhone photo is named as damaged and does not freeze the page', t === true, t);

// one camera entry, placed in one step as phones do it, or in two (base and offset) as many programs do
const be = (n, v) => {
    const b = Buffer.alloc(n);
    b.writeUIntBE(v, 0, n);
    return b;
  },
  box = (kind, ...b) => {
    const all = Buffer.concat(b.map(x => Buffer.from(x)));
    return Buffer.concat([be(4, all.length + 8), Buffer.from(kind), all]);
  },
  photo = (twoSteps, data) => {
    const tiff = Buffer.concat([
        Buffer.from('MM\0*'),
        be(4, 8),
        be(2, 1),
        be(2, 0x010f),
        be(2, 2),
        be(4, 8),
        be(4, 26),
        be(4, 0),
        Buffer.from('TestCam\0'),
      ]),
      exif = Buffer.concat([be(4, 6), data || Buffer.concat([Buffer.from('Exif\0\0'), tiff])]),
      build = at =>
        Buffer.concat([
          box('ftyp', 'heic\0\0\0\0mif1heic'),
          box(
            'meta',
            be(4, 0),
            box(
              'iinf',
              be(4, 0),
              be(2, 2),
              box('infe', be(4, 0x2000000), be(2, 1), be(2, 0), 'hvc1\0'),
              box('infe', be(4, 0x2000000), be(2, 2), be(2, 0), 'Exif\0'),
            ),
            box(
              'iloc',
              be(4, 0),
              be(2, twoSteps ? 0x4440 : 0x4400),
              be(2, 2),
              ...[
                [1, 0, 4],
                [2, at, exif.length],
              ].flatMap(([id, from, len]) => [
                be(2, id),
                be(2, 0),
                ...(twoSteps ? [be(4, from)] : []),
                be(2, 1),
                be(4, twoSteps ? 0 : from),
                be(4, len),
              ]),
            ),
          ),
          box('mdat', exif),
        ]);
    return build(build(0).length - exif.length);
  };
for (const two of [false, true]) {
  await drop(0, [`${two}.heic`, 'image/heic', photo(two)]);
  t = await shows(new RegExp(`${two}\\.heic.*Camera\\s*TestCam`, 's'));
  check(`camera data of an iPhone photo is read, placed in ${two ? 'two steps' : 'one step'}`, t === true, t);
}
// the plans of AI programs are often longer than the first 64 kB, which is all that the reader of camera data sees of a file
{
  const plan = withData(Buffer.from([0xff, 0xd8]), {
      271: 'workflow:' + JSON.stringify({ nodes: [], links: [], about: 'x'.repeat(95e3) }),
      272: 'prompt:{"3":{"class_type":"KSampler","inputs":{"seed":1}},"6":{"class_type":"CLIPTextEncode","inputs":{"text":"a lighthouse in a storm"}}}',
    }).subarray(6), // without the marks of a JPEG
    len = Buffer.alloc(4);
  len.writeUInt32LE(plan.length);
  for (const [name, type, file] of [
    ['long.webp', 'image/webp', Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPEXIF'), len, plan])],
    ['long.heic', 'image/heic', photo(false, plan)],
  ]) {
    await drop(0, [name, type, file]);
    t = await shows(new RegExp(name + '.*notes of ComfyUI.*a lighthouse in a storm', 's'));
    check(`the long plan of an AI program is read in ${name}`, t === true, t);
  }
}

// a whole iPhone photo: decoded here where the browser cannot do it
await drop(0, ['IMG_2.HEIC', '', HEIC]);
const arrived = await p.waitForSelector('.imgbox figure', { timeout: 20000 }).catch(() => null);
check('a whole iPhone photo is opened', arrived, (await result.innerText()).slice(0, 900));
const halves = () =>
  p.evaluate(() => {
    const c = document.querySelector('.imgbox canvas, .evpic') || document.createElement('canvas'),
      x = c.getContext('2d'),
      at = u => [...x.getImageData(Math.round(c.width * u), c.height / 2, 1, 1).data];
    return { w: c.width, k: c.height, l: at(0.25), r: at(0.75) };
  });
const red = d => Math.abs(d[0] - 200) < 25 && d[1] < 60 && d[2] < 60,
  blue = d => d[0] < 60 && d[1] < 90 && Math.abs(d[2] - 200) < 25;
t = await halves();
check('an iPhone photo is shown, in its own colours', t.w === 64 && t.k === 48 && red(t.l) && blue(t.r), t);
check('and can be saved as a JPEG', await result.getByRole('button', { name: 'Save a JPEG copy' }).isVisible());

/* ---- what programs that make pictures with AI write into a file ---- */
const crc = b => {
    let c = ~0;
    for (const x of b)
      for (let k = 0, v = (c ^ x) & 255; k < 8 || ((c = (c >>> 8) ^ v), 0); k++) v = v & 1 ? (v >>> 1) ^ 0xedb88320 : v >>> 1;
    return ~c >>> 0;
  },
  chunk = (kind, body) => {
    const b = Buffer.concat([Buffer.from(kind), Buffer.from(body, 'latin1')]);
    return Buffer.concat([be(4, b.length - 4), b, be(4, crc(b))]);
  },
  drawn = async (type, w = 64, k = 48) =>
    Buffer.from(
      await p.evaluate(
        async ([type, w, k]) => {
          const c = Object.assign(document.createElement('canvas'), { width: w, height: k }),
            x = c.getContext('2d');
          for (let i = 0; i < 90; i++) {
            x.fillStyle = `hsl(${(i * 67) % 360} 60% ${20 + ((i * 29) % 60)}%)`;
            x.fillRect((i * 131) % w, (i * 71) % k, w / 9, k / 7);
          }
          const b = await new Promise(r => c.toBlob(r, type, 0.9));
          return [...new Uint8Array(await b.arrayBuffer())];
        },
        [type, w, k],
      ),
    ),
  png = await drawn('image/png'),
  withText = (name, text) => Buffer.concat([png.subarray(0, 33), chunk('tEXt', `${name}\0${text}`), png.subarray(33)]);
check('the test writes PNG parts as the rules ask', crc(Buffer.from('IEND')) === 0xae426082);
await drop(0, [
  'sailor.png',
  'image/png',
  withText(
    'parameters',
    'portrait of a sailor, harbour\nNegative prompt: blurry\nSteps: 20, Sampler: Euler a, CFG scale: 7, Seed: 1234, Size: 512x512, Model: v1-5-pruned',
  ),
]);
t = await shows(/notes of Stable Diffusion.*portrait of a sailor, harbour.*Model: v1-5-pruned/s);
check('the notes of Stable Diffusion are read, with prompt and model', t === true, t);
check('and it is not said that no label was found', !/No label about AI/.test(await result.innerText()));
await result.getByText('The whole note of the AI program').click();
check(
  'the whole note can be read',
  await result
    .locator('pre')
    .getByText(/Negative prompt: blurry/)
    .isVisible(),
);
await drop(0, [
  'nodes.png',
  'image/png',
  withText(
    'prompt',
    '{"3":{"class_type":"KSampler","inputs":{"seed":1}},"6":{"class_type":"CLIPTextEncode","inputs":{"text":"a red boat"}}}',
  ),
]);
t = await shows(/notes of ComfyUI.*a red boat/s);
check('those of ComfyUI too', t === true, t);
await drop(0, [
  'pair.png',
  'image/png',
  withText(
    'prompt',
    '{"3":{"class_type":"KSampler","inputs":{"positive":["6",0],"negative":["7",0]}},"6":{"class_type":"CLIPTextEncode","inputs":{"text":"a red boat"}},"7":{"class_type":"CLIPTextEncode","inputs":{"text":"blurry, people"}}}',
  ),
]);
t = await shows(/a red boat\s*Not wanted in the picture: blurry, people/);
check('words that were to be kept out are named as that', t === true, t);
await drop(0, ['words.png', 'image/png', withText('prompt', 'a small house by the sea')]);
t = await shows(/has a note called “prompt”.*a small house by the sea/s);
check('a note called "prompt" is pointed out', t === true && !/No label about AI/.test(await result.innerText()), t);
await drop(0, ['plain.png', 'image/png', withText('Comment', 'taken from the pier')]);
t = await shows(/No label about AI or editing was found/);
check('an ordinary remark is no sign of AI', t === true, t);

/* ---- the preview inside a photo ---- */
const own = await drawn('image/jpeg', 640, 480),
  jpg = own,
  // the photo itself, made smaller, as a camera does it
  inside = Buffer.from(
    await p.evaluate(
      async b => {
        const c = Object.assign(document.createElement('canvas'), { width: 160, height: 120 }),
          x = c.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(await createImageBitmap(new Blob([new Uint8Array(b)])), 0, 0, 160, 120);
        const o = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
        return [...new Uint8Array(await o.arrayBuffer())];
      },
      [...jpg],
    ),
  ),
  other = await p.evaluate(
    async b => {
      const i = await createImageBitmap(new Blob([new Uint8Array(b)])),
        c = Object.assign(document.createElement('canvas'), { width: 160, height: 120 }),
        x = c.getContext('2d');
      x.drawImage(i, 0, 0);
      x.fillStyle = '#f00';
      x.fillRect(50, 40, 45, 60);
      const o = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
      return [...new Uint8Array(await o.arrayBuffer())];
    },
    [...inside],
  ),
  // camera data with only a preview: first list empty, second list says where the preview is
  carrying = (b, jpg = own) => {
    const entry = (tag, v) => Buffer.concat([be(2, tag), be(2, 4), be(4, 1), be(4, v)]),
      tiff = Buffer.concat([
        Buffer.from('MM\0*'),
        be(4, 8),
        be(2, 0),
        be(4, 14),
        be(2, 2),
        entry(0x201, 44),
        entry(0x202, b.length),
        be(4, 0),
        Buffer.from(b),
      ]),
      body = Buffer.concat([Buffer.from('Exif\0\0'), tiff]);
    return Buffer.concat([jpg.subarray(0, 2), Buffer.from([0xff, 0xe1]), be(2, body.length + 2), body, jpg.subarray(2)]);
  };
await drop(0, ['same.jpg', 'image/jpeg', carrying(inside)]);
t = await shows(/small preview inside the file, 160 × 120 pixels.*It shows the same as the picture/s);
check('the preview inside a photo is shown', t === true, t);
check('and gives no alarm when it fits', !/shows something else/.test(await result.innerText()));
await drop(0, ['swapped.jpg', 'image/jpeg', carrying(other)]);
t = await shows(/preview inside shows something else than the picture/);
check('a preview that shows something else is named', t === true, t);

// the notes of a camera or a program can push the preview behind the first 64 kB, which is all that the reader of camera data looks at
t = await p.evaluate(
  async ([photo, ...previews]) => {
    const { previewOf } = await import(new URL('js/inv/comparing.js', document.baseURI)),
      { exifr } = await import(new URL('vendor/exifr.js', document.baseURI)),
      img = await createImageBitmap(new Blob([new Uint8Array(photo)])),
      out = [];
    for (const low of [false, true])
      for (const preview of previews) {
        // first list: a note of 90 kB; second list: where the preview is, and how long
        const long = 9e4,
          at = 26 + long + 30,
          b = new Uint8Array(at + preview.length),
          v = new DataView(b.buffer);
        b.set(low ? [0x49, 0x49, 42, 0] : [0x4d, 0x4d, 0, 42]);
        v.setUint32(4, 8, low);
        let i = 8;
        const entry = (tag, kind, n, x) => {
          v.setUint16(i, tag, low);
          v.setUint16(i + 2, kind, low);
          v.setUint32(i + 4, n, low);
          v.setUint32(i + 8, x, low);
          i += 12;
        };
        v.setUint16(i, 1, low);
        i += 2;
        entry(0x927c, 7, long, 26);
        v.setUint32(i, 26 + long, low);
        i = 26 + long;
        v.setUint16(i, 2, low);
        i += 2;
        entry(513, 4, 1, at);
        entry(514, 4, 1, preview.length);
        b.set(preview, at);
        out.push((await previewOf(b.buffer, exifr, img))?.text || 'none');
      }
    return out;
  },
  [own, inside, other].map(b => [...b]),
);
check(
  'a preview far behind long notes is found, whichever end comes first in its numbers',
  t.length === 4 && t.every((x, i) => (i % 2 ? /shows something else/ : /shows the same/).test(x)),
  t,
);

// a narrow preview of the whole picture: one of its lines is more than a hundredth of it
const narrow = await p.evaluate(async () => {
  const P = await import(new URL('js/inv/picture.js', document.baseURI)),
    c = Object.assign(document.createElement('canvas'), { width: 1600, height: 720 }),
    x = c.getContext('2d'),
    save = async c => [...new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))).arrayBuffer())],
    bars = f => {
      const o = Object.assign(document.createElement('canvas'), { width: 160, height: 120 }),
        y = o.getContext('2d');
      y.fillRect(0, 0, 160, 120);
      f(y);
      return save(o);
    };
  for (let i = 0; i < 160; i++) {
    x.fillStyle = `hsl(${(i * 67) % 360} 60% ${20 + ((i * 29) % 60)}%)`;
    x.fillRect((i * 977) % 1600, (i * 571) % 720, 30 + ((i * 41) % 170), 20 + ((i * 53) % 110));
  }
  const sheet = (w, k) => Object.assign(document.createElement('canvas'), { width: w, height: k }),
    whole = P.shrink(c, 160, 72),
    // other shapes under a bright sky, which leaves traces in the bars when the preview is saved as a poor JPEG
    shaped = async (w, k, q) => {
      const big = sheet(w, k),
        b = big.getContext('2d'),
        tiny = sheet(160, 120),
        y = tiny.getContext('2d'),
        f = Math.min(160 / w, 120 / k),
        [W, K] = [Math.round(w * f), Math.round(k * f)];
      b.drawImage(c, 0, 0, Math.max(w, (k * 1600) / 720), Math.max(k, (w * 720) / 1600));
      b.fillStyle = '#fffd';
      b.fillRect(0, 0, w, k * 0.3);
      b.fillRect(0, k * 0.9, w, k);
      y.fillRect(0, 0, 160, 120);
      y.drawImage(P.shrink(big, W, K), (160 - W) >> 1, (120 - K) >> 1);
      const poor = await new Promise(r => tiny.toBlob(r, 'image/jpeg', q));
      return [await save(big), [...new Uint8Array(await poor.arrayBuffer())]];
    },
    // the same photo saved upright by a program that forgot its preview
    up = sheet(720, 1600),
    u = up.getContext('2d');
  u.setTransform(0, 1, -1, 0, 720, 0);
  u.drawImage(c, 0, 0);
  const less = sheet(1440, 720);
  less.getContext('2d').drawImage(c, 0, 0);
  return {
    photo: await save(c),
    up: await save(up),
    less: await save(less),
    small: await save(whole),
    barred: await bars(y => y.drawImage(whole, 0, 24)),
    camera: await shaped(1200, 800, 0.45),
    double: await shaped(1200, 600, 0.45),
    panorama: await shaped(1800, 300, 0.7),
    upright: await shaped(540, 1200, 0.7),
  };
});
for (const [name, photo, small] of [
  ['small', narrow.photo, narrow.small],
  ['between black bars', narrow.photo, narrow.barred],
  ['of a photo that was only turned', narrow.up, narrow.barred],
  ['of a usual camera, poorly saved', ...narrow.camera],
  ['twice as wide as high, poorly saved', ...narrow.double],
  ['of a panorama', ...narrow.panorama],
  ['of an upright photo', ...narrow.upright],
]) {
  await drop(0, [`${name}.jpg`, 'image/jpeg', carrying(small, Buffer.from(photo))]);
  t = await shows(new RegExp(`${name}\\.jpg.*small preview inside the file.*It shows the same as the picture`, 's'));
  check(`no alarm for a narrow preview ${name}`, t === true && !/shows more than/.test(await result.innerText()), t);
}
await drop(0, ['less.jpg', 'image/jpeg', carrying(narrow.barred, Buffer.from(narrow.less))]);
t = await shows(/preview inside shows more than the picture, so the picture was probably cut/);
check('but one that shows a tenth more is named', t === true, t);

/* ---- videos ---- */
await drop(0, ['IMG_3.MOV', 'video/quicktime', MOV]);
t = await shows(
  /Kind\s*Video.*Taken\s*1 May 2026, 14:04 on the camera’s own clock, UTC\+2.*Camera\s*Apple iPhone 16 Pro.*Position\s*48\.85830, 2\.29450, 35 m above sea level.*Length\s*0\.4 seconds.*32 × 32 pixels, 25 pictures a second, H\.264/s,
);
check('a video says when, where and with what it was taken', t === true, t);
const geo = result.getByRole('link', { name: 'Open in Geolocation' });
check(
  'and opens in Geoint with place and time',
  /#\/investigate\/geoint\/48\.858300,2\.294500\/t=2026-05-01T12%3A04%3A05Z/.test(await geo.getAttribute('href')),
  await geo.getAttribute('href'),
);
{
  const value = text => box('data', be(4, 1), be(4, 0), text),
    plan = JSON.stringify({
      prompt:
        '{"1":{"class_type":"KSampler","inputs":{}},"6":{"class_type":"CLIPTextEncode","inputs":{"text":"a dragon over a city"}}}',
    });
  await drop(0, [
    'dragon.mp4',
    'video/mp4',
    Buffer.concat([
      box('ftyp', 'isom', be(4, 0)),
      box('moov', box('udta', box('meta', be(4, 0), box('hdlr', Buffer.alloc(24)), box('ilst', box('desc', value(plan)))))),
    ]),
  ]);
  t = await shows(/notes of ComfyUI.*this video was made or changed by AI.*a dragon over a city/s);
  check('the notes of an AI program in a video are read', t === true, t);
  const all = await result.innerText();
  check('and not said to be missing, nor shown as a description', !/No label about AI|Description/.test(all), all.slice(0, 900));
}
await drop(0, ['ramp.webm', 'video/webm', WEBM]);
t = await shows(/Length\s*1 second(?!s).*64 × 48 pixels, 10 pictures a second, VP8.*Title\s*Harbour.*written by FFmpeg/s);
check('a WebM file is read as well', t === true, t);
if (chromium) {
  const vid = result.locator('video'),
    ready = () =>
      p.waitForFunction(() => document.querySelector('video')?.readyState >= 2 && !document.querySelector('video').seeking);
  await ready();
  for (let i = 0; i < 4; i++) {
    await result.getByRole('button', { name: 'One picture on' }).click();
    await ready();
    await p.waitForTimeout(120);
  }
  t = await result.locator('.vstep .mono').innerText();
  check('the video goes on picture by picture', t === '0:00.400', t);
  await result.getByRole('button', { name: 'One picture back' }).click();
  await ready();
  await p.waitForTimeout(120);
  await result.getByRole('button', { name: 'Take this picture' }).click();
  t = await shows(/ramp at 0-00\.300\.png.*Taken from\s*ramp\.webm, at 0:00\.300.*Picture\s*64 × 48 pixels/s);
  check('a picture is taken out of it and looked into', t === true, t);
  const grey = (await halves()).l[0];
  check('it is the right one', Math.abs(grey - 70) < 14, grey);
  await result.getByRole('button', { name: 'Back to the video' }).click();
  await vid.waitFor();
  check('and the way back leads to the video', true);
}

const utf16 = s => '\\376\\377' + [...s].map(c => '\\000' + c).join('');
await drop(0, [
  'a.pdf',
  'application/pdf',
  Buffer.from(
    `%PDF-1.7\n1 0 obj<</Linearized 1>>endobj\n3 0 obj<</Title (Chapter 1: Introduction)/Parent 9 0 R>>endobj\n2 0 obj<</Title (Real \\(final\\) title)/Author(${utf16('Ann')})/CreationDate(D:20260203104500+01'00')>>endobj\ntrailer<</Info 2 0 R>>\n%%EOF\ntrailer<</Info 2 0 R>>\n%%EOF\n`,
    'latin1',
  ),
]);
t = await shows(/Real \(final\) title.*Ann.*2026-02-03 10:45 UTC\+01:00.*Saved versions inside\s*1$/s);
check('PDF details come from its own entry, and a web PDF counts as one version', t === true, t);

const label = (kind, from = '') =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe1]),
    Buffer.from([0, kind.length + 31]),
    Buffer.from('http://ns.adobe.com/xap/1.0/\0' + kind + from),
    Buffer.from([0xff, 0xd9]),
  ]);
await drop(0, ['p.jpg', 'image/jpeg', label('digitalsourcetype/compositeWithTrainedAlgorithmicMedia')]);
t = await shows(/parts of the picture were made or changed with AI/);
check('a partly edited picture is not called made by AI', t === true, t);
check('and not also the other', !/was made by AI/.test(await result.innerText()));
await drop(0, ['p.jpg', 'image/jpeg', label('digitalsourcetype/trainedAlgorithmicMedia')]);
t = await shows(/was made by AI\. Labels can be added or removed/);
check('a made picture is', t === true, t);
await drop(0, ['p.jpg', 'image/jpeg', label('nothing')]);
t = await shows(/No label about AI or editing was found\. That proves nothing/);
check('no label proves nothing', t === true, t);

/* ---- comparing on the screen ---- */
const copies = await p.evaluate(
  async b => {
    const i = await createImageBitmap(new Blob([new Uint8Array(b)])),
      make = async (w, k, f) => {
        const c = Object.assign(document.createElement('canvas'), { width: w, height: k });
        f(c.getContext('2d'));
        const o = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
        return [...new Uint8Array(await o.arrayBuffer())];
      };
    return {
      cut: await make(576, 432, x => x.drawImage(i, -32, -24)),
      turned: await make(480, 640, x => (x.setTransform(0, 1, -1, 0, 480, 0), x.drawImage(i, 0, 0))),
      altered: await make(640, 480, x => (x.drawImage(i, 0, 0), (x.fillStyle = '#e8e2d0'), x.fillRect(300, 200, 110, 90))),
    };
  },
  [...jpg],
);
await drop(
  1,
  ['first.jpg', 'image/jpeg', jpg],
  ['again.jpg', 'image/jpeg', jpg],
  ['cut.jpg', 'image/jpeg', copies.cut],
  ['turned.jpg', 'image/jpeg', copies.turned],
  ['altered.jpg', 'image/jpeg', copies.altered],
);
const said = p.getByRole('list', { name: 'Result of the comparison' }).locator('> li');
await said.first().waitFor({ timeout: 30000 });
t = await said.allInnerTexts();
check('the same file is called that', /Same file/.test(t[0]), t[0]);
// the small picture stands beside its words and leaves them room, on a computer and on a phone
for (const [on, width, height] of [
  ['phone', 390, 844],
  ['computer', 1280, 800],
]) {
  const had = p.viewportSize();
  await p.setViewportSize({ width, height });
  const size = await said.evaluateAll(l =>
    l.map(x =>
      [x.querySelector('.top .grow'), x.querySelector('.top button')].map(e => {
        const r = e?.getBoundingClientRect();
        return r && [r.width, r.height];
      }),
    ),
  );
  check(
    `on a ${on} the result is read in lines, not letter by letter`,
    size.length === 4 && size.every(([words]) => words[0] > 200 && words[1] < 130) && size[0][1]?.[0] >= 40 && size[0][1][0] < 90,
    size,
  );
  await p.setViewportSize(had);
}
check('a cut copy is the same picture, and how much of it is left is said', /Same picture, cut.*shows 81% of/s.test(t[1]), t[1]);
check('a turned copy too', /Same picture, turned by 90°/.test(t[2]), t[2]);
check('one that was changed in a part says so', /parts differ.*One part differs, \d% of what both show/s.test(t[3]), t[3]);
check(
  'and the part is marked on both pictures',
  await said.nth(3).evaluate(l => {
    const c = l.querySelectorAll('.pair canvas'),
      at = (n, u, v) => [...c[n].getContext('2d').getImageData(c[n].width * u, c[n].height * v, 1, 1).data];
    // the middle of the changed part is as bright as before, a corner far away is dark
    return c.length === 2 && at(1, 0.55, 0.5)[0] > 200 && Math.max(...at(1, 0.03, 0.97).slice(0, 3)) < 110;
  }),
);

{
  const wide = await said.nth(3).locator('.pair canvas').first().evaluate(c => c.getBoundingClientRect().width); // prettier-ignore
  check('on a wide screen the two are large', wide > 300, wide);
  await said.nth(3).getByRole('button', { name: 'See altered.jpg large' }).click();
  const box = p.getByRole('dialog', { name: 'Look closely' }),
    big = box.locator('.flip'),
    // the middle of the part that was pasted in, which is what is shown at first
    spot = () =>
      big.locator('canvas').evaluate(c => [...c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data].slice(0, 3)),
    pale = d => Math.abs(d[0] - 0xe8) + Math.abs(d[1] - 0xe2) + Math.abs(d[2] - 0xd0) < 40;
  await big.waitFor();
  check('a press shows the changed part large', pale(await spot()), await spot());
  await big.click();
  check('another one the first picture at the same spot', !pale(await spot()), await spot());
  check(
    'and says which it is',
    (await box.getByRole('button', { name: 'First: first.jpg' }).getAttribute('aria-pressed')) === 'true' &&
      /^first\.jpg/.test(await big.getAttribute('aria-label')),
  );
  await box.getByLabel('What to look at').selectOption({ label: 'The whole picture' });
  const shape = await big.locator('canvas').evaluate(c => c.width / c.height);
  check('the whole picture can be seen too', Math.abs(shape - 4 / 3) < 0.02, shape);
  await box.getByRole('button', { name: 'Close' }).click();
  await said.nth(1).getByRole('button', { name: 'See cut.jpg large' }).click();
  await big.waitFor();
  const edge = await big.locator('canvas').evaluate(c => [...c.getContext('2d').getImageData(3, 3, 1, 1).data].slice(0, 3));
  check('what was cut off stays empty', Math.max(...edge) < 12, edge);
  await p.keyboard.press('Escape');
  await box.waitFor({ state: 'detached' });
}

await drop(1, ['one.txt', 'image/png', 'not a picture'], ['two.txt', 'image/png', 'nor this']);
await p
  .getByText(/Not compared, because this browser cannot open them: one\.txt, two\.txt/)
  .waitFor({ timeout: 5000 })
  .then(
    () => check('files that cannot be compared are named', true),
    () => check('files that cannot be compared are named', false),
  );

/* ---- evidence ---- */
await p.evaluate(() => (location.hash = '#/investigate/evidence'));
const list = p.locator('.panel', { has: p.getByRole('heading', { name: 'Evidence in this case' }) }),
  logs = () => p.evaluate(async () => (await import(new URL('js/inv/model.js', document.baseURI))).M.c.log.map(l => l.text));
await list.waitFor();
await drop(0, ['note.txt', 'text/plain', 'hello'], ['=b/ad:name?.bin', 'application/octet-stream', Buffer.alloc(3000, 7)]);
check(
  'two files are kept',
  await list
    .getByText('2 files')
    .waitFor({ timeout: 10000 })
    .then(
      () => true,
      () => false,
    ),
  [await list.innerText(), await p.locator('#toasts').innerText()],
);
await drop(0, ['IMG_2.HEIC', '', HEIC]);
await list.getByText('3 files').waitFor();
await list.getByText('IMG_2.HEIC').click();
if (chromium) {
  await p.locator('canvas.evpic').waitFor({ timeout: 20000 });
  t = await halves();
  check('an iPhone photo can be looked at in the evidence room', red(t.l) && blue(t.r), t);
}
p.once('dialog', d => d.accept());
await list.getByRole('button', { name: 'Delete IMG_2.HEIC' }).click();
await list.getByText('2 files').waitFor();
await drop(0, ['same.txt', 'text/plain', 'hello']);
await p.getByText(/Already kept as “note\.txt”/).waitFor();
check('the same file is kept once', await list.getByText('2 files').isVisible());
await list.getByLabel('Note on note.txt').fill('from the harbour');
await list.getByLabel('Note on note.txt').press('Tab');
await p.waitForTimeout(300);
check(
  'a changed note is logged',
  (await logs()).some(l => /Note on “note\.txt” changed from nothing to “from the harbour”/.test(l)),
  await logs(),
);
await list.getByRole('button', { name: 'Check all fingerprints' }).click();
await list
  .getByText(/Unchanged, checked/)
  .first()
  .waitFor();
check('the check says when and for which file', (await list.getByText(/Unchanged, checked/).count()) === 2);

const [dl] = await Promise.all([p.waitForEvent('download'), list.getByRole('button', { name: 'Export everything' }).click()]),
  zip = await unzip(new Blob([await fs.readFile(await dl.path())])),
  names = [...zip.keys()];
check(
  'everything goes into one ZIP file',
  names.length === 5 &&
    zip.has('evidence/files/001-note.txt') &&
    (await zip.get('evidence/files/001-note.txt').text()) === 'hello',
  names,
);
check(
  'odd characters in names are made safe',
  names.some(n => /002-=b_ad_name_\.bin$/.test(n)),
  names,
);
const back = JSON.parse(await zip.get('evidence/list.json').text());
check(
  'with the list, notes and fingerprints',
  back[0].note === 'from the harbour' && back[0].sha === crypto.createHash('sha256').update('hello').digest('hex'),
  back,
);
check('the case log goes along', /changed from nothing/.test(await zip.get('evidence/log.csv').text()));
const again = await p.evaluate(async () => {
  const E = await import(new URL('js/inv/evidence.js', document.baseURI)),
    { M } = await import(new URL('js/inv/model.js', document.baseURI)),
    z = await E.pack(M.c.id, [['case.json', '{"a":1}']]),
    ok = await E.unpack(z),
    // one byte of the kept text is changed on the way
    b = new Uint8Array(await z.arrayBuffer()),
    at = new TextDecoder('latin1').decode(b).indexOf('hello');
  b[at] = 72;
  const no = await E.unpack(new Blob([b]));
  return {
    n: ok.files.length,
    bad: ok.bad,
    text: ok.text,
    same: await ok.files[0].blob.text(),
    type: ok.files[0].type,
    no: no.bad,
    noText: await E.unpack(new Blob(['x'])).catch(e => e.message),
  };
});
check(
  'the ZIP can be read back',
  again.n === 2 && !again.bad.length && again.text === '{"a":1}' && again.same === 'hello' && again.type === 'text/plain',
  again,
);
check('a file changed on the way is named', String(again.no) === 'note.txt', again);
check('something else is refused with a sentence', /not a ZIP file/.test(again.noText), again);

const asked = [];
p.on('dialog', d => (asked.push(d.message()), d.accept()));
await list.getByRole('button', { name: 'Delete note.txt' }).click();
check(
  'a deleted file leaves the list',
  await list
    .getByText('1 file')
    .waitFor({ timeout: 10000 })
    .then(
      () => true,
      () => false,
    ),
  [(await list.innerText()).slice(0, 300), await p.locator('#toasts').innerText(), asked, errs],
);
check(
  'a deletion is logged with the fingerprint',
  (await logs()).some(l => /Evidence deleted: note\.txt, SHA-256 2cf24dba/.test(l)),
  await logs(),
);

const url = p.getByLabel('Address of a page');
await url.fill('https://example.org/a b');
await p.getByRole('button', { name: 'Keep', exact: true }).click();
await p.getByText('The address alone does not keep the page').waitFor();
check('an address without text is not kept as a page', await list.getByText('1 file').isVisible());
await p.getByLabel('Text of the page or what it shows').fill('Seen today');
await p.getByRole('button', { name: 'Keep', exact: true }).click();
await list.getByText('2 files').waitFor();
await list.getByText('example.org_a_b.txt').click();
await p.getByText('Text entered by hand').waitFor();
check('a page shows in the preview and says that a person typed it', true);
await url.fill('');
await p.getByRole('button', { name: 'Archive it publicly' }).click();
check(
  'archiving without an address says what is missing',
  await p.getByText('Type the address of the page first').first().isVisible(),
);
check('no page errors', !errs.length, errs);
await ctx.close();
{
  const c = await context(br, phone);
  for (const tab of ['media', 'evidence']) {
    const { p } = await open(c, srv.base, '#/investigate/' + tab);
    await p.locator('.drop:visible').first().waitFor();
    check(`${tab} fits a phone`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await p.close();
  }
  {
    const { p } = await open(c, srv.base, '#/investigate/media');
    const [f] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.drop:visible').first().click()]);
    await f.setFiles({ name: 'small.png', mimeType: 'image/png', buffer: png });
    await p.getByText('SHA-256').waitFor();
    const y = await p.getByRole('heading', { name: 'Result' }).evaluate(e => e.getBoundingClientRect().top);
    check('on a phone the result comes into view by itself', y >= 0 && y < 330, y);
    const low = await p.evaluate(() =>
      [...document.querySelectorAll('.roomy .btn, .roomy select')]
        .filter(e => e.offsetParent)
        .map(e => [e.textContent.slice(0, 30), e.getBoundingClientRect().height])
        .filter(x => x[1] < 39.5),
    );
    check('and every button there is large enough for a finger', !low.length, low);
  }
  await c.close();
}
/* Firefox asks the person whether the site may keep data, and gives no answer until then */
{
  const c = await context(br);
  await c.addInitScript(() => {
    navigator.storage.persisted = async () => false;
    navigator.storage.persist = () => new Promise(() => {});
  });
  const { p } = await open(c, srv.base, '#/investigate/evidence');
  const [f] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.drop:visible').first().click()]);
  await f.setFiles(['a.txt', 'b.txt', 'c.txt'].map(n => ({ name: n, mimeType: 'text/plain', buffer: Buffer.from(n) })));
  check(
    'several files are kept while the browser still asks about storage',
    await p
      .getByText('3 files')
      .first()
      .waitFor({ timeout: 8000 })
      .then(
        () => true,
        () => false,
      ),
  );
  await c.close();
}
await br.close();
srv.close();
done();
