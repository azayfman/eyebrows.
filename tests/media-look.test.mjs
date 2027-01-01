// Media forensics: kinds of files that no browser shows, what a photo says about its place and its clock, and the large view of a picture.
// All files are made up here.
import { serve, browser, context, open, checks, phone, chromium, together } from './lib.mjs';
import { kindOf } from '../js/inv/picture.js';
import { isCut, rawData } from '../js/inv/raw.js';
const { check, done } = checks('media-look'),
  srv = await serve(),
  br = await browser();

/* ---- files: lists of tags, as TIFF and most raw photos have them ---- */
const le = (size, ...l) => {
    const b = Buffer.alloc(size * l.length);
    l.forEach((v, i) => b.writeUIntLE(v, i * size, size));
    return b;
  },
  short = (...l) => [3, le(2, ...l), l.length],
  long = (...l) => [4, le(4, ...l), l.length],
  text = s => [2, Buffer.from(s + '\0'), s.length + 1],
  parts = (...l) => [5, le(4, ...l), l.length / 2], // numbers as fractions
  byte = (...l) => [1, le(1, ...l), l.length];
/** Puts a file together: add(bytes) gives the place they got, list({ tag: value }) too; done(place of the first list). */
function tiff(head = [73, 73, 42, 0]) {
  let b = Buffer.from([...head, 0, 0, 0, 0]);
  const add = x => {
    const at = b.length;
    b = Buffer.concat([b, x, Buffer.alloc(x.length % 2)]);
    return at;
  };
  return {
    add,
    list(tags) {
      const rows = Object.entries(tags).map(([tag, [type, data, n]]) => {
        const r = Buffer.alloc(12);
        r.writeUInt16LE(+tag, 0);
        r.writeUInt16LE(type, 2);
        r.writeUInt32LE(n, 4);
        if (data.length <= 4) data.copy(r, 8);
        else r.writeUInt32LE(add(data), 8);
        return r;
      });
      return add(Buffer.concat([le(2, rows.length), ...rows, Buffer.alloc(4)]));
    },
    done(at) {
      b.writeUInt32LE(at, 4);
      return b;
    },
  };
}
const TAKEN = '2026:05:01 13:04:07',
  GPS = {
    1: text('S'),
    2: parts(33, 1, 51, 1, 2448, 100),
    3: text('E'),
    4: parts(151, 1, 12, 1, 5508, 100),
    5: byte(0),
    6: parts(3512, 100),
    7: parts(3, 1, 4, 1, 5, 1),
    16: text('M'),
    17: parts(12345, 100),
    29: text('2026:05:01'),
    31: parts(4732, 1000),
  };
const scan = (() => {
    const t = tiff(),
      at = t.add(Buffer.alloc(30000, 120));
    return t.done(t.list({ 256: short(100), 257: short(100), 258: short(8), 259: short(1), 262: short(2), 273: long(at), 277: short(3), 279: long(30000) })); // prettier-ignore
  })(),
  /** A raw photo: a list with the camera, one for the dots of the sensor, and in a DNG a mark of its own. */
  raw = ({ make, dng, inside, head }) => {
    const t = tiff(head),
      dots = t.add(Buffer.alloc(2000, 7)),
      sensor = t.list({ 259: short(1), 262: short(32803), 273: long(dots), 279: long(2000) }),
      exif = t.list({ 33434: parts(1, 80), 33437: parts(35, 10), 34855: short(400), 36867: text(TAKEN) }),
      pic = inside && t.add(inside);
    return t.done(
      t.list({
        271: text(make),
        272: text('Model One'),
        ...(inside && { 273: long(pic), 279: long(inside.length) }),
        330: long(sensor),
        34665: long(exif),
        ...(dng && { 50706: byte(1, 4, 0, 0) }),
      }),
    );
  },
  big = (...l) => {
    const b = Buffer.alloc(4 * l.length);
    l.forEach((v, i) => b.writeUInt32BE(v, i * 4));
    return b;
  },
  box = (kind, ...b) => {
    const all = Buffer.concat(b.map(x => Buffer.from(x)));
    return Buffer.concat([big(all.length + 8), Buffer.from(kind, 'latin1'), all]);
  },
  alone = tags => {
    const t = tiff();
    return t.done(t.list(tags));
  },
  cr3 = Buffer.concat([
    box('ftyp', 'crx ', big(1), 'crx isom'),
    box(
      'moov',
      box(
        'uuid',
        Buffer.alloc(16, 9),
        box('CMT1', alone({ 271: text('Canon'), 272: text('Canon EOS R5') })),
        box('CMT2', alone({ 33434: parts(1, 80), 34855: short(400), 36867: text(TAKEN), 36881: text('+10:00') })),
        box('CMT4', alone(GPS)),
      ),
    ),
  ]),
  /** A recording: one track of sound, and no picture. */
  sound = brand =>
    Buffer.concat([
      box('ftyp', brand, big(0)),
      box(
        'moov',
        box('mvhd', big(0, 0, 0, 1000, 65000), Buffer.alloc(80)),
        box(
          'trak',
          box(
            'mdia',
            box('hdlr', big(0, 0), 'soun', Buffer.alloc(12)),
            box('minf', box('stbl', box('stsd', big(0, 1, 36), 'mp4a', Buffer.alloc(28)))),
          ),
        ),
      ),
      box('mdat', Buffer.alloc(50)),
    ]);

