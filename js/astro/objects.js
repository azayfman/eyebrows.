// Everything that can be selected in Astro: what it is called, where it is on a day, and how exact that is.
import { snap } from '../core/net.js';
import { day, fold, num } from '../core/dom.js';
import { craftAt, hostOn, how, known as placed, outside } from './craft.js';
import { brightOn, brightness, cometAt, closest, needs, readComets } from './comets.js';
import * as E from './ephem.js';

/** The files prepared by scripts/build-data.mjs. A missing one leaves its list empty and its reason in failed; the rest works on. */
export const D = {
  craft: [],
  rocks: { orbits: [], near: [], moons: null },
  sky: { stars: [], lines: [], names: [], messier: [] },
  comets: [],
  launches: [],
  stations: [],
  passes: null, // js/astro/passes.js, once the stations are there
  failed: {},
  ready: {},
};
export const FILES = {
  sky: 'The list of stars',
  craft: 'The spacecraft',
  asteroids: 'The asteroids',
  comets: 'The comets',
  launches: 'The list of rocket launches',
  sats: 'The space stations',
};
let stars = new Map(),
  comets = new Map(),
  famous = {}; // front of the name -> [rank, text, more names], from the universe
export async function load(id) {
  delete D.failed[id];
  try {
    if (id === 'comets') return await loadComets();
    const [f, passes] = await Promise.all([snap(id), id === 'sats' && import('./passes.js')]);
    if (id === 'craft') D.craft = f.data;
    else if (id === 'asteroids') D.rocks = f.data;
    else if (id === 'launches') D.launches = f.data;
    else if (id === 'sats') {
      D.passes = passes;
      D.stations = passes.readStations(f.data);
    } else {
      // brightest first, with the direction worked out once
      D.sky = { ...f.data, stars: [...f.data.stars].sort((a, b) => a[2] - b[2]) };
      D.sky.messier = D.sky.messier.map(m => m.map((x, i) => (i === 2 ? x.replace('´', "'") : x)));
      D.sky.dirs = D.sky.stars.map(s => E.dir(s[0], s[1]));
      D.sky.nameDirs = D.sky.names.map(n => E.dir(n[2], n[3]));
      D.sky.paths = D.sky.lines.flatMap(l => l.g.map(s => s.map(p => E.dir(p[0], p[1]))));
      stars = new Map();
      D.sky.stars.forEach((s, i) => {
        if (!s[4]) return;
        stars.set('star:' + s[6], i);
        if (!stars.has('star:' + s[4])) stars.set('star:' + s[4], i); // how older versions of the page saved a star
      });
    }
    D.ready[id] = { updated: f.updated, asOf: f.asOf, note: f.note, late: f.late, source: f.source };
  } catch (e) {
    D.failed[id] = e.message;
  }
  return !D.failed[id];
}
/** The list of comets belongs to the universe. It is one packed file. */
async function loadComets() {
  const [r, texts] = await Promise.all([
    fetch(new URL('../../data/universe/small/comets.json.gz', import.meta.url)),
    import('../universe/small/comets.js').catch(() => ({ COMETS: {} })), // only their texts
  ]);
  if (!r.ok) throw new Error(`The file could not be read (${r.status}).`);
  const f = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
  famous = texts.COMETS;
  D.comets = readComets(f);
  comets = new Map(D.comets.map(c => [c.id, c]));
  D.ready.comets = {
    updated: f.made,
    source: 'JPL and the Minor Planet Center',
    note: 'Nobody can foretell the brightness of a comet well. It is often one or two magnitudes off.',
  };
  return true;
}
const known = id => famous[id.match(/^(\d+[PDI]\/)/)?.[1] || id.split(' (')[0]];
/** What is told about a comet, and its other names. */
export const cometText = id => known(id)?.[1] || '';
export const cometNames = id => [...(known(id)?.[2] || []), comets.get(id)?.also].filter(Boolean).join(' ');
/** The comets that people ask for, the best known first. */
export const famousComets = () => D.comets.filter(c => known(c.id)?.[0] >= 36).sort((a, b) => known(b.id)[0] - known(a.id)[0]);
let lights = { key: '' };
/** The comets that can be seen with a small telescope on this day, the brightest first: [comet, magnitude]. */
export function brightComets(d) {
  const key = Math.floor(d * 2) + '/' + D.comets.length;
  if (lights.key !== key) lights = { key, l: brightOn(D.comets, d, 10.5) };
  return lights.l;
}
/** How bright a planet is as seen from the Earth, in words. */
export function planetLight(id, d) {
  const m = E.bright(id, d);
  return `Magnitude ${m.toFixed(1).replace('-', '−')}, ${m < -1.5 ? 'brighter than every star' : m < 1.3 ? 'like the brightest stars' : m < 13 ? needs(m) : 'only for large telescopes'}`;
}
/** "Magnitude about 8, to be seen with binoculars", or '' for one that nobody has measured. */
export function cometLight(id, d) {
  const c = comets.get(id),
    v = c?.M1 != null && where(id, d),
    m = v ? brightness(c, d, v) : null;
  return m == null ? '' : `Magnitude about ${m.toFixed(0)}, ${m < 13 ? needs(m) : 'only for large telescopes'}`;
}
/** The closest point to the Sun of the visit that this day belongs to: { t, q, exact }. */
export const cometVisit = (id, d) => comets.has(id) && closest(comets.get(id), d);

