// The Cameras screen: searching by place, live video that starts by itself, and what is said where there is none.
import { SLOW, checks, serve, browser, context, open, phone } from './lib.mjs';

const { check, done } = checks('cameras'),
  J = (id, data) => JSON.stringify({ id, updated: new Date().toISOString(), data }),
  PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
  denver = i => [39.7392, -104.9903 + i / 50];
/* Denver streams, Boise has short clips, Oslo sends pictures. Testland and Clipville are areas of one land. */
const files = {
    'data/cams.json': J('cams', {
      by: ['Road office', 'Clip office', 'Picture office', 'Port office'],
      in: ['Testland', 'Clipville', 'Picton', 'Portland'],
      land: ['Great Test', 'Great Test', 'Europe', 'Asia'],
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
        ['Harbour, I-95 at the quay', 59.9127, 10.7461, 'https://pic.test/oslo.png', 2],
        ['Quay', 25.1283, 121.7419, '', 3, 'https://pic.test/endless'],
      ],
    }),
    'data/views.json': J('views', {
      by: ['Parks', 'River office'],
      in: ['Testland', 'Kyushu'],
      land: ['Great Test', 'Asia'],
      rows: [
        ['Geyser', 44.46, -110.83, 'https://pic.test/geyser.png', 0, '', 'https://park.test/geyser', 'Old Park', 0, '2026-03-02'],
        ['Old Stream', 44.47, -110.84, '', 0, '', 'https://park.test/stream', 'Old Park', 0],
        [
          'Kuma River',
          32.487,
          130.622,
          '',
          1,
          'UC8ZZlK9HyQ7WmLZbamIvwcg',
          'https://www.youtube.com/channel/UC8ZZlK9HyQ7WmLZbamIvwcg',
          'Kyushu',
          1,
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
  videos = p => p.locator('.camscreen video:not([aria-hidden])').count(),
  search = async (p, q) => {
    await p.fill('.camfind input', q);
    await p.keyboard.press('Enter');
  };

await Promise.all([
  /* a computer */
  (async () => {
    const { ctx, p, errs, asked } = await start('#/cameras', { viewport: { width: 1300, height: 1600 } });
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
    // (which town it is near follows once the list of towns is there)
    await until(p, () => /, near /.test(document.querySelector('.tile .s').innerText));
    check(
      'the distance is told',
      /^Road office, 1\.\d km away, near Denver, Colorado$/.test(await p.innerText('.tile .s')),
      await p.innerText('.tile .s'),
    );
    check('the address keeps the place', /^#\/cameras\/39\.7\d+,-104\.9\d+,Denver$/.test(await p.evaluate(() => location.hash)));
    check('a known city is not sent to anybody', !asked.some(u => /photon|nominatim/.test(u)), asked);

    /* playing */
    await until(p, () => /not coming/.test(document.querySelector('.tile').textContent));
    check('a camera that does not send says so', /not coming/.test(await p.innerText('.tile >> nth=0')));
    await until(p, () => document.querySelectorAll('.camscreen video:not([aria-hidden])').length === 6);
    check('six videos start by themselves, one in place of the failed one', (await videos(p)) === 6, await videos(p));
    check('they are silent', await p.evaluate(() => [...document.querySelectorAll('.camscreen video')].every(v => v.muted)));
    await p.getByRole('button', { name: 'Show more' }).click();
    check('more can be shown', (await names(p)).length === 23, await names(p));
    await p.evaluate(() => document.querySelector('.camscreen .wall').lastElementChild.scrollIntoView());
    // of those on screen the first six play, so the very last one may have to wait
    const moved = () => {
      const on = [...document.querySelectorAll('.camscreen .tile')].map(t => !!t.querySelector('video:not([aria-hidden])'));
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
      (await names(p)).join() === 'Harbour, I-95 at the quay' && /with pictures/.test(await said(p)),
      await said(p),
    );
    await p.selectOption('.camfind select', 'views');
    await p.getByRole('button', { name: /nearest views of nature instead/ }).click();
    check('parks can be chosen', (await names(p)).join() === 'Old Stream,Geyser,Kuma River', await names(p));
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
    /* the buttons for places */
    const picks = async i => (await p.innerText(`.picks >> nth=${i}`)).replace(/\s+/g, ' ');
    check(
      'the groups come first, with "Everywhere" in front, and the areas of the chosen one below',
      (await picks(0)) === 'Everywhere 23 ★ My cameras 0 Great Test 21 Asia 2' && (await picks(1)) === 'Testland 21',
      [await picks(0), await picks(1)],
    );
    await p.selectOption('.camfind select', 'all');
    check(
      'the buttons and their numbers follow the kind of camera',
      (await picks(0)) === 'Everywhere 30 ★ My cameras 0 Great Test 27 Asia 2 Europe 1' &&
        (await picks(1)) === 'Testland 24 Clipville 3',
      [await picks(0), await picks(1)],
    );
    await p.getByRole('button', { name: /^Great Test/ }).click();
    check(
      'a whole land can be shown',
      (await p.innerText('.camhead')) === 'Great Test' && /^27 cameras\. Here is a mix/.test(await said(p)),
      await said(p),
    );
    await p.selectOption('.camfind select', 'views');
    await search(p, 'testland');
    check(
      'nature cameras belong to the area they stand in',
      /^2 cameras with views of nature\./.test(await said(p)) && (await names(p)).sort().join() === 'Geyser,Old Stream',
      await said(p),
    );
    await search(p, 'clipville');
    check(
      'where these lists have none, nothing is said about the owners',
      /^No views of nature in Clipville in these lists\. Here are 3 cameras with short clips/.test(await said(p)),
      await said(p),
    );
    await p.selectOption('.camfind select', 'live');

    /* names of parks, roads and single cameras */
    await p.fill('.camfind input', 'old park');
    await p.waitForSelector('.camfind .sugg button:has-text("Old Park")', { timeout: 8000 }).catch(() => {});
    await p.locator('.camfind .sugg button:has-text("Old Park")').first().click();
    check(
      'a park is found, also its camera that is only seen on its own page',
      (await names(p)).sort().join() === 'Geyser,Old Stream' &&
        /^No live video from the cameras with “Old Park”/.test(await said(p)),
      [await names(p), await said(p)],
    );
    const old = p.locator('.camscreen .tile', { hasText: 'Old Stream' });
    check(
      'that one leads to its page',
      (await old.getByRole('link', { name: 'Watch on its own page' }).getAttribute('href')) === 'https://park.test/stream',
    );
    check(
      'the way to the page of a camera stands on its tile, and not twice where it is watched there',
      (await p.getByRole('link', { name: 'Its own page: Geyser' }).getAttribute('href')) === 'https://park.test/geyser' &&
        (await old.getByRole('link').count()) === 1,
    );
    check(
      'an older picture says from when it is',
      /An older picture: when the list was made, it was from 2 Mar 2026\./.test(
        await p.locator('.camscreen .tile', { hasText: 'Geyser' }).innerText(),
      ),
      await p.locator('.camscreen .tile', { hasText: 'Geyser' }).innerText(),
    );
    for (const q of ['i95', 'I-95', 'Interstate 95', 'i95 quay', 'I 95']) {
      await search(p, q);
      check(`a road is found as ${q}`, (await names(p)).join() === 'Harbour, I-95 at the quay', await names(p));
    }
    check('and kept in the address', (await p.evaluate(() => location.hash)) === '#/cameras/find:I%2095');

    /* one's own cameras */
    await p.getByRole('button', { name: 'Add to my cameras: Harbour' }).click();
    await search(p, 'Denver');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Denver');
    await p.getByRole('button', { name: 'Add to my cameras: Live 4', exact: true }).click();
    await p.getByRole('button', { name: /My cameras/ }).click();
    check(
      'cameras with a star are shown together, whatever kind is chosen',
      (await names(p)).join() === 'Harbour, I-95 at the quay,Live 4' && (await p.innerText('.camhead')) === 'My cameras',
      await names(p),
    );
    check(
      'they are kept in the browser',
      await p.evaluate(
        () =>
          JSON.parse(localStorage['hb.cams.mine'])
            .map(m => m[2])
            .join() === 'Harbour, I-95 at the quay,Live 4',
      ),
    );
    await p.getByRole('button', { name: 'Take away from my cameras: Live 4' }).click();
    check('and can be taken away again', /★ My cameras 1/.test(await picks(0)), await picks(0));

    /* over the whole screen */
    await search(p, 'Denver');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Denver');
    await p.getByRole('button', { name: 'Full screen: Live 3', exact: true }).click();
    const shown = () => p.innerText('.bigcam h2');
    check('a camera fills the screen', (await shown()) === 'Live 3' && (await p.locator('.bigcam video').count()) === 1);
    check(
      'and there is nothing left of the screen around it',
      await p.evaluate(() => {
        const r = document.querySelector('.bigcam').getBoundingClientRect();
        return r.width === innerWidth && r.height === innerHeight;
      }),
    );
    await p.locator('.bigcam h2').click();
    await p.keyboard.press('ArrowRight');
    check('an arrow key goes to the next one', (await shown()) === 'Live 4' && (await p.locator('.bigcam video').count()) === 1);
    await p.keyboard.press('ArrowLeft');
    await p.keyboard.press('ArrowLeft');
    check('and back', (await shown()) === 'Live 2', await shown());
    await p.keyboard.press('Escape');
    await until(p, () => !document.querySelector('.bigcam'));
    check('Escape closes it, and the video with it', (await p.locator('.bigcam').count()) === 0);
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
      (await p.innerText('.seltitle')) === 'Live 3' &&
        /^#\/map\/surveillance(\/@.*)?$/.test(await p.evaluate(() => location.hash)), // it may say already what is in view
      await p.evaluate(() => [document.querySelector('.seltitle').textContent, location.hash]),
    );
    const sent = await p.evaluate(async () => {
      const get = f => import(new URL(f, document.baseURI).href),
        S = (await get('js/map/map.js')).worldView();
      return (await get('js/map/send.js')).forCase(S.sel, S.at);
    });
    check(
      'and goes to a case from there with its owner, its video and its place',
      sent.from === 'Road office' && sent.facts.Video === 'https://live.test/3.m3u8' && sent.lat === 39.7392,
      sent,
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
  /* the wall on the map, where no video starts by itself */
  (async () => {
    for (const saver of [false, true]) {
      const ctx = await context(br, {
          answers: {
            'pic.test': { status: 200, contentType: 'image/png', body: PNG },
            'live.test': { status: 200, contentType: 'text/plain', body: 'no stream' },
          },
        }),
        { p, errs } = await open(ctx, base, '#/map/world');
      await p.evaluate(on => {
        localStorage['hb.met'] = '1';
        if (on) localStorage['hb.saver'] = 'true';
      }, saver);
      await p.evaluate(() => (location.hash = '#/map/surveillance'));
      await p.reload();
      const board = p.locator('.board');
      await board.getByRole('tab', { name: 'Watch cameras' }).click();
      await p.waitForSelector('.board .tile', { timeout: 20000 });
      const has = name =>
        p.evaluate(name => {
          const t = [...document.querySelectorAll('.board .tile')].find(t => t.querySelector('.t').textContent === name);
          return [!!t?.querySelector('canvas.camimg'), t?.querySelector('.cam').innerText || ''];
        }, name);
      if (!saver)
        check(
          'the mix from everywhere begins with cameras that have a picture',
          (await board.locator('.tile').evaluateAll(l => l.slice(0, 3).map(t => !!t.querySelector('.cam img')))).every(Boolean),
          await board.locator('.tile .t').allTextContents(),
        );
      await board.getByRole('searchbox').fill('Quay');
      await until(p, () => document.querySelectorAll('.board .tile').length === 2); // the harbour has the word too
      await board.locator('.wall').evaluate(w => w.scrollIntoView());
      if (saver) {
        await p.waitForTimeout(1500);
        check('who saves data gets no picture out of a video', !(await has('Quay'))[0], await has('Quay'));
      } else {
        await until(p, () => document.querySelector('.board .tile canvas'));
        const quay = await has('Quay');
        check(
          'a camera that only sends video shows one picture out of it, and says so',
          quay[0] && /From the video at \d\d:\d\d/.test(quay[1]) && /Watch live/.test(quay[1]),
          quay,
        );
        check('the video itself has ended', await p.evaluate(() => !document.querySelector('.board .peek')));
        await board.getByRole('button', { name: 'Watch live: Quay' }).click();
        check('it can still be started', (await board.locator('.tile img[alt="Live video from Quay"]').count()) === 1);
        await board.getByRole('button', { name: 'Stop the video: Quay' }).click();
        check('and then the picture is back', (await has('Quay'))[0]);
        await board.getByRole('searchbox').fill('Live 5');
        await until(p, () => /Live 5/.test(document.querySelector('.board .tile')?.textContent));
        await until(p, () => /only sends video/.test(document.querySelector('.board .tile .noimg')?.textContent));
        check('one whose video does not come says what it said before', /only sends video/.test((await has('Live 5'))[1]), await has('Live 5')); // prettier-ignore
      }
      check('no errors with the wall on the map', !errs.length, errs);
      await ctx.close();
    }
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
    const pictures = await p
      .locator('.camscreen .tile')
      .evaluateAll(l => l.map(t => [t.querySelector('.t').lastChild.data, !!t.querySelector('img.camimg')]));
    check(
      'phone: where no video starts by itself, cameras with a picture come first',
      pictures[0][1] && pictures.findLastIndex(x => x[1]) < pictures.findIndex(x => !x[1]),
      pictures,
    );
    check('phone: one that only YouTube shows waits behind all others', !pictures.some(x => x[0] === 'Kuma River'), pictures);
    await p.locator('.camscreen .tile', { hasText: 'Quay' }).evaluate(t => t.scrollIntoView({ block: 'center' }));
    await until(p, () => document.querySelector('.camscreen .tile canvas'));
    const quay = await p.locator('.camscreen .tile', { hasText: 'Quay' }).locator('.cam').innerText();
    check(
      'phone: one that only sends video shows a picture out of it',
      (await p.locator('.camscreen .tile canvas').count()) === 1 && /From the video at \d\d:\d\d/.test(quay),
      quay,
    );
    await p.evaluate(() => (location.hash = '#/cameras/Testland')); // something for Back to go to
    check('phone: nothing is wider than the screen', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await search(p, 'Denver');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Denver');
    check(
      'phone: a search brings the cameras into view',
      await p.evaluate(() => document.querySelector('.camscreen .tile').getBoundingClientRect().top < innerHeight / 2),
    );
    await p.waitForTimeout(1500);
    check('phone: nothing starts by itself at first, it may cost money', (await videos(p)) === 0, await videos(p));
    check(
      'phone: how much data it takes is said',
      /At most two at a time\. That can use 2 GB/.test(await p.innerText('.camscreen')),
    );
    await p.getByLabel('Start the videos').check();
    // the nearest one sends nothing, so the next ones are what plays
    await p.evaluate(() => document.querySelectorAll('.camscreen .tile')[1].scrollIntoView({ block: 'center' }));
    const plays = () => {
      const on = [...document.querySelectorAll('.camscreen .tile')].map(t => !!t.querySelector('video:not([aria-hidden])'));
      return on[1] && on.filter(Boolean).length <= 2;
    };
    await until(p, plays);
    check('phone: what comes into view starts, at most two at a time', await p.evaluate(plays), await videos(p));
    await p.getByLabel('Start the videos').uncheck();
    await p.getByRole('button', { name: 'Change the size: Live 3', exact: true }).tap();
    const fills = () =>
        p.evaluate(() => {
          const r = document.querySelector('.bigcam').getBoundingClientRect(),
            v = document.querySelector('.bigcam .camimg').getBoundingClientRect();
          return r.width === innerWidth && r.height === innerHeight && v.width > innerWidth * 0.9 && v.bottom <= innerHeight;
        }),
      swipe = dx =>
        p.evaluate(dx => {
          // Safari's engine lets nobody make touches, so these are plain events that carry the same facts
          const el = document.querySelector('.bigcam .stage'),
            at = x => [{ identifier: 1, target: el, clientX: x, clientY: 300 }],
            tell = (type, x, touches) =>
              el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { touches, changedTouches: at(x) }));
          tell('touchstart', 200, at(200));
          tell('touchend', 200 + dx, []);
        }, dx);
    check(
      'phone: "Larger" opens the camera over the whole screen',
      (await p.innerText('.bigcam h2')) === 'Live 3' && (await fills()),
    );
    await swipe(-120);
    check('phone: a swipe goes to the next camera', (await p.innerText('.bigcam h2')) === 'Live 4');
    await swipe(120);
    check('phone: and back', (await p.innerText('.bigcam h2')) === 'Live 3');
    await swipe(20);
    check('phone: a small slip does nothing', (await p.innerText('.bigcam h2')) === 'Live 3');
    await p.setViewportSize({ width: 844, height: 390 });
    check('phone: held sideways it fills the screen too', await fills());
    check(
      'phone: the picture gets most of the height then',
      await p.evaluate(() => document.querySelector('.bigcam .camimg').getBoundingClientRect().height > innerHeight * 0.65),
      await p.evaluate(() => document.querySelector('.bigcam .camimg').getBoundingClientRect().height),
    );
    await p.setViewportSize({ width: 390, height: 664 });
    await p.goBack();
    await until(p, () => !document.querySelector('.bigcam'));
    check('phone: Back closes it and stays with the cameras', /^#\/cameras/.test(await p.evaluate(() => location.hash)));
    // a still picture opens it as well
    await search(p, 'Oslo');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Oslo');
    await p.locator('.camscreen .tile img.camimg').tap();
    check('phone: so does a tap on the picture', /^Harbour/.test(await p.innerText('.bigcam h2')));
    await p.getByRole('button', { name: 'Close' }).tap();
    await until(p, () => !document.querySelector('.bigcam'));
    /* a place chosen here, then one on the map: the offer of that is in sight, wherever the list was left */
    await search(p, 'Denver');
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Denver');
    const gone = async () => {
        await p.evaluate(() => (location.hash = '#/investigate'));
        await p.waitForFunction(() => !document.querySelector('.camscreen'), null, { timeout: 20000 });
      },
      back = async () => {
        await p.evaluate(() => document.querySelector('.nav.areas a.cameras').click());
        await p.waitForSelector('.camscreen .tile');
        await p.waitForTimeout(300);
      },
      roll = by =>
        p.evaluate(async by => {
          const el = document.querySelector('.camscreen');
          el.scrollTop += by;
          await new Promise(r => setTimeout(r, 200));
          return el.scrollTop;
        }, by),
      offered = () =>
        p.evaluate(() => {
          const b = [...document.querySelectorAll('.camscreen button')].find(x => x.textContent === 'Near Boise'),
            r = b?.getBoundingClientRect(),
            top = document.querySelector('.camscreen').getBoundingClientRect().top;
          return !!r?.height && r.top >= top && r.bottom <= innerHeight && document.elementFromPoint(r.x + 20, r.y + 20) === b;
        });
    check('phone: nothing is offered without a newer place', !(await offered()));
    await gone();
    await p.evaluate(async () => {
      const { goHere } = await import(new URL('js/core/here.js', document.baseURI).href);
      goHere({ name: 'Boise', lat: 43.6135, lon: -116.2035 }, 'map');
    });
    await back();
    check('phone: a newer place from the map is offered where one looks', await offered(), await roll(0));
    await p.getByRole('button', { name: 'Show more' }).tap();
    const low = await roll(1500);
    await gone();
    await back();
    check('phone: also where the list was left further down', low > 1400 && (await offered()), [low, await roll(0)]);
    await roll(900);
    for (let i = 0; i < 10 * SLOW && (await offered()); i++) await p.waitForTimeout(100); // the page hears of it a moment later
    check('phone: and it makes room for who goes on with the cameras', !(await offered()), await roll(0));
    await search(p, 'Testland');
    await until(p, () => document.querySelector('.camhead').textContent === 'Testland');
    await p.waitForTimeout(300);
    check(
      'phone: after a newer choice here it is not offered any more',
      !(await p.getByRole('button', { name: 'Near Boise' }).count()),
    );
    await p.goBack();
    await gone();
    await p.evaluate(async () => {
      const { goHere } = await import(new URL('js/core/here.js', document.baseURI).href);
      goHere({ name: 'Boise', lat: 43.6135, lon: -116.2035 }, 'map');
    });
    await back();
    await p.getByRole('button', { name: 'Near Boise' }).tap();
    await until(p, () => document.querySelector('.camhead').textContent === 'Near Boise');
    check(
      'phone: pressed, it shows that place and is gone',
      (await p.innerText('.camhead')) === 'Near Boise' && !(await offered()),
      await p.innerText('.camhead'),
    );
    check('phone: no errors', !errs.length, errs);
    await ctx.close();
  })(),
  /* A video that freezes, and a reader who has left. The clock is moved by hand; the video claims to play while its time stands still. */
  (async () => {
    const ctx = await context(br, {
      viewport: { width: 1300, height: 1600 },
      answers: { 'pic.test': { status: 200, contentType: 'image/png', body: PNG } },
    });
    await ctx.clock.install();
    await ctx.addInitScript(() => {
      const P = HTMLMediaElement.prototype,
        on = v => /live\.test/.test(v.src);
      window.loads = 0;
      P.canPlayType = () => 'maybe';
      P.play = function () {
        window.loads++;
        return Promise.resolve();
      };
      P.load = () => {};
      Object.defineProperty(P, 'src', {
        configurable: true,
        get() {
          return this.getAttribute('data-src') || '';
        },
        set(x) {
          this.setAttribute('data-src', x);
        },
      });
      Object.defineProperty(P, 'paused', { configurable: true, get: () => false });
      Object.defineProperty(P, 'seeking', { configurable: true, get: () => false });
      Object.defineProperty(P, 'readyState', {
        configurable: true,
        get() {
          return on(this) ? 4 : 0;
        },
      });
      Object.defineProperty(P, 'currentTime', {
        configurable: true,
        get() {
          return /\/3\.m3u8/.test(this.src) ? 7 : Date.now() / 1000;
        },
      });
    });
    const { p, errs } = await open(ctx, base, '#/cameras/39.7392,-104.9903,Denver');
    await p.waitForSelector('.camscreen .tile', { timeout: 20000 });
    const tile = p.locator('.camscreen .tile', { hasText: /Live 3(?!\d)/ }),
      met = () =>
        p.evaluate(() =>
          document.querySelectorAll('.camscreen video:not([aria-hidden])').forEach(v => v.dispatchEvent(new Event('playing'))),
        );
    await until(p, () => document.querySelectorAll('.camscreen video:not([aria-hidden])').length === 6);
    await met();
    const before = await p.evaluate(() => window.loads);
    await p.clock.runFor(18000);
    await met();
    check('a video that stands still is started once more', (await p.evaluate(() => window.loads)) === before + 1);
    await p.clock.runFor(18000);
    check(
      'if that does not help it says so, and is not called live any longer',
      /The video stopped and did not go on/.test(await tile.innerText()) && !(await tile.locator('.live').isVisible()),
      await tile.innerText(),
    );
    check('another one takes its place', (await videos(p)) === 6, await videos(p));
    await p.clock.fastForward(601000);
    check('when nothing was touched for ten minutes, the videos stop', (await videos(p)) === 0, await videos(p));
    check('and it says why', /nothing was touched for 10 minutes/.test(await p.innerText('.camscreen .rest')));
    await p.getByRole('button', { name: 'Go on' }).click();
    check('one press and they go on', (await videos(p)) === 6 && !(await p.locator('.camscreen .rest').isVisible()));
    await p.getByRole('button', { name: 'Full screen: Live 4', exact: true }).click();
    check(
      'while one fills the screen, those behind it rest',
      (await videos(p)) === 0 && (await p.locator('.bigcam video').count()) === 1,
      await videos(p),
    );
    await p.getByRole('button', { name: 'Close', exact: true }).click();
    await until(p, () => document.querySelectorAll('.camscreen video:not([aria-hidden])').length === 6);
    check('and go on when it is closed', (await videos(p)) === 6, await videos(p));
    await p.getByLabel('Start the videos').uncheck();
    await p.getByRole('button', { name: 'Watch live: Live 5', exact: true }).click();
    await met();
    await p.clock.fastForward(601000);
    check('one that was started by hand goes on', (await videos(p)) === 1, await videos(p));
    await p.clock.fastForward(3001000);
    check('but not for longer than an hour without a touch', (await videos(p)) === 0, await videos(p));
    check('no errors with a frozen video', !errs.length, errs);
    await ctx.close();
  })(),
]);
/* going back, other parts of the app, and cameras that send nothing */
await Promise.all([
  (async () => {
    const { ctx, p, errs } = await start('#/cameras', { viewport: { width: 1300, height: 900 }, reducedMotion: 'reduce' }),
      head = t => until(p, t => document.querySelector('.camhead').textContent === t, t),
      title = () => p.innerText('.camhead'),
      hash = () => p.evaluate(() => location.hash);
    await p.getByRole('button', { name: 'Show more' }).click();
    const mixed = await names(p);
    await search(p, 'Denver');
    await head('Near Denver');
    await p.getByRole('button', { name: 'Show more' }).click();
    const down = await p.evaluate(() => {
      const el = document.querySelector('.camscreen');
      el.scrollTop = 1200;
      return el.scrollTop;
    });
    check('the list can be rolled', down > 900, down);
    await p.evaluate(() => (location.hash = '#/investigate'));
    await p.waitForFunction(() => !document.querySelector('.camscreen'), null, { timeout: 20000 });
    await p.goBack();
    await p.waitForSelector('.camscreen .tile');
    const at = () => p.evaluate(() => document.querySelector('.camscreen').scrollTop);
    await until(p, y => Math.abs(document.querySelector('.camscreen').scrollTop - y) < 3, down);
    check(
      'back from another screen, the list stands where it was left',
      Math.abs((await at()) - down) < 3 && (await names(p)).length === 23,
      [await at(), down, (await names(p)).length],
    );
    await p.evaluate(() => (location.hash = '#/cameras/43.6135,-116.2035,Boise')); // the search box would roll the list up first
    await head('Near Boise');
    await p.getByRole('button', { name: /^Great Test/ }).click();
    await head('Great Test');
    await p.goBack();
    await head('Near Boise');
    check('each place is a step for going back', (await title()) === 'Near Boise' && /,Boise$/.test(await hash()), await title());
    await p.goBack();
    await head('Near Denver');
    await until(p, y => Math.abs(document.querySelector('.camscreen').scrollTop - y) < 3, down);
    check(
      'the one before it too, rolled as far as it was and with as many cameras',
      (await title()) === 'Near Denver' && Math.abs((await at()) - down) < 3 && (await names(p)).length === 23,
      [await title(), await at(), (await names(p)).length],
    );
    await p.goBack();
    await head('From everywhere');
    check(
      'and the mix from the beginning, the same as it was',
      (await title()) === 'From everywhere' && (await names(p)).join() === mixed.join(),
      [await title(), await names(p), mixed],
    );
    await p.goForward();
    await head('Near Denver');
    check('forward works as well', (await title()) === 'Near Denver' && /,Denver$/.test(await hash()));
    await p.click('.nav.areas a.cameras');
    await p.waitForTimeout(300);
    check('the tab keeps the place and its address', (await title()) === 'Near Denver' && /,Denver$/.test(await hash()));
    check('no errors while going back', !errs.length, errs);
    await ctx.close();
  })(),
  /* a place chosen in another part of the app, and none of the picture, the video and the search answers */
  (async () => {
    const ctx = await context(br, {
      viewport: { width: 1300, height: 1000 },
      answers: {
        'pic.test': { status: 404, body: '' },
        'live.test': { status: 410, body: '' },
        'photon.komoot.io': { status: 503, body: '' },
        'nominatim.openstreetmap.org': { status: 503, body: '' },
      },
    });
    await ctx.addInitScript(() => {
      if (!localStorage['hb.here'])
        localStorage['hb.here'] = JSON.stringify({ lat: 59.9133, lon: 10.739, name: 'Oslo', at: Date.now(), by: 'map' });
    });
    const { p } = await open(ctx, base, '#/cameras');
    await p.waitForSelector('.camscreen .tile', { timeout: 20000 });
    check(
      'who has chosen no place here begins with the one from another part of the app, and it is in the address',
      (await p.innerText('.camhead')) === 'Near Oslo' &&
        (await p.evaluate(() => location.hash)) === '#/cameras/59.9133,10.7390,Oslo',
      await p.innerText('.camhead'),
    );
    const sizes = () =>
      p.locator('.camscreen .tile .camimg:visible').evaluateAll(l => l.map(x => x.offsetWidth / x.offsetHeight));
    await until(p, () => /not sending a picture/.test(document.querySelector('.camscreen .tile').innerText));
    check(
      'a picture that does not come leaves its place with a word in it',
      /^The camera is not sending a picture right now\.$/.test(await p.innerText('.camscreen .tile .noimg')) &&
        (await sizes()).every(x => Math.abs(x - 16 / 9) < 0.05),
      [await sizes(), await p.innerText('.camscreen .tile')],
    );
    await search(p, 'Denver');
    // six at once ask for their stream, and each asks more than once before it gives up
    await p
      .waitForFunction(() => /not coming/.test(document.querySelectorAll('.camscreen .tile')[1]?.innerText), null, {
        timeout: 45000,
      })
      .catch(() => {});
    const second = p.locator('.camscreen .tile').nth(1);
    check(
      'so does a video, and the camera is not called live then',
      /The video is not coming/.test(await second.locator('.noimg').innerText()) &&
        !(await second.locator('.live').isVisible()) &&
        (await sizes()).every(x => Math.abs(x - 16 / 9) < 0.05),
      [await sizes(), await second.innerText()],
    );
    await search(p, 'Elm Street 12, Smallville');
    await until(p, () => /does not answer/.test(document.querySelector('.camfind .sugg').innerText));
    check(
      'a search that could not be made is not called a place that does not exist',
      (await p.innerText('.camfind .sugg')) === 'The search for addresses does not answer right now. Cities still work.',
      await p.innerText('.camfind .sugg'),
    );
    await p.evaluate(async () => {
      const { goHere } = await import(new URL('js/core/here.js', document.baseURI).href);
      location.hash = '#/investigate';
      goHere({ name: 'Boise', lat: 43.6135, lon: -116.2035 }, 'map');
    });
    await p.waitForFunction(() => !document.querySelector('.camscreen'), null, { timeout: 20000 });
    await p.click('.nav.areas a.cameras');
    await p.waitForSelector('.camscreen .tile');
    check(
      'a place that was chosen here is kept, and the newer one from elsewhere is offered',
      (await p.innerText('.camhead')) === 'Near Denver' && (await p.getByRole('button', { name: 'Near Boise' }).isVisible()),
      await p.innerText('.camhead'),
    );
    /* how often a picture is asked for, and where a camera stands that has no exact place */
    const facts = await p.evaluate(async () => {
      const at = f => import(new URL(f, document.baseURI).href),
        [{ pace, fresh, near, camera }, { roadCam, viewCam }, { kept }] = await Promise.all([
          at('js/cams/camera.js'),
          at('js/map/layers.js'),
          at('js/cams/big.js'),
        ]),
        road = r => roadCam(['Quick', 'Slow'], r, [10, 300]),
        slow = road(['B', 40, -105, 'https://pic.test/b', 1]),
        real = Date.now;
      const same = [0, 299e3, 301e3].map(ms => {
        Date.now = () => 3e5 * 5e6 + ms;
        return fresh(slow);
      });
      Date.now = real;
      return {
        paces: [road(['A', 40, -105, 'https://pic.test/a', 0]), slow, { img: 'x' }, { img: 'x', pace: 10, heavy: true }].map(
          pace,
        ),
        steps: new Set(same).size + ' ' + (same[0] === same[1]),
        words: camera(slow).innerText,
        quick: camera(road(['A', 40, -105, 'https://pic.test/a', 0])).textContent,
        film: await near(road(['Motorway A1, its cameras in turn', 49.6, 6.2, '', 1, 'https://live.test/a1.m3u8'])),
        park: await near(viewCam(['Parks'], ['Lake', 44.1, -110.1, 'https://pic.test/l', 0, '', '', 'Old Park', 0, '', 1])),
        spot: await near(viewCam(['Parks'], ['Lake', 39.74, -104.99, 'https://pic.test/l', 0, '', '', 'Old Park', 0])),
        closer: [
          road(['Motorway A1, its cameras in turn', 49.6, 6.2, '', 1, 'https://live.test/a1.m3u8']),
          viewCam(['Parks'], ['Lake', 44.1, -110.1, 'https://pic.test/l', 0, '', '', 'Old Park', 0, '', 1]),
          viewCam(['Buoys'], ['Buoy 41041', 14.3, -46.1, 'https://pic.test/b', 2, '', '', '', 0]),
          slow,
        ].map(d => [d.zoomTo ?? 'street', kept(d, { la: 1, lo: 2 }).zoomTo ?? 'street'].join()),
      };
    });
    const twice = await p.evaluate(async () => {
      const at = f => import(new URL(f, document.baseURI).href),
        [{ roadCam, viewCam }, { kept }, { forCase }, { sendToGraph }] = await Promise.all(
          ['js/map/layers.js', 'js/cams/big.js', 'js/map/send.js', 'js/inv/desk.js'].map(at),
        ),
        out = [];
      for (const [make, name] of [
        [roadCam, '5th Ave & Union St'],
        [roadCam, 'Aurora Ave N & N 85th St'],
        [viewCam, '1st Lake'],
        [viewCam, 'Aurora over the lake'],
      ]) {
        const d = make(['Owner'], [name, 47.6097, -122.3347, 'https://pic.test/' + name.length, 0, '', '', 'Old Park', 0]),
          [tile, card] = [kept(d, { la: d.la, lo: d.lo }), await forCase(d, [d.lo, d.la])],
          [a, b] = [await sendToGraph(tile.kind, tile.label, tile), await sendToGraph(card.kind, card.label, card)];
        out.push([a.label, card.label, a.id === b.id]);
      }
      return out;
    });
    check(
      'a camera saved from its tile and from its card on the map is one item in a case, also when its name begins with a digit',
      twice.length === 4 && twice.every(([a, b, one]) => a === b && one),
      twice,
    );
    check(
      '“Go closer” shows the way of cameras in turn, a park, and the sea around a buoy, and the street only for a camera that stands there',
      facts.closer.join(' ') === '11,11 10,10 0,0 street,street',
      facts.closer,
    );
    check(
      'a picture is asked for as often as its owner makes one, and large ones less often',
      facts.paces.join() === '10,300,60,120' && facts.steps === '2 true',
      facts,
    );
    check(
      'and that is what it says',
      /Checks again every 5 minutes\./.test(facts.words) && /Checks again every 10 seconds\./.test(facts.quick),
      facts,
    );
    check(
      'a film of several cameras and a camera without an exact place name no town',
      facts.film === 'the place is written in the picture' &&
        facts.park === 'somewhere in this park' &&
        facts.spot === 'near Denver, Colorado',
      facts,
    );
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
