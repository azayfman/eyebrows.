# The Milky Way, nebulae and pulsars

Files: `js/universe/layers/milkyway.js`, `nebulae.js`, `nebulae-great.js`, `nebulae-kinds.js`, `pulsars.js`; `js/universe/look/cloud.js` (clouds one can fly through, and the smoothing they need), `nebula-shapes.js`, `swarm.js` (stars made up for a galaxy). Data: `data/universe/milkyway/` and `core/milkyway-*`. All code and shapes are our own.

## What one sees

- **From the Sun** the Milky Way is NASA's star map without its stars. Leaving, it goes over into a volume between 6 and 60 parsecs. Until 2,500 parsecs a map of corrections by direction keeps the volume as bright, in every direction, as the photograph says; so nothing jumps.
- **Inside the disc, away from the Sun,** the sky must stay as dark as ours. So the volume is scaled there: for every height above the disc it gets the mean brightness that the photograph has at that height. The nearest 1,500 parsecs hardly glow, because their stars are drawn one by one, and in the crowded middle only a third of the light is left, for the same reason. To check it, jump to a place in the disc and read `U.layers.get('milkyway').fog.low`: in the plane its mean should be close to the one at the Sun.
- **From outside** it is a barred spiral. Four pictures from above (old stars, young stars, glowing gas, dust) are spread out by height and a light ray is followed through them. The layer adds up many rough pictures (`fog` in `cloud.js`), so that few steps are enough.
- **Its parts** (`look/parts.js`): arms, bar, streams, clouds and hollows. None of them has an edge, so the one that is chosen gets a line where it runs (`look/stroke.js`) or a ring of its size, keeps its name, and the rest of the galaxy is dimmed. The arms use the same numbers as the drawn disc.
- **Stars around the camera** are generated where the catalogues end (`swarm.js`). A cell, its shell and a number give every star, so the same ones are there when one comes back, and one can fly to them (`gen:mw:…`). They thin out where the real catalogue is complete (`U.starLimit`).
- **Nebulae**: from afar small pictures; close up, volumes. Both come from the same shader, so one goes over into the other. The volume is a box of numbers (56, 80 or 128 points a side) which the graphics chip works out in a second, a few layers at a time: first the shape, then the light of up to four stars on its way through gas and dust.
- **Pulsars**: points; close up a ball 24 km wide, field lines and two beams. They turn at their real speed, but never faster than once in 0.72 seconds: two beams would otherwise flash more than three times a second, which can harm people with epilepsy. The facts then say how many times slower it is shown.

## Measured and generated

Measured: places, distances, sizes and kinds; the bar's angle (27 degrees) and the arms on our side of the galaxy; periods, slowing and fields of the pulsars. Of the great nebulae also the main structure, as published. Generated: the far side of the galaxy, the branches, clumps and dust of the arms; the depth and the fine detail of every nebula; all shapes of nebulae that are only an entry in a catalogue; the tilt of the beams. The distance of a nebula is, in this order: what `milkyway-known.mjs` says from a paper about it; what its catalogue says; that of the star that lights it, of the star cluster with the same name, or of the group of clouds in that part of the sky; for shed skins of stars what follows from light and width. Only where none of these is known it is guessed from the size. The facts say which of these it is. Every such thing has a `made` text.

What belongs together stands together, also when its parts come from different catalogues:

