// Writes js/core/districts.js: which names in the list of cities are only a part of one, such as Kreuzberg of Berlin. The list of cities of
// GeoNames (CC BY 4.0) marks most of them (PPLX) but not all, and does not say of which city. OpenStreetMap (ODbL) helps with the rest: it
// knows what kind of place a name is, and the area of which town it lies in. They hardly ever change, so they are part of the code and not
// of the hourly data. Run it by hand: node scripts/districts.mjs [cities15000.txt [answers.json]]
// It asks OpenStreetMap about seven thousand places, which takes half an hour. The answers are kept in the second file, and the next run
// goes on from there.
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
    BE Antwerp: Wilrijk/Merksem/Hoboken/Ekeren/Deurne/Borgerhout/Berchem
    BE Brugge: Sint-Kruis/Sint-Andries/Assebroek
    BE Charleroi: Montignies-sur-Sambre/Marcinelle/Marchienne-au-Pont/Jumet/Gilly
    BE Gent: Wondelgem/Sint-Amandsberg/Mariakerke/Gentbrugge
    BE Leuven: Kessel-Lo/Heverlee/Blauwput
    BE Namur: Jambes
    CA Gatineau: Aylmer
    CA Laval: Val-des-Arbres
    CA Langley: Willoughby
    CA Longueuil: Laflèche
    CA Montréal: Saint-Laurent/Rivière-des-Prairies–Pointe-aux-Trembles
    CA Nanaimo: Harewood
    CA Ottawa: Ottawa_South
    CG Pointe-Noire: Loandjili
    CN Haikou: Xiuying/Qiongshan
    CN Huludao: Lianshan
    CN Nanchong: Gaoping
    CN Nanjing: Xiaolingwei
    CN Qingpu: Xiayang
    CN Shenzhen: Bao'an/Houhai/Shenzhenwan/Lequn
    CN Wanzhou: Pailou/Bai’anba/Shuanghekou/Taibai/Zhoujiaba/Zhonggulou/Chenjiaba/Jiuchi
    CN Yongzhou: Lengshuitan
    DE Dresden: Löbtau
    FR Paris: Croulebarbe
    GB Birmingham: Bartley_Green
    GH Kumasi: Tafo/New_Tafo
    GW Bissau: Reino_de_Bandim/Quelele/Contumo/Plaque
    IN Chennai: Ambattur/Manali/Madhavaram/Maduravoyal/Tiruvottiyūr/Kattivākkam/Kullattūr/Nerkunram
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
    JM Kingston: Half_Way_Tree
    JP Chiba: Makuhari
    JP Hiroshima: Gion
    JP Kawaguchi: Hatogaya-honchō
    JP Kawasaki: Noborito
    JP Kyoto: Arashiyama/Kamigyō-ku
    JP Mishima: Fushimi
    JP Saitama: Yono
    JP Yokohama: Azamino/Sugita
    JP Yokosuka: Kurihama
    KH Phnom_Penh: Boeng_Kak_Pir
    KR Busan: Gijang
    KR Jeju_City: Seodong/Ora-dong
    MR Nouakchott: Ksar/Tevragh_Zeina
    MX León_de_los_Aldama: Medina/Centro_Familiar_la_Soledad/La_Ermita
    MY Johor_Bahru: Taman_Scientex
    MY Kuala_Lumpur: Setapak
    MY Pasir_Gudang: Kampung_Pasir_Gudang_Baru
    MY Petaling_Jaya: SS2/Tropicana_Indah/Damansara_Damai
    MY Shah_Alam: Denai_Alam
    NG Lagos: Obalende/Surulere/Mushin/Shomolu/Ajegunle/Aliayabiagba/Lekki
    PE Arequipa: Ciudad_Satelite/Selva_Alegre
    PE Cusco: Wanchaq/Santiago
    PT Lisbon: Alvalade/Belém/Marvila/Olivais
    PT Porto: Campanhã
    RS Belgrade: Novi_Beograd
    SN Dakar: Yoff
    SN Guédiawaye: N’diareme_limamoulaye
    TR Bursa: Nilüfer
    TW Kaohsiung: Fengshan
    TW New_Taipei_City: Banqiao
    US Honolulu: Waikīkī/Makiki_/_Lower_Punchbowl_/_Tantalus
    US Miami: Allapattah
    US Minneapolis: Longfellow_Community
    VN Vinh: Yên_Vinh/Bến_Thủy`).map(l => {
    const [, cc, city, parts] = l.match(/^(..) (.+?): (.+)$/).map(words);
    return { cc, city, parts: parts.split(/(?<! )\/(?! )/) };
  }),
  /* Towns of their own that one of the lists or the rules below take for a part. */
  TOWNS = lines(`
    AU Banora_Point
    DK Solrød_Strand
    IL East_Jerusalem
    PS East_Jerusalem
    US Cantonment
    ZA Springs`).map(words),
  /* The level of the areas that are one town each, where OpenStreetMap does not use 8 for them. Those above hold several. */
  LEVELS = {
    ...{
      AU: [6],
      CA: [6, 8],
      IE: [7],
      IN: [7, 8],
      IR: [7],
      JP: [7],
      KZ: [6],
      MX: [6, 8],
      MY: [6, 7, 8],
      NL: [10],
      NZ: [6],
    },
    ...{ PH: [6], PT: [7], RU: [6], SE: [7, 8], TH: [6, 7], TR: [6], ZA: [6], CN: [], HT: [], GH: [], PK: [], UA: [10] },
  },
  /* Countries in which such an area hardly holds more than the town itself: what OpenStreetMap does not know as a place is a part too. */
  ONLY = ['CH', 'CZ', 'ES', 'FR', 'MK', 'PL'],
  OUT = new URL('../js/core/districts.js', import.meta.url);

/* ---- the list of GeoNames ---- */
/** A name in small letters, without accents and the words for what it is. */
const KIND =
    /\b(?:the|city|town|municipality|municipal|metropolitan|corporation|urban|okrug|district|commune|kommune?|gemeente|stadt|ayuntamiento|municipio|distrito|comune|borough|gmina|of|de|di)\b/g,
  plain = s =>
    (s || '')
      .normalize('NFD')
      .replace(/\p{M}|[‘’ʻ'`´]/gu, '')
      .toLowerCase()
      .replace(/ł/g, 'l')
      .replace(/ø/g, 'o')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(KIND, ' ')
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

