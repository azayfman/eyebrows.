# The frame of the universe

Everything that lies over the picture: names, search, lists, facts, the line at the bottom, layers, tours, the welcome card, and how all of it stands on a phone. `js/universe/hud.js` puts it together, the pieces are in `js/universe/hud/`, the looks in `css/universe.css`.

The picture comes first. The bars fade after 5 seconds without input, open panels turn pale after 30. Never while a control has the focus, the mouse is over it or the first card is open, and the name of the chosen thing stays.

| File                                            | What it does                                                                  |
| ----------------------------------------------- | ----------------------------------------------------------------------------- |
| `hud.js`                                        | the shared object `H`, clicks and keys, stepping back                         |
| `labels.js`                                     | names in the picture, the ring around the chosen thing, the arrow at the edge |
| `find.js`, `pick.js`                            | the search; what a click hits                                                 |
| `facts.js`, `sheet.js`                          | the facts panel; the sheet it becomes on a phone                              |
| `photos.js`, `famous.js`, `compare.js`          | its tabs "Photos" (the famous pictures and who made them) and "Compare"       |
| `side.js`, `lists.js`, `layers.js`              | the panel on the left: places, tours, layers, and on a phone the time         |
| `kinds.js`                                      | the lists in groups, from the Earth outwards, and which words lead to a list  |
| `line.js`, `words.js`                           | where one is, the speed, the scale, the ladder; distances in words            |
| `tours.js`, `stops.js`                          | the trips; what is said at each stop                                          |
| `intro.js`, `touch.js`, `sound.js`, `coming.js` | the first card; stick, round buttons, full screen; the hum; the loading line  |
| `credits.js`                                    | whose data it is, one line for each group; shown on the card for flying (`?`) |

## What a layer gives

- `labels(f, add)`: calls `add(item, weight, rel)` for what may be named. `weight` is 0 to 100: 100 must be named, 60 matters, 20 is nice to have. `rel` (km from the camera) saves work if the layer has it. It is called about five times a second, so a layer offers its best few dozen, not everything. At most a few names of one kind show at a time (`MOST` in `labels.js`).
- `pick(dir, angle, f)`: `{ item, off, km }` or null, `off` in radians to the edge of the thing, 0 on it. `pick.js` weighs what all layers answer: small things win over the large one behind them, and nothing is chosen through a ball.
- Orbits: draw them only while `U.show.orbits !== false`. The event `layer` with the id `orbits` tells of a change.
- The kind `constellation` is written in wide pale capitals without a mark, right on its place.
- An item with `text`, `facts` (list or function, also async), `made`, `links` fills the facts panel. All parts may be missing.

Which names are left out: what is behind a ball; what would lie on a panel, on the frame or on another name; clusters and clouds that are lost in their galaxy; and while something large fills a good part of the picture, faint names (weight below 55) of things far behind it.

The chosen nebula, galaxy, cluster or black hole, and Saturn with its rings, has its outline for itself (`frame()` in `labels.js`): a name whose thing or whose letters would lie in it is left out unless it belongs there, which means that it is a part of it, holds it, or stands within one and a half times its radius in space. Names that are only a number in a catalogue ("Sharpless 54") are left out of the whole picture then. For a black hole the outline is that of its bright gas, three tenths of `view`.

The ring and the name of the chosen thing fade when it takes up 12 to 25 % of the height: then the panel names it. When the chosen thing is lost in something a thousand times larger (the Sun in the Milky Way), the larger one is named first and the ring turns quiet.

## The search

Everyday words live in `names.js`: `EVERYDAY` gives a thing more names ("north star"), `ANSWERS` answers a question with a sentence and a few things ("wormhole", "biggest star"), `WHY` are the words that say why something was found. Words for a whole group ("moons", "black holes") lead to its list through `kinds.js`. An item with `within: id` (a part of the space station) is left out of the hits when that other thing is found as well. When little or nothing is found, the closest spellings are offered, and the lists.

The list is made from the names that are there, and once more whenever a layer arrives (`layer`, `more`, `complete`), because the galaxies come before the nebulae and "M1" would stay the Sombrero Galaxy (M104). A row that was marked by hand stays marked, and nothing moves while one is pointing at a row or pressing it. The last line says that parts are still loading. Enter goes to the first row, but waits for the remaining parts (`H.loading()`) unless a name fits wholly and the thing is so well known (rank 80) that it shares it with nothing in another part. It waits for the names of towns too, but only for 2.5 seconds when nothing more than the beginning of a name was typed.

