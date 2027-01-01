// The search in public posts: how far back each site is read, posts per day as the sites count them, copies of one post folded
// into one, accounts hidden, the most liked first, a period, a language, and older posts.
import { serve, browser, context, open, checks, together, phone } from './lib.mjs';
const { check, done } = checks('posts'),
  { base, close } = await serve(),
  br = await browser(),
  H = 36e5,
  now = Date.now(),
  ago = h => new Date(now - h * H).toISOString(),
  asked = []; // every address that was asked
/** Asks until the answer fits, and gives the last one. */
const until = async (ask, fits, seconds = 12) => {
  let a;
  for (let i = 0; i < seconds * 10 && !fits((a = await ask())); i++) await new Promise(r => setTimeout(r, 100));
  return a;
};
const bsky = (n, h, text, o = {}) => ({
    uri: `at://did:plc:x/app.bsky.feed.post/p${n}`,
    author: { handle: o.who || `user${n}.example` },
    record: { createdAt: ago(h), text, langs: [o.lang || 'en'], ...(o.link && { embed: { external: { uri: o.link } } }) },
    likeCount: o.likes || 0,
  }),
  toot = (n, h, text) => ({
    id: String(1000 - n),
    created_at: ago(h),
    content: `<p>${text}</p>`,
    account: { acct: `toot${n}@example` },
    favourites_count: 0,
    language: 'en',
    url: `https://mastodon.example/${n}`,
  });
