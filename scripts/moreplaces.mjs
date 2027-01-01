// Writes js/core/moreplaces.js, for the look-ups of Claude: places that are in neither js/core/regions.js nor the list of cities (straits,
// islands, mountains, small towns that world maps name, and places that are often in the news), and the English names of the cities in
// the list, such as Palmyra for Tadmur. From Natural Earth (public domain) and GeoNames (CC BY 4.0). They hardly ever change, so they
// are part of the code and not of the hourly data. Run it by hand after changing something here, and after scripts/places.mjs and
// scripts/othernames.mjs: node scripts/moreplaces.mjs [folder with the files]
// The lists of GeoNames are large (allCountries.zip and alternateNamesV2.zip, 630 MB to fetch), so keep them in a folder when you run this
// more than once.
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { ELSEWHERE } from './elsewhere.mjs';
import { get, unzipFirst } from './helpers.mjs';
import { spotOf } from './shapes.mjs';
import { REGIONS } from '../js/core/regions.js';
import { OTHERNAMES } from '../js/core/othernames.js';
import { DISPUTED } from '../js/core/disputed.js';

const HOME = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/',
  GEONAMES = 'https://download.geonames.org/export/dump/',
  OUT = new URL('../js/core/moreplaces.js', import.meta.url),
  kept = name => process.argv[2] && fs.readFile(path.join(process.argv[2], name)).catch(() => null),
  read = async name => JSON.parse((await kept(name + '.json')) || (await get(HOME + name + '.geojson', { as: 'text' }))).features,
  zip = async name => (await kept(name)) || (await get(GEONAMES + name, { as: 'buffer', timeout: 6e5 }));
/* as js/core/dom.js folds what is typed */
const SPECIAL = { ß: 'ss', æ: 'ae', ø: 'o', đ: 'd', ð: 'd', þ: 'th', œ: 'oe', ł: 'l', ı: 'i' },
  fold = s => s.toLowerCase().replace(/[ßæøđðþœłı]/g, c => SPECIAL[c]).normalize('NFD').replace(/\p{M}/gu, ''), // prettier-ignore
  words = s =>
    fold(s)
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim(),
  r = n => String(+n.toFixed(2));

/* Places that are often in the news and that none of the lists has, or has under that name: names|kind|country|latitude|longitude,
   and for larger ones west|south|east|north, where an east above 180 is across the date line. Written by hand: what people call a
   valley, an island, a mountain or a region, old and new spellings too, when the other lists lack it or have something else there. */
