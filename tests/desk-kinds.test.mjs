// Working out what was typed, writing it one way, and seeing when two texts mean the same thing.
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('desk-kinds'),
  { base, close } = await serve(),
  br = await browser(),
  { p, errs } = await open(await context(br), base, '#/investigate/graph');
await p.waitForSelector('textarea', { timeout: 20000 });
const want = {
  place: [
    'New York',
    'Paris',
    'Paris, France',
    '51.5, -0.12',
    '40.7128° N 74.006° W',
    '31U DQ 48251 11932',
    'Springfield, IL',
    '10 Downing Street, London',
    '221B Baker St',
    'Unter den Linden 77, Berlin',
    '5 Avenue Anatole France, Paris',
    '10115 Berlin',
    'Washington, D.C.',
    'London, Ontario',
    'Heathrow Airport, London',
    'Charlotte, NC',
    // by the name that is used there, and provinces
    'München',
    'Roma',
    'Bavaria',
    'Ontario',
    // a given name too, but the city has more than a million people
    'Santiago',
  ],
  country: ['United States', 'France', 'Niger', 'Côte d’Ivoire', 'the Netherlands', 'USA'],
  topic: [
    'Machine Learning',
    'apple',
    'octocat',
    'climate change',
    '12:30:45',
    'aa:bb:cc:dd:ee:ff',
    'node.js',
    '1998',
    '1234567', // a ship of this number would be younger than all others
    '9074728', // the check digit is wrong
  ],
  event: ['2026-05-10', '5 March 2020', 'March 2020', '12.03.2020', '2020-03-05 Meeting in Bern', '2020-03-05 14:30'],
  bank: ['DE89 3704 0044 0532 0130 00', 'GB29NWBK60161331926819', 'IBAN: CH93 0076 2011 6238 5295 7'],
  document: ['report.pdf', 'photo.jpg', 'backup.sql'],
  username: [
    'ABC123',
    'MS13',
    'AK47',
    'RVHJWBXLJ1RFUBSY1F31',
    'hgcmsummerday1984',
    'JohnDoe99',
    'john.smith',
    '@octocat',
    'some_name',
  ],
  phone: ['2025550100', '(202) 555-0100', '+44 20 7946 0000', '0044 20 7946 0000', '020 7946 0000'],
  domain: ['example.org', 'example[.]org', 'example.org:8080', 'münchen.de', 'пример.рф', 'example.org/', 'www.example.co.uk'],
  url: ['hxxps://example[.]org/a', 'www.example.org/path', 'https://example.org', 'linkedin.com/in/someone'],
  ip: ['8.8.8.8', '::1', '2001:4860:4860:0:0:0:0:8888', '8.8.8.0/24', '8.8.8[.]8', '8.8.8.8:443', '[2001:4860:4860::8888]:53'],
  asn: ['AS13335', 'as 13335'],
  email: ['A@Example.org', 'name[at]example[.]org'],
  account: ['@user@mastodon.social'],
  crypto: [
    'vitalik.eth',
    '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2',
    'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    '0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060',
  ],
  hash: ['1f3870be274f6c49b3e31a0c6728957f', '3'.padEnd(128, 'a')],
  person: [
    'Geoffrey Hinton',
    'Ursula von der Leyen',
    'Jean-Claude Juncker',
    'Владимир Путин',
    'Osama bin Laden',
    'John',
    'JOHN SMITH',
    'VLADIMIR PUTIN',
    // there are towns of these names as well
    'Mary',
    'Nancy',
    'Charlotte',
    'Smith, John',
    'John Smith, Jr.',
    'Jane Roe, PhD',
    'Jane Roe, director of Example Ltd',
  ],
  org: [
    'Acme Holdings Ltd',
    'Siemens AG',
    'Siemens',
    'World Health Organization',
    'Bank of America',
    'RVHJWBXLJ1RFUBSY1F30',
    'CIK 0000012927',
    'KRS 0000028860',
    '33.000.167/0001-01',
    'CHE-105.909.036',
    'siemens ag',
    'Procter & Gamble',
    'British Airways',
    'Air France',
    'Acme, Société Anonyme',
    'Repsol, S.A.',
    'Repsol, S. A.',
    'Ericsson, S.A.',
    'Suez, S.A.',
    'Banco Santander, S.A.',
    'Philips, N.V.',
  ],
  flight: ['BA117', 'BAW117', 'BA 117', 'RYR4TK', 'U2 123'],
  vessel: ['9074729', 'IMO 9074729', 'IMO9074729', 'MMSI 636012345', 'EVER GIVEN', 'MSC Oscar', 'MV Example', 'HMS Victory'],
  aircraft: ['N100UN', 'G-BOAC', '9V-SMF', '9M-MRO', '4X-EKA', 'T7-ABC', '9v-smf'],
  // the last one is written small, which only counts when its check character is right
  vehicle: [
    'WVWZZZ1JZXW000001',
    '1HGCM82633A004352',
    '1hgcm82633a004352',
    // as people copy it from a paper or a photo
    '1HGCM 82633 A004352',
    'VIN: 1HGCM82633A004352',
    'VIN 1hgcm82633a004352',
    'Vehicle Identification Number: 1HGCM82633A004352',
    'V.I.N. = 1HGCM82633A004352',
    'VIN1HGCM82633A004352',
    '*1HGCM82633A004352*',
    'FIN: WVW-ZZZ-1JZ-XW-000001',
    'WVW ZZZ 1JZ XW 000001',
    '1HGCM82633A0O4352',
    'IHGCM82633AQ04352',
    // number plates of the Netherlands
    '18-BXP-9',
    '9-XXX-99',
    'X-999-XX',
    'NL 18-BXP-9',
    'NL AB-12-34',
    'kenteken: 18bxp9',
  ],
  cve: ['cve-2024-3400'],
};
const r = await p.evaluate(async want => {
  const K = await import('./js/inv/kinds.js');
  await K.learnPlaces(8000);
  return Object.fromEntries(Object.values(want).flatMap(l => l.map(x => [x, K.guess(x)])));
}, want);
for (const [k, l] of Object.entries(want)) for (const x of l) check(`“${x}” is a ${k}`, r[x] === k, r[x]);

