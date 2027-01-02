// Cities and countries of the Earth, and one's own place, for the search and the lists of the universe. They come from the files of the
// rest of the app (data/cities.json, data/countries.json), which are only fetched when somebody opens the search or one of the lists.
import { fold, num } from '../../core/dom.js';
import { STATES, cities, commonName, countries, otherNames } from '../../core/geo.js';
import { here } from '../../core/here.js';
import { get as pref } from '../../core/store.js';
import * as E from '../../astro/ephem.js';
import { plain } from '../names.js';

const ALSO = {
    'New York City': ['New York', 'NYC'],
    Washington: ['Washington DC'],
    'United States': ['USA', 'US', 'America'],
    'United Kingdom': ['UK', 'Great Britain', 'Britain', 'England', 'Scotland', 'Wales'],
    'South Korea': ['Korea'],
    Turkey: ['Türkiye'],
    Myanmar: ['Burma'],
    Eswatini: ['Swaziland'],
    Macao: ['Macau'],
    "Côte d'Ivoire": ['Ivory Coast'],
    Netherlands: ['Holland'],
    'United Arab Emirates': ['UAE', 'Emirates'],
    Lhasa: ['Tibet'], // its capital
    // as the largest ones are written where people live there
    Tokyo: ['東京'],
    Beijing: ['北京'],
    Shanghai: ['上海'],
    Osaka: ['大阪'],
    Kyoto: ['京都'],
    'Hong Kong': ['香港'],
    Seoul: ['서울'],
    Moscow: ['Москва'],
    Kyiv: ['Київ'],
    Athens: ['Αθήνα'],
    Cairo: ['القاهرة'],
  },
  COLOUR = '#cfe0b8',
  clean = s => s.slice(0, 80);
