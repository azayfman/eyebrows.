import { codeName, codeOf, countryOf, inside, isSomewhere, townsNamed, townsCalled, alsoCalled, words } from './kinds.js';
import { STATES } from '../core/geo.js';
// What an address says about its country without naming it: the form of its postcode, the letters of a province, and the language of its
// streets. Many towns have the name of another one: “38200 Vienne” is in France, and “1060 Vienne” is how a Frenchman writes Vienna.

/* The countries whose postcodes have this form: so many digits, in two groups, or digits and two letters. */
const list = s => new Set(s.split(' ')),
  FORMS = {
    3: list('IS TW FO LS MG PG OM BH'),
    4: list('AT BE CH LI DK NO SJ GL HU BG SI LU AU NZ ZA CY PH BD GE AL MK TN MD AM VE PY LV NL PT AR CV MZ NE HT BO ET LR'),
    5: list(
      'DE FR IT ES FI AX GR TR US PR GU VI MX UA HR RS BA ME XK EE LT TH MY ID SA MA DZ EG PK IQ KR PE CU CR UY SE CZ SK LK NP MM KW JO SN ZM KE LA DO GT NI HN MC SM VA TW IL IR MN PL BR PS LY SD AF LB GP MQ GF RE YT PM BT KH SV VN',
    ),
    6: list('RU IN CN SG RO KZ BY KG UZ TJ TM CO EC NG VN MN KH TT'),
    7: list('IL CL JP'),
    '3 2': list('SE CZ SK GR'),
    NL: list('NL'),
    GB: list('GB JE GG IM GI'),
    CA: list('CA'),
    PL: list('PL'),
    PT: list('PT'),
    BR: list('BR'),
    JP: list('JP'),
    AR: list('AR'),
    IE: list('IE'),
  },
  CODED = new Set(Object.values(FORMS).flatMap(x => [...x])),
  /* The forms that only one country has, with the town behind or in front of them. Where a number of a house can look the same, the town
     has to be one of that country. */
  ONLY = [
    // the islands and Gibraltar have British postcodes, and are not in the United Kingdom
    ...Object.entries({ JE: 'JE', GG: 'GY', IM: 'IM', GI: 'GX' }).map(([cc, x]) => [
      cc,
      new RegExp(`(?:^|[ ,])${x}\\d[A-Z\\d]? ?\\d[A-Z]{2}(?=$|,)`),
    ]),
    ['GB', /(?:^|[ ,])(?:GIR ?0AA|(?!JE|GY|IM|GX)[A-PR-UWYZ][A-HK-Y]?\d[A-Z\d]? ?\d[ABD-HJLNP-UW-Z]{2})(?=$|,)/],
    ['NL', /(?:^|, |\bNL[- ])\d{4} ?(?!N[EW]|S[EW])[A-Z]{2} (?=\p{Lu})/u, true],
    ['PL', /(?:^|, |\bPL[- ])\d{2}-\d{3} (?=\p{Lu})/u, true],
    ['PT', /(?:^|, |\bPT?[- ])\d{4}-\d{3} (?=\p{Lu})/u],
    ['PT', /(?:^|[ ,])\d{4}-\d{3}$/, true],
    ['BR', /(?:^|[ ,])\d{5}-\d{3}(?!\d)/],
    ['JP', /〒 ?\d{3}-?\d{4}/],
    ['JP', /(?:^|[ ,])\d{3}-\d{4}$/, true],
    ['AR', /(?:^|[ ,])[A-HJ-NP-Z]\d{4}[A-Z]{3}(?= |,|$)/],
    ['AR', /(?:^|, )[A-HJ-NP-Z]\d{4} (?=\p{Lu})/u, true],
    ['IE', /(?:^|[ ,])(?:[AC-FHKNPRTV-Y]\d{2}|D6W) ?[AC-FHKNPRTV-Y\d]{4}$/, true],
  ];
