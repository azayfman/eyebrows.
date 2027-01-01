# The universe tab: how it is built

One picture from the satellites around the Earth to the oldest light, at true scale, that one flies through. It is a tab of Astro (`#/astro/universe`, or `#/astro/universe/saturn` to start at something). No build step: plain modules, `vendor/three.mjs` (three.js, WebGL 2) and our own shaders.

What the owner asked for, and what decides every doubt:

- **Real scale and real places** wherever something is known. Speed adapts to the surroundings.
- **Unbelievably rich.** Size is no factor, but nothing may make the first picture wait: load in steps, fine detail only when one is close.
- **Seamless.** Nothing may look pasted in: no visible squares, seams, popping, hard edges or sudden changes. Things fade in as they get close. One light, one style.
- What nobody has seen up close gets **a generated look that fits what is measured** (size, temperature, colour, mass), the same every time. The facts say in one quiet line that the look is generated (`made`). Nothing made up is presented as measured.
- WASD on a computer; drag, pinch and pan on a phone.

Our design is our own. Do not open, copy or imitate cosmoscope.space or its models; its owners do not allow that. Catalogues, NASA and ESA material and published science are the sources.

## Files and who owns them

| Part       | Files                                                                                                                                                                                                                     | Data and builder                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| foundation | `universe.js engine.js files.js core-files.js kept.js level.js pace.js memory.js space.js items.js layers.js glsl.js`, `js/astro/astro.js`, `sw.js`, `index.html`                                                         | –                                                                    |
| `stars`    | `layers/stars.js layers/constellations.js layers/clusters.js look/star.js`                                                                                                                                                | `data/universe/stars/`, `scripts/universe/stars.mjs`                 |
| `planets`  | `layers/planets.js look/surface.js look/air.js look/rings.js` (and more under `look/`)                                                                                                                                    | `data/universe/planets/`, `scripts/universe/planets.mjs`             |
| `small`    | `layers/rocks.js layers/comets.js layers/satellites.js layers/craft.js look/rock.js look/craft.js`                                                                                                                        | `data/universe/small/`, `scripts/universe/small.mjs`                 |
| `worlds`   | `layers/worlds.js layers/worlds-made.js layers/worlds-marks.js layers/blackholes.js look/world.js look/world-land.js look/world-style.js look/world-kind.js look/hole.js look/whirl.js look/orbit.js look/noise-block.js` | `data/universe/core/worlds-*.json.gz`, `scripts/universe/worlds.mjs` |
| `milkyway` | `layers/milkyway.js layers/nebulae.js layers/pulsars.js look/cloud.js`                                                                                                                                                    | `data/universe/milkyway/`, `scripts/universe/milkyway.mjs`           |
| `galaxies` | `layers/galaxies.js layers/web.js look/galaxy.js`                                                                                                                                                                         | `data/universe/galaxies/`, `scripts/universe/galaxies.mjs`           |
| `flight`   | `fly.js post.js layers/streaks.js`                                                                                                                                                                                        | –                                                                    |
| `hud`      | `hud.js hud/*.js css/universe.css`                                                                                                                                                                                        | –                                                                    |

Change only your own files. If you need something in another part, ask its owner with a message, or the lead for the foundation. A small part of your data that makes the first picture may go to `data/universe/core/<part>-….` (kept for use without a connection; all parts together at most 12 MB).

Each part also writes `docs/universe/<part>.md` (sources with licences and links, file formats, how to build the data again, what is measured and what is generated) and `tests/universe-<part>.test.mjs`.

## Places

`space.js`. Axes: **ecliptic and equinox J2000** for everything (`fromEq` turns star catalogues, `fromGal` galactic ones). A place is `{ a, p }`: an anchor (`{ id, at: [x, y, z] }` in parsecs from the Sun) and kilometres from it. Numbers in JavaScript hold 16 digits, which is not enough to count metres from the Sun at another star, so whatever belongs together shares one anchor: `U.anchor(id, at)` always gives the same anchor for the same id. The Sun's is `SOL`. The Milky Way's middle is at `CENTRE`.

