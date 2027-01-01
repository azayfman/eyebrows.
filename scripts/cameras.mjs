// Cameras that their owners publish for everyone to watch: road authorities, cities, parks, volcano observatories, ocean buoys.
// Nothing here comes from cameras that are merely reachable: every list below is given out by the body that runs the cameras.
import fs from 'node:fs/promises';
import { pictures, silent } from './camera-check.mjs';
import {
  byPlace,
  california,
  indiana,
  indianaView,
  iowa,
  iowaView,
  isCode,
  isDevice,
  keelung,
  looking,
  newYork,
  numbered,
  oregonView,
  reads,
  roadSide,
  thai,
  toldApart,
  vancouverView,
} from './camera-names.mjs';
import { DAY, csvObjects, get, inParts, placed, plain, r, sleep, table } from './helpers.mjs';
import { STATES, km } from '../js/core/geo.js';

const place = (la, lo) => [r(la, 4), r(lo, 4)],
  title = s => plain(String(s ?? '')).replace(/\s+/g, ' '),
  capitals = s => s.toLowerCase().replace(/(?<![\p{L}'])\p{L}/gu, c => c.toUpperCase()),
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
      // a "Mountain Ave" crosses I-210 in two counties, and SR-116 crosses US-101 twice
      [
        c.location.county && `${title(c.location.county)} County`,
        roadSide(c.location.direction),
        c.location.nearbyPlace && `near ${capitals(title(c.location.nearbyPlace))}`,
      ],
    ]);
/**
 * The traveller sites built by Castle Rock all read their cameras from one kind of list. A camera has one or more views, and each
 * view with video becomes a row. A camera without video gives one row with its first picture.
 */
const castle =
  (state, { video = true, view } = {}) =>
  async () => {
    const fresh = (v, days) => !v.imageTimestamp || Date.now() - v.imageTimestamp < days * DAY;
    return (
      (await get(`https://${state}tg.carsprogram.org/cameras_v1/api/cameras`))
        // a few carry a slip such as longitude 87 instead of -87
        .filter(c => c.public !== false && c.active !== false && c.location.longitude < -60)
        .flatMap(c => {
          const at = place(c.location.latitude, c.location.longitude),
            { routeId: road, cityReference: town } = c.location,
            mile = c.location.linearReference,
            // the codes of Indiana hold the road and the mile already
            where = isDevice(c.name) ? '' : [!c.name.includes(road) && road, plain(town)].filter(Boolean).join(', '),
            // Colorado writes the number of the camera into its addresses, such as ".../025S21695CAM1ML2/playlist.m3u8"
            nth = v => v.url.match(/\dCAM(\d)/)?.[1],
            says = v => [view?.(c.name) || where, mile && `mile ${r(mile, 1)} on ${road}`, nth(v) && `camera ${nth(v)}`],
            live = video ? c.views.filter(v => v.type === 'WMP' && /\.m3u8$/.test(v.url)) : [];
          if (live.length)
            return live.map(v => [
              title(live.length > 1 ? v.name || c.name : c.name),
              ...at,
              fresh(v, 1) ? v.videoPreviewUrl : '',
              v.url,
              says(v),
            ]);
          // a picture that has not changed for a week belongs to a camera that is off
          const shot = v => fresh(v, 7) && https(v.type === 'WMP' ? v.videoPreviewUrl : v.url),
            still = c.views.find(shot);
          return still ? [[title(c.name), ...at, shot(still), '', says(still)]] : [];
        })
    );
  };
/**
 * Whether a camera of the highways in Thailand has the stream of another one: "PER-11-010" with ".../PER_11_008.stream/...". PER-11-123
 * is the second camera at the place of PER_11_023.
 */
export function strayStream(name, stream) {
  const [, road, n] = name.match(/^PER-(\d+)-(\d+)/) || [],
    [, road2, n2] = stream.match(/PER_(\d+)_(\d+)/) || [];
  return !!(n && n2) && (road !== road2 || n % 100 !== n2 % 100);
}
/* Cameras in Thailand. "tempsus" is a film that says that a camera is out of order. */
const thailand = highways => async () =>
  (await get('https://camera.longdo.com/feed/?command=json'))
    .filter(x => (x.organization === 'กรมทางหลวง') === highways && x.hls_url && !/\/tempsus\.m3u8$/.test(x.hls_url))
    .filter(x => !strayStream(x.title, x.hls_url))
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
const US = 'United States',
  CANADA = 'Canada',
  EUROPE = 'Europe',
  ASIA = 'Asia',
  PACIFIC = 'Australia and New Zealand';
/**
 * Who runs the cameras: { name, area, land, pace, run, say }. area is the state, city or country they look after; the Cameras screen offers
 * it by name, in the group `land`. run gives rows of [name, latitude, longitude, picture, video]. Picture or video may be empty, not
 * both. pace: how often the pictures are made anew, in seconds, as
 * measured on 1 January 2027; to ask more often only brings the same picture again. say turns the names of this owner into words. New ones go at the end, because the finished rows hold the position in this
 * list. An owner with several lists has parts instead of run.
 */
export const ROADS = [
  {
    name: 'New York City DOT',
    area: 'New York City',
    land: US,
    pace: 10,
    say: newYork,
    run: async () =>
      (await get('https://webcams.nyctmc.org/api/cameras'))
        .filter(x => x.isOnline === 'true')
        .map(x => [x.name, ...place(x.latitude, x.longitude), x.imageUrl]),
  },
  {
    name: 'Caltrans (California)',
    area: 'California',
    land: US,
    pace: 60,
    say: california,
    parts: Array.from({ length: 12 }, (_, i) => [`Caltrans district ${i + 1}`, caltrans(i + 1)]),
  },
  {
    name: 'Transport for London',
    area: 'London',
    land: EUROPE,
    pace: 300,
    run: async () =>
      (await get('https://api.tfl.gov.uk/Place/Type/JamCam')).flatMap(x => {
        const p = Object.fromEntries(x.additionalProperties.map(q => [q.key, q.value]));
        return p.available === 'true' ? [[x.commonName, ...place(x.lat, x.lon), p.imageUrl, p.videoUrl, looking(p.view)]] : [];
      }),
  },
  {
    name: 'City of Austin',
    area: 'Austin',
    land: US,
    pace: 300,
    run: async () =>
      (await get('https://data.austintexas.gov/resource/b4k4-adkb.json?$limit=2000'))
        .filter(x => x.camera_status === 'TURNED_ON' && x.location)
        .map(x => [plain(x.location_name), ...place(x.location.coordinates[1], x.location.coordinates[0]), x.screenshot_address]),
  },
  {
    name: 'Fintraffic (Finland)',
    area: 'Finland',
    land: EUROPE,
    pace: 600,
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
    land: US,
    pace: 120,
    say: iowa,
    run: async () =>
      (
        await arcgis(
          'https://services.arcgis.com/8lRhdTsQyJpO52F1/arcgis/rest/services/Traffic_Cameras_View/FeatureServer/0',
          'FID,Desc_,ImageName,ImageURL,VideoURL,latitude,longitude',
        )
      ).map(({ attributes: a }) => [
        title(a.Desc_),
        ...place(a.latitude, a.longitude),
        a.ImageURL,
        a.VideoURL,
        iowaView(title(a.ImageName)),
      ]),
  },
  {
    name: 'Maryland CHART',
    area: 'Maryland',
    land: US,
    run: async () =>
      (await get('https://chartexp1.sha.maryland.gov/CHARTExportClientService/getCameraMapDataJSON.do')).data
        .filter(x => x.opStatus === 'OK' && x.commMode === 'ONLINE' && /^[\w.-]+\.maryland\.gov$/.test(x.cctvIp))
        .map(x => [
          // half of them are named "713023", and the place stands in the description
          title(!x.name || (isCode(x.name.trim()) && x.description?.trim()) ? x.description : x.name),
          ...place(x.lat, x.lon),
          '',
          `https://${x.cctvIp}/rtplive/${x.id}/playlist.m3u8`,
        ]),
  },
  {
    name: 'Delaware DOT',
    area: 'Delaware',
    land: US,
    run: async () =>
      (await get('https://tmc.deldot.gov/json/videocamera.json')).videoCameras
        .filter(x => x.enabled && x.status === 'Active')
        .map(x => [title(x.title), ...place(x.lat, x.lon), '', x.urls.m3u8s?.replace(':443/', '/')]),
  },
  {
    name: 'Seattle DOT',
    area: 'Seattle',
    land: US,
    pace: 300,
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
    land: US,
    pace: 60,
    run: async () =>
      (
        await arcgis(
          'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer/0',
          'OBJECTID,CameraTitle,ImageURL,CompassDirection',
        )
      )
        .map(f => [
          title(f.attributes.CameraTitle),
          ...place(f.geometry?.y, f.geometry?.x),
          f.attributes.ImageURL,
          '',
          [
            looking(f.attributes.CompassDirection),
            // "005vc00237.jpg" stands at mile 2.37 of Interstate 5
            (m => m && `mile ${m[1] / 100}`)(f.attributes.ImageURL?.match(/\/\d{3}vc(\d{5})\.jpg$/)),
          ],
        ])
        // the cameras of Oregon near the border and the one of Seattle come from their owners
        .filter(x => !/^https?:\/\/(www\.)?(tripcheck\.com|seattle\.gov)\//i.test(x[3])),
  },
  {
    name: 'City of Calgary',
    area: 'Calgary',
    land: CANADA,
    pace: 60,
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
    land: CANADA,
    pace: 300,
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
    land: ASIA,
    pace: 60,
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
    land: PACIFIC,
    pace: 60,
    run: async () => {
      const xml = await get('https://trafficnz.info/service/traffic/rest/4/cameras/all', { as: 'text' });
      return (xml.match(/<camera>[\s\S]*?<\/camera>/g) || [])
        .map(b => b.replace(/<(journey|journeyLeg|way)>[\s\S]*?<\/\1>/g, ''))
        .filter(b => b.includes('<offline>false<') && b.includes('<underMaintenance>false<'))
        .map(b => {
          const region = b.match(/<region>[\s\S]*?<name>([^<]*)</)?.[1],
            own = b.replace(/<region>[\s\S]*?<\/region>/, ''),
            tag = k => own.match(new RegExp(`<${k}>([^<]*)</${k}>`))?.[1];
          return [
            title(tag('name')),
            ...place(tag('latitude'), tag('longitude')),
            'https://trafficnz.info' + tag('imageUrl'),
            '',
            [title(region), looking(tag('direction')?.replace(/bound$/, ''))],
          ];
        });
    },
  },
  {
    name: 'Vegagerðin (Iceland)',
    area: 'Iceland',
    land: EUROPE,
    pace: 300,
    run: async () =>
      (await get('https://gagnaveita.vegagerdin.is/api/vefmyndavelar2014_1')).map(x => [
        title(x.Skyring || x.Myndavel),
        ...place(x.Breidd, x.Lengd),
        x.Slod,
        '',
        title(x.Myndavel),
      ]),
  },
  { name: 'Minnesota DOT', area: 'Minnesota', land: US, pace: 300, run: castle('mn') },
  {
    name: 'Missouri DOT',
    area: 'Missouri',
    land: US,
    // The cameras of Kansas City are left out: their addresses are not streams and refuse requests from elsewhere.
    run: async () =>
      (await get('https://traveler.modot.org/timconfig/feed/desktop/StreamingCams2.json'))
        .filter(x => !x.err && /\.m3u8$/.test(x.html))
        .map(x => [title(x.location.replace(/_/g, ' ')), ...place(x.y, x.x), '', x.html])
        // one camera is entered a second time, with the address of another crossing: the entry whose address has its name stays
        .filter((x, _, all) => {
          const own = y => reads(y[4]).includes(reads(y[0]));
          return own(x) || !all.some(y => y !== x && own(y) && reads(y[0]) === reads(x[0]) && y[1] === x[1] && y[2] === x[2]);
        }),
  },
  { name: 'Colorado DOT', area: 'Colorado', land: US, pace: 120, run: castle('co') },
  { name: 'Indiana DOT', area: 'Indiana', land: US, pace: 300, say: indiana, run: castle('in', { view: indianaView }) },
  // the video of Kansas needs a pass that ends after five minutes
  { name: 'Kansas DOT', area: 'Kansas', land: US, pace: 120, run: castle('ks', { video: false }) },
  { name: 'Nebraska DOT', area: 'Nebraska', land: US, pace: 300, run: castle('ne') },
  {
    name: 'Michigan DOT',
    area: 'Michigan',
    land: US,
    pace: 60,
    run: async () =>
      (await get('https://mdotjboss.state.mi.us/MiDrive/camera/list')).map(x => {
        const at = x.county.match(/lat=(-?[\d.]+)&(?:amp;)?lon=(-?[\d.]+)/) || [],
          county = title(x.county.replace(/<.*/s, '')),
          // the address in the list only points on to this one
          img = x.image
            .match(/src="([^"]+)"/)?.[1]
            .replace('/thumbs/', '/')
            .replace(/\.flv\.jpg/, '.jpg');
        return [title(`${x.route} ${x.location}`), ...place(at[1], at[2]), img, '', [county, roadSide(x.direction)]];
      }),
  },
  {
    name: 'Oregon DOT',
    area: 'Oregon',
    land: US,
    pace: 600,
    run: async () => {
      const js = await get('https://tripcheck.com/Scripts/map/data/cctvinventory.js', { as: 'text' });
      return (
        JSON.parse(js.slice(js.indexOf('{'), js.lastIndexOf('}') + 1))
          .features.map(({ attributes: a }) => [
            title(a.title),
            ...place(a.latitude, a.longitude),
            a.filename ? 'https://tripcheck.com/RoadCams/cams/' + encodeURIComponent(a.filename) : '',
            '',
            oregonView(a.filename, a.title),
          ])
          // Its neighbours' cameras come from themselves: Oregon's copies may be months old and still carry the time of today.
          // California begins at 42 degrees north; across the river it shows only those of Vancouver, Washington.
          .filter(x => x[1] >= 42 && !/ Washington - Vancouver\b/.test(x[0]))
      );
    },
  },
  {
    name: 'North Dakota DOT',
    area: 'North Dakota',
    land: US,
    pace: 600,
    say: s => s.replace(/ - NDDOT$/, ''),
    run: async () =>
      (await get('https://travelfiles.dot.nd.gov/geojson_nc/cameras.json')).features.map(f => {
        const c = f.properties.Cameras?.[0];
        return [title(c?.Description), ...place(f.geometry.coordinates[1], f.geometry.coordinates[0]), c?.FullPath];
      }),
  },
  {
    name: 'South Dakota DOT',
    area: 'South Dakota',
    land: US,
    pace: 600,
    run: async () =>
      (await get('https://sd.cdn.iteris-atis.com/geojson/icons/metadata/icons.cameras.geojson')).features.map(f => {
        const p = f.properties,
          c = p.cameras?.find(x => x.image && Date.now() - x.updateTime * 1000 < 7 * DAY),
          mile = c?.description?.match(/@ MP ([\d.]+)/)?.[1];
        return [
          title(p.route && !p.name?.includes(p.route) ? `${p.route} ${p.name}` : p.name),
          ...place(f.geometry.coordinates[1], f.geometry.coordinates[0]),
          c?.image,
          '',
          [mile && `mile ${mile}`, looking(c?.name)].filter(Boolean).join(', '),
        ];
      }),
  },
  {
    name: 'West Virginia DOT',
    area: 'West Virginia',
    land: US,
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
    land: US,
    pace: 300,
    // its video is locked, its pictures are open
    run: async () =>
      (await get('https://api.algotraffic.com/v4/Cameras'))
        .filter(c => c.accessLevel === 'Public')
        .map(({ location: l, snapshotImageUrl }) => {
          const known = s => (s && s !== 'Unknown' ? title(s) : ''),
            road = [known(l.displayRouteDesignator), known(l.displayCrossStreet)].filter(Boolean).join(' at ');
          return [
            [road, known(l.city)].filter(Boolean).join(', '),
            ...place(l.latitude, l.longitude),
            snapshotImageUrl,
            '',
            [roadSide(l.direction), l.linearReference && `mile ${l.linearReference}`],
          ];
        }),
  },
  // the foundation passes on the cameras of the Department of Highways next to its own
  {
    name: 'Department of Highways, Thailand (through the iTIC Foundation)',
    area: 'Thailand',
    land: ASIA,
    say: thai,
    run: thailand(true),
  },
  { name: 'iTIC Foundation, Thailand', area: 'Thailand', land: ASIA, say: thai, run: thailand(false) },
  {
    name: 'City of Semarang (Indonesia)',
    area: 'Semarang, Indonesia',
    land: ASIA,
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
    land: ASIA,
    say: keelung,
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
    land: EUROPE,
    pace: 60,
    // A picture for every camera. Live video for one camera on each of six motorways, whose exact place is not told.
    run: async () => {
      const kml = await get('https://www.cita.lu/kml/cameras.kml', { as: 'text' }),
        all = (kml.match(/<Placemark[\s\S]*?<\/Placemark>/g) || []).map(b => {
          const [lo, la] = (b.match(/<coordinates>([^<]*)</)?.[1] || '').split(','),
            id = b.match(/id="camera_(\d+)"/)?.[1];
          return [
            title(b.match(/<name>([^<]*)</)?.[1]).replace(/^(\w+) - Camera (\d+)$/, 'Motorway $1, camera $2'),
            ...place(la, lo),
            id && `https://www.cita.lu/info_trafic/cameras/images/cccam_${id}.jpg`,
          ];
        }),
        live = ['A1', 'A3', 'A4', 'A6', 'A7', 'A13'].flatMap(road => {
          const on = all.filter(x => x[0].startsWith(`Motorway ${road},`)),
            mid = on[on.length >> 1];
          return mid
            ? [
                [
                  `Motorway ${road}, its cameras in turn`,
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
    land: EUROPE,
    pace: 300,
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
          '',
          [
            tag('roadDestination') && `towards ${tag('roadDestination')}`,
            { positive: 'side of rising km', negative: 'side of falling km' }[tag('tpegDirectionRoad')],
          ],
        ];
      }),
  },
  {
    name: 'eismoinfo.lt (Lithuania)',
    area: 'Lithuania',
    land: EUROPE,
    pace: 300,
    run: async () =>
      (await get('https://eismoinfo.lt/eismoinfo-backend/camera-info-table')).map(x => [
        title(x.name),
        ...place(...lks94(x.x, x.y)),
        x.image,
      ]),
  },
  {
    name: 'DriveBC (British Columbia)',
    area: 'British Columbia',
    land: CANADA,
    pace: 600,
    // the list of the province's open data catalogue. Some of the cameras belong to others, who are named as such.
    run: async () =>
      csvObjects(
        await get(
          'https://catalogue.data.gov.bc.ca/dataset/6b39a910-6c77-476f-ac96-7b4f18849b1c/resource/a9d52d85-8402-4ce7-b2ac-a2779837c48a/download/webcams.csv',
          { as: 'text' },
        ),
      )
        .filter(x => !/(provided|courtesy|supplied|owned|operated)/i.test(plain(x.credit)))
        .map(x => [
          title(x.caption || x.camName).replace(/[.*\s]+$/, ''),
          ...place(x.latitude, x.longitude),
          x.links_imageURL?.replace(/^http:/, 'https:'),
        ]),
  },
  {
    name: 'City of Vancouver',
    area: 'Vancouver',
    land: CANADA,
    pace: 600,
    // The open data portal lists the places. The page of each place holds its pictures, one for every direction.
    run: async () => {
      const list = await get('https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/web-cam-url-links/exports/json');
      let lost = 0;
      const rows = await Promise.all(
        list.map(async x => {
          const page = https(x.url?.replace(/^http:/, 'https:')),
            html = page && (await get(page, { as: 'text', tries: 2 }).catch(() => (lost++, '')));
          // over each picture stands what it shows; the words for the blind in the picture itself are sometimes those of its neighbour
          return [
            ...(html || '').matchAll(
              /(?:<strong>([^<]*)<\/strong>(?:(?!<strong>|<img)[^])*)?<img[^>]*\ssrc="(cameraimages\/[^"]+)"[^>]*>/gi,
            ),
          ].map(([tag, says, src]) => {
            const [, file] = src.match(/([^/]+?)(?:North|South|East|West)?\.\w+$/i),
              // where two pictures look the same way, the file ends in the street: "Marine4141stEast.jpg", "Marine41MarineEast.jpg"
              street = title(x.name)
                .split(/ and | & /)
                .find(s => s.split(' ').some(w => w.length > 2 && file.endsWith(w)));
            return [
              [title(x.name), vancouverView(title(says), src, title(tag.match(/\salt="([^"]*)"/i)?.[1]))]
                .filter(Boolean)
                .join(', '),
              ...place(x.geo_point_2d?.lat, x.geo_point_2d?.lon),
              new URL(src, page).href,
              '',
              street && `on ${street}`,
            ];
          });
        }),
      );
      if (lost > list.length / 3) throw new Error(`${lost} of ${list.length} pages did not answer`);
      return rows.flat();
    },
  },
];
export async function roadCameras({ prev, extra }) {
  const lists = ROADS.flatMap((o, i) =>
      (o.parts || [[o.name, o.run]]).map(([name, run]) => [
        name,
        async () => (await run()).map(x => [title(o.say ? o.say(title(x[0])) : x[0]), ...[1, 2, 3, 4].map(k => x[k]), i, x[5]]),
      ]),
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
  const rows = tidy(parts.flat());
  const [{ off, on }, { dark, day }] = await Promise.all([
    silent(rows, { known: new Set(prev?.data?.rows.filter(x => x[6]).map(x => x[5])) }),
    pictures(rows),
  ]);
  return {
    by: ROADS.map(o => o.name),
    in: ROADS.map(o => o.area),
    land: ROADS.map(o => o.land),
    pace: ROADS.map(o => o.pace || 0),
    rows: numbered(
      byPlace(
        rows
          .flatMap(x => {
            const [name, la, lo, pic, by, live] = x;
            if (!dark.has(pic)) {
              const end = [live || '', off.has(live) ? 1 : 0, day.get(pic) || ''];
              while (end.length && !end.at(-1)) end.pop();
              return [[name, la, lo, pic, by, ...end]];
            }
            // the picture shows nothing: the camera stays if its video plays (the clips of London show the same as its pictures)
            return on.has(live) ? [[name, la, lo, '', by, live]] : [];
          })
          .filter(x => x[3] || !x[6]),
      ),
    ),
  };
}
/**
 * From what the owners give, [name, latitude, longitude, picture, video, owner, what it says about the view], to the rows of the file:
 * [name, latitude, longitude, picture, owner, video]. Every picture and stream is there once, and cameras of one name are told apart.
 */
export function tidy(given) {
  const views = new Map(),
    rows = [],
    folders = new Set(given.map(x => https(x[3]).replace(/\/[^/]*$/, '')));
  for (const [name, la, lo, img, video, by, view] of given) {
    const pic = folders.has(https(img)) ? '' : https(img), // Nebraska names the folder where there is no picture
      live = https(video);
    if (!name || !placed(la, lo) || !(pic || live)) continue;
    rows.push([name, la, lo, pic, by, ...(live ? [live] : [])]);
    views.set(rows.at(-1), view);
  }
  return toldApart(onePicture(oneStream(rows)), x => views.get(x));
}
/** A stream that several cameras of an owner give as theirs can show only one of them: the one whose number stands in the address. */
export function oneStream(rows) {
  const drop = new Set();
  for (const alike of Map.groupBy(
    rows.filter(x => x[5]),
    x => `${x[4]} ${x[5]}`,
  ).values()) {
    if (alike.length < 2) continue;
    const plainly = s => s.toLowerCase().replace(/[^a-z0-9]/g, ''),
      own = alike.find(x => (x[0].match(/[A-Z]+(?:-\d+)+/) || []).some(n => plainly(x[5]).includes(plainly(n))));
    for (const x of alike) if (x !== (own || alike[0])) drop.add(x);
  }
  return rows.filter(x => !drop.has(x));
}

/** A picture that several cameras of an owner give as theirs is shown once. A camera with a video of its own stays with that. */
export function onePicture(rows) {
  const had = new Set();
  return rows.filter(x => {
    const key = `${x[4]} ${x[3]}`;
    if (!x[3] || !had.has(key)) return had.add(key);
    x[3] = '';
    return x[5];
  });
}

/* ---------- parks, volcanoes, the sea ---------- */
const KYUSHU = 'Kyushu Regional Development Bureau, Japan';
/**
 * Channels on which public bodies stream round the clock and allow it on other pages:
 * [name, latitude, longitude, owner, channel, place, state or country, its group].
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
    'Japan',
    ASIA,
  ],
  ['Chikugo River', 33.323, 130.5, KYUSHU, 'UCxvRdp0VSZtx6NR4Le2TIFA', 'Kyushu', 'Japan', ASIA],
  ['Yabe River', 33.183, 130.508, KYUSHU, 'UCb1iYF-zWqswtfNSIQKRt0Q', 'Kyushu', 'Japan', ASIA],
  ['Onga River', 33.744, 130.729, KYUSHU, 'UCVsaJK99sGmHic5i9K2TKQw', 'Kyushu', 'Japan', ASIA],
  ['Yamakuni River', 33.599, 131.184, KYUSHU, 'UCFfacKhaGlkllMQiATeYCDw', 'Kyushu', 'Japan', ASIA],
  ['Oita River', 33.233, 131.606, KYUSHU, 'UCXFM2y5gLvQlYxjQO-ravYg', 'Kyushu', 'Japan', ASIA],
  ['Midori River', 32.717, 130.683, KYUSHU, 'UCV8cS-sTne-cXgYaZqY558A', 'Kyushu', 'Japan', ASIA],
  ['Kuma River', 32.487, 130.622, KYUSHU, 'UC8ZZlK9HyQ7WmLZbamIvwcg', 'Kyushu', 'Japan', ASIA],
  ['Honmyo River', 32.844, 130.053, KYUSHU, 'UCdFxgT9x_8ClcEZACt7Ag2g', 'Kyushu', 'Japan', ASIA],
  ['Nanao from the castle hill', 37.009, 136.984, 'Nanao City, Japan', 'UCYAWCLkbY1Heu4tm8SR2-2w', 'Nanao', 'Japan', ASIA],
  ['Rijnhaven, Rotterdam', 51.904, 4.496, 'City of Rotterdam', 'UCdtX73uGb9stWFQTr0SfxEQ', 'Rotterdam', 'Netherlands', EUROPE],
  [
    'Port of Townsville, lorries at the gate',
    -19.253,
    146.827,
    'Port of Townsville, Australia',
    'UCwVl4_BwKI7SXN4tztuR7Fg',
    'Townsville',
    'Australia',
    PACIFIC,
  ],
  [
    'Portugal Cove harbour',
    47.6275,
    -52.857,
    'Harbour Authority of Portugal Cove, Canada',
    'UCBLEfSaBEzs9UySsghI5lDg',
    'Portugal Cove',
    'Newfoundland',
    CANADA,
  ],
  [
    'Harbor Park, Aransas Pass',
    27.9,
    -97.134,
    'City of Aransas Pass, Texas',
    'UCjsinVxslvRLtiZy2Exgmmw',
    'Aransas Pass',
    'Texas',
    US,
  ],
];
const GEONET = 'GeoNet, Earth Sciences New Zealand';
/* The first four have their own lists. */
export const VIEWS = [
  ...new Set([
    'US National Park Service',
    'US Geological Survey',
    'NOAA National Data Buoy Center',
    GEONET,
    ...CHANNELS.map(x => x[3]),
  ]),
];
/* As pace in ROADS, for those of VIEWS that send pictures */
const PACE = {
  'US National Park Service': 60,
  'US Geological Survey': 300,
  'NOAA National Data Buoy Center': 900,
  [GEONET]: 300,
};
const NPS = 'https://developer.nps.gov/api/v1/',
  KEY = 'api_key=DEMO_KEY'; // the key the park service gives everyone for a few requests an hour
const entities = s => s.replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&amp;/g, '&');
/**
 * What a camera page of the park service shows: { img, video, player, bare, explore }. player names a player that may only stand on
 * that page: HDOnTap refuses every other one, EarthCam, Angelcam, Ozolio and Pixelcaster make theirs for the site of their customer,
 * and the Yosemite Conservancy wants an agreement before its pictures are shown elsewhere. So these cameras are watched there.
 * bare: the page is there, but it holds no camera.
 */
export function parkPage(html) {
  const tag = html.match(/<img[^>]*id="webcamRefreshImage"[^>]*>/)?.[0] || '',
    src = entities(tag.match(/\ssrc="([^"]+)"/)?.[1] || ''),
    img = https(src.replace(/^http:/, 'https:').replace(/^\/(?!\/)/, 'https://www.nps.gov/')),
    video = html.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})(?![\w-])/)?.[1] || '',
    box = html.match(/class="Multimedia__WebcamContainer"([\s\S]*?)class="Multimedia__Content"/)?.[1] || '',
    player =
      box.match(/\sdata-camera="([^"]+)"/)?.[1] ||
      entities(box.match(/<(?:iframe|script|embed|video|source)\b[^>]*\ssrc=["']([^"']+)/)?.[1] || '').replace(/^https?:/, '');
  return {
    img,
    video,
    player,
    bare: !img && !video && !player && /<title>[^<]*webcam|Multimedia__Webcam/i.test(html),
    // many cameras at animals are run by Explore.org for the park
    explore: /explore\.org/i.test(html),
  };
}
/**
 * What YouTube says about a video: 'on', 'off' if it is gone, 'closed' if it may not be shown on other pages, or 'film' for one with the
 * best moments. Of a video that is gone YouTube still says "OK", only without its title. No answer says nothing about the video.
 */
async function videoState(id) {
  try {
    const a = await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`, { tries: 2 });
    return !a?.title ? 'off' : /highlight/i.test(a.title) ? 'film' : 'on';
  } catch (e) {
    return /error 40[04]$/.test(e.message) ? 'off' : /error 40[13]$/.test(e.message) ? 'closed' : 'on';
  }
}
/* The live cameras of these parks are run by Explore.org, which starts its videos anew with another address. Its page has those of now. */
const EXPLORE = { parks: /^(Katmai|Channel Islands) /, page: 'https://explore.org/livecams' };
/* The Yosemite Conservancy asks for an agreement before its pictures are shown elsewhere: https://www.nps.gov/yose/learn/photosmultimedia/webcams.htm */
const ASKS_FIRST = /^https:\/\/pixelcaster\.com\/yosemite\//;
/*
 * Cameras whose page in the list is empty, while they are shown on another one: by the park, or by EarthCam, which runs the one at
 * Pearl Harbor "in partnership with the National Park Service"
 */
const MOVED = {
  'https://www.nps.gov/media/webcam/view.htm?id=3E1AF082-BA97-587E-D15A79CF33A7F938': {
    page: 'https://www.nps.gov/stea/learn/photosmultimedia/webcams.htm',
  },
  'https://www.nps.gov/media/webcam/view.htm?id=4B50339E-FB5C-4549-8130-94C84466395A': {
    page: 'https://www.earthcam.com/usa/hawaii/oahu/pearlharbor/',
    name: 'USS Arizona Memorial',
  },
};
async function parks() {
  const [cams, list] = await Promise.all([get(`${NPS}webcams?limit=600&${KEY}`), get(`${NPS}parks?limit=600&${KEY}`)]),
    where = new Map(list.data.map(p => [p.parkCode, [+p.latitude, +p.longitude]])),
    stateOf = await stateFinder(),
    // some entries are pictures of a school quiz, others tests
    on = cams.data.filter(
      c => c.status === 'Active' && /^https:\/\/www\.nps\.gov\//.test(c.url) && !/^(Question \d+|Test)$/i.test(c.title.trim()),
    );
  const middle = c => where.get(c.relatedParks[0]?.parkCode),
    spot = c => (c.latitude ? [+c.latitude, +c.longitude] : middle(c) || []),
    vague = vaguePlaces(on.map(c => ({ c, name: c.title, at: spot(c), middle: middle(c), own: !!c.latitude })));
  const players = new Map(); // page -> its player
  let silent = 0;
  const rows = await Promise.all(
    on.map(async (c, i) => {
      const park = c.relatedParks[0],
        at = spot(c);
      let shows = {},
        page = c.url;
      const air = c.url.match(/\/air\/webcams\.htm\?site=(\w+)/)?.[1];
      if (air) shows = { img: `https://www.nps.gov/featurecontent/ard/webcams/images/${air}large.jpg` };
      if (/\/webcam\/view\.htm/.test(c.url))
        try {
          shows = parkPage(await get(c.url, { as: 'text', tries: 2 }));
          await sleep(200);
        } catch {
          silent++;
        }
      if (ASKS_FIRST.test(shows.img)) shows = { player: shows.img };
      if (shows.video) {
        const state = await videoState(shows.video);
        if (state === 'film') return null;
        if (state !== 'on') shows.video = '';
        if (state === 'off') {
          if (shows.explore || EXPLORE.parks.test(park?.fullName || '')) page = EXPLORE.page;
          else shows.bare = !shows.img; // on its own page there is only that video
        }
      }
      const there = shows.bare && MOVED[page];
      if (there) {
        page = there.page;
        // that page may be taken away one day as well
        shows.bare = await get(page, { as: 'text', tries: 2 }).then(
          () => false,
          e => /error 4(04|10)$/.test(e.message),
        );
      }
      if (shows.bare) return null; // nothing to see here or there
      if (!shows.img && !shows.video && page !== EXPLORE.page && shows.player) players.set(page, shows.player);
      return [
        there?.name || title(c.title),
        ...place(...at),
        shows.img || '',
        0,
        shows.video || '',
        page,
        park?.fullName || '',
        stateOf(...at, park?.states),
        US,
        shows.player ? 1 : 0, // it can be watched on its page even if its picture does not come
        vague[i] ? 1 : 0,
      ];
    }),
  );
  if (silent > on.length / 3) throw new Error(`${silent} of ${on.length} camera pages did not answer`);
  // the same camera is entered several times in the list, sometimes without the name of its park or its place
  const had = new Set(),
    keys = x => (x[3] || x[5] ? [x[3] || x[5]] : [players.get(x[6]), `${x[0]}, ${x[7]}`].filter(Boolean));
  return rows
    .filter(Boolean)
    .sort((a, b) => !a[7] - !b[7] || a[11] - b[11])
    .filter(x => {
      const again = keys(x).some(k => had.has(k));
      for (const k of keys(x)) had.add(k);
      return !again;
    });
}
/**
 * Which cameras of parks stand at a rough place only: those without one of their own get the middle of the park, and some parks give
 * that, or one spot, to cameras that are miles apart. list: [{ name, at, middle, own }]. Gives true or false for each.
 */
