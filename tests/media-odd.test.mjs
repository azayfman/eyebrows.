// Media forensics on the screen: files that are not what their name says, Office files, signs of editing, the clock of the camera, and
// how strong the changes in the error levels are. All files are made up here.
import { serve, browser, context, open, checks, phone, together, SLOW } from './lib.mjs';
import { packed, withData, word } from './media-files.mjs';
const { check, done } = checks('media-odd'),
  srv = await serve(),
  br = await browser();

/** Opens Media forensics and gives { p, look(name, bytes, type): what the result says, end }. */
async function desk(opts = {}) {
  const ctx = await context(br, opts),
    { p, errs } = await open(ctx, srv.base, '#/investigate/media'),
    result = p.locator('.panel', { has: p.getByRole('heading', { name: 'Result' }) }).locator('.body');
  await p.locator('.drop:visible').first().waitFor();
  return {
    p,
    result,
    async look(name, b, type = '') {
      const [c] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.drop:visible').first().click()]);
      await c.setFiles({ name, mimeType: type, buffer: Buffer.from(b) });
      // the name stands in the first row as soon as everything is known
      await result.locator('.facts', { hasText: name }).waitFor({ timeout: 15000 * SLOW });
      return result.innerText();
    },
    /** A picture of this browser, as bytes. */
    picture: type =>
      p
        .evaluate(async type => {
          const c = document.createElement('canvas'),
            x = c.getContext('2d');
          [c.width, c.height] = [320, 240];
          for (let i = 0; i < 90; i++) {
            x.fillStyle = `hsl(${i * 47} 50% ${20 + ((i * 31) % 60)}%)`;
            x.fillRect((i * 53) % 300, (i * 37) % 220, 60, 40);
          }
          const b = await new Promise(r => c.toBlob(r, type, 0.8));
          return [...new Uint8Array(await b.arrayBuffer())];
        }, type)
        .then(Buffer.from),
    async end() {
      check('no page errors', !errs.length, errs);
      await ctx.close();
    },
  };
}
const has = (what, t, ...res) => check(what, res.every(re => re.test(t)), t.slice(0, 1200)); // prettier-ignore

async function names() {
  const { p, look, picture, result, end } = await desk();
  let t = await look('empty.jpg', '', 'image/jpeg');
  has('an empty file is called empty', t, /Size\s*0 bytes/, /This file is empty/);
  check('and nothing else is said about it', !/Kind|No camera data|damaged|No label/.test(t), t);
  t = await look('fake.jpg', 'just some words', 'image/jpeg');
  has('a text called .jpg is no JPEG', t, /Size\s*15 bytes/, /Kind\s*Text/, /The name ends in \.jpg, but the contents are text/);
  const png = await picture('image/png');
  t = await look('holiday.jpg', png, 'image/jpeg');
  has('a PNG called .jpg is pointed out, and shown', t, /Kind\s*PNG/, /ends in \.jpg, but the contents are a PNG picture/, /320 × 240 pixels/); // prettier-ignore
  t = await look('holiday.png', png, 'image/png');
  check('one with the right name is not', !/The name ends/.test(t), t);

  t = await look('plan.docx', Buffer.from(await word().arrayBuffer()));
  has(
    'a Word file says who wrote it, who changed it and when',
    t,
    /Kind\s*Word document/,
    /Author\s*Ann Example & Co/,
    /Last changed by\s*Bob Sample/,
    /Company\s*Example Ltd/,
    /Made\s*1 May 2026, 10:00 UTC/,
    /Time spent on it\s*2 hours, 5 minutes/,
  );
  check('and nothing about a wrong name', !/The name ends/.test(t), t);
  await result.getByRole('button', { name: 'Add to graph' }).click();
  const told = await p.evaluate(
    async () => (await import('./js/inv/model.js')).M.c.nodes.find(n => n.label === 'plan.docx')?.facts,
  );
  check(
    'the names go to the graph with it',
    told?.Author === 'Ann Example & Co' && told['Last changed by'] === 'Bob Sample',
    told,
  );
  t = await look('box.zip', Buffer.from(await packed([['a.txt', 'x']]).arrayBuffer()));
  has('another ZIP is called that', t, /Kind\s*ZIP/, /Unpack it/);
  await end();
}

