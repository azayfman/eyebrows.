// The shared place, for parts that were open already: the map offers what was chosen elsewhere, and Crime hears of it while it is away.
import { SLOW, serve, browser, context, open, checks, phone, together } from './lib.mjs';
const { base, close } = await serve(),
  br = await browser({ maps: true }),
  { check, done } = checks('carry-back'),
  CHICAGO = { geolocation: { latitude: 41.87811, longitude: -87.62983 }, permissions: ['geolocation'] };

/** Opens a screen and gives what the jobs below need. */
async function start(name, hash, opts) {
  const c = await context(br, opts),
    { p, errs } = await open(c, base, hash),
    comes = (f, x) =>
      p.waitForFunction(f, x, { timeout: 25000 * Math.min(SLOW, 3) }).then(
        () => true,
        () => false,
      ),
    now = () =>
      p.evaluate(() => [
        location.hash,
        document.querySelector('.strip')?.textContent,
        document.querySelector('.crimefind')?.textContent,
        document.querySelector('.seltitle')?.textContent,
      ]);
  await p.waitForFunction(() => window.highbrowStarted, null, { timeout: 30000 });
  return {
    c,
    p,
    comes,
    go: h => p.evaluate(x => (location.hash = x), h),
    ok: async (what, f, x) => check(`${name}: ${what}`, await comes(f, x), await now()),
    not: async (what, f, x) => check(`${name}: ${what}`, !(await p.evaluate(f, x)), await now()),
    /** Chooses a place in Cameras. */
    async cams(place) {
      await p.evaluate(() => (location.hash = '#/cameras'));
      await p.fill('.camscreen input[type=search]', place);
      await p.press('.camscreen input[type=search]', 'Enter');
      await comes(x => document.querySelector('.camhead')?.textContent.includes(x), place);
    },
    async help(line) {
      await p.click('#top button[aria-label="Help"]');
      await p.click(`dialog[aria-label="Help"] button:text-is("${line}")`);
    },
    async end() {
      check(`${name}: without errors`, !errs.length, errs.join(' | '));
      await c.close();
    },
  };
}
/* run in the page */
const button = ([where, text]) =>
    [...document.querySelectorAll(where + ' button')].some(b => b.textContent === text && b.offsetWidth > 0),
  center = async () => {
    const c = (await import('./js/map/map.js')).worldView().map.getCenter();
    return [c.lat, c.lng];
  };

