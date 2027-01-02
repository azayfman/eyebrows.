// Writes js/core/districts.js: which names in the list of cities are only a part of one, such as Kreuzberg of Berlin. The list of cities of
// GeoNames (CC BY 4.0) marks most of them (PPLX), but not all, and it marks some towns too; of which city they are it does not say.
// OpenStreetMap (ODbL) and Wikidata (CC0) help with the rest: what kind of place a name is, and the area of which town it lies in. They
// hardly ever change, so they are part of the code and not of the hourly data.
// It also writes scripts/jobs/geonames.json for the job that makes the list of cities: better names for towns that it has under the name of
// one of their quarters, most of them in Japan and China, where those are that it has in the wrong place, numbers of people that belong to
// another town, and the towns that it has twice.
// Run it by hand: node scripts/districts.mjs [cities15000.txt [answers.json]]
// It asks about forty thousand places, which takes two hours. The answers are kept in the second file, and the next run goes on from there.
import fs from 'node:fs/promises';
import { km, patch } from '../js/core/geo.js';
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
    CN 33 Chongqing 22
    HK * Hong_Kong 99
    SG * Singapore 99
    IN 07 Delhi 30 New_Delhi
    TR 34 Istanbul 30
    JP 40 Tokyo 15.5 Nishi-Tokyo-shi/Tanashichō/Musashino/Sakai/Kamirenjaku/Inokashira/Chōfu/Komae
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
  /* Parts that are not found in any other way. Each lies in the area of its city and has no council of its own, in OpenStreetMap or by
     what the city itself says: the towns that Tiruppur, Hosur, Vellore, Tambaram, Sivakasi, Navsari, Porbandar and Dhanbad took in, the
     districts of Greater Amman, and the old towns of Gwangyang and Geoje. */
  ALSO = lines(`
    AE Abu_Dhabi: Khalifah_A_City
    AU Central_Coast: Umina_Beach
    AU Melbourne: City_of_Port_Phillip/Frankston/Frankston_East
    AU Rockingham: Baldivis
    AU Sydney: Chatswood/Manly
    BE Antwerp: Wilrijk/Merksem/Hoboken/Ekeren/Deurne/Borgerhout/Berchem
    BE Brugge: Sint-Kruis/Sint-Andries/Assebroek
    BE Charleroi: Montignies-sur-Sambre/Marcinelle/Marchienne-au-Pont/Jumet/Gilly
    BE Gent: Wondelgem/Sint-Amandsberg/Mariakerke/Gentbrugge
    BE Leuven: Kessel-Lo/Heverlee/Blauwput
    BE Namur: Jambes
    BR Brasília: Taguatinga
    BR Guarulhos: Jardim_Presidente_Dutra
    BR Tauá: São_João_dos_Inhamuns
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
    CN Hechuan: Yangcheng/Nanjin/Diaoyucheng
    CN Huludao: Lianshan
    CN Nanchong: Gaoping
    CN Nanjing: Xiaolingwei
    CN Qingpu: Xiayang
    CN Shenzhen: Bao'an/Houhai/Shenzhenwan/Lequn
    CN Tangxiang: Longgang
    CN Wanzhou: Pailou/Bai’anba/Shuanghekou/Taibai/Zhoujiaba/Zhonggulou/Chenjiaba/Jiuchi/Wanxian
    CN Yongchuan: Shenglilu/Nandajie/Zhuhai
    CN Xuzhou: Yunlong
    CN Yongzhou: Lengshuitan
    CZ Bohumín: Starý_Bohumín
    DE Dresden: Löbtau
    DE Jena: Lobeda
    DZ Algiers: Rais_Hamidou
    ES Castelló_de_la_Plana: El_Grao
    ES Lasarte: Oria
    FR Paris: Croulebarbe
    GB Amersham: Amersham_on_the_Hill
    GB Basildon: Pitsea
    GB Birmingham: Bartley_Green
    GB Blantyre: High_Blantyre
    GB Hamilton: Meikle_Earnock
    GB Reading: Lower_Earley
    GB Rochester: Strood
    GH Accra: Teshi_Old_Town/Nungua
    GH Kumasi: Tafo/New_Tafo
    GH Tema: Tema_New_Town
    GM Serekunda: Kotu/Manjai_Kunda/New_Jeshwang/Faji_Kunda/Talinding
    GW Bissau: Reino_de_Bandim/Quelele/Contumo/Plaque
    HR Zagreb: Sesvete
    HT Port-de-Paix: Ti_Port-de-Paix
    IE Dublin: South_Dublin
    IN Bengaluru: Electronic_City_Phase_I/Yelahanka/koppana_Agrahara
    IN Bhātpāra: Shyamnagar
    IN Bhopal: Kolar
    IN Chandigarh: Mani_Mājra
    IN Chennai: Saint_Thomas_Mount/Ambattur/Manali/Madhavaram/Maduravoyal/Tiruvottiyūr/Kattivākkam/Kullattūr/Nerkunram
    IN Coimbatore: Irugūr/Kurichchi/Kuniyamuttūr/Singānallūr/Vadavalli/Tudiyalūr/Srvanampatti/Vilankurichi/Vīrakeralam/Chinnavādampatti/Vellakkinar/Idaiyarpālaiyam/Rāmachettipālaiyam/Kālappatti
    IN Dhanbad: Kātrās/Pāthardih/Jāmadoba
    IN Erode: Vīrappanchathiram/Kāsipālaiyam/Sūrampatti/Brāhmana_Periya_Agrahāram
    IN Gwalior: Morār
    IN Hosūr: Jūjūvādi/Mūkondapalli/Avalēpalli/Mattigiri
    IN Hyderabad: Malkajgiri/Lal_Bahadur_Nagar/Rāmachandrapuran/Serilingampalle
    IN Jammu: Jammu_Cantonment
    IN Jamnagar: Bedi
    IN Kannur: Pallikunnu
    IN Kanpur: Kanpur_Cantonment
    IN Kochi: Kanayannur/Kakkanad
    IN Kozhikode: Beypore
    IN Madurai: Tirupparangunram/Paravai/Melmadai/Kannānendal
    IN Mumbai: Borivli/Gorai
    IN Nāgercoil: Āchāripallam_Vāniyakudi
    IN Navsari: Vijalpor
    IN Palakkad: Ambikāpuram
    IN Pimpri-Chinchwad: Pimpri
    IN Porbandar: Chhaya
    IN Pune: Khadki
    IN Salem: Kondalampatti
    IN Shillong: Laitumkhrah/Nongthymmai
    IN Sivakasi: Tiruttangal
    IN Surat: Amroli
    IN Tambaram: Rajakilpakkam/Perunkalattu
    IN Thiruvananthapuram: Sreekaryam/Kudappanakkunnu
    IN Tiruchirappalli: Pāppākurichchi
    IN Tiruppur: Mannarai/Boyampālaiyam/Nallūr/Murugampālaiyam/Andipalayam/Velampālaiyam/Nerupperichchal/Muttanampālaiyam/Vīrapāndi/Chettipālaiyam
    IN Udupi: Malpe
    IN Vellore: Allapuram/Thorapadi/Kalinjur/Kātpādi/Kangeyanallur
    IN Visakhapatnam: Vepagunta/Rasapūdipalem
    IQ Baghdad: Sadr_City
    IR Tehran: Shahrak-e_‘Alā’īn
    IT Taranto: Paolo_VI
    JM Kingston: Half_Way_Tree
    JO Amman: Wādī_as_Sīr/Marj_Al_Hamam/Khuraybat_as_Sūq/Umm_as_Summāq/Al_Jubayhah/Ṣuwayliḥ
    JP Amakusa: Ushibukamachi
    JP Chiba: Makuhari
    JP Hiroshima: Gion
    JP Ishioka: Suginami
    JP Kashihara-shi: Kashiwara
    JP Kawaguchi: Hatogaya-honchō
    JP Kawasaki: Noborito
    JP Kyoto: Arashiyama/Kamigyō-ku
    JP Ōuda-yamaguchi: Haibara-akanedai
    JP Saitama: Yono
    JP Tokyo: Edogawe
    JP Yokohama: Azamino/Sugita
    JP Yokosuka: Kurihama
    KE Mombasa: Jomvu
    KH Phnom_Penh: Boeng_Kak_Pir
    KP Hamhŭng: Hŭngnam
    KP Pyongyang: Man’gyŏngdae-ri
    KR Busan: Gijang
    KR Geoje: Sinhyeon
    KR Gwangyang: Kwangyang
    KR Jeju_City: Seodong/Ora-dong/Ara-dong
    KW Kuwait_City: Ad_Dasmah
    LK Sri_Jayewardenepura_Kotte: Pita_Kotte
    MA Fes: Fès_al_Bali/New_Fes
    MK Skopje: Kisela_Voda
    MR Nouakchott: Ksar/Tevragh_Zeina
    MX Cabo_San_Lucas: Colonia_del_Sol
    MX Cholula: Santiago_Momoxpan
    MX León_de_los_Aldama: Medina/Centro_Familiar_la_Soledad/La_Ermita
    MX Metepec: San_Salvador_Tizatlalli
    MX Tijuana: Villa_del_Prado_2da_Sección
    MY George_Town: Jelutong/Glugor/Kampung_Sungai_Glugur/Ayer_Itam/Relau/Paya_Terubong
    MY Johor_Bahru: Kampung_Kangkar_Teberau/Taman_Scientex
    MY Kuala_Lumpur: Setapak
    MY Malacca: Klebang_Besar/Kampung_Kerubong/Kampung_Tanjung_Minyak/Bukit_Rambai/Kampung_Bukit_Baharu
    MY Pasir_Gudang: Kampung_Pasir_Gudang_Baru/Masai
    MY Petaling_Jaya: Kota_Damansara/SS2/Tropicana_Indah/Damansara_Damai
    MY Rawang: Bandar_Country_Homes/Bandar_Tasik_Puteri
    MY Shah_Alam: Denai_Alam/Kampung_Baru_Subang
    NG Lagos: Obalende/Surulere/Mushin/Shomolu/Ajegunle/Aliayabiagba/Lekki
    NL Heerlen: Hoensbroek
    PE Arequipa: Ciudad_Satelite/Selva_Alegre
    PE Cusco: Wanchaq/Santiago
    PH Angeles_City: Santol
    PH Caloocan: Bagong_Barrio
    PH Navotas: Tanza
    PH Porac: Manibaug_Pasig
    PK Lahore: Model_Town
    PL Bydgoszcz: Fordon
    PS East_Jerusalem: Bayt_Ḩanīnā/Shu‘fāţ
    PT Amadora: Olival
    PT Lisbon: Alvalade/Belém/Marvila/Olivais
    PT Porto: Campanhã
    PT Queluz: Massamá
    PT Vila_Nova_de_Gaia: Santo_Ovídio
    QA Doha: Nu‘ayjah
    RS Belgrade: Novi_Beograd/Zemun
    RU Pushkino: Zavety_Il’icha
    SA Khobar: Thuqbah
    SB Honiara: Kola'a
    SE Stockholm: Vasastaden
    SN Dakar: Yoff
    SN Diourbel: Tiébo
    SN Guédiawaye: N’diareme_limamoulaye
    SR Paramaribo: Pontbuiten
    TH Phuket: Ban_Talat_Yai/Ban_Talat_Nua
    TH Prachin_Buri: Prachin_Buri_Town
    TR Adana: Kireçocağı
    TR Adıyaman: Altınşehir
    TR Bursa: Nilüfer
    TW Kaohsiung: Fengshan
    TW New_Taipei_City: Banqiao
    TW Tainan: Yongkang
    TW Taoyuan: Bade
    UA Odesa: Cheremushky
    US Centennial: Castlewood
    US Frisco: The_Trails_of_Frisco
    US Homer_Glen: Goodings_Grove
    US Honolulu: Aliamanu_/_Salt_Lakes_/_Foster_Village/Manoa/Kalihi_Valley/Waikīkī/Makiki_/_Lower_Punchbowl_/_Tantalus/Diamond_Head_/_Kapahulu_/_Saint_Louis_Heights
    US Jurupa_Valley: Rubidoux
    US Metairie: Metairie_Terrace
    US Miami: Allapattah/Flagami
    US Millcreek: East_Millcreek
    US Minneapolis: Longfellow_Community
    US San_Francisco: Bayview-Hunters_Point
    VE Caracas: Chacao
    VN Hanoi: Thượng_Cát/Yên_Nghĩa/Tây_Tựu
    VN Vinh: Yên_Vinh/Bến_Thủy
    ZA Durban: Ntuzuma`).map(l => {
    const [, cc, city, parts] = l.match(/^(..) (.+?): (.+)$/).map(words);
    return { cc, city, parts: parts.split(/(?<! )\/(?! )/) };
  }),
  /* Towns of their own that one of the lists or the rules below take for a part. */
  TOWNS = lines(`
    DK Solrød_Strand
    ES Playa_del_Ingles
    GM Bakau
    IL East_Jerusalem
    IN Anakapalle
    IN Rānīganj
    IT Eppan
    JP Kamirenjaku
    MY Padang_Rengas
    PS East_Jerusalem
    TW Beidou
    US Bostonia
    US Cantonment
    US Old_Bridge
    ZA Springs`).map(words),
  /* The level of the areas that are one town each, where OpenStreetMap does not use 8 for them. Those above hold several. In Australia the
     areas are parts of the large cities, and in Vietnam whole provinces. */
  LEVELS = Object.fromEntries(
    lines(`
    AU CN HT PK VN: none
    CR KW KZ NZ PH RU TR ZA: 6
    DK GR IE IR JP NO PT RS: 7
    HR TH: 6 7
    CA DE GB MX: 6 8
    MY: 6 7 8
    IN SE: 7 8
    UA: 7 10
    US: 7.5 8
    NL: 10
    KR: 4 6
    KP PR: 6
    AE: 6 8
    TW: 4`).flatMap(l => {
      const [cc, levels] = l.split(': ');
      return cc.split(' ').map(c => [c, levels === 'none' ? [] : levels.split(' ').map(Number)]);
    }),
  ),
  /* Countries in which such an area hardly holds more than the town itself: what OpenStreetMap does not know as a place is a part too. */
  ONLY = ['CH', 'CZ', 'ES', 'FR', 'MK', 'PL'],
  /* Towns that the list has far from their middle. OpenStreetMap and Wikidata both have them here, and here are the town hall or more
     shops, schools and banks than where the list has them. The mark alone is not enough: that of Kigali stands in a suburb. By its number
     the smaller one of two of a name: Hekou at the bridge to Vietnam, which the list has on the other side. */
  AT = lines(`
    AE Dubai 25.265 55.292
    AU Hervey Bay -25.299 152.853
    BD Gopālganj 23.005 89.83
    BR Brasília -15.794 -47.883
    CA Abbotsford 49.052 -122.329
    CA Burlington 43.325 -79.797
    CA Saanich 48.459 -123.376
    CA Surrey 49.191 -122.849
    CF Bimbo 4.323 18.525
    CN Bei’an 48.24 126.508
    CN Feicheng 36.184 116.765
    CN 1808588 22.511 103.959
    CN Huangmei 30.076 115.934
    CN Huangshi 30.203 115.033
    CN Huazhou 21.667 110.635
    CN Hulan 45.973 126.601
    CN Maguan 23.016 104.392
    CN Nantong 31.983 120.891
    CN Pizhou 34.34 118.007
    CN Shenqiu 33.396 115.09
    CN Tianfu 37.195 122.083
    CN Wujiang 31.142 120.641
    CN Xuzhou 34.267 117.181
    DZ Algiers 36.773 3.059
    EG 6th of October City 29.972 30.941
    ID Palembang -2.989 104.757
    ID Subulussalam 2.64 98.005
    ID Timika -4.548 136.89
    IN Bhilai 21.212 81.373
    IN Haldia 22.028 88.063
    IN Mangaluru 12.87 74.843
    IN Secunderabad 17.434 78.501
    IN Visakhapatnam 17.694 83.292
    JP Ebina 35.446 139.391
    JP Imizu 36.73 137.075
    JP Kanazawa 36.562 136.657
    JP Maizuru 35.475 135.386
    JP Makinohara 34.74 138.225
    JP Midori 36.395 139.281
    JP Sagamihara 35.572 139.373
    JP Takizawa 39.735 141.077
    JP Yame 33.212 130.558
    KR Busan 35.18 129.075
    KR Geoje 34.88 128.621
    KR Sejong 36.48 127.289
    KR Yangju 37.785 127.046
    KZ Astana 51.128 71.43
    KZ Oral 51.204 51.371
    MX Manzanillo 19.051 -104.316
    MX Tampico 22.216 -97.858
    NP Pokhara 28.209 83.991
    PH Antipolo 14.587 121.176
    PH Sagay 10.896 123.415
    PT Sintra 38.798 -9.388
    RU Tolyatti 53.51 49.419
    SA Riyadh 24.639 46.716
    TZ Kibaha -6.786 38.992
    US Fort Wayne 41.08 -85.139
    US Menifee 33.686 -117.178
    US Sunrise 26.167 -80.279
    UZ Angren 41.021 70.079
    UZ Tashkent 41.312 69.279
    VN Chí Linh 21.107 106.387
    VN Ho Chi Minh City 10.774 106.717
    VN Kỳ Anh 18.047 106.376`).map(l => {
    const [, cc, name, lat, lon] = l.match(/^(..) (.+) (\S+) (\S+)$/);
    return [cc, words(name), +lat, +lon];
  }),
  /* Towns that it has twice, by number: the second time in the wrong place, as Komárno 40 km further north, or a few streets on. */
  TWICE = `
    110059 129664 142496 144794 193627 1332083 1335232 1679136 1711082 1811619 2033824 2241372 3059435 3403941 3428068 3456483 3621505
    3688452 3896924 5406421 6861211 7521348 8134081 8556321 10303650 11003038 12640357 12718630`
    .trim()
    .split(/\s+/),
  /* Numbers of people that belong to another town, or to all of the country around: Kumakogen with those of Shinagawa. From Wikidata
     and OpenStreetMap. */
  COUNT = {
    195272: 91778, // Kakamega
    1183460: 62191, // Bannu
    1790842: 1382713, // Wuzhong
    1798425: 460726, // Pujiang
    1849733: 3308, // Ogimi
    1852139: 7302, // Kumakogen
    9188982: 10714, // Meiwa
  },
  OUT = new URL('../js/core/districts.js', import.meta.url),
  BETTER = new URL('./jobs/geonames.json', import.meta.url);

