// The famous pictures of Hubble and Webb for the tab "Photos" of the universe: writes js/universe/hud/famous.js.
//   node scripts/universe/famous.mjs <folder for downloads>
// The list is made by hand: what is shown, and the numbers of its pictures at esahubble.org and esawebb.org (opo, heic and potw are Hubble's,
// weic is Webb's). Who made a picture stands in the picture file itself, and only the beginning of each file is fetched, once.
// ESA gives these pictures free under CC BY 4.0, as long as the whole line of credit is shown with them: esahubble.org/copyright.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';

const LIST = {
  // clouds of gas
  pillars: ['weic2216b', 'heic1501a'],
  M16: ['heic1501a'],
  NGC3372: ['weic2205a', 'heic0707a'],
  M42: ['heic0601a'],
  B33: ['heic1307a', 'weic2411a'],
  'LMC-30Dor': ['weic2212a', 'heic1206a'],
  M8: ['heic1808a', 'heic1517a'],
  NGC7635: ['heic1608a'],
  'rho-oph': ['weic2316a'],
  M45n: ['opo0036a'],
  M17: ['heic0305a'],
  'Sh2-252': ['heic1406a'],
  // what dying stars have thrown off
  M57: ['weic2320a', 'heic1310a'],
  NGC7293: ['opo0432d'],
  NGC6543: ['heic0414a'],
  NGC6302: ['heic0910h'],
  NGC3132: ['weic2207a'],
  MyCn18: ['opo9607a'],
  boomerang: ['heic0301a'],
  'red-rectangle': ['heic0408a'],
  M1: ['heic0515a', 'weic2326a'],
  NGC6992: ['heic1520a'],
  'cas-a': ['weic2330a', 'heic0609a'],
  SN1987A: ['heic0704a'],
  homunculus: ['opo9623a', 'heic1912a'],
  // stars and clusters
  'star:94289': ['weic2307a'],
  'star:113368': ['weic2312a'],
  'star:27321': ['weic2401a'],
  'cluster:47 Tucanae': ['heic1510a'],
  'cluster:Omega Centauri': ['heic0809a'],
  'cluster:M80': ['opo9926a'],
  'cluster:M22': ['potw1514a'],
  'cluster:Westerlund 2': ['heic1509a'],
  'cluster:NGC 3603': ['heic0715a'],
  // galaxies
  M31: ['heic1502a'],
  M33: ['heic1901a'],
  M51: ['heic0506a'],
  M81: ['heic0710a'],
  M82: ['heic0604a'],
  M83: ['heic1403a'],
  M87: ['opo0020a'],
  M101: ['heic0602a'],
  M104: ['opo0328a'],
  M106: ['heic1302a'],
  M64: ['opo0404a'],
  NGC1275: ['heic0817a'],
  NGC1300: ['opo0501a'],
  NGC1672: ['heic0706a'],
  NGC4038: ['heic0615a'],
  NGC4676: ['heic0206b'],
  NGC4889: ['heic1602a'],
  NGC5128: ['heic1110a'],
  NGC5866: ['opo0624a'],
  NGC2936: ['heic1311a'],
  HCG92: ['weic2208a', 'heic0910i'],
  PGC2248: ['weic2211a'],
  PGC54559: ['opo0221a'],
  PGC57129: ['heic0206a'],
  Arp273: ['heic1107a'],
  CosmicHorseshoe: ['potw1151a'],
  Earendel: ['heic2203a'],
  'GN-z11': ['weic2406a'],
  // far away
  HDF: ['opo9601c', 'opo9601a'],
  HUDF: ['heic1214a', 'heic0406a'],
  COSMOSField: ['weic2603c'],
  SMACS0723: ['weic2209a'],
  A2744: ['weic2305a', 'heic1401a'],
  A370: ['heic1711a'],
  A2218: ['heic0814a'],
  ComaCluster: ['heic0813a'],
};

const dir = join(process.argv[2] || '.', 'famous');
mkdirSync(dir, { recursive: true });
/** What stands in XML, as plain text. */
const plain = s =>
  s
    ?.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;)])/g, '$1')
    .replace(/\( /g, '(')
    .replace(/(\S)(Acknowle)/g, '$1 $2') // two lines had been joined without a space
    .replace(/^(Image )?credit: ?/i, '')
    .trim();
const credits = {};
for (const id of new Set(Object.values(LIST).flat())) {
  const file = join(dir, id + '.part');
  if (!existsSync(file) || statSync(file).size < 1000) {
    const site = id.startsWith('weic') ? 'esawebb' : 'esahubble',
      url = `https://cdn.${site}.org/archives/images/screen/${id}.jpg`;
    execFileSync('curl', ['-sSf', '-m', '60', '-r', '0-100000', '-A', 'Mozilla/5.0', '-o', file, url]);
    await new Promise(r => setTimeout(r, 1000));
  }
  const text = readFileSync(file, 'utf8'),
    credit = plain(/photoshop:Credit(?:="([^"]*)"|>([^<]*)<)/.exec(text)?.slice(1).find(Boolean));
  if (!credit) throw new Error(id + ' is no picture, or does not say who made it');
  credits[id] = credit;
}
const out = new URL('../../js/universe/hud/famous.js', import.meta.url),
  code = `// Written by scripts/universe/famous.mjs: pictures of Hubble and Webb that everybody knows, by what they show, and who made them.
export const FAMOUS = ${JSON.stringify(LIST)};
/** The line that ESA asks to be shown with each of them (CC BY 4.0). */
export const CREDITS = ${JSON.stringify(credits)};
`;
writeFileSync(out, await format(code, { ...(await resolveConfig(out.pathname)), parser: 'babel' }));
console.log(`${Object.keys(LIST).length} things with ${Object.keys(credits).length} pictures`);