const answers = {
  'app.bsky.feed.searchPosts': url => {
    asked.push(url);
    const u = new URL(url).searchParams;
    // one piece of the chart
    if (u.get('limit') === '1') return { posts: [], hitsTotal: 500 };
    if (u.get('lang') === 'de')
      return { posts: [bsky(300, 2, 'Ein Beben in den Alpen heute morgen', { lang: 'de' })], hitsTotal: 1 };
    // the second page: what was written before the first one
    if (u.get('until')) return { posts: [bsky(200, 30, 'An older post on the quake')], hitsTotal: 1 };
    return {
      hitsTotal: 400,
      cursor: 'for members only',
      posts: [
        bsky(1, 1, 'Strong quake near the coast https://t.example/a', { who: 'bot.example' }),
        bsky(2, 2, 'STRONG quake near the coast: https://t.example/b'),
        bsky(3, 3, 'What a day', { link: 'https://news.example/quake?utm_source=x' }),
        bsky(4, 4, 'Look at this', { link: 'https://www.news.example/quake' }),
        bsky(5, 5, 'Everybody is fine here after the quake', { likes: 90 }),
        ...Array.from({ length: 95 }, (_, i) => bsky(10 + i, 6, `Number ${i} about the quake in our town`)),
      ],
    };
  },
  'timelines/tag/': url => {
    asked.push(url);
    return [toot(1, 200, 'A quake, a week ago')];
  },
  'api/v1/tags/': {
    history: Array.from({ length: 7 }, (_, i) => ({ day: String((Math.floor(now / 864e5) - i) * 86400), uses: '7' })),
  },
  'hn.algolia.com': url => {
    asked.push(url);
    return { hits: [], nbHits: 3, nbPages: 0, page: 0 };
  },
  'lemmy.world': { posts: [] },
};
const start = async opts => {
  const ctx = await context(br, { answers, ...opts }),
    { p, errs } = await open(ctx, base, '#/investigate/socmint'),
    out = p.locator('.desk.two .stack').last();
  await p.getByLabel('Word, name or hashtag').fill('big quake');
  await p.keyboard.press('Enter');
  await out.locator('tbody tr:has(.acts)').first().waitFor();
  return { ctx, p, errs, out, rows: () => out.locator('tbody tr:has(.acts)').count() };
};
await together(
  [
    async () => {
      const { ctx, p, errs, out, rows } = await start(),
        reach = out.locator('.reach');
      await until(
        () => reach.innerText(),
        t => /Lemmy/.test(t),
      );
      const t = await reach.innerText();
      check(
        'it is said how far back every site was read, and that Mastodon is searched by hashtag',
        /Bluesky to \d/.test(t) &&
          /Mastodon \(only the hashtag #bigquake\) to its oldest post/.test(t) &&
          /Older ones can be/.test(t),
        t,
      );
      await out.locator('.perday svg').waitFor();
      const day = await out.locator('.perday').innerText();
      check(
        'the chart has posts per day, counted by the sites',
        /Posts per day, the last 7 full days/.test(day) && /counted by/.test(day),
        day,
      );
      await out.locator('.perday button:text-is("Show as table")').click();
      const counts = (await out.locator('.perday tbody tr').allInnerTexts()).map(x => x.split('\t').slice(1));
      check('the same number every day is a level line', counts.length === 7 && counts.every(x => x[0] === '500'), counts);
      check(
        'and today, which is not over yet, is not in it',
        asked.filter(u => /limit=1&/.test(u)).every(u => +new Date(new URL(u).searchParams.get('until')) <= now),
      );
      const first = out.locator('tbody tr:has(.acts)').first();
      check(
        'copies of a post are one row',
        /1 more post with the same text or link/.test(await first.innerText()),
        await first.innerText(),
      );
      await first.locator('summary').click();
      check('that opens', /user2\.example/.test(await first.innerText()), await first.innerText());
      const all = await out.innerText();
      check(
        'and so are posts with the same link',
        (all.match(/1 more post with the same text or link/g) || []).length === 2,
        all.slice(0, 900),
      );
      const was = await rows();
      await first.getByRole('button', { name: 'Hide all posts of bot.example' }).click();
      await until(rows, n => n === was, 3);
      check('an account can be hidden', !/bot\.example/.test(await out.innerText()));
      const back = p.getByRole('button', { name: 'Show bot.example again' });
      check('and stays hidden in the next search', await back.isVisible());
      await p.getByLabel('Order').selectOption({ label: 'Most liked first' });
      await until(
        () => out.locator('tbody tr:has(.acts)').first().innerText(),
        t => /90 likes/.test(t),
      );
      check('the most liked first', /90 likes/.test(await out.locator('tbody tr:has(.acts)').first().innerText()), asked.at(-1));
      check('the sites are asked for them', asked.some(u => /sort=top/.test(u)) && asked.some(u => /api\/v1\/search\?/.test(u)));
      await back.click();
      await until(
        () => out.innerText(),
        t => /bot\.example/.test(t),
      );
      check('a hidden account comes back', /bot\.example/.test(await out.innerText()));
      await p.getByLabel('Order').selectOption({ label: 'Newest first' });
      await out.getByRole('button', { name: 'Load older posts' }).click();
      await until(
        () => out.innerText(),
        t => /An older post on the quake/.test(t),
      );
      check('older posts are added below', /An older post on the quake/.test(await out.innerText()));
      check('until there are none', await out.getByRole('button', { name: 'Load older posts' }).isHidden());
      await p.getByLabel('Language').selectOption({ label: 'German' });
      await until(
        () => out.innerText(),
        t => /Ein Beben/.test(t),
      );
      check('one language', /Ein Beben/.test(await out.innerText()) && !/Everybody is fine/.test(await out.innerText()));
      await p.getByLabel('Language').selectOption({ label: 'Any language' });
      await p.getByLabel('Period').selectOption({ label: 'Last 24 hours' });
      await until(
        () =>
          out
            .locator('.perday')
            .innerText()
            .catch(() => ''),
        t => /three hours/.test(t),
      );
      check(
        'and a period, without what is older',
        !/A quake, a week ago/.test(await out.innerText()) &&
          /Posts per three hours, the last 24 hours/.test(await out.innerText()),
        (await out.innerText()).slice(0, 600),
      );
      check('no errors', !errs.length, errs.join(' | '));
      await ctx.close();
    },
    /* robots that tell of one thing in their own words, each with its page written in the text */
    async () => {
      const USGS = 'https://earthquake.usgs.gov/earthquakes/eventpage/',
        quake = (n, h, text, o) => bsky(n, h, `M ${text}`, o),
        ctx = await context(br, {
          answers: {
            ...answers,
            'app.bsky.feed.searchPosts': url =>
              /limit=1&/.test(url)
                ? { posts: [], hitsTotal: 5 }
                : {
                    hitsTotal: 9,
                    posts: [
                      quake(1, 1, `2.9, 46 km E of Yakutat. ${USGS}aka2027aajmlp`, { who: 'robot1.example' }),
                      quake(2, 1.1, `2.90 near Yakutat, Alaska, 12 km deep (${USGS}aka2027aajmlp).`, { who: 'robot2.example' }),
                      // the same number on a page of its own
                      quake(3, 1.2, `2.9 Alaska https://quakes.example/q/aka2027aajmlp?utm_source=x`, { who: 'robot3.example' }),
                      quake(9, 1.25, `2.9 live https://live.example/map?focus=usgs%3Aaka2027aajmlp`, { who: 'robot6.example' }),
                      // two pages of one account, whose name has a figure in it
                      quake(10, 1.26, `1.1 on film https://films.example/shakywatch24/one`, { who: 'robot7.example' }),
                      quake(11, 1.27, `1.2 on film https://films.example/shakywatch24/two`, { who: 'robot8.example' }),
                      // cut short in the text, whole in what comes with it
                      {
                        ...quake(4, 1.3, '2.9 in the north, earthquake.usgs.gov/earthquak...', { who: 'robot4.example' }),
                        record: {
                          ...quake(4, 1.3, '2.9 in the north, earthquake.usgs.gov/earthquak...').record,
                          facets: [{ features: [{ uri: `${USGS}aka2027aajmlp` }] }],
                        },
                      },
                      quake(5, 2, `3.1, 5 km N of Ouzinkie. ${USGS}aka2027bbbbbb`, { who: 'robot1.example' }),
                      // one robot writes the address of its map under everything
                      quake(6, 3, '4.0 near Testville. All quakes: https://robot5.example/map', { who: 'robot5.example' }),
                      quake(7, 4, '4.4 near Oldtown. All quakes: https://robot5.example/map', { who: 'robot5.example' }),
                      // and a list of many is none of them
                      quake(8, 5, `of the day: ${USGS}aka2027aajmlp ${USGS}aka2027bbbbbb ${USGS}aka2027cccccc`, {
                        who: 'daily.example',
                      }),
                    ],
                  },
            'timelines/tag/': [
              {
                ...toot(1, 1.5, ''),
                content: `<p>Quake 2.9 <a href="https://m.example/tags/quake" class="mention hashtag" rel="tag">#quake</a> <a href="${USGS}aka2027aajmlp"><span class="invisible">https://</span><span>earthquake.usgs.gov/ea</span></a></p>`,
              },
            ],
          },
        }),
        { p, errs } = await open(ctx, base, '#/investigate/socmint'),
        out = p.locator('.desk.two .stack').last(),
        rows = out.locator('tbody tr:has(.acts)');
      await p.getByLabel('Word, name or hashtag').fill('big quake');
      await p.keyboard.press('Enter');
      await until(
        () => out.locator('summary').allInnerTexts(),
        l => l.some(t => /^5 more/.test(t)),
      );
      const l = (await rows.allInnerTexts()).map(t => t.replace(/\s+/g, ' '));
      check(
        'several robots with one page of an earthquake are one row, also when the address only stands in the text',
        l.filter(t => /5 more posts with the same text or link/.test(t)).length === 1 && /robot1\.example/.test(l[0]),
        l,
      );
      check(
        'another earthquake of the same robot, its map under every post and a list of many quakes join nothing',
        l.length === 7 &&
          ['Ouzinkie', 'Testville', 'Oldtown', 'of the day', 'M 1.1 on film', 'M 1.2 on film'].every(x =>
            l.some(t => t.includes(x)),
          ),
        l,
      );
      check('robots: no errors', !errs.length, errs.join(' | '));
      await ctx.close();
    },
    async () => {
      const { ctx, p, errs, out } = await start(phone);
      await out.locator('.perday svg').waitFor();
      const r = await p.evaluate(() => ({
        wide: document.documentElement.scrollWidth - innerWidth,
        small: [...document.querySelectorAll('.choices select, .acts button, .older button')]
          .filter(x => x.offsetHeight && x.offsetHeight < 38)
          .map(x => x.textContent.slice(0, 20) + x.offsetHeight),
      }));
      check(
        'phone: nothing is wider than the screen, and everything is large enough to press',
        r.wide <= 0 && !r.small.length,
        r,
      );
      check('phone: no errors', !errs.length, errs.join(' | '));
      await ctx.close();
    },
  ],
  e => check('nothing broke off', false, e.stack),
);
await br.close();
close();
done();