// several things in one line
const many = [
    // by their form alone
    'example.org, example.com, example.net',
    'example.org; 8.8.8.8;name@example.org',
    'Germany, France, Spain',
    'https://example.org/a,https://example.org/b',
    'https://example.org/map?at=1,2;3; https://example.com/b, 8.8.8.8',
    'example.org\t8.8.8.8',
    '@one, @two',
    // companies, people and places
    'Siemens AG; Jane Roe',
    'Siemens AG, Bayer AG, BASF SE',
    'Siemens AG, Bayer AG and BASF SE',
    'Apple Inc., Microsoft Corporation',
    'example.org, Siemens AG',
    'Siemens, Bayer, BASF',
    'Siemens, Bayer and BASF',
    'KPMG, Deloitte, Ernst & Young',
    'Deutsche Bank, Commerzbank, UBS',
    'Shell plc, BP plc, Exxon Mobil',
    'John Smith, Jane Roe',
    'Mary, John, Anna',
    'Paris, Berlin, Rome',
    'Nancy, Metz, Strasbourg',
    'München, Wien, Roma',
    'San Francisco, San Diego, San Jose',
    // some of them with a comma of their own
    'Acme, Inc., Example, LLC',
    'Acme, Inc. and Example, LLC',
    'eBay Inc., Amazon.com, Inc.',
    'Jeff Bezos, Amazon.com, Inc.',
    'example.org, example.com, Inc.',
    'Amazon.com, Inc. and Booking.com, B.V.',
    // and two that end at their legal form, with “and” between them
    'eBay Inc. and Amazon.com, Inc.',
    'eBay Inc. and Microsoft Corporation',
    'Siemens AG, Bosch GmbH and Zoom.com, Inc.',
    'Marks and Spencer plc & Tesco plc',
    'Paris, France, Berlin, Germany',
    'Smith, John; Roe, Jane',
    'Siemens AG, Werner-von-Siemens-Straße 1, 80333 München',
    '47.3769, 8.5417; 51.5, -0.12',
  ],
  one = [
    'School Street, Boston',
    'Library Square, Vancouver',
    'School Road 12, Leeds',
    '10 Downing Street, London',
    '1600 Pennsylvania Avenue NW, Washington, DC 20500',
    'Musterstraße 12, 10115 Berlin',
    'London, United Kingdom',
    'London, Ontario, Canada',
    'Springfield, IL',
    'Paris, Texas',
    'New York, New York',
    'Kreuzberg, Berlin',
    'Mary, Turkmenistan',
    'Trinidad and Tobago',
    '47.3769, 8.5417',
    'Acme Holdings, Inc.',
    'Amazon.com, Inc.',
    'Booking.com, B.V.',
    'Salesforce.com, Inc.',
    'Roe, Co. and Sons, Ltd',
    'Roe Ltd and Sons Ltd',
    'Müller GmbH & Co. KG',
    'Müller GmbH und Co. KG',
    'Smith and Wesson Inc.',
    'Deutsche Bank AG and its affiliates',
    'Bank of Trinidad and Tobago Ltd',
    'Bank of America, National Association',
    'Skadden, Arps, Slate, Meagher & Flom LLP',
    'University of California, Berkeley',
    'Siemens AG, Power Generation',
    'Roe, Jane',
    'John Smith, Jr.',
    'Jane Roe, CEO',
    'https://example.org/map?at=1,2;3',
    'a meeting, a phone call, a letter',
    'He came in; nobody knew why he had come so late',
    'March 5, 2020',
    'example.org,',
  ],
  lists = await p.evaluate(
    async ([many, one]) => {
      const { read } = await import('./js/inv/kinds.js'),
        { things, split, mayBeList } = await import('./js/inv/lists.js');
      return {
        many: many.map(x => things(x).map(t => `${t.kind} ${t.x}`)),
        one: one.map(x => things(x).map(t => t.x)),
        told: [
          things('octocat, torvalds', 'username'),
          things('+49 30 1234567, ext. 12', 'phone'),
          things('EVER GIVEN, EVER GREEN', 'vessel'),
          things('10 Downing Street, London', 'place'),
          split('apple, banana'),
          split('10 Downing Street, London'),
        ].map(l => l.map(t => t.x).join('|')),
        ask: ['Paris, France', 'Acme, Inc.', '47.3769, 8.5417', 'https://example.org/map?at=1,2;3', 'March 5, 2020'].map(
          mayBeList,
        ),
        bank: read('de89370400440532013000'),
        day: read('5 March 2020'),
        told2: read('2020-03-05 Meeting in Bern'),
      };
    },
    [many, one],
  );
