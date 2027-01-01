// The tours: where they go, and what is said there.
import { SATURN_RINGS } from '../look/about.js';
import { until } from '../small/notable.js';
/**
 * A stop: [ids or names to look for, one or two sentences, more]. more.with: something drawn beside it in its true size.
 * more.on: the moment (UTC) at which one looks at it, for something that is over. The next stop is in the present again.
 * What is not in the catalogues is left out of the trip.
 */
export const STOPS = [
  {
    id: 'edge',
    name: 'From the Earth to the edge',
    text: 'Step by step outwards, until there is nothing left to see.',
    stops: [
      ['ISS', 'The space station flies about 420 km up and goes round the Earth every 93 minutes. This is where space begins.'],
      ['earth', 'Everyone you have ever heard of lived on this ball. It is 12,742 km across.'],
      ['moon', 'The Moon is 384,400 km away on average. All the other planets would just fit side by side into that gap.'],
      [
        'sun',
        'Light needs a little over eight minutes from here to the Earth. The Sun holds more than 99.8% of the weight of the solar system.',
      ],
      ['neptune', 'The outermost planet, 30 times as far from the Sun as the Earth. Sunlight needs four hours to get here.'],
      [
        'Voyager 1',
        'Nothing made by people is further away. It left in 1977, and its radio signal now takes about a day to reach us.',
      ],
      [
        'Proxima Centauri',
        'The closest star after the Sun, 4.2 light years away. Voyager 1 would need more than 70,000 years for that distance.',
      ],
      [
        ['Pleiades', 'M45'],
        'A family of young stars about 440 light years away. The light we see left them when Shakespeare was young.',
      ],
      [
        ['M42', 'Orion Nebula'],
        'A cloud in which stars are being born, about 1,350 light years away. On a dark night it can be seen without a telescope.',
      ],
      [
        'milkyway',
        'Our galaxy, with somewhere between 100 and 400 billion stars. The Sun is one of them, about 26,000 light years from the middle.',
      ],
      [
        ['M31', 'Andromeda Galaxy'],
        'The nearest large galaxy, 2.5 million light years away. Few things that far can be seen with the naked eye.',
      ],
      ['Virgo Cluster', 'More than a thousand galaxies, held together by their own gravity, about 54 million light years away.'],
      [
        ['cmb', 'Cosmic Microwave Background'],
        'The oldest light there is, from 380,000 years after the beginning. No telescope for light can look further back.',
      ],
    ],
  },
  {
    id: 'solar',
    name: 'Best of the solar system',
    text: 'Volcanoes, rings, hidden oceans and a heart of ice.',
    stops: [
      ['moon', 'Twelve people have walked here, between 1969 and 1972. It always turns the same side to the Earth.'],
      ['venus', 'The hottest planet: about 460 °C at the ground, under clouds of sulphuric acid.'],
      ['mars', 'Its volcano Olympus Mons is about 22 km high, two and a half times as high as Mount Everest.'],
      [
        ['1 Ceres', 'Ceres'],
        'The largest body of the asteroid belt, 940 km across. Its bright spots are salt, left behind by water from below.',
      ],
      [
        'jupiter',
        'The largest planet. The Great Red Spot is a storm wider than the Earth that has been watched for more than 150 years.',
      ],
      ['Io', 'The most volcanic place we know. Jupiter pulls and squeezes this moon until it melts inside.'],
      [
        'Europa',
        'Under the ice lies an ocean that probably holds more water than all seas of the Earth. The probe Europa Clipper ' +
          until('2030-04-30', 'is', 'was') +
          ' due to arrive in April 2030.',
      ],
      [
        'saturn',
        `The rings reach ${SATURN_RINGS.across} from side to side, but in most places they are only ${SATURN_RINGS.thick} thick. They are pieces of ice.`,
      ],
      ['Titan', 'The only moon with thick air, with rain, rivers and seas. They are not water but liquid methane, at −179 °C.'],
      ['Enceladus', 'Water from a hidden ocean shoots out of cracks near its south pole and feeds one of the rings of Saturn.'],
      [
        'uranus',
        'It rolls along on its side, probably since a huge collision. Each pole has 42 years of light, then 42 years of night.',
      ],
      ['neptune', 'The fastest winds of the solar system blow here, at about 2,000 km an hour.'],
      ['pluto', 'New Horizons flew past in 2015 and found mountains of ice and a heart-shaped plain of frozen nitrogen.'],
      [['1P/Halley', 'Halley'], 'The most famous comet comes back about every 76 years. The next time will be in 2061.'],
    ],
  },
  {
    id: 'holes',
    name: 'Famous black holes',
    text: 'From the nearest one to one of the heaviest.',
    stops: [
      [
        'Gaia BH1',
        'The nearest black hole we know, about 1,560 light years away. It is ten times as heavy as the Sun, and quiet.',
      ],
      [
        'Cygnus X-1',
        'The first one that nearly everyone accepted. It pulls gas off a blue giant star, and the gas glows in X-rays before it falls in.',
      ],
      [
        'V404 Cygni',
        'It eats in fits. In 2015 it woke after 26 quiet years and for some days outshone almost everything in the X-ray sky.',
      ],
      [
        ['Sagittarius A*', 'Milky Way centre'],
        'The middle of our galaxy, as heavy as four million Suns. Stars race round it at thousands of kilometres a second.',
      ],
      [
        'M87*',
        'The first black hole ever photographed, shown to the world in 2019. It is about 6.5 billion times as heavy as the Sun.',
      ],
      [
        'TON 618',
        'One of the heaviest we know: tens of billions of Suns. The gas around it shines brighter than whole galaxies.',
      ],
    ],
  },
  {
    id: 'worlds',
    name: 'Other worlds',
    text: 'Planets of other stars. How they look is a guess from what has been measured.',
    stops: [
      [
        '51 Pegasi b',
        'The first planet found at a star like the Sun, in 1995. It is a giant, and its year lasts only four days.',
      ],
      [
        'Proxima Centauri b',
        'The closest planet outside the solar system. Water could be liquid there, if the flares of its star have left any.',
      ],
      [
        'TRAPPIST-1 e',
        'Seven planets about as large as the Earth crowd round this small red star. This one may be neither too hot nor too cold.',
      ],
      ['55 Cancri e', 'A year here lasts 18 hours. The side that faces the star is hot enough to melt rock.'],
      [
        'HD 189733 b',
        'A deep blue giant, but not because of seas: tiny grains in its air scatter the blue light. Some of them may be glass.',
      ],
      ['WASP-12 b', 'So close to its star that it is pulled into the shape of an egg. It is slowly falling in.'],
      ['Kepler-16 b', 'A planet with two suns. Anyone there would see two sunsets.'],
      [
        'PSR B1257+12 c',
        'The first planets found outside the solar system, in 1992, circle a dead star that sweeps them with radiation.',
      ],
      [
        'HR 8799 e',
        'One of four young giant planets that telescopes have photographed directly while they went round their star.',
      ],
      ['Kepler-186 f', 'The first planet of about the size of the Earth that was found where water could be liquid, in 2014.'],
    ],
  },
  {
    id: 'nebulae',
    name: 'Nebulae',
    text: 'Where stars are born, and what they leave behind.',
    stops: [
      [
        ['M42', 'Orion Nebula'],
        'The nearest place where heavy stars are born. The four bright ones in the middle light up the whole cloud.',
      ],
      [
        'Horsehead Nebula',
        'A pillar of dark dust in front of glowing gas. It is only visible because it blocks the light behind it.',
      ],
      [['M16', 'Eagle Nebula'], 'Here stand the Pillars of Creation, columns of gas and dust several light years long.'],
      [
        'Carina Nebula',
        'Larger and brighter than the Orion Nebula. In it stands Eta Carinae, one of the heaviest stars we know.',
      ],
      [
        ['M57', 'Ring Nebula'],
        'A star like the Sun has thrown off its outer layers. What is left of it is the small hot star in the middle.',
      ],
      [
        'Helix Nebula',
        'One of the closest of its kind, about 650 light years away. The Sun may end like this in some five billion years.',
      ],
      ["Cat's Eye Nebula", 'Shell inside shell: this star threw off its gas again and again, about once in 1,500 years.'],
      [
        ['M1', 'Crab Nebula'],
        'In the year 1054 people in China saw this star explode. In the middle a neutron star turns 30 times a second.',
      ],
      ['Veil Nebula', 'The torn shell of a star that exploded thousands of years ago. It is still racing outwards.'],
      [
        ['Tarantula Nebula', 'NGC 2070'],
        'It lies in a small galaxy beside ours. As close as the Orion Nebula, it would be bright enough to cast shadows.',
      ],
    ],
  },
  {
    id: 'size',
    name: 'How big is it?',
    text: 'Each stop also shows an earlier one as an outline, in its true size.',
    stops: [
      ['earth', 'The Earth, with the outline of the Moon. The Moon is a bit more than a quarter as wide.', { with: 'moon' }],
      ['jupiter', 'Eleven Earths side by side reach across Jupiter. More than a thousand would fit inside.', { with: 'earth' }],
      ['sun', 'Ten Jupiters or 109 Earths reach across the Sun.', { with: 'jupiter' }],
      ['Sirius', 'The brightest star of our night is 1.7 times as wide as the Sun, and 25 times as bright.', { with: 'sun' }],
      ['Rigel', 'A blue giant, more than 70 times as wide as the Sun.', { with: 'sun' }],
      ['Betelgeuse', 'In the place of the Sun this red giant would swallow the Earth and Mars.', { with: 'sun' }],
      [
        'VY Canis Majoris',
        'One of the largest stars we know. In the place of the Sun it would reach beyond the path of Jupiter.',
        { with: 'Betelgeuse' },
      ],
      [
        'TON 618',
        'A single black hole whose edge is hundreds of times as far from its middle as the Earth is from the Sun.',
        { with: 'VY Canis Majoris' },
      ],
      ['milkyway', 'About 100,000 light years from side to side. The whole solar system is far too small to be seen here.'],
      [['M87', 'Virgo A'], 'A giant among galaxies: it holds several times as many stars as ours, in a huge ball.'],
    ],
  },
  {
    id: 'people',
    name: 'Humans in space',
    text: 'Where people live, have been, and have sent their machines.',
    stops: [
      ['ISS', 'People have lived here without a break since November 2000.'],
      ['Tiangong', 'The Chinese space station. Its crews have taken turns without a gap since 2022.'],
      [['Hubble Space Telescope', 'HST'], 'In orbit since 1990. Astronauts flew up five times to repair and improve it.'],
      ['moon', 'Six landings brought twelve people here. Their footprints are still there, because there is no wind.'],
      [
        'Artemis II',
        'On 6 April 2026 four people flew around the far side of the Moon, the first ones there since 1972. This is where they were that evening.',
        { on: '2026-04-06T23:00Z' },
      ],
      [
        'James Webb Space Telescope',
        'It works 1.5 million km from the Earth, in the cold behind a shield as large as a tennis court.',
      ],
      ['mars', 'Rovers drive here, people do not yet. The way there takes six to nine months.'],
      ['Parker Solar Probe', 'The fastest thing ever built. Close to the Sun it reaches about 690,000 km an hour.'],
      ['New Horizons', "It showed us Pluto in 2015 and the small world Arrokoth on New Year's Day 2019."],
      ['Voyager 2', 'The only probe that has been to all four giant planets. It still sends from beyond them.'],
      [
        'Voyager 1',
        'It carries a golden record with music, sounds of the Earth and greetings in 55 languages, in case someone finds it.',
      ],
    ],
  },
];
/** For "Surprise me": worth a trip as well. */
export const MORE =
  "Charon|Triton|Iapetus|Mimas|Miranda|Phobos|4 Vesta|433 Eros|67P/Churyumov-Gerasimenko|Arrokoth|Antares|Vega|Polaris|Eta Carinae|Omega Centauri|M13|Crab Pulsar|Vela Pulsar|K2-18 b|M51|M104|M33|Large Magellanic Cloud|Centaurus A|Coma Cluster|M82|M101|Barnard's Star".split(
    '|',
  );
