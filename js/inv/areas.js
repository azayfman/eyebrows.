import { allRegions, alsoCalled, learned, townsNamed, words } from './kinds.js';
// Regions inside countries as a question asks for them: “Which companies are in Bavaria?”, “in Alsace?”, “in Bali?”. US states, the provinces
// of Canada and Australia and the parts of the United Kingdom are not among them: an address names those, and sites.js reads that.

/* Regions that many people ask for and that are no state or province today: names | country and west, south, east, north of each. */
const MORE = `Alsace/Elsass|FR 6.8 47.4 8.3 49.1
Aquitaine|FR -1.8 42.7 1.5 45.8
Auvergne|FR 2 44.6 4.5 46.9
Bengal|IN 85.8 21.5 89.9 27.3|BD 88 20.6 92.7 26.7
Bohemia/Čechy/Böhmen|CZ 12 48.5 16.6 51.1
Borneo/Kalimantan|ID 108.6 -4.9 119 4.4|MY 109.5 0.8 119.3 7.4|BN 114 4 115.4 5.1
Burgundy/Bourgogne/Burgund|FR 2.8 46.1 5.6 48.5
Castile/Castilla|ES -7.1 38 -0.9 43.3
Champagne/Champagne-Ardenne|FR 3.3 47.5 5.9 50.2
Crimea/Krym/Крим/Крым|UA 32.4 44.3 36.7 46.2|RU 32.4 44.3 36.7 46.2
East Anglia|GB -0.5 51.7 1.8 53
Flanders/Vlaanderen/Flandern/Flandre|BE 2.5 50.6 5.9 51.5
Franche-Comté|FR 5.2 46.2 7.2 48.1
Franconia/Franken|DE 8.9 48.8 12.3 50.6
Honshu|JP 130.8 33.4 142.1 41.6
Java/Jawa|ID 105 -8.9 114.7 -5.8
Kashmir|IN 73.4 32.2 80.4 37.1|PK 73.3 32.8 77.9 37.1
Kurdistan|IQ 42.3 34 46.4 37.4|IR 44.4 34.7 48.2 36.5
Kyushu|JP 129.5 31 132.1 34
Lorraine/Lothringen|FR 4.8 47.8 7.7 49.7
Luzon|PH 119.7 12.5 124.2 18.7
Midlands|GB -3.2 51.8 0.4 53.6
Mindanao|PH 119.4 5.3 126.6 10
Moravia/Morava/Mähren|CZ 15.4 48.6 18.9 50.2
Patagonia|AR -74 -55.2 -62 -36|CL -76 -56 -66 -41
Picardy/Picardie|FR 1.3 48.8 4.3 50.4
Pomerania/Pomorze/Pommern|PL 14.1 52.6 19.8 54.9|DE 12.4 53 14.5 54.7
Ruhr Area/Ruhrgebiet|DE 6.4 51.3 8 51.8
Savoy/Savoie|FR 5.6 45 7.2 46.5
Siberia/Sibir/Сибирь|RU 60 49 120 77
Silesia/Śląsk/Slask/Schlesien/Slezsko|PL 14.8 49.3 20 51.9|CZ 17 49.3 18.9 50.5
South Tyrol/Südtirol/Alto Adige|IT 10.3 46.2 12.5 47.1
Sulawesi|ID 118.7 -7.4 125.3 1.8
Sumatra/Sumatera|ID 95 -6.1 106.1 5.9
Transylvania/Transilvania/Siebenbürgen/Ardeal|RO 21.9 45.2 26.7 47.9
Wallonia/Wallonie/Wallonien|BE 2.8 49.4 6.5 50.9
Yorkshire|GB -2.6 53.3 0.2 54.7`,
  /* Other names of regions that are in the list. */
  ALSO = { 'basque country': 'euskadi', brittany: 'breizh', catalonia: 'catalunya', ticino: 'tessin' },
  /* What lies in a country and is a part of it, and not a mountain or a river. */
  KIND =
    /^(?:State|Provin|Region|Canton|County|Republic|Emirate|Islands?|Prefecture|Auto|Union T|Dep|Governorate|District|Division|Territory|Administrative|Special|Capital|Circuit|Federal|Centrally|Unitary|Municipality|Metropolitan)/,
  /* These have the kind of their country in the list, as one place among others, and a town in them is not in the region around it. */
  CITY = /^(?:Municipality|Capital|Metropolitan|Special)/,
  OWN = /^(?:US|CA|AU)$/;
let known = null, // words of a name -> its regions
  upTo = ''; // how much of the lists was there when these were worked out:
const asked = new Map(); // words of a name -> what regionsCalled() gives for it
const index = () => {
  const l = allRegions();
  if (known || !l.length) return known || new Map();
  known = new Map();
  const put = (names, r) => {
    for (const k of new Set(names.split('/').map(words))) if (k) (known.get(k) || known.set(k, []).get(k)).push(r);
  };
  for (const { names, kind, cc, box } of l) if (KIND.test(kind) && !OWN.test(cc)) put(names, { cc, box, kind });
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
/** The regions of this name, as words() gives it: [{ cc, box: [west, south, east, north], kind }]. Not one that is called after its town. */
export const regionsCalled = name => {
  if (upTo !== learned()) {
    upTo = learned();
    asked.clear();
  }
  if (!asked.has(name))
    asked.set(
      name,
      (index().get(name) || []).filter(
        r => !townsNamed(name).some(c => c[1] === r.cc && c[5] > 2e4) && !alsoCalled(name).some(e => e.cc === r.cc),
      ),
    );
  return asked.get(name);
};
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
/** Whether a part of an address is the name of a region, in any spelling, or of one that lies in it: “West Java” for Java. */
export const saysRegion = (name, r) =>
  (index().get(name) || []).some(
    x =>
      x.cc === r.cc &&
      (`${x.box}` === `${r.box}` ||
        (r.kind === 'Old' && holds(r.box, x.box[1], x.box[0], 0.2) && holds(r.box, x.box[3], x.box[2], 0.2))),
  );