/* firms by their legal form, in the ways of many countries: [what was typed, what it is taken for] */
const FIRMS = [
  ['Fiat S.p.A. and Pirelli & C. S.p.A.', 'org Fiat S.p.A.|org Pirelli & C. S.p.A.'],
  ['Ford Motor Company and General Motors Company', 'org Ford Motor Company|org General Motors Company'],
  ['Nestlé S.A. et Danone S.A.', 'org Nestlé S.A.|org Danone S.A.'],
  ['Banco Santander, S.A. y Telefónica, S.A.', 'org Banco Santander, S.A.|org Telefónica, S.A.'],
  ['Eni S.p.A., Enel S.p.A. e Pirelli & C. S.p.A.', 'org Eni S.p.A.|org Enel S.p.A.|org Pirelli & C. S.p.A.'],
  ['Gazprom PAO and Lukoil PAO', 'org Gazprom PAO|org Lukoil PAO'],
  ['PJSC Gazprom and PJSC Lukoil', 'org PJSC Gazprom|org PJSC Lukoil'],
  ['ООО Ромашка и ООО Василёк', 'org ООО Ромашка|org ООО Василёк'],
  ['Škoda Auto a.s. a ČEZ, a. s.', 'org Škoda Auto a.s.|org ČEZ, a. s.'],
  ['Allegro Sp. z o.o. oraz CD Projekt S.A.', 'org Allegro Sp. z o.o.|org CD Projekt S.A.'],
  ['Koç Holding A.Ş. ve Arçelik A.Ş.', 'org Koç Holding A.Ş.|org Arçelik A.Ş.'],
  ['Cemex, S.A.B. de C.V. and Grupo Bimbo, S.A.B. de C.V.', 'org Cemex, S.A.B. de C.V.|org Grupo Bimbo, S.A.B. de C.V.'],
  ['eBay Inc. and Group 1 Automotive, Inc.', 'org eBay Inc.|org Group 1 Automotive, Inc.'],
  ['UBS AG and Partners Group AG', 'org UBS AG|org Partners Group AG'],
  // what one of them is to the other is no part of its name
  ['Ferrero International S.A. and its subsidiary Acme Ltd', 'org Ferrero International S.A.|org Acme Ltd'],
  ['Acme, Inc. and its wholly owned subsidiaries Bolt, LLC and Kite Ltd', 'org Acme, Inc.|org Bolt, LLC|org Kite Ltd'],
  // one firm, although a legal form stands in the middle
  ...[
    'Roe Ltd and Daughters Ltd',
    'Banque S.A. & Fils S.A.',
    'Müller GmbH & Söhne KG',
    'Rossi S.r.l. e Figli S.r.l.',
    'Union Bank Ltd and Trust Ltd',
    'Acme Holdings Ltd and Group Ltd',
    'Acme Inc. and its subsidiaries',
    'Acme Inc. a Delaware Corporation',
    'Trust Company and Savings Bank Ltd',
    'Pirelli & C. S.p.A.',
    // its form is not taken for the first letters of somebody's names
    'Repsol, S.A.',
    'Telefónica, S.A.',
    'Vale, S.A.',
    'Construcciones García, S.A.',
    'Mercadona, S.L.',
    'Cemex, S.A.B. de C.V.',
    'PAO Gazprom',
  ].map(x => [x, 'org ' + x]),
  ['Shell plc, Repsol, S.A. and Inditex S.A.', 'org Shell plc|org Repsol, S.A.|org Inditex S.A.'],
  // and somebody's are not taken for a form
  ...[
    'Smith, S.A.',
    'Brown, S.A.',
    'Lindqvist, A.B.',
    'van Damme, N.V.',
    'Andersen, S.A.',
    'Ahmed, S. A.',
    'Shevchenko, S.A.',
    "O'Brien, S.A.",
  ].map(x => [x, 'person ' + x]),
  ['Hochreiter, S., Lindqvist, S.A.', 'person Hochreiter, S.|person Lindqvist, S.A.'],
];
const firms = await p.evaluate(async l => {
  const { things } = await import('./js/inv/lists.js');
  return l.map(x =>
    things(x)
      .map(t => `${t.kind} ${t.x}`)
      .join('|'),
  );
}, FIRMS.map(x => x[0])); // prettier-ignore
FIRMS.forEach(([x, want], i) => check(`“${x}” is ${want.split('|').length > 1 ? 'a list' : want}`, firms[i] === want, firms[i]));
const apart = [
  'domain example.org|domain example.com|domain example.net',
  'domain example.org|ip 8.8.8.8|email name@example.org',
  'country Germany|country France|country Spain',
  'url https://example.org/a|url https://example.org/b',
  'url https://example.org/map?at=1,2;3|url https://example.com/b|ip 8.8.8.8',
  'domain example.org|ip 8.8.8.8',
  'username @one|username @two',
  'org Siemens AG|person Jane Roe',
  'org Siemens AG|org Bayer AG|org BASF SE',
  'org Siemens AG|org Bayer AG|org BASF SE',
  'org Apple Inc.|org Microsoft Corporation',
  'domain example.org|org Siemens AG',
  'org Siemens|org Bayer|org BASF',
  'org Siemens|org Bayer|org BASF',
  'org KPMG|org Deloitte|org Ernst & Young',
  'org Deutsche Bank|org Commerzbank|org UBS',
  'org Shell plc|org BP plc|org Exxon Mobil',
  'person John Smith|person Jane Roe',
  'person Mary|person John|person Anna',
  'place Paris|place Berlin|place Rome',
  'place Nancy|place Metz|place Strasbourg',
  'place München|place Wien|place Roma',
  'place San Francisco|place San Diego|place San Jose',
  'org Acme, Inc.|org Example, LLC',
  'org Acme, Inc.|org Example, LLC',
  'org eBay Inc.|org Amazon.com, Inc.',
  'person Jeff Bezos|org Amazon.com, Inc.',
  'domain example.org|org example.com, Inc.',
  'org Amazon.com, Inc.|org Booking.com, B.V.',
  'org eBay Inc.|org Amazon.com, Inc.',
  'org eBay Inc.|org Microsoft Corporation',
  'org Siemens AG|org Bosch GmbH|org Zoom.com, Inc.',
  'org Marks and Spencer plc|org Tesco plc',
  'place Paris, France|place Berlin, Germany',
  'person Smith, John|person Roe, Jane',
  'org Siemens AG|place Werner-von-Siemens-Straße 1, 80333 München',
  'place 47.3769, 8.5417|place 51.5, -0.12',
];
many.forEach((x, i) => check(`“${x}” is a list`, lists.many[i].join('|') === apart[i], lists.many[i]));
one.forEach((x, i) => check(`“${x}” is one thing`, lists.one[i].length === 1, lists.one[i]));
check(
  'a list of things of a kind that was chosen, and a list because the person said so',
  lists.told.join(' / ') ===
    'octocat|torvalds / +49 30 1234567, ext. 12 / EVER GIVEN|EVER GREEN / 10 Downing Street, London / apple|banana / 10 Downing Street|London',
  lists.told,
);
check('coordinates, links and dates are never offered as a list', lists.ask.join() === 'true,true,false,false,false', lists.ask);
check(
  'a bank account says its country and its bank, a date becomes the day of an event',
  lists.bank.label === 'DE89 3704 0044 0532 0130 00' &&
    lists.bank.facts.Country === 'Germany' &&
    lists.bank.facts['Number of the bank'] === '37040044' &&
    lists.day.facts.Date === '2020-03-05' &&
    lists.told2.label === 'Meeting in Bern' &&
    lists.told2.facts.Date === '2020-03-05',
  [lists.bank, lists.day, lists.told2],
);