export const KIND = {
  gc: 'Globular cluster',
  oc: 'Open cluster',
  pn: 'Planetary nebula',
  snr: 'Supernova remnant',
  en: 'Glowing gas cloud',
  bn: 'Bright nebula',
  sfr: 'Star-forming cloud',
  rn: 'Reflection nebula',
  s: 'Spiral galaxy',
  e: 'Elliptical galaxy',
  s0: 'Lens-shaped galaxy',
  i: 'Irregular galaxy',
  sd: 'Dwarf galaxy',
  pos: 'Star pattern',
};
// name, other name, right ascension, declination, width of a good picture (degrees), what it is
export const EXTRA = [
  [
    'Milky Way centre',
    'Sagittarius A*',
    266.417,
    -29.008,
    1.2,
    'The black hole at the centre of our galaxy, hidden behind dust.',
  ],
  ['Large Magellanic Cloud', '', 80.894, -69.756, 7, 'A small galaxy beside our own.'],
  ['Small Magellanic Cloud', '', 13.187, -72.829, 4, 'A small galaxy beside our own.'],
  ['Centaurus A', 'NGC 5128', 201.365, -43.019, 0.5, 'A galaxy with a dark lane of dust across it.'],
  ['Carina Nebula', 'NGC 3372', 161.265, -59.866, 2, 'A cloud where very heavy stars are forming.'],
  ['Horsehead Nebula', 'Barnard 33', 85.246, -2.458, 0.4, 'A pillar of dark dust in Orion.'],
  ['Helix Nebula', 'NGC 7293', 337.411, -20.837, 0.5, 'The outer layers of a dying star.'],
  ['Omega Centauri', 'NGC 5139', 201.697, -47.48, 0.8, 'The largest star cluster around our galaxy.'],
  ['Rosette Nebula', 'NGC 2237', 97.98, 4.95, 2, 'Gas lit by the young stars in its middle.'],
  ['Veil Nebula', 'NGC 6960', 312.75, 30.72, 2.5, 'The remains of a star that exploded thousands of years ago.'],
  ['Sculptor Galaxy', 'NGC 253', 11.888, -25.288, 0.5, 'A dusty spiral galaxy seen almost from the side.'],
  ['Double Cluster', 'NGC 869 and 884', 34.75, 57.13, 1.4, 'Two young star clusters side by side.'],
  ['Needle Galaxy', 'NGC 4565', 189.087, 25.988, 0.35, 'A spiral galaxy seen exactly from the side.'],
  ['Antennae Galaxies', 'NGC 4038 and 4039', 180.47, -18.88, 0.25, 'Two galaxies colliding.'],
];
const DWARF = ['1 ', '136108 ', '136199 ', '136472 '],
  CLASS = {
    MBA: 'Asteroid in the main belt',
    IMB: 'Asteroid in the inner main belt',
    OMB: 'Asteroid in the outer main belt',
    MCA: 'Asteroid that crosses the path of Mars',
    TJN: 'Asteroid that shares the orbit of Jupiter',
    CEN: 'Icy body between the giant planets',
    TNO: 'Icy body beyond Neptune',
    HTC: 'Comet',
    JFC: 'Comet',
    ETc: 'Comet',
    JFc: 'Comet',
  };
export const rockKind = o =>
  DWARF.some(d => o[0].startsWith(d)) ? 'Dwarf planet' : CLASS[o[11]] || "Asteroid that comes near the Earth's path";

