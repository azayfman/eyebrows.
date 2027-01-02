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
      await rows.first().locator('summary').click();
      const opened = await rows.first().innerText();
      check(
        'the opened row shows what the others say in their own words',
        ['near Yakutat, Alaska, 12 km deep', 'M 2.9 in the north', 'M 2.9 live'].every(x => opened.includes(x)),
        opened,
      );
      /* an address that stands under posts about different things, whoever wrote it there, joins none of them */
      const groups = await p.evaluate(async () => {
        const { folded } = await import('./js/inv/fold.js'),
          form = 'https://form.example/report-a-quake.php',
          page = n => `https://quakes.example/info/${n}/quake.html`,
          post = (who, text, link, links = []) => ({ site: 'Bluesky', who, text, link, links }),
          names = l => folded(l).map(x => [x, ...x.same].map(r => r.who).join('+'));
        return {
          attached: names([
            post('india', 'M3.1, 67 km W of Tura. Submit a report!', page(1), [page(1) + '#reports', form]),
            post('pacific', 'M5.2, Fiji Islands. Submit a report!', page(2), [page(2) + '#reports', form]),
            post('fiji', 'M5.2 near Suva. Submit a report!', page(2), [form]),
            post('china', 'M3.1, Meghalaya, India. Submit a report!', page(1), [form]),
            post('lost', 'A quake. Submit a report!', undefined, [form]),
          ]),
          written: names([
            post('alaska', `M2.1, Karluk. ${page(3)} ${form}`),
            post('turkey', `M4.4, Malatya. ${page(4)} ${form}`),
            post('kodiak', `M2.1, W of Karluk ${page(3)}`),
          ]),
          // each with a page of its own beside the article, and the article is what one of them is about
          article: names([
            post('paper', 'Why the ground shook', 'https://news.example/why'),
            post('reader', 'Worth reading: https://news.example/why'),
            post('blog', 'I wrote more on this: https://news.example/why', 'https://blog.example/more'),
          ]),
          number: names([
            post('a', 'M2.9 https://quakes.example/eventpage/aka2027aajmlp https://maps.example/a'),
            post('b', 'M2.9 Yakutat https://quakes.example/eventpage/aka2027aajmlp https://maps.example/b'),
          ]),
          // one flaw on the pages of several sites, each post with the front page of its account
          flaw: names([
            post('en', 'A flaw in Example Server', 'https://flaws.example/en', ['https://nvd.example/detail/CVE-2026-160777']),
            post('de', 'Kritische Lücke in Example Server', 'https://flaws.example/de', [
              'https://cve.example/record?id=CVE-2026-160777',
            ]),
            post('other', 'Another flaw', undefined, ['https://nvd.example/detail/CVE-2026-160778']),
          ]),
          // a page with everything there is, attached to one post after another: a victim of a gang, a warning of a state
          victims: names([
            post('robot', 'New post from #Gang : Example Health More at : x', 'https://leaks.example/group/gang'),
            {
              ...post('robot@b', 'New post from #Gang : Example HealthMore at : x', 'https://leaks.example/group/gang'),
              site: 'Mastodon',
            },
            {
              ...post('robot@b', 'New post from #Gang : Example CarsMore at : x', 'https://leaks.example/group/gang'),
              site: 'Mastodon',
            },
            post('robot', 'New post from #Gang : Example Cars More at : x', 'https://leaks.example/group/gang'),
          ]),
          warnings: names([
            post('coast', 'Flood Advisory for Los Angeles', 'https://warn.example/alerts/?state=CA'),
            post('coast', 'Flood Watch for San Diego', 'https://warn.example/alerts/?state=CA'),
            post('coast', 'High wind in Fresno', 'https://warn.example/alerts/?state=CA'),
          ]),
          // two are enough when they begin nearly alike
          twoWarnings: names([
            post('coast', 'Flash Flood Warning for Los Angeles', 'https://warn.example/alerts/?state=CA'),
            post('coast', 'Flood Warning for Kern County', 'https://warn.example/alerts/?state=CA'),
          ]),
          // or when they have nothing in common at all
          unlike: names([
            post('coast', 'High wind in Fresno', 'https://warn.example/alerts/?state=CA'),
            post('coast', 'Flood watch for San Diego', 'https://warn.example/alerts/?state=CA'),
          ]),
          // short ones, and ones that differ in nothing but the number of a flaw, an exit or a flight
          ...Object.fromEntries(
            Object.entries({
              fires: ['Fire in Fresno', 'Fire in San Diego', 'https://news.example/fires'],
              quakes: ['Earthquake in Chile', 'Earthquake in Peru', 'https://news.example/quake'],
              strong: ['M 4.1 earthquake near Ridgecrest', 'M 3.2 earthquake near Ridgecrest', 'https://quakes.example/latest'],
              flaws: [
                'CISA adds CVE-2026-1111 to its list of exploited flaws',
                'CISA adds CVE-2026-2222 to its list of exploited flaws',
                'https://go.example/Z3Q',
              ],
              exits: ['A7 closed between exits 12 and 13', 'A7 closed between exits 31 and 32', 'https://roads.example/a7'],
              flights: ['Flight 12 to Oslo is late', 'Flight 14 to Oslo is late', 'https://air.example/board'],
              streets: ['Road closed: Main Street', 'Road closed: High Street', 'https://police.example/news'],
              counties: [
                'Flood Warning for Kern County',
                'Flood Warning for Kern and Inyo County',
                'https://warn.example/alerts/?state=CA',
              ],
              gangs: [
                'Acme (acme.example) was hit by Gang',
                'Kite Corp (kite.example) was hit by Gang',
                'https://leaks.example/group/gang',
              ],
              // a page with a long name is no article: its name says that it has many things, or the posts do not say what it says
              far_warnings: [
                'Flash Flood Warning for Kern County until 4:30 PM PST',
                'Flash Flood Warning for Inyo County until 6:00 PM PST',
                'https://weather.example/active-weather-alerts-for-california',
              ],
              far_zip: ['High wind in Fresno tonight', 'Flood watch along the San Joaquin', 'https://weather.example/zip/93721'],
              far_german: [
                'Amtliche WARNUNG vor STURMBÖEN für Kreis Plön',
                'Amtliche WARNUNG vor GLÄTTE für Kreis Fulda',
                'https://wetter.example/warnungen-aktuell-deutschland-karte-heute',
              ],
              far_police: [
                'Man arrested in Dover after stabbing',
                'Man arrested in Ashford after burglary',
                'https://police.example/latest-news-and-appeals-from-kent',
              ],
              far_victims: [
                'Lockbit has published a new victim: Acme',
                'Lockbit has published a new victim: Kite',
                'https://leaks.example/victims-of-the-lockbit-group-2026',
              ],
              far_plain: ['dense fog near fresno', 'strong wind near bakersfield', 'https://weather.example/hnx'],
              far_over: ['Tsunami warning for Chile', 'Tsunami warning for Chile cancelled', 'https://tsunami.example/warnings'],
              // places and things with numbers
              far_highway: ['Highway 99 closed after crash', 'Highway 41 closed after crash', 'https://police.example/traffic'],
              far_mile: ['I-5 closed at mile marker 123', 'I-5 closed at mile marker 140', 'https://police.example/traffic'],
              far_block: [
                'Shooting in the 1200 block of Main Street',
                'Shooting in the 3400 block of Main Street',
                'https://police.example/blotter',
              ],
              far_house: ['Structure fire, 12 Oak Lane', 'Structure fire, 48 Oak Lane', 'https://fire.example/incidents'],
              far_incident: ['Incident 4411: vehicle fire', 'Incident 4412: vehicle fire', 'https://fire.example/log'],
              // and one article each
              doubt_live: [
                'Talks resume in Geneva',
                'Talks in Geneva break off',
                'https://news.example/world/ukraine-war-live-updates',
              ],
              one_latest: [
                'Storm hits Oslo: 3 dead',
                'Storm hits Oslo: at least 5 dead',
                'https://news.example/world/oslo-storm-latest',
              ],
              doubt_story: ['Fire at Notre Dame', 'Cathedral of Paris burns', 'https://news.example/story/48213377'],
              doubt_short: ['Fire at Notre Dame', 'Cathedral of Paris burns', 'https://short.example/x7Kq2'],
              doubt_decimal: ['Inflation at 3.5 percent', 'Inflation at 3.9 percent', 'https://news.example/inflation'],
              one_slip: ['Bridge colapse in Springfield', 'Bridge collapse in Springfield', 'https://news.example/news'],
              doubt_more: ['HUGE FIRE IN PORTO', 'HUGE FIRE IN PORTO UNDER CONTROL', 'https://news.example/news'],
              // nobody can tell this from “A man was arrested in Leeds after a robbery” and “Officers found a body in Leeds”
              doubt_study: [
                'The new report on ocean heat is out',
                'The new study of the oceans shows record heat',
                'https://news.example/science/oceans',
              ],
              // the shortest address that a blog gives its posts
              far_wordpress: ['Fire in Leeds', 'Flood in York', 'https://blog.example/?p=12'],
              far_ages: ['Missing 14-year-old from Hove', 'Missing 61-year-old from Hove', 'https://police.example/hove'],
              far_km: ['One dead in crash at km 12', 'One dead in crash at km 47', 'https://police.example/a7'],
              far_building: [
                '3 killed in strike on building 12',
                '3 killed in strike on building 40',
                'https://news.example/x7Kq2',
              ],
              far_york: ['Fire in York', 'Fire in New York', 'https://alarm.example/news'],
              far_watch: ['Tornado watch for Kern County', 'Tornado warning for Kern County', 'https://warn.example/alerts'],
              far_niger: ['Coup attempt in Niger', 'Coup attempt in Nigeria', 'https://news.example/x7Kq2'],
              far_us: ['US seizes tanker', 'UK seizes tanker', 'https://news.example/x7Kq2'],
              far_no: ['Water in Oslo is safe to drink', 'Water in Oslo is not safe to drink', 'https://news.example/oslo'],
              far_ship: ['Tanker left Primorsk', 'Tanker on fire off Oman', 'https://ships.example/vessels/235012345'],
              far_leeds: [
                'A man was arrested in Leeds after a robbery',
                'Officers found a body in Leeds',
                'https://police.example/leeds',
              ],
              far_blog: [
                'War in Ukraine live blog',
                'Kharkiv power plant on fire',
                'https://news.example/war-in-ukraine-live-blog',
              ],
              far_turned: ['Israel attacks Iran', 'Iran attacks Israel', 'https://news.example/x7Kq2'],
              far_ways: ['Attack by Houthis in the Red Sea', 'Attack on Houthis in the Red Sea', 'https://news.example/x7Kq2'],
              far_denied: ['Army says it hit the depot', 'Army denies it hit the depot', 'https://news.example/news'],
              one_service: [
                'Secret Service director resigns',
                'The head of the Secret Service is leaving',
                'https://news.example/2027/01/secret-service-director-resigns',
              ],
              one_traffic: [
                'Drug traffic from Mexico rises',
                'More drugs cross the border',
                'https://news.example/a/drug-traffic-from-mexico-rises',
              ],
              one_type: [
                'Museum heist in Paris',
                'Paris museum heist: crown still missing',
                'https://news.example/index.php?type=article&id=77',
              ],
              one_toll: ['Explosion at plant kills 2', 'Explosion at plant kills 7', 'https://news.example/a/8812345'],
              doubt_toll: ['Ferry sinks off Greece, 3 dead', 'Ferry sinks off Greece, 5 dead', 'https://news.example/latest'],
              one_toll_ja: ['地震 熊本 3人 死亡', '地震 熊本 5人 死亡 確認', 'https://news.example/world'],
            }).map(([k, [a, b, link]]) => [k, names([post('x', a, link), post('x', b, link)])]),
          ),
          // on all kinds of pages: with a number, a short name, and the name of an authority, a region or a river
          hidden: `Structure fire, Oak Lane | Medical aid, Elm Street
            Flood warning: River Thames at Reading | Flood warning: River Thames at Windsor
            Magnitude 4.1 earthquake near Parkfield | Magnitude 3.2 earthquake near Parkfield
            akira has just published a new victim: acme.example | akira has just published a new victim: kite.example
            outage in barnet | outage in barnes
            qilin added northwind traders | qilin added contoso ltd
            Brush fire off Route 9 near Cooper Hill | Kitchen fire on Dayton Street
            Gale force 8 in Fisher | Gale force 9 in Dogger
            CVE-2026-4411 in Zyxel routers exploited | CVE-2026-4390 in Zyxel firewalls exploited
            Gas leak evacuates school in Derby | Gas leak evacuates hospital in Derby
            Crash on the Bay Bridge | Crash on the Golden Gate Bridge
            San Diego police investigate shooting in Logan Heights | San Diego police investigate shooting in City Heights
            Amber alert cancelled: girl found in Reno | Amber alert: boy missing from Sparks
            Zone B evacuation order | Zone C evacuation order
            RER A : trafic perturbé | RER B : trafic interrompu
            Amtliche Warnung vor Frost für Landkreis Kassel | Amtliche Warnung vor Frost für Landkreis Gießen
            Ostrzeżenie 2 stopnia: burze w powiecie radomskim | Ostrzeżenie 2 stopnia: upał w powiecie płockim
            Пожар на складе в Туле | Пожар на рынке в Рязани
            停電 千葉県 | 停電 茨城県
            زلزال يضرب أغادير | زلزال يضرب وهران`
            .split('\n')
            .map(l => l.trim().split(' | '))
            .flatMap(([a, b]) =>
              'zone4 p2000 gauge/12345 site/07374000 a1B2c quakes derby akira flood-warnings-for-the-river-thames city-of-san-diego-police-department weather-and-travel-warnings-for-the-north updates-from-our-control-room'
                .split(' ')
                .filter(
                  p => names([post('x', a, `https://warn.example/${p}`), post('x', b, `https://warn.example/${p}`)]).length < 2,
                )
                .map(p => `${a} | ${b} @ ${p}`),
            ),
          split:
            `world/asia/landslide-buries-village-in-nepal | Landslide buries village in Nepal | Rescuers dig for survivors after landslide in Nepal
            us-news/hurricane-anna-makes-landfall-in-florida-1234567 | Hurricane Anna makes landfall in Florida | Florida braces as Hurricane Anna comes ashore
            politik/bundestag-beschliesst-haushalt-2027-a-123456.html | Bundestag beschließt Haushalt 2027 | Haushalt 2027: So stimmte der Bundestag ab
            inrikes/stor-brand-i-sodertalje | Stor brand i Södertälje | Branden i Södertälje: fabriken brinner ner
            advisories/critical-flaw-in-ivanti-connect-secure | Critical flaw in Ivanti Connect Secure | Ivanti Connect Secure: patch now, says agency
            story/x9 | Museum heist in Paris | Paris museum heist: crown still missing
            a/8812345 | Explosion at chemical plant kills 2 | Explosion at chemical plant kills 7
            blog/how-we-tracked-the-ghost-fleet | How we tracked the ghost fleet | New: our method for following tankers without AIS`
              .split('\n')
              .map(l => l.trim().split(' | '))
              .filter(
                ([p, a, b]) =>
                  names([post('x', a, `https://news.example/${p}`), post('x', b, `https://news.example/${p}`)]).length > 1,
              ),
          // an article that its paper posts once more when there is more to say
          update: names([
            post('paper', 'Bridge collapse in Springfield kills 3', 'https://news.example/bridge'),
            post('paper', 'UPDATE: Bridge collapse in Springfield kills 5', 'https://news.example/bridge'),
          ]),
          // on a page that can be a list: the same words once more, and two that differ in a tag alone
          once: `Victims of Texas flood identified by county | UPDATE: Victims of Texas flood identified by county
            Heat warnings for Seville extended until Friday | #ÚLTIMAHORA Heat warnings for Seville extended until Friday
            Live Nation sued over hidden fees | Live Nation sued over hidden fees - via Example News
            School closures spark anger among parents in Leeds | School closures spark anger among parents…
            ICYMI: Postal service outage hits millions | UPDATE: Postal service outage hits millions`
            .split('\n')
            .map(l => l.trim().split(' | '))
            .filter(
              ([a, b]) =>
                names([post('x', a, 'https://news.example/alerts'), post('x', b, 'https://news.example/alerts')]).length > 1,
            ),
          icymi: names([
            post('x', 'ICYMI: Ferry aground near Oban', 'https://news.example/live'),
            post('x', 'Minister resigns in Madrid after vote', 'https://news.example/live'),
          ]),
          tags: `Explosions heard in the centre #Kyiv | Explosions heard in the centre #Lviv
            #Kyiv explosions heard in the centre | #Lviv explosions heard in the centre
            Night flights to Kyiv via Warsaw resume | Night flights to Kyiv via Vienna resume`
            .split('\n')
            .map(l => l.trim().split(' | '))
            .filter(
              ([a, b]) =>
                names([post('x', a, 'https://news.example/alerts'), post('x', b, 'https://news.example/alerts')]).length < 2,
            ),
          kana: names([
            post('kisho', '大雨 警報 熊本県', 'https://warn.example/alerts/list'),
            post('kisho', '大雨 警報 鹿児島県', 'https://warn.example/alerts/list'),
          ]),
          claims: names([
            post('robot', 'Gang claims a new victim: acme.example', 'https://leaks.example/group/gang'),
            post('robot', 'Gang claims a new victim: beta.example', 'https://leaks.example/group/gang'),
          ]),
          // one article, twice in the words of the paper and once in those of a reader
          again: names([
            post('paper', 'Why the ground shook', 'https://news.example/why'),
            post('paper', 'In case you missed it: an earthquake explained', 'https://news.example/why'),
            post('reader', 'Worth reading', 'https://news.example/why'),
          ]),
          app: names([
            post('a', 'M2.1, Karluk. Get our app!', page(5), ['https://apps.apple.com/us/app/quakes/id1234567890']),
            post('b', 'M4.4, Malatya. Get our app!', page(6), ['https://apps.apple.com/us/app/quakes/id1234567890']),
          ]),
        };
      });
      check(
        'a form that many accounts write under everything joins no two earthquakes',
        groups.attached.join() === 'india+china,pacific+fiji,lost',
        groups.attached,
      );
      check('nor when all addresses only stand in the text', groups.written.join() === 'alaska+kodiak,turkey', groups.written);
      check('an article is still one row', groups.article.join() === 'paper+reader+blog', groups.article);
      check('and so is one earthquake with two maps', groups.number.join() === 'a+b', groups.number);
      check('and one flaw on several sites', groups.flaw.join() === 'en+de,other', groups.flaw);
      check(
        'two victims of one gang are two rows, and each is one row on two sites',
        groups.victims.join() === 'robot+robot@b,robot@b+robot',
        groups.victims,
      );
      check('three warnings with the page of their state are three rows', groups.warnings.length === 3, groups.warnings);
      check('and so are two that begin nearly alike', groups.twoWarnings.length === 2, groups.twoWarnings);
      check('two warnings without a word in common are two rows', groups.unlike.length === 2, groups.unlike);
      check('so are two victims that only differ in their web address', groups.claims.length === 2, groups.claims);
      check('and warnings in a script without capitals', groups.kana.length === 2, groups.kana);
      for (const k of [
        'fires',
        'quakes',
        'strong',
        'flaws',
        'exits',
        'flights',
        'streets',
        'counties',
        'gangs',
        ...Object.keys(groups).filter(k => k.startsWith('far_')),
      ])
        check(`two reports about different things are two rows: ${k}`, groups[k].length === 2, groups[k]);
      for (const k of Object.keys(groups).filter(k => k.startsWith('doubt_')))
        check(`what can be one article or two reports is two rows: ${k.slice(6)}`, groups[k].length === 2, groups[k]);
      check('two reports are never one row, whatever page they have in common', !groups.hidden.length, groups.hidden);
      check('an article whose page is called like one of its two posts is one row', !groups.split.length, groups.split);
      for (const k of Object.keys(groups).filter(k => k.startsWith('one_')))
        check(`one article in two wordings is one row: ${k.slice(4)}`, groups[k].length === 1, groups[k]);
      check('an article that is posted once more with other numbers is one row', groups.update.length === 1, groups.update);
      check('a report that is posted once more as “UPDATE: …” is one row, also on a page of alerts', !groups.once.length, groups.once); // prettier-ignore
      check('“ICYMI” on the page of a live blog does not hide what happened elsewhere', groups.icymi.length === 2, groups.icymi);
      check('two reports that only differ in a tag are two', !groups.tags.length, groups.tags);
      check('an article that its paper names twice is still one row', groups.again.join() === 'paper+paper+reader', groups.again);
      check('an app that is advertised under two earthquakes does not join them', groups.app.join() === 'a,b', groups.app);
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