const read = await p.evaluate(async () => {
  const { read, ways } = await import('./js/inv/kinds.js');
  return {
    lei: read('RVHJWBXLJ1RFUBSY1F30'),
    cik: read('CIK 0000012927'),
    port: read('8.8.8.8:443'),
    imo: read('9074729'),
    hand: read('9074729', 'topic'),
    vin: read('VIN: 1HGCM 82633 A0O4352'),
    vinWay: ways('1HGCM82633A0O4352'),
    // what only happens to have seventeen signs is no vehicle number
    // European numbers have no check character that could tell a slip, so these are only offered
    maybe: [
      'TMBJJ7NE8LOOO0002',
      'WVWZZZ1JZXW00O001',
      'WVWZZZIJZXW000001',
      'WVW ZZZ 1JZ XW 00O001',
      'wvwzzz1jzxw00o001',
      // in groups of four, five and six, of which some are letters alone
      'WVWZZZ 1JZXW00O001',
      'WVWZZ Z1JZX W00O001',
      'WVWZ ZZ1J ZXW0 0O001',
      'WVWZZZ IJZXW 000001',
      'Wvwzzz 1jzxw00o001', // a phone writes the first letter large
    ].map(ways),
    // Ford and DS: letters alone up to the year, and the zero of the maker's code is the slip
    letters: [
      'WFO AXXGCD A8R12345',
      'WFOAX XGCDA 8R12345',
      'WFOAXXGCD A8R12345',
      'WFOA XXGC BBEK 12345',
      'WFOAXX GCBBE K12345',
      'VFI UPHNKS L5012345',
      'VRIUP HNKSL 50123 45',
    ].map(x => ways(x).maybe?.label),
    groups: ['WBAVN 31O10 AZ12345', 'WBAV N31O 10AZ 12345', 'VF1R FBOO 0623 45678'].map(x => ways(x).maybe?.label),
    other: [
      'photographer12345',
      'UNITED NATIONS 2024',
      'Jennifer Lopez 1969',
      'FLIGHT NUMBER 12345',
      'GOOD MORNING 123456',
      'mariagonzalez1985',
      'JOHNBROWNSON12345',
      // addresses of seventeen signs
      'SALINA KS 67401-1234',
      'Trujillo 157B 24881',
      '1234 MAPLE AVE 90210',
      'US 50 AT SIXTY FOOT RD',
      'WFO CHEYENNE 82009',
      'SALINA TEXAS B12345',
      'KIA MOTORS OF 12345',
      'WINTER GARDEN 34787',
      'WINTER HAVEN B12345',
    ].map(x => ways(x).kinds.some(k => k === 'vehicle' || k === 'bank')),
    plates: ['18-bxp-9', '18BXP9', 'ab1234', '12 ab 34', '1-abc-23', '999-XX-9'].map(x => read(x, 'vehicle').label),
    // dates, parts and aircraft look like one, and are none without a word that says so
    noPlate: ['3-MAY-24', 'AB-12-34', '18BXP9', 'G-650-ER', '12-34-56', 'N-123-AB', 'AB-123-CD', '18-BXP-99'].map(
      x => ways(x).kinds[0] === 'vehicle',
    ),
    sure: ways('BA117'),
    name: ways('Boeing'),
    two: ways('Jane Roe'),
  };
});
check(
  'a number is known by its meaning: company, stock market office, port, ship',
  read.lei.facts.LEI === 'RVHJWBXLJ1RFUBSY1F30' &&
    read.cik.facts['SEC number'] === '12927' &&
    read.port.label === '8.8.8.8' &&
    read.port.facts.Port === '443' &&
    read.imo.label === 'IMO 9074729' &&
    read.hand.label === '9074729',
  read,
);
check(
  'a vehicle number with spaces, VIN in front or a letter O is read, and it is said what was read into it',
  read.vin.label === '1HGCM82633A004352' &&
    read.vin.facts['Typed as'] === 'VIN: 1HGCM 82633 A0O4352' &&
    read.vinWay.label === '1HGCM82633A004352' &&
    /letter O as a zero/.test(read.vinWay.note),
  [read.vin, read.vinWay],
);
check(
  'a Dutch number plate is read however it is typed, where it is said to be one',
  read.plates.join() === '18-BXP-9,18-BXP-9,AB-12-34,12-AB-34,1-ABC-23,999-XX-9',
  read.plates,
);
check('and what only looks like one is none', !read.noPlate.some(Boolean), read.noPlate);
check(
  'a European vehicle number with an O or I in it is offered as one, with what was read into it',
  read.maybe.every(
    w => !w.sure && w.kinds[0] === 'vehicle' && /^Read as [A-HJ-NPR-Z\d]{17}: the letter [IO]/.test(w.maybe?.note),
  ) &&
    read.maybe.slice(1).every(w => w.maybe.label === 'WVWZZZ1JZXW000001' && /username|org/.test(w.kinds.slice(1).join())) &&
    read.maybe[0].maybe.label === 'TMBJJ7NE8L0000002' &&
    read.groups.join() === 'WBAVN31010AZ12345,WBAVN31010AZ12345,VF1RFB00062345678' &&
    read.letters.every(x => /^(WF0|VF1|VR1)[A-Z\d]{14}$/.test(x)),
  [read.maybe, read.groups, read.letters],
);
check('other texts of seventeen signs are none', !read.other.some(Boolean), read.other);
check(
  'what a text can be looked up as: one thing when it is sure, else a choice',
  read.sure.sure &&
    read.sure.kinds.join() === 'flight' &&
    !read.name.sure &&
    read.name.kinds.join() === 'org,username,place' &&
    read.two.kinds.join() === 'person,org,place',
  read,
);