`U.rel(place)` is the vector from the camera in km, exact when close. `U.put(object3d, place, 'near' | 'mid' | 'far')` positions an object. Never subtract large numbers in a shader: send positions relative to the camera, or relative to a chunk whose own offset from the camera is worked out in JavaScript.

## Three pictures over each other

The camera is always at the origin and only turns. All in light (linear), half floats; `post.js` adds the glow and turns light into screen colours. 1 is a sunlit white surface.

- `far`: megaparsecs. No depth; light is added.
- `mid`: parsecs. Stars, Milky Way, nebulae. No depth; a material may also darken what is behind it.
- `near`: kilometres, up to 1e15. Real depth on a logarithmic scale: a ShaderMaterial must include three's `logdepthbuf_pars_vertex`, `logdepthbuf_vertex`, `logdepthbuf_pars_fragment` and `logdepthbuf_fragment` (see `layers/planets.js`). `U.u.uBack` is the finished far and mid picture, for things that bend light.

Light that is only a point (stars, distant planets, galaxies, satellites) goes through `LAMP` and `SPOT` in `glsl.js`, so that everything fits together. Point and body must meet: when a body gets larger than a few pixels it fades in while its point fades out, with equal brightness.

## A layer

```js
export default {
  id: 'stars', name: 'Stars', on: true, // on: whether it is shown at first
  async make(U) {
    U.items.kind('star', 'Stars', 5); // a kind for the lists
    U.items.add([...]);
    return {
      near, mid, far,          // THREE.Object3D, those that are needed
      update(f) {},            // before every picture
      room(f) {},              // { km, item }: free space to the surface of the closest thing, for the speed. Cheap!
      labels(f, add) {},       // add(item, weight, rel): what may get a name now, at most about 80; rel: km from the camera, if known
      pick(dir, angle, f) {},  // the item under a direction (unit vector) within so many radians: { item, off, km } or null
    };
  },
};
```

`f`: `{ now, dt (s), t (ms), d (days, see ephem.js), w, h (drawn pixels), px (pixels in a radian), q, room }`. `update` must be cheap: no new arrays in the hot path, no more than about 1 ms for a layer on a computer. Heavy work goes into a worker or is spread over pictures. Return early when nothing of the layer can be seen.

`U.q` is the level of detail: `{ name: 'low' | 'medium' | 'high', phone, save, dpr, steps, seg, tex, lots, msaa }`, see `level.js`. Every layer must work well at all three; `medium` is a good phone. Load less for `lots < 1`. `save`: the person wants to save data.

`U.load('stars/bright.bin.gz', 'buffer', 'later')` reads a file under `data/universe/` (unpacks `.gz`; `'json'` as second argument parses). The third argument is its rank, see below. Add `?v=2` when a published file changes. No single file above 25 MB, and pieces of 0.2 to 4 MB are best. Resources from other addresses need `crossOrigin = 'anonymous'` and must fail quietly; without a connection the built-in data has to be enough.

**Points at extreme speed.** The field of lights right around the camera would be a different one in every picture and flicker. After `vec2 l = lamp(m);` write `l.y *= steady(d);` with `d`, the distance in parsecs. `LAMP` holds `steady` and declares `uStep` (the parsecs flown in one picture, set by the flight part): do not declare it again. The streaks take over from what fades.

**What `room` counts.** Only what one must slow down for: a surface that is close or chosen. Loose satellites and small rocks count only when they are chosen or closer than about 200 times their size. The item needs `at` and `r`: the camera is kept out of that ball and carried along when it moves. An item may also have `from` (direction from the thing to the camera for the best view, `[x, y, z]` or a function of `d`) and `up`. When `at` gives `null` while one is beside it (a satellite some weeks away from today, a probe after its end), one goes on with its `parent` and is told why; `lost` is a better sentence for that than the general one.

`U.sun` (`{ id, place, colour, lum, r }`) is the star that lights the surroundings. The `stars` part sets it to the closest one.

`U.wake(ms)` keeps the picture at full speed; call it while something fades. `U.stir(pixels a second)`: call it in `update` for what moves by itself for as long as it can be seen, see below. `U.on('choose' | 'arrive' | 'leave' | 'layer' | 'resize' | 'draw' | 'load' | 'complete', f)`.