const NEWS = `
Donbas/Donbass/Donbas region|Region|UA|48.2|38|36.5|46.9|40.2|50.1
Nagorno-Karabakh/Karabakh/Artsakh/Mountainous Karabakh|Region|AZ|39.9|46.7|46|39.2|47.3|40.4
Republika Srpska|Region|BA|44.8|17.3|16.2|42.5|19.7|45.3
Rojava/North and East Syria/Northeast Syria|Region|SY|36.3|40.2|37.8|35|42.4|37.3
Iraqi Kurdistan/Kurdistan Region of Iraq/Kurdistan Region|Region|IQ|36.3|44.2|42.3|34.5|46.4|37.4
Waziristan|Region|PK|32.6|69.9|69.2|32|70.7|33.3
North Waziristan|District|PK|33|70|69.4|32.6|70.7|33.3
South Waziristan|District|PK|32.3|69.7|69.2|32|70.3|32.7
Sinai Peninsula/Sinai|Peninsula|EG|29.5|33.8|32.2|27.7|34.9|31.3
Casamance|Region|SN|12.9|-15.2|-16.8|12.3|-13.5|13.5
Liptako-Gourma|Region||14.5|0.5|-3|12|3.5|17
Maghreb/The Maghreb|Region||31|1|-13.2|21|25|37.5
Central Asia|Region||43|66|50|35.1|87.3|55.4
South Caucasus/Transcaucasia|Region||41|45|40|38.4|50.4|43.6
North Caucasus/Ciscaucasia|Region|RU|43.8|44|37|41.2|48.6|46.2
Western Balkans|Region||43|20|15.7|39.6|23|46.2
Suwalki Gap/Suwałki Gap/Suwalki Corridor|Region||54.2|23.3|22.7|53.8|24|54.4
Danish Straits|Strait||55.6|11.5|9.5|54.4|13|56.6
Turkish Straits|Strait|TR|40.7|28|26.1|40|29.3|41.3
Gulf of America|Sea||25.3|-90|-97.9|18.1|-80.9|30.4
Arabian Gulf/The Gulf|Sea||26.9|51.5|47.9|24|56.4|30.5
East Sea|Sea||40|135|127.4|34|142.2|51.8
Kharg Island|Island|IR|29.24|50.31
Channel Islands|Islands||49.4|-2.4|-2.8|49.1|-1.9|49.8
Middle East/Near East/Mideast|Region||29|45|26|12|63|42
North Africa/Northern Africa|Region||28|10|-17|15|37|38
West Africa/Western Africa|Region||13|-3|-17.5|4|16|27
East Africa/Eastern Africa|Region||2|38|29|-12|51.5|18
Central Africa|Region||3|20|8|-13.5|31.5|23.5
Southern Africa|Region||-24|24|11.5|-35|41|-8
South Asia/Southern Asia|Region||22|79|60|5|97.5|38.5
Southeast Asia/South East Asia|Region||8|110|92|-11|141|28.5
East Asia/Eastern Asia/Far East|Region||38|115|73.5|18|146|53.6
Eastern Europe|Region||52|33|14|40|68|70
Western Europe|Region||48|5|-10.5|36|17|61
Northern Europe|Region||62|15|-24.5|53|32|71.5
Southern Europe|Region||41|15|-9.5|34.5|30|47
Latin America|Region||-10|-65|-118|-56|-34|33
US Gulf Coast/Gulf Coast/American Gulf Coast|Coast|US|29.5|-90|-97.9|24.5|-80.9|31.5
San Francisco Bay Area/Bay Area/SF Bay Area|Region|US|37.8|-122.3|-123.1|36.9|-121.2|38.9
Kashmir/Kashmir region|Region||34.5|76|72.5|32.2|80.4|37.1
Silesia|Region||50.6|17.5|14.8|49.5|19.5|52
Black Forest/Schwarzwald|Mountains|DE|48.3|8.2|7.5|47.5|8.8|49
Urals/The Urals|Mountains|RU|60|59.5|54|51|66|68.5
Strait of Messina/Messina Strait|Strait|IT|38.2|15.6|15.5|38|15.7|38.3
Ross Ice Shelf|Ice shelf|AQ|-81.5|-175
Three Gorges Dam|Dam|CN|30.82|111
Natanz nuclear site/Natanz Enrichment Plant|Nuclear site|IR|33.72|51.73
Philadelphi Corridor/Philadelphi Route|Border strip||31.27|34.25
Lake District|Region|GB|54.5|-3.1|-3.6|54.2|-2.7|54.8
Abu Musa|Island||25.87|55.03
Greater and Lesser Tunbs/Greater Tunb/Tunb Islands|Islands||26.26|55.3
Perim/Mayyun|Island|YE|12.66|43.41
Snake Island/Zmiinyi Island/Zmeiny Island|Island|UA|45.26|30.2
Matsu Islands/Matsu|Islands|TW|26.16|119.95
Pratas Island/Dongsha Island|Island|TW|20.7|116.72
Scarborough Shoal/Huangyan Island|Shoal||15.15|117.76
Second Thomas Shoal/Ayungin Shoal|Shoal||9.73|115.86
Mischief Reef|Reef||9.9|115.53
Fiery Cross Reef|Reef||9.55|112.89
Lampedusa|Island|IT|35.51|12.6
Subic Bay|Bay|PH|14.79|120.23
Guantanamo Bay/Guantánamo Bay|Bay|CU|19.94|-75.15
Scapa Flow|Bay|GB|58.9|-3.05
Galwan Valley|Valley||34.75|78.2
Chasiv Yar/Chasov Yar|Town|UA|48.59|37.83
Vuhledar/Ugledar|Town|UA|47.78|37.25
Huliaipole/Gulyaypole|Town|UA|47.67|36.26
Siversk/Seversk|Town|UA|48.86|38.1
Soledar|Town|UA|48.69|38.07
Velyka Novosilka|Town|UA|47.84|36.84
Robotyne|Village|UA|47.45|35.83
Krynky|Village|UA|46.73|33.08
Chornobyl/Chernobyl|Town|UA|51.27|30.22
Pripyat/Prypiat|Town|UA|51.4|30.06
Zaporizhzhia Nuclear Power Plant/Zaporizhzhia NPP|Nuclear power plant|UA|47.51|34.59
Kakhovka Dam|Dam|UA|46.78|33.37
Kerch Bridge/Crimean Bridge/Crimea Bridge|Bridge|UA RU|45.31|36.51
Sudzha|Town|RU|51.19|35.27
Ust-Luga|Port|RU|59.67|28.29
Primorsk|Port|RU|60.35|28.62
Plesetsk/Plesetsk Cosmodrome|Launch site|RU|62.93|40.57
Kapustin Yar|Launch site|RU|48.58|45.75
Srebrenica|Town|BA|44.11|19.3
Kobani/Kobane/Ayn al-Arab|Town|SY|36.89|38.35
Al-Tanf/At Tanf|Base|SY|33.5|38.66
Khmeimim/Hmeimim/Khmeimim Air Base|Base|SY|35.4|35.95
Ain al-Asad/Al Asad Air Base|Base|IQ|33.79|42.44
Al Udeid/Al Udeid Air Base|Base|QA|25.12|51.31
Al Dhafra/Al Dhafra Air Base|Base|AE|24.25|54.55
Camp Lemonnier|Base|DJ|11.54|43.15
Incirlik/Incirlik Air Base|Base|TR|37|35.43
Akrotiri/RAF Akrotiri|Base|CY|34.58|32.98
Ramstein/Ramstein Air Base|Base|DE|49.44|7.6
Faslane/HMNB Clyde|Base|GB|56.07|-4.82
Kadena/Kadena Air Base|Base|JP|26.35|127.77
Camp Humphreys|Base|KR|36.96|127.03
Pine Gap|Base|AU|-23.8|133.74
Pituffik/Thule/Pituffik Space Base/Thule Air Base|Base|GL|76.53|-68.7
Area 51/Groom Lake|Base|US|37.24|-115.81
Fordow/Fordo|Nuclear site|IR|34.88|51
Yongbyon|Nuclear site|KP|39.8|125.76
Punggye-ri|Nuclear test site|KP|41.28|129.08
Sohae|Launch site|KP|39.66|124.71
Panmunjom|Village|KP KR|37.96|126.68
Rafah crossing|Border crossing|PS|31.25|34.26
Kerem Shalom|Border crossing|IL|31.23|34.28
Metula|Town|IL|33.28|35.58
Duqm|Town|OM|19.66|57.7
Mihama in Fukui/Mihama|Town|JP|35.6|135.94
Port of Shimizu/Shimizu/Shimizu Port|Port|JP|35.02|138.5
Grindavík/Grindavik|Town|IS|63.84|-22.44
Lahaina|Town|US|20.88|-156.68
Merowe|Town|SD|18.47|31.81
Palma|Town|MZ|-10.78|40.48
Stepanakert/Khankendi/Xankəndi|Town|AZ|39.82|46.75
North Mitrovica/Mitrovica North|Town|XK|42.9|20.87
Panjshir/Panjshir Valley|Province|AF|35.4|69.9|69.2|35|70.4|36
Ituri|Province|CD|1.6|29.5|27.5|0.5|31.3|3.7
Xinjiang Uyghur/Xinjiang Uygur|Autonomous Region|CN|41|85|73.5|34.3|96.4|49.2
Neom|Region|SA|28|35.3|34.5|27.2|36.2|29.2
Beqaa Valley/Bekaa Valley/Bekaa/Beqa Valley|Valley|LB|33.85|36.05|35.6|33.4|36.5|34.4
Swat Valley/Swat|Valley|PK|35.2|72.5|72.1|34.6|72.9|35.8
Kashmir Valley/Vale of Kashmir|Valley|IN|34.0|74.9|74|33.4|75.6|34.5
Jordan Valley|Valley||32.1|35.55|35.4|31.7|35.7|32.7
Hula Valley|Valley|IL|33.1|35.61|35.5|33|35.7|33.25
Jezreel Valley|Valley|IL|32.6|35.3|35.1|32.4|35.5|32.8
Silicon Valley|Region|US|37.37|-122.04|-122.5|37.1|-121.6|37.7
Imperial Valley|Valley|US|32.9|-115.5|-115.9|32.6|-115.1|33.4
San Joaquin Valley|Valley|US|36.5|-119.8|-121.5|34.9|-118.5|38
Sacramento Valley|Valley|US|39.2|-122|-122.8|38|-121.2|40.7
San Fernando Valley|Valley|US|34.2|-118.5|-118.7|34.1|-118.3|34.35
Napa Valley|Valley|US|38.5|-122.4|-122.6|38.2|-122.2|38.7
Shenandoah Valley|Valley|US|38.5|-78.8|-79.9|37.4|-77.7|39.6
Ohio Valley/Ohio River Valley|Valley|US|38.6|-84.5|-89.2|36.9|-80|40.7
Mississippi Delta|Region|US|33.6|-90.6|-91.3|32.3|-89.9|35
Rio Grande Valley/Lower Rio Grande Valley|Valley|US|26.3|-98.2|-99.2|25.8|-97.1|26.9
Hudson Valley|Valley|US|41.9|-73.9|-74.5|41|-73.4|42.8
Nile Valley|Valley||26|32|30.5|22|33.5|30
Euphrates Valley|Valley||34.8|40.6|37.8|31|47.5|37.5
Indus Valley|Valley|PK|28.5|69.5|67|24|72.5|34
Bengal Delta/Sundarbans Delta|Delta||22.7|90|88|21.5|91.9|24
Ruhr/Ruhr Valley/Ruhr Area/Ruhrgebiet/Ruhr region|Region|DE|51.5|7.2|6.4|51.2|8|51.8
Rhine Valley|Valley||49.5|8|6|47.5|9|52
Rhineland|Region|DE|50.7|6.9|6|49.5|8.3|51.9
Rhone Valley|Valley|FR|44.8|4.8|4.5|43.5|5.2|46
Loire Valley|Valley|FR|47.3|0.7|-1.6|46.8|3|48
Po Valley/Padan Plain|Valley|IT|45.1|9.9|7.2|44.2|12.6|46
Thames Valley|Valley|GB|51.6|-1.1|-1.9|51.3|-0.4|51.9
Hunza Valley/Hunza|Valley|PK|36.3|74.7|74.2|36|75.8|37
Tirah Valley/Tirah|Valley|PK|33.75|70.85|70.5|33.5|71.2|33.95
Kurram/Kurram Valley/Kurram District|District|PK|33.8|70.1|69.6|33.4|70.7|34.1
Kathmandu Valley|Valley|NP|27.7|85.33|85.2|27.55|85.55|27.85
Khumbu Valley/Khumbu|Valley|NP|27.9|86.75|86.5|27.6|87|28.1
Nubra Valley|Valley|IN|34.6|77.6|77|34.3|78.3|35.1
Kodori Valley/Kodori Gorge|Valley|GE|43.1|41.8|41.3|42.9|42.2|43.3
Pankisi Gorge/Pankisi Valley/Pankisi|Valley|GE|42.12|45.27
Korengal Valley/Korangal Valley|Valley|AF|34.88|70.9
Helmand Valley|Valley|AF|31.3|64.2|62|30|65.5|33
Omo Valley/Lower Omo Valley|Valley|ET|5.4|36|35.4|4.5|36.7|7
Awash Valley|Valley|ET|9.8|40.5|39|8.3|42|12
East African Rift/Rift Valley/East African Rift Valley|Valley||-1|36|28|-16|43|13
Okavango Delta|Delta|BW|-19.3|22.9|22|-20.3|23.9|-18.6
Yangtze River Delta/Yangtze Delta|Delta|CN|31.3|120.5|118.5|30|122.2|33
Pearl River Delta/Greater Bay Area|Delta|CN|22.8|113.5|112.5|21.8|114.6|23.8
Cagayan Valley|Region|PH|17.4|121.8|121|16|122.5|21.2
Cauca Valley|Valley|CO|3.8|-76.4|-76.9|3|-75.8|5
VRAEM|Region|PE|-12.5|-73.8|-74.6|-13.5|-73|-11.5
Chumbi Valley|Valley|CN|27.5|88.9|88.7|27.3|89.1|27.9
Doklam/Donglang|Plateau||27.3|88.95|88.85|27.2|89.05|27.4
Crimean Peninsula|Peninsula|UA RU|45.3|34.4|32.4|44.3|36.7|46.2
Kerch Peninsula|Peninsula|UA RU|45.25|36|35.3|45|36.7|45.5
Taman Peninsula/Taman|Peninsula|RU|45.25|37|36.6|45|37.6|45.5
Balkan Peninsula|Peninsula||42.2|22.5|13.5|36.4|29|46
Scandinavian Peninsula|Peninsula||64|15|4.5|55.3|31|71.2
Italian Peninsula/Apennine Peninsula|Peninsula|IT|42.5|12.8|7.5|37.9|18.5|46
Jaffna Peninsula|Peninsula|LK|9.75|80.05|79.7|9.5|80.5|9.85
Zamboanga Peninsula|Peninsula|PH|7.8|122.7|121.9|6.9|123.6|8.7
Gallipoli/Gallipoli Peninsula/Gelibolu Peninsula|Peninsula|TR|40.3|26.45|26.1|40|26.9|40.6
Peloponnesus|Peninsula|GR|37.4|22.3|21.1|36.4|23.5|38.3
Reykjanes/Reykjanes Peninsula|Peninsula|IS|63.9|-22.25|-22.8|63.8|-21.6|64.1
Hanko Peninsula|Peninsula|FI|59.9|23.1
Olympic Peninsula|Peninsula|US|47.8|-123.7|-124.8|46.9|-122.6|48.4
Upper Peninsula/Upper Peninsula of Michigan|Peninsula|US|46.4|-87.2|-90.5|45.1|-83.5|47.5
Izu Peninsula|Peninsula|JP|34.9|138.95|138.7|34.6|139.2|35.1
Delmarva Peninsula|Peninsula|US|38.4|-75.6|-76.3|37.1|-75|39.7
Mount St. Helens/Mount Saint Helens|Mountain|US|46.2|-122.19
Mount Rushmore|Mountain|US|43.88|-103.46
Kilauea/Kīlauea|Mountain|US|19.42|-155.29
Mauna Loa|Mountain|US|19.47|-155.6
Yellowstone/Yellowstone National Park|National park|US|44.6|-110.5|-111.2|44.1|-109.8|45.1
Yosemite/Yosemite National Park|National park|US|37.75|-119.6|-119.9|37.5|-119.2|38.2
Everglades|Region|US|25.8|-80.9|-81.5|25.1|-80.4|26.7
Colima volcano/Volcán de Colima|Mountain|MX|19.51|-103.62
Volcán de Fuego/Fuego volcano/Volcan Fuego|Mountain|GT|14.47|-90.88
Santiaguito|Mountain|GT|14.74|-91.57
Cotopaxi|Mountain|EC|-0.68|-78.44
Sangay|Mountain|EC|-2|-78.34
Mount Agung/Agung/Gunung Agung|Mountain|ID|-8.34|115.51
Mount Rinjani/Rinjani/Gunung Rinjani|Mountain|ID|-8.41|116.46
Mount Bromo/Bromo/Gunung Bromo|Mountain|ID|-7.94|112.95
Mount Sinabung/Sinabung/Gunung Sinabung|Mountain|ID|3.17|98.39
Mount Kelud/Kelud/Gunung Kelud|Mountain|ID|-7.93|112.31
Mount Marapi/Marapi/Gunung Marapi|Mountain|ID|-0.38|100.47
Mount Lewotobi/Lewotobi/Lewotobi Laki-laki|Mountain|ID|-8.54|122.77
Mount Lewotolok/Lewotolok/Ile Lewotolok|Mountain|ID|-8.27|123.51
Mount Ruang/Ruang|Mountain|ID|2.3|125.37
Mount Ibu/Ibu volcano|Mountain|ID|1.49|127.63
Mount Dukono/Dukono|Mountain|ID|1.69|127.89
Mount Tambora/Tambora/Gunung Tambora|Mountain|ID|-8.25|118
Krakatoa/Krakatau/Anak Krakatau/Anak Krakatoa|Island|ID|-6.1|105.42
Mount Mayon/Mayon/Mayon Volcano|Mountain|PH|13.26|123.69
Taal/Taal Volcano|Mountain|PH|14|120.99
Mount Kanlaon/Kanlaon/Kanlaon Volcano/Canlaon Peak|Mountain|PH|10.41|123.13
Mount Bulusan/Bulusan|Mountain|PH|12.77|124.06
Mount Aso/Aso volcano|Mountain|JP|32.88|131.1
Mount Ontake|Mountain|JP|35.89|137.48
Mount Shinmoe/Shinmoedake|Mountain|JP|31.91|130.89
Suwanosejima/Suwanose Island|Island|JP|29.64|129.71
Mount Fuji/Fujiyama/Fuji-san/Fuji|Mountain|JP|35.36|138.73
Mount Paektu/Paektusan/Paektu Mountain/Baekdu Mountain/Changbai Mountain/Changbai Mountains/Paektu-san/Changbai Shan|Mountain||42|128.06
Mount Hermon/Jabal al-Shaykh/Jabal ash Shaykh|Mountain||33.41|35.86
Mount Dov/Shebaa Farms/Sheba Farms/Har Dov|Area||33.28|35.7
Mount Carmel|Mountain|IL|32.73|35.05
Mount Meron|Mountain|IL|32.99|35.41
Mount Hebron/Hebron Hills|Mountains|PS|31.5|35.1
Mount Sinjar/Sinjar Mountains/Shingal Mountain|Mountains|IQ|36.37|41.72|41.3|36.25|42.2|36.5
Qandil/Qandil Mountains|Mountains||36.5|45|44.6|36.2|45.3|36.9
Mount Nyiragongo/Nyiragongo|Mountain|CD|-1.52|29.25
Mount Nyamuragira/Nyamuragira/Nyamulagira|Mountain|CD|-1.41|29.2
Virunga/Virunga Mountains/Virunga National Park|Mountains||-0.9|29.3|29|-1.6|29.8|0.9
Rwenzori/Rwenzori Mountains/Ruwenzori/Ruwenzori Range|Mountains||0.4|29.9|29.6|0|30.2|0.9
Mount Yasur/Yasur|Mountain|VU|-19.53|169.45
Ambae|Island|VU|-15.39|167.83|167.6|-15.5|168|-15.3
White Island/Whakaari|Island|NZ|-37.52|177.18
Mount Ruapehu/Ruapehu|Mountain|NZ|-39.28|175.57
Mount Cook/Aoraki/Aoraki Mount Cook|Mountain|NZ|-43.6|170.14
Hunga Tonga/Hunga Tonga-Hunga Haapai|Island|TO|-20.54|-175.39
Piton de la Fournaise|Mountain|RE|-21.24|55.71
Erta Ale|Mountain|ET|13.6|40.67
Ol Doinyo Lengai|Mountain|TZ|-2.76|35.91
Cumbre Vieja|Mountain|ES|28.57|-17.84
Stromboli|Island|IT|38.79|15.21
Campi Flegrei/Phlegraean Fields|Region|IT|40.83|14.14
Mount Vesuvius/Vesuvius/Vesuvio|Mountain|IT|40.82|14.43
Bardarbunga/Bárðarbunga|Mountain|IS|64.64|-17.53
Eyjafjallajokull/Eyjafjallajökull|Mountain|IS|63.63|-19.62
Katla|Mountain|IS|63.63|-19.05
Table Mountain|Mountain|ZA|-33.96|18.41
Annapurna|Mountain|NP|28.6|83.82
Kangchenjunga/Kanchenjunga|Mountain||27.7|88.15
Dolomites/Dolomiti|Mountains|IT|46.4|11.9|11.3|46|12.6|46.8
Swiss Alps|Mountains|CH|46.5|8.3|6.8|45.8|10.5|47.2
Himalaya/The Himalayas/Himalayan Mountains|Mountains||29|84|73|26.5|96|36
Rockies/The Rockies|Mountains||45|-112|-127|35|-104.5|59
Cascades/The Cascades|Mountains||46|-121.5|-123|40.2|-119.5|50.5
Appalachians/Appalachia/The Appalachians|Mountains||38|-81|-88|33|-75|42.5
Smoky Mountains/Great Smoky Mountains/The Smokies|Mountains|US|35.6|-83.5|-84.1|35.4|-82.9|35.9
Carpathians/The Carpathians|Mountains||47.5|22.5|16.5|44.5|26.8|50
Pamirs/The Pamirs/Pamir|Mountains||38.5|73|70.5|36.8|75.5|39.8
Tien Shan/Tianshan|Mountains||42|79|69|39.5|95|45
Nuba Mountains|Mountains|SD|11.2|30.6|29|10|31.8|12.5
Jebel Marra/Jabal Marra/Marra Mountains|Mountains|SD|13|24.3|23.8|12.6|24.7|13.6
Hoggar/Hoggar Mountains/Ahaggar Mountains/Ahaggar|Mountains|DZ|23.3|5.5|3.5|21|8|25.5
Simien Mountains|Mountains|ET|13.25|38.2|37.8|13|38.6|13.5
Spin Ghar/Safed Koh/White Mountains of Afghanistan|Mountains||34|70.1|69.3|33.7|71|34.3
Tora Bora|Region|AF|34.12|70.22
Strait of Tiran/Straits of Tiran/Tiran Strait|Strait||28|34.48|34.3|27.8|34.7|28.1
Tiran Island/Tiran|Island||27.95|34.55
Sanafir/Sanafir Island|Island||27.93|34.7
Soya Strait/La Perouse Strait/La Pérouse Strait/Sōya Strait|Strait||45.75|142|141.3|45.3|142.9|46.2
Gulf of Fonseca|Gulf||13.2|-87.7|-88|12.8|-87.3|13.5
Bashi Channel|Strait||21.5|121.1|120.5|21.1|121.8|22
Formosa Strait|Strait||24.5|119.5|117|22.5|121.5|26
Tsushima Strait|Strait||34.2|129.9|128.8|33.5|131|35
Miyako Strait|Strait|JP|24.9|126|125.3|24.3|127.3|26.1
Kerch Strait/Strait of Kerch|Strait||45.3|36.6|36.4|45|36.8|45.5
Strait of Otranto|Strait||40.2|19|18.5|39.6|19.5|40.6
Strait of Sicily/Sicilian Channel/Sicilian Strait|Strait||37.1|11.4|10.3|35.5|13.5|38
Strait of Bonifacio|Strait||41.3|9.2
Great Belt/Storebælt/Storebaelt|Strait|DK|55.4|11|10.7|54.8|11.3|55.9
Little Belt|Strait|DK|55.4|9.8
Strait of Juan de Fuca/Juan de Fuca Strait|Strait||48.3|-124|-124.8|48|-122.7|48.7
Palk Bay|Bay||9.4|79.3|78.9|9|80|10
Gulf of Eilat|Gulf||28.8|34.7|34.3|27.9|35|29.6
Gulf of Sirte|Gulf|LY|31.5|18|15.3|30.2|20.1|32.5
Gulf of Siam|Gulf||9.5|102|99|6|105|13.5
Sea of Cortez|Gulf|MX|27|-111|-114.9|22.9|-105.5|31.8
Gulf of Venezuela|Gulf||11.5|-71|-72|10.9|-70|12.2
Gulf of Darien/Gulf of Darién|Gulf||8.9|-77|-77.5|7.9|-76|9.6
Gulf of Tunis|Gulf|TN|37|10.6|10.2|36.7|11|37.2
Gulf of Tadjoura/Gulf of Tadjourah|Gulf|DJ|11.7|43|42.6|11.5|43.4|11.95
Gulf of Izmit/Izmit Bay|Gulf|TR|40.72|29.6|29.3|40.65|29.95|40.8
Gulf of Iskenderun|Gulf|TR|36.6|35.9|35.4|36.3|36.2|36.95
Gulf of Corinth|Gulf|GR|38.2|22.5|21.8|37.9|23.2|38.45
Gulf of Cadiz/Gulf of Cádiz|Gulf||36.6|-7|-9|35.8|-6|37.3
Gulf of Gdansk/Gdansk Bay/Gdańsk Bay|Gulf||54.6|19.2|18.4|54.3|19.9|54.9
Gulf of St. Lawrence|Gulf|CA|48|-61.5|-66|45.6|-56.5|51.5
Gulf of Persia|Gulf||26.9|51.5|47.9|24|56.4|30.5
Gulf of Kachchh|Gulf|IN|22.6|69.6|68.9|22.2|70.6|23
Gulf of Batabano|Gulf|CU|22.2|-82.5
Bay of Pigs|Bay|CU|22.15|-81.18
Haifa Bay|Bay|IL|32.87|35.04
Manila Bay|Bay|PH|14.55|120.75|120.5|14.3|121|14.9
Tokyo Bay|Bay|JP|35.45|139.85|139.6|35.1|140.1|35.7
Souda Bay/Suda Bay|Bay|GR|35.48|24.15
Cam Ranh Bay/Cam Ranh|Bay|VN|11.95|109.18
Ha Long Bay/Halong Bay|Bay|VN|20.9|107.1|106.8|20.6|107.4|21.1
Bohai/Bohai Gulf/Bo Hai|Sea|CN|38.7|119.5|117.5|37.1|122.3|41
Celtic Sea|Sea||50|-8|-12|47.5|-4.5|52
Levantine Sea/Levantine Basin|Sea||34|33|27|31|36.3|37
Eastern Mediterranean/East Mediterranean/East Med|Sea||34.5|30|22|30.5|36.3|37
Western Mediterranean|Sea||39.5|4|-5.6|35|13|44.4
Central Mediterranean|Sea||35.5|15|10|30.5|20|38.5
South Atlantic/South Atlantic Ocean|Sea||-25|-15|-65|-60|20|0
North Atlantic/North Atlantic Ocean|Sea||40|-40|-80|0|0|65
North Pacific/North Pacific Ocean|Sea||35|-170|120|0|260|60
South Pacific/South Pacific Ocean|Sea||-25|-140|145|-60|290|0
Arctic/The Arctic|Region||78|0|-180|66.5|180|90
Aral Sea|Lake||45|60|58|43.3|61.9|46.9
Caspian/Caspian Basin|Sea||42|50.5|46.6|36.5|54.8|47.1
Baltic/The Baltic|Sea||58|20|9.4|53.9|30.3|65.9
Lake Kinneret/Lake Tiberias/Kinneret|Lake|IL|32.82|35.59|35.5|32.7|35.65|32.9
Lake Nyasa/Lake Nyassa/Lake Niassa|Lake||-12|34.5|33.9|-14.5|35.3|-9.5
Lake Garda/Lago di Garda|Lake|IT|45.6|10.65|10.5|45.4|10.9|45.9
Lake Como/Lago di Como|Lake|IT|46|9.27|9.05|45.8|9.45|46.2
Pangong Lake/Pangong|Lake||33.75|78.65|78.2|33.5|79.8|34
Kakhovka Reservoir|Lake|UA|47.3|34.2|33.3|46.8|35.2|47.9
Lesbos/Lesvos/Mytilene Island|Island|GR|39.2|26.3|25.8|38.9|26.65|39.4
Samos|Island|GR|37.75|26.85|26.55|37.6|27.1|37.85
Santorini/Thira/Thera|Island|GR|36.4|25.43|25.3|36.3|25.5|36.5
Mykonos|Island|GR|37.45|25.37
Kastellorizo/Megisti/Castellorizo|Island|GR|36.15|29.59
Imia/Kardak/Imia Islets|Islands||37.05|27.15
Gozo|Island|MT|36.05|14.25
Pantelleria|Island|IT|36.79|11.99
Linosa|Island|IT|35.86|12.87
Majorca|Island|ES|39.6|2.9|2.3|39.25|3.5|39.95
Minorca|Island|ES|40|4.1|3.8|39.8|4.35|40.1
Alboran Island/Alborán|Island|ES|35.94|-3.03
Perejil Island/Parsley Island|Island||35.91|-5.42
Bornholm|Island|DK|55.13|14.9|14.65|54.95|15.2|55.3
Jerba|Island|TN|33.8|10.9|10.7|33.6|11.1|33.95
Kerkennah Islands|Islands|TN|34.7|11.2
Aland/Aland Islands/Fasta Åland|Islands|AX|60.2|20|19.3|59.7|21.1|60.5
Hiiumaa|Island|EE|58.9|22.6|22|58.7|23.1|59.1
Gogland/Hogland|Island|RU|60.05|26.98
Isle of Skye/Skye|Island|GB|57.3|-6.2|-6.8|57|-5.6|57.7
Rockall|Island||57.6|-13.69
Heimaey/Vestmannaeyjar/Westman Islands|Islands|IS|63.42|-20.27
Kurils/Kurile Islands/The Kurils|Islands||46.5|151.5|145.4|43.4|156.5|50.9
Southern Kurils/Northern Territories/South Kuril Islands|Islands||44.3|146.5|145.3|43.3|149|45.6
Habomai/Habomai Islands|Islands||43.5|146.1
Yonaguni/Yonaguni Island|Island|JP|24.45|123
Ishigaki Island/Ishigaki|Island|JP|24.45|124.2
Miyako Island/Miyakojima Island|Island|JP|24.8|125.3
Amami|Island|JP|28.3|129.4|129.1|28.1|129.75|28.55
Senkakus|Islands||25.75|123.6|123.4|25.7|124.6|25.95
Spratlys/The Spratlys/Spratly/Nansha Islands/Nansha|Islands||9|113|109.5|6.5|117.5|11.8
Paracels/The Paracels/Xisha Islands/Xisha|Islands||16.5|112|111|15.7|113|17.2
Thitu Island/Pag-asa Island/Thitu/Zhongye Island|Island||11.05|114.28
Subi Reef|Reef||10.92|114.08
Sabina Shoal/Escoda Shoal/Xianbin Reef|Shoal||9.75|116.47
Ren'ai Jiao/Renai Reef/Ren'ai Reef|Shoal||9.73|115.86
Reed Bank|Shoal||11.35|116.8
Whitsun Reef|Reef||9.99|114.66
Woody Island/Yongxing Island|Island||16.83|112.34
Itu Aba/Taiping Island|Island||10.38|114.37
Natuna Islands/Natuna/Natuna Sea|Islands|ID|4|108.1|107.5|2.5|109.2|4.9
Quemoy|Islands|TW|24.45|118.35|118.2|24.35|118.5|24.55
Pescadores|Islands|TW|23.57|119.6|119.3|23.2|119.75|23.85
Yeonpyeong/Yeonpyeong Island|Island|KR|37.67|125.7
Baengnyeong Island/Baengnyeongdo/Baengnyeong|Island|KR|37.95|124.67
Liancourt Rocks|Islands||37.24|131.87
Ulleungdo/Ulleung Island|Island|KR|37.5|130.86
Visayas/The Visayas|Islands|PH|10.8|123.2|121.7|9|125.8|12.7
Basilan|Island|PH|6.55|122|121.7|6.3|122.4|6.8
Tawi-Tawi|Islands|PH|5.1|119.95|119.3|4.5|120.5|5.5
Boracay|Island|PH|11.97|121.93
Moluccas/The Moluccas/Spice Islands|Islands|ID|-2.5|129|124.3|-8.3|134.9|2.7
Kalimantan/Indonesian Borneo|Region|ID|-1|114|108.8|-4.2|119|4.4
Celebes|Island|ID|-2|121|118.7|-5.8|125.3|1.8
Western New Guinea|Region|ID|-4|136|129.3|-9.2|141|0.1
Komodo/Komodo Island|Island|ID|-8.55|119.45
Hanish Islands/Hanish|Islands|YE|13.75|42.75|42.6|13.6|42.9|13.9
Zuqar Island/Zuqar|Island|YE|14|42.75
Zubair Islands/Zubair Group|Islands|YE|15.05|42.17
Kamaran Island/Kamaran|Island|YE|15.35|42.58
Suqutra|Island|YE|12.5|53.9|53.3|12.3|54.6|12.7
Farasan Islands/Farasan|Islands|SA|16.7|41.9|41.5|16.4|42.4|17.1
Larak Island/Larak|Island|IR|26.85|56.35
Hormuz Island|Island|IR|27.07|56.46
Qeshm Island|Island|IR|26.8|55.8|55.2|26.5|56.3|27.05
Kish Island/Kish|Island|IR|26.53|53.98
Lavan Island|Island|IR|26.8|53.27
Sirri Island|Island|IR|25.91|54.53
Farsi Island|Island|IR|27.99|50.17
Failaka Island|Island|KW|29.44|48.33
Bubiyan Island/Bubiyan|Island|KW|29.78|48.25
Das Island|Island|AE|25.15|52.87
Ras Isa/Ras Issa/Ras Isa oil terminal|Port|YE|15.12|42.67
Salif/As Salif|Port|YE|15.31|42.67
Pemba Island/Pemba|Island|TZ|-5.2|39.75|39.6|-5.5|39.9|-4.85
Tromelin/Tromelin Island|Island|TF|-15.89|54.52
Glorioso Islands|Islands|TF|-11.55|47.33
Chagos Archipelago/Chagos/Chagos Islands|Islands|IO|-6.3|72|71.2|-7.5|72.6|-5.2
Rapa Nui|Island|CL|-27.1|-109.35
Juan Fernández Islands/Islas Juan Fernandez|Islands|CL|-33.64|-78.83
Isla de Margarita/Margarita Island/Margarita|Island|VE|11|-64|-64.45|10.85|-63.75|11.2
Tortuga/Tortuga Island/Ile de la Tortue|Island|HT|20.04|-72.79
Vieques|Island|PR|18.12|-65.43
Isle of Youth|Island|CU|21.7|-82.8|-83.2|21.4|-82.5|21.95
Florida Keys|Islands|US|24.8|-80.9|-82|24.5|-80.2|25.4
Aleutians/The Aleutians|Islands||52.5|-174|172|51|197|55
Attu/Attu Island|Island|US|52.9|172.9
Big Island/Hawaii Island/Big Island of Hawaii|Island|US|19.6|-155.5|-156.1|18.9|-154.8|20.3
Midway|Island|UM|28.21|-177.37
Kwajalein/Kwajalein Atoll/Kwajalein Island|Island|MH|9.1|167.5|166.8|8.7|167.8|9.45
Martha's Vineyard|Island|US|41.4|-70.62
Nantucket|Island|US|41.28|-70.08
Midwest/American Midwest/US Midwest/Midwestern United States|Region|US|42|-93|-104|36|-80.5|49
US Northeast/Northeastern United States/Northeast US|Region|US|42.5|-73|-80.5|38.8|-67|47.5
US Southwest/American Southwest/Southwestern United States|Region|US|34|-108|-115|31.3|-103|37
US South/American South/Southern United States/Deep South|Region|US|33|-88|-106|25|-75.5|39.5
New England|Region|US|44|-71|-73.7|41|-67|47.5
Pacific Northwest|Region||46.5|-121|-125|42|-111|52
East Coast/US East Coast/Eastern Seaboard|Region|US|38|-76|-82|25|-67|47
West Coast/US West Coast|Region|US|40|-121.5|-124.8|32.5|-117|49
Rust Belt|Region|US|41|-83|-91|38|-75|45
Bible Belt|Region|US|34|-88|-100|30|-78|38
Sun Belt|Region|US|32.5|-98|-120|25|-78|37
Tornado Alley|Region|US|37|-98|-103|32|-93|43
Texas Panhandle|Region|US|35.4|-101.5|-103.1|34.3|-100|36.5
Florida Panhandle|Region|US|30.5|-85.5|-87.6|29.5|-83.5|31
Permian Basin|Basin|US|31.9|-102.5|-104.5|30.3|-100.5|33.5
Mojave/Mojave Desert|Desert|US|35|-116|-118.8|33.8|-113.5|37.5
Upstate New York|Region|US|43|-75.5|-79.8|41.5|-73.3|45
Southern California/SoCal|Region|US|34.3|-117.5|-120.7|32.5|-114.1|35.8
Northern California/NorCal|Region|US|39.3|-121.8|-124.5|36.9|-119.8|42
Northern Virginia|Region|US|38.85|-77.35|-77.9|38.5|-77|39.3
Carpathian Ruthenia|Region|UA|48.4|23.2|22.1|47.9|24.7|49.1
Bessarabia|Region||46.5|29|26.7|45.2|30.6|48.5
Pridnestrovie|Region|MD|47|29.5|28.7|46.4|30.2|48.2
Gagauzia|Region|MD|46.1|28.7|28.2|45.8|29.1|46.5
Transylvania|Region|RO|46.5|24|21.5|45.3|26.5|48
Wallachia|Region|RO|44.5|26|22.5|43.6|28.1|45.6
Moldavia|Region||47|27|25.3|45.4|29|48.5
Dobruja/Dobrogea/Dobrudja|Region||44.2|28.2|27|43.3|29.7|45.4
Vojvodina|Region|RS|45.3|19.9|18.8|44.6|21.6|46.2
Sandzak/Sandžak|Region||43.1|20|18.9|42.6|21|43.6
Presevo Valley/Preševo Valley|Region|RS|42.4|21.7
Slavonia|Region|HR|45.4|17.9|16.5|45|19.1|45.95
Herzegovina|Region|BA|43.3|17.9|17.1|42.5|18.7|43.9
Thrace/Western Thrace/Eastern Thrace|Region||41.3|26.5|24.3|40.3|29|42.4
Thessaly|Region|GR|39.5|22.2|21.1|38.9|23.4|40.2
Judea|Region||31.6|35|34.6|31.2|35.5|31.95
Samaria|Region|PS|32.2|35.2|34.95|31.9|35.55|32.55
Judea and Samaria/Judea & Samaria/Judea and Samaria Area|Region|PS|32|35.25|34.9|31.35|35.57|32.55
Galilee|Region|IL|32.85|35.4|35|32.5|35.65|33.25
Upper Galilee|Region|IL|33|35.45|35.1|32.9|35.65|33.3
Gaza Envelope/Gaza periphery|Region|IL|31.4|34.5|34.2|31.2|34.65|31.65
North Kosovo/Northern Kosovo|Region|XK|43|20.75|20.5|42.8|21|43.3
Netzarim/Netzarim Corridor|Border strip|PS|31.46|34.41
Morag Corridor|Border strip|PS|31.31|34.28
Erez Crossing/Erez/Beit Hanoun crossing|Border crossing||31.56|34.54
Allenby Bridge/King Hussein Bridge/Allenby Crossing|Border crossing||31.87|35.54
Eastern Ghouta/Ghouta/East Ghouta|Region|SY|33.5|36.45|36.2|33.35|36.7|33.65
Hauran/Houran|Region||32.7|36.2|35.8|32.3|36.8|33.2
Jabal al-Druze/Jebel Druze/Jabal Druze|Region|SY|32.7|36.65
Tishrin Dam|Dam|SY|36.38|38.18
Tabqa Dam/Euphrates Dam|Dam|SY|35.87|38.57
Mosul Dam|Dam|IQ|36.63|42.82
Haditha Dam|Dam|IQ|34.21|42.36
Green Zone|Area|IQ|33.31|44.4
Dahiyeh/Dahieh/Dahiya|Area|LB|33.85|35.51
Bint Jbeil|Town|LB|33.12|35.43
Khiam/Al Khiyam|Town|LB|33.33|35.61
Marjayoun|Town|LB|33.36|35.59
Blue Line|Border||33.1|35.4|35.1|33|35.9|33.45
Empty Quarter/The Empty Quarter|Desert||20|50|45|16.5|56.5|23.5
Najd/Nejd|Region|SA|25|44|40|21|48|28.5
Hejaz/Hijaz|Region|SA|23.5|39.3|36|19|42|29.3
Tihama|Plain||16.5|42.5|39.5|12.7|43.6|21.5
Parchin/Parchin military complex|Base|IR|35.52|51.77
Arak nuclear complex/Khondab/Arak reactor|Nuclear site|IR|34.37|49.24
Bushehr Nuclear Power Plant|Nuclear power plant|IR|28.83|50.89
Iranian Kurdistan/Rojhelat|Region|IR|35.7|46.8|44.4|33.5|48.2|38
Turkish Kurdistan/Northern Kurdistan/Bakur|Region|TR|38|41.5|37|36.7|44.8|39.9
Kurdistan|Region||36.5|43.5|37|33.5|48|39.9
Nineveh Plains/Nineveh Plain|Region|IQ|36.5|43.2|42.9|36.2|43.6|36.85
Triangle of Death|Region|IQ|32.95|44.3
Grand Faw Port/Al Faw Grand Port|Port|IQ|29.92|48.48
Azad Jammu and Kashmir|Region|PK|34.2|73.9|73.4|32.8|75.3|35.1
Siliguri Corridor/Chicken's Neck|Region|IN|26.6|88.4|88|26.2|89|27
Chittagong Hill Tracts|Region|BD|22.7|92.2|91.7|21.2|92.7|23.75
Line of Control/LoC|Border||34.3|74.5|73.7|32.8|77.9|35.1
Durand Line|Border||32.5|69.5|60.9|29.4|74.9|37
Torkham/Torkham Crossing|Border crossing||34.12|71.09
Chaman/Spin Boldak Crossing|Border crossing||30.92|66.45
Bagram/Bagram Air Base/Bagram Airfield|Base|AF|34.95|69.27
Manchuria|Region|CN|45.5|125.5|115.5|38.7|135.1|53.6
Kokang|Region|MM|23.7|98.6|98.2|23.3|98.9|24.1
Isan/Isaan|Region|TH|16|103.5|101|14.1|105.7|18.5
Patani/Deep South of Thailand/Thailand Deep South|Region|TH|6.4|101.3|100.5|5.6|102.1|7.3
Southern Thailand/South Thailand|Region|TH|8|99.5|97.7|5.6|102.1|11
Karen State|State|MM|16.9|97.9|97.3|15.1|98.9|19.6
Golden Triangle|Region||20.35|100.1|98.5|19|101.5|22
Indochina/Indochinese Peninsula|Region||16|105|97|8.5|109.5|23.5
East Turkestan|Region|CN|41|85|73.5|34.3|96.4|49.2
Russian Far East/Far East of Russia/Far Eastern Federal District|Region|RU|62|140|105|42.3|190|76
Lachin Corridor|Region|AZ|39.7|46.55
Lachin|Town|AZ|39.64|46.55
Zangezur Corridor/Zangezur/TRIPP|Region|AM|39.1|46.3|45.9|38.85|46.6|39.6
Sapmi/Sápmi|Region||68|22|10|62|41|71.2
Finnish Lapland|Region|FI|67.5|26|20.6|65.8|30|70.1
Alsace|Region|FR|48.4|7.5|6.8|47.4|8.2|49.1
French Riviera/Cote d'Azur/Côte d'Azur/Riviera|Coast|FR|43.5|7|6|43|7.55|43.8
Algarve|Region|PT|37.2|-8.1|-9|36.95|-7.4|37.55
Wallonia/Walloon Region|Region|BE|50.3|4.8|2.8|49.5|6.4|50.8
Flanders|Region|BE|51|4|2.5|50.7|5.9|51.5
Benelux|Region||51|5|2.5|49.4|7.2|53.6
Ulster|Region||54.6|-6.8|-8.8|53.8|-5.4|55.4
Highlands/The Highlands|Region|GB|57.4|-4.8|-6.8|56|-3|58.7
Midlands/The Midlands/English Midlands|Region|GB|52.7|-1.5|-3.2|51.9|0.4|53.6
South Tyrol/Alto Adige|Region|IT|46.7|11.4|10.4|46.2|12.5|47.1
Nordics/Nordic countries/The Nordics|Region||63|15|-24.5|54.5|31.6|71.2
Baltics/Baltic States/The Baltics|Region||57|24.5|20.9|53.9|28.3|59.7
Fertile Crescent|Region||34|40|34|29.5|48.5|38
Sub-Saharan Africa|Region||0|20|-17.6|-35|51.5|18
Azawad|Region|ML|19|0|-7|15|4.3|25
Puntland|Region|SO|9|49.5|47|7|51.4|12
Jubaland/Jubbaland|Region|SO|0.8|42.3|40.9|-1.7|43.6|4
Darfur/Darfur region|Region|SD|13|25|21.8|9|28|20
Ambazonia/Anglophone Cameroon/Southern Cameroons|Region|CM|5.8|9.7|8.5|4|11.2|7.2
Biafra|Region|NG|5.6|7.6|5|4.3|9.5|7.2
Kasai/Greater Kasai|Region|CD|-5|21.5|19.5|-8|24.5|-2.5
Barotseland|Region|ZM|-15.5|23.3|22|-17.9|26|-13
Caprivi Strip|Region|NA|-17.9|23.5|21|-18.5|25.3|-17.5
Transvaal|Region|ZA|-25|28.5|22.6|-27.9|32|-22.1
Kabylia/Kabylie|Region|DZ|36.6|4.5|3.4|36.2|5.8|36.95
Cyrenaica|Region|LY|30|22.5|18|20|25|33
Tripolitania|Region|LY|31|13|9.5|28|17|33.2
Fezzan|Region|LY|26.5|14|9.3|22.5|19|29
Matabeleland|Region|ZW|-19.5|28|25.2|-22.4|30|-17.6
Amazonia/Amazon rainforest/The Amazon|Region||-4|-62|-78|-16|-48|6
Guayana Esequiba|Region|GY|6|-59.5|-61.4|1.2|-57.3|8.6
Orinoco Belt/Orinoco Oil Belt|Region|VE|8.4|-64.5|-67|7.8|-61.5|9.2
Arco Minero/Orinoco Mining Arc|Region|VE|7|-64|-67.3|5.8|-61|8.3
Northern Triangle/Northern Triangle of Central America|Region||14.5|-89|-92.3|12.9|-83.1|17.9
Southern Cone|Region||-35|-65|-76|-56|-48|-20
Outback/Australian Outback/The Outback|Region|AU|-25|132|115|-32|146|-15
Oceania|Region||-18|150|113|-48|200|20
Danakil Depression|Region|ET|14.2|40.3
Sahel region|Region||15|5|-17.5|12|39|18
Korean DMZ/DMZ/Korean Demilitarized Zone/Demilitarized Zone|Border strip|KP KR|38.1|127.3|126.1|37.7|128.4|38.65
GERD/Grand Ethiopian Renaissance Dam/Renaissance Dam/Hidase Dam|Dam|ET|11.21|35.09
Aswan High Dam/Aswan Dam|Dam|EG|23.97|32.88
Merowe Dam|Dam|SD|18.67|32.05
Hoover Dam|Dam|US|36.02|-114.74
Oroville Dam|Dam|US|39.54|-121.49
Itaipu Dam/Itaipu|Dam|BR PY|-25.41|-54.59
Akosombo Dam|Dam|GH|6.3|0.06
Kariba Dam|Dam|ZM ZW|-16.52|28.76
Inga Dams/Inga Dam|Dam|CD|-5.52|13.62
Ataturk Dam/Atatürk Dam|Dam|TR|37.48|38.32
Ilisu Dam|Dam|TR|37.53|41.85
Kiel Canal|Canal|DE|54.2|9.5|9.1|53.9|10.15|54.4
Corinth Canal|Canal|GR|37.93|22.98
Fukushima Daiichi/Fukushima Daiichi Nuclear Power Plant/Fukushima nuclear plant|Nuclear power plant|JP|37.42|141.03
Chernobyl Nuclear Power Plant/Chornobyl Nuclear Power Plant/Chernobyl NPP|Nuclear power plant|UA|51.39|30.1
ZNPP|Nuclear power plant|UA|47.51|34.59
Kursk Nuclear Power Plant/Kursk NPP|Nuclear power plant|RU|51.68|35.61
Rooppur|Nuclear power plant|BD|24.07|89.05
Akkuyu/Akkuyu Nuclear Power Plant|Nuclear power plant|TR|36.14|33.54
Barakah/Barakah Nuclear Power Plant|Nuclear power plant|AE|23.96|52.23
Dimona reactor/Negev Nuclear Research Center|Nuclear site|IL|31|35.14
Sellafield|Nuclear site|GB|54.42|-3.5
Kennedy Space Center/Cape Kennedy|Launch site|US|28.57|-80.65
Vandenberg/Vandenberg Space Force Base/Vandenberg Air Force Base|Launch site|US|34.74|-120.57
Starbase/Boca Chica/Boca Chica Beach/Boca Chica Village|Launch site|US|25.99|-97.16
Guiana Space Centre/Guiana Space Center/Centre Spatial Guyanais|Launch site|GF|5.22|-52.77
Jiuquan Satellite Launch Center/Jiuquan Satellite Launch Centre/Jiuquan Space Center|Launch site|CN|40.96|100.29
Xichang Satellite Launch Center/Xichang Satellite Launch Centre|Launch site|CN|28.25|102.03
Taiyuan Satellite Launch Center/Taiyuan Satellite Launch Centre|Launch site|CN|38.85|111.61
Wenchang Space Launch Site/Wenchang Satellite Launch Center/Wenchang Spacecraft Launch Site|Launch site|CN|19.61|110.95
Tanegashima Space Center/Tanegashima Space Centre|Launch site|JP|30.4|130.97
Tanegashima/Tanegashima Island|Island|JP|30.59|131
Uchinoura/Uchinoura Space Center|Launch site|JP|31.25|131.08
Naro Space Center/Naro Space Centre|Launch site|KR|34.43|127.54
Goheung|County|KR|34.61|127.28
Esrange/Esrange Space Center|Launch site|SE|67.89|21.1
Andøya Spaceport/Andoya Spaceport/Andøya Space|Launch site|NO|69.11|15.59
Andøya/Andoya|Island|NO|69.13|15.85
SaxaVord/SaxaVord Spaceport|Launch site|GB|60.82|-0.77
Unst|Island|GB|60.75|-0.88
Mahia/Mahia Peninsula/Māhia|Peninsula|NZ|-39.17|177.88
Rocket Lab Launch Complex 1/Mahia Launch Complex|Launch site|NZ|-39.26|177.86
Omelek/Omelek Island|Island|MH|9.05|167.74
Palmachim/Palmachim Air Base/Palmachim Airbase|Base|IL|31.9|34.69
Pacific Spaceport Complex/Kodiak Launch Complex|Launch site|US|57.44|-152.34
Spaceport America|Launch site|US|32.99|-106.97
Mojave Air and Space Port|Launch site|US|35.06|-118.15
Alcântara Launch Center/Alcântara Launch Centre|Launch site|BR|-2.32|-44.37
Semnan Space Center/Semnan Space Centre/Imam Khomeini Spaceport/Imam Khomeini Space Center|Launch site|IR|35.23|53.92
Bowen Orbital Spaceport|Launch site|AU|-19.96|148.11
White House/The White House|Building|US|38.9|-77.04
Pentagon/The Pentagon|Building|US|38.87|-77.06
Mar-a-Lago|Building|US|26.68|-80.04
Kremlin/The Kremlin/Moscow Kremlin|Building|RU|55.75|37.62
Elysee Palace/Élysée Palace|Building|FR|48.87|2.32
Buckingham Palace|Building|GB|51.5|-0.14
Big Ben|Building|GB|51.5|-0.12
Whitehall|Street|GB|51.5|-0.13
Westminster|District|GB|51.5|-0.14
Wall Street|Street|US|40.71|-74.01
Downing Street/10 Downing Street|Street|GB|51.5|-0.13
Abbey Road|Street|GB|51.53|-0.18
Tiananmen Square/Tiananmen|Square|CN|39.9|116.39
Tahrir Square|Square|EG|30.04|31.24
Maidan Nezalezhnosti/Maidan|Square|UA|50.45|30.52
Thames|Town|NZ|-37.14|175.55
Hanford Site/Hanford/Hanford Nuclear Reservation|Nuclear site|US|46.55|-119.5
Three Mile Island|Nuclear power plant|US|40.15|-76.72
Jonestown|Former village|GY|7.73|-59.9
Wallops Island|Launch site|US|37.85|-75.48
Baikonur Cosmodrome|Launch site|KZ|45.96|63.31
Vostochny/Vostochny Cosmodrome|Launch site|RU|51.88|128.33
Sriharikota/Satish Dhawan Space Centre|Launch site|IN|13.72|80.23
Semipalatinsk Test Site/Semipalatinsk Polygon|Nuclear test site|KZ|50.1|78.4
Nevada Test Site|Nuclear test site|US|37.1|-116.05
Lop Nur|Nuclear test site|CN|40.5|89.9
Tongchang-ri|Launch site|KP|39.66|124.71
Ream/Ream Naval Base|Base|KH|10.5|103.61
Osan Air Base|Base|KR|37.09|127.03
Aviano/Aviano Air Base|Base|IT|46.03|12.6
Camp David|Base|US|39.65|-77.47
Fort Bragg/Fort Liberty|Base|US|35.14|-79
Fort Hood/Fort Cavazos|Base|US|31.13|-97.78
Pearl Harbor|Base|US|21.36|-157.97
Naval Station Rota|Base|ES|36.62|-6.33
Engels Air Base/Engels-2|Base|RU|51.48|46.21
Shayrat/Shayrat Air Base|Base|SY|34.49|36.91
Rmeilan|Base|SY|37|41.96
Nevatim/Nevatim Air Base|Base|IL|31.21|35.01
Ali Al Salem/Ali Al Salem Air Base|Base|KW|29.35|47.52
Prince Sultan Air Base|Base|SA|24.06|47.58
Muwaffaq Salti/Muwaffaq Salti Air Base|Base|JO|31.83|36.79
Pivdennyi/Yuzhny/Yuzhne/Port of Pivdennyi/Pivdennyi Port/Port Pivdennyi|Port|UA|46.62|31.02
Jebel Ali/Jebel Ali Port|Port|AE|25.01|55.06
Ras Lanuf/Ra's Lanuf|Port|LY|30.5|18.57
Brega/Marsa al-Brega/Marsa el Brega|Port|LY|30.41|19.57
Es Sider|Port|LY|30.63|18.35
Ras Laffan|Port|QA|25.9|51.55
Hambantota Port|Port|LK|6.12|81.11
Dadaab|Town|KE|0.06|40.31
Kakuma|Town|KE|3.71|34.86
Zaatari/Zaatari Camp/Za'atari|Refugee camp|JO|32.29|36.33
Al-Hol/Al-Hawl/Al Hol Camp|Refugee camp|SY|36.38|41.15
Rukban|Refugee camp|JO SY|33.31|38.7
Zamzam/Zamzam Camp|Refugee camp|SD|13.49|25.31
Kutupalong|Refugee camp|BD|21.21|92.16
Yarmouk Camp/Yarmouk|Refugee camp|SY|33.47|36.3
Blue Mountains of Jamaica|Mountains|JM|18.1|-76.65
Faw Peninsula/Al-Faw Peninsula|Peninsula|IQ|30.1|48.35|48|29.85|48.6|30.45
Greek Macedonia|Region|GR|40.8|22.8|20.8|39.9|24.7|41.5
Eastern Galicia/Halychyna|Region||49.4|24|20|48|26|50.6
Darien Gap/Darién Gap|Region||7.9|-77.4|-78.3|7.2|-76.7|8.9
Sulawesi Sea|Sea||4.3|121.3|117.1|0.8|125.6|7.8
Bab-el-Mandeb/Bab al-Mandab/Bab al-Mandeb/Bab el-Mandab|Strait||12.71|43.47|43|12.2|43.9|13.2
Jebel Akhdar/Jabal Akhdar|Mountains|OM|23.2|57.4|56.7|22.9|58.2|23.5
Mount Sinai/Jebel Musa|Mountain|EG|28.54|33.98
Petra|Ancient city|JO|30.33|35.44
Kordofan|Region|SD|12.5|29.7|26.8|9.5|32.5|16.7
Equatoria|Region|SS|5|30.8|26.7|3.5|35.9|7
Hebrides/The Hebrides|Islands|GB|57.4|-7|-8.7|56.5|-5.7|58.5
Sistan and Baluchistan/Sistan-Baluchistan|Province|IR|28.2|60.8|58.8|25|63.3|31.5
Willamette Valley|Valley|US|44.9|-123|-123.6|43.9|-122.4|45.7
Salinas Valley|Valley|US|36.4|-121.3|-121.9|35.8|-120.7|36.8
Coachella Valley|Valley|US|33.7|-116.2|-116.7|33.4|-115.8|34
Antelope Valley|Valley|US|34.75|-118.2|-118.9|34.4|-117.6|35.1
Wadi Rum|Valley|JO|29.58|35.42
Wadi Araba/Arava/Arava Valley/Arabah/Wadi Arabah|Valley||30.3|35.2|34.9|29.55|35.5|31
Barossa Valley/The Barossa|Valley|AU|-34.53|138.95
Hunter Valley|Valley|AU|-32.5|151|150|-33.1|152|-31.9
Yarra Valley|Valley|AU|-37.65|145.5
Lidder Valley|Valley|IN|34|75.3
Spiti Valley/Spiti|Valley|IN|32.25|78.05
Chitral Valley|Valley|PK|35.85|71.8
Baztan Valley/Baztan|Valley|ES|43.15|-1.5
Elqui Valley|Valley|CL|-30|-70.6
Sacred Valley/Sacred Valley of the Incas|Valley|PE|-13.3|-72.1
Aburra Valley/Aburrá Valley|Valley|CO|6.25|-75.57
Ebro Valley|Valley|ES|41.7|-0.9|-3|40.7|0.9|42.8
Douro Valley|Valley|PT|41.16|-7.6
Moselle Valley|Valley||49.9|7
Neelum Valley/Neelam Valley|Valley|PK|34.7|74.1
Kullu Valley|Valley|IN|32|77.1
Bamyan Valley/Bamiyan Valley|Valley|AF|34.83|67.83
Pech Valley|Valley|AF|34.9|70.9
Bamenda Grassfields|Region|CM|6|10.2
Red River Delta|Delta|VN|20.6|106.3|105.4|19.9|107|21.4
Ayeyarwady Delta/Irrawaddy River Delta|Delta|MM|16.2|95.2|94.2|15.6|96.3|17.5
Mekong River Delta|Delta|VN|10|105.8|104.5|8.5|106.9|11
Aures/Aurès/Aures Mountains|Mountains|DZ|35.3|6.6|5.8|34.8|7.3|35.7
Tatras/The Tatras|Mountains||49.2|20.1|19.5|49|20.5|49.4
Rhodopes/Rhodope Mountains|Mountains||41.6|24.5|23.6|41|26.3|42.2
Karakorum/Karakorum Range|Mountains||35.6|76.5|72|33|80|38
Truong Son/Truong Son Mountains/Trường Sơn|Mountains||17.5|105.5|102|12|109|20.5
Oesel/Ösel|Island|EE|58.4|22.5|21.8|57.9|23.4|58.7
Cordillera Central of Luzon|Mountains|PH|17.1|121|120.4|16|121.6|18.4
Snowy Mountains|Mountains|AU|-36.45|148.3|147.9|-37|148.9|-35.5
Sayan Mountains/Sayans|Mountains||53|96|88.5|50.5|103.5|56
Ozark Mountains/The Ozarks|Mountains|US|36.8|-92.5|-95|35.2|-90|38.5
Askja|Mountain|IS|65.03|-16.75
Grimsvotn/Grímsvötn|Mountain|IS|64.42|-17.33
Shiveluch/Sheveluch|Mountain|RU|56.65|161.36
Bezymianny/Bezymyanny|Mountain|RU|55.98|160.59
Ebeko|Mountain|RU|50.69|156.01
Karymsky/Karymskaya Sopka|Mountain|RU|54.05|159.44
Krasheninnikov volcano/Krasheninnikov|Mountain|RU|54.6|160.27
Mount Spurr|Mountain|US|61.3|-152.25
Shishaldin/Mount Shishaldin|Mountain|US|54.76|-163.97
Pavlof/Mount Pavlof/Pavlof Volcano|Mountain|US|55.42|-161.89
Great Sitkin/Great Sitkin Volcano|Mountain|US|52.08|-176.13
Long Valley Caldera|Region|US|37.7|-118.87
Lassen Peak/Mount Lassen|Mountain|US|40.49|-121.51
Mount Asama/Asamayama|Mountain|JP|36.41|138.52
Mount Raung/Raung/Gunung Raung|Mountain|ID|-8.12|114.06
Mount Slamet/Slamet/Gunung Slamet|Mountain|ID|-7.24|109.21
Mount Dempo/Dempo|Mountain|ID|-4.03|103.13
Mount Kerinci/Kerinci/Gunung Kerinci|Mountain|ID|-1.7|101.26
Poas/Poás/Poas Volcano|Mountain|CR|10.2|-84.23
Rincon de la Vieja/Rincón de la Vieja|Mountain|CR|10.83|-85.32
Arenal/Arenal Volcano|Mountain|CR|10.46|-84.7
Irazu/Irazú|Mountain|CR|9.98|-83.85
Turrialba volcano|Mountain|CR|10.02|-83.77
Pacaya|Mountain|GT|14.38|-90.6
Santa Maria volcano|Mountain|GT|14.76|-91.55
Santa Ana volcano/Ilamatepec|Mountain|SV|13.85|-89.63
San Miguel volcano/Chaparrastique|Mountain|SV|13.43|-88.27
San Cristobal volcano|Mountain|NI|12.7|-87
Telica|Mountain|NI|12.6|-86.85
Momotombo|Mountain|NI|12.42|-86.54
Masaya volcano|Mountain|NI|11.98|-86.16
Concepcion volcano|Mountain|NI|11.54|-85.62
Ubinas|Mountain|PE|-16.35|-70.9
Sabancaya|Mountain|PE|-15.79|-71.86
Misti/El Misti|Mountain|PE|-16.29|-71.41
Lascar/Láscar|Mountain|CL|-23.37|-67.73
Reventador/El Reventador|Mountain|EC|-0.08|-77.66
Nevados de Chillan/Nevados de Chillán|Mountain|CL|-36.86|-71.38
Copahue|Mountain||-37.86|-71.18
Calbuco|Mountain|CL|-41.33|-72.61
Chaiten volcano|Mountain|CL|-42.84|-72.65
Purace/Puracé|Mountain|CO|2.32|-76.4
Cerro Machin/Machín|Mountain|CO|4.49|-75.39
Soufriere Hills/Soufrière Hills|Mountain|MS|16.72|-62.18
Kick 'em Jenny|Mountain|GD|12.3|-61.64
Manam/Manam Island|Island|PG|-4.08|145.04
Ulawun/Mount Ulawun|Mountain|PG|-5.05|151.33
Rabaul caldera/Tavurvur|Mountain|PG|-4.24|152.21
Bagana/Mount Bagana|Mountain|PG|-6.14|155.2
El Chichon/El Chichón|Mountain|MX|17.36|-93.23
Fagradalsfjall|Mountain|IS|63.9|-22.27
Svartsengi|Area|IS|63.88|-22.43
Oraefajokull/Öræfajökull|Mountain|IS|64|-16.65
Mount Nemrut|Mountain|TR|37.98|38.74
Mount Cudi/Mount Judi|Mountain|TR|37.37|42.35
Mount Gerizim|Mountain|PS|32.2|35.27
Mount Tabor|Mountain|IL|32.69|35.39
Lenin Peak/Ibn Sina Peak|Mountain|KG TJ|39.34|72.88
Yushan/Yu Shan/Jade Mountain|Mountain|TW|23.47|120.96
Serra do Espinhaço/Espinhaço Mountains|Mountains|BR|-17.5|-43.5|-44.5|-20.7|-41.5|-10.5
Plain of Jars|Plain|LA|19.43|103.15
Cordillera Blanca|Mountains|PE|-9.2|-77.5|-78.2|-10.2|-76.9|-8.5
Ligurian Apennines/Appennino Ligure|Mountains|IT|44.5|9|8.2|44.1|9.9|44.8
Cape Ann|Cape|US|42.65|-70.6
Caesarea|Town|IL|32.5|34.9
Moria|Village|GR|39.13|26.52
Moria Camp/Moria refugee camp|Refugee camp|GR|39.13|26.5
Galata|District|TR|41.03|28.97
Christiania/Freetown Christiania|District|DK|55.67|12.6
Kaltukatjara/Docker River|Village|AU|-24.87|129.08
Novolazarevskaya/Novolazarevskaya Station|Research station|AQ|-70.78|11.82
Aboa/Aboa Station|Research station|AQ|-73.04|-13.41
Mount of Olives|Mountain||31.78|35.24
Temple Mount/Haram al-Sharif/Al-Aqsa/Al Aqsa Mosque|Holy site||31.78|35.24
Masada|Ancient fortress|IL|31.32|35.35
Gulf of Cambay|Gulf|IN|21.5|72.5|71.9|20.7|73|22.4
Gulf of Mottama|Gulf|MM|16.2|96.8|95.5|14.8|97.8|17.5
Gulf of Hammamet|Gulf|TN|36|10.9|10.4|35.5|11.5|36.5
Gulf of Patras|Gulf|GR|38.25|21.5|21.1|38.1|21.8|38.4
Saronic Gulf|Gulf|GR|37.7|23.5|23|37.3|24.1|38
Gulf of Taranto|Gulf|IT|39.8|17.3|16.5|39|18.4|40.5
Gulf of Genoa|Gulf|IT|44.1|8.9|8|43.6|10|44.45
Gulf of Lions|Gulf|FR|43|4|3|42.3|6|43.6
Gulf of Trieste|Gulf||45.65|13.6|13.3|45.45|13.9|45.8
Gulf of Antalya|Gulf|TR|36.5|31|30.4|36|32.2|36.95
Gulf of Naples/Bay of Naples|Gulf|IT|40.7|14.3
Phang Nga Bay|Bay|TH|8.2|98.5
Qinghai Lake/Koko Nor|Lake|CN|36.9|100.1|99.5|36.5|100.9|37.3
Evia/Euboea/Evvoia|Island|GR|38.5|24|22.8|37.9|24.7|39.1
Zakynthos/Zante|Island|GR|37.8|20.8|20.6|37.6|21.05|37.95
Kefalonia/Cephalonia/Cephallenia|Island|GR|38.25|20.55|20.3|38|20.85|38.5
Kythira/Cythera/Kythera|Island|GR|36.25|23
Gavdos|Island|GR|34.84|24.09
Farmakonisi|Island|GR|37.29|27.09
Milos|Island|GR|36.7|24.43
Paros|Island|GR|37.07|25.2
Capri|Island|IT|40.55|14.24
Kotlin Island/Kotlin|Island|RU|60.02|29.7
Solovetsky Islands/Solovki|Islands|RU|65.08|35.7
Iwoto/Ioto|Island|JP|24.78|141.32
Okinotorishima/Okinotori|Island|JP|20.42|136.08
Tsushima/Tsushima Island|Island|JP|34.4|129.33|129.1|34.05|129.55|34.75
Bintan/Bintan Island|Island|ID|1.05|104.5
Mentawai Islands/Mentawai|Islands|ID|-2|99.6|98.5|-3.4|100.5|-0.8
Con Dao/Con Dao Islands/Con Son/Con Son Island|Islands|VN|8.69|106.6
Langkawi/Langkawi Island|Island|MY|6.35|99.8
Green Island/Lüdao|Island|TW|22.66|121.49
Masirah Island/Masirah|Island|OM|20.4|58.8
Goree/Gorée/Goree Island|Island|SN|14.67|-17.4
Manus Island|Island|PG|-2.1|147|146.5|-2.3|147.5|-1.9
Malvinas/Islas Malvinas|Islands||-51.75|-59.5|-61.4|-52.5|-57.7|-51
Queen Charlotte Islands|Islands|CA|53|-132|-133.2|51.9|-131|54.3
Ogasawara Islands|Islands|JP|27.1|142.2
Sir Bani Yas|Island|AE|24.32|52.6
Yas Island|Island|AE|24.49|54.61
Palm Jumeirah|Island|AE|25.11|55.14
Hengam Island|Island|IR|26.64|55.88
Lau Group/Lau Islands|Islands|FJ|-18.3|-178.5|-179.9|-20.8|-178.1|-16.8
Palau Islands|Islands|PW|7.4|134.5|134.1|6.8|134.8|8.2
Santa Catarina Island/Ilha de Santa Catarina|Island|BR|-27.6|-48.49|-48.7|-27.9|-48.3|-27.3
Uchiura Bay/Volcano Bay|Bay|JP|42.33|140.67
McMurdo Sound|Strait|AQ|-77.5|165|162.5|-78.2|167.5|-76.9
Strait of Tartary/Tatar Strait/Tartary Strait|Strait||50|141|139.5|46|142.6|52.5
Yucatán Channel|Strait||21.7|-85.9|-87|21.4|-84.9|21.9
Smith Sound|Strait||78.4|-74|-76|77.9|-72|78.9
`;
/* English names that the list of GeoNames lacks: name of the city|country|others */
const ALSO = `
Enerhodar|UA|Energodar
Khān Yūnis|PS|Khan Younis/Khan Yunis/Khan Yunus
Dayr al Balaḩ|PS|Deir al-Balah/Deir el-Balah
Al Ḩudaydah|YE|Hodeidah/Hudaydah/Al Hodeidah
Dayr Ḩāfir|SY|Deir Hafer
Ciudad Juárez|MX|Juarez
Mexico City|MX|Ciudad de México/CDMX
Slovyansk|UA|Slavyansk/Sloviansk
Kostyantynivka|UA|Konstantinovka/Kostiantynivka
Bakhmut|UA|Artemovsk/Artyomovsk/Artemivsk
Lyman|UA|Krasny Liman
Toretsk|UA|Dzerzhinsk
Vovchansk|UA|Volchansk
Avdiyivka|UA|Avdiivka/Avdeevka
Pokrovsk|UA|Krasnoarmeysk
Beersheba|IL|Beer Sheva/Beersheva/Be'er Sheva
Tamanghasset|DZ|Tamanrasset
Chornomors’k|UA|Chernomorsk/Illichivsk/Ilyichevsk
Baikonur|KZ|Baykonur
Kaliningrad|RU|Königsberg/Koenigsberg
Novorossiysk|RU|Novorossiisk
Alexandroupoli|GR|Alexandroupolis
Mazār-e Sharīf|AF|Mazar-i-Sharif
Abqaiq|SA|Buqayq
Sa'dah|YE|Saada/Sa'ada
Arīsh|EG|Al-Arish/El-Arish/Arish
Misratah|LY|Misurata/Misrata
Al Ḩasakah|SY|Hasakah/Hassakeh/Hasakeh
Al-Junaynah|SD|Geneina/El Geneina
Mocha|YE|Mokha/Al Mokha/Al Mukha
Dihok|IQ|Dohuk/Duhok
Sinjār|IQ|Shingal/Shengal
Al Fāw|IQ|Faw/Al-Faw
Al Fallūjah|IQ|Fallujah/Falluja
Manbij|SY|Membij
Ālbū Kamāl|SY|Abu Kamal/Albukamal/Al-Bukamal
Dar‘ā|SY|Deraa/Dara
Deir ez-Zor|SY|Deir Ezzor/Deir al-Zor/Dayr az-Zawr
Al Qāmishlī|SY|Qamishli/Qamishlo
Sidon|LB|Saida
Tyre|LB|Sour
En Nâqoûra|LB|Naqoura/Naqura
Nabatîyé et Tahta|LB|Nabatieh/Nabatiyeh
Lüshun|CN|Port Arthur
Pivdenne|UA|Yuzhny
Hostomel|UA|Gostomel
Arkhangel’sk|RU|Archangel/Archangelsk/Arkhangelsk
Niš|RS|Nish
Marawi City|PH|Marawi
Al Burayqah|LY|Brega/Marsa el-Brega
Darnah|LY|Derna
Sirte|LY|Sirt
Sabha|LY|Sebha
Zuwarah|LY|Zuwara
Bosaso|SO|Bossaso
Mek'ele|ET|Mekelle/Mekele
İznik|TR|Nicaea
Sitten|CH|Sion
`;