/** The form of a postcode: “38200” is '5', “411 15” '3 2', “1016 EE” 'NL'. '' for anything else. */
function zipForm(s) {
  const x = String(s)
    .trim()
    .replace(/^(?:[A-Z]{1,3}[-–. ]\s?|〒)(?=\d)/, '');
  if (/^\d{3} \d{2}$/.test(x)) return '3 2';
  if (/^\d{3} \d{3}$/.test(x)) return '6';
  if (/^\d{3,7}$/.test(x)) return String(x.length);
  return (
    (/^\d{4} ?[A-Z]{2}$/.test(x) && 'NL') ||
    (/^\d{2}-\d{3}$/.test(x) && 'PL') ||
    (/^\d{4}-\d{3}$/.test(x) && 'PT') ||
    (/^\d{5}-\d{3}$/.test(x) && 'BR') ||
    (/^\d{3}-\d{4}$/.test(x) && 'JP') ||
    (/^[A-Z]\d[A-Z] ?\d[A-Z]\d$/.test(x) && 'CA') ||
    (/^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/.test(x) && 'GB') ||
    ''
  );
}
/** Whether a country can have a postcode of this form: true, false, or null where nothing is known about it. */
const hasForm = (form, cc) => (!FORMS[form] || !CODED.has(cc) ? null : FORMS[form].has(cc));
/* The first digits from which on a US postcode belongs to a state. */
const ZIPS =
  '005NY006PR010MA028RI030NH039ME050VT055MA056VT060CT070NJ090--100NY150PA197DE200DC201VA202DC206MD220VA247WV270NC290SC300GA320FL340--341FL350AL370TN386MS398GA400KY430OH460IN480MI500IA530WI550MN570SD580ND590MT600IL630MO660KS680NE700LA716AR730OK750TX800CO820WY832ID840UT850AZ870NM885TX889NV900CA962--967HI969--970OR980WA995AK'
    .match(/.{5}/g)
    .map(x => [+x.slice(0, 3), x.slice(3)]);
/** The state that a US postcode belongs to, as two letters. */
export const zipState = zip => ZIPS.findLast(([from]) => +zip.slice(0, 3) >= from)?.[1].replace('--', '') || '';
const ZIP =
  /(?<![\p{L}\p{N}/-])(?:(?:[A-Z]{1,3}[-–]\s?|〒)?(?:\d{5}-\d{3}|\d{4}-\d{3}|\d{2}-\d{3}|\d{3}-\d{4}|\d{3} \d{2,3}|\d{4} ?[A-Z]{2}|\d{3,7})|[A-Z]\d[A-Z] ?\d[A-Z]\d|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})(?![\p{L}\p{N}/-])/u;
/** The postcode that stands beside the town in one part of an address: “38200 Vienne”, “Vienne 38200”. */
const zipIn = x => {
  const m = ZIP.exec(x);
  // “5 rue Nationale” has none, and “1200 Market Street” begins with the number of a house
  return m && (m.index === 0 || m.index + m[0].length === x.length) ? m[0] : '';
};
/* The countries that have streets in these languages, where the word is one of no other language, and others where it can stand too. */
const FRENCH =
    'FR BE CH LU MC CA GP MQ GF RE YT NC PF MA DZ TN SN CI CM ML BF BJ TG NE TD CD CG GA CF GN MG DJ HT LB MR KM RW BI VU',
  SPANISH = 'ES MX AR CO CL PE VE EC BO PY UY CU DO GT HN SV NI CR PA PR GQ',
  PORTUGUESE = 'BR PT AO MZ CV GW ST TL',
  ROADS = [
    [/ (?:via|viale|piazza|piazzale|corso|vicolo|lungomare|localita) \S/, 'IT SM VA CH'],
    [
      / (?:rue|quai|impasse|chemin) |^ \d+ (?:avenue|boulevard|allee) (?!\S{1,2} |road )\S+ | (?:avenue|boulevard|place|allee|route|cours|square) (?:de|du|des|d|l|la|le) /,
      FRENCH,
    ],
    [/ (?:rua|travessa|rodovia|alameda|praca|largo|avenida (?:da|do|dos|das)) /, PORTUGUESE, 'MO IT ES'],
    [/ (?:calle|carrera|carretera|avenida|paseo) /, SPANISH, 'US PH ' + PORTUGUESE],
    [/ (?:strada|calea|bulevardul|str \p{L}+) /u, 'RO MD', 'IT'],
    [/(?:strasse|gasse|platz|allee) |str \d|(?:damm|ufer) \d/, 'DE AT CH LI LU', 'IT BE'],
    [/(?:weg|(?<!sp)ring|markt) \d/, 'DE AT CH LI LU NL BE', 'IT'],
    [/(?:straat|gracht|laan|kade|plein) /, 'NL BE SR AW CW SX BQ', 'ZA FR'],
    [/(?:gatan|vagen) /, 'SE', 'FI AX'],
    [/(?:(?<!bri)gade|vej) /, 'DK GL FO'],
    [/(?:(?<! a)gata|gaten|veien|vei) /, 'NO', 'SJ IS SE'],
    [/ (?:utca|korut) /, 'HU', 'RO SK RS'],
    [/(?:katu|tie) \d/, 'FI'],
    [/ (?:caddesi|cad|sokak|sok|mahallesi|mah|bulvari) /, 'TR', 'CY'],
    [/ (?:ulitsa|prospekt|pereulok) /, 'RU BY UA KZ KG MD', 'BG'],
  ].map(([re, l, more = '']) => [re, { main: list(l), all: list(`${l} ${more}`.trim()) }]);
