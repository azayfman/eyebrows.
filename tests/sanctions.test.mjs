// A sanctions check must never say "not found" when the entry is there, or when a list is missing.
import fs from 'node:fs/promises';
import path from 'node:path';
import { jobs } from '../scripts/build-data.mjs';
import { euSanctions, joinedLists, nameKey, separated, ukSanctions, unSanctions, usSanctions } from '../scripts/sanctions.mjs';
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

/* the lists of the UK and the EU, and one row for everybody who is on several */
const ukHead =
    'Unique ID,UN Reference Number,Name 6,Name 1,Name 2,Name 3,Name 4,Name 5,Name type,Name non-latin script,Regime Name,Designation Type,D.O.B,Nationality(/ies),Website,Email address,Phone number,IMO number',
  uk = ukSanctions(
    [
      'Report Date: 30-Dec-2026',
      ukHead,
      'RUS1,,EXAMPLE OIL COMPANY,,,,,,Primary name,ПРИМЕР,The Russia (Sanctions) (EU Exit) Regulations 2019,Entity,,,https://www.oil.example/en,"Info@Oil.example, b@oil.example",\'00375 17 358-83-83,',
      'RUS1,,Oil Company Example,,,,,,Alias,,The Russia (Sanctions) (EU Exit) Regulations 2019,Entity,,,,,,',
      'RUS2,,EXAMPLE,ANN,,,,,Primary Name,,The Russia (Sanctions) (EU Exit) Regulations 2019,Individual,dd/mm/1988,Chad,,,,',
      'CDR1,CDi.001,EXAMPLE,ANN,,,,,Primary Name,,The Democratic Republic of the Congo (Sanctions) (EU Exit) Regulations 2019,Individual,dd/mm/1971,Chad,,,,',
      "DPR1,,Ebano,,,,,,Primary name,,The Democratic People's Republic of Korea (Sanctions) (EU Exit) Regulations 2019,Ship,,,,,,IMO7406784",
    ].join('\r\n'),
  ),
  euHead = [
    'Entity_LogicalId', 'Entity_EU_ReferenceNumber', 'Entity_UnitedNationId', 'Entity_SubjectType', 'Entity_Regulation_Programme', 'Entity_Remark',
    'NameAlias_WholeName', 'NameAlias_NameLanguage', 'NameAlias_Remark', 'Address_ContactInfo', 'BirthDate_Day', 'BirthDate_Month', 'BirthDate_Year',
    'Identification_TypeCode', 'Identification_Number', 'Citizenship_CountryDescription',
  ],
  euRow = o => euHead.map(k => (/[";\n]/.test(o[k] || '') ? `"${o[k].replace(/"/g, '""')}"` : o[k] || '')).join(';'),
  eu = euSanctions(
    [
      '\ufeff' + euHead.join(';'),
      euRow({ Entity_LogicalId: '9', Entity_EU_ReferenceNumber: 'EU.1.2', Entity_SubjectType: 'E', Entity_Regulation_Programme: 'UKR', NameAlias_WholeName: 'Пример', NameAlias_NameLanguage: 'RU' }),
      euRow({ Entity_LogicalId: '9', Entity_EU_ReferenceNumber: 'EU.1.2', Entity_SubjectType: 'E', Entity_Regulation_Programme: 'UKR', NameAlias_WholeName: 'Example Oil Company', NameAlias_NameLanguage: 'EN' }),
      euRow({ Entity_LogicalId: '9', Entity_EU_ReferenceNumber: 'EU.1.2', Entity_SubjectType: 'E', Entity_Regulation_Programme: 'UKR', Address_ContactInfo: 'PHONE[1;2]\nE-mail "x" a@oil.example' }),
      euRow({ Entity_LogicalId: '10', Entity_EU_ReferenceNumber: 'EU.3.4', Entity_SubjectType: 'P', Entity_Regulation_Programme: 'COD', NameAlias_WholeName: 'John Doe', NameAlias_NameLanguage: 'EN' }),
      euRow({ Entity_LogicalId: '10', Entity_EU_ReferenceNumber: 'EU.3.4', Entity_SubjectType: 'P', Entity_Regulation_Programme: 'COD', BirthDate_Day: '12', BirthDate_Month: '2', BirthDate_Year: '1964' }),
      euRow({ Entity_LogicalId: '11', Entity_EU_ReferenceNumber: 'EU.5.6', Entity_SubjectType: 'P', Entity_Regulation_Programme: 'COD', NameAlias_WholeName: 'John Doe', NameAlias_NameLanguage: 'EN' }),
      euRow({ Entity_LogicalId: '11', Entity_EU_ReferenceNumber: 'EU.5.6', Entity_SubjectType: 'P', Entity_Regulation_Programme: 'COD', BirthDate_Day: '1', BirthDate_Month: '2', BirthDate_Year: '1964' }),
    ].join('\n'),
  ); // prettier-ignore
check('a name is the same in any order and without accents', nameKey('DOE, José') === nameKey('jose Doe'));
check(
  'UK list: names, regime, website, addresses',
  uk.length === 4 &&
    uk[0].slice(0, 6).join('|') === 'UK|EXAMPLE OIL COMPANY|entity|Russia|ПРИМЕР|RUS1' &&
    uk[0][6].join() === 'Site oil.example,Email info@oil.example,Email b@oil.example,Phone 00375173588383',
  uk[0],
);
check('UK list: a year of birth, ships', uk[1][7] === 'DOB 1988; nationality Chad' && uk[3][6][0] === 'IMO 7406784', [
  uk[1],
  uk[3],
]);
check(
  'EU list: the name in Latin letters leads, and quotes and line ends stay inside a field',
  eu.length === 3 && eu[0][1] === 'Example Oil Company' && eu[0][4][0] === 'Пример' && eu[0][6].includes('Email a@oil.example'),
  eu[0],
);
{
  const j = joinedLists([...us, ...un, ...uk, ...eu]),
    on = re => j.filter(r => re.test(r[1])).map(r => [r[0], ...(r[8] || []).map(x => x[0])].join('+'));
  check('a company of one name on two lists is one row', on(/oil/i).join() === 'UK+EU', on(/oil/i));
  check('a ship is the same by its number', on(/ebano/i).join() === 'US+UK', on(/ebano/i));
  check(
    'a person with the same birthday is joined, one with another birthday is not',
    on(/doe/i).join() === 'US+EU,EU',
    on(/doe/i),
  );
  check(
    'the number of the UN settles it, and a name with another year of birth is somebody else',
    on(/^ann ex/i).join() === 'UN+UK,UK',
    on(/^ann ex/i),
  );
  check('two records of one number are one party', joinedLists([us[0], ['US other', ...us[0].slice(1)]]).length === 1);
  const back = separated(j, 'EU');
  check(
    'a list can be taken out again, for a day on which its source is silent',
    back.length === 3 && joinedLists([...us, ...un, ...uk, ...back]).length === j.length,
    back,
  );
}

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
check('the sanctions job has a lowest count', jobs.sanctions.min >= 20000);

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
  (await ask('Badege Eric', { kind: 'person' })).items.some(
    i => /BADEGE/i.test(i.label) && /UN Security Council/.test(i.facts.Lists || i.facts.List),
  ),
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
  const r = await ask('JSC Sovcomflot', { kind: 'org' }),
    full = r.items.filter(i => i.facts.Match === 'Full name');
  check(
    'a company on several lists is one entry that names them all',
    full.length === 1 &&
      /OFAC.*UK sanctions list.*EU/.test(full[0].facts.Lists) &&
      /US \d+; .*UK RUS\d+; EU EU\.[\d.]+$/.test(full[0].facts['Record number']),
    full,
  );
}
{
  const r = await ask('Zzyzx Qwertyuiop', { kind: 'person' });
  check(
    'nothing found says what was checked',
    !r.items.length && /Not found\. Checked the name/.test(r.note) && /the US, the UN, the UK and the EU/.test(r.note),
    r.note,
  );
  check('a mistyped ship number is pointed out', /not a valid IMO/.test((await ask('IMO 7406785', { kind: 'vessel' })).note));
}
check('no page errors', !errs.length, errs.join(' | '));
await br.close();
close();
done();
