import { snap } from './net.js';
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
export async function byCode() {
  const l = await countries(),
    m = new Map();
  for (const c of l) {
    m.set(c.a2, c);
    m.set(c.a3, c);
    m.set(c.n.toLowerCase(), c);
  }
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
export async function nearestCity(lat, lon) {
  let b,
    bd = 1e9;
  for (const c of await cities()) {
    if (Math.abs(c[3] - lat) > 3) continue;
    const d = km(lat, lon, c[3], c[4]);
    if (d < bd) {
      bd = d;
      b = c;
    }
  }
  return b && { name: b[0], cc: b[1], st: b[2], d: bd };
}
export function parseCoords(s) {
  s = String(s).trim();
  let m =
    s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
    s.match(/[?&](?:q|ll|mlat|center)=(-?\d+\.\d+)(?:,|%2C|&mlon=)(-?\d+\.\d+)/i) ||
    s.match(/#map=[\d.]+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/) ||
    s.match(/^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
  if (m) {
    const a = +m[1],
      b = +m[2];
    return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null;
  }
  m = [...s.matchAll(/(\d{1,3})[°\s]+(\d{1,2})['′\s]+([\d.]*)["″\s]*([NSEW])/gi)];
  if (m.length === 2) {
    const v = m.map(q => (+q[1] + q[2] / 60 + (q[3] || 0) / 3600) * (/[SW]/i.test(q[4]) ? -1 : 1));
    return /[EW]/i.test(m[0][4]) ? [v[1], v[0]] : v;
  }
  return null;
}
/** Place search: coordinates, then the bundled city list, then OpenStreetMap. */
export async function findPlaces(q, { online = true, n = 6 } = {}) {
  const p = parseCoords(q);
  if (p) return [{ name: p.map(x => x.toFixed(5)).join(', '), lat: p[0], lon: p[1], zoom: 15 }];
  const [nm, rest] = q
      .toLowerCase()
      .split(',')
      .map(x => x.trim()),
    out = [];
  if (nm.length > 1) {
    for (const c of await countries())
      if (c.n.toLowerCase().startsWith(nm)) out.push({ name: c.n, sub: 'Country', lat: c.y, lon: c.x, zoom: 4, box: c.bb });
    for (const c of await cities()) {
      if (out.length >= n) break;
      if (
        c[0]
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .startsWith(nm) &&
        (!rest || (c[2] + ' ' + c[1]).toLowerCase().includes(rest.slice(0, 2)))
      )
        out.push({ name: c[0], sub: [c[2], c[1]].filter(Boolean).join(', '), lat: c[3], lon: c[4], zoom: 11, pop: c[5] });
    }
  }
  if (online && q.length > 3)
    try {
      const { get } = await import('./net.js');
      const j = await get('https://photon.komoot.io/api/?limit=5&q=' + encodeURIComponent(q), {
        src: 'Photon (OpenStreetMap search)',
        ttl: 6e5,
        timeout: 8000,
      });
      for (const f of j.features) {
        const a = f.properties;
        out.push({
          name: a.name || [a.housenumber, a.street].filter(Boolean).join(' '),
          sub: [a.street && a.name ? a.street : '', a.city, a.state, a.country].filter(Boolean).join(', '),
          lat: f.geometry.coordinates[1],
          lon: f.geometry.coordinates[0],
          zoom: a.housenumber || a.street ? 16 : a.type === 'city' ? 11 : 13,
        });
      }
    } catch {
      try {
        const { get } = await import('./net.js');
        for (const a of await get('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(q), {
          src: 'Nominatim (OpenStreetMap search)',
          ttl: 6e5,
          timeout: 9000,
        }))
          out.push({ name: a.name || a.display_name.split(',')[0], sub: a.display_name, lat: +a.lat, lon: +a.lon, zoom: 14 });
      } catch {
        /* the city list still works */
      }
    }
  return out.slice(0, n + 4);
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
