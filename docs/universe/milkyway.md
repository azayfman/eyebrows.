# The Milky Way, nebulae and pulsars

Files: `js/universe/layers/milkyway.js`, `nebulae.js`, `nebulae-great.js`, `nebulae-kinds.js`, `pulsars.js`; `js/universe/look/cloud.js` (clouds one can fly through, and the smoothing they need), `nebula-shapes.js`, `swarm.js` (stars made up for a galaxy). Data: `data/universe/milkyway/` and `core/milkyway-*`. All code and shapes are our own.

## What one sees

- **From the Sun** the Milky Way is NASA's star map without its stars. Leaving, it goes over into a volume between 6 and 60 parsecs. Until 2,500 parsecs a map of corrections by direction keeps the volume as bright, in every direction, as the photograph says; so nothing jumps.
- **Inside the disc, away from the Sun,** the sky must stay as dark as ours. So the volume is scaled there: for every height above the disc it gets the mean brightness that the photograph has at that height. The nearest 1,500 parsecs hardly glow, because their stars are drawn one by one, and in the crowded middle only a third of the light is left, for the same reason. To check it, jump to a place in the disc and read `U.layers.get('milkyway').fog.low`: in the plane its mean should be close to the one at the Sun.
- **From outside** it is a barred spiral. Four pictures from above (old stars, young stars, glowing gas, dust) are spread out by height and a light ray is followed through them. The layer adds up many rough pictures (`fog` in `cloud.js`), so that few steps are enough.
- **Stars around the camera** are generated where the catalogues end (`swarm.js`). A cell, its shell and a number give every star, so the same ones are there when one comes back, and one can fly to them (`gen:mw:…`). They thin out where the real catalogue is complete (`U.starLimit`).
- **Nebulae**: from afar small pictures; close up, volumes. Both come from the same shader, so one goes over into the other. The volume is a box of numbers (56, 80 or 128 points a side) which the graphics chip works out in a second, a few layers at a time: first the shape, then the light of up to four stars on its way through gas and dust.
- **Pulsars**: points; close up a ball 24 km wide, field lines and two beams. They turn at their real speed, but never faster than once in 0.72 seconds: two beams would otherwise flash more than three times a second, which can harm people with epilepsy. The facts then say how many times slower it is shown.

## Measured and generated

Measured: places, distances, sizes and kinds; the bar's angle (27 degrees) and the arms on our side of the galaxy; periods, slowing and fields of the pulsars. Of the great nebulae also the main structure, as published. Generated: the far side of the galaxy, the branches, clumps and dust of the arms; the depth and the fine detail of every nebula; all shapes of nebulae that are only an entry in a catalogue; the tilt of the beams. Where a distance is not known it is guessed from the size and the facts say so. Every such thing has a `made` text.

## Sources

| What                       | Source                                                                                                               | Terms                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Band of the Milky Way      | NASA/Goddard Scientific Visualization Studio, Deep Star Maps 2020 (svs.gsfc.nasa.gov/4851), made from Gaia DR2 (ESA) | public domain, credit asked            |
| Arms                       | Reid et al. 2019, ApJ 885, 131                                                                                       | published numbers                      |
| Bar                        | Wegg, Gerhard & Portail 2015, MNRAS 450, 4050                                                                        | published numbers                      |
| H II regions               | Sharpless 1959; Foster & Brunt 2015 (distances); WISE catalogue, Anderson et al. 2014                                | VizieR, free for science, credit asked |
| Reflection nebulae         | van den Bergh 1966                                                                                                   | VizieR                                 |
| Dark clouds                | Barnard 1927; distances of clouds: Zucker et al. 2020                                                                | VizieR                                 |
| Remnants of exploded stars | Green's catalogue; distances: Ranasinghe & Leahy 2022                                                                | VizieR                                 |
| Planetary nebulae          | Chornay & Walton 2021 (Gaia)                                                                                         | VizieR                                 |
| Other names and nebulae    | OpenNGC (github.com/mattiaverga/OpenNGC)                                                                             | CC BY-SA 4.0                           |
| Pulsars                    | ATNF Pulsar Catalogue, Manchester et al. 2005 (atnf.csiro.au/research/pulsar/psrcat)                                 | free, credit asked                     |
| Magnetars                  | McGill catalogue, Olausen & Kaspi 2014                                                                               | VizieR                                 |

The names, places and sizes from OpenNGC in `core/milkyway-nebulae.json.gz` stay under CC BY-SA 4.0. The tables came from the South African mirror of VizieR.

## Files

- `core/milkyway-band.webp` (2048 wide), `milkyway/band4096.webp`, `band8192.webp`: the band on galactic axes, longitude 0 in the middle and growing to the left; stored as the root of light / 0.55.
- `milkyway/disc1024.webp`, `disc2048.webp`: four grey tiles, old stars and young stars above, gas and dust below; the root of value / (5, 6, 2, 6). `disc-old/young/gas/dust.webp`: the same, 4096 wide, for fast devices. 40 kiloparsecs a side, the middle in the middle, the Sun to the left.
- `core/milkyway-nebulae.json.gz`: `{ kinds, list: [id, name, other names, kind, right ascension, declination, parsecs, 1 if guessed, radius in parsecs] }`.
- `core/milkyway-looks.json`: how strongly each generated look is lit. `milkyway/nebulae.webp`: 16 by 8 pictures of 128 pixels, light above (root of light / 1.6), dust below; order as `LOOKS` in `nebulae-kinds.js`.
- `core/milkyway-pulsars.json.gz`: `[name, other names, right ascension, declination, parsecs, 1 if the distance comes from radio waves only, period in seconds, slowing, bits (1 partner, 2 magnetar, 4 Magellanic Clouds, 8 globular cluster), cluster or remnant]`.

## Building the data again

```
python -I scripts/universe/milkyway-maps.py sky  milkyway_2020_8k_gal.exr data/universe/milkyway data/universe/core
python -I scripts/universe/milkyway-maps.py disc data/universe/milkyway      # numpy, scipy, Pillow, OpenEXR; six minutes
node scripts/universe/milkyway.mjs <folder with the tables>                  # nebulae and pulsars
node scripts/universe/milkyway-sprites.mjs                                   # after any change to a shape, a look or the cloud shader
```

After a change of a published file add `?v=2` where it is loaded.

## For other parts

- At level `low` only one cloud is a volume at a time, at `medium` two, at `high` three. What one flies to or has chosen comes first, then what is close; the others are small pictures.
- Rays of neighbouring pixels start at sixteen different depths, in squares of 4 by 4. `soft()` in `cloud.js` takes the exact mean over such a square; any other blur leaves a pattern of dots.
- `swarm(U, { id, anchor, axes, density, … })` fills any galaxy with stars; `cloudBox` and `cloudRoom` draw any cloud.
- `VEIL` and `veilOf(U)` in `cloud.js`: multiply the light of a star with `veil(gl_Position, parsecs)`, and it disappears behind the cloud that fills most of the picture.
- `U.later` is a list of promises for what loads after the first picture, for tests.