/* ---- what a file is ---- */
const file = (b, name = 'x') => new File([b], name);
for (const [name, b, is] of [
  ['a scan', scan, 'TIFF'],
  ['a raw photo of a phone', raw({ make: 'Apple', dng: true }), 'Raw photo (DNG)'],
  ['one of a Nikon', raw({ make: 'NIKON CORPORATION' }), 'Raw photo (Nikon NEF)'],
  ['one of a Sony', raw({ make: 'SONY' }), 'Raw photo (Sony ARW)'],
  ['one of an Olympus', raw({ make: 'OLYMPUS', head: [73, 73, 82, 79] }), 'Raw photo (Olympus ORF)'],
  ['one of a Panasonic', raw({ make: 'Panasonic', head: [73, 73, 85, 0] }), 'Raw photo (Panasonic RW2)'],
  ['one of a Fujifilm', Buffer.from('FUJIFILMCCD-RAW 0201'), 'Raw photo (Fujifilm RAF)'],
  ['an older one of a Canon', Buffer.concat([tiff().done(16), Buffer.from('CR\x02\0')]), 'Raw photo (Canon CR2)'],
  ['a newer one of a Canon', cr3, 'Raw photo (Canon CR3)'],
  ['a voice memo', sound('M4A '), 'Audio'],
  ['a film', Buffer.concat([box('ftyp', 'isom', big(0))]), 'Video'],
])
  check(`${name} is called what it is`, (await kindOf(file(b))) === is, await kindOf(file(b)));
check('a whole scan is not called cut off', !(await isCut(file(scan), 'TIFF')));
check('but half of one is', await isCut(file(scan.subarray(0, 20000)), 'TIFF'));
{
  const { ex } = await rawData(file(cr3), 'Raw photo (Canon CR3)');
  check(
    'the camera data of a newer Canon is read',
    ex.Model === 'Canon EOS R5' && ex.ISO === 400 && ex.ExposureTime === 1 / 80 && ex.DateTimeOriginal === TAKEN && Math.abs(ex.latitude + 33.8568) < 1e-4 && Math.abs(ex.longitude - 151.2153) < 1e-4, // prettier-ignore
    ex,
  );
  const o = await rawData(file(raw({ make: 'OLYMPUS', head: [73, 73, 82, 79] })), 'Raw photo (Olympus ORF)');
  check('one that begins with letters of its own gets the usual ones for the reader', [...new Uint8Array(await o.source.arrayBuffer())].slice(0, 8).join() === [...raw({ make: 'OLYMPUS' }).subarray(0, 8)].join()); // prettier-ignore
}

