// The searching screens (Social media, News, Ships and the others), with stand-ins for the lookups and made-up answers.
import fs from 'node:fs/promises';
import { serve, browser, context, open, checks, phone } from './lib.mjs';
import { aboutNumber, imoValid, mmsiCountry } from '../js/inv/ships.js';
const { check, done } = checks('intel');

/* ---- ship numbers ---- */
check('IMO check digit', imoValid('9074729') && !imoValid('9074728'));
check('Poland is in the list', mmsiCountry(261) === 'PL' && /Poland/.test(aboutNumber('261 234 567')), aboutNumber('261234567'));
check('a coast station is not a ship', /coast station \(Germany\)/.test(aboutNumber('002111234')), aboutNumber('002111234'));
check('nor is a rescue aircraft', /rescue aircraft \(United Kingdom\)/.test(aboutNumber('111232500')), aboutNumber('111232500'));
check('nor a beacon', /emergency beacon/.test(aboutNumber('974123456')));
check('an unused country number is said', /No country uses/.test(aboutNumber('299123456')), aboutNumber('299123456'));
check('a wrong length is said', /7 digits/.test(aboutNumber('12345')) && aboutNumber('abc') === '');

/* ---- the screens ---- */
const STUB = `
const wait = ms => new Promise(r => setTimeout(r, ms)),
  names = { ok: 'Good register', part: 'Half register', bad: 'Broken register' };
export const outs = () => [['Elsewhere', 'https://example.org/']], forKind = () => globalThis.MORE || [];
export const pagesLeft = () => globalThis.LEFT || null, leakDay = s => String(s), companyOf = async no => ({ label: 'Company of ' + no.label, facts: no.facts });
export const byId = id => ({
  id, name: names[globalThis.MODE?.[id]] || id, src: 'Source ' + id, fits: () => true,
  async run(n, o) {
    const m = globalThis.MODE?.[id];
    if (!o?.signal) throw new Error('no signal');
    if (n.label === 'slow.example') await wait(500);
    globalThis.ASKED = [...(globalThis.ASKED || []), id + (o.fresh ? ' again' : '')];
    if (m === 'hangs' && !o.fresh) await new Promise((ok, no) => o.signal.addEventListener('abort', () => no(new DOMException('Stopped', 'AbortError'))));
    if (m === 'wrong') return { note: 'It is not written like that. Nothing was asked.', skipped: true };
    if (m === 'many') return {
      facts: { Seen: 'by ' + id, Founded: '1916' },
      items: [
        { kind: 'org', label: 'Firm of ' + n.label + ' weak', rel: 'similar name', c: 1, facts: { Note: 'x' } },
        { kind: 'org', label: 'Firm of ' + n.label + ' sure', rel: 'owner', c: 3, url: 'https://example.org/sure', about: { Since: '2001' } },
        { kind: 'org', label: 'Firm of ' + n.label + ' likely', rel: 'owner', c: 2 },
      ],
      note: 'The first sentence of ' + id + ' says how it was counted. ' + 'And here is a long rest of it. '.repeat(9) + 'The very end.',
    };
    if (m === 'maybe') return n.facts.LEI
      ? { facts: { LEI: n.facts.LEI, Seen: 'read by number' } }
      : { items: [1, 2].map(k => ({ kind: 'org', label: 'Twin ' + k, rel: 'may be', c: 1, facts: { LEI: 'L' + k } })), note: '2 have this name. Join the right one to this item (select both, then Merge) and run the lookup again.' };
    if (m === 'number') return { facts: { Number: n.facts.LEI || 'none' } };
    if (m === 'parts') {
      o.part({ items: [{ kind: 'org', label: 'Quick firm', rel: 'owner', c: 3 }], failed: [] });
      await wait(700);
      return { items: [{ kind: 'org', label: 'Slow firm', rel: 'owner', c: 3 }, { kind: 'org', label: 'Quick firm', rel: 'owner', c: 3 }] };
    }
    if (m === 'ok') return { items: [{ kind: 'org', label: 'Firm of ' + n.label, rel: 'owner', c: 3, by: 'Real register', facts: { Note: '=1+1' } }] };
    if (m === 'part') return { failed: [{ site: 'Register A', error: 'x' }] };
    if (m === 'long') return { items: [{ kind: 'org', label: 'Maker', rel: 'owner', c: 3, facts: { Versions: '10.20.30, '.repeat(40) } }] };
    if (m === 'bad') throw new Error('This source did not answer.');
    return {};
  },
});
const list = (l, more) => Object.assign(l, more);
export const TONGUES = { en: 37 }, hashtag = q => q, postCounts = async () => [];
export async function posts(q, { signal, part } = {}) {
  if (q === 'half') {
    part(list([{ site: 'Bluesky', at: '2026-12-29T10:00:00Z', who: '@a', text: 'first about half', url: 'https://example.org/1' }], { failed: [] }), ['Mastodon', 'Lemmy']);
    await new Promise((ok, no) => signal.addEventListener('abort', () => no(new DOMException('Stopped', 'AbortError'))));
  }
  if (q === 'slow') await wait(600);
  if (q === 'down') throw new Error('None of the sites answered.');
  if (q === 'none') return list([], { failed: [{ site: 'Lemmy', error: 'x' }] });
  return list([{ site: 'Bluesky', at: '2026-12-29T10:00:00Z', who: '@a', text: '=HYPERLINK("x") about ' + q, url: 'https://example.org/1' }], { failed: q === 'part' ? [{ site: 'Mastodon', error: 'x' }] : [] });
}
export async function newsAbout(q) {
  return list([{ t: 'Headline ' + q, src: 'Paper', at: '2026-12-29T10:00:00Z', url: 'https://example.org/2' }], { failed: [], updated: Date.now() - 36e5 });
}`;
let ports = [['Gdańsk', 54.35, 18.66, 1, 'POL', 100, 'PLGDN'], ['Old row', 1, 2]], // prettier-ignore
  down = '';
