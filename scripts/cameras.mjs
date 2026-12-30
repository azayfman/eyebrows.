// Cameras that their owners publish for everyone to watch: road authorities, cities, parks, volcano observatories, ocean buoys.
// Nothing here comes from cameras that are merely reachable: every list below is given out by the body that runs the cameras.
import { DAY, get, inParts, placed, plain, r, sleep, stopSign } from './helpers.mjs';

const place = (la, lo) => [r(la, 4), r(lo, 4)],
  title = s => plain(String(s ?? '')).replace(/\s+/g, ' '),
  https = u => (/^https:\/\/([\w-]+\.)+[a-z]{2,}(:\d+)?\//i.test(u || '') ? u.trim() : '');

/* ---------- roads ---------- */
/** Reads a list of an ArcGIS server page by page. */
async function arcgis(layer, fields) {
  const out = [];
  for (let at = 0; at < 20000;) {
    const j = await get(
      `${layer}/query?where=1%3D1&outFields=${fields}&outSR=4326&f=json&resultRecordCount=1000&resultOffset=${at}&orderByFields=${fields.split(',')[0]}`,
    );
    if (!j.features) throw new Error(j.error?.message || 'nothing came back');
    out.push(...j.features);
    at += j.features.length;
    if (!j.exceededTransferLimit || !j.features.length) break;
  }
  return out;
}
const caltrans = d => async () =>
  (await get(`https://cwwp2.dot.ca.gov/data/d${d}/cctv/cctvStatusD${String(d).padStart(2, '0')}.json`, { timeout: 90e3 })).data
    .map(x => x.cctv)
    .filter(c => c.inService === 'true' && c.imageData.static.currentImageURL)
    .map(c => [
      c.location.locationName,
      ...place(c.location.latitude, c.location.longitude),
      c.imageData.static.currentImageURL,
      c.imageData.streamingVideoURL,
    ]);
/**
 * The traveller sites built by Castle Rock all read their cameras from one kind of list. A camera has one or more views, and each
 * view with video becomes a row. A camera without video gives one row with its first picture.
 */
const castle =
  (state, { video = true } = {}) =>
  async () => {
    const fresh = (v, days) => !v.imageTimestamp || Date.now() - v.imageTimestamp < days * DAY;
    return (
      (await get(`https://${state}tg.carsprogram.org/cameras_v1/api/cameras`))
        // a few carry a slip such as longitude 87 instead of -87
        .filter(c => c.public !== false && c.active !== false && c.location.longitude < -60)
        .flatMap(c => {
          const at = place(c.location.latitude, c.location.longitude),
            live = video ? c.views.filter(v => v.type === 'WMP' && /\.m3u8$/.test(v.url)) : [];
          if (live.length)
            return live.map(v => [
              title(live.length > 1 ? v.name || c.name : c.name),
              ...at,
              fresh(v, 1) ? v.videoPreviewUrl : '',
              v.url,
            ]);
          // a picture that has not changed for a week belongs to a camera that is off
          const still = c.views.map(v => fresh(v, 7) && https(v.type === 'WMP' ? v.videoPreviewUrl : v.url)).find(Boolean);
          return still ? [[title(c.name), ...at, still]] : [];
        })
    );
  };
/* Cameras in Thailand. "tempsus" is a film that says that a camera is out of order. */
const thailand = highways => async () =>
  (await get('https://camera.longdo.com/feed/?command=json'))
    .filter(x => (x.organization === 'กรมทางหลวง') === highways && x.hls_url && !/\/tempsus\.m3u8$/.test(x.hls_url))
    .map(x => [title(x.title), ...place(x.latitude, x.longitude), '', x.hls_url]);
/** From metres in the Lithuanian grid LKS-94 to [latitude, longitude]. */
export function lks94(x, y) {
  const a = 6378137,
    f = 1 / 298.257222101,
    e2 = f * (2 - f),
    ep = e2 / (1 - e2),
    k = 0.9998,
    m = y / k / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256)),
    e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2)),
    p =
      m +
      ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * m) +
      ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * m) +
      ((151 * e1 ** 3) / 96) * Math.sin(6 * m),
    c = ep * Math.cos(p) ** 2,
    t = Math.tan(p) ** 2,
    n = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2),
    s = (a * (1 - e2)) / (1 - e2 * Math.sin(p) ** 2) ** 1.5,
    d = (x - 500000) / (n * k),
    la = p - ((n * Math.tan(p)) / s) * (d ** 2 / 2 - ((5 + 3 * t + 10 * c - 4 * c ** 2 - 9 * ep) * d ** 4) / 24),
    lo =
      (d - ((1 + 2 * t + c) * d ** 3) / 6 + ((5 - 2 * c + 28 * t - 3 * c ** 2 + 8 * ep + 24 * t ** 2) * d ** 5) / 120) /
      Math.cos(p);
  return [(la * 180) / Math.PI, 24 + (lo * 180) / Math.PI];
}
/**
 * Who runs the cameras: { name, area, run }. area is the state, city or country they look after; the Cameras screen offers it by name.
 * run gives rows of [name, latitude, longitude, picture, video]. Picture or video may be empty, not both. New ones go at the end,
 * because the finished rows hold the position in this list. An owner with several lists has parts instead of run.
 */
