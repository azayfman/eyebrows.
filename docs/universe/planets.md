# Planets, moons and dwarf planets

Files: `js/universe/layers/planets.js` (places, light, labels, picking), `js/universe/look/`: `bodies.js` (what each body is like), `surface.js` (the ground), `ground.js` (its pieces and the generated detail), `maps.js`, `tiles.js` (pictures), `relief-worker.js` (heights), `air.js`, `clouds.js` (clouds and polar lights), `rings.js`, `orbits.js`, `places.js`, `about.js` (texts). Data: `data/universe/planets/`, `data/universe/core/planets-*`. Made by `scripts/universe/planets.mjs` with `planets.py`. Test: `tests/universe-planets.test.mjs`.

## Where they are and how they stand

- Planets, the Moon and the large moons: `js/astro/ephem.js`, the same as in the Solar system view. All other moons: `moonPath` in `bodies.js`, an ellipse that turns slowly, whose plane turns slowly, and that swings a little ahead and behind. Its numbers are fitted to JPL Horizons over 2006 to 2047 by `scripts/universe/moonfit.mjs` (command `moons`, about ten minutes the first time, answers are kept). Each row holds how far it can be off in degrees: half of them less than 6, the worst 28 (small far moons that the Sun pulls about). The facts of a moon say it from 5 degrees on. JPL's own table of mean elements is not used for places: its starting angles were wrong by up to half an orbit for many moons.
- Moons of the bodies beyond Neptune: Horizons for Dysnomia, Weywot, Vanth and Actaea. For the others nobody publishes where on the orbit they are; the facts say that it is a guess.
- Bodies beyond Neptune, Ceres and Vesta: the paths of `data/asteroids.json`, which follow the pull of the planets (Ceres and Vesta are JPL's own since 1990, so that Dawn finds them). Until that file is there, a plain ellipse from the elements of JPL's Small-Body Database.
- The number of known moons in the facts is that of JPL's list, which the daily files hold. One of Saturn's moons, S/2009 S 1, is in that list but in no table of orbits: it is drawn on its ring at a guessed place, and its facts say so.
- Landing places on the Moon (`places.js`) are those where NASA's Lunar Reconnaissance Orbiter photographed the machines; failed landings are named as such.
- Axis and first meridian: the IAU's report on cartographic coordinates (2009, 2015), the Earth by sidereal time. Moons without an entry turn with their orbit. A body whose axis nobody knows gets a likely one, always the same.
- Latitude on a map counts by the plumb line. Ceres and Vesta are turned into that by `planets.py`, since their sources count from the middle.

## What is drawn

- A point of light (true brightness from size, albedo, distance and phase) up to about 1.4 pixels of radius, then a ball. Its first map (1024 wide, in `core/`) shows at once on a simple ball (`standIn`) until the real surface is set up. One surface is set up at a time, the largest on the screen first.
- The ball is a cube turned into a ball, each side a tree of pieces that split when one gets close (`makeGround`). Heights move the ground when their map has come; below the texel of the map `madeUp` and its twin in GLSL (`detail`) go on with generated hills and craters, so that nothing is ever smooth. Both must stay the same, or the camera sinks into the ground.
- Maps: 1024, 2048, 4096 and 8192 wide. Where NASA offers finer ones, tiles come over the network when one is close (Trek and GIBS); without a network the built-in maps stay.
- Air (`air.js`): light scattered once by gas and haze in eight or more steps, plus a share for the light that is scattered again. Numbers for each world in `bodies.js`.
- The Earth has clouds in a layer of their own with their shadow on the ground, cities at night, the Sun on the sea, polar lights and lightning.
- The Earth as it is on the day shown (`today.js`). Clouds: NASA's picture of the whole Earth of that day (GIBS, one request of 0.3 to 1 MB, from 2000 on; for now the last whole day). Where it is white and the ground is not, there are clouds; where the satellite saw nothing (polar night, gaps between its paths, ice sheets) the built-in clouds fill in. It is asked for when the Earth is seen and the day has stood still for a second, so nothing is loaded while time runs fast. Without it (offline, future, before 2000, data saver) the built-in clouds turn slowly. Snow and green: twelve months of Blue Marble as small differences from August (`planets/earth-month-*.webp`), because GIBS has that map for August only, whatever date one asks for. The facts of the Earth say which clouds and which month one sees.
- Giants: the clouds are moved along the bands by two copies of the same story that fade into each other, so that it never ends and never tears.
- Rings: brightness from the angle of the Sun and of the eye (single scattering), the shadow of the planet on them and theirs on the planet; ringlets and single pieces of ice close up are generated.
- Eclipses: up to four bodies of the same family that stand between a body and the Sun. The clouds of the Earth use the same numbers, so that the shadow of the Moon is seen on them too.
- A place on the ground that one has chosen while it lies in the night gets a soft light from the east (`nightLight`), and the lamps of the cities are turned down there (`uLamps`), or one would look at nothing. The clouds of the Earth open over a chosen place (`BARE` in `surface.js`: `uClear`, `uClearR`).
- Mars: the map is made of Viking's stretched colours, with violet plains and bluish slopes. `RUST` in `surface.js` takes only the brightness from it and gives each brightness its colour: dark brown, rust, light tan. The ice at the poles stays white.
- The clouds of the Earth count as some km nearer than they are when one is far away (`uNearer` in `clouds.js`), or mountains would cut small dark holes into their coarse ball.
- Snow and ice: the map of the Earth is made greener and lighter for the eye above the air. `SNOW` in `surface.js` leaves out the green for what is bright and grey in the map already, or the ice sheets would look like mint.
- Orbits: planets as the ellipse that fits where they are now, moons by following their own path. Moon orbits show only near their planet.

## What is generated

Shown to the reader under `made`: the whole surface of the moons of Uranus (Voyager 2 saw only their southern halves), of the bodies beyond Neptune and of small moons; the unseen parts of Pluto, Charon and Triton; the brightness of the poles of Ceres (from its measured heights); everything finer than the maps. Sizes of about 360 small moons are a guess. `unseen` in `planets.py` makes the maps from the measured colour and brightness.

## Sources

| What                                                                                                              | From                                                                            | Licence                 |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------- |
| Moon: colour, heights                                                                                             | NASA Scientific Visualization Studio, CGI Moon Kit (LRO)                        | public domain           |
| Earth: ground, cities at night                                                                                    | NASA GIBS, Blue Marble Next Generation and Black Marble 2016                    | public domain           |
| Earth: snow and green of each month                                                                               | NASA Earth Observatory, Blue Marble Next Generation, 2004                       | public domain           |
| Earth: clouds of the day                                                                                          | NASA GIBS (VIIRS on NOAA-20 and Suomi NPP, MODIS on Terra)                      | public domain           |
| Earth: heights                                                                                                    | NOAA, ETOPO 2022                                                                | public domain           |
| Earth: clouds, sea; Venus: clouds; Jupiter, Saturn, Uranus, Neptune                                               | Solar System Scope textures                                                     | CC BY 4.0               |
| Mars: colour (Viking)                                                                                             | NASA Trek                                                                       | public domain           |
| Mars: photographs close up (CTX, 5 m)                                                                             | Murray Lab at Caltech, NASA/JPL/MSSS, served by Esri (astro.arcgis.com)         | free for all purposes   |
| Mars: heights                                                                                                     | NASA PDS, MOLA                                                                  | public domain           |
| Mercury, Mimas, Enceladus, Tethys, Dione, Rhea, Iapetus, Ceres, Vesta: brightness                                 | NASA Trek (MESSENGER, Cassini, Dawn; maps of the moons, Ceres and Vesta by DLR) | free to use with credit |
| Mercury, Pluto, Charon, Ceres, Vesta: heights; Io, Europa, Ganymede, Callisto, Titan, Triton, Pluto, Charon: maps | USGS Astrogeology                                                               | public domain           |
| Saturn's rings                                                                                                    | Cassini, PIA11142, NASA/JPL/Space Science Institute                             | free to use with credit |
| Moons, small bodies: orbits, sizes                                                                                | JPL Solar System Dynamics, Horizons                                             | public domain           |
| Uranus', Neptune's and Jupiter's rings                                                                            | places and widths as in NASA's ring fact sheets                                 | facts                   |

Colours of grey maps come from measured colours of the body.

## Traps

- Some USGS maps (Europa, Ganymede, Callisto, Titan, Pluto, Charon) have longitude 180 in their middle, the others 0. `shift: 180` in `bodies.js` says so. Check a new map with a crater whose place is known.
- The night map of the Earth also shows snow and sand by moonlight. `surface.js` takes only what is brighter than that for city lights.
- `from` of an item decides from where one looks after a flight. It points to 40 degrees beside the Sun, so that one never arrives at a black ball; the test checks this for all large bodies.
- Pillow reads some of the USGS height files wrongly (two bytes with a sign, not packed). `heights` reads those itself. The sign that it went wrong: a planet of spikes, and a file ten times too large.
- NASA's Trek lists the photographs of Mars (CTX) but does not hold them: its WMTSCapabilities.xml names the address in `bodies.js`. A server that says 404 without leave for other sites looks like a broken line, so `tiles.js` asks for a tile at most three times and gives up a level of which nothing comes.
- A map file never changes its content under the same name: use `v` in `bodies.js`.