export function vaguePlaces(list) {
  const start = x =>
    x.name
      .toLowerCase()
      .split(/[^a-z]+/, 2)
      .join(' ');
  return list.map(x => {
    if (!x.own) return true;
    const same = list.filter(y => y.own && y.at.every((n, i) => n.toFixed(4) === x.at[i].toFixed(4))),
      names = new Set(same.map(start)).size;
    return names > 1 && (same.length > 2 || (!!x.middle && km(...x.at, ...x.middle) < 0.2));
  });
}
const ISLANDS = { GU: 'Guam', AS: 'American Samoa', MP: 'Northern Mariana Islands', VI: 'US Virgin Islands' };
/**
 * Tells the US state of a place: (latitude, longitude, "WY,MT,ID") => "Wyoming". The borders in our file are rough, and islands are
 * missing from it, so a place outside all of them belongs to the state with the closest border.
 */
export async function stateFinder(file = new URL('../data/states.json', import.meta.url)) {
  const { data } = JSON.parse(await fs.readFile(file, 'utf8')),
    called = n => (n === 'Washington' ? 'Washington State' : n),
    all = data.map(({ n, t, g }) => ({ n, rings: (t === 'Polygon' ? [g] : g).map(p => p[0]) })),
    inside = (ring, la, lo) => {
      let odd = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [x1, y1] = ring[i],
          [x2, y2] = ring[j];
        if (y1 > la !== y2 > la && lo < ((x2 - x1) * (la - y1)) / (y2 - y1) + x1) odd = !odd;
      }
      return odd;
    };
  return (la, lo, codes = '') => {
    const names = codes
      .split(',')
      .map(c => STATES[c.trim()] || ISLANDS[c.trim()])
      .filter(Boolean);
    if (names.length === 1) return called(names[0]);
    if (!placed(la, lo)) return called(names[0] || '');
    const some = all.filter(x => !names.length || names.includes(x.n)),
      hit = some.find(x => x.rings.some(ring => inside(ring, la, lo)));
    if (hit) return called(hit.n);
    let best = names[0] || '',
      far = 600;
    for (const x of some)
      for (const ring of x.rings)
        for (const [lo2, la2] of ring) {
          const d = km(la, lo, la2, lo2);
          if (d < far) [best, far] = [x.n, d];
        }
    return called(best);
  };
}
const volcanoes = async () => {
  const stateOf = await stateFinder();
  return (
    (await get('https://volcview.wr.usgs.gov/ashcam-api/webcamApi/webcams')).webcams
      // the aviation cameras in this list belong to somebody else; a camera without a picture for three days is off
      .filter(c => c.faaInd !== 'Y' && c.currentImageUrl && Date.now() / 1000 - c.lastImageTimestamp < 3 * 86400)
      .map(c => [
        title(c.webcamName),
        ...place(c.latitude, c.longitude),
        c.currentImageUrl,
        1,
        '',
        c.externalUrl,
        c.vName || '',
        stateOf(+c.latitude, +c.longitude),
        US,
      ])
  );
};
const SEA = 'The open sea';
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
      SEA,
      SEA,
    ]);
