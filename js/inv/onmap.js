import { plural, toast } from '../core/dom.js';
import { middleOf } from '../core/geo.js';
import { bestSide, boxOf } from '../map/side.js';
import * as G from './model.js';
import { M, KINDS, kindName } from './model.js';
import { risky } from './risky.js';
// The open case on the world map: all its items with a position, and the links between them as lines. The layer "My case" of the map and
// the file for Google Earth are both made of this.
const MANY = 6; // an item that is linked with more places than this would only draw a web

/**
 * { places: items with a position, lines: [{ a, b, text, sure }] } of a case. A line stands for a link between two places, or for an item
 * without a position that is linked with both, such as a company with offices in two towns. text says which one it is.
 */
export function placesOf(c = M.c) {
  const shown = c.nodes.filter(n => !n.hide),
    at = new Map(shown.map(n => [n.id, n])),
    has = n => n?.lat != null && n.lon != null,
    places = shown.filter(has),
    lines = [],
    had = new Set(),
    between = new Map(); // an item without a position -> its links with places
  const add = (a, b, text, sure) => {
    const k = [a.id, b.id].sort().join('|') + '|' + text;
    if (had.has(k) || (a.lat === b.lat && a.lon === b.lon)) return;
    had.add(k);
    lines.push({ a, b, text, sure });
  };
  for (const e of c.edges) {
    const [a, b] = [at.get(e.a), at.get(e.b)];
    if (!a || !b) continue;
    if (has(a) && has(b)) add(a, b, `${a.label} ${e.label} ${b.label}`, e.c);
    else if (has(a) || has(b)) {
      const [spot, via] = has(a) ? [a, b] : [b, a];
      (between.get(via) || between.set(via, []).get(via)).push({ spot, e });
    }
  }
  for (const [via, l] of between) {
    const own = [...new Map(l.map(x => [x.spot.id, x])).values()];
    if (own.length > MANY) continue;
    own.forEach((x, i) =>
      own.slice(i + 1).forEach(y => add(x.spot, y.spot, `both linked with ${via.label}`, Math.min(x.e.c, y.e.c, 2))),
    );
  }
  return { places, lines };
}
/* How near one has to come to see what the position of an item means, as zoomTo in js/map/layers.js, or nothing when it is a spot like any
   other. What was saved from the map says it itself. Of what came from elsewhere, or was saved before that was kept, it is told by what it is:
   wide, see middleOf(), or a kind that is seldom known to the house. */
const ROUGH = /^(event|topic|ip|vessel|aircraft)$/;
const nearness = (n, wide) =>
  n.kind === 'country' || wide ? 0 : (n.zoomTo ?? (ROUGH.test(n.kind) || n.facts.Population || n.facts.People ? 11 : undefined));
/* The country or area that an item stands in the middle of. Nobody has to look for it when something closer is known. */
const wideOf = async n => (n.zoomTo && n.kind !== 'country' ? null : middleOf(n).catch(() => null));
/** How to show one item on the map, as S.go() in js/map/map.js takes it: all of a country, and the town around an address. */
export async function viewOf(n) {
  const wide = await wideOf(n),
    zoomTo = nearness(n, wide);
  return {
    zoomTo,
    zoom: Math.max(5, Math.min(12, zoomTo ?? 12)),
    ...(wide && { box: wide.box, [n.kind === 'country' ? 'country' : 'area']: true }),
  };
}
/** The ends of a line for the map, the short way round the Earth. */
const way = ({ a, b }) => {
  const d = b.lon - a.lon;
  return [
    [a.lon, a.lat],
    [b.lon + (d > 180 ? -360 : d < -180 ? 360 : 0), b.lat],
  ];
};
/** The layer "My case", in the form that js/map/layers.js describes. */
export async function caseLayer() {
  await G.start();
  const c = M.c,
    { places, lines } = placesOf(c),
    feature = (type, coordinates, properties) => ({ type: 'Feature', geometry: { type, coordinates }, properties }),
    name = c.name || 'your open case',
    near = await Promise.all(places.map(async n => nearness(n, n.zoomTo == null && n.kind !== 'country' && (await wideOf(n))))),
    middle = places.length ? bestSide(places).at.lon : 0,
    east = n => (n.lon - middle + 540) % 360 > 180;
  return {
    type: 'points',
    mode: 'yours',
    source: 'Your own case',
    updated: Date.now(),
    n: places.length,
    lat: Float64Array.from(places, n => n.lat),
    lon: Float64Array.from(places, n => n.lon),
    rows: places,
    colors: places.map(n => n.color || KINDS[n.kind][1]),
    nocluster: true,
    own: true, // stands above all else, with its names from any height
    id: i => places[i].id,
    // drawn again only when something in it has changed
    frame: JSON.stringify([
      c.id,
      c.name,
      places.map(n => [n.id, n.label, n.kind, n.color, n.lat, n.lon, n.zoomTo, n.note, G.linked(n.id).size]),
      lines.map(l => [l.a.id, l.b.id, l.text, l.sure]),
    ]),
    note: places.length
      ? `${plural(places.length, 'item')} of “${name}” with a position${lines.length ? ', and the links between them as lines' : ''}`
      : `Nothing in “${name}” has a position yet. Save something from the map, or press “Find it on the map” on a place of the case`,
    text: places.length ? '' : 'nothing yet',
    paths: [
      ...lines.map(l => feature('LineString', way(l), { part: l.sure === 3 ? 'past' : 'ahead', i: places.indexOf(l.a) })),
      ...places.map((n, i) =>
        feature('Point', [n.lon, n.lat], { part: east(n) ? 'east' : 'time', label: n.label.slice(0, 40), i }),
      ),
    ],
    get(i) {
      const n = places[i],
        links = c.edges.filter(e => e.a === n.id || e.b === n.id),
        name = id => c.nodes.find(q => q.id === id)?.label || '';
      return {
        title: G.nameOf(n),
        kind: kindName(n.kind),
        sub: `${kindName(n.kind)} in “${c.name || c.id}”`,
        facts: [
          ...Object.entries(n.facts).slice(0, 12),
          ...links.slice(0, 8).map(e => ['Link', `${name(e.a)} ${e.label} ${name(e.b)}`]),
          links.length > 8 && ['More links', String(links.length - 8)],
        ].filter(Boolean),
        text: n.note || '',
        zoomTo: near[i],
        source: G.sources(n).join(', '),
        inCase: n.id, // it is there already, so the card offers the graph and not to save it again
        links: risky(c)(n.url) ? [] : [['Source page', n.url]],
      };
    },
  };
}
/* Shows places, and says which ones are behind the globe then. */
function look(S, l) {
  const rest = S.fitAll(l),
    names = rest.map(n => `“${G.nameOf(n)}”`);
  if (!rest.length) return;
  toast(
    `${rest.length > 3 ? `${rest.length} of the ${l.length} places are` : `${names.join(' and ')} ${rest.length > 1 ? 'are' : 'is'}`} on the other side of the Earth.`,
    null,
    { t: 'Turn it there', run: () => show(S, rest) },
  );
}
async function show(S, l) {
  const [w, s, e, n] = boxOf(l);
  if (e - w > 0.02 || n - s > 0.02) return look(S, l);
  // one place, or several in one street: as near as the one that is known best
  const { box, zoom } = (await Promise.all(l.map(viewOf))).reduce((a, b) => (b.zoom > a.zoom ? b : a));
  if (box && box[2] - box[0] < 170) S.fit(box);
  else S.fly([(w + e) / 2, (s + n) / 2], box ? 2.2 : zoom);
}
/** Shows the case on the world map. ids: only as far as these items reach. Gives how many places there are. */
export async function showCase(ids) {
  const { places } = placesOf(),
    want = ids ? places.filter(n => ids.has(n.id)) : [],
    l = want.length ? want : places;
  if (!l.length) return 0;
  location.hash = '#/map/world';
  const S = (await import('../map/map.js')).worldView();
  S.setModule('world'); // its other layers may take their time
  S.select(null);
  await S.redraw('mycase');
  await show(S, l);
  return l.length;
}

