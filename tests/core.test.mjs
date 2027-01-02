// Dates, numbers, positions, place search, windows, tabs, menus and requests.
import { eitherWay, geoLink, nearestCode, notAName, parseCoords, readGeoLink, shortCode } from '../js/core/coords.js';
import { mapLinks } from '../js/inv/geotools.js';
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('core');

/* positions in many forms */
const near = (s, lat, lon, by = 0.0006) => {
  const r = parseCoords(s);
  check(`position “${s}”`, r && Math.abs(r[0] - lat) < by && Math.abs(r[1] - lon) < by, r);
};
const NY = [40.7128, -74.006],
  PARIS = [48.8584, 2.2945];
for (const s of [
  '40.7128, -74.006',
  '40.7128 -74.0060',
  '40.7128° N, 74.0060° W',
  '40.7128° N 74.0060° W',
  'N 40° 42′ 46″ W 74° 0′ 21.6″',
  `74°00'21.6"W 40°42'46"N`,
  `40°42.768'N, 74°0.36'W`,
  '40,7128; -74,0060',
  'lat: 40.7128, lon: -74.006',
  'https://www.google.com/maps/place/X/@40.7,-74.1,12z/data=!3m1!4b1!8m2!3d40.7128!4d-74.006!16z',
  'https://www.google.com/maps/search/?api=1&query=40.7128%2C-74.0060',
  'https://www.google.com/maps/@40.7128,-74.006,15z',
  'https://www.bing.com/maps?cp=40.7128~-74.006&lvl=16',
  'https://www.openstreetmap.org/?mlat=40.7128&mlon=-74.006#map=5/1/1',
])
  near(s, ...NY);
for (const s of ['18TWL8395907350', '18T WL 83959 07350', '18T 583959 4507350', '87G7PX7V+4H']) near(s, ...NY, 0.001);
for (const s of [
  'geo:48.8584,2.2945?z=17',
  'https://yandex.com/maps/?ll=2.2945%2C48.8584&z=17',
  'https://yandex.com/maps/?pt=2.2945,48.8584&z=17&l=sat',
])
  near(s, ...PARIS);
near('31U DQ 48251 11932', ...PARIS, 0.001);
/* what people share and paste: links of map apps and sites, and positions as programs, notices and this app write them */
for (const s of [
  // Apple Maps on an iPhone, now and before
  'https://maps.apple.com/place?address=5%20Avenue%20Anatole%20France&coordinate=48.858400,2.294500&name=Eiffel%20Tower&place-id=I63&map=explore',
  'https://maps.apple.com/?address=Paris&auid=1&ll=48.8584,2.2945&lsp=9902&q=Eiffel%20Tower',
  'https://zoom.earth/#view=48.8584,2.2945,10z',
  'https://zoom.earth/maps/satellite/#view=48.8584,2.2945,10z/overlays=radar',
  'https://www.suncalc.org/#/48.8584,2.2945,17/2026.06.21/15:30/1/3',
  'https://satellites.pro/France_map#48.858400,2.294500,17',
  'https://wego.here.com/?map=48.8584,2.2945,15,normal',
  'https://share.here.com/l/48.8584,2.2945,Eiffel?z=15',
  'https://www.waze.com/live-map/directions?to=ll.48.8584%2C2.2945',
  'https://wikimapia.org/#lang=en&lat=48.8584&lon=2.2945&z=12',
  'https://www.windy.com/?48.8584,2.2945,5',
  'https://opentopomap.org/#map=15/48.8584/2.2945',
  'https://explore.panoramax.fr/#focus=map&map=17/48.8584/2.2945',
  'https://osm.org/go/0BOdUs9e--',
  'https://geohack.toolforge.org/geohack.php?pagename=Eiffel_Tower&params=48_51_30.2_N_2_17_40.2_E_region:FR-75',
  // the name is more exact than the middle of the view behind the @
  `https://www.google.com/maps/place/48%C2%B051'30.2%22N+2%C2%B017'40.2%22E/@48.85,2.28,17z/data=!4m4`,
  // the name of the place comes along when one shares from an app
  'Eiffel Tower\nhttps://www.google.com/maps/@48.8584,2.2945,17z',
  '485130N0021740E',
  '485130.2N 0021740.2E',
  'N485130 E0021740',
  'POINT(2.2945 48.8584)',
  'SRID=4326;POINT Z (2.2945 48.8584 35)',
  '{"type":"Point","coordinates":[2.2945,48.8584]}',
  '+48.8584+002.2945+035.000/',
  'Zone 31 north, 448252 m east, 5411955 m north',
  'UTM 31U 448252 5411955',
])
  near(s, ...PARIS);
for (const s of ['40.7128, –74.0060', '40.7128, — 74.0060', '40.7128 −74.0060']) near(s, ...NY);
/* Sites that write the longitude first, each as the site itself writes it: the links of Esri's Wayback, the French Geoportail and
   openrouteservice, the scripts of OpenAerialMap and of NASA's fire map, and the help of Worldview, whose v= holds the edges of the
   view: west, south, east, north. Read the other way round they all lie in the sea off Somalia. */
for (const s of [
  'https://livingatlas.arcgis.com/wayback/#mapCenter=2.29450%2C48.85840%2C17&mode=explore',
  'https://livingatlas.arcgis.com/wayback/#active=1&ext=2.0945,48.7584,2.4945,48.9584',
  'https://www.arcgis.com/home/webmap/viewer.html?center=2.2945,48.8584&level=12',
  'https://www.geoportail.gouv.fr/carte?c=2.2945,48.8584&z=17',
  'https://cartes.gouv.fr/explorer-les-cartes/?c=2.2945,48.8584&z=17',
  'https://map.openaerialmap.org/#/2.2945,48.8584,12',
  'https://maps.openrouteservice.org/#/place/@2.2945,48.8584,14',
  'https://www.strava.com/heatmap#12/2.2945/48.8584/hot/all',
  'https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@2.2945,48.8584,10.0z',
  'https://worldview.earthdata.nasa.gov/?v=2.0945,48.7584,2.4945,48.9584&t=2026-01-01',
  'https://earth.nullschool.net/#current/wind/surface/level/orthographic=2.29,48.85,3000/loc=2.2945,48.8584',
  'https://öpnvkarte.de/#2.2945;48.8584;14'.replace('öpnvkarte', 'xn--pnvkarte-m4a'),
])
  near(s, ...PARIS);
