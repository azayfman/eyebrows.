// Finds a position in the address of a map site. Some sites write the latitude first and some the longitude, and both often look like
// a position: 2.2945, 48.8584 is the Eiffel Tower to one site and the sea off Somalia to another. So the order is only taken for
// certain where the site is known here, where the numbers have names, or where one of them cannot be a latitude.
import { parseCoords } from './coords.js';

const ok = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null);

const LATITUDE =
    'google.* goo.gl apple.com bing.com openstreetmap.* osm.org toolforge.org opentopomap.org opencyclemap.org openseamap.org openrailwaymap.org openinframap.org opensnowmap.org openskimap.org openhistoricalmap.org cyclosm.org hotosm.org waymarkedtrails.org rapideditor.org overturemaps.org overpass-turbo.eu graphhopper.com geojson.io caltopo.com nakarte.me panoramax.* mapillary.com kartaview.org here.com waze.com windy.com ventusky.com flightradar24.com zoom.earth suncalc.org suncalc.net shademap.app satellites.pro liveuamap.com deepstatemap.live soaratlas.com soar.earth data.gouv.fr what3words.com komoot.com skyvector.com openstreetbrowser.org openlevelup.net indoorequal.org opentrailmap.us osmapp.org f4map.com',
  LONGITUDE =
    'yandex.* 2gis.* arcgis.com geoportail.gouv.fr cartes.gouv.fr openaerialmap.org strava.com eosdis.nasa.gov earthdata.nasa.gov nullschool.net openrouteservice.org xn--pnvkarte-m4a.de',
  /* Maps made in China shift every position by some hundred metres. */
  SHIFTED = 'amap.com gaode.com baidu.com map.qq.com',
  /* They show a place, but their address does not hold where it is. */
  SHORT =
    'maps.app.goo.gl goo.gl g.co maps.apple her.is share.here.com w3w.co bit.ly t.co tinyurl.com is.gd arcg.is omaps.app ge0.me',
  oneOf = list =>
    `(?:${list
      .split(' ')
      .map(x => x.replaceAll('.', '\\.').replace('*', '[a-z]{2,}(?:\\.[a-z]{2})?'))
      .join('|')})`,
  among = list => new RegExp(`(?:^|\\.)${oneOf(list)}$`),
  [isLat, isLon, isShifted, isShort] = [LATITUDE, LONGITUDE, SHIFTED, SHORT].map(among);