/** The countries that the streets of an address fit, { main: where they are usual, all }, or null. */
const roadsOf = text => {
  const s = ` ${words(text)} `;
  return ROADS.find(([re]) => re.test(s))?.[1] || null;
};
/* The letters of provinces and the like, as addresses have them: “50123 Firenze FI”, “Porto Alegre/RS”, “8580 Amriswil TG”. For Italy the
   first two digits of the postcodes and the capital, for Brazil the capital, for Switzerland the first digits that they can have. */
const AREAS = {
    IT: 'AG92Agrigento,AL15Alessandria,AN60Ancona,AO11Aosta,AP63Ascoli Piceno,AQ67L’Aquila,AR52Arezzo,AT14Asti,AV83Avellino,BA70Bari,BG24Bergamo,BI13Biella,BL32Belluno,BN82Benevento,BO40Bologna,BR72Brindisi,BS25Brescia,BT76Barletta,BZ39Bolzano,CA09Cagliari,CB86Campobasso,CE81Caserta,CH66Chieti,CL93Caltanissetta,CN12Cuneo,CO22Como,CR26Cremona,CS87Cosenza,CT95Catania,CZ88Catanzaro,EN94Enna,FC47Forlì,FE44Ferrara,FG71Foggia,FI50Firenze,FM63Fermo,FR03Frosinone,GE16Genova,GO34Gorizia,GR58Grosseto,IM18Imperia,IS86Isernia,KR88Crotone,LC23Lecco,LE73Lecce,LI57Livorno,LO26Lodi,LT04Latina,LU55Lucca,MB20Monza,MC62Macerata,ME98Messina,MI20Milano,MN46Mantova,MO41Modena,MS54Massa,MT75Matera,NA80Napoli,NO28Novara,NU08Nuoro,OR09Oristano,PA90Palermo,PC29Piacenza,PD35Padova,PE65Pescara,PG06Perugia,PI56Pisa,PN33Pordenone,PO59Prato,PR43Parma,PT51Pistoia,PU61Pesaro,PV27Pavia,PZ85Potenza,RA48Ravenna,RC89Reggio Calabria,RE42Reggio Emilia,RG97Ragusa,RI02Rieti,RM00Roma,RN47Rimini,RO45Rovigo,SA84Salerno,SI53Siena,SO23Sondrio,SP19La Spezia,SR96Siracusa,SS07Sassari,SU09Carbonia,SV17Savona,TA74Taranto,TE64Teramo,TN38Trento,TO10Torino,TP91Trapani,TR05Terni,TS34Trieste,TV31Treviso,UD33Udine,VA21Varese,VB28Verbania,VC13Vercelli,VE30Venezia,VI36Vicenza,VR37Verona,VT01Viterbo,VV89Vibo Valentia',
    BR: 'ACRio Branco,ALMaceió,APMacapá,AMManaus,BASalvador,CEFortaleza,DFBrasília,ESVitória,GOGoiânia,MASão Luís,MTCuiabá,MSCampo Grande,MGBelo Horizonte,PABelém,PBJoão Pessoa,PRCuritiba,PERecife,PITeresina,RJRio de Janeiro,RNNatal,RSPorto Alegre,ROPorto Velho,RRBoa Vista,SCFlorianópolis,SPSão Paulo,SEAracaju,TOPalmas',
    CH: 'AG4586Aarau,AI9Appenzell,AR9Herisau,BE2346Bern,BL4Liestal,BS4Basel,FR1Fribourg,GE1Genève,GL8Glarus,GR76Chur,JU2Delémont,LU6Luzern,NE2Neuchâtel,NW6Stans,OW6Sarnen,SG98Sankt Gallen,SH8Schaffhausen,SO45Solothurn,SZ68Schwyz,TG89Frauenfeld,TI6Bellinzona,UR6Altdorf,VD1Lausanne,VS13Sion,ZG6Zug,ZH8Zürich',
    DE: 'BB,BE,BW,BY,HB,HE,HH,MV,NI,NW,RP,SH,SL,SN,ST,TH',
    IN: 'AP,AR,AS,BR,CG,CH,CT,DL,GA,GJ,HP,HR,JH,JK,KA,KL,LA,MH,ML,MN,MP,MZ,NL,OD,OR,PB,PY,RJ,SK,TN,TR,TS,UK,UP,UT,WB',
    MX: 'AG,BC,BS,CH,CL,CM,CO,CS,DF,DG,GR,GT,HG,JA,MI,MO,MX,NA,NL,OA,PU,QR,QT,SI,SL,SO,TB,TL,TM,VE,YU,ZA',
    ES: 'AB,AL,AV,BA,BI,BU,CA,CC,CO,CR,CS,CU,GC,GE,GI,GR,GU,HU,IB,LE,LO,LU,MA,MU,NA,OR,OU,PM,PO,SA,SE,SG,SO,SS,TE,TF,TO,VA,VI,ZA',
    RO: 'AB,AG,AR,BC,BH,BN,BR,BT,BV,BZ,CJ,CL,CS,CT,CV,DB,DJ,GJ,GL,GR,HD,HR,IF,IL,IS,MH,MM,MS,NT,OT,PH,SB,SJ,SM,SV,TL,TM,TR,VL,VN,VS',
    NL: 'DR,FL,FR,GE,GR,LI,NB,NH,OV,UT,ZE,ZH',
    ZA: 'EC,FS,GP,LP,MP,NC,NW,WC',
    CN: 'AH,BJ,CQ,FJ,GD,GS,GX,GZ,HA,HB,HE,HI,HL,HN,JL,JS,JX,LN,NM,NX,QH,SC,SD,SH,SN,SX,TJ,XJ,XZ,YN,ZJ',
  },
  AREA = new Map();
