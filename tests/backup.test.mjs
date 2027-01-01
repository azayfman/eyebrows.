// One file with everything: saved in Settings on one device, loaded on another.
import { serve, browser, context, open, checks, phone, told, SLOW } from './lib.mjs';
import fs from 'node:fs/promises';
const { base, close } = await serve(),
  { check, done } = checks('backup'),
  /** Whether something comes true in a while. */
  within = async (holds, ms = 5000 * SLOW) => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 60))) if (await holds()) return true;
    return false;
  },
  CAM = ['https://example.com/a.jpg', '', 'Bridge', 'Example', 41.9, -87.6],
  /** Opens the app on a device where these settings are stored. */
  device = async (stored, opts) => {
    const br = await browser(),
      c = await context(br, { kept: true, acceptDownloads: true, ...opts });
    await c.addInitScript(o => {
      if (localStorage['hb.t']) return; // only before the first visit: what is loaded later has to stay
      localStorage['hb.t'] = '1';
      for (const [k, v] of Object.entries(o)) localStorage['hb.' + k] = JSON.stringify(v);
    }, stored);
    const { p, errs } = await open(c, base, '#/fusion');
    await p.waitForFunction(() => window.highbrowStarted);
    return { br, p, errs };
  },
  settings = async p => {
    await p.evaluate(() => document.querySelector('dialog[open]') || dispatchEvent(new Event('hb:settings')));
    await p.waitForSelector('button:text-is("Load from a file")');
  },
  load = async (p, buffer) => {
    await settings(p);
    const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:text-is("Load from a file")')]);
    await c.setFiles({ name: 'highbrow.zip', mimeType: 'application/zip', buffer });
    await p.waitForSelector('dialog[aria-label="What should be loaded?"]');
  },
  state = p =>
    p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { idb, secret, vault, get } = await import('./js/core/store.js');
      return {
        words: get('fus.words'),
        cams: get('cams.mine')?.length,
        saved: get('astro.saved'),
        units: get('units'),
        level: get('universe.level'),
        looks: get('looks'),
        device: ['universe.device', 'universe.save', 'saver', 'cams.auto', 'sidehid', 'camera'].filter(k => get(k) != null),
        relay: get('relay'),
        claude: secret.get('claude'),
        open: secret.kept('claude'),
        locked: vault.exists(),
        cases: (await G.cases()).map(c => `${c.name}:${c.nodes.length}`),
        files: (await idb.all('files')).map(f => f.name),
      };
    });

const a = await device({
  'fus.words': ['Boeing'],
  'cams.mine': [CAM],
  'astro.saved': ['jupiter'],
  units: 'us',
  relay: 'https://relay.example.com',
  here: { lat: 1, lon: 1, name: 'Nowhere', at: 1 },
  // chosen for a strong computer on a fast line
  'universe.level': 'high',
  'universe.device': { chip: 'Big chip', level: 'high' },
  'universe.save': false,
  saver: true,
  'cams.auto': true,
  sidehid: true,
  camera: { center: [2, 2], zoom: 3 },
  looks: { daynight: true, hills: true, b3d: true },
});
await a.p.evaluate(async () => {
  const G = await import('./js/inv/model.js'),
    { secret, idb } = await import('./js/core/store.js'),
    { sha256 } = await import('./js/inv/evidence.js');
  secret.set('claude', 'sk-ant-test-1', false);
  await G.fresh();
  G.M.c.name = 'Bridges';
  G.add('topic', 'one');
  G.changed();
  await G.flush();
  const blob = new Blob(['abc']);
  await idb.put('files', {
    id: 'f1',
    case: G.M.c.id,
    name: 'proof.txt',
    type: 'text/plain',
    size: 3,
    sha: await sha256(blob),
    at: 1,
    blob,
  });
});
await settings(a.p);
const box = a.p.locator('dialog[aria-label="Settings"]'),
  save = async () => {
    const [d] = await Promise.all([a.p.waitForEvent('download'), a.p.click('button:text-is("Save everything to a file")')]);
    return fs.readFile(await d.path());
  };
check(
  'Settings says that nothing was saved yet',
  await within(async () => /No copy of everything was saved yet/.test(await box.innerText())),
);
const plain = await save();
check(
  'a file without keys does not mention them',
  !plain.includes('keys.json') && !plain.includes('sk-ant') && !plain.includes('relay.example'),
);
check(
  'afterwards it says when',
  await within(async () => /Last copy of everything: just now\. Nothing has changed since/.test(await box.innerText())),
);
await box.locator('label:has-text("Take my keys and the relay along") input').check();
await a.p.keyboard.type('short');
await a.p.click('button:text-is("Save everything to a file")');
check('a short passphrase is refused', await within(async () => /at least 8 characters for the keys/.test(await told(a.p))));
await box.locator('label:has-text("Passphrase for the file") input').fill('open sesame');
const full = await save(),
  text = full.toString('latin1');
check(
  'with them they are in it, and not to be read',
  text.includes('keys.json') && !text.includes('sk-ant') && !text.includes('relay.example'),
);
check('a place looked at a moment ago stays here', !text.includes('Nowhere'));
check(
  'and what was chosen for this device',
  !/universe\.(level|device|save)|saver|cams\.auto|sidehid|Big chip|hills/.test(text) && text.includes('daynight'),
);
check('no errors where it was saved', !a.errs.length, a.errs.join(' | '));
await a.br.close();

