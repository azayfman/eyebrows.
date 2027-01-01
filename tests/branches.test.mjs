// The Branches view: what a website is connected to, a branch for each kind of link, on a computer and on a phone.
import { serve, browser, context, open, checks, phone } from './lib.mjs';
const { check, done } = checks('branches'),
  { base, close } = await serve(),
  br = await browser(),
  names = l => l.map(x => 'https://' + x + '/x');

/* Microlink, MDN and the DNS for a made-up site that is connected to many others */
const dns = u => {
    const type = /type=(\w+)/.exec(u)[1],
      A = (t, l) => ({ Status: 0, Answer: l.map(data => ({ type: t, data })) });
    if (!/name=big-site\.org/.test(u)) return { Status: 0 };
    return type === 'A'
      ? A(1, ['192.0.2.7'])
      : type === 'MX'
        ? A(15, ['0 big-site-org.mail.protection.outlook.com.'])
        : type === 'NS'
          ? A(2, ['ns1.made-up-dns.net.', 'ns2.made-up-dns.net.'])
          : { Status: 0 };
  },
  answers = {
    'dns.google': dns,
    'api.microlink.io': {
      data: {
        url: 'https://big-site.org/',
        script: names([
          'www.googletagmanager.com',
          'www.google-analytics.com',
          'www.youtube.com',
          'static.cloudflareinsights.com',
        ]),
        img: names(['cdn.pictures.net', 'www.gstatic.com']),
        link: names(['x.com', 'www.facebook.com', 'www.instagram.com', ...Array.from({ length: 20 }, (_, i) => `partner-${'abcdefghijklmnopqrst'[i]}.com`)]), // prettier-ignore
      },
    },
    'observatory-api.mdn': { scan: { grade: 'B', response_headers: { 'content-security-policy': 'script-src tags.com' } } },
  };
const start = async (opts = {}, more = {}, until = 0) => {
  const ctx = await context(br, { answers: { ...answers, ...more }, ...opts }),
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  await p.waitForSelector('details[data-recipe="sites"]', { state: 'attached', timeout: 20000 });
  await p.evaluate(async until => {
    const { recipe } = await import('./js/inv/jobs.js');
    if (until) (await import('./js/core/store.js')).put('pages', { left: 0, of: 5, until });
    await recipe('sites', 'big-site.org');
  }, until);
  await p.waitForSelector('.trunk .branch');
  return { ctx, p, errs };
};
const read = p =>
  p.evaluate(() =>
    [...document.querySelectorAll('.branch')].map(b => {
      const t = q => b.querySelector(q)?.textContent || '';
      return {
        title: t('summary b'),
        count: +t('summary .cnt'),
        tag: t('summary .tag'),
        peek: t('summary .peek'),
        open: b.open,
        firms: [...b.querySelectorAll('.firm > b')].map(x => x.textContent),
        shown: [...b.querySelectorAll('.leaf .look .nm')].map(x => x.textContent),
      };
    }),
  );

