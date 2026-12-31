// Finds the asteroids around the camera among half a million, away from the picture so that nothing stutters.
import { GM, kepler, unpack } from './rockdata.js';

const files = new Map();
onmessage = ({ data }) => {
  if (data.file) {
    const f = unpack(data.buffer);
    // closest and furthest distance from the Sun, to leave most of them out at once
    f.near = f.a.map((a, i) => a * (1 - f.e[i]));
    f.far = f.a.map((a, i) => a * (1 + f.e[i]));
    files.set(data.file, f);
    return;
  }
  const { cam, d, n, reach } = data,
    [cx, cy, cz] = cam,
    R = Math.hypot(cx, cy, cz);
  let limit = reach, // AU
    found = [];
  for (const [file, f] of files) {
    const dt = d - f.epoch;
    for (let i = 0; i < f.n; i++) {
      if (f.near[i] > R + limit || f.far[i] < R - limit) continue;
      const a = f.a[i],
        e = f.e[i],
        E = kepler(f.m[i] + Math.sqrt(GM / (a * a * a)) * dt, e),
        x = a * (Math.cos(E) - e),
        y = a * Math.sqrt(1 - e * e) * Math.sin(E),
        j = 3 * i,
        z = f.p[j + 2] * x + f.q[j + 2] * y - cz;
      if (z > limit || z < -limit) continue;
      const u = f.p[j] * x + f.q[j] * y - cx,
        v = f.p[j + 1] * x + f.q[j + 1] * y - cy,
        s = Math.sqrt(u * u + v * v + z * z);
      if (s > limit) continue;
      found.push([s, file, i]);
      if (found.length > 4 * n) {
        found = found.sort((a, b) => a[0] - b[0]).slice(0, n);
        limit = found[n - 1][0];
      }
    }
  }
  found.sort((a, b) => a[0] - b[0]);
  const full = found.length > n;
  if (full) found.length = n;
  postMessage({ cam, d, reach: full ? found[n - 1][0] : limit, found: found.map(x => [x[1], x[2]]) });
};
