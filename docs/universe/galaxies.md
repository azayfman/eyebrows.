# Universe: galaxies, the cosmic web, the oldest light

Everything outside the Milky Way. Code: `js/universe/layers/galaxies.js` (galaxies, clusters, lenses), `layers/web.js` (threads, superclusters, voids, the end of what can be seen) and under `look/`: `galaxy.js` (points, soft shapes, whole galaxies), `galaxymap.js` (the disc seen from above), `known.js` (how famous ones are built), `jets.js`, `crowd.js` (the galaxies of a cluster and its hot gas), `threads.js` (the web), `shell.js` (oldest light, other universes), `marks.js` (names of what is too large to be one thing), `cosmos.js` (distance and time from redshift).

## Distances

- Flat universe, Planck 2018: H0 67.66 km/s/Mpc, matter 0.3111. Places are **distances today** (comoving). Facts also give how long the light has been on its way: a galaxy with redshift 1 is 11 billion light years away today, its light took 7.9 billion years.
- About 2,000 of the galaxies with names have distances that were measured without redshift (pulsating and exploding stars, brightness of the reddest giants): the Local Volume Database within some 10 million light years, Cosmicflows-4 further out. Their scale is about 10 % shorter than redshifts give; between 40 and 250 Mpc the two are blended so that nothing tears.
- In a cluster galaxies fall to and fro at a thousand km/s. Redshift alone would draw every cluster as a needle that points at us. So groups are searched for (close on the sky, less close in depth) and made as deep as they are wide. For galaxies with names, whose distance is often that of their whole group, the measured distance stays as it is and `deep` holds how far in front of or behind it they are drawn (chance, about as much as the group is wide).

- The giant in the middle of a cluster stands in the middle of it (`IN` in `galaxies-known.mjs`), and galaxies that pull at each other stand side by side (`TOGETHER`), whatever their single redshifts say. The builder writes down every galaxy whose measured distance and redshift differ by more than a factor of two. A distance from the list of small galaxies near us is not taken when the redshift says more than twice as much: that is how NGC 4151, NGC 1042 and IC 2745 once stood far too close.

## What is measured and what is generated

| Shown                                                               | Measured                                                                                                          | Generated                                                                                                     |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| points of galaxies                                                  | direction, redshift, brightness, colour; of many also shape                                                       | tilt and size where the survey has none (sizes follow brightness)                                             |
| a galaxy close up                                                   | place, size, tilt, colour, type; for 52 the shape, from photographs; for some 30 more how arms and bar are built  | depth, single clouds and stars; for all others the arms and the dust                                          |
| the first galaxies (`look/first.js`)                                | place, brightness, rough size; of a few that they are two or three heaps                                          | every clump, colour and star. The facts say so                                                                |
| bent light around lenses (`look/lens.js`)                           | place, size and direction of the arcs, rings and the four or two pictures of a quasar                             | their light and fine shape; around clusters most of the small arcs                                            |
| middle of a cluster that bends light, and the deep fields           | that there are many, and their mixture                                                                            | each galaxy. They have no name and cannot be chosen                                                           |
| all other clusters beyond 200 million light years (`look/crowd.js`) | place, distance, weight; of those that crash where their parts and their hot gas are, from the papers named there | each galaxy, about as many as go with the weight; the pink glow stands for gas that only X-ray telescopes see |
| threads of the web within some 1.1 billion light years of us        | they follow the real galaxies                                                                                     | how bright and thick they are; the colours; the small points on them                                          |
| threads where no survey has looked, and all further out             | nothing                                                                                                           | a small universe computed from the laws of gravity, and the small points on it                                |
| oldest light                                                        | temperature                                                                                                       | colours                                                                                                       |
| superclusters and voids                                             | middle and rough size                                                                                             | –                                                                                                             |
| other universes                                                     | nothing: an idea without evidence, and the text says so                                                           | all of it                                                                                                     |

The surveys look at a part of the sky only: the whole sky to about 500 million light years, a third of it (away from the disc of the Milky Way) to ten billion and more. The empty wedges in the cloud of points are not empty in truth. The threads there are the generated ones. They go away with the layer “Cosmic web” in the layers menu.

Far out not every galaxy of the surveys is kept: all to redshift 0.1, then more and more only the bright ones, of the red giants and quasars of DESI a share.

Bent light belongs to one line of sight: ours. So it is drawn on a flat sheet at the lens, `U.jump` arrives there from the side of the Earth, and it fades between 6 and 17 degrees away from that line. The facts say so.

The Antennae, the Mice and the Tadpole are torn apart and have no disc to look down on. Their photographs with the long tails lie flat in our sky, since nobody can see how deep they are.

