# Stars, constellations, star clusters

What the part `stars` draws, where its numbers come from, and how to build its files again.

## What is real and what is generated

- **Every point in the star field is a real star at its real place**: 117,732 of the Hipparcos catalogue with the best distances there are, about 5,000 more with a name of their own (close neighbours, stars with planets, record holders) and 3.4 million of Gaia. From the Sun nothing is missing down to about magnitude 12, and within 100 parsecs (326 light years) nearly everything that Gaia has measured is there, down to the smallest red dwarfs and the white dwarfs.
- **Distance, brightness, temperature** are measured. **Size and mass** are measured where a star has an entry in `stars-text.mjs` or in the list of stars with planets, otherwise they follow from light and temperature, and the facts say so. **Light**: where the size is known, all the light a star gives follows from size and temperature, because dust hides most of it for far stars and the hottest and coolest ones shine mostly in colours that no eye sees. For the others the row says "Light that gets through to us". Two stars of constellations have no usable measured distance (HIP 5165 and 89341); theirs is estimated from type and brightness, and their facts say so.
- **Temperature** comes from the type and the colour of a star together, by the rule below. Colour on the screen, temperature, size and type in the facts all follow from it. Of some 740 stars nobody can tell how hot they are: these have no number for temperature, size, mass and light.
- **What a star looks like close by is generated** from its kind, temperature and size: `look/star.js`. The Sun has its true size, axis and speed; its pattern is generated too.
- **Constellations**: lines between the real places of their stars, so a figure comes apart when one flies past it. Borders: the official ones of 1930, only for the constellation that is chosen.
- **Globular clusters**: place, distance, core, half-light radius, edge, mass, light and metals are measured. Their stars are generated from these: as many as can be told apart at that distance, while a soft glow keeps the light of the others and fades when the stars stand apart. In a crowd every star is drawn up to 3.8 magnitudes fainter than it is, or the middle would burn out (`shift` in `starfield.js`).
- **Open clusters**: place, size, age and number of stars come from a catalogue. Their bright members are real stars of Gaia; the faint ones (below magnitude 12 seen from here) are generated. Two star clouds are too large and too far for single stars of the catalogue: M24 and NGC 206 in the Andromeda Galaxy (`loose` in `stars-clusters.mjs`), all their stars are generated.
- **What belongs together**: a star that is known to be a member of a cluster or a nebula stands at its distance, since a measured parallax at a few thousand light years can be hundreds of light years off (`INSIDE` in `stars-clusters.mjs`, `PLACED` in `stars-text.mjs`). Young clusters whose distance Gaia does not confirm, and the stars that light a nebula or have thrown it off (see `docs/universe/milkyway.md`), are moved into it by `milkyway.mjs`, which has to run after `stars.mjs`. The facts of such a star say "(as far as the nebula it belongs to)" or "cluster" behind the distance, and those of the Magellanic Clouds "(as far as the small galaxy it belongs to)". Stars that only went nearer to their cluster, as far as the error of their own distance allows, count as measured.

Gaia measures directions far better than distances. A cluster at 6,000 light years would therefore be drawn out into a needle that points at the Sun. Stars in front of a known cluster whose distance fits within its error are moved to it as far as that error allows; their place in our sky does not change.

## How hot a star is

The first version took the colour of Hipparcos for most stars. For 346 of them that temperature was more than 1.6 times off the one of their type: HIP 11818, a white star of type A, had 21,700 K. The reasons: the colour of Hipparcos is useless for some hundred faint or double stars; dust makes far stars red, supergiants above all; some types are old slips, or belong to the other star of a pair; and the coolest giants look too blue.

`scripts/universe/stars-heat.mjs` now compares type and colour (that of Gaia, which is four times as good; that of Hipparcos where a bright star blinds Gaia).

- **Closer than 1.25 times:** they agree, and the colour gives the number. For hot stars (O and B), the brightest ones, supergiants and red giants it is the type, because their colour tells little.
- **Hotter than its type:** the colour is right. Dust makes no star bluer. Only giants of type M5 and later go by their type.
- **Cooler than its type:** dust or a wrong type. Gaia's spectra vote, because dust does not move the lines in them. Supergiants and hot stars keep their type unless the votes are clearly against it. Within 2,300 light years the colour of other stars wins when nothing speaks for the type.
- **Nothing decides it**, or it is a Wolf-Rayet star (no colour tells how hot those are): no number.

A type that does not fit the temperature in the end is not shown (`fits()` in `starkind.js`).

