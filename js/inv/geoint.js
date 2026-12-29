import { h, set, panel, btn, tabs, facts, link, num, copy, toast, pickFile, spinner, table, when, plural } from '../core/dom.js';
import { get } from '../core/net.js';
import { parseCoords, findPlaces, km, sun, compass, nearestCity, dest } from '../core/geo.js';
import { overpass, osmLink } from '../map/layers.js';
import { maplibregl, baseStyle } from '../map/map.js';
import * as G from './model.js';
const bearing = (a, b) => {
  const R = Math.PI / 180,
    y = Math.sin((b[1] - a[1]) * R) * Math.cos(b[0] * R),
    x = Math.cos(a[0] * R) * Math.sin(b[0] * R) - Math.sin(a[0] * R) * Math.cos(b[0] * R) * Math.cos((b[1] - a[1]) * R);
  return (Math.atan2(y, x) / R + 360) % 360;
};
const dms = (v, p, n) => {
  const a = Math.abs(v),
    d = Math.floor(a),
    m = Math.floor((a - d) * 60);
  return `${d}°${m}′${((a - d - m / 60) * 3600).toFixed(1)}″${v < 0 ? n : p}`;
};
function utm(lat, lon) {
  const z = Math.floor((lon + 180) / 6) + 1,
    R = Math.PI / 180,
    a = 6378137,
    e2 = 0.00669438,
    k = 0.9996,
    f = lat * R,
    l = (lon - (z * 6 - 183)) * R,
    N = a / Math.sqrt(1 - e2 * Math.sin(f) ** 2),
    T = Math.tan(f) ** 2,
    ep = e2 / (1 - e2),
    C = ep * Math.cos(f) ** 2,
    A = Math.cos(f) * l,
    Mm =
      a *
      ((1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256) * f -
        ((3 * e2) / 8 + (3 * e2 * e2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * f) +
        ((15 * e2 * e2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * f) -
        ((35 * e2 ** 3) / 3072) * Math.sin(6 * f));
  const E = k * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120) + 5e5,
    n =
      k *
        (Mm +
          N *
            Math.tan(f) *
            ((A * A) / 2 +
              ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 +
              ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720)) +
      (lat < 0 ? 1e7 : 0);
  return `${z}${lat < 0 ? 'S' : 'N'} ${E.toFixed(0)} ${n.toFixed(0)}`;
}
const FIND = [
  ['man_made=surveillance', 'Security cameras'],
  ['man_made=communications_tower', 'Radio masts'],
  ['aeroway=aerodrome', 'Airfields'],
  ['military', 'Military sites'],
  ['power=substation', 'Substations'],
  ['amenity=place_of_worship', 'Places of worship'],
  ['railway=station', 'Railway stations'],
  ['bridge:structure', 'Bridges'],
  ['man_made=water_tower', 'Water towers'],
  ['amenity=fuel', 'Petrol stations'],
  ['tourism=viewpoint', 'Viewpoints'],
  ['historic=monument', 'Monuments'],
];
export function geoTab() {
  const mapB = h('div', { style: { flex: 1, minHeight: 0, position: 'relative' } }),
    bar = h('div', { class: 'gbar' }),
    sideB = h('div'),
    wrap = h('div', { class: 'gwrap' }, bar, mapB);
  let map,
    pin = null,
    marker,
    way = [],
    tab = 'spot',
    imports = 0;
  const el = h(
    'div',
    { class: 'desk two' },
    h(
      'div',
      { class: 'stack' },
      (() => {
        const q = h('input', { placeholder: 'Coordinates, map link or place', 'aria-label': 'Coordinates, map link or place' });
        const p = panel(
          'Geoint',
          [
            h(
              'form',
              {
                class: 'row nowrap',
                onsubmit: async e => {
                  e.preventDefault();
                  const c = parseCoords(q.value),
                    [r] = c ? [{ lat: c[0], lon: c[1], zoom: 16 }] : await findPlaces(q.value);
                  if (!r) return toast('Not found');
                  drop(r.lat, r.lon);
                  map.flyTo({ center: [r.lon, r.lat], zoom: r.zoom || 14 });
                },
              },
              q,
              btn('Go', null, 'hot', { type: 'submit' }),
            ),
            h('p', { class: 'fine', style: { margin: '6px 0' } }, 'Or click the map to drop a pin.'),
            tabs(
              [
                ['spot', 'Spot'],
                ['sun', 'Sun and shadow'],
                ['find', 'Nearby'],
                ['more', 'Import'],
              ],
              tab,
              x => {
                tab = x;
                side();
              },
            ),
            sideB,
          ],
          { hide: false },
        );
        p.classList.add('fill');
        return p;
      })(),
    ),
    wrap,
  );
  const fc = f => ({ type: 'FeatureCollection', features: f }),
    src = (id, data, layers) => {
      if (map.getSource(id)) return map.getSource(id).setData(data);
      map.addSource(id, { type: 'geojson', data });
      layers.forEach(l => map.addLayer({ source: id, ...l }));
    };
  function init() {
    const st = baseStyle({ globe: false });
    st.layers = st.layers.filter(l => l.id !== 'b3d');
    map = new maplibregl.Map({ container: mapB, style: st, center: [10, 30], zoom: 1.6, attributionControl: { compact: true } });
    if (innerWidth < 861)
      map.once('load', () => mapB.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
    map.addControl(new maplibregl.NavigationControl({}), 'top-right');
    map.addControl(new maplibregl.ScaleControl({}), 'bottom-left');
    map.on('click', e => {
      const p = e.lngLat.wrap();
      if (measuring) {
        ruler.push([p.lat, p.lng]);
        return drawRuler();
      }
      drop(p.lat, p.lng);
    });
    get('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json', {
      src: 'Esri World Imagery Wayback',
      ttl: 864e5,
    })
      .then(j => {
        way = Object.entries(j)
          .map(([id, v]) => ({
            id,
            d: v.itemTitle.match(/\d{4}-\d\d-\d\d/)?.[0],
            u: v.itemURL.replace('{level}', '{z}').replace('{row}', '{y}').replace('{col}', '{x}'),
          }))
          .filter(x => x.d)
          .sort((a, b) => a.d.localeCompare(b.d));
        const l = h('b', { class: 'mono' }, 'Newest'),
          r = h('input', {
            type: 'range',
            min: 0,
            max: way.length,
            value: way.length,
            'aria-label': 'Date of the satellite picture',
            style: { flex: 1, minWidth: '120px' },
          });
        let t;
        r.oninput = () => {
          const w = way[r.value];
          l.textContent = w ? w.d : 'Newest';
          clearTimeout(t);
          t = setTimeout(() => {
            if (map.getLayer('way')) {
              map.removeLayer('way');
              map.removeSource('way');
            }
            if (w) {
              map.addSource('way', { type: 'raster', tiles: [w.u], tileSize: 256, maxzoom: 19, attribution: 'Esri Wayback' });
              map.addLayer({ id: 'way', type: 'raster', source: 'way' }, 'slot-area');
            }
          }, 250);
        };
        bar.append(h('span', { class: 'note' }, 'Satellite picture from'), r, l);
      })
      .catch(() => {});
    const mb = btn(
        'Measure',
        () => {
          measuring = !measuring;
          ruler = [];
          mb.setAttribute('aria-pressed', measuring);
          drawRuler();
        },
        'sm',
        { 'aria-pressed': false },
      ),
      rl = h('span', { class: 'mono' });
    bar.append(mb, rl);
    let measuring = false,
      ruler = [];
    const drawRuler = () => {
      let d = 0;
      for (let i = 1; i < ruler.length; i++) d += km(...ruler[i - 1], ...ruler[i]);
      rl.textContent =
        ruler.length > 1
          ? `${d < 1 ? (d * 1e3).toFixed(1) + ' m' : d.toFixed(2) + ' km'}, direction ${bearing(ruler.at(-2), ruler.at(-1)).toFixed(0)}°`
          : measuring
            ? 'Click two or more points'
            : '';
      src(
        'ruler',
        fc(
          ruler.length > 1
            ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: ruler.map(p => [p[1], p[0]]) }, properties: {} }]
            : [],
        ),
        [{ id: 'ruler', type: 'line', paint: { 'line-color': '#ffd873', 'line-width': 3 } }],
      );
    };
  }
  function drop(lat, lon) {
    pin = { lat, lon };
    marker?.remove();
    marker = new maplibregl.Marker({ color: '#ff8552', draggable: true }).setLngLat([lon, lat]).addTo(map);
    marker.on('dragend', () => {
      const p = marker.getLngLat();
      drop(p.lat, p.lng);
    });
    side();
  }
  const addG = (label, o) => {
    G.step();
    const n = G.add('place', label, o);
    G.changed();
    G.pick([n.id]);
    toast('Added to the graph');
  };
  async function side() {
    if (tab === 'more') return more();
    if (!pin) return set(sideB, h('p', { class: 'note', style: { padding: '10px 0' } }, 'Drop a pin first.'));
    const { lat, lon } = pin,
      at = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    if (tab === 'spot') {
      const el2 = h('span', '…'),
        pl = h('span', '…'),
        city = h('span', '…');
      set(
        sideB,
        facts([
          ['Coordinates', at],
          ['Degrees', `${dms(lat, 'N', 'S')} ${dms(lon, 'E', 'W')}`],
          ['UTM', utm(lat, lon)],
          ['Address', pl],
          ['Nearest city', city],
          ['Height', el2],
        ]),
        h(
          'div',
          { class: 'row' },
          btn('Copy', () => copy(at), 'sm'),
          btn(
            'Add to graph',
            () =>
              addG(pl.textContent.length > 3 ? pl.textContent.split(',').slice(0, 2).join(',') : at, {
                lat,
                lon,
                facts: { Coordinates: at },
                by: 'Geoint',
              }),
            'sm hot',
          ),
        ),
        h('h3', 'Same spot elsewhere'),
        h(
          'div',
          { class: 'row', style: { gap: '4px 12px' } },
          [
            ['Google Maps', `https://www.google.com/maps/@${lat},${lon},300m/data=!3m1!1e3`],
            ['Street View', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`],
            ['Bing', `https://www.bing.com/maps?cp=${lat}~${lon}&lvl=18&style=a`],
            ['Yandex', `https://yandex.com/maps/?ll=${lon},${lat}&z=17&l=sat`],
            ['OpenStreetMap', `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`],
            ['Copernicus', `https://browser.dataspace.copernicus.eu/?zoom=14&lat=${lat}&lng=${lon}`],
            ['Mapillary', `https://www.mapillary.com/app/?lat=${lat}&lng=${lon}&z=16`],
            ['Zoom Earth', `https://zoom.earth/#view=${lat},${lon},10z`],
          ].map(([a, b]) => link(a, b)),
        ),
      );
      nearestCity(lat, lon).then(c => {
        city.textContent = c ? `${c.name}, ${c.d.toFixed(0)} km` : 'None within 300 km';
      });
      get(`https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}`, {
        src: 'Open-Meteo',
        ttl: 36e5,
      })
        .then(j => {
          el2.textContent = num(Math.round(j.elevation[0])) + ' m above sea level';
        })
        .catch(e => {
          el2.textContent = e.message;
        });
      get(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`, {
        src: 'Nominatim (OpenStreetMap search)',
        ttl: 36e5,
      })
        .then(j => {
          pl.textContent = j.display_name || 'None';
        })
        .catch(e => {
          pl.textContent = e.message;
        });
    }
    if (tab === 'sun') {
      const d = h('input', {
          type: 'datetime-local',
          value: new Date(Date.now()).toISOString().slice(0, 16),
          'aria-label': 'Date and time in UTC',
        }),
        o = h('div'),
        so = h('div'),
        dir = h('input', {
          type: 'number',
          min: 0,
          max: 360,
          placeholder: 'Direction the shadow points, °',
          'aria-label': 'Direction the shadow points in degrees',
        }),
        len = h('input', {
          type: 'number',
          min: 0,
          step: 0.01,
          placeholder: 'Shadow length ÷ height (optional)',
          'aria-label': 'Shadow length divided by height',
        }),
        day2 = h('input', { type: 'date', value: new Date().toISOString().slice(0, 10), 'aria-label': 'Date' });
      const go = () => {
        const t = new Date(d.value + 'Z'),
          s = sun(+t, lat, lon),
          up = s.alt > 0;
        let r = null,
          st = null,
          best = [-90];
        const d0 = Date.parse(d.value.slice(0, 10) + 'T12:00Z') - (lon / 15) * 36e5 - 432e5;
        for (let m = 0; m <= 1440; m += 2) {
          const a = sun(d0 + m * 6e4, lat, lon).alt;
          if (r == null && a > -0.83) r = m;
          if (r != null && a > -0.83) st = m;
          if (a > best[0]) best = [a, m];
        }
        const hm = m => (m == null ? 'None' : new Date(d0 + m * 6e4).toISOString().slice(11, 16) + ' UTC');
        set(
          o,
          facts([
            ['Sun height', s.alt.toFixed(1) + '°'],
            ['Sun direction', `${s.az.toFixed(1)}° (${compass(s.az)})`],
            ['Shadow points', up ? `${((s.az + 180) % 360).toFixed(1)}° (${compass(s.az + 180)})` : 'No shadow, the Sun is down'],
            ['Shadow length', up ? (1 / Math.tan((s.alt * Math.PI) / 180)).toFixed(2) + ' × the height' : ''],
            ['Sunrise', hm(r)],
            ['Highest', `${hm(best[1])}, ${best[0].toFixed(0)}°`],
            ['Sunset', hm(st)],
          ]),
        );
        const L = (a, c, k) => {
            const e = dest(lat, lon, a, k);
            return { type: 'Feature', geometry: { type: 'LineString', coordinates: [[lon, lat], e] }, properties: { c } };
          },
          k = Math.max(0.02, 40000 / 2 ** map.getZoom() / 6);
        src('sun', fc(up ? [L(s.az, '#ffd873', k), L(s.az + 180, '#0b0f1a', k)] : []), [
          { id: 'sun', type: 'line', paint: { 'line-color': ['get', 'c'], 'line-width': 5 } },
        ]);
      };
      const solve = () => {
        const a = +dir.value,
          hits = [],
          d0 = Date.parse(day2.value + 'T12:00Z') - (lon / 15) * 36e5 - 432e5;
        if (dir.value === '' && len.value === '')
          return set(so, h('p', { class: 'err' }, 'Give a direction, a length, or both.'));
        let prev = null,
          run = null;
        for (let m = 0; m < 1440; m++) {
          const s = sun(d0 + m * 6e4, lat, lon);
          if (s.alt < 1) {
            run = null;
            continue;
          }
          const e1 = dir.value === '' ? 0 : Math.abs(((((s.az + 180 - a) % 360) + 540) % 360) - 180),
            e2 = len.value === '' ? 0 : Math.abs(1 / Math.tan((s.alt * Math.PI) / 180) / len.value - 1);
          if (e1 < 2.5 && e2 < 0.08) {
            if (!run) hits.push((run = [m, m]));
            run[1] = m;
          } else run = null;
        }
        const f = m => new Date(d0 + m * 6e4).toISOString().slice(11, 16);
        set(
          so,
          hits.length
            ? hits.map(r => h('p', h('b', `Between ${f(r[0])} and ${f(r[1])} UTC`)))
            : h('p', { class: 'note' }, 'No time that day fits. Check the date or the measurements.'),
          h('p', { class: 'fine' }, 'Fits within 2.5° and 8% of the length. Assumes level ground and an upright object.'),
        );
      };
      d.onchange = go;
      set(
        sideB,
        h('label', { class: 'f', style: { marginTop: '8px' } }, 'Date and time (UTC)', d),
        o,
        h('h3', 'What time was it? Work it out from a shadow'),
        h(
          'form',
          {
            class: 'col',
            onsubmit: e => {
              e.preventDefault();
              solve();
            },
          },
          day2,
          dir,
          len,
          btn('Work out the time', null, 'hot', { type: 'submit' }),
        ),
        so,
      );
      go();
    }
    if (tab === 'find') {
      const sl = h(
          'select',
          { 'aria-label': 'What to find' },
          FIND.map(([k, n]) => h('option', { value: k }, n)),
        ),
        r = h(
          'select',
          { 'aria-label': 'How far', style: { width: 'auto' } },
          [0.5, 1, 3, 10, 25].map(x => h('option', { value: x, selected: x === 3 }, `${x} km`)),
        ),
        o = h('div');
      set(
        sideB,
        h(
          'form',
          {
            class: 'row nowrap',
            style: { marginTop: '8px' },
            onsubmit: async e => {
              e.preventDefault();
              set(o, spinner('Asking OpenStreetMap…'));
              try {
                const [k, v] = sl.value.split('=');
                const l = (
                  await overpass(
                    `[out:json][timeout:25];nwr["${k}"${v ? `="${v}"` : ''}](around:${r.value * 1e3},${lat},${lon});out center tags 120;`,
                  )
                )
                  .map(x => ({ x, la: x.lat ?? x.center?.lat, lo: x.lon ?? x.center?.lon }))
                  .filter(q => q.la)
                  .map(q => ({
                    ...q,
                    n: q.x.tags?.['name:en'] || q.x.tags?.name || sl.selectedOptions[0].textContent.replace(/s$/, ''),
                    d: km(lat, lon, q.la, q.lo),
                  }))
                  .sort((a, b) => a.d - b.d);
                src(
                  'found',
                  fc(
                    l.map(q => ({
                      type: 'Feature',
                      geometry: { type: 'Point', coordinates: [q.lo, q.la] },
                      properties: { n: q.n },
                    })),
                  ),
                  [
                    {
                      id: 'found',
                      type: 'circle',
                      paint: {
                        'circle-radius': 7,
                        'circle-color': '#57e0a5',
                        'circle-stroke-color': '#0b0f1a',
                        'circle-stroke-width': 2,
                      },
                    },
                  ],
                );
                set(
                  o,
                  h('p', { class: 'note' }, plural(l.length, 'result')),
                  table(
                    [
                      { t: 'Name', f: q => q.n },
                      { t: 'Away', n: 1, f: q => (q.d < 1 ? (q.d * 1e3).toFixed(0) + ' m' : q.d.toFixed(1) + ' km') },
                      { t: 'Direction', f: q => compass(bearing([lat, lon], [q.la, q.lo])) },
                      { t: '', f: q => link('OSM', osmLink(q.x)) },
                    ],
                    l,
                    { onpick: q => map.flyTo({ center: [q.lo, q.la], zoom: 17 }) },
                  ),
                );
              } catch (err) {
                set(o, h('p', { class: 'err' }, err.message));
              }
            },
          },
          sl,
          r,
          btn('Find', null, 'hot', { type: 'submit' }),
        ),
        o,
      );
    }
  }
  function more() {
    set(
      sideB,
      h(
        'div',
        { class: 'col', style: { marginTop: '10px' } },
        h(
          'p',
          { class: 'note' },
          'Show a track or a set of places from a GPX, KML or GeoJSON file. The file stays on this device.',
        ),
        btn(
          'Choose a file',
          async () => {
            const f = await pickFile('.gpx,.kml,.geojson,.json');
            if (!f) return;
            try {
              const t = await f.text();
              let g;
              if (/^\s*[{[]/.test(t)) {
                g = JSON.parse(t);
                g =
                  g.type === 'FeatureCollection'
                    ? g
                    : fc([g.type === 'Feature' ? g : { type: 'Feature', geometry: g, properties: {} }]);
              } else {
                const x = new DOMParser().parseFromString(t, 'text/xml');
                if (x.querySelector('parsererror')) throw new Error('This file cannot be read.');
                const P = e => [+e.getAttribute('lon'), +e.getAttribute('lat')],
                  F = (type, coordinates, name) => ({ type: 'Feature', geometry: { type, coordinates }, properties: { name } });
                g = fc([
                  ...[...x.getElementsByTagName('trkseg'), ...x.getElementsByTagName('rte')].map(s =>
                    F('LineString', [...s.querySelectorAll('trkpt,rtept')].map(P), 'Track'),
                  ),
                  ...[...x.getElementsByTagName('wpt')].map(w => F('Point', P(w), w.querySelector('name')?.textContent)),
                  ...[...x.getElementsByTagName('Placemark')]
                    .map(p => {
                      const c = p
                        .querySelector('coordinates')
                        ?.textContent.trim()
                        .split(/\s+/)
                        .map(s => s.split(',').slice(0, 2).map(Number));
                      return (
                        c?.length &&
                        (c.length > 1
                          ? F('LineString', c, p.querySelector('name')?.textContent)
                          : F('Point', c[0], p.querySelector('name')?.textContent))
                      );
                    })
                    .filter(Boolean),
                ]);
              }
              const pts = g.features
                .flatMap(q =>
                  q.geometry.type === 'Point'
                    ? [q.geometry.coordinates]
                    : q.geometry.coordinates.flat(Infinity).reduce((a, v, i, s) => (i % 2 ? a : [...a, [v, s[i + 1]]]), []),
                )
                .filter(c => Math.abs(c[1]) <= 90);
              if (!pts.length) throw new Error('No positions in this file.');
              const id = 'imp' + imports++;
              map.addSource(id, { type: 'geojson', data: g });
              map.addLayer({ id: id + 'l', type: 'line', source: id, paint: { 'line-color': '#ff9ecb', 'line-width': 3.5 } });
              map.addLayer({
                id: id + 'p',
                type: 'circle',
                source: id,
                filter: ['==', ['geometry-type'], 'Point'],
                paint: {
                  'circle-color': '#ff9ecb',
                  'circle-radius': 6,
                  'circle-stroke-width': 2,
                  'circle-stroke-color': '#0b0f1a',
                },
              });
              const X = pts.map(p => p[0]),
                Y = pts.map(p => p[1]);
              map.fitBounds(
                [
                  [Math.min(...X), Math.min(...Y)],
                  [Math.max(...X), Math.max(...Y)],
                ],
                { padding: 50, maxZoom: 16 },
              );
              let d = 0;
              for (const q of g.features)
                if (q.geometry.type === 'LineString')
                  for (let i = 1; i < q.geometry.coordinates.length; i++) {
                    const [a, b] = [q.geometry.coordinates[i - 1], q.geometry.coordinates[i]];
                    d += km(a[1], a[0], b[1], b[0]);
                  }
              sideB.append(
                h(
                  'div',
                  { style: { marginTop: '8px' } },
                  h('b', f.name),
                  facts([
                    ['Shapes', g.features.length],
                    ['Points', num(pts.length)],
                    ['Length', d ? d.toFixed(1) + ' km' : ''],
                  ]),
                  btn(
                    'Add its places to the graph',
                    () => {
                      G.step();
                      const l = g.features.filter(q => q.geometry.type === 'Point').slice(0, 100);
                      (l.length
                        ? l
                        : [
                            { geometry: { coordinates: pts[0] }, properties: { name: 'Start of ' + f.name } },
                            { geometry: { coordinates: pts.at(-1) }, properties: { name: 'End of ' + f.name } },
                          ]
                      ).forEach((q, i) =>
                        G.add('place', q.properties?.name || `${f.name} ${i + 1}`, {
                          lat: q.geometry.coordinates[1],
                          lon: q.geometry.coordinates[0],
                          by: f.name,
                        }),
                      );
                      G.changed();
                      toast('Added to the graph');
                    },
                    'sm',
                  ),
                ),
              );
            } catch (e) {
              toast(e.message);
            }
          },
          'hot',
        ),
      ),
    );
  }
  el.shown = () => {
    if (!map)
      requestAnimationFrame(() => {
        init();
        side();
      });
    else map.resize();
  };
  el.drop = drop;
  return el;
}
