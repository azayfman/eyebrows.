// What the universe is made of, in the order in which it is loaded: what one sees first comes first (see bring() in universe.js).
// Each file holds { id, name, make(U) }, see docs/universe.md. A layer that cannot be loaded is left out; the rest works on.
export const LAYERS = [
  ['stars', () => import('./layers/stars.js')],
  ['planets', () => import('./layers/planets.js')],
  ['milkyway', () => import('./layers/milkyway.js')],
  ['galaxies', () => import('./layers/galaxies.js')],
  ['constellations', () => import('./layers/constellations.js')],
  ['craft', () => import('./layers/craft.js')],
  ['satellites', () => import('./layers/satellites.js')],
  ['rocks', () => import('./layers/rocks.js')],
  ['comets', () => import('./layers/comets.js')],
  ['clusters', () => import('./layers/clusters.js')],
  ['nebulae', () => import('./layers/nebulae.js')],
  ['pulsars', () => import('./layers/pulsars.js')],
  ['blackholes', () => import('./layers/blackholes.js')],
  ['worlds', () => import('./layers/worlds.js')],
  ['web', () => import('./layers/web.js')],
  ['streaks', () => import('./layers/streaks.js')],
];
