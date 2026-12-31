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
| foundation | `universe.js engine.js space.js items.js layers.js glsl.js`, `js/astro/astro.js`, `sw.js`, `index.html`                                                                                                                   | –                                                                    |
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

`U.q` is the level of detail: `{ name: 'low' | 'medium' | 'high', phone, dpr, steps, seg, tex, lots, msaa }`. Every layer must work well at all three; `medium` is a good phone. Load less for `lots < 1`.

`U.load('stars/bright.bin.gz')` reads a file under `data/universe/` (unpacks `.gz`; `'json'` as second argument parses). Add `?v=2` when a published file changes. No single file above 25 MB, and pieces of 0.2 to 4 MB are best. Resources from other addresses need `crossOrigin = 'anonymous'` and must fail quietly; without a connection the built-in data has to be enough.

**Points at extreme speed.** The field of lights right around the camera would be a different one in every picture and flicker. After `vec2 l = lamp(m);` write `l.y *= steady(d);` with `d`, the distance in parsecs. `LAMP` holds `steady` and declares `uStep` (the parsecs flown in one picture, set by the flight part): do not declare it again. The streaks take over from what fades.

**What `room` counts.** Only what one must slow down for: a surface that is close or chosen. Loose satellites and small rocks count only when they are chosen or closer than about 200 times their size. The item needs `at` and `r`: the camera is kept out of that ball and carried along when it moves. An item may also have `from` (direction from the thing to the camera for the best view, `[x, y, z]` or a function of `d`) and `up`.

`U.sun` (`{ id, place, colour, lum, r }`) is the star that lights the surroundings. The `stars` part sets it to the closest one.

`U.wake(ms)` keeps the picture at full speed; call it while something fades. `U.on('choose' | 'arrive' | 'leave' | 'layer' | 'resize' | 'draw' | 'load' | 'complete', f)`.

## An item

Anything that can be named, found and flown to:

```js
{
  id: 'saturn',            // the ids of Astro where a thing exists there: sun, earth, moon, Io, '1 Ceres', craft ids, M31
  name: 'Saturn', also: ['NGC 224'], // names to find it by
  kind: 'planet', rank: 90, // rank 0 to 100: how notable, for names on screen and for the search
  at: d => place,          // where it is; null when nobody knows. d: days. May reuse one object
  r: 58232,                // radius in km (of a galaxy or nebula: half its size)
  view: 3e5,               // distance in km for a good look, when 4 r is not one
  parent: 'sun', colour: '#e8d8b0',
  text: 'One or two plain sentences.',
  facts: d => [['Distance', '…']], // may be async
  made: 'The surface is generated from its size and temperature.',
  links: [['NASA', 'https://…']],
}
```

Large catalogues do not become objects: give `U.items.source({ find, kinds, list, named })`, see `items.js`. `named` (`{ n, of(i) -> names, rank(i), item(i) }`) is all the search needs: it compares every name in one way (`names.js`: "M31", "M 31" and "Messier 31" are the same, spaces, dashes and accents do not count), a whole catalogue number comes first, and the rest by `rank`. Everyday names and questions ("pole star", "closest star") stand in the table at the end of `names.js`. `U.items.later(() => promise of a source)` is for names whose file is only fetched when somebody opens the search, such as the cities of the Earth; what is called exactly as typed does not wait for them. Ids of others: `star:<HIP number>` for a star in the Hipparcos catalogue, `gaia:<source id>` otherwise.

## Looks that others use

- `look/star.js` (stars): `starBody(U, { id, r, teff, seed, kind })` gives `{ group, update(f, place) }`, the glowing ball with its glare, for the near picture.
- `look/world.js` (worlds): `worldBody(U, { id, r, type, teq, seed, … })` gives `{ group, update(f, place, sun) }`, a generated planet or moon.
- `look/rock.js` (small): `rockBody(U, { id, r, seed, colour })`, the same for a lump of rock.
- `look/air.js` (planets): `airShell(U, { r, height, colour, … })`, an atmosphere around a ball.

Write these first, even in a simple form, and save them at once, so that others can build on them.

## Size

The repository keeps every version of every file for ever: on 31 December 2026 it held 440 MB, of which 280 MB were the files of that day. GitHub asks to stay under 1 GB, and what has once been added cannot be taken out again without rewriting the history, which nobody should do here. So:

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
