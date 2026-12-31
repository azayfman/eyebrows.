import { get, snap } from './net.js';
import { fold } from './dom.js';
import { parseCoords } from './coords.js';
export { parseCoords };
const R = Math.PI / 180;
export function km(a, b, c, d) {
  const x = Math.sin(((c - a) * R) / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin(((d - b) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
}
export const dest = (lat, lon, brg, d) => {
  const a = lat * R,
    b = brg * R,
    q = d / 6371,
    la = Math.asin(Math.sin(a) * Math.cos(q) + Math.cos(a) * Math.sin(q) * Math.cos(b));
  return [lon + Math.atan2(Math.sin(b) * Math.sin(q) * Math.cos(a), Math.cos(q) - Math.sin(a) * Math.sin(la)) / R, la / R];
};
export const compass = d =>
  ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][
    Math.round((((d % 360) + 360) % 360) / 45) % 8
  ];
let cs;
export async function countries() {
  if (cs) return cs;
  const { data } = await snap('countries');
  for (const c of data) {
    let a = 180,
      b = 90,
      d = -180,
      e = -90;
    for (const poly of c.t === 'Polygon' ? [c.g] : c.g)
      for (const [x, y] of poly[0]) {
        a = Math.min(a, x);
        d = Math.max(d, x);
        b = Math.min(b, y);
        e = Math.max(e, y);
      }
    c.bb = [a, b, d, e];
  }
  return (cs = data);
}
const inRing = (r, x, y) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};
export function countryAt(lat, lon) {
  return cs?.find(
    c =>
      lon >= c.bb[0] &&
      lon <= c.bb[2] &&
      lat >= c.bb[1] &&
      lat <= c.bb[3] &&
      (c.t === 'Polygon' ? [c.g] : c.g).some(p => inRing(p[0], lon, lat) && !p.slice(1).some(q => inRing(q, lon, lat))),
  );
}
/* Of several entries with one code, such as a country and islands that belong to it, the one with the most people is meant. */
const mainOf = (l, code) => {
  const m = new Map();
  for (const c of l) {
    const k = code(c);
    if (/^[A-Z]{2,3}$/.test(k) && !(m.get(k)?.pop >= (c.pop || 0))) m.set(k, c);
  }
  return m;
};
export async function byCode() {
  const l = await countries(),
    m = new Map([...mainOf(l, c => c.a2), ...mainOf(l, c => c.a3)]);
  for (const c of l) m.set(c.n.toLowerCase(), c);
  const extra = {
    'united states of america': 'US',
    russia: 'RU',
    'iran (islamic republic of)': 'IR',
    türkiye: 'TR',
    'democratic republic of the congo': 'CD',
    'viet nam': 'VN',
    'syrian arab republic': 'SY',
    'republic of korea': 'KR',
    "democratic people's republic of korea": 'KP',
    'united kingdom of great britain and northern ireland': 'GB',
    'united republic of tanzania': 'TZ',
    "côte d'ivoire": 'CI',
    'bolivia (plurinational state of)': 'BO',
    'venezuela (bolivarian republic of)': 'VE',
    palestine: 'PS',
    'occupied palestinian territory': 'PS',
    czechia: 'CZ',
    'the gambia': 'GM',
    "lao people's democratic republic": 'LA',
    'republic of moldova': 'MD',
    'russian federation': 'RU',
  };
  for (const [k, v] of Object.entries(extra)) if (m.get(v)) m.set(k, m.get(v));
  return m;
}
export async function cities() {
  return (await snap('cities')).data;
} // [name, country, usState, lat, lon, population]
/** The closest city in the bundled list (places of 15,000 people or more), however far away it is: d is in km. */
export async function nearestCity(lat, lon) {
  let b,
    bd = 1e9;
  for (const c of await cities()) {
    // a degree of latitude is 111 km, so most of the list can be skipped cheaply
    if (Math.abs(c[3] - lat) * 111 > bd) continue;
    const d = km(lat, lon, c[3], c[4]);
    if (d < bd) {
      bd = d;
      b = c;
    }
  }
  return b && { name: b[0], cc: b[1], st: b[2], d: bd };
}
const US =
  'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|PR Puerto Rico|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming';
/** US state names by their two letters. */
export const STATES = Object.fromEntries(US.split('|').map(s => [s.slice(0, 2), s.slice(3)]));
const ALSO = {
  usa: 'US',
  us: 'US',
  'united states': 'US',
  'united states of america': 'US',
  america: 'US',
  uk: 'GB',
  'great britain': 'GB',
  britain: 'GB',
  england: 'GB',
  scotland: 'GB',
  wales: 'GB',
  'northern ireland': 'GB',
  uae: 'AE',
  holland: 'NL',
  'czech republic': 'CZ',
  burma: 'MM',
  'ivory coast': 'CI',
  turkey: 'TR',
  turkiye: 'TR',
  'south korea': 'KR',
  'north korea': 'KP',
};
let folded;
/** Places in the bundled list: countries and cities. sure: the name fits one place far better than any other. */
export async function localPlaces(q, n = 6) {
  const parts = q.split(',').map(x => fold(x).replace(/\s+/g, ' ')),
    nm = parts[0],
    rest = parts.slice(1).filter(Boolean),
    ctry = await countries(),
    all = await cities();
  if (nm.length < 2) return [];
  folded ||= all.map(c => fold(c[0]));
  const main = mainOf(ctry, c => c.a2),
    nameOf = new Map([...main].map(([k, c]) => [k, fold(c.n)])),
    fits = c =>
      rest.every(
        r =>
          c[1].toLowerCase() === r ||
          ALSO[r] === c[1] ||
          (c[2] && c[2].toLowerCase() === r) ||
          (c[1] === 'US' && r.length > 2 && fold(STATES[c[2]] || '').startsWith(r)) ||
          (r.length > 2 && (nameOf.get(c[1]) || '').startsWith(r)),
      ),
    out = [];
  if (!rest.length)
    for (const c of ctry) {
      const f = fold(c.n),
        same =
          f === nm ||
          ALSO[nm] === c.a2 ||
          (nm.length < 4 && (c.a2.toLowerCase() === nm || c.a3.toLowerCase() === nm) && nm.length > 1);
      if (same || f.startsWith(nm) || (nm.length > 3 && f.includes(' ' + nm)))
        out.push({
          name: c.n,
          sub: 'Country',
          lat: c.y,
          lon: c.x,
          zoom: 4,
          box: c.bb,
          cc: c.a2,
          rank: same ? 4e10 : 1e6,
          same,
          country: true,
        });
    }
  all.forEach((c, i) => {
    const same = folded[i] === nm;
    if (!same && !folded[i].startsWith(nm)) return;
    if (!fits(c)) return;
    out.push({
      name: c[0],
      sub: [STATES[c[2]] && c[1] === 'US' ? STATES[c[2]] : c[2], main.get(c[1])?.n || c[1]].filter(Boolean).join(', '),
      lat: c[3],
      lon: c[4],
      zoom: 11,
      pop: c[5],
      cc: c[1],
      rank: (same ? 1e10 : 0) + c[5],
      same,
    });
  });
  // "Niger" means the country, "Lebanon, Pennsylvania" the town, and "Paris" the bigger Paris
  out.sort((a, b) => b.rank - a.rank);
  const [a, b] = out;
  if (a) a.sure = !!a.same && (!b?.same || !!a.country || (a.pop || 0) > 8 * (b.pop || 1));
  return out.slice(0, n);
}
/** Place search: coordinates, then the bundled list, then OpenStreetMap (which sends the text to photon.komoot.io or nominatim.openstreetmap.org). silent is true on the list when neither answered. */
export async function findPlaces(q, { online = true, n = 6 } = {}) {
  const p = parseCoords(q);
  if (p) return [{ name: p.map(x => x.toFixed(5)).join(', '), lat: p[0], lon: p[1], zoom: 15, sure: true }];
  const out = await localPlaces(q, n);
  // a well-known city or a country needs no outside search
  if (!online || q.trim().length < 4 || (out[0]?.sure && !/\d/.test(q))) return out;
  const more = [];
  let silent = false; // neither search service answered
  try {
    const j = await get('https://photon.komoot.io/api/?limit=6&lang=en&q=' + encodeURIComponent(q), {
      src: 'Photon (OpenStreetMap search)',
      ttl: 6e5,
      timeout: 8000,
    });
    for (const f of j.features) {
      const a = f.properties;
      more.push({
        name: a.name || [a.housenumber, a.street].filter(Boolean).join(' '),
        sub: [a.street && a.name ? a.street : '', a.city, a.state, a.country].filter(Boolean).join(', '),
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        zoom: a.housenumber || a.street ? 16 : a.type === 'city' ? 11 : 13,
        cc: a.countrycode,
      });
    }
  } catch {
    try {
      for (const a of await get('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(q), {
        src: 'Nominatim (OpenStreetMap search)',
        ttl: 6e5,
        timeout: 9000,
      }))
        more.push({ name: a.name || a.display_name.split(',')[0], sub: a.display_name, lat: +a.lat, lon: +a.lon, zoom: 14 });
    } catch {
      silent = true; // the bundled list still works
    }
  }
  for (const m of more) if (!out.some(o => fold(o.name) === fold(m.name) && km(o.lat, o.lon, m.lat, m.lon) < 25)) out.push(m);
  // an address or a small place: what OpenStreetMap found comes before cities that only start the same way
  const exact = out.filter(o => o.same);
  const all = (exact.length ? out : [...more, ...out.filter(o => !more.includes(o))]).slice(0, n + 4);
  all.silent = silent;
  return all;
}
/** The one place a text most likely means, for forms that need a single answer. unsure is true when others share the name. */
export async function onePlace(q, opts) {
  const l = await findPlaces(q, opts);
  return l[0] && { ...l[0], unsure: !l[0].sure && l.length > 1, others: l.slice(1, 4) };
}
export function sun(date, lat, lon) {
  // altitude and azimuth in degrees (NOAA, about 0.1 degree)
  const d = date / 864e5 - 10957.5,
    g = (357.529 + 0.98560028 * d) * R,
    L = 280.459 + 0.98564736 * d,
    l = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R,
    e = (23.439 - 3.6e-7 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)),
    dec = Math.asin(Math.sin(e) * Math.sin(l)),
    gm = (18.697374558 + 24.06570982441908 * d) * 15 * R,
    ha = gm + lon * R - ra,
    la = lat * R;
  return {
    alt: Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha)) / R,
    az: (Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha)) / R + 360) % 360,
    dec: dec / R,
    sublon: (((((ra - gm) / R) % 360) + 540) % 360) - 180,
  };
}