## Tours

`STOPS` in `stops.js`: `{ id, name, text, stops: [[ids or names, sentences, more]] }`. The first id or name that exists is used, so a stop can be written before its layer is there. While something is still loading the tour waits; what is missing is skipped. `more.with` draws an outline of another thing beside it in the right size. With less motion a tour goes on only when asked.

Whoever begins to fly during a stop pauses the tour. The card stands at the left so that the thing itself stays free; the outline for comparing stands at the right, or in front of the thing where there is no room.

## Where one is

`where()` in `words.js` writes the line at the bottom. First comes the chosen cloud, cluster or galaxy if one is in it or close to it, then the closest thing with a surface, then the Sun, then the Milky Way. The distance is to the surface for balls, to the middle for everything without one. Black holes also count from the middle, because their size changes with the way to them. `the()` puts the article in front of names that need one.

Lengths come from `js/astro/lengths.js`, which Astro uses too: `say(km)` for a distance in words, never in AU, `told(rows)` for facts, where the kilometres stand beside every AU, `round(km)` for the scale, `local(text)` for sentences. All of them follow the choice of kilometres or miles in the settings; the event `hb:units` tells of a change. Layers go on writing kilometres and AU, the frame turns them.

## Where one was

`H.before()` goes back to where the last flight began (the button Back, `B`, Backspace, and a round button on a phone). What was chosen there is chosen again, or else what one was at: `note()` and `settle()` in `fly.js` keep apart what was chosen at a place and what was only chosen for the flight away from it.

Every 2.5 seconds, and when the page is left, `universe.js` writes the chosen thing (or what one is at, when nothing is chosen) and, when the clock does not show now, the moment into the address: `#/astro/universe/1P%2FHalley/2061-07-28T12:00Z` (`js/astro/address.js`; times are world time). It replaces the address, so the Back button of the browser still leaves the universe. The mark `universe` in `history.state` tells an address that was written here from a link that somebody followed: the first leads back to exactly the same picture (`universe.last`), the second flies to the thing.

## On a phone

Back, Home and the clock are round buttons above the sheet, and above the words in the line at the bottom, however many lines those take (`--words`, measured in `line.js`). The clock opens Astro's own controls in a panel: `universe()` gets them as `time(box)` from `astro.js`, which takes them back when the universe is left. Held sideways, the picture takes the whole screen by itself until somebody leaves that once (`universe.wide`).

## What is kept in the browser

`astro.saved` (shared with the rest of Astro), and under `universe.`: `show` (layers), `level`, `folded` (facts panel), `visited`, `recent` (searches), `called` (names of saved things, so that they can be listed before their catalogue has come), `met` (the card was seen), `steady` (level horizon), `stick`, `last` (where one was), `wide` (sideways the whole screen).

## Keys

`/` or Ctrl+K search, `F` or Enter flies to what is chosen, `B` or Backspace goes back to where one was, Home back to the Earth, `?` the card, Escape closes one thing at a time: card, panel, tour, facts, choice, full screen. The keys for flying belong to `fly.js`.

## Photos

Things that Astro knows show the same photos as there (NASA image library). Other things in the far sky show the piece of sky around them from the CDS sky surveys, through `skyPicture()` in `js/astro/pictures.js`. Nothing is loaded before the photos are opened.

About seventy things that Hubble and Webb made famous show those pictures first. Which ones is a list by hand in `scripts/universe/famous.mjs`; the line of credit is read out of each picture file, and both are written into `famous.js`. ESA gives the pictures free under CC BY 4.0 as long as the whole line of credit stands with them, so it must never be cut. To add one, put its number from esahubble.org or esawebb.org into the list and run the script. A picture that does not load leaves no hole.

## Compare

After a flight every ball fills the same part of the picture. The tab "Compare" draws a star beside the Sun, and beside the Earth too when it is a white dwarf, and for giants the orbit of the Earth as a dashed ring; a planet or a moon stands beside the Earth, a large one beside Jupiter as well. One scale for all in a drawing (`plan()` in `compare.js`), and the same in words, which a screen reader gets too.

## Tests

`universe-hud` (the frame as a whole), `universe-ways` (back, addresses, the next visit, lengths), `universe-frame` (names in the picture of something else, the welcome, a phone upright and sideways), `universe-search` (names and answers). `tests/universe-page.mjs` opens the universe for them with only the layers that a test needs.