const jobs = [];
for (const [on, opts] of [
  ['computer', { viewport: { width: 1280, height: 800 } }],
  ['phone', phone],
]) {
  jobs.push(async () => {
    const t = await start(on, '#/cameras', opts),
      near = async (lat, lon) => {
        const [a, b] = await t.p.evaluate(center);
        return Math.hypot(a - lat, b - lon) < 1.5;
      };
    await t.cams('Oslo');
    await t.go('#/map/world');
    await t.ok('the map offers the place that was chosen in Cameras', button, ['.strip', 'Show Oslo']);
    check(`${on}: and does not move by itself`, !(await near(59.9, 10.7)));
    await t.p.click('.strip button:text-is("Show Oslo")');
    await t.ok('one press, and its card is there', () => document.querySelector('.seltitle')?.textContent === 'Oslo');
    // asked from here: waitForFunction does not wait for what an async function finds out
    let there = false;
    for (let n = 0; n < 200 && !(there = await near(59.9, 10.7)); n++) await t.p.waitForTimeout(150);
    check(`${on}: and the map goes there`, there, await t.p.evaluate(center));
    await t.not('then it is offered no longer', button, ['.strip', 'Show Oslo']);

    // Crime keeps its board while the map is out of the page
    await t.go('#/map/crime');
    await t.ok('Crime begins with it', () => /,Oslo$/.test(location.hash));
    await t.cams('Denver');
    await t.p.evaluate(() => history.go(-2)); // one step for the place, one for the screen
    await t.ok('back in Crime, the newer place is offered', button, ['.crimeboard', 'Near Denver']);
    // slow publishers: what they answer comes only when the reader is somewhere else again
    let answer;
    const late = new Promise(r => (answer = r)),
      outside = u => u.hostname !== 'localhost' && u.protocol !== 'blob:';
    await t.c.route(outside, r => late.then(() => r.abort()).catch(() => {}));
    await t.p.click('.crimeboard button:text-is("Near Denver")');
    await t.ok('and Crime goes there', () => /,Denver$/.test(location.hash));
    await t.not('then it is offered no longer', button, ['.crimeboard', 'Near Denver']);
    // in Cameras, London is no place to measure from but a group of cameras
    await t.cams('London');
    await t.help('Look for crimes near a place');
    await t.ok('the same when one comes through Help', button, ['.crimeboard', 'Near London']);
    const sight = ok => {
      const b = document.querySelector('.crimefind input').getBoundingClientRect(),
        e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      if (ok) return !!e?.closest('.crimefind');
      return { ok: !!e?.closest('.crimefind'), at: [b.x, b.y, innerHeight].map(Math.round), over: e?.outerHTML.slice(0, 200) };
    };
    await t.p.waitForFunction(sight, true).catch(() => {});
    const seen = await t.p.evaluate(sight);
    check(`${on}: and the search is in sight`, seen.ok, seen);
    const offered = await t.p.evaluate(() => {
      const b = [...document.querySelectorAll('.crimeboard button')]
          .find(b => b.textContent === 'Near London')
          .getBoundingClientRect(),
        e = document.elementFromPoint(b.x + b.width / 2, b.bottom - 2);
      return { text: e?.closest('button')?.textContent, at: [b.y, b.bottom, innerHeight].map(Math.round) };
    });
    check(`${on}: with what is offered beside it`, offered.text === 'Near London', offered);
    const asking = await t.p.evaluate(() => document.querySelector('.crimeboard').innerText);
    answer();
    await t.comes(x => document.querySelector('.crimeboard').innerText !== x, asking);
    await t.p.waitForTimeout(1000); // nothing tells that the page does not move any more
    const still = await t.p.evaluate(sight);
    check(`${on}: and stays there when the answers for the place before arrive`, still.ok, [still, asking.slice(0, 300)]);
    await t.go('#/map/world');
    await t.ok('and on the map itself', button, ['.strip', 'Show London']);
    await t.end();
  });
  jobs.push(async () => {
    const t = await start(on + ', Crime without a place', '#/map/crime', opts);
    await t.ok('asks for one', () => /Type a place to see/.test(document.querySelector('.crimeboard')?.textContent));
    const list = () => !!document.querySelector('.crimefind .sugg:not([hidden]) button');
    await t.p.fill('.crimefind input', 'Denv');
    await t.ok('offers what begins with the letters', list);
    await t.p.fill('.crimefind input', '');
    await t.ok('and closes that list when the box is emptied', () => document.querySelector('.crimefind .sugg').hidden);
    await t.cams('Denver');
    await t.p.evaluate(() => history.go(-2)); // one step for the place, one for the screen
    // not before one is back: Cameras, which one has just left, has the same end of its address
    await t.ok('begins with the one chosen meanwhile', () => /^#\/map\/crime\/.*,Denver$/.test(location.hash));
    await t.go('#/map/crime/now');
    await t.ok('the live list opens', () => !document.querySelector('.crimefind') && document.querySelector('.crimeboard'));
    await t.help('Look for crimes near a place');
    await t.ok('Help leads from the live list to the search', () => document.querySelector('.crimefind')?.offsetWidth > 0);
    await t.end();
  });
  /* what is still loading, or being looked up, when the reader has gone on to another part */
  jobs.push(async () => {
    const t = await start(on + ', gone on', '#/fusion', { ...opts, ...CHICAGO });
    await t.c.addInitScript(() => {
      // the browser takes its time, as it does while it asks whether it may tell the position
      const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
      navigator.geolocation.getCurrentPosition = (f, ...more) => real(x => (window.TELL = () => f(x)), ...more);
    });
    await t.p.evaluate(() =>
      localStorage.setItem('hb.here', JSON.stringify({ lat: 41.85, lon: -87.65, name: 'Chicago', at: Date.now(), by: 'map' })),
    );
    await t.p.reload();
    await t.ok('it begins', () => window.highbrowStarted);
    await t.go('#/map/world');
    await t.ok('the map is there', () => document.querySelector('.mobtabs, .strip'));
    const late = [];
    let open = false;
    await t.c.route(
      u => u.hostname === 'localhost' && /\/js\/crime\/board\.js/.test(u.pathname),
      r => (open ? r.continue() : late.push(r)),
    );
    await t.go('#/map/crime');
    for (let n = 0; n < 200 && !late.length; n++) await t.p.waitForTimeout(100);
    await t.go('#/cameras');
    await t.ok('Cameras is there', () => document.querySelector('.camscreen')?.offsetWidth > 0);
    const was = await t.p.evaluate(() => [location.hash, localStorage.getItem('hb.here')]);
    open = true;
    for (const r of late) await r.continue();
    await t.p.evaluate(async () => {
      await import('./js/crime/board.js');
      await new Promise(r => setTimeout(r, 700)); // nothing tells that nothing happens
    });
    const is = await t.p.evaluate(async () => [
      location.hash,
      localStorage.getItem('hb.here'),
      (await import('./js/crime/search.js')).now.at,
    ]);
    check(`${on}: Crime that comes late changes neither the address nor the place`, was.join() === is.slice(0, 2).join(), [
      was,
      is,
    ]);
    check(`${on}: and looks for nothing yet`, is[2] === null, is[2]);
    await t.go('#/map/crime');
    await t.ok('but begins with that place as soon as one is back', () => /,Chicago$/.test(location.hash));
    // the position comes when one is in another section of the map: nothing of it is for that one
    await t.p.click('.crimefind button:text-is("Near me")');
    await t.ok('the position is asked for', () => window.TELL);
    await t.go('#/map/earth');
    await t.ok('another section is open', () => !document.querySelector('.crimeboard'));
    const sheet = () =>
        t.p.evaluate(() => [document.querySelector('[data-sheet]')?.dataset.sheet, localStorage.getItem('hb.here')].join()),
      before = await sheet();
    await t.p.evaluate(() => (window.TELL(), (window.TELL = null)));
    check(`${on}: the position that comes late for Crime leaves another section alone`, before === (await sheet()), [
      before,
      await sheet(),
    ]);
    await t.go('#/cameras');
    await t.p.click('.camscreen button:text-is("Near me")');
    await t.ok('the position is asked for', () => window.TELL);
    await t.go('#/fusion');
    await t.ok('another part is open', () => !document.querySelector('.camscreen'));
    await t.p.evaluate(() => window.TELL());
    await t.p.waitForTimeout(500);
    check(`${on}: one that comes late for Cameras does not fetch the reader back`, /#\/fusion/.test(t.p.url()), t.p.url());
    await t.go('#/cameras');
    await t.ok(
      'but is there when one comes back',
      () => document.querySelector('.camhead')?.textContent === 'Near your location',
    );
    await t.end();
  });
}
jobs.push(async () => {
  const t = await start('own place', '#/cameras', CHICAGO),
    bare = () => t.p.evaluate(() => !/\d\.\d/.test(location.hash));
  await t.p.click('.camscreen button:text-is("Near me")');
  await t.ok('Cameras shows it', () => document.querySelector('.camhead')?.textContent === 'Near your location');
  await t.go('#/map/world');
  await t.ok('the map offers it', button, ['.strip', 'Show your location']);
  await t.p.click('.strip button:text-is("Show your location")');
  await t.ok('and shows it', () => document.querySelector('.seltitle')?.textContent === 'Your location');
  for (const [name, right] of [
    ['Cameras', () => document.querySelector('.camscreen')],
    ['Night sky', () => document.querySelector('#astroplace')?.value === 'My location'],
    ['Open in Geolocation', () => /Shown: your location/i.test(document.querySelector('.desk')?.textContent)],
    // last, because another section of the map closes the card
    ['Crimes', () => [...document.querySelectorAll('.crimefind button')].some(b => b.textContent === 'Near your location')],
  ]) {
    await t.go('#/map/world');
    await t.p.click(`[aria-label="More about this place"] button:text-is("${name}")`);
    await t.ok(`${name} has it`, right);
    check(`own place: and it never stands in the address of ${name}`, await bare(), t.p.url());
  }
  await t.go('#/investigate/around');
  await t.ok('Around a place offers it', button, ['.tries', 'Start at your location']);
  await t.p.click('.tries button:text-is("Start at your location")');
  await t.ok('and looks there', () => /around your location/.test(document.querySelector('.desk')?.textContent));
  const at = await t.p.evaluate(() => JSON.parse(localStorage.getItem('hb.here')));
  check('own place: it stays the own one, and not to the door', at.own && at.lat === 41.878 && at.lon === -87.63, at);
  await t.not('then it is offered no longer', button, ['.tries', 'Start at your location']);
  await t.end();
});
await together(jobs, e => check('runs to its end', false, String(e.stack || e).slice(0, 400)));
await br.close();
close();
done();
