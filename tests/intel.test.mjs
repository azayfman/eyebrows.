// The searching screens (Socmint, Newsint, Marint and the others), with stand-ins for the lookups and made-up answers.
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
export const outs = () => [['Elsewhere', 'https://example.org/']];
export const byId = id => ({
  id, name: names[globalThis.MODE?.[id]] || id, src: 'Source ' + id, fits: () => true,
  async run(n, o) {
    const m = globalThis.MODE?.[id];
    if (!o?.signal) throw new Error('no signal');
    if (n.label === 'slow.example') await wait(500);
    globalThis.ASKED = [...(globalThis.ASKED || []), id + (o.fresh ? ' again' : '')];
    if (m === 'hangs' && !o.fresh) await new Promise((ok, no) => o.signal.addEventListener('abort', () => no(new DOMException('Stopped', 'AbortError'))));
    if (m === 'ok') return { items: [{ kind: 'org', label: 'Firm of ' + n.label, rel: 'owner', c: 3, by: 'Real register', facts: { Note: '=1+1' } }] };
    if (m === 'part') return { failed: [{ site: 'Register A', error: 'x' }] };
    if (m === 'bad') throw new Error('This source did not answer.');
    return {};
  },
});
const list = (l, more) => Object.assign(l, more);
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
    if (p === 'js/inv/intel.js')
      return (await fs.readFile(new URL('../js/inv/intel.js', import.meta.url), 'utf8')).replace(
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
  check('no page errors in Socmint', !errs.length, errs);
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
    await sees(out, /No answer from Register A[\s\S]*Nothing found in the sources that answered/),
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
  for (const c of await p.locator('.ck input').all()) await c.uncheck();
  await find('Gamma');
  check('no source ticked asks for one', await sees(p.locator('#toasts'), /Tick at least one source/));
  check('no page errors in Corporate intel', !errs.length, errs);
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
  const { p } = await open(ctx, srv.base, '#/investigate/threat'),
    out = body(p);
  await out.getByRole('tab', { name: 'Newest breaches' }).click();
  check('a list that failed offers another try', await out.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 9000 }).then(() => true, () => false)); // prettier-ignore
  await out.getByRole('tab', { name: 'Botnet servers' }).click();
  check('an old list says how old its data is', await sees(out, /with data from 12 Mar 2026/), await text(out));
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
  await c.close();
}
await br.close();
srv.close();
done();