/* The volcano cameras of GeoNet: [name of its page and picture, latitude, longitude, volcano, what is seen]. Its list of stations tells where they stand. */
const NZ_VOLCANOES = [
  ['raoulisland', -29.2673, -177.9072, 'Raoul Island', 'Raoul Island'],
  ['whakatane', -37.9569, 177.0008, 'Whakaari / White Island', 'Whakaari / White Island from Whakatāne'],
  ['tekaha', -37.7484, 177.6922, 'Whakaari / White Island', 'Whakaari / White Island from Te Kaha'],
  ['tongariro', -38.9749, 175.6948, 'Tongariro', 'Tongariro from the north'],
  ['tongarirotemaaricrater', -39.0944, 175.6412, 'Tongariro', 'Te Maari crater on Tongariro'],
  ['ngauruhoetongariro', -39.2964, 175.7663, 'Ngāuruhoe and Tongariro', 'Ngāuruhoe and Tongariro from the south-east'],
  ['ngauruhoe', -39.1673, 175.4806, 'Ngāuruhoe', 'Ngāuruhoe from the west'],
  ['ruapehunorth', -39.1673, 175.4806, 'Ruapehu', 'Ruapehu from the north'],
  ['ruapehueast', -39.2964, 175.7663, 'Ruapehu', 'Ruapehu from the east'],
  ['ruapehusouth', -39.3846, 175.4704, 'Ruapehu', 'Ruapehu from the south'],
  ['taranaki', -39.0624, 174.0734, 'Taranaki Maunga', 'Taranaki Maunga from New Plymouth'],
];
/** GeoNet gives every camera a page and a picture with one name. A camera that is taken away leaves the page with the list of them. */
async function geonet() {
  const page = await get('https://www.geonet.org.nz/volcano/cameras', { as: 'text' });
  return NZ_VOLCANOES.filter(([id]) => new RegExp(`/volcano/cameras/${id}\\W`).test(page)).map(([id, la, lo, volcano, name]) => [
    name,
    la,
    lo,
    `https://images.geonet.org.nz/volcano/cameras/latest/${id}.jpg`,
    VIEWS.indexOf(GEONET),
    '',
    'https://www.geonet.org.nz/volcano/cameras/' + id,
    volcano,
    'New Zealand',
    PACIFIC,
  ]);
}
/**
 * Rows of [name, latitude, longitude, picture, owner, YouTube video or channel, page, park, volcano or place, area, date of the picture
 * if it is older than a day, 1 if it stands only somewhere in that park]. The area is the position of a state or country in `in`; `land` holds the group of each.
 */
