// Power plants of 100 MW and more: OpenStreetMap as it is now, filled up from the World Resources Institute's list of 2021.
import { placed, plain, r, table, unscramble } from './helpers.mjs';

/** "1,200 MW", "1 200 MW", "1.2 GW" to megawatts. */
export function megawatts(text) {
  const m = String(text ?? '').match(/([\d][\d\s.,]*)\s*(MW|GW|kW)/i);
  if (!m) return null;
  let s = m[1].replace(/\s/g, '');
  s = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  const n = +s * { mw: 1, gw: 1000, kw: 0.001 }[m[2].toLowerCase()];
  return Number.isFinite(n) ? n : null;
}
const KNOWN = ['Biomass', 'Coal', 'Gas', 'Geothermal', 'Hydro', 'Nuclear', 'Oil', 'Oil shale', 'Petroleum coke', 'Solar'].concat([
    'Storage',
    'Waste',
    'Waste heat',
    'Wave and Tidal',
    'Wind',
  ]),
  FUEL = {
    '': 'Not recorded',
    battery: 'Storage',
    biofuel: 'Biomass',
    biogas: 'Biomass',
    'coal gas': 'Gas',
    diesel: 'Oil',
    gasoline: 'Oil',
    lignite: 'Coal',
    'natural gas': 'Gas',
    petcoke: 'Petroleum coke',
    tidal: 'Wave and Tidal',
    wave: 'Wave and Tidal',
    wood: 'Biomass',
  };
/** "coal;gas" to "Coal": the first one counts. What is not a known kind becomes "Other". */
export function fuelName(source) {
  const s = (source || '').split(';')[0].replace(/_/g, ' ').trim().toLowerCase();
  return FUEL[s] || KNOWN.find(k => k.toLowerCase() === s) || 'Other';
}
// Larger ones do not exist. They are typing mistakes, mostly kilowatts called megawatts.
const LARGEST = { Solar: 6000, Wind: 10000, Storage: 5000 };
const latin = s => /\p{Script=Latin}/u.test(s || '');
const best = (t, k) => (latin(t[k]) ? t[k] : t[k + ':en'] || t[k] || '');
/** One element of OpenStreetMap to { name, la, lo, mw, fuel, owner }, or null. */
export function fromOSM(e) {
  const t = e.tags || {},
    la = r(e.lat ?? e.center?.lat),
    lo = r(e.lon ?? e.center?.lon),
    mw = megawatts(t['plant:output:electricity']),
    fuel = fuelName(t['plant:source']);
  if (!placed(la, lo) || !(mw >= 100) || mw > (LARGEST[fuel] || 25000)) return null;
  return {
    name: best(t, 'name') || 'Power plant',
    la,
    lo,
    mw: Math.round(mw),
    fuel,
    owner: best(t, 'operator'),
  };
}
export function fromWRI(x) {
  const la = r(x.latitude),
    lo = r(x.longitude),
    mw = r(x.capacity_mw, 0);
  if (!placed(la, lo) || !(mw >= 100)) return null;
  const tidy = s => unscramble(plain(s)).replace(/\\+/g, '');
  return { name: tidy(x.name), la, lo, mw, fuel: fuelName(x.primary_fuel), owner: tidy(x.owner), cc: x.country };
}
/** Asks quickly whether one of many places lies within some kilometres. */
export function nearby(places) {
  const cells = new Map();
  for (const p of places) {
    const k = Math.floor(p.la * 10) + ',' + Math.floor(p.lo * 10);
    (cells.get(k) || cells.set(k, []).get(k)).push(p);
  }
  return (la, lo, km) => {
    const wide = Math.cos((la * Math.PI) / 180),
      dy = Math.ceil(km / 11.1),
      dx = Math.ceil(km / (11.1 * Math.max(0.05, wide)));
    for (let a = -dy; a <= dy; a++)
      for (let o = -dx; o <= dx; o++)
        for (const p of cells.get(`${Math.floor(la * 10) + a},${Math.floor(lo * 10) + o}`) || [])
          if (Math.hypot(p.la - la, (p.lo - lo) * wide) * 111.2 <= km) return true;
    return false;
  };
}
const close = (p, q, km) => Math.hypot(p.la - q.la, (p.lo - q.lo) * Math.cos((p.la * Math.PI) / 180)) * 111.2 <= km;
/** Sizes that hardly exist, mostly kilowatts written down as megawatts: they count only when the other list has a large plant there too. */
const tooLarge = p =>
  (p.fuel === 'Biomass' && p.mw > 450) || (p.fuel === 'Solar' && p.mw > 700 && p.la > 36 && p.la < 72 && p.lo > -12 && p.lo < 30);
/**
 * live: plants in OpenStreetMap now. closed: places it marks as shut or gone. old: the list of 2021.
 * Rows: [name, lat, lon, MW, fuel, country, owner, 2021 when only the old list has it].
 */
export function mergePlants(live, closed, old, countryAt) {
  const isLive = nearby(live),
    isClosed = nearby(closed),
    fuel = table(),
    row = (p, year) => {
      const x = [
        p.name.slice(0, 80),
        p.la,
        p.lo,
        p.mw,
        fuel.id(p.fuel),
        p.cc || countryAt(p.la, p.lo) || '',
        p.owner.slice(0, 60),
      ];
      if (year) x.push(year);
      return x;
    };
  const known = live.filter(p => !tooLarge(p) || old.some(q => q.mw > p.mw / 3 && close(p, q, 5))),
    seen = new Map(), // a plant is often drawn twice, as a building and as its grounds
    once = known.filter(p => {
      const k = [p.name, p.mw, p.fuel].join('|'),
        l = seen.get(k) || seen.set(k, []).get(k);
      return !l.some(q => close(p, q, 1)) && l.push(p);
    });
  // the two lists place the same plant up to a few kilometres apart
  const only = old.filter(p => !isLive(p.la, p.lo, 5) && !isClosed(p.la, p.lo, 2));
  const rows = [...once.map(p => row(p)), ...only.map(p => row(p, 2021))];
  return { fuel: fuel.out, rows };
}
/**
 * countries: the rows of data/countries.json. Gives the three-letter code of the country a point is in. Points at sea, such as wind
 * farms, and on a coast that the simplified borders cut off belong to the nearest country within about 100 km.
 */
export function countryFinder(countries) {
  const shapes = countries.flatMap(c =>
    (c.t === 'Polygon' ? [c.g] : c.g).map(rings => {
      const xs = rings[0].map(p => p[0]),
        ys = rings[0].map(p => p[1]);
      return { a3: c.a3, rings, box: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] };
    }),
  );
  const inside = (ring, x, y) => {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i],
        [bx, by] = ring[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
    }
    return c;
  };
  const near = (s, la, lo, by) => lo >= s.box[0] - by && lo <= s.box[1] + by && la >= s.box[2] - by && la <= s.box[3] + by;
  return (la, lo) => {
    const hit = shapes.find(
      s => near(s, la, lo, 0) && inside(s.rings[0], lo, la) && !s.rings.slice(1).some(h => inside(h, lo, la)),
    );
    if (hit) return hit.a3;
    const wide = Math.cos((la * Math.PI) / 180);
    let best = 0.9, // degrees
      a3 = '';
    for (const s of shapes)
      if (near(s, la, lo, 2))
        for (const [x, y] of s.rings[0]) {
          const d = Math.hypot(y - la, (x - lo) * wide);
          if (d < best) [best, a3] = [d, s.a3];
        }
    return a3;
  };
}