const taken = new Map(); // names the app has already, and those written so far -> what is called so
for (const l of REGIONS.trim().split('\n')) {
  const [names, kind, cc, lat, lon, ...box] = l.split('|');
  for (const n of names.split('/')) taken.set(words(n), { kind, cc, lat, lon, box });
}
// only those that somebody claims are found by their names there (areas() in js/core/geo.js), and Hans Island has been shared
for (const d of DISPUTED) if (d.by) for (const n of d.n.split(' / ')) taken.set(words(n), {});
const rows = [],
  put = (names, kind, cc, lat, lon, box) => {
    names = names
      .flatMap(n => (n || '').split(',')) // "Whalen, Ugelen"
      .map(n => n.trim())
      .filter((n, i, l) => n && !/[|/]/.test(n) && l.findIndex(x => x && words(x) === words(n)) === i);
    if (!names.length || names.some(n => taken.has(words(n)))) return;
    const row = { names, kind, cc, lat: r(lat), lon: r(lon), box: (box || []).map(v => String(+v.toFixed(1))) };
    for (const n of names) taken.set(words(n), row);
    rows.push(row);
  };
for (const l of NEWS.trim().split('\n')) {
  const [names, kind, cc, lat, lon, ...box] = l.split('|');
  if (![2, 6].includes([lat, lon, ...box].filter(v => Number.isFinite(+v)).length)) throw new Error('A broken line: ' + l);
  // by hand means wanted: a name that another list has too is left in
  for (const n of names.split('/')) taken.delete(words(n));
  put(names.split('/'), kind, cc, +lat, +lon, box.length && box.map(Number));
}