export async function viewCameras({ prev, extra }) {
  const parts = await inParts(
      [
        [VIEWS[0], parks],
        [VIEWS[1], volcanoes],
        [VIEWS[2], buoys],
        [GEONET, geonet],
      ],
      {
        prev,
        extra,
        older: name =>
          prev.data.rows
            .filter(x => VIEWS[x[4]] === name)
            .map(x => [...x.slice(0, 8), prev.data.in[x[8]] || '', prev.data.land[x[8]] || '', 0, x[10] || 0]),
      },
    ),
    rows = parts.flat().filter(x => x[0] && placed(x[1], x[2]) && (https(x[3]) || x[5] || https(x[6]))),
    { dark, day } = await pictures(rows),
    areas = table([]),
    land = [],
    of = (area, group) => {
      const i = areas.id(area);
      land[i] = group;
      return i;
    };
  return {
    by: VIEWS,
    pace: VIEWS.map(name => PACE[name] || 0),
    in: areas.out,
    land,
    rows: numbered(
      [
        ...rows
          // a camera whose picture shows nothing and that has no video is off
          .filter(x => !dark.has(x[3]) || x[5] || x[10])
          .map(x => {
            const end = [(!dark.has(x[3]) && day.get(x[3])) || '', x[11] || 0];
            while (end.length && !end.at(-1)) end.pop();
            return [...x.slice(0, 3), dark.has(x[3]) ? '' : x[3], ...x.slice(4, 8), of(x[8], x[9]), ...end];
          }),
        ...CHANNELS.map(([name, la, lo, by, id, where, area, group]) => [
          name,
          la,
          lo,
          '',
          VIEWS.indexOf(by),
          id,
          'https://www.youtube.com/channel/' + id,
          where,
          of(area, group),
        ]),
      ],
      x => x[7],
    ), // in two parks there can be a camera "Visitor Center"
  };
}