const srv = await serve(async p => {
    if (['js/inv/intel.js', 'js/inv/stream.js', 'js/inv/results.js'].includes(p))
      return (await fs.readFile(new URL('../' + p, import.meta.url), 'utf8')).replace(
        "from './lookups.js'",
        "from './lookups-stub.js'",
      );
    if (p === 'js/inv/lookups-stub.js') return STUB;
    if (down && p === `data/${down}.json`) throw new Error('missing');
    if (p === 'data/ports.json')
      return JSON.stringify({
        updated: '2026-12-29T00:00:00Z',
        source: 'Port list',
        note: 'Small harbours are missing.',
        data: ports,
      });
    if (p === 'data/c2.json')
      return JSON.stringify({
        updated: '2026-12-29T00:00:00Z',
        asOf: '2026-03-12',
        data: [['192.0.2.7', 443, 'online', 'NET', 'US', 'QakBot', '', '2026-03-12']],
      });
    if (p === 'data/sanctions.json')
      return JSON.stringify({
        updated: '2026-12-29T00:00:00Z',
        data: [['US', 'EBANO', 'vessel', 'IRAN] [NPWMD] [IFSR', [], '1', ['IMO 7406784'], '']],
      });
  }),
  br = await browser(),
  ctx = await context(br, { acceptDownloads: true }),
  text = async l => (await l.innerText()).slice(0, 600),
  sees = (l, re, ms = 5000) => l.filter({ hasText: re }).first().waitFor({ timeout: ms }).then(() => true, () => false), // prettier-ignore
  body = p => p.locator('.desk.two .stack').last(),
  mode = (p, m) => p.evaluate(m => (globalThis.MODE = m), m),
  // the name the page asks for: a machine without a UTF-8 locale saves other scripts as "download"
  saved = async (p, go) => {
    await p.evaluate(() => {
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        globalThis.SAVED = this.download;
        return click.call(this);
      };
    });
    const [d] = await Promise.all([p.waitForEvent('download'), go()]);
    return [await p.evaluate(() => globalThis.SAVED), await fs.readFile(await d.path(), 'utf8')];
  };