/* ---- Natural Earth ---- */
const around = polys => {
    const box = turn => {
        const b = [540, 90, -180, -90];
        for (const p of polys)
          for (const [lon, y] of p[0]) {
            const x = turn && lon < 0 ? lon + 360 : lon;
            [b[0], b[1], b[2], b[3]] = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
          }
        return b;
      },
      [b, over] = [box(), box(true)];
    // Wrangel Island reaches over the date line: its east is told as 182.5, and not the whole world as its width
    return over[2] - over[0] < b[2] - b[0] - 1 ? over : b;
  },
  rings = g => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []),
  inRing = (ring, x, y) => {
    let c = false;
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  },
  lands = (await read('ne_10m_admin_0_countries')).flatMap(f =>
    rings(f.geometry).map(p => ({ cc: f.properties.ISO_A2_EH, ring: p[0], box: around([p]) })),
  ),
  landAt = (x, y) => lands.find(({ ring, box: b }) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inRing(ring, x, y))?.cc,
  /* The countries a shape or a spot belongs to. Small islands are not always where the finer map has them, so it is looked around too. */
  owners = (polys, x, y) => {
    const spots = polys.flatMap(p => p[0].filter((_, i, l) => i % Math.ceil(l.length / 40) === 0)),
      mid = landAt(x, y),
      all = new Set([mid, ...spots.map(c => landAt(...c))]),
      look = d => {
        for (let i = 0; i < 8; i++) all.add(landAt(x + d * Math.cos(i * 0.785), y + d * Math.sin(i * 0.785)));
      };
    if (mid && !spots.length) look(0.05); // Mount Everest stands on a border
    for (const d of [0.1, 0.25, 0.5]) if (all.size < 2 && !mid) look(d);
    const l = [...all].filter(c => /^[A-Z]{2}$/.test(c || ''));
    return l.length === 1 ? l[0] : ''; // what lies in several countries is told without one
  };
