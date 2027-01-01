// Text, QR codes and barcodes that are read out of a picture: marked with the mouse, a finger or the keys, and what can be done with
// them. The pictures are drawn here. The reader and its English letters are in the repository, so no site is asked.
import { serve, browser, context, open, checks, phone, together, chromium, SLOW } from './lib.mjs';
const { check, done } = checks('media-read'),
  srv = await serve(),
  br = await browser();

// "https://example.com/menu?table=7" as a QR code, made with the program segno
const QR =
  '#######..#.##..##.###.#######|#.....#.###.#..###....#.....#|#.###.#.#####.##..##..#.###.#|#.###.#..#...#.#.#....#.###.#|#.###.#.....##.#.#.#..#.###.#|#.....#...###.#..#.#..#.....#|#######.#.#.#.#.#.#.#.#######|.........#.#######..#........|.###.##..#..#.#..##.......##.|.#..#..#.#.......##########.#|#...#.####.####..##.#.#..#.#.|.........#...#....###..#....#|.##...####.###..##..##.#..###|###.....#...#.##..##..##.##.#|..#..########.###.####.###.##|.#.###..#.#..#.#..#.###.##..#|#..#.##..#...##...#..#.###...|.#.....#..#.....#...##.#..#..|#..##.#..#..##.##.#.#.####...|..#.......##...###.#.##.#.#..|.####.#.#...#...###.#######.#|........##...##...#.#...##.##|#######...#.#...#####.#.#.##.|#.....#.#.####....#.#...#....|#.###.#...##...####.#######.#|#.###.#.##...#.#..##....##..#|#.###.#.##...#....#.#..#..#.#|#.....#.#..##..##.###...##.#.|#######...##.###..#.##.#...#.';

/** A street that is not much of one: a sign, the plate of a car and a QR code, 1200 by 800. turned: it lies on its side. */
const scene = (p, turned) =>
  p
    .evaluate(
      async ([qr, turned]) => {
        const c = document.createElement('canvas'),
          x = c.getContext('2d');
        [c.width, c.height] = turned ? [800, 1200] : [1200, 800];
        if (turned) {
          x.translate(0, 1200);
          x.rotate(-Math.PI / 2);
        }
        const sky = x.createLinearGradient(0, 0, 0, 800);
        sky.addColorStop(0, '#9db4c8');
        sky.addColorStop(1, '#6d6a63');
        x.fillStyle = sky;
        x.fillRect(0, 0, 1200, 800);
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillStyle = '#f4f2ea';
        x.fillRect(100, 100, 620, 130);
        x.fillStyle = '#20304a';
        x.font = 'bold 62px Arial, sans-serif';
        x.fillText('Harbour Street', 410, 168);
        x.fillStyle = '#f0c419';
        x.fillRect(160, 560, 330, 84);
        x.fillStyle = '#111';
        x.font = 'bold 56px Arial, sans-serif';
        x.fillText('18-BXP-9', 325, 604);
        x.fillStyle = '#fff';
        x.fillRect(800, 440, 296, 296);
        x.fillStyle = '#000';
        qr.split('|').forEach((l, j) => [...l].forEach((d, i) => d === '#' && x.fillRect(832 + i * 8, 472 + j * 8, 8, 8)));
        const b = await new Promise(r => c.toBlob(r, 'image/png'));
        return [...new Uint8Array(await b.arrayBuffer())];
      },
      [QR, turned],
    )
    .then(Buffer.from);
