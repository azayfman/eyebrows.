// The tables of the boards: every row can be saved to the case, names lead to their lookups, and on a phone every row is a card.
/* global S */ // the map, put on the page by start()
import { SLOW, browser, checks, context, open, phone, serve, together } from './lib.mjs';

const { check, done } = checks('map tables');
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
/* This site's own copies of the contracts of Europe, with a few made-up ones. */
const daysAgo = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10),
  copy = (rows, least) => JSON.stringify({ updated: new Date().toISOString(), note: 'The sums are those the buyers sent in.', data: { from: daysAgo(365), to: daysAgo(0), least, rows } }), // prettier-ignore
  files = {
    'data/eucontracts.json': copy(
      [
        [
          '7-2026',
          daysAgo(1),
          4e8,
          'Komenda Główna',
          'One AG; Two SA; Three SpA; Four Oy; and 20 more',
          'Radio telephones',
          'PL',
        ],
        ['8-2026', daysAgo(2), null, 'Łódź', 'Example Świat', 'Roads', 'PL'],
      ],
      2e7,
    ),
    'data/ukcontracts.json': copy([['abc', daysAgo(3), 2.5e6, 'A COUNCIL', 'Example Ltd', 'Roads & paths', 'GB']], 1e6),
  };
const { base, close } = await serve(rel => files[rel]);
const br = await browser({ maps: true });
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false,
  );
const start = async (hash, answers, opts = {}) => {
  const ctx = await context(br, { answers, ...opts });
  await ctx.addInitScript(() => localStorage.setItem('hb.met', '1'));
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
  });
  return { ctx, ...s, board: s.p.locator('.board') };
};
/* What is in the case now. */
const inCase = p =>
  p.evaluate(async () => {
    const { M, sources } = await import(new URL('js/inv/model.js', document.baseURI).href);
    return M.c.nodes.map(n => ({
      kind: n.kind,
      label: n.label,
      from: sources(n),
      lat: n.lat,
      url: n.url,
      all: JSON.stringify(n),
    }));
  });
const save = async (p, row) => {
  await row.getByRole('button', { name: /^Save/ }).click();
  return until(p, () => [...document.querySelectorAll('.board td button')].some(b => /Saved/.test(b.textContent)));
};
const contract = (id, name, amount) => ({
    'Award ID': id,
    'Recipient Name': name,
    'Award Amount': amount,
    Description: 'SOFTWARE LICENCES AND SUPPORT FOR A LARGE OFFICE THAT NEEDS THEM FOR SOME YEARS',
    'Awarding Agency': 'Department of Examples',
    'Start Date': '2026-02-03',
    generated_internal_id: 'CONT_' + id,
  }),
  contracts = {
    'api.usaspending.gov': () => J({ results: [contract('A1', 'EXAMPLE CORP', 5e6), contract('A2', 'OTHER INC', 1e6)] }),
  };
const launch = (id, name, net, precision, status) => ({
  id,
  name,
  net,
  net_precision: { id: precision },
  status: { id: status, abbrev: status === 1 ? 'Go' : 'TBD', name: '' },
  launch_service_provider: { name: 'Example Rockets' },
  rocket: { configuration: { full_name: 'Example 9' } },
  pad: { name: 'Pad 1', latitude: 28.5, longitude: -80.5, location: { name: 'Cape Canaveral, USA' } },
});