const KIND = {
    'range/mtn': 'Mountains',
    'island group': 'Islands',
    'pen/cape': 'Peninsula',
    geoarea: 'Region',
    isthmus: 'Region',
    foothills: 'Region',
    gorge: 'Valley',
    lowland: 'Plain',
    fjord: 'Sea',
    sound: 'Strait',
    channel: 'Strait',
    'spot elevation': 'Mountain',
  },
  kindOf = s => KIND[s.toLowerCase()] || s[0].toUpperCase() + s.slice(1).toLowerCase(),
  /* "KOLA PENINSULA", "Balkan Mts." */
  written = s =>
    (s || '')
      .replace(/\bMts?\.(?= |$)/gi, m => (/s/i.test(m) ? 'Mountains' : 'Mount'))
      .replace(/\bMTS?\.?$/g, 'Mountains')
      .replace(/\bPen\./gi, 'Peninsula')
      .replace(/\bIs\./gi, 'Islands')
      .replace(/\bI\./gi, 'Island')
      .replace(/\bStr\./gi, 'Strait')
      .replace(/^[\p{Lu}\P{L}]+$/u, m => m.toLowerCase().replace(/(?<!\p{L})\p{L}/gu, c => c.toUpperCase())),
  big = s => s && s[0].toUpperCase() + s.slice(1);