near('https://livingatlas.arcgis.com/wayback/#mapCenter=-115.29850%2C36.06400%2C14&mode=explore', 36.064, -115.2985);
// and sites that write the latitude first, or give the numbers names
for (const s of [
  'https://explore.panoramax.fr/?focus=map&map=17/48.858400/2.294500',
  'https://adresse.data.gouv.fr/carte-base-adresse-nationale#48.8584_2.2945_16',
  'https://overpass-turbo.eu/?Q=x&C=48.8584;2.2945;12',
  'https://kartaview.org/map/@48.8584,2.2945,15z',
  'https://www.ventusky.com/?p=48.8584;2.2945;8',
  'https://www.flightradar24.com/48.8584,2.2945/12',
  'https://example.com/map?lon=2.2945&zoom=12&lat=48.8584',
  'https://example.com/map?x=2.2945&y=48.8584&z=12',
  // and what people copy out of an address, or write by hand
  '@48.8584,2.2945,17z',
  '48.8584,2.2945,17z',
  '/@48.8584,2.2945,17z/data=!3m1!4b1',
  'lat=48.8584&lon=2.2945',
  '!3d48.8584!4d2.2945',
  'geo:0,0?q=48.8584,2.2945(Eiffel Tower)',
  'Eiffel Tower 48.8584, 2.2945',
  '48.8584 2.2945 Paris',
  'lon: 2.2945, lat: 48.8584',
  'Lon/Lat: 2.2945, 48.8584',
  'Longitude 2.2945 Latitude 48.8584',
  '{"lng":2.2945,"lat":48.8584}',
  'PSN 485130N0021740E',
])
  near(s, ...PARIS);
/* Directions in other languages, and as words. What stands directly behind a number belongs to it: New York is not in Kyrgyzstan. */
for (const s of [
  '40.7128° N, 74.0060° Ouest',
  '40.7128 Norte 74.0060 Oeste',
  '40.7128 Nord, 74.0060 Ovest Nuova York',
  '40.7128 N, 74.0060 West, New York',
  '40.7128 N, 74.0060 vest',
  '40.7128 n. Br., 74.0060 w. L.',
  '40.7128° с. ш., 74.0060° з. д.',
  '40,7128° N, 74,0060° W',
  'New York 40.7128 (N), 74.0060 (W)',
  '40.7128, 74.0060 degrees West',
  '40 degrees 42 minutes 46 seconds north, 74 degrees 0 minutes 21.6 seconds west',
  'New York: lat 40.7128, lon 74.0060 Oeste',
  'West 74.0060, North 40.7128',
  // a minus says it already, so an O behind it begins the next word
  '40.7128, -74.0060 O',
  '40.7128, -74.0060 West Broadway',
])
  near(s, ...NY);
for (const [s, lat, lon] of [
  [`19° 26' N, 99° 08' Oeste`, 19.43333, -99.13333], // Mexico City
  ['Málaga 36.7213, 4.4214 Oeste', 36.7213, -4.4214],
  ['33.8568 Sud, 151.2153 Est Sydney', -33.8568, 151.2153],
  ['London 51.5N 0.12W', 51.5, -0.12],
  ['52.5200 N, 13.4050 Ost', 52.52, 13.405],
  // names that only look like directions
  ['41.1579, -8.6291 O Porto', 41.1579, -8.6291],
  ['Key West 24.5551, -81.7800', 24.5551, -81.78],
  ['Key West 24.55 N 81.78 W', 24.55, -81.78],
  ['N 40.71 W 74.01 North Bergen', 40.71, -74.01],
  ['Route 66 N 35.0844 W 106.6504', 35.0844, -106.6504],
  ['12.5 S 30.2 E 18.1 S', -12.5, 30.2],
  ['Gare de l’Est 48.8768, 2.3591', 48.8768, 2.3591],
  ['48.8809, 2.3553 Nord-Ouest de Paris', 48.8809, 2.3553],
  ['-33.8568, 151.2153 West Ryde', -33.8568, 151.2153],
  ['53.3498, 6.2603 O’Connell', 53.3498, 6.2603],
])
  near(s, lat, lon);
/* and the same for the order of the two numbers, in words or in code */
for (const s of [
  'Eiffel Tower lon/lat 2.2945 48.8584',
  'Eiffel Tower lat/lon 48.8584 2.2945',
  '2.2945, 48.8584 (lon/lat) Eiffel Tower',
  'Eiffel Tower lng 2.2945 lat 48.8584',
  'Länge, Breite: 2.2945, 48.8584 Eiffelturm',
  'lon 2.2945, 48.8584',
  '2.2945, lat 48.8584',
  'fromLonLat([2.2945, 48.8584])',
  'new google.maps.LatLng(48.8584, 2.2945)',
  'POINT(2.2945 48.8584) Eiffel Tower',
  '<wpt lat="48.8584" lon="2.2945">',
])
  near(s, ...PARIS);
near('Hạ Long 20.9101, 107.1839', 20.9101, 107.1839); // the bay, not the longitude
/* A way at Yandex has the latitude first, other than the rest of its links: the example in its own help for links, from one place in
   Saint Petersburg to another. The end of the way counts, as with Google. */
near('https://yandex.ru/maps/?rtext=59.967870,30.242658~59.898495,30.299559&rtt=mt', 59.898495, 30.299559);
near('https://yandex.ru/maps/?ll=30.27,59.93&rtext=~59.898495%2C30.299559&rtt=auto', 59.898495, 30.299559);
// the two numbers of Sydney can only be read in one way, whoever wrote them
for (const s of ['https://example.com/map?pos=151.2153,-33.8568', 'https://example.com/map?pos=-33.8568,151.2153'])
  near(s, -33.8568, 151.2153);
// the app reads its own links to other maps, everywhere on the globe
for (const at of [PARIS, [-33.8568, 151.2153], [64.1466, -21.9426], [-54.8019, -68.303], [0.3476, 32.5825]])
  for (const [name, link] of mapLinks(...at)) {
    const r = parseCoords(link);
    check(`its own link to ${name} is read at ${at}`, r && Math.hypot(r[0] - at[0], r[1] - at[1]) < 1e-6, [link, r]);
  }
