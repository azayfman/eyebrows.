// The Cameras screen: searching by place, live video that starts by itself, and what is said where there is none.
import { checks, serve, browser, context, open, phone } from './lib.mjs';

const { check, done } = checks('cameras'),
  J = (id, data) => JSON.stringify({ id, updated: new Date().toISOString(), data }),
  PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
  denver = i => [39.7392, -104.9903 + i / 50];
/* Denver streams, Boise has short clips, Oslo sends pictures. */
const files = {
    'data/cams.json': J('cams', {
      by: ['Road office', 'Clip office', 'Picture office', 'Port office'],
      in: ['Testland', 'Clipville', 'Picton', 'Portland'],
      rows: [
        ['Switched off', ...denver(0), 'https://pic.test/off.png', 0, 'https://live.test/off.m3u8', 1],
        ['Dead 1', ...denver(1), 'https://pic.test/d.png', 0, 'https://dead.test/1.m3u8'],
        ...Array.from({ length: 20 }, (_, i) => [`Live ${i + 2}`, ...denver(i + 2), '', 0, `https://live.test/${i + 2}.m3u8`]),
        ...Array.from({ length: 3 }, (_, i) => [
          `Clip ${i}`,
          43.6135 + i / 50,
          -116.2035,
          '',
          1,
          `https://live.test/clip${i}.mp4`,
        ]),
        ['Harbour', 59.9127, 10.7461, 'https://pic.test/oslo.png', 2],
        ['Quay', 25.1283, 121.7419, '', 3, 'https://pic.test/endless'],
      ],
    }),
    'data/views.json': J('views', {
      by: ['Parks', 'River office'],
      rows: [
        ['Geyser', 44.46, -110.83, 'https://pic.test/geyser.png', 0, '', 'https://park.test/geyser', 'Old Park'],
        [
          'Kuma River',
          32.487,
          130.622,
          '',
          1,
          'UC8ZZlK9HyQ7WmLZbamIvwcg',
          'https://www.youtube.com/channel/UC8ZZlK9HyQ7WmLZbamIvwcg',
          'Kyushu',
        ],
      ],
    }),
  },
  { base, close } = await serve(rel => files[rel]),
  br = await browser({ maps: true });
const until = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 20000, polling: 200 }).catch(() => {}),
  start = async (hash, opts = {}) => {
    const asked = [],
      ctx = await context(br, {
        answers: {
          'pic.test': { status: 200, contentType: 'image/png', body: PNG },
          'dead.test': { status: 410, body: '' },
          // a stream that is on its way for as long as the test lasts
          'live.test': async u => {
            asked.push(u);
            await new Promise(r => setTimeout(r, 20000).unref());
            return null;
          },
        },
        ...opts,
      });
    ctx.on('request', r => /photon|nominatim/.test(r.url()) && asked.push(r.url()));
    const { p, errs } = await open(ctx, base, hash);
    await p.waitForSelector('.camscreen .tile', { timeout: 20000 });
    return { ctx, p, errs, asked };
  },
  said = p => p.innerText('.camscreen [role=status]'),
  names = p => p.locator('.camscreen .tile .t').evaluateAll(l => l.map(x => x.lastChild.data)),
  videos = p => p.locator('.camscreen video').count(),
  search = async (p, q) => {
    await p.fill('.camfind input', q);
    await p.keyboard.press('Enter');
  };