for (const f of await read('ne_10m_geography_marine_polys')) {
  const p = f.properties,
    b = around(rings(f.geometry)),
    [x, y] = spotOf(rings(f.geometry), b);
  if (p.name_en || p.name) put([big(p.name_en), written(p.name), written(p.namealt)], kindOf(p.featurecla), '', y, x, b);
}
for (const f of await read('ne_10m_geography_regions_polys')) {
  const p = f.properties,
    polys = rings(f.geometry),
    b = around(polys);
  if (!p.NAME_EN || p.SCALERANK > 7 || /^(continent|lake)$/i.test(p.FEATURECLA)) continue;
  const [x, y] = spotOf(polys, b);
  put([big(p.NAME_EN), written(p.NAME), written(p.NAMEALT)], kindOf(p.FEATURECLA), owners(polys, x, y), y, x, b);
}
for (const [file, least] of [
  ['ne_10m_geography_regions_points', 7],
  ['ne_10m_geography_regions_elevation_points', 10], // all of them: Mount Hermon and Nanga Parbat are of rank 9
])
  for (const f of await read(file)) {
    const p = f.properties,
      [x, y] = f.geometry.coordinates;
    if (p.scalerank <= least && (p.name_en || p.name))
      put([big(p.name_en), written(p.name), written(p.name_alt)], kindOf(p.featurecla), owners([], x, y), y, x);
  }

