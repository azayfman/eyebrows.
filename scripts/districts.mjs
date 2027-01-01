// Writes js/core/districts.js: which names in the list of cities are only a part of one, such as Kreuzberg of Berlin. The list of cities of
// GeoNames (CC BY 4.0) marks most of them (PPLX), but not all, and it marks some towns too; of which city they are it does not say.
// OpenStreetMap (ODbL) and Wikidata (CC0) help with the rest: what kind of place a name is, and the area of which town it lies in. They
// hardly ever change, so they are part of the code and not of the hourly data.
// It also writes scripts/jobs/geonames.json for the job that makes the list of cities: better names for some towns in Japan, and where parts
// are that GeoNames has in the wrong place.
// Run it by hand: node scripts/districts.mjs [cities15000.txt [answers.json]]
// It asks about eleven thousand places, which takes an hour. The answers are kept in the second file, and the next run goes on from there.
import fs from 'node:fs/promises';
import { km } from '../js/core/geo.js';
import { get, unzipFirst } from './helpers.mjs';
import { askOSM } from './osm.mjs';

const NUMBERED = /^\p{Lu}[\p{L}-]+ \d\d( |$)/u, // "Paris 16 Passy" and "Marseille 08", which it does not mark
  FAR = 60, // km from the middle of a city to its parts at most; Tokyo and Moscow reach so far
  words = l => l.trim().replace(/_/g, ' '),
  lines = s =>
    s
      .trim()
      .split('\n')
      .map(l => l.trim()),
  /* Areas that are one city. GeoNames lists their boroughs, wards and districts as towns: [country, area in its codes, city, km from the
     middle at most, towns of their own there]. */
  ONE = lines(`
    GB ENG.GLA London 99
    TH 40 Bangkok 99
    MX 09 Mexico_City 20
    BE BRU Brussels 99
    HK * Hong_Kong 99
    SG * Singapore 99
    IN 07 Delhi 30 New_Delhi
    TR 34 Istanbul 30
    JP 40 Tokyo 15.5 Nishi-Tokyo-shi/Musashino/Chōfu/Komae
    VN 01 Hanoi 12
    VN 79 Ho_Chi_Minh_City 12
    PL 78.1465 Warsaw 99
    CZ 52 Prague 99
    ES 29.M.28079 Madrid 99
    UA 12 Kyiv 99
    RU 48 Moscow 22
    RU 66 Saint_Petersburg 16
    AZ 09 Baku 16
    AE 03 Dubai 25
    PE 15.1501 Lima 10
    CL 12.131 Santiago 15
    CN 22 Beijing 25
    CN 23 Shanghai 20
    TW 04.TPE Taipei 99
    CA 08.3520 Toronto 99
    CA 08.3506 Ottawa 99
    PA 08.0808 Panama_City 20
    SK 02 Bratislava 15
    CU 02 Havana 20
    US DC Washington 99
    MO * Macau 99
    CN 30.4403 Shenzhen 99
    MY 14 Kuala_Lumpur 99 Ampang/SS2/Bandar_Utama
    TR 35 İzmir 12.5
    TR 68 Ankara 13
    TR 07 Antalya 10
    AO 20 Luanda 14.5
    GN 04 Conakry 5
    CI 93 Abidjan 8
    CD 06 Kinshasa 15
    KE 05 Nairobi 14
    BR 07.5300108 Brasília 11.5
    BD 81.3026 Dhaka 14
    VN 48 Da_Nang 7
    VN 31 Haiphong 10
    VN 92 Cần_Thơ 10
    SR 16 Paramaribo 99
    MM 17 Yangon 16.5 Thanlyin/Thanhlyin
    US NY.005 New_York_City 99
    US NY.047 New_York_City 99
    US NY.061 New_York_City 99
    US NY.081 New_York_City 99
    US NY.085 New_York_City 99`).map(l => {
    const [cc, area, city, most, but = ''] = l.split(' ').map(words);
    return { cc, area, city, most: +most, but: but.split('/') };
  }),
  /* Parts that are not found in any other way. */
  ALSO = lines(`
    AU Central_Coast: Umina_Beach
    AU Melbourne: City_of_Port_Phillip/Frankston/Frankston_East
    AU Sydney: Chatswood/Manly
    BE Antwerp: Wilrijk/Merksem/Hoboken/Ekeren/Deurne/Borgerhout/Berchem
    BE Brugge: Sint-Kruis/Sint-Andries/Assebroek
    BE Charleroi: Montignies-sur-Sambre/Marcinelle/Marchienne-au-Pont/Jumet/Gilly
    BE Gent: Wondelgem/Sint-Amandsberg/Mariakerke/Gentbrugge
    BE Leuven: Kessel-Lo/Heverlee/Blauwput
    BE Namur: Jambes
    BR Brasília: Taguatinga
    BY Minsk: Kamiennaja_Horka
    CA Gatineau: Aylmer
    CA Langley: Willoughby
    CA Laval: Val-des-Arbres
    CA Longueuil: Laflèche
    CA Montréal: Saint-Laurent/Rivière-des-Prairies–Pointe-aux-Trembles
    CA Nanaimo: Harewood
    CG Pointe-Noire: Loandjili
    CN Daqing: Longfeng
    CN Foshan: Nanhai/Shiwan
    CN Haikou: Xiuying/Qiongshan
    CN Huludao: Lianshan
    CN Nanchong: Gaoping
    CN Nanjing: Xiaolingwei
    CN Qingpu: Xiayang
    CN Shenzhen: Bao'an/Houhai/Shenzhenwan/Lequn
    CN Wanzhou: Pailou/Bai’anba/Shuanghekou/Taibai/Zhoujiaba/Zhonggulou/Chenjiaba/Jiuchi
    CN Yongzhou: Lengshuitan
    CZ Bohumín: Starý_Bohumín
    DE Dresden: Löbtau
    DZ Algiers: Rais_Hamidou
    FR Paris: Croulebarbe
    GB Birmingham: Bartley_Green
    GB Rochester: Strood
    GH Accra: Teshi_Old_Town/Nungua
    GH Kumasi: Tafo/New_Tafo
    GW Bissau: Reino_de_Bandim/Quelele/Contumo/Plaque
    IE Dublin: South_Dublin
    IN Chennai: Saint_Thomas_Mount/Ambattur/Manali/Madhavaram/Maduravoyal/Tiruvottiyūr/Kattivākkam/Kullattūr/Nerkunram
    IN Coimbatore: Irugūr/Kurichchi/Kuniyamuttūr/Singānallūr/Vadavalli/Tudiyalūr/Srvanampatti/Vilankurichi/Vīrakeralam/Chinnavādampatti/Vellakkinar
    IN Erode: Vīrappanchathiram/Kāsipālaiyam/Sūrampatti/Brāhmana_Periya_Agrahāram
    IN Hyderabad: Malkajgiri/Lal_Bahadur_Nagar/Rāmachandrapuran
    IN Jammu: Jammu_Cantonment
    IN Jamnagar: Bedi
    IN Kannur: Pallikunnu
    IN Kanpur: Kanpur_Cantonment
    IN Kochi: Kanayannur/Kakkanad
    IN Kozhikode: Beypore
    IN Madurai: Tirupparangunram/Paravai/Melmadai/Kannānendal
    IN Mumbai: Borivli/Gorai
    IN Pune: Khadki
    IN Salem: Kondalampatti
    IN Shillong: Laitumkhrah/Nongthymmai
    IN Surat: Amroli
    IN Thiruvananthapuram: Sreekaryam/Kudappanakkunnu
    IN Vellore: Allapuram/Thorapadi/Kalinjur
    IN Visakhapatnam: Vepagunta
    IQ Baghdad: Sadr_City
    IT Taranto: Paolo_VI
    JM Kingston: Half_Way_Tree
    JP Chiba: Makuhari
    JP Hiroshima: Gion
    JP Ishioka: Suginami
    JP Kashihara-shi: Kashiwara
    JP Kawaguchi: Hatogaya-honchō
    JP Kawasaki: Noborito
    JP Kyoto: Arashiyama/Kamigyō-ku
    JP Mishima: Fushimi
    JP Saitama: Yono
    JP Tokyo: Edogawe
    JP Yokohama: Azamino/Sugita
    JP Yokosuka: Kurihama
    KH Phnom_Penh: Boeng_Kak_Pir
    KP Pyongyang: Man’gyŏngdae-ri
    KR Busan: Gijang
    KR Jeju_City: Seodong/Ora-dong
    MA Fes: Fès_al_Bali/New_Fes
    MK Skopje: Kisela_Voda
    MR Nouakchott: Ksar/Tevragh_Zeina
    MX León_de_los_Aldama: Medina/Centro_Familiar_la_Soledad/La_Ermita
    MY Johor_Bahru: Taman_Scientex
    MY Kuala_Lumpur: Setapak
    MY Pasir_Gudang: Kampung_Pasir_Gudang_Baru/Masai
    MY Petaling_Jaya: Kota_Damansara/SS2/Tropicana_Indah/Damansara_Damai
    MY Shah_Alam: Denai_Alam
    NG Lagos: Obalende/Surulere/Mushin/Shomolu/Ajegunle/Aliayabiagba/Lekki
    PE Arequipa: Ciudad_Satelite/Selva_Alegre
    PE Cusco: Wanchaq/Santiago
    PH Caloocan: Bagong_Barrio
    PK Lahore: Model_Town
    PL Bydgoszcz: Fordon
    PT Lisbon: Alvalade/Belém/Marvila/Olivais
    PT Porto: Campanhã
    QA Doha: Nu‘ayjah
    RS Belgrade: Novi_Beograd/Zemun
    SB Honiara: Kola'a
    SE Stockholm: Vasastaden
    SN Dakar: Yoff
    SN Guédiawaye: N’diareme_limamoulaye
    SR Paramaribo: Pontbuiten
    TH Prachin_Buri: Prachin_Buri_Town
    TR Bursa: Nilüfer
    TW Kaohsiung: Fengshan
    TW New_Taipei_City: Banqiao
    TW Tainan: Yongkang
    TW Taoyuan: Bade
    US Centennial: Castlewood
    US Honolulu: Aliamanu_/_Salt_Lakes_/_Foster_Village/Manoa/Kalihi_Valley/Waikīkī/Makiki_/_Lower_Punchbowl_/_Tantalus
    US Metairie: Metairie_Terrace
    US Miami: Allapattah
    US Minneapolis: Longfellow_Community
    VE Caracas: Chacao
    VN Hanoi: Thượng_Cát/Yên_Nghĩa/Tây_Tựu
    VN Vinh: Yên_Vinh/Bến_Thủy`).map(l => {
    const [, cc, city, parts] = l.match(/^(..) (.+?): (.+)$/).map(words);
    return { cc, city, parts: parts.split(/(?<! )\/(?! )/) };
  }),
  /* Towns of their own that one of the lists or the rules below take for a part. */
  TOWNS = lines(`
    DK Solrød_Strand
    GM Bakau
    IL East_Jerusalem
    IT Eppan
    PS East_Jerusalem
    US Cantonment
    ZA Springs`).map(words),
  /* The level of the areas that are one town each, where OpenStreetMap does not use 8 for them. Those above hold several. In Australia the
     areas are parts of the large cities, and in Vietnam whole provinces. */
  LEVELS = Object.fromEntries(
    lines(`
    AU CN GH HT PK VN: none
    CR KW KZ NZ PH RU TR ZA: 6
    DK GR IE IR JP NO PT RS: 7
    HR TH: 6 7
    CA DE GB MX: 6 8
    MY: 6 7 8
    IN SE: 7 8
    UA: 7 10
    US: 7.5 8
    NL: 10
    TW: 4`).flatMap(l => {
      const [cc, levels] = l.split(': ');
      return cc.split(' ').map(c => [c, levels === 'none' ? [] : levels.split(' ').map(Number)]);
    }),
  ),
  /* Countries in which such an area hardly holds more than the town itself: what OpenStreetMap does not know as a place is a part too. */
  ONLY = ['CH', 'CZ', 'ES', 'FR', 'MK', 'PL'],
  OUT = new URL('../js/core/districts.js', import.meta.url),
  BETTER = new URL('./jobs/geonames.json', import.meta.url);