/** A sign with two lines that leans by some degrees, before a wall. */
const leaning = (p, deg) =>
  p
    .evaluate(async deg => {
      const c = document.createElement('canvas'),
        x = c.getContext('2d');
      [c.width, c.height] = [1000, 600];
      for (let i = 0; i < 15; i++)
        for (let j = 0; j < 20; j++) {
          x.fillStyle = `hsl(20 12% ${46 + ((i * 7 + j * 13) % 9)}%)`;
          x.fillRect(j * 50, i * 40, 50, 40);
        }
      x.translate(500, 300);
      x.rotate((-deg * Math.PI) / 180);
      x.fillStyle = '#005a3c';
      x.fillRect(-240, -80, 480, 160);
      x.fillStyle = '#fff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = 'bold 44px Arial, sans-serif';
      x.fillText('HARBOUR BRIDGE', 0, -32);
      x.fillText('CIRCULAR QUAY', 0, 34);
      const b = await new Promise(r => c.toBlob(r, 'image/png'));
      return [...new Uint8Array(await b.arrayBuffer())];
    }, deg)
    .then(Buffer.from);
/** The barcode of an EAN-13 number, drawn by its rules. */
const barcode = (p, digits) =>
  p
    .evaluate(async digits => {
      const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'],
        flip = s => [...s].map(x => 1 - x).join(''),
        R = L.map(flip),
        G = R.map(s => [...s].reverse().join('')),
        first = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][digits[0]],
        bits = `101${[...first].map((k, i) => (k === 'L' ? L : G)[digits[i + 1]]).join('')}01010${[...digits.slice(7)].map(d => R[d]).join('')}101`,
        c = document.createElement('canvas'),
        x = c.getContext('2d');
      [c.width, c.height] = [500, 260];
      x.fillStyle = '#fff';
      x.fillRect(0, 0, 500, 260);
      x.fillStyle = '#000';
      [...bits].forEach((b, i) => b === '1' && x.fillRect(60 + i * 4, 40, 4, 160));
      const b = await new Promise(r => c.toBlob(r, 'image/png'));
      return [...new Uint8Array(await b.arrayBuffer())];
    }, digits)
    .then(Buffer.from);

/** Opens Photos and files. asked: all addresses that were fetched. */
async function desk(opts = {}) {
  const asked = [],
    ctx = await context(br, { serviceWorkers: 'block', ...opts });
  ctx.on('request', r => asked.push(r.url()));
  const { p, errs } = await open(ctx, srv.base, '#/investigate/media'),
    result = p.locator('.panel', { has: p.getByRole('heading', { name: 'Result' }) }).locator('.body'),
    part = result.locator('.reading'),
    stage = part.getByRole('group', { name: /^The picture\. Draw a box/ }),
    mark = part.locator('.markbox'),
    state = part.getByRole('status').first(),
    text = part.getByLabel('The text that was read'),
    press = (name, root = part) => root.getByRole('button', { name, exact: true }).first().click();
  await p.locator('.drop:visible').first().waitFor();
  return {
    ...{ p, asked, result, part, stage, mark, state, text, press },
    async look(name, b) {
      const [c] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.drop:visible').first().click()]);
      await c.setFiles({ name, mimeType: 'image/png', buffer: b });
      await result.locator('.facts', { hasText: name }).waitFor({ timeout: 15000 * SLOW });
      await part.getByRole('button', { name: 'Read text or a code' }).waitFor();
      await result.locator('figcaption b').waitFor(); // the last picture has come, and nothing moves any more
    },
    /** Draws a box. l: left, top, right, bottom in parts of the picture. */
    async draw([a, b, c, d]) {
      await stage.evaluate(e => e.scrollIntoView({ block: 'center' }));
      const r = await stage.locator('canvas').boundingBox(),
        at = (u, v) => [r.x + r.width * u, r.y + r.height * v];
      await p.mouse.move(...at(a, b));
      await p.mouse.down();
      await p.mouse.move(...at((a + c) / 2, (b + d) / 2), { steps: 3 });
      await p.mouse.move(...at(c, d), { steps: 3 });
      await p.mouse.up();
    },
    /** Reads, and gives what is said when it is done. */
    async read() {
      await press('Read it');
      // the button is off from the press until the answer is there, however soon that is
      await part.locator('.btn:enabled', { hasText: /^Read it$/ }).waitFor({ timeout: 40000 * SLOW });
      return state.innerText();
    },
    /** Where the box is, in parts of what is shown: left, top, width, height. */
    box: () => mark.evaluate(e => ['left', 'top', 'width', 'height'].map(k => parseFloat(e.style[k]) / 100)),
    graph: () =>
      p.evaluate(async () => {
        const { M } = await import('./js/inv/model.js'),
          { nodes, edges } = M.c,
          name = id => nodes.find(n => n.id === id)?.label;
        return {
          nodes: nodes.map(n => [n.kind, n.label, n.facts['Read from']]),
          links: edges.map(l => [name(l.a), l.label, name(l.b)]),
        };
      }),
    async end() {
      check('no page errors', !errs.length, errs);
      await ctx.close();
    },
  };
}
const SIGN = [0.07, 0.11, 0.61, 0.3],
  PLATE = [0.12, 0.69, 0.42, 0.82],
  like = (a, b, off = 0.02) => a.every((x, i) => Math.abs(x - b[i]) < off);