/* The files in a large ZIP file, still packed, and the lines of one of them. */
function* entries(buf) {
  let e = buf.length - 22;
  while (buf.readUInt32LE(e) !== 0x06054b50) e--;
  for (let at = buf.readUInt32LE(e + 16); buf.readUInt32LE(at) === 0x02014b50;) {
    const [n, more, note] = [28, 30, 32].map(k => buf.readUInt16LE(at + k)),
      off = buf.readUInt32LE(at + 42),
      from = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    yield [buf.toString('utf8', at + 46, at + 46 + n), buf.subarray(from, from + buf.readUInt32LE(at + 20))];
    at += 46 + n + more + note;
  }
}
async function* linesOf(name) {
  const [, packed] = [...entries(await zip(name + '.zip'))].find(x => x[0] === name + '.txt');
  yield* readline.createInterface({ input: Readable.from([packed]).pipe(zlib.createInflateRaw()) });
}

/* ---- cities ---- */
const city = new Map(),
  { names } = JSON.parse(await fs.readFile(new URL('./jobs/geonames.json', import.meta.url), 'utf8')), // as the list of cities has them
  squares = new Map(),
  near = (lat, lon) =>
    [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(k => squares.get(`${Math.floor(lat * 5) + i},${Math.floor(lon * 5) + k}`) || []));