await Promise.all([
  /* a computer */
  (async () => {
    const { ctx, p, errs, asked } = await start('#/cameras', { viewport: { width: 1300, height: 1300 } });
    check('from the start there is live video from everywhere', /^23 cameras with live video/.test(await said(p)), await said(p));
    check(
      'only live ones are shown at first',
      (await names(p)).every(n => /^(Live|Dead|Quay|Kuma)/.test(n)),
      await names(p),
    );
    await search(p, 'Denver');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Denver');
    const near = await names(p);
    check(
      'a city: the nearest first, without the one that is switched off',
      near.slice(0, 3).join() === 'Dead 1,Live 2,Live 3',
      near,
    );
    check('it says how many there are', /^21 cameras with live video within 60 km/.test(await said(p)), await said(p));
    check(
      'the distance is told',
      /^Road office, 1\.\d km away$/.test(await p.innerText('.tile .s')),
      await p.innerText('.tile .s'),
    );
    check('the address keeps the place', /^#\/cameras\/39\.7\d+,-104\.9\d+,Denver$/.test(await p.evaluate(() => location.hash)));
    check('a known city is not sent to anybody', !asked.some(u => /photon|nominatim/.test(u)), asked);

    /* playing */
    await until(p, () => /not coming/.test(document.querySelector('.tile').textContent));
    check('a camera that does not send says so', /not coming/.test(await p.innerText('.tile >> nth=0')));
    await until(p, () => document.querySelectorAll('.camscreen video').length === 6);
    check('six videos start by themselves, one in place of the failed one', (await videos(p)) === 6, await videos(p));
    check('they are silent', await p.evaluate(() => [...document.querySelectorAll('.camscreen video')].every(v => v.muted)));
    await p.getByRole('button', { name: 'Show more' }).click();
    check('more can be shown', (await names(p)).length === 23, await names(p));
    await p.evaluate(() => document.querySelector('.camscreen .wall').lastElementChild.scrollIntoView());
    // of those on screen the first six play, so the very last one may have to wait
    const moved = () => {
      const on = [...document.querySelectorAll('.camscreen .tile')].map(t => !!t.querySelector('video'));
      return !on.slice(0, 9).includes(true) && on.slice(9).filter(Boolean).length === 6;
    };
    await until(p, moved);
    check('the ones that come into view start, and the ones that leave stop', await p.evaluate(moved));
    await p.getByLabel('Start the videos').uncheck();
    check('switched off, none plays', (await videos(p)) === 0, await videos(p));
    await p.getByRole('button', { name: 'Watch live: Live 3', exact: true }).click();
    check('one can still be started by hand', (await videos(p)) === 1);
    await p.getByRole('button', { name: 'Change the size: Live 3', exact: true }).click();
    const [big, small] = await p.evaluate(() => [2, 3].map(i => document.querySelectorAll('.camscreen .tile')[i].offsetWidth));
    check('a camera can be made larger', big > 2 * small, [big, small]);

    /* leaving the screen */
    await p.evaluate(() => {
      window.left = document.querySelector('.camscreen');
      location.hash = '#/investigate';
    });
    await until(p, () => !window.left.isConnected && !window.left.querySelector('video'));
    check('on another screen nothing goes on playing', await p.evaluate(() => !window.left.querySelector('video')));
    await p.click('.nav.areas a.cameras');
    await until(p, () => window.left.isConnected);
    check('coming back, the place is still there', (await p.innerText('.camhead')) === 'Near Denver');

    /* places without live video */
    await search(p, 'Boise');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Boise');
    check(
      'without live video the clips nearby are shown, and that is said',
      /^No live video within 60 km of Boise/.test(await said(p)) && (await names(p)).join() === 'Clip 0,Clip 1,Clip 2',
      [await said(p), await names(p)],
    );
    await p.getByRole('button', { name: /nearest live video instead/ }).click();
    check(
      'the nearest live video is one press away',
      (await names(p))[0] === 'Dead 1' && /1,0\d\d km away/.test(await said(p)),
      await said(p),
    );
    await search(p, 'Oslo');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Oslo');
    check(
      'pictures only: that is said too',
      (await names(p)).join() === 'Harbour' && /with pictures/.test(await said(p)),
      await said(p),
    );
    await p.selectOption('.camfind select', 'views');
    await p.getByRole('button', { name: /nearest views of nature instead/ }).click();
    check('parks can be chosen', (await names(p))[0] === 'Geyser', await names(p));
    await p.selectOption('.camfind select', 'all');
    await search(p, 'Denver');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Denver');
    check('with pictures too, the one that is switched off is there', (await names(p))[0] === 'Switched off', await names(p));
    check(
      'and its video can be tried',
      (await p.getByRole('button', { name: 'Try the live video: Switched off' }).count()) === 1,
    );
    await p.selectOption('.camfind select', 'live');

    /* whole areas */
    await p.fill('.camfind input', 'testl');
    await p.waitForSelector('.camfind .sugg button:has-text("Testland")', { timeout: 8000 }).catch(() => {});
    check(
      'an area is suggested with what it has',
      /Testland\s+All of it: 21 cameras with live video/.test(await p.innerText('.camfind .sugg')),
      await p.innerText('.camfind .sugg'),
    );
    await p.click('.camfind .sugg button');
    check(
      'and shown as a whole',
      (await p.innerText('.camhead')) === 'Testland' && (await p.evaluate(() => location.hash)) === '#/cameras/Testland',
    );
    await search(p, 'clipville');
    check(
      'typed out, it needs no list',
      (await p.innerText('.camhead')) === 'Clipville' && /^No live video in Clipville/.test(await said(p)),
    );
    check(
      'areas with live video are offered',
      (await p.innerText('.picks')).replace(/\s+/g, ' ') === 'Testland 21 Portland 1 Everywhere',
    );
    /* two other kinds of live video */
    await search(p, 'Keelung');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Keelung');
    await p.getByRole('button', { name: 'Watch live: Quay' }).click();
    await p
      .waitForFunction(() => document.querySelector('.camscreen img.camimg')?.naturalWidth, null, { timeout: 9000 })
      .catch(() => {});
    check(
      'an endless picture counts as live video',
      (await names(p))[0] === 'Quay' &&
        (await p.evaluate(() => document.querySelector('.camscreen .camimg').src)) === 'https://pic.test/endless' &&
        (await p.getByRole('button', { name: 'Stop the video: Quay' }).count()) === 1,
      await names(p),
    );
    await p.getByRole('button', { name: 'Stop the video: Quay' }).click();
    check('stopped, it lets go of the connection', (await p.locator('.camscreen .tile').first().locator('img').count()) === 0);
    await search(p, 'Kumamoto');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Kumamoto');
    await p.getByRole('button', { name: 'Watch the video: Kuma River' }).click();
    const frame = await p.getAttribute('.camscreen iframe', 'src');
    check(
      'a live channel is shown as whatever is live there',
      /\/embed\/live_stream\?channel=UC8ZZlK9HyQ7WmLZbamIvwcg&autoplay=1/.test(frame),
      frame,
    );
    await p.getByRole('button', { name: 'Everywhere' }).click();
    check('and everywhere again', (await p.innerText('.camhead')) === 'From everywhere');

    /* on the map */
    await search(p, 'Denver');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Denver');
    await p.getByRole('button', { name: 'On the map: Live 3', exact: true }).click();
    await until(p, () => /Live 3/.test(document.querySelector('.seltitle')?.textContent));
    check(
      'a camera can be seen on the map',
      (await p.innerText('.seltitle')) === 'Live 3' && (await p.evaluate(() => location.hash)) === '#/map/surveillance',
    );
    // the map was built only now, and the board under it makes room at the same moment: neither may end the flight
    const at = () =>
      p.evaluate(async () => {
        const { map } = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView(),
          c = map.getCenter();
        return [map.getZoom(), c.lat, c.lng].map(n => Math.round(n * 100) / 100);
      });
    let there;
    for (let i = 0; i < 60 && (there = await at())[0] !== 13; i++) await p.waitForTimeout(250);
    check('and a map that was opened just for it goes there', there.join() === '13,39.74,-104.93', there);
    check('no errors', !errs.length, errs);
    await ctx.close();
  })(),
  /* addresses and one's own place */
  (async () => {
    const { ctx, p, errs } = await start('#/cameras/43.6135,-116.2035,Our%20street', {
      permissions: ['geolocation'],
      geolocation: { latitude: 39.74, longitude: -104.99 },
      reducedMotion: 'reduce',
    });
    check('an address opens its place', (await p.innerText('.camhead')) === 'Near Our street');
    await p.getByRole('button', { name: 'Near me' }).click();
    await until(p, () => /your location/.test(document.querySelector('.camhead').textContent));
    check('near me', (await p.innerText('.camhead')) === 'Near your location' && (await names(p))[0] === 'Dead 1');
    check('one’s own place does not go into the address', !(await p.evaluate(() => location.hash)).includes('39.7'));
    check('who asked for less movement starts videos by hand', (await videos(p)) === 0);
    await p.evaluate(() => (location.hash = '#/cameras/%E0%A4%A'));
    check('an address that cannot be read does no harm', (await p.locator('.camscreen .tile').count()) > 0);
    check('no errors with addresses', !errs.length, errs);
    await ctx.close();
  })(),
  /* a phone */
  (async () => {
    const { ctx, p, errs } = await start('#/cameras', phone);
    check('phone: nothing is wider than the screen', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await search(p, 'Denver');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Denver');
    check(
      'phone: a search brings the cameras into view',
      await p.evaluate(() => document.querySelector('.camscreen .tile').getBoundingClientRect().top < innerHeight / 2),
    );
    // the nearest one sends nothing, so the next ones are what plays
    await p.evaluate(() => document.querySelectorAll('.camscreen .tile')[1].scrollIntoView({ block: 'center' }));
    const plays = () => {
      const on = [...document.querySelectorAll('.camscreen .tile')].map(t => !!t.querySelector('video'));
      return on[1] && on.filter(Boolean).length <= 2;
    };
    await until(p, plays);
    check('phone: what comes into view starts, at most two at a time', await p.evaluate(plays), await videos(p));
    check('phone: no errors', !errs.length, errs);
    await ctx.close();
  })(),
]);
/* a list that does not arrive */
{
  const ctx = await context(br);
  await ctx.route('**/data/{cams,views}.json*', r => r.abort());
  const { p } = await open(ctx, base, '#/cameras');
  await p.waitForSelector('text=could not start', { timeout: 20000 }).catch(() => {});
  check(
    'without the list that is said, and can be tried again',
    (await p.getByRole('button', { name: 'Try again' }).count()) === 1,
  );
  await ctx.close();
}
await br.close();
close();
done();
