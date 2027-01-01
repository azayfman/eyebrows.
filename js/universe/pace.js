// Keeps the movement smooth: fewer pixels on a device that cannot keep up, and all of them again as soon as it can.
//
// No device shows pictures faster than its screen asks for them: 60 a second on most, 120 on some, 30 on a phone that saves power. So the
// rhythm of the screen is learned first, from a few beats in which nothing is drawn, and "slow" means slower than that rhythm.
const STEP = 0.85, // one step coarser
  LEAST = 0.5,
  MANY = 40; // so many pictures are looked at together

export function makePace() {
  let sharp = 1,
    beat = 0, // milliseconds between two beats of the screen, 0 as long as nobody knows
    known = -1e9, // when that was learned
    counting = null, // the beats without a picture that are being counted
    gaps = [],
    was = 0, // the beat before
    drew = false, // whether a picture was drawn then
    before = null, // { sharp, mid } from before the picture was made coarser: did it help?
    hold = 0, // not coarser again before this time
    pause = 20e3,
    trial = 0, // the sharpness to go back to when one step up turns out to be too much
    wait = 5000,
    next = 0, // no step up before this time
    poor = 0;
  const middle = l => [...l].sort((a, b) => a - b)[l.length >> 1];

  function judge(t) {
    const l = gaps.sort((a, b) => a - b),
      mid = l[MANY >> 1],
      slow = mid > Math.max(28, beat * 1.6);
    gaps = [];
    if (!slow) {
      before = null;
      poor = 0;
      if (trial) {
        trial = 0;
        wait = 5000;
      }
      // 95 of 100 pictures keep the rhythm: one step up, to see whether it still does
      if (sharp < 1 && t >= next && l[Math.floor(MANY * 0.95) - 1] <= Math.max(beat, 1000 / 60) * 1.3) {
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
    if (t < hold) return;
    before ||= { sharp, mid };
    if (sharp <= before.sharp * STEP * STEP * 1.01) {
      if (mid > before.mid * 0.87) {
        // a third fewer lines and no quicker: it is not the number of pixels that takes the time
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
    sharp = Math.max(LEAST, sharp * STEP);
  }
  return {
    get sharp() {
      return sharp;
    },
    /** Whether a few beats are being counted. No picture may be drawn meanwhile. */
    get counting() {
      return !!counting;
    },
    /** The device is too slow even with the fewest pixels. */
    get poor() {
      return poor > 2;
    },
    beat: () => beat,
    /**
     * Called at each beat of the screen. drawn: a picture is drawn now. full: at each beat, as long as something moves.
     * judged: false while there is other work, such as unpacking files, that says nothing about the pictures.
     */
    tick(t, drawn, full, judged = true) {
      const gap = t - was;
      was = t;
      if (counting) {
        // the first ones may still wait for the last picture
        if (gap < 400) counting.push(gap);
        if (counting.length < 8) return;
        beat = middle(counting.slice(3));
        known = t;
        counting = null;
        gaps = [];
        drew = false;
        return;
      }
      if (drawn && drew && full && judged && gap < 400) {
        gaps.push(gap);
        if (beat && gap < beat * 0.8) beat = Math.max(4, beat * 0.97); // it was not the rhythm after all
        if (gaps.length === MANY) judge(t);
      } else if (!judged) gaps = [];
      drew = drawn && full;
    },
  };
}
