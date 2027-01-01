// Cities and countries of the Earth, and one's own place, for the search of the universe. The lists are those of the rest of the app
// (data/cities.json, data/countries.json). They are only fetched when somebody opens the search.
import { fold, num } from '../../core/dom.js';
import { STATES, cities, countries } from '../../core/geo.js';
import { here } from '../../core/here.js';
import { get as pref } from '../../core/store.js';
import * as E from '../../astro/ephem.js';

const ALSO = {
    'New York City': ['New York', 'NYC'],
    Washington: ['Washington DC'],
    'United States': ['USA', 'US', 'America'],
    'United Kingdom': ['UK', 'Great Britain', 'Britain', 'England', 'Scotland', 'Wales'],
    'Republic of Korea': ['South Korea', 'Korea'],
    'Dem. Rep. Korea': ['North Korea'],
    Turkey: ['Türkiye'],
    Netherlands: ['Holland'],
  },
  COLOUR = '#cfe0b8',
  // for places that are no country of their own in the list, such as French Guiana
  NAMES = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }),
  country = code => (/^[A-Z]{2}$/.test(code) && NAMES.of(code)) || '',
  clean = s => s.slice(0, 80);
/** How well known a city is: a village of the list counts less than an asteroid with a name, a city of millions more than a crater. */
const rankOf = people => (people >= 1e5 ? 20 + 8 * Math.log10(people / 1e5) : Math.max(1, 3 + 8 * Math.log10(people / 1e4)));
/** km for a good look from above: the whole of the city. */
const viewOf = people => Math.min(260, Math.max(60, 60 * (people / 1e5) ** 0.27));

/** onGround: see planets.js. */
export function towns(U, onGround) {
  U.items.kind('home', 'Your place', 24);
  U.items.kind('land', 'Countries of the Earth', 26);
  U.items.kind('town', 'Cities of the Earth', 26);
  const made = new Map();
  /** Whether it is day or night there. */
  const light = (lat, lon) => d => {
    const high = E.sky(d, { lat, lon }).look(E.toEq(E.fromEarth('sun', d)))[0];
    return [['There it is now', high > 0 ? `Day, the Sun is ${high.toFixed(0)}° high` : high > -12 ? 'Twilight' : 'Night']];
  };
  /** All that is needed is in the id, so that links and saved ones work without the lists: "town:51.51,-0.13,200,London", "land:…,France". */
  function item(id, more = {}) {
    // one that came from a link gets its facts when the lists are there
    if (made.has(id) && (made.get(id).full || !more.full)) return made.get(id);
    const [, kind, la, lo, km, name] = id.match(/^(town|land):(-?[\d.]+),(-?[\d.]+),(\d+),(.+)$/) || [],
      [lat, lon, view] = [+la, +lo, Math.min(8000, Math.max(40, +km))];
    if (!name || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
    const x = onGround({
      of: 'earth',
      id,
      name: clean(name),
      kind,
      rank: 20,
      colour: COLOUR,
      text: '',
      ...more,
      lat,
      lon,
      view,
      facts: d => [...(more.facts || []), ...light(lat, lon)(d)],
    }).item;
    made.set(id, x);
    return x;
  }
  /** One's own place, or the one that is open on the map. Its position stays out of links. */
  function home() {
    const p = pref('home', null) || here();
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return null;
    const key = ['home', p.lat, p.lon, p.name].join();
    if (!made.has(key))
      made.set(
        key,
        onGround({
          of: 'earth',
          id: 'home',
          name: 'My place',
          also: ['My home', 'Home', 'Here', 'My location', p.name].filter(Boolean),
          kind: 'home',
          rank: 45,
          colour: COLOUR,
          text: `${p.name ? `Your place in this app: ${clean(p.name)}. ` : ''}It is kept in this browser only.`,
          lat: p.lat,
          lon: p.lon,
          view: 120,
          facts: light(p.lat, p.lon),
        }).item,
      );
    return made.get(key);
  }
  U.items.source({
    find: id => (id === 'home' ? home() : /^(town|land):/.test(id) ? item(String(id)) : null),
    search(words) {
      const x = words.length > 2 && home();
      return x && [x.name, ...x.also].some(n => fold(n).startsWith(words)) ? [x] : [];
    },
  });

  U.items.later(async () => {
    const [towns, lands] = await Promise.all([cities(), countries().catch(() => [])]),
      main = new Map();
    // of several areas with one code the one with the most people is the country
    for (const c of lands) if (/^[A-Z]{2}$/.test(c.a2) && !(main.get(c.a2)?.pop >= c.pop)) main.set(c.a2, c);
    const list = [...main.values(), ...towns],
      first = new Set(),
      region = c => [c[1] === 'US' && STATES[c[2]], main.get(c[1])?.n || country(c[1])].filter(Boolean).join(', '),
      /** "London" is the largest one, the others are "London, Canada" and "London, Ohio". */
      names = list.map(c => {
        if (!Array.isArray(c)) return c.n;
        const key = fold(c[0]),
          more = first.has(key);
        first.add(key);
        return more ? `${c[0]}, ${(c[1] === 'US' && STATES[c[2]]) || region(c)}` : c[0];
      }),
      /** Other names: with the country, and those that people use. */
      also = i => {
        const c = list[i];
        return Array.isArray(c) ? [`${c[0]}, ${region(c)}`, ...(names[i] === c[0] ? ALSO[c[0]] || [] : [])] : ALSO[c.n] || [];
      },
      /** The size of the largest piece of a country, in km. */
      wide = c => {
        const boxes = (c.t === 'Polygon' ? [c.g] : c.g).map(p => {
          const xs = p[0].map(q => q[0]),
            ys = p[0].map(q => q[1]),
            [a, b, x, y] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
          return Math.hypot((b - a) * Math.cos(((x + y) / 2) * E.RAD), y - x) * 111;
        });
        return Math.min(7000, Math.max(60, Math.max(...boxes) * 0.95));
      };
    return {
      named: {
        n: list.length,
        of: i => [names[i], ...also(i)],
        rank: i => (Array.isArray(list[i]) ? rankOf(list[i][5]) : 34),
        item: i => {
          const c = list[i];
          if (Array.isArray(c))
            return item(`town:${c[3]},${c[4]},${Math.round(viewOf(c[5]))},${names[i]}`, {
              full: true,
              rank: rankOf(c[5]),
              also: also(i),
              facts: [
                ['In', region(c)],
                ['People', `About ${num(+c[5].toPrecision(3))}`],
              ],
            });
          return item(`land:${c.y},${c.x},${Math.round(wide(c))},${c.n}`, {
            full: true,
            rank: 34,
            also: also(i),
            facts: [['Country in', c.c], c.pop && ['People', `About ${num(+c.pop.toPrecision(3))}`]].filter(Boolean),
          });
        },
      },
    };
  });
}
