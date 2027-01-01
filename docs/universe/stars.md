# Stars, constellations, star clusters

What the part `stars` draws, where its numbers come from, and how to build its files again.

## What is real and what is generated

- **Every point in the star field is a real star at its real place**: 117,732 of the Hipparcos catalogue with the best distances there are, about 5,000 more with a name of their own (close neighbours, stars with planets, record holders) and 3.4 million of Gaia. From the Sun nothing is missing down to about magnitude 12, and within 100 parsecs (326 light years) nearly everything that Gaia has measured is there, down to the smallest red dwarfs and the white dwarfs.
- **Distance, brightness, temperature** are measured. **Size and mass** are measured where a star has an entry in `stars-text.mjs` or in the list of stars with planets, otherwise they follow from light and temperature, and the facts say so. **Light**: where the size is known, all the light a star gives follows from size and temperature, because dust hides most of it for far stars and the hottest and coolest ones shine mostly in colours that no eye sees. For the others the row says "Light that gets through to us". Two stars of constellations have no usable measured distance (HIP 5165 and 89341); theirs is estimated from type and brightness.
- **What a star looks like close by is generated** from its kind, temperature and size: `look/star.js`. The Sun has its true size, axis and speed; its pattern is generated too.
- **Constellations**: lines between the real places of their stars, so a figure comes apart when one flies past it. Borders: the official ones of 1930, only for the constellation that is chosen.
- **Globular clusters**: place, distance, core, half-light radius, edge, mass, light and metals are measured. Their stars are generated from these: as many as can be told apart at that distance, while a soft glow keeps the light of the others and fades when the stars stand apart. In a crowd every star is drawn up to 3.8 magnitudes fainter than it is, or the middle would burn out (`shift` in `starfield.js`).
- **Open clusters**: place, size, age and number of stars come from a catalogue. Their bright members are real stars of Gaia; the faint ones (below magnitude 12 seen from here) are generated. Two star clouds are too large and too far for single stars of the catalogue: M24 and NGC 206 in the Andromeda Galaxy (`loose` in `stars-clusters.mjs`), all their stars are generated.
- **What belongs together**: a star that is known to be a member of a cluster or a nebula stands at its distance, since a measured parallax at a few thousand light years can be hundreds of light years off (`INSIDE` in `stars-clusters.mjs`, `PLACED` in `stars-text.mjs`). Young clusters whose distance Gaia does not confirm, and the stars that light a nebula or have thrown it off (see `docs/universe/milkyway.md`), are moved into it by `milkyway.mjs`, which has to run after `stars.mjs`.

Gaia measures directions far better than distances. A cluster at 6,000 light years would therefore be drawn out into a needle that points at the Sun. Stars in front of a known cluster whose distance fits within its error are moved to it as far as that error allows; their place in our sky does not change.

## Sources