/* ---- the screen ---- */
/** A page with the desk, and what every part below uses. */
async function desk(opts) {
  const ctx = await context(br, opts),
    { p, errs } = await open(ctx, srv.base, '#/investigate/media'),
    result = p.locator('.panel', { has: p.getByRole('heading', { name: 'Result' }) }).locator('.body');
  await p.locator('.drop:visible').first().waitFor();
  return {
    p,
    result,
    drop: async (name, b) => {
      const [c] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.drop:visible').first().click()]);
      await c.setFiles({ name, mimeType: '', buffer: Buffer.from(b) });
      await result.getByText(name, { exact: true }).waitFor();
    },
    shows: async re => {
      const ok = await p
        .waitForFunction(
          s => new RegExp(s, 's').test(document.querySelector('.desk.two .stack:last-child')?.innerText),
          re.source,
        ) // prettier-ignore
        .then(
          () => true,
          () => false,
        );
      return ok || (await result.innerText()).slice(0, 900);
    },
    /** A JPEG: dark blue, with a small white mark whose middle stands at 1500, 300 of 2000 × 1000 dots. */
    jpeg: async () =>
      Buffer.from(
        await p.evaluate(() => {
          const c = document.createElement('canvas');
          [c.width, c.height] = [2000, 1000];
          const x = c.getContext('2d');
          x.fillStyle = '#102060';
          x.fillRect(0, 0, 2000, 1000);
          x.fillStyle = '#fff';
          x.fillRect(1492, 292, 16, 16);
          return c.toDataURL('image/jpeg', 0.95).split(',')[1];
        }),
        'base64',
      ),
    end: async () => {
      check('no page errors', !errs.length, errs);
      await ctx.close();
    },
  };
}
/** The same JPEG with camera data. */
function withData(jpeg, { taken = TAKEN, ...more } = {}) {
  const t = tiff(),
    exif = t.list({ 36867: text(taken), 36881: text('+10:00') }),
    gps = t.list({ ...GPS, ...more }),
    b = Buffer.concat([Buffer.from('Exif\0\0'), t.done(t.list({ 271: text('Apple'), 272: text('iPhone 15 Pro'), 34665: long(exif), 34853: long(gps) }))]), // prettier-ignore
    len = Buffer.alloc(2);
  len.writeUInt16BE(b.length + 2);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), len, b, jpeg.subarray(2)]);
}

async function kinds() {
  const { p, drop, shows, jpeg, result, end } = await desk();
  const pic = await jpeg(),
    native = await p.evaluate(b => createImageBitmap(new Blob([new Uint8Array(b)])).then(() => true, () => false), [...scan]); // prettier-ignore
  await drop('scan.tif', scan);
  let t = await shows(native ? /Kind\s*TIFF.*Picture\s*100 × 100 pixels/ : /Kind\s*TIFF.*not shown by this browser\. That says nothing against the file, and its camera data is still read/); // prettier-ignore
  check('a good scan is not called damaged', t === true && !/damaged/.test(await result.innerText()), t);
  await drop('half.tif', scan.subarray(0, 20000));
  t = await shows(native ? /half\.tif/ : /cut off or damaged: a part that it announces is missing/);
  check('half of one is', t === true, t);
  await drop('IMG_1.DNG', raw({ make: 'Apple', dng: true, inside: pic }));
  t = await shows(
    /Kind\s*Raw photo \(DNG\).*Picture\s*2,000 × 1,000 pixels.*Taken\s*1 May 2026, 13:04 on the camera’s own clock.*Camera\s*Apple Model One.*Settings\s*f\/3\.5, 1\/80 s, ISO 400/,
  );
  check('a raw photo is named, its camera data is read, and the preview inside is shown', t === true, t);
  check(
    'with the words for it',
    !!native || /You see the preview that the camera put into the file/.test(await result.innerText()),
  );
  await result.locator('.imgbox figure').nth(1).waitFor();
  check('and it can be saved as a JPEG', await result.getByRole('button', { name: 'Save a JPEG copy' }).isVisible());
  await drop('_1.CR3', cr3);
  t = await shows(/Kind\s*Raw photo \(Canon CR3\).*Satellite time\s*1 May 2026, 03:04 UTC, fits the camera’s clock.*Camera\s*Canon EOS R5.*Position\s*-33\.8568\d\d, 151\.2153\d\d, 35 m above sea level/); // prettier-ignore
  check('a raw photo that is built like a video is not called one', t === true && !/Video/.test(await result.innerText()), t);
  for (const brand of ['M4A ', 'isom']) {
    const name = `memo ${brand.trim()}.m4a`;
    await drop(name, sound(brand));
    t = await shows(new RegExp(`${name}.*Kind\\s*Audio.*Length\\s*1:05 minutes`));
    check(`a recording is not called a video (${brand.trim()})`, t === true && (await result.locator('audio').count()) === 1 && !/video/i.test(await result.innerText()), t); // prettier-ignore
  }
  await end();
}