/* ---- a file for Google Earth and other maps ---- */
const esc = s =>
  String(s ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
/* KML writes a colour as alpha, blue, green, red. */
const abgr = c => {
  const [, r, g, b] = /^#(..)(..)(..)/.exec(c.length === 4 ? c.replace(/[^#]/g, '$&$&') : c) || [0, 'b7', '8e', 'f6'];
  return ('ff' + b + g + r).toLowerCase();
};
const DAY = /^\d{4}(-\d\d(-\d\d)?)?$/;
/** The places of a case and the lines between them as a KML file. Throws when it has none. */
export function kml(c) {
  const { places, lines } = placesOf(c);
  if (!places.length)
    throw new Error(
      'Nothing in this case has a position yet. Press “Find it on the map” on a place, or save something from the map.',
    );
  const kinds = [...new Set(places.map(n => n.kind))],
    spot = n => `${n.lon},${n.lat},0`,
    about = n =>
      [
        kindName(n.kind),
        ...Object.entries(n.facts).map(([k, v]) => `${k}: ${v}`),
        n.note && `Note: ${n.note}`,
        n.url,
        `Source: ${G.sources(n).join(', ')}`,
      ]
        .filter(Boolean)
        .join('\n'),
    day = n => {
      const [d, end] = [n.facts.Date, n.kind === 'event' && n.facts.Until].map(x => String(x || '').slice(0, 10));
      return !DAY.test(d)
        ? ''
        : DAY.test(end)
          ? `<TimeSpan><begin>${d}</begin><end>${end}</end></TimeSpan>`
          : `<TimeStamp><when>${d}</when></TimeStamp>`;
    };
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
<name>${esc(c.name || c.id)}</name>
${c.objective ? `<description>${esc(c.objective)}</description>\n` : ''}${kinds
    .map(
      k =>
        `<Style id="${k}"><IconStyle><color>${abgr(KINDS[k][1])}</color><Icon><href>https://maps.google.com/mapfiles/kml/paddle/wht-blank.png</href></Icon></IconStyle></Style>`,
    )
    .join('\n')}
<Style id="l3"><LineStyle><color>fff68eb7</color><width>3</width></LineStyle></Style>
<Style id="l2"><LineStyle><color>99f68eb7</color><width>2</width></LineStyle></Style>
<Style id="l1"><LineStyle><color>66ffffff</color><width>1</width></LineStyle></Style>
${kinds
  .map(
    k => `<Folder><name>${esc(kindName(k))}</name>
${places
  .filter(n => n.kind === k)
  .map(
    n =>
      `<Placemark><name>${esc(G.nameOf(n))}</name><description>${esc(about(n))}</description>${day(n)}<styleUrl>#${k}</styleUrl><Point><coordinates>${spot(n)}</coordinates></Point></Placemark>`,
  )
  .join('\n')}
</Folder>`,
  )
  .join('\n')}
${
  lines.length
    ? `<Folder><name>Links</name>
${lines.map(l => `<Placemark><name>${esc(l.text)}</name><description>${esc(G.sureName(l.sure))}</description><styleUrl>#l${l.sure}</styleUrl><LineString><tessellate>1</tessellate><coordinates>${spot(l.a)} ${spot(l.b)}</coordinates></LineString></Placemark>`).join('\n')}
</Folder>
`
    : ''
}</Document>
</kml>
`;
}
