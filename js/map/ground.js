// What is at a spot of the map where nothing of a layer lies: the country or the sea, the nearest city, the clock and the weather.
import { borders, commonName, countryAt, nearestCity, offshore, seaAt, STATES, STREET } from '../core/geo.js';
import { dist } from '../core/units.js';
import { NOW, sunWords } from './spot.js';

/** S: the map view. P: its parts, see map.js. */
export function groundAt(S, P) {
  const { map } = S;
  /* What the squares of the map have at a spot: 'sea', 'water' for a lake or a river, 'land', or nothing while they are on their way.
     fine: from close enough that small islands are in them. */
  function ground(lng, lat) {
    const at = map.project([lng, lat]),
      { clientWidth: w, clientHeight: h } = map.getCanvas();
    if (!map.isSourceLoaded('osm') || at.x < 0 || at.y < 0 || at.x > w || at.y > h) return {};
    const [f] = map.queryRenderedFeatures(at, { layers: ['water'] });
    return { on: !f ? 'land' : f.properties.class === 'ocean' ? 'sea' : 'water', fine: map.getZoom() >= 10 };
  }
  /* The name of a spot: { title, c: its country, if it is land or a lake of one, coast: [the nearest one, its distance] out at sea }. */
  function named(lng, lat) {
    const c = countryAt(lat, lng),
      { on, fine } = ground(lng, lat);
    // the outlines are some kilometres off and count the water along the coast to the country: the squares of the map know it better
    // and far from every coast only land that they show is somebody's: the strait between two countries is called after both
    if (c && !(on === 'sea' && fine) && (on === 'land' || !offshore(lat, lng))) return { title: commonName(c, lng), c };
    const sea = seaAt(lat, lng, on === 'water' ? 'Water' : 'Sea'),
      far =
        sea.km < 10
          ? `less than ${dist(10, 0)}`
          : `about ${dist(sea.km < 100 ? 5 * Math.round(sea.km / 5) : 10 * Math.round(sea.km / 10), 0)}`;
    return {
      // a rock that no list has: no country is made up for it
      title: on !== 'land' ? sea.name : sea.km > 25 ? 'A small island' : fine ? sea.name.replace(/^Sea/, 'Land') : sea.name,
      say: c?.say,
      coast: sea.coast && `${sea.coast[0].toUpperCase()}${sea.coast.slice(1)}, ${far}`,
    };
  }

  let newest; // the spot that was asked for last
  /** Opens the card of a spot. look: and looks at once what this app has around it. */
  async function place(lng, lat, look) {
    const me = (newest = {}),
      n = P.card.turns();
    await borders().catch(() => {});
    if (me !== newest || n !== P.card.turns()) return; // something else was pressed or chosen meanwhile
    const { title, c, coast, say: why = c?.say } = named(lng, lat),
      d = {
        title,
        placeName: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        sub: 'This spot on the map',
        by: 'A spot chosen on the map',
        zoomTo: Math.min(STREET, Math.round(map.getZoom())), // a finger on a map of the whole Earth does not mean one street
        facts: [],
        look,
      },
      again = () => S.sel === d && P.card.select(d, [lng, lat], { quiet: true });
    const { M, v, shapes, key } = S.choro || {};
    if (coast) d.facts.push(['Nearest coast', coast]);
    if (why) d.facts.push([c?.shared ? 'Border' : 'Disputed', why]);
    /* A figure with the year it is from, where the countries have different ones. */
    const figure = k => {
      const [last, year] = v.gone?.get(k) || [];
      return v.has(k)
        ? M.fmt(v.get(k)) + (v.of ? ` (${v.of.get(k)})` : /^\d{4}$/.test(v.years) ? ` (${v.years})` : '')
        : year
          ? `No newer figure than ${year}, when it was ${M.fmt(last)}`
          : 'No figure';
    };
    if (M && !M.states && c && c.a2 !== '-99') d.facts.push([M.name, figure(key(c))]);
    if (M?.states) {
      const f = map.queryRenderedFeatures(map.project([lng, lat]), { layers: ['choro'] })[0];
      if (f) {
        const s = shapes[f.properties.i];
        d.title = s.n;
        d.facts.push([M.name, figure(s.n)]);
      }
    }
    d.facts.push(['Sun', sunWords(lat, lng), NOW]);
    P.card.select(d, [lng, lat]);
    P.say(`Selected: ${d.title}.`);
    P.card.enrich(d, lat, lng);
    // pressed before the squares of the map were there
    if (!ground(lng, lat).on) map.once('idle', () => S.sel === d && named(lng, lat).title !== title && place(lng, lat, look));
    const near = await nearestCity(lat, lng).catch(() => null);
    if (near) {
      // one across the border says so, and out at sea every one
      const over = !c || (c.a2 !== '-99' && near.cc !== c.a2) ? ` (${commonName(near.cc)})` : '';
      d.facts.unshift(['Nearest city', `${near.name}${over}, ${dist(near.d, 0)}`]);
      if (near.d < 30) {
        const land = near.cc === 'US' ? STATES[near.st] : commonName(near.cc);
        d.here = near.name;
        d.placeName = `Near ${[near.name, land].filter(Boolean).join(', ')} (${d.placeName})`;
      }
      again();
    }
  }

  return { place, named };
}