const same = [
  ['ip', '2001:4860:4860::8888', '2001:4860:4860:0:0:0:0:8888'],
  ['vehicle', '1HG CM826 33A004352', '1hgcm82633a004352'],
  ['phone', '+44 20 7946 0000', '+442079460000'],
  ['phone', '0044 20 7946 0000', '+442079460000'],
  ['person', 'José Díaz', 'jose diaz'],
  ['domain', 'münchen.de', 'xn--mnchen-3ya.de'],
  ['domain', 'www.example.org', 'example.org'],
  ['url', 'https://example.org/a/', 'http://www.example.org/a'],
  ['url', 'https://example.org/a?utm_source=x', 'https://example.org/a'],
  ['org', 'Acme Ltd', 'ACME Limited'],
  ['org', 'Acme S.A.', 'ACME SA'],
  ['org', 'Acme AG', 'Acme Aktiengesellschaft'],
  ['org', 'Acme s.r.o.', 'ACME, spol. s r.o.'],
  ['org', 'Acme S. A.', 'Acme, Société Anonyme'],
  ['org', 'Acme PLC', 'Acme Public Limited Company'],
  ['org', 'Acme Bank, N.A.', 'Acme Bank, National Association'],
  ['topic', '東京', '東京'],
];
const differ = [
  ['url', 'https://youtu.be/AbC', 'https://youtu.be/aBc'],
  ['crypto', '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2', '1bvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2'],
  ['org', 'Acme Ltd', 'Acme'],
  ['org', 'Acme AG', 'Acme Energy AG'],
  ['place', '51.5, -0.12', '51.5, 0.12'],
  ['topic', '東京', '大阪'],
];
const k = await p.evaluate(
  async ([same, differ]) => {
    const { keyOf } = await import('./js/inv/kinds.js'),
      eq = ([k, a, b]) => keyOf(k, a) === keyOf(k, b);
    return [same.map(eq), differ.map(eq)];
  },
  [same, differ],
);
same.forEach((x, i) => check('the same: ' + x.join(' / '), k[0][i]));
differ.forEach((x, i) => check('not the same: ' + x.join(' / '), !k[1][i]));

