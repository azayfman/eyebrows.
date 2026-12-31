// The way of a flight from one place to another, however far apart they are and however they move meanwhile.
// It leaves at a natural pace, crosses the emptiness fast, comes in slowly, and goes around what stands in the way.
// Only numbers here, no picture, so that tests can follow a whole flight in a moment. See docs/universe/flight.md.
import { between, length, place } from './space.js';

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const unit = (v, other = [0, 0, 1]) => {
  const n = length(v);
  return n > 0 && n < Infinity ? [v[0] / n, v[1] / n, v[2] / n] : other;
};
/** 0 below a, 1 above b, and a soft way between. */
export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** Any direction at a right angle to a unit vector, upwards when there is a choice. */
const side = u => unit(plus([0, 0, 1], u, -u[2]), [1, 0, 0]);

/**
 * How time and way belong together. way: km from start to end. a, b: free space at the start and at the end in km.
 * The speed grows with the distance from the start, stays the same for a while, and shrinks with the distance to the end, so a flight
 * of a thousand km and one of a billion light years look alike. Gives { T: seconds, at(t): [share done, share left] },
 * both exact near their own end, where the other one has no digits left.
 */
export function timing(way, a, b) {
  const L = Math.max(way, 1e-9),
    e1 = Math.log1p(L / a),
    e2 = Math.log1p(L / b),
    t1 = Math.min(2.6, 0.5 + 0.24 * e1),
    t2 = Math.min(2.9, 0.65 + 0.26 * e2),
    t3 = Math.min(1.5, 0.045 * (e1 + e2)),
    all = t1 + t2 + t3,
    on = 0.13, // the share of the time for getting going, and for the last glide
    off = 0.27,
    T = all / (1 - (on + off) / 2),
    ramp = z => z * z * z - (z * z * z * z) / 2, // the integral of a soft step
    ease = u => {
      const s = u < on ? on * ramp(u / on) : u > 1 - off ? 1 - on / 2 - off / 2 - off * ramp((1 - u) / off) : u - on / 2;
      return s / (1 - (on + off) / 2);
    },
    whole = L + a + b,
    // along w, which counts how often the distance from the start has grown, and to the end has shrunk, by the factor e
    w0 = Math.log(a / (L + b)),
    w1 = Math.log((L + a) / b),
    time = w => {
      const x = whole / (1 + Math.exp(-w)) - a,
        y = whole / (1 + Math.exp(w));
      return (
        (Math.log(Math.max(x + a, a) / a) / e1) * t1 + (Math.log((L + b) / Math.max(y, b)) / e2) * t2 + (Math.max(0, x) / L) * t3
      );
    };
  return {
    T,
    at(t) {
      const u = t / T;
      if (!(u > 0)) return [0, 1];
      if (u >= 1) return [1, 0];
      const to = ease(u) * all;
      let lo = w0,
        hi = w1;
      for (let i = 0; i < 52; i++) {
        const m = (lo + hi) / 2;
        if (time(m) < to) lo = m;
        else hi = m;
      }
      const w = (lo + hi) / 2,
        x = Math.max(0, whole / (1 + Math.exp(-w)) - a) / L,
        y = Math.max(0, whole / (1 + Math.exp(w)) - b) / L;
      return x < 0.5 ? [x, 1 - x] : [1 - y, y];
    },
  };
}

/**
 * How much of a turn is done after a share X of the way from near (km from the middle) to far. The turn is spread over the time in which
 * the distance grows a hundredfold: any quicker, and what one looks at would whip through the picture.
 */
function swing(X, near, far) {
  const scale = near / 2,
    z = Math.log1p((X * far) / scale) / Math.min(5, Math.log1p(far / scale));
  return z < 1 ? 1 - (1 - z) ** 1.5 : 1;
}
/**
 * Around a middle c, from s to e: the distance goes evenly from one to the other and the direction turns where one is close,
 * so the way never comes nearer to c than its closer end. Everything is counted from o.
 */
