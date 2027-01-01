// A quiet, generated hum that rises with the speed. Off until someone asks for it.
export function makeSound(U) {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  let a = null;
  function build() {
    const c = new Ctx(),
      out = c.createGain(),
      low = c.createBiquadFilter(),
      tones = [55, 55.4, 82.4].map((f, i) => {
        const o = c.createOscillator(),
          g = c.createGain();
        o.type = i === 2 ? 'sine' : 'triangle';
        o.frequency.value = f;
        g.gain.value = [0.5, 0.45, 0.22][i];
        o.connect(g).connect(low);
        o.start();
        return [o, f];
      }),
      // soft noise, like air
      n = c.createBufferSource(),
      b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate),
      d = b.getChannelData(0),
      band = c.createBiquadFilter(),
      air = c.createGain();
    let last = 0;
    for (let i = 0; i < d.length; i++) d[i] = last = last * 0.985 + (Math.random() * 2 - 1) * 0.06;
    // the end runs into the beginning, so that the loop is not heard
    for (let i = 0; i < 4000; i++) d[d.length - 1 - i] = d[d.length - 1 - i] * (i / 4000) + d[4000 - i] * (1 - i / 4000);
    n.buffer = b;
    n.loop = true;
    band.type = 'bandpass';
    band.frequency.value = 260;
    band.Q.value = 0.6;
    air.gain.value = 0;
    n.connect(band).connect(air).connect(low);
    n.start();
    low.type = 'lowpass';
    low.frequency.value = 180;
    out.gain.value = 0;
    low.connect(out).connect(c.destination);
    return { c, out, low, tones, band, air };
  }
  U.on('draw', f => {
    if (!a?.on || f.now - a.t < 120) return;
    a.t = f.now;
    // each step of ten in speed sounds like the same step
    const v = Math.min(1, Math.max(0, Math.log10(Math.max(1e-3, +U.speed || 0)) + 1) / 21),
      now = a.c.currentTime;
    a.out.gain.setTargetAtTime(0.05 + v * 0.07, now, 0.5);
    a.low.frequency.setTargetAtTime(150 + v * 900, now, 0.6);
    a.band.frequency.setTargetAtTime(200 + v * 1500, now, 0.6);
    a.air.gain.setTargetAtTime(v * 0.9, now, 0.5);
    for (const [o, base] of a.tones) o.frequency.setTargetAtTime(base * (1 + v * 0.5), now, 0.8);
  });
  U.life.signal.addEventListener('abort', () => a?.c.close());
  return {
    ok: !!Ctx,
    play(yes) {
      if (yes && !a) a = { ...build(), t: 0 };
      if (!a) return;
      a.on = yes;
      if (yes) a.c.resume();
      else {
        a.out.gain.setTargetAtTime(0, a.c.currentTime, 0.15);
        setTimeout(() => a.on || a.c.suspend(), 700);
      }
    },
    /** The tab was left or opened again. */
    pause(yes) {
      if (!a?.on) return;
      yes ? a.c.suspend() : a.c.resume();
    },
  };
}