{
  const { p, errs } = await open(ctx, srv.base, '#/investigate/socmint'),
    q = p.getByLabel('Word, name or hashtag'),
    find = async t => {
      await q.fill(t);
      await q.press('Enter');
    },
    out = body(p);
  await q.waitFor();
  await find('');
  check('an empty search says what is missing', await sees(p.locator('#toasts'), /Type a word first/));
  await find('down');
  check(
    'no answer at all is an error with another try',
    (await sees(out, /None of the sites answered/)) &&
      !/Nothing found/.test(await text(out)) &&
      (await out.getByRole('button', { name: 'Try again' }).isVisible()),
    await text(out),
  );
  await find('none');
  check(
    'nothing found names the silent site',
    await sees(out, /No answer from Lemmy, so it was not searched\.[\s\S]*Nothing found in the sources that answered/),
    await text(out),
  );
  await find('part');
  check('results name the silent site', await sees(out, /No answer from Mastodon[\s\S]*about part/), await text(out));
  await find('slow');
  await p.waitForTimeout(100);
  await find('quick');
  await sees(out, /about quick/);
  await p.waitForTimeout(800);
  check(
    'a slow earlier search does not land on a newer one',
    /about quick/.test(await text(out)) && !/about slow/.test(await text(out)),
    await text(out),
  );
  await find('half');
  check(
    'posts are shown while slow sites are still asked',
    await sees(out, /Still waiting for Mastodon and Lemmy[\s\S]*first about half/),
    await text(out),
  );
  await out.getByRole('button', { name: 'Stop waiting' }).click();
  check(
    'and the wait can be ended',
    /first about half/.test(await text(out)) && !/Still waiting|Stopped/.test(await text(out)),
    await text(out),
  );
  await find('москва');
  await sees(out, /about москва/);
  const [name, csv] = await saved(p, () => out.getByRole('button', { name: 'Export' }).click());
  check('the export is named after the search, in any script', name === 'москва.csv', name);
  check('and is a table that runs no formula', csv.startsWith('\ufeff"Date","Site"') && csv.includes(`"'=HYPERLINK`), csv);
  await out.getByRole('button', { name: 'Add', exact: true }).click();
  const e = await p.evaluate(async () =>
    (await import(new URL('js/inv/model.js', document.baseURI))).M.c.edges.map(x => ({ c: x.c, maybe: x.maybe })),
  );
  check('one word in a text is a weak link', e.length === 1 && (e[0].c === 1 || e[0].maybe === true), e);
  check('no page errors in Social media', !errs.length, errs);
  await p.close();
}
{
  const { p, errs } = await open(ctx, srv.base, '#/investigate/corporate'),
    q = p.getByLabel('Company', { exact: true }),
    out = body(p),
    ids = [
      'wdorg',
      'gleif',
      'registers',
      'states',
      'overseas',
      'littlesis',
      'sec',
      'spend',
      'records',
      'lists',
      'icij',
      'frreg',
      'atlas',
      'wiki',
    ],
    all = m => mode(p, Object.fromEntries(ids.map(i => [i, m]))),
    find = async t => {
      await q.fill(t);
      await q.press('Enter');
    };
  await q.waitFor();
  await all('bad');
  await find('Acme');
  check(
    'no source answered is not "nothing found"',
    (await sees(out, /No source answered, so nothing was checked/)) && !/Nothing found/.test(await out.innerText()),
    await text(out),
  );
  await mode(p, Object.fromEntries(ids.map((x, i) => [x, i ? 'bad' : 'part'])));
  await find('Acme');
  check(
    'only silent and half-silent sources are not a clean "nothing found"',
    await sees(out, /Nothing found, but no source answered in full/),
    await text(out),
  );
  await mode(p, { wdorg: 'part', gleif: 'bad' });
  await find('Acme');
  check(
    'a part that did not answer is named',
    await sees(out, /Nothing found in the sources that answered[\s\S]*No answer from Register A/),
    await text(out),
  );
  await all('none');
  await find('Acme');
  check('nothing found when all answered', await sees(out, /Nothing found\./), await text(out));
  await mode(p, { wdorg: 'ok' });
  await find('slow.example');
  await p.waitForTimeout(100);
  await find('Beta 株式会社');
  await sees(out, /Firm of Beta/);
  await p.waitForTimeout(700);
  check('an earlier search does not add rows', !/slow\.example/.test(await out.innerText()), await text(out));
  check('the source that said it is shown', /Real register/.test(await out.innerText()) && /Certain/.test(await out.innerText()));
  const [name, csv] = await saved(p, () => out.getByRole('button', { name: 'Export' }).click());
  check('its export', name === 'Beta-株式会社.csv' && /"Certain","Real register"/.test(csv), [name, csv]);
  await mode(p, { wdorg: 'ok', spend: 'hangs' });
  await find('Delta');
  check(
    'results are shown at once and the slow source is named',
    await sees(out, /Still waiting for Source spend[\s\S]*Firm of Delta/),
    await text(out),
  );
  await out.getByRole('button', { name: 'Stop waiting' }).click();
  check(
    'waiting can be ended and what is there stays',
    (await sees(out, /you did not wait for Source spend/)) &&
      /Firm of Delta/.test(await out.innerText()) &&
      !/Still waiting/.test(await out.innerText()),
    await text(out),
  );
  await out.getByRole('button', { name: 'Try again' }).click();
  await p.waitForFunction(() => globalThis.ASKED.at(-1) === 'spend again');
  check(
    'one source can be asked again on its own',
    (await sees(out, /Firm of Delta/)) && !/did not wait/.test(await out.innerText()),
    await text(out),
  );
  await mode(p, { gleif: 'bad', wdorg: 'ok' });
  await find('Epsilon');
  await sees(out, /This source did not answer/);
  await mode(p, { gleif: 'ok' });
  await out.getByRole('button', { name: 'Try again' }).click();
  await p.waitForFunction(() => document.body.innerText.split('Firm of Epsilon').length === 3);
  check('a source that failed can be asked again', !/did not answer/.test(await out.innerText()), await text(out));

  /* what was not asked is offered below */
  await mode(p, { extra: 'ok' });
  await p.evaluate(() => (globalThis.MORE = [{ id: 'extra', name: 'Extra register', src: 'Source extra', fits: () => true }]));
  await find('Eta');
  await out.getByText('More sources: 1 lookup not asked yet').waitFor();
  await out.getByRole('button', { name: 'Extra register' }).click();
  check('a lookup that was not part of the search is one press away', await sees(out, /Firm of Eta/), await text(out));
  await p.evaluate(() => (globalThis.MORE = null));

  /* many results: a fixed order, the surest first, each detail with its source, and what found nothing folded away */
  await mode(p, { wdorg: 'none', gleif: 'many', registers: 'many', states: 'bad', wiki: 'ok' });
  await find('Zeta');
  await sees(out, /Still waiting/, 300);
  await sees(out, /States|states/);
  const parts = out.locator('.finds'),
    names = () => out.locator('.hit .name').allInnerTexts();
  check(
    'results stand in the order of the list, the surest first in each part',
    (await names()).join('|') ===
      [...Array(2).fill(['Zeta sure', 'Zeta likely', 'Zeta weak']).flat(), 'Zeta'].map(x => 'Firm of ' + x).join('|') &&
      (await parts.count()) === 3,
    await names(),
  );
  check(
    'two sources that say different things both keep theirs, under their name',
    /Source gleif[\s\S]*Seen by gleif[\s\S]*Source registers[\s\S]*Seen by registers/.test(await out.innerText()),
    await out.innerText(),
  );
  check(
    'the name opens the source, and the details of the link are told',
    (await parts.first().getByRole('link', { name: 'Firm of Zeta sure' }).getAttribute('href')) === 'https://example.org/sure' &&
      /Since: 2001/.test(await parts.first().innerText()),
  );
  check('a long note shows its first sentence only', !(await parts.first().getByText('The very end.').first().isVisible())); // prettier-ignore
  await parts.first().getByText('The first sentence of gleif').click();
  check('and opens', await parts.first().getByText('The very end.').first().isVisible());
  check(
    'what found nothing is one line that opens, what gave no answer is said at the top',
    /Nothing found in 10 more lookups/.test(await out.innerText()) &&
      /7 results from 3 of 14 lookups, 10 found nothing\. 1 lookup got no full answer/.test(await out.innerText()),
    await out.innerText(),
  );
  await out.getByRole('tab', { name: 'Likely 2' }).click();
  check('only the likely ones', (await names()).join() === 'Firm of Zeta likely,Firm of Zeta likely', await names());
  await out.getByRole('tab', { name: 'Name match only 2' }).click();
  check('only the weak ones', (await names()).join() === 'Firm of Zeta weak,Firm of Zeta weak', await names());
  await out.getByRole('tab', { name: 'All 7' }).click();
  const [, many] = await saved(p, () => out.getByRole('button', { name: 'Export' }).click());
  check('the export has the details with their source too', /"Detail","1916","Founded","","Source gleif"/.test(many), many);
  await parts.nth(1).getByRole('button', { name: 'Add Firm of Zeta sure' }).click();
  check(
    'one result goes on the graph, and the details with the sources that gave them',
    await p.evaluate(async () => {
      const { M } = await import(new URL('js/inv/model.js', document.baseURI)),
        n = M.c.nodes.find(x => x.label === 'Zeta');
      return (
        M.c.nodes.some(x => x.label === 'Firm of Zeta sure') &&
        !M.c.nodes.some(x => x.label === 'Firm of Zeta weak') &&
        n.facts.Seen === 'by gleif' &&
        n.facts['Seen (Source registers)'] === 'by registers' &&
        n.said.Founded.join() === 'Source gleif,Source registers'
      );
    }),
  );
  check('and is marked', (await parts.nth(1).getByText('On the graph').count()) === 1);

  /* several of one name */
  await mode(p, { wdorg: 'number', gleif: 'maybe' });
  await find('Eta');
  await sees(out, /Twin 2/);
  check('the text tells what can be done here', /Press “This is the one”/.test(await out.innerText()) && !/Merge/.test(await out.innerText()), await text(out)); // prettier-ignore
  await out.locator('.hit', { hasText: 'Twin 2' }).getByRole('button', { name: 'This is the one' }).click();
  check(
    'the chosen one gives its number to every lookup',
    (await sees(out, /Taken as Twin 2[\s\S]*Number L2[\s\S]*Seen read by number/)) && !/Twin 1/.test(await out.innerText()),
    await out.innerText(),
  );
  await out.getByRole('button', { name: 'Add to graph' }).click();
  check(
    'a search that found details only can still go on the graph',
    await p.evaluate(async () =>
      (await import(new URL('js/inv/model.js', document.baseURI))).M.c.nodes.some(n => n.label === 'Eta' && n.facts.LEI === 'L2'),
    ),
  );
  await out.getByRole('button', { name: /^Undo/ }).click();
  check('and that can be undone', await sees(out, /Twin 1/), await text(out));

  /* a web address where a company is asked for */
  await mode(p, { gleif: 'ok' });
  await find('zeta.example.com');
  check('a web address is searched as a company, with a word on what may find more', await sees(out, /Firm of zeta\.example\.com/) && /Searched as the name of a company[\s\S]*such as “example”/.test(await out.innerText()), await text(out)); // prettier-ignore

  /* a lookup that does not fit */
  await mode(p, { gleif: 'ok', registers: 'wrong', wdorg: 'bad' });
  await find('Iota');
  await sees(out, /Broken register: This source did not answer/);
  const unfit = await out.innerText(),
    box = await out.locator('.noanswer').innerText();
  check(
    'a lookup that does not fit is no failure: it is told in small print, without another try',
    /1 does not fit\. 1 lookup got no full answer/.test(unfit) &&
      /^Not asked: registers It is not written like that\.$/m.test(unfit) &&
      !/not written like that|Ask all of these again/.test(box),
    unfit.slice(0, 900),
  );

  /* a detail with many numbers in it */
  await mode(p, { gleif: 'long' });
  await find('Kappa');
  check('a long detail ends after a whole number, with a sign that there is more', await sees(out, /Versions: (10\.20\.30, ){10,}10\.20\.30 …/), await text(out)); // prettier-ignore

  /* a lookup that asks many registers */
  await mode(p, { registers: 'parts' });
  await find('Theta');
  check('what the quick register says is shown while the slow one is awaited', await sees(out, /Still waiting for Source registers[\s\S]*Quick firm/), await text(out)); // prettier-ignore
  check('then all of it, each once', (await sees(out, /Slow firm/)) && (await names()).join() === 'Slow firm,Quick firm', await names()); // prettier-ignore

  for (const c of await p.locator('.ck input').all()) await c.uncheck();
  await find('Gamma');
  check('no source ticked asks for one', await sees(p.locator('#toasts'), /Tick at least one source/));
  check('no page errors in Companies', !errs.length, errs);
  await p.close();
}
{
  const { p } = await open(ctx, srv.base, '#/investigate/marint'),
    out = body(p);
  check('programmes have no stray brackets', await sees(out, /IRAN, NPWMD, IFSR/), await text(out));
  await out.getByLabel('Filter').fill('7406784');
  check('a ship is found by its IMO number', await sees(out, /EBANO/));
  await out.getByLabel('Filter').fill('nothing like it');
  check('a filter without a match says so', await sees(out, /No row has these words/));
  await out.getByRole('tab', { name: 'Ports' }).click();
  check(
    'ports show their country, and what the list lacks',
    await sees(out, /Small harbours are missing[\s\S]*Gdańsk\s*Poland/),
    await text(out),
  );
  await p.getByLabel('IMO or MMSI number', { exact: true }).last().fill('261234567');
  check('a typed number is explained', await sees(p.locator('.note'), /registered in Poland/));
  await p.close();
}
{
  /* a text in the wrong search */
  const { p, errs } = await open(ctx, srv.base, '#/investigate/threat'),
    out = body(p),
    find = async (label, t) => {
      await p.getByLabel(label, { exact: true }).fill(t);
      await p.keyboard.press('Enter');
    };
  await p.getByLabel('Suspicious IP address', { exact: true }).waitFor();
  await find('Suspicious IP address', 'd41d8cd98f00b204e9800998ecf8427e');
  check(
    'the fingerprint of a file is searched as one, and that is said once',
    (await sees(out, /This looks like the fingerprint of a file, so it was searched as one\./)) &&
      (await p.getByRole('tab', { name: 'File hash' }).getAttribute('aria-selected')) === 'true' &&
      (await p.getByLabel('File hash', { exact: true }).inputValue()).startsWith('d41d8') &&
      (await p.evaluate(() => globalThis.ASKED.join())) === 'scanned',
    await text(out),
  );
  await p.getByRole('tab', { name: 'Suspicious IP address' }).click();
  await find('Suspicious IP address', '0x28C6c06298d514Db089934071355E5743bf21d60');
  check('a search of another screen is used from here', await sees(out, /address of a crypto wallet, so it was searched as one, as under Companies/), await text(out)); // prettier-ignore
  await p.getByRole('tab', { name: 'Company named by a gang?' }).click();
  await find('Company named by a gang?', 'https://www.zeta.com/en');
  check('the address of a page is a website, not a company', (await sees(out, /so it was searched as one\./)) && (await p.getByRole('tab', { name: 'Website' }).getAttribute('aria-selected')) === 'true', await text(out)); // prettier-ignore
  await p.getByRole('tab', { name: 'Suspicious IP address' }).click();
  await p.evaluate(() => (globalThis.ASKED = []));
  await find('Suspicious IP address', 'not an address');
  check(
    'what fits no search is told, and nobody is asked',
    (await sees(
      p.locator('form'),
      /is not right for the search “Suspicious IP address”\. It should look like 8\.8\.8\.8\. Nothing was asked/,
    )) && (await p.evaluate(() => globalThis.ASKED.length)) === 0,
  );
  check(
    'what it can be searched as is one press away',
    (await p.locator('form .tries button').allInnerTexts()).join() ===
      'Search it as: organisation,Search it as: person,Search it as: place,Look in the news',
    await text(p.locator('#view form')),
  );
  await mode(p, { scanned: 'wrong' });
  await p.getByRole('tab', { name: 'File hash' }).click();
  await find('File hash', 'ab'.repeat(16));
  check('a lookup that refuses the text is no "nothing found"', (await sees(out, /Nothing was asked, so this says nothing/)) && !/Nothing found/.test(await out.innerText()), await text(out)); // prettier-ignore
  check('no page errors in Threats', !errs.length, errs);
  await p.close();
  const n = await open(ctx, srv.base, '#/investigate/network');
  await n.p.evaluate(() => (globalThis.LEFT = { left: 3, of: 5 }));
  await n.p.getByRole('tab', { name: 'IP address' }).click();
  await n.p.getByRole('tab', { name: 'Website' }).click();
  const loads = n.p.locator('label.ck', { hasText: 'loads' }).first();
  check(
    'opening a page is counted, so it is only done when it is ticked',
    /3 of 5 left today/.test(await loads.innerText()) && !(await loads.locator('input').isChecked()),
    await loads.innerText(),
  );
  await n.p.evaluate(() => {
    globalThis.LEFT = { left: 2, of: 5 };
    dispatchEvent(new Event('hb:pages'));
  });
  check('and counted down wherever a page was opened', /2 of 5 left today/.test(await loads.innerText()), await loads.innerText()); // prettier-ignore
  await n.p.close();
}
{
  const { p } = await open(ctx, srv.base, '#/investigate/threat'),
    out = body(p);
  await out.getByRole('tab', { name: 'Newest breaches' }).click();
  check('a list that failed offers another try', await out.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 9000 }).then(() => true, () => false)); // prettier-ignore
  await out.getByRole('tab', { name: 'Botnet servers' }).click();
  check('an old list says how old its data is', await sees(out, /with data from 12 Mar 2026/), await text(out));
  const server = await out.locator('tbody tr').first().locator('td').allInnerTexts();
  check(
    'a server that was online on its last day there is not called online now',
    server.slice(-2).join('|') === 'Not known now|12 Mar 2026' && !server.some(x => /^online$/i.test(x.trim())),
    server,
  );
  check('lists are not called today’s', !/Today/.test(await p.locator('.desk.two').innerText()));
  await p.close();
  const a = await open(ctx, srv.base, '#/investigate/airint');
  check(
    'the aircraft example is no private jet',
    (await a.p.getByLabel('Registration or transponder code').getAttribute('placeholder')) === 'D-AIMA',
  );
  await a.p.close();
}
{
  const { p, errs } = await open(ctx, srv.base, '#/investigate/tools'),
    out = p.locator('.desk.two .panel').last(),
    count = async () => +(/^([\d,]+) tools?/m.exec(await out.innerText())?.[1].replace(',', '') || 0);
  await out.getByText(/^\d+ tools$/).waitFor();
  const all = await count();
  check('the tool directory lists hundreds, and shows a part', all > 600 && (await out.locator('li').count()) === 60, all);
  await out.getByRole('button', { name: /^Show more/ }).click();
  check('and more on request', (await out.locator('li').count()) === 120);
  const a = out.locator('li a').first();
  check(
    'its links open elsewhere and tell nothing',
    (await a.getAttribute('rel')) === 'noopener noreferrer' && (await a.getAttribute('target')) === '_blank',
  );
  await p.getByLabel('Search the tools').fill('whois');
  await p.waitForFunction(
    n => +/^([\d,]+) tool/m.exec(document.querySelector('.desk.two').innerText)?.[1].replace(',', '') < n,
    all,
  );
  const some = await count();
  check(
    'a word narrows it, names first',
    some > 2 && some < 80 && /whois/i.test(await out.locator('li a').first().innerText()),
    some,
  );
  await p.getByLabel('Only without an account').check();
  check('so does a limit', (await count()) <= some && !/Needs an account/.test(await out.innerText()));
  await p.getByLabel('Search the tools').fill('qqzzqq');
  check('nothing found is said', await sees(out, /No tool fits/));
  await p.getByLabel('Search the tools').fill('');
  await p.getByLabel('Only without an account').uncheck();
  await p.getByLabel('Subject').selectOption({ label: 'Transportation' });
  await out.getByText(/^\d{1,2} tools$/).waitFor();
  check('a subject alone', (await count()) < 60 && (await out.locator('li').first().innerText()).includes('Transportation'));
  check('no page errors in the tool directory', !errs.length, errs);
  await p.close();
}
{
  down = 'news';
  const { p } = await open(ctx, srv.base, '#/investigate/newsint'),
    out = body(p);
  check('missing headlines are said', await sees(out, /newest headlines could not be loaded/, 9000), await text(out));
  await p.getByLabel('Word, name or place').fill('oil');
  await p.keyboard.press('Enter');
  check(
    'and the search still works, with the age of the copy',
    await sees(out, /copy from (60 min|1 h) ago[\s\S]*Headline oil/),
    await text(out),
  );
  await p.close();
}
await ctx.close();
{
  const c = await context(br, phone);
  for (const t of ['socmint', 'marint', 'threat', 'airint', 'corporate', 'tools']) {
    const { p } = await open(c, srv.base, '#/investigate/' + t);
    await p.locator('.desk.two .panel').first().waitFor();
    await p.waitForTimeout(500);
    check(`${t} fits a phone`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await p.close();
  }
  /* results on a phone: name, how sure, source and the button all fit */
  const { p } = await open(c, srv.base, '#/investigate/corporate'),
    q = p.getByLabel('Company', { exact: true });
  await q.waitFor();
  await mode(p, { gleif: 'many', registers: 'maybe' });
  await q.fill('Zeta');
  await q.press('Enter');
  await p.getByText('Twin 2').waitFor();
  const seen = await p.evaluate(() =>
    [...document.querySelectorAll('.hit')].map(x => {
      const parts = ['.name', '.tag', '.fine', '.btn.add'].map(s => x.querySelector(s).getBoundingClientRect());
      return parts.every(r => r.left >= 0 && r.right <= innerWidth) && parts[3].height >= 40;
    }),
  );
  check('a phone shows the name, how sure it is, the source and a button that a finger can press', seen.length === 5 && seen.every(Boolean), seen); // prettier-ignore
  check(
    'and no table that has to be pushed sideways',
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
  );
  await p.close();
  await c.close();
}

/* ---- a username on sites that only the reader can look at ---- */
for (const [on, opts] of [
  ['desktop', {}],
  ['phone', phone],
]) {
  const c = await context(br, opts),
    { p, errs } = await open(c, srv.base, '#/investigate/identity'),
    out = body(p);
  await p.getByRole('tab', { name: 'Username' }).click();
  const q = p.getByLabel('Username', { exact: true });
  await q.fill('test org');
  await q.fill('testorg');
  await q.press('Enter');
  const reddit = out.locator('.byhand li', { hasText: 'Reddit' }),
    yes = reddit.getByRole('button', { name: 'Reddit: the account is there' }),
    no = reddit.getByRole('button', { name: 'Reddit: no such account' });
  await yes.click();
  check(
    `${on}: an account that the reader saw joins the results, no surer than a same name`,
    (await sees(out.locator('.hit'), /Reddit: testorg.*You looked/s)) &&
      (await yes.getAttribute('aria-pressed')) === 'true' &&
      (await yes.evaluate(e => e === document.activeElement)),
    await text(out),
  );
  await out.locator('.hit', { hasText: 'Reddit: testorg' }).getByRole('button', { name: 'Add' }).click();
  const n = await p.evaluate(async () => {
    const { M } = await import(new URL('js/inv/model.js', document.baseURI));
    return M.c.nodes.map(n => [n.kind, n.label]);
  });
  check(`${on}: and can be put on the graph`, JSON.stringify(n).includes('["account","Reddit: testorg"]'), n);
  await no.click();
  check(
    `${on}: “no such account” takes it back`,
    (await out.locator('.hit', { hasText: 'Reddit: testorg' }).count()) === 0 &&
      (await no.getAttribute('aria-pressed')) === 'true',
  );
  const box = await yes.boundingBox();
  check(
    `${on}: fits the width, and a finger finds the ticks`,
    (await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) &&
      (on === 'desktop' || Math.round(Math.min(box.width, box.height)) >= 40),
    box,
  );
  check(`${on}: no page errors`, !errs.length, errs);
  await c.close();
}
await br.close();
srv.close();
done();
