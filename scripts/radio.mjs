// Radio stations of the Radio Browser, for the job "radio": how many there are in each square of the map, and which points only stand for a
// whole state or country. The stations themselves are asked for by the page, for the part of the map somebody looks at.
import { get, placed, r } from './helpers.mjs';

const HOST = /^[\w-]+\.api\.radio-browser\.info$/;
/** Their list of servers in a random order, as they ask for, and two well-known ones in case the list does not come. */
export async function servers() {
  const l = await get('https://all.api.radio-browser.info/json/servers', { tries: 1 }).catch(() => []);
  return [
    ...new Set([
      ...l
        .map(x => x.name)
        .filter(n => HOST.test(n))
        .sort(() => Math.random() - 0.5),
      'de1.api.radio-browser.info',
      'fi1.api.radio-browser.info',
    ]),
  ];
}
/** Whether a page can play it: a secure address, answered at the last check, and sound without a film. */
export const playable = s =>
  /^https:\/\//.test(s.url_resolved || s.url || '') &&
  !s.ssl_error &&
  !/H\.26|FLV/i.test(s.codec || '') &&
  placed(s.geo_lat, s.geo_long);
/**
 * Points that ten or more stations share although there is no town: whoever entered them knew only the state or the country, and the
 * dot is in its middle. towns: rows of the job "cities".
 */
export function vague(points, towns) {
  const n = new Map();
  for (const [la, lo] of points) n.set(`${la},${lo}`, (n.get(`${la},${lo}`) || 0) + 1);
  const near = (la, lo) =>
    towns.some(t => Math.abs(t[3] - la) < 0.027 && Math.abs(t[4] - lo) * Math.cos((la * Math.PI) / 180) < 0.027); // three kilometres
  return [...n]
    .filter(([, k]) => k > 9)
    .map(([k, count]) => [...k.split(',').map(Number), count])
    .filter(([la, lo]) => !near(la, lo));
}
export async function radio({ extra, towns }) {
  let l, last;
  for (const host of await servers())
    try {
      l = await get(`https://${host}/json/stations/search?has_geo_info=true&hidebroken=true&is_https=true&limit=200000`, {
        tries: 1,
        timeout: 120e3,
      });
      break;
    } catch (e) {
      last = e;
    }
  if (!l) throw last;
  const at = l.filter(playable).map(s => [r(s.geo_lat), r(s.geo_long)]),
    rough = vague(at, towns),
    grid = new Map();
  for (const [la, lo] of at) {
    const k = `${r(Math.floor(la * 2) / 2 + 0.25)},${r(Math.floor(lo * 2) / 2 + 0.25)}`;
    grid.set(k, (grid.get(k) || 0) + 1);
  }
  const loose = rough.reduce((n, x) => n + x[2], 0);
  extra.note = `Of ${loose.toLocaleString('en-GB')} only the state or the country is known, so they stand in its middle.`;
  return {
    total: at.length,
    rows: [...grid].map(([k, n]) => [...k.split(',').map(Number), n]),
    rough, // [latitude, longitude, how many stations]
  };
}
