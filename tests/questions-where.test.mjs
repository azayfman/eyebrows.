// Questions about where something is: a town with its country, several countries, the capital Washington, and what a source lists.
// Each question has the one answer that it should give, for companies whose addresses are easily mistaken for each other.
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('questions-where'),
  { base, close } = await serve(),
  br = await browser();
const COMPANIES = [
  ['Texan', '1 Main Street, Paris, TX 75460'],
  ['Rhone', '2 Rue Neuve, 69001 Lyon, France'],
  ['Seine', '5 Rue de Rivoli, 75001 Paris, France'],
  ['Capitol', '200 Massachusetts Ave NW Ste 600, Washington, DC'],
  ['Potomac', '1 K Street NW, Washington, D.C.'],
  ['Rainier', '5 Pike Street, Seattle, Washington'],
  ['Spree', 'Unter den Linden 1, Berlin', 'DE'],
  ['Brandywine', '1 Market Street, Wilmington, DE 19801'],
  ['Fjord', 'Storgata 1, Oslo', 'NO'],
  ['Bryggen', 'Bryggen 1, Bergen, Norway'],
  ['Peachtree', '1 Peachtree Street, Atlanta, GA'],
  ['Rustaveli', 'Rustaveli 1, Tbilisi, Georgia'],
  ['Willamette', 'Portland, Oregon'],
  ['Casco', 'Portland, Maine'],
  ['Beacon', '12 Washington Street, Boston, MA'],
  ['Plain', '14 K Street NW, Washington'], // the capital or the state
  ['Isar', 'Boltzmannstrasse 1, 85748 Garching, Germany'],
  ['Regnitz', 'FREYESLEBENSTR 1 ERLANGEN ALLEMAGNE', 'FR'], // as a register in France writes it
  ['Maple', 'Bay Street 1, Toronto, ON, CA', 'CA-ON'],
  ['Sunset', '1 Sunset Boulevard, Los Angeles, CA'],
  ['Gamla', 'Stockholm, Sweden'],
  ['Thames', 'Queens Avenue 1, London, Ontario, Canada'],
  ['Strand', 'Strand 1, London, United Kingdom'],
];
const IN = 'Which companies are in ';
/* [question, who the answer names, whether it is sure, who only may belong there] */
const ASKED = [
  // a town with its country or state means both
  [IN + 'Paris, France?', 'Seine', true],
  [IN + 'Paris, Texas?', 'Texan', true],
  [IN + 'Paris, TX?', 'Texan', true],
  [IN + 'Paris, Texas, USA?', 'Texan', true],
  [IN + 'Paris, Norway?', '', false],
  [IN + 'Paris?', 'Texan,Seine', true],
  [IN + 'Lyon in France?', 'Rhone', true],
  [IN + 'the city of Lyon in France?', 'Rhone', true],
  [IN + 'Erlangen, Germany?', 'Regnitz', true],
  [IN + 'Erlangen, France?', '', false],
  [IN + 'Oslo, Norway?', 'Fjord', true],
  [IN + 'Oslo, NO?', 'Fjord', true],
  [IN + 'Norway, Oslo?', 'Fjord', true],
  ['which companies are in oslo norway', 'Fjord', true],
  ['List all companies in Oslo, Norway', 'Fjord', true],
  [IN + 'Oslo, Sweden?', '', false],
  [IN + 'Berlin, DE?', 'Spree', true],
  [IN + 'Wilmington, DE?', 'Brandywine', true],
  [IN + 'Garching, Germany?', 'Isar', true],
  [IN + 'Garching, Austria?', '', false],
  [IN + 'Portland, Oregon?', 'Willamette', true],
  [IN + 'Portland, ME?', 'Casco', true],
  [IN + 'Portland, Texas?', '', false],
  [IN + 'London, Ontario?', 'Thames', true],
  [IN + 'London, UK?', 'Strand', true],
  [IN + 'Los Angeles, CA?', 'Sunset', true],
  [IN + 'Toronto, Canada?', 'Maple', true],
  [IN + 'Atlanta, Georgia?', 'Peachtree', true],
  [IN + 'Tbilisi, Georgia?', 'Rustaveli', true],
  [IN + 'Georgia, USA?', 'Peachtree', true],
  ['How many companies are in Paris, France?', /^1 of 23 /, true],
  ['How many companies are in Erlangen, Germany?', /^1 of 23 /, true],
  // several countries, states or towns: each of them
  [IN + 'Norway or Sweden?', 'Fjord,Bryggen,Gamla', true],
  [IN + 'Norway and Sweden?', 'Fjord,Bryggen,Gamla', true],
  [IN + 'Norway, Sweden and France?', 'Rhone,Seine,Fjord,Bryggen,Regnitz,Gamla', true],
  [IN + 'Norway, Sweden?', 'Fjord,Bryggen,Gamla', true],
  [IN + 'Norway and which are in Sweden?', 'Fjord,Bryggen,Gamla', true],
  [IN + 'Oregon, Maine and Texas?', 'Texan,Willamette,Casco', true],
  [IN + 'the states of Oregon and Maine?', 'Willamette,Casco', true],
  [IN + 'Oslo or Stockholm?', 'Fjord,Gamla', true],
  [IN + 'Norway or Peru?', 'Fjord,Bryggen', false],
  [IN + 'Paris, Texas and Lyon, France?', 'Texan,Rhone', true],
  [IN + 'Paris, Texas or Norway?', 'Texan,Fjord,Bryggen', true],
  [IN + 'Oslo, Norway or Stockholm, Sweden?', 'Fjord,Gamla', true],
  [IN + 'both Norway and Sweden?', '', false],
  [IN + 'Norway in insurance?', 'Fjord,Bryggen', false],
  ['How many companies are in Norway and how many in Sweden?', /^This was not answered/, false],
  // the capital and the state
  [IN + 'Washington, DC?', 'Capitol,Potomac', false, 'Plain'],
  [IN + 'Washington D.C.?', 'Capitol,Potomac', false, 'Plain'],
  [IN + 'the District of Columbia?', 'Capitol,Potomac', false, 'Plain'],
  [IN + 'Washington?', 'Rainier', false, 'Capitol,Potomac,Plain'],
  [IN + 'the state of Washington?', 'Rainier', false, 'Plain'],
  [IN + 'Washington, Oregon and Maine?', 'Rainier,Willamette,Casco', false, 'Capitol,Potomac,Plain'],
  [IN + 'Seattle, Washington?', 'Rainier', true],
  [IN + 'Seattle, WA?', 'Rainier', true],
  [IN + 'Boston?', 'Beacon', true],
  // letters with two meanings
  [IN + 'Germany?', 'Spree,Isar,Regnitz', true],
  [IN + 'Delaware?', 'Brandywine', true],
  [IN + 'California?', 'Sunset', true],
  [IN + 'Canada?', 'Maple,Thames', true],
  [IN + 'CA?', 'Maple,Sunset,Thames', false],
  // what a source lists, and a founder was not found
  ['Which people were found in LittleSis?', 'Ann,Bob,Cleo', true],
  ['Which people are listed by LittleSis?', 'Ann,Bob,Cleo', true],
  ['Which people are from LittleSis?', 'Ann,Bob,Cleo', true],
  ['How many people were found in LittleSis?', /^3 of 4 /, true],
  ['Which people come from Wikidata?', 'Dan', true],
  // born here, living there
  ['Which people were born in Norway?', 'Ann,Bob', true],
  ['Which people were born in Norway and live in Sweden?', 'Ann', true],
  ['Which people were born in Bergen, Norway?', 'Ann', true],
  ['Which people were born in Sweden?', '', false],
  ['Which people from Norway live in Sweden?', 'Ann', true],
];
/* The same on a second graph: towns that are called like a country, a state or a province. */
const TWINS = [
  ['Hudson', '545 Washington Boulevard, Jersey City, NJ 07310'],
  ['Channel', 'Queens Road, St Helier, Jersey'],
  ['Iselin', '170 Wood Avenue South, Iselin, New Jersey'],
  ['Broadway', 'Broadway, New York City, New York 10004'],
  ['Empire', '350 Fifth Avenue, New York, NY 10118'],
  ['Flatbush', '12 Flatbush Avenue, Brooklyn, New York'],
  ['Genesee', '1500 Brooks Avenue, Rochester, New York 14603'],
  ['Zocalo', 'Lago Zurich 245, Mexico City, Mexico'],
  ['Reforma', 'Paseo de la Reforma 1, Ciudad de México, Mexico'],
  ['Nuevo', 'San Pedro Garza Garcia, Nuevo Leon, Mexico'],
  ['Audrain', 'W Jackson Street, Mexico, Missouri 65265'],
  ['Chateau', 'Grande Allee, Quebec City, Quebec, Canada'],
  ['Plaines', 'Grande Allée 1, Québec, QC'],
  ['Dorval', 'Dorval, Quebec, Canada'],
  ['Wyandotte', 'Minnesota Avenue, Kansas City, Kansas 66101'],
  ['Crown', '2501 McGee, Kansas City, Missouri 64108'],
  ['Plaza', 'Kansas City, MO'],
  ['Topeka', 'Topeka, Kansas'],
  ['Balboa', 'Calle 50, Panama City, Panama'],
  ['Costa', 'Avenida Principal, Costa del Este, Panama'],
  ['Bay', 'Harrison Avenue, Panama City, Florida 32401'],
  ['Cedar', 'Main Street, Lebanon, Ohio 45036'],
  ['Beirut', 'Bab Idriss, Beirut, Lebanon'],
  ['Erie', 'Cleveland, Ohio'],
  ['Miami', 'Court Street, Peru, Indiana 46970'],
  ['Lima', 'Lima, Peru'],
  ['Tulip', 'One Haworth Center, Holland, Michigan 49423'],
  ['Canal', 'Amsterdam, Holland'],
  ['Wiltz', 'Esch-sur-Alzette, Luxembourg'],
  ['Petrusse', '2 Avenue de la Gare, Luxembourg, Luxembourg'],
];
const ASKED_TWINS = [
  [IN + 'Jersey City, New Jersey?', 'Hudson', true],
  [IN + 'Jersey City?', 'Hudson', true],
  [IN + 'Jersey?', 'Channel', true],
  [IN + 'New Jersey?', 'Hudson,Iselin', true],
  [IN + 'New York City, New York?', 'Broadway,Empire,Flatbush', true],
  [IN + 'New York, NY?', 'Broadway,Empire,Flatbush', true],
  [IN + 'New York City?', 'Broadway,Empire,Flatbush', true],
  [IN + 'the state of New York?', 'Broadway,Empire,Flatbush,Genesee', true],
  [IN + 'Mexico City, Mexico?', 'Zocalo,Reforma', true],
  [IN + 'Mexico City?', 'Zocalo,Reforma', true],
  [IN + 'Mexico, Missouri?', 'Audrain', true],
  [IN + 'Mexico?', 'Zocalo,Reforma,Nuevo', true],
  [IN + 'Quebec City, Quebec?', 'Chateau,Plaines', true],
  [IN + 'Quebec?', 'Chateau,Plaines,Dorval', true],
  [IN + 'Kansas City, Kansas?', 'Wyandotte', true],
  [IN + 'Kansas City, Missouri?', 'Crown,Plaza', true],
  [IN + 'Kansas?', 'Wyandotte,Topeka', true],
  [IN + 'Panama City, Florida?', 'Bay', true],
  [IN + 'Panama City, Panama?', 'Balboa', false, 'Costa'],
  [IN + 'Panama?', 'Balboa,Costa', true],
  [IN + 'Lebanon, Ohio?', 'Cedar', true],
  [IN + 'Lebanon?', 'Beirut', true],
  [IN + 'the city of Lebanon?', 'Cedar', true],
  [IN + 'Lebanon and Ohio?', 'Cedar,Beirut,Erie', true],
  [IN + 'Lebanon, Ohio or Cleveland, Ohio?', 'Cedar,Erie', true],
  [IN + 'Peru, Indiana?', 'Miami', true],
  [IN + 'Holland, Michigan?', 'Tulip', true],
  [IN + 'Norway, Maine?', '', false],
  [IN + 'Luxembourg City?', 'Petrusse', true],
  [IN + 'the city of Luxembourg?', 'Petrusse', true],
  [IN + 'Luxembourg?', 'Petrusse,Wiltz', true],
];
/* A third one: towns that are called like a state or a province elsewhere, postcodes as they are written in many countries, letters
   that several countries have for their provinces, and all of New York City. */
