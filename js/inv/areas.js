import { allRegions, alsoCalled, countryOf, remembered, townsNamed, words } from './kinds.js';
// Regions inside countries as a question asks for them: “Which companies are in Bavaria?”, “in Alsace?”, “in Bali?”. US states, the provinces
// of Canada and Australia and the parts of the United Kingdom are not among them: an address names those, and sites.js reads that.

/* Regions that many people ask for and that are no state or province today: names | country and west, south, east, north of each. */
const MORE = `Alentejo|PT -8.9 37.3 -6.9 39.7
Algarve|PT -9 36.9 -7.4 37.6
Alsace/Elsass|FR 6.8 47.4 8.3 49.1
Anatolia/Anadolu/Anatolien|TR 26 36 45 42.1
Aquitaine|FR -1.8 42.7 1.5 45.8
Auvergne|FR 2 44.6 4.5 46.9
Bengal|IN 85.8 21.5 89.9 27.3|BD 88 20.6 92.7 26.7
Bohemia/Čechy/Böhmen|CZ 12 48.5 16.6 51.1
Borneo/Kalimantan|ID 108.6 -4.9 119 4.4|MY 109.5 0.8 119.3 7.4|BN 114 4 115.4 5.1
Bukovina/Bucovina/Bukowina|RO 24.9 47.2 26.8 48|UA 24.9 47.7 27.6 48.7
Burgundy/Bourgogne/Burgund|FR 2.8 46.1 5.6 48.5
Castile/Castilla|ES -7.1 38 -0.9 43.3
Champagne/Champagne-Ardenne|FR 3.3 47.5 5.9 50.2
Connacht/Connaught|IE -10.3 53 -7.5 54.5
Crimea/Krym/Крим/Крым|UA 32.4 44.3 36.7 46.2|RU 32.4 44.3 36.7 46.2
Dalmatia/Dalmacija/Dalmatien|HR 14.7 42.3 18.6 44.5
Darfur|SD 21.8 8.6 28 20
Donbas/Donbass|UA 36.5 46.8 40.3 50.1
Dordogne|FR -0.1 44.5 1.5 45.8
East Anglia|GB -0.5 51.7 1.8 53
Flanders/Vlaanderen/Flandern/Flandre|BE 2.5 50.6 5.9 51.5
Franche-Comté|FR 5.2 46.2 7.2 48.1
Franconia/Franken|DE 8.9 48.8 12.3 50.6
Friuli/Friaul|IT 12.3 45.5 13.9 46.7
Gascony/Gascogne|FR -1.6 42.7 1.3 45
Gran Canaria|ES -15.9 27.7 -15.3 28.2
Honshu|JP 130.8 33.4 142.1 41.6
Java/Jawa|ID 105 -8.9 114.7 -5.8
Jutland/Jylland/Jütland|DK 8 54.8 11 57.8
Kashmir|IN 73.4 32.2 80.4 37.1|PK 73.3 32.8 77.9 37.1
Kurdistan|IQ 42.3 34 46.4 37.4|IR 44.4 34.7 48.2 36.5
Kyushu|JP 129.5 31 132.1 34
Languedoc|FR 1.2 42.6 4.9 44.9
Lanzarote|ES -13.9 28.8 -13.4 29.3
Leinster|IE -8.1 52.1 -6 54.1
Limousin|FR 0.6 44.9 2.7 46.5
Lorraine/Lothringen|FR 4.8 47.8 7.7 49.7
Luzon|PH 119.7 12.5 124.2 18.7
Mallorca/Majorca|ES 2.3 39.2 3.5 40
Manchuria/Mandschurei|CN 115.5 38.7 135.1 53.6
Masuria/Mazury/Masuren|PL 19.5 53.2 23 54.4
Menorca/Minorca|ES 3.7 39.8 4.4 40.1
Midlands|GB -3.2 51.8 0.4 53.6
Mindanao|PH 119.4 5.3 126.6 10
Moldavia|RO 25 45.4 28.3 48.3
Moravia/Morava/Mähren|CZ 15.4 48.6 18.9 50.2
Patagonia|AR -74 -55.2 -62 -36|CL -76 -56 -66 -41
Picardy/Picardie|FR 1.3 48.8 4.3 50.4
Pomerania/Pomorze/Pommern|PL 14.1 52.6 19.8 54.9|DE 12.4 53 14.5 54.7
Rhineland/Rheinland|DE 5.9 49 8.5 51.9
Ruhr Area/Ruhrgebiet|DE 6.4 51.3 8 51.8
Savoy/Savoie|FR 5.6 45 7.2 46.5
Siberia/Sibir/Сибирь|RU 60 49 120 77
Silesia/Śląsk/Slask/Schlesien/Slezsko|PL 14.8 49.3 20 51.9|CZ 17 49.3 18.9 50.5
Slavonia/Slavonija|HR 16.8 45 19.1 46
Somaliland|SO 42.6 8 49.1 11.5
South Tyrol/Südtirol/Alto Adige|IT 10.3 46.2 12.5 47.1
Sulawesi|ID 118.7 -7.4 125.3 1.8
Sumatra/Sumatera|ID 95 -6.1 106.1 5.9
Swabia/Schwaben|DE 8.2 47.5 11 49.2
Thrace/Thraki/Trakya|GR 24.3 40.8 26.7 41.8|TR 26 40 29.2 42.1
Transvaal|ZA 22.6 -27.7 32 -22.1
Transylvania/Transilvania/Siebenbürgen/Ardeal|RO 21.9 45.2 26.7 47.9
Trentino|IT 10.4 45.6 12 46.6
Ulster|GB -8.2 54 -5.4 55.4|IE -8.8 53.7 -6.3 55.4
Vojvodina|RS 18.8 44.6 21.6 46.2
Wallonia/Wallonie/Wallonien|BE 2.8 49.4 6.5 50.9
Westphalia/Westfalen|DE 6.5 51 9.5 52.5
Yorkshire|GB -2.6 53.3 0.2 54.7`,
  /* Other names of regions that are in the list. */
  ALSO = {
    'basque country': 'euskadi',
    brittany: 'breizh',
    'canary islands': 'canarias',
    catalonia: 'catalunya',
    ticino: 'tessin',
  },
  /* What lies in a country and is a part of it, and not a mountain or a river. */
  KIND =
    /^(?:State|Provin|Region|Canton|County|Republic|Emirate|Islands?|National T|Prefecture|Auto|Union T|Dep|Governorate|District|Division|Territory|Administrative|Special|Capital|Circuit|Federal|Centrally|Unitary|Municipality|Metropolitan)/,
  /* These have the kind of their country in the list, as one place among others, and a town in them is not in the region around it. */
  CITY = /^(?:Municipality|Capital|Metropolitan|Special)/,
  OWN = /^(?:US|CA|AU)$/;