## Sparing the line, the battery and the memory

- **Rank of a file** (`files.js`). `'now'`: the map of something that is looked at; it is asked for at once, catalogues that have just begun step back, and nothing else begins for as long as it is on its way. `'next'` (the default): what a layer needs to begin. `'later'`: what only adds to a picture that is there already; at most two at a time, only after the first picture and when nothing else is on its way. `'soon'`: the same, but before all of `'later'`: the surveys and the web when one is on the way out to them. `U.files.turn(() => snap('orbiting'))` puts something into this line that is fetched by others. While nobody looks nothing is fetched. `U.files.due > U.files.done` says that something is still coming.
- **Fetch what can be seen.** The web, the surveys of galaxies and the small asteroids come only when one flies out, chooses such a thing or searches for it. A layer that got more emits `more`. When names come after their layer, as those of the satellites do, it also calls `U.items.expect(promise)`: until then the search knows that its first row may not be the right one yet.
- **What comes first.** `FIRST` in `universe.js` names the layers of the first picture; the others follow three at a time.
- **`data/universe/core/`** is kept for use without a connection. `node scripts/universe/offline.mjs` writes `core-files.js` with a mark for each file, which becomes part of its address: a stored copy counts until the file changes. Run it after every change there and after adding a file to `js/universe/`; `tests/offline.test.mjs` checks it.
- **Pictures a second.** At full speed only while somebody flies, something fades or time runs fast. Otherwise 8, or as many as the quickest movement in sight needs (what is close and moves past is measured, `U.stir` tells the rest), and none while time is stopped. `U.u.uTime` stands still then too.
- **Sharpness** (`pace.js`). The rhythm of the screen is learned first; the picture becomes coarser only when it misses that rhythm, and sharp again as soon as it can. Where fewer pixels do not help, or not enough, it says so (`poor`).
- **Level** (`level.js`). Automatic begins at medium, or high on chips known to be strong; one picture is timed while nothing moves, and that or `poor` gives a level more or less. The result is remembered for this device and counts from the next opening; who is looking at jerky pictures gets a button to do it at once. After a level was too much, no higher one is tried for a week.
- **Memory** (`memory.js`). All that goes to the graphics chip is counted: `U.memory.now`, `most`, `tight`. Give back what has not been seen for `U.keep(ms)`: that is much shorter when memory is short. `const used = U.passing(ms, drop)` does it for one large thing: call `used()` in every picture that shows it. Do not keep a copy in the program of what is on the chip.
- **Closing.** The universe is closed 90 seconds (phone) or 15 minutes after one has left it, and built again at the same place; also when a phone takes the graphics chip away. So: listeners on `window` or `document` and workers end with `U.life.signal`; things that several parts of one universe share are made with `kept(U, key, make)`, and shapes or pictures that stay for the whole visit with `lasting(x)` (`kept.js`). Nothing at the top of a module may hold a `U`. No `get name()` in an object that is made for many things, like an item for each comet: Chrome holds on to the first of them and with it to its whole universe, so use a function (`view`) or fill the value in. Facts at the top of a module stay as they are: a layer that writes into them makes a copy first. The tests `universe-speed` (built again) and `universe-rest` (closed and left alone) look whether the old one is gone.

What it takes, measured in Chromium without a graphics chip, texts compressed on the way as on the real site (before these rules, the same places and the same script):

|                                                                                    | before                                       | now                                 |
| ---------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------- |
| Phone left at the Earth, all that came over the line                               | 53 MB                                        | 16 MB                               |
| First picture on a phone at 9 and at 1.6 Mbit/s                                    | 9.6 s and 45 s                               | 3.6 s and 14 s                      |
| Leaving after ten seconds                                                          | another 21 MB came                           | nothing                             |
| Basic files asked for again at the second opening                                  | 22 of 23                                     | none                                |
| Graphics memory in a tour of 19 places, phone                                      | 526 MB at its most                           | 264 MB, and 224 MB when it is quiet |
| The band of the Milky Way on a computer                                            | 179 MB                                       | 17 MB, 67 MB on a very wide screen  |
| Pictures a second when nobody touches anything, at the Earth and with time stopped | 30 and 30                                    | 4 to 8 and none                     |
| Search for the closest galaxy in a flight to M31, medium and high                  | 1.5 and 3.1 ms a picture, at worst 20 and 52 | 0.3 ms, at worst 2.6                |