await Promise.all([
  (async () => {
    const { ctx, p, errs } = await start(),
      l = await read(p),
      of = t => l.find(b => b.title === t) || {};
    check(
      'a branch for each kind of link, in a fixed order',
      l.map(b => b.title).join(' | ') ===
        'Loads programs from | Loads pictures, fonts and styles from | Links to | May use, by its own list | Mail | Name servers | Host and addresses',
      l.map(b => b.title),
    );
    check('each branch says how many there are', of('Loads programs from').count === 4 && of('Links to').count === 23, l);
    check(
      'sites of one company stand together under its name',
      of('Loads programs from').firms.join() === 'Google' && of('Links to').firms.join() === 'Meta',
      l,
    );
    check('what is only on the site’s list is marked as likely', of('May use, by its own list').tag === 'Likely', l);
    check(
      'on a computer everything is open, and a long branch is cut',
      l.every(b => b.open) && of('Links to').shown.length === 13,
      l,
    );
    await p.click('.branch button:text("more")');
    check('and shown in full on request', (await read(p)).find(b => b.title === 'Links to').shown.length === 23);
    check('no canvas behind it', await p.evaluate(() => document.querySelector('.gcan').hidden));

    await p.click('.leaf .nm:text-is("cdn.pictures.net")');
    check(
      'a name selects its item and stays marked',
      (await p.getAttribute('.leaf .look:has(.nm:text-is("cdn.pictures.net"))', 'aria-pressed')) === 'true' &&
        (await p.textContent('.seltitle')).includes('cdn.pictures.net'),
    );
    const apart = await p.evaluate(() =>
      [...document.querySelectorAll('.lookgrp .look')]
        .filter(x => x.checkVisibility())
        .map(x => [x.querySelector('.t'), x.querySelector('small')].map(y => y.getBoundingClientRect()))
        .map(([a, b]) => Math.round(Math.max(b.left - a.right, b.top - a.bottom))),
    );
    check(
      'beside it each lookup has its source at a distance from its name',
      apart.length > 3 && apart.every(x => x >= 6),
      apart,
    );
    await p.fill('input[aria-label="Find on the graph"]', 'partner-c');
    await p.waitForFunction(() => document.querySelectorAll('.branch').length === 1);
    check('the search leaves what fits', (await read(p))[0].shown.join() === 'partner-c.com');
    await p.fill('input[aria-label="Find on the graph"]', '');
    await p.waitForFunction(() => document.querySelectorAll('.branch').length === 7);

    /* the same on the drawn graph: a row of its own for each kind of link */
    await p.click('button:text-is("Tree")');
    await p.waitForTimeout(700);
    const rows = await p.evaluate(async () => {
      const { M } = await import('./js/inv/model.js'),
        m = {};
      for (const e of M.c.edges) {
        const n = M.c.nodes.find(n => n.id === e.b);
        (m[Math.round(n.y)] ||= new Set()).add(/loads/.test(e.label) ? 'loads' : e.label);
      }
      return Object.values(m).map(s => [...s].join('+'));
    });
    check('the drawn tree gives each kind of link rows of its own', rows.length >= 7 && rows.every(r => !r.includes('+')), rows);
    check('the branches without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  (async () => {
    const { ctx, p, errs } = await start(phone),
      l = await read(p);
    check(
      'a phone shows every branch with its number and first names',
      l.length === 7 &&
        l.filter(b => !b.open).every(b => b.count > 3 && b.peek) &&
        /^Google/.test(l[0].peek) &&
        / and \d+ more$/.test(l[2].peek),
      l,
    );
    await p.tap('.branch:nth-child(3) > summary');
    const m = await p.evaluate(() => {
      const b = document.querySelector('.branch:nth-child(3)'),
        r = [...b.querySelectorAll('.leaf .look')].map(x => x.getBoundingClientRect());
      return {
        open: b.open,
        low: Math.min(...r.map(x => x.height)),
        size: Math.min(...[...document.querySelectorAll('.branches *')].map(x => parseFloat(getComputedStyle(x).fontSize))),
        out: r.filter(x => x.right > innerWidth).length,
        wide: document.documentElement.scrollWidth <= innerWidth + 1,
        // the frame of a chosen name goes around the small line under it, and cuts through nothing
        cut: [...document.querySelectorAll('.branch[open] .leaf .fine')].filter(x => {
          const [a, b] = [x, x.closest('.look')].map(x => x?.getBoundingClientRect());
          return !b || a.top < b.top || a.bottom > b.bottom;
        }).length,
        lines: document.querySelectorAll('.branch[open] .leaf .fine').length,
      };
    });
    check('the frame of a name holds its small line too', m.lines > 3 && !m.cut, m);
    check('a tap opens a branch: names of a readable size that a finger can hit', m.open && m.low >= 40 && m.size >= 12 && !m.out && m.wide, m); // prettier-ignore
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.add('topic', 'something new', {}, { node: G.M.c.nodes[0], rel: 'mentions' });
      G.changed();
    });
    await p.waitForFunction(() => document.querySelectorAll('.branch').length === 8);
    check('what was opened stays open when something is added', (await read(p))[2].open);
    check('the phone without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  (async () => {
    /* the number of pages left today, in a form that stays open */
    const heads = { 'x-rate-limit-limit': '5', 'x-rate-limit-remaining': '2', 'x-rate-limit-reset': String(Math.floor(Date.now() / 1000) + 3600) }, // prettier-ignore
      ctx = await context(br, {
        answers: {
          ...answers,
          'api.microlink.io': {
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(answers['api.microlink.io']),
            headers: { 'access-control-expose-headers': Object.keys(heads).join(', '), ...heads },
          },
        },
      }),
      { p } = await open(ctx, base, '#/investigate/graph'),
      form = p.locator('details[data-recipe="sites"]');
    await form.locator('summary').click();
    const before = await form.textContent();
    await form.locator('input').fill('big-site.org');
    await form.getByRole('button', { name: 'Start' }).click();
    const counted = await form
      .filter({ hasText: /can be read for 2 more sites today \(5 a day\)/ })
      .waitFor({ timeout: 20000 })
      .then(
        () => true,
        () => false,
      );
    check('an open form counts down when a page was opened', /for 5 sites a day/.test(before) && counted, [before, await form.textContent()]); // prettier-ignore
    await ctx.close();
  })(),
  (async () => {
    let asked = 0;
    const { ctx, p } = await start({}, { 'api.microlink.io': () => (asked++, {}) }, Date.now() + 36e5),
      l = await read(p),
      say = await p.textContent('.branches .note.warn');
    check('without the picture of the page the rest is still drawn', l.map(b => b.title).join(' | ') === 'May use, by its own list | Mail | Name servers | Host and addresses', l); // prettier-ignore
    check('and it says what is missing and why', /missing here: sites its page loads from and links to/.test(say) && /5 pages a day/.test(say) && !asked, { say, asked }); // prettier-ignore
    await p.click('details[data-recipe="sites"] summary');
    check(
      'the step-by-step search says so beforehand',
      await p
        .waitForFunction(
          () => /the 5 sites of today are used up/.test(document.querySelector('details[data-recipe="sites"]').textContent),
          null,
          { timeout: 5000 },
        )
        .then(
          () => true,
          () => false,
        ),
    );
    await ctx.close();
  })(),
]);
await br.close();
close();
done();