for (const [cc, l] of Object.entries(AREAS))
  for (const x of l.split(',')) {
    const [, code, digits, capital] = /^(..)(\d*)(.*)$/.exec(x);
    (AREA.get(code) || AREA.set(code, new Map()).get(code)).set(cc, { digits, capital });
  }
/** Whether the letters of the provinces of a country are known here. */
export const hasAreas = land => codeOf(land) in AREAS;
const plainText = s => s.normalize('NFD').replace(/\p{M}/gu, ''),
  /* Here these letters are a country too whose postcodes look the same, so that they prove nothing behind a town that nobody knows. */
  SAME_FORM = { IT: /^(?:BA|FI|FR|GR|LT|TR)$/, CH: /^(?:AR|BE|GE|LU|NE)$/ };
/** Whether a postcode is one of this province, as far as its first digits say that. */
function zipOfArea(zip, cc, first) {
  const form = zipForm(zip),
    digits = zip.replace(/^\D+/, '');
  if (cc === 'BR') return form === 'BR';
  if (cc === 'IT') return form === '5' && digits.startsWith(first);
  return cc === 'CH' && form === '4' && first.includes(digits[0]);
}
/**
 * What two letters behind a town are, where they can be those of a province: { land } when it is surely in this country, { lands } when it
 * can be there, and null when nothing speaks for it. town: without its postcode, zip: that one, mark: what stands in front of the letters,
 * “(”, “/”, “-”, “,” or “ ”, text: the whole address, named: the country that the address names.
 */