The sizes that the Layers panel names (`SIZE` in `level.js`) are measured the same way: everything that comes until it is quiet at the Earth, and the galaxy surveys and the web on top.

## An item

Anything that can be named, found and flown to:

```js
{
  id: 'saturn',            // the ids of Astro where a thing exists there: sun, earth, moon, Io, '1 Ceres', craft ids, M31
  name: 'Saturn', also: ['NGC 224'], // names to find it by
  kind: 'planet', rank: 90, // rank 0 to 100: how notable, for names on screen and for the search
  at: d => place,          // where it is; null when nobody knows. d: days. May reuse one object
  r: 58232,                // radius in km (of a galaxy or nebula: half its size)
  view: 3e5,               // distance in km for a good look, when 4 r is not one; or a function that gives it
  parent: 'sun', colour: '#e8d8b0',
  within: 'ISS',           // only for what nobody needs as a hit of its own when that other thing is found too
  area: 'ball',            // only for what has no edge (a void, an arm): it keeps its ring and name while chosen. 'line': no ring, it has a line
  text: 'One or two plain sentences.',
  facts: d => [['Distance', '…']], // may be async
  made: 'The surface is generated from its size and temperature.',
  guess: true,              // the size (r) has not been measured: "Compare" says so
  links: [['NASA', 'https://…']],
}
```

**An id belongs to one thing in the whole universe.** Before you give one by hand, look whether another part has it: a supercluster with the id `Hyperion` once took the place of the moon Hyperion, which was gone from the search, the links and the list of Saturn's moons. The ids of Astro belong to the solar system. `add` keeps out another thing with an id that is taken and notes it in `U.items.doubles`; `tests/universe-search.test.mjs` goes through the ids of all parts and catalogues.

Large catalogues do not become objects: give `U.items.source({ find, kinds, list, named })`, see `items.js`. `named` (`{ n, of(i) -> names, rank(i), item(i) }`) is all the search needs: it compares every name in one way (`names.js`: "M31", "M 31" and "Messier 31" are the same, spaces, dashes and accents do not count), a whole catalogue number comes first, and the rest by `rank`. Names of stars can be shortened as astronomers do it ("VY CMa", "α Sco", "bet Ori", "51 Peg b": `longhand()`), and who has no Greek letters finds Omicron Ceti as "o Ceti" (`otherwise()`). Everyday names and questions ("pole star", "closest star") stand in the table at the end of `names.js`. `U.items.later(() => promise of a source, kinds)` is for names whose file is only fetched when somebody opens the search or the list of one of these kinds, such as the cities of the Earth; what is called exactly as typed does not wait for them. Until then `U.items.kinds()` says `soon` for such a kind, and the panel Places shows its row without a number. When the file does not come, `U.items.list()` fails, `U.items.missing()` names the kinds, the list waits for its button and the search says what is missing; nothing asks again by itself. `lies` of an item ("Illinois, United States") stands under its name in a list. `U.items.list(kind, from, n)` gives a list with the best known first, whoever its things come from. Ids of others: `star:<HIP number>` for a star in the Hipparcos catalogue, `gaia:<source id>` otherwise.

## Events of the calendar

"Watch in the Universe" in Astro's calendar is `watch.js`. `plan(e, d, at)` says for an event of `js/astro/events.js` or `comets.js`, or for `{ pass: 'name of an asteroid' }`, where to stand, when to begin and end, and how fast time runs (about half a minute for the whole event); it only calculates, so a test can check it. `watch(u, e, d, sync)` waits for what is needed, sets the time, flies there, lets time run and sets it back to its usual speed at the end, unless somebody has touched the clock meanwhile.

## Looks that others use

