// Planets of other stars that deserve their own words. Key: the name in the catalogue as it is shown.
// [rank, text, more]: more may hold also (other names that people use), type (a look from js/universe/look/world-style.js), look and hues (changes to it), rings, made, links.

const NASA = p => ['NASA', 'https://science.nasa.gov/exoplanet-catalog/' + p + '/'],
  BLUE = 'Its blue colour has been measured. The rest of its look is made up from its size, mass and temperature.';

export const NOTES = {
  'Proxima Centauri b': [
    88,
    'The closest planet outside our solar system, 4.2 light years away. It weighs a little more than the Earth and gets enough light for liquid water, but its small red star throws strong flares at it. One side probably always faces the star.',
    { type: 'eye', links: [NASA('proxima-centauri-b')] },
  ],
  'Proxima Centauri d': [
    40,
    'One of the lightest planets that has been found by the pull on its star: a quarter of the Earth. It goes round the closest star to the Sun in five days.',
    { type: 'rock' },
  ],
  'Barnard b': [
    46,
    'A small, hot world at the second closest star system to ours, found in 2024 after decades of false alarms.',
    { type: 'rock' },
  ],
  'TRAPPIST-1 b': [
    56,
    'The innermost of seven planets the size of the Earth. The Webb telescope measured its heat: it is bare, dark rock without air.',
    { type: 'rock', look: { form: [0, 1, 1, 0] } },
  ],
  'TRAPPIST-1 c': [50, 'The second of seven. The Webb telescope found that it has no thick air like Venus.', { type: 'rock' }],
  'TRAPPIST-1 d': [
    52,
    'The third of seven, at the warm edge of the zone where water could be liquid. It is smaller than the Earth.',
    { type: 'desert' },
  ],
  'TRAPPIST-1 e': [
    84,
    'Of all known worlds one of the most like the Earth in size, density and light. It is one of seven that circle a tiny red star, so close together that the others would look larger than our Moon in its sky.',
    { type: 'eye', links: [NASA('trappist-1-e')] },
  ],
  'TRAPPIST-1 f': [
    58,
    'The fifth of seven. It gets as much light as Mars, and could be a world of ice with an ocean below.',
    { type: 'eye', look: { form: [0.6, 1, 1, 0.02] } },
  ],
  'TRAPPIST-1 g': [
    52,
    'The largest of the seven planets of TRAPPIST-1, a little larger than the Earth, and cold.',
    { type: 'ice' },
  ],
  'TRAPPIST-1 h': [48, 'The outermost of seven. It needs 19 days for a year and is as cold as Antarctica.', { type: 'ice' }],
  '51 Pegasi b': [
    82,
    'The first planet that was found at a star like the Sun, in 1995. Nobody had expected a giant so close to its star: a year there takes four days. The find won a Nobel Prize in 2019.',
    { type: 'hot', links: [NASA('51-pegasi-b')] },
  ],
  '55 Cancri e': [
    80,
    'A world twice as wide as the Earth that goes round its star in 18 hours. It is hot enough to melt rock, and the Webb telescope found signs of air that may rise from an ocean of lava.',
    { type: 'lava', links: [NASA('55-cancri-e')] },
  ],
  'HD 189733 b': [
    83,
    'It is deep blue, but not from oceans: the wind blows at up to 8,700 km an hour and probably carries tiny drops of glass sideways through its air. It was the first planet of another star whose colour was measured.',
    {
      type: 'clear',
      made: BLUE,
      look: { heat: [1350, 950, 0.5, 1500], bands: [4, 0.8, 1.2, 1.6] },
      links: [NASA('hd-189733-b')],
    },
  ],
  'HD 209458 b': [
    66,
    'The first planet that was seen passing in front of its star, in 1999, and the first with air that could be examined. Hydrogen streams away from it like the tail of a comet. Some call it Osiris.',
    { type: 'hot', look: { tail: 0.8 }, also: ['Osiris'] },
  ],
  'Kepler-186 f': [
    80,
    'The first planet as large as the Earth that was found where water could be liquid, in 2014. Its star is red, so plants there, if there are any, might not be green.',
    { type: 'terra', links: [NASA('kepler-186-f')] },
  ],
  'Kepler-452 b': [
    78,
    'A year of 385 days, a star like the Sun: its orbit is much like ours. But it is half as wide again as the Earth and may have thick air, and a few astronomers doubt that it exists.',
    { type: 'ocean', links: [NASA('kepler-452-b')] },
  ],
  'Kepler-442 b': [
    56,
    'A little larger than the Earth, with two thirds of its light. It is often named as one of the best places to look for life.',
    { type: 'terra' },
  ],
  'Kepler-22 b': [
    64,
    'The first planet that the Kepler telescope found where water could be liquid, in 2011. It is more than twice as wide as the Earth and could be all ocean.',
    { type: 'ocean' },
  ],
  'Kepler-62 f': [
    54,
    'A little larger than the Earth, and far enough from its star that only thick air could keep its water liquid.',
    { type: 'ocean', look: { form: [0.8, 1, 1, 0.12] } },
  ],
  'Kepler-62 e': [48, 'A warm world that could be covered by an ocean without any land.', { type: 'ocean' }],
  'Kepler-1649 c': [
    54,
    'It was found in old data in 2020, after a computer had thrown it out. In size and light it is one of the closest matches to the Earth.',
    { type: 'eye' },
  ],
  'TOI-700 d': [
    74,
    'The first planet as large as the Earth in the mild zone of its star that the TESS telescope found. It always shows its calm red star the same side.',
    { type: 'eye' },
  ],
  'TOI-700 e': [54, 'A neighbour of TOI-700 d, nearly as large as the Earth, found three years later.', { type: 'eye' }],
  'K2-18 b': [
    78,
    'Eight times as heavy as the Earth, with methane in its air. It may be a warm ocean under hydrogen, or a small Neptune. Reports of a gas that on Earth only living things make are still argued about.',
    {
      type: 'ocean',
      look: { cloud: [0.6, 1, 0, 1], air: { height: 0.03, thick: 0.42, haze: 0.18, hazeColour: [0.9, 0.95, 1] } },
      links: [NASA('k2-18-b')],
    },
  ],
  'GJ 1214 b': [
    66,
    'A world between the Earth and Neptune, wrapped in haze so thick that nobody has seen through it. There may be a great deal of steam below.',
    { type: 'haze' },
  ],
  'WASP-12 b': [
    79,
    'It is so close to its star that it is pulled into the shape of an egg and torn apart: its gas flows over to the star. In about three million years it will be gone. It reflects almost no light, as little as fresh asphalt, but its day side is so hot that it glows orange by itself.',
    {
      type: 'hot',
      look: { tail: 0.5, stream: 1, heat: [2100, 1100, 0.22, 1500] },
      hues: ['#08080b', '#0c0b0f', '#121015', '#18151b', '#201c22', '#060609', '#0a090c'],
      links: [NASA('wasp-12-b')],
    },
  ],
  'WASP-76 b': [
    74,
    'On its day side it is so hot that iron turns to gas. The wind carries it to the night side, where it may fall as rain of liquid iron.',
    { type: 'hot', look: { tail: 0.7 } },
  ],
  'WASP-121 b': [
    64,
    'Metals such as iron and magnesium stream away from this swollen giant. Its clouds may be made of the stuff of rubies and sapphires.',
    { type: 'hot', look: { tail: 0.95 } },
  ],
  'WASP-39 b': [
    62,
    'The first planet of another star on which the Webb telescope found carbon dioxide, in 2022. It weighs little more than Saturn, but is wider than Jupiter.',
    { type: 'puffy' },
  ],
  'WASP-96 b': [
    54,
    'One of the first five targets of the Webb telescope: it found clear signs of water in its air.',
    { type: 'puffy' },
  ],
  'WASP-17 b': [
    50,
    'Nearly twice as wide as Jupiter with half its mass. The Webb telescope found tiny crystals of quartz in its clouds.',
    { type: 'puffy' },
  ],
  'WASP-107 b': [
    54,
    'It is as light as candyfloss. Clouds of sand rise and rain in its air, and helium streams away from it.',
    { type: 'puffy', look: { tail: 0.6 } },
  ],
  'WASP-193 b': [
    50,
    'A giant wider than Jupiter that is about as dense as candyfloss. Nobody can explain well how it got so large.',
    { type: 'puffy' },
  ],
  'WASP-43 b': [
    54,
    'The Webb telescope made a weather map of it: 1,250 °C by day, 600 °C under the clouds of the night, and winds of 8,000 km an hour.',
    { type: 'hot' },
  ],
  'WASP-18 b': [
    48,
    'Ten times as heavy as Jupiter, and so close to its star that a year takes 23 hours. It will probably fall into the star one day.',
    { type: 'hot' },
  ],
  'KELT-9 b': [
    66,
    'The hottest known planet: 4,300 °C on the day side, hotter than many stars. Molecules break apart there, and iron and titanium float as single atoms.',
    { type: 'hot', look: { tail: 1, heat: [4300, 2500, 1, 1500] } },
  ],
  'TrES-2 b': [
    58,
    'The darkest planet known. It reflects less than one percent of the light, less than coal, and glows a faint, deep red.',
    // (Kipping and Spiegel 2011: only the heat of its day side gives the deep red)
    {
      type: 'hot',
      hues: ['#050509', '#08070c', '#0c0a10', '#110e14', '#171318', '#040407', '#07060a'],
      look: { heat: [1500, 1000, 0.16, 1500], air: null },
    },
  ],
  'HAT-P-7 b': [
    44,
    'Its strongest winds change direction, and its clouds may hold corundum, the mineral of rubies and sapphires.',
    { type: 'hot' },
  ],
  'GJ 436 b': [
    54,
    'A Neptune so close to its star that a huge cloud of hydrogen trails behind it like the tail of a comet.',
    { type: 'scorched', look: { tail: 1 } },
  ],
  'HD 80606 b': [
    58,
    'Its orbit is as stretched as that of a comet. Every 111 days it dives past its star, and its air heats up from about 500 to 1,200 °C within six hours.',
    { type: 'white' },
  ],
  'Kepler-16 b': [
    81,
    'It has two suns, like Tatooine in Star Wars: the first planet that was surely seen to circle a pair of stars, found in 2011. It is a cold giant as heavy as Saturn.',
    { type: 'jupiter', links: [NASA('kepler-16b')], also: ['Tatooine'] },
  ],
  'Kepler-47 c': [44, 'One of three planets that circle the same two suns.', {}],
  'TOI-1338 b': [44, 'A planet with two suns that a pupil found on the third day of his summer internship at NASA.', {}],
  'HR 8799 b': [
    54,
    'The outermost of four young giants that were seen in pictures as they move round their star. They still glow from their birth.',
    { type: 'young' },
  ],
  'HR 8799 c': [52, 'One of four young giants round a bright star, seen directly in pictures since 2008.', { type: 'young' }],
  'HR 8799 d': [50, 'One of four young giants round a bright star, seen directly in pictures since 2008.', { type: 'young' }],
  'HR 8799 e': [
    74,
    'The innermost of four young giants that can be seen directly. In its air a storm of iron and sand clouds rages. It was the first planet that was measured by joining four large telescopes into one.',
    { type: 'young' },
  ],
  'Beta Pictoris b': [
    73,
    'A young giant that was photographed as it moved from one side of its star to the other. It turns once in about eight hours, faster than any planet of our Sun. A wide disc of dust and comets surrounds the star.',
    { type: 'young', links: [NASA('beta-pictoris-b')] },
  ],
  'PDS 70 b': [
    58,
    'A planet that is still being born. It was photographed in 2018 in the gap that it has swept free in the disc of gas and dust round its star.',
    { type: 'young' },
  ],
  'PDS 70 c': [54, 'Still growing, with a disc of its own in which moons may form right now.', { type: 'young' }],
  '51 Eridani b': [
    44,
    'A young giant twice as heavy as Jupiter with methane in its air, seen directly in pictures.',
    { type: 'young' },
  ],
  'GJ 504 b': [
    44,
    'A cold giant that would look magenta to the eye, the colour of a dark cherry blossom.',
    { type: 'young', hues: ['#4a1030', '#6e1a46', '#93305f', '#b85680', '#d58aa8', '#3b0c26', '#5a1539'] },
  ],
  'HIP 65426 b': [48, 'The first planet of another star that the Webb telescope photographed.', { type: 'young' }],
  'AF Leporis b': [
    40,
    'One of the lightest planets that has been photographed directly, about three times as heavy as Jupiter.',
    { type: 'young' },
  ],
  '2MASS J12073346-3932539 b': [
    56,
    'The first planet outside our solar system that was seen in a picture, in 2004. It circles a brown dwarf, not a star.',
    { type: 'young' },
  ],
  'PSR B1257+12 b': [
    58,
    'One of three worlds round a dead star. It is only twice as heavy as our Moon, the lightest planet known outside our solar system. Its name is Draugr.',
    { type: 'rock' },
  ],
  'PSR B1257+12 c': [
    76,
    'The first planets outside our solar system were found here, in 1992, at the last place anyone expected: round a pulsar, the core that is left after a star explodes. It bathes them in deadly radiation. This one is named Poltergeist.',
    { type: 'carbon', links: [NASA('psr-b125712-c')] },
  ],
  'PSR B1257+12 d': [
    58,
    'The outermost of three planets of a dead star, four times as heavy as the Earth. Its name is Phobetor.',
    { type: 'carbon' },
  ],
  // Bailes and others 2011
  'PSR J1719-1438 b': [
    54,
    'What is left of a star that its neighbour, a pulsar, has stripped bare: as heavy as Jupiter but less than half as wide, and so dense that it is probably a crystal of carbon and oxygen. It became known as the diamond planet.',
    { type: 'carbon', also: ['Diamond planet'] },
  ],
  // Zhang and others 2025
  'PSR J2322-2650 b': [
    56,
    'A planet as heavy as Jupiter that races round a pulsar in less than eight hours. The pull of the pulsar stretches it into the shape of a lemon. In 2025 the Webb telescope found air of helium and carbon there, as on no other planet, and nobody can say how it came to be.',
    {
      type: 'hot',
      also: ['Lemon planet'],
      look: { heat: [2300, 900, 0.35, 1500] },
      hues: ['#0b0808', '#150d0b', '#1f130f', '#2b1a13', '#382219', '#090606', '#0d0908'],
    },
  ],
  'PSR B1620-26 b': [
    60,
    'Perhaps the oldest planet known, nearly 13 billion years. It circles a pulsar and a white dwarf in a ball of old stars, and is nicknamed Methuselah.',
    { type: 'jupiter', also: ['Methuselah', 'Methuselah planet', 'The Genesis planet'] },
  ],
  'WD 1856+534 b': [
    56,
    'A giant that survived the death of its star. It goes round what is left of it, a white dwarf that is seven times smaller than the planet itself, in 34 hours.',
    { type: 'jupiter' },
  ],
  'Kepler-90 h': [
    52,
    'One of eight planets of the same star, as many as the Sun has. This one is a giant like Jupiter, on an orbit like that of the Earth.',
    { type: 'white' },
  ],
  'Kepler-90 i': [
    46,
    'The eighth planet of Kepler-90. A computer that had been taught to recognise planets found it in 2017.',
    {},
  ],
  'Kepler-10 b': [
    52,
    'The first planet that was surely known to be made of rock, found in 2011. Its day side is an ocean of lava.',
    { type: 'lava' },
  ],
  'CoRoT-7 b': [
    56,
    'The first planet outside our solar system that was shown to be of rock, in 2009. Rock may turn to gas on its day side and rain down as pebbles.',
    { type: 'lava' },
  ],
  'K2-141 b': [
    56,
    'Rock boils on its day side. The vapour blows to the dark side at 5,000 km an hour and falls as snow made of stone.',
    { type: 'lava' },
  ],
  'Kepler-78 b': [
    50,
    'As large and as dense as the Earth, but its year takes only eight and a half hours. It should not exist where it is.',
    { type: 'lava' },
  ],
  'K2-137 b': [42, 'Its year takes four hours and 18 minutes, one of the shortest known.', { type: 'lava' }],
  'Kepler-1520 b': [
    48,
    'A small world that is falling to dust. Rock boils off it and trails behind like the tail of a comet.',
    { type: 'lava', look: { tail: 1 } },
  ],
  'LHS 3844 b': [48, 'Bare, dark rock without air, perhaps like the dark plains of our Moon.', { type: 'carbon' }],
  'LHS 1140 b': [
    58,
    'It may be a world of ice with a warm, open ocean under its star, 4,000 km wide, like the iris of an eye.',
    { type: 'eye', look: { form: [0.66, 1, 1, 0.16] } },
  ],
  "Teegarden's Star b": [
    58,
    'One of the best matches to the Earth in mass and light, only 12.5 light years away.',
    { type: 'eye' },
  ],
  'Ross 128 b': [
    56,
    'Only 11 light years away, about as warm as the Earth, and its small red star is unusually calm.',
    { type: 'eye' },
  ],
  'Wolf 1061 c': [48, 'A rocky world 14 light years away, at the warm edge of the mild zone of its star.', { type: 'desert' }],
  'GJ 667 C c': [50, 'A world with three suns: its own red one, and two orange ones that shine from afar.', { type: 'eye' }],
  'Wolf 1069 b': [46, 'About as heavy as the Earth, in the mild zone of a calm red star 31 light years away.', { type: 'eye' }],
  'GJ 1002 b': [44, 'One of two worlds like the Earth in mass, only 16 light years away.', { type: 'eye' }],
  'Gliese 12 b': [46, 'Between the Earth and Venus in size and in the light it gets, 40 light years away.', { type: 'desert' }],
  'TOI-1452 b': [
    50,
    'It is so light for its size that a third of its mass could be water: an ocean far deeper than any of ours.',
    { type: 'ocean', look: { form: [1.2, 1, 1, 0.5] } },
  ],
  'Tau Ceti f': [
    44,
    'A world of one of the closest stars like the Sun, at the cold edge of the mild zone. Its existence is not certain.',
    { type: 'ice' },
  ],
  'Epsilon Eridani b': [
    54,
    'A giant round one of the closest stars that can be seen with the naked eye, 10.5 light years away.',
    { type: 'jupiter' },
  ],
  'Upsilon Andromedae b': [
    40,
    'One of the first systems with several planets that was found at a normal star, in 1999.',
    { type: 'hot' },
  ],
  'Upsilon Andromedae d': [
    38,
    'A heavy giant in the mild zone of its star. If it had a large moon, there could be oceans on it.',
    { type: 'white' },
  ],
  'OGLE-2005-BLG-390L b': [
    54,
    'A frozen world 20,000 light years away, minus 220 °C cold. Its gravity bent the light of a star behind it for a day. Fans call it Hoth.',
    { type: 'ice' },
  ],
  'LTT 9779 b': [
    54,
    'The shiniest planet known: clouds of glass and titanium reflect 80 percent of the light, like a mirror.',
    { type: 'scorched', hues: ['#8b8f99', '#b4b8c0', '#d6d9de', '#f1f2f4', '#ffffff', '#9a9ea8', '#c6c9d0'] },
  ],
  'Kepler-51 b': [
    40,
    'One of three planets that are as light as candyfloss: the size of Jupiter with only a few Earths of mass.',
    { type: 'puffy' },
  ],
  'Kepler-444 b': [
    40,
    'One of five small planets round a star that is 11 billion years old. They formed when the universe was young.',
    {},
  ],
  'TOI-849 b': [
    44,
    'Perhaps the bare core of a giant planet that lost its gas, or never gathered it: 40 Earths of rock and metal.',
    { type: 'scorched' },
  ],
  'HAT-P-11 b': [44, 'A Neptune with clear skies, in which water was found, and with a magnetic tail.', { type: 'scorched' }],
  'GJ 3470 b': [
    42,
    'It loses gas so quickly that a third of it may already be gone. The Webb telescope smelled sulphur in its air.',
    { type: 'scorched', look: { tail: 0.8 } },
  ],
  'HD 110067 b': [
    42,
    'One of six planets that have danced in step since they formed: while the innermost goes round six times, the outermost does so once.',
    {},
  ],
  'TOI-178 b': [36, 'One of six planets, five of which move in a perfect rhythm.', {}],
  'AB Aurigae b': [
    44,
    'A giant that seems to be forming right now in the spiral arms of the disc round its young star.',
    { type: 'young' },
  ],
  'J1407 b': [
    72,
    'In 2007 a star flickered for 56 days as if a huge system of rings had passed in front of it, 200 times as wide as those of Saturn. If this world exists, its rings would be larger than the way from the Sun to Venus. It has not been seen since.',
    {
      type: 'young',
      kind: 'giant',
      made: 'The rings are drawn as the flicker of the star was read in 2015. The planet between them is made up.',
      doubt: 'it has been noticed only once, and nobody knows whether it still exists',
      rings: {
        inner: 6,
        outer: 900,
        dense: 0.8,
        seed: 0.37,
        colours: [
          [0.62, 0.45, 0.32],
          [0.4, 0.33, 0.3],
        ],
      },
    },
  ],
};