// a link of an unknown site with two numbers that could both be the latitude: both are given, and it is no position
for (const [s, two] of [
  ['https://example.com/map?pos=2.2945,48.8584', [2.2945, 48.8584]],
  ['https://example.com/#12/48.8584/2.2945', [48.8584, 2.2945]],
  // a site that is known, but not this part of its links
  ['https://yandex.com/maps/?text=48.8584,2.2945', [48.8584, 2.2945]],
]) {
  const r = eitherWay(s);
  check(
    `“${s}” can be read in two ways`,
    !parseCoords(s) && r?.length === 2 && r[0].join() === two.join() && r[1].join() === [...two].reverse().join(),
    [parseCoords(s), r],
  );
  check('and it is said that the order is not known', /48\.8584/.test(notAName(s)) && /2\.2945/.test(notAName(s)), notAName(s));
}
check('a position can be read in one way only', !eitherWay('48.8584, 2.2945') && !eitherWay(mapLinks(...PARIS)[5][1]));
near('4851N00217E005', 48.85, 2.2833);
near('Zone 56 south, 334904 m east, 6252283 m north', -33.8568, 151.2153);
near('https://2gis.ru/moscow?m=37.6177%2C55.7558%2F12', 55.7558, 37.6177);
near('https://osm.org/go/0EEQjE--', 51.511, 0.055, 0.001); // the example of OpenStreetMap's own description
/* Short plus codes, from the test list of their inventors (google/open-location-code, shortCodeTests.csv) */
for (const [full, lat, lon, short] of [
  ['9C3W9QCJ+2VX', 51.3708675, -1.217765625, 'CJ+2VX'],
  ['9C3W9QCJ+2VX', 51.3550125, -1.217765625, '9QCJ+2VX'],
  ['8FVC2GGG+GG', 46.976, 8.526, '2GGG+GG'],
  ['8FRCXGGG+GG', 47.026, 8.526, 'XGGG+GG'],
  ['8FR9GXGG+GG', 46.526, 8.026, 'GXGG+GG'],
  ['8FRCG2GG+GG', 46.526, 7.976, 'G2GG+GG'],
  ['CFX22222+22', 89.6, 0, '2222+22'],
  ['2CXXXXXX+XX', -81, 0, 'XXXXXX+XX'],
]) {
  const [a, b] = [nearestCode(short, lat, lon), parseCoords(full)];
  check(`the short code ${short} is ${full}`, a && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, [a, b]);
}
check(
  'a short code and its town are told apart',
  shortCode('V75V+8Q Paris, France')?.town === 'Paris, France' && !shortCode('8FW4V75V+8Q'),
);
/* what is no name of a place is never looked up outside */
for (const [s, re] of [
  ['https://maps.app.goo.gl/AbCdEf123', /short link hides its position/],
  ['maps.app.goo.gl/AbCdEf123', /short link/],
  ['Eiffel Tower https://maps.app.goo.gl/AbCdEf123', /short link/],
  ['https://maps.apple/p/AbCdEf', /short link/],
  ['https://maps.apple.com/?q=Somewhere', /no position in this link/],
  ['example.com/a', /no position in this link/],
  ['91.5, 10', /Latitude goes from -90 to 90/],
  ['10, 190', /Longitude goes from -180 to 180/],
  ['48.8583', /two numbers/],
  [`48°75'N 2°17'E`, /cannot be read as a position/],
  ['40.7128 – 74.0060', /cannot be read/],
  ['+1 202 555 0100', /cannot be read/],
  ['///filled.count.soap', /what3words/],
  ['V75V+8Q', /needs its town/],
  ['31UDQ482511193', /grid reference/],
  ['someone@example.com', /e-mail/],
  ['Eiffel Tower maps.app.goo.gl/AbCdEf123', /short link/],
  ['geo:91,10', /Latitude goes from -90 to 90/],
  ['4x.85, 2.29', /letter among the digits/],
  [`48°51'30"N 2°17'40"O`, /letter O means west/],
  ['PSN 486130N0021740E', /cannot be read as a position/],
  ['31U 448252 4411935', /UTM/],
  ['https://uri.amap.com/marker?position=116.397,39.909', /China/],
  ['Paris someone@example.com', /e-mail/],
  ['WVWZZZ1JZXW00O001', /number of a vehicle/],
  ['VIN: 1HGCM82633A00435', /number of a vehicle/],
  ['DE89370400440532013000', /number of a bank account/],
  ['DE89 3704 0044 0532 0130 00', /number of a bank account/],
  ['0123456789abcdef', /no name of a place/],
  ...['WVWZZZ 1JZXW00O001', 'WVWZZ Z1JZX W00O001', 'WVWZ ZZ1J ZXW0 0O001', 'WVWZZZ 1JZXW000001', '1HGCM 82633 A004352'].map(x => [
    x,
    /number of a vehicle/,
  ]),
  // sites with a name of one letter, with or without something in front, and links made unclickable
  ...['t.co/AbCd123', 'g.co/kgs/AbCd12', 'see t.co/AbCd123', 'T.CO/AbCd123', 't[.]co/AbCd123', 'maps.app.goo.gl / AbCdEf123'].map(
    x => [x, /short link/],
  ),
  ...[
    't.me/somechannel/1234',
    'x.com/someone/status/12345',
    'm.example.com/someone',
    '1.bp.example.com/a.jpg',
    'hxxps://example[.]com/path',
    'кремль.рф/news',
    '163.com/dy/article/ABC123',
    '12306.cn/index',
    '163.COM/dy/article/ABC123',
    '444.hu/2024/05/12/valami-hir',
    '24.hu/belfold/2024/05/12/cikk',
    '72.ru/text/gorod/123',
    'see 1177.se/Stockholm/hitta-vard',
    '12306.cn',
    '1177.se',
  ].map(x => [x, /no position in this link/]),
  ['name[at]example.org', /e-mail/],
  ['/home/user/list.txt', /where a file is kept/],
  // the letter O, which is west in one language and east in the other
  ...[
    '40.7128 N, 74.0060 O',
    '40.7128° N, 74.0060° O',
    `36° 43' 12" N, 4° 25' 13" O`,
    'Málaga 36.7213, 4.4214 O',
    'N 40.7128, O 74.0060 New York',
    'Tour Eiffel 48,8584, 2,2945 O',
    'New York: lat 40.7128, lon 74.0060 O',
  ].map(x => [x, /letter O means west/]),
  // what can be a direction or a name
  ['40.7128, 74.0060, West', /“West” beside the numbers/],
  ['52.5200, 13.4050 West Berlin', /“West” beside the numbers/],
  ['40.7128, 74.0060 longitud oeste', /“oeste” beside the numbers/],
  ['40.7128° N, 74.0060° V', /“V” beside the numbers/],
  ['Terminal E 48.8584, 2.2945', /“E” beside the numbers/],
  ['word '.repeat(300), /too long/],
])
  check(`“${s}” is refused with a sentence`, re.test(notAName(s)), notAName(s));
