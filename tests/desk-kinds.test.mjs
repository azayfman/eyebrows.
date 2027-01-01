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
const lists = await p.evaluate(async () => {
  const { pieces, read } = await import('./js/inv/kinds.js');
  return {
    many: [
      'example.org, example.com, example.net',
      'example.org; 8.8.8.8;name@example.org',
      'Germany, France, Spain',
      'https://example.org/a,https://example.org/b',
      'Siemens AG; Jane Roe',
      'example.org\t8.8.8.8',
    ].map(x => pieces(x).length),
    one: [
      '10 Downing Street, London',
      'London, United Kingdom',
      '47.3769, 8.5417',
      'Acme Holdings, Inc.',
      'Bank of America, National Association',
      'Roe, Jane',
      'https://example.org/map?at=1,2;3',
      'a meeting, a phone call, a letter',
      'March 5, 2020',
    ].map(x => pieces(x).join('|')),
    bank: read('de89370400440532013000'),
    day: read('5 March 2020'),
    told: read('2020-03-05 Meeting in Bern'),
  };
});
check('a list in one line is taken apart', lists.many.join() === '3,3,3,2,2,2', lists.many);
check('a name or an address with a comma stays whole', !lists.one.some(x => x.includes('|')), lists.one);
check(
  'a bank account says its country and its bank, a date becomes the day of an event',
  lists.bank.label === 'DE89 3704 0044 0532 0130 00' &&
    lists.bank.facts.Country === 'Germany' &&
    lists.bank.facts['Number of the bank'] === '37040044' &&
    lists.day.facts.Date === '2020-03-05' &&
    lists.told.label === 'Meeting in Bern' &&
    lists.told.facts.Date === '2020-03-05',
  lists,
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
    maybe: ['WVWZZZ1JZXW00O001', 'WVWZZZIJZXW000001', 'WVW ZZZ 1JZ XW 00O001', 'wvwzzz1jzxw00o001', 'TMBJJ7NE8LOOO0002'].map(
      ways,
    ),
    other: [
      'photographer12345',
      'UNITED NATIONS 2024',
      'Jennifer Lopez 1969',
      'FLIGHT NUMBER 12345',
      'GOOD MORNING 123456',
      'mariagonzalez1985',
      'JOHNBROWNSON12345',
    ].map(x => ways(x).kinds.includes('vehicle')),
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
  'a European vehicle number with an O or I in it is offered as one, with what was read into it',
  read.maybe.every(
    w => !w.sure && w.kinds[0] === 'vehicle' && /^Read as [A-HJ-NPR-Z\d]{17}: the letter [IO]/.test(w.maybe?.note),
  ) &&
    read.maybe.slice(0, 4).every(w => w.maybe.label === 'WVWZZZ1JZXW000001' && /username|org/.test(w.kinds.slice(1).join())) &&
    read.maybe[4].maybe.label === 'TMBJJ7NE8L0000002',
  read.maybe,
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