/** In New York the clocks jumped from 02:00 to 03:00 that night. */
async function clocks() {
  const { p, look, picture, result, end } = await desk({ timezoneId: 'America/New_York' });
  const jpeg = await picture('image/jpeg'),
    shot = (soft, more = {}) =>
      withData(
        jpeg,
        { 271: 'Example', 272: 'Camera One', ...(soft && { 305: soft }), ...more },
        { 36867: '2026:03:08 02:30:00' },
      );
  let t = await look('night.jpg', shot());
  has(
    'the hour that clocks skip in spring stays as the camera wrote it',
    t,
    /Taken\s*8 Mar 2026, 02:30/,
    /Camera\s*Example Camera One/,
  );
  await result.locator('summary', { hasText: 'data fields' }).click();
  t = await result.innerText();
  has('also among all data fields', t, /DateTimeOriginal\s*2026:03:08 02:30:00/);
  check('with no other time beside it', !/03:30|07:30/.test(t), t.match(/.*0[37]:30.*/)?.[0]);
  has('without a sign of editing the last sentence speaks of both', t, /No label about AI or editing was found/);

  t = await look('edited.jpg', shot('Adobe Photoshop 25.0 (Windows)', { 306: '2026:03:09 10:00:00' }));
  has('Photoshop is named', t, /The file names “Adobe Photoshop 25\.0 \(Windows\)”/, /later date for the last change/);
  has('and then only AI is said to have no label', t, /No label about AI was found/);
  check('not editing', !/about AI or editing/.test(t), t.slice(0, 1200));
  t = await look('guard.jpg', shot('Dallmeier SeMSy 5'));
  check('the maker of security cameras is no editor', !/The file names|made or changed by AI/.test(t), t.slice(0, 1200));
  has('so nothing was found', t, /No label about AI or editing was found/);
  for (const [soft, re] of [
    ['DALL-E 3', /carries the notes of DALL-E/],
    ['Google Gemini', /carries the notes of Google Gemini/],
    ['ChatGPT', /carries the notes of ChatGPT/],
    ['Photoroom', /The file names “Photoroom”/],
    ['Remini 3.7', /The file names “Remini 3\.7”/],
    ['CapCut', /The file names “CapCut”/],
  ])
    has(`${soft} is known`, await look(soft.replace(/\W/g, '') + '.jpg', shot(soft)), re);

  /* ---- how strong the changes are ---- */
  const said = () => result.locator('figcaption b').innerText(),
    first = await said(),
    scale = /nearly white, are (\d+(?:\.\d)?) steps/.exec(first)?.[1];
  has('the average change is a number', first, /^The colours change by \d+\.\d of 255 steps on average\./);
  await p.getByLabel('Quality used for the check').fill('60');
  await result.locator('figcaption b', { hasText: 'still stands for' }).waitFor();
  const then = await said(),
    mean = s => +/by (\d+(?:\.\d)?) of/.exec(s)[1];
  check('a lower quality changes more', mean(then) > mean(first), [first, then]);
  check('and the scale stays the same', then.includes(`still stands for ${scale} steps`), [first, then]);
  await result.locator('summary', { hasText: 'two examples' }).click();
  check(
    'two examples show how an untouched and a changed picture look',
    await p
      .waitForFunction(() => [...document.querySelectorAll('img[src*="levels-"]')].filter(i => i.complete && i.naturalWidth).length === 2)
      .then(() => true, () => false), // prettier-ignore
  );
  has('with the word that brightness is relative', await result.innerText(), /The brightness is relative/);
  await end();
}

async function small() {
  const { p, look, picture, result, end } = await desk(phone);
  await look('a.jpg', await picture('image/jpeg'));
  await result.locator('figcaption b').waitFor();
  await result.locator('summary', { hasText: 'two examples' }).click();
  check('it all fits a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await end();
}
await together([names, clocks, small], e => check('a part of the test broke off', false, String(e.stack || e).slice(0, 700)));
await br.close();
srv.close();
done();