for (const s of [
  'Paris',
  '10115',
  '110 00',
  '100-0001',
  '75007 Paris',
  'SE1 9SE',
  'E14',
  'N1',
  'St.Gallen',
  'Area 51',
  '10 Downing Street',
  'V75V+8Q Paris',
  'Springfield, Illinois',
  '48.85, 2.29',
  // numbers in the names of streets, roads and houses are no positions with a slip
  'Av. Paulista, 1.578, 01.310-200 São Paulo',
  'Via 1° Maggio 12, Roma',
  'Hauptstr. 12.5',
  'I-81 @ 0.5',
  'M25',
  'E 14',
  'Zone 1',
  'Karl-Marx-Str. 12, 10115 Berlin',
  '5/12 Nguyễn Huệ',
  'Long Beach 90802',
  'Vin-sur-Caramy 83170',
  // no links, no vehicles and no bank accounts
  'St.Gallen/Winkeln',
  'S.Marco/Venezia',
  's.marco/venezia',
  '5.OG/Hinterhaus',
  '12.OG/Hinterhaus Berlin',
  '10.UG/Keller',
  '12.km/Hauptstr',
  'Hauptstr 24.de',
  'Washington D.C./Maryland',
  'ул.Ленина/3',
  'SALINA KS 67401-1234',
  'Trujillo 157B 24881',
  '1234 MAPLE AVE 90210',
  'US 50 AT SIXTY FOOT RD',
  '147-61 45TH AVE 11355',
  '14413 170TH PL 98135',
  '9037 265TH CIR 39203',
  '4121 104TH CIR 33056',
  '11040 91ST ROW 63517',
  '5 W 45th St',
  '',
])
  check(`“${s}” may be looked up`, notAName(s) === '', notAName(s));
near('56H LH 34904 52283', -33.8568, 151.2153, 0.001);
near('https://maps.google.com/?q=40,-74', 40, -74);
/* Military grid references as they are usually written, in one piece. The references and positions were worked out with the mgrs
   library (GeoTrans of the US government): the middle of the named square is at most 0.71 of its width away. */
for (const [lat, lon, ...refs] of [
  [51.5074, -0.1278, '30UXC91', '30UXC9910', '30UXC993101', '30UXC99311016', '30UXC9931610163'],
  [-1.2864, 36.8172, '37MBU55', '37MBU5757', '37MBU571577', '37MBU57115771', '37MBU5711057710'],
  [69.6492, 18.9553, '34WDC22', '34WDC2028', '34WDC206280', '34WDC20652808', '34WDC2065328081'],
  [-54.8019, -68.303, '19FEV42', '19FEV4427', '19FEV448270', '19FEV44802702', '19FEV4480527029'],
  [21.3069, -157.8583, '4QFJ15', '4QFJ1856', '04QFJ184565', '04QFJ18415654', '04QFJ1841756542'],
  [78.2232, 15.6267, '33XWG18', '33XWG1483', '33XWG142833', '33XWG14278335', '33XWG1427883355'],
])
  refs.forEach((r, i) => {
    const [head, d] = [r.slice(0, -2 * (i + 1)), r.slice(-2 * (i + 1))],
      half = d.length / 2,
      metres = 10 ** (4 - i);
    for (const s of [
      r,
      `${head} ${d.slice(0, half)} ${d.slice(half)}`,
      `${head.slice(0, -2)} ${head.slice(-2)} ${d}`.toLowerCase(),
    ]) {
      const c = parseCoords(s),
        off = c && Math.hypot((c[0] - lat) * 111320, (c[1] - lon) * 111320 * Math.cos((lat * Math.PI) / 180));
      check(`grid reference “${s}”`, c && off < metres * 0.71 * 1.01 + 1, [c, off]);
    }
  });
for (const s of ['30UXC9931016', '30U XC 99 3101', '30UXC12345678901'])
  check(`not a grid reference: “${s}”`, parseCoords(s) === null);
{
  const a = geoLink({
      lat: -33.8568,
      lon: 151.2153,
      at: Date.parse('2026-05-01T03:04:05Z'),
      dir: 123.45,
      mag: true,
      name: 'IMG 1/2&x.jpg',
    }),
    b = readGeoLink(a),
    c = readGeoLink(geoLink({ lat: 1, lon: 2, at: '2026-05-01T13:04:05' }));
  check(
    'a link into Geoint keeps place, moment, direction and name',
    b.lat === -33.8568 &&
      b.lon === 151.2153 &&
      b.at === Date.parse('2026-05-01T03:04:05Z') &&
      b.dir === 123.5 &&
      b.mag &&
      b.name === 'IMG 1/2&x.jpg',
    [a, b],
  );
  check('a clock time without a zone stays one', c.at === '2026-05-01T13:04:05' && c.dir === null, c);
  const how = near => [geoLink({ lat: 1, lon: 2, near }), readGeoLink(geoLink({ lat: 1, lon: 2, near })).near];
  check(
    'a link into Geoint says when a place is more than one spot, as a country is, and nothing for a street',
    JSON.stringify([0, 11, 15, undefined].map(how)) ===
      JSON.stringify([
        ['#/investigate/geoint/1.000000,2.000000/near=0', 0],
        ['#/investigate/geoint/1.000000,2.000000/near=11', 11],
        ['#/investigate/geoint/1.000000,2.000000', undefined],
        ['#/investigate/geoint/1.000000,2.000000', undefined],
      ]),
    [0, 11, 15, undefined].map(how),
  );
  check(
    'and what somebody wrote there that is no such number is left out',
    ['x', '-3', '40', ''].every(v => readGeoLink('#/investigate/geoint/1,2/near=' + v).near === undefined),
    ['x', '-3', '40', ''].map(v => readGeoLink('#/investigate/geoint/1,2/near=' + v).near),
  );
  check('other addresses are none', !readGeoLink('#/investigate/geoint') && !readGeoLink('#/investigate/geoint/95,10'));
}
for (const s of [
  '12 34',
  '95, 10',
  '10, 190',
  `40°75'10"N 74°0'0"W`,
  'Paris, Texas',
  '8.8.8.8',
  '1,2,3',
  '555 1234',
  '2024-05-10',
  '',
  null,
])
  check(`not a position: “${s}”`, parseCoords(s) === null, parseCoords(s));

const { base, close } = await serve(),
  br = await browser();