export const ROADS = [
  {
    name: 'New York City DOT',
    area: 'New York City',
    run: async () =>
      (await get('https://webcams.nyctmc.org/api/cameras'))
        .filter(x => x.isOnline === 'true')
        .map(x => [x.name, ...place(x.latitude, x.longitude), x.imageUrl]),
  },
  {
    name: 'Caltrans (California)',
    area: 'California',
    parts: Array.from({ length: 12 }, (_, i) => [`Caltrans district ${i + 1}`, caltrans(i + 1)]),
  },
  {
    name: 'Transport for London',
    area: 'London',
    run: async () =>
      (await get('https://api.tfl.gov.uk/Place/Type/JamCam')).flatMap(x => {
        const p = Object.fromEntries(x.additionalProperties.map(q => [q.key, q.value]));
        return p.available === 'true' ? [[x.commonName, ...place(x.lat, x.lon), p.imageUrl, p.videoUrl]] : [];
      }),
  },
  {
    name: 'City of Austin',
    area: 'Austin',
    run: async () =>
      (await get('https://data.austintexas.gov/resource/b4k4-adkb.json?$limit=2000'))
        .filter(x => x.camera_status === 'TURNED_ON' && x.location)
        .map(x => [plain(x.location_name), ...place(x.location.coordinates[1], x.location.coordinates[0]), x.screenshot_address]),
  },
  {
    name: 'Fintraffic (Finland)',
    area: 'Finland',
    run: async () =>
      (await get('https://tie.digitraffic.fi/api/weathercam/v1/stations')).features.flatMap(f =>
        f.properties.presets
          .filter(p => p.inCollection)
          .slice(0, 1)
          .map(p => [
            f.properties.name.replace(/_/g, ' '),
            ...place(f.geometry.coordinates[1], f.geometry.coordinates[0]),
            `https://weathercam.digitraffic.fi/${p.id}.jpg`,
          ]),
      ),
  },
  {
    name: 'Iowa DOT',
    area: 'Iowa',
    run: async () =>
      (
        await arcgis(
          'https://services.arcgis.com/8lRhdTsQyJpO52F1/arcgis/rest/services/Traffic_Cameras_View/FeatureServer/0',
          'FID,Desc_,ImageURL,VideoURL,latitude,longitude',
        )
      ).map(({ attributes: a }) => [title(a.Desc_), ...place(a.latitude, a.longitude), a.ImageURL, a.VideoURL]),
  },
  {
    name: 'Maryland CHART',
    area: 'Maryland',
    run: async () =>
      (await get('https://chartexp1.sha.maryland.gov/CHARTExportClientService/getCameraMapDataJSON.do')).data
        .filter(x => x.opStatus === 'OK' && x.commMode === 'ONLINE' && /^[\w.-]+\.maryland\.gov$/.test(x.cctvIp))
        .map(x => [
          title(x.name || x.description),
          ...place(x.lat, x.lon),
          '',
          `https://${x.cctvIp}/rtplive/${x.id}/playlist.m3u8`,
        ]),
  },
  {
    name: 'Delaware DOT',
    area: 'Delaware',
    run: async () =>
      (await get('https://tmc.deldot.gov/json/videocamera.json')).videoCameras
        .filter(x => x.enabled && x.status === 'Active')
        .map(x => [title(x.title), ...place(x.lat, x.lon), '', x.urls.m3u8s?.replace(':443/', '/')]),
  },
  {
    name: 'Seattle DOT',
    area: 'Seattle',
    run: async () =>
      (await get('https://web.seattle.gov/Travelers/api/Map/Data?zoomId=18&type=2')).Features.flatMap(f =>
        f.Cameras.filter(c => c.Type === 'sdot' && /^[\w.-]+\.jpg$/i.test(c.ImageUrl)).map(c => [
          title(c.Description),
          ...place(...f.PointCoordinate),
          'https://www.seattle.gov/trafficcams/images/' + c.ImageUrl,
          `https://61e0c5d388c2e.streamlock.net/live/${c.ImageUrl.replace(/\.jpg$/i, '')}.stream/playlist.m3u8`,
        ]),
      ),
  },
  {
    name: 'Washington State DOT',
    area: 'Washington State',
    run: async () =>
      (
        await arcgis(
          'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer/0',
          'OBJECTID,CameraTitle,ImageURL',
        )
      ).map(f => [title(f.attributes.CameraTitle), ...place(f.geometry?.y, f.geometry?.x), f.attributes.ImageURL]),
  },
  {
    name: 'City of Calgary',
    area: 'Calgary',
    run: async () =>
      (await get('https://data.calgary.ca/resource/k7p9-kppz.json?$limit=2000')).map(x => [
        title(x.camera_location),
        ...place(x.point?.coordinates[1], x.point?.coordinates[0]),
        x.camera_url?.url?.replace(/^http:/, 'https:'),
      ]),
  },
  {
    name: 'City of Toronto',
    area: 'Toronto',
    run: async () => {
      const files = (await get('https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action/package_show?id=traffic-cameras'))
          .result.resources,
        file = files.find(x => /4326\.geojson$/i.test(x.url)),
        deep = c => (Array.isArray(c[0]) ? deep(c[0]) : c);
      return (await get(file.url)).features.map(({ properties: x, geometry: g }) => [
        title([x.MAINROAD, x.CROSSROAD].filter(Boolean).join(' & ')),
        ...place(deep(g.coordinates)[1], deep(g.coordinates)[0]),
        x.IMAGEURL?.replace(/^http:/, 'https:'),
      ]);
    },
  },
  {
    name: 'Transport Department, Hong Kong',
    area: 'Hong Kong',
    run: async () => {
      const xml = await get('https://static.data.gov.hk/td/traffic-snapshot-images/code/Traffic_Camera_Locations_En.xml', {
          as: 'text',
        }),
        tag = (b, k) => b.match(new RegExp(`<${k}>([^<]*)</${k}>`))?.[1];
      return (xml.match(/<image>[\s\S]*?<\/image>/g) || []).map(b => [
        title(tag(b, 'description')).replace(/\s*\[\w+\]$/, ''),
        ...place(tag(b, 'latitude'), tag(b, 'longitude')),
        tag(b, 'url'),
      ]);
    },
  },
  {
    name: 'NZ Transport Agency',
    area: 'New Zealand',
    run: async () => {
      const xml = await get('https://trafficnz.info/service/traffic/rest/4/cameras/all', { as: 'text' });
      return (xml.match(/<camera>[\s\S]*?<\/camera>/g) || [])
        .map(b => b.replace(/<(journey|journeyLeg|region|way)>[\s\S]*?<\/\1>/g, ''))
        .filter(b => b.includes('<offline>false<') && b.includes('<underMaintenance>false<'))
        .map(b => {
          const tag = k => b.match(new RegExp(`<${k}>([^<]*)</${k}>`))?.[1];
          return [title(tag('name')), ...place(tag('latitude'), tag('longitude')), 'https://trafficnz.info' + tag('imageUrl')];
        });
    },
  },
  {
    name: 'Vegagerðin (Iceland)',
    area: 'Iceland',
    run: async () =>
      (await get('https://gagnaveita.vegagerdin.is/api/vefmyndavelar2014_1')).map(x => [
        title(x.Skyring || x.Myndavel),
        ...place(x.Breidd, x.Lengd),
        x.Slod,
      ]),
  },
  { name: 'Minnesota DOT', area: 'Minnesota', run: castle('mn') },
  {
    name: 'Missouri DOT',
    area: 'Missouri',
    // The cameras of Kansas City are left out: their addresses are not streams and refuse requests from elsewhere.
    run: async () =>
      (await get('https://traveler.modot.org/timconfig/feed/desktop/StreamingCams2.json'))
        .filter(x => !x.err && /\.m3u8$/.test(x.html))
        .map(x => [title(x.location.replace(/_/g, ' ')), ...place(x.y, x.x), '', x.html]),
  },
  { name: 'Colorado DOT', area: 'Colorado', run: castle('co') },
  { name: 'Indiana DOT', area: 'Indiana', run: castle('in') },
  // the video of Kansas needs a pass that ends after five minutes
  { name: 'Kansas DOT', area: 'Kansas', run: castle('ks', { video: false }) },
  { name: 'Nebraska DOT', area: 'Nebraska', run: castle('ne') },
  {
    name: 'Michigan DOT',
    area: 'Michigan',
    run: async () =>
      (await get('https://mdotjboss.state.mi.us/MiDrive/camera/list')).map(x => {
        const at = x.county.match(/lat=(-?[\d.]+)&(?:amp;)?lon=(-?[\d.]+)/) || [],
          // the address in the list only points on to this one
          img = x.image
            .match(/src="([^"]+)"/)?.[1]
            .replace('/thumbs/', '/')
            .replace(/\.flv\.jpg/, '.jpg');
        return [title(`${x.route} ${x.location}`), ...place(at[1], at[2]), img];
      }),
  },
  {
    name: 'Oregon DOT',
    area: 'Oregon',
    run: async () => {
      const js = await get('https://tripcheck.com/Scripts/map/data/cctvinventory.js', { as: 'text' });
      return JSON.parse(js.slice(js.indexOf('{'), js.lastIndexOf('}') + 1)).features.map(({ attributes: a }) => [
        title(a.title),
        ...place(a.latitude, a.longitude),
        a.filename ? 'https://tripcheck.com/RoadCams/cams/' + encodeURIComponent(a.filename) : '',
      ]);
    },
  },
  {
    name: 'North Dakota DOT',
    area: 'North Dakota',
    run: async () =>
      (await get('https://travelfiles.dot.nd.gov/geojson_nc/cameras.json')).features.map(f => {
        const c = f.properties.Cameras?.[0];
        return [title(c?.Description), ...place(f.geometry.coordinates[1], f.geometry.coordinates[0]), c?.FullPath];
      }),
  },
  {
    name: 'South Dakota DOT',
    area: 'South Dakota',
    run: async () =>
      (await get('https://sd.cdn.iteris-atis.com/geojson/icons/metadata/icons.cameras.geojson')).features.map(f => {
        const p = f.properties;
        return [
          title(p.route && !p.name?.includes(p.route) ? `${p.route} ${p.name}` : p.name),
          ...place(f.geometry.coordinates[1], f.geometry.coordinates[0]),
          p.cameras?.find(x => x.image && Date.now() - x.updateTime * 1000 < 7 * DAY)?.image,
        ];
      }),
  },
  {
    name: 'West Virginia DOT',
    area: 'West Virginia',
    run: async () => {
      const js = await get('https://wv511.org/wsvc/gmap.asmx/buildCamerasJSONjs', { as: 'text' }),
        field = (s, k) => JSON.parse(`"${s.match(new RegExp(`"${k}":"((?:[^"\\\\]|\\\\.)*)"`))?.[1] ?? ''}"`);
      return (js.match(/"origin":"Camera-[\s\S]*?"start_lng":"[^"]*"/g) || [])
        .filter(s => /STREAMING:1/.test(s) && /^CAM\d+$/.test(field(s, 'md5')))
        .map(s => [
          // "[BER]I-81 @ 0.5": the county stands in the brackets
          title(field(s, 'description').match(/id="camDescription">([^<]*)/)?.[1]).replace(/^\[\w+\]\s*/, ''),
          ...place(field(s, 'start_lat'), field(s, 'start_lng')),
          '',
          `https://vtc1.roadsummary.com/rtplive/${field(s, 'md5')}/playlist.m3u8`,
        ]);
    },
  },
  {
    name: 'Alabama DOT',
    area: 'Alabama',
    // its video is locked, its pictures are open
    run: async () =>
      (await get('https://api.algotraffic.com/v4/Cameras'))
        .filter(c => c.accessLevel === 'Public')
        .map(({ location: l, snapshotImageUrl }) => {
          const known = s => (s && s !== 'Unknown' ? title(s) : ''),
            road = [known(l.displayRouteDesignator), known(l.displayCrossStreet)].filter(Boolean).join(' at ');
          return [[road, known(l.city)].filter(Boolean).join(', '), ...place(l.latitude, l.longitude), snapshotImageUrl];
        }),
  },
  // the foundation passes on the cameras of the Department of Highways next to its own
  { name: 'Department of Highways, Thailand (through the iTIC Foundation)', area: 'Thailand', run: thailand(true) },
  { name: 'iTIC Foundation, Thailand', area: 'Thailand', run: thailand(false) },
  {
    name: 'City of Semarang (Indonesia)',
    area: 'Semarang, Indonesia',
    run: async () => {
      const page = await get('https://pantausemar.semarangkota.go.id/', { as: 'text' }),
        from = page.indexOf('var cctvs = '),
        to = page.indexOf('}]}];', from);
      if (from < 0 || to < 0) throw new Error('the list was not found in the page');
      return JSON.parse(page.slice(from + 12, to + 4)).flatMap(x =>
        x.links.filter(l => l.status === 1).map(l => [title(l.name || x.owner_name), ...place(x.lat, x.lng), '', l.url]),
      );
    },
  },
  {
    name: 'Keelung City Government (Taiwan)',
    area: 'Keelung, Taiwan',
    run: async () => {
      const csv = await get('https://www.klcg.gov.tw/wSite/public/Attachment/016/f1728008895657.csv', { as: 'text' }),
        [head, ...lines] = csv
          .replace(/^\uFEFF/, '')
          .trim()
          .split(/\r?\n/)
          .map(l => l.split(',')),
        at = (l, k) => l[head.indexOf(k)] || '';
      return lines.map(l => [
        title(at(l, 'SurveillanceDescription')),
        ...place(at(l, 'PositionLat'), at(l, 'PositionLon')),
        '',
        at(l, 'VideoStreamURL').replace(/^https:\/\/cctv\.klcg\.gov\.tw(:443)?/i, 'https://cctv.klcg.gov.tw'),
      ]);
    },
  },
  {
    name: 'CITA (Luxembourg)',
    area: 'Luxembourg',
    // A picture for every camera. Live video for one camera on each of six motorways, whose exact place is not told.
    run: async () => {
      const kml = await get('https://www.cita.lu/kml/cameras.kml', { as: 'text' }),
        all = (kml.match(/<Placemark[\s\S]*?<\/Placemark>/g) || []).map(b => {
          const [lo, la] = (b.match(/<coordinates>([^<]*)</)?.[1] || '').split(','),
            id = b.match(/id="camera_(\d+)"/)?.[1];
          return [
            title(b.match(/<name>([^<]*)</)?.[1]),
            ...place(la, lo),
            id && `https://www.cita.lu/info_trafic/cameras/images/cccam_${id}.jpg`,
          ];
        }),
        live = ['A1', 'A3', 'A4', 'A6', 'A7', 'A13'].flatMap(road => {
          const on = all.filter(x => x[0].startsWith(road + ' ')),
            mid = on[on.length >> 1];
          return mid
            ? [
                [
                  `${road}, somewhere on this motorway`,
                  mid[1],
                  mid[2],
                  '',
                  `https://live-edge.rtl.lu/cita/cita_${road.toLowerCase()}/playlist.m3u8`,
                ],
              ]
            : [];
        });
      return [...live, ...all];
    },
  },
  {
    name: 'DGT (Spain)',
    area: 'Spain',
    run: async () =>
      (
        (
          await get('https://nap.dgt.es/datex2/v3/dgt/DevicePublication/camaras_datex2_v37.xml', { as: 'text', timeout: 90e3 })
        ).match(/<ns2:device [\s\S]*?<\/ns2:device>/g) || []
      ).map(b => {
        const tag = k => title(b.match(new RegExp(`<\\w+:${k}>([^<]*)</`))?.[1]),
          at = tag('kilometerPoint');
        return [
          [tag('roadName') + (at ? ` km ${at}` : ''), tag('province')].filter(Boolean).join(', '),
          ...place(tag('latitude'), tag('longitude')),
          tag('deviceUrl'),
        ];
      }),
  },
  {
    name: 'eismoinfo.lt (Lithuania)',
    area: 'Lithuania',
    run: async () =>
      (await get('https://eismoinfo.lt/eismoinfo-backend/camera-info-table')).map(x => [
        title(x.name),
        ...place(...lks94(x.x, x.y)),
        x.image,
      ]),
  },
];
/**
 * Asks every live stream whether it is on, gently: a few at a time for each server. Many owners list cameras that have been off
 * for months. Gives the addresses of those that are certainly off. known: addresses that were off the last time. An owner with
 * hardly any answers is left alone, because then this computer is more likely to be unwelcome than all of its cameras to be off.
 */
