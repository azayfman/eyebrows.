# Planets of other stars, and black holes

Files: `js/universe/layers/worlds.js`, `worlds-made.js` and `blackholes.js`; `js/universe/look/world.js`, `world-land.js`, `world-style.js`, `world-kind.js`, `hole.js`, `whirl.js` and `orbit.js`. Data: `data/universe/core/worlds-planets.json.gz` and `worlds-holes.json.gz`. Test: `tests/universe-worlds.test.mjs`.

## Building the data again

    node scripts/universe/worlds.mjs planets holes --cache=<folder outside the repository>

Every download is kept in the cache folder and asked for only once. `scripts/universe/worlds-notes.mjs` holds the words about notable planets, `worlds-holes.mjs` the hand-made list of notable black holes. The black holes of galaxies are placed in the galaxies of `core/galaxies.json.gz`, and planets hang on the stars of `core/stars-names.json.gz` and `core/stars-hip.bin.gz`, so build those first (stars, then milkyway, then galaxies). The script stops when two planets have the same name, and when the star of a planet is not among those that are drawn.

## Sources

| What                                                                               | From                                                                                                                                             | Terms                                                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Planets: orbits, sizes, masses, stars                                              | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/), table `pscomppars`, and its lists of Kepler and K2 names                   | free to use, please cite: DOI 10.26133/NEA13                                  |
| Pairs of suns                                                                      | [Open Exoplanet Catalogue](https://github.com/OpenExoplanetCatalogue/oec_gzip)                                                                   | MIT                                                                           |
| Names given by the International Astronomical Union                                | [Wikipedia, List of proper names of exoplanets](https://en.wikipedia.org/wiki/List_of_proper_names_of_exoplanets)                                | names are facts; the page is CC BY-SA 4.0                                     |
| Black holes that flare in X-rays                                                   | [BlackCAT](https://www.astro.puc.cl/BlackCAT/) (Corral-Santana and others 2016)                                                                  | public catalogue, please cite                                                 |
| Black holes of galaxies                                                            | van den Bosch 2016, [arXiv 1606.01246](https://arxiv.org/abs/1606.01246), table of the paper                                                     | figures from a paper, cited                                                   |
| Stars around Sagittarius A*                                                        | Gillessen and others 2017, [arXiv 1611.09144](https://arxiv.org/abs/1611.09144), table 3                                                         | figures from a paper, cited                                                   |
| Mergers                                                                            | [Gravitational-wave catalogue of Cardiff University](https://data.cardiffgravity.org/gwcat/), made from the public data of LIGO, Virgo and KAGRA | the data of the observatories are CC BY 4.0; the page itself names no licence |
| Notable black holes                                                                | single papers, named below                                                                                                                       | figures from papers, cited                                                    |
| Discs of dust round Beta Pictoris, PDS 70, AB Aurigae, HR 8799 and Epsilon Eridani | rounded sizes from published pictures (Hubble, ALMA), typed in by hand in `worlds.js`                                                            | figures, not pictures                                                         |

Notable black holes: Cygnus X-1 Miller-Jones and others 2021; V404 Cygni Khargharia and others 2010, Burdge and others 2024; A0620-00 Cantrell and others 2010; GRS 1915+105 Reid and Miller-Jones 2023, its jets Reid and others 2014 ([arXiv 1409.2453](https://arxiv.org/abs/1409.2453)); Gaia BH1, BH2 El-Badry and others 2023; Gaia BH3 Gaia collaboration 2024; OGLE-2011-BLG-0462 Sahu and others 2022, Lam and Lu 2023; VFTS 243 Shenar and others 2022; M33 X-7 Ramachandran and others 2022 ([arXiv 2208.07773](https://arxiv.org/abs/2208.07773)); Omega Centauri Häberle and others 2024; Sagittarius A* GRAVITY collaboration 2019, 2022; M87* Event Horizon Telescope 2019; TON 618 Shemmer and others 2004, Ge and others 2019; J0529-4351 Wolf and others 2024, its mass GRAVITY+ collaboration 2025 ([arXiv 2509.13911](https://arxiv.org/abs/2509.13911)); 3C 273 GRAVITY collaboration 2018 ([arXiv 1811.11195](https://arxiv.org/abs/1811.11195)); Cosmic Horseshoe Melo-Carneiro and others 2025 ([arXiv 2502.13788](https://arxiv.org/abs/2502.13788)); UHZ1 Bogdán and others 2024; GN-z11 Maiolino and others 2024; Holmberg 15A Mehrgan and others 2019; Abell 1201 Nightingale and others 2023; OJ 287 Dey and others 2018. The numbers were typed in by hand and rounded.

## worlds-planets.json.gz

`{ v, date, how: [...], places: [...], notes: { name: {...} }, systems: [...] }`, closest first. A system:

`[id of the star, name, other names, [x, y, z] in parsecs, [kelvin, radius, mass, log10 of the light, age, spectrum, magnitude, days for a turn], planets, second sun or null]`

A planet: `[name or its end, other names, year in days, half axis in AU, stretch, angle of the closest point, tilt, day of a transit, day when closest to the star (both since 2000-01-01 12:00), radius in Earths, 1 when that is worked out from the mass, 2 for "at least", 3 for "at most", mass in Earths, 1 for "at least", 2 when worked out from the size, 3 for "at most", kelvin, light (Earth 1), year found, how, by whom (numbers in the two lists), tilt of the star, 1 when it is doubted, 1 when the year and 2 when the half axis is only a lower limit, and 4 when the planet itself has been seen, so that the kelvin are those of its own light]`. A name that starts with a space or a point goes behind the name of the star (`" f"`, `".01"`), any other is the whole name. Empty ends are left out.

A second sun: `[1 when the planets go round both, days, half axis, stretch, tilt, name, mass, radius, kelvin, spectrum]`; when it was written by hand (`SUNS`) the last two are the angle of the closest point and a day on which it passed in front of the first one.

Notes: `rank`, `text`, `links`, `made`, `type` (a look), `look` and `hues` (changes to it), `rings`, `doubt` (what exactly is doubted).

`worlds-notes.mjs` also corrects the archive by hand, each time with the paper beside it: `BETTER` (values of single planets, such as the limits for Kepler-1520 b or the star of HD 41004 B b, for which the archive has the numbers of the larger star), `SUNS` (second suns) and `EXTRA`. Sources: Kepler-16 Doyle and others 2011; PSR B1620-26 Sigurdsson and others 2003; PSR J1719-1438 Bailes and others 2011; PSR J2322-2650 Spiewak and others 2018; M62H Vleeschower and others 2024; Kepler-1520 b van Werkhoven and others 2014, Perez-Becker and Chiang 2013; HD 41004 Zucker and others 2003; J1407 Kenworthy and Mamajek 2015.

The id of a star is `star:<Hipparcos number>` (found by its Hipparcos, Henry Draper or Gaia number, or by its place), for a star of a pair with planets of its own `star:<name>`, for a dead one the name of the pulsar (`PSR J1300+1240`), else `gaia:<number in the third Gaia catalogue>`, else `host:<name>`: the same as in the part for stars, which draws the star.

## worlds-holes.json.gz

`{ v, date, holes: [...], stars: [...] }`. A hole: `id`, `name`, `also`, `sort` (`star`, `maybe`, `galaxy`, `quasar`, `merger`), `at` in parsecs, `m` in suns, and where known `mate` (the star beside it), `P`, `e`, `i`, `disc` (`bright`, `dim`, `thick`, `no`), `kelvin`, `jet`, `z`, `spin`, `limit` (`least` or `most`, when the mass is only that), `text`, `guess`. An id with a star at its end belongs to the galaxy with the rest of the id and shares its anchor.

`stars`: `[name, half axis in seconds of arc, stretch, tilt, angle of the closest point, node, year when closest, years for a turn, kind, infrared magnitude]`; the column order is that of the script.

## What is measured and what is made up

- **Orbits**: size, year and stretch as measured. Where today's place is not known, or the way an orbit is turned round the line of sight (it hardly ever is), it is thrown from the name, always the same. The facts say so.
- **Limits**: the archive marks what is only "at most" or "at least" so much, and the facts say so. An upper limit of a mass says nothing about the kind of world, so the size decides. The same goes for some old masses that would make a small planet denser than iron.
- **Slips**: a distance from the star that is more than three times too large or too small for the length of the year and the mass of the star (Kepler's third law; `goes` in `world-kind.js`) is not used, and neither are the light and the warmth worked out from it: the app works them out from the year. This concerns Gaia-14 AB b and Kepler-2002 b. Planets that only bent the light of a star are left as they are, both numbers are guesses there.
- **Masses of black holes** that flare in X-rays come from their own pages in BlackCAT. Where a page has none, 8 suns are taken and the facts say so.
- **What belongs to a galaxy** stands at the distance of that galaxy (`of` in `worlds-holes.mjs`), even where a paper used another one.
- **Light and warmth**: a row of the archive holds numbers of many papers, and some of these took the star for another one (Kepler-1025 b is as hot as beside a giant there, K2-133 d has twice the warmth that its red dwarf can give). `warmth()` in `world-kind.js` works both out from the star and the orbit that are shown, and a number of the archive counts only when it is no more than three times (light) or 1.4 times (kelvin) away from that. The light of the star itself is worked out from its size and heat where both are known. This concerns about 200 planets.
- **Heat left from birth**: only for planets that have been seen themselves. The archive gives the heat of their own light for those found in pictures, and for Beta Pictoris c (Nowak and others 2020) and Epsilon Indi A b (Matthews and others 2024), which were found by their pull and seen later (`seen` in `BETTER`). Nothing is said about HD 114082 b: it is only 15 million years old, but its 950 K in the archive are worked out for an orbit much closer to the star than the measured one, and nobody has seen its light.
- **Weight of planets that nobody could weigh**: where the archive has only an upper limit and no size, it is the least that they weigh that counts (`pl_msinie`). HD 40307 b is no giant of 1,200 Earths, only because that could not be ruled out (Kiefer and others 2021). What was photographed is taken for a giant, nothing smaller can be photographed so far.
- **Kind of world**: from size, mass, light and temperature (`guess()` in `world-kind.js`). Size and mass that are missing come from Chen and Kipping 2017. The mild zone is that of Kopparapu and others 2013.
- **Nothing known**: where neither size nor mass has been measured both are assumed, and both rows say so.
- **Look**: made up from the kind and the name, and says so. Only the blue of HD 189733 b and the darkness of TrES-2 b and WASP-12 b are measured colours.
- **Shape**: `stretched()` in `world-kind.js` works out how far the pull of the star draws a close planet out (the surface of equal pull through its side, after Roche). WASP-12 b becomes a fifth longer than high. Only those that are at least three percent longer are drawn so and get a row about it. The row has a number only where size and mass have both been measured and the sum ends before the 45 percent at which the drawing stops: with a limit or a guess in it the sum says no more than that it is probably drawn long.
- **Systems without known planets**: made up by `imagine()` from what is common around such stars, marked with `made`, and never part of lists or counts. Stars above about eight suns, supergiants, Wolf-Rayet stars, very hot ones and close pairs that swap gas get none (`barren()`).
- **Black holes**: how light bends is worked out for a hole that does not turn (Schwarzschild). Most real ones turn, which would flatten one side of the shadow a little. The colours of the gas are those of a cooler body than it is: true ones shine in X-rays, which no eye sees. The gas moves far slower than in reality for the small ones, where it would be a blur.
- **Mergers** are placed at the most likely direction of the published maps and at the published distance. Both are rough, and the text says how rough.
- Distances beyond the local universe are what a ruler would show today (Planck 2018), like in the part for galaxies.

## How the looks work

`world.js` draws a ball as a net around the point below the camera, so its edge stays round and the ground close by is fine. On the first pictures the graphics card works out the ground in all directions into the six sides of a cube, first coarse, later up to 1024 pixels a side; when one comes closer, up to 14 finer layers of noise are added for each pixel, only as many as it can show. Noise is looked up in one small block that is worked out once (`noise-block.js`), so the shaders are short and quick to build. Clouds lie in a second cube, throw shadows and part when one flies down through them. Air comes from `air.js`.

`hole.js` follows every ray around the hole with a fourth-order step in the angle (48 to 110 steps) and looks up what lies behind in the picture that has been drawn so far; what lies outside the frame comes from a small cube of the sky that is drawn anew one side at a time. It only covers the part of the picture where light is bent. Whoever crosses the edge sees the sky shrink to a bright spot and is set down outside again.

The `r` of a black hole is the size of what one sees, its shadow or the bright gas; when one is near it shrinks to the edge (`edge`), so that one can fall in. The wide outer discs, the jets and the gas that flows over from a companion star are in `whirl.js`. Very large things are drawn with `gl_Position` divided by their distance: the picture stays the same, but numbers of trillions of kilometres would tear triangles apart.

The layer `hosts` (off at first) puts a quiet ring round every star with known planets, a green one where a planet may be mild.