- **A nebula with several numbers** is there once and answers to all of them. Entries join when they lie on each other and are of about the same size, when they touch and share a number (the WISE catalogue says which region is Sharpless 74 or NGC 7538), or when `SAME` in `milkyway-known.mjs` says so. Places of Sharpless nebulae are those of his coordinates for 1900, which are finer than his galactic ones, but still up to a quarter of a degree off.
- **Shed skins of dying stars that Sharpless took for glowing clouds** are only there as what they are. The catalogue of Strasbourg and ESO says which of his numbers they have; the other way is that both lie on each other and are of about the same size. Two of them are not in the catalogue of Chornay and Walton: Sharpless 68 stands as far away as the white star in its middle (Gaia), Sharpless 179 where Stanghellini and Haywood put it (`SKINS` in `milkyway-known.mjs`).
- **Stars and the nebula that they light, or that they have thrown off.** Where the star is measured better, the nebula goes to the star (`FAR`: number of Henry Draper, of Hipparcos or of Gaia). Where the nebula is measured better, because its distance comes from many stars or from a radio source, the star goes to the nebula (`MOVED` by number of Hipparcos, also for bright stars of clusters; `LIGHTS` for stars of Gaia). For most no list is needed: the star that van den Bergh names, or that stands where his cloud stands and is about as bright (these stars flicker, and he had old plates: two magnitudes are allowed); the star of a shed skin in the catalogue of Chornay and Walton, or the one that Hipparcos has seen in the very middle; and the stars that Foster and Brunt name for the clouds of Sharpless, whose middle distance is that of the cloud.
- **When a star is moved.** Only when its own measure allows it and it stands in the nebula on the sky as well. Gaia's parallax may be at most two and a half times its error away from that of the nebula (`against` in `milkyway-stars.mjs`). The error counts as larger where Gaia itself says that it did not see one still point (`ruwe`): close pairs, and stars so bright that they blind it. The parallax of a nebula counts as good to 3 percent, that of a cluster to 2. A star that is measured well elsewhere stays there, also when a list names it as one of the nebula. One that stands in the nebula as it is measured stays where it is. `DESPITE` in `milkyway-known.mjs` has the four exceptions and why, and the builder stops at every other one.
- **The guard.** `milkyway.mjs` stops when a star stands in a cloud for the eye, but farther before or behind it than the cloud is large. That is measured in parsecs, not as a share of the way there. It asks every star that a catalogue or a list ties to the cloud; every hot or newborn one (types O, W, B0 to B4, B without a number, LBV, sdO, and all with lines of glowing gas) in the whole cloud, however wide it is; and every star so bright and so near to the middle that chance puts one there in one cloud of a hundred at most. Where the star's own measure speaks clearly against the distance of the cloud, it only stands in front or behind; the builder writes these into `scripts/universe/milkyway-measured.json`. Somebody looks at the others: they go into `MOVED`, `FAR` or `LIGHTS`, or, when nothing ties them to the cloud, into `PASSING`, with the reason, and stay where they are. What an explosion has left (`BURST`) is not asked. `tests/universe-stars.test.mjs` asks the finished files the same question.
- **How stars are moved** (`milkyway-stars.mjs`): only along the line of sight, their place in our sky stays. Those of Gaia leave the large files (`out` in `core/stars-index.json`), which need not change, and get a name; `placed` lists them. `as` in `core/stars-index.json` says which stars stand as far away as their nebula or cluster; the facts of these say so. The files with the stars of Hipparcos and with the names are large, so they stay as they were published while fewer than 300 stars differ from them, and `late` in `core/stars-index.json` says what is new. A second run comes to the same files, byte for byte. After a change in the lists run `stars.mjs` first, or stars that are no longer moved stay where they were.
- **Pulsars** take the distance of the star cluster or the remnant that the ATNF catalogue names (`HOME` translates names such as S147). A remnant that nobody has measured takes the distance of its pulsar. Where the catalogue puts a question mark, the pulsar only moves when its own distance comes from radio waves alone, which is often wrong by a third or more.
- **Pulsars with planets** are the stars of these planets (`worlds.mjs` looks them up here). PSR J2322-2650 stands nearer than the catalogue says, by its parallax (`NEARER` in `milkyway-known.mjs`).
- **Young clusters** whose distance Gaia does not confirm stand in the nebula that they light (`MEMBERS`, and `EMBEDDED` for those that were found by looking into nebulae). `milkyway.mjs` writes them into `core/stars-clusters.json.gz`, so run it again after `stars.mjs`. Running it twice changes nothing more.
- **Clouds of one group** in the WISE catalogue take the distance of the part whose parallax is measured; in W3, W4 and W5 the speed of the gas says nothing about distance (`SPEED`).