/* ---- what OpenStreetMap says about them ---- */
const keep = process.argv[3],
  known = keep ? JSON.parse(await fs.readFile(keep, 'utf8').catch(() => '{}')) : {};
/** Those that can be parts: the marked ones, and towns close to one that is much larger. */
const asked = all.filter(
    t =>
      t.part ||
      land
        .get(t.cc)
        .some(c => c.pop >= 5e4 && c.pop >= t.pop * 1.5 && c !== t && far(t, c) < Math.min(30, Math.sqrt(c.pop) / 90) + 1),
  ),
  open = asked.filter(t => !known[t.id]);
for (let i = 0; i < open.length; i += 60) {
  const l = open.slice(i, i + 60),
    at = t => `ST_SetSRID(ST_MakePoint(${t.lon},${t.lat}),4326)`,
    box = t => [t.lon - 0.03, t.lat - 0.025, t.lon + 0.03, t.lat + 0.025].map(x => x.toFixed(4)).join(),
    each = f =>
      askOSM(l.map(t => `SELECT ${t.id} AS id, tags->>'name' AS n, tags->>'name:en' AS e, ${f(t)}`).join(' UNION ALL ')),
    // one question with a small box for each is answered from the index, in a second or two
    places = await each(
      t =>
        `tags->>'place' AS k, tags->>'alt_name' AS a, ROUND(ST_Distance(geom::geography, ${at(t)}::geography)) AS d
        FROM postpass_point WHERE geom && ST_MakeEnvelope(${box(t)},4326) AND tags ? 'place'`,
    ),
    areas = await each(
      t => `tags->>'admin_level' AS k FROM postpass_polygon WHERE ST_Intersects(geom,${at(t)}) AND tags ? 'admin_level'`,
    );
  for (const t of l) known[t.id] = { p: [], a: [] };
  for (const r of places.rows) if (r.n) known[r.id].p.push([r.k, r.n, r.e, r.a, +r.d]);
  for (const r of areas.rows) if (r.n) known[r.id].a.push([+r.k, r.n, r.e]);
  if (keep) await fs.writeFile(keep, JSON.stringify(known));
}
const PART = /^(suburb|quarter|neighbourhood|borough|city_block|district)$/,
  TOWN = /^(city|town|village|hamlet|municipality|island)$/;