export async function silent(rows, { known = new Set(), lanes = 20, waits = [4000, 12000], from = 0.15 } = {}) {
  const state = new Map(),
    asked = rows.filter(x => x[5] && !/\.mp4/.test(x[5]));
  /* true: on, false: off, null: slow, undefined: "not allowed" or "too busy", which says nothing about the camera */
  const ask = async (url, wait) => {
    try {
      const a = await fetch(url, { signal: AbortSignal.timeout(wait) });
      await a.body?.cancel();
      return a.status === 200 ? true : [204, 404, 410].includes(a.status) ? false : undefined;
    } catch (e) {
      return e.name === 'TimeoutError' ? null : undefined;
    }
  };
  const round = async (some, wait) => {
    const hosts = Map.groupBy(some, x => new URL(x[5]).host);
    await Promise.all(
      [...hosts.values()].flatMap(queue =>
        Array.from({ length: Math.min(lanes, queue.length) }, async () => {
          while (queue.length && !stopSign()?.aborted) {
            const url = queue.shift()[5];
            state.set(url, await ask(url, wait));
          }
        }),
      ),
    );
  };
  await round(asked, waits[0]);
  // Caltrans takes eight seconds to say that a camera is off, and others are just slow when many ask: these get a patient second try
  await round(
    asked.filter(x => state.get(x[5]) === null && !known.has(x[5])),
    waits[1],
  );
  const off = new Set();
  for (const own of Map.groupBy(asked, x => x[4]).values()) {
    const bad = own.filter(x => [false, null].includes(state.get(x[5]))),
      good = own.filter(x => state.get(x[5]));
    if (good.length >= from * (good.length + bad.length)) for (const x of bad) off.add(x[5]);
  }
  return off;
}
export async function roadCameras({ prev, extra }) {
  const lists = ROADS.flatMap((o, i) =>
      (o.parts || [[o.name, o.run]]).map(([name, run]) => [name, async () => (await run()).map(x => [...x, i])]),
    ),
    parts = await inParts(lists, {
      prev,
      extra,
      // Caltrans districts are told apart by the address of their pictures
      older: name => {
        const d = name.match(/^Caltrans district (\d+)$/)?.[1];
        return prev.data.rows
          .filter(x => (d ? x[3].includes(`/data/d${d}/`) : prev.data.by[x[4]] === name))
          .map(([n, la, lo, pic, , video]) => [n, la, lo, pic, video, d ? 1 : ROADS.findIndex(o => o.name === name)]);
      },
    });
  const rows = [];
  for (const x of parts.flat()) {
    const by = x.pop(),
      [name, la, lo, img, video] = x,
      pic = https(img),
      live = https(video);
    if (name && placed(la, lo) && (pic || live)) rows.push([name, la, lo, pic, by, ...(live ? [live] : [])]);
  }
  const off = await silent(rows, { known: new Set(prev?.data?.rows.filter(x => x[6]).map(x => x[5])) });
  // a camera that only sends video and is off has nothing to show; the others keep their picture
  return {
    by: ROADS.map(o => o.name),
    in: ROADS.map(o => o.area),
    rows: rows.filter(x => x[3] || !off.has(x[5])).map(x => (off.has(x[5]) ? [...x, 1] : x)),
  };
}