const hostOf = link => /^[a-z][a-z\d+.-]*:\/\/(?:[^/?#@]*@)?([^/?#:]+?)\.?(?:[/?#:]|$)/i.exec(link)?.[1].toLowerCase() ?? '';

const ANY = '(-?\\d{1,3}(?:\\.\\d+)?)',
  FINE = '(-?\\d{1,3}\\.\\d{2,})',
  END = '(?![\\d.])',
  BETWEEN = '(?:,|;|~|%2C|%3B|\\s|\\+|%20)+';
/* Where two numbers stand in an address, the surest first: a pin before the middle of the view. */
const forms = n => {
  const two = `${n}${BETWEEN}${n}${END}`,
    named = names => `[?&#/;](?:${names})=(?:loc:|geo:|ll\\.)?${two}`;
  return [
    named(
      'coordinate|pt|(?:whatshere|poi|panorama)(?:\\[|%5B)point(?:\\]|%5D)|marker|q|query|destination|daddr|where1|pin|point|loc',
    ),
    `[?&]sp=point\\.${n}_${n}`,
    named('ll|sll|center|mapcenter|centerpoint|c|cp|cbll|viewpoint|latlng|to|map|view|pos|position|p|m|orthographic'),
    `/dir/(?:[^@]*/)?${two}(?=[/?]|$)`, // where the way ends
    `/(?:search|place|l)/(?:loc:)?${two}`,
    `@${two}`,
    // how close, then the two numbers
    `[#=?][\\d.]{1,6}/${n}/${n}${END}`,
    `[#/][\\d.]{1,6}/${FINE}/${FINE}${END}`,
    `^[^?#]*/${FINE}/${FINE}(?=[?#]|$)`,
    `[/?#=;,]${n}(?:${BETWEEN}|_)${n}${END}`.replaceAll('(?:\\.\\d+)?', '\\.\\d+'),
  ].map(x => new RegExp(x, 'i'));
};
const KNOWN = forms(ANY),
  UNKNOWN = forms(FINE), // whole numbers in the address of some site can be anything
  PIN = new RegExp(`!3d${ANY}!4d${ANY}`), // in a link to a place in Google Maps; the @ there is only the middle of the view
  BOX = new RegExp(`[?&#](?:v|ext|extent|bbox)=${[ANY, ANY, ANY, ANY].join('(?:,|%2C)')}${END}`, 'i');
const numbers = (re, s) => re.exec(s)?.slice(1).map(Number);

/** The short links of OpenStreetMap hold the position themselves. */
function osmGo(s) {
  const signs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_~',
    c = /(?:osm|openstreetmap)\.org\/go\/([\w~@]+)/i.exec(s)?.[1].replace(/@/g, '~');
  if (!c) return null;
  let [x, y, size] = [0, 0, 1];
  for (const k of c) {
    const v = signs.indexOf(k);
    for (let i = 5; i > 0; i -= 2) {
      size /= 2;
      x += ((v >> i) & 1) * size;
      y += ((v >> (i - 1)) & 1) * size;
    }
  }
  // the middle of the square that is left
  return ok((y + size / 2) * 180 - 90, (x + size / 2) * 360 - 180);
}
/** Wikipedia's page of maps: params=48_51_30.2_N_2_17_40.2_E_region:FR or params=48.8584;2.2945. */
function geoHack(s) {
  const t = /geohack[^?]*\?.*?params=([^&#]+)/i.exec(s)?.[1];
  if (!t) return null;
  const at = /^[\d._]+_[NS]_[\d._]+_[EW]/i.exec(t)?.[0].replace(/_/g, ' ') || /^-?[\d.]+(?:;|%3B|_)-?[\d.]+/i.exec(t)?.[0];
  return at ? parseCoords(at.replace(/;|%3B|_/i, ', ')) : null;
}
/** The middle of a part of the world given by its edges: west, south, east, north. Half a continent shows no spot. */
function middle(s) {
  const b = numbers(BOX, s);
  return b && b[2] > b[0] && b[3] > b[1] && b[2] - b[0] <= 40 ? ok((b[1] + b[3]) / 2, (b[0] + b[2]) / 2) : null;
}
/**
 * What the address of a map says: { at: [latitude, longitude] }, or { two: [a, b] } when it holds two numbers but does not say which
 * of them is the latitude, or null. Further it can be { short: true }, a link that hides its position, and { shifted: true }.
 */
export function readLink(link) {
  const s = link,
    host = hostOf(s),
    found = at => at && { at },
    lat1 = isLat.test(host) || /^(?:comgooglemaps|googlemaps|maps|waze):/i.test(s),
    // the newer map of Strava writes it the other way round than the older one
    lon1 = isLon.test(host) && !/strava\.com\/(?!heatmap)/i.test(s);
  if (isShifted.test(host)) return { shifted: true };
  const own = osmGo(s) || geoHack(s);
  if (own) return { at: own };
  const pin = numbers(PIN, s);
  if (pin) return found(ok(...pin));
  if (lat1) {
    // a position in degrees as the name of the place is more exact than the middle of the view behind it
    const name = (/\/maps\/(?:place|search)\/([^/?#]+)/i.exec(s) || /[?&](?:q|query|destination)=([^&#]+)/i.exec(s))?.[1];
    let at = null;
    if (name)
      try {
        at = parseCoords(decodeURIComponent(name.replace(/\+/g, ' ')));
      } catch {
        // a broken address
      }
    if (at) return { at };
  }
  // latitude and longitude as two parts of the address, in any order
  const part = (names, n) => new RegExp(`[?&#/;](?:${names})[=:]${n}${END}`, 'i').exec(s)?.[1],
    both = (a, b, n) => {
      const [y, x] = [part(a, n), part(b, n)];
      return y !== undefined && x !== undefined ? ok(+y, +x) : null;
    },
    named =
      both('mlat', 'mlon', ANY) ||
      both('lat|latitude|centery', 'lon|lng|long|longitude|centerx', ANY) ||
      (!lat1 && !lon1 && both('y', 'x', FINE)); // x counts to the east and y to the north
  if (named) return { at: named };
  // the stops of a way at Yandex, the one place where it writes the latitude first
  const stops = lon1 && /[?&]rtext=([^&#]+)/i.exec(s)?.[1].replace(/%2C/gi, ',').split(/~|%7E/i);
  if (stops) {
    const end = stops.filter(Boolean).pop(),
      l = new RegExp(`^${ANY},${ANY}$`).exec(end);
    return l && found(ok(+l[1], +l[2]));
  }
  const edges = BOX.test(s),
    t = s.replace(BOX, '');
  for (const re of lat1 || lon1 ? KNOWN : UNKNOWN) {
    const m = re.exec(t);
    if (!m) continue;
    const [a, b] = m.slice(1).map(Number),
      [x, y] = [ok(a, b), ok(b, a)];
    if (lat1) return found(x);
    // not under a name that is unknown here: what is typed into the search of Yandex has the latitude first
    if (lon1 && !(re === KNOWN.at(-1) && m[0][0] === '=')) return found(y);
    return x && y ? (a === b ? { at: x } : { two: [a, b] }) : found(x || y);
  }
  if (edges) return found(middle(s));
  return isShort.test(host) || /^[a-z]+:\/\/(?:[^/]*yandex\.[a-z.]+\/maps\/-|[^/]*mapy\.[a-z.]+\/s\/)/i.test(s)
    ? { short: true }
    : null;
}

/* ---- links in a text ---- */
const WITH = /(?<![a-z\d])[a-z][a-z\d+.-]*:\/\/[^\s<>"]+/gi,
  NATIONS =
    'ae|al|ar|at|au|az|ba|be|bg|br|by|ca|ch|cl|co|cz|de|dk|ee|es|eu|fi|fm|fr|ge|gr|hk|hr|hu|ie|il|ir|it|jp|kg|kr|kz|li|lt|lu|lv|md|me|mk|mx|my|ng|nl|no|nz|pe|ph|pk|pl|pt|ro|rs|ru|se|sg|si|sk|su|tr|tv|tw|ua|uk|us|uz|vn|za',
  ENDS = 'com|net|org|info|app|dev|page|link|site|wiki|xyz|gle|COM|NET|ORG|APP|CO|ME',
  /* Without https:// in front: a site with something behind it, or one that begins with www. “St.Gallen/Winkeln” is none, and neither is
     “S.Marco/Venezia”: a name of one letter needs an ending that is no name itself, as in t.co, g.co, t.me, x.com and m.example.com. */
  BARE = new RegExp(
    `(?<![\\w.@-])(?:(?:${[
      '(?=[\\d-]*[A-Za-z][\\d-]*[A-Za-z\\d])(?:[A-Za-z\\d-]+\\.)+(?:[a-z]{2,}|COM|ORG|NET|APP|EARTH|[A-Z]{2})',
      `(?:[A-Za-z]|\\d(?=\\.[^/?#]*\\.))\\.(?:[A-Za-z\\d-]{2,}\\.)*(?:[a-z]{2}|${ENDS})`,
      // 163.com, 12306.cn, 444.hu and 1177.se. “5.OG/Hinterhaus” and “2.UG/Keller” are floors, “12.km/” and “21.st/” other things
      '\\d+\\.(?:com|net|org|info|cn|COM|NET|ORG|INFO|CN)',
      `\\d{2,}\\.(?:${NATIONS})(?=/[\\p{L}\\d])`,
      '(?:[\\p{L}\\d-]+\\.)+(?:рф|укр|бел|срб|бг|қаз|中国|中國|香港|台灣|台湾|한국)',
    ].join('|')})(?::\\d+)?[/?#][^\\s<>"]*|[wW]{3}\\.[^\\s<>"]+\\.[^\\s<>"]+)`,
    'gu',
  ),
  ALONE = new RegExp(`^(?:(?:[a-z\\d-]+\\.)+(?:com|org|net|gl|app|earth|pro|io|link)|\\d{3,}\\.(?:cn|${NATIONS}))\\.?$`, 'i'),
  // the site of a short link says enough, also with a space behind it
  HIDING = new RegExp(`(?<![\\p{L}\\d.@-])${oneOf(SHORT)}(?![\\p{L}\\d-]|\\.\\p{L})`, 'iu');
/** Undoes the ways people make an address unclickable: example[.]org, hxxps://, name[at]example.org */
export const refang = s =>
  s
    .replace(/^h(?:xx|\*\*|tt)p(s?)(?:\[:\]|:)(?:\/\/|\[\/\/\])/i, 'http$1://')
    .replace(/\s?[[({]\s?(?:\.|dot)\s?[\])}]\s?/gi, '.')
    .replace(/\s?[[({]\s?(?:@|at)\s?[\])}]\s?/gi, '@');
/**
 * The links in a text, each with its https://, and what stands beside them: { links, rest }. People often paste the name of the place
 * along with the link.
 */
export function linksIn(text) {
  const links = [];
  text = refang(text);
  let rest = text.replace(WITH, x => (links.push(x), ' '));
  rest = rest.replace(BARE, x => (links.push('https://' + x), ' '));
  if (!links.length && ALONE.test(text)) return { links: ['https://' + text], rest: '' };
  const hiding = !links.length && HIDING.exec(text);
  if (hiding) return { links: [`https://${hiding[0].toLowerCase()}/`], rest: '' };
  return { links, rest: rest.trim() };
}
/** A part that was copied out of an address, such as “@48.8584,2.2945,17z” or “lat=48.8584&lon=2.2945”, as a link. Or ''. */
export function pieceOfLink(text) {
  const s = text.replace(/(\d)\s*,\s+(?=-?\d)/g, '$1,'),
    view = /(?:^|[\s(/])@?(-?\d{1,3}\.\d+,-?\d{1,3}\.\d+,\d+(?:\.\d+)?[zmay](?![\p{L}\d]).*)$/su.exec(s);
  // only Google Maps, and those that copied it, write how close one is as “17z”
  if (view) return `x://google.com/maps/@${view[1]}`.replace(/\s.*$/s, '');
  if (/!3d-?\d[\d.]*!4d-?\d/.test(s)) return `x://google.com/maps/${/\S*!3d\S*/.exec(s)[0]}`;
  const at = /(?:^|[\s(/])(@-?\d{1,3}\.\d+,-?\d{1,3}\.\d+)(?![\d.])/.exec(s);
  if (at) return `x://google.com/maps/${at[1]}`;
  if (/\s/.test(text)) return '';
  if (/^\d{1,2}(?:\.\d+)?\/-?\d{1,3}\.\d{2,}\/-?\d{1,3}\.\d{2,}$/.test(text)) return 'x://x/#' + text;
  return /^[/?&#]*[\w.;&-]*=/.test(text) ? 'x://x/' + (/^[/?&#]/.test(text) ? text : '?' + text) : '';
}
