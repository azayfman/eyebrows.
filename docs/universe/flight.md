# Flight: controls and reasons

Files: `js/universe/fly.js` (input, speed, camera), `js/universe/route.js` (the way of a flight, only numbers), `js/universe/layers/streaks.js` (dust and lines of light), `js/universe/post.js` (what happens to the finished picture). No data and no sources: everything here is made by the code. Test: `tests/universe-flight.test.mjs`.

## Controls

| Computer             |                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------- |
| W A S D              | forward, left, back, right, as seen in the picture                                           |
| Q, E                 | down, up                                                                                     |
| arrow keys           | look around                                                                                  |
| Z, C                 | tilt to the left, to the right                                                               |
| Shift, Space         | much faster, brake                                                                           |
| wheel                | closer and further towards the pointer; while a flying key is held it sets the speed instead |
| + and −              | closer, further                                                                              |
| drag                 | turns the thing that is close around, otherwise one's own head                               |
| right button, drag   | always one's own head                                                                        |
| middle button, Shift | drag sideways                                                                                |
| free look            | `U.fly.free(true)`: the mouse looks around without a button, Escape ends it                  |

| Phone, tablet            |                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------ |
| one finger               | turns the thing that is close around, otherwise one's own head                       |
| two fingers apart        | closer, along the point between the fingers; together: further away                  |
| two fingers side by side | sideways; near the ground up and down tilts the view to the horizon, as on maps      |
| twist                    | rolls the picture                                                                    |
| double tap               | flies to a thing, or closer where there is none (`U.fly.nearer(x, y)`, from the hud) |
| joystick                 | `U.fly.stick(x, y)`, y forward                                                       |

Game controller: left stick flies, right stick looks, right trigger or A faster, left trigger or B brakes, shoulder buttons down and up, cross left and right tilts.

Why it is so:

- Keys go by their place on the keyboard (`e.code`), so they lie under the same fingers on every layout. They are ignored in fields, lists, dialogs and together with Ctrl, Alt or the command key. **Ctrl does not brake**, because Ctrl and W would close the browser's tab; Space does.
- A wheel that only changed the speed would do nothing one can see while one stands still, so then it moves closer, as people expect.
- What a drag turns is decided when it begins and stays so until its glide has ended. Around a planet the ground stays under the finger; from far away a drag across the picture is a bit more than half a turn.
- Left and right turns about what is up (north of the solar system's plane, or straight up from the ground when one is low above a planet, or whatever the person rolled to). Close to straight up or down it follows the picture instead, so nothing spins there.

## Speed

`f.room.km` is the free space to the closest surface. The speed is a share of it for each second, on a logarithmic scale: about once the free space a second, slowly rising to twice, times 3.6 with Shift, times `U.fly.gear` (1/64 to 64, set with the wheel).

- **Towards something** (the closest thing or the chosen one lies ahead) that is all, so the free space shrinks evenly and one glides down to the ground without hitting it. The camera never gets closer than 0.2 percent of the radius, 3 km at most; the height of the ground comes from the layer (`room`), not only from the radius.
- **Into the open** there is an extra factor that grows while the key is held. The Earth is left at a natural pace, the planets go by after five or six seconds, the nearest stars after about eight, other galaxies after about thirteen (quicker with Shift). Among the stars the speed grows only half as fast, or one would be out of the galaxy before one has seen it.
- The logarithm of the speed changes only so quickly upwards, but gives way at once when something comes close. So nothing jerks when the closest thing changes from one to another.
- One is carried along by what is close (`ride`), fully, so one stays beside a moon also when a month passes each second. A change from one companion to the next takes 0.7 s. Beside a satellite or a low moon the camera also turns with the orbit, so the planet stays below.

- **The edge** is 1.5e11 parsecs from the Sun. The ball of the oldest light (1.4e10) can be seen from well outside; there is nothing beyond.

`U.speed` is `{ kms, c, text }` and counts as a number (km a second).

## Flights to things

`U.fly.to(item, { far, from, up })`, the same as `U.goTo(id)`, gives a promise: true on arrival, false when a key, a drag or another flight took over. `U.fly.back()` returns to where one was, up to 40 flights back, and chooses what belonged to that place again: what was chosen there, or else what one was at (`note()`), never what one has just left, although a press or the search has chosen that before the flight began. A flight that only changes the goal of another one leaves no place behind, and a way back that is broken off can be taken again. Events: `leave`, `arrive`.

- **Time.** The speed grows with the distance from the start, stays the same for a while, and shrinks with the distance to the goal. The time for that can be written down exactly (`timing` in route.js), so a flight takes 3 to 9 seconds whether it is a thousand kilometres or a billion light years. The last quarter is a slow glide.
- **Way.** Near the start and near the goal it turns around their middle at a growing or shrinking distance, so it can never lead through them, even to the far side. A planet close to a goal (the Earth for a satellite) is gone around in the same way, and the Sun gets a wide berth. The change from going around the planet to going around the satellite is made in directions as seen from the satellite, not along a straight line between the two ways: that line can lead right past the satellite, and the picture would whip around. All parts follow things that move and end exactly at the goal.
- **Exactness.** The place is counted from the start in the first half and from the goal in the second (see "Places" in universe.md). Where the two meet, in the middle of the emptiness, a rounding error of some thousand kilometres after a billion light years cannot be seen. The camera's anchor may change at any time for the same reason.
- **View at the end.** The lit side, turned by up to 45 degrees towards where one comes from, so that light and shade show the shape; a little from above; for something low above a planet from outside, with the planet behind it. An item can say it better with `from` and `up`, which `U.jump` and links use as well. `still: true` is for things that only look right from one place: a constellation is seen from 3 AU in front of the Sun, on every screen. On narrow screens the distance is larger so that things fit.
- **The head** (`heads` in fly.js) never turns and rolls faster than 2.3 radians a second, both together. How it turns is worked out when the flight begins, and from its end: there the goal is in the middle and stands upright, and from that picture backwards the look follows the goal. To keep the picture upright at every moment does not work: a goal often passes straight above or below on the way (the Moon on one day in three), what is upright turns around within a moment there, and the picture would be whirled around, or come there tilted. So it only rolls along gently, and what is missing at the start is turned and rolled in one go. On the way the goal may be a little off the middle, at the end it never is. When time runs fast a goal can be quicker than the head; then the head comes after it when one has arrived. A flight that is broken off leaves the picture as it is at that moment, and within some seconds it gets upright by itself.
- **Less motion.** With `prefers-reduced-motion` the new place appears through the old picture within half a second, and there are no lines of light.

## Lines of light

`uWarp` goes from 0 at about 25 times the speed of light to 1 at about a million times, and only when one really rushes: when the surroundings change within a second or two. A slow turn around a galaxy is far beyond the speed of light too, but shows no lines. `uFlow` is the direction in the picture.

1. **The picture itself** (`rush` in post.js). The bright points are taken out of it and drawn out along the way that things move in the picture, in three moves, each ten times as far as the one before. That is as good as a thousand samples for each pixel at the price of thirty, so no steps can be seen. Only the innermost core of a star is drawn out, or bright ones would become bars. What is left (the Milky Way, faint stars) is drawn out at a quarter of the size and gets darker. So the stars that one sees turn into lines themselves, in their own colours, thin towards the point one flies to.
2. **The lights around** (`layers/streaks.js`). Some thousand lines in a box around the camera that repeats without end. When a flight begins, two in five of them take the places and colours of the brightest stars that can be seen at that moment (`lights()` of the stars layer); the rest are spread evenly, so that no side stays empty between the galaxies. They move as fast as the eye can follow, not at the real speed. Lines right beside the way are left out, or they would be bars across the picture. Only a few lines are thick, and all taper towards their end.
3. Lights ahead turn a little bluer and those behind redder, as at real high speed. The view widens by 9 degrees.

A line gets finer as it gets shorter, and below some 60 pixels the star itself comes back and the line fades. So at the end of a flight the lines draw back into points and no dashes are left. The shaders for all this are built in the background soon after the tab opens (`U.post.warm`), so the first fast flight does not stop for them.

Below that speed there is only a very fine dust that shows the movement.

What rushes past would be another picture each time and flicker; `uStep` lets it fade (see universe.md). Measured at 30 pictures a second, the brightness of the whole picture changes by less than one percent from one picture to the next on flights to planets and stars. Flying into the Milky Way from another galaxy there is one soft swell, with steps of up to five percent; nothing flashes repeatedly.

## Light on the screen

- **The eye.** One pixel remembers how wide the pupil is: 1.3 under a starry sky, about 1.2 beside a sunlit planet, down to 0.25 next to a sun, up to 2.8 in the dark between the galaxies. That last step is only taken outside of galaxies: inside, a dark corner stays as dark as the sky at the Sun, or the faint glow of the Milky Way would become a grey haze. It closes within half a second and opens within one and a half. It keeps the time of the flight (`f.dt`), not that of the clock. After a jump it is right at once (`U.post.settle()`); a test that draws only some pictures has to call that too.
- **The curve.** Dark parts sink a little so that black stays black, the middle is left alone, and what is brighter than a screen can show bends softly from 0.6 on. The three colours move together, so nothing changes its hue; only strong glare goes to white. A noise of one step hides the steps between dark tones.
- **Glow** comes from what is brighter than about half of a sunlit white surface. Single bright pixels count less, or small stars would make it flicker.
- `U.post.through(ms)` lets the new picture appear through the old one.