const jobs = [
  /* a phone */
  async () => {
    const { ctx, p, errs, board } = await start('#/map/government', contracts, phone);
    await p.locator('.mobtabs button', { hasText: 'Board' }).click();
    await until(p, () => document.querySelectorAll('.board tbody tr').length === 2);
    await until(p, () => !document.querySelector('.board').getAnimations().length); // it slides up
    const look = await p.evaluate(() => {
      const b = document.querySelector('.board').getBoundingClientRect(),
        m = document.querySelector('.mapview').getBoundingClientRect(),
        tr = document.querySelector('.board tbody tr'),
        box = tr.getBoundingClientRect(),
        cells = [...tr.cells].map(c => c.getBoundingClientRect()),
        body = document.querySelector('.board .body');
      return {
        top: b.top - m.top,
        wide: box.width,
        tall: box.height,
        title: cells[0].width / box.width,
        below: cells[1].top >= cells[0].bottom,
        aside: body.scrollWidth - body.clientWidth,
        said: getComputedStyle(tr.cells[1], '::before').content,
        role: tr.cells[1].getAttribute('role'),
      };
    });
    check('phone: a board opens in full size', look.top < 12, look);
    check(
      'phone: a row is a card with its title on top',
      look.title > 0.85 && look.below && look.wide > 300 && look.tall < 260,
      look,
    );
    check('phone: the rest says what it is', /Amount/.test(look.said) && look.role === 'cell', look);
    check('phone: nothing runs out of the board', look.aside <= 0, look);
    const low = await p.evaluate(() =>
      matchMedia('(pointer: coarse)').matches
        ? [...document.querySelectorAll('.board button')].filter(b => b.checkVisibility() && b.getBoundingClientRect().height < 40).map(b => b.textContent) // prettier-ignore
        : [],
    );
    check('phone: every button is high enough for a finger', !low.length, low);
    check('phone: a row can be saved', await save(p, board.locator('tbody tr').first()));
    const [x] = await inCase(p);
    check(
      'a contract is saved with who was paid, when, by whom it was published and its page',
      x?.label === 'US contract A1, EXAMPLE CORP' &&
        x.kind === 'document' &&
        /USAspending/.test(x.from) &&
        /2026-02-03/.test(x.all) &&
        /usaspending\.gov\/award\/CONT_A1/.test(x.all),
      x,
    );
    check('saving stays on the board', await p.evaluate(() => /^#\/map\/government/.test(location.hash)));
    await board.getByRole('button', { name: 'EXAMPLE CORP' }).click();
    check(
      'the name of a company opens its lookup',
      await until(
        p,
        () =>
          /^#\/investigate\/corporate/.test(location.hash) &&
          [...document.querySelectorAll('.desk input')].some(i => i.value === 'EXAMPLE CORP' && i.checkVisibility()),
      ),
      await p.evaluate(() => [location.hash, [...document.querySelectorAll('.desk input')].map(i => i.value)]),
    );
    check('no errors on a phone', !errs.length, errs);
    await ctx.close();
  },
  /* contracts of Europe, out of this site's own copies */
  async () => {
    const { ctx, p, errs, board } = await start('#/map/government', contracts);
    await until(p, () => document.querySelectorAll('.board tbody tr').length === 2);
    const from = board.getByRole('combobox', { name: 'Who pays' }),
      q = board.locator('form input'),
      search = async t => (await q.fill(t), board.getByRole('button', { name: 'Search contracts' }).click()),
      says = re => until(p, s => new RegExp(s).test(document.querySelector('.board .body').innerText), re);
    check('contracts of the United States, the European Union or the United Kingdom can be chosen', (await from.locator('option').allTextContents()).join() === 'United States,European Union,United Kingdom'); // prettier-ignore
    await from.selectOption('eu');
    check(
      'a company without a large contract there gets an honest answer and the way to the register',
      (await says('Nobody of that name among the 2 contracts[\\s\\S]*€20,000,000 or more')) &&
        /ted\.europa\.eu/.test(await board.getByRole('link', { name: /Search all of them/ }).getAttribute('href')),
      await board.innerText(),
    );
    await search('');
    check(
      'without a word all are listed',
      (await says('All 2 contracts')) && (await says('€400M[\\s\\S]*Poland')),
      await board.innerText(),
    );
    check('of many companies the first are shown', /Three SpA/.test(await board.innerText()) && (await board.getByText('and 21 more').count()) === 1); // prettier-ignore
    await search('swiat lodz');
    check('accents and the order of words do not matter', (await says('1 contract with')) && (await says('Not clear')), await board.innerText()); // prettier-ignore
    await from.selectOption('uk');
    await search('example');
    check('the United Kingdom answers in pounds', await says('£2\\.5M'), await board.innerText());
    check('a row of it can be saved', await save(p, board.locator('tbody tr').first()));
    const [x] = await inCase(p);
    check(
      'with its page at the register',
      x?.label === 'UK contract Example Ltd' &&
        /Contracts Finder/.test(x.from) &&
        /contractsfinder\.service\.gov\.uk\/notice\/abc/.test(x.all),
      x,
    );
    await p.evaluate(() => (location.hash = '#/map/earth'));
    await p.evaluate(() => (location.hash = '#/map/government'));
    check('the choice is kept', await until(p, () => document.querySelector('.board select')?.value === 'uk'));
    check('no errors with the contracts', !errs.length, errs);
    await ctx.close();
  },
  /* launches and networks */
  async () => {
    const soon = new Date(Date.now() + 5 * 864e5).toISOString(),
      { ctx, p, errs, board } = await start('#/map/earth', {
        'll.thespacedevs.com': () =>
          J({
            results: [launch('a', 'Example 9 | Moon', soon, 1, 1), launch('b', 'Example 9 | Mars', '2099-12-31T00:00:00Z', 8, 2)],
          }),
        'as-overview': () => J({ data: { holder: 'EXAMPLE' } }),
        'announced-prefixes': () => J({ data: { prefixes: [{ prefix: '192.0.2.0/24' }] } }),
        'asn-neighbours': () =>
          J({
            data: {
              neighbours: [
                { asn: 64500, type: 'left', power: 5 },
                { asn: 64500, type: 'uncertain', power: 3 },
                { asn: 64501, type: 'right', power: 2 },
                { asn: 64502, type: 'uncertain', power: 1 },
              ],
            },
          }),
        'as-names': () => J({ data: { names: { 64500: 'BIG-NET', 64501: 'SMALL-NET' } } }),
      });
    await board.getByRole('tab', { name: 'Launches' }).click();
    await until(p, () => document.querySelectorAll('.board tbody tr').length === 2);
    const rows = () =>
      p.evaluate(() => [...document.querySelectorAll('.board tbody tr')].map(r => [...r.cells].map(c => c.textContent)));
    const l = await rows();
    check('a launch without a day does not pretend to have one', !/31 Dec/.test(l[1].join()) && /2099/.test(l[1][0]), l);
    check('and its state says so', l[0][4] !== l[1][4] && /not/i.test(l[1][4]), l);
    check('a launch can be saved', await save(p, board.locator('tbody tr').first()));
    const [x] = await inCase(p);
    check(
      'with its time and place',
      x?.kind === 'event' && Math.abs(x.lat - 28.5) < 0.01 && x.all.includes(soon.slice(0, 10)),
      x,
    );
    check('a press on the button did not open the row', !(await p.evaluate(() => S.sel)));
    await board.getByRole('button', { name: 'Example Rockets' }).first().waitFor();

    await p.evaluate(() => (location.hash = '#/map/internet'));
    await board.getByRole('tab', { name: 'Networks' }).click();
    await until(p, () => /BIG-NET/.test(document.querySelector('.board').textContent));
    const n = await rows(),
      t = await board.innerText();
    check(
      'neighbours are named, each once, with the side it is on',
      n.length === 3 &&
        /AS64500BIG-NET/.test(n[0][0]) &&
        /provider or a peer/.test(n[0][1]) &&
        n[0][2] === '8' &&
        /customer/.test(n[1][1]) &&
        n[2][1] === 'Not clear',
      n,
    );
    check('and one number says how many there are', /3\s*direct neighbours/.test(t), t);
    check('no errors on these boards', !errs.length, errs);
    await ctx.close();
  },
  /* an address with open ports, and a security flaw */
  async () => {
    const { ctx, p, errs, board } = await start('#/map/internet', {
      'internetdb.shodan.io/192.0.2.53': () => J({ ip: '192.0.2.53', ports: [23, 53], hostnames: ['dns.example.com'], tags: [], cpes: [], vulns: ['CVE-2026-0001'] }), // prettier-ignore
      'ipwho.is/192.0.2.53': () => J({ success: true, latitude: 50, longitude: 8, city: 'Town', country: 'Germany', connection: { asn: 64500, org: 'Example Net' } }), // prettier-ignore
      'known_exploited_vulnerabilities.json': () =>
        J({ vulnerabilities: [{ cveID: 'CVE-2026-0001', vendorProject: 'Example', product: 'Router', vulnerabilityName: 'Example Router Flaw', dateAdded: '2026-11-05', requiredAction: 'Install the update.', knownRansomwareCampaignUse: 'Known' }] }), // prettier-ignore
    });
    await board.getByRole('tab', { name: 'Devices', exact: true }).click();
    for (const time of ['first', 'second']) {
      await board.getByRole('textbox').fill('192.0.2.53');
      await board.getByRole('button', { name: 'Search', exact: true }).click();
      await until(p, () => document.querySelectorAll('.board tbody tr').length === 2);
      const t = await board.innerText();
      check(`an address with open ports is shown, the ${time} time too`, /Telnet/.test(t) && /Should not face the internet/.test(t) && /dns\.example\.com/.test(t) && /1 possible security flaw/.test(t), t); // prettier-ignore
    }
    check(
      'and is remembered once for the map',
      await p.evaluate(() => JSON.parse(localStorage['hb.devices']).map(x => x.ip + ' ' + x.ports).join()) === '192.0.2.53 23,53', // prettier-ignore
    );
    await board.getByRole('tab', { name: 'Security flaws' }).click();
    await until(p, () => /Example Router Flaw/.test(document.querySelector('.board tbody')?.textContent));
    await save(p, board.locator('tbody tr').first());
    const [x] = await inCase(p);
    check(
      'a security flaw is saved with what is known of it',
      x?.label === 'CVE-2026-0001' && /Example Router Flaw/.test(x.all) && /Install the update/.test(x.all) && /5 Nov 2026/.test(x.all), // prettier-ignore
      x,
    );
    check('no errors with devices', !errs.length, errs);
    await ctx.close();
  },
  /* currencies, and the official journal of the US */
  async () => {
    const day = d => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10),
      asked = [];
    const { ctx, p, errs, board } = await start('#/map/economy', {
      'api.frankfurter.dev': () =>
        J({ rates: { [day(90)]: { BRL: 5, EUR: 0.9, TRY: 40 }, [day(30)]: { BRL: 5.2, EUR: 0.91, TRY: 41 }, [day(1)]: { BRL: 5.5, EUR: 0.88, TRY: 44 } } }), // prettier-ignore
      'api.coingecko.com': () => J({ bitcoin: { usd: 90000, usd_24h_change: 1 } }),
      'federalregister.gov': url => {
        asked.push(new URL(url).searchParams.get('order'));
        return J({
          count: /order=newest/.test(url) ? 1234 : 10000,
          results: [{ title: 'Notice about surveillance', type: 'Notice', agencies: [], publication_date: '2026-12-29', html_url: 'https://www.federalregister.gov/d/1', document_number: '1' }], // prettier-ignore
        });
      },
    });
    await board.getByRole('tab', { name: 'Money' }).click();
    await until(p, () => document.querySelectorAll('.board tbody tr').length === 3);
    const now = () =>
      p.evaluate(() => [
        [...document.querySelectorAll('.board tbody tr[aria-current]')].map(r => r.cells[0].textContent).join(),
        document.querySelector('.board h3').textContent,
      ]);
    const names = await p.evaluate(() => [...document.querySelectorAll('.board tbody tr')].map(r => r.cells[0].textContent));
    check('currencies have names', names.join() === 'Brazilian real (BRL),Euro (EUR),Turkish lira (TRY)', names);
    check('the row whose chart is shown is marked', (await now()).join('|') === 'Euro (EUR)|One US dollar in Euro (EUR)', await now()); // prettier-ignore
    await board.locator('tbody tr', { hasText: 'Brazilian' }).click();
    check('and the mark moves with the chart', (await now()).join('|') === 'Brazilian real (BRL)|One US dollar in Brazilian real (BRL)', await now()); // prettier-ignore
    await board.getByRole('button', { name: 'Dollar over 6 months' }).click();
    check('it stays when the table is put in another order', /^Brazilian/.test((await now())[0]), await now());
    check('a currency is saved under its name', (await save(p, board.locator('tbody tr', { hasText: 'Turkish' }))) && /Turkish lira \(TRY\)/.test((await inCase(p))[0].label)); // prettier-ignore

    await p.evaluate(() => (location.hash = '#/map/government'));
    await board.getByRole('tab', { name: 'US notices' }).click();
    const said = re => until(p, r => new RegExp(r).test(document.querySelector('.board .note')?.textContent), re);
    check('the most that the register counts is not given as the number found', await said('^More than 10,000 documents'));
    check('the ones most about the word come first', asked.join() === 'relevant', asked);
    await board.getByRole('combobox', { name: 'Order' }).selectOption('newest');
    check('the newest can come first as well, and a real number is a number', await said('^1,234 documents, newest first'));
    check('no errors with money and notices', !errs.length, errs);
    await ctx.close();
  },
  /* every table made from the copies of this site has the button */
  async () => {
    const { ctx, p, errs, board } = await start('#/map/surveillance', {});
    const seen = {};
    for (const [hash, tab] of [
      ['surveillance', 'Police forces'],
      ['internet', 'Censorship'],
      ['economy', 'Shipping'],
      ['environment', 'Fires'],
    ]) {
      await p.evaluate(h => (location.hash = '#/map/' + h), hash);
      await board.getByRole('tab', { name: tab, exact: true }).click();
      await until(p, () => document.querySelectorAll('.board tbody tr').length > 3);
      seen[tab] = await p.evaluate(() => [
        document.querySelectorAll('.board tbody tr').length,
        [...document.querySelectorAll('.board tbody tr td:last-child button')].filter(b => b.textContent === 'Save').length,
      ]);
    }
    check(
      'every row of every table can be saved',
      Object.values(seen).every(([a, b]) => a > 3 && a === b),
      seen,
    );
    check('no errors on the other boards', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('a test ran to its end', false, e.message.slice(0, 400)));
await br.close();
close();
done();