/** What kind of place it is there: 'part', 'town' or nothing when it is not known, or both. */
function kind(t) {
  const fits = (x, ok) => [x[1], x[2], ...(x[3] || '').split(';')].some(n => n && ok(plain(n))),
    l = known[t.id]?.p || [],
    own = l.filter(x => fits(x, n => n === plain(t.name))),
    k = (own.length ? own : l.filter(x => fits(x, n => t.names.has(n)))).map(x => x[0]);
  return k.some(x => TOWN.test(x)) ? 'town' : k.some(x => PART.test(x)) ? 'part' : '';
}
/** The town in whose area it lies, or nothing when it has one of its own. levels: which areas count, the smallest first. */
function around(t, levels) {
  const l = (known[t.id]?.a || []).filter(x => levels.includes(x[0])).sort((a, b) => b[0] - a[0]);
  for (const [, ...n] of l) {
    const is = n.map(plain).filter(Boolean);
    if (is.some(x => t.names.has(x))) return;
    const city = land
      .get(t.cc)
      .filter(c => c !== t && is.some(x => c.names.has(x)) && far(t, c) < 40)
      // the city and not one of its parts of the same name
      .sort((a, b) => a.part - b.part || far(t, a) - far(t, b))[0];
    if (city) return city;
  }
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
for (const t of asked) {
  const levels = LEVELS[t.cc] || [8];
  if (town(t)) t.part = false;
  else if (t.part && !t.of && !t.numbered) t.of = around(t, [...new Set([...levels, 8, 9, 7, 6])]);
  else if (!t.part) {
    const k = kind(t),
      city = (k === 'part' || (!k && ONLY.includes(t.cc))) && around(t, levels);
    if (city && city.pop >= t.pop * 1.5) Object.assign(t, { part: true, of: city });
  }
}
const whole = Map.groupBy(
  all.filter(c => !c.part),
  c => c.cc,
);
/** The city that draws a part the most: the larger and the closer, the more. One that begins with its name needs no other sign. */
function drawn(p) {
  let best;
  for (const c of whole.get(p.cc) || []) {
    const d = far(p, c),
      own = p.name.startsWith(c.name + ' ') || p.name.startsWith(c.name + '-');
    if (d > FAR || (c.pop < p.pop && !own) || (p.numbered && !own)) continue;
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
/** The whole city of a part, also through a part of it: Mile End is in Le Plateau-Mont-Royal, and that in Montréal. */
function cityOf(p) {
  let c = p;
  for (let i = 0; c?.part && i < 5; i++) c = c.of || drawn(c);
  return c?.part || c === p ? drawn(p) : c;
}
const parts = new Map(),
  names = Map.groupBy(all, c => `${c.name}|${c.cc}`);
let n = 0;
for (const p of all.filter(c => c.part)) {
  const city = cityOf(p);
  if (!city || city.name === p.name) continue;
  // a town of the same name elsewhere in the country stays one, and a part of another city belongs there
  const twin = names.get(`${p.name}|${p.cc}`).length > 1,
    k = `${city.name}|${p.cc}`;
  parts.set(k, [...(parts.get(k) || []), p.name + (twin ? `@${p.lat.toFixed(2)}` : '')]);
  n++;
}
if (n < 2500 || !parts.get('Berlin|DE')?.includes('Kreuzberg') || !parts.get('Paris|FR')?.includes('Gare'))
  throw new Error('This does not look like the lists of GeoNames and OpenStreetMap.');
await fs.writeFile(
  OUT,
  `// Made by scripts/districts.mjs from GeoNames (CC BY 4.0) and OpenStreetMap (© OpenStreetMap contributors, ODbL). Names in the list of
// cities that are parts of one: city|country|its parts.
// "@52.52" behind a name: only the one at this latitude, because there is another of this name in the country.
export const DISTRICTS = \`
${[...parts]
  .map(([k, l]) => `${k}|${l.join(';')}`)
  .sort()
  .join('\n')
  .replace(/[\\`$]/g, '\\$&')}
\`;
`,
);
console.log(`${n} parts of ${parts.size} cities`);
