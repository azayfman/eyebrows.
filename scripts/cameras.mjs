// Cameras that their owners publish for everyone to watch: road authorities, cities, parks, volcano observatories, ocean buoys.
// Nothing here comes from cameras that are merely reachable: every list below is given out by the body that runs the cameras.
import { get, inParts, placed, plain, r, sleep } from './helpers.mjs';

const place = (la, lo) => [r(la, 4), r(lo, 4)],
  title = s => plain(String(s ?? '')).replace(/\s+/g, ' '),
  https = u => (/^https:\/\/([\w-]+\.)+[a-z]{2,}(:\d+)?\//i.test(u || '') ? u : '');

/* ---------- roads ---------- */
/** Who runs the cameras. New names go at the end, because the rows hold the position in this list. */
export const ROADS = [
  'New York City DOT',
  'Caltrans (California)',
  'Transport for London',
  'City of Austin',
  'Fintraffic (Finland)',
  'Iowa DOT',
  'Maryland CHART',
  'Delaware DOT',
  'Seattle DOT',
  'Washington State DOT',
  'City of Calgary',
  'City of Toronto',
  'Transport Department, Hong Kong',
  'NZ Transport Agency',
  'Vegagerðin (Iceland)',
];
/** The area each of them looks after, in the same order. The Cameras screen offers these by name. */
export const AREAS = [
  'New York City',
  'California',
  'London',
  'Austin',
  'Finland',
  'Iowa',
  'Maryland',
  'Delaware',
  'Seattle',
  'Washington State',
  'Calgary',
  'Toronto',
  'Hong Kong',
  'New Zealand',
  'Iceland',
];
const caltrans = d => async () =>
  (await get(`https://cwwp2.dot.ca.gov/data/d${d}/cctv/cctvStatusD${String(d).padStart(2, '0')}.json`, { timeout: 90e3 })).data
    .map(x => x.cctv)
    .filter(c => c.inService === 'true' && c.imageData.static.currentImageURL)
    .map(c => [
      c.location.locationName,
      ...place(c.location.latitude, c.location.longitude),
      c.imageData.static.currentImageURL,
      1,
      c.imageData.streamingVideoURL,
    ]);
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
/** Each gives rows of [name, latitude, longitude, picture, owner, video]. Picture or video may be empty, not both. */
const READ = [
  async () =>
    (await get('https://webcams.nyctmc.org/api/cameras'))
      .filter(x => x.isOnline === 'true')
      .map(x => [x.name, ...place(x.latitude, x.longitude), x.imageUrl, 0]),
  null, // Caltrans is read district by district
  async () =>
    (await get('https://api.tfl.gov.uk/Place/Type/JamCam')).flatMap(x => {
      const p = Object.fromEntries(x.additionalProperties.map(q => [q.key, q.value]));
      return p.available === 'true' ? [[x.commonName, ...place(x.lat, x.lon), p.imageUrl, 2, p.videoUrl]] : [];
    }),
  async () =>
    (await get('https://data.austintexas.gov/resource/b4k4-adkb.json?$limit=2000'))
      .filter(x => x.camera_status === 'TURNED_ON' && x.location)
      .map(x => [
        plain(x.location_name),
        ...place(x.location.coordinates[1], x.location.coordinates[0]),
        x.screenshot_address,
        3,
      ]),
  async () =>
    (await get('https://tie.digitraffic.fi/api/weathercam/v1/stations')).features.flatMap(f =>
      f.properties.presets
        .filter(p => p.inCollection)
        .slice(0, 1)
        .map(p => [
          f.properties.name.replace(/_/g, ' '),
          ...place(f.geometry.coordinates[1], f.geometry.coordinates[0]),
          `https://weathercam.digitraffic.fi/${p.id}.jpg`,
          4,
        ]),
    ),
  async () =>
    (
      await arcgis(
        'https://services.arcgis.com/8lRhdTsQyJpO52F1/arcgis/rest/services/Traffic_Cameras_View/FeatureServer/0',
        'FID,Desc_,ImageURL,VideoURL,latitude,longitude',
      )
    ).map(({ attributes: a }) => [title(a.Desc_), ...place(a.latitude, a.longitude), a.ImageURL, 5, a.VideoURL]),
  async () =>
    (await get('https://chartexp1.sha.maryland.gov/CHARTExportClientService/getCameraMapDataJSON.do')).data
      .filter(x => x.opStatus === 'OK' && x.commMode === 'ONLINE' && /^[\w.-]+\.maryland\.gov$/.test(x.cctvIp))
      .map(x => [
        title(x.name || x.description),
        ...place(x.lat, x.lon),
        '',
        6,
        `https://${x.cctvIp}/rtplive/${x.id}/playlist.m3u8`,
      ]),
  async () =>
    (await get('https://tmc.deldot.gov/json/videocamera.json')).videoCameras
      .filter(x => x.enabled && x.status === 'Active')
      .map(x => [title(x.title), ...place(x.lat, x.lon), '', 7, x.urls.m3u8s?.replace(':443/', '/')]),
  async () =>
    (await get('https://web.seattle.gov/Travelers/api/Map/Data?zoomId=18&type=2')).Features.flatMap(f =>
      f.Cameras.filter(c => c.Type === 'sdot' && /^[\w.-]+\.jpg$/i.test(c.ImageUrl)).map(c => [
        title(c.Description),
        ...place(...f.PointCoordinate),
        'https://www.seattle.gov/trafficcams/images/' + c.ImageUrl,
        8,
        `https://61e0c5d388c2e.streamlock.net/live/${c.ImageUrl.replace(/\.jpg$/i, '')}.stream/playlist.m3u8`,
      ]),
    ),
  async () =>
    (
      await arcgis(
        'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer/0',
        'OBJECTID,CameraTitle,ImageURL',
      )
    ).map(f => [title(f.attributes.CameraTitle), ...place(f.geometry?.y, f.geometry?.x), f.attributes.ImageURL, 9]),
  async () =>
    (await get('https://data.calgary.ca/resource/k7p9-kppz.json?$limit=2000')).map(x => [
      title(x.camera_location),
      ...place(x.point?.coordinates[1], x.point?.coordinates[0]),
      x.camera_url?.url?.replace(/^http:/, 'https:'),
      10,
    ]),
  async () => {
    const files = (await get('https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action/package_show?id=traffic-cameras'))
        .result.resources,
      file = files.find(x => /4326\.geojson$/i.test(x.url)),
      deep = c => (Array.isArray(c[0]) ? deep(c[0]) : c);
    return (await get(file.url)).features.map(({ properties: x, geometry: g }) => [
      title([x.MAINROAD, x.CROSSROAD].filter(Boolean).join(' & ')),
      ...place(deep(g.coordinates)[1], deep(g.coordinates)[0]),
      x.IMAGEURL?.replace(/^http:/, 'https:'),
      11,
    ]);
  },
  async () => {
    const xml = await get('https://static.data.gov.hk/td/traffic-snapshot-images/code/Traffic_Camera_Locations_En.xml', {
        as: 'text',
      }),
      tag = (b, k) => b.match(new RegExp(`<${k}>([^<]*)</${k}>`))?.[1];
    return (xml.match(/<image>[\s\S]*?<\/image>/g) || []).map(b => [
      title(tag(b, 'description')).replace(/\s*\[\w+\]$/, ''),
      ...place(tag(b, 'latitude'), tag(b, 'longitude')),
      tag(b, 'url'),
      12,
    ]);
  },
  async () => {
    const xml = await get('https://trafficnz.info/service/traffic/rest/4/cameras/all', { as: 'text' });
    return (xml.match(/<camera>[\s\S]*?<\/camera>/g) || [])
      .map(b => b.replace(/<(journey|journeyLeg|region|way)>[\s\S]*?<\/\1>/g, ''))
      .filter(b => b.includes('<offline>false<') && b.includes('<underMaintenance>false<'))
      .map(b => {
        const tag = k => b.match(new RegExp(`<${k}>([^<]*)</${k}>`))?.[1];
        return [title(tag('name')), ...place(tag('latitude'), tag('longitude')), 'https://trafficnz.info' + tag('imageUrl'), 13];
      });
  },
  async () =>
    (await get('https://gagnaveita.vegagerdin.is/api/vefmyndavelar2014_1')).map(x => [
      title(x.Skyring || x.Myndavel),
      ...place(x.Breidd, x.Lengd),
      x.Slod,
      14,
    ]),
];
const district = n => `Caltrans district ${n}`,
  districts = Array.from({ length: 12 }, (_, i) => i + 1);
export async function roadCameras({ prev, extra }) {
  const parts = await inParts(
    ROADS.flatMap((name, i) => (READ[i] ? [[name, READ[i]]] : districts.map(d => [district(d), caltrans(d)]))),
    {
      prev,
      extra,
      // Caltrans districts are told apart by the address of their pictures
      older: name => {
        const d = name.match(/^Caltrans district (\d+)$/)?.[1];
        return prev.data.rows.filter(x => (d ? x[3].includes(`/data/d${d}/`) : prev.data.by[x[4]] === name));
      },
    },
  );
  const rows = [];
  for (const [name, la, lo, img, by, video] of parts.flat()) {
    const pic = https(img),
      live = https(video);
    if (name && placed(la, lo) && (pic || live)) rows.push([name, la, lo, pic, by, ...(live ? [live] : [])]);
  }
  return { by: ROADS, in: AREAS, rows };
}

/* ---------- parks, volcanoes, the sea ---------- */
export const VIEWS = ['US National Park Service', 'US Geological Survey', 'NOAA National Data Buoy Center'];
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
/** Rows of [name, latitude, longitude, picture, owner, YouTube video, page, park or volcano]. */
export async function viewCameras({ prev, extra }) {
  const parts = await inParts(
    [
      [VIEWS[0], parks],
      [VIEWS[1], volcanoes],
      [VIEWS[2], buoys],
    ],
    { prev, extra, older: name => prev.data.rows.filter(x => VIEWS[x[4]] === name) },
  );
  return { by: VIEWS, rows: parts.flat().filter(x => x[0] && placed(x[1], x[2]) && (https(x[3]) || x[5] || https(x[6]))) };
}
