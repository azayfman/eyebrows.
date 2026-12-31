// A sanctions check must never say "not found" when the entry is there, or when a list is missing.
import fs from 'node:fs/promises';
import path from 'node:path';
import { jobs } from '../scripts/build-data.mjs';
import { unSanctions, usSanctions } from '../scripts/jobs/companies.mjs';
import { tooFew } from '../scripts/runner.mjs';
import { serve, browser, context, open, checks, root } from './lib.mjs';
const { check, done } = checks('sanctions');

/* reading the lists */
const long = 'Digital Currency Address - XBT 1Lpwzm4kabcdefghijklmnopqrstu',
  us = usSanctions(
    [
      '4243,"EBANO","vessel","CUBA",-0- ,"CL2192","General Cargo","2595","1865","Panama",-0- ,"Vessel Registration Identification IMO 7406784; f.k.a. \'ANA I\'; MMSI 636012345."',
      `17,"DOE, John","individual","SDGT] [IFSR",-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,"DOB 12 Feb 1964; nationality Iran; ${long.slice(0, 45)}"`,
    ].join('\n'),
    '17,1,"aka","DOE, Johnny",-0- ',
    `17,"${long.slice(45)}; Email Address J.Doe@example.org."`,
  ),
  un = unSanctions(
    '<INDIVIDUAL><FIRST_NAME>ANN</FIRST_NAME><SECOND_NAME>EXAMPLE</SECOND_NAME><UN_LIST_TYPE>DRC</UN_LIST_TYPE><REFERENCE_NUMBER>CDi.001</REFERENCE_NUMBER><NATIONALITY><VALUE>Chad</VALUE></NATIONALITY><INDIVIDUAL_ALIAS><ALIAS_NAME>ANNIE</ALIAS_NAME></INDIVIDUAL_ALIAS><INDIVIDUAL_DATE_OF_BIRTH><YEAR>1971</YEAR></INDIVIDUAL_DATE_OF_BIRTH></INDIVIDUAL>',
  );
check(
  'US list: record number, ship numbers, former name',
  us[0][5] === '4243' && us[0][6].join() === 'IMO 7406784,MMSI 636012345,Call sign CL2192' && us[0][4].includes('ANA I'),
  us[0],
);
check(
  'US list: programmes, aliases, birth date',
  us[1][3] === 'SDGT, IFSR' && us[1][4][0] === 'DOE, Johnny' && us[1][7].startsWith('DOB 12 Feb 1964'),
  us[1],
);
check(
  'US list: a wallet split over two files is joined',
  us[1][6].includes('XBT 1Lpwzm4kabcdefghijklmnopqrstu') && us[1][6].includes('Email j.doe@example.org'),
  us[1][6],
);
check(
  'UN list',
  un[0][1] === 'ANN EXAMPLE' && un[0][4][0] === 'ANNIE' && un[0][5] === 'CDi.001' && un[0][7] === 'DOB 1971; nationality Chad',
  un[0],
);

/* an empty answer never replaces good data */
const refuses = (...a) => {
  try {
    tooFew(...a);
    return false;
  } catch {
    return true;
  }
};
const old = n => ({ updated: new Date(Date.now() - 864e5).toISOString(), data: Array(n).fill(0) }),
  DAY = 864e5;
check('an empty answer is refused', refuses('x', { every: DAY }, 0, null) && refuses('x', { every: DAY / 24 }, 0, old(50)));
check('a much smaller answer is refused', refuses('x', { every: DAY }, 40, old(100)));
check('a slightly smaller one is taken', !refuses('x', { every: DAY }, 90, old(100)));
check('a fast feed may shrink', !refuses('x', { every: DAY / 24 }, 3, old(100)));
check(
  'after two weeks the smaller one is taken',
  !refuses('x', { every: DAY }, 40, { ...old(100), updated: new Date(Date.now() - 20 * DAY).toISOString() }),
);
check('the sanctions job has a lowest count', jobs.sanctions.min >= 15000);

/* the check itself, against the real file */
const { base, close } = await serve(),
  br = await browser(),
  { p, errs } = await open(await context(br), base, '#/investigate/graph');
await p.waitForSelector('textarea', { timeout: 20000 });
const ask = (label, more) => p.evaluate(async ([l, o]) => (await import('./js/inv/lookups.js')).watchlists(l, o), [label, more]);
const file = JSON.parse(await fs.readFile(path.join(root, 'data/sanctions.json'), 'utf8')),
  wallet = file.data
    .flatMap(r => r[6])
    .find(x => x.startsWith('XBT '))
    ?.slice(4);
for (const q of ['7406784', 'IMO 7406784', 'IMO7406784', 'imo: 7406784']) {
  const r = await ask(q, { kind: 'vessel' });
  check(`ship number “${q}” is found`, r.items[0]?.label === 'US: EBANO' && r.items[0].c === 3, r.note);
}
{
  const r = await ask('Some other name', { kind: 'vessel', facts: { 'IMO number': '7406784' } });
  check('a ship number in the facts is checked too', r.items[0]?.label === 'US: EBANO');
  check(
    'US matches link to their own record',
    r.items[0]?.url === 'https://sanctionssearch.ofac.treas.gov/Details.aspx?id=4243',
    r.items[0]?.url,
  );
}
check(
  'a former ship name is found',
  (await ask('Sand Swan', { kind: 'vessel' })).items.some(i => i.label === 'US: EBANO'),
);
check('a wallet is found', (await ask(wallet, { kind: 'crypto' })).items[0]?.c === 3, wallet);
check(
  'a name in another order is found',
  (await ask('Eric Badege', { kind: 'person' })).items.some(i => i.label === 'UN: ERIC BADEGE'),
);
check(
  'one letter off is found, and said to be',
  /Nearly/.test((await ask('Eric Badegge', { kind: 'person' })).items[0]?.facts.Match || ''),
);
check(
  'a name match stays “same name only”',
  (await ask('Eric Badege', { kind: 'person' })).items.every(i => i.c === 1),
);
{
  const r = await ask('Zzyzx Qwertyuiop', { kind: 'person' });
  check(
    'nothing found says what was checked',
    !r.items.length && /Not found\. Checked the name/.test(r.note) && /EU, UK/.test(r.note),
    r.note,
  );
  check('a mistyped ship number is pointed out', /not a valid IMO/.test((await ask('IMO 7406785', { kind: 'vessel' })).note));
}
check('no page errors', !errs.length, errs.join(' | '));
await br.close();
close();
done();