for (const l of String(unzipFirst(await zip('cities15000.zip'))).split('\n')) {
  const c = l.split('\t');
  if (!(+c[14] > 0)) continue;
  city.set(c[0], { name: names[c[0]] || c[1], cc: c[8], at: [+c[4], +c[5]], pop: +c[14], more: new Map() });
  const k = `${Math.floor(c[4] * 5)},${Math.floor(c[5] * 5)}`;
  (squares.get(k) || squares.set(k, []).get(k)).push(c);
}
// small towns that a map of the world names, where no city of the list is close by
for (const f of await read('ne_10m_populated_places_simple')) {
  const p = f.properties,
    { latitude: y, longitude: x } = p;
  if (p.name === 'Agdam') continue; // a village far from the city of Aghdam, which everybody means by that
  if (near(y, x).some(c => Math.hypot(c[4] - y, (c[5] - x) * Math.cos(y / 57.3)) < 0.12)) continue;
  put(
    [p.name, p.nameascii, p.namealt],
    /scientific/i.test(p.featurecla) ? 'Research station' : p.pop_max < 1000 ? 'Village' : 'Town',
    /^[A-Z]{2}$/.test(p.iso_a2) ? p.iso_a2 : landAt(x, y) || '',
    y,
    x,
  );
}
const had = new Map(
    OTHERNAMES.trim()
      .split('\n')
      .map(l => l.split('|'))
      .map(([n, cc, all]) => [`${n}|${cc}`, new Set(all.split('/').map(words))]),
  ),
  // "Tainan City", "Seoul-si", "Costa Mesa (Orange County)": nothing but the name and what it is
  CLUTTER =
    /\b(city|town|district|municipality|region|area|province|oblast|county|township|village|shi|si|ku|gu|dong|station)\b|[(,|/]|^.{26}|\d/i,
  add = (c, name, wanted) => {
    const f = words(name),
      own = words(c.name);
    if (f.length < 3 || c.more.has(f) || had.get(`${c.name}|${c.cc}`)?.has(f)) return;
    if (ELSEWHERE.get(`${c.name}|${c.cc}`)?.some(x => words(x) === f)) return;
    if (wanted ? f === own : ` ${own} `.includes(` ${f} `)) return;
    c.more.set(f, name);
  },
  spoken = new Map(); // id -> the languages that have a name for it, and its English names, the preferred one first
for await (const l of linesOf('alternateNamesV2')) {
  const [, id, lang, name, liked, , slang] = l.split('\t');
  if (lang === 'en' && city.has(id) && !CLUTTER.test(name)) add(city.get(id), name.trim());
  if (city.has(id) || !/^[a-z]{2,3}(-|$)/.test(lang)) continue;
  const o = spoken.get(id) || spoken.set(id, { tongues: new Set(), en: [] }).get(id);
  o.tongues.add(lang);
  if (lang === 'en' && !slang && !/[\d(,;/|]/.test(name)) o.en[liked ? 'unshift' : 'push'](name.trim());
}
for (const l of ALSO.trim().split('\n')) {
  const [name, cc, all] = l.split('|'),
    c = [...city.values()].find(x => x.name === name && x.cc === cc);
  if (!c) throw new Error('Not in the list of cities: ' + l);
  for (const n of all.split('/')) add(c, n, true);
}

/* ---- islands, mountains, waters and regions of GeoNames ---- */
/* kind and how many languages have to have a name for one: what people speak of has one in many. */
const SPOKEN = {
    ISL: ['Island', 12],
    ISLS: ['Islands', 8],
    ATOL: ['Atoll', 10],
    MT: ['Mountain', 18],
    PK: ['Mountain', 8],
    VLC: ['Volcano', 6],
    MTS: ['Mountains', 12],
    HLLS: ['Mountains', 8],
    PEN: ['Peninsula', 6],
    CAPE: ['Cape', 8],
    VAL: ['Valley', 6],
    GRGE: ['Valley', 6],
    CNYN: ['Valley', 6],
    DLTA: ['Delta', 6],
    PLAT: ['Plateau', 6],
    PLN: ['Plain', 6],
    DSRT: ['Desert', 6],
    UPLD: ['Region', 6],
    RGN: ['Region', 6],
    AREA: ['Region', 8],
    STRT: ['Strait', 6],
    CHN: ['Strait', 6],
    SD: ['Strait', 6],
    GULF: ['Gulf', 6],
    BAY: ['Bay', 8],
    SEA: ['Sea', 6],
    LK: ['Lake', 10],
    LGN: ['Lake', 8],
    RSV: ['Lake', 8],
    DAM: ['Dam', 8],
    CNL: ['Canal', 6],
  },
  /* the name alone: "Samos Island" and "Nisí Sámos" are the Samos of another list */
  core = x =>
    words(x)
      .replace(
        /\b(the|of|islands?|isles?|nisi|isola|isla|ostrov|pulau|gunung|mount|mountains?|mt|volcano|lake|lago|gulf|bay|straits?|sea)\b/g,
        '',
      )
      .replace(/ +/g, ' ')
      .trim(),
  cores = new Map(),
  wet = kind => /^(sea|ocean|gulf|bay|lake|strait|channel)$/i.test(kind),
  large = new Set(), // the names of large cities: Lemberg is Lviv, and no hill in Germany
  often = new Map(), // name -> how many places of the world that are no town are called so
  famous = [];
for await (const l of linesOf('allCountries')) {
  const [id, name, ascii, , lat, lon, group, code, cc, also] = l.split('\t');
  if (!/[THLS]/.test(group) || !SPOKEN[code]) continue;
  const f = words(ascii || name);
  often.set(f, (often.get(f) || 0) + 1);
  const o = spoken.get(id),
    n = o?.tongues.size || 0;
  // one without an English name is no place that is asked for here, and a region across countries ("Western Asia") needs more than a spot
  if (n >= SPOKEN[code][1] && o.en.length && (cc || SPOKEN[code][0] !== 'Region'))
    famous.push({ n, kind: SPOKEN[code][0], cc: also && also !== cc ? '' : cc, lat, lon, names: [...o.en, name] });
}
for (const c of city.values())
  if (c.pop > 3e5) for (const x of [words(c.name), ...c.more.keys(), ...(had.get(`${c.name}|${c.cc}`) || [])]) large.add(x);
const note = o => {
  for (const x of o.names || []) cores.set(core(x), [...(cores.get(core(x)) || []), o]);
};
for (const [x, o] of taken) o.names || cores.set(core(x), [...(cores.get(core(x)) || []), o]);
rows.forEach(note);
for (const { n, kind, cc, lat, lon, names } of famous.sort((a, b) => b.n - a.n)) {
  // a Green Island is in many seas, and only one that nearly everybody has a name for is meant by that; few ask for a ridge in Antarctica
  const good = names.filter(
      x => words(x).length > 2 && (often.get(words(x)) || 0) <= (n > 24 ? 20 : 4) && !(n < 40 && large.has(words(x))),
    ),
    free = good.filter(x => !taken.has(words(x)));
  if (!free.length || (cc === 'AQ' && n < 25)) continue;
  // the same place under more names: they are added to it, or told beside it where another list of the app has it
  const o = good
    .flatMap(x => [taken.get(words(x)) || [], cores.get(core(x)) || []].flat())
    .find(
      x =>
        x.lat &&
        x.kind !== 'River' && // the Tiber Island is no part of the Tiber
        wet(x.kind) === wet(kind) &&
        Math.hypot(x.lat - lat, (((x.lon - lon + 540) % 360) - 180) * Math.cos(lat / 57.3)) < (x.box.length ? 3 : 0.3),
    );
  if (o?.names) {
    for (const x of free)
      if (!taken.has(words(x))) {
        taken.set(words(x), o);
        o.names.push(x);
      }
  } else if (o) put(free, o.kind, o.cc, +o.lat, +o.lon, o.box.map(Number));
  else if (free.length === good.length) {
    put(free, kind, cc, +lat, +lon);
    note(rows[rows.length - 1]);
  }
}
const more = [...city.values()].filter(c => c.more.size).map(c => `${c.name}|${c.cc}|${[...c.more.values()].join('/')}`);
if (rows.length < 1500 || more.length < 800 || !more.some(l => l === 'Tadmur|SY|Palmyra'))
  throw new Error('This does not look complete.');
const text = l =>
  l
    .sort()
    .join('\n')
    .replace(/[\\`$]/g, '\\$&');
await fs.writeFile(
  OUT,
  `// Made by scripts/moreplaces.mjs from Natural Earth (public domain) and GeoNames (CC BY 4.0). Change that file, not this one.
// One line for each: names (the first is shown)|kind|country|latitude|longitude, and for larger ones west|south|east|north
export const MOREPLACES = \`
${text(rows.map(o => [o.names.join('/'), o.kind, o.cc, o.lat, o.lon, ...o.box].join('|')))}
\`;
// English names of cities in the list: name|country|others
export const MORENAMES = \`
${text(more)}
\`;
`,
);
console.log(`${rows.length} places, ${more.length} cities with English names`);
