// docs/SOURCES.md must name every source that the page or the data builder asks, with its terms. This reads the code for addresses
// that are asked (not for links) and looks each up in the document. tests/crime.test.mjs does the same for the publishers of crimes.
import fs from 'node:fs';
import path from 'node:path';
import { checks, root } from './lib.mjs';
const { check, done } = checks('sources');

/* Addresses whose owner the document names in words. New ones go here only together with their row in the document. */
const CALLED = {
  'api.bsky.app': 'Bluesky',
  'api.certspotter.com': 'Cert Spotter',
  'api.github.com/users': 'GitHub',
  'api.hpc.tools': 'UN OCHA (HPC, FTS)',
  'api.ooni.org': 'OONI',
  'api.ransomwhe.re': 'Ransomwhere',
  'atlasofsurveillance.org': 'EFF Atlas of Surveillance',
  'bellingcat-embeds.ams3.cdn.digitaloceanspaces.com/production': 'Bellingcat, Civilian Harm in Ukraine',
  'ckan0.cf.opendata.inter.prod-toronto.ca': 'City of Toronto',
  'cveawg.mitre.org': 'CVE list',
  'davidmegginson.github.io/ourairports-data': 'OurAirports',
  'dns.google': 'Google Public DNS',
  'hn.algolia.com': 'Hacker News',
  'irsa.ipac.caltech.edu': 'Planck 2018',
  'mdotjboss.state.mi.us': 'Michigan DOT',
  'observatory-api.mdn.mozilla.net': 'MDN HTTP Observatory',
  'router.project-osrm.org': 'OSRM demo server',
  's3-us-west-2.amazonaws.com/config.maptiles.arcgis.com': 'Esri World Imagery and Wayback',
  'sd.cdn.iteris-atis.com': 'South Dakota DOT',
  'trafficnz.info': 'NZ Transport Agency',
  'traveler.modot.org': 'Missouri DOT',
  'valhalla1.openstreetmap.de': 'Valhalla (FOSSGIS)',
  'wayback.maptiles.arcgis.com/arcgis': 'Esri World Imagery and Wayback',
  'webcams.nyctmc.org': 'New York City DOT',
  'www.klcg.gov.tw': 'Keelung City Government',
  'www.minorplanetcenter.net': 'Minor Planet Center',
  'www.submarinecablemap.com': 'TeleGeography',
  // many owners share these servers, so the folder counts
  'raw.githubusercontent.com/satvisorcom': 'satvisor-data on GitHub',
  'services9.arcgis.com/RHVPKKiFTONKtxq3': 'US National Weather Service',
  'services9.arcgis.com/weJ1QsnbMYJlCHdG': 'IMF PortWatch',
  'services.arcgis.com/8lRhdTsQyJpO52F1': 'Iowa DOT',
  'services.arcgis.com/afSMGVsC7QlRK1kZ': 'Minneapolis Police Department',
  'services2.arcgis.com/HdTo6HJqh92wn4D8': 'Metro Nashville Police Department',
  'services.swpc.noaa.gov': 'NOAA Space Weather Prediction Center',
  'www.ndbc.noaa.gov': 'NOAA National Data Buoy Center',
  'raw.githubusercontent.com/cisagov': 'CISA known exploited list',
  'raw.githubusercontent.com/openphish': 'OpenPhish',
  'raw.githubusercontent.com/lockfale': 'OSINT Framework',
  'raw.githubusercontent.com/nvkelso': 'Natural Earth',
  'raw.githubusercontent.com/PublicaMundi': 'PublicaMundi MappingAPI',
  'raw.githubusercontent.com/wri': 'World Resources Institute',
  'github.com/apace7': 'Local Volume Database',
  'gisweb.charlottesville.org': 'Charlottesville Police Department',
};
const SHARED = /(^|\.)(amazonaws|digitaloceanspaces|arcgis|githubusercontent|github|cloudfront|carto|googleapis)\.(com|io|net)$/;
/** example.com of www.example.com, example.gov.uk of www.example.gov.uk */
const owner = host => {
  const p = host.split('.');
  return p.slice(p.length > 2 && p.at(-1).length === 2 && p.at(-2).length <= 3 ? -3 : -2).join('.');
};
const ASK =
  /\b(?:get|ask|fetch|arcgis|socrata|post)\w*\(\s*(?:'[^'\n]{1,60}',\s*)?[`'"]https?:\/\/([a-z\d.-]+)((?:\/[^/`'"?${]+)?)/g;
const asked = new Map(); // address -> files
const walk = dir => {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const f = dir + '/' + e.name;
    if (f === 'js/crime') continue;
    if (e.isDirectory()) walk(f);
    else if (/\.m?js$/.test(f)) {
      const code = fs.readFileSync(path.join(root, f), 'utf8').replace(/(^|\s)\/\/.*|\/\*[\s\S]*?\*\//g, '');
      for (const [, host, folder] of code.matchAll(ASK)) {
        const k = SHARED.test(host) ? host + folder : host;
        asked.set(k, [...(asked.get(k) || []), f]);
      }
    }
  }
};
['js', 'scripts'].forEach(walk);

const doc = fs.readFileSync(path.join(root, 'docs/SOURCES.md'), 'utf8'),
  low = doc.toLowerCase(),
  missing = [...asked].filter(([a]) => {
    if (CALLED[a]) return !doc.includes(CALLED[a]);
    // the page of a shared server names nobody
    return SHARED.test(a.split('/')[0]) ? !low.includes(a.toLowerCase()) : !low.includes(owner(a));
  });
check('addresses are found in the code', asked.size > 120, asked.size);
check(
  'docs/SOURCES.md names every source that the code asks',
  !missing.length,
  missing.map(([a, f]) => `${a} in ${[...new Set(f)].join(', ')}`),
);
check(
  'the list in this test holds nothing that is gone',
  Object.keys(CALLED).every(a => asked.has(a)),
  Object.keys(CALLED).filter(a => !asked.has(a)),
);
done();