// another device, with something of its own
const b = await device(
  { 'fus.words': ['Airbus', 'boeing'], 'fus.off': ['gdacs'], 'universe.level': 'low', looks: { hills: false, names: false } },
  phone,
);
await load(b.p, full);
const ask = b.p.locator('dialog[aria-label="What should be loaded?"]');
let t = await ask.innerText();
check(
  'it says what is in the file',
  /1 case/.test(t) && /1 watch word, 1 starred camera, 1 saved object in space/.test(t) && /Keys and the relay/.test(t),
  t,
);
check('and fits a phone', await b.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await ask.locator('label:has-text("Keys and the relay") input').check();
await b.p.keyboard.type('open says me');
await ask.locator('button:text-is("Go on")').click();
check(
  'a wrong passphrase is told, and nothing is loaded',
  (await within(async () => /does not fit/.test(await ask.innerText()))) && !(await state(b.p)).cases.length,
);
await ask.locator('input[type=password]').fill('open sesame');
await ask.locator('button:text-is("Go on")').click();
await b.p.waitForSelector('dialog[aria-label="Loaded"]');
t = await b.p.locator('dialog[aria-label="Loaded"]').innerText();
check('then it tells what came', /1 case opened/.test(t) && /Your settings are here/.test(t) && /Your keys are here/.test(t), t);
await Promise.all([b.p.waitForEvent('load'), b.p.click('dialog[aria-label="Loaded"] button:text-is("Go on")')]);
await b.p.waitForFunction(() => window.highbrowStarted);
let s = await state(b.p);
check('the case and its evidence are there', s.cases.join() === 'Bridges:1' && s.files.join() === 'proof.txt', s);
check(
  'lists are joined, and nothing is there twice',
  s.words.join() === 'Airbus,boeing' && s.cams === 1 && s.saved.join() === 'jupiter',
  s,
);
check('choices come from the file', s.units === 'us' && s.looks.daynight === true, s);
check(
  'but what suits this device stays as it was',
  s.level === 'low' && !s.device.length && s.looks.hills === false && !('b3d' in s.looks) && s.looks.names === false,
  s,
);
check(
  'keys work at once and are kept locked',
  s.claude === 'sk-ant-test-1' && !s.open && s.locked && s.relay === 'https://relay.example.com',
  s,
);

// once more, without the cases: nothing doubles
await load(b.p, plain);
check('a file without keys does not ask for a passphrase', !(await ask.locator('input[type=password]').count()));
await ask.locator('label:has-text("1 case") input').uncheck();
await ask.locator('button:text-is("Go on")').click();
await Promise.all([b.p.waitForEvent('load'), b.p.click('dialog[aria-label="Loaded"] button:text-is("Go on")')]);
await b.p.waitForFunction(() => window.highbrowStarted);
s = await state(b.p);
check('loaded twice, nothing doubles', s.words.length === 2 && s.cams === 1 && s.cases.length === 1 && s.files.length === 1, s);

// a file is only text from somewhere
const bad = await b.p.evaluate(async () => {
  const { zip } = await import('./js/inv/evidence.js'),
    z = await zip([
      [
        'settings.json',
        JSON.stringify({
          settings: {
            'fus.words': [5, null, { a: 1 }, ' ', 'Kiev'],
            'astro.saved': [{}, 'mars'],
            watch: [1, { ip: 5 }],
            relay: 'https://evil.example',
            vault: {},
            'key.claude': 'x',
            units: ['us'],
            'cams.mine': 'no',
            case: 'x',
            // files from before these stayed out
            'universe.level': 'high',
            saver: true,
            looks: { hills: true, b3d: true, shade: true },
          },
        }),
      ],
    ]);
  return [...new Uint8Array(await z.arrayBuffer())];
});
await load(b.p, Buffer.from(bad));
await ask.locator('button:text-is("Go on")').click();
await Promise.all([b.p.waitForEvent('load'), b.p.click('dialog[aria-label="Loaded"] button:text-is("Go on")')]);
await b.p.waitForFunction(() => window.highbrowStarted);
s = await state(b.p);
check(
  'a made-up file changes neither keys nor relay, and wrong shapes are left out',
  s.relay === 'https://relay.example.com' &&
    s.locked &&
    s.units === 'us' &&
    s.cams === 1 &&
    s.saved.join() === 'jupiter,mars' &&
    s.words.join() === 'Airbus,boeing,Kiev',
  s,
);
check(
  'an older file that still has the settings of its device does not change them either',
  s.level === 'low' && !s.device.length && s.looks.hills === false && !('b3d' in s.looks) && s.looks.shade === true,
  s,
);

// the way there from the search at the top, and the reminder
await b.p.fill('.goto.top input', 'load from a file');
await b.p.press('.goto.top input', 'Enter');
check(
  'the search leads to the button itself',
  await b.p
    .waitForFunction(() => {
      const e = document.activeElement,
        r = e.getBoundingClientRect();
      return e.textContent === 'Load from a file' && r.top >= 0 && r.bottom <= innerHeight;
    })
    .then(
      () => true,
      () => false,
    ),
);
const reminded = await b.p.evaluate(async () => {
  const { put } = await import('./js/core/store.js'),
    { remind } = await import('./js/inv/copies.js'),
    G = await import('./js/inv/model.js'),
    now = Date.now(),
    n = () => window.TOLD.filter(t => /in no file yet/.test(t)),
    of = Object.fromEntries((await G.cases()).map(c => [c.id, now + 1e6]));
  put('copied', { at: now - 50 * 864e5, of, mark: 'old', moved: now - 3 * 864e5 });
  await remind();
  const early = n().length;
  put('copied', { at: now - 50 * 864e5, of, mark: 'old', moved: now - 40 * 864e5 });
  await remind();
  await remind();
  return [early, ...n()];
});
check(
  'lists that are in no copy for weeks are told once',
  reminded[0] === 0 && reminded.length === 2 && /watch words/.test(reminded[1]),
  reminded,
);
check('no errors on the other device', !b.errs.length, b.errs.join(' | '));
await b.br.close();
close();
done();