export function areaLand(town, code, { zip = '', mark = ',', text = '', named = '' } = {}) {
  const of = AREA.get(code),
    home = codeName(code);
  if (!of || !town) return null;
  if (named) return of.has(codeOf(named)) ? { land: named } : null;
  const form = zipForm(zip),
    there = !!home && inside(town, home) === true,
    known = isSomewhere(town),
    roads = roadsOf(text),
    marked = mark !== ',',
    us = code in STATES && !(form && hasForm(form, 'US') === false), // the letters can be a state: no postcode says something else
    american = us && townsNamed(town).some(c => c[1] === 'US'),
    may = [];
  for (const [cc, { digits, capital }] of of) {
    if (form && hasForm(form, cc) === false) continue;
    const land = codeName(cc),
      here = known && inside(town, land) === true,
      local = !!roads?.main.has(cc),
      isCapital = !!capital && words(capital) === words(town),
      // “Verona, PA” is not the one in Italy, whose letters are VR
      other = !!capital && !isCapital && [...AREA.values()].some(m => m.has(cc) && words(m.get(cc).capital) === words(town));
    // the postcode is one of this very province: “20090 Assago (MI)”
    if (zipOfArea(zip, cc, digits)) {
      if (isCapital || (here && !there)) return { land };
      if (!known && (mark === ' ' || !SAME_FORM[cc]?.test(code) || (local && !roads.all.has(code)))) return { land };
      if (!known) may.push(land, home);
      continue;
    }
    if (other) continue;
    // “Vitória, ES” is in Brazil, and “Vitoria, ES” may be in Spain
    if (isCapital && (!there || (town.normalize('NFC') === capital && plainText(capital) !== capital))) return { land };
    if (here) {
      // the United States have “PA” and “CO” as well, but hardly behind an Italian street or in brackets
      if (!there && (!us || local || (marked && !american))) return { land };
      may.push(land);
    }
    // a small town that is in no list: “Via Roma 5, Castelvetro (MO)”
    else if (!known && marked && local && [...of.keys()].filter(c => roads.main.has(c)).length === 1 && !roads.main.has(code))
      return { land };
  }
  return may.length ? { lands: [...new Set(may.filter(Boolean))] } : null;
}
/** The country that the form of a postcode alone says, or '': nobody else writes “SP2 7SX” or “1016 EE Amsterdam”. */
export function landByZip(text) {
  const s = text.replace(/\s*\([^()]*\)$/, '');
  for (const [cc, re, known] of ONLY)
    if (
      re.test(s) &&
      (!known ||
        s
          .replace(re, '|')
          .split(/[,|]/)
          .some(x => inside(x.replace(/ \d+ *$/, '').trim() || '-', codeName(cc)) === true))
    )
      return codeName(cc);
  return '';
}
/**
 * The towns that an address can mean with the name that stands in it: [name, country, US state, latitude, longitude, people, whether it is
 * called just so] of each. What the postcode and the language of the street rule out is left away, and odd says that the street fits none
 * of them. text: the whole address, cell: the part of it with the town.
 */
export function townsMeant(name, text, cell, zip = '') {
  const all = new Map(),
    put = (c, very) => {
      const k = `${c[1]} ${c[3]} ${c[4]}`;
      if (!all.has(k)) all.set(k, [...c.slice(0, 6), very]);
    };
  for (const c of townsNamed(name)) put(c, true);
  for (const e of alsoCalled(words(name))) for (const c of e.towns()) put(c, e.own.has(words(name)));
  for (const c of townsCalled(name)) put(c, false);
  const post = zipForm(zip) ? zip : zipIn(cell),
    form = zipForm(post);
  let l = [...all.values()];
  // in the United States the first digits say the state too
  if (form) l = l.filter(c => hasForm(form, c[1]) !== false && (c[1] !== 'US' || zipState(post) === c[2]));
  // “Dublin 2” and “Kingston 6” are districts of a town, and those in North America and Australia are not written like that
  if (/^\D*\p{L} \d{1,2}$/u.test(cell)) l = l.filter(c => !/US|CA|AU/.test(c[1]));
  const roads = roadsOf(text),
    fit = roads ? l.filter(c => roads.all.has(c[1])) : [];
  return { l: fit.length ? fit : l, form, odd: !!roads && !fit.length };
}
/** Whether an address cannot be in a country, by its postcode or the language of its street. */
export const ruledOut = (text, cell, land, zip = '') => {
  const cc = codeOf(land),
    form = zipForm(zip) || zipForm(zipIn(cell));
  return (!!form && hasForm(form, cc) === false) || roadsOf(text)?.all.has(cc) === false;
};
/* The parts of the United Kingdom by the first half of a postcode. The first of these districts lie on both sides of a border, and BF1 is
   that of the army. */