Of the 346 stars, 199 now have a type and a temperature that go together, 120 show no type, and 27 no number. The rule was checked against 22,059 stars whose temperature is known from a careful look at their lines (PASTEL; Zorec and Royer 2012). More than a quarter off were 257 of them before and 108 now, mostly very hot stars. 17 of the 346 are among them. Of 16 that have a number now, 15 are within a fifth of the published one. The other is HIP 110707, a close pair of a white and an orange star.

| HIP    | Type       | Before   | Now      | Published |
| ------ | ---------- | -------- | -------- | --------- |
| 3701   | A          | 14,661 K | 29,502 K | 25,119 K  |
| 8131   | F5         | 13,585 K | 6,671 K  | 6,690 K   |
| 13962  | G0Ia       | 3,259 K  | 5,700 K  | 5,871 K   |
| 17587  | A3V        | 5,446 K  | 4,985 K  | 4,750 K   |
| 24355  | AV + (F/G) | 14,354 K | 6,624 K  | 6,456 K   |
| 25916  | F0wG/K     | 4,413 K  | none     | 4,366 K   |
| 32666  | G5V        | 17,358 K | 5,622 K  | 5,610 K   |
| 37299  | G5         | 10,125 K | 5,931 K  | 5,836 K   |
| 43866  | A          | 15,548 K | 30,346 K | 30,000 K  |
| 48221  | A0         | 5,136 K  | 4,967 K  | 4,847 K   |
| 76563  | F5         | 3,516 K  | 6,506 K  | 6,594 K   |
| 88876  | A2/A3Iab   | 5,420 K  | 9,052 K  | 9,000 K   |
| 97765  | A1Iab      | 5,671 K  | 9,376 K  | 9,300 K   |
| 103822 | A1V comp   | 3,779 K  | 4,051 K  | 3,405 K   |
| 106264 | F0/F2V     | 16,602 K | 7,126 K  | 6,894 K   |
| 110707 | A1V+G8/K1  | 5,172 K  | 5,146 K  | 6,736 K   |
| 117830 | A0Ia comp  | 5,868 K  | 9,700 K  | 10,700 K  |

## How large and heavy a star is

Where nobody has measured it, its size follows from its light and its temperature, and the mass of an ordinary star from its light. Several things go wrong with that. All the rules stand in one place, `judge()` in `starkind.js`, so that kind, size, mass and words go together, and a test asks every star of the catalogue:

- **Hot stars behind dust.** The hottest stars are rare, so most of them are far away, and dust swallows up to 99 parts in 100 of their light. Herschel 36 (type O7) stood there 1.2 Suns wide. Stars above 10,000 K that are more than one magnitude fainter than an ordinary star of their heat now get the size, the mass and the span of life of such a star (`undimmed()`), and the facts say "usual for its type; dust hides much of its light". When the type is that of a giant they say "at least". Where there is little dust, that is rare: of 4,115 stars of types B7 to B9 between 650 and 1,600 light years away 82 are so faint. Dust also makes a star redder, so the colour has to show it: a Hipparcos star that is not red enough for half of what is missing (`small()` in `stars-heat.mjs`, 189 stars) keeps the size from its light. Most of the very faint ones are bare cores: HD 49798 comes out 1.1 Suns wide, and 1.05 are published. The stars of Gaia carry no colour in the app. Of 9,186 that are called dimmed, the colour shows it for 8,443.
- **Dust that hides less than that.** Most hot stars have lost a part of their light only. Where the heat of a Hipparcos star comes from its type, its two colours tell how much (`dustOf()` in `stars-heat.mjs`): 3.1 times what it is too red in the colour of Hipparcos, 2.3 times in that of Gaia. About 4,900 stars get that light back before their size is worked out, and the facts say "without the dust in front of it". It never makes a star much brighter than others of its type. Rho Ophiuchi went from 2.9 to about 6 Suns (published: 8), Lambda Cephei from 8 to 18 (18), Sigma Scorpii from 6 to 13 (12.7).
- **Giants that pulse**, such as Mira (types M, S and C with an e for glowing gas). Their light changes up to a thousandfold, and the catalogue has many at their faintest: R Leonis stood there 2.3 Suns wide. Their type tells the heat, not the colour of one day. When their light gives less than 300 Suns they get that size, "usual for a giant that swells and shrinks so much", and no number for their light. Measured ones have about that: R Leonis 320 to 350 (Fedele and others 2005, arXiv astro-ph/0411133), Mira 370.
- **Red giants** give hardly any light of the kind that one sees, so a few percent of their heat make them twice as wide. Those of type M have the heat of their type, and the builder writes it down as soon as it is more than 3 percent off (for other stars 15).
- **Red and orange supergiants.** They stand as far away and lose as much: 22 of them came out with 0.44 times the size published by Levesque and others (2005, arXiv astro-ph/0504337), KW Sagittarii with 156 Suns instead of 1,000 to 1,460. Where the type is K or M with class I alone (`isVast()` in `starkind.js`), the same rule counts for them, with the colours of supergiants, which are redder than other stars (`VAST` in `stars-heat.mjs`). Now they have 0.9 times the published size and a typical one is 17 percent off. None gets more light than 200,000 Suns: Psi¹ Aurigae came out 1,230 Suns wide with more, and has about 1,000 (Taniguchi and others 2021, arXiv 2012.07856). A star cooler than 5,000 K that would give more than 500,000 Suns of light as it stands there has a distance that is far too large: its distance, size and light are called not known (`astray` in `judge()`). Of all stars here that is HIP 69802 alone. They are called supergiants because of their type, from 3,000 Suns of light on. AH Scorpii, which the catalogue calls a giant, and S Persei, whose colour nobody has measured there, have their published sizes in `stars-text.mjs`.
- **Hot giants.** A star of type B1III or B2V behind dust can give more than 12,000 Suns of light and was called a supergiant. Now a hot star whose type says III, IV or V is none. And its mass follows from its light and its heat together, since a star grows brighter as it ages: 25 stars of Nieva & Przybilla (2014) are a typical 6 percent off, and not 12.
- **Too light for a star.** What has less than 0.075 Suns of mass is a brown dwarf, whatever its type. Of some 280 hosts of planets no catalogue knows the brightness or the heat, mostly because they only bent the light of another star. They get what is usual for their type or their mass (`guessed()` in `starkind.js`), and the facts say so, and "not known" for the brightness. Nobody can tell how warm a brown or a white dwarf among them is.
- **Carbon stars** (types C, N and R5 to R9). Soot swallows their blue light, so their colour makes them far too cool: 18 were called brown dwarfs, others were 2,500 Suns wide. They are taken as 2,600 K at least, and as giving the eye a fixed share of their light (2.9 magnitudes less than all of it), chosen so that they come out like the 41 that have been measured: 2,800 ± 270 K and 360 ± 100 Suns wide (van Belle and others 2013, arXiv 1307.6585). They are old giants, so none is called a star that will explode.
- **Brown dwarfs** have to be faint as well as cool, and get the usual 0.1 Suns where nobody has measured them.
- **Red dwarfs without a colour**, most with no more than an "m" as their type, had the temperature that stood there for "unknown", and 49 were called white dwarfs. Their light tells their temperature now (`kelvinOfLight()`). The same for white dwarfs of unknown heat, which are all about as wide as the Earth (`kelvinOfWhite()`).
- **Faint hot stars** whose type nobody knows here: they may be the bare core of a star. Their size stays the one from their light, with "if no dust dims it".
- **White dwarfs hotter than 30,000 K.** Their colour does not tell their heat, so the size was wrong as well, and they lost their name. A type that begins with D settles it now, unless the star gives more light than the hottest of them can. G191-B2B, Feige 24 and HZ 43 have their published values: Joyce et al. 2018 (arXiv 1806.00061), Rauch et al. 2014 (arXiv 1403.2183). The size of G191-B2B follows from its light beside that of HZ 43, and its gravity gives the same.

The 3.4 million stars of Gaia have no type. Theirs is the temperature that Gaia itself works out, or that of their colour. Gaia makes some white stars a little too hot.

## Sources