**Rows about the parts** (`FACTS` in `look/parts.js`) were written by hand. Lengths of arms are those of the lines that are drawn. The papers for the rest stand above them in that file.

## Sources

| What                                   | Source                                                                                                               | Terms                                  |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Band of the Milky Way                  | NASA/Goddard Scientific Visualization Studio, Deep Star Maps 2020 (svs.gsfc.nasa.gov/4851), made from Gaia DR2 (ESA) | public domain, credit asked            |
| Arms                                   | Reid et al. 2019, ApJ 885, 131                                                                                       | published numbers                      |
| Bar                                    | Wegg, Gerhard & Portail 2015, MNRAS 450, 4050                                                                        | published numbers                      |
| Radcliffe Wave                         | Alves et al. 2020, Nature 578, 237                                                                                   | published numbers                      |
| Great Rift, clouds in Taurus and Orion | Zucker et al. 2020, A&A 633, A51                                                                                     | published numbers                      |
| Fermi Bubbles                          | Su, Slatyer & Finkbeiner 2010, ApJ 724, 1044                                                                         | published numbers                      |
| Sagittarius Stream                     | Majewski et al. 2003, ApJ 599, 1082; Belokurov et al. 2014, MNRAS 437, 116; Hernitschek et al. 2017, ApJ 850, 96     | published numbers                      |
| Magellanic Stream                      | Nidever et al. 2010, ApJ 723, 1618; its distance is only a rough guess                                               | published numbers                      |
| Canis Major Dwarf                      | Martin et al. 2004, MNRAS 348, 12                                                                                    | published numbers                      |
| Outline of the Horsehead               | Digitized Sky Survey, looked at only                                                                                 | no part of it is shown                 |
| H II regions                           | Sharpless 1959; Foster & Brunt 2015, Brand & Blitz 1993 (distances); WISE catalogue, Anderson et al. 2014            | VizieR, free for science, credit asked |
| Reflection nebulae                     | van den Bergh 1966                                                                                                   | VizieR                                 |
| Dark clouds                            | Barnard 1927; distances of clouds: Zucker et al. 2020, Chen et al. 2020                                              | VizieR                                 |
| Remnants of exploded stars             | Green's catalogue; distances: Ranasinghe & Leahy 2022                                                                | VizieR                                 |
| Planetary nebulae                      | Chornay & Walton 2021 (Gaia); from their light: Bucciarelli & Stanghellini 2023, Stanghellini & Haywood 2010         | VizieR                                 |
| Shed skins with a number of Sharpless  | Strasbourg-ESO Catalogue of Galactic Planetary Nebulae, Acker et al. 1992                                            | VizieR                                 |
| Hot stars in nebulae                   | Sharpless 1959; Avedisova & Kondratenko 1984 as Wikipedia cites it; van der Hucht 2001; Rate & Crowther 2020         | published facts                        |
| Which star lights which nebula         | van den Bergh 1966; Foster & Brunt 2015, AJ 150, 147; Magakian 2003, A&A 399, 141; checked with Gaia DR3             | VizieR, ESA archive                    |
| Single nebulae                         | the papers named line by line in `scripts/universe/milkyway-known.mjs`                                               | published numbers                      |
| Other names and nebulae                | OpenNGC (github.com/mattiaverga/OpenNGC)                                                                             | CC BY-SA 4.0                           |
| Pulsars                                | ATNF Pulsar Catalogue, Manchester et al. 2005 (atnf.csiro.au/research/pulsar/psrcat)                                 | free, credit asked                     |
| Magnetars                              | McGill catalogue, Olausen & Kaspi 2014                                                                               | VizieR                                 |

The names, places and sizes from OpenNGC in `core/milkyway-nebulae.json.gz` stay under CC BY-SA 4.0. The tables came from the South African mirror of VizieR.

## Files