/* ---- the list of GeoNames ---- */
/** A name in small letters, without accents and the words for what it is. */
const KIND =
    /\b(?:the|city|town|municipality|municipal|metropolitan|regional|corporation|limits|council|shire|urban|okrug|raion|hromada|district|commune|kommune?|kommun|gemeente|stadt|ayuntamiento|municipio|distrito|comune|borough|gmina|majlis|perbandaran|bandaraya|stad|^grad|of|de|di)\b/g,
  plain = s =>
    (s || '')
      .normalize('NFD')
      .replace(/\p{M}|[‘’ʻ'`´]/gu, '')
      .toLowerCase()
      .replace(/ł/g, 'l')
      .replace(/ø/g, 'o')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(KIND, ' ')
      // without accents "городской" has no й
      .replace(/(?<!\p{L})(?:городск(?:ои|ого)|муниципальныи|округ|город|міська|громада|место|град)(?!\p{L})/gu, ' ')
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
      pop: COUNT[c[0]] || +c[14],
      code: c[7],
      han: c[3].split(',').filter(n => /^\p{Script=Han}+$/u.test(n) && n !== '城关镇'),
      area: c.slice(10, 13).join('.') + '.',
    }))
    .filter(c => !TWICE.includes(c.id)),
  land = Map.groupBy(all, c => c.cc),
  far = (a, b) => km(a.lat, a.lon, b.lat, b.lon),
  largest = (cc, name) => {
    const l = (land.get(cc) || []).filter(c => c.name === name).sort((a, b) => b.pop - a.pop);
    if (!l.length) throw new Error(`There is no ${name} in ${cc}.`);
    return l[0];
  },
  town = c => TOWNS.includes(`${c.cc} ${c.name}`);