const PLACES = [
  ['Olentangy', '30 Spring Street, Delaware, OH 43015'],
  ['Sandusky', 'Sandusky Street, Delaware, Ohio'],
  ['Christina', 'Wilmington, DE 19801'],
  ['Galveston', { Address: 'Houston, TX 77002', 'Incorporated in': 'Delaware' }],
  ['Oakland', 'Philadelphia Street, Indiana, Pennsylvania 15701'],
  ['Coal', 'Indiana, PA'],
  ['Wabash', 'Indianapolis, Indiana'],
  ['Vernon', { City: 'Nevada', State: 'MO', Country: 'US' }],
  ['Truckee', 'Reno, NV 89501'],
  ['Ozark', 'Columbia, MO 65201'],
  ['Mesabi', 'Virginia, Minnesota 55792'],
  ['James', 'Richmond, VA 23219'],
  ['Inland', '3350 Shelby Street, Ontario, CA 91764'],
  ['Yuba', 'Nevada City, CA 95959'],
  ['Raritan', '410 George Street, New Brunswick, NJ 08901'],
  ['Chartiers', 'Main Street, Washington, Pennsylvania'],
  ['Puget', 'Seattle, WA 98101'],
  ['Kent', '5 Main Street, Delaware'], // in the state, or in the town in Ohio
  ['Erieview', '5 Ohio Street, Chicago, Illinois'],
  ['Both', { Offices: 'Ohio and Nevada' }],
  ['Forest', '255 Queens Avenue, London, ON N6A 5R8, Canada'],
  ['Bayview', 'Toronto, ON M5X 1A9'],
  ['Argentia', { City: 'Hamilton', Province: 'ON' }],
  ['Royal', 'Montréal, QC H3B 4W5'],
  ['Cartier', 'Québec (Québec) G1R 4P5'],
  ['Fundy', 'Saint John, NB E2L 2A9'],
  ['Juan', 'Victoria, BC'],
  ['Swan', 'Perth, WA'],
  ['Yarra', '101 Collins Street, Melbourne VIC 3000'],
  ['Kennedy', '35 Avenue John F. Kennedy, L-1855 Luxembourg'],
  ['Alzette', 'Esch-sur-Alzette, L-4001, Luxembourg'],
  ['Wilz', '5 Grand-Rue, L-9501 Wiltz, Luxembourg'],
  ['Mozart', 'Mozartplatz 1, A-5020 Salzburg, Austria'],
  ['Getreide', 'Getreidegasse 3, 5020 Salzburg'],
  ['Hallein', 'Marktplatz 1, 5400 Hallein, Salzburg'],
  ['Dom', 'Domplein 1, 3512 JC Utrecht'],
  ['Eem', 'Stationsplein 1, 3818 LE Amersfoort, Utrecht, Netherlands'],
  ['Juarez', 'Av. Juárez 1, 06010 CDMX, Mexico'],
  ['Regio', 'Monterrey, NL, Mexico'],
  ['Wall', '1 Wall Street, New York, NY 10005'],
  ['Jay', 'Jay Street 20, Brooklyn, NY 11201'],
  ['Court', 'Long Island City, NY 11101'],
  ['Union', 'Flushing, New York'],
  ['Niagara', 'Buffalo, NY 14202'],
  ['Garden', 'Garden City, NY 11530'],
  ['Duomo', 'Via Roma 1, 20121 Milano (MI), Italy'],
  ['Cars', 'Detroit, MI'],
  ['Marina', 'Marina Beach 1, Chennai, TN 600001, India'],
  ['Beale', 'Memphis, TN'],
  ['Mayfair', '1 Jordan Street, London, United Kingdom'],
  ['Kowloon', 'Kowloon, Hong Kong, China'],
  ['Drakens', 'Virginia, Free State, South Africa'],
];
const NYC = 'Wall,Jay,Court,Union';
const ASKED_PLACES = [
  [IN + 'Delaware?', 'Christina,Galveston', false, 'Kent'],
  [IN + 'Delaware, Ohio?', 'Olentangy,Sandusky', false, 'Kent'],
  [IN + 'Ohio?', 'Olentangy,Sandusky,Both', true],
  [IN + 'Delaware, Ohio and Nevada?', 'Christina,Galveston,Olentangy,Sandusky,Both,Truckee', false, 'Kent'],
  [IN + 'Indiana?', 'Wabash', true],
  [IN + 'Indiana, Pennsylvania?', 'Oakland,Coal', true],
  [IN + 'Indiana, PA?', 'Oakland,Coal', true],
  [IN + 'Pennsylvania?', 'Oakland,Coal,Chartiers', true],
  [IN + 'Nevada?', 'Truckee,Both', true],
  [IN + 'Nevada, Missouri?', 'Vernon', true],
  [IN + 'Missouri?', 'Vernon,Ozark', true],
  [IN + 'Indiana, Pennsylvania or Nevada, Missouri?', 'Oakland,Coal,Vernon', true],
  [IN + 'Virginia?', 'James', true],
  [IN + 'Virginia, Minnesota?', 'Mesabi', true],
  [IN + 'Virginia, South Africa?', 'Drakens', true],
  [IN + 'Washington, Pennsylvania?', 'Chartiers', true],
  [IN + 'Washington state?', 'Puget', true],
  [IN + 'California?', 'Inland,Yuba', true],
  [IN + 'Nevada City, California?', 'Yuba', true],
  [IN + 'Ontario, California?', 'Inland', true],
  [IN + 'Ontario?', 'Forest,Bayview,Argentia', true],
  [IN + 'Ontario, Canada?', 'Forest,Bayview,Argentia', true],
  [IN + 'London, ON?', 'Forest', true],
  [IN + 'London, Ontario?', 'Forest', true],
  [IN + 'Quebec?', 'Royal,Cartier', true],
  [IN + 'Montreal, QC?', 'Royal', true],
  [IN + 'Quebec City, Canada?', 'Cartier', true],
  [IN + 'New Brunswick?', 'Fundy', true],
  [IN + 'New Brunswick, New Jersey?', 'Raritan', true],
  [IN + 'BC?', 'Juan', true],
  [IN + 'Canada?', 'Forest,Bayview,Argentia,Royal,Cartier,Fundy,Juan', true],
  [IN + 'Western Australia?', 'Swan', true],
  [IN + 'Melbourne, Victoria?', 'Yarra', true],
  [IN + 'the state of Victoria?', 'Yarra', true],
  [IN + 'Australia?', 'Swan,Yarra', true],
  [IN + 'Luxembourg City?', 'Kennedy', true],
  [IN + 'the city of Luxembourg?', 'Kennedy', true],
  [IN + 'Luxembourg?', 'Kennedy,Alzette,Wilz', true],
  [IN + 'Salzburg City?', 'Mozart,Getreide', true],
  [IN + 'Utrecht City?', 'Dom', true],
  [IN + 'Mexico City?', 'Juarez', true],
  [IN + 'New York City?', NYC, true],
  [IN + 'NYC?', NYC, true],
  [IN + 'New York, NY?', NYC, true],
  [IN + 'the state of New York?', NYC + ',Niagara,Garden', true],
  [IN + 'Michigan?', 'Cars', true],
  [IN + 'Tennessee?', 'Beale', true],
  [IN + 'Jordan?', '', false],
  [IN + 'Hong Kong?', 'Kowloon', true],
  [IN + 'constructor?', '', false], // a word that every object in the browser knows
];
/* On an address alone: what it is right to say, and that a doubt says why. */
const DOUBTS = [
  ['5 Main Street, Delaware', 'Delaware', 'There is also a town of that name'],
  ['Brooklyn', 'New York City', 'Only the town is written there'],
  ['Springfield, DE', 'Delaware', 'can mean a US state or a country'],
  ['Luxembourg', 'Luxembourg City', 'has the name of the country or state around it'],
];
/* Towns under the names that they have in other languages, and streets that are called after a town. */
const ABROAD = [
    ['Toledo', 'Via Toledo 1, 80134 Napoli, Italia'],
    ['Sigla', 'Via Toledo 3, 80134 Napoli (NA)'],
    ['Gulf', '5th Avenue S, Naples, FL 34102'],
    ['Corso', 'Via del Corso 10, 00186 Roma, Italy'],
    ['Duomo', 'Via Roma 12, Milano, Italy'],
    ['Maranoa', '5 Edwardes Street, Roma QLD 4455, Australia'],
    ['Graben', 'Graben 1, 1010 Wien, Austria'],
    ['Maple', '100 Maple Ave, Vienna, VA 22180'],
    ['Isar', 'Marienplatz 1, 80331 München, Germany'],
    ['Vltava', 'Vodičkova 1, 110 00 Praha 1, Česko'],
    ['Wisla', 'Marszałkowska 1, 00-624 Warszawa, Polska'],
    ['Vesterbro', 'Vesterbrogade 1, 1620 København V, Danmark'],
    ['Wet', 'Wetstraat 1, 1000 Brussel, België'],
    ['Spui', 'Spui 1, 2511 Den Haag, Nederland'],
    ['Zocalo', 'Londres 5, Ciudad de México'],
    ['Thames', '1 Strand, Londres, Royaume-Uni'],
    ['Marco', 'San Marco 1, 30124 Venezia'],
    ['Loop', '1 State Street, Chicago'],
    ['Woonsocket', '1 Main Street, Newport, Rhode Island'],
  ],
  ASKED_ABROAD = [
    [IN + 'Naples?', 'Toledo,Sigla,Gulf', true],
    [IN + 'Napoli?', 'Toledo,Sigla', true],
    [IN + 'Naples, Italy?', 'Toledo,Sigla', true],
    [IN + 'Naples, Florida?', 'Gulf', true],
    [IN + 'Rome?', 'Corso', true],
    [IN + 'Roma?', 'Corso,Maranoa', true],
    [IN + 'Milan?', 'Duomo', true],
    [IN + 'Vienna?', 'Graben,Maple', true],
    [IN + 'Vienna, Austria?', 'Graben', true],
    [IN + 'Munich?', 'Isar', true],
    [IN + 'Prague?', 'Vltava', true],
    [IN + 'Warsaw, Poland?', 'Wisla', true],
    [IN + 'Copenhagen?', 'Vesterbro', true],
    [IN + 'Brussels?', 'Wet', true],
    [IN + 'The Hague?', 'Spui', true],
    [IN + 'London?', 'Thames', true],
    [IN + 'Venice?', 'Marco', true],
    [IN + 'Italy?', 'Toledo,Sigla,Corso,Duomo', false, 'Marco'],
    [IN + 'Germany?', 'Isar', true],
    [IN + 'Illinois?', '', false, 'Loop'],
    [IN + 'Belgium?', 'Wet', true],
    [IN + 'Denmark?', 'Vesterbro', true],
  ];
