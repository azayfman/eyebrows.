// The kinds of things, from near to far, for the list "Places" and for the search.
import { key } from '../names.js';

/** [heading, what is under it, the kinds in their order]. A kind that is missing here stands at the end, under "More". */
export const GROUPS = [
  [
    'On the Earth and around it',
    'Cities and countries, and all that people have sent up into an orbit.',
    'home town land sat-station sat-science sat-nav sat-weather sat-earth sat-geo sat-starlink sat-fleet sat-working sat-silent sat-rocket sat-debris',
  ],
  [
    'The solar system',
    'The planets of the Sun, their moons, the small worlds between them, and our spacecraft.',
    'planet moon dwarf spot craft region neo asteroid trojan centaur tno comet interstellar',
  ],
  [
    'Stars and their planets',
    'Other suns, the figures they form in our sky, and the planets that go round them.',
    'star constellation cluster world-mild world-rock world-super world-neptune world-giant world-hot world-lava',
  ],
  [
    'Where stars are born and die',
    'Clouds of gas, and the small dense balls that large stars leave behind.',
    'nebula pulsar magnetar',
  ],
  ['Black holes', 'Seen by what they do to the light and to the stars around them.', 'hole hole-maybe merger hole-giant quasar'],
  [
    'Galaxies and beyond',
    'From our own Milky Way to the oldest light there is.',
    'part galaxy galaxy-cluster structure void lens early field light idea',
  ],
].map(([name, text, kinds]) => ({ name, text, kinds: kinds.split(' ') }));

/** What the name of a kind does not say by itself. */
export const NOTE = {
  land: 'And areas such as Greenland and Hong Kong',
  town: 'All with 15,000 people or more, and every capital',
  'sat-station': 'With the ships that are docked there',
  'sat-nav': 'GPS, Galileo, GLONASS and BeiDou',
  'sat-science': 'Hubble and others',
  'sat-geo': 'They seem to stand still in the sky',
  'sat-silent': 'Still up there, but no longer working',
  'sat-debris': 'Pieces of broken rockets and satellites',
  dwarf: 'Pluto, Ceres and others',
  spot: 'Landing sites, mountains and craters',
  region: 'Belts and clouds of small bodies',
  trojan: 'They share its path around the Sun',
  cluster: 'Stars that were born together',
  'world-mild': 'Where water could be liquid',
  'world-super': 'Sizes that our solar system does not have',
  'world-hot': 'Giants very close to their star',
  'world-lava': 'So hot that rock melts',
  nebula: 'Clouds of gas and dust',
  pulsar: 'Dead stars that flash as they turn',
  magnetar: 'Dead stars with the strongest magnets known',
  'hole-maybe': 'Not certain yet',
  'hole-giant': 'In the middle of galaxies',
  quasar: 'The brightest of them, far away',
  part: 'Its arms, its middle and its clouds',
  structure: 'The largest things there are',
  lens: 'Their weight bends the light from behind them',
  early: 'Seen as they were soon after the Big Bang',
  field: 'Where telescopes looked longest',
};

// Other words for whole kinds, as people type them: the words, then the kinds.
const WORLDS = 'world-mild world-rock world-super world-neptune world-giant world-hot world-lava',
  WORDS = [
    ['GPS, GPS satellite, Navstar, Galileo satellite, GLONASS, BeiDou, navigation, sat nav', 'sat-nav'],
    [
      'satellite, artificial satellite',
      'sat-science sat-nav sat-weather sat-earth sat-geo sat-starlink sat-fleet sat-working sat-silent',
    ],
    ['Starlink, Starlink train', 'sat-starlink'],
    ['weather, weather satellite', 'sat-weather'],
    ['telescope, space telescope, science satellite', 'sat-science'],
    ['space junk, space debris, space trash, debris, junk', 'sat-debris sat-rocket sat-silent'],
    ['rocket, rocket stage, old rocket', 'sat-rocket'],
    ['space station', 'sat-station'],
    ['television satellite, TV satellite', 'sat-geo'],
    ['spy satellite, Earth observation', 'sat-earth'],
    ['landing site, place on planets, crater, mountain, volcano', 'spot'],
    ['planet', 'planet dwarf'],
    ['dwarf planet', 'dwarf'],
    ['probe, space probe, space mission, mission, spaceship', 'craft'],
    ['dangerous asteroid, near-Earth asteroid, near-Earth object, killer asteroid', 'neo'],
    ['asteroid, rock', 'neo asteroid trojan'],
    ['trojan', 'trojan'],
    ['interstellar object, interstellar visitor', 'interstellar'],
    ['exoplanet, planet of other stars, alien planet, other world, alien world', WORLDS],
    ['habitable planet, habitable world', 'world-mild'],
    ['super-Earth, mini-Neptune', 'world-super'],
    ['lava planet', 'world-lava'],
    ['hot Jupiter', 'world-hot'],
    ['star cluster, cluster', 'cluster galaxy-cluster'],
    ['black hole', 'hole hole-giant hole-maybe merger quasar'],
    ['supermassive black hole, giant black hole', 'hole-giant'],
    ['neutron star', 'pulsar magnetar'],
    ['supercluster, wall of galaxies', 'structure'],
    ['void', 'void'],
    ['gravitational lens, lens', 'lens'],
    ['first galaxy, oldest galaxy', 'early'],
    ['deep field', 'field'],
    ['city, town', 'town'],
    ['country', 'land'],
  ],
  /** One form for "comet" and "comets", "galaxy" and "galaxies", "nebula" and "nebulae". */
  stem = s =>
    key(s)
      .replace(/ies$/, 'y')
      .replace(/ula[es]$/, 'ula')
      .replace(/(s|x|ss)es$/, '$1')
      .replace(/([^s])s$/, '$1'),
  MEANT = new Map(WORDS.flatMap(([words, kinds]) => words.split(', ').map(w => [stem(w), kinds.split(' ')])));
/** The kinds that are meant as a whole by typed words: "GPS", "space junk", "comets". all: what items.kinds() gives. */
export function kindsFor(words, all) {
  const k = stem(words),
    ids = MEANT.get(k);
  if (!k) return [];
  const has = all.filter(x => x.n || x.soon);
  return ids ? ids.map(id => has.find(x => x.id === id)).filter(Boolean) : has.filter(x => stem(x.name) === k);
}