const m = await p.evaluate(async () => {
  const K = await import('./js/inv/kinds.js'),
    n = (id, kind, label) => ({ id, kind, label });
  return {
    base: ['www.shop.example.co.uk', 'example.me.uk', 'name.github.io', 'a.b.example.org'].map(K.regBase),
    // each of them stays the whole site that it is: sites below the same ending have nothing to do with each other
    whole: `education.nsw.gov.au health.vic.gov.au some.nsw.edu.au city.qld.gov.au qld.gov.au maynard.k12.ma.us some.pvt.k12.ma.us
      ci.boston.ma.us co.orange.ca.us boston.ma.us dor.state.ma.us board.on.ca cra-arc.gc.ca shop.uk.com revenue.go.ke town.kommune.no
      school.lea.sch.uk tax.service.gov.uk army.mod.uk minato.tokyo.jp comune.bologna.it mod.uk uk.com`
      .split(/\s+/)
      .filter(
        x =>
          K.regBase(x) !== x ||
          K.regBase('www.' + x) !== x ||
          (!/^(?:qld\.gov\.au|uk\.com|mod\.uk)$/.test(x) && K.regBase('a.' + x) !== x),
      ),
    // words that every object in the browser knows, where an ending belongs: nothing breaks
    odd: ['www.example.constructor', 'a.example.toString', 'example.__proto__'].map(x => {
      try {
        return K.regBase(x);
      } catch (e) {
        return e.message;
      }
    }),
    own: ['www.name.github.io', 'example.me.uk', 'github.io', 'x.y.example.org'].map(x => K.ownBase(x).name),
    site: ['linkedin.com/in/someone', 'https://www.example.org/', 'not a site', 'javascript:alert(1)'].map(x => K.siteOf(x)),
    clean: [
      K.clean('domain', 'https://user@Example.org:8080/x?y'),
      K.clean('url', 'example.org/a'),
      K.clean('url', 'example.org:8080/a'),
      K.clean('ip', '2001:DB8:0::1'),
      K.clean('account', '@u@mastodon.social'),
      K.clean('asn', 'as 12'),
    ],
    doubles: K.doubles(
      [
        n(1, 'org', 'Acme'),
        n(2, 'org', 'Acme Ltd'),
        n(3, 'person', 'John Smith'),
        n(4, 'person', 'Smith, John'),
        n(5, 'person', 'John A. Smith'),
        n(6, 'person', 'Eric Badege'),
        n(7, 'person', 'Eric Badegge'),
        n(8, 'org', 'Zeta'),
      ],
      [K.pairKey(3, 5)],
    ).map(([a, b]) => a.id + '-' + b.id),
    valid: [K.valid('ip', 'not an ip'), K.valid('ip', '::1'), K.valid('domain', 'foo'), K.valid('org', 'x')],
  };
});
check('registered part of a name', m.base.join() === 'example.co.uk,example.me.uk,github.io,example.org', m.base);
check('a school, a city or an office below a shared ending is a site of its own', !m.whole.length, m.whole);
check(
  'an ending that is also a word of the browser breaks nothing',
  m.odd.join() === 'example.constructor,example.tostring,example.__proto__',
  m.odd,
);
check('a site on shared hosting stays whole', m.own.join() === 'name.github.io,example.me.uk,github.io,example.org', m.own);
check(
  'a profile page is kept as a page',
  JSON.stringify(m.site) === JSON.stringify([['url', 'https://linkedin.com/in/someone'], ['domain', 'example.org'], null, null]),
  m.site,
);
check(
  'labels are written one way',
  m.clean.join() === 'example.org,https://example.org/a,https://example.org:8080/a,2001:db8::1,Mastodon: u@mastodon.social,AS12',
  m.clean,
);
check('possible doubles', m.doubles.sort().join() === '1-2,3-4,6-7', m.doubles);
check('exact forms are checked', m.valid.join() === 'false,true,false,true', m.valid);
check('no page errors', !errs.length, errs.join(' | '));
await br.close();
close();
done();
