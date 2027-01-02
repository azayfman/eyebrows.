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
/* More graphs, each with the questions about it: [name, address or details, kind]. */
const MORE = [
  // the letters of a province behind a town are no country and no US state
  [
    [
      ['Arno', '50123 Firenze FI, Italia'],
      ['Navigli', 'Via Torino 40, 20123 Milano MI'],
      ['Cala', 'Via Libertà 20, 90143 Palermo (PA)'],
      ['Lario', 'Via Milano 3, 22100 Como, CO'],
      ['Poetto', 'Via Roma 100, 09124 Cagliari CA'],
      ['Arechi', 'Via Nizza 30, 84124 Salerno (SA)'],
      ['Ghirlandina', 'Via Emilia 2, 41121 Modena MO'],
      ['Buonconsiglio', 'Via Belenzani 19, 38122 Trento (TN)'],
      ['Guaiba', 'Rua da Praia 5, Porto Alegre/RS'],
      ['Farol', 'Rua Chile, 15, Salvador - BA'],
      ['Batel', 'Rua XV de Novembro, 120 - Centro, Curitiba - PR, 80020-310'],
      ['Jet', 'Rue du Rhône 50, 1204 Genève GE'],
      ['Marina', '12 Anna Salai, Chennai, TN 600002'],
      ['Saale', '06108 Halle, DE'],
      ['Steel', '600 Grant St, Pittsburgh, PA 15219'],
      ['Golden', '1 Dr Carlton B Goodlett Pl, San Francisco, CA 94102'],
    ],
    [
      [IN + 'Italy?', 'Arno,Navigli,Cala,Lario,Poetto,Arechi,Ghirlandina,Buonconsiglio', true],
      [IN + 'Florence?', 'Arno', true],
      [IN + 'Milan?', 'Navigli', true],
      [IN + 'Palermo, Italy?', 'Cala', true],
      [IN + 'Brazil?', 'Guaiba,Farol,Batel', true],
      [IN + 'Switzerland?', 'Jet', true],
      [IN + 'India?', 'Marina', true],
      [IN + 'Germany?', 'Saale', true],
      [IN + 'Pennsylvania?', 'Steel', true],
      [IN + 'California?', 'Golden', true],
      [IN + 'the United States?', 'Steel,Golden', true],
      ...['Panama', 'Canada', 'Colombia', 'Saudi Arabia', 'Macao', 'Tunisia', 'Serbia', 'Puerto Rico', 'Tennessee'].map(x => [
        `${IN}${x}?`,
        /^This was not answered/,
        false,
      ]),
    ],
  ],
  // small towns with a name that a large one has in some language
  [
    [
      ['Rhone', '26 rue Farnerie, 26000 Valence'],
      ['Isere', '8 place de la Mairie, 38200 Vienne'],
      ['Seeland', 'Rue de la Gare 30, 2502 Bienne'],
      ['Avon', '14 High Street, Salisbury SP1 2NP'],
      ['Savannah', '200 Broad St, Augusta, GA 30901'],
      ['Fame', '1 Market Ave N, Canton, OH 44702'],
      ['Imperador', 'Rua do Imperador 5, Petrópolis - RJ'],
      ['Steelworks', '310 N Main St, Pueblo, CO 81003'],
      ['Tanaro', 'Via Cavour 1, 15121 Alessandria AL'],
      ['Lanterna', 'Salita Santa Caterina 4, 16123 Genova (GE)'],
      ['Prater', 'Mariahilfer Straße 41, 1060 Wien'],
      ['Turia', 'Calle Colón 25, 46004 València, España'],
      ['Spree', 'Torstraße 105, 10119 Berlin'],
    ],
    [
      [IN + 'Valencia, Spain?', 'Turia', true],
      [IN + 'Vienna, Austria?', 'Prater', true],
      [IN + 'Austria?', '', false, 'Prater'],
      [IN + 'Valence?', 'Rhone', false, 'Turia'],
      [IN + 'Genua?', 'Lanterna', true],
      [IN + 'Berlin, Germany?', 'Spree', true],
      [IN + 'Germany?', '', false, 'Spree'],
      ...[
        ...['Harare', 'Augsburg', 'Guangzhou', 'St Petersburg', 'Puebla', 'Alexandria', 'Geneva', 'Berlin, United States'],
        ...['Zimbabwe', 'Russia', 'Egypt', 'China', 'Mexico'],
      ].map(x => [`${IN}${x}?`, /^This was not answered/, false]),
    ],
  ],
  // large towns that are a province as well, and countries that are only said by the postcode or by the region
  [
    [
      ['Alster', 'Jungfernstieg 7, 20354 Hamburg'],
      ['Retiro', 'Calle de Serrano 41, 28001 Madrid'],
      ['Galata', 'İstiklal Cad. 100, Beyoğlu, 34433 İstanbul'],
      ['Paulista', 'Avenida Paulista 1578, São Paulo'],
      ['Pest', '1052 Budapest, Váci utca 19'],
      ['Jordaan', 'Prinsengracht 263, 1016 GV Amsterdam'],
      ['Cam', '4 Market Hill, Cambridge CB2 3NJ'],
      ['Koregaon', 'MG Road, Pune 411001, Maharashtra'],
      ['Marunouchi', '〒100-0005 東京都千代田区丸の内1-9-2'],
      ['Arbat', 'ул. Арбат, д. 12, Москва, 119002'],
    ],
    [
      [IN + 'Germany?', '', false, 'Alster'],
      [IN + 'Spain?', '', false, 'Retiro'],
      [IN + 'Turkey?', '', false, 'Galata'],
      [IN + 'Brazil?', '', false, 'Paulista'],
      [IN + 'Hungary?', '', false, 'Pest'],
      [IN + 'the Netherlands?', 'Jordaan', true],
      [IN + 'the United Kingdom?', 'Cam', true],
      [IN + 'India?', 'Koregaon', true],
      [IN + 'Tokyo, Japan?', 'Marunouchi', true],
      [IN + 'Moscow?', 'Arbat', true],
      [IN + 'the United States?', /^This was not answered/, false],
    ],
  ],
  // names of countries in other languages at the end of a town or a street
  [
    [
      ['Marne', '94410 Saint-Maurice'],
      ['Agaune', '15 rue Saint-Maurice'],
      ['Garonne', '31330 Grenade'],
      ['Ordensritter', 'Haus Malte'],
      ['Elbe', 'Haus Schweden, Hauptstraße 1, 01067 Dresden'],
      ['Port', "12 rue d'Italie, 13006 Marseille"],
      ['Regnitz', 'FREYESLEBENSTR 1 ERLANGEN ALLEMAGNE'],
      ['Isar', 'Marienplatz 1, 80331 München, Deutschland'],
      ['Weser', { City: 'Bremen', Country: 'Deutschland' }],
    ],
    [
      [IN + 'Germany?', 'Regnitz,Isar,Weser', false, 'Elbe'],
      [IN + 'Deutschland?', 'Regnitz,Isar,Weser', false, 'Elbe'],
      ...['Mauritius', 'Grenada', 'Malta', 'Sweden', 'Italy'].map(x => [`${IN}${x}?`, /^This was not answered/, false]),
    ],
  ],
  // towns called like a state, small towns in another state than the large one, and parts of New York
  [
    [
      ['Gold', '317 Broad St, Nevada City, CA 95959'],
      ['Truckee', '100 N Sierra St, Reno, NV 89501'],
      ['Neosho', '1 Main St, Miami, OK 74354'],
      ['Biscayne', '50 Biscayne Blvd, Miami, FL 33132'],
      ['Bricktown', '400 N Robinson Ave, Oklahoma City, OK 73102'],
      ['Oswego', '21 Main St, Phoenix, NY 13135'],
      ['Camelback', '200 W Washington St, Phoenix, AZ 85003'],
      ['Copley', '200 Boylston St, Boston, MA 02116'],
      ['James', '901 E Byrd St, Richmond, VA 23219'],
      ['Citadelle', '2 rue des Jardins, Québec QC G1R 4S9'],
      ['Saguenay', '12 rue Racine, Chicoutimi (Québec) G7H 1P5'],
      ['Lamoille', '900 W Main St, Georgia, VT 05468'],
      ['Mtkvari', 'Rustaveli Ave 12, 0108 Tbilisi, Georgia'],
      ['Steinway', '36-01 35th Ave, Astoria, NY 11106'],
      ['Battery', '200 Vesey St, New York, NY 10281'],
      ['Hall', 'City Hall, New York, NY'],
      ['Minster', '12 Coppergate, York YO1 9NR'],
    ],
    [
      [IN + 'Nevada City?', 'Gold', true],
      [IN + 'Nevada?', /^1 of 17 .*\nTruckee\n/, true],
      [IN + 'Miami, Oklahoma?', 'Neosho', true],
      [IN + 'Miami?', 'Neosho,Biscayne', true],
      [IN + 'Miami and Oklahoma?', 'Neosho,Biscayne,Bricktown', true],
      [IN + 'Phoenix, New York?', 'Oswego', true],
      [IN + 'Boston, Virginia?', /^This was not answered/, false],
      [IN + 'Boston, Virginia and Arizona?', 'Copley,James,Camelback', true],
      [IN + 'Quebec City?', 'Citadelle', true],
      [IN + 'Quebec, Quebec?', 'Citadelle', true],
      [IN + 'Quebec?', 'Citadelle,Saguenay', true],
      [IN + 'Georgia, Vermont?', 'Lamoille', true],
      [IN + 'Tbilisi, Georgia?', 'Mtkvari', true],
      [IN + 'Queens?', 'Steinway', true],
      [IN + 'Manhattan?', 'Battery', false, 'Hall'],
      [IN + 'York?', 'Minster', true],
    ],
  ],
  // towns that are called like a country somewhere, or whose longer name holds that of another
  [
    [
      ['Boulder', 'Nederland, CO 80466'],
      ['Spui', 'Spui 7, 2511 BL Den Haag, Nederland'],
      ['Harbor', '8 Water Street, New London, CT 06320'],
      ['Strand', '1 Strand, London, England'],
      ['Market', '42 Market Ave, Canton'],
      ['Caribe', 'Blvd. Kukulcán Km 9, 77500 Cancún, Q.R.'],
      ['Saale', 'Am Markt 5, 06108 Halle (Saale)'],
      ['Allee', 'Frankfurter Allee 10, 10247 Berlin'],
    ],
    [
      [IN + 'Nederland, Colorado?', 'Boulder', true],
      [IN + 'the Netherlands?', 'Spui', true],
      [IN + 'New London?', 'Harbor', true],
      [IN + 'London?', 'Strand', true],
      [IN + 'Guangzhou?', '', false, 'Market'],
      [IN + 'Changchun?', /^This was not answered/, false],
      [IN + 'Germany?', '', false, 'Saale,Allee'],
      [IN + 'Frankfurt?', /^This was not answered/, false],
    ],
  ],
  // the parts of the United Kingdom
  [
    [
      ['Clyde', '5 Queen Street, Glasgow G1 3DN, Scotland'],
      ['Forth', '12 Princes Street, Edinburgh EH2 2BY'],
      ['Taff', '5 St Mary Street, Cardiff CF10 1AT, Wales, UK'],
      ['Lagan', '10 Donegall Square, Belfast BT1 5GS'],
      ['Isis', '4 High Street, Oxford OX1 4BH'],
      ['Harbour', '100 Macquarie Street, Sydney, New South Wales'],
    ],
    [
      [IN + 'the United Kingdom?', 'Clyde,Forth,Taff,Lagan,Isis', true],
      [IN + 'England?', 'Isis', true],
      [IN + 'Scotland?', 'Clyde,Forth', true],
      [IN + 'Wales?', 'Taff', true],
      [IN + 'Northern Ireland?', 'Lagan', true],
      [IN + 'Glasgow, Scotland?', 'Clyde', true],
    ],
  ],
  // first names that are also what a town is called somewhere
  [
    [
      ['hello@example.com', { From: 'Kyle Roe' }, 'email'],
      ['info@example.com', { From: 'Sam Poe' }, 'email'],
      ['office@example.com', { From: 'Siena Falk' }, 'email'],
      ['desk@example.com', { From: 'Trent Lund' }, 'email'],
      ['press@example.com', { From: 'The press office', Address: 'Hauptstraße 5, 79098 Freiburg' }, 'email'],
      ['Kyle Roe', {}, 'person'],
      ['Sam Poe', {}, 'person'],
      ['Siena Falk', {}, 'person'],
      ['Ann Falk', 'Holstenstraße 5, 24103 Kiel', 'person'],
      ['Bo Lund', 'Vitosha Blvd 89, 1463 Sofia, Bulgaria', 'person'],
      ['Cy Moss', '12 Deansgate, Manchester M3 1AZ, England', 'person'],
    ],
    [
      ['Which emails are from Kyle?', 'hello@example.com', true],
      ['Which emails are from Sam?', 'info@example.com', true],
      ['Which emails are from Siena?', 'office@example.com', true],
      ['Which emails are from Trent?', 'desk@example.com', true],
      ['Which emails are from Freiburg?', 'press@example.com', true],
      ['Which people are from Siena?', '', false],
      ['Which people are from Kiel?', 'Ann Falk', true],
      ['Which people live in Sofia?', 'Bo Lund', true],
      ['Which people are from the rest of England?', /not.*“rest”[^]*Cy Moss/i, false],
    ],
  ],
  // an address that stands in several details, and a town with the country of a namesake
  [
    [
      ['Thames', '1 Fleet Street, London, England'],
      ['Dufferin', { Address: '300 Dufferin Avenue, London', Country: 'Canada' }],
      ['Talbot', { City: 'London', Province: 'ON' }],
      ['Poplar', { Address: '100 N Poplar St, Paris', State: 'TN' }],
      ['Matignon', '23 avenue Matignon, 75008 Paris'],
      ['Latah', { Address: '206 E Third St, Moscow', Country: 'USA' }],
      ['Tverskaya', { City: 'Moscow', Country: 'Russia' }],
      ['Meia', { Address: 'Rua da Barroca 5, Lagos', Country: 'Portugal' }],
      ['Ikeja', { Office: '4 Allen Avenue, Lagos', 'Registered in': 'Nigeria' }],
      ['Swan', '12 High Street, Perth'],
      ['Ancha', 'Calle Ancha 4, 24001 León'],
      ['Liffey', 'St Stephen’s Green 12, Dublin 2'],
      ['Alzette', { Address: '5 rue Neuve, Esch-sur-Alzette', Country: 'Luxembourg' }],
    ],
    [
      [IN + 'London, England?', 'Thames', true],
      [IN + 'London, Canada?', 'Dufferin,Talbot', true],
      [IN + 'London, Ontario?', 'Talbot,Dufferin', true],
      [IN + 'Paris, France?', 'Matignon', true],
      [IN + 'Paris, Tennessee?', 'Poplar', true],
      [IN + 'Moscow, Russia?', 'Tverskaya', true],
      [IN + 'Lagos, Nigeria?', 'Ikeja', true],
      [IN + 'Lagos, Portugal?', 'Meia', false, 'Ikeja'],
      [IN + 'Perth, Australia?', '', false, 'Swan'],
      [IN + 'León, Mexico?', '', false, 'Ancha'],
      [IN + 'Dublin, Ireland?', 'Liffey', true],
      [IN + 'Luxembourg?', 'Alzette', true],
    ],
  ],
  // the name of a firm says where it is only when nothing else does, and then not for sure
  [
    [
      ['China Construction Bank', '103 avenue des Champs-Élysées, 75008 Paris'],
      ['Bank of China', 'Große Gallusstraße 10, 60311 Frankfurt am Main'],
      ['China Trading', { Founded: '1912' }],
      ['Huaxia Metals', '18 Jianguomenwai Street, Beijing, China'],
      ['Ohio Art', '12 rue Lafayette, 31000 Toulouse'],
      ['Ohio Gas', { Founded: '1914' }],
      ['Oslo Shipping', { 'Registered in': 'Liberia' }],
      ['Oslo Salmon', { Founded: '1988' }],
      ['Oslofjord', { Described: 'Shipyard in Oslo, Norway' }],
      ['Bank of Scotland', '1 Boulevard Royal, 2449 Luxembourg'],
      ['Acme (Norway)', { Founded: '1955' }],
    ],
    [
      [IN + 'China?', 'Huaxia Metals', false, 'China Trading'],
      [IN + 'Ohio?', '', false, 'Ohio Gas'],
      [IN + 'Oslo?', 'Oslofjord', false, 'Oslo Salmon'],
      [IN + 'Scotland?', '', false],
      [IN + 'Norway?', 'Oslofjord,Acme (Norway)', true],
      ['Which companies mention Ohio?', 'Ohio Art,Ohio Gas', true],
    ],
  ],
  // the parts of the United Kingdom by a town, a postcode at the border or nothing, and what only has a British postcode
  [
    [
      ['Clyde', '5 Queen Street, Glasgow, UK'],
      ['Forth', { City: 'Edinburgh', Country: 'United Kingdom' }],
      ['Nith', '133 High Street, Dumfries DG1 2QT'],
      ['Gala', 'Town Hall Square, Galashiels TD1 1BA'],
      ['Mold', 'Chester Road 5, Mold CH7 1AP'],
      ['Taff', '1 High Street, Cardiff, United Kingdom'],
      ['Lagan', '5 Royal Avenue, Belfast, UK'],
      ['Irwell', '12 Deansgate, Manchester, UK'],
      ['Dee', 'Watergate Street, Chester CH1 2LE'],
      ['Wye', 'Lion Street, Hay-on-Wye HR3 5AD'],
      ['Mill', '10 Station Road, Ashby, UK'],
      ['Rock', '57/63 Line Wall Road, Gibraltar GX11 1AA'],
      ['Glategny', '1 Glategny Esplanade, St Peter Port GY1 1WR'],
    ],
    [
      [IN + 'England?', 'Irwell,Dee', false, 'Wye,Mill'],
      [IN + 'Scotland?', 'Clyde,Forth,Nith,Gala', false, 'Mill'],
      [IN + 'Wales?', 'Mold,Taff', false, 'Wye,Mill'],
      [IN + 'Northern Ireland?', 'Lagan', false, 'Mill'],
      [IN + 'Edinburgh, Scotland?', 'Forth', true],
      [IN + 'the United Kingdom?', 'Clyde,Forth,Nith,Gala,Mold,Taff,Lagan,Irwell,Dee,Wye,Mill', true],
      [IN + 'Gibraltar?', 'Rock', true],
      [IN + 'Guernsey?', 'Glategny', true],
    ],
  ],
  // regions: written in any language they are sure, a town in them may belong there, and a street or a firm of that name does not
  [
    [
      ['Rosenheim', 'Hauptstraße 5, 83022 Rosenheim, Bayern'],
      ['Passau', { Address: 'Ludwigsplatz 2, Passau', State: 'Bavaria', Country: 'Germany' }],
      ['Isar', 'Marienplatz 8, 80331 München'],
      ['Weser', 'Bayernstraße 5, 28219 Bremen'],
      ['Bavaria Apotheke', 'Lange Straße 3, 30159 Hannover'],
      ['Siena', 'Via Roma 5, 53100 Siena, Toscana'],
      ['Arno', 'Via Cavour 5, 50129 Firenze'],
      ['Tevere', 'Via Toscana 5, 00187 Roma'],
      ['Girona', 'Carrer Major 5, 17001 Girona, Catalunya'],
      ['Retiro', 'Plaza de Cataluña 5, 28002 Madrid'],
      ['Ilhéus', 'Rua Direita 5, Ilhéus, Bahia'],
      ['Londrina', 'Rua Bahia 20, Londrina - PR'],
      ['Colmar', '5 Grand’Rue, 68000 Colmar, Alsace'],
      ['Gare', '5 rue d’Alsace, 75010 Paris'],
      ['Gliwice', 'ul. Zwycięstwa 5, 44-100 Gliwice, Śląsk'],
      ['Silesia Spices', '5 King Street, Leeds LS1 2HQ'],
      ['Ubud', 'Jl. Raya 5, Ubud, Bali 80571'],
      ['Bandung', 'Jl. Asia Afrika 5, Bandung, West Java 40111'],
      ['Ludhiana', 'GT Road 5, Ludhiana, Punjab 141001'],
      ['Macedonio', 'Calle Macedonio 5, 68000 Oaxaca de Juárez'],
      ['Born', 'Passeig del Born 5, 07012 Palma, Mallorca'],
      ['Eixample', 'Passeig de Mallorca 5, 46004 València'],
      ['Armas', 'Plaza de Armas 5, Cusco'],
      ['Arequipa', 'Av. Cuzco 5, Arequipa'],
      ['Prinzipal', 'Prinzipalmarkt 5, 48143 Münster'],
    ],
    [
      [IN + 'Bavaria?', 'Rosenheim,Passau', false, 'Isar'],
      [IN + 'Bavaria, Germany?', 'Rosenheim,Passau', false, 'Isar'],
      [IN + 'Munich, Bavaria?', 'Isar', true],
      [IN + 'Tuscany?', 'Siena', false, 'Arno'],
      [IN + 'Catalonia?', 'Girona', true],
      [IN + 'Cataluña?', 'Girona', true],
      [IN + 'Bahia?', 'Ilhéus', true],
      [IN + 'Alsace?', 'Colmar', true],
      [IN + 'Silesia?', 'Gliwice', true],
      [IN + 'Java?', 'Bandung', true],
      [IN + 'Punjab, India?', 'Ludhiana', true],
      [IN + 'Oaxaca?', 'Macedonio', true],
      [IN + 'Majorca?', /^1 of 25 .* mentions “Majorca” .*\nBorn$/, true],
      [IN + 'Cuzco?', 'Armas', true],
      [IN + 'Westphalia?', '', false, 'Prinzipal'],
    ],
  ],
  // two countries called Congo, and towns in other languages
  [
    [
      ['Gombe', 'Boulevard du 30 Juin 5, Kinshasa, DRC'],
      ['Lingwala', 'Avenue de la Libération 7, Kinshasa, Congo'],
      ['Foch', '5 Avenue Foch, Brazzaville, Congo'],
      ['Boganda', 'Avenue Boganda 5, Bangui, Central African Republic'],
      ['Broad', '40 Broad Street, New York, NY 10004'],
      ['Perdido', '1300 Perdido St, New Orleans, LA 70112'],
      ['Löhr', 'Löhrstraße 20, 56068 Koblenz'],
      ['Ledra', 'Ledra 5, 1011 Nicosia, Cyprus'],
      ['Pemuda', 'Jl. Pemuda 5, Semarang, Jawa Tengah 50132'],
    ],
    [
      [IN + 'Congo-Kinshasa?', 'Gombe,Lingwala', true],
      [IN + 'the Democratic Republic of the Congo?', 'Gombe,Lingwala', true],
      [IN + 'Congo-Brazzaville?', 'Foch', true],
      [IN + 'Kinshasa, Congo?', 'Gombe,Lingwala', true],
      [IN + 'Congo?', 'Gombe,Lingwala,Foch', true],
      [IN + 'the Central African Republic?', 'Boganda', true],
      [IN + 'Central Java?', 'Pemuda', true],
      [IN + 'Nueva York?', 'Broad', true],
      [IN + 'La Nouvelle-Orléans?', 'Perdido', true],
      [IN + 'Coblence?', 'Löhr', true],
      [IN + 'Nikosia?', 'Ledra', true],
    ],
  ],
  // short ways to say the country or the state, and what stands behind a town
  [
    [
      ['Umeda', 'Osaka-shi, Kita-ku, Umeda 1-1-3'],
      ['Malop', '10 Malop St, Geelong Vic 3220'],
      ['Adelaide', '100 Adelaide St, Brisbane Qld 4000'],
      ['Gurb', 'Carrer de Gurb 5, 08500 Vic'],
      ['Aérospatiale', 'BP 5, 31062 Toulouse Cedex 9'],
      ['Leclerc', '5 rue du Maréchal Leclerc, 94410 Saint-Maurice'],
      ['Chapultepec', 'Av. Chapultepec 5, 44100 Guadalajara, Jal.'],
      ['Portici', 'I-39012 Merano BZ, Via Portici 5'],
      ['Rhein', 'Landstrasse 5, 9494 Schaan, FL'],
      ['Huntington', '12 Huntington Dr, San Marino, CA 91108'],
      ['Broadgate', '10 Main St, Nevada City, CA'],
      ['Dauphin', '5 Dauphin St, Mobile, Ala. 36602'],
      ['Frederick', '5 Frederick Street, Port of Spain'],
      ['Cafetal', 'Carrera 14 No. 5, Armenia, Quindío'],
      ['Chianti', 'Via Roma 5, Castelnuovo Berardenga, Toscana'],
      ['Mainzer', 'Mainzer Landstr. 11, 60329 Frankfurt/Main'],
      ['Breisgau', 'Schwarzwaldstr. 8b, D-79102 Freiburg i. Br.'],
      ['Pollet', '5 High Street, St Peter Port, Guernsey GY1 2JU'],
      ['Cony', '16 Cony St, Port Clyde, ME 04855'],
      ['Tay', 'The Old Mill, Perth Road, Dundee DD1 4HN'],
    ],
    [
      [IN + 'Japan?', 'Umeda', true],
      [IN + 'Australia?', 'Malop,Adelaide', true],
      [IN + 'Queensland?', 'Adelaide', true],
      [IN + 'France?', 'Aérospatiale,Leclerc', true],
      [IN + 'Mauritius?', '', false],
      [IN + 'Mexico?', 'Chapultepec', true],
      [IN + 'Italy?', 'Portici,Chianti', true],
      [IN + 'Liechtenstein?', 'Rhein', true],
      [IN + 'Florida?', '', false],
      [IN + 'San Marino, California?', 'Huntington', true],
      [IN + 'Nevada City, California?', 'Broadgate', true],
      [IN + 'Nevada?', '', false],
      [IN + 'Alabama?', 'Dauphin', true],
      [IN + 'Spain?', '', false, 'Gurb'],
      [IN + 'Colombia?', 'Cafetal', true],
      [IN + 'Frankfurt?', 'Mainzer', true],
      [IN + 'Freiburg?', 'Breisgau', true],
      [IN + 'St Peter Port?', 'Pollet', true],
      [IN + 'Inverness, Scotland?', '', false],
    ],
  ],
  // a town with a longer name is another one, and a street is none
  [
    [
      ['Biscayne', '100 SE 2nd St, Miami, FL 33131'],
      ['Collins', '1700 Convention Center Dr, Miami Beach, FL 33139'],
      ['Coral', '10050 NE 2nd Ave, Miami Shores, FL 33138'],
      ['Mapocho', 'Agustinas 1070, Santiago, Chile'],
      ['Heredia', 'Calle Heredia 5, Santiago de Cuba, Cuba'],
      ['Oxford', '3 Oxford Street, East London 5201'],
      ['Lerdo', 'Av. Hidalgo 5, 50000 Toluca de Lerdo, México'],
      ['Poultry', '1 Poultry, London EC2R 8EJ'],
      ['Parliament', '1 Parliament Street, New Delhi 110001'],
      ['Spree', 'Am Kupfergraben 6, 10117 Berlin-Mitte'],
      ['Lodge', '12 Main St, New Berlin, WI 53151'],
      ['Menteng', 'Jl. Surabaya 5, Menteng, Jakarta 10310'],
      ['Manan', '5 Manan-ro, Manan-gu, Anyang-si'],
      ['Liguanea', 'Hope Road 21, Kingston 6, Jamaica'],
      ['Recoleta', 'Av. Santa Fe 1860, C1123AAN Buenos Aires'],
      ['Sierras', 'San Juan 300, 5000 Córdoba, Argentina'],
      ['Chapinero', 'Carrera Cali 5, Bogotá'],
      ['Orizaba Films', 'Orizaba 20, Col. Roma Norte, 06700 CDMX'],
    ],
    [
      [IN + 'Miami?', 'Biscayne', false, 'Coral'],
      [IN + 'Toluca?', 'Lerdo', true],
      [IN + 'Miami Beach?', 'Collins', true],
      [IN + 'Miami Shores?', 'Coral', true],
      [IN + 'Santiago?', 'Mapocho', true],
      [IN + 'London?', 'Poultry', true],
      [IN + 'East London?', 'Oxford', true],
      [IN + 'Delhi?', 'Parliament', true],
      [IN + 'Berlin?', 'Spree', true],
      [IN + 'Surabaya?', '', false],
      [IN + 'Jakarta?', 'Menteng', true],
      [IN + 'Santa Fe?', '', false],
      [IN + 'San Juan?', '', false],
      [IN + 'Cali?', '', false],
      [IN + 'Rome?', '', false],
      [IN + 'Hope?', '', false],
      [IN + 'Anyang?', 'Manan', true],
      ['Which companies are in Hope Road?', 'Liguanea', true],
    ],
  ],
  // three places in a row, where no address is in a “Boston, Texas”
  [
    [
      ['James', '901 E Byrd St, Richmond, VA 23219'],
      ['Bagby', '901 Bagby St, Houston, TX 77002'],
      ['Copley', '200 Boylston St, Boston, MA 02116'],
      ['Isar', 'Marienplatz 8, 80331 München'],
      ['Pike', '85 Pike St, Seattle, WA 98101'],
    ],
    [
      [IN + 'Boston, Texas or Virginia?', 'James,Bagby,Copley', true],
      [IN + 'Virginia, Texas or Bavaria?', 'James,Bagby', false, 'Isar'],
      [IN + 'Boston, Texas?', '', false],
    ],
  ],
  // places called “Lyon, France”, towns behind a street without a comma, and numbers behind a town
  [
    [
      ['Bellecour', {}, 'org', 'Lyon, France'],
      ['Zocodover', {}, 'org', 'Toledo, Spain'],
      ['Beacon', '5 Main St Boston, MA 02110'],
      ['Whitehall', '10 Downing St London SW1A 2AA'],
      ['Camelback', '5 Main Ave Phoenix, AZ'],
      ['Moreno', 'La Plata 1900, Buenos Aires'],
      ['Liffey', 'Dublin 15, Blanchardstown'],
      ['Eulach', 'Winterthur 8400, Zürich'],
      ['Lambrate', 'Via Roma 5 20121 Milano'],
      ['Gila', '15 Church Street Lancaster, CA 93534'],
    ],
    [
      [IN + 'Lyon, France?', 'Bellecour', true],
      [IN + 'Lyon?', 'Bellecour', true],
      [IN + 'France?', 'Bellecour', true],
      [IN + 'Toledo, Spain?', 'Zocodover', true],
      [IN + 'Boston?', 'Beacon', true],
      [IN + 'Boston, Massachusetts?', 'Beacon', true],
      [IN + 'London?', 'Whitehall', true],
      [IN + 'Phoenix?', 'Camelback', true],
      [IN + 'Phoenix, Arizona?', 'Camelback', true],
      [IN + 'La Plata?', 'Moreno', true],
      [IN + 'Dublin?', 'Liffey', true],
      [IN + 'Winterthur?', 'Eulach', true],
      [IN + 'Milan?', 'Lambrate', true],
      [IN + 'Lancaster, California?', 'Gila', true],
    ],
  ],
  // places whose own name holds that of another, and those that are in no list
  [
    [
      ['Berghaven', 'Prins Hendrikstraat 1, Hoek van Holland'],
      ['Cedar', '5 Main Street, New Paris, OH 45347'],
      ['Clarence', '3 Castle Street, Kingston upon Thames KT1 1SS'],
      ['Jumeirah', 'Dubai Marina, Dubai'],
      ['Palmerah', 'Jalan Panjang 5, West Jakarta'],
      ['Carreau', '5 rue de Rivoli, Le Marais, Paris'],
      ['Riachuelo', 'San Luis del Palmar, Corrientes'],
      ['Chelsea', '200 W Adams St, West Village, New York'],
      ['Valira', '5 MAIN STREET, ANDORRA LA VELLA, ANDORRA'],
      ['Retiro', 'Calle Serrano 12, Madrid'],
    ],
    [
      [IN + 'Hoek van Holland?', 'Berghaven', true],
      [IN + 'New Paris?', 'Cedar', true],
      [IN + 'Paris?', 'Carreau', true],
      [IN + 'Kingston upon Thames?', 'Clarence', true],
      [IN + 'Dubai Marina?', 'Jumeirah', true],
      [IN + 'Dubai?', 'Jumeirah', true],
      [IN + 'West Jakarta?', 'Palmerah', true],
      [IN + 'Jakarta?', 'Palmerah', true],
      [IN + 'Le Marais?', 'Carreau', true],
      [IN + 'San Luis del Palmar?', 'Riachuelo', true],
      [IN + 'San Luis?', '', false],
      [IN + 'West Village?', 'Chelsea', true],
      [IN + 'Andorra la Vella?', 'Valira', true],
      [IN + 'Rue de Rivoli?', 'Carreau', true],
      [IN + 'Rue de Rivoli, Paris?', 'Carreau', true],
      [IN + 'Calle Serrano?', 'Retiro', true],
    ],
  ],
  // saints, and regions beside each other
  [
    [
      ['Mounds', '75 Kellogg Blvd, Saint Paul, MN 55102'],
      ['Sunken', '1 Beach Dr, St. Petersburg, FL 33701'],
      ['Neva', 'Nevsky Prospekt 1, Saint Petersburg, Russia'],
      ['Traisen', 'Rathausplatz 1, 3100 Sankt Pölten'],
      ['Neckar', 'Königstraße 1, Stuttgart, Baden-Württemberg'],
      ['Pegnitz', 'Hauptmarkt 1, Nürnberg, Bayern'],
    ],
    [
      [IN + 'St. Paul?', 'Mounds', true],
      [IN + 'Saint Paul?', 'Mounds', true],
      [IN + 'Saint Petersburg, Russia?', 'Neva', true],
      [IN + 'St. Petersburg, Florida?', 'Sunken', true],
      [IN + 'St. Pölten?', 'Traisen', true],
      [IN + 'Bavaria?', 'Pegnitz', true],
      [IN + 'Baden-Württemberg?', 'Neckar', true],
    ],
  ],
  // letters of a state beside the town or the country, each in a detail of its own
  [
    [
      ['Lagoa', { City: 'Florianópolis', State: 'SC', Country: 'Brazil' }],
      ['Parma', { City: 'Milano', Province: 'MI', Country: 'Italy' }],
      ['Mysuru', { City: 'Chennai', State: 'TN', Country: 'India' }],
      ['Swan', { Address: '5 Oak Rd, Perth', State: 'WA' }],
      ['Cumberland', { City: 'Lebanon', State: 'PA' }],
      ['Wabash', { City: 'Peru', State: 'IN' }],
      ['Congaree', { City: 'Columbia', State: 'SC' }],
      ['Puget', { City: 'Seattle', State: 'WA' }],
    ],
    [
      [IN + 'South Carolina?', 'Congaree', true],
      [IN + 'Michigan?', '', false],
      [IN + 'Tennessee?', '', false],
      [IN + 'Brazil?', 'Lagoa', true],
      [IN + 'Italy?', 'Parma', true],
      [IN + 'India?', 'Mysuru', true],
      [IN + 'Perth, Australia?', 'Swan', true],
      [IN + 'the state of Washington?', 'Puget', true],
      [IN + 'Lebanon, Pennsylvania?', 'Cumberland', true],
      [IN + 'the United States?', 'Cumberland,Wabash,Congaree,Puget', true],
      [IN + 'Indiana?', 'Wabash', true],
    ],
  ],
  // the region or the country in front, and regions that are called after their town
  [
    [
      ['Bayou', 'Texas, Houston, 5 Main Street'],
      ['Rioni', 'Georgia, Poti, 12 High Street'],
      ['Colchis', 'Kutaisi, 120 King Ave, Georgia'],
      ['Nazas', 'Cortés, San Pedro Sula'],
      ['Quebrada', 'Calle Balcarce 5, Salta, Salta'],
      ['Borinquen', 'Caguas, 5 Main Street, Puerto Rico'],
      ['Alisio', { City: 'Las Palmas de Gran Canaria', Region: 'Canary Islands' }],
      ['Mactan', 'Osmeña Boulevard 1, Cebu City, Pilipinas'],
      ['Rumorosa', 'Tijuana, Baja California'],
      ['Nasser', { City: 'Khan Yunis', Region: 'Gaza', Country: 'Palestinian Territories' }],
    ],
    [
      [IN + 'Houston, Texas?', 'Bayou', true],
      [IN + 'Texas?', 'Bayou', true],
      [IN + 'Poti, Georgia?', 'Rioni', true],
      [IN + 'Kutaisi, Georgia?', 'Colchis', true],
      [IN + 'San Pedro Sula, Honduras?', 'Nazas', true],
      [IN + 'Salta, Argentina?', 'Quebrada', true],
      [IN + 'Caguas, Puerto Rico?', 'Borinquen', true],
      [IN + 'Las Palmas de Gran Canaria, Spain?', 'Alisio', true],
      [IN + 'Spain?', 'Alisio', true],
      [IN + 'Cebu City, Philippines?', 'Mactan', true],
      [IN + 'Baja California?', 'Rumorosa', true],
      [IN + 'California?', '', false],
      [IN + 'Khan Yunis, Gaza?', 'Nasser', true],
    ],
  ],
  // places with the same town in their names, and longer names that hold the one that is asked for
  [
    [
      ['Scioto', {}, 'org', 'Dublin, Ohio'],
      ['Tassajara', {}, 'org', 'Dublin, California'],
      ['Avery', '5600 Post Road, Dublin, OH 43017'],
      ['Oconee', {}, 'org', 'Dublin, Georgia'],
      ['Caroni', 'Port of Spain, 5 Frederick Street'],
      ['Angelopolis', 'Av. Juárez 45 Puebla, Mexico'],
      ['Delta', 'San Isidro (Buenos Aires)'],
      ['Salado', 'San Miguel del Monte (Buenos Aires)'],
      ['Ubangi', 'Avenue Boganda 5, Bangui, Central African Republic'],
      ['Kivu', 'Avenue Lumumba 2, Bukavu, Congo - Kinshasa'],
      ['Kwilu', 'Avenue Lumumba 9, Bulungu, Congo - Kinshasa'],
      ['Zainul', 'Plot 7, Market Road, Mymensingh'],
      ['Chehalis', 'Washington, Olympia'],
      ['Aliso', '24264 El Toro Rd, Laguna Woods, CA 92637'],
      ['Moulton', '24031 El Toro Rd Laguna Woods California'],
      ['Algiers', 'Rue Didouche 5, Bordj el Kiffan, Algeria'],
      ['Flamingo', '5 Main Road, New Pembroke Pines, United States'],
      ['Harbor', '5 Main Road, New Burlington, Canada'],
    ],
    [
      [IN + 'Dublin, Ohio?', 'Scioto,Avery', true],
      [IN + 'Dublin, California?', 'Tassajara', true],
      [IN + 'Dublin, Georgia?', 'Oconee', true],
      [IN + 'Dublin?', 'Scioto,Tassajara,Avery,Oconee', true],
      [IN + 'Spain?', /^This was not answered/, false],
      [IN + 'Mexico City?', '', false],
      [IN + 'Puebla, Mexico?', 'Angelopolis', true],
      [IN + 'San Isidro, Buenos Aires?', 'Delta', true],
      [IN + 'Bangui, Central African Republic?', 'Ubangi', true],
      [IN + 'Bukavu, Congo - Kinshasa?', 'Kivu', true],
      [IN + 'Mymensingh, Dhaka?', '', false, 'Zainul'],
      [IN + 'Washington?', 'Chehalis', true],
      [IN + 'Laguna?', '', false, 'Aliso,Moulton'],
      [IN + 'Kiffa?', /^This was not answered/, false],
      [IN + 'New Pembroke Pines?', 'Flamingo', true],
    ],
  ],
  // a street, a town and a country that have the name of a region beside the one that is asked for
  [
    [
      ['Volcan', 'C/ Colón 41, David, Panama'],
      ['Gaucha', 'Rua dos Andradas 5, Porto Alegre, Brazil'],
      ['Neckar', 'Königstr. 5, 70173 Stuttgart, Baden-Württemberg'],
      ['Isar', 'Marienplatz 1, 80331 München'],
      ['Farroupilha', 'Rua da Praia, 1250, Porto Alegre'],
      ['Bayou', '1201 Main St Houston'],
      ['Jalapao', 'Porto Nacional, TO, Brazil'],
      ['Nutmeg', "5 Main Street Saint George's, Grenada"],
      ['Ionio', 'Via Lago di Como 5, 74123 Paolo VI'],
    ],
    [
      [IN + 'Chiriquí?', '', false, 'Volcan'],
      [IN + 'Rio Grande do Sul?', '', false, 'Gaucha,Farroupilha'],
      [IN + 'Texas?', '', false, 'Bayou'],
      [IN + 'Tocantins?', '', false, 'Jalapao'],
      [IN + "Saint George's?", 'Nutmeg', true],
      [IN + 'Paolo VI?', 'Ionio', true],
      [IN + 'Bavaria?', '', false, 'Isar'],
    ],
  ],
  // a region with the word for what it is, in the address or in the question, and the state letters of Mexico in front of the country
  [
    [
      ['Lihua', 'No. 888 Lihua Road, Jinhua City, Zhejiang Province, P.R. China'],
      ['Xihu', 'Hangzhou Zhejiang Province China'],
      ['Rhine', 'Hauptstr. 5, Baden, Kanton Aargau, Schweiz'],
      ['Liffey', '5 Main St, Maynooth, Co. Kildare, Ireland'],
      ['Han', 'Yongin-si, Gyeonggi-do 17084, Republic of Korea'],
      ['Volga', 'ul. Lenina 2, Kazan, Respublika Tatarstan, 420111, Russia'],
      ['Cauca', 'Calle 5, Cali, Valle, Colombia'],
      ['Yalu', "Kanggye, Chagang Province, Democratic People's Republic of Korea"],
      ['Grand', '5 Main St, Grand Rapids, Kent County, MI 49503'],
      ['Cloud', 'Broad St 5, Maryland County, Liberia'],
      ['Saltillo', 'Blvd. López 4003, Saltillo, Coah. 25240, México'],
      ['Regio', 'Av. Juárez 5, 64000 Monterrey, N.L., México'],
      ['Reforma', 'Paseo de la Reforma 5, D.F. 06600, México'],
    ],
    [
      [IN + 'Zhejiang?', 'Lihua,Xihu', true],
      [IN + 'Guangdong Province of China?', '', false],
      [IN + 'Aargau?', 'Rhine', true],
      [IN + 'the Canton of Aargau?', 'Rhine', true],
      [IN + 'County Kildare?', 'Liffey', true],
      [IN + 'Kildare?', 'Liffey', true],
      [IN + 'Gyeonggi?', 'Han', true],
      [IN + 'the Republic of Tatarstan?', 'Volga', true],
      [IN + 'Valle?', 'Cauca', true],
      [IN + 'Valle, Honduras?', '', false],
      [IN + 'North Korea?', 'Yalu', true],
      [IN + 'South Korea?', 'Han', true],
      [IN + 'Kent?', '', false],
      [IN + 'the State of Maryland?', '', false],
      [IN + 'Mexico City?', 'Reforma', true],
      [IN + 'Mexico?', 'Saltillo,Regio,Reforma', true],
    ],
  ],
  // the short name that everybody uses, and the same one where it is another town
  [
    [
      ['Quay', '14 Quayside, Newcastle upon Tyne NE1 3DX, United Kingdom'],
      ['Lyme', '5 High St, Newcastle-under-Lyme ST5 1AA, UK'],
      ['Ski', 'Dorfstr. 55, 6580 St. Anton am Arlberg, Austria'],
      ['Chemie', 'Rheinuferstr. 9, 67061 Ludwigshafen am Rhein, Germany'],
      ['Copa', 'Av. Atlântica 5, Rio de Janeiro, Brazil'],
      ['Tango', 'San Martín 5, San Miguel de Tucumán, Argentina'],
      ['Humber', '5 Queen St, Kingston upon Hull, UK'],
      ['Bajio', 'Blvd. López Mateos 5, León de los Aldama, Gto., México'],
      ['Goias', 'Rua 5, Aparecida de Goiânia, Brazil'],
      ['Valle', 'Cra. 5, Guadalajara de Buga, Colombia'],
    ],
    [
      [IN + 'Newcastle?', 'Quay', true],
      [IN + 'Newcastle, England?', 'Quay', true],
      [IN + 'St. Anton?', 'Ski', true],
      [IN + 'Ludwigshafen, Germany?', 'Chemie', true],
      [IN + 'Rio?', 'Copa', true],
      [IN + 'San Miguel?', '', false],
      [IN + 'Kingston?', '', false, 'Humber'],
      [IN + 'Hull?', 'Humber', true],
      [IN + 'León, Mexico?', 'Bajio', true],
      [IN + 'Aparecida, Brazil?', '', false],
      [IN + 'Guadalajara, Mexico?', '', false],
    ],
  ],
];
/* Everyday addresses for towns of all countries, each way of writing them with towns of its own: what is asked, and who then is missing or named wrongly. */
async function everyday() {
  const [G, { plain }, K, { zipState }, { STATES }, { landName }, { regionsNamed }] = await Promise.all(
      ['inv/model', 'inv/questions', 'inv/kinds', 'inv/addresses', 'core/geo', 'core/lands', 'inv/areas'].map(
        x => import(`./js/${x}.js`),
      ),
    ),
    // [number, town, country, postcode, state, its letters] -> the address, the details, or the name of a place
    ways = [
      ['a street, the town and the country', (n, t, l) => `${n} High Street, ${t}, ${l}`],
      ['the postcode in front of the town', (n, t, l, z) => `Main Road ${n}, ${z} ${t}, ${l}`],
      ['the postcode behind the town', (n, t, l, z) => `${n} Station Rd, ${t} ${z}, ${l}`],
      ['no comma behind the street', (n, t, l) => `${n} King St ${t}, ${l}`],
      ['no comma at all', (n, t, l) => `${n} Park Ave ${t} ${l}`],
      ['a number behind the town', (n, t, l) => `${t} ${n}, ${l}`],
      ['the town in front of the street', (n, t, l) => `${t}, Poststr. ${n}, ${l}`],
      ['only capital letters', (n, t, l) => `${n} HIGH STREET, ${t}, ${l}`.toUpperCase()],
      ['the town and the country', (n, t, l) => `${t}, ${l}`],
      ['a place called like the town and the country', (n, t, l) => ({ place: `${t}, ${l}` })],
      ['the town and the country as details', (n, t, l) => ({ City: t, Country: l })],
      ['a street, the town and the country as details', (n, t, l) => ({ Address: `Via Roma ${n}`, City: t, Country: l })],
      ['the town alone', (n, t) => t],
      ['a street in front of a state', (n, t, l, z, s, c) => `${n} Main St, ${t}, ${c}`],
      ['no comma behind the street, a state and a postcode', (n, t, l, z, s, c) => `${n} Main St ${t}, ${c} ${z}`],
      ['a suite, a state and a postcode', (n, t, l, z, s, c) => `${n} Park Ave Suite 200 ${t}, ${c} ${z}`],
      ['no comma at all in front of a state', (n, t, l, z, s, c) => `${n} Oak Rd ${t} ${c}`],
      ['the town and the letters of the state as details', (n, t, l, z, s, c) => ({ City: t, State: c })],
      ['the town, the state and the country as details', (n, t, l, z, s) => ({ City: t, State: s, Country: l })],
    ],
    wrong = [];
  await K.learnPlaces(60000);
  const { data: rows } = await (await fetch('data/cities.json')).json(),
    lands = new Map();
  // the largest towns of each country whose name no other place has
  for (const [name, cc, state] of rows.sort((a, b) => b[5] - a[5])) {
    const l = lands.get(cc) || lands.set(cc, []).get(cc);
    // Brooklyn is in New York City too
    if (
      l.length < (cc === 'US' ? 90 : 5) &&
      K.townsCalled(name).length === 1 &&
      !K.regionsOf(name).length &&
      !K.countryOf(name) &&
      name !== 'New York City'
    )
      l.push([name, landName(cc), state]);
  }
  const all = [...lands].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([cc, l]) => (cc === 'US' ? [] : l)),
    home = lands.get('US');
  let asked = 0;
  ways.forEach(([way, write], i) => {
    const l = i < 13 ? all : home,
      step = Math.floor(l.length / 30),
      towns = Array.from({ length: 30 }, (_, j) => l[(i * 5 + j * step) % l.length]);
    G.M.c = { ...G.blank() };
    towns.forEach(([t, land, c], j) => {
      const zip = c
          ? [...Array(1000).keys()].map(x => `${1000 + x}`.slice(1) + '01').find(z => zipState(z) === c)
          : 20100 + j * 11,
        at = write(j * 7 + 3, t, land, zip, STATES[c], c),
        one = G.add('org', `Zz${j}`, { by: 'Register', facts: at.place ? {} : typeof at === 'string' ? { Address: at } : at });
      if (at.place) G.connect(one, G.add('place', at.place, { by: 'Register' }), 'is in', { by: 'Register' });
    });
    G.changed();
    const ask = (place, fits) => {
      const a = plain(`Which companies are in ${place}?`) || { t: '' },
        named = a.t.split('\n').filter(x => /^Zz\d+$/.test(x)),
        want = towns.flatMap((x, j) => (fits(x) ? [`Zz${j}`] : []));
      asked++;
      if (!a.sure || named.join() !== want.join()) wrong.push([way, place, `wanted ${want}, got ${named}`, a.t.slice(0, 200)]);
    };
    for (const [t, land, c] of towns) {
      ask(t, x => x[0] === t);
      if (way !== 'the town alone') {
        ask(`${t}, ${c ? STATES[c] : land}`, x => x[0] === t);
        // “Georgia” is a country too
        if (c !== 'GA') ask(c ? STATES[c] : land, x => (c ? x[2] === c : x[1] === land));
      }
    }
  });
  // towns whose names have a word that says something else in a question or an address
  const ODD = /^(?:In|Near|The|Business|City of|Lake|Port) |-si$| of | (?:City|Town|West|Center|Centre|DC)$/,
    odd = rows
      .filter(([name, cc]) => ODD.test(name) && landName(cc) && !K.countryOf(name))
      .map(([t, cc]) => [`${t}, ${landName(cc)}`]);
  G.M.c = { ...G.blank() };
  odd.forEach(([at], j) => G.add('org', `Zz${j}`, { by: 'Register', facts: { Address: at } }));
  G.changed();
  for (const [j, [at]] of odd.entries()) {
    const a = plain(`Which companies are in ${at}?`) || { t: '' };
    if (!a.t.split('\n').includes(`Zz${j}`)) wrong.push(['odd names', at, '', a.t.slice(0, 200)]);
  }
  // each of these on its own: [what it is, the address, the place that is asked for, whether the answer names it]
  const alone = [],
    at = ([w, s, e, n], [, , , lat, lon]) => lat >= s && lat <= n && lon >= w && lon <= e;
  // a region with the word for what it is, which its name does not have
  const regions = K.allRegions().filter(
    r => /^(?:Province|Region|County|State|District|Department|Governorate|Canton|Prefecture|Republic)$/.test(r.kind) && !/^(?:US|CA|AU)$/.test(r.cc) && !/^(?:Eastern|Western|Northern|Southern)$|\bCentral\b|\b(?:Province|Region|County|State|District|Prefecture|Republic)\b/.test(r.names), // prettier-ignore
  );
  for (const [i, r] of regions.entries()) {
    const name = r.names.split('/')[0],
      town = i % 4 === 0 && rows.find(c => c[1] === r.cc && at(r.box, c));
    if (!town || K.countryOf(name) || name.includes(landName(r.cc)) || K.townsCalled(name).length) continue;
    const says = [`${name} ${r.kind}`, `${r.kind} of ${name}`, `${name} ${r.kind.toUpperCase()} ${20100 + i}`][(i / 4) % 3];
    alone.push(['regions with their word', `5 Main Road, ${town[0]}, ${says}, ${landName(r.cc)}`, name, true]);
    if (i % 16 === 0) alone.push(['regions with their word', `5 Main Road, ${town[0]}, ${name}, ${landName(r.cc)}`, says.replace(/ \d+$/, ''), true]); // prettier-ignore
  }
  // a town whose name goes on with a river or the like, by the short one: sure where no larger town of its country begins so
  for (const c of rows) {
    const [, name] = /^(.+?)[ -](?:upon|on|am|an der|in der|nad|sur|sous)[ -]\p{Lu}/u.exec(c[0]) || [],
      like = name ? K.townsFrom(K.words(name)).filter(x => x[1] === c[1]) : [];
    if (like.length) alone.push(['short names', `5 Main Road, ${c[0]}, ${landName(c[1])}`, `${name}, ${landName(c[1])}`, c[0] === 'Kingston upon Hull' ? false : like.every(x => x[5] <= c[5])]); // prettier-ignore
  }
  // the letters of a state with a postcode, in front of the country that the capital is called after
  for (const x of 'Saltillo, Coah. 25240|Monterrey, N.L. 64000|Guadalajara, Jal. 44100|Tijuana, B.C. 22000|Puebla, Pue. 72000|Cancún, Q.R. 77500|Mérida, Yuc. 97000|León, Gto. 37000|Querétaro, Qro. 76000|Toluca, Méx. 50000|Hermosillo, SON 83000|Apodaca, NL 66600|Culiacán, Sinaloa 80000|Veracruz, Ver. 91700|Toluca, Estado de México 50000|La Paz, B.C.S. 23000'.split(
    '|',
  ))
    // prettier-ignore
    for (const land of ['México', 'Mexico']) alone.push(['letters in Mexico', `Av. Juárez 5, ${x}, ${land}`, 'Mexico City', false]);
  // a town with ’s in its name, which one side writes without the apostrophe or with a curly one
  for (const name of [...rows.filter(c => /\p{L}['’‘]s(?= )|^Saint John’s$/u.test(c[0])).map(c => `${c[0]}, ${landName(c[1])}`), 'Bishop’s Stortford, UK', 'St. Mary’s, GA 31558', 'R.S. Pora, India']) {
    const [a, b, c] = ['', "'", '’'].map(x => name.replace(/['’‘](?=s(?!\p{L}))/u, x));
    for (const [says, x] of [[a, b], [a, c], [b, a], [b, c], [c, a], [c, b]]) for (const place of [x.split(',')[0], x.replace(/ \d+$/, '')]) alone.push(['towns with ’s', `5 Main Road, ${says}`, place, true]);
  } // prettier-ignore
  // a town called after a saint, by its short name and the country: surely only where no larger one of that country begins so
  const SAINT =
    /^(Santiago|(?:San|Santa?|Santo|São|Sainte?|Sankt|St\.)[ -].+?)[ -](?:de|del|do|da|dos|das|di|am|im|an|in|en|sur|sous|les)[ -]/;
  for (const c of rows) {
    const [, name] = SAINT.exec(c[0]) || [],
      like = name ? K.townsFrom(K.words(name)).filter(x => x[1] === c[1] && x !== c) : [],
      isFar = x => Math.abs(x[3] - c[3]) > 0.3 || Math.abs(x[4] - c[4]) > 0.3;
    if (!name) continue;
    const isOne =
      like.every(x => x[5] < c[5] && K.words(x[0]) !== K.words(name)) && !regionsNamed(K.words(name)).some(r => r.cc === c[1]);
    alone.push(['saints', `5 Main Road, ${c[0]}, ${landName(c[1])}`, `${name}, ${landName(c[1])}`, isOne || (like.some(x => x[5] > c[5] && isFar(x)) ? false : null)]); // prettier-ignore
  }
  for (const [kind, Address, place, sure] of alone) {
    G.M.c = { ...G.blank() };
    G.add('org', 'Zz1', { by: 'Register', facts: { Address } });
    G.add('org', 'Other', { by: 'Register', facts: { Note: 'x' } });
    G.changed();
    const { t } = plain(`Which companies are in ${place}?`) || { t: '' };
    const isSure = t.split('\n').includes('Zz1'),
      isMay = /may belong here\.[^\n]*Zz1/.test(t);
    if ((sure !== null && isSure !== sure) || (kind === 'letters in Mexico' && isMay) || (kind === 'saints' && !isSure && !isMay))
      wrong.push([kind, place, Address, t.slice(0, 200)]);
  }
  const count = Object.fromEntries(['regions with their word', 'short names', 'letters in Mexico', 'towns with ’s', 'saints'].map(k => [k, alone.filter(x => x[0] === k).length])); // prettier-ignore
  return { asked, wrong, towns: all.length + home.length, ways: ways.map(x => x[0]), odd: odd.length, count };
}
try {
  const ctx = await context(br),
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  await p.waitForSelector('.ask input', { timeout: 20000 });
  const got = await p.evaluate(
    async ([companies, asked, twins, askedTwins, places, askedPlaces, abroad, askedAbroad, more, doubts]) => {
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
        // [name, its address or its details, its kind, the place that it is linked to]
        for (const [name, at, kind = 'org', spot] of graph) {
          const n = G.add(kind, name, { by: 'Register', facts: typeof at === 'string' ? { Address: at } : at });
          if (spot) G.connect(n, G.add('place', spot, { by: 'Register' }), 'is in', { by: 'Register' });
        }
        G.changed();
        return questions.map(q => plain(q));
      };
      return [
        ...first,
        ...on(twins, askedTwins),
        ...on(places, askedPlaces),
        ...on(abroad, askedAbroad),
        ...more.flatMap(x => on(...x)),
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
      MORE.map(([graph, l]) => [graph, l.map(x => x[0])]),
      DOUBTS,
    ],
  );
  const names = s => [...s].filter(Boolean).sort().join(),
    onGraph = [...COMPANIES, ...TWINS, ...PLACES, ...ABROAD, ...MORE.flatMap(x => x[0])],
    all = [...ASKED, ...ASKED_TWINS, ...ASKED_PLACES, ...ASKED_ABROAD, ...MORE.flatMap(x => x[1])],
    known = new Set([...onGraph.map(x => x[0]), 'Ann', 'Bob', 'Cleo', 'Dan']);
  for (const [i, [q, want, sure, may = '']] of all.entries()) {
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
  const { asked, towns, ways, wrong, odd, count } = await p.evaluate(everyday);
  check(`everyday addresses: ${ways.length} ways of writing them, with towns of all countries`, asked > 1500 && towns > 900, {
    asked,
    towns,
  });
  const strange = wrong.filter(x => x[0] === 'odd names');
  check(
    `“Sun City West”, “Goyang-si”, “In Salah” and ${odd} other towns are found by their names`,
    odd > 300 && !strange.length,
    strange,
  );
  for (const [kind, what, least] of [
    ['regions with their word', '“Zhejiang Province” and “Canton of Aargau” are found as Zhejiang and Aargau', 200],
    ['short names', 'Newcastle upon Tyne is surely Newcastle, and Newcastle under Lyme only perhaps', 100],
    ['letters in Mexico', '“Saltillo, Coah. 25240, México” is not in Mexico City', 30],
    ['towns with ’s', '“Kings Lynn” and “King’s Lynn” are one town', 100],
    ['saints', '“Santiago, Spain” is the one de Compostela, and “San Miguel, Argentina” perhaps the one de Tucumán', 150],
  ]) {
    const l = wrong.filter(x => x[0] === kind);
    check(
      `${what}: ${count[kind]} of the kind`,
      count[kind] >= least && !l.length,
      l.slice(0, 40).map(x => x.slice(1, 3).join(' | ') + x[3].slice(-90)),
    );
  }
  for (const way of ways) {
    const l = wrong.filter(x => x[0] === way);
    check(
      `everyday addresses, ${way}: each town, its state and its country are found, and nothing else`,
      !l.length,
      l.slice(0, 5),
    );
  }
  check('no page errors', !errs.length, errs.join(' | '));
} finally {
  await br.close();
  await close();
}
done();
