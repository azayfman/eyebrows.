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
const FUEL = {
  diesel: 'Oil',
  battery: 'Storage',
  biogas: 'Biomass',
  biofuel: 'Biomass',
  wood: 'Biomass',
  'coal gas': 'Gas',
  tidal: 'Wave and Tidal',
  wave: 'Wave and Tidal',
  '': 'Not recorded',
};
export function fuelName(source) {
  const s = (source || '').split(';')[0].trim().toLowerCase();
  return FUEL[s] || s[0].toUpperCase() + s.slice(1);
}
const latin = s => /\p{Script=Latin}/u.test(s || '');
const best = (t, k) => (latin(t[k]) ? t[k] : t[k + ':en'] || t[k] || '');
/** One element of OpenStreetMap to { name, la, lo, mw, fuel, owner }, or null. */
export function fromOSM(e) {
  const t = e.tags || {},
    la = r(e.lat ?? e.center?.lat),
    lo = r(e.lon ?? e.center?.lon),
    mw = megawatts(t['plant:output:electricity']);
  if (!placed(la, lo) || !(mw >= 100) || mw > 30000) return null;
  return {
    name: best(t, 'name') || 'Power plant',
    la,
    lo,
    mw: Math.round(mw),
    fuel: fuelName(t['plant:source']),
    owner: best(t, 'operator'),
  };
}
export function fromWRI(x) {
  const la = r(x.latitude),
    lo = r(x.longitude),
    mw = r(x.capacity_mw, 0);
  if (!placed(la, lo) || !(mw >= 100)) return null;
  const tidy = s => unscramble(plain(s)).replace(/\\+/g, '');
  return { name: tidy(x.name), la, lo, mw, fuel: x.primary_fuel || 'Not recorded', owner: tidy(x.owner), cc: x.country };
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
  // the two lists place the same plant up to a few kilometres apart
  const only = old.filter(p => !isLive(p.la, p.lo, 5) && !isClosed(p.la, p.lo, 2));
  const rows = [...live.map(p => row(p)), ...only.map(p => row(p, 2021))];
  return { fuel: fuel.out, rows };
}
/** countries: the rows of data/countries.json. Gives a three-letter code, or '' at sea. */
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
  return (la, lo) =>
    shapes.find(
      s =>
        lo >= s.box[0] &&
        lo <= s.box[1] &&
        la >= s.box[2] &&
        la <= s.box[3] &&
        inside(s.rings[0], lo, la) &&
        !s.rings.slice(1).some(h => inside(h, lo, la)),
    )?.a3 || '';
}