async function signs() {
  const way = { now: null },
    answers = { 'photon.komoot.io': () => way.now, 'nominatim.openstreetmap.org': () => null },
    { p, asked, part, text, look, draw, read, press, box, graph, end } = await desk({ answers });
  await look('street.png', await scene(p));
  check('nothing is fetched for it before it is asked for', !asked.some(u => /tesseract|zxing|readworker/.test(u)));
  await press('Read text or a code');
  let t = await read();
  const code = part.locator('.readcode');
  check(
    'a QR code is found in the whole picture',
    (await code.locator('pre').innerText()) === 'https://example.com/menu?table=7',
  );
  check('and it says what it is', /^QR code/.test(await code.innerText()), await code.innerText());
  check('with a word of warning, and no way that opens it at once', /before you open it/.test(await code.innerText()) && !(await code.locator('a').count())); // prettier-ignore
  check('the sign is read from the whole picture too', /Harbour Street/.test(await text.inputValue()), [
    t,
    await text.inputValue(),
  ]);

  await draw(PLATE);
  check('the box is where it was drawn', like(await box(), [0.12, 0.69, 0.3, 0.13]), await box());
  t = await read();
  check('a number plate that is marked is read', (await text.inputValue()) === '18-BXP-9', await text.inputValue());
  check('it says how sure that is', /^Read with \d+% certainty\. Check/.test(t), t);
  check('what was read before is gone', !(await code.count()));
  const up = part.getByRole('button', { name: 'Look it up' });
  check('a plate can be looked up', await up.isVisible());
  await text.fill('just words');
  check('words cannot, and the button knows when the text is corrected', await up.isHidden());

  await draw(SIGN);
  await press('Closer');
  check('closer: the box is still round the same part', like(await box(), [0.09, 0.25, 0.7, 0.5], 0.03), await box());
  await read();
  check('a sign is read', (await text.inputValue()) === 'Harbour Street', await text.inputValue());
  await press('Search this place');
  await part.getByText('The place search gave no answer. Try again later.').waitFor();
  check('a search that does not answer is not called "not found"', true);
  await text.fill('Springfield');
  await press('Search this place');
  await part.locator('.found a').first().waitFor();
  const guess = await part.getByText('Press a place to see it').or(part.getByText('press one to see it')).innerText();
  check('what only the list in the app has is called a guess', /gave no answer, so these are only guesses/.test(guess), guess);
  way.now = { features: [] };
  await text.fill('Harbour Street 7');
  await press('Search this place');
  await part.getByText('No place called “Harbour Street 7” was found.').waitFor();
  check('a place that is not there is said', true);
  way.now = {
    features: [
      { geometry: { coordinates: [-4.5, 55.2] }, properties: { name: 'Harbour Lane', city: 'Exampletown', country: 'Scotland' } },
      {
        geometry: { coordinates: [18.4, -33.9] },
        properties: { name: 'Harbour Lane', city: 'Sampleville', country: 'South Africa' },
      },
    ],
  };
  // only the name is selected
  await text.fill('To Harbour Lane');
  await text.evaluate(e => e.setSelectionRange(3, 15));
  await press('Search this place');
  const places = part.locator('.found a');
  await places.nth(1).waitFor();
  check('each place of the name is offered', /Exampletown/.test(await places.first().innerText()) && /Sampleville/.test(await places.nth(1).innerText())); // prettier-ignore
  check('only the selected part was searched', asked.some(u => /q=Harbour%20Lane$/.test(u)) && !asked.some(u => /To%20Harbour/.test(u))); // prettier-ignore
  check('the translation gets the selected part', (await part.getByRole('link', { name: 'Translate' }).getAttribute('href')).endsWith('text=Harbour%20Lane')); // prettier-ignore
  await press('Add to graph');
  let g = await graph();
  check(
    'the text goes to the graph, linked to the picture that shows it',
    g.nodes.some(n => n[1] === 'Harbour Lane' && /^Text, \d+% sure$/.test(n[2])) &&
      JSON.stringify(g.links) === JSON.stringify([['street.png', 'shows', 'Harbour Lane']]),
    g,
  );
  await text.fill('18-BXP-9');
  await press('Add to graph');
  g = await graph();
  check(
    'a plate goes there as a vehicle, and the picture is there once',
    g.nodes.some(n => n[0] === 'vehicle' && n[1] === '18-BXP-9') && g.nodes.filter(n => n[0] === 'document').length === 1,
    g,
  );
  await places.first().click();
  await p.waitForURL(/geoint\/55\.2/);
  check('a press on a place shows it in Geolocation', true);
  await p.goBack();
  check('on the way back the text is still there', (await text.inputValue()) === '18-BXP-9');
  await up.click();
  await p.waitForURL(/investigate\/identity/);
  await p.getByText('18-BXP-9').or(p.locator('input:visible')).first().waitFor();
  check(
    'the lookup starts with the plate',
    await p.waitForFunction(() => [...document.querySelectorAll('input')].some(e => e.value === '18-BXP-9')).then(() => true),
  );
  check(
    'no site but the place search was asked',
    asked.every(u => u.startsWith(srv.base) || /^(blob|data):|photon\.komoot|nominatim|opendata\.rdw\.nl/.test(u)),
    asked.filter(u => !u.startsWith(srv.base)).slice(0, 5),
  );
  await end();
}