/* ---- what OpenStreetMap and Wikidata say about them ---- */
const TOWN = /^(city|town|village|hamlet|municipality|island)$/;
const keep = process.argv[3],
  known = keep ? JSON.parse(await fs.readFile(keep, 'utf8').catch(() => '{}')) : {},
  /** So far from its middle a city of this size can have parts, in km: 17 for a million people, 43 at most. */
  reach = (c, by = 70) => Math.min(Math.sqrt(c.pop), 2800) / by + 3,
  own = (l, t) => {
    const fits = (x, ok) => [x[1], x[2], ...(x[3] || '').split(';')].some(n => n && ok(plain(n))),
      same = l.filter(x => fits(x, n => n === plain(t.name))),
      known = same.length ? same : l.filter(x => fits(x, n => t.names.has(n)));
    // "Ciudad de Las Heras" is Las Heras there
    return known.length ? known : l.filter(x => TOWN.test(x[0]) && fits(x, n => short(n) === short(plain(t.name))));
  },
  short = n => n.replace(/^(?:(?:ciudad|cidade|villa|vila|pueblo|puerto|san|santa|santo|sao) )+(?=.{3})/, '');
/** Those that can be parts: the marked ones, and towns close to one that is much larger. In Japan and China all, for their names (see below). */
const beside = (t, more = 1.5, km = 0) =>
    land.get(t.cc).some(c => c.pop >= 5e4 && c.pop >= t.pop * more && c !== t && far(t, c) < (km || reach(c))),
  // those further out that are no seat of anything are asked about too: Osowa is 14 km from the middle of Gdańsk, and in it
  asked = all.filter(t => t.part || /^(JP|CN)$/.test(t.cc) || beside(t) || (!/^PPL[AC]/.test(t.code) && beside(t, 3, 25))),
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
      await askOSM(l.map(t => `SELECT '${t.id}' AS id, tags->>'name' AS n, tags->>'name:en' AS e, ${f(t)}`).join(' UNION ALL '))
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
  /* The kinds of Wikidata, which has hundreds: "neighborhood of Tehran", "city in the United States", "human settlement" (says nothing). */
  PARTS =
    /neighbou?rhood|quarter|suburb\b|^borough$|borough (?:of|in) (?!New Jersey)|(?:city|urban|municipal|business) (?:part|district|okrug|quarter|center)|(?:part|section|sector|area) of|(?:community|planning) area|gazetted locality|\b(?:district|locality) (?:of|in) (?!Turkey|Costa|El Salvador|Ethiopia|Mexico)|municipal arrondissement|subdistrict|cadastral (?:municipality|area)|Ortsteil|Stadtbezirk|Kreis|barangay|corregimiento|mahalle|imada|chōchō|microdistrict|housing|residential area|parish of Venezuela|eldership|ressort/i,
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
  return a === b ? 0 : a ? 1 : k.some(x => /^(?:municipality|commune) of/.test(x)) ? -2 : -1; // a municipality has a council of its own
}
/** The names of an area: "Solna" for "Solna kommun", and "Stockholm" for "Stockholms kommun". */
const has = ([, ...n]) => n.flatMap(x => [plain(x), plain(x?.replace(/s (?:kommun|stad)$/i, ''))]).filter(Boolean);
/** The areas around it that bear its own name, and the cities in whose area it lies, the smallest first, both with the level. */
function areas(t) {
  const l = (known[t.id]?.a || []).filter(x => x[0] > 3).sort((a, b) => b[0] - a[0]),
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

/* In China a county, and a city inside of the area of a larger one, has a town of its own. GeoNames lists many of them under the name of
   their central quarter: Tianpeng for Pengzhou. The quarters of such a town are parts of it and not of the larger city, which is Chengdu.
   What lies in a district (区) has nothing like that. */
const PEOPLE =
    /[- ](?:Bai|Blang|Bonan|Bouyei|Buyei|Dai|Daur|Derung|Dong|Dongxiang|Ewenki|Gelao|Hani|Hui|Jingpo|Kazakh|Korean|Kyrgyz|Lahu|Li|Lisu|Manchu|Maonan|Miao|Mongol|Mulao|Nakhi|Naxi|Nu|Oroqen|Pumi|Qiang|Salar|She|Sui|Tajik|Tibetan|Tu|Tujia|Uyghur|Va|Wa|Xibe|Yao|Yi|Yugur|Zhuang)\b.* Autonomous County$/,
  county = t => {
    if (t.cc !== 'CN') return;
    for (const x of known[t.id]?.a || []) {
      const zh = x[0] === 6 && x[1].match(/\p{Script=Han}{2,}/gu)?.find(n => /(?:[市县縣旗]|特区|神农架林区)$/.test(n));
      if (zh)
        return {
          zh,
          en: x[2]?.replace(PEOPLE, '').replace(/ (?:City|County|Autonomous County)$/, ''),
          k: zh + known[t.id].a.find(x => x[0] === 5)?.[1],
        };
    }
  },
  counties = Map.groupBy(land.get('CN'), t => county(t)?.k),
  seats = new Map();
for (const [k, l] of counties) {
  if (!k) continue;
  const { zh, en } = county(l[0]),
    names = [zh, zh.replace(/自?治?[市县縣旗]$/, ''), en].map(plain).filter(Boolean),
    named = l.filter(t => names.includes(plain(t.name.split(',')[0]).replace(/ (?:xian|chengguanzhen)$/, ''))),
    // signs that a place is the town of the county: what GeoNames calls it, one of its names, and where OpenStreetMap has it
    sign = t =>
      2 * /^PPLA[23]?$/.test(t.code) +
      names.some(n => t.names.has(n)) +
      known[t.id].p.some(x => /^(city|town)$/.test(x[0]) && plain(x[1]) === plain(zh)),
    signed = l.filter(sign),
    best = (named.length ? named : signed.length > 1 ? signed.filter(t => sign(t) > 1) : signed).sort(
      (a, b) => sign(b) - sign(a) || b.pop - a.pop,
    )[0];
  if (best) seats.set(k, best);
}
const seat = t => seats.get(county(t)?.k);
/** The town or city in Japan in whose area a place is. */
const shi = t => known[t.id].a.find(x => x[0] === 7)?.[2],
  /** Whether two places lie in the same one. By the Japanese name: 葛城市 and かつらぎ町 are both Katsuragi. */
  together = (a, b) => known[a.id].a.some(x => x[0] === 7 && known[b.id].a.some(y => y[0] === 7 && y[1] === x[1]));
/** The city in a district (区) of which a place is, unless it is one of the towns (镇) there or far out. */
function quarter(t, map) {
  const l = known[t.id]?.a || [];
  if (t.cc !== 'CN' || t.part || map < 0 || county(t) || !l.some(x => x[0] === 6 && /\p{Script=Han}区/u.test(x[1]))) return;
  if (!l.some(x => x[0] === 8 && /[镇乡]/.test(x[1])))
    return areas(t).cities.find(([, c]) => c.pop >= t.pop && far(t, c) < Math.min(18, reach(c, 110)))?.[1];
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
  if (seat(t) === t && !t.of) t.part = false;
  if (town(t) || t.of || t.numbered || seat(t) === t || (t.cc === 'CN' && !t.part && !beside(t))) continue;
  const levels = LEVELS[t.cc] || [8],
    { mine, cities, all: l } = areas(t),
    map = inMap(t),
    own = county(t),
    street = quarter(t, map),
    // in Kerala the area of a village, and not the block around it that is called after a town
    local = t.cc === 'IN' && l.some(x => x[0] === 8) ? 8 : 0,
    /* In the United States a place in the area of a city that has none of its own has been taken in by it, as Okolona by Louisville.
       OpenStreetMap still has many of them as hamlets and towns. */
    taken =
      t.cc === 'US' &&
      !/^PPL[AC]/.test(t.code) &&
      cities[0]?.[0] === 8 &&
      cities[0][1].pop > t.pop &&
      !mine.includes(8) &&
      !l.some(x => x[0] === 8 && /township/i.test(x[1])) &&
      !(known[t.id].w || []).some(x => /(?:^|; )(?:city|town|village|borough|township)\b/.test(x[0])),
    within = own
      ? far(t, seat(t) || t) < reach(seat(t) || t) && seat(t)
      : street ||
        cities.find(
          ([l, c]) =>
            levels.includes(l) &&
            (t.part || l >= local) &&
            (c.pop >= t.pop || (t.cc === 'JP' && c.pop >= t.pop / 2 && shi(c) === shi(t))) &&
            (t.part || far(t, c) < Math.max(map > 0 || taken ? 27 : 0, reach(c, 55))),
        )?.[1],
    there = within
      ? street || (!map && (ONLY.includes(t.cc) || (t.cc === 'JP' && t.code === 'PPL')))
        ? 2
        : t.part || own
          ? 1
          : 1.5
      : own || mine.some(l => levels.includes(l))
        ? -2 // a town with an area of its own
        : l.some(x => levels.includes(x[0]))
          ? t.part
            ? -0.5
            : -1 // in that of another
          : 0;
  t.why = [t.part ? 1 : -1.5, map * 1.5, inData(t), there];
  t.part = t.why.reduce((a, b) => a + b) > 0 || (taken && !!within);
  if (!t.part) continue;
  t.sure = map > 0 && inData(t) > 0;
  t.in =
    own || street
      ? [within].filter(Boolean)
      : t.cc === 'AU'
        ? []
        : [...cities.filter(x => levels.includes(x[0])), ...cities].map(x => x[1]);
  // the cities it lies in, as Wikidata has it
  if (t.cc !== 'AU' && !own)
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
  const same = land
    .get('JP')
    .find(c => c !== t && !c.part && bare(c.name) === bare(en) && far(t, c) < (together(t, c) ? 60 : 15));
  if (same) Object.assign(t, { part: true, of: same });
  else called.push([t, en]);
}
/* Where the list does not have that town at all, as with Okunoya in Ibaraki and Romano Banco in Buccinasco, its largest place stands
   for it: in Japan any, and in some more countries one that is a quarter for the others. */
const council = t => {
    const x = known[t.id].a.find(x => (LEVELS[t.cc] || [8]).includes(x[0]));
    return t.cc === 'JP' ? x?.[2]?.replace(/ou$/, 'ō') : x?.[1];
  },
  bears = (c, name) =>
    bare(c.name) === bare(name) ||
    (!c.part && c.names.has(plain(name))) ||
    called.some(([t, n]) => t === c && bare(n) === bare(name)),
  quarters = asked.filter(t =>
    t.cc === 'JP'
      ? t.code === 'PPL' && !(t.part && cityOf(t))
      : /^(DE|IT|PE|PH|RO|TR)$/.test(t.cc) && (t.part ? !cityOf(t) : inMap(t) > 0) && !areas(t).mine.length,
  );
for (const t of quarters.sort((a, b) => b.pop - a.pop)) {
  const name = council(t);
  if (!name || land.get(t.cc).some(c => bears(c, name) && far(t, c) < 25)) continue;
  t.part = false;
  called.push([t, name]);
}
/* "Ciudad de Las Heras" is called Las Heras where OpenStreetMap has the town so. */
for (const t of asked) {
  const name = !t.part && t.name.match(/^Ciudad de (.+)/)?.[1];
  if (name && known[t.id].p.some(x => /^(city|town)$/.test(x[0]) && plain(x[1]) === plain(name))) called.push([t, name]);
}
/* The same for the towns of the counties in China: Pengzhou, and Boluo for "Boluo County". */
const KEPT = ['Zhalantun', 'E’erguna', 'Ghulja', 'Laiwu', 'Shache'], // ways to write the name of the county as well
  QUARTERS = ['Hanfeng', 'Jianguang', 'Licheng', 'Songling'], // of Kaizhou, Fengcheng, Zengcheng and Wujiang, which GeoNames does not tell
  SPELT = { 夏河县: 'Xiahe', 玛曲县: 'Maqu', 费县: 'Feixian' }; // as most maps have them
for (const t of seats.values()) {
  const { zh, en } = county(t),
    short = t.name.match(/^(.+?)(?:,.*| (?:Chengguanzhen|City|County))$/)?.[1],
    // where it has no other name than the county in Chinese, its own is only another way to write that: Aqsu and Aksu
    same =
      !QUARTERS.includes(t.name) &&
      t.han.length &&
      t.han.every(n => n === zh || n.startsWith(zh.replace(/^(.{2,}?)(?:自治)?[市县縣旗]$/, '$1')));
  if (!(en || SPELT[zh]) || t.of || (!short && (same || /旗$/.test(zh) || KEPT.includes(t.name)))) continue;
  // 礼县 is Lixian and not Li, and the county around the city of Puyang is not Puyang
  const one = SPELT[zh] || (/^.县$/.test(zh) && !/xian$/.test(en) ? `${en}xian` : en),
    twin = land.get('CN').some(c => c !== t && c.pop > t.pop && bare(c.name) === bare(one) && far(t, c) < 60),
    name = short || one,
    other = bare(name) !== bare(t.name.replace(/ Xian$/, 'xian'));
  if (other) called.push([t, name + (twin ? ' County' : '')]);
}
/* And for the towns of the districts far from the middle of their city: Jijiang for Jiangjin, which has the same council as Chongqing. */
for (const t of land.get('CN')) {
  if (t.part || t.code !== 'PPLA3' || county(t)) continue;
  const l = known[t.id].a,
    x = l.find(x => x[0] === 6 && /\p{Script=Han}区/u.test(x[1]) && x[2]),
    name = x?.[2].replace(/(?: (?:New|Mining|Special))* (?:District|Area)$/, '');
  // the town of the whole city itself is there too, and bears its name
  if (!x || l.some(y => y !== x && /^[45]$/.test(y[0]) && /市/.test(y[1]) && [y[1], y[2]].some(n => t.names.has(plain(n)))))
    continue;
  const zh = x[1].match(/\p{Script=Han}+/u)[0].slice(0, -1);
  if (KEPT.includes(t.name) || !(QUARTERS.includes(t.name) || t.han.some(n => n.startsWith(zh)))) continue;
  if (bare(name) === bare(t.name) || land.get('CN').some(c => c !== t && bears(c, name) && far(t, c) < 60)) continue;
  called.push([t, name]);
}

/** The city that draws a part the most: the larger and the closer, the more. One that begins with its name needs no other sign. */
function drawn(p) {
  let best;
  for (const c of land.get(p.cc)) {
    const d = far(p, c),
      own = p.name.startsWith(c.name + ' ') || p.name.startsWith(c.name + '-');
    if (
      c.part ||
      county(c)?.k !== county(p)?.k ||
      d > reach(c, p.sure ? 45 : 70) ||
      (c.pop < p.pop && !own) ||
      (p.numbered && !own)
    )
      continue;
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
for (const [t, name] of called) {
  t.name = name;
  // the area of that name is the town then. In Peru it is a district of a larger one
  if (/^(CN|JP)$/.test(t.cc)) t.names.add(plain(name));
}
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
for (const [cc, name, lat, lon] of AT) moved.push(Object.assign(all.find(c => c.id === name) || largest(cc, name), { lat, lon }));
/* A row in Japan that got the name of its town stands for all of it now: it belongs at its town hall. The mark of a town is mostly there
   too, but sometimes in the middle of its land, as in the mountains behind Kumatori. */
const named = called.map(([t]) => t).filter(t => t.cc === 'JP' && !moved.includes(t)),
  wide = t => `geom && ST_MakeEnvelope(${t.lon - 0.25},${t.lat - 0.2},${t.lon + 0.25},${t.lat + 0.2},4326)`;
await ask(
  'h',
  30,
  async l =>
    (
      await each(
        l,
        t => `ST_Y(geom) AS y, ST_X(geom) AS x FROM postpass_point WHERE ${wide(t)}
          AND tags->>'place' IN ('city','town','village') AND tags->>'name' ~ '[市町村]$'`,
      )
    ).map(r => ({ id: r.id, is: [r.n, r.e, +(+r.y).toFixed(4), +(+r.x).toFixed(4)] })),
  named,
);
await ask(
  'hall',
  30,
  async l =>
    (
      await each(
        l,
        t => `ST_Y(ST_Centroid(geom)) AS y, ST_X(ST_Centroid(geom)) AS x FROM postpass_pointpolygon WHERE ${wide(t)}
          AND tags @> '{"amenity":"townhall"}'::jsonb AND tags->>'name' ~ '(市役所|町役場|村役場)'`,
      )
    ).map(r => ({ id: r.id, is: [r.n, r.e, +(+r.y).toFixed(4), +(+r.x).toFixed(4)] })),
  named,
);
for (const t of named) {
  const [town, , lat, lon] =
      known[t.id].h
        .filter(x => bare(x[1]) === bare(t.name))
        .sort((a, b) => km(t.lat, t.lon, a[2], a[3]) - km(t.lat, t.lon, b[2], b[3]))[0] || [],
    // the one that bears only the name of the town, and not "branch of ..."; any other only right at the mark
    hall =
      town &&
      known[t.id].hall
        .map(x => ({ x, d: km(lat, lon, x[2], x[3]), own: /^役[所場]$/.test(x[0].slice(town.length)) }))
        .filter(h => h.x[0].startsWith(town) && (h.own || h.d < 1))
        .sort((a, b) => b.own - a.own || a.d - b.d)[0]?.x;
  if (hall && km(t.lat, t.lon, hall[2], hall[3]) > 1) moved.push(Object.assign(t, { lat: hall[2], lon: hall[3] }));
}

/* ---- where the city of a part is not the right one ---- */
/* Rubidoux is a part of Jurupa Valley, and it is the closest row to the city hall of Riverside too. So the land around a part is looked at
   in squares of two kilometres, wherever another town is closer than its city or a part of one is near: in which of them does most of the square lie? That town is
   noted with the square. Where it is one that is not in the list, like Schönefeld around the airport of Berlin, the city stays. */
const three = x => +x.toFixed(3), // as in data/cities.json
  usual = cc => (cc === 'CN' ? [5, 6] : LEVELS[cc] || [8]),
  /* The levels of the areas that are this city: that of its country, or 4 for Berlin and Bangkok. None when OpenStreetMap does not have
     its parts in an area of its name. */
  levels = c => {
    if (!c.levels) {
      const n = land.get(c.cc).flatMap(p =>
          p.of === c && p.part
            ? [
                new Set(
                  areas(p)
                    .cities.filter(x => x[1] === c)
                    .map(x => x[0]),
                ),
              ]
            : [],
        ),
        all = new Set(n.flatMap(x => [...x])),
        some = [...all].filter(l => usual(c.cc).includes(l));
      c.levels = some.length
        ? some
        : [...all]
            .filter(l => n.filter(x => x.has(l)).length * 2 > n.length)
            .sort((a, b) => b - a)
            .slice(0, 1);
    }
    return c.levels;
  },
  towns = Map.groupBy(
    all.filter(t => !t.part || !t.of),
    t => t.cc,
  ),
  side = 0.018,
  wideAt = lat => side / Math.max(0.2, Math.cos((Math.round(lat) * Math.PI) / 180)),
  squares = [];
for (const p of all) {
  if (!p.part || !p.of || p.of.name === p.name) continue;
  const row = [0, 0, 0, three(p.lat), three(p.lon)],
    near = t => Math.abs(t.lat - p.lat) < 0.4 && far(t, p) < 40,
    close = all.filter(near),
    real = towns.get(p.cc).filter(t => t.name !== p.of.name && near(t)),
    cities = towns.get(p.cc).filter(t => t.name === p.of.name);
  p.squares = new Map(); // by the letters of patch()
  for (let i = -7; i <= 7; i++) {
    const lat = (Math.round(row[3] / side) + i) * side,
      wide = wideAt(lat);
    for (let j = -7; j <= 7; j++) {
      const lon = (Math.round(row[4] / wide) + j) * wide,
        to = t => km(lat, lon, t.lat, t.lon),
        d = to(p);
      // not where another row is closer in all of the square
      if (d > 12 || close.some(t => to(t) < d - 1.5)) continue;
      const x = { id: `${lat.toFixed(3)},${lon.toFixed(3)}`, lat, lon, wide, p, at: patch(lat, lon, row) };
      // another town is closer than the city, or a part of another one is about as close as this one
      if (
        Math.min(...real.map(to)) >= Math.min(...cities.map(to)) &&
        !close.some(t => t.part && t.of && t.of !== p.of && to(t) < d + 1.5)
      )
        continue;
      p.squares.set(x.at, x);
      squares.push(x);
    }
  }
}
const box2 = x =>
    `ST_MakeEnvelope(${[x.lon - x.wide / 2, x.lat - side / 2, x.lon + x.wide / 2, x.lat + side / 2].map(v => v.toFixed(5)).join()},4326)`,
  once = l => [...new Map(l.map(x => [x.id, x])).values()];
await ask(
  'c',
  90,
  around(t => [t.lat, t.lon]),
  once(squares),
);
/** The areas that say in which town a square lies, the smallest first. */
const telling = (x, l) => {
    const may = [...usual(x.p.cc), ...levels(x.p.of)];
    return l.filter(a => a[0] > 3 && (may.includes(a[0]) || (!usual(x.p.cc).length && a[0] > 4))).sort((a, b) => b[0] - a[0]);
  },
  isCity = (x, a) => has(a.slice(0, 3)).some(y => x.p.of.names.has(y)),
  /** The towns with the name of an area, the closest first. */
  namesakes = (x, a) => {
    const { cc } = x.p,
      n = has(a.slice(0, 3)),
      to = c => km(x.lat, x.lon, c.lat, c.lon);
    // the state of Brandenburg is not the town of Brandenburg an der Havel
    return usual(cc).includes(a[0]) || !usual(cc).length
      ? land
          .get(cc)
          .filter(c => n.some(y => c.names.has(y)) && to(c) < 50)
          .sort((a, b) => to(a) - to(b))
      : [];
  },
  /* Whether a town lies in that very area. Bang Len has an area of its own, and another one of the name is 30 km away beside Bangkok; and
     the town of Huidong was called Pingshan, as a district of Shenzhen is. l: all areas at x. Far away the next larger one has to be the
     same too: Philadelphia has a Springfield Township in the north and one in the west, in two counties. */
  inside = (c, a, x, l) =>
    ['a', 'in'].some(k => {
      const own = known[c.id]?.[k] || [],
        at = (l, n) => l.filter(y => y[0] === n).map(y => y[1]),
        above = Math.max(...own.map(y => y[0]).filter(n => n > 3 && n < a[0] && at(l, n).length));
      return (
        at(own, a[0]).includes(a[1]) &&
        (km(x.lat, x.lon, c.lat, c.lon) < 18 || above < 0 || at(own, above).some(n => at(l, above).includes(n)))
      );
    }),
  /** Asks where those lie that do not lie in the area with their name as far as is known. k: the kind of answer that has the areas. */
  askInside = (l, k) =>
    ask(
      'in',
      60,
      around(t => [t.lat, t.lon]),
      [
        ...new Set(
          l.flatMap(x =>
            telling(x, known[x.id][k])
              .filter(a => !isCity(x, a))
              .flatMap(a => namesakes(x, a).filter(c => !inside(c, a, x, known[x.id][k]))),
          ),
        ),
      ],
    );
/** The town that an area is, or is a part of. One that lies elsewhere only has its name, and then it counts where it is closer than the city.
    all: the areas there. */
function whose(x, a, all) {
  const { of: city } = x.p;
  if (isCity(x, a)) return city;
  const to = c => km(x.lat, x.lon, c.lat, c.lon),
    l = namesakes(x, a),
    there = l.filter(c => inside(c, a, x, all)),
    c = there.find(c => !c.part) || there[0] || l.find(c => !c.part && to(c) < to(city));
  // Rawang is in the area of Selayang, and a quarter of it is still Rawang
  if (c && there.includes(c) && inside(city, a, x, all) && to(city) < to(c)) return city;
  return c?.part && c.of ? c.of : c;
}
/** The town in which most of a square lies, nothing when that is not in the list. l: areas, with the share they have of it. near: in the
    district of the closest town too. */
function most(x, l, near = true) {
  const { of: city, cc } = x.p,
    got = new Map();
  let left = 1;
  for (const a of telling(x, l)) {
    const town = whose(x, a, l),
      // the smallest area counts first: a town in the county of its name is the town
      share = Math.min(a[3] ?? 1, left);
    if (!town) continue;
    got.set(town, (got.get(town) || 0) + share);
    left -= share;
  }
  const [town, share] = [...got].sort((a, b) => b[1] - a[1])[0] || [];
  if (town) return share >= left ? town : undefined;
  if (!near) return;
  // in India the areas are districts: where that of the closest town is, Gurgaon, it is not Delhi
  const next = towns
    .get(cc)
    .filter(t => t !== city)
    .map(t => [km(x.lat, x.lon, t.lat, t.lon), t])
    .reduce((a, b) => (b[0] < a[0] ? b : a), [20])[1];
  return next && l.some(a => a[0] > 4 && (a[3] ?? 1) > 0.5 && has(a.slice(0, 3)).some(y => next.names.has(y))) ? next : undefined;
}
await askInside(squares, 'c');
for (const x of squares) x.town = most(x, known[x.id].c) || x.p.of;
/* At an edge the middle says little, so there the land itself is measured. */
const beside2 = (x, i, j) => x.p.squares.get(String.fromCharCode(x.at.charCodeAt(0) + i, x.at.charCodeAt(1) + j)),
  edge = squares.filter(x =>
    [-1, 0, 1].some(i => [-1, 0, 1].some(j => (beside2(x, i, j)?.town || (i && j ? x.town : x.p.of)) !== x.town)),
  );
console.log(`${squares.length} squares, ${edge.length} at an edge`);
await ask(
  's',
  40,
  async l =>
    (
      await askOSM(
        l
          .map(x => {
            const b = box2(x);
            return `SELECT '${x.id}' AS id, tags->>'name' AS n, tags->>'name:en' AS e, tags->>'admin_level' AS k,
              ROUND((ST_Area(ST_ClipByBox2D(geom, ${b})) / ST_Area(${b}))::numeric, 2) AS s FROM postpass_polygon
              WHERE geom && ${b} AND tags ? 'admin_level' AND tags->>'admin_level' IN ('4','5','6','7','8','9','10')`;
          })
          .join(' UNION ALL '),
      )
    ).rows
      .filter(r => r.n && +r.s > 0.01)
      .map(r => ({ id: r.id, is: [+r.k, r.n, r.e, +r.s] })),
  once(edge),
);
await askInside(edge, 's');
for (const x of edge) x.town = most(x, known[x.id].s) || x.p.of;
/* Where the row itself stands it counts where that is, and not the rest of its square: Merksem is in Antwerp, though more of the two
   kilometres around its middle are not. */
for (const x of squares) {
  const at = { p: x.p, lat: x.p.lat, lon: x.p.lon };
  const l = known[x.p.id]?.a || known[x.id].c;
  if (x.at === 'hh' && telling(at, l).some(a => whose(at, a, l) === x.p.of)) x.town = x.p.of;
}
/* A large airport is one place, and has one town everywhere: the one around its middle, or where that is not in the list the one it serves,
   if that is close. That of Chicago is beside the small town of Bensenville, but in Chicago. */
const AIRPORTS = JSON.parse(await fs.readFile(new URL('../data/airports.json', import.meta.url), 'utf8')).data,
  ports = [];
for (const [, lat, lon, iata, , cc, served, kind] of AIRPORTS) {
  if (kind !== 'l' || !land.has(cc)) continue;
  const name = plain(served?.split(/[,(/]/)[0]),
    city = towns
      .get(cc)
      ?.filter(t => t.names.has(name) && km(lat, lon, t.lat, t.lon) < 40)
      .sort((a, b) => b.pop - a.pop)[0];
  if (!city) continue;
  const near = land.get(cc).filter(t => Math.abs(t.lat - lat) < 0.2 && km(lat, lon, t.lat, t.lon) < 20),
    y = Math.round(lat / side),
    l = [];
  for (let i = -2; i <= 2; i++) {
    const mid = (y + i) * side,
      wide = wideAt(mid);
    for (let j = -2; j <= 2; j++) {
      const x = (Math.round(lon / wide) + j) * wide,
        to = t => km(mid, x, t.lat, t.lon),
        d = Math.min(...near.map(to));
      for (const p of near) {
        const at = to(p) < d + 1.5 && patch(mid, x, [0, 0, 0, three(p.lat), three(p.lon)]);
        if (at) l.push({ id: `${mid.toFixed(3)},${x.toFixed(3)}`, lat: mid, lon: x, wide, p, at });
      }
    }
  }
  // where all around it is the city anyway there is nothing to ask
  if (l.some(x => (x.p.squares?.get(x.at)?.town || x.p.of || x.p) !== city))
    ports.push({ id: iata, lat, lon, p: { of: city, cc }, l });
}
console.log(`${ports.length} airports`);
await ask(
  'c',
  90,
  around(t => [t.lat, t.lon]),
  ports,
);
await askInside(ports, 'c');
await ask(
  'air',
  60,
  async l =>
    (
      await askOSM(
        l
          .map(x => {
            const b = box2(x);
            return `SELECT '${x.id}' AS id, tags->>'iata' AS n, ROUND((ST_Area(ST_ClipByBox2D(geom, ${b})) / ST_Area(${b}))::numeric, 2) AS s
              FROM postpass_polygon WHERE geom && ${b} AND tags @> '{"aeroway":"aerodrome"}'::jsonb AND tags ? 'iata'`;
          })
          .join(' UNION ALL '),
      )
    ).rows
      .filter(r => +r.s > 0)
      .map(r => ({ id: r.id, is: [r.n, +r.s] })),
  once(ports.flatMap(a => a.l)),
);
for (const p of all) if (p.squares) p.towns = new Map([...p.squares].map(([at, x]) => [at, x.town]));
for (const a of ports) {
  const { of: city, cc } = a.p,
    to = t => km(a.lat, a.lon, t.lat, t.lon),
    close = towns.get(cc).filter(t => t !== city && Math.abs(t.lat - a.lat) < 0.4);
  a.town =
    most(a, known[a.id].c, false) ||
    (to(city) < Math.max(15, 2.5 * Math.min(...close.map(to))) && to(city) < 35 ? city : undefined);
  if (!a.town) continue;
  for (const x of a.l) {
    const share = known[x.id].air.find(y => y[0].split(';').includes(a.id))?.[1] || 0,
      // the corner of the square that is closest to the airport
      [lat, lon] = [
        Math.max(x.lat - side / 2, Math.min(x.lat + side / 2, a.lat)),
        Math.max(x.lon - x.wide / 2, Math.min(x.lon + x.wide / 2, a.lon)),
      ],
      there = t => km(lat, lon, t.lat, t.lon);
    // the middle of a town stays its own: Ciampino is beside its runway, which is in Rome
    if (!x.p.part && x.at === 'hh') continue;
    if (share >= 0.4 || (share >= 0.25 && x.p.part && !a.l.some(y => y.id === x.id && there(y.p) < there(x.p))))
      (x.p.towns ??= new Map()).set(x.at, a.town);
  }
}
/* Only where the row is the closest one somewhere in the square: the rest is never asked for. Without a name where the closest town that is
   not the city is the one anyway. */
const whole = Map.groupBy(
  all.filter(t => !(t.part && t.of && t.of.name !== t.name)),
  t => t.cc,
);
for (const p of all) {
  const not = [...(p.towns || [])].filter(([, t]) => t !== (p.of || p));
  if (!not.length) continue;
  const around = t => t !== p && Math.abs(t.lat - p.lat) < 0.5 && far(t, p) < 50,
    near = all.filter(around),
    real = whole.get(p.cc).filter(t => around(t) && p.of && t.name !== p.of.name),
    y = Math.round(three(p.lat) / side);
  p.not = not.flatMap(([at, town]) => {
    const mid = (y + at.charCodeAt(0) - 104) * side,
      wide = wideAt(mid),
      x = (Math.round(three(p.lon) / wide) + at.charCodeAt(1) - 104) * wide,
      spots = [-0.49, -0.25, 0, 0.25, 0.49]
        .flatMap((i, _, l) => l.map(j => [mid + i * side, x + j * wide]))
        .filter(([lat, lon]) => {
          const d = km(lat, lon, p.lat, p.lon);
          return !near.some(t => km(lat, lon, t.lat, t.lon) < d);
        }),
      next = ([lat, lon]) => real.reduce((a, t) => (km(lat, lon, t.lat, t.lon) < km(lat, lon, a.lat, a.lon) ? t : a), town);
    return spots.length ? [[at, real.includes(town) && spots.every(x => next(x) === town) ? '' : town.name]] : [];
  });
}
const parts = new Map(),
  names = Map.groupBy(all, c => `${c.name}|${c.cc}`);
let n = 0;
for (const p of all.filter(c => c.part || c.not?.length)) {
  const city = p.part ? p.of : { name: '' }; // a town beside an airport of another one is a part of nothing
  if (!city || city.name === p.name) continue;
  // a town of the same name elsewhere in the country stays one, and a part of another city belongs there
  const twins = names.get(`${p.name}|${p.cc}`).filter(c => c !== p),
    // Hillside of New York and Hillside in New Jersey lie side by side
    level = twins.some(c => Math.abs(c.lat - p.lat) < 0.03),
    at = twins.length ? '@' + p.lat.toFixed(2) + (level ? '/' + p.lon.toFixed(2) : '') : '',
    k = `${city.name}|${p.cc}`,
    line = parts.get(k) || parts.set(k, { l: [], towns: [] }).get(k);
  let not = '';
  for (const [town, l] of Map.groupBy(
    (p.not || []).sort((a, b) => !!a[1] - !!b[1]),
    x => x[1],
  )) {
    if (town && !line.towns.includes(town)) line.towns.push(town);
    not += town && line.towns.indexOf(town);
    for (const [row, r] of Map.groupBy(l, x => x[0][0])) not += row.toUpperCase() + r.map(x => x[0][1]).join('');
  }
  line.l.push(p.name + at + (not && '~' + not));
  if (p.part) n++;
}
if (
  n < 2500 ||
  ['Berlin|DE|Kreuzberg', 'Paris|FR|Gare'].some(x => !all.some(p => p.part && `${p.of?.name}|${p.cc}|${p.name}` === x))
)
  throw new Error('This does not look like the lists of GeoNames and OpenStreetMap.');
await fs.writeFile(
  OUT,
  `// Made by scripts/districts.mjs from GeoNames (CC BY 4.0), OpenStreetMap (© OpenStreetMap contributors, ODbL) and Wikidata (CC0). Names in
// the list of cities that are parts of one: city|country|its parts.
// "@52.52" behind a name: only the one at this latitude, because there is another of this name in the country. "@40.71/-73.79": the other
// one is as far north. "~Gh0HghIh1Hi": the squares around it, see patch() in geo.js, that lie in another town and not in this city: gh in the
// closest one, hg, hh and ih in the first of the towns at the end of the line, hi in the second. Without a city: towns that are parts of
// nothing, beside the airport of another one.
export const DISTRICTS = \`
${[...parts]
  .map(([k, { l, towns }]) => [k, l.join(';'), ...(towns.length ? [towns.join(';')] : [])].join('|'))
  .sort()
  .join('\n')
  .replace(/[\\`$]/g, '\\$&')}
\`;
`,
);

const list = l => `{\n${l.map(([id, x]) => `    "${id}": ${JSON.stringify(x).replace(',', ', ')}`).join(',\n')}\n  }`;
await fs.writeFile(
  BETTER,
  `{\n  "names": ${list(called.map(([t, name]) => [t.id, name]))},\n  "places": ${list(moved.map(p => [p.id, [three(p.lat), three(p.lon)]]))},\n  "people": ${list(Object.entries(COUNT))},\n  "twice": [\n    ${TWICE.map(id => `"${id}"`).join(',\n    ')}\n  ]\n}\n`,
);
console.log(`${called.length} new names, ${moved.length} new places, ${n} parts of ${parts.size} cities`);
