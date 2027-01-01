// A sanctions check must never say "not found" when the entry is there, or when a list is missing.
import fs from 'node:fs/promises';
import path from 'node:path';
import { jobs } from '../scripts/build-data.mjs';
import { birthdays, joinedLists, nameKey } from '../scripts/parties.mjs';
import { saysTheSame } from '../scripts/tongues.mjs';
import { euSanctions, separated, ukSanctions, unSanctions, usSanctions } from '../scripts/sanctions.mjs';
import { namedBy, readings } from '../js/inv/readings.js';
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

/* who is the same: rows as the lists give them, [list, name, type, programme, other names, number, numbers, details, , UN number, papers, birthdays] */
{
  let n = 0;
  const row =
      type =>
      (list, name, { why = 'RUSSIA-EO14024', also = [], ids = [], dob = '', un: no = '', papers: p = [] } = {}) => [
        list, name, type, why, also, `${list}${++n}`, ids, dob && `DOB ${dob}`, [], no, p, dob && `DOB ${dob}`,
      ], // prettier-ignore
    who = row('individual'),
    body = row('entity'),
    /** How many parties the rows are, and which lists each of them is on. */
    parties = (...l) => joinedLists(l).map(r => [r[0], ...(r[8] || []).map(x => x[0])].join('+')).join(', '); // prettier-ignore
  const two = ['7831000122', '1027800000140'], // a tax number and a registration
    one = [
      ['a birthday written 07 Oct and 7 Oct', who('US', 'PUTIN, Vladimir Vladimirovich', { dob: '07 Oct 1952' }), who('UK', 'Vladimir Vladimirovich PUTIN', { dob: '7 Oct 1952' }), who('EU', 'Vladimir Putin', { dob: '7 Oct 1952' })],
      ['the same birthday and another spelling', who('US', 'MOSKVICHEV, Evgeny Sergeyevich', { dob: '28 Sep 1957' }), who('UK', 'Yevgeny Sergeevich Moskvichyov', { dob: '28 Sep 1957' }), who('EU', 'Evgenij Sergeevich MOSKVICHEV', { dob: '28 Sep 1957' })],
      ['a second birthday that only one list has', who('US', 'EXAMPLE, Ann', { dob: '3 May 1960, 4 Jun 1961, 5 Jul 1962, 6 Aug 1963' }), who('UK', 'Ann Example', { dob: '6 Aug 1963' }), who('EU', 'Ann EXAMPLE', { dob: '3 May 1960' })],
      ['day and month the other way round, under a full name', who('US', 'KOZHANOVA, Irina Andreyevna', { dob: '6 Jul 1987' }), who('UK', 'Irina Andreyevna KOZHANOVA', { dob: '7 Jun 1987' }), who('EU', 'Irina Andreyevna KOZHANOVA', { dob: '6 Jul 1987' })],
      ['a company of the same name, though another one goes by it too', body('US', 'BANK ROSSIYA', { also: ['ROSSIYA JOINT STOCK BANK'] }), body('UK', 'Bank Rossiya'), body('EU', 'Bank Rossiya', { also: ['AB Rossiya'] })],
      ['a company with its form in English and in Russian', body('US', 'JOINT STOCK COMPANY PRIMER AVIA'), body('UK', 'AO Primer Avia'), body('EU', 'Primer Avia PJSC')],
      ['the same tax number under another name', body('US', 'ZAVOD PRIMER', { papers: ['7831000122'] }), body('UK', 'Primer Plant Number Nine', { papers: ['7831000122'] }), body('EU', 'Zavod Primer')],
      ['a short form in brackets behind the name', body('US', 'PRIMER NETWORK', { why: 'SDGT' }), body('UK', 'Primer Network (PRN)', { why: 'Counter-Terrorism' }), body('EU', 'Primer Network', { why: 'Terrorism' })],
      ['a short form in front, and the name in brackets', body('US', 'PRIMER BROADCASTING COMPANY'), body('UK', 'PBC (Primer Broadcasting Company)'), body('EU', 'Primer Broadcasting Company (PBC)')],
      ['a short form that is the one main name', body('US', 'LIBERATION SAMPLES OF EAST PRIMER', { why: 'SDGT' }), body('UK', 'Liberation Samples of East Primer (LSEP)', { why: 'Counter-Terrorism' }), body('EU', 'LSEP', { why: 'Terrorism', also: ['Liberation Samples of East Primer'] })],
      ['a name that goes on with a part of it', body('US', 'PRIMAS', { why: 'SDGT', also: ['PRIMAS RESISTANCE MOVEMENT'] }), body('UK', 'Primas including the Al-Sample Brigades', { why: 'Counter-Terrorism' }), body('EU', 'Primas, including Primas-Al-Sample', { why: 'Terrorism' })],
      ['the spelling of the US and of the others', body('US', 'PRIMER DEFENSE RESEARCH ORGANIZATION', { why: 'NPWMD' }), body('UK', 'Primer Defence Research Organisation (PDRO)', { why: 'Iran (Nuclear)' }), body('EU', 'Primer Defence Research Organisation', { why: 'Iran' })],
      ['the legal form in brackets', body('US', 'PRIMER SHIPPING LINES'), body('UK', 'Primer Shipping Lines (Limited Liability Company)'), body('EU', 'Primer Shipping Lines (offshore)')],
      ['the legal form with dots', body('US', 'PRIMER SHIPPING LINES COMPANY'), body('UK', 'Primer Shipping Lines S.R.L.'), body('EU', 'Primer Shipping Lines, L.L.C')],
      ['a land and its people', body('US', "IRAN'S PRIMER GUARD CORPS", { why: 'IRGC' }), body('UK', 'Iranian Primer Guard Corps (IPGC)', { why: 'Iran' }), body('EU', 'Iranian Primer Guard Corps', { why: 'Iran' })],
      ['both numbers, and the name in two languages', body('US', 'JOINT STOCK COMPANY VERKHNY INSTRUMENT MAKING PLANT', { papers: two }), body('UK', 'Aktsionernoe obschestvo Verhnij priborostroitelnyj zavod', { papers: two }), body('EU', 'Акционерное общество верхний приборостроительный завод', { papers: two })],
      ['both numbers, and a name from before', body('US', 'CLOSED JOINT STOCK COMPANY SPECIAL CONSTRUCTION BUREAU', { papers: two }), body('UK', 'Primerskie zavody', { papers: two }), body('EU', 'Aktsionernoe obschestvo Primerskie zavody', { papers: two })],
      ['one number, and a translated name', body('US', 'JSC NOVIY REGISTRATOR', { papers: two }), body('UK', "Joint-stock company 'New registrar'", { papers: two.slice(0, 1) }), body('EU', 'Aktsionernoe obschestvo Novyj registrator', { papers: two.slice(1) })],
      ['one number, and a slip in the other', body('US', 'NOVOPRIMERSK INSTRUMENT MAKING PLANT', { papers: two }), body('UK', 'Novoprimerskij priborostroitelnyj zavod', { papers: two.slice(1) }), body('EU', 'JSC “Refinery”', { papers: ['7831000132', two[1]], also: ['Novoprimersk Instrument-Making Plant'] })],
      ['one number, and a name of one letter and a number', body('US', 'P7 LIMITED LIABILITY COMPANY', { papers: two, why: 'CYBER4' }), body('UK', 'P7 Limited Liability Company', { papers: two.slice(0, 1) }), body('EU', 'Limited Liability Company P7', { papers: two.slice(1) })],
      ['one website, and a translated name', body('US', 'PRIMERSKY ELECTRIC EQUIPMENT PLANT', { ids: ['Site pez.example'] }), body('UK', 'Primersky Electrical Equipment Plant', { ids: ['Site pez.example'] }), body('EU', 'Aktsionernoe obschestvo Primerskij elektroapparatnyj zavod', { ids: ['Site pez.example'], also: ['Primersky Electrical Equipment Works'] })],
    ], // prettier-ignore
    apart = [
      ['another tax number', body('US', 'AVTOMATIKA', { papers: ['7831000122'] }), body('EU', 'AVTOMATIKA', { papers: ['7705000011'] })],
      ['a name of one short word under another reason', body('US', 'NEPTUNE', { why: 'SYRIA' }), body('EU', 'Neptune', { why: 'Ukraine' })],
      ['brothers born on one day', who('US', 'AL-EXAMPLE, Kamal Mustafa', { dob: '4 May 1955' }), who('EU', 'Jamal Mustafa AL-EXAMPLE', { dob: '4 May 1955' })],
      ['one name and two birthdays', who('US', 'KIM, Yong Chol', { dob: '18 Feb 1962' }), who('EU', 'Yong Chol KIM', { dob: '23 Dec 1947' })],
      ['a short name of which nobody knows more', who('US', 'KIM, Chol', { why: 'DPRK' }), who('EU', 'Chol Kim', { why: 'North Korea' })],
      ['a wrong number of the United Nations', who('UN', 'DARYUSH EXAMPLE'), who('UK', 'Azim Sample', { un: 'UN99' })],
      ['a birthday of 1 January, which stands for some time in that year', who('US', 'SALEH, Omar', { dob: '1 Jan 1970' }), who('EU', 'Omar Bakri', { dob: '1 Jan 1970' })],
      ['a branch in brackets', body('US', 'AL-PRIMER FOUNDATION', { why: 'SDGT' }), body('EU', 'Al-Primer Foundation (Kenya)', { why: 'Terrorism' })],
      ['two branches', body('US', 'AL-PRIMER FOUNDATION (PAKISTAN BRANCH)', { why: 'SDGT' }), body('EU', 'Al-Primer Foundation (Kenya branch)', { why: 'Terrorism' })],
      ['a part that another name includes', body('US', 'AL-SAMPLE BRIGADES', { why: 'SDGT' }), body('EU', 'Primas including Al-Sample Brigades', { why: 'Terrorism' })],
      ['a party and its military wing', body('US', 'PRIMAS', { why: 'SDGT', also: ['PRIMAS SECURITY ORGANIZATION'] }), body('EU', 'Primas Security Organisation', { why: 'Terrorism', also: ['Primas Military Wing'] })],
      ['two ministries that are called alike', body('EU', 'Ministry of Defence (MOD)', { why: 'Syria', also: ['Ministerio de Defensa', 'Ministero della Difesa', 'Verteidigungsministerium des Landes'] }), body('EU', 'Ministry of the Armed Forces', { why: 'North Korea', also: ['Ministry of Defence', 'Ministerio de Defensa', 'Ministero della Difesa', 'Verteidigungsministerium des Landes'] })],
      ['one short form of two names', body('US', 'PRIMER NETWORK (PRN)'), body('EU', 'Plant of River Navigation (PRN)')],
      ['one number that a list gave to the wrong company', body('US', 'AO NPP PRIMER', { papers: two }), body('EU', 'JSC Rembaza', { papers: two.slice(0, 1) })],
      ['one number, and a name of which only the sort is the same', body('US', 'PRIMER INSTRUMENT MAKING PLANT', { papers: two }), body('EU', 'Obraztsovyj priborostroitelnyj zavod', { papers: two.slice(0, 1) })],
      ['one list gives both numbers to two companies', body('US', 'AO NIIPT PRIMER', { papers: two }), body('US', 'AO NII OBRAZETS', { papers: two })],
      ['one website that many have, such as a messenger', body('US', 'FIRST PRIMER SERVICE', { ids: ['Site t.me'] }), body('EU', 'Obraztsovyj bank', { ids: ['Site t.me'] })],
      ['one website and two tax numbers', body('US', 'PRIMER TECHNOLOGY CENTER', { ids: ['Site ptc.example'], papers: ['7802170553'] }), body('EU', 'Primerskij tehnologicheskij tsentr', { ids: ['Site ptc.example'], papers: ['7840392660'] })],
      ['two people with one number', who('US', 'EXAMPLE, Ann', { papers: two }), who('EU', 'Bob SAMPLE', { papers: two })],
    ]; // prettier-ignore
  apart.find(x => /wrong number/.test(x[0]))[1][5] = 'UN99';
  for (const [what, ...l] of one) check(`one party: ${what}`, parties(...l) === 'US+UK+EU', parties(...l));
  for (const [what, ...l] of apart) check(`two parties: ${what}`, joinedLists(l).length === 2, parties(...l));
  const both = [body('US', 'PRIMER LEI COMPANY', { why: 'DPRK, BURMA-EO14014' }), body('EU', 'Primer Lei', { why: 'North Korea' }), body('EU', 'Primer Lei Company', { why: 'Myanmar' })]; // prettier-ignore
  check('one list has it twice for two reasons, and another list has both of them', parties(...both) === 'US+EU+EU', parties(...both)); // prettier-ignore
  const twice = [
    body('US', 'PRIMER STUDIES AND RESEARCH CENTER', { why: 'NPWMD' }),
    body('EU', 'Centre d’études Primer', { why: 'Syria', also: ['Primer Studies and Research Center (PSRC)', 'Centre de Recherche Primer', 'Centre Scientifique Primer'] }),
    body('EU', 'Centre de Recherche Primer', { why: 'Chemical weapons', also: ['Primer Studies and Research Centre (PSRC)', 'Centre Scientifique Primer'] }),
  ]; // prettier-ignore
  check('one list has it twice, under two main names and with many names in common', parties(...twice) === 'US+EU+EU', parties(...twice)); // prettier-ignore
  const few = ['1548836', '53568083'],
    hk = [body('US', 'PRIMER QUAN ELECTRONICS HONGKONG CO', { papers: few }), body('UK', 'Primer Quan Electronics (Hong Kong) Co', { papers: few })]; // prettier-ignore
  check('two short numbers with the same words of a name', parties(...hk) === 'US+UK', parties(...hk));
  const rivals = [body('US', 'ALMAZ PLANT', { ids: ['Site almaz.example'] }), body('EU', 'Almaz Plant', { ids: ['Site almaz.example'] }), body('EU', 'Almaz Plant', { ids: ['Site other.example'] })]; // prettier-ignore
  check(
    'of two records with one name, the one with the same website is taken',
    parties(...rivals) === 'US+EU, EU',
    parties(...rivals),
  );
  // the US has one pair of numbers in two records: the name says which of them the other list means
  const slip = [body('US', 'AO NIIPT PRIMER', { papers: two }), body('US', 'AO NII OBRAZETS', { papers: two }), body('EU', 'Aktsionernoe obschestvo Nauchno-issledovatelskij institut Obrazets', { papers: two })]; // prettier-ignore
  check('numbers that one list has twice join by the name', joinedLists(slip).map(r => r[1] + (r[8] ? '+EU' : '')).join() === 'AO NIIPT PRIMER,AO NII OBRAZETS+EU', parties(...slip)); // prettier-ignore
  for (const [a, b, how] of [
    ['JOINT STOCK COMPANY CORDIANT', 'Aktsionernoe obschestvo Kordiant', 2],
    ['LIMITED TRADE DEVELOPMENT CHIMTECH-R', 'Obschestvo s ogranichennoj otvetstvennostju Himteh-r', 1],
    ['AO NPP RADIY', 'Aktsionernoe obschestvo Nauchno-proizvodstvennoe predprijatie Radij', 2],
    ['MOSKOVSKII FONDOVYI TSENTR', 'Moscow Stock Center', 2],
    ['IVK JSC', 'Aktsionernoe obschestvo Informatsionnaja vnedrencheskaja kompanija', 1],
    ['BANK SAINT PETERSBURG', 'Bank St Petersburg PJSC', 2],
    ['Scientific Research Institute', 'Nauchno-issledovatelskij institut', 2],
    ['AO NPP ZVEZDA', 'JSC REMBAZA', 0],
    ['Constructor LLC', 'toString LLC', 0],
    ['Novosibirsk Instrument Making Plant', 'Moscow Instrument Making Plant', 0],
    ['AO', 'OOO', 0],
  ])
    check(`“${a}” and “${b}” say ${['something else', 'nearly the same', 'the same'][how]}`, saysTheSame(a, b) === how, saysTheSame(a, b)); // prettier-ignore
  check('no row carries the parts that are only for joining', joinedLists(one[0].slice(1)).every(r => r.length < 10)); // prettier-ignore
  check(
    'birthdays: all of them, and a span of years is no day',
    birthdays('DOB 07 Oct 1952, 1960, Apr 1961; POB Chad').map(x => x.day || x.y).join() === '1952-10-07,1960,1961' &&
      birthdays('DOB 8 Nov 1985 to 7 Nov 1986').map(x => x.day || x.y).join() === '1985,1986',
  ); // prettier-ignore
}
check(
  'a birthday is written one way, and all of them are there for joining',
  usSanctions('7,"DOE, Ann","individual","SDGT",-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,"DOB 07 Oct 1952; alt. DOB 08 Nov 1953; nationality Chad."', '', '')[0][7]
    .startsWith('DOB 7 Oct 1952, 8 Nov 1953;'),
); // prettier-ignore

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