async function facts() {
  const { drop, shows, jpeg, result, end } = await desk(),
    pic = await jpeg();
  await drop('a.jpg', withData(pic));
  let t = await shows(
    /Taken\s*1 May 2026, 13:04 on the camera’s own clock, UTC\+10 by the camera\s*Satellite time\s*1 May 2026, 03:04 UTC, fits the camera’s clock.*Position\s*-33\.856800, 151\.215300, 35 m above sea level, good to about 5 m\s*Camera pointed\s*123° from magnetic north, about 136° from true north there/,
  );
  check('a photo says how exact its place is, how high, from which north it pointed, and what the satellites say', t === true, t);
  const href = await result.getByRole('link', { name: 'Open in Geolocation' }).getAttribute('href');
  check('Geoint gets the direction with its kind of north', /dir=123\.5&mag=1/.test(href), href);
  await drop('b.jpg', withData(pic, { taken: '2026:05:01 15:20:07' }));
  t = await shows(/What stands out\s*The satellite time and the camera’s clock are 2 hours 16 minutes apart/);
  check('two clocks that differ are the first thing that stands out', t === true, t);
  check('as a strong sign', /2 hours 16 minutes/.test(await result.locator('li.strong').first().innerText()));
  await end();
}

/** What the large view shows: the mark in the picture, as [x, y, width] in the window, or null. */
const mark = p =>
  p.evaluate(async () => {
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const c = document.querySelector('.viewstage canvas'),
      d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data,
      f = c.clientWidth / c.width;
    let [n, x, y, a, b] = [0, 0, 0, 1e9, -1];
    for (let i = 0; i < d.length; i += 4)
      if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) {
        const u = (i / 4) % c.width;
        n++;
        x += u;
        y += Math.floor(i / 4 / c.width);
        a = Math.min(a, u);
        b = Math.max(b, u);
      }
    return n && [(x / n) * f, (y / n) * f, (b - a + 1) * f].map(v => Math.round(v * 10) / 10);
  });
