// Tables and graph files brought into a case: lists from a spreadsheet, GraphML and GEXF of other programs, and what this site has
// saved itself, which comes back as it was.
import fs from 'node:fs';
import { serve, browser, context, open, checks, together, phone } from './lib.mjs';
const { check, done } = checks('desk-intake'),
  { base, close } = await serve(),
  br = await browser(),
  all = [];
const start = async (opts, hash = '#/investigate/graph') => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, hash);
    await p.waitForSelector('#view .panel', { timeout: 30000 });
    all.push([ctx, errs]);
    return p;
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  /** Chooses files the way a reader does. l: [[name, text or bytes]] */
  choose = async (p, l) => {
    const [f] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(async () => void (await import('./js/inv/caselist.js')).openPicked())]); // prettier-ignore
    await f.setFiles(l.map(([name, t]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(t) })));
  },
  graph = p =>
    G(p, G => {
      const name = i => G.node(i).label;
      return {
        nodes: G.M.c.nodes.map(({ id, kind, label, facts, by, more, note, url, lat, lon, hide, color }) => ({ id, kind, label, facts, by, more, note, url, lat, lon, hide, color })), // prettier-ignore
        links: G.M.c.edges.map(e => ({ t: `${name(e.a)} | ${e.label} | ${name(e.b)}`, c: e.c, by: e.by, facts: e.facts, note: e.note, checked: !!e.checked })), // prettier-ignore
        watched: G.M.c.targets.map(name),
        name: G.M.c.name,
        undo: G.nextUndo(),
      };
    });