/* the check itself, against the real file, in which nobody may be there twice because two offices write him differently */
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
{
  const on = (re, type) =>
      file.data.filter(r => r[2] === type && re.test(r[1])).map(r => [r[0], ...(r[8] || []).map(x => x[0])].join('+')), // prettier-ignore
    twice = new Map();
  for (const [what, re, type] of [
    ['Bank Rossiya', /^bank rossiya$/i, 'entity'],
    ['Vladimir Putin', /\bputin\b.*vladimir|vladimir.*\bputin\b/i, 'individual'],
    ['Mehr Bank', /^(bank mehr|mehr bank)$/i, 'entity'],
    ['National Iranian Tanker Company', /^national iranian tanker company$/i, 'entity'],
    ['Hamas', /^hamas\b/i, 'entity'],
    ['the Haqqani Network', /^haqqani network/i, 'entity'],
    ['the Scientific Studies and Research Centre', /^scientific studies and research cent/i, 'entity'],
    ['the Atomic Energy Organisation of Iran', /^atomic energy organi[sz]ation of iran/i, 'entity'],
    ['the Liberation Tigers of Tamil Eelam', /^liberation tigers of tamil/i, 'entity'],
    ['the Revolutionary Guard Corps of Iran', /^(islamic|iranian) revolutionary guard corps( \(irgc\))?$/i, 'entity'],
    ['the payment company A7', /^(A7 limited liability company|limited liability company A7)$/i, 'entity'],
  ])
    check(
      `${what} is there once, with all its lists`,
      on(re, type).length === 1 && /US.*UK.*EU/.test(on(re, type)[0]),
      on(re, type),
    );
  for (const r of file.data.filter(x => x[2] === 'individual'))
    for (const b of birthdays(r[7]).filter(x => x.day && !x.day.endsWith('-01-01')))
      twice.set(`${nameKey(r[1])} ${b.day}`, [...(twice.get(`${nameKey(r[1])} ${b.day}`) || []), `${r[0]} ${r[5]}`]);
  const left = [...twice].filter(x => new Set(x[1]).size > 1);
  check('no two entries have one name and one birthday', !left.length, left.slice(0, 5));
  // two entries of one name that no list has both of, unless the brackets or the tax numbers tell them apart
  const named = new Map();
  for (const r of file.data.filter(x => x[2] === 'entity'))
    for (const n of new Set([r[1], ...readings(r[1]).lead].map(nameKey))) named.set(n, (named.get(n) || new Set()).add(r));
  const lists = r => [r[0], ...(r[8] || []).map(x => x[0])].map(l => l.slice(0, 2)),
    pairs = [...named].filter(([, s]) => s.size > 1 && [...s].some(r => [...s].some(q => q !== r && !lists(q).some(l => lists(r).includes(l))))); // prettier-ignore
  check(
    'a short form in brackets makes no second entry',
    pairs.length < 10,
    pairs.map(x => x[0]),
  );
}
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
// one list writes T-Bank and another TBank, and the US writes Center where the UK writes Centre
for (const [is, ...asks] of [
  [/^(?:the )?t-?bank$/i, 'T-Bank', 'TBank', 't bank'],
  [/^(?:the )?special technology cent(?:er|re)(?: llc)?$/i, 'Special Technology Center', 'Special Technology Centre'],
]) {
  const want = file.data.filter(r => is.test(r[1])).map(r => `${r[0]}: ${r[1]}`);
  for (const q of asks) {
    const l = (await ask(q, { kind: 'org' })).items.filter(i => /^Full name/.test(i.facts.Match)).map(i => i.label);
    check(`“${q}” finds every list it is on, however that writes it`, want.length && want.every(x => l.includes(x)), [want, l]);
  }
}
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
for (const [q, name, match] of [
  ['Hamas', /hamas/i, /^Full name$/],
  ['Haqqani Network', /haqqani/i, /^Full name$/],
  ['LTTE', /liberation tigers of tamil/i, /^(Full name|Short form in its name)$/],
]) {
  const { items } = await ask(q, { kind: 'org' }),
    hit = items.filter(i => name.test(i.label + i.facts['Also known as']) && match.test(i.facts.Match));
  check(
    `“${q}” is found as one entry with the lists of the US, the UK and the EU`,
    hit.length === 1 && /OFAC.*UK sanctions list/.test(hit[0].facts.Lists) && /EU/.test(hit[0].facts.Lists),
    items.slice(0, 4).map(i => [i.label, i.facts.Match, i.facts.Lists]),
  );
}
/* a company is asked for by its name, and listed with the sort of company it is */
for (const q of ['Tupolev', 'PJSC Tupolev', 'Туполев', 'Kalashnikov', 'Transneft', 'MegaFon', 'Cordiant', 'A7']) {
  const { items } = await ask(q, { kind: 'org' });
  check(
    `“${q}” is found, whatever sort of company the list says it is`,
    items.some(i => /^Full name/.test(i.facts.Match)),
    items,
  );
}
{
  const one = file.data.filter(r => r[2] === 'entity' && namedBy(r[1]).length === 1),
    some = one.filter((_, i) => i % Math.ceil(one.length / 80) === 0),
    lost = [];
  for (const r of some) {
    const { items, note } = await ask(namedBy(r[1])[0], { kind: 'org' });
    // of more than twelve only the first are shown
    if (!items.some(i => i.label.endsWith(r[1])) && !/the closest 12/.test(note)) lost.push(r[1]);
  }
  check(
    `companies named by one word are found by it (${some.length} of ${one.length} tried)`,
    one.length > 1000 && !lost.length,
    lost,
  );
  for (const [name, own] of [
    ['OBSHCHESTVO S OGRANICHENNOI OTVETSTVENNOSTIU TITUL', 'titul'],
    ['Aktsionernoe obschestvo Kordiant', 'kordiant'],
    ['ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО «ТУПОЛЕВ»', 'туполев'],
    ['Joint Stock Company “Concern Primer”', 'primer'],
    ['VOICE OF EUROPE S.R.O.', 'voice europe'],
    ['Group Ltd', 'group'],
  ])
    check(`the name in “${name}” is “${own}”`, namedBy(name).join(' ') === own, namedBy(name));
  const part = await ask('Radiy', { kind: 'org' }),
    surname = await ask('Lukashenko', { kind: 'person' });
  check(
    'a word that is only a part of longer names is not called “not found”',
    [part, surname].every(r => r.items.length || (/longer names? on the lists: “/.test(r.note) && !/Not found/.test(r.note))),
    [part.note, surname.note],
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