/** What an id stands for: { type, x } with type sun, planet, moon, sat (moon of a planet), craft, rock, comet, station, star, messier or extra. */
export function find(id) {
  if (!id) return null;
  const b = E.byId(id);
  if (b) return { type: id === 'sun' || id === 'moon' ? id : 'planet', x: b };
  const at = (type, x) => x && { type, x };
  return (
    at(
      'sat',
      E.MOONS.find(m => m[0] === id),
    ) ||
    at(
      'craft',
      D.craft.find(c => c.id === id),
    ) ||
    (stars.has(id) && { type: 'star', x: D.sky.stars[stars.get(id)] }) ||
    at(
      'messier',
      D.sky.messier.find(m => m[0] === id),
    ) ||
    at(
      'extra',
      EXTRA.find(x => x[0] === id),
    ) ||
    at(
      'rock',
      D.rocks.orbits.find(o => o[0] === id),
    ) ||
    at('comet', comets.get(id)) ||
    at(
      'station',
      D.stations.find(s => s.id === id),
    ) ||
    null
  );
}
export function nameOf(id) {
  const o = find(id);
  if (!o) return String(id).replace(/^star:/, 'Star ');
  if (o.x.n) return o.x.n;
  return o.type === 'star' ? o.x[4] : o.type === 'messier' ? o.x[2] || o.x[0] : o.type === 'comet' ? o.x.id : o.x[0];
}
/** Without the part in brackets: "1 Ceres", but "(2010 BT56)" stays as it is. */
export const shortName = id => (find(id)?.type === 'station' ? find(id).x.short : nameOf(id).replace(/^([^(].*?) \(.*$/, '$1'));
/** The asteroid with this number ("16"), or the comet ("67P"). */
/**
 * How large an asteroid of the list of close passes is: measured, or the range that its brightness allows. The same light can come from a
 * bright small one or a dark large one; most send back between 5% and 25% of it.
 */
export function sizeOf([name, , , , H]) {
  const km = D.rocks.orbits.find(o => o[0] === name)?.[9],
    write = x => (x < 1 ? `${round2(x * 1000)} m` : `${round2(x)} km`);
  if (km) return `about ${write(km)} wide`;
  if (!Number.isFinite(H)) return 'size not known';
  const [a, b] = [0.25, 0.05].map(p => (1329 / Math.sqrt(p)) * 10 ** (-H / 5));
  return b < 1 ? `${round2(a * 1000)} to ${write(b)}` : a < 1 ? `${write(a)} to ${write(b)}` : `${round2(a)} to ${write(b)}`;
}
const round2 = x => num(+x.toPrecision(2));
const byNumber = n => D.rocks.orbits.find(o => o[0].startsWith(n + ' ') || o[0].startsWith(n + '/')),
  /** The id of the body at which a craft is on a day, or at which its path ends. */
  hostOf = (c, d) => {
    const to = hostOn(c, d);
    return to && (E.byId(to) ? to : byNumber(to)?.[0]);
  };
/** Position from the Sun in AU, or null when nobody knows it for that day. */
export function where(id, d) {
  const o = find(id);
  if (!o) return null;
  const { type, x } = o;
  if (type === 'sun') return [0, 0, 0];
  if (type === 'planet') return E.helio(x, d);
  if (type === 'moon') return E.earthAt(d).map((v, i) => v + E.moonVec(d)[i]);
  if (type === 'sat') return E.helio(E.byId(x[1]), d).map((v, i) => v + E.satellite(x, d)[i]);
  if (type === 'rock') return E.follow(x[12], d);
  if (type === 'comet') return cometAt(x, d);
  if (type === 'station') {
    const v = D.passes.stationAt(x, d);
    return v && E.earthAt(d).map((e, i) => e + v[i]);
  }
  if (type !== 'craft') return null;
  return craftAt(x, d, (n, d) => {
    const o = byNumber(n);
    return o ? E.follow(o[12], d) : null;
  });
}
/** Why there is no position on this day, or how a position outside the known path was made. '' when all is normal. */
export function about(id, d) {
  const o = find(id);
  if (o?.type === 'station') {
    const { epoch } = o.x,
      far = D.passes.GOOD;
    return Math.abs(d - epoch) > far
      ? `Its orbit is only known from ${day(E.time(epoch - far))} to ${day(E.time(epoch + far))}`
      : '';
  }
  if (o?.type !== 'craft') return '';
  const host = hostOf(o.x, d);
  return outside(o.x, d, host && ({ moon: 'the Moon', earth: 'the Earth' }[host] || shortName(host)));
}
/** The limits stated here are measured in tests/astro-numbers.test.mjs. */
export function exact(id, d) {
  const o = find(id),
    y = 2000 + d / 365.25;
  if (!o || o.type === 'sun') return '';
  if (o.type === 'planet')
    return o.x.id === 'pluto'
      ? y > 1800 && y < 2200
        ? "Within 0.15° of JPL's position"
        : 'Up to 3° off this far from today'
      : "Within 0.01° of JPL's position";
  if (o.type === 'moon') return "Within 0.01° of JPL's position";
  if (o.type === 'sat')
    return y > 2006 && y < 2047 ? `On its orbit within ${o.x[7]}° of JPL's position` : 'Rough: only checked from 2006 to 2047';
  if (o.type === 'craft') {
    const w = how(o.x, d);
    return w === 'orbit'
      ? 'The size and the tilt of its orbit are measured. Where it is on it is an estimate'
      : w === 'path' && d >= o.x.p[0][0]
        ? o.x.by
          ? "Within 100 km of JPL's path"
          : "Mostly within 5,000 km of JPL's path, up to 50,000 km close to a planet"
        : where(id, d)
          ? 'An estimate'
          : '';
  }
  if (o.type === 'rock') {
    const p = o.x[12];
    return d >= p[0][0] && d <= p.at(-1)[0]
      ? // those that craft have been to, or that come very close, follow JPL's own path
        p[0][0] < -3000
        ? "Within 2,000 km of JPL's path"
        : "Mostly within 0.001 AU (150,000 km) of JPL's path. For comets, and after a close pass of the Earth, up to 0.01 AU"
      : `An estimate: the pull of the planets is only followed from ${new Date(E.time(p[0][0])).getFullYear()} to ${new Date(E.time(p.at(-1)[0])).getFullYear()}`;
  }
  if (o.type === 'comet') {
    const { t, exact } = closest(o.x, d),
      // the orbits of comets that can be seen now are those of these months
      fresh = o.x.row[13] && !o.x.laps;
    return (fresh ? Math.abs(d - o.x.made) < 500 : exact && Math.abs(d - t) < 1500)
      ? "Mostly within 0.02 AU (3 million km) of JPL's path"
      : 'An estimate: the pull of the planets on its path is left out this far from its visit to the Sun';
  }
  if (o.type === 'station') {
    const days = Math.round(Math.abs(d - o.x.epoch));
    return `Worked out from its orbit of ${day(E.time(o.x.epoch))}. ${days < 3 ? 'Good to a few kilometres' : 'It can be some seconds to a minute early or late'}`;
  }
  return Math.abs(y - 2000) > 300 ? 'Rough: how the star itself moves over centuries is left out' : '';
}
/** Seen from the centre of the Earth: { v, far } on the equator of 2000. far: v is only a direction. null for the Earth itself. */
export function seen(id, d) {
  const o = find(id);
  if (!o || id === 'earth') return null;
  if (o.type === 'star') return { v: E.dir(o.x[0], o.x[1]), far: true };
  if (o.type === 'messier') return { v: E.dir(o.x[6], o.x[7]), far: true };
  if (o.type === 'extra') return { v: E.dir(o.x[2], o.x[3]), far: true };
  if (o.type === 'sun' || o.type === 'moon' || o.type === 'planet') return { v: E.toEq(E.fromEarth(id, d)) };
  const v = where(id, d);
  if (!v) return null;
  const e = E.earthAt(d);
  return { v: E.toEq(v.map((c, i) => c - e[i])) };
}
/** Right ascension and declination of things that stay in place. */
export const fixed = o => (o.type === 'messier' ? [o.x[6], o.x[7]] : o.type === 'extra' ? [o.x[2], o.x[3]] : [o.x[0], o.x[1]]);
/** The planet, Moon or asteroid that a craft is close to, as text, and how far its ground is, if that is known on this day. */
export function company(c, d) {
  const v = where(c.id, d);
  if (!v) return '';
  const list = [...E.PLANETS.map(p => p.id), 'moon', !E.byId(hostOn(c, d)) && hostOf(c, d)].filter(Boolean),
    [id, far] = list.map(id => [id, Math.hypot(...where(id, d).map((x, i) => x - v[i])) * E.AU]).sort((a, b) => a[1] - b[1])[0],
    high = far - (find(id).x.r || 0),
    w = how(c, d);
  if (far > 1.5e7) return '';
  return (
    shortName(id) +
    (w === 'there' || (w === 'orbit' && !placed(c, d)) || high <= 0 ? '' : `, about ${num(+high.toPrecision(2))} km away`)
  );
}
/** A name for JPL's own pages: "433", "2010 BT56", "1P" or "C/2026 O1". */
export const jplName = id =>
  id.match(/^\((.+)\)$/)?.[1] || id.match(/^(\d+[PI])\//)?.[1] || id.match(/^[CPA]\/\w+ \w+/)?.[0] || id.split(' ')[0];
/** How known moons are counted, with the day of the list. */
export function moonCount(p) {
  const m = D.rocks.moons;
  if (p.id === 'mercury' || p.id === 'venus' || p.id === 'earth') return String(p.moons);
  return m?.[p.id] ? `${m[p.id]} (JPL's list, ${day(m.asOf)})` : `${p.moons} (as of December 2026)`;
}
export const matches = (words, ...text) => {
  const t = fold(text.join(' '));
  return fold(words)
    .split(/\s+/)
    .every(w => t.includes(w));
};