async function large(opts, name) {
  const { p, drop, jpeg, result, end } = await desk(opts),
    narrow = opts.viewport?.width < 500;
  await drop('sign.jpg', await jpeg());
  await result.getByRole('button', { name: 'Error levels, large' }).waitFor();
  await result.getByRole('button', { name: 'The picture, large' }).click();
  const box = p.getByRole('dialog', { name: 'sign.jpg' }),
    stage = box.locator('.viewstage'),
    fade = box.getByRole('slider'),
    near = (a, b, by = 3) => a && Math.abs(a[0] - b[0]) < by && Math.abs(a[1] - b[1]) < by;
  await stage.waitFor();
  // the window comes in with a short movement
  await box.evaluate(e => Promise.all(e.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))));
  const { width: w, height: k, x: left, y: top } = await stage.boundingBox(),
    dpr = await p.evaluate(() => devicePixelRatio),
    fit = Math.min(w / 2000, k / 1000);
  let m = await mark(p);
  check(`${name}: the whole picture fills the window`, near(m, [w / 2 + 500 * fit, k / 2 - 200 * fit]), [m, w, k]);
  check(`${name}: which fits the screen`, w > (narrow ? 300 : 1100) && k > 300, [w, k]);

  // closer, with the place under the mouse staying where it is
  if (!opts.isMobile) {
    await p.mouse.move(left + m[0], top + m[1]);
    await p.mouse.wheel(0, -700);
    await p.waitForFunction(n => parseFloat(document.querySelector('.viewsize').textContent) > n, fit * dpr * 250);
    const n = await mark(p);
    check(`${name}: the wheel goes closer to what is under the mouse`, near(n, m, 6) && n[2] > m[2] * 2.5, [m, n]);
  }
  await box.getByRole('button', { name: 'All of it' }).click();
  await box.getByRole('button', { name: 'Real size' }).click();
  check(
    `${name}: one dot for one dot`,
    await p
      .waitForFunction(() => /^100% of its size$/.test(document.querySelector('.viewsize').textContent))
      .then(
        () => true,
        () => false,
      ),
  );
  // on a narrow window the mark lies outside now, so the picture is dragged there
  const px = Math.min(500 / dpr, 1000 / dpr - w / 2 - 90), // the edge of the picture stops at that of the window
    py = Math.min(200 / dpr, 500 / dpr - k / 2),
    pulls = Math.ceil(px / (w * 0.35));
  for (let i = 0; i < pulls; i++) {
    await p.mouse.move(left + w / 2, top + k / 2);
    await p.mouse.down();
    await p.mouse.move(left + w / 2 - px / pulls, top + k / 2 + py / pulls, { steps: 4 });
    await p.mouse.up();
  }
  m = await mark(p);
  check(
    `${name}: and a small mark can be read after dragging it there`,
    near(m, [w / 2 + 500 / dpr - px, k / 2 - 200 / dpr + py], 6) && Math.abs(m[2] - 16 / dpr) < 2.5,
    m,
  );
  await stage.focus();
  await p.keyboard.press('ArrowRight');
  let n = await mark(p);
  check(`${name}: the keys move it too`, n && Math.abs(m[0] - n[0] - 80) < 2 && Math.abs(m[1] - n[1]) < 1, [m, n]);
  await p.keyboard.press('ArrowLeft');

  // the other view lies exactly over it: the edge of the mark is the only thing that changes there
  await fade.fill('100');
  n = await mark(p);
  check(`${name}: the error levels lie on the same place`, near(n, m, 14), [m, n]);
  check(`${name}: and the view says so`, /^Error levels\./.test(await stage.getAttribute('aria-label')));
  await fade.fill('50');
  check(`${name}: half of both`, /^The picture with the error levels at 50%/.test(await stage.getAttribute('aria-label')));

  if (opts.isMobile && chromium) {
    // two fingers
    await fade.fill('0');
    await box.getByRole('button', { name: 'All of it' }).click();
    m = await mark(p);
    const c = await p.context().newCDPSession(p),
      touch = (type, ...l) => c.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x: left + x, y: top + y, id })) }), // prettier-ignore
      [u, v] = m;
    await touch('touchStart', [u - 20, v], [u + 20, v]);
    for (let d = 30; d <= 80; d += 10) await touch('touchMove', [u - d, v], [u + d, v]);
    await touch('touchEnd');
    n = await mark(p);
    check(`${name}: two fingers go closer to what is between them`, near(n, m, 8) && n[2] > m[2] * 2.5, [m, n]);
    check(`${name}: and the page behind stays as it is`, await p.evaluate(() => (visualViewport?.scale ?? 1) === 1));
    const keys = await box.locator('.btn').evaluateAll(l => l.map(b => b.getBoundingClientRect()).map(r => [r.width, r.height]));
    check(
      `${name}: buttons are large enough for a finger`,
      keys.every(([a, b]) => a >= 40 && b >= 40),
      keys,
    );
  }
  await p.keyboard.press('Escape');
  check(`${name}: Escape closes it`, !(await p.getByRole('dialog').count()));
  await result.getByRole('button', { name: 'Error levels, large' }).click();
  check(`${name}: a press on the error levels starts with those`, (await fade.inputValue()) === '100');
  await box.getByRole('button', { name: 'Close', exact: true }).click();
  await end();
}

// one after the other, because Firefox has one mouse for all its windows. Its make-believe phone turns a pull with the mouse into a
// bare press, so there it is a window of that size
const sizes = async () => {
  await large({}, 'desktop');
  await large(process.env.BROWSER === 'firefox' ? { viewport: phone.viewport } : phone, 'phone');
};
await together([kinds, facts, sizes], e => check('a part of the test broke off', false, String(e.stack || e).slice(0, 700)));
await br.close();
srv.close();
done();
