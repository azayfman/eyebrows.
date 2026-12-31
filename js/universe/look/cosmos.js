// How far, how long ago: a flat universe with the numbers of the Planck satellite (2018).
export const H0 = 67.66, // km a second for each megaparsec
  MATTER = 0.3111;
const LIGHT = 9.14e-5, // share of light and neutrinos, which counts only very early
  N = 3000,
  TOP = Math.log(1201),
  dist = new Float64Array(N + 1),
  time = new Float64Array(N + 1),
  zs = i => Math.expm1((i / N) * TOP);
{
  const E = z => Math.sqrt(LIGHT * (1 + z) ** 4 + MATTER * (1 + z) ** 3 + 1 - MATTER - LIGHT);
  for (let i = 1; i <= N; i++) {
    const a = zs(i - 1),
      b = zs(i),
      m = (a + b) / 2,
      w = (b - a) / 6;
    dist[i] = dist[i - 1] + (299792.458 / H0) * w * (1 / E(a) + 4 / E(m) + 1 / E(b));
    time[i] = time[i - 1] + (977.792 / H0) * w * (1 / E(a) / (1 + a) + 4 / E(m) / (1 + m) + 1 / E(b) / (1 + b));
  }
}
const at = (t, z) => {
  const x = Math.min(N - 1e-6, (Math.log1p(Math.max(0, z)) / TOP) * N),
    i = Math.floor(x),
    a = zs(i),
    b = zs(i + 1);
  return t[i] + ((t[i + 1] - t[i]) * (Math.max(0, z) - a)) / (b - a);
};
/** Distance today in megaparsecs of what is seen with a redshift. */
export const comoving = z => at(dist, z);
/** How long its light has travelled, in billion years. */
export const travel = z => at(time, z);
/** The redshift with which something is seen that is so many megaparsecs away today. */
export function redshift(d) {
  let a = 0,
    b = 1200;
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2;
    if (comoving(m) < d) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