- `core/milkyway-band.webp` (2048 wide), `milkyway/band4096.webp`, `band8192.webp`: the band on galactic axes, longitude 0 in the middle and growing to the left; stored as the root of light / 0.55.
- `milkyway/disc1024.webp`, `disc2048.webp`: four grey tiles, old stars and young stars above, gas and dust below; the root of value / (5, 6, 2, 6). `disc-old/young/gas/dust.webp`: the same, 4096 wide, for fast devices. 40 kiloparsecs a side, the middle in the middle, the Sun to the left.
- `core/milkyway-nebulae.json.gz`: `{ kinds, names: great nebula → what else it is called in the catalogues, notes: id → [how notable, text], list: [id, name, other names, kind, right ascension, declination, parsecs, how one knows the distance (0 measured, 1 guessed, 2 as what it belongs to, 3 from its light), radius in parsecs] }`.
- `core/milkyway-looks.json`: how strongly each generated look is lit. `milkyway/nebulae.webp`: 16 by 8 pictures of 128 pixels, light above (root of light / 1.6), dust below; order as `LOOKS` in `nebulae-kinds.js`.
- `core/milkyway-pulsars.json.gz`: `[name, other names, right ascension, declination, parsecs, 1 if the distance comes from radio waves only, period in seconds, slowing, bits (1 partner, 2 magnetar, 4 Magellanic Clouds, 8 globular cluster, 16 not sure that it belongs to the next, 32 open cluster), the cluster or the remnant that it belongs to]`.

## Building the data again

```
python -I scripts/universe/milkyway-maps.py sky  milkyway_2020_8k_gal.exr data/universe/milkyway data/universe/core
python -I scripts/universe/milkyway-maps.py disc data/universe/milkyway      # numpy, scipy, Pillow, OpenEXR; six minutes
node --max-old-space-size=6000 scripts/universe/milkyway.mjs <folder with the tables> <hyg41.csv>     # nebulae, pulsars, young clusters, stars in nebulae; after stars.mjs; one minute
node scripts/universe/milkyway-sprites.mjs                                   # after any change to a shape, a look or the cloud shader
```

The tables are saved from VizieR as text with tabs (`asu-tsv`, all columns, all rows) under these names: `sharpless` VII/20, `foster` J/AJ/150/147, `brand` J/A+A/275/67, `wise` J/ApJS/212/1, `vdb` VII/21, `barnard` VII/220A, `zucker` J/A+A/633/A51, `chen` J/MNRAS/493/351, `green` VII/284, `snrdist` J/ApJ/940/63, `chornay` J/A+A/656/A110, `secpn` V/84 (its table `main`), `bucciarelli` J/A+A/680/A104, `stanghellini` J/ApJ/714/1096, `magnetar` J/ApJS/212/6; beside them `psrcat.db`, `NGC.csv` and `addendum.csv`.

`milkyway-known.mjs` holds what the catalogues do not say: distances of single nebulae and of groups of clouds, which entries are one and the same thing, the names that people use, and nebulae that are in no catalogue. `SAME` joins two entries; the names of the one that goes are kept.

After a change of a published file raise its `?v=` where it is loaded.

## For other parts

- At level `low` only one cloud is a volume at a time, at `medium` two, at `high` three. What one flies to or has chosen comes first, then what is close; the others are small pictures.
- Rays of neighbouring pixels start at sixteen different depths, in squares of 4 by 4. `soft()` in `cloud.js` takes the exact mean over such a square; any other blur leaves a pattern of dots.
- `swarm(U, { id, anchor, axes, density, … })` fills any galaxy with stars; `cloudBox` and `cloudRoom` draw any cloud.
- `VEIL` and `veilOf(U)` in `cloud.js`: multiply the light of a star with `veil(gl_Position, parsecs)`, and it disappears behind the cloud that fills most of the picture.
- `fine` in `nebulae-great.js` gives a shape with small parts more points, `view` says how close one stops, `stand` turns it as in the well-known pictures (the Horsehead stands upright with west above). While a small nebula is chosen the stars that do not belong to it step back (`uVeilOnly`).
- A black hole bends a small picture of the whole sky (`hole.js`). What is only a sheet on the screen has `mesh.userData.side(camera)`: it draws itself for each of the six sides, or hides (`hidden`). Without that the sheet would be pasted on every side as it is, with hard edges.
- `U.later` is a list of promises for what loads after the first picture, for tests.