| What                                                 | Source                                                                                                                                                            | Licence                         |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Bright stars, names, types                           | [HYG 4.1](https://codeberg.org/astronexus/hyg) (Hipparcos, Yale, Gliese)                                                                                          | CC BY-SA 4.0                    |
| 3.4 million stars, distances                         | [Gaia DR3](https://gea.esac.esa.int/archive/), distances of Bailer-Jones et al. 2021                                                                              | free with credit: ESA/Gaia/DPAC |
| Stars with planets                                   | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/)                                                                                              | free with credit                |
| Globular clusters                                    | [Baumgardt, Hilker and others](https://people.smp.uq.edu.au/HolgerBaumgardt/globular/), [Harris 1996, edition 2010](https://physics.mcmaster.ca/~harris/mwgc.dat) | free for science with credit    |
| Open clusters                                        | [Kharchenko et al. 2013 (MWSC)](https://heasarc.gsfc.nasa.gov/W3Browse/all/mwsc.html), from NASA's HEASARC                                                        | free with credit                |
| Types of eight very hot stars                        | Galactic O-Star Spectroscopic Survey: Sota et al. 2011 and 2014, Maíz Apellániz et al. 2016 (VizieR J/ApJS/193/24, 211/10, 224/4)                                 | published facts                 |
| Figures and borders                                  | [d3-celestial](https://github.com/ofrohn/d3-celestial); borders of the IAU                                                                                        | BSD 3-clause                    |
| Sizes, masses and ages of about 160 well-known stars | published measurements, written by hand in `stars-text.mjs`                                                                                                       | –                               |

## Building the files

```sh
node scripts/universe/stars-fetch.mjs <folder>                             # downloads, about 250 MB; go on after a break by starting it again
node --max-old-space-size=10000 scripts/universe/stars.mjs <folder>        # everything, about a minute
node scripts/universe/stars.mjs <folder> figures                           # only the constellations
```

The Gaia archive gives 50,000 rows in one answer and cuts off the rest without a word, so the script asks for narrow ranges of brightness and halves a range whose answer is full. When the archive is busy it answers 503; then the script waits and asks again.

`stars-text.mjs` (single stars), `stars-clusters.mjs` and `stars-figures.mjs` hold everything that was written by hand:

- **English names of the constellations** (`ENGLISH` in `stars-figures.mjs`): the list that the lines come from calls the Great Bear "Big Dipper" and two others both "Compass". A name behind a `|` is for the search only.
- **Names of clusters**: a Caldwell number is never in front, it is hardly used. Old links with such a name still work.
- **Numbers in texts** (stars of a cluster, planets of a star, light) must fit the facts; the tests compare them.
- **Planets of a star** are counted from the table of the NASA archive, star by star. Where two stars of a pair have planets of their own, the second one is a star of its own (`PAIRS`: HD 41004 B, HD 133131 B). Pulsars with planets are not in these files, they are in the list of pulsars.
- **Types that are an old slip** (`TYPES`): eight very hot stars had the type of much cooler ones in HYG. Theirs are from the Galactic O-Star Spectroscopic Survey.
- **`EXTRA` and `LATE`**: stars that are missing in the sample of Gaia but are known for something. When such a star also stands in the published Gaia files, its number goes into `LATE`, and `stars-index.json` says with `out` ([cube, which star of it]) that it is skipped there. So the large files need not change.

- **Cores of dying stars** (`kind: 'core'`): three stars that throw off a nebula at this moment. They are one to two Suns wide and will be white dwarfs, but are none yet. Sizes from Marcolino and others 2007 (ApJ 654, 1068), Toalá and others 2019 (arXiv 1902.11219) and Herald and Bianchi 2011 (MNRAS 417, 2440), made to go with our distances.

What is called a white dwarf is as small as one: `kindOf()` in `starkind.js` says `faint` for a star that gives much less light than others of its colour and is still wider than four Earths. Most of these stand behind dust, some are bare cores.

## Files

Numbers lie in planes: first the lowest byte of every number, then the second one of every number, and so on. That packs far better.

- `core/stars-hip.bin.gz`: how many (32 bits), then for all stars x, y, z (32-bit floats, parsecs from the Sun, axes of `space.js`; first all x), brightness × 100 (16 bits), temperature in K (16 bits), step to the next Hipparcos number (16 bits).
- `core/stars-names.json.gz`: `names` [HIP, name, other names, type]; `more` [id, name, other names, x, y, z, brightness, temperature, type]; `facts` id → [size, mass, age in billions of years, temperature, planets, stars in the system]; `notes` id → [text, how notable, { kind, flat, days, axis }]; `pairs`: companions beside well-known stars; `placed`: those in `more` that `milkyway.mjs` has taken from the files of Gaia and put into their nebula.
- `core/stars-index.json`: `files` [level, stars] and `cubes` [level, file, first star, how many, corner x, y, z, side, absolute brightness of the brightest], `out` [cube, which star] for those that are drawn from `stars-names.json.gz` instead.
- `stars/stars/<n>.bin.gz`: x, y, z as shares of the cube (16 bits each), absolute brightness as (M + 11) × 8 and temperature as log2(T / 1000) × 43 (one byte each). The stars of a cube are sorted by absolute brightness, so the graphics chip gets only the first ones of it: those that can be seen from here.
- `stars/ids/<n>.bin.gz`: their numbers in the Gaia catalogue, loaded only when somebody asks for the facts of one.
- `core/stars-figures.json.gz`: for each constellation its names, text, lines (Hipparcos numbers), `bright` (its own brightest star), `foreign` (stars on its lines that belong to a neighbour), borders (right ascension and declination of 2000), area and the declinations it reaches.
- `core/stars-clusters.json.gz`: `old` [name, others, x, y, z, how notable, text, core, half-light radius, edge (parsecs), absolute brightness, metals, flattening, mass, dust in front of it in magnitudes] and `young` [name, others, x, y, z, how notable, text, half-light radius, stars, age in years, whether Gaia confirms the distance].

The three levels of detail load 0.18, 0.85 and 3.4 million Gaia stars: one, two or three thirds of the list of files.

## How it is drawn

The lines of the constellations belong to our sky. They fade between 0.5 and 1.6 parsecs from the Sun (`FADE` in `constellations.js`): from other suns they would only be a web across the picture.

`look/starfield.js` holds sets of stars (the catalogues, the clusters, what the Milky Way part generates). Far sets are drawn from the packed numbers. The up to 1,500 stars around the camera are drawn from exact numbers, which is needed because a 32-bit float cannot hold a place inside another star system. The five brightest of them get a body from `look/star.js`, which fades in as its point fades out, with the same light. `LAMP` and `SPOT` in `glsl.js` turn a magnitude into the size and light of a point; everything that is a point uses them.

`U.layers.get('stars')` offers `field`, `star(…)` (makes an item of a star), `placeOf(hip)`, `brightness(hip)` and `lights(n)` (the brightest stars seen from here).