/* ---- the list of GeoNames ---- */
/** A name in small letters, without accents and the words for what it is. */
const KIND =
    /\b(?:the|city|town|municipality|municipal|metropolitan|regional|corporation|council|shire|urban|okrug|raion|hromada|district|commune|kommune?|kommun|gemeente|stadt|ayuntamiento|municipio|distrito|comune|borough|gmina|of|de|di)\b/g,
  plain = s =>
    (s || '')
      .normalize('NFD')
      .replace(/\p{M}|[‘’ʻ'`´]/gu, '')
      .toLowerCase()
      .replace(/ł/g, 'l')
      .replace(/ø/g, 'o')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(KIND, ' ')
      .replace(/(?<!\p{L})(?:городск(?:ой|ого)|муниципальный|округ|город|міська|громада|место|град)(?!\p{L})/gu, ' ')
      .replace(/(?<=\p{Script=Han}{2})[市区區縣]$|(?<=\p{Script=Hangul}{2})[시구군]$/u, '')
      .replace(/\s+/g, ' ')
      .trim(),
  text = process.argv[2]
    ? await fs.readFile(process.argv[2], 'utf8')
    : String(unzipFirst(await get('https://download.geonames.org/export/dump/cities15000.zip', { as: 'buffer' }))),
  all = text
    .split('\n')
    .filter(Boolean)
    .map(l => l.split('\t'))
    .map(c => ({
      id: c[0],
      name: c[1],
      names: new Set([c[1], c[2], ...c[3].split(',')].map(plain).filter(Boolean)),
      cc: c[8] === 'CN' && /^(HK|MO)$/.test(c[9]) ? c[9] : c[8], // as in data/cities.json
      part: c[7] === 'PPLX' || NUMBERED.test(c[1]),
      numbered: NUMBERED.test(c[1]),
      lat: +c[4],
      lon: +c[5],
      pop: +c[14],
      area: c.slice(10, 13).join('.') + '.',
    })),
  land = Map.groupBy(all, c => c.cc),
  far = (a, b) => km(a.lat, a.lon, b.lat, b.lon),
  largest = (cc, name) => {
    const l = (land.get(cc) || []).filter(c => c.name === name).sort((a, b) => b.pop - a.pop);
    if (!l.length) throw new Error(`There is no ${name} in ${cc}.`);
    return l[0];
  },
  town = c => TOWNS.includes(`${c.cc} ${c.name}`);

/* ---- what OpenStreetMap and Wikidata say about them ---- */
const keep = process.argv[3],
  known = keep ? JSON.parse(await fs.readFile(keep, 'utf8').catch(() => '{}')) : {},
  /** So far from its middle a city of this size can have parts, in km: 17 for a million people, 43 at most. */
  reach = (c, by = 70) => Math.min(Math.sqrt(c.pop), 2800) / by + 3,
  own = (l, t) => {
    const fits = (x, ok) => [x[1], x[2], ...(x[3] || '').split(';')].some(n => n && ok(plain(n))),
      same = l.filter(x => fits(x, n => n === plain(t.name)));
    return same.length ? same : l.filter(x => fits(x, n => t.names.has(n)));
  };
/** Those that can be parts: the marked ones, and towns close to one that is much larger. In Japan all, for their names (see below). */
const asked = all.filter(
    t =>
      t.part ||
      t.cc === 'JP' ||
      land.get(t.cc).some(c => c.pop >= 5e4 && c.pop >= t.pop * 1.5 && c !== t && far(t, c) < reach(c)),
  ),
  /** Asks about those that have no answer of this kind yet, n at a time. */
  ask = async (k, n, f, of = asked) => {
    const open = of.filter(t => !known[t.id]?.[k]);
    for (let i = 0; i < open.length; i += n) {
      const l = open.slice(i, i + n),
        got = Map.groupBy(await f(l), x => String(x.id));
      for (const t of l) (known[t.id] ??= {})[k] = (got.get(t.id) || []).map(x => x.is);
      if (keep) await fs.writeFile(keep, JSON.stringify(known));
    }
  },
  point = (lat, lon) => `ST_SetSRID(ST_MakePoint(${lon},${lat}),4326)`,
  box = t => [t.lon - 0.03, t.lat - 0.025, t.lon + 0.03, t.lat + 0.025].map(x => x.toFixed(4)).join(),
  each = async (l, f) =>
    (
      await askOSM(l.map(t => `SELECT ${t.id} AS id, tags->>'name' AS n, tags->>'name:en' AS e, ${f(t)}`).join(' UNION ALL '))
    ).rows.filter(x => x.n);
// one question with a small box for each is answered from the index, in a second or two
await ask('p', 60, async l =>
  (
    await each(
      l,
      t => `tags->>'place' AS k, tags->>'alt_name' AS a, ROUND(ST_Distance(geom::geography, ${point(t.lat, t.lon)}::geography)) AS d,
        ST_Y(geom) AS y, ST_X(geom) AS x FROM postpass_point WHERE geom && ST_MakeEnvelope(${box(t)},4326) AND tags ? 'place'`,
    )
  ).map(r => ({ id: r.id, is: [r.k, r.n, r.e, r.a, +r.d, +(+r.y).toFixed(5), +(+r.x).toFixed(5)] })),
);
// GeoNames can be a kilometre off, and then lies in the next town: the areas are those around the place as OpenStreetMap has it
const spot = t => own(known[t.id].p, t).sort((a, b) => a[4] - b[4])[0];
const around = at => async l =>
  (
    await each(
      l,
      t =>
        `tags->>'admin_level' AS k FROM postpass_polygon WHERE ST_Intersects(geom,${point(...at(t))}) AND tags ? 'admin_level'`,
    )
  ).map(r => ({ id: r.id, is: [+r.k, r.n, r.e] }));
await ask(
  'a',
  60,
  around(t => spot(t)?.slice(5) || [t.lat, t.lon]),
);
// Wikidata knows the numbers of GeoNames: what it calls the place today, and what it lies in
await ask('w', 250, async l =>
  (
    await get('https://query.wikidata.org/sparql', {
      method: 'POST',
      headers: { accept: 'application/sparql-results+json' },
      body: new URLSearchParams({
        query: `SELECT ?id ?i (GROUP_CONCAT(DISTINCT ?t; separator="; ") AS ?is) (GROUP_CONCAT(DISTINCT ?p; separator="; ") AS ?in) WHERE {
          VALUES ?id { ${l.map(t => `"${t.id}"`).join(' ')} } ?i wdt:P1566 ?id.
          OPTIONAL { ?i p:P31 ?s. ?s ps:P31/rdfs:label ?t. FILTER(LANG(?t) = "en") FILTER NOT EXISTS { ?s pq:P582 ?end } }
          OPTIONAL { ?i wdt:P131/rdfs:label ?p. FILTER(LANG(?p) = "en") } } GROUP BY ?id ?i`,
      }),
    })
  ).results.bindings.map(x => ({ id: x.id.value, is: [x.is?.value || '', x.in?.value || ''] })),
);
const PART = /^(suburb|quarter|neighbourhood|borough|city_block|district)$/,
  TOWN = /^(city|town|village|hamlet|municipality|island)$/,
  /* The kinds of Wikidata, which has hundreds: "neighborhood of Tehran", "city in the United States", "human settlement" (says nothing). */
  PARTS =
    /neighbou?rhood|quarter|suburb\b|^borough$|borough (?:of|in) (?!New Jersey)|(?:city|urban|municipal|business) (?:part|district|okrug|quarter|center)|(?:part|section|sector|area) of|(?:community|planning) area|gazetted locality|(?:district|locality) (?:of|in) (?!Turkey|Costa|El Salvador|Ethiopia|Mexico)|subdistrict(?! in China)|municipal arrondissement|cadastral (?:municipality|area)|Ortsteil|Stadtbezirk|Kreis|barangay|corregimiento|mahalle|imada|chōchō|microdistrict|housing|residential area|parish of Venezuela|eldership|ressort/i,
  TOWNS_TOO =
    /^(?!former|dissolved|city municipality|South African|town of China).*\b(?:city|cities|town|municipality(?! section)|commune|comune|village|township|census-designated place|unincorporated community|cantonment|urban-type settlement|metropolis)\b|^borough of New Jersey/i;
/** What kind of place it is in OpenStreetMap: 1 for a part, -1 for a town, 0 when it is not known there, or both. */
function inMap(t) {
  const k = own(known[t.id]?.p || [], t).map(x => x[0]),
    [a, b] = [k.some(x => PART.test(x)), k.some(x => TOWN.test(x))];
  return b ? -1 : a ? 1 : 0;
}
/** The same in Wikidata. */
function inData(t) {
  const k = (known[t.id]?.w || []).flatMap(x => x[0].split('; ')),
    a = k.some(x => PARTS.test(x)),
    b = k.some(x => !PARTS.test(x) && TOWNS_TOO.test(x));
  return a === b ? 0 : a ? 1 : -1;
}
/** The areas around it that bear its own name, and the cities in whose area it lies, the smallest first, both with the level. */
function areas(t) {
  const l = (known[t.id]?.a || []).filter(x => x[0] > 3).sort((a, b) => b[0] - a[0]),
    // "Solna kommun" and "Stockholms kommun"
    has = ([, ...n]) => n.flatMap(x => [plain(x), plain(x?.replace(/s kommun$/, ''))]).filter(Boolean),
    // "Шевченківський район" in the cities of Ukraine is a district
    mine = l.filter(x => !/район/i.test(x[1]) && has(x).some(n => t.names.has(n))).map(x => x[0]),
    cities = l.flatMap(x => {
      const n = has(x),
        c = land
          .get(t.cc)
          .filter(
            c => c !== t && c.name !== t.name && !t.names.has(plain(c.name)) && n.some(y => c.names.has(y)) && far(t, c) < 50,
          )
          // the city and not one of its parts of the same name
          .sort((a, b) => a.part - b.part || far(t, a) - far(t, b))[0];
      return c ? [[x[0], c]] : [];
    });
  return { mine, cities, all: l };
}

/* ---- which are parts, and of what ---- */
for (const o of ONE) {
  const city = largest(o.cc, o.city);
  for (const c of land.get(o.cc))
    if (c !== city && !o.but.includes(c.name) && (o.area === '*' || c.area.startsWith(o.area + '.')) && far(c, city) <= o.most)
      Object.assign(c, { part: true, of: city });
}
for (const o of ALSO) {
  const city = largest(o.cc, o.city);
  for (const n of o.parts) {
    const c = land
      .get(o.cc)
      .filter(c => c.name === n && c !== city)
      .sort((a, b) => far(a, city) - far(b, city))[0];
    if (!c || far(c, city) > FAR) throw new Error(`There is no ${n} near ${o.city}.`);
    Object.assign(c, { part: true, of: city });
  }
}
/* No list is right by itself: GeoNames marks Beverly Hills and Funabashi as parts, and leaves out half the districts of Melbourne. So they
   are weighed against each other. Above nothing it is a part: one that GeoNames marks needs no other sign, any other needs two. */
for (const t of asked) {
  if (town(t)) Object.assign(t, { part: false, of: undefined });
  if (town(t) || t.of || t.numbered) continue;
  const levels = LEVELS[t.cc] || [8],
    { mine, cities, all: l } = areas(t),
    map = inMap(t),
    within = cities.find(([l, c]) => levels.includes(l) && c.pop >= t.pop && (t.part || far(t, c) < reach(c, 55)))?.[1],
    there = within
      ? !map && ONLY.includes(t.cc)
        ? 2
        : 1
      : mine.some(l => levels.includes(l))
        ? -2 // a town with an area of its own
        : l.some(x => levels.includes(x[0]))
          ? t.part
            ? -0.5
            : -1 // in that of another
          : 0;
  t.why = [t.part ? 1 : -1.5, map * 1.5, inData(t), there];
  t.part = t.why.reduce((a, b) => a + b) > 0;
  if (!t.part) continue;
  t.sure = map > 0 && inData(t) > 0;
  t.in = t.cc === 'AU' ? [] : [...cities.filter(x => levels.includes(x[0])), ...cities].map(x => x[1]);
  // the cities it lies in, as Wikidata has it
  if (t.cc !== 'AU')
    for (const n of (known[t.id].w || []).flatMap(x => x[1].split('; ')).map(plain))
      if (n) t.in.push(...land.get(t.cc).filter(c => c !== t && c.names.has(n) && !t.names.has(plain(c.name)) && far(t, c) < 40));
}
/* In Japan GeoNames lists many towns under the name of one of their quarters: Honchō for Funabashi, and Yamashita for Konan. They get the
   name of the town whose area they have. Where the list has that town as well, as with Aihara and Sagamihara, it is a part of it. */
const bare = s =>
    plain(s)
      .replace(/ou|oo|oh(?![aeiouy])/g, 'o') // other ways to write the same name
      .replace(/m(?=[bmp])/g, 'n')
      .replace(/ /g, ''),
  called = [];
for (const t of asked) {
  if (t.cc !== 'JP' || t.part) continue;
  const en = (known[t.id].a || [])
    .find(x => x[0] === 7 && x[2] && x.slice(1).some(n => t.names.has(plain(n))))?.[2]
    .replace(/ (City|Town|Village)$/, '');
  if (!en || bare(en) === bare(t.name) || t.name === 'Aisai') continue;
  const same = land.get('JP').find(c => c !== t && !c.part && bare(c.name) === bare(en) && far(t, c) < 15);
  if (same) Object.assign(t, { part: true, of: same });
  else called.push([t, en]);
}

/** The city that draws a part the most: the larger and the closer, the more. One that begins with its name needs no other sign. */
function drawn(p) {
  let best;
  for (const c of land.get(p.cc)) {
    const d = far(p, c),
      own = p.name.startsWith(c.name + ' ') || p.name.startsWith(c.name + '-');
    if (c.part || d > reach(c, p.sure ? 45 : 70) || (c.pop < p.pop && !own) || (p.numbered && !own)) continue;
    // one in another county or state is hardly ever a part of it: Strood is of Rochester and not of London
    const [a1, a2] = p.area.split('.'),
      [b1, b2] = c.area.split('.'),
      both = /[^0]/.test(a2) && /[^0]/.test(b2),
      apart = a1 !== b1 ? 0.25 : both && a2 !== b2 ? 0.5 : 1,
      pull = (Math.sqrt(c.pop || 1) * apart) / (d + 1) + (own && apart >= 1 && d < 15 ? 1e6 : 0); // the station Lodi in Milan is called after the town
    if (!best || pull > best.pull) best = { c, pull };
  }
  return best?.c;
}
/** The whole city of a part: the one in whose area it lies, or else the one that draws it. Of a marked place without one: nothing. */
function cityOf(p) {
  const whole = p.in?.map(c => (c.part ? c.of : c)).find(c => c && c.pop >= p.pop / 2);
  return p.of || whole || drawn(p);
}
for (const p of all) if (p.part) p.of = cityOf(p);
for (const [t, name] of called) t.name = name;
/* Evington is in Leicester, and GeoNames has it two kilometres further out, in the next town. Where OpenStreetMap has such a part inside of
   its city and GeoNames outside, the list gets the place of OpenStreetMap. */
const astray = all.filter(p => p.of && known[p.id]?.p && spot(p)?.[4] > 1000),
  inCity = (p, k) => known[p.id][k].some(x => x.slice(1).some(n => p.of.names.has(plain(n))));
await ask(
  'b',
  60,
  around(t => [t.lat, t.lon]),
  astray,
);
const moved = astray.filter(p => inCity(p, 'a') && !inCity(p, 'b'));
for (const p of moved) [p.lat, p.lon] = spot(p).slice(5);
const parts = new Map(),
  names = Map.groupBy(all, c => `${c.name}|${c.cc}`);
let n = 0;
for (const p of all.filter(c => c.part)) {
  const city = p.of;
  if (!city || city.name === p.name) continue;
  // a town of the same name elsewhere in the country stays one, and a part of another city belongs there
  const twins = names.get(`${p.name}|${p.cc}`).filter(c => c !== p),
    // Hillside of New York and Hillside in New Jersey lie side by side
    level = twins.some(c => Math.abs(c.lat - p.lat) < 0.03),
    at = twins.length ? '@' + p.lat.toFixed(2) + (level ? '/' + p.lon.toFixed(2) : '') : '',
    k = `${city.name}|${p.cc}`;
  parts.set(k, [...(parts.get(k) || []), p.name + at]);
  n++;
}
if (n < 2500 || !parts.get('Berlin|DE')?.includes('Kreuzberg') || !parts.get('Paris|FR')?.includes('Gare'))
  throw new Error('This does not look like the lists of GeoNames and OpenStreetMap.');
await fs.writeFile(
  OUT,
  `// Made by scripts/districts.mjs from GeoNames (CC BY 4.0), OpenStreetMap (© OpenStreetMap contributors, ODbL) and Wikidata (CC0). Names in
// the list of cities that are parts of one: city|country|its parts.
// "@52.52" behind a name: only the one at this latitude, because there is another of this name in the country. "@40.71/-73.79": the other
// one is as far north.
export const DISTRICTS = \`
${[...parts]
  .map(([k, l]) => `${k}|${l.join(';')}`)
  .sort()
  .join('\n')
  .replace(/[\\`$]/g, '\\$&')}
\`;
`,
);
const list = l => `{\n${l.map(([id, x]) => `    "${id}": ${JSON.stringify(x).replace(',', ', ')}`).join(',\n')}\n  }`;
await fs.writeFile(
  BETTER,
  `{\n  "names": ${list(called.map(([t, name]) => [t.id, name]))},\n  "places": ${list(moved.map(p => [p.id, [+p.lat.toFixed(3), +p.lon.toFixed(3)]]))}\n}\n`,
);
console.log(`${called.length} new names, ${moved.length} new places, ${n} parts of ${parts.size} cities`);