/**
 * What the archive has wrong, or not at all, by its name for the planet, in its own columns.
 * Kepler-1520 b: the archive takes the cloud of dust for the planet. The world inside is no more than 0.7 Earths wide (van Werkhoven and
 * others 2014) and weighs no more than 0.02 Earths, or the dust could not leave it (Perez-Becker and Chiang 2013).
 * HD 41004 B b: the archive gives its star the light and the heat of the larger one beside it (Zucker and others 2003).
 * PSR B1620-26 b: one turn and the shape of its orbit from Sigurdsson and others 2003, the age of its star cluster from Hansen and others 2002.
 */
export const BETTER = {
  'Kepler-1520 b': {
    pl_rade: '0.7',
    pl_radelim: '1',
    pl_bmasse: '0.02',
    pl_bmasselim: '1',
    pl_bmassprov: 'Mass',
    pl_orbincl: '',
  },
  // no wider than that, or the pulsar would tear them apart: Bailes and others 2011, Spiewak and others 2018, Vleeschower and others 2024
  'PSR J1719-1438 b': { pl_rade: '4.5', pl_radelim: '1' },
  'PSR J2322-2650 b': { pl_rade: '9.3', pl_rade_reflink: '', pl_radelim: '1' },
  'M62H b': { pl_rade: '7.5', pl_radelim: '1' },
  'HD 41004 B b': { st_teff: '3560', st_rad: '0.42', st_lum: '-1.59', sy_vmag: '12.33' },
  'PSR B1620-26 b': { pl_orbper: '24837', pl_orbeccen: '0.13', st_age: '12.7' },
  // The heat of the own light of planets that were photographed. Here the archive has nothing, or only what their stars would give them.
  // From the Open Exoplanet Catalogue, except HIP 99770 b (Bovie and others 2025), PZ Tel b (Maire and others 2016) and
  // SR 12 c (Santamaría-Miranda and others 2018)
  'Ross 458 c': { pl_eqt: '695' },
  'HN Peg b': { pl_eqt: '1130' },
  '2MASS J02192210-3925225 b': { pl_eqt: '1683' },
  'AB Pic b': { pl_eqt: '1750' },
  'HD 100546 b': { pl_eqt: '1028' },
  '2MASS J04414489+2301513 b': { pl_eqt: '1800' },
  'USco CTIO 108 b': { pl_eqt: '2350' },
  'HIP 99770 b': { pl_eqt: '1300' },
  'PZ Tel b': { pl_eqt: '2700' },
  'SR 12 AB c': { pl_eqt: '2600', pl_orbsmax: '980' }, // the distance: Wu and others 2022 (WIDE in js/universe/layers/worlds.js until the next build)
  // found by the pull on their stars, and seen later: the archive gives the warmth of their own light here as well.
  // Nowak and others 2020 (GRAVITY), Matthews and others 2024 (Webb)
  'bet Pic c': { seen: true },
  'eps Ind A b': { seen: true },
};
/**
 * Second suns that no catalogue has in full: [1 if the planets go round both, days, AU, how stretched, tilt, name, mass, radius, kelvin,
 * angle of the closest point, day on which it passed in front of the first one, from noon of 1 January 2000].
 */
export const SUNS = {
  // Doyle and others 2011
  'Kepler-16': [1, 41.07922, 0.22431, 0.15944, 90.34, 'Kepler-16 B', 0.20255, 0.22623, null, 263.46, 3667.1232],
  // the white dwarf beside the pulsar: Sigurdsson and others 2003
  'PSR B1620-26': [1, 191.44281, 0.77, 0.0253, 55, 'PSR B1620-26 B', 0.34, 0.025, 25200],
};
/** Systems that are not in the archive but in every book: rows in the form of the data file, see docs/universe/worlds.md. */
export const EXTRA = [
  // V1400 Centauri: Mamajek and others 2012, Kenworthy and Mamajek 2015
  {
    name: 'J1407',
    also: ['V1400 Centauri', '1SWASP J140747.93-394542.6'],
    ra: 211.94957,
    dec: -39.76197,
    pc: 137.9,
    star: [4400, 0.96, 0.9, -0.47, 0.016],
    planets: [['b', { days: 4015, a: 4.8, e: 0.6, m: 6000, r: 12, year: 2012 }]],
  },
];
