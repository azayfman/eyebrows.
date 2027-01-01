// Keeps the movement smooth: fewer pixels on a device that cannot keep up, and all of them again as soon as it can.
//
// No device shows pictures faster than its screen asks for them: 60 a second on most, 120 on some, 30 on a phone that saves power. So the
// rhythm of the screen is learned first, from a few beats in which nothing is drawn, and "slow" means slower than that rhythm.
//
// Fewer pixels do not help everybody. Where the time goes into something else, or where even the fewest are too many, only a lower level of
// detail does (see level.js), and this tells when that is so.
const STEP = 0.85, // one step coarser
  LEAST = 0.5,
  MANY = 40, // so many pictures are looked at together
  FEW = 7, // or so many, when together they take longer than
  LONG = 4000,
  SLOW = 28; // milliseconds for a picture, on most screens

/** Whether pictures that take so long stay slow however few pixels there are, even if nothing but the pixels took the time. */
export const hopeless = (ms, sharp, slow = SLOW) => ms * (LEAST / sharp) ** 2 > slow;

export function makePace() {
  let sharp = 1,
    beat = 0, // milliseconds between two beats of the screen, 0 as long as nobody knows
    known = -1e9, // when that was learned
    counting = null, // the beats without a picture that are being counted
    gaps = [],
    sum = 0, // of the gaps
    was = 0, // the beat before
    drew = false, // whether a picture was drawn then
    before = null, // { sharp, mid } from before the picture was made coarser: did it help?
    hold = 0, // not coarser again before this time
    pause = 20e3,
    trial = 0, // the sharpness to go back to when one step up turns out to be too much
    wait = 5000,
    next = 0, // no step up before this time
    poor = 0; // signs that only a lower level will do. Three are enough, and one smooth stretch wipes them out

  function judge(t) {
    const l = gaps.sort((a, b) => a - b),
      mid = l[l.length >> 1],
      most = Math.max(SLOW, beat * 1.6);
    forget();
    if (mid <= most) {
      before = null;
      poor = 0;
      if (trial) {
        trial = 0;
        wait = 5000;
      }
      // 95 of 100 pictures keep the rhythm: one step up, to see whether it still does
      if (sharp < 1 && t >= next && l[Math.floor(l.length * 0.95) - 1] <= Math.max(beat, 1000 / 60) * 1.3) {
        trial = sharp;
        sharp = Math.min(1, sharp / STEP);
      }
      return;
    }
    if (trial) {
      sharp = trial;
      trial = 0;
      next = t + wait;
      wait = Math.min(wait * 2, 240e3);
      return;
    }
    // before anything becomes coarser the rhythm must be known, and not from long ago
    if (t - known > 60e3) return void (counting = []);
    if (hopeless(mid, sharp, most)) poor += 2;
    if (t < hold) return;
    before ||= { sharp, mid };
    if (sharp <= before.sharp * STEP * STEP * 1.01) {
      if (mid > before.mid * 0.87) {
        // far fewer pixels and no quicker: they are not what takes the time, so they may all come back. A lower level helps, where it jerks
        poor += mid > most * 2.4 ? 3 : mid > most * 1.5 ? 2 : 0;
        sharp = before.sharp;
        before = null;
        hold = t + pause;
        pause = Math.min(pause * 2, 240e3);
        return;
      }
      before = { sharp, mid };
      pause = 20e3;
    }
    if (sharp === LEAST) poor++;
    // where it is far too slow, small steps would take a minute
    sharp = mid > most * 4 ? LEAST : Math.max(LEAST, sharp * STEP);
  }
  function forget() {
    gaps = [];
    sum = 0;
  }
  return {
    get sharp() {
      return sharp;
    },
    /** Whether a few beats are being counted. No picture may be drawn meanwhile. */
    get counting() {
      return !!counting;
    },
    /** The device is too slow, and fewer pixels are no remedy. */
    get poor() {
      return poor > 2;
    },
    beat: () => beat,
    /** What was slow up to now had another reason and says nothing about the device. */
    excuse: () => (poor = 0),
    /** Nobody looks for a while. The time until the next picture says nothing. */
    rest() {
      drew = false;
      forget();
    },
    /**
     * Called at each beat of the screen. drawn: a picture is drawn now. full: at each beat, as long as something moves.
     * judged: false while there is other work, such as unpacking files, that says nothing about the pictures.
     */
    tick(t, drawn, full, judged = true) {
      const gap = t - was;
      was = t;
      if (counting) {
        counting.push(gap);
        if (counting.length < 8) return;
        // The first ones may still wait for the last picture, and a busy device lets some beats pass: the quick ones show the rhythm. No
        // screen is slower than 20 a second
        beat = Math.min(50, counting.slice(3).sort((a, b) => a - b)[1]);
        known = t;
        counting = null;
        this.rest();
        return;
      }
      if (drawn && drew && full && judged) {
        gaps.push(gap);
        sum += gap;
        if (beat && gap < beat * 0.8) beat = Math.max(4, beat * 0.97); // it was not the rhythm after all
        // a single long pause among them does not count, as the one in the middle is taken
        if (gaps.length === MANY || (sum > LONG && gaps.length >= FEW)) judge(t);
      } else if (!judged) forget();
      drew = drawn && full;
    },
  };
}