A wall, a void or a supercluster has no edge that one could see. While one is chosen (`focus` in `galaxies.js`) it keeps its ring and its name (`area` of an item, `hud/labels.js`), the threads that glow are those at its distance instead of those far behind it, and all that does not belong to it is dim. Around a void its border shines. Of a void only a slice across it is shown, always the one that faces the camera: what lies in front and behind would hide that it is empty. The generated threads know nothing of the real voids, so they are left out inside a chosen one.

## Sources

| Source                                                                                                                                                                                                             | Used for                                                         | Licence                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | -------------------------------------------------- |
| [OpenNGC](https://github.com/mattiaverga/OpenNGC)                                                                                                                                                                  | NGC and IC galaxies                                              | CC BY-SA 4.0                                       |
| [Local Volume Database](https://github.com/apace7/local_volume_database) (Pace 2024)                                                                                                                               | dwarf galaxies around us                                         | CC0 1.0                                            |
| [Cosmicflows-3](https://doi.org/10.3847/0004-6256/152/2/50) and [-4](https://doi.org/10.3847/1538-4357/ac94d8) (Tully and others), via VizieR                                                                      | measured distances, types                                        | public catalogue, please cite                      |
| [GLADE+](https://glade.elte.hu/) (Dálya and others 2022, VII/291), [2MRS](https://doi.org/10.1088/0067-0049/199/2/26) (Huchra and others 2012), [6dFGS](http://www.6dfgs.net/) (Jones and others 2009), via VizieR | whole sky, close to us                                           | public catalogues, please cite                     |
| [Principal Galaxies Catalogue](https://leda.univ-lyon1.fr) (HyperLEDA, VII/237), via VizieR                                                                                                                        | sizes, tilts, types                                              | public catalogue, please cite                      |
| [SDSS DR18](https://www.sdss.org/dr18/)                                                                                                                                                                            | 1.1 million galaxies                                             | public, with acknowledgement                       |
| [DESI DR1](https://data.desi.lbl.gov/doc/releases/dr1/) clustering catalogues                                                                                                                                      | 2.3 million galaxies and quasars                                 | CC BY 4.0                                          |
| Abell, Corwin and Olowin (VII/110A), MCXC (Piffaretti and others 2011), PSZ2 (Planck 2015), via VizieR                                                                                                             | clusters                                                         | public catalogues, please cite                     |
| [Planck 2018](https://irsa.ipac.caltech.edu/data/Planck/release_3/) SMICA map without the Sunyaev-Zeldovich effect                                                                                                 | oldest light                                                     | ESA and the Planck Collaboration, free with credit |
| [CASTLES survey](https://lweb.cfa.harvard.edu/castles/) of lenses                                                                                                                                                  | places of the pictures of the Einstein Cross and the Twin Quasar | facts                                              |
| NED, SIMBAD and the discovery papers                                                                                                                                                                               | places by hand in `galaxies-great.mjs` and `galaxies-known.mjs`  | facts                                              |
| Yuan and others 2020 (NGC 4151), Clowe and others 2006 (Bullet Cluster), Boehringer and others 2025 (Quipu), Lopez and others 2024 (Big Ring), the papers beside `LENGTH` in `galaxies-great.mjs`                  | distances, parts of clusters, lengths of walls                   | facts                                              |

VizieR was read through its mirror at `vizier.idia.ac.za`, one request at a time. DESI: this research used data obtained with the Dark Energy Spectroscopic Instrument. SDSS: funding by the Alfred P. Sloan Foundation, the Heising-Simons Foundation, the National Science Foundation and the participating institutions.

Photographs of discs, cut out with the [Legacy Survey viewer](https://www.legacysurvey.org/viewer), each turned so that one looks down on it, stars of our own galaxy taken out:

- **Sloan Digital Sky Survey** ([CC BY](https://www.sdss.org/collaboration/image-use-policy/), credit "Sloan Digital Sky Survey"), layer `sdss`: M100, M101, M106, M109, M51, M61, M74, M91, M95, M96, M99, NGC2859, NGC2903, NGC3184, NGC3310, NGC3344, NGC3486, NGC3504, NGC3726, NGC4051, NGC4123, NGC4314, NGC4535, NGC4725, NGC5364, NGC5905, NGC6217, NGC7479, PGC54559.
- **DESI Legacy Imaging Surveys**, DR10 ([CC BY 4.0](https://www.legacysurvey.org/acknowledgment/), credit "Legacy Surveys / D. Lang (Perimeter Institute)"), layer `ls-dr10`: IC5332, NGC1073, NGC1097, NGC1187, NGC1232, NGC1288, NGC1300, NGC1350, NGC1365, NGC1512, NGC1566, NGC1672, NGC210, NGC4622, NGC4939, NGC5068, NGC578, NGC613, NGC6744, PGC2248 and NGC4038; DR9, layer `ls-dr9`: NGC4676, PGC57129. The arcs of the Cosmic Horseshoe, the Cheshire Cat and Abell 370 were measured by eye in such pictures; no part of these is shown.

## Files

- `core/galaxies.json.gz`: galaxies with a name: `fields`, `list` (rows in that order; `ra`, `dec` degrees J2000, `d` Mpc today, `how` `z` for redshift, `mv` absolute brightness, `c` colour green minus red, `r` kpc, `ba` short by long side, `pa` degrees, `t` type −5 to 10, `kind` `lens`, `early`, `pair` or `group` where it is not just a galaxy), `known` (texts; `what` is the row “Kind” of something that is no galaxy). Small galaxies that carry only the name of a constellation are called “Draco Dwarf Galaxy” and so on (`DWARFS`).
- `core/galaxies-great.json.gz`: clusters, superclusters, voids: `fields`, `list`; `r` in Mpc, `mass` in 10¹⁴ Suns, `long` the published length in millions of light years (`LENGTH` in `galaxies-great.mjs`; then the facts show it instead of the width).
- `core/galaxies-near.bin.gz`, `galaxies/p<step>-<n>.bin.gz`, `galaxies/index.json` (`[file, step, galaxies]`; step 1 is loaded on every machine, 2 from medium, 3 on high): `GAL1`, number of boxes (uint32), for each box its middle and half its width (Mpc, four float32) and its number of galaxies n (uint32), then for each box x, y, z (3 × n int16, ± half the width) and brightness, colour, size, kind and flatness, axis (6 × n bytes, see `code`, `decode`, `pack` in `look/galaxy.js`). In a box the bright ones come first.
- `galaxies/web-near|far.bin.gz`: 256³ bytes, x fastest, each layer of z as the difference to the one before; 255·(log₂(density) + 1)/6. Both boxes are 800 Mpc wide with the same cells: the real threads around us, and the computed universe, which repeats itself without a seam.
- `galaxies/oldest-light.webp`: whole sky in galactic axes, 128 is the usual temperature, one step 2.4 µK.
- `galaxies/look/<id>.webp`: the disc of a galaxy seen from above, from a photograph: old and young stars above dust and gas, each as the square root of a share of 6, 6, 4 and 4 times the usual. `index.json` says whose photograph.

## Building the data again

```sh
D=…/downloads
node scripts/universe/galaxies-fetch.mjs $D            # some GB, takes hours: one request at a time
node scripts/universe/galaxies.mjs $D named            # galaxies with a name (needs nothing else)
node scripts/universe/galaxies.mjs $D great            # clusters and structures
node --max-old-space-size=9000 scripts/universe/galaxies.mjs $D points
node --max-old-space-size=9000 scripts/universe/galaxies.mjs $D places
node --max-old-space-size=7000 scripts/universe/galaxies-threads.mjs $D
python3 -I scripts/universe/galaxies-web.py $D         # numpy; the small universe takes about seven minutes
python3 -I scripts/universe/galaxies-light.py $D       # numpy, pillow
python3 -I scripts/universe/galaxies-looks.py $D       # numpy, pillow; needs the photographs in $D/img
```

## How it is drawn

- **Points** (`specks`): one draw for each box. Light falls with distance, but more slowly than in truth, so that far galaxies still show as fine dust. Inside a galaxy they are faint (`gaze.open`), in the dark between galaxies they are the scene.
- **Far ones with a name** (beyond 420 Mpc) have a box of their own each: with sixteen bits for a place in a common box the step would be larger than the galaxy, and one would arrive in empty space.
- **From 13 pixels on** the largest six become whole galaxies: a map of the disc seen from above (old stars, young stars, dust, glowing gas) is drawn once on the graphics chip and looked through from any side, with real thickness, a ball in the middle and dust that reddens what is behind it. The point fades out while the galaxy fades in. For 49 famous ones the map comes from a photograph (`look/<id>.webp`), with generated grain that is finer than the picture.
- **The web** (`threads`): what glows is one thin layer of threads 2.9 billion light years away in every direction (all distances together would be a haze), reduced to its ridges, at 0.42 to 0.5 of the resolution and softened when shown. So from close to us one sees the computed universe behind the real galaxies; from a few billion light years away the layer runs through the surveyed part and follows the real ones. The small points on the threads (`glitter`) are generated in the full resolution of the screen. Next to a galaxy there is only a hint of the web; it opens between 20 and 200 million light years from the galaxy one is at (`gaze.apart`), and so do the names of clusters, and later of walls and voids. Standing still, the last picture is used again.
- **The oldest light** appears from a third of the way out. From outside one sees the ball from which light has had time to reach us.
