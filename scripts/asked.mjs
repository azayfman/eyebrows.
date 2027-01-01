// What the page asks outside of its lists (crimes, lookups, map layers, ground of the planets): the map itself, place search, routes,
// the boards, pictures. The weekly check (scripts/live.mjs) asks them in a page and looks for the fields that the app reads.
// Also: every address in the code of the page, so that none is forgotten. This file runs in Node and in the page.

const BERLIN = { lat: 52.52, lon: 13.405 },
  day = back => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10),
  Q = encodeURIComponent,
  some = l => Array.isArray(l) && l.length > 0;

/**
 * ask(url, { as, ...fetch options }) gives the answer: json (without `as`), buffer, picture (its width), or start (the first piece of
 * a large file, as text).
 * Each entry: [name, what it is used for, ask => true when the answer has what the app needs from it].
 */
export const DIRECT = {
  streets: [
    'OpenFreeMap',
    'the streets and names of the map',
    async ask => {
      const { tiles } = await ask('https://tiles.openfreemap.org/planet'),
        tile = tiles[0].replace('{z}', 10).replace('{x}', 550).replace('{y}', 335);
      return (await ask(tile, { as: 'buffer' })).byteLength > 1000;
    },
  ],
  letters: [
    'OpenFreeMap',
    'the letters on the map',
    async ask =>
      (await ask('https://tiles.openfreemap.org/fonts/Noto%20Sans%20Regular/0-255.pbf', { as: 'buffer' })).byteLength > 1000,
  ],
  heights: [
    'Mapterhorn',
    'hills and mountains',
    async ask => (await ask('https://tiles.mapterhorn.com/8/134/90.webp', { as: 'picture' })) === 512,
  ],
  ...Object.fromEntries(
    ['server', 'services'].map(s => [
      'photos ' + s,
      [
        `Esri World Imagery (${s})`,
        'the satellite photos of the map',
        async ask =>
          (await ask(
            `https://${s}.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/10/335/550?blankTile=false`,
            { as: 'picture' },
          )) === 256,
      ],
    ]),
  ),
  photon: [
    'Photon',
    'the place search',
    async ask => {
      const [f] = (await ask('https://photon.komoot.io/api/?limit=6&lang=en&q=Alexanderplatz')).features;
      return !!f.properties.name && some(f.geometry.coordinates);
    },
  ],
  nominatim: [
    'Nominatim',
    'the place search when Photon is silent',
    async ask => {
      const [a] = await ask('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=Alexanderplatz');
      return !!a.display_name && a.lat > 0 && a.boundingbox.length === 4;
    },
  ],
  address: [
    'Nominatim',
    'the address of a spot',
    async ask =>
      !!(await ask(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${BERLIN.lat}&lon=${BERLIN.lon}`)).display_name,
  ],
  valhalla: [
    'Valhalla',
    'the quiet route',
    async ask => {
      const q = {
        locations: [BERLIN, { lat: 52.395, lon: 13.06 }],
        costing: 'auto',
        directions_type: 'none',
        alternates: 2,
        exclude_locations: [{ lat: 52.5, lon: 13.3 }],
      };
      const { trip } = await ask('https://valhalla1.openstreetmap.de/route?json=' + Q(JSON.stringify(q)));
      return trip.summary.time > 0 && trip.summary.length > 0 && trip.legs[0].shape.length > 20;
    },
  ],
  osrm: [
    'OSRM',
    'the route when Valhalla is silent',
    async ask => {
      const [r] = (
        await ask(
          'https://router.project-osrm.org/route/v1/driving/13.405,52.52;13.06,52.395?alternatives=3&overview=full&geometries=geojson',
        )
      ).routes;
      return some(r.geometry.coordinates) && r.duration > 0 && r.distance > 0;
    },
  ],
  weather: [
    'Open-Meteo',
    'the weather at a spot of the map',
    async ask => {
      const w = await ask(
        `https://api.open-meteo.com/v1/forecast?latitude=${BERLIN.lat}&longitude=${BERLIN.lon}&current=temperature_2m,wind_speed_10m,weather_code,precipitation&timezone=auto`,
      );
      return Number.isFinite(w.current.temperature_2m) && Number.isFinite(w.utc_offset_seconds) && /\//.test(w.timezone);
    },
  ],
  height: [
    'Open-Meteo',
    'the height of a spot',
    async ask =>
      Number.isFinite(
        (await ask(`https://api.open-meteo.com/v1/elevation?latitude=${BERLIN.lat}&longitude=${BERLIN.lon}`)).elevation[0],
      ),
  ],
  launches: [
    'Launch Library 2',
    'launches that have flown',
    async ask => {
      const [x] = (await ask('https://ll.thespacedevs.com/2.3.0/launches/previous/?limit=25&mode=normal')).results;
      return !!x.name && !!x.net && !!x.status?.name;
    },
  ],
  network: [
    'RIPEstat',
    'the board of networks',
    async ask => {
      const get = async what => (await ask(`https://stat.ripe.net/data/${what}/data.json?resource=AS3333`)).data;
      return !!(await get('as-overview')).holder && some((await get('announced-prefixes')).prefixes);
    },
  ],
  'networks of a country': [
    'RIPEstat',
    'the board "Who is online"',
    async ask =>
      (await ask('https://stat.ripe.net/data/country-resource-stats/data.json?resource=de')).data.stats.at(-1).asns_ris > 100,
  ],
  figures: [
    'World Bank',
    'figures of countries',
    async ask =>
      (await ask('https://api.worldbank.org/v2/country/DE/indicator/IT.NET.USER.ZS?format=json&per_page=40'))[1].some(
        x => x.value > 0 && x.date,
      ),
  ],
  names: [
    'Google Public DNS',
    'the address of a name',
    async ask =>
      /^\d+\./.test((await ask('https://dns.google/resolve?type=A&name=wikipedia.org')).Answer.find(a => a.type === 1).data),
  ],
  ports: [
    'Shodan InternetDB',
    'the board of devices',
    async ask => some((await ask('https://internetdb.shodan.io/8.8.8.8')).ports),
  ],
  whereis: [
    'ipwho.is',
    'where an internet address is',
    async ask => {
      const j = await ask('https://ipwho.is/8.8.8.8');
      return j.success && Number.isFinite(j.latitude) && !!j.connection.org;
    },
  ],
  exploited: [
    'CISA known exploited list',
    'weak points that are used in attacks',
    async ask =>
      (await ask('https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json')).vulnerabilities
        .length > 1000,
  ],
  cve: [
    'CVE list (MITRE)',
    'one weak point',
    async ask => some((await ask('https://cveawg.mitre.org/api/cve/CVE-2021-44228')).containers.cna.descriptions),
  ],
  epss: [
    'EPSS (FIRST)',
    'how likely an attack is',
    async ask => +(await ask('https://api.first.org/data/v1/epss?cve=CVE-2021-44228')).data[0].epss > 0,
  ],
  breaches: [
    'Have I Been Pwned',
    'the list of breaches',
    async ask => (await ask('https://haveibeenpwned.com/api/v3/breaches')).filter(x => x.Name && x.BreachDate).length > 500,
  ],
  sun: [
    'NOAA Space Weather',
    'the board of space weather',
    async ask => 'G' in (await ask('https://services.swpc.noaa.gov/products/noaa-scales.json'))[0],
  ],
  money: [
    'Frankfurter',
    'exchange rates',
    async ask =>
      Object.values((await ask(`https://api.frankfurter.dev/v1/${day(30)}..?base=USD&symbols=EUR,GBP`)).rates).at(-1).EUR > 0,
  ],
  coins: [
    'CoinGecko',
    'prices of crypto coins',
    async ask =>
      (await ask('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true')).bitcoin
        .usd > 0,
  ],
  contracts: [
    'USAspending',
    'the board of US contracts',
    async ask =>
      some(
        (
          await ask('https://api.usaspending.gov/api/v2/search/spending_by_award/', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              filters: {
                recipient_search_text: ['Siemens'],
                award_type_codes: ['A', 'B', 'C', 'D'],
                time_period: [{ start_date: day(1000), end_date: day(0) }],
              },
              fields: ['Award ID', 'Recipient Name', 'Award Amount', 'generated_internal_id'],
              sort: 'Award Amount',
              order: 'desc',
              limit: 5,
              page: 1,
            }),
          })
        ).results,
      ),
  ],
  notices: [
    'Federal Register',
    'the board of US notices',
    async ask =>
      !!(
        await ask(
          'https://www.federalregister.gov/api/v1/documents.json?per_page=40&order=newest&conditions[term]=' + Q('earthquake'),
        )
      ).results[0].html_url,
  ],
  'nasa pictures': [
    'NASA image library',
    'pictures in Astro',
    async ask => {
      const [x] = (await ask('https://images-api.nasa.gov/search?media_type=image&page_size=100&q=' + Q('Saturn planet')))
        .collection.items;
      return !!x.links[0].href && !!x.data[0].nasa_id;
    },
  ],
  ...Object.fromEntries(
    ['alasky', 'alaskybis'].map(s => [
      'sky ' + s,
      [
        `CDS Strasbourg (${s})`,
        'photos of the sky in Astro',
        async ask =>
          (await ask(
            `https://${s}.cds.unistra.fr/hips-image-services/hips2fits?hips=CDS%2FP%2FDSS2%2Fcolor&width=64&height=48&fov=1&projection=TAN&coordsys=icrs&ra=10.68&dec=41.27&format=jpg`,
            { as: 'picture' },
          )) === 64,
      ],
    ]),
  ),
  'all claims': [
    'ransomware.live',
    'all names that gangs have claimed',
    async ask => /^\[\s*\{[^]*"post_title"/.test(await ask('https://data.ransomware.live/victims.json', { as: 'start' })),
  ],
  'map data': [
    'Overpass (private.coffee)',
    'cameras close up when the German server is silent',
    async ask =>
      some(
        (
          await ask('https://overpass.private.coffee/api/interpreter', {
            method: 'POST',
            body: new URLSearchParams({ data: '[out:json][timeout:20];node(52.515,13.375,52.52,13.38)["man_made"];out 1;' }),
          })
        ).elements,
      ),
  ],
  // registries whose address the page knows by itself; wikipedia.org leads to one from the list of IANA
  ...Object.fromEntries(
    [
      ['identity.digital', 'https://rdap.identitydigital.services/rdap/', 'nic.io'],
      ['nic.ch', 'https://rdap.nic.ch/', 'nic.ch'],
      ['registry.co', 'https://rdap.registry.co/co/', 'registry.co'],
      ['website.ws', 'https://rdap.website.ws/', 'website.ws'],
      ['rdap.org', 'https://rdap.org/', 'wikipedia.org'],
    ].map(([id, at, name]) => [
      'registry ' + id,
      [`Registry (${id})`, 'records of domains', async ask => !!(await ask(at + 'domain/' + name)).ldhName],
    ]),
  ),
  ...Object.fromEntries(
    [
      ['Hubble', 'https://cdn.esahubble.org/archives/images/thumb700x/heic1501a.jpg'],
      ['Webb', 'https://cdn.esawebb.org/archives/images/thumb700x/weic2205a.jpg'],
    ].map(([eye, url]) => [
      'photos of ' + eye,
      [`ESA (${eye})`, 'famous pictures in the Universe', async ask => (await ask(url, { as: 'picture' })) === 700],
    ]),
  ),
  writings: [
    'jsDelivr',
    'the letters of other writings, for the text in a picture',
    async ask =>
      (await ask('https://cdn.jsdelivr.net/npm/@tesseract.js-data/fas@1.0.0/4.0.0_best_int/fas.traineddata.gz', { as: 'buffer' }))
        .byteLength === 424507,
  ],
  'older photos': [
    'Esri Wayback',
    'older satellite photos in Geolocation',
    async ask => {
      const list = Object.entries(await ask('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json')),
        [id, v] = list.sort((a, b) => b[1].itemTitle.localeCompare(a[1].itemTitle))[0],
        on = await ask(
          `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tilemap/${id}/15/10747/17604`,
        ),
        taken = await ask(
          `${v.metadataLayerUrl}/8/query?` +
            new URLSearchParams({
              f: 'json',
              where: '1=1',
              geometry: `${BERLIN.lon},${BERLIN.lat}`,
              geometryType: 'esriGeometryPoint',
              inSR: 4326,
              spatialRel: 'esriSpatialRelIntersects',
              outFields: 'SRC_DATE2,NICE_DESC,SRC_DESC,SAMP_RES,SRC_ACC,NICE_NAME',
              returnGeometry: false,
            }),
        );
      return /\{level\}/.test(v.itemURL) && some(on.data) && Array.isArray(taken.features);
    },
  ],
};

/* ---------- every address in the code ---------- */
/**
 * The hosts in the files of the page: host -> files. files: [[path, text]]. A part that the code puts in later becomes "*":
 * "rdap.nic.*". What stands in a note is not counted.
 */
export function addresses(files) {
  const all = new Map();
  for (const [file, text] of files) {
    const code = text.replace(/(^|\s)\/\/.*|\/\*[\s\S]*?\*\//g, '');
    for (const [, name] of code.matchAll(/\b(?:https?|wss|photo):\/\/((?:[a-z\d.-]|\$\{[^}]*\})+)/gi)) {
      const host = name
        .replace(/\$\{[^}]*\}/g, '*')
        .toLowerCase()
        .replace(/\.$/, '');
      if (host === '*' || !host.includes('.')) continue;
      all.set(host, [...new Set([...(all.get(host) || []), file])]);
    }
  }
  return all;
}
/** Addresses that the weekly check does not ask, and why: host -> reason. */
export const UNASKED = Object.fromEntries(
  Object.entries({
    'a link that a reader may follow': `
      ted.europa.eu www.contractsfinder.service.gov.uk adsb.fi adsb.lol amtraker.com annuaire-entreprises.data.gouv.fr apps.dos.ny.gov atlasofsurveillance.org banks.data.fdic.gov
      browser.dataspace.copernicus.eu bsky.app comptroller.texas.gov contentcredentials.org creativecommons.org data.worldbank.org
      deflock.me droughtmonitor.unl.edu egov.sos.state.or.us esahubble.org esawebb.org eventhorizontelescope.org exoplanetarchive.ipac.caltech.edu
      explore.panoramax.fr explorer.ooni.org firms.modaps.eosdis.nasa.gov fts.unocha.org github.com go.ifrc.org gpsjam.org haveibeenflocked.com ica.justice.gov.il
      images.nasa.gov internetstiftelsen.se ioda.inetintel.cc.gatech.edu lens.google.com main.un.org maps.apple.com maps.google.com mapterhorn.com meteoalarm.org
      nasstatus.faa.gov ned.ipac.caltech.edu news.ycombinator.com open-meteo.com opencellid.org opendatacommons.org openphish.com
      orcid.org osintframework.com ourairports.com panoramax.fr platform.claude.com portwatch.imf.org ransomwhe.re
      sanctionssearch.ofac.treas.gov science.nasa.gov search.gleif.org sensor.community service.ct.gov severeweather.wmo.int
      ssd.jpl.nasa.gov tfr.faa.gov thespacedevs.com tietopalvelu.ytj.fi tineye.com urlscan.io virksomhet.brreg.no web-whois.nic.it
      web.archive.org webwhois.cnnic.cn webwhois.denic.de whois.eurid.eu whois.jprs.jp worldview.earthdata.nasa.gov
      www.accessdata.fda.gov www.bing.com www.cve.org www.digitraffic.fi www.dnsbelgium.be www.ecb.europa.eu www.esa.int www.flightaware.com www.flightradar24.com www.google.com www.iana.org
      www.mapillary.com www.marinetraffic.com www.n2yo.com www.ngdc.noaa.gov www.nhtsa.gov www.openstreetmap.org www.orsr.sk
      www.radio-browser.info www.rainviewer.com www.ransomware.live www.rues.org.co www.sec.gov www.sos.state.co.us
      www.submarinecablemap.com www.swpc.noaa.gov www.uen.gov.sg www.unhcr.org www.usaspending.gov www.usgs.gov www.virustotal.com
      solucoes.receita.fazenda.gov.br wyszukiwarka-krs.ms.gov.pl www.weather.gov www.zefix.admin.ch xposedornot.com yandex.com zoom.earth`,
    'asked only through the relay of a reader, which the check does not have':
      'api.adsb.lol opendata.adsb.fi api.gdeltproject.org data.sec.gov',
    'needs the key of a reader': 'api.shodan.io',
    'the player for videos, which says nothing to a page': 'www.youtube-nocookie.com www.youtube.com',
    'a name inside a file, or an example':
      'gexf.net graphml.graphdrawing.org www.opengis.net www.topografix.com www.w3.org example.org your-relay.example.workers.dev',
  }).flatMap(([why, hosts]) =>
    hosts
      .trim()
      .split(/\s+/)
      .map(h => [h, why]),
  ),
);
/** The crime lists: each is asked. The other addresses there are links to the pages and terms of the publishers. */
export const LISTED = /^js\/crime\//;
/** Whether a host is one of those in the code, where "*" stands for anything. */
export const fits = (host, name) =>
  name.includes('*') ? new RegExp('^' + name.replace(/\./g, '\\.').replace(/\*/g, '.+') + '$').test(host) : host === name;