try {
  const ctx = await context(br),
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  await p.waitForSelector('.ask input', { timeout: 20000 });
  const got = await p.evaluate(
    async ([companies, asked, twins, askedTwins, places, askedPlaces, abroad, askedAbroad, doubts]) => {
      const G = await import('./js/inv/model.js'),
        { plain } = await import('./js/inv/questions.js');
      await (await import('./js/inv/kinds.js')).learnPlaces(60000);
      for (const [name, Address, land] of companies)
        G.add('org', name, { by: 'Register', facts: { Address, ...(land && { 'Registered in': land }) } });
      const who = (name, by, facts) => G.add('person', name, { by, facts });
      who('Ann', 'LittleSis', { 'Place of birth': 'Bergen, Norway', Address: 'Stockholm, Sweden' });
      who('Bob', 'LittleSis', { 'Place of birth': 'Oslo, Norway', Address: 'Storgata 2, Oslo, Norway' });
      who('Cleo', 'LittleSis', { Described: 'Founder of a company' });
      who('Dan', 'Wikidata', { Described: 'Founder of another company' });
      G.changed();
      const first = asked.map(q => plain(q));
      const on = (graph, questions) => {
        G.M.c = { ...G.blank() };
        for (const [name, at] of graph)
          G.add('org', name, { by: 'Register', facts: typeof at === 'string' ? { Address: at } : at });
        G.changed();
        return questions.map(q => plain(q));
      };
      return [
        ...first,
        ...on(twins, askedTwins),
        ...on(places, askedPlaces),
        ...on(abroad, askedAbroad),
        ...doubts.flatMap(([at, place]) => on([['Alone', at]], [`Which companies are in ${place}?`])),
      ];
    },
    [
      COMPANIES,
      ASKED.map(x => x[0]),
      TWINS,
      ASKED_TWINS.map(x => x[0]),
      PLACES,
      ASKED_PLACES.map(x => x[0]),
      ABROAD,
      ASKED_ABROAD.map(x => x[0]),
      DOUBTS,
    ],
  );
  const names = s => [...s].filter(Boolean).sort().join(),
    known = new Set([...[...COMPANIES, ...TWINS, ...PLACES, ...ABROAD].map(x => x[0]), 'Ann', 'Bob', 'Cleo', 'Dan']);
  for (const [i, [q, want, sure, may = '']] of [...ASKED, ...ASKED_TWINS, ...ASKED_PLACES, ...ASKED_ABROAD].entries()) {
    const a = got[i] || { t: '' },
      found = a.t.split('\n').filter(x => known.has(x)),
      doubt = [...a.t.matchAll(/may belong here\.[^\n]*: ([^:\n]*)\.(?:\n|$)/g)].flatMap(x => x[1].split('; '));
    check(
      `${q} -> ${want instanceof RegExp ? want.source : want || 'nobody'}${may && `, perhaps ${may}`}`,
      (want instanceof RegExp
        ? want.test(a.t)
        : names(found) === names(want.split(',')) && names(doubt) === names(may.split(','))) &&
        a.sure === sure &&
        !/ {2}|“”|\bstate of (?:wash|geor)|[|]/.test(a.t),
      a,
    );
  }
  for (const [i, [at, place, why]] of DOUBTS.entries()) {
    const a = got.at(i - DOUBTS.length);
    check(
      `whether “${at}” is in ${place} is not sure, and the answer says why`,
      !a.sure && a.t.includes(why) && /: Alone\.$/.test(a.t),
      a,
    );
  }
  check('no page errors', !errs.length, errs.join(' | '));
} finally {
  await br.close();
  await close();
}
done();