const PART_ZIPS = [
    [[], /^BF/],
    [['england', 'scotland'], /^TD1[25]$/],
    [['england', 'wales'], /^(?:CH4|SY1[035]|HR[35]|LD[78]|NP(?:16|25))$/],
    [['scotland'], /^(?:AB|DD|DG|EH|FK|G|HS|IV|KA|KW|KY|ML|PA|PH|TD|ZE)\d/],
    [['wales'], /^(?:(?:CF|LD|LL|NP|SA)\d|CH[5-8]$|SY(?:1[6-9]|2[0-5])$)/],
    [['northern ireland'], /^BT\d/],
    [['england'], /^/],
  ],
  /* The border of Wales from the south to the north, as latitude and longitude: what lies west of it is in Wales. */
  WELSH = [51.38,-3, 51.56,-3, 51.57,-2.67, 51.85,-2.65, 51.95,-2.97, 52.07,-3.1, 52.2,-3.06, 52.28,-2.98, 52.36,-3.03, 52.5,-3.1, 52.65,-3.04, 52.85,-3.12, 52.92,-3.08, 52.95,-2.96, 53.15,-2.93, 53.22,-2.98, 53.27,-3.1, 53.4,-3.25, 53.45,-3.3]; // prettier-ignore
/** The part of the United Kingdom in which a town of the list lies. */
export function partOfTown([, , , lat, lon]) {
  if (lon < -5.4 && lat > 54 && lat < 55.3) return 'northern ireland';
  // the border of Scotland goes up from the Solway Firth to Berwick
  if (lat > 54.97 + (lon + 3.06) * (lon < -3.06 ? 0.35 : 0.8155)) return 'scotland';
  for (let i = 0; i < WELSH.length - 2; i += 2) {
    const [a, x, b, y] = WELSH.slice(i, i + 4);
    if (lat >= a && lat < b) return lon < x + ((y - x) * (lat - a)) / (b - a) ? 'wales' : 'england';
  }
  return 'england';
}
/** The parts of the United Kingdom that an address can be in, by a name or the postcode in it: [“scotland”], or [] when it says none. */
export function partsOfBritain(text) {
  const named = text
      .split(/[,;/()]/)
      .map(x => words(x).match(/^(england|scotland|wales|northern ireland)(?: and (wales))?$/))
      .findLast(Boolean),
    [, zip] = / ([A-Z]{1,2}\d[A-Z\d]?) ?\d[A-Z]{2}(?=$|,)/.exec(` ${text}`) || [];
  if (named) return named.slice(1).filter(Boolean);
  return zip && !/^(?:JE|GY|IM|GX)/.test(zip) ? [...PART_ZIPS.find(([, re]) => re.test(zip))[0]] : [];
}
/* Large towns as addresses in East Asia begin with them, where nothing stands between the words: “東京都千代田区丸の内1-9-2”. */
const EAST = [
  [/東京都/, 'Tokyo, Japan'],
  [/大阪[府市]/, 'Osaka, Japan'],
  [/京都[府市]/, 'Kyoto, Japan'],
  [/横浜市/, 'Yokohama, Japan'],
  [/名古屋市/, 'Nagoya, Japan'],
  [/北京市/, 'Beijing, China'],
  [/上海市/, 'Shanghai, China'],
  [/广州市|廣州市/, 'Guangzhou, China'],
  [/深圳市/, 'Shenzhen, China'],
  [/香港/, 'Hong Kong'],
  [/[台臺]北市/, 'Taipei, Taiwan'],
  [/서울(?:특별)?시?/, 'Seoul, South Korea'],
  [/부산(?:광역)?시/, 'Busan, South Korea'],
  [/인천(?:광역)?시/, 'Incheon, South Korea'],
];
/* How old addresses shorten the states: “Mobile, Ala. 36602”. */
const SHORT = Object.fromEntries(
    'Ala AL Ariz AZ Ark AR Calif CA Colo CO Conn CT Del DE Fla FL Ga GA Ill IL Ind IN Kan KS Ky KY La LA Mass MA Md MD Mich MI Minn MN Miss MS Mo MO Mont MT Neb NE Nev NV Okla OK Ore OR Pa PA Tenn TN Tex TX Va VA Vt VT Wash WA Wis WI Wyo WY'
      .match(/\S+ \S+/g)
      .map(x => x.split(' ')),
  ),
  /* What an address can end with in place of its country, where the town in front of it is one there. true: nobody else writes it. */
  ENDS = [
    ['MX', /,? (?:Ags|Chih|Chis|Coah|Dgo|Gto|Hgo|Jal|Oax|Pue|Qro|Tamps|Tlax|Yuc|Zac|Edo\.? (?:de )?M[eé]x)\.(?:,? (?:C\.?P\.? ?)?\d{5})?$/, true], // prettier-ignore
    ['MX', /,? (?:Ags|B\.? ?C(?:\. ?S)?|Camp|Chih|Chis|Coah|Col|Dgo|Gto|Gro|Hgo|Jal|Mich|Mor|Nay|N\.? ?L|Oax|Pue|Qro|Q\.? ?R(?:oo)?|S\.? ?L\.? ?P|Sin|Son|Tab|Tamps|Tlax|Ver|Yuc|Zac)\.?(?:,? (?:C\.?P\.? ?)?\d{5})?$/], // prettier-ignore
    ['DO', /,? R\.? ?D\.?$/],
    ['CL', /,? (?:R\.? ?M\.?|Regi[oó]n Metropolitana)$/],
    ['JP', /-(?:shi|to|fu)(?=$|[ ,])/],
    ['KR', /-si(?=$|[ ,])/],
  ],
  READ = new Map(); // what was read already
