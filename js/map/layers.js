// The layer catalogue. Each layer says where its data comes from and how to describe one item.
import { get, snap, hasRelay } from '../core/net.js';
import { byCode, countries, km } from '../core/geo.js';
import { num, big, usd, ago, when, day, regionName } from '../core/dom.js';
import { get as pref } from '../core/store.js';

/* A point set: positions in typed arrays, descriptions made only when asked for. */
export function points(rows, la, lo, describe, meta = {}) {
  const ok = rows.filter(r => Number.isFinite(la(r)) && Number.isFinite(lo(r))),
    n = ok.length;
  const lat = new Float64Array(n),
    lon = new Float64Array(n);
  ok.forEach((r, i) => {
    lat[i] = la(r);
    lon[i] = lo(r);
  });
  return { type: 'points', n, lat, lon, rows: ok, get: i => describe(ok[i]), ...meta };
}
const fromSnap = s => ({ mode: 'copy', updated: s.updated, source: s.source, url: s.url });
const live = (source, url) => ({ mode: 'live', updated: Date.now(), source, url });
const F = (f, props) => ({ type: 'Feature', geometry: f, properties: props });
const geom = c => ({ type: c.t, coordinates: c.g });

/* ---- OpenStreetMap through Overpass, for the area in view ---- */
const OVER = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
let ov = 0;
export async function overpass(q) {
  let last;
  for (let i = 0; i < OVER.length; i++) {
    const h = OVER[(ov + i) % OVER.length];
    try {
      const j = await get(h, {
        method: 'POST',
        body: new URLSearchParams({ data: q }),
        src: 'Overpass (OpenStreetMap)',
        ttl: 3e5,
        timeout: 22000,
      });
      if (j.remark && !j.elements.length) throw new Error('OpenStreetMap is busy');
      ov = (ov + i) % OVER.length;
      return j.elements;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}
export const osmLink = e => `https://www.openstreetmap.org/${e.type}/${e.id}`;
const box = b => [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map(x => x.toFixed(4)).join(',');
function osmCam(e) {
  const t = e.tags || {},
    type = t['surveillance:type'] || 'camera',
    plate = /ALPR/i.test(type);
  return {
    title: plate
      ? 'License plate reader'
      : type === 'gunshot_detector'
        ? 'Gunshot microphone'
        : type === 'guard'
          ? 'Guard post'
          : 'Security camera',
    made: t.manufacturer || t.brand,
    run: t.operator,
    kind: t['camera:type'] || type,
    dir: parseFloat(t.direction ?? t['camera:direction']),
    facts: [
      ['Made by', t.manufacturer || t.brand],
      ['Run by', t.operator],
      ['Kind', t['camera:type']],
      ['Watches', t.surveillance],
      ['Area', t['surveillance:zone']],
      ['Mounted on', t['camera:mount']],
      ['Direction', t.direction || t['camera:direction']],
      ['Mapped as', `${e.type} ${e.id}`],
    ],
    links: [['See it on OpenStreetMap', osmLink(e)]],
    source: 'OpenStreetMap volunteers',
  };
}
const grid = (id, title, text, zoomTo) => async () => {
  const s = await snap(id);
  return {
    ...points(
      s.data.rows,
      r => r[0],
      r => r[1],
      r => ({ title: `${num(r[2])} ${title}`, sub: 'in this square', text, zoomTo }),
      fromSnap(s),
    ),
    weight: s.data.rows.map(r => r[2]),
    total: s.data.total,
  };
};

/* ---- plate readers ---- */
const alprLayer = brand => async () => {
  const s = await snap('alpr'),
    { rows, brand: B, op: O } = s.data,
    only = brand && B.map((b, i) => (brand.test(b) ? i : -1)).filter(i => i >= 0);
  const use = only ? rows.filter(r => only.includes(r[3])) : rows;
  return {
    ...points(
      use,
      r => r[0],
      r => r[1],
      r => ({
        title: 'License plate reader',
        sub: B[r[3]] || 'Maker not recorded',
        made: B[r[3]],
        run: O[r[4]],
        kind: 'Plate reader',
        dir: r[2] < 0 ? NaN : r[2],
        text: 'Photographs passing cars and records the plate, time and place.',
        facts: [
          ['Made by', B[r[3]]],
          ['Run by', O[r[4]] || 'Not recorded'],
          ['Faces', r[2] >= 0 ? r[2] + '°' : 'Not recorded'],
        ],
        links: [['See it on DeFlock', `https://deflock.me/map#map=17/${r[0]}/${r[1]}`]],
      }),
      fromSnap(s),
    ),
    dirs: use.map(r => r[2]),
  };
};
/* ---- police technology ---- */
const TECH = {
  bwc: 'Body-worn Cameras',
  gun: 'Gunshot Detection',
  alprp: 'Automated License Plate Readers',
  drone: 'Drones',
  face: 'Face Recognition',
  stingray: 'Cell-site Simulator',
  rtcc: 'Real-Time Crime Center',
  fusionc: 'Fusion Center',
  reg: 'Camera Registry',
  predict: 'Software-Directed Policing',
  video: 'Video Analytics',
  search: 'Third-party Investigative Platforms',
};
const tech = k => async () => {
  const s = await snap('atlas'),
    id = s.data.tech.indexOf(TECH[k]),
    rows = s.data.rows.filter(r => r[0] === id);
  return points(
    rows,
    r => r[4],
    r => r[5],
    r => ({
      title: r[1],
      sub: `${r[2]}, ${r[3]}`,
      run: r[1],
      made: s.data.vendor[r[6]],
      kind: TECH[k],
      text: r[7],
      facts: [
        ['Technology', TECH[k]],
        ['Vendor', s.data.vendor[r[6]]],
        ['Place', `${r[2]}, ${r[3]}`],
        ['Position', 'Centre of the town, not the device'],
      ],
      links: [
        ['Read the source', r[8]],
        ['Atlas of Surveillance', 'https://atlasofsurveillance.org/'],
      ],
      send: ['org', r[1]],
    }),
    { ...fromSnap(s), all: rows.length },
  );
};

/* ---- things known only by country ---- */
async function byCountry(rows, code, describe, meta) {
  const m = await byCode(),
    g = new Map();
  for (const r of rows)
    for (const c of [code(r)].flat()) {
      const k = m.get(String(c || '').toUpperCase()) || m.get(String(c || '').toLowerCase());
      if (k) (g.get(k) || g.set(k, []).get(k)).push(r);
    }
  const list = [...g];
  return {
    ...points(
      list,
      x => x[0].y,
      x => x[0].x,
      x => describe(x[0], x[1]),
      meta,
    ),
    weight: list.map(x => x[1].length),
    total: rows.length,
  };
}
const lines = (rows, f) => rows.slice(0, 12).map(f).join('\n');

/* ---- satellites ---- */
let sat;
export async function satellites() {
  sat ||= import('../../vendor/satellite.js');
  const S = await sat;
  const f = await snap('sats'),
    all = f.data.map(o => ({ o, kind: o.kind, rec: S.json2satrec(o) }));
  const at = (x, t) => {
    const p = S.propagate(x.rec, t)?.position;
    if (!p) return null;
    const g = S.eciToGeodetic(p, S.gstime(t));
    return [S.degreesLong(g.longitude), S.degreesLat(g.latitude), g.height];
  };
  const now = new Date(),
    pos = all.map(x => ({ x, p: at(x, now) })).filter(q => q.p);
  return {
    ...points(
      pos,
      q => q.p[1],
      q => q.p[0],
      q => {
        const m = +q.x.o.MEAN_MOTION;
        return {
          title: q.x.o.OBJECT_NAME,
          sub: q.x.kind,
          kind: q.x.kind,
          facts: [
            ['Height', num(Math.round(q.p[2])) + ' km'],
            ['One orbit takes', (1440 / m).toFixed(0) + ' min'],
            ['Tilt of orbit', q.x.o.INCLINATION.toFixed(1) + '°'],
            ['Catalogue number', q.x.o.NORAD_CAT_ID],
            ['Launch', q.x.o.OBJECT_ID],
          ],
          text: 'Position worked out from the latest published orbit.',
          links: [['On N2YO', 'https://www.n2yo.com/satellite/?s=' + q.x.o.NORAD_CAT_ID]],
          track: Array.from({ length: 96 }, (_, i) => at(q.x, new Date(+now + (i * 6e4 * (1440 / m)) / 95)))
            .filter(Boolean)
            .map(p => [p[0], p[1]]),
        };
      },
    ),
    ...live(`CelesTrak, orbits from ${ago(f.updated)}`, 'https://celestrak.org/'),
  };
}
/* ---- cell towers ---- */
const RAD = ['GSM (2G)', 'UMTS (3G)', 'LTE (4G)', 'NR (5G)', 'CDMA', 'Other'];
async function cellTiles(b) {
  const out = [];
  for (let a = Math.floor(b.getSouth()); a <= Math.floor(b.getNorth()); a++)
    for (let o = Math.floor(b.getWest()); o <= Math.floor(b.getEast()); o++) {
      let buf;
      try {
        buf = await get(`data/cells/${a}_${o}.bin.gz`, { as: 'buffer', ttl: 36e5, src: 'file:cells' });
      } catch (e) {
        if (e.status === 404) continue;
        throw e;
      }
      const v = new DataView(
        await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
      );
      for (let i = 0; i < v.byteLength; i += 30) {
        const la = a + v.getUint16(i, true) / 65535,
          lo = o + v.getUint16(i + 2, true) / 65535;
        if (la < b.getSouth() || la > b.getNorth() || lo < b.getWest() || lo > b.getEast()) continue;
        out.push([
          la,
          lo,
          v.getUint8(i + 4),
          v.getUint16(i + 6, true),
          v.getUint16(i + 8, true),
          v.getUint32(i + 10, true),
          v.getFloat64(i + 14, true),
          v.getUint32(i + 22, true),
          v.getUint16(i + 26, true),
          v.getUint16(i + 28, true),
        ]);
      }
    }
  return out;
}
const NET = {
  '310-410': 'AT&T',
  '310-260': 'T-Mobile US',
  '311-480': 'Verizon',
  '312-530': 'Sprint',
  '313-100': 'FirstNet (AT&T)',
  '310-120': 'Sprint',
  '234-10': 'O2 UK',
  '234-15': 'Vodafone UK',
  '234-20': 'Three UK',
  '234-30': 'EE',
  '262-1': 'Telekom Deutschland',
  '262-2': 'Vodafone DE',
  '262-3': 'O2 DE',
  '208-1': 'Orange F',
  '208-10': 'SFR',
  '208-15': 'Free',
  '208-20': 'Bouygues',
  '302-720': 'Rogers',
  '302-610': 'Bell',
  '302-220': 'Telus',
  '505-1': 'Telstra',
  '505-2': 'Optus',
  '505-3': 'Vodafone AU',
  '440-10': 'NTT Docomo',
  '440-20': 'SoftBank',
  '404-45': 'Airtel',
  '405-857': 'Jio',
};

const GIBS = (l, z, t = 'default', ext = 'jpg') => [
  `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${l}/default/${t}/GoogleMapsCompatible_Level${z}/{z}/{y}/{x}.${ext}`,
];
const raster =
  (tiles, maxzoom, attribution, opacity = 1) =>
  async () => ({
    type: 'raster',
    tiles: typeof tiles === 'function' ? await tiles() : tiles,
    maxzoom,
    attribution,
    opacity,
    mode: 'live',
    updated: Date.now(),
    source: attribution,
  });
const yesterday = () => new Date(Date.now() - 30 * 36e5).toISOString().slice(0, 10);

const G = (id, name, layers) => ({ id, name, layers });
export const GROUPS = [
  G('cams', 'Type of camera', [
    {
      id: 'surv',
      name: 'Security cameras',
      color: '#f0b541',
      note: 'From OpenStreetMap. Counts from far away, each camera from close up.',
      load: grid('surv', 'cameras and sensors', 'Move closer to see each camera.', 13),
      view: {
        from: 12.5,
        async load(b) {
          const e = await overpass(
            `[out:json][timeout:20];node["man_made"="surveillance"]["surveillance:type"!="ALPR"](${box(b)});out 3000;`,
          );
          return {
            ...points(
              e,
              x => x.lat,
              x => x.lon,
              osmCam,
              live('OpenStreetMap', 'https://www.openstreetmap.org/'),
            ),
            dirs: e.map(x => parseFloat(x.tags?.direction ?? x.tags?.['camera:direction'])),
          };
        },
      },
    },
    { id: 'alpr', name: 'License plate readers', color: '#ff6b57', note: 'Mapped by volunteers for DeFlock', load: alprLayer() },
    {
      id: 'cams',
      name: 'Live traffic cameras',
      color: '#4fc3f7',
      note: 'New York, California, London, Austin, Finland. Pictures refresh every 20 seconds.',
      load: async () => {
        const s = await snap('cams');
        return points(
          s.data.rows,
          r => r[1],
          r => r[2],
          r => ({
            title: r[0],
            sub: s.data.by[r[4]],
            run: s.data.by[r[4]],
            kind: 'Traffic camera',
            img: r[3],
            liveImg: true,
            facts: [['Run by', s.data.by[r[4]]]],
            links: [['Open the picture', r[3]]],
          }),
          fromSnap(s),
        );
      },
    },
  ]),
  G('cell', 'Cell towers', [
    {
      id: 'cells',
      name: 'Cell towers',
      color: '#9be564',
      note: 'OpenCelliD, positions estimated from phone reports',
      load: grid('cells', 'phone cells', 'Move closer to see each cell.', 12),
      view: {
        from: 11.5,
        async load(b) {
          const r = await cellTiles(b);
          return points(
            r,
            x => x[0],
            x => x[1],
            x => {
              const code = `${x[3]}-${x[4]}`;
              return {
                title: NET[code] || 'Network ' + code,
                sub: RAD[x[2]] || 'Cell',
                run: NET[code] || code,
                kind: RAD[x[2]],
                facts: [
                  ['Type', RAD[x[2]]],
                  ['Last heard', day(x[9] * 864e5)],
                  ['Phone reports', num(x[8])],
                  ['Reach', num(x[7]) + ' m'],
                  ['Country and network code', code],
                  ['Area code', x[5]],
                  ['Cell number', x[6]],
                ],
                text: 'The position is worked out from where phones reported this cell, so it can be off by hundreds of metres.',
                links: [['OpenCelliD', 'https://opencellid.org/#zoom=16&lat=' + x[0] + '&lon=' + x[1]]],
              };
            },
            { mode: 'copy', source: 'OpenCelliD', url: 'https://opencellid.org/' },
          );
        },
      },
    },
  ]),
  G('flock', 'Flock Safety', [
    {
      id: 'flock',
      name: 'Flock plate cameras',
      color: '#ff8fa3',
      note: 'Plate readers whose maker is recorded as Flock',
      load: alprLayer(/flock/i),
    },
    {
      id: 'flockother',
      name: 'Other Flock equipment',
      color: '#d98cff',
      note: 'Video cameras, gunshot microphones and drone docks on OpenStreetMap. Move closer to load.',
      view: {
        from: 7,
        async load(b) {
          const e = await overpass(
            `[out:json][timeout:20];(node["man_made"="surveillance"]["manufacturer"~"Flock",i]["surveillance:type"!="ALPR"](${box(b)});node["surveillance:type"="gunshot_detector"](${box(b)}););out 2000;`,
          );
          return points(
            e,
            x => x.lat,
            x => x.lon,
            osmCam,
            live('OpenStreetMap'),
          );
        },
      },
    },
  ]),
  G(
    'police',
    'Police technology (US)',
    [
      ['alprp', 'Plate reader programs', '#ff6b57'],
      ['face', 'Face recognition', '#c792ea'],
      ['stingray', 'Fake cell towers', '#ffcb6b'],
      ['drone', 'Police drones', '#82aaff'],
      ['bwc', 'Body cameras', '#7fdbca'],
      ['gun', 'Gunshot detection', '#f78c6c'],
      ['rtcc', 'Real-time crime centers', '#ff5874'],
      ['fusionc', 'Fusion centers', '#ffeb95'],
      ['reg', 'Private camera sign-ups', '#a5e844'],
      ['predict', 'Predictive policing', '#d3a4ff'],
      ['video', 'Video analysis software', '#5ad4e6'],
      ['search', 'Police data-search tools', '#e2b6ff'],
    ].map(([k, name, color]) => ({ id: 'p_' + k, name, color, load: tech(k) })),
  ),
  G('net', 'Internet', [
    {
      id: 'cables',
      name: 'Internet cables',
      color: '#5aa9ff',
      note: 'Undersea cables',
      load: async () => {
        const s = await snap('cables');
        return {
          type: 'lines',
          n: s.data.cables.length,
          fc: {
            type: 'FeatureCollection',
            features: s.data.cables.map((c, i) => F({ type: 'MultiLineString', coordinates: c.g }, { i, color: c.c })),
          },
          get: i => {
            const c = s.data.cables[i];
            return {
              title: c.n,
              sub: 'Undersea internet cable',
              kind: 'Cable',
              links: [['Details on Submarine Cable Map', 'https://www.submarinecablemap.com/submarine-cable/' + c.id]],
              send: ['phrase', c.n],
            };
          },
          ...fromSnap(s),
        };
      },
    },
    {
      id: 'landings',
      name: 'Cable landing points',
      color: '#a9d2ff',
      load: async () => {
        const s = await snap('cables');
        return points(
          s.data.landings,
          r => r[1],
          r => r[2],
          r => ({ title: r[0], sub: 'Where undersea cables come ashore', kind: 'Landing point' }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'outages',
      name: 'Internet outages',
      color: '#ff5d8f',
      note: 'Countries with drops in the last 24 hours, by score',
      load: async () => {
        const now = Math.floor(Date.now() / 1e3 / 600) * 600,
          j = await get(
            `https://api.ioda.inetintel.cc.gatech.edu/v2/outages/summary?entityType=country&from=${now - 86400}&until=${now}`,
            { src: 'IODA (Georgia Tech)', ttl: 6e5, timeout: 45000 },
          ),
          m = await byCode();
        const rows = j.data.map(d => ({ d, c: m.get(d.entity.code) })).filter(x => x.c);
        return {
          ...points(
            rows,
            x => x.c.y,
            x => x.c.x,
            x => ({
              title: x.d.entity.name,
              sub: 'Possible internet outage',
              kind: 'Outage',
              facts: [
                ['Score', big(x.d.scores.overall)],
                ['Drops', x.d.event_cnt],
                [
                  'Seen by',
                  Object.keys(x.d.scores)
                    .filter(k => k !== 'overall')
                    .map(k => k.split('.')[0])
                    .join(', '),
                ],
              ],
              text: 'A higher score means a deeper or longer drop. Small dips are common and need not be an outage.',
              board: ['outages', x.d.entity.code],
              links: [['Open in IODA', 'https://ioda.inetintel.cc.gatech.edu/country/' + x.d.entity.code]],
            }),
            live('IODA', 'https://ioda.inetintel.cc.gatech.edu/'),
          ),
          size: rows.map(x => Math.min(1, Math.log10(1 + x.d.scores.overall) / 7)),
        };
      },
    },
    {
      id: 'censor',
      name: 'Censorship reports',
      color: '#ffb454',
      note: 'Written up by OONI',
      load: async () => {
        const s = await snap('ooni');
        return byCountry(
          s.data,
          r => r.cc,
          (c, r) => ({
            title: c.n,
            sub: `${r.length} blocking report${r.length > 1 ? 's' : ''}`,
            kind: 'Censorship',
            text: lines(r, x => '• ' + x.t),
            links: r.slice(0, 5).map(x => [x.t, 'https://explorer.ooni.org/findings/' + (x.slug || x.id)]),
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'dcs',
      name: 'Data centres and exchanges',
      color: '#8be9c4',
      note: 'PeeringDB',
      load: async () => {
        const j = await get(
          'https://www.peeringdb.com/api/fac?fields=id,name,latitude,longitude,country,city,net_count,org_name',
          { src: 'PeeringDB', ttl: 36e5, timeout: 40000 },
        );
        return points(
          j.data.filter(x => x.latitude),
          x => x.latitude,
          x => x.longitude,
          x => ({
            title: x.name,
            sub: [x.city, regionName(x.country)].filter(Boolean).join(', '),
            run: x.org_name,
            kind: 'Data centre',
            facts: [
              ['Owner', x.org_name],
              ['Networks inside', num(x.net_count)],
            ],
            links: [['PeeringDB page', 'https://www.peeringdb.com/fac/' + x.id]],
            send: ['org', x.org_name],
          }),
          live('PeeringDB', 'https://www.peeringdb.com/'),
        );
      },
    },
    {
      id: 'anchors',
      name: 'Measuring stations',
      color: '#c3a6ff',
      note: 'RIPE Atlas anchors',
      load: async () => {
        const u = p =>
            get(`https://atlas.ripe.net/api/v2/anchors/?page_size=500&page=${p}&format=json`, { src: 'RIPE Atlas', ttl: 36e5 }),
          a = await u(1),
          more = await Promise.all(
            Array.from({ length: Math.min(4, Math.ceil(a.count / 500) - 1) }, (_, i) => u(i + 2).catch(() => ({ results: [] }))),
          );
        return points(
          [a, ...more].flatMap(x => x.results).filter(x => !x.is_disabled && x.geometry),
          x => x.geometry.coordinates[1],
          x => x.geometry.coordinates[0],
          x => ({
            title: x.hostname,
            sub: x.company || 'Measuring station',
            run: x.company,
            kind: 'Measuring station',
            facts: [
              ['City', x.city],
              ['Address', x.ip_v4],
              ['Network', x.as_v4 && 'AS' + x.as_v4],
              ['Since', day(x.date_live)],
            ],
            send: x.ip_v4 && ['ip', x.ip_v4],
            links: [['On RIPE Atlas', 'https://atlas.ripe.net/probes/' + x.probe]],
          }),
          live('RIPE Atlas', 'https://atlas.ripe.net/'),
        );
      },
    },
    {
      id: 'devices',
      name: 'Devices you searched',
      color: '#fff27a',
      note: 'From the Devices tab',
      load: async () =>
        points(
          pref('devices', []),
          x => x.lat,
          x => x.lon,
          x => ({
            title: x.ip,
            sub: x.org || 'Address',
            kind: 'Device',
            facts: [
              ['Open ports', (x.ports || []).join(', ') || 'None seen'],
              ['Network', x.org],
              ['Looked up', ago(x.at)],
            ],
            text: 'Placed by address, so it shows the area and not the building.',
            send: ['ip', x.ip],
          }),
          { mode: 'yours', source: 'Your searches' },
        ),
    },
  ]),
  G('attack', 'Cyber attacks', [
    {
      id: 'ransom',
      name: 'Ransomware victims',
      color: '#ff5d5d',
      note: 'Claims by the gangs themselves, by country',
      load: async () => {
        const s = await snap('ransomware');
        return byCountry(
          s.data,
          r => r[2],
          (c, r) => ({
            title: c.n,
            sub: `${r.length} recent claim${r.length > 1 ? 's' : ''}`,
            kind: 'Ransomware',
            text: lines(r, x => `• ${x[0]} (${x[1]}, ${day(x[4])})`),
            links: [['ransomware.live', 'https://www.ransomware.live/map']],
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'c2',
      name: 'Botnet control servers',
      color: '#ff9d5c',
      note: 'Listed by abuse.ch, by country',
      load: async () => {
        const s = await snap('c2');
        return byCountry(
          s.data,
          r => r[4],
          (c, r) => ({
            title: c.n,
            sub: `${r.length} control server${r.length > 1 ? 's' : ''}`,
            kind: 'Botnet server',
            text: lines(r, x => `• ${x[0]}:${x[1]} ${x[5]} (${x[2]}, ${x[3]})`),
            send: ['ip', r[0][0]],
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'scan',
      name: 'Busiest scanning addresses',
      color: '#ffd35c',
      note: 'Top 20 reported to SANS today',
      load: async () => {
        const a = await get('https://isc.sans.edu/api/topips/records/20?json', { src: 'SANS Internet Storm Center', ttl: 18e5 });
        const g = (
          await Promise.allSettled(
            a.map(x => get('https://ipwho.is/' + x.source, { src: 'ipwho.is', ttl: 864e5 }).then(w => ({ ...x, w }))),
          )
        )
          .map(x => x.value)
          .filter(x => x?.w?.success);
        return points(
          g,
          x => x.w.latitude,
          x => x.w.longitude,
          x => ({
            title: x.source,
            sub: x.w.connection?.org,
            kind: 'Scanner',
            facts: [
              ['Reports today', num(x.reports)],
              ['Targets', num(x.targets)],
              ['Network', `AS${x.w.connection?.asn} ${x.w.connection?.org}`],
              ['Place', `${x.w.city}, ${x.w.country}`],
            ],
            text: 'Often a hired or hijacked machine. The place is where the address is registered.',
            send: ['ip', x.source],
          }),
          live('SANS ISC', 'https://isc.sans.edu/'),
        );
      },
    },
  ]),
  G('sat', 'Satellite pictures', [
    {
      id: 'viirs',
      name: 'The Earth yesterday',
      color: '#7dc4ff',
      note: 'NOAA-20 true colour',
      load: raster(() => GIBS('VIIRS_NOAA20_CorrectedReflectance_TrueColor', 9, yesterday()), 9, 'NASA GIBS'),
    },
    {
      id: 'goese',
      name: 'Americas now',
      color: '#7dc4ff',
      note: 'GOES-East, every 10 minutes',
      load: raster(() => GIBS('GOES-East_ABI_GeoColor', 7, 'default', 'png'), 7, 'NASA GIBS / NOAA', 0.9),
    },
    {
      id: 'goesw',
      name: 'Pacific now',
      color: '#7dc4ff',
      note: 'GOES-West',
      load: raster(() => GIBS('GOES-West_ABI_GeoColor', 7, 'default', 'png'), 7, 'NASA GIBS / NOAA', 0.9),
    },
    {
      id: 'himawari',
      name: 'Asia clouds now',
      color: '#7dc4ff',
      note: 'Himawari infrared',
      load: raster(() => GIBS('Himawari_AHI_Band13_Clean_Infrared', 6, 'default', 'png'), 6, 'NASA GIBS / JMA', 0.6),
    },
    {
      id: 'night',
      name: 'City lights',
      color: '#ffe29a',
      note: '2016 composite',
      load: raster(() => GIBS('VIIRS_Black_Marble', 8, '2016-01-01', 'png'), 8, 'NASA GIBS'),
    },
  ]),
  G('space', 'Space', [
    {
      id: 'sats',
      name: 'Satellites overhead',
      color: '#d6e4ff',
      note: 'Stations, science, weather, GPS and bright satellites. Moves every 15 seconds.',
      every: 15e3,
      load: satellites,
    },
    {
      id: 'aurora',
      name: 'Aurora forecast',
      color: '#6dffb0',
      note: 'Chance above 10%, next 30 to 90 minutes',
      load: async () => {
        const j = await get('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', {
          src: 'NOAA Space Weather',
          ttl: 6e5,
        });
        const r = j.coordinates.filter(c => c[2] >= 10 && c[0] % 2 === 0);
        return {
          ...points(
            r,
            c => c[1],
            c => (c[0] > 180 ? c[0] - 360 : c[0]),
            c => ({
              title: `Aurora chance ${c[2]}%`,
              sub: 'If the sky is dark and clear',
              kind: 'Aurora',
              facts: [['Forecast for', when(j['Forecast Time'])]],
            }),
            live('NOAA SWPC', 'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast'),
          ),
          nocluster: true,
          size: r.map(c => c[2] / 100),
        };
      },
    },
    {
      id: 'launches',
      name: 'Upcoming launches',
      color: '#ff9ecb',
      load: async () => {
        const j = await get('https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=40&mode=normal', {
          src: 'Launch Library 2',
          ttl: 36e5,
        });
        return points(
          j.results.filter(x => x.pad?.latitude != null),
          x => +x.pad.latitude,
          x => +x.pad.longitude,
          x => ({
            title: x.name,
            at: x.net,
            sub: when(x.net),
            run: x.launch_service_provider?.name,
            kind: 'Launch',
            img: x.image?.thumbnail_url,
            facts: [
              ['When', `${when(x.net)} (${ago(x.net)})`],
              ['State', x.status?.name],
              ['By', x.launch_service_provider?.name],
              ['Pad', x.pad.name],
              ['Mission', x.mission?.type],
            ],
            text: x.mission?.description?.slice(0, 300),
          }),
          live('The Space Devs', 'https://thespacedevs.com/'),
        );
      },
    },
  ]),
  G('trade', 'Trade, travel and power', [
    {
      id: 'choke',
      name: 'Shipping chokepoints',
      color: '#4dd0e1',
      note: 'Ships a day, IMF PortWatch',
      load: async () => {
        const s = await snap('chokepoints'),
          P = {
            'Suez Canal': [30.6, 32.33],
            'Panama Canal': [9.1, -79.7],
            'Bosporus Strait': [41.12, 29.08],
            'Bab el-Mandeb Strait': [12.6, 43.35],
            'Malacca Strait': [2.6, 101.6],
            'Strait of Hormuz': [26.6, 56.4],
            'Cape of Good Hope': [-34.9, 18.4],
            'Gibraltar Strait': [35.95, -5.6],
            'Dover Strait': [51, 1.45],
            'Oresund Strait': [55.75, 12.75],
            'Taiwan Strait': [24.5, 119.5],
            'Korea Strait': [34.5, 129.6],
            'Tsugaru Strait': [41.4, 140.7],
            'Luzon Strait': [20.3, 121.3],
            'Lombok Strait': [-8.7, 115.75],
            'Ombai Strait': [-8.4, 125.1],
            'Bohai Strait': [38.4, 121],
            'Torres Strait': [-10.4, 142.2],
            'Sunda Strait': [-5.95, 105.85],
            'Makassar Strait': [-1.5, 118],
            'Magellan Strait': [-53.5, -70.7],
            'Yucatan Channel': [21.8, -85.7],
            'Windward Passage': [20, -74],
            'Mona Passage': [18.4, -67.8],
            'Balabac Strait': [7.6, 117],
            'Bering Strait': [65.8, -169],
            'Mindoro Strait': [12.6, 120.7],
            'Kerch Strait': [45.3, 36.6],
          };
        const rows = Object.entries(s.data)
            .map(([n, d]) => ({ n, d, p: P[n] }))
            .filter(x => x.p),
          avg = (a, i) => (a.length ? a.reduce((q, r) => q + (r[i] || 0), 0) / a.length : 0);
        return {
          ...points(
            rows,
            x => x.p[0],
            x => x.p[1],
            x => {
              const w = avg(x.d.slice(0, 7), 1),
                m = avg(x.d.slice(7, 35), 1);
              return {
                title: x.n,
                sub: `${w.toFixed(0)} ships a day`,
                kind: 'Chokepoint',
                facts: [
                  ['Last 7 days', w.toFixed(1) + ' ships a day'],
                  ['4 weeks before', m.toFixed(1) + ' ships a day'],
                  ['Change', m ? ((w / m) * 100 - 100).toFixed(0) + '%' : null],
                  ['Tankers', avg(x.d.slice(0, 7), 2).toFixed(1) + ' a day'],
                  ['Container ships', avg(x.d.slice(0, 7), 3).toFixed(1) + ' a day'],
                  ['Latest day', x.d[0][0]],
                ],
                spark: x.d
                  .slice()
                  .reverse()
                  .map(r => [Date.parse(r[0]), r[1]]),
                links: [['IMF PortWatch', 'https://portwatch.imf.org/']],
              };
            },
            fromSnap(s),
          ),
          nocluster: true,
        };
      },
    },
    {
      id: 'ports',
      name: 'Sea ports',
      color: '#80cbc4',
      load: async () => {
        const s = await snap('ports');
        return points(
          s.data,
          r => r[1],
          r => r[2],
          r => ({ title: r[0], sub: 'Sea port', kind: 'Port', send: ['phrase', 'Port of ' + r[0]] }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'airports',
      name: 'Airports',
      color: '#b0c4ff',
      load: async () => {
        const s = await snap('airports');
        return points(
          s.data,
          r => r[1],
          r => r[2],
          r => ({
            title: r[0],
            sub: [r[6], regionName(r[5])].filter(Boolean).join(', '),
            kind: r[7] === 'l' ? 'Large airport' : 'Airport',
            facts: [['Codes', [r[3], r[4]].filter(Boolean).join(' / ')]],
            links: [['OurAirports', 'https://ourairports.com/airports/' + r[4] + '/']],
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'plants',
      name: 'Power plants',
      color: '#ffd54f',
      note: '100 MW and larger',
      load: async () => {
        const s = await snap('plants');
        return points(
          s.data.rows,
          r => r[1],
          r => r[2],
          r => ({
            title: r[0],
            sub: `${s.data.fuel[r[4]]}, ${num(r[3])} MW`,
            run: r[6],
            kind: s.data.fuel[r[4]] + ' power',
            facts: [
              ['Fuel', s.data.fuel[r[4]]],
              ['Size', num(r[3]) + ' MW'],
              ['Owner', r[6]],
            ],
            send: r[6] ? ['org', r[6]] : null,
          }),
          fromSnap(s),
        );
      },
    },
  ]),
  G('env', 'Environment', [
    {
      id: 'air',
      name: 'Air quality sensors',
      color: '#8bd450',
      note: 'Fine dust (PM2.5) from volunteers’ sensors',
      load: async () => {
        const j = await get('https://data.sensor.community/static/v2/data.dust.min.json', {
            src: 'Sensor.Community',
            ttl: 6e5,
            timeout: 60000,
          }),
          seen = new Set(),
          rows = [];
        for (const x of j) {
          const v = x.sensordatavalues.find(q => q.value_type === 'P2');
          if (!v || seen.has(x.location.id) || +v.value > 900) continue;
          seen.add(x.location.id);
          rows.push([+x.location.latitude, +x.location.longitude, +v.value, x.location.country, x.location.id]);
        }
        const c = v => (v <= 9 ? '#4caf50' : v <= 35 ? '#ffd54f' : v <= 55 ? '#ff9800' : v <= 125 ? '#f4511e' : '#b04fd0');
        return {
          ...points(
            rows,
            r => r[0],
            r => r[1],
            r => ({
              title: `${r[2].toFixed(1)} µg/m³ PM2.5`,
              sub:
                r[2] <= 9
                  ? 'Good'
                  : r[2] <= 35
                    ? 'Moderate'
                    : r[2] <= 55
                      ? 'Unhealthy for sensitive people'
                      : r[2] <= 125
                        ? 'Unhealthy'
                        : 'Very unhealthy',
              kind: 'Air sensor',
              text: 'One home sensor over the last five minutes. Fog can push the reading up.',
              facts: [
                ['Country', regionName(r[3])],
                ['Station', r[4]],
              ],
            }),
            live('Sensor.Community', 'https://sensor.community/'),
          ),
          colors: rows.map(r => c(r[2])),
        };
      },
    },
    {
      id: 'drought',
      name: 'Drought (US)',
      color: '#d9a05b',
      note: 'US Drought Monitor',
      load: async () => {
        const j = await get(
            'https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/US_Drought_Intensity_v1/FeatureServer/3/query?where=1%3D1&outFields=dm&f=geojson&geometryPrecision=2&maxAllowableOffset=0.05',
            { src: 'US Drought Monitor', ttl: 36e5 },
          ),
          N = ['Abnormally dry', 'Moderate drought', 'Severe drought', 'Extreme drought', 'Exceptional drought'],
          C = ['#f5e08a', '#e8b96b', '#e08b3e', '#c8421f', '#7d1420'];
        return {
          type: 'areas',
          n: j.features.length,
          fc: {
            type: 'FeatureCollection',
            features: j.features
              .filter(f => f.geometry)
              .map((f, i) => F(f.geometry, { i, color: C[f.properties.dm], v: f.properties.dm })),
          },
          get: i => ({ title: N[j.features[i].properties.dm], sub: 'D' + j.features[i].properties.dm, kind: 'Drought' }),
          ...live('US Drought Monitor', 'https://droughtmonitor.unl.edu/'),
        };
      },
    },
    {
      id: 'rad',
      name: 'Radiation sensors',
      color: '#c6ff6b',
      note: 'Safecast, last 7 days',
      load: async () => {
        const s = await snap('radiation');
        return points(
          s.data,
          r => r[2],
          r => r[3],
          r => ({
            title: r[0] || 'Radiation sensor',
            sub: `${Math.round(r[4])} counts a minute`,
            kind: 'Radiation sensor',
            facts: [
              ['Reading', `${Math.round(r[4])} counts a minute`],
              ['Roughly', (r[4] / 334).toFixed(2) + ' µSv an hour'],
              ['Measured', ago(r[5])],
            ],
            text: 'Normal background is about 0.05 to 0.2 µSv an hour. The conversion assumes an LND 7318 tube.',
          }),
          fromSnap(s),
        );
      },
    },
  ]),
  G('hazard', 'Hazards', [
    {
      id: 'quakes',
      name: 'Earthquakes',
      color: '#ff7043',
      note: 'Magnitude 2.5 and up, last 7 days',
      every: 3e5,
      load: async () => {
        const j = await get('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson', {
            src: 'USGS',
            ttl: 24e4,
          }),
          r = j.features;
        return {
          ...points(
            r,
            f => f.geometry.coordinates[1],
            f => f.geometry.coordinates[0],
            f => {
              const p = f.properties;
              return {
                title: `M ${p.mag.toFixed(1)}, ${p.place}`,
                sub: ago(p.time),
                kind: 'Earthquake',
                at: p.time,
                facts: [
                  ['Magnitude', p.mag.toFixed(1)],
                  ['Depth', f.geometry.coordinates[2].toFixed(0) + ' km'],
                  ['When', when(p.time)],
                  ['Felt reports', p.felt],
                  ['Tsunami notice', p.tsunami ? 'Yes' : null],
                  ['Alert level', p.alert],
                ],
                links: [['USGS page', p.url]],
              };
            },
            live('USGS', 'https://earthquake.usgs.gov/'),
          ),
          nocluster: true,
          size: r.map(f => Math.max(0.08, Math.min(1, (f.properties.mag - 2) / 6))),
        };
      },
    },
    {
      id: 'fires',
      name: 'Active fires',
      color: '#ff9f1c',
      note: 'Seen from orbit in the last 24 hours',
      load: async () => {
        const s = await snap('fires');
        return points(
          s.data.filter(r => r[3] >= 30),
          r => r[0],
          r => r[1],
          r => ({
            title: 'Heat seen from orbit',
            sub: ago(r[4]),
            kind: 'Fire',
            at: r[4],
            facts: [
              ['Seen', when(r[4])],
              ['Power', r[2] + ' MW'],
              ['Certainty', r[3] + '%'],
              ['Satellite', r[5] === 'T' ? 'Terra' : 'Aqua'],
            ],
            text: 'Usually a fire. Volcanoes, gas flares and hot factories also show up.',
          }),
          fromSnap(s),
        );
      },
    },
    {
      id: 'storms',
      name: 'Severe weather (US)',
      color: '#b388ff',
      note: 'Warnings with a drawn area',
      every: 3e5,
      load: async () => {
        const j = await get('https://api.weather.gov/alerts/active?status=actual', {
            src: 'US National Weather Service',
            ttl: 24e4,
            timeout: 45000,
          }),
          f = j.features.filter(x => x.geometry),
          C = { Extreme: '#ff3d71', Severe: '#ff8a3d', Moderate: '#ffd23d', Minor: '#7fc8ff', Unknown: '#9aa3b8' };
        return {
          type: 'areas',
          n: f.length,
          total: j.features.length,
          fc: {
            type: 'FeatureCollection',
            features: f.map((x, i) => F(x.geometry, { i, color: C[x.properties.severity] || C.Unknown })),
          },
          get: i => {
            const p = f[i].properties;
            return {
              title: p.event,
              sub: p.areaDesc,
              kind: 'Weather warning',
              facts: [
                ['Severity', p.severity],
                ['Until', when(p.ends || p.expires)],
                ['Issued by', p.senderName],
              ],
              text: p.headline + '\n\n' + (p.description || '').slice(0, 700),
            };
          },
          ...live('National Weather Service', 'https://www.weather.gov/alerts'),
        };
      },
    },
    {
      id: 'rain',
      name: 'Rain radar',
      color: '#4dabf7',
      note: 'Newest frame',
      every: 3e5,
      load: async () => {
        const j = await get('https://api.rainviewer.com/public/weather-maps.json', { src: 'RainViewer', ttl: 24e4 }),
          f = j.radar.past.at(-1);
        return {
          type: 'raster',
          tiles: [`${j.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`],
          maxzoom: 7,
          opacity: 0.7,
          attribution: 'RainViewer',
          ...live('RainViewer', 'https://www.rainviewer.com/'),
          updated: f.time * 1e3,
        };
      },
    },
    {
      id: 'wind',
      name: 'Wind',
      color: '#b2ebf2',
      note: 'At 10 m, for the area in view',
      view: {
        from: 0,
        async load(b, z) {
          const w = Math.max(-180, b.getWest()),
            e = Math.min(180, b.getEast()),
            s = Math.max(-80, b.getSouth()),
            n = Math.min(80, b.getNorth()),
            q = Math.max(0.01, 10 ** Math.floor(Math.log10((e - w) / 12))),
            la = [],
            lo = [];
          for (let i = 0; i < 8; i++)
            for (let k = 0; k < 12; k++) {
              la.push((Math.round((s + ((n - s) * (i + 0.5)) / 8) / q) * q).toFixed(2));
              lo.push((Math.round((w + ((e - w) * (k + 0.5)) / 12) / q) * q).toFixed(2));
            }
          const j = await get(
            `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m`,
            { src: 'Open-Meteo', ttl: 18e5 },
          );
          return {
            ...points(
              j,
              x => x.latitude,
              x => x.longitude,
              x => ({
                title: `${x.current.wind_speed_10m} km/h`,
                sub: `From the ${compassWord(x.current.wind_direction_10m)}`,
                kind: 'Wind',
                facts: [
                  ['Gusts', x.current.wind_gusts_10m + ' km/h'],
                  ['Model time', x.current.time + ' UTC'],
                ],
              }),
              live('Open-Meteo', 'https://open-meteo.com/'),
            ),
            nocluster: true,
            arrows: j.map(x => [(x.current.wind_direction_10m + 180) % 360, Math.min(1.4, 0.5 + x.current.wind_speed_10m / 50)]),
          };
        },
      },
    },
    {
      id: 'volc',
      name: 'Active volcanoes',
      color: '#ff4d4d',
      note: 'This week’s report',
      load: async () => {
        const s = await snap('volcanoes');
        return {
          ...points(
            s.data,
            v => v.lat,
            v => v.lon,
            v => ({
              title: v.n,
              sub: `${v.c}. ${v.s}`,
              kind: 'Volcano',
              text: v.d,
              facts: [['Week', v.w]],
              links: [['Smithsonian report', v.u]],
            }),
            fromSnap(s),
          ),
          nocluster: true,
        };
      },
    },
    {
      id: 'gdacs',
      name: 'Disaster alerts',
      color: '#ff6fae',
      note: 'GDACS, last 4 days and ongoing',
      every: 6e5,
      load: async () => {
        const T = { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire' },
          j = await get('https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=EQ;TC;FL;VO;DR;WF', {
            src: 'GDACS',
            ttl: 5e5,
          }),
          r = j.features.filter(f => f.geometry?.type === 'Point');
        return {
          ...points(
            r,
            f => f.geometry.coordinates[1],
            f => f.geometry.coordinates[0],
            f => {
              const p = f.properties;
              return {
                title: p.name || p.eventname,
                sub: `${p.alertlevel} alert, ${ago(p.datemodified || p.todate)}`,
                kind: T[p.eventtype] || 'Disaster',
                at: p.datemodified || p.todate,
                facts: [
                  ['Type', T[p.eventtype]],
                  ['Alert level', p.alertlevel],
                  ['From', when(p.fromdate)],
                  ['Country', p.country],
                  ['Strength', p.severitydata?.severitytext],
                ],
                links: [['GDACS report', p.url?.report]],
              };
            },
            live('GDACS', 'https://www.gdacs.org/'),
          ),
          nocluster: true,
          colors: r.map(f => ({ Red: '#ff4d5e', Orange: '#ffa63d', Green: '#58c98a' })[f.properties.alertlevel] || '#ff6fae'),
        };
      },
    },
  ]),
  G('world', 'Military and world news', [
    {
      id: 'tv',
      name: 'Live news channels',
      color: '#ffee58',
      note: 'Click one to watch it',
      load: async () =>
        points(
          [
            ['Al Jazeera English', 'UCNye-wNBqNL5ZzHSJj3l8Bg', 25.32, 51.42, 'Doha'],
            ['DW News', 'UCknLrEdhRCp1aegoMqRaCZg', 52.54, 13.39, 'Berlin'],
            ['France 24 English', 'UCQfwfsi5VrQ8yKZ-UWmAEFg', 48.83, 2.26, 'Paris'],
            ['Sky News', 'UCoMdktPbSTixAyNGwb-UYkQ', 51.49, -0.33, 'London'],
            ['ABC News', 'UCBi2mrWuNuyYy4gbM6fU18Q', 40.77, -73.98, 'New York'],
            ['NHK World', 'UCSPEjw8F2nQDtmUKPFNF7_A', 35.66, 139.7, 'Tokyo'],
            ['CNA', 'UC83jt4dlz1Gjl58fzQrrKZg', 1.3, 103.79, 'Singapore'],
            ['TRT World', 'UC7fWeaHhqgM4Ry-RMpM2YYw', 41.07, 29.02, 'Istanbul'],
            ['euronews', 'UCSrZ3UV4jOidv8ppoVuvW9Q', 45.74, 4.82, 'Lyon'],
            ['WION', 'UC_gUM8rL-Lrg6O3adPW9K1g', 28.57, 77.32, 'Noida'],
            ['ABC News Australia', 'UCVgO39Bk5sMo66-6o6Spn6Q', -33.88, 151.2, 'Sydney'],
            ['Bloomberg Television', 'UCIALMKvObZNtJ6AmdCLP7Lg', 40.76, -73.97, 'New York'],
            ['NASA', 'UCLA_DiR1FfKNvjuUpBHmylQ', 38.88, -77.02, 'Washington'],
          ],
          r => r[2],
          r => r[3],
          r => ({
            title: r[0],
            sub: r[4],
            kind: 'News channel',
            embed: `https://www.youtube-nocookie.com/embed/live_stream?channel=${r[1]}`,
            links: [['Open on YouTube', `https://www.youtube.com/channel/${r[1]}/live`]],
          }),
          { mode: 'live', source: 'YouTube', nocluster: true },
        ),
    },
    {
      id: 'mil',
      name: 'Military aircraft',
      color: '#a3ff8f',
      note: 'Broadcasting their position',
      every: 3e4,
      load: async () => {
        let r, meta;
        if (hasRelay()) {
          const j = await get('https://api.adsb.lol/v2/mil', { via: 'relay', src: 'adsb.lol', ttl: 2e4 });
          r = j.ac
            .filter(a => a.lat != null)
            .map(a => [
              a.hex,
              (a.flight || '').trim(),
              a.r || '',
              a.t || '',
              a.lat,
              a.lon,
              a.alt_baro === 'ground' ? 0 : a.alt_baro,
              a.gs || 0,
              a.track || 0,
            ]);
          meta = live('adsb.lol', 'https://adsb.lol/');
        } else {
          const s = await snap('milair');
          r = s.data;
          meta = fromSnap(s);
        }
        return {
          ...points(
            r,
            a => a[4],
            a => a[5],
            a => ({
              title: a[1] || a[2] || a[0],
              sub: [a[3], a[2]].filter(Boolean).join(', '),
              kind: a[3] || 'Aircraft',
              facts: [
                ['Callsign', a[1]],
                ['Registration', a[2]],
                ['Type', a[3]],
                ['Height', a[6] ? num(a[6]) + ' ft' : 'On the ground'],
                ['Speed', Math.round(a[7]) + ' knots'],
                ['Address', a[0]],
              ],
              text: hasRelay() ? '' : 'Position from the last hourly copy. Add a relay in Settings to see aircraft move live.',
              send: a[2] ? ['aircraft', a[2]] : a[1] ? ['flight', a[1]] : null,
              links: [['Track on adsb.lol', 'https://adsb.lol/?icao=' + a[0]]],
            }),
            meta,
          ),
          arrows: r.map(a => [a[8], 0.9]),
          icon: 'plane',
        };
      },
    },
    {
      id: 'gdelt',
      name: 'World events in the news',
      color: '#ff8a80',
      note: 'Protest, arrests and fighting, found by GDELT’s software',
      load: async () => {
        const s = await snap('gdelt'),
          C = { 14: '#ffd166', 17: '#7fb8ff', 18: '#ff9f6b', 19: '#ff5d5d', 20: '#d14fff' };
        return {
          ...points(
            s.data.rows,
            r => r[2],
            r => r[3],
            r => ({
              title: `${s.data.kind[r[0]]}: ${r[1]}`,
              sub: ago(r[5].replace(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/, '$1-$2-$3T$4:$5:$6Z')),
              kind: s.data.kind[r[0]],
              at: r[5].replace(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/, '$1-$2-$3T$4:$5:$6Z'),
              facts: [
                ['Between', [r[7], r[8]].filter(Boolean).join(' and ')],
                ['Mentions', r[4]],
              ],
              text: 'Read by software from a news story. It can misread the event or the place, so open the story first.',
              links: [['Read the story', r[6]]],
            }),
            fromSnap(s),
          ),
          colors: s.data.rows.map(r => C[r[0]]),
        };
      },
    },
  ]),
  G('aid', 'Humanitarian', [
    {
      id: 'who',
      name: 'Disease outbreaks',
      color: '#f48fb1',
      note: 'WHO notices, last 12 months',
      load: async () => {
        const since = new Date(Date.now() - 365 * 864e5).toISOString(),
          j = await get(
            `https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=80&$filter=PublicationDate%20gt%20${since}&$select=Title,PublicationDate,ItemDefaultUrl,Summary,DonId`,
            { src: 'WHO', ttl: 36e5 },
          ),
          cs = await countries();
        const place = t => {
          const l = t.toLowerCase();
          return cs.filter(c => l.includes(c.n.toLowerCase())).map(c => c.a2);
        };
        return byCountry(
          j.value,
          r => place(r.Title),
          (c, r) => ({
            title: c.n,
            sub: `${r.length} WHO notice${r.length > 1 ? 's' : ''}`,
            kind: 'Outbreak',
            at: r[0].PublicationDate,
            text: lines(r, x => `• ${x.Title} (${day(x.PublicationDate)})`),
            links: r
              .slice(0, 4)
              .map(x => [x.Title, 'https://www.who.int/emergencies/disease-outbreak-news/item' + x.ItemDefaultUrl]),
          }),
          live('WHO', 'https://www.who.int/emergencies/disease-outbreak-news'),
        );
      },
    },
    {
      id: 'ifrc',
      name: 'Red Cross appeals',
      color: '#ff6666',
      note: 'Open appeals',
      load: async () => {
        const now = new Date().toISOString().slice(0, 10),
          j = await get(`https://goadmin.ifrc.org/api/v2/appeal/?limit=300&end_date__gt=${now}`, { src: 'IFRC GO', ttl: 36e5 });
        return byCountry(
          j.results,
          r => r.country?.iso || r.country?.iso3,
          (c, r) => ({
            title: c.n,
            sub: `${r.length} open appeal${r.length > 1 ? 's' : ''}`,
            kind: 'Appeal',
            text: lines(r, x => `• ${x.name}: ${usd(+x.amount_funded)} of ${usd(+x.amount_requested)} CHF`),
            links: [['IFRC GO', 'https://go.ifrc.org/']],
          }),
          live('IFRC GO', 'https://go.ifrc.org/'),
        );
      },
    },
    {
      id: 'hpc',
      name: 'UN aid plans',
      color: '#64b5f6',
      note: 'Money asked for this year',
      load: async () => {
        const y = new Date().getFullYear(),
          j = await get('https://api.hpc.tools/v2/public/plan/year/' + y, { src: 'UN OCHA (HPC)', ttl: 36e5 });
        return byCountry(
          j.data.filter(p => p.locations?.length === 1),
          p => p.locations[0].iso3,
          (c, r) => ({
            title: c.n,
            sub: r[0].planVersion.name,
            kind: 'Aid plan',
            facts: [
              ['Asked for', usd(r[0].revisedRequirements)],
              ['First asked', usd(r[0].origRequirements)],
              ['Years', r[0].years?.map(q => q.year).join(', ')],
            ],
            links: [['Funding so far', 'https://fts.unocha.org/plans/' + r[0].id]],
          }),
          live('UN OCHA', 'https://fts.unocha.org/'),
        );
      },
    },
  ]),
];
function compassWord(d) {
  return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(d / 45) % 8];
}
export const LAYERS = Object.fromEntries(GROUPS.flatMap(g => g.layers.map(l => [l.id, Object.assign(l, { group: g.id })])));

/* ---- country colours ---- */
const WB = (id, name, fmt, unit) => ({
  id,
  name,
  source: 'World Bank',
  url: 'https://data.worldbank.org/indicator/' + id,
  fmt,
  unit,
  load: async () =>
    new Map(
      (
        await get(`https://api.worldbank.org/v2/country/all/indicator/${id}?format=json&per_page=400&mrnev=1`, {
          src: 'World Bank',
          ttl: 864e5,
          timeout: 40000,
        })
      )[1]
        .filter(x => x.countryiso3code && x.value != null)
        .map(x => [x.countryiso3code, x.value]),
    ),
});
export const MEASURES = [
  WB('NY.GDP.PCAP.CD', 'Income per person', usd),
  WB('SP.POP.TOTL', 'Population', big),
  WB('SP.DYN.LE00.IN', 'Life expectancy', v => v.toFixed(1) + ' years'),
  WB('IT.NET.USER.ZS', 'People online', v => v.toFixed(0) + '%'),
  WB('MS.MIL.XPND.GD.ZS', 'Military spending, share of GDP', v => v.toFixed(1) + '%'),
  WB('FP.CPI.TOTL.ZG', 'Inflation', v => v.toFixed(1) + '%'),
  WB('EN.POP.DNST', 'People per km²', num2),
  WB('VC.IHR.PSRC.P5', 'Murders per 100,000 people', v => v.toFixed(1)),
  WB('EG.ELC.ACCS.ZS', 'People with electricity', v => v.toFixed(0) + '%'),
  {
    id: 'energy',
    name: 'Energy used',
    source: 'Our World in Data',
    url: 'https://ourworldindata.org/grapher/primary-energy-cons',
    fmt: v => num(Math.round(v)) + ' TWh',
    load: async () => {
      const t = await get('https://ourworldindata.org/grapher/primary-energy-cons.csv?csvType=filtered&tab=map', {
          as: 'text',
          src: 'Our World in Data',
          ttl: 864e5,
        }),
        m = new Map();
      for (const l of t.trim().split('\n').slice(1)) {
        const c = l.split(','),
          v = +c.at(-1);
        if (/^[A-Z]{3}$/.test(c[1]) && c.at(-1) !== '' && !isNaN(v)) m.set(c[1], v);
      }
      return m;
    },
  },
  {
    id: 'refo',
    name: 'Refugees who left',
    source: 'UNHCR',
    url: 'https://www.unhcr.org/refugee-statistics/',
    fmt: big,
    load: () => unhcr('coo'),
  },
  {
    id: 'refa',
    name: 'Refugees taken in',
    source: 'UNHCR',
    url: 'https://www.unhcr.org/refugee-statistics/',
    fmt: big,
    load: () => unhcr('coa'),
  },
  {
    id: 'ioda',
    name: 'Internet drops, last 7 days',
    source: 'IODA',
    url: 'https://ioda.inetintel.cc.gatech.edu/',
    fmt: v => 'Score ' + big(v),
    load: async () => {
      const now = Math.floor(Date.now() / 36e5) * 3600,
        j = await get(
          `https://api.ioda.inetintel.cc.gatech.edu/v2/outages/summary?entityType=country&from=${now - 7 * 86400}&until=${now}`,
          { src: 'IODA (Georgia Tech)', ttl: 18e5, timeout: 60000 },
        ),
        m = await byCode();
      return new Map(j.data.map(d => [m.get(d.entity.code)?.a3, d.scores.overall]));
    },
  },
  {
    id: 'grants',
    name: 'US federal grants, by state',
    source: 'USAspending',
    url: 'https://www.usaspending.gov/',
    fmt: v => usd(v) + ' a person',
    states: true,
    load: async () => {
      const n = new Date(),
        y = n.getMonth() >= 9 ? n.getFullYear() : n.getFullYear() - 1,
        j = await get('https://api.usaspending.gov/api/v2/search/spending_by_geography/', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            scope: 'place_of_performance',
            geo_layer: 'state',
            filters: {
              time_period: [{ start_date: `${y - 1}-10-01`, end_date: `${y}-09-30` }],
              award_type_codes: ['02', '03', '04', '05'],
            },
          }),
          src: 'USAspending',
          ttl: 864e5,
          timeout: 45000,
        });
      return new Map(j.results.filter(r => r.per_capita).map(r => [r.display_name, r.per_capita]));
    },
  },
];
function num2(v) {
  return num(Math.round(v));
}
async function unhcr(k) {
  const y = new Date().getFullYear() - 1;
  for (const yr of [y, y - 1]) {
    const j = await get(`https://api.unhcr.org/population/v1/population/?limit=400&year=${yr}&${k}_all=true`, {
      src: 'UNHCR',
      ttl: 864e5,
    });
    if (j.items?.length > 20) return new Map(j.items.filter(x => +x.refugees > 0).map(x => [x[k + '_iso'], +x.refugees]));
  }
  return new Map();
}

export const NOTYET = [
  [
    'Ships, live',
    'Ship positions (AIS) have no free source that a web page can read. AISStream has a free key but needs a server.',
  ],
  ['Civil aircraft, live', 'Works once you add a relay in Settings. The free feeds refuse web pages from other sites.'],
  ['Flock Wi-Fi signals', 'Collected by private apps. There is no public file.'],
  ['Police Flock numbers', 'Each police force has its own page, with no combined file to read.'],
  ['Conflict records (ACLED)', 'Needs a registered account.'],
];
/* Which groups a view shows and what is on when it is first opened. */
export const MODULES = {
  world: { name: 'World', groups: GROUPS.map(g => g.id), on: ['quakes', 'gdacs', 'volc'] },
  surveillance: { name: 'Surveillance', groups: ['cams', 'cell', 'flock', 'police'], on: ['alpr', 'cams'] },
  internet: { name: 'Internet', groups: ['net', 'attack'], on: ['cables', 'outages', 'dcs'] },
  earth: { name: 'Earth', groups: ['sat', 'space', 'hazard'], on: ['sats', 'quakes', 'volc'] },
  economy: { name: 'Economy', groups: ['trade'], on: ['choke', 'ports'], measure: 'NY.GDP.PCAP.CD' },
  environment: { name: 'Environment', groups: ['env', 'hazard'], on: ['fires', 'air'] },
  government: { name: 'Government', groups: ['police', 'world'], on: ['mil', 'gdelt'], measure: 'grants' },
  humanitarian: { name: 'Humanitarian', groups: ['aid', 'hazard'], on: ['who', 'ifrc', 'hpc'], measure: 'refo' },
};
