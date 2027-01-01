// Shared by othernames.mjs and moreplaces.mjs: names of a city in the lists of GeoNames that mean another place to everybody today. That is
// a translation nobody uses (White House for Casablanca), a quarter or the first settlement of a city (Jonestown, Old Town), a state or a
// province around it (Bahia), or an ancient name that a place elsewhere has now (Salem, Caesarea). Otherwise the city would stand on the
// map for them.
const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/** Map of "name|country" -> its names to leave out, folded. */
export const ELSEWHERE = new Map(
  `
Casablanca|MA|White House
Baltimore|US|Jonas Town/Jones Town/Jonestown/Old Town/Oldtown
Atlanta|US|Canebrake/Marthasdale/Marthasville/Standing Peachtree/Terminus/White Hall/Whitehall
Columbus|US|Franklin/Franklinton
Nashville|US|French Lick
Austin|US|Montopolis/Waterloo
Fort Worth|US|Camp Worth
Boston|US|Old Boston/Shawmut/Shawmutt/Shawnnut/Totant/Tramount/Tremont/Trimountain/Trimountaine
South Boston|US|Dorchester Heights
El Paso|US|Concordia/Franklin/Magoffinsville
Portland|US|Bridgetown/Puddletown/Rip City/River City/Stumptown
Denver|US|Saint Charles/The Mexican Diggings/The Spanish Diggings
Aliamanu / Salt Lakes / Foster Village|US|Salt Lake
Albuquerque|US|Methville/New Albuquerque/San Felipe de Neri/San Francisco Xavier
Las Vegas|US|Campi/McWilliamstown/Old Town/Ragtown/Westside
San Diego|US|Davis' Folly/Graytown/New San Diego/San Miguel
San Francisco|US|New Albion
San Jose|US|Pueblo De Alvarado
Sacramento|US|New Helvetia
Jacksonville|US|Cow Creek/Cow Ford/Cowford
Milwaukee|US|Juneautown/Kilbourntown/Winnipesaukee
Phoenix|US|East Phoenix/Hellings Mill/Mill City/Pumpkinsville/Salt River/Smith Station/Smith Station Phenix/Smiths Station
Washington|US|Federal Capital/Federal City/Federal Town
New York City|US|New Orange
Singapore|SG|Garden City
Warsaw|PL|Phoenix City
Amsterdam Nieuw-West|NL|New West
Belém|BR|Bethlehem/Para
Salvador|BR|Bahia/Baia
Recife|BR|Pernambuco
Fortaleza|BR|Ceara
João Pessoa|BR|Parahiba/Parahyba/Paraiba
São Luís|BR|Maranham/Maranhao
Ribeirão Preto|BR|Entre Rios
Asunción|PY|Paraguay
Tijuana|MX|Zaragoza
Gustavo Adolfo Madero|MX|Guadalupe
Ecatepec de Morelos|MX|Morelos/San Cristobal
Amman|JO|Ammon/Philadelphia
Jerusalem|IL|Ariel/Moria/Morias/Salem/Sion
Aleppo|SY|Berea/Beria/Beroea/Veroia
Mashhad|IR|Alexandria
Isfahan|IR|Gay
Kayseri|TR|Caesarea/Caesarea in Cappadocia
Van|TR|Urartu
Antalya|TR|Olbia
Ankara|TR|Angara
Nice|FR|Nicaea/Nicea/Nis
Oslo|NO|Christiania
Geneva|CH|Genua
Vienna|AT|Bienne
Agadir|MA|Santa Cruz
Iaşi|RO|Galata
Târgu Mureş|RO|Neumarkt
Chemnitz|DE|Kamenica
Tolyatti|RU|Stavropol'/Stavropol’/Stawropol
Astana|KZ|Akmola/Aqmola
Jeddah|SA|Judah
Sahiwal|PK|Montgomery
Erode|IN|Brod
Chattogram|BD|Islamabad
Taguig|PH|Santa Ana
Zamboanga|PH|Burleigh School
Kota Kinabalu|MY|Kinabalu
Kumakogen|JP|Shinagawa
Kunshan|CN|Con Son/Yushan
Luoyang|CN|Honan
Hengyang|CN|Henan
Zhongshan|CN|Xiangshan
`
    .trim()
    .split('\n')
    .map(l => {
      const [name, cc, names] = l.split('|');
      return [`${name}|${cc}`, names.split('/').map(fold)];
    }),
);
/** Names that a town has in the list of GeoNames, and that a district, a county or another town of the same country has too. */
export const SHARED = {
  CN: `Biyang Changsha Changyuan Chengxiang Chengyang Chengzhong Dongcun Donghai Fenggang Hanyuan Huaiyang Huayuan Huicheng Jianchang Jinniu
    Kunyang Licheng Liulin Longquan Lucheng Puyang Qincheng Qingquan Shancheng Songling Songyang Suicheng Xigang Xingguo Xiongzhou Xishan
    Yanta Yongfeng Yongqing Zhongshu Zitong`.split(/\s+/),
  JP: 'Fushimi Hanawa Honchō Iijima Kōge Matsuzaki Mie Oshima Sagara Sumiyoshi'.split(' '),
  PE: ['San Fernando', 'San Juan', 'San Martin'],
};