/* ---------- parks, volcanoes, the sea ---------- */
const KYUSHU = 'Kyushu Regional Development Bureau, Japan';
/**
 * Channels on which public bodies stream round the clock and allow it on other pages: [name, latitude, longitude, owner, channel, area].
 * The channel stays when a stream is started anew, which the address of one video does not.
 */
const CHANNELS = [
  [
    'Rivers of the Kinki region, 16 places in turn',
    34.813,
    135.633,
    'Kinki Regional Development Bureau, Japan',
    'UCZP1ToNCzbV_RpPChepbbiw',
    'Osaka and around',
  ],
  ['Chikugo River', 33.323, 130.5, KYUSHU, 'UCxvRdp0VSZtx6NR4Le2TIFA', 'Kyushu'],
  ['Yabe River', 33.183, 130.508, KYUSHU, 'UCb1iYF-zWqswtfNSIQKRt0Q', 'Kyushu'],
  ['Onga River', 33.744, 130.729, KYUSHU, 'UCVsaJK99sGmHic5i9K2TKQw', 'Kyushu'],
  ['Yamakuni River', 33.599, 131.184, KYUSHU, 'UCFfacKhaGlkllMQiATeYCDw', 'Kyushu'],
  ['Oita River', 33.233, 131.606, KYUSHU, 'UCXFM2y5gLvQlYxjQO-ravYg', 'Kyushu'],
  ['Midori River', 32.717, 130.683, KYUSHU, 'UCV8cS-sTne-cXgYaZqY558A', 'Kyushu'],
  ['Kuma River', 32.487, 130.622, KYUSHU, 'UC8ZZlK9HyQ7WmLZbamIvwcg', 'Kyushu'],
  ['Honmyo River', 32.844, 130.053, KYUSHU, 'UCdFxgT9x_8ClcEZACt7Ag2g', 'Kyushu'],
  ['Nanao from the castle hill', 37.009, 136.984, 'Nanao City, Japan', 'UCYAWCLkbY1Heu4tm8SR2-2w', 'Nanao'],
  ['Rijnhaven, Rotterdam', 51.904, 4.496, 'City of Rotterdam', 'UCdtX73uGb9stWFQTr0SfxEQ', 'Rotterdam'],
  [
    'Port of Townsville, lorries at the gate',
    -19.253,
    146.827,
    'Port of Townsville, Australia',
    'UCwVl4_BwKI7SXN4tztuR7Fg',
    'Townsville',
  ],
  [
    'Portugal Cove harbour',
    47.6275,
    -52.857,
    'Harbour Authority of Portugal Cove, Canada',
    'UCBLEfSaBEzs9UySsghI5lDg',
    'Newfoundland',
  ],
  ['Harbor Park, Aransas Pass', 27.9, -97.134, 'City of Aransas Pass, Texas', 'UCjsinVxslvRLtiZy2Exgmmw', 'Aransas Pass'],
];
/* The first three have their own lists. */
export const VIEWS = [
  ...new Set(['US National Park Service', 'US Geological Survey', 'NOAA National Data Buoy Center', ...CHANNELS.map(x => x[3])]),
];
const NPS = 'https://developer.nps.gov/api/v1/',
  KEY = 'api_key=DEMO_KEY'; // the key the park service gives everyone for a few requests an hour