/* What a region is, as many write it beside its name: “Zhejiang Province”, “Kanton Aargau”, “Co. Kildare”, “Gyeonggi-do”. */
const WORD =
    'province|prov|region|state|county|department|governorate|district|canton|prefecture|oblast|obl|krai|okrug|voivodeship|republic|emirate|division|parish',
  IN_FRONT = new RegExp(
    `^(?:the )?(?:${WORD}|co|land|bundesland|freistaat|provincia|provinsi|provincie|provinz|regione|regiao|estado|departamento|departement|dept|dpto|distrito|distrikt|kanton|cantone|judetul|jud|wojewodztwo|woj|respublika|republik|republica|emirat|wilaya) (?:(?:of|de|del|di|da|do|du|des|d) )?(?=\\p{L})`,
    'u',
  ),
  BEHIND_IT = new RegExp(
    `(?<=\\p{L})(?:(?: (?:uyghur|uygur|uighur|zhuang|hui))?(?: autonomous)? (?:${WORD}|oblasti|sheng|do|ken|fu))+$`,
    'u',
  );
/* The name of a region alone, without that word. */
const withoutWord = name => name.replace(IN_FRONT, '').replace(BEHIND_IT, '');
/* “Departement de la Somme” is Somme, and “El Paraíso” not Paraíso. */
const noArticle = name => `~${name.replace(/^(?:la|le|el|les|los|las) (?=\p{L}{2})/u, '')}`;
let known = null, // words of a name -> its regions
  plain = null; // the same for the names without the word of their kind