/* links and positions that cannot be read go nowhere; a short plus code sends only its town */
{
  const out = [],
    ctx = await context(br, {
      answers: {
        'photon.komoot.io': u => {
          out.push(new URL(u).searchParams.get('q'));
          const f = (name, lat, lon) => ({
            properties: { name, country: 'Testland', type: 'city' },
            geometry: { coordinates: [lon, lat] },
          });
          return { features: [f('Testville', 48.9, 2.4)] };
        },
        'nominatim.openstreetmap.org': u => (out.push(u), []),
      },
    }),
    { p } = await open(ctx, base, '#/map/world'),
    r = await p.evaluate(async () => {
      const { findPlaces } = await import('./js/core/geo.js'),
        all = {};
      for (const s of [
        'https://maps.app.goo.gl/AbCdEf123',
        '91.5, 10',
        'Eiffel Tower maps.app.goo.gl/AbCdEf123',
        't.co/AbCd123',
        'g.co/kgs/AbCd12',
        't.me/somechannel/1234',
        'x.com/someone/status/12345',
        '40.7128 N, 74.0060 O',
        '36° 43\' 12" N, 4° 25\' 13" O',
        'WVWZZZ 1JZXW00O001',
        'geo:91,10',
        '4x.85, 2.29',
        '@48.8584,2.2945,17z',
        'PSN 485130N0021740E',
        'WVWZZZ1JZXW00O001',
        'https://example.com/map?pos=2.2945,48.8584',
        'V75V+8Q',
        'V75V+8Q Paris',
        'V75V+8Q Testville',
        'V75V+8Q France',
      ])
        all[s] = await findPlaces(s).then(l => ({ why: l.why, l: l.map(x => [x.name, x.lat, x.lon, x.sure]) }));
      return all;
    });
  check('links and wrong positions are sent to nobody', out.join() === 'Testville', out);
  check(
    'the reason comes back',
    /short link/.test(r['https://maps.app.goo.gl/AbCdEf123'].why) && /Latitude/.test(r['91.5, 10'].why),
    r,
  );
  const two = r['https://example.com/map?pos=2.2945,48.8584'];
  check(
    'a link that can be read in two ways gives both places, the one near a city first, and neither as certain',
    two.l.length === 2 &&
      two.l[0].slice(1, 3).join() === '48.8584,2.2945' &&
      two.l[1].slice(1, 3).join() === '2.2945,48.8584' &&
      !two.l.some(x => x[3]) &&
      /does not say which/.test(two.why),
    two,
  );
  const [name, lat, lon, sure] = r['V75V+8Q Paris'].l[0] || [];
  check(
    'a short code with a known town is completed without asking anybody',
    name === 'V75V+8Q Paris' && sure && Math.abs(lat - 48.8583) < 0.0002 && Math.abs(lon - 2.2944) < 0.0002,
    r['V75V+8Q Paris'],
  );
  check('and with a town found outside', Math.abs(r['V75V+8Q Testville'].l[0]?.[1] - 48.8583) < 0.0002, r['V75V+8Q Testville']);
  check(
    'a country is no town',
    !r['V75V+8Q France'].l.length && /was not found/.test(r['V75V+8Q France'].why),
    r['V75V+8Q France'],
  );
  await p.getByLabel('Find anything').fill('91.5, 10');
  await p.keyboard.press('Enter');
  check(
    'the search at the top says why',
    await p
      .getByText(/Latitude goes from -90 to 90/)
      .first()
      .waitFor({ timeout: 15000 })
      .then(
        () => true,
        () => false,
      ),
  );
  check('and sends nothing either', out.join() === 'Testville', out);
  await ctx.close();
}
/* kilometres or miles, and the place that goes from one part of the app to the next */
{
  const ctx = await context(br),
    { p } = await open(ctx, base, '#/investigate/graph');
  const r = await p.evaluate(async () => {
    const U = await import('./js/core/units.js'),
      H = await import('./js/core/here.js'),
      all = () =>
        [U.dist(0.35), U.dist(12.34), U.dist(4.26, 1), U.height(100), U.speed(100), U.temp(-5), U.area(100)].join(' | '),
      more = () =>
        [U.rain(0.5), U.rain(20), U.dense(100), U.spot('60 km W of Example'), U.spot('Example'), U.area(0.5, 2)].join(' | '),
      warm = () =>
        ['−180 to 430 °C', '−63 °C on average', '5,500 °C', '4.3 million °C, still hot', 'below -220 °C. Cold', '100 °C', '7 km']
          .map(U.degrees)
          .join(' | '),
      out = { none: H.here(), km: all(), kmMore: more(), c: warm() };
    U.setUnits(true);
    out.mi = all();
    out.miMore = more();
    out.f = warm();
    U.setUnits(false);
    let heard = 0;
    const off = H.onHere(() => heard++);
    H.goHere({ lat: 41.88, lon: -87.63, name: 'Chicago' }, 'map');
    H.goHere({ lat: 'x', lon: 1 }, 'map');
    off();
    H.goHere({ lat: 41.9, lon: -87.6, name: 'Chicago, north' }, 'map');
    out.here = H.here().name;
    H.goHere({ lat: 35.607, lon: 36.442, name: '' }, 'geoint');
    return { ...out, heard, bare: H.here().name };
  });
  check(
    'lengths, speeds and temperatures in metric',
    r.km === '350 m | 12 km | 4.3 km | 100 m | 100 km/h | -5 °C | 100 km²',
    r.km,
  );
  check(
    'and in miles and Fahrenheit',
    r.mi === '1,148 ft | 7.7 mi | 2.6 mi | 328 ft | 62 mph | 23 °F | 38.6 sq mi' || r.mi,
    r.mi,
  );
  check(
    'rain, people for the area and the places of publishers follow too',
    r.kmMore === '0.5 mm | 20 mm | 100 per km² | 60 km W of Example | Example | 500,000 m²' &&
      r.miMore === '0.02 in | 0.8 in | 259 per sq mi | 37 mi W of Example | Example | 123.55 acres',
    [r.kmMore, r.miMore],
  );
  check(
    'temperatures within a text follow, and the large ones get no more exact than they were',
    r.c === '−180 to 430 °C | −63 °C on average | 5,500 °C | 4.3 million °C, still hot | below -220 °C. Cold | 100 °C | 7 km' &&
      r.f === '−292 to 810 °F | −81 °F on average | 9,900 °F | 7.7 million °F, still hot | below −364 °F. Cold | 212 °F | 7 km',
    [r.c, r.f],
  );
  check('the place one looks at is passed on', r.none === null && r.heard === 1 && r.here === 'Chicago, north', r);
  check('one without a name is called by its position', r.bare === '35.60700, 36.44200', r.bare);
  await ctx.close();
}
/* dates west of London */
{
  const ctx = await context(br, { timezoneId: 'America/New_York' }),
    { p } = await open(ctx, base, '#/investigate/graph');
  const r = await p.evaluate(async () => {
    const D = await import('./js/core/dom.js'),
      now = new Date(),
      iso = n => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };
    return {
      day: D.day('2026-12-22'),
      midnight: ['2026-12-31T00:00:00Z', '2026-12-31T00:00:00', '2026-12-31 00:00:00.000Z', '2026-12-31T00:00:00+00:00'].map(
        t => D.day(t) + '|' + D.when(t),
      ),
      later: D.day('2026-12-31T00:01:00Z'),
      warned: (await import('./js/map/layers.js'))
        .lasts(
          { eventtype: 'DR', fromdate: '2026-04-21T00:00:00', todate: '2026-12-30T00:00:00' },
          Date.UTC(2026, 3, 21),
          Date.UTC(2026, 11, 30),
          0,
        )
        .map(x => x[1])
        .join(),
      when: D.when('2026-12-22'),
      none: [D.day(null), D.when(''), D.ago(undefined), D.num(''), D.num(null), D.big(''), D.num(0)],
      ago: [D.ago(iso(0)), D.ago(iso(-1)), D.ago(iso(-3))],
      utc:
        D.utc('2026-12-29 14:05:00') === Date.UTC(2026, 11, 29, 14, 5) &&
        D.utc('2026-12-29T14:05:00Z') === Date.UTC(2026, 11, 29, 14, 5),
      zone: D.when('2026-12-22T12:00:00Z', true),
      zero: D.h('b', 0).textContent,
      fold: D.fold('São Łódź Øre'),
      csv: D.csv([['=1+1', '+44 20 7946 0000', '-3.5', '\t=x', 'a"b']]),
      urls: [
        'javascript:alert(1)',
        ' data:text/html,x',
        'data:image/svg+xml,<svg/>',
        'data:image/png;base64,AA',
        'https://a.example/',
      ].map(D.safeUrl),
    };
  });
  const axis = await p.evaluate(async () => {
    const { timeWords } = await import('./js/core/charts.js'),
      D = 864e5,
      list = (from, step, n) => Array.from({ length: n }, (_, i) => from + i * step),
      tell = l => {
        const w = timeWords(l);
        return [w.axis(l[0]), w.axis(l.at(-1)), w.exact(l[0])].join('|');
      };
    return [
      tell([1990, 2007, 2025].map(y => Date.UTC(y, 6))),
      tell(list(Date.UTC(2026, 5, 1), D, 180)),
      tell(list(Date.UTC(2026, 5, 1), D, 30)),
      tell(list(Date.UTC(2026, 5, 1, 12), D / 24, 24)),
      tell(list(+new Date(2026, 5, 1), D, 7)),
    ];
  });
  check(
    'charts write years, months, days or hours, whichever fits what they cover',
    axis[0] === '1990|2025|1990' &&
      axis[1] === 'Jun 2026|Nov 2026|1 Jun 2026' &&
      axis[2] === '1 Jun|30 Jun|1 Jun 2026' &&
      /^1 Jun 08:00\|2 Jun 07:00\|1 Jun 2026.*08:00$/.test(axis[3]) &&
      axis[4] === '1 Jun|7 Jun|1 Jun 2026',
    axis,
  );
  check(
    'a day written as midnight in world time stays that day too',
    r.midnight.every(x => x === '31 Dec 2026|31 Dec 2026') && r.later === '30 Dec 2026',
    r,
  );
  check('and so do the days of a drought on the map', r.warned === '21 Apr 2026,30 Dec 2026', r.warned);
  check('a date stays that day in New York', r.day === '22 Dec 2026' && r.when === '22 Dec 2026', r);
  check('missing dates and numbers are not 1970 or zero', JSON.stringify(r.none) === '["","","","–","–","–","0"]', r.none);
  check('today, yesterday, days ago', r.ago.join() === 'today,yesterday,3 days ago', r.ago);
  check('UTC without a zone', r.utc);
  check('time zone can be shown', /07:00.*(GMT-5|EST)/.test(r.zone), r.zone);
  check('zero is shown', r.zero === '0');
  check('names without accents', r.fold === 'sao lodz ore', r.fold);
  check(
    'CSV: formulas are defused, numbers are not',
    r.csv === '\ufeff"\'=1+1","+44 20 7946 0000","-3.5","\'\t=x","a""b"',
    r.csv,
  );
  check('links: only safe kinds', r.urls.map(Boolean).join() === 'false,false,false,true,true', r.urls);
  await ctx.close();
}
/* places, from the bundled list only */
{
  const ctx = await context(br),
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  const first = await p.evaluate(async () => {
    const { localPlaces } = await import('./js/core/geo.js'),
      o = {};
    for (const q of [
      'Paris',
      'Paris, Texas',
      'Zürich',
      'São Paulo',
      'sao paulo',
      'Berlin, Germany',
      'Jackson, Mississippi',
      'Lebanon, Pennsylvania',
      'Niger',
      'United States',
      'Guinea',
      'London, UK',
      'Georgia',
      'USA',
      'Springfield',
      'Portland, OR',
      'Sydney, Australia',
      'Perth, Australia',
      'Russia',
      'Czechia',
      'Laos',
      'Prague, Czechia',
      'Goma, DR Congo',
      'Seoul, Korea',
    ]) {
      const [x] = await localPlaces(q);
      o[q] = x ? `${x.name}|${x.cc}|${x.sub}|${x.sure}` : '';
    }
    return o;
  });
  const want = {
    Paris: 'Paris|FR|France|true',
    'Paris, Texas': 'Paris|US|Texas, United States|true',
    Zürich: /^Z(ü|u)rich\|CH/,
    'São Paulo': /^S.o Paulo\|BR/,
    'sao paulo': /^S.o Paulo\|BR/,
    'Berlin, Germany': /^Berlin\|DE/,
    'Jackson, Mississippi': /^Jackson\|US\|Mississippi/,
    'Lebanon, Pennsylvania': /^Lebanon\|US\|Pennsylvania/,
    Niger: /^Niger\|NE\|Country/,
    'Sydney, Australia': /^Sydney\|AU\|.*Australia\|true/,
    'Perth, Australia': /^Perth\|AU\|.*Australia/,
    Russia: /\|RU\|Country\|true$/,
    Czechia: /\|CZ\|Country\|true$/,
    Laos: /\|LA\|Country\|true$/,
    'Prague, Czechia': /^Prague\|CZ\|.*true$/,
    'Goma, DR Congo': /^Goma\|CD\|.*true$/,
    'Seoul, Korea': /^Seoul\|KR\|.*true$/,
    'United States': /^United States\|US\|Country/,
    Guinea: /^Guinea\|GN\|Country/,
    'London, UK': /^London\|GB/,
    Georgia: /^Georgia\|GE\|Country/,
    USA: /^United States\|US\|Country/,
    Springfield: /\|(false|undefined)$/,
    'Portland, OR': /^Portland\|US\|Oregon/,
  };
  for (const [q, w] of Object.entries(want))
    check('place: ' + q, w instanceof RegExp ? w.test(first[q]) : first[q] === w, first[q]);
  /* a window: selecting text and letting go outside keeps it open; a message shows above it */
  await p.click('button:text-is("Settings")');
  const box = await p.locator('dialog input[type=password]').first().boundingBox();
  await p.mouse.move(box.x + 20, box.y + 10);
  await p.mouse.down();
  await p.mouse.move(5, 5);
  await p.mouse.up();
  check('a window stays open when a selection ends outside it', await p.locator('dialog').isVisible());
  const onTop = await p.evaluate(async () => {
    const { toast } = await import('./js/core/dom.js');
    toast('Hello there');
    const d = document.querySelector('#toasts div'),
      b = d.getBoundingClientRect();
    return (
      d.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) ||
      document.querySelector('#toasts').matches(':popover-open')
    );
  });
  check('messages show above an open window', onTop);
  await p.keyboard.press('Escape');
  check(
    'Escape closes the window and focus goes back',
    (await p.evaluate(() => document.activeElement?.textContent)) === 'Settings',
  );
  // the window gives the focus back once more when it is taken off the page, a moment after it has closed
  await p.waitForFunction(() => !document.querySelector('dialog'));
  /* tabs with arrow keys, a menu with arrow keys, a table with Space and sorting */
  const k = await p.evaluate(async () => {
    const { tabs, menu, table, h, set, facts } = await import('./js/core/dom.js'),
      out = {},
      key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    let picked = '';
    const box = h('div');
    document.body.append(box);
    const t = tabs(
      [
        ['a', 'A'],
        ['b', 'B'],
        ['c', 'C'],
      ],
      'a',
      x => (picked = x),
    );
    set(box, t);
    t.children[0].focus();
    key(document.activeElement, 'ArrowRight');
    key(document.activeElement, 'End');
    out.tabs = picked + [...t.children].map(b => b.tabIndex).join();
    let ran = '';
    menu(10, 10, [{ head: 'Title' }, { t: 'One', run: () => (ran = 'one') }, { t: 'Two', run: () => (ran = 'two') }]);
    await new Promise(r => setTimeout(r, 20));
    out.first = document.activeElement.textContent;
    key(document.activeElement, 'ArrowDown');
    document.activeElement.click();
    out.menu = ran + document.querySelectorAll('.menu').length + document.activeElement.textContent;
    let row = '';
    const tb = table([{ t: 'N', n: 1, f: r => r.n, sort: r => r.n }], [{ n: 2 }, { n: 10 }, { n: 1 }], {
      onpick: r => (row += r.n),
      max: 2,
    });
    set(box, tb);
    key(tb.querySelector('tbody tr'), ' ');
    tb.querySelector('.sort').click();
    out.table =
      row +
      ':' +
      [...tb.querySelectorAll('tbody td')].map(x => x.textContent).join() +
      ':' +
      tb.querySelector('.fine').textContent;
    out.facts = facts([['A', false], ['B', ''], ['C', null], ['D', [false, '']], false, ['E', 0], ['F', ['x', false]]]).textContent; // prettier-ignore
    box.remove();
    return out;
  });
  check('a fact without a value is left out with its name', k.facts === 'E0Fx', k.facts);
  check('tabs move with the arrow keys', k.tabs === 'c-1,-1,0', k.tabs);
  check('a menu takes focus, moves and gives focus back', k.first === 'One' && k.menu === 'two0C', k);
  check(
    'a table: Space opens, headings sort, the rest is one press away',
    k.table === '2:10,2:Showing 2 of 3. Show more',
    k.table,
  );
  check('no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}
/* requests: stop, non-data answers, no endless tries, newer copies of the prepared files */
{
  let hits = 0,
    rests = 0;
  const ctx = await context(br, {
      answers: {
        'html.example': '<!doctype html><p>Blocked',
        'gone.example': () => {
          hits++;
          return null;
        },
        'slow.example': () => new Promise(r => setTimeout(() => r({ a: 1 }), 3000)),
        'busy.example': () => ({ status: 503, body: 'x' }),
        'rest.example': () => (rests++, { status: 429, body: 'Request was throttled. Expected available in 56 minutes.' }),
      },
    }),
    { p } = await open(ctx, base, '#/investigate/graph');
  const r = await p.evaluate(async () => {
    const { get } = await import('./js/core/net.js'),
      say = f => f.then(() => 'ok').catch(e => `${e.name}: ${e.message}`),
      c = new AbortController();
    setTimeout(() => c.abort(), 200);
    const t = Date.now(),
      out = {
        html: await say(get('https://html.example/x')),
        busy: await say(get('https://busy.example/x')),
        stop: await say(get('https://slow.example/x', { signal: c.signal })),
      };
    out.took = Date.now() - t;
    for (let i = 0; i < 3; i++) out.gone = await say(get('https://gone.example/' + i));
    out.rest = [await say(get('https://rest.example/x')), await say(get('https://rest.example/x'))];
    const { limitWords, waitOf } = await import('./js/core/net.js');
    out.waits = [
      waitOf('', '120'),
      waitOf('Retry after 30 seconds'),
      waitOf('try again in 2 hours'),
      waitOf('500 requests in 24 hours'),
      waitOf('Daily API request limit exceeded. Please try again tomorrow.'),
    ];
    out.words = [limitWords('', 30), limitWords('', 3400), limitWords('', 9000), limitWords('Please try again tomorrow')];
    return out;
  });
  check(
    'a source that says how long it wants to rest is quoted, and not asked again before',
    rests === 1 && r.rest.every(x => x === 'Error: Too many requests, try again in 56 minutes'),
    [rests, r.rest],
  );
  check('the wait a source names is understood', r.waits.join() === '120,30,7200,0,0', r.waits);
  check(
    'and told in words',
    r.words.join('|') === 'Too many requests, try again in a minute|Too many requests, try again in 57 minutes|Too many requests, try again in 3 hours|Its free requests for today are used up, try again tomorrow', // prettier-ignore
    r.words,
  );
  check('a web page instead of data is explained', /something other than data/.test(r.html), r.html);
  check('a fault at the source is explained', /has a fault/.test(r.busy), r.busy);
  check('Stop ends a request at once', /AbortError/.test(r.stop) && r.took < 2500, r);
  check('a source that refuses is not asked twice each time', hits === 4, hits);
  await ctx.close();
  let stamp = '2026-12-29T10:00:00.000Z';
  const s2 = await serve(rel =>
      rel === 'data/manifest.json'
        ? JSON.stringify({ c2: { updated: stamp, ok: true } })
        : rel === 'data/c2.json'
          ? JSON.stringify({ updated: stamp, data: [stamp] })
          : undefined,
    ),
    { p: q } = await open(await context(br), s2.base, '#/investigate/graph');
  const read = () => q.evaluate(async () => (await (await import('./js/core/net.js')).snap('c2')).updated);
  const one = await read();
  stamp = '2026-12-29T11:00:00.000Z';
  const two = await read();
  await q.evaluate(async () => (await import('./js/core/net.js')).recheck());
  const three = await read();
  check('a newer copy is picked up without a reload', one === two && three === stamp, [one, two, three]);
  s2.close();
}
/* Safari does not hold what one looks at in its place while something above it grows: the app does it there */
{
  const c = await context(br),
    { p } = await open(c, base, '#/settings'),
    grown = helped =>
      p.evaluate(async helped => {
        const { h, steady } = await import('./js/core/dom.js'),
          next = () => new Promise(r => requestAnimationFrame(() => setTimeout(r))),
          above = h('div', h('p', 'Looking up the weather…')),
          button = h('button', 'Cameras'),
          box = h(
            'div',
            {
              style: 'position:fixed;inset:0 auto auto 0;width:200px;height:200px;overflow:auto;overflow-anchor:none;z-index:99',
            },
            h('div', above, h('div', { style: 'height:300px' }, 'Facts'), h('div', button), h('div', { style: 'height:400px' })),
          ),
          moved = [],
          at = () => Math.round(button.getBoundingClientRect().top);
        document.body.append(box);
        if (helped) steady(box, true);
        const first = at();
        above.append(h('p', 'Wind'));
        await next();
        moved.push(at() > first); // nobody has scrolled: the top stays the top
        box.scrollTop = 280;
        await next();
        await new Promise(r => setTimeout(r, 120));
        for (const s of ['Temperature', 'Visibility', 'Cloud']) {
          const was = at();
          above.append(h('p', s));
          await next();
          moved.push(at() - was);
        }
        const was = at();
        above.replaceChildren();
        await next();
        moved.push(at() - was);
        // at its very end the browser itself follows when something above goes: nothing may be taken off twice
        for (const s of ['Wind', 'Rain', 'Snow']) above.append(h('p', s));
        box.scrollTop = 1e6;
        await next();
        await new Promise(r => setTimeout(r, 120));
        const last = at();
        above.lastChild.remove();
        await next();
        const end = at() - last;
        // and the app may put it back to its top, with something new above
        box.scrollTop = 200;
        await next();
        await new Promise(r => setTimeout(r, 120));
        box.scrollTop = 0;
        for (const s of ['Sleet', 'Hail', 'Fog']) above.prepend(h('p', s));
        await next();
        await next();
        const back = box.scrollTop;
        // the same when it was hardly scrolled at all
        box.scrollTop = 1;
        await next();
        await new Promise(r => setTimeout(r, 120));
        box.scrollTop = 0;
        const card = h('div', { style: 'height:150px' }, 'The card of the next thing');
        box.prepend(card);
        await next();
        await next();
        const hardly = box.scrollTop;
        card.remove();
        // what is in the box may scroll by itself: where it was before that is no measure
        const inner = h(
          'div',
          { style: 'height:150px;overflow:auto;overflow-anchor:none' },
          Array.from({ length: 30 }, (_, i) => h('p', 'Line ' + i)),
        );
        box.firstChild.replaceChildren(above, inner, h('div', { style: 'height:400px' }));
        box.scrollTop = above.offsetHeight + 20;
        inner.scrollTop = 400;
        await next();
        await new Promise(r => setTimeout(r, 120));
        inner.firstChild.textContent = 'Line one';
        await next();
        const stood = box.scrollTop;
        inner.scrollTop = 310;
        await next();
        await new Promise(r => setTimeout(r, 120));
        inner.firstChild.textContent = 'Line two';
        await next();
        const within = box.scrollTop - stood;
        box.remove();
        return { moved, end, back, hardly, within };
      }, helped);
  const [without, with_] = [await grown(false), await grown(true)];
  check(
    'a button stays under the finger when something above it arrives or goes, also in Safari',
    // (Safari scrolls by whole pixels)
    with_.moved[0] === true &&
      with_.moved.slice(1).every(d => Math.abs(d) <= 1) &&
      without.moved.slice(1).every(d => Math.abs(d) > 10),
    [without, with_],
  );
  check('at the end of a card nothing jumps when something above goes', Math.abs(with_.end) <= 1, [without, with_]);
  check('a card that the app puts back to its top stays there', with_.back === 0 && with_.hardly === 0, [without, with_]);
  check('scrolling within a card does not move the column around it', Math.abs(with_.within) <= 1, [without, with_]);
  /* and where it does move between pressing and letting go, the press still counts for it, once */
  await p.evaluate(() => {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0 auto auto 0;width:300px;height:400px;z-index:99;background:#222';
    box.innerHTML =
      '<div class="above"></div><button class="one">Cameras</button><br><a class="two" href="#/settings">Settings</a><br>' +
      '<label><input type="checkbox"> Trains</label><br><label for="far">Ships</label><input id="far" type="checkbox">';
    document.body.append(box);
    window.got = [];
    box.addEventListener('click', e => e.target === box && window.got.push('box'));
    for (const c of ['one', 'two'])
      box.querySelector('.' + c).addEventListener('click', e => (e.preventDefault(), window.got.push(c)));
    for (const i of box.querySelectorAll('input')) i.addEventListener('change', () => window.got.push(i.id || 'box in label'));
    window.grow = px => (box.querySelector('.above').style.height = px + 'px');
  });
  const pressOn = async (what, { grows = 0, slide = 0 } = {}) => {
    await p.evaluate(() => (window.grow(0), (window.got.length = 0)));
    const b = await p.locator(what).boundingBox(),
      [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.evaluate(px => window.grow(px), grows);
    if (slide) await p.mouse.move(x + slide, y + slide);
    await p.mouse.up();
    await p.waitForTimeout(50);
    return (await p.evaluate(() => window.got)).join();
  };
  const moved = { grows: 150 },
    got = [];
  for (const w of ['.one', '.two', 'label:text("Trains")', 'label:text("Ships")'])
    got.push(await pressOn(w), await pressOn(w, moved));
  check(
    'a button that the page moves away under a press is still pressed, once',
    got.join(' ') === 'one one two two box in label box in label far far',
    got,
  );
  const off = [await pressOn('.one', { slide: 60 }), await pressOn('.one', { ...moved, slide: 60 })];
  check('who slides off it takes the press back', !off.join(' ').includes('one'), off);
  await c.close();
}
/* Safari's private windows refuse files in the database */
{
  const c = await context(br),
    { p } = await open(c, base, '#/investigate/case');
  await p.waitForSelector('#view .panel');
  const r = await p.evaluate(async () => {
    const was = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, ...a) {
      if (v?.blob instanceof Blob) {
        this.transaction.abort();
        return {};
      }
      return was.call(this, v, ...a);
    };
    const { idb } = await import('./js/core/store.js');
    await idb.put('files', { id: 'x1', case: 'c', type: 'text/plain', blob: new Blob(['hello'], { type: 'text/plain' }) });
    const one = await idb.get('files', 'x1'),
      all = await idb.all('files');
    return [await one.blob.text(), one.blob.type, all.length, await all[0].blob.text(), one.bytes === undefined];
  });
  check('evidence is kept where the browser refuses to store files', r.join() === 'hello,text/plain,1,hello,true', r);
  await c.close();
}
await br.close();
close();
done();