- `look/star.js` (stars): `starBody(U, { id, r, teff, seed, kind })` gives `{ group, update(f, place) }`, the glowing ball with its glare, for the near picture.
- `look/world.js` (worlds): `worldBody(U, { id, r, type, teq, seed, … })` gives `{ group, update(f, place, sun) }`, a generated planet or moon.
- `look/rock.js` (small): `rockBody(U, { id, r, seed, colour })`, the same for a lump of rock.
- `look/air.js` (planets): `airShell(U, { r, height, colour, … })`, an atmosphere around a ball.

Write these first, even in a simple form, and save them at once, so that others can build on them.

## Size

The repository keeps every version of every file for ever: on 1 January 2027 it held 480 MB, of which 290 MB were the files of that day. GitHub asks to stay under 1 GB, and what has once been added cannot be taken out again without rewriting the history, which nobody should do here. So from that day on **a new version of a large file (200 KB and more in `data/` or `assets/`) stays outside of Git**:

- `node scripts/large.mjs put data/universe/planets/moon.jpg` uploads the file to the release "large-files" of this repository, writes it into `scripts/large.json` and takes it out of Git. Commit that. It needs GitHub's program `gh`, signed in as somebody who may write here. Older versions stay in the release, because older code asks for them; on the page of the release they can be deleted for good.
- Claude's sessions may read releases but not fill them; GitHub's answer is "not permitted for this session type". There `put` changes nothing, lays the files ready under their right names and says what the owner does in the browser: open the page of the release, drag the files in, press the button. After that the same command finds them there and takes them out of Git. So in a session: do it before the file is committed, and give the owner the files.
- `node scripts/large.mjs get` fetches what is kept outside. The workflows do it before every test and before publishing, and `npm test` fetches what is not there at all. On your own computer, run it once after you have copied the repository. A version that lies only on your computer is put aside, not lost.
- `node scripts/large.mjs keep` lets a new version into Git after all: `git add` the file, run this, and commit both together. There is room for 25 MB of such versions, all together and for ever, counted as Git keeps them (packed, as in the size that GitHub names): a picture takes all of its size, a list about a quarter. When the room is used up, two ways are left: `put`, or the version before (`git checkout COMMIT -- FILE`), which costs nothing.
- `tests/size.test.mjs` fails as long as nobody has decided about a new version, and nothing is published until then. `node scripts/large.mjs` says what waits for a decision.

Apart from that:

- Make pictures and catalogues anew only when they get visibly better, all of them in one go, and look at them in a folder outside the repository first. Commit only the last version.
- A script must give the same bytes for the same input (`gzipSync(…, { level: 9 })`, in Python `gzip.compress(…, 9, mtime=0)`, no dates inside). Then Git keeps a file that did not change only once.
- Cut large things into files that change independently, one body or one shell at a time, so that a small correction does not add 20 MB.
- What changes by itself (news, orbits, prices) is fetched when the site is published and does not belong into the repository. The copies in `data/` are only the start for a new copy of the site.
- `tests/size.test.mjs` fails when a file or a folder grows past what is allowed there, and `.github/scripts/size.sh` warns the owner in an issue at 800 MB for the site and 700 MB for the repository.

## Rules

- Plain, short English in everything a person reads: `ly` is "light years", no jargon without a word of explanation. Same for comments: say why, not what. Look at the code around you and write like it.
- `npx prettier --write` your files and `npx eslint` before you save. No new packages, nothing from a CDN. The page's rules (CSP in `index.html`) allow pictures and data from any https address but scripts only from here.
- Only sources whose licence allows private, non-commercial use; name each in your `.md`. Never send names, addresses or this site's address to a source; the user agent is `Mozilla/5.0` at most. Be gentle: one request at a time to one server, and keep what you downloaded.
- Colours of the frame are carbon and amethyst (tokens in `css/app.css`). Space itself is black with true colours.
- Tests must pass on a slow machine without a graphics chip, in Chromium, Firefox and WebKit: wait for a state, never for a fixed time, and finish within 40 s.
- Not finished until you have looked at your own pictures, close up and from far, at `high` and `medium`, on a computer and on a phone size, and nothing jars.