const index = () => {
  const l = allRegions();
  if (known || !l.length) return known || new Map();
  known = new Map();
  plain = new Map();
  const add = (to, k, r) => k && !to.get(k)?.includes(r) && (to.get(k) || to.set(k, []).get(k)).push(r);
  const put = (names, r) => {
    for (const k of names.split('/').map(words)) {
      if (!OWN.test(r.cc)) add(known, k, r);
      for (const x of [withoutWord(k), noArticle(withoutWord(k))]) add(plain, x, r);
    }
  };
  for (const { names, kind, cc, box } of l) if (KIND.test(kind)) put(names, { cc, box, kind });
  for (const l of MORE.split('\n')) {
    const [names, ...lands] = l.split('|');
    for (const x of lands) {
      const [cc, ...box] = x.split(' ');
      put(names, { cc, box: box.map(Number), kind: 'Old' });
    }
  }
  for (const [name, also] of Object.entries(ALSO)) known.set(also, known.get(name) || []);
  return known;
};
/** The regions that a part of an address can mean, where the word for what it is can be missing or be another one. */
export const regionsSaid = name => {
  const x = withoutWord(name);
  return index().get(name) || plain?.get(x === name ? x : noArticle(x)) || [];
};
/** The regions of this name, as words() gives it, with the word for what they are or without it, also those that are called after their town. */
export const regionsNamed = name => {
  const l = regionsSaid(name);
  if (index().has(name)) return l;
  // “State of Maryland” is not in Liberia, “region of Mali” not in Guinea, and “Kent County” is in Michigan
  return l.some(r => OWN.test(r.cc)) || countryOf(withoutWord(name))
    ? []
    : l.filter(r => !/ county$/.test(name) || !/^(?:GB|IE)$/.test(r.cc));
};
/** The regions of this name, as words() gives it: [{ cc, box: [west, south, east, north], kind }]. Not one that is called after its town. */
export const regionsCalled = remembered(name =>
  regionsNamed(name).filter(
    r => !townsNamed(name).some(c => c[1] === r.cc && c[5] > 2e4) && !alsoCalled(name).some(e => e.cc === r.cc),
  ),
);
const holds = ([w, s, e, n], lat, lon, more = 0) =>
  lat >= s - more &&
  lat <= n + more &&
  (lon < w - more ? lon + 360 : lon) >= w - more &&
  (lon < w - more ? lon + 360 : lon) <= e + more;
/** Whether a town of the list can lie in a region. The box around Brandenburg holds Berlin, which is a state of its own. */
export const isInRegion = ([name, cc, , lat, lon], r) =>
  cc === r.cc &&
  holds(r.box, lat, lon) &&
  !(index().get(words(name)) || []).some(
    x => x !== r && x.cc === cc && (x.kind === r.kind || CITY.test(x.kind)) && holds(x.box, lat, lon),
  );
/** Whether a part of an address is the name of a region, in any spelling, or of one that lies in it: “West Java” for Java. land: where that is known. */
export const saysRegion = (name, r, land) =>
  (land ? regionsSaid : regionsNamed)(name).some(
    x =>
      x === r ||
      (x.cc === r.cc && r.kind === 'Old' && holds(r.box, x.box[1], x.box[0], 0.2) && holds(r.box, x.box[3], x.box[2], 0.2)),
  );
/** Whether it is the name of another region of the same kind beside this one: “Baden-Württemberg” is not Bavaria. */
export const saysOther = (name, r) => {
  const l = regionsNamed(name).filter(x => x.cc === r.cc && x.kind === r.kind);
  return l.length > 0 && !l.includes(r);
};