function around(o, c, s, e, X, Y) {
  const from = between(c, s),
    to = between(c, e),
    r0 = length(from) || 1e-9,
    r1 = length(to) || 1e-9,
    r = X < 0.5 ? r0 + (r1 - r0) * X : r1 - (r1 - r0) * Y,
    u = unit(from),
    v = unit(to),
    cos = Math.min(1, Math.max(-1, dot(u, v))),
    across = plus(plus(v, u, -cos), side(u), 1e-7), // exactly behind: go over the top
    turn = Math.atan2(length(plus(v, u, -cos)), cos),
    k = r0 < r1 ? swing(X, r0, r1) : 1 - swing(Y, r1, r0),
    w = unit(across),
    A = Math.cos(turn * k) * r,
    B = Math.sin(turn * k) * r,
    m = between(o, c);
  return [m[0] + u[0] * A + w[0] * B, m[1] + u[1] * A + w[1] * B, m[2] + u[2] * A + w[2] * B];
}

/** Between two places p and q as seen from c: turns from one direction to the other, or what stands at c would whip through the picture. */
function swap(c, p, q, k) {
  const a = plus(p, c, -1),
    b = plus(q, c, -1),
    ra = length(a) || 1e-9,
    rb = length(b) || 1e-9,
    u = unit(a),
    v = unit(b),
    cos = Math.min(1, Math.max(-1, dot(u, v))),
    across = plus(plus(v, u, -cos), side(u), 1e-7),
    turn = Math.atan2(length(plus(v, u, -cos)), cos) * k,
    r = ra * (rb / ra) ** k;
  return plus(plus(c, u, Math.cos(turn) * r), unit(across), Math.sin(turn) * r);
}

/**
 * start, end: functions of the day that give the places of the camera at both ends.
 * mids: what one goes around, in order from start to end: { at(d), r, up: index of what it belongs to } with
 *   how: 'x' when the next one takes over with the distance from the start, 'y' with the distance to the end, 'm' halfway.
 * walls: things that may stand between: { at(d), r, keep: km from the middle }.
 */
export function route({ d, start, end, mids = [], walls = [], a, b }) {
  const s0 = start(d),
    e0 = end(d),
    way = length(between(s0, e0)),
    clock = timing(way, Math.max(a, 1e-4), Math.max(b, 1e-4));
  return {
    T: clock.T,
    way,
    a,
    b,
    /** The place at t seconds, on day d. X: share of the way behind, Y: share ahead. */
    at(t, d) {
      const [X, Y] = clock.at(t),
        s = start(d),
        e = end(d);
      // both ends are exact: counted from the start in the first half, from the end in the second
      if (X === 0) return { at: place(s.a, s.p.slice()), X, Y };
      if (Y === 0) return { at: place(e.a, e.p.slice()), X, Y };
      const o = X < 0.5 ? s : e,
        D = between(s, e),
        L = length(D);
      let p = X < 0.5 ? D.map(v => v * X) : D.map(v => -v * Y);
      let now = null;
      mids.forEach((m, i) => {
        const c = m.at(d);
        if (!c) return;
        let k = 1,
          hub = null; // the smaller of the two, when the change happens close to it
        if (i) {
          const was = mids[i - 1],
            wc = was.at(d) || c,
            gap = Math.max(length(between(wc, c)) - Math.max(was.r, m.r), 1e-6),
            slow = z => smooth(Math.log(0.01), Math.log(0.8), Math.log(z / gap)); // closer than the gap nothing else is in the way
          hub = was.how === 'x' ? wc : was.how === 'y' ? c : null;
          k = was.how === 'x' ? slow(X * L) : was.how === 'y' ? 1 - slow(Y * L) : smooth(0.12, 0.88, X);
        }
        if (k === 0) return;
        const q = around(o, c, s, e, X, Y);
        now = !now || k === 1 ? q : hub ? swap(between(o, hub), now, q, k) : mix(now, q, k);
      });
      if (now) p = now;
      for (const w of walls) {
        const c = w.at(d);
        if (!c) continue;
        const m = between(s, c),
          n = unit(D),
          along = dot(m, n);
        if (along < 0 || along > L) continue;
        const miss = plus(
            n.map(v => v * along),
            m,
            -1,
          ),
          far = length(miss);
        if (far > w.keep) continue;
        // passes it on the side where one is already, and a little above
        const way = unit(plus(miss, side(n), w.keep * 0.25)),
          x = X * L,
          y = Y * L,
          K = w.keep * 2,
          off = (x - along) / K,
          push = (w.keep - far) * 1.2 * (1 / (1 + off * off)) * ((x * x) / (x * x + K * K)) * ((y * y) / (y * y + K * K));
        p = plus(p, way, push * 1.3);
      }
      return { at: place(o.a, plus(o.p, p)), X, Y };
    },
  };
}