const reading = async () => {
  const p = await start(),
    r = await p.evaluate(async () => {
      const I = await import('./js/inv/tables.js'),
        roles = t => {
          const rows = I.rowsOf(t);
          return [I.headsIn(rows).top, I.rolesOf(rows[0], rows.slice(1)).join()];
        };
      return {
        rows: [
          I.rowsOf('a,b\r\n"x, ""y""\nz",2\r\n\r\n'),
          I.rowsOf('sep=;\na;b\n1,5;2'),
          I.rowsOf('Name;Amount\nAcme, Ltd;1,5\nBeta, Inc;2,5\n'),
          I.rowsOf("Name\tNote\n'=x\t'-5 +y\n"),
          I.rowsOf('only\none\ncolumn'),
        ],
        roles: [
          roles('Name,Type,Country,Website\nAcme,Company,Malta,https://example.com\nBeta,Company,Italy,https://example.org'),
          roles('Source,Target,Relationship\nAcme,Beta,owns\nBeta,Gamma,owns'),
          roles('Firma;Ort;Breite;Länge\nAcme;Bern;46,95;7,44\nBeta;Zug;47,1;8,5'),
          roles('Number,Title\n1,First thing\n2,Second thing'),
          roles('Jane Roe,2001\nSam Poe,2002'),
        ],
        kinds: ['Company', 'ship', 'Organisation', 'Person', 'IP address', 'nonsense', ''].map(I.toKind),
      };
    });
  check('quotes, line breaks in cells and empty lines are read', JSON.stringify(r.rows[0]) === '[["a","b"],["x, \\"y\\"\\nz","2"]]', r.rows[0]); // prettier-ignore
  check('the sign between the cells is found', r.rows[1][1].join('|') === '1,5|2' && r.rows[2][1].join('|') === 'Acme, Ltd|1,5' && r.rows[3][0].length === 2, r.rows); // prettier-ignore
  check('the apostrophe against formulas is taken off', r.rows[3][1].join('|') === '=x|-5 +y', r.rows[3]);
  check('one column is a list', r.rows[4].length === 3 && r.rows[4][0].length === 1, r.rows[4]);
  check('a list of items is understood', r.roles[0].join() === 'true,name,kind,fact,url', r.roles[0]);
  check('so is a list of links', r.roles[1].join() === 'true,name,to,rel', r.roles[1]);
  check('and one in German with positions', r.roles[2].join() === 'true,name,fact,lat,lon', r.roles[2]);
  check('a number is not the name', r.roles[3].join() === 'true,fact,name', r.roles[3]);
  check('a list without headings has none', r.roles[4].join() === 'false,name,fact', r.roles[4]);
  check('kinds are known by other words too', r.kinds.join() === 'org,vessel,org,person,ip,,', r.kinds);
};
/* Nothing of a list is lost without a word: rows of one name, long lists, lists without headings. */
const whole = async () => {
  const p = await start(),
    r = await p.evaluate(async () => {
      await import('./js/inv/kinds.js').then(K => K.learnPlaces(20000)); // the window for lists does this too
      const I = await import('./js/inv/tables.js'),
        F = await import('./js/inv/files.js'),
        G = await import('./js/inv/model.js'),
        /** What comes of a table, with the columns as they are guessed, or as roles says. */
        of = (t, roles) => {
          const rows = I.rowsOf(t),
            { top, sure } = I.headsIn(rows),
            wide = Math.max(...rows.slice(0, 50).map(r => r.length)),
            heads = Array.from({ length: wide }, (_, i) => (top && rows[0][i]) || ''),
            body = top ? rows.slice(1) : rows,
            l = roles || I.rolesOf(heads, body),
            { c, skipped, many, over } = I.graphOf(body, heads, l, { name: 'x.csv' }),
            name = i => c.nodes.find(n => n.id === i).label;
          return {
            top,
            sure,
            roles: l.join(),
            skipped,
            many,
            over,
            items: c.nodes.length,
            nodes: c.nodes.slice(0, 9).map(n => [n.kind, n.label, n.facts, n.lat, n.lon, n.url || '']),
            links: c.edges.length,
            edges: c.edges.slice(0, 9).map(e => [name(e.a), e.label, name(e.b), e.facts || {}]),
          };
        },
        firms =
          'Company,Country,Director,Appointed\nAcme Ltd,Malta,Jane Roe,2001\nAcme Ltd,Malta,Sam Poe,2004\nAcme Ltd,Malta,Ann Lee,2009',
        facts = { 'Source page (https://example.org/a)': 'https://example.org/b', Seen: '1, 2 (2020-01-01 10:30); 3, 4 (2020-02-01 11:30)', Text: 'one\ntwo: three; four: five' }, // prettier-ignore
        out = { name: '', nodes: [{ id: 'a', kind: 'org', label: 'Acme', facts, by: 'You', x: 0, y: 0 }, { id: 'b', kind: 'org', label: 'Beta', facts: {}, by: 'You', x: 0, y: 0 }], edges: [{ id: 'e', a: 'a', b: 'b', label: 'owns', c: 3, by: 'You', facts, note: 'n: 1; m: 2' }], targets: [] }, // prettier-ignore
        text = F.linkRows(out)[1][5],
        gexf = new DOMParser().parseFromString(F.gexf(out), 'application/xml');
      return {
        firms: of(firms),
        details: of(firms, ['name', 'fact', 'fact', 'fact']),
        names: of('Jane Roe\nSam Poe\nAnn Lee\nTom Fox'),
        towns: of('Siemens AG,Munich\nBMW AG,Munich'),
        kinds: of('Siemens AG,Company\nJane Roe,Person'),
        roles: of('Jane Roe,Director\nSam Poe,Owner'),
        either: of('Target,Minneapolis\nWalmart,Bentonville'),
        lands: of('Suriname\nMalta'),
        headed: of('Name\nJane Roe\nSam Poe'),
        born: of('Name,Date of birth,City\nJohn Smith,05/02/1961,Leeds\nJohn Smith,11/09/1984,York'),
        numbers: of('Company,Company no.,City\nAcme Ltd,0123,Leeds\nAcme Ltd,456,York\nAcme Ltd,123,Hull'),
        // things of one name that are told apart stay so, also when the list names an employer, an owner or a director
        jobs: of('Name,Born,Employer\nJane Roe,1975,Acme Ltd\nJane Roe,1961,Kite Ltd'),
        dob: of('person_name,date_of_birth,City,Company\nJane Roe,1975-02-03,Leeds,Acme Ltd\nJane Roe,1961-05-05,York,Kite Ltd'),
        owned: of('Vessel,IMO number,Owner\nEver Given,9811000,Acme Ltd\nEver Given,9074729,Kite Ltd'),
        named: of('Name,IMO,Flag,Owner\nEver Given,IMO 9811000,Panama,Acme Ltd\nEver Given,9811000,Malta,Kite Ltd'),
        number: of('Company,Company number\nKite Ltd,01234567\nKite Ltd,07654321'),
        board: of('CompanyName,CompanyNumber,Country,Director,Born\nKite Ltd,1,Malta,Jane Roe,1975\nKite Ltd,2,Italy,Jane Roe,1961\nKite Ltd,2,Italy,Sam Poe,1950'), // prettier-ignore
        theirs: of('Person,Employer,LEI\nJane Roe,Acme Ltd,5493001KJTIIGC8Y1R12\nSam Poe,Acme Ltd,5493001KJTIIGC8Y1R13'),
        manager: of('Name,Born,Manager\nJane Roe,1975,Sam Poe\nJane Roe,1961,Tom Fox'),
        towns2: of('Place,Lat,Lon,State,Owner\nSpringfield,39.8,-89.6,Illinois,Acme Ltd\nSpringfield,42.1,-72.6,Massachusetts,Kite Ltd'), // prettier-ignore
        ship: of('Ship,Lat,Lon,Date\nEver Given,30,32.5,2021-03-23\nEver Given,31,32.6,2021-03-29\nEver Given,n/a,,2021-04-01'),
        paid: of('Source,Target,Amount,Date\nAcme,Beta,5,2020-01-01\nAcme,Beta,7,2020-02-01\nBeta,,9,2020-03-01'),
        same: of('Name,Phone,Phone,Page\nAcme,1,2,acme\nAcme,3,4,acme'),
        job: of('Person,Company,Role,Since\nJane Roe,Acme,Director,2001\nJane Roe,Beta,Owner,2003'),
        // all other numbers that the app knows, and words in brackets behind a heading
        wiki: of('Company,Wikidata number,Owner\nKite Ltd,Q1001,Acme Ltd\nKite Ltd,Q2002,Beta Ltd'),
        year: of('Name,Born (year),Employer\nJane Roe,1975,Acme Ltd\nJane Roe,1961,Kite Ltd'),
        bracket: of('Name,Date of Birth (DOB),Born (place)\nJane Roe,1975-02-03,Leeds\nJane Roe,1961-05-05,York'),
        // cars, aircraft, places and events of one name
        planes: of(
          'Aircraft,Registration,Operator\nBoeing 737,LN-ABC,Acme Ltd\nBoeing 737,LN-XYZ,Kite Ltd\nBoeing 737,LN-ABC,Beta Ltd',
        ),
        tails: of('Aircraft,Tail number,Owner\nBoeing 737,N1,Acme Ltd\nBoeing 737,N2,Kite Ltd'),
        cars: of('Vehicle,VIN,Owner\nFord Focus,WF0AXXWPMA1234567,Acme Ltd\nFord Focus,WF0AXXWPMA7654321,Kite Ltd'),
        plates: of('Vehicle,Registration,Owner\nFord Focus,AB12 CDE,Acme Ltd\nFord Focus,XY34 ZZZ,Kite Ltd'),
        houses: of('Building,Address,Owner\nWarehouse,1 Main Street,Acme Ltd\nWarehouse,5 High Street,Kite Ltd\nWarehouse,1 Main Street,Beta Ltd'), // prettier-ignore
        streets: of('Place,City,Owner\nMain Street,Boston,Acme Ltd\nMain Street,Paris,Kite Ltd'),
        fairs: of('Event,City,Organisation\nSpring fair,Oslo,Acme Ltd\nSpring fair,Oslo,Beta Ltd\nSpring fair,Rome,Kite Ltd'),
        offices: of('Company,City,Owner\nKite Ltd,Oslo,Acme Ltd\nKite Ltd,Rome,Beta Ltd'),
        // what tells two things apart, and what does not
        apart: Object.fromEntries(
          Object.entries({
            two: {
              house: 'Building,Address,Owner\nWarehouse,1 Main Street,Acme Ltd\nWarehouse,11 Main Street,Kite Ltd',
              oak: 'Building,Address,Owner\nWarehouse,"1 Main Street, Springfield",Acme Ltd\nWarehouse,"1 Oak Street, Springfield",Kite Ltd',
              york: 'Place,City,Owner\nMain Street,York,Acme Ltd\nMain Street,New York,Kite Ltd',
              niger: 'Place,Country,Owner\nCentral Station,Niger,Acme Ltd\nCentral Station,Nigeria,Kite Ltd',
              zip: 'Building,Postcode,Owner\nTown hall,1010,Acme Ltd\nTown hall,10100,Kite Ltd',
              sis: 'Person,LittleSis number,Employer\nJane Roe,13,Acme Ltd\nJane Roe,44,Beta Ltd',
              sisId: 'Person,LittleSis ID,Employer\nJane Roe,13,Acme Ltd\nJane Roe,44,Beta Ltd',
              qid: 'Name,QID,Employer\nJane Roe,Q1001,Acme Ltd\nJane Roe,Q2002,Beta Ltd',
              cik: 'Company,CIK,Owner\nKite Ltd,1001,Acme Ltd\nKite Ltd,2002,Beta Ltd',
              record: 'Name,Record ID,Employer\nJane Roe,R1,Acme Ltd\nJane Roe,R2,Beta Ltd',
              born: 'Name,Year born,Employer\nJane Roe,1975,Acme Ltd\nJane Roe,1961,Kite Ltd',
              dob: 'Name,Date of birth [yyyy-mm-dd],Employer\nJane Roe,1975-01-02,Acme Ltd\nJane Roe,1961-02-03,Kite Ltd',
              either: 'Name,DOB / Year of birth,Employer\nJane Roe,1975,Acme Ltd\nJane Roe,1961,Kite Ltd',
              serial: 'Item,Serial number,Owner\nDrone DJI,SN1,Acme Ltd\nDrone DJI,SN2,Kite Ltd',
              ...Object.fromEntries(
                [
                  // one street in two towns, states and countries
                  '1 Main Street, York|1 Main Street, Leeds',
                  '1 Main Street York|1 Main Street Leeds',
                  'Main Street, York, UK|Main Street, Leeds, UK',
                  'Town Hall, York|Town Hall, Leeds',
                  '1 Main St, Springfield, IL 62701|1 Main St, Springfield, MA 01103',
                  '1 Main St, Portland, Oregon|1 Main St, Portland, Maine',
                  '1 Main St, London, Ontario|1 Main St, London, UK',
                  '1 Main St, York, North Yorkshire|1 Main St, Leeds, North Yorkshire',
                  'Hauptstraße 5, 10115 Berlin|Hauptstr. 5, 80331 München',
                  'Hauptstraße 5, 10115 Berlin|Hauptstraße 5, 13127 Berlin',
                  '10 rue de Rivoli, Paris|10 rue de Rivoli, Lyon',
                  // two streets that sound alike, two sides of one and two parts of a house
                  '1 Park Street|1 Park Avenue',
                  '12 King Street|12 King William Street',
                  '5 Hill Street|5 Court Street',
                  '5 N Main St|5 S Main St',
                  'Unit 5, 12 Dock Road|Unit 6, 12 Dock Road',
                  'Hall 1|Hall 2',
                ].map(x => [x, `Building,Address,Owner\nWarehouse,"${x.replace('|', '",Acme Ltd\nWarehouse,"')}",Kite Ltd`]),
              ),
              states: 'Place,City,Owner\nTown hall,"Springfield, IL",Acme Ltd\nTown hall,"Springfield, MA",Kite Ltd',
              maine: 'Place,City,Owner\nTown hall,"Portland, Oregon",Acme Ltd\nTown hall,"Portland, Maine",Kite Ltd',
              beside: 'Place,Address,City,Owner\nTown hall,1 Main Street,York,Acme Ltd\nTown hall,1 Main Street,Leeds,Kite Ltd',
              meetings:
                'Event,Address,Organisation\nBoard meeting,"Town Hall, York",Acme Ltd\nBoard meeting,"Town Hall, Leeds",Kite Ltd',
              third:
                'Building,Address,Owner\nWarehouse,"1 Main Street",Acme Ltd\nWarehouse,"1 Main Street, York",Kite Ltd\nWarehouse,"1 Main Street, Leeds",Beta Ltd',
              ...Object.fromEntries(
                [
                  'City|Valence|Valencia',
                  'City|Miami|Miami Beach',
                  'Postcode|N1|N16 5AA',
                  'Region|North|North East',
                  'Ville|Lyon|Paris',
                  'Location|York|Leeds',
                  'Street address|1 Main Street, York|1 Main Street, Leeds',
                  'Bundesland|Bayern|Hessen',
                  'Floor|5|6',
                ].map(x => {
                  const [k, a, b] = x.split('|');
                  return [x, `Building,${k},Owner\nWarehouse,"${a}",Acme Ltd\nWarehouse,"${b}",Kite Ltd`];
                }),
              ),
              houseNo:
                'Building,Street,House number,City,Owner\nWarehouse,Main Street,5,York,Acme Ltd\nWarehouse,Main Street,7,York,Kite Ltd',
              nr: 'Building,Straße,Nr.,Ort,Owner\nLager,Hauptstraße,5,Köln,Acme Ltd\nLager,Hauptstraße,7,Köln,Kite Ltd',
              zips: 'Building,Postcode,City,Owner\nWarehouse,1000,Brussels,Acme Ltd\nWarehouse,1000,Sofia,Kite Ltd',
              siren: 'Company,SIREN,Owner\nKite SAS,123456789,Acme Ltd\nKite SAS,987654321,Beta Ltd',
              nacido: 'Name,Fecha de nacimiento,Employer\nJuan Perez,1975-01-02,Acme Ltd\nJuan Perez,1961-02-03,Beta Ltd',
            },
            one: {
              rows: 'Serial number,Company,Owner\n1,Kite Ltd,Acme Ltd\n2,Kite Ltd,Beta Ltd\n3,Other Ltd,Beta Ltd',
              records: 'Record number,Name,Phone\n1,Jane Roe,123\n2,Jane Roe,456',
              payments: 'Company,Recipient,Serial number,Amount\nKite Ltd,Acme Ltd,812,100\nKite Ltd,Beta Ltd,977,200',
              flags: 'Vessel,Registration,Owner\nEbano,Panama,Acme Ltd\nEbano,Malta,Beta Ltd',
              usa: 'Place,Country,Owner\nMain Street,USA,Acme Ltd\nMain Street,United States,Beta Ltd',
              state: 'Place,State,Owner\nBoston,MA,Acme Ltd\nBoston,Massachusetts,Beta Ltd',
              umlaut: 'Place,City,Owner\nHauptbahnhof,München,Acme Ltd\nHauptbahnhof,Munchen,Beta Ltd',
              city: 'Place,City,Owner\nMain Street,New York,Acme Ltd\nMain Street,New York City,Kite Ltd',
              street: 'Building,Address,Owner\nRathaus,Hauptstr. 5,Acme Ltd\nRathaus,Hauptstraße 5,Beta Ltd',
              more: 'Place,Address,Owner\nTown hall,1 Main St.,Acme Ltd\nTown hall,"1 Main Street, Oslo, Norway",Beta Ltd',
              ...Object.fromEntries(
                [
                  'Address|350 Fifth Avenue, New York, NY 10118|350 5th Ave, Suite 300, New York, USA',
                  'Address|350 Fifth Ave, Manhattan, New York|350 5th Avenue, New York City',
                  'Address|10 Downing St, London SW1A 2AA|10 Downing Street, Westminster, London, SW1A2AA, England',
                  'Address|Reuters Building, 30 South Colonnade, London|30 The South Colonnade, London',
                  'Address|Bahnhof Str. 5, Zürich|Bahnhofstrasse 5, 8001 Zurich, Switzerland',
                  'Address|5 St. James St, Boston, MA|5 Saint James Street, Boston, Massachusetts',
                  'Address|1 Main St, Perth, WA|1 Main Street, Perth, Australia',
                  'Address|Unter den Linden 1, Berlin, DE|Unter den Linden 1, 10117 Berlin, Germany',
                  'Address|One Microsoft Way, Redmond|1 Microsoft Way, Redmond, WA 98052',
                  'Country|US|United States',
                  'Country|DE|Deutschland',
                  'Country|Italy|Italien',
                  'Country|CHE|Switzerland',
                  'Country|Ivory Coast|Côte d’Ivoire',
                  'Country|Korea, South|South Korea',
                  'State|Bavaria|Bayern',
                  'City|Brooklyn, New York|New York',
                  'City|NYC|New York',
                  'City|St. Louis|Saint Louis',
                  'City|Greater London|London',
                  'City|Köln|Cologne',
                  'Postcode|SW1A 2AA|SW1A2AA',
                ].map(x => {
                  const [k, a, b] = x.split('|');
                  return [x, `Building,${k},Owner\nWarehouse,"${a}",Acme Ltd\nWarehouse,"${b}",Kite Ltd`];
                }),
              ),
              // a number of the row
              recordId: 'Record ID,Company,Owner,Stake\nR-1001,Kite Ltd,Acme Ltd,10%\nR-1002,Kite Ltd,Beta Ltd,20%',
              recordNo: 'Record no.,Name,Phone\n451,Jane Roe,123\n457,Jane Roe,456',
              visits: 'Name,Registration ID,Event\nJane Roe,E-101,Spring fair\nJane Roe,E-205,Autumn fair',
            },
          }).map(([k, l]) => [
            k,
            Object.entries(l).map(([n, t]) => [n, of(t).nodes.filter((x, _, [f]) => x[1] === f[1]).length]),
          ]),
        ),
        // a list that is brought in twice, or after another one
        twice: Object.fromEntries(
          Object.entries({
            fairs: Array(2).fill('Event,City,Organisation,Visitors\nSpring fair,Oslo,Acme Ltd,\nSpring fair,Rome,Kite Ltd,500'),
            houses: [
              'Building,Address,Owner\nWarehouse,1 Main Street,Acme Ltd\nWarehouse,5 High Street,Kite Ltd',
              'Building,Address,Owner\nWarehouse,5 High Street,Kite Ltd',
            ],
            vans: [
              'Vehicle,Plate,Owner\nWhite van,AB12 CDE,Acme Ltd\nWhite van,XY99 ZZZ,Kite Ltd',
              'Vehicle,Plate,Owner\nWhite van,unknown,Orion Ltd',
            ],
            third: [
              'Vessel,IMO,Owner\nAlma,9321483,Acme Ltd\nAlma,9440912,Kite Ltd\nAlma,unknown,Orion Ltd',
              'Vessel,IMO,Owner\nAlma,9455002,Vela Ltd',
            ],
            ships: ['Vessel,IMO,Owner\nAlma,unknown,Orion Ltd', 'Vessel,IMO,Owner\nAlma,9321483,Acme Ltd\nAlma,9440912,Kite Ltd'],
          }).map(([k, l]) => {
            const c = G.tidied({ name: 't' });
            for (const t of l) {
              const rows = I.rowsOf(t),
                body = rows.slice(1),
                g = I.graphOf(body, rows[0], I.rolesOf(rows[0], body), { name: 'x.csv' });
              G.within(c, () => G.pour(G.tidied(g.c)));
            }
            const where = i => c.nodes.find(n => n.id === i);
            return [k, c.edges.map(e => `${Object.values(where(e.a).facts)[0]}: ${where(e.b).label}`)];
          }),
        ),
        // what numbers, rooms and the place in a list make of its things: [how many of the first name, its details]
        made: Object.fromEntries(
          Object.entries({
            first: 'No.,Company,Director\n1,Orion Ltd,Jane Roe\n2,Kite Ltd,John Doe',
            courts: 'Firma,HRB,Amtsgericht\nAcme GmbH,HRB 1234,Köln\nKite GmbH,HRB 1234,Bonn',
            employer: 'Contact,EIN,City\nAnn Lee,12-3456789,Dayton\nBob Ray,12-3456789,Dayton',
            buildings: 'Building,EIN\nDepot,12-3456789\nWarehouse,12-3456789',
            staff:
              'Name,EIN,City\nBegona Vidal,12-3456789,Dayton\nOluwaseun Ade,12-3456789,Dayton\nTamsin Thwaite,12-3456789,Dayton',
            crew: 'Name,Company number\nHeike Braun,123\nTorsten Vogt,456\nSilke Hahn,789',
            firms:
              'Name,EIN\nBlue Harbor Trading,12-3456789\nWells Fargo,98-7654321\nWells Fargo Bank,98-7654321\nApple,45-1234567',
            noNumber: 'Company,SIREN\nAcme Bolts,n/a\nKite Logistics,N/A\nRocket Lab,pending 2024\nApple,0\nSiemens AG,unknown',
            noShip: 'Ship,IMO number\nEver Given,unknown\nMaersk Alabama,unknown\nNordic Star,0000000',
            plates: 'Vehicle,Number plate\nFord Focus,BADGER\nFord Focus ST,BADGER\nVW Golf,not known\nAudi A4,not known',
            arrests: 'Event,Location,Number,Source\nArrests,Kyiv,12,Police\nArrests,Kyiv,15,Court',
            phones: 'Place,Address,Number,Contact\nDepot,1 Mill Lane,+44 7700 900123,Ann Lee',
            houses: 'Building,Straße,Nr.,Eigentümer\nLager,Hauptstraße,5,Acme GmbH\nLager,Hauptstraße,7,Kite GmbH',
            hotel: 'Place,Room,Guest\nGrand Hotel,101,Ann Lee\nGrand Hotel,202,Bob Ray',
            tower: 'Building,Address,Floor,Tenant\nAsh Tower,1 Ash Road,1,Acme Ltd\nAsh Tower,1 Ash Road,2,Kite Ltd',
            flats: 'Place,Address,Flat,Tenant\nFlat,1 Ash Road,1,Ann Lee\nFlat,1 Ash Road,2,Bob Ray',
            tripoli:
              'Building,Address,Owner\nDepot,"Tripoli, Libya",Acme Ltd\nDepot,Tripoli,Kite Ltd\nDepot,"Tripoli, Lebanon",Rose Ltd',
            eiffel: 'Place,Location,Visited by\nEiffel Tower,Paris,Ann Lee\nEiffel Tower,France,Cy Fox',
            // a number that is not known yet stands first
            alma: 'Vessel,IMO,Flag\nAlma,unknown,Malta\nAlma,9321483,Malta\nAlma,9440912,Panama',
            vans: 'Vehicle,Plate\nWhite van,n/a\nWhite van,KI-AB 123\nWhite van,HH-XY 9',
            trades:
              'Name,Company number\nSmith Plumbing,101\nFord Motor,102\nAllen Overy,103\nBaker Tilly,104\nMorgan Stanley,105\nGreen Farms,106',
            sells: 'Supplier,EIN\nHugo Boss,12-3456789\nJohn Lewis,98-7654321\nAnn Summers,45-1234567',
            hired: 'Contractor,EIN,Town\nHeike Braun,47-1029384,Ulm\nTorsten Vogt,47-1029384,Ulm\nSilke Hahn,47-1029384,Kiel',
            hiredAlone:
              'Contractor,EIN,Town\nHeike Braun,47-1029384,Ulm\nTorsten Vogt,47-1029385,Ulm\nSilke Hahn,47-1029386,Kiel',
            turned:
              'Name,EIN,Town\n"Kranz, Detlef",47-1029384,Ulm\n"Moll, Hedwig",47-1029384,Ulm\n"Thackray, Oswin",47-1029384,Kiel',
            han: 'Name,Company number\n王小明,04820011\n李华,04820011\n张伟,04820011',
            twoStaff: 'Name,EIN\nKa Wai Law,47-1029384\nSiu Ming Law,47-1029384',
            renamed: 'Name,LEI\nTwitter,213800D1EI4B9WTWWD28\nX Corp,213800D1EI4B9WTWWD28',
            renamedToo: 'Company,Company number\nFacebook,07654321\nMeta Platforms,07654321',
            branches:
              'Organisation,EIN\nAid Foundation Leeds,52-1122334\nAid Foundation Hull,52-1122334\nHelping Hands Association,52-1122334',
            fireDept:
              'Organisation,EIN,City\nCity of Halden,61-4455667,Halden\nCity of Halden Fire Department,61-4455667,Leeds\nRowan Freight Ltd,61-4455668,Hull\nRowan Freight,61-4455668,Hull',
            rareNames:
              'Contractor,EIN,Paid\nMilica Jankovic,52-1122330,1\nRahel Tesfaye,52-1122331,1\nNorthern Lights,52-1122332,1\nKestrel Retail Ltd,52-1122333,1',
            oldName: 'Supplier,LEI\nFacebook,213800D1EI4B9WTWWD28\nMeta Platforms,213800D1EI4B9WTWWD28',
            hiredMixed: 'Contractor,EIN\nPriya Nair,52-1122330\nHeike Braun,52-1122331\nKestrel Retail Ltd,52-1122332',
            polish: 'Vehicle,Plate,Seen at\nWhite van,AB12 CDE,Leeds\nWhite van,Polish plates,York\nWhite van,unknown,Selsey',
            audit: 'Company,EIN,Town\nKite Ltd,52-1122334,Leeds\nKite Ltd,see audit report,York',
            twoMmsi: 'Vessel,IMO,MMSI,Flag\nAlma,9321483,244870001,Malta\nAlma,9321483,244870002,Togo\nAlma,,,Chile',
            schools: 'School,EIN\nLincoln School,52-1122334\nRiverside Academy,52-1122334',
            austin:
              'Event,Location,Date\nStorm,Austin,2026-05-04\nStorm,Texas,2026-05-04\nStorm,Kinshasa,2026-05-05\nStorm,DR Congo,2026-05-05\nStorm,Simferopol,2026-05-06\nStorm,Crimea,2026-05-06',
            bank: 'Company,EIN\nWells Fargo,47-1029384\nWells Fargo Bank,47-1029384',
            ships: 'Vessel,IMO,Flag\nAlma,9321483,Malta\nAlma,9440912,Panama\nAlma,unknown,Togo\nAlma,,Chile',
            oneShip: 'Vessel,IMO,Flag\nAlma,unknown,Togo\nAlma,9321483,Malta',
            noPlate: 'Vehicle,Plate\nVan one,not visible\nVan two,not visible\nVan three,sin placa\nVan four,sin placa',
            since: 'Company,EIN\nAcme Ltd,pending since 12.05.2024\nKite Ltd,pending since 12.05.2024',
            cnTower: 'Place,Location\nCN Tower,Toronto\nCN Tower,Ontario\nCN Tower,Canada',
            pentagon: 'Place,Location\nPentagon,Arlington\nPentagon,Virginia\nPentagon,"Washington, DC"',
            heathrow: 'Place,Location\nHeathrow Airport,London\nHeathrow Airport,Hillingdon\nHeathrow Airport,West London',
            ownVillages: 'Place,Location\nCheckpoint,Hamburg\nCheckpoint,Novolypivka\nCheckpoint,Staroozerne\nCheckpoint,Odesa',
            gas: 'Event,Location,Date\nGas explosion,Kassel,2026-05-04\nGas explosion,Germany,2026-05-04\nGas explosion,Lyon,2026-05-04',
            tanks: 'Place,Street,Number,Type\nBase,Camp Road,12,tanks\nBase,Camp Road,40,trucks',
            crew2: 'Name,EIN\n王小明,12-3456789\nHeike Braun,12-3456789\nTorsten Vogt,12-3456789\nمحمد علي,12-3456789',
            villages: 'Place,Location,Date\nCheckpoint,Dolynske,1\nCheckpoint,Novosilka,2\nCheckpoint,Verkhivtsi,3',
            rooms: 'Building,Address,Room,Tenant\nTown Hall,1 Ash Road,1,Acme Ltd\nTown Hall,1 Ash Road,2,Kite Ltd',
            line2:
              'Building,Address line 1,Address line 2,Owner\nDepot,12 Mill Lane,Mill House,Acme Ltd\nDepot,12 Mill Lane,Derbyshire,Kite Ltd\nStore,9 Ash Road,Unit 1,Acme Ltd\nStore,9 Ash Road,Unit 2,Kite Ltd',
            counted: 'Event,Address,Number\nProtest,Main Square,200\nProtest,Main Square,250',
            hull: 'Building,Address,Owner\nDepot,"4 Dock Road, Hull",Acme Ltd\nDepot,"4 Dock Road, Kingston upon Hull",Kite Ltd',
          }).map(([k, t]) => {
            const g = of(t);
            return [k, [g.items, g.nodes.filter((x, _, [f]) => x[1] === f[1]).length, g.nodes[0], g.nodes.map(x => x[0]).join()]];
          }),
        ),
        // two columns about one thing: no name may be lost
        owner2: of('Company,Owner name,Owner,Amount\nKite Ltd,Acme Ltd,,5\nKite Ltd,,Jane Roe,7'),
        place2: of('Person,Position,Latitude,Longitude\nJane Roe,Director,,\nJane Roe,,59.9,10.7\nJane Roe,,48.8,2.3'),
        quote: I.rowsOf('a,"b\nc,d\n"e",f'),
        mac: I.rowsOf('a,b\rc,d\re,f'),
        long: of('Source,Target\n' + Array.from({ length: 15000 }, (_, i) => `Firm ${i % 300} Ltd,Shop ${(i % 300) + Math.floor(i / 300) * 13} Ltd`).join('\n')), // prettier-ignore
        over: of('Name\n' + Array.from({ length: 15000 }, (_, i) => `Firm ${i} Ltd`).join('\n')),
        again: [F.detailsIn(text, '; '), { ...facts, Note: 'n: 1; m: 2' }, F.detailsIn(gexf.querySelector('node attvalue[for="2"]').getAttribute('value'), '\n'), facts], // prettier-ignore
        old: F.detailsIn('Founded: 2009; Country: Malta; and Italy', '; '),
      };
    }),
    is = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check('three directors of one company are three people, each with the date beside them', r.firms.items === 4 && r.firms.many === 1 && is(r.firms.edges, [['Acme Ltd', 'Director', 'Jane Roe', { Appointed: '2001' }], ['Acme Ltd', 'Director', 'Sam Poe', { Appointed: '2004' }], ['Acme Ltd', 'Director', 'Ann Lee', { Appointed: '2009' }]]) && r.firms.nodes[0][2].Country === 'Malta', r.firms); // prettier-ignore
  check('as details of the company all three stay too', is(r.details.nodes.map(n => n[2]), [{ Country: 'Malta', Director: 'Jane Roe (Appointed 2001); Sam Poe (Appointed 2004); Ann Lee (Appointed 2009)' }]), r.details); // prettier-ignore
  check('the first line of a plain list is not taken for a heading', r.names.items === 4 && r.towns.items === 2 && r.kinds.items === 2 && r.roles.items === 2 && r.lands.items === 2, r); // prettier-ignore
  check(
    'when it could be one, it stays and the reader is asked',
    r.either.items === 2 && !r.either.top && !r.either.sure,
    r.either,
  );
  check('a real heading is known', r.headed.top && r.headed.sure && r.headed.items === 2, r.headed);
  check('people of one name born in other years stay two', r.born.items === 2 && is(r.born.nodes.map(n => n[2].Born), ['05/02/1961', '11/09/1984']), r.born); // prettier-ignore
  check(
    'so do companies with other numbers',
    r.numbers.items === 2 &&
      is(
        r.numbers.nodes.map(n => n[2]),
        [
          { 'Company number': '0123', City: 'Leeds; Hull' },
          { 'Company number': '456', City: 'York' },
        ],
      ),
    r.numbers,
  );
  const facts = x => x.nodes.map(n => [n[0], n[1], n[2]]),
    firms2 = [['org', 'Acme Ltd', {}], ['org', 'Kite Ltd', {}]], // prettier-ignore
    mix = (a, b) => [a, firms2[0], b, firms2[1]];
  check('two people of one name with other employers stay two', r.jobs.many === 0 && is(facts(r.jobs), mix(['person', 'Jane Roe', { Born: '1975' }], ['person', 'Jane Roe', { Born: '1961' }])), r.jobs); // prettier-ignore
  check('also with headings that a program has written, and each keeps its town', is(facts(r.dob), mix(['person', 'Jane Roe', { Born: '1975-02-03', City: 'Leeds' }], ['person', 'Jane Roe', { Born: '1961-05-05', City: 'York' }])), r.dob); // prettier-ignore
  check('two ships of one name with other numbers and owners stay two', is(facts(r.owned), mix(['vessel', 'Ever Given', { 'IMO number': '9811000' }], ['vessel', 'Ever Given', { 'IMO number': '9074729' }])), r.owned); // prettier-ignore
  check('one ship with two owners is one', r.named.items === 3 && r.named.nodes[0][0] === 'vessel' && r.named.nodes[0][2].Flag === 'Panama (Owner Acme Ltd); Malta (Owner Kite Ltd)', r.named); // prettier-ignore
  check('the column “Company number” keeps its name and tells two companies apart', is(facts(r.number), [['org', 'Kite Ltd', { 'Company number': '01234567' }], ['org', 'Kite Ltd', { 'Company number': '07654321' }]]), r.number); // prettier-ignore
  check('companies and their directors are told apart in one list', r.board.items === 5 && r.board.links === 3 && is(facts(r.board).map(n => Object.values(n[2]).join()), ['1,Malta', '1975', '2,Italy', '1961', '1950']), r.board); // prettier-ignore
  const two = (x, k) => x.items === 4 && x.links === 2 && x.top && new Set([x.nodes[0], x.nodes[2]].map(n => n[2][k])).size === 2;
  check('every number that tells two companies apart belongs to them, also beside an owner', two(r.wiki, 'Wikidata number'), r.wiki); // prettier-ignore
  check('“Born (year)” and “Date of Birth (DOB)” say when somebody was born, “Born (place)” does not', two(r.year, 'Born') && r.bracket.items === 2 && r.bracket.nodes[0][2]['Born (place)'] === 'Leeds', [r.year, r.bracket]); // prettier-ignore
  check('two aircraft of one model stay two, and one with two operators is one', r.planes.items === 5 && r.planes.links === 3 && is(r.planes.nodes.filter(n => n[0] === 'aircraft').map(n => n[2].Registration), ['LN-ABC', 'LN-XYZ']) && two(r.tails, 'Tail number'), [r.planes, r.tails]); // prettier-ignore
  check('so do two cars', two(r.cars, 'VIN') && two(r.plates, 'Registration') && r.cars.nodes[0][0] === 'vehicle', [r.cars, r.plates]); // prettier-ignore
  check('two houses, streets or fairs of one name in different places stay two', r.houses.items === 5 && r.houses.links === 3 && two(r.streets, 'City') && r.fairs.nodes.filter(n => n[0] === 'event').length === 2, [r.houses, r.streets, r.fairs]); // prettier-ignore
  check('but a company with two offices is one', r.offices.items === 3 && r.offices.links === 2, r.offices);
  check('of two columns about the owner none is lost', /Jane Roe/.test(JSON.stringify(r.owner2)) && /Acme Ltd/.test(JSON.stringify(r.owner2)), r.owner2); // prettier-ignore
  check('nor is a position in a company beside one on the map', /Director/.test(JSON.stringify(r.place2)) && /48\.8/.test(JSON.stringify(r.place2)), r.place2); // prettier-ignore
  check('a number that only companies have goes to the company', is(facts(r.theirs).map(n => [n[0], Object.keys(n[2]).join()]), [['person', ''], ['org', 'LEI'], ['person', ''], ['org', 'LEI']]), r.theirs); // prettier-ignore
  check('the year of birth beside a manager is that of the one in the list', r.manager.items === 4 && r.manager.nodes[0][2].Born === '1975' && r.manager.nodes[2][2].Born === '1961', r.manager); // prettier-ignore
  for (const [k, want] of [
    ['two', 2],
    ['one', 1],
  ])
    for (const [n, m] of r.apart[k])
      check(`rows of one name are ${want === 2 ? 'two things' : 'one thing'}: ${n}`, m === want, m);
  check(
    'a list that is brought in twice crosses nothing',
    is(r.twice.fairs, ['Oslo: Acme Ltd', 'Rome: Kite Ltd']),
    r.twice.fairs,
  );
  /* Two places of one name in a list: “2|…|…” are two addresses, and “1|…|…” is one that is written in two ways. */
  const pairs = fs.readFileSync(new URL('addresses.txt', import.meta.url), 'utf8').trim().split('\n').map(l => l.split('|')); // prettier-ignore
  const wrong = await p.evaluate(async pairs => {
    const { spotOf } = await import('./js/inv/spots.js'),
      at = v => ({ kind: 'place', facts: { Address: v } }),
      one = (a, b) => !Array.isArray(spotOf(at(a), at(b)));
    return pairs.filter(([n, a, b]) => one(a, b) !== (n === '1') || one(b, a) !== (n === '1')).map(x => x.join(' | '));
  }, pairs);
  check('two addresses are two places, also when they look alike', !wrong.some(x => x[0] === '2'), wrong);
  check('and one address in two spellings is one', !wrong.length, wrong);
  check('and one with only the second house finds that one', is(r.twice.houses, ['1 Main Street: Acme Ltd', '5 High Street: Kite Ltd']), r.twice.houses); // prettier-ignore
  check('two places of one name stay two, each with its state', r.towns2.items === 4 && r.towns2.nodes[0][2].State === 'Illinois' && r.towns2.nodes[2][2].State === 'Massachusetts', r.towns2); // prettier-ignore
  check('every position of a ship is kept with its date', r.ship.items === 1 && r.ship.nodes[0][0] === 'vessel' && /^2021-03-23 \(Position 30, 32\.5\); 2021-03-29 \(Position 31, 32\.6\); 2021-04-01$/.test(r.ship.nodes[0][2].Date) && r.ship.nodes[0][2].Lat === 'n/a', r.ship.nodes); // prettier-ignore
  check('two payments between the same two are both on the link', r.paid.links === 1 && r.paid.edges[0][3].Amount === '5 (Date 2020-01-01); 7 (Date 2020-02-01)' && r.paid.nodes[1][2].Amount === '9', r.paid); // prettier-ignore
  check('two columns of one name and what is no web address stay', is(r.same.nodes[0][2], { Phone: '1 (Phone 2 2); 3 (Phone 2 4)', Page: 'acme' }), r.same); // prettier-ignore
  check('a person and a company in one row are linked', r.job.edges.map(e => e.slice(0, 3).join()).join('|') === 'Jane Roe,Director,Acme|Jane Roe,Owner,Beta', r.job); // prettier-ignore
  check('a quote that is never closed does not swallow the rest', r.quote.length === 3 && r.quote[2].join() === 'e,f', r.quote);
  check('nor do the line ends of old Macs', r.mac.length === 3, r.mac);
  check('a list of 15,000 links is read to the end', r.long.links === 15000 && !r.long.over, [r.long.links, r.long.items]);
  const { made } = r;
  check('a list whose first column numbers the rows can be read', made.first[0] === 4, made.first);
  check('two firms with one number at two German courts are two', made.courts[0] === 2, made.courts);
  check('two people with the number of one employer are two, and people', made.employer[0] === 2 && made.employer[2][0] === 'person', made.employer); // prettier-ignore
  check('and so are two buildings of one firm', made.buildings[0] === 2, made.buildings);
  check('people whose names the app does not know are people beside the number of their firm', made.staff[0] === 3 && made.staff[2][0] === 'person', made.staff); // prettier-ignore
  check('and a list of people is one, each beside a number of its own', made.crew[0] === 3 && made.crew[2][0] === 'person', made.crew); // prettier-ignore
  check('a list of firms is one of firms, and one firm under two names is one', made.firms[0] === 3 && made.firms[2][0] === 'org', made.firms); // prettier-ignore
  check('firms whose number nobody knows are not one firm', made.noNumber[0] === 5, made.noNumber);
  check('nor are such ships one ship', made.noShip[0] === 3, made.noShip);
  check('two cars with one plate are one, and two without are two', made.plates[0] === 3, made.plates);
  check('a number beside a location is no house', made.arrests[1] === 1 && !('House number' in made.arrests[2][2]), made.arrests);
  check('nor is a telephone number', !('House number' in made.phones[2][2]), made.phones);
  check('a number beside a street is', made.houses[1] === 2 && made.houses[2][2]['House number'] === '5', made.houses);
  check('the rooms of a hotel and the floors of a tower are in one', made.hotel[1] === 1 && made.tower[1] === 1, [made.hotel, made.tower]); // prettier-ignore
  check('two flats at one address are two', made.flats[1] === 2, made.flats);
  check('a row that only says the town does not join two others', made.tripoli[1] === 2, made.tripoli);
  check('“Paris” and “France” are one location', made.eiffel[1] === 1, made.eiffel);
  check('two ships of one name are two, also when an unknown number stands above them', made.alma[1] === 3 && made.alma[2][2]['IMO number'] === 'unknown', made.alma); // prettier-ignore
  check('and so are two cars', made.vans[1] === 3, made.vans);
  check('firms whose names begin like those of people are firms', made.trades[3] === Array(6).fill('org').join(), made.trades);
  check('and so is whoever sells something and has the number of a firm', made.sells[3] === 'org,org,org', made.sells);
  check('contractors who share the number of their firm are people, and none of them gets lost', made.hired[3] === 'person,person,person' && made.hiredAlone[3] === 'person,person,person', [made.hired, made.hiredAlone]); // prettier-ignore
  check('so are names that begin with the family, and those in other scripts', made.turned[3] === 'person,person,person' && made.han[0] === 3 && made.twoStaff[0] === 2, [made.turned, made.han, made.twoStaff]); // prettier-ignore
  check('a firm under its old and its new name is one', made.renamed[0] === 1 && made.renamedToo[0] === 1 && made.bank[0] === 1, [made.renamed, made.renamedToo, made.bank]); // prettier-ignore
  check('but the branches that share a tax number are not one', made.branches[0] === 3 && made.schools[0] === 2 && made.schools[3] === 'org,org', [made.branches, made.schools]); // prettier-ignore
  check('contractors beside firms are still people', made.hiredMixed[3] === 'person,person,org', made.hiredMixed);
  check('a town and its fire department are two, and a firm with and without “Ltd” is one', made.fireDept[0] === 3, made.fireDept); // prettier-ignore
  check('contractors with rare first names are people, and “Northern Lights” is a firm', made.rareNames[3] === 'person,person,org,org', made.rareNames); // prettier-ignore
  check('a firm has one number in a register, whatever stands above its names', made.oldName[0] === 1, made.oldName);
  check('what stands under Plate and is none is kept, and is another van', made.polish[1] === 3 && JSON.stringify(made.polish).includes('AB12 CDE'), made.polish); // prettier-ignore
  check('and what stands there beside a firm is kept as well', made.audit[1] === 1 && Object.values(made.audit[2][2]).includes('see audit report') && made.audit[2][2].EIN === '52-1122334', made.audit); // prettier-ignore
  check('a ship with two MMSI is one ship', made.twoMmsi[1] === 1, made.twoMmsi);
  check('a storm in Austin is the one in Texas, and one in Crimea is not in Kinshasa', made.austin[1] === 3, made.austin);
  check('a ship whose number nobody knows is none of two others with its name', made.ships[1] === 3 && made.ships[2][2].Flag === 'Malta', made.ships); // prettier-ignore
  check('and where there is only one, it is that one', made.oneShip[1] === 1 && made.oneShip[2][2]['IMO number'] === '9321483', made.oneShip); // prettier-ignore
  check('“not visible” and “pending since 12.05.2024” are no numbers', made.noPlate[0] === 4 && made.since[0] === 2, [made.noPlate, made.since]); // prettier-ignore
  check('a sight is one in its town, its region, its country and the town next door', made.cnTower[1] === 1 && made.pentagon[1] === 1 && made.heathrow[1] === 1, [made.cnTower, made.pentagon, made.heathrow]); // prettier-ignore
  check('each village has a checkpoint of its own, known to the app or not', made.ownVillages[1] === 4, made.ownVillages);
  check('what happened in Kassel on that day is what happened in Germany, and not what happened in Lyon', made.gas[1] === 2 && made.gas[2][2].Location === 'Kassel; Germany', made.gas); // prettier-ignore
  check('twelve tanks are no house number', made.tanks[1] === 1 && !('House number' in made.tanks[2][2]), made.tanks);
  check('the colleagues of people are people, in any script', made.crew2[3] === 'person,person,person,person', made.crew2);
  check('the checkpoints in villages that the app does not know are each another one', made.villages[1] === 3, made.villages);
  check('the rooms of a town hall are in one', made.rooms[1] === 1, made.rooms);
  check('the second line of an address parts two units and nothing else', made.line2[1] === 1 && made.line2[0] === 5, made.line2); // prettier-ignore
  check('a number in a list of events counts people', !('House number' in made.counted[2][2]), made.counted);
  check('a town under two names is one', made.hull[1] === 1, made.hull);
  // nor is a row without a number written onto one of two that have one in another list, whichever comes first
  check('a van whose plate is not known is none of two in another list', is(r.twice.vans, ['AB12 CDE: Acme Ltd', 'XY99 ZZZ: Kite Ltd', 'unknown: Orion Ltd']), r.twice.vans); // prettier-ignore
  check('and a third ship with a number is not taken for the one that has none', is(r.twice.third, ['9321483: Acme Ltd', '9440912: Kite Ltd', 'unknown: Orion Ltd', '9455002: Vela Ltd']), r.twice.third); // prettier-ignore
  check('nor is such a ship', is(r.twice.ships, ['unknown: Orion Ltd', '9321483: Acme Ltd', '9440912: Kite Ltd']), r.twice.ships); // prettier-ignore
  // nor do they become one when they come into a case that is open
  const joined = await p.evaluate(async () => {
    const I = await import('./js/inv/tables.js'),
      M = await import('./js/inv/model.js'),
      made = () => {
        const rows = I.rowsOf('Aircraft,Registration,Operator\nBoeing 737,LN-ABC,Acme Ltd\nBoeing 737,LN-XYZ,Kite Ltd'),
          roles = I.rolesOf(rows[0], rows.slice(1));
        return I.graphOf(rows.slice(1), rows[0], roles, { name: 'x.csv' }).c;
      },
      c = made();
    return M.within(c, () => (M.add('aircraft', 'Boeing 737', { facts: { Registration: 'ln abc' } }), M.add('aircraft', 'Boeing 737', { facts: { Registration: 'LN-NEW' } }), c.nodes.filter(n => n.kind === 'aircraft').length)); // prettier-ignore
  });
  check('a third one is known or new by its registration', joined === 3, joined);
  check('one with more items than a graph can show is refused as a whole', r.over.over === true, r.over.items);
  check('details with semicolons, colons and lines come back as they were', is(r.again[0], r.again[1]) && is(r.again[2], r.again[3]), r.again); // prettier-ignore
  check('and those of older files as before', is(r.old, { Founded: '2009', Country: 'Malta; and Italy' }), r.old);
  /* in the window */
  const d = p.locator('dialog');
  await choose(p, [['odd.csv', 'Target,Minneapolis\nWalmart,Bentonville']]);
  await d.getByText('The first row, “Target”, “Minneapolis”, is read like the others.').waitFor();
  await d.getByText('This gives 2 items.').waitFor();
  await d.locator('label:has-text("The first row says") input').check();
  await d.getByText('This gives 2 items and 1 link.').waitFor();
  check('the reader decides whether the first row is a heading', !(await d.getByText('is read like the others').isVisible()));
  await p.keyboard.press('Escape');
  await d.waitFor({ state: 'detached' });
  await choose(p, [['firms.csv', 'Company,Born,Desk,Chief\nAcme Ltd,1961,3,Jane Roe\nAcme Ltd,1984,4,Sam Poe']]);
  const what = k => d.locator(`select[aria-label="What is “${k}”?"]`);
  await what('Chief').waitFor();
  await what('Chief').selectOption('to');
  await d.getByText('1 name stands in several rows').waitFor();
  check('what stands beside a link goes to the link once there is one', (await what('Desk').inputValue()) === 'relfact');
  check('and a year of birth to the person and not to the company', (await what('Born').inputValue()) === 'tofact');
  await what('Desk').selectOption('tofact');
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  const g = await graph(p);
  check('and to what it leads to when the reader says so', is(g.nodes.find(n => n.label === 'Sam Poe').facts, { Born: '1984', Desk: '4' }) && g.links.length === 2, g); // prettier-ignore
  await choose(p, [['many.csv', 'Name\n' + Array.from({ length: 6000 }, (_, i) => `Firm ${i} Ltd`).join('\n')]]);
  await d.getByText('Nothing of it is added. Cut the file into parts.').waitFor();
  check('too long a list says so and adds nothing', await d.locator('button.hot').isDisabled());
};
const lists = on => async () => {
  const p = await start(on === 'phone' ? phone : {}),
    say = t => `${on}: ${t}`,
    d = p.locator('dialog');
  await G(p, G => {
    G.M.c.name = 'Mine';
    G.add('org', 'Acme Ltd', { facts: { Founded: '1990' } });
    G.add('org', 'Müller AG');
    G.changed();
    return G.flush();
  });
  // written by Excel on a computer in Europe: semicolons, and letters of its own
  const text = 'Firma;Gründung;Land;Mutter\r\nAcme Ltd;2009;Malta;Holding SA\r\nMüller AG;1950;Schweiz;\r\n;;leer;\r\nNeu GmbH;2020;;Holding SA\r\n'; // prettier-ignore
  await choose(p, [['liste.csv', Uint8Array.from([...text].map(c => c.codePointAt(0)))]]);
  await d.waitFor();
  await d.locator('select[aria-label="What is “Mutter”?"]').selectOption('to');
  await d.locator('label:has-text("The items are") select').selectOption('org');
  await d.locator('label:has-text("linked to is") select').selectOption('org');
  await d.getByText('This gives 4 items and 2 links. 1 row without a name is left out.').waitFor();
  check(say('the window says what comes of the list'), true);
  const side = await p.evaluate(() => document.querySelector('dialog .in').scrollWidth - document.querySelector('dialog .in').clientWidth); // prettier-ignore
  check(say('and fits on the screen'), side <= 0, side);
  await d.locator('button:text-is("Add to “Mine”")').click();
  await d.waitFor({ state: 'detached' });
  let g = await graph(p);
  const acme = g.nodes.find(n => n.label === 'Acme Ltd');
  check(say('what is there already is not added twice'), g.nodes.length === 4 && g.nodes.filter(n => n.label === 'Müller AG').length === 1, g.nodes); // prettier-ignore
  check(
    say('its own answer stays, the other one names the list'),
    acme.facts.Land === 'Malta' && g.links.some(l => l.t === 'Acme Ltd | Mutter | Holding SA'),
    [acme, g.links],
  );
  check(say('new items say which file they are from'), g.nodes.find(n => n.label === 'Neu GmbH').by === 'the file “liste.csv”', g.nodes); // prettier-ignore
  await p.click('#toasts button:text-is("Undo")');
  g = await graph(p);
  check(say('one press takes it back'), g.nodes.length === 2 && !g.links.length && !g.nodes[0].facts.Land, g);
  /* a list of links, as a new case */
  await choose(p, [
    ['links.tsv', 'Source\tTarget\tRelationship\nJane Roe\texample.org\tregistered\n8.8.8.8\texample.org\thosts\n'],
  ]);
  await d.getByText('This gives 3 items and 2 links.').waitFor();
  await d.locator('button:text-is("Make a new case of it")').click();
  await d.waitFor({ state: 'detached' });
  g = await graph(p);
  check(say('links become a case of their own'), g.name === 'links' && g.links.map(l => l.t).join() === 'Jane Roe | registered | example.org,8.8.8.8 | hosts | example.org', g); // prettier-ignore
  check(say('each name is taken for what it is'), g.nodes.map(n => n.kind).sort().join() === 'domain,ip,person', g.nodes); // prettier-ignore
  check(say('the first case is still there'), (await G(p, async G => (await G.cases()).some(c => c.name === 'Mine' && c.nodes.length === 2))) === true); // prettier-ignore
  await choose(p, [['book.xlsx', 'PK']]);
  await p.locator('#toasts', { hasText: 'Save the sheet as CSV' }).waitFor();
  check(say('a workbook is refused with what to do'), true);
};
/* A second list says something else about a link that is there: both answers stay, and each says where it is from. */
const disagree = on => async () => {
  const p = await start({ kept: true, ...(on === 'phone' && phone) }),
    say = t => `${on}: ${t}`,
    d = p.locator('dialog'),
    bring = async (name, t) => {
      await choose(p, [[name, t]]);
      await d.locator('button.hot:not([disabled])').click();
      await d.waitFor({ state: 'detached' });
      return graph(p);
    },
    is = (a, b) => JSON.stringify(a) === JSON.stringify(b),
    list = stake => `Company,Owner,Stake\nKite Ltd,Acme Ltd,${stake}`;
  await bring('a2023.csv', list('10%'));
  let g = await bring('b2024.csv', list('25%'));
  const both = { Stake: '10%', 'Stake (in “b2024.csv”)': '25%' };
  check(say('what another list says about a link stays beside it'), g.links.length === 1 && is(g.links[0].facts, both), g.links);
  await p.locator('#toasts', { hasText: '2 items and 1 link that were there already and now have both' }).waitFor();
  check(say('and the message says that the link was there'), true);
  g = await bring('b2024.csv', list('25%'));
  check(say('the same list once more adds nothing'), is(g.links[0].facts, both), g.links);
  g = await bring('b2024.csv', list('30%'));
  const three = { ...both, 'Stake (in “b2024.csv”, 2)': '30%' };
  check(say('a newer one of the same name takes the place of none'), is(g.links[0].facts, three), g.links);
  // the same for a detail of an item
  await bring('c.csv', 'Company,Sector\nKite Ltd,Shipping');
  await bring('d.csv', 'Company,Sector\nKite Ltd,Trade');
  g = await bring('d.csv', 'Company,Sector\nKite Ltd,Mining');
  check(say('nor does one about an item'), is(g.nodes.find(n => n.label === 'Kite Ltd').facts, { Sector: 'Shipping', 'Sector (in “d.csv”)': 'Trade', 'Sector (in “d.csv”, 2)': 'Mining' }), g.nodes); // prettier-ignore
  await G(p, G => G.flush());
  await p.reload();
  await p.waitForSelector('#view .panel', { state: 'attached', timeout: 30000 });
  g = await graph(p);
  check(say('all of it is still there after a reload'), is(g.links[0].facts, three) && g.links[0].by === 'the file “a2023.csv”', g.links); // prettier-ignore
  const who = await G(p, G => [G.M.c.edges[0].said, G.sources(G.M.c.edges[0])]);
  check(say('with who said what'), is(who, [{ 'Stake (in “b2024.csv”)': ['the file “b2024.csv”'], 'Stake (in “b2024.csv”, 2)': ['the file “b2024.csv”'] }, ['the file “a2023.csv”', 'the file “b2024.csv”']]), who); // prettier-ignore
  await choose(p, [['two.csv', 'Name,Born,Employer\nJane Roe,1975,Acme Ltd\nJane Roe,1961,Kite Ltd']]);
  await d.getByText('This gives 4 items and 2 links. 1 name stands for more than one item').waitFor();
  check(say('the window says that two of one name stay two'), true);
};
const others = async () => {
  const p = await start(),
    d = p.locator('dialog');
  const yed = `<?xml version="1.0"?><graphml xmlns="http://graphml.graphdrawing.org/xmlns" xmlns:y="http://www.yworks.com/xml/graphml"><key id="d0" for="node" yfiles.type="nodegraphics"/><key id="d1" for="node" attr.name="type" attr.type="string"/><key id="d2" for="node" attr.name="City" attr.type="string"/><graph edgedefault="directed"><node id="n0"><data key="d1">Company</data><data key="d2">Bern</data><data key="d0"><y:ShapeNode><y:NodeLabel>Acme Ltd</y:NodeLabel></y:ShapeNode></data></node><node id="n1"><data key="d0"><y:ShapeNode><y:NodeLabel>example.org</y:NodeLabel></y:ShapeNode></data></node><edge source="n0" target="n1"><data key="d9"><y:PolyLineEdge><y:EdgeLabel>owns</y:EdgeLabel></y:PolyLineEdge></data></edge></graph></graphml>`;
  await choose(p, [['plan.graphml', yed]]);
  await d.getByText('This gives 2 items and 1 link.').waitFor();
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  let g = await graph(p);
  check('a graph from yEd is read', g.links[0].t === 'Acme Ltd | owns | example.org' && g.nodes[0].kind === 'org' && g.nodes[0].facts.City === 'Bern', g); // prettier-ignore
  const gephi = `<gexf xmlns="http://www.gexf.net/1.2draft" version="1.2"><graph><attributes class="node"><attribute id="0" title="Degree" type="integer"/></attributes><nodes><node id="1" label="Jane Roe"><attvalues><attvalue for="0" value="3"/></attvalues></node><node id="2" label="Sam Poe"/></nodes><edges><edge id="0" source="1" target="2"/><edge id="1" source="1" target="9"/></edges></graph></gexf>`;
  await choose(p, [['net.gexf', gephi]]);
  await d.getByText('This gives 2 items and 1 link.').waitFor();
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  g = await graph(p);
  check('so is one from Gephi', g.links.some(l => l.t === 'Jane Roe | linked to | Sam Poe') && g.nodes.find(n => n.label === 'Jane Roe').facts.Degree === '3', g); // prettier-ignore
  const paid = `<gexf xmlns="http://www.gexf.net/1.2draft" version="1.2"><graph><attributes class="edge"><attribute id="0" title="Amount" type="string"/><attribute id="1" title="Day" type="string"/></attributes><nodes><node id="1" label="Payer Ltd"/><node id="2" label="Payee Ltd"/></nodes><edges>${[['5', '1 May'], ['5', '2 May'], ['7', '3 May']].map(([a, t], i) => `<edge id="${i}" source="1" target="2" label="paid"><attvalues><attvalue for="0" value="${a}"/><attvalue for="1" value="${t}"/></attvalues></edge>`).join('')}</edges></graph></gexf>`; // prettier-ignore
  await choose(p, [['paid.gexf', paid]]);
  await d.getByText('This gives 2 items and 1 link.').waitFor();
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  g = await graph(p);
  const pay = g.links.find(l => l.t === 'Payer Ltd | paid | Payee Ltd');
  check('several links between the same two in a graph file keep what each of them says', pay?.facts.Amount === '5 (Day 1 May); 5 (Day 2 May); 7 (Day 3 May)', pay); // prettier-ignore
  for (const [name, t, say] of [
    ['bad.graphml', '<graphml><node', /damaged/],
    ['page.xml', '<html><b/></html>', /holds no graph/],
    ['none.csv', '\n\n', /is empty/],
  ]) {
    await choose(p, [[name, t]]);
    await p.locator('#toasts .bad', { hasText: say }).waitFor();
    check(`${name} is refused with a sentence`, !(await d.count()));
  }
  check('and nothing was added', (await graph(p)).nodes.length === g.nodes.length);
};
/* what this site saves, read back */
const back = async () => {
  const p = await start(),
    d = p.locator('dialog'),
    files = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        F = await import('./js/inv/files.js'),
        { csv } = await import('./js/core/dom.js');
      await (await import('./js/inv/sample.js')).openSample();
      const [a, b] = G.M.c.nodes;
      G.add('person', 'Jane Roe', { facts: { Born: '1999-01-02' } }); // another one of this name
      Object.assign(a, { note: 'Two\nlines; and "more"', url: 'https://example.com/x?a=1&b=2', color: '#ff5d6e' });
      a.facts.Formula = '=1+1';
      a.facts.Text = 'a: b; c: d';
      b.hide = true;
      const e = G.M.c.edges[0];
      Object.assign(e, { note: 'checked it', checked: 1e12, facts: { Since: '2020-01-01' } });
      G.M.c.targets = [a.id];
      G.changed();
      await G.flush();
      return [
        ['items.csv', csv(F.itemRows(G.M.c))],
        ['links.csv', csv(F.linkRows(G.M.c))],
        ['graph.gexf', F.gexf(G.M.c)],
        ['graph.graphml', F.graphml(G.M.c)],
      ];
    }),
    was = await graph(p),
    marks = (x, name) => (x === 'You' ? x : `${x}, as the file “${name}” says`),
    // the other way round: what the sources should be called, and what these files cannot hold
    as = (g, name, more) => ({
      nodes: g.nodes.map(n => JSON.stringify([n.kind, n.label, Object.entries(n.facts).map(([k, v]) => [k, String(v)]).sort(), marks(n.by, name), n.note, n.url, n.lat, n.lon, ...more(n)])).sort(), // prettier-ignore
      links: g.links.map(l => JSON.stringify([l.t, l.c, marks(l.by, name), l.facts, l.note, l.checked])).sort(),
    }),
    plain = (g, more) => ({
      nodes: g.nodes.map(n => JSON.stringify([n.kind, n.label, Object.entries(n.facts).map(([k, v]) => [k, String(v)]).sort(), n.by, n.note, n.url, n.lat, n.lon, ...more(n)])).sort(), // prettier-ignore
      links: g.links.map(l => JSON.stringify([l.t, l.c, l.by, l.facts, l.note, l.checked])).sort(),
    }),
    odd = (a, b) => [a.find(x => !b.includes(x)), b.find(x => !a.includes(x))].filter(Boolean);
  for (const [l, name, more] of [
    [files.slice(0, 2), 'items.csv and links.csv', n => [!!n.hide]],
    [[files[2]], 'graph.gexf', n => [n.color]],
    [[files[3]], 'graph.graphml', () => []],
  ]) {
    await choose(p, l);
    await d.getByText(`This gives ${was.nodes.length} items and ${was.links.length} links.`).waitFor();
    await d.locator('button:text-is("Make a new case of it")').click();
    await d.waitFor({ state: 'detached' });
    const now = await graph(p),
      [a, b] = [as(was, name, more), plain(now, more)];
    check(`${name}: the items come back as they were`, !odd(a.nodes, b.nodes).length, odd(a.nodes, b.nodes).slice(0, 4));
    check(`${name}: so do the links`, !odd(a.links, b.links).length, odd(a.links, b.links).slice(0, 4));
    if (l.length > 1) check(`${name}: and what is watched`, now.watched.join() === was.watched.join(), now.watched);
  }
  /* into the case they are from */
  await G(p, async G => (await G.open('HB-EXAMPLE'), 1));
  await choose(p, files.slice(0, 2));
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  const same = await graph(p);
  check('into the case they are from they add no second item', same.nodes.length === was.nodes.length && same.links.length === was.links.length, [same.nodes.length, was.nodes.length, same.links.length, was.links.length]); // prettier-ignore
  await G(p, G => G.back());
  await choose(p, [files[1]]);
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  const links = await graph(p);
  check('links alone find their items', links.nodes.length === was.nodes.length && links.nodes.every((n, i) => n.more?.join() === was.nodes[i].more?.join()), links.nodes.slice(0, 3)); // prettier-ignore
};
await together([reading, whole, lists('desktop'), lists('phone'), disagree('desktop'), disagree('phone'), others, back], e => check('no step fails', false, e.stack.split('\n').slice(0, 6).join(' '))); // prettier-ignore
for (const [ctx, errs] of all) {
  check('no errors on the page', !errs.length, errs);
  await ctx.close();
}
await br.close();
close();
done();