async function ways() {
  let russian = { status: 200, contentType: 'application/gzip', body: 'not what was expected' };
  const answers = { 'cdn.jsdelivr.net': () => russian },
    { p, asked, part, stage, mark, text, state, look, draw, read, press, box, end } = await desk({ answers });
  await look('side.png', await scene(p, true));
  await press('Read text or a code');
  await press('Turn');
  await draw(SIGN);
  await read();
  check(
    'a picture that lies on its side is turned and read',
    (await text.inputValue()) === 'Harbour Street',
    await text.inputValue(),
  );
  await press('Whole picture');
  check('the whole picture has no box', await mark.isHidden());
  // the keys
  await stage.focus();
  await p.keyboard.press('ArrowRight');
  const a = await box();
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Shift+ArrowLeft');
  const b = await box();
  check('the keys move the box and change its size', like([b[0] - a[0], b[1] - a[1], b[2] - a[2], b[3] - a[3]], [0, 0.025, -0.025, 0], 0.002), [a, b]); // prettier-ignore
  for (let i = 0; i < 45; i++) await p.keyboard.press('ArrowRight');
  const c = await box();
  check('and it stays inside', Math.abs(c[0] + c[2] - 1) < 0.001, c);
  // a part where nothing stands
  await draw([0.62, 0.02, 0.98, 0.2]);
  let t = await read();
  check('where nothing stands it says so, and what helps', /^Nothing could be read there\. Draw the box close/.test(t) && !(await text.count()), t); // prettier-ignore

  // another writing
  await part.getByLabel('Writing').selectOption({ label: 'Russian' });
  check('it says where the letters come from', /stays on this device\. The letters for Russian come from jsdelivr\.net the first time \(2\.7 MB\)/.test(await part.innerText())); // prettier-ignore
  await draw(SIGN);
  t = await read();
  check('a file that is not the expected one is not used', /not the one that was expected, so it is not used/.test(t), t);
  russian = null;
  t = await read();
  check('without a connection it says so', /could not be fetched\. Check the connection/.test(t), t);
  check('the file has a fixed version', asked.filter(u => u.includes('jsdelivr')).every(u => u.endsWith('/@tesseract.js-data/rus@1.0.0/4.0.0_best_int/rus.traineddata.gz'))); // prettier-ignore
  await part.getByLabel('Writing').selectOption('');
  await read();
  check('and English goes on working', (await text.inputValue()) === 'Harbour Street', [
    await state.innerText(),
    await text.count(),
  ]);

  // a sign that leans, with the box close round it: [degrees, half the width of the box, half the height]
  for (const [deg, w, h] of [
    [3, 0.25, 0.17],
    [-7, 0.25, 0.19],
    [24, 0.26, 0.3],
  ]) {
    await look(`leaning${deg}.png`, await leaning(p, deg));
    await press('Read text or a code');
    await draw([0.5 - w, 0.5 - h, 0.5 + w, 0.5 + h]);
    t = await read();
    const is = (await text.count()) ? await text.inputValue() : '';
    check(
      `no word of a sign is left out that leans by ${deg} degrees`,
      ['HARBOUR', 'BRIDGE', 'CIRCULAR', 'QUAY'].every(x => is.includes(x)),
      [t, is],
    );
  }

  await look('goods.png', await barcode(p, '4006381333931'));
  await press('Read text or a code');
  await read();
  const found = await part.locator('.readcode').innerText();
  check('a barcode is read', /^Barcode \(EAN-?13\)\s+4006381333931/.test(found), found);
  await end();
}

