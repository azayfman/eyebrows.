// Media forensics and the evidence room, with pictures and files made up here.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { serve, browser, context, open, checks, phone, chromium } from './lib.mjs';
import { Sha256, unzip } from '../js/inv/evidence.js';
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
  const c = await P.errorLevels(photo);
  clearInterval(iv);
  const mean = (x, y) => {
    const f = c.width / 4000,
      d = c.getContext('2d').getImageData(x * f, y * f, 500 * f, 400 * f).data;
    let t = 0;
    for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2];
    return t / d.length;
  };
  o.ela = { patch: mean(1650, 1200), round: mean(2700, 1200), gap, width: c.width };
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
check('the page stays usable meanwhile', r.ela.gap < (chromium ? 400 : 900), r.ela);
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
  photo = twoSteps => {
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
      exif = Buffer.concat([be(4, 6), Buffer.from('Exif\0\0'), tiff]),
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
    text: ok.texts.get('case.json'),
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