const entities = s => s.replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&amp;/g, '&');
/** What a camera page of the park service shows: { img, video }. */
export function parkPage(html) {
  const tag = html.match(/<img[^>]*id="webcamRefreshImage"[^>]*>/)?.[0] || '',
    src = entities(tag.match(/\ssrc="([^"]+)"/)?.[1] || '');
  return {
    img: https(src.replace(/^http:/, 'https:').replace(/^\/(?!\/)/, 'https://www.nps.gov/')),
    video: html.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})(?![\w-])/)?.[1] || '',
  };
}
async function parks() {
  const [cams, list] = await Promise.all([get(`${NPS}webcams?limit=600&${KEY}`), get(`${NPS}parks?limit=600&${KEY}`)]),
    where = new Map(list.data.map(p => [p.parkCode, [+p.latitude, +p.longitude]])),
    // some entries are pictures of a school quiz
    on = cams.data.filter(
      c => c.status === 'Active' && /^https:\/\/www\.nps\.gov\//.test(c.url) && !/^Question \d+$/.test(c.title),
    );
  let silent = 0;
  const rows = await Promise.all(
    on.map(async c => {
      const park = c.relatedParks[0],
        at = c.latitude ? [+c.latitude, +c.longitude] : where.get(park?.parkCode) || [];
      let shows = {};
      const air = c.url.match(/\/air\/webcams\.htm\?site=(\w+)/)?.[1];
      if (air) {
        const img = `https://www.nps.gov/featurecontent/ard/webcams/images/${air}large.jpg`;
        if ((await get(img, { method: 'HEAD', as: 'text', tries: 2 }).catch(() => null)) === '') shows = { img };
      }
      if (/\/webcam\/view\.htm/.test(c.url))
        try {
          shows = parkPage(await get(c.url, { as: 'text', tries: 2 }));
          await sleep(200);
        } catch {
          silent++;
        }
      // a video can only be shown elsewhere if its owner allows that, which YouTube tells
      if (shows.video)
        await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${shows.video}`, {
          tries: 1,
        }).catch(() => {
          shows.video = '';
        });
      return [title(c.title), ...place(...at), shows.img || '', 0, shows.video || '', c.url, park?.fullName || ''];
    }),
  );
  if (silent > on.length / 3) throw new Error(`${silent} of ${on.length} camera pages did not answer`);
  return rows;
}
const volcanoes = async () =>
  (await get('https://volcview.wr.usgs.gov/ashcam-api/webcamApi/webcams')).webcams
    // the aviation cameras in this list belong to somebody else; a camera without a picture for three days is off
    .filter(c => c.faaInd !== 'Y' && c.currentImageUrl && Date.now() / 1000 - c.lastImageTimestamp < 3 * 86400)
    .map(c => [title(c.webcamName), ...place(c.latitude, c.longitude), c.currentImageUrl, 1, '', c.externalUrl, c.vName || '']);
const buoys = async () =>
  (await get('https://www.ndbc.noaa.gov/buoycams.php'))
    .filter(b => b.img)
    .map(b => [
      title(b.name),
      ...place(b.lat, b.lng),
      'https://www.ndbc.noaa.gov/buoycam.php?station=' + b.id,
      2,
      '',
      'https://www.ndbc.noaa.gov/station_page.php?station=' + b.id,
      'Buoy ' + b.id,
    ]);
/** Rows of [name, latitude, longitude, picture, owner, YouTube video or channel, page, park, volcano or area]. */
export async function viewCameras({ prev, extra }) {
  const parts = await inParts(
    [
      [VIEWS[0], parks],
      [VIEWS[1], volcanoes],
      [VIEWS[2], buoys],
    ],
    { prev, extra, older: name => prev.data.rows.filter(x => VIEWS[x[4]] === name) },
  );
  const channels = CHANNELS.map(([name, la, lo, by, id, area]) => [
    name,
    la,
    lo,
    '',
    VIEWS.indexOf(by),
    id,
    'https://www.youtube.com/channel/' + id,
    area,
  ]);
  return {
    by: VIEWS,
    rows: [...parts.flat().filter(x => x[0] && placed(x[1], x[2]) && (https(x[3]) || x[5] || https(x[6]))), ...channels],
  };
}