async function finger() {
  const { p, part, stage, mark, text, look, draw, read, press, box, end } = await desk(
    process.env.BROWSER === 'firefox' ? { viewport: phone.viewport } : phone,
  );
  await look('street.png', await scene(p));
  await press('Read text or a code');
  if (chromium) {
    await stage.evaluate(e => e.scrollIntoView({ block: 'center' }));
    const r = await stage.boundingBox(),
      c = await p.context().newCDPSession(p),
      touch = (type, ...l) => c.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([u, v]) => ({ x: r.x + r.width * u, y: r.y + r.height * v })) }), // prettier-ignore
      far = () => p.evaluate(() => [...document.querySelectorAll('*')].reduce((s, e) => s + e.scrollTop, 0)),
      before = await far();
    await touch('touchStart', [0.12, 0.69]);
    for (let i = 1; i <= 5; i++) await touch('touchMove', [0.12 + i * 0.06, 0.69 + i * 0.026]);
    await touch('touchEnd');
    check('a finger draws the box', like(await box(), [0.12, 0.69, 0.3, 0.13], 0.03), await box());
    check('and the page does not move with it', (await far()) === before, [before, await far()]);
  } else await draw(PLATE);
  check('the box is seen', await mark.isVisible());
  await read();
  check('the plate is read on a phone', (await text.inputValue()) === '18-BXP-9', await text.inputValue());
  const small = await part
    .locator('.btn:visible, select:visible')
    .evaluateAll(l => l.map(b => [b.textContent.slice(0, 20), b.getBoundingClientRect().height]).filter(x => x[1] < 40));
  check('the buttons are large enough for a finger', process.env.BROWSER === 'firefox' || !small.length, small);
  check('the picture leaves room for the buttons', (await stage.boundingBox()).height < 660 * 0.65);
  check('it all fits', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await end();
}

await together([signs, ways, finger], e => check('a part of the test broke off', false, String(e.stack || e).slice(0, 700)));
await br.close();
srv.close();
done();