// Names in everyday use that small asteroids or villages bear as well, or that others begin with: who types one of these means the large town
const USUAL = new Set(
  'aarhus,al madina,al qahirah,barcellona,batavia,beograd,bruxelles,calcutta,danzig,den bosch,ekaterinburg,firenze,genua,ghent,habana,haleb,kairo,kiev,la habana,leningrad,madras,medina,moskva,nanking,nizza,nurnberg,peking,petrograd,plzen,pondicherry,praga,praha,roma,san sebastian,stalingrad,tanger,tiflis,tokio,torino,tsaritsyn,xian'.split(
    ',',
  ),
);
const BRITISH = ['England', 'Scotland', 'Wales', 'Northern Ireland'];
/** Which of its four countries a town of the United Kingdom lies in, by borders as straight as these names need them. */
const britain = (lat, lon) =>
  lon < -5.4 && lat > 54 && lat < 55.35
    ? 'Northern Ireland'
    : lat > Math.max(lon > -4 ? 54.95 : 54.6, 55 + 0.8 * (lon + 3.06))
      ? 'Scotland'
      : lon < -2.95 && lat > 51.37 && lat < 53.5 && (lat < 53.28 || lon < -3.2) && !(lon > -3.1 && lat > 52.8 && lat < 52.95)
        ? 'Wales'
        : 'England';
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
    kinds: { home: () => (home() ? 1 : 0) },
    list: (kind, from) => (from ? [] : [home()].filter(Boolean)),
    find: id => (id === 'home' ? home() : /^(town|land):/.test(id) ? item(String(id)) : null),
    search(words) {
      const x = words.length > 2 && home();
      return x && [x.name, ...x.also].some(n => fold(n).startsWith(words)) ? [x] : [];
    },
  });

  /** The countries, the one where most people live first. Of several areas with one code the one with the most people is the country. */
  async function nations() {
    const main = new Map();
    for (const c of await countries()) if (/^[A-Z]{2}$/.test(c.a2) && !(main.get(c.a2)?.pop >= c.pop)) main.set(c.a2, c);
    return [...main.values()].sort((a, b) => b.pop - a.pop);
  }
  /** The size of the largest piece of a country, in km. */
  const wide = c => {
      const boxes = (c.t === 'Polygon' ? [c.g] : c.g).map(p => {
        const xs = p[0].map(q => q[0]),
          ys = p[0].map(q => q[1]),
          [a, b, x, y] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        return Math.hypot((b - a) * Math.cos(((x + y) / 2) * E.RAD), y - x) * 111;
      });
      return Math.min(7000, Math.max(60, Math.max(...boxes) * 0.95));
    },
    people = n => ['People', `About ${num(+n.toPrecision(3))}`],
    /** What the search and a list need. l: the best known first. one(i): the item, names(i): all its names. */
    source = (kind, l, rank, names, one) => ({
      kinds: { [kind]: l.length },
      list: (_, from, n) => l.slice(from, from + n).map((c, i) => one(from + i)),
      named: { n: l.length, of: names, rank, item: one },
    });

  U.items.later(async () => {
    const l = await nations(),
      name = i => commonName(l[i]),
      // the list has a few by a long name or an older one
      also = i => [...(ALSO[name(i)] || []), ...(l[i].n === name(i) ? [] : [l[i].n])];
    return source(
      'land',
      l,
      () => 34,
      i => [name(i), ...also(i)],
      i => {
        const c = l[i];
        return item(`land:${c.y},${c.x},${Math.round(wide(c))},${name(i)}`, {
          full: true,
          rank: 34,
          also: also(i),
          lies: c.c,
          facts: [['Country in', c.c], c.pop && people(c.pop)].filter(Boolean),
        });
      },
    );
  }, ['land']);

  U.items.later(async () => {
    const [l, lands, others] = await Promise.all([
        cities(),
        nations().catch(() => []),
        otherNames().catch(() => new Map()), // without them every town still has its own name
      ]),
      region = c => [c[1] === 'US' && STATES[c[2]], commonName(c[1])].filter(Boolean).join(', '),
      first = new Set(),
      /** "London" is the largest one, the others are "London, Canada" and "London, Ohio". */
      names = l.map(c => {
        const key = fold(c[0]),
          more = first.has(key);
        first.add(key);
        return more ? `${c[0]}, ${(c[1] === 'US' && STATES[c[2]]) || region(c)}` : c[0];
      }),
      /** Other names: with the country, and those that people use. */
      also = i => [`${l[i][0]}, ${region(l[i])}`, ...(names[i] === l[i][0] ? ALSO[names[i]] || [] : [])],
      one = i => {
        const c = l[i];
        return item(`town:${c[3]},${c[4]},${Math.round(viewOf(c[5]))},${names[i]}`, {
          full: true,
          rank: rankOf(c[5]),
          also: also(i),
          lies: region(c),
          facts: [['In', region(c)], c[5] && people(c[5])].filter(Boolean),
        });
      },
      towns = source(
        'town',
        l,
        i => rankOf(l[i][5]),
        i => [names[i], ...also(i)],
        one,
      );
    /*
     * "Cologne", "Mecca", "Bombay": what a town is called in other languages or was called before. There are eight times as many of these
     * names as towns that have one, so they count only as a whole, or a few letters would find hundreds that nobody means. And whatever
     * bears such a name itself stands above the town, even a village: Pekin in Illinois, and the asteroids Logos (Lagos) and Bilbo (Bilbao).
     * So does what is well known and only begins like it, or "Icel" (Mersin) and "Nica" (Nice) would stop everybody on the way to Iceland
     * and Nicaragua.
     */
    const byName = new Map(), // a name -> [number of a town, the name as it is written]
      second = new Map(), // the same for those other names
      put = (to, name, i) => {
        const key = plain(name);
        to.set(key, [...(to.get(key) || []), [i, name]]);
      },
      seen = new Set();
    l.forEach((c, i) => {
      const key = `${c[0]}|${c[1]}`;
      for (const o of others.get(key) || []) if (o.at ? Math.abs(o.at - c[3]) < 0.011 : !seen.has(key)) put(second, o.name, i);
      seen.add(key);
    });
    // any name of a country -> [its code, the name]
    const land = new Map();
    for (const c of [...new Set(l.map(c => c[1]))].map(a2 => ({ a2 })).concat(lands)) {
      const name = commonName(c);
      for (const n of [name, c.n, ...(ALSO[name] || [])]) if (n) land.set(plain(n), [c.a2, n]);
    }
    for (const n of BRITISH) land.set(plain(n), ['GB', n]);
    /** "London, England", "New York USA", "Cologne, Germany": a town by any of its names, with any name of its country behind it. */
    function abroad(words) {
      const parts = words.split(' ');
      for (let k = Math.min(4, parts.length - 1); k; k--) {
        const [code, name] = land.get(parts.slice(-k).join(' ')) || [],
          town = parts.slice(0, -k).join(' ');
        if (!code) continue;
        // (made only when somebody asks like this)
        if (!byName.size)
          l.forEach((c, i) => [c[0], ...(names[i] === c[0] ? ALSO[c[0]] || [] : [])].forEach(n => put(byName, n, i)));
        return [...(byName.get(town) || []), ...(second.get(town) || [])]
          .filter(([i]) => l[i][1] === code && (!BRITISH.includes(name) || britain(l[i][3], l[i][4]) === name))
          .map(([i, n]) => [i, `${n}, ${name}`]);
      }
      return [];
    }
    towns.search = typed => {
      const words = plain(typed),
        rank = i => rankOf(l[i][5]),
        // (an asteroid with a name of two words has 32 points more than one with a single word, see fit() in items.js)
        usual = USUAL.has(words) && (words.includes(' ') ? 32 : 0);
      return [
        ...(second.get(words) || []).map(([i, name]) => [one(i), name, usual === false ? -25 : usual + rank(i)]),
        ...abroad(words).map(([i, name]) => [one(i), name, rank(i)]),
      ];
    };
    return towns;
  }, ['town']);
}