| What                                                    | Source                                                                                                                                                            | Licence                         |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Bright stars, names, types                              | [HYG 4.1](https://codeberg.org/astronexus/hyg) (Hipparcos, Yale, Gliese)                                                                                          | CC BY-SA 4.0                    |
| 3.4 million stars, distances                            | [Gaia DR3](https://gea.esac.esa.int/archive/), distances of Bailer-Jones et al. 2021                                                                              | free with credit: ESA/Gaia/DPAC |
| Temperatures and classes from Gaia's spectra            | [Gaia DR3](https://gea.esac.esa.int/archive/), table `astrophysical_parameters`, for the stars of Hipparcos                                                       | free with credit: ESA/Gaia/DPAC |
| How well Gaia has measured single stars, not in the app | [Gaia DR3](https://gea.esac.esa.int/archive/), parallax, error and `ruwe`                                                                                         | free with credit: ESA/Gaia/DPAC |
| To check the temperatures, not in the app               | PASTEL, Soubiran et al. 2016 (VizieR B/pastel); Zorec & Royer 2012 (J/A+A/537/A120)                                                                               | published facts                 |
| Stars with planets                                      | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/)                                                                                              | free with credit                |
| Globular clusters                                       | [Baumgardt, Hilker and others](https://people.smp.uq.edu.au/HolgerBaumgardt/globular/), [Harris 1996, edition 2010](https://physics.mcmaster.ca/~harris/mwgc.dat) | free for science with credit    |
| Open clusters                                           | [Kharchenko et al. 2013 (MWSC)](https://heasarc.gsfc.nasa.gov/W3Browse/all/mwsc.html), from NASA's HEASARC                                                        | free with credit                |
| Types of eight very hot stars                           | Galactic O-Star Spectroscopic Survey: Sota et al. 2011 and 2014, Maíz Apellániz et al. 2016 (VizieR J/ApJS/193/24, 211/10, 224/4)                                 | published facts                 |
| Figures and borders                                     | [d3-celestial](https://github.com/ofrohn/d3-celestial); borders of the IAU                                                                                        | BSD 3-clause                    |
| Sizes, masses and ages of about 160 well-known stars    | published measurements, written by hand in `stars-text.mjs`                                                                                                       | –                               |

## Building the files

```sh
node scripts/universe/stars-fetch.mjs <folder>                             # downloads, about 250 MB; go on after a break by starting it again
node --max-old-space-size=10000 scripts/universe/stars.mjs <folder>        # everything, about a minute
node scripts/universe/stars.mjs <folder> figures                           # only the constellations
node --max-old-space-size=10000 scripts/universe/stars.mjs <folder> heat   # only core/stars-heat.json.gz, after a change in stars-heat.mjs
node scripts/universe/stars-numbers.mjs <folder>                           # the HD and HR numbers for the search, after stars.mjs
```

Then `milkyway.mjs` has to run (see [milkyway.md](milkyway.md)). When it stops because it needs the measures of more stars, start `stars-fetch.mjs` again: it asks for those that `milkyway.mjs` has written down.

The Gaia archive gives 50,000 rows in one answer and cuts off the rest without a word, so the script asks for narrow ranges of brightness and halves a range whose answer is full. When the archive is busy it answers 503; then the script waits and asks again.

`stars-text.mjs` (single stars), `stars-clusters.mjs` and `stars-figures.mjs` hold everything that was written by hand:

- **English names of the constellations** (`ENGLISH` in `stars-figures.mjs`): the list that the lines come from calls the Great Bear "Big Dipper" and two others both "Compass". A name behind a `|` is for the search only.
- **Names of clusters**: a Caldwell number is never in front, it is hardly used. Old links with such a name still work.
- **Numbers in texts** (stars of a cluster, planets of a star, light) must fit the facts; the tests compare them.
- **Planets of a star** are counted from the table of the NASA archive, star by star. Where two stars of a pair have planets of their own, the second one is a star of its own (`PAIRS`: HD 41004 B, HD 133131 B). Pulsars with planets are not in these files, they are in the list of pulsars.
- **Types that are an old slip** (`TYPES`): ten very hot stars and the white dwarf HZ 43 had the type of other ones in HYG. Those of the hot ones are from the Galactic O-Star Spectroscopic Survey, that of Theta¹ Orionis A from Simón-Díaz and others 2006 (A&A 448, 351).
- **`EXTRA` and `LATE`**: stars that are missing in the sample of Gaia but are known for something. When such a star also stands in the published Gaia files, its number goes into `LATE`, and `stars-index.json` says with `out` ([cube, which star of it]) that it is skipped there. So the large files need not change.

- **Cores of dying stars** (`kind: 'core'`): three stars that throw off a nebula at this moment. They are one to two Suns wide and will be white dwarfs, but are none yet. Sizes from Marcolino and others 2007 (ApJ 654, 1068), Toalá and others 2019 (arXiv 1902.11219) and Herald and Bianchi 2011 (MNRAS 417, 2440), made to go with our distances.

- **Newborn stars** (`kind: 'young'`): T Tauri and Z Canis Majoris. Their light is that of a giant, because they have not finished shrinking, so the rule for all others calls them one.

What is called a white dwarf is as small as one: `kindOf()` in `starkind.js` says `faint` for a star that gives much less light than others of its colour and is still wider than four Earths. Most of these stand behind dust, some are bare cores.

## Files

Numbers lie in planes: first the lowest byte of every number, then the second one of every number, and so on. That packs far better.

- `core/stars-hip.bin.gz`: how many (32 bits), then for all stars x, y, z (32-bit floats, parsecs from the Sun, axes of `space.js`; first all x), brightness × 100 (16 bits), temperature in K (16 bits), step to the next Hipparcos number (16 bits). The temperatures in it are those of the first version: the file is a megabyte, and a new one would stay in Git beside it.
- `core/stars-heat.json.gz`: what is better than that. `hip` (steps from one Hipparcos number to the next) and `t` (temperature / 10) for those that were more than 15 percent off, `small` (steps) for hot stars that are faint without dust, `unsure` (steps again) for those without a number, `soot` carbon stars, `swings` giants that pulse, `dusty` and `dust` stars behind dust and the light they lose in it (magnitudes × 10). `foundOf()` in `starkind.js` reads the last five.
- `core/stars-names.json.gz`: `names` [HIP, name, other names, type]; `more` [id, name, other names, x, y, z, brightness, temperature, type]; `facts` id → [size, mass, age in billions of years, temperature, planets, stars in the system]; `notes` id → [text, how notable, { kind, flat, days, axis }]; `pairs`: companions beside well-known stars; `placed`: those in `more` that `milkyway.mjs` has taken from the files of Gaia and put into their nebula.
- `core/stars-numbers.bin.gz`: the number in the Henry Draper Catalogue (HD) of 98,730 stars and that in the Bright Star Catalogue (HR) of 9,007, from HYG. 167 kB, only fetched when somebody opens the search of the universe. `scripts/universe/stars-numbers.mjs` tells how it is packed, `layers/stars-numbers.js` reads it. Both catalogues and that of Hipparcos go around the sky in the same direction, so only the difference to the neighbours is kept. The search says when no star here has a number, instead of offering one whose number only begins like it.
- `core/stars-index.json`: `files` [level, stars] and `cubes` [level, file, first star, how many, corner x, y, z, side, absolute brightness of the brightest], `out` [cube, which star] for those that are drawn from `stars-names.json.gz` instead, `as` id → `nebula` or `cluster` when the star stands as far away as that, `guess` when its distance is only estimated. `late`: what has been found out since the two large files were published: `far` [HIP, parsecs] for stars that stand elsewhere than in `stars-hip.bin.gz`, and rows of `names`, `more`, `facts`, `notes` and `placed` that are added to `stars-names.json.gz` or take the place of the old ones (`renewed()` in `layers/stars.js`). `milkyway.mjs` empties it when it writes the large files anew.
- `stars/stars/<n>.bin.gz`: x, y, z as shares of the cube (16 bits each), absolute brightness as (M + 11) × 8 and temperature as log2(T / 1000) × 43 (one byte each). The stars of a cube are sorted by absolute brightness, so the graphics chip gets only the first ones of it: those that can be seen from here.
- `stars/ids/<n>.bin.gz`: their numbers in the Gaia catalogue, loaded only when somebody asks for the facts of one.
- `core/stars-figures.json.gz`: for each constellation its names, text, lines (Hipparcos numbers), `bright` (its own brightest star), `foreign` (stars on its lines that belong to a neighbour), borders (right ascension and declination of 2000), area and the declinations it reaches.
- `core/stars-clusters.json.gz`: `old` [name, others, x, y, z, how notable, text, core, half-light radius, edge (parsecs), absolute brightness, metals, flattening, mass, dust in front of it in magnitudes] and `young` [name, others, x, y, z, how notable, text, half-light radius, stars, age in years, whether Gaia confirms the distance].

The three levels of detail load 0.18, 0.85 and 3.4 million Gaia stars: one, two or three thirds of the list of files.

## How it is drawn

The lines of the constellations belong to our sky. They fade between 0.5 and 1.6 parsecs from the Sun (`FADE` in `constellations.js`): from other suns they would only be a web across the picture.

`look/starfield.js` holds sets of stars (the catalogues, the clusters, what the Milky Way part generates). Far sets are drawn from the packed numbers. The up to 1,500 stars around the camera are drawn from exact numbers, which is needed because a 32-bit float cannot hold a place inside another star system. The five brightest of them get a body from `look/star.js`, which fades in as its point fades out, with the same light. `LAMP` and `SPOT` in `glsl.js` turn a magnitude into the size and light of a point; everything that is a point uses them.

`U.layers.get('stars')` offers `field`, `star(…)` (makes an item of a star), `placeOf(hip)`, `brightness(hip)` and `lights(n)` (the brightest stars seen from here).