/** An address as everybody else would write it: with the country that its letters or its short forms say at the end. */
export function inEnglish(value) {
  if (READ.has(value)) return READ.get(value);
  if (READ.size > 2e4) READ.clear();
  const s = spelt(String(value ?? ''));
  READ.set(value, s);
  return s;
}
function spelt(s) {
  if (/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(s)) {
    const at = EAST.find(([re]) => re.test(s));
    return at ? `${s}, ${at[1]}` : s;
  }
  const isLand = countryOf(s.split(',').at(-1)),
    close = land => (isLand ? '' : `, ${land}`);
  // “31062 Toulouse Cedex 9”: the French post for firms. Islands far away have their own countries here
  const post = /^(.*\p{L}) cedex(?: \d{1,2})?(?=$|,)(.*)$/iu.exec(s);
  if (post) return post[1] + post[2] + (/\b9[78]\d{3}\b/.test(s) ? '' : close('France'));
  if (/(?:^|, )(?!9[78])\d{5} Sainte?-\p{Lu}[^,]*$/u.test(s)) return `${s}, France`;
  // “9494 Schaan, FL” and “FL-9494 Schaan” are in Liechtenstein
  const fl = /^(.*?)(FL[- ])?(94(?:8[5-9]|9\d) \p{L}[^,\d]*?)(,? \(?FL\)?)?$/u.exec(s);
  if (fl && (fl[2] || fl[4])) return `${fl[1]}${fl[3]}, Liechtenstein`;
  for (const [cc, re, always] of ENDS) {
    const m = re.exec(s),
      town = m && s.slice(0, m.index).split(/[,/]/).at(-1).replace(/\d[\d-]*/g, '').trim(); // prettier-ignore
    if (town && (always || [...townsNamed(town), ...townsCalled(town)].some(c => c[1] === cc)))
      return s.slice(0, m.index) + (/^[JK]/.test(cc) ? s.slice(m.index + m[0].length) : '') + close(codeName(cc));
  }
  return s
    .replace(/(?<=\p{L},? )(Vic|Qld|Tas|Nsw)\.?(?=,? \d{4}(?:$|,))/u, x => x.replace('.', '').toUpperCase())
    .replace(/(?<=\p{L}, )(\p{Lu}\p{Ll}{1,4})\.(?= \d{5}|$|,)/u, (all, x) => SHORT[x] || all);
}
