import { fold } from '../core/dom.js';
import { parseCoords } from '../core/coords.js';
import { refang } from '../core/maplink.js';
import { ibanOf, ownCheck, vinLike, plateOf, vinOf } from '../core/numbers.js';
import { FIRST as GIVEN, FAMILY } from './names.js';
import { UNDER } from './endings.js';
import { STATES, km } from '../core/geo.js';
import { LANDCODES, landName } from '../core/lands.js';
import { snap } from '../core/net.js';
import { dist } from '../core/units.js';
export { refang };
// What kinds of item there are, how to tell them apart, and when two texts mean the same thing.
export const KINDS = {
  person: ['Person', '#ffb08c', 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c0-5 3.5-7 8-7s8 2 8 7z'],
  org: [
    'Organisation',
    '#8fb8ff',
    'M4 21V5l8-3v19zM13 9h7v12h-7zM6.5 7h2v2h-2zM6.5 11h2v2h-2zM6.5 15h2v2h-2zM15.5 12h2v2h-2zM15.5 16h2v2h-2z',
  ],
  domain: ['Website', '#57e0a5', 'M12 2a10 10 0 1 0 .01 0zM12 4c2 2 3 5 3 8s-1 6-3 8c-2-2-3-5-3-8s1-6 3-8zM4 11h16v2H4z'],
  ip: ['IP address', '#7fd4ff', 'M3 4h18v7H3zM3 13h18v7H3zM6 6.5h3v2H6zM6 15.5h3v2H6z'],
  asn: ['Network (AS)', '#6fa8ff', 'M12 2l3 3-3 3-3-3zM5 14l3 3-3 3-3-3zM19 14l3 3-3 3-3-3zM11 8h2v5h5v2H6v-2h5z'],
  url: ['Page', '#9be8c6', 'M5 2h10l4 4v16H5zM8 9h8v2H8zM8 13h8v2H8zM8 17h5v2H8z'],
  email: ['Email', '#ffd873', 'M2 5h20l-10 8zM2 7.5l10 8 10-8V19H2z'],
  username: [
    'Username',
    '#ff9ecb',
    'M12 3a9 9 0 1 0 5 16.5l-1.2-1.7A7 7 0 1 1 19 12c0 2-2.5 2-2.5 0V8h-2v.8a4.2 4.2 0 1 0 .5 5.8C17 17 21 15.5 21 12a9 9 0 0 0-9-9zm0 6.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
  ],
  account: [
    'Account',
    '#f27ab8',
    'M3 4h18v16H3zM8 8a2.2 2.2 0 1 1 0 4.4A2.2 2.2 0 0 1 8 8zM4.5 17c0-2.5 1.5-3.5 3.5-3.5s3.5 1 3.5 3.5zM14 9h5v1.8h-5zM14 13h5v1.8h-5z',
  ],
  phone: ['Phone', '#ffe08a', 'M6 2h4l2 6-3 2c1 2.5 2.5 4 5 5l2-3 6 2v4c0 2-2 4-4 4C10 22 2 14 2 6c0-2 2-4 4-4z'],
  place: [
    'Place',
    '#ff8f6b',
    'M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  ],
  country: ['Country', '#e7a06b', 'M5 2h2v20H5zM8 3h12l-3 5 3 5H8z'],
  aircraft: ['Aircraft', '#b9d1ff', 'M12 1l2 7 8 5v2l-8-2-1 5 3 2v2l-4-1-4 1v-2l3-2-1-5-8 2v-2l8-5z'],
  flight: [
    'Flight',
    '#9fc4ff',
    'M2 17h20v2.5H2zM3 9l2-.6 3 2.3 4-1.1-5-6 2.4-.7 7.2 5.2 4-1.1c1.4-.4 2.6.1 2.8 1 .2.9-.6 1.8-2 2.2L6.6 14z',
  ],
  vessel: ['Ship', '#7cc7d8', 'M11 2h2v4h5v6l4 1-3 7H5l-3-7 4-1V6h5zM8 8v3l4-1 4 1V8z'],
  vehicle: [
    'Vehicle',
    '#c9c2b2',
    'M6 6h12l2 6v7h-3v-2H7v2H4v-7zM7.5 8l-1 4h11l-1-4zM7 14.5a1 1 0 1 0 .01 0zM17 14.5a1 1 0 1 0 .01 0z',
  ],
  crypto: ['Wallet', '#f0b541', 'M3 6h15v3h3v10H3zM15 12v4h6v-4z'],
  bank: ['Bank account', '#d9c27a', 'M12 2l10 6v2H2V8zM4 11h3v7H4zM10.5 11h3v7h-3zM17 11h3v7h-3zM2 19h20v3H2z'],
  hash: ['File fingerprint (hash)', '#c4b3ff', 'M6 2h8l5 5v15H6zM13 3.5V8h4.5z'],
  cve: ['Security flaw (CVE)', '#ff7a7a', 'M12 2l10 19H2zM11 9v6h2V9zM11 16.5v2h2v-2z'],
  malware: [
    'Malware',
    '#ff5d6e',
    'M8 5a4 4 0 0 1 8 0l1 3 4-2v2l-4 3v2h4v2h-4l4 3v2l-4-2a5 5 0 0 1-10 0l-4 2v-2l4-3H3v-2h4v-2L3 8V6l4 2z',
  ],
  event: ['Event', '#d6a3ff', 'M4 4h3V2h2v2h6V2h2v2h3v17H4zM6 9v10h12V9zM8 11h4v4H8z'],
  document: ['Document', '#d9d2c0', 'M5 2h10l4 4v16H5zM8 8h8v2H8zM8 12h8v2H8z'],
  list: ['Watch list', '#ff8c5a', 'M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5zM11 7v7h2V7zM11 15.5v2h2v-2z'],
  topic: ['Topic', '#a7b4cf', 'M3 4h18v12H10l-5 5v-5H3z'],
  note: ['Note', '#f1eef6', 'M4 3h16v12l-6 6H4zM7 7h10v2H7zM7 11h7v2H7z'],
};
export const kindName = k => KINDS[k]?.[0] || 'Item';
/** The name of a kind inside a sentence: “website”, but “IP address”. */
export const kindWord = k => kindName(k).replace(/^[A-Z](?![A-Z])/, x => x.toLowerCase());
/** The same with its article: “a website”, “an IP address”. */
export const aKind = k => `${/^[aeiou]/i.test(kindName(k)) ? 'an' : 'a'} ${kindWord(k)}`;

/* ---- internet names ---- */
// the endings in use, from IANA (29 Dec 2026); two-letter ones are the country codes
const ENDINGS = new Set(
  (
    'aaa aarp abb abbott abbvie abc able abogado abudhabi academy accenture accountant accountants aco actor ads adult aeg aero aetna afl africa agakhan agency aig airbus airforce airtel akdn alibaba alipay allfinanz allstate ally alsace alstom amazon americanexpress americanfamily amex amfam amica amsterdam analytics android anquan anz aol apartments app apple aquarelle arab aramco archi army arpa art arte asda asia associates athleta attorney auction audi audible audio auspost author auto autos aws axa azure baby baidu banamex band bank bar barcelona barclaycard barclays barefoot bargains baseball basketball bauhaus bayern bbc bbt bbva bcg bcn beats beauty beer berlin best bestbuy bet bharti bible bid bike bing bingo bio biz black blackfriday blockbuster blog bloomberg blue bms bmw bnpparibas boats boehringer bofa bom bond boo book booking bosch bostik boston bot boutique box bradesco bridgestone broadway broker brother brussels build builders business buy buzz bzh cab cafe cal call calvinklein cam camera camp canon capetown capital capitalone car caravan cards care career careers cars casa case cash casino cat catering catholic cba cbn cbre center ceo cern cfa cfd chanel channel charity chase chat cheap chintai christmas chrome church cipriani circle cisco citadel citi citic city claims cleaning click clinic clinique clothing cloud club clubmed coach codes coffee college cologne com commbank community company compare computer comsec condos construction consulting contact contractors cooking cool coop corsica country coupon coupons courses cpa credit creditcard creditunion cricket crown crs cruise cruises cuisinella cymru cyou dad dance data date dating datsun day dclk dds deal dealer deals degree delivery dell deloitte delta democrat dental dentist desi design dev dhl diamonds diet digital direct directory discount discover dish diy dnp docs doctor dog domains dot download drive dtv dubai dupont durban dvag dvr earth eat eco edeka edu education email emerck energy engineer engineering enterprises epson equipment ericsson erni esq estate eurovision eus events exchange expert exposed express extraspace fage fail fairwinds faith family fan fans farm farmers fashion fast fedex feedback ferrari ferrero fidelity fido film final finance financial fire firestone firmdale fish fishing fit fitness flickr flights flir florist flowers fly foo food football ford forex forsale forum foundation fox free fresenius frl frogans frontier ftr fujitsu fun fund furniture futbol fyi gal gallery gallo gallup game games gap garden gay gbiz gdn gea gent genting george ggee gift gifts gives giving glass gle global globo gmail gmbh gmo gmx godaddy gold goldpoint golf goodyear goog google gop got gov grainger graphics gratis green gripe grocery group gucci guge guide guitars guru hair hamburg hangout haus hbo hdfc hdfcbank health healthcare help here hermes hiphop hisamitsu hitachi hiv hkt hockey holdings holiday homedepot homegoods homes homesense honda horse hospital host hosting hot hotels hotmail house how hsbc hughes hyatt hyundai ibm icbc ice icu ieee ifm ikano imamat imdb immo immobilien inc industries infiniti info ing ink institute insurance insure int international intuit investments ipiranga irish ismaili ist istanbul itau itv jaguar java jcb jeep jetzt jewelry jio jll jmp jnj jobs joburg jot joy jpmorgan jprs juegos kaufen kddi kerryhotels kerryproperties kfh kia kids kim kindle kitchen kiwi koeln komatsu kosher kpmg kpn krd kred kuokgroup kyoto lacaixa lamborghini lamer land landrover lanxess lasalle lat latino latrobe law lawyer lds lease leclerc lefrak legal lego lexus lgbt lidl life lifeinsurance lifestyle lighting like lilly limited limo lincoln link live living llc llp loan loans locker locus lol london lotte lotto love lpl lplfinancial ltd ltda lundbeck luxe luxury madrid maif maison makeup man management mango map market marketing markets marriott marshalls mattel mba mckinsey med media meet melbourne meme memorial men menu merck merckmsd miami microsoft mil mini mint mit mitsubishi mlb mls mma mobi mobile moda moe moi mom monash money monster mormon mortgage moscow moto motorcycles mov movie msd mtn mtr museum music nab nagoya name navy nba nec net netbank netflix network neustar new news next nextdirect nexus nfl ngo nhk nico nike nikon ninja nissan nissay nokia norton now nowruz nowtv nra nrw ntt nyc obi observer office okinawa olayan olayangroup ollo omega one ong onl online ooo open oracle orange org organic origins osaka otsuka ott ovh page panasonic paris pars partners parts party pay pccw pet pfizer pharmacy phd philips phone photo photography photos physio pics pictet pictures pid pin ping pink pioneer pizza place play playstation plumbing plus pnc pohl poker politie porn post praxi press prime pro prod productions prof progressive promo properties property protection pru prudential pub pwc qpon quebec quest racing radio read realestate realtor realty recipes red redumbrella rehab reise reisen reit reliance ren rent rentals repair report republican rest restaurant review reviews rexroth rich richardli ricoh ril rio rip rocks rodeo rogers room rsvp rugby ruhr run rwe ryukyu saarland safe safety sakura sale salon samsclub samsung sandvik sandvikcoromant sanofi sap sarl sas save saxo sbi sbs scb schaeffler schmidt scholarships school schule schwarz science scot search seat secure security seek select sener services seven sew sex sexy sfr shangrila sharp shell shia shiksha shoes shop shopping shouji show silk sina singles site ski skin sky skype sling smart smile sncf soccer social softbank software sohu solar solutions song sony soy spa space sport spot srl stada staples star statebank statefarm stc stcgroup stockholm storage store stream studio study style sucks supplies supply support surf surgery suzuki swatch swiss sydney systems tab taipei talk taobao target tatamotors tatar tattoo tax taxi tci tdk team tech technology tel temasek tennis teva thd theater theatre tiaa tickets tienda tips tires tirol tjmaxx tjx tkmaxx tmall today tokyo tools top toray toshiba total tours town toyota toys trade trading training travel travelers travelersinsurance trust trv tube tui tunes tushu tvs ubank ubs unicom university uno uol ups vacations vana vanguard vegas ventures verisign versicherung vet viajes video vig viking villas vin vip virgin visa vision viva vivo vlaanderen vodka volvo vote voting voto voyage wales walmart walter wang wanggou watch watches weather weatherchannel web webcam weber website wed wedding weibo weir whoswho wien wiki williamhill win windows wine winners wme woodside work works world wow wtc wtf xbox xerox xin xxx xyz yachts yahoo yamaxun yandex yodobashi yoga yokohama you youtube yun zappos zara zero zip zone zuerich ' +
    'onion ac ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bm bn bo br bs bt bv bw by bz ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg er es et eu fi fj fk fm fo fr ga gb gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st su sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug uk us uy uz va vc ve vg vi vn vu wf ws ye yt za zm zw'
  ).split(' '),
);
// file names that look like a website
const FILES =
  /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|txt|csv|tsv|json|xml|ya?ml|html?|js|ts|jsx|tsx|css|php|asp|jsp|exe|dll|bat|ps1|jar|apk|dmg|iso|rar|7z|tar|gz|jpe?g|png|gif|webp|heic|svg|bmp|tiff?|mp3|mp4|avi|mkv|wav|log|bak|sql|db|eml|msg)$/i;
/** A host name the way the DNS writes it (münchen.de becomes xn--mnchen-3ya.de), or '' when it is not one. */
export function ascii(name) {
  const s = String(name).trim().toLowerCase().replace(/\.$/, '');
  if (!s.includes('.') || /[\s/@?#:[\]]/.test(s)) return '';
  try {
    const x = new URL('http://' + s).hostname.replace(/\.$/, '');
    // underscores are allowed: _dmarc.example.org
    return /^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z][a-z0-9-]+$/.test(x) && x.length < 254 ? x : '';
  } catch {
    return '';
  }
}
export const isHost = s => {
  const a = ascii(s),
    end = a.split('.').pop();
  return !!a && (ENDINGS.has(end) || /^xn--/.test(end));
};
/** An IPv4 or IPv6 address written the one standard way, with its /size when it has one. '' when it is not an address. */
export function ipOf(text) {
  const m = /^\[?([\d.]{7,15}|[\da-f:.]{2,45})\]?(?:\/(\d{1,3}))?$/i.exec(String(text).trim());
  if (!m) return '';
  const v6 = m[1].includes(':'),
    size = m[2] == null ? '' : '/' + +m[2];
  if (size && +m[2] > (v6 ? 128 : 32)) return '';
  if (!v6)
    return /^(\d{1,3}\.){3}\d{1,3}$/.test(m[1]) && m[1].split('.').every(n => +n < 256)
      ? m[1].split('.').map(Number).join('.') + size
      : '';
  try {
    return new URL(`http://[${m[1]}]/`).hostname.slice(1, -1) + size;
  } catch {
    return '';
  }
}
// anyone can get a name under these, so what stands before them is a site of its own
const SHARED =
  /(?:^|\.)((?:github|gitlab|bitbucket|codeberg|readthedocs|web|netlify|vercel|pages|workers|r2|fly|glitch|surge|render|onrender|herokuapp|firebaseapp|appspot|run|azurewebsites|azurestaticapps|cloudapp|cloudfront|amazonaws|blogspot|wordpress|weebly|wixsite|webflow|squarespace|tumblr|substack|medium|ghost|notion|myshopify|neocities|carrd|strikingly|jimdofree|duckdns|ddns|hopto|zapto|sytes|ngrok|ngrok-free|trycloudflare|repl|replit|livejournal|typepad|bandcamp|itch|000webhostapp|byethost|altervista|free)\.(?:io|org|page|app|dev|me|sh|com|net|site|co|fr|gd|website|blog|to))$/;
/* How many parts at the end of a name belong to no site: 1 in example.org, 2 in example.co.uk, 3 in education.nsw.gov.au. */
const endsWith = (end, x) => !!x && Object.hasOwn(UNDER, end) && UNDER[end].split(' ').some(y => y === x || y === '*');
function ending(p) {
  let n = 1;
  while (n < 3 && endsWith(p.slice(-n).join('.'), p.at(-1 - n))) n++;
  // schools, colleges, libraries and offices of an American state, and its counties and cities: ashland.k12.ma.us, ci.boston.ma.us
  if (n === 2 && p.at(-1) === 'us') {
    if (/^(?:k12|cc|lib|state|dst|cog|tec|gen)$/.test(p.at(-3) || ''))
      return p.at(-3) === 'k12' && /^(?:pvt|chtr|paroch)$/.test(p.at(-4) || '') ? 4 : 3;
    if (/^(?:ci|co|city|county|town|twp|vil|village|borough|parish)$/.test(p.at(-4) || '')) return 3;
  }
  return n;
}
/** The part of a name that somebody registered: example.co.uk for www.shop.example.co.uk. */
export function regBase(name) {
  const p = (ascii(name) || String(name).toLowerCase()).split('.'),
    n = ending(p),
    own = p.slice(-n - 1);
  // www.qld.gov.au is the site of the state
  return (n > 1 && own.length > n && own[0] === 'www' ? own.slice(1) : own).join('.');
}
/** Like regBase, but someone.github.io stays whole, because github.io only lends it out. host: the lender, if there is one. */
export function ownBase(name) {
  const a = ascii(name) || String(name).toLowerCase(),
    m = SHARED.exec(a);
  if (!m || m[1] === a) return { name: regBase(a), host: '' };
  const front = a.slice(0, -m[1].length - 1).split('.');
  // the parts of a cloud address say which region it is in, not whose it is
  return { name: /amazonaws|azure|cloudapp/.test(m[1]) ? a : front.at(-1) + '.' + m[1], host: m[1] };
}
/** [kind, label] for an address found in somebody's profile: the page itself when it points at one, else the site. */
export function siteOf(address) {
  const s = String(address).trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
    return u.pathname.length > 1 || u.search ? ['url', u.href] : ['domain', u.hostname.replace(/^www\./, '')];
  } catch {
    return null;
  }
}

/* ---- working out what was typed ---- */
const COUNTRIES = new Map(), // folded name -> the usual English name
  CODES = new Map(); // the usual English name -> its two letters
{
  let names;
  try {
    names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  } catch {
    /* an old browser: the names that the app uses are there all the same */
  }
  for (const c of LANDCODES) {
    if (c === 'IC') continue; // the Canary Islands are a region of Spain
    COUNTRIES.set(fold(landName(c)), landName(c));
    CODES.set(landName(c), c);
  }
  // and by what the browser calls them: "Türkiye", "Myanmar (Burma)", "St. Lucia"
  if (names)
    for (const [n, c] of CODES) if (names.of(c) && !COUNTRIES.has(fold(names.of(c)))) COUNTRIES.set(fold(names.of(c)), n);
  for (const [n, c] of [
    ['usa', 'US'],
    ['united states of america', 'US'],
    ['uk', 'GB'],
    ['great britain', 'GB'],
    ['britain', 'GB'],
    ['england', 'GB'],
    ['turkey', 'TR'],
    ['turkiye', 'TR'],
    ['czech republic', 'CZ'],
    ['burma', 'MM'],
    ['myanmar', 'MM'],
    ['ivory coast', 'CI'],
    ['cote d ivoire', 'CI'],
    ['bosnia', 'BA'],
    ['democratic republic of the congo', 'CD'],
    ['dr congo', 'CD'],
    ['drc', 'CD'],
    ['congo-kinshasa', 'CD'],
    ['republic of the congo', 'CG'],
    ['congo-brazzaville', 'CG'],
    ['hong kong', 'HK'],
    ['macau', 'MO'],
    ['palestine', 'PS'],
    ['uae', 'AE'],
    ['holland', 'NL'],
    ['bosnia and herzegovina', 'BA'],
    ['russian federation', 'RU'],
    ['republic of korea', 'KR'],
    ["democratic people's republic of korea", 'KP'],
    ['dprk', 'KP'],
    ['viet nam', 'VN'],
    ['swaziland', 'SZ'],
    ['cabo verde', 'CV'],
    ['east timor', 'TL'],
    ['gambia', 'GM'],
    ['ksa', 'SA'],
    ['macedonia', 'MK'],
  ])
    COUNTRIES.set(n, landName(c));
  // “Guinea Bissau”, “Congo - Kinshasa”, and “Trinidad & Tobago” in words
  for (const [n, land] of [...COUNTRIES])
    if (/-| (?:and|&) /.test(n)) COUNTRIES.set(n.replace(/\s*-\s*| (?:and|&) /g, ' '), land);
}
const MEANT = new Map(); // a text -> the country that it names
/** The usual English name of a country, or '' when the text is not one. */
export const countryOf = s => {
  let land = MEANT.get(s);
  if (land === undefined) {
    const f = fold(s).replace(/^the /, '');
    land =
      COUNTRIES.get(f) ||
      COUNTRIES.get(f.replace(/\s*[-–]\s*/g, ' ')) ||
      COUNTRIES.get(f.replace(/^st\.? /, 'saint ').replace(' & ', ' and ')) ||
      COUNTRIES.get(f.replace(/^saint /, 'st. ').replace(' and ', ' & ')) ||
      '';
    if (MEANT.size > 3e4) MEANT.clear();
    MEANT.set(s, land);
  }
  return land;
};
/** The country that a look-up names, called as everywhere else. England is only a part of one. */
export const landLabel = s => (/^england$/i.test(s) ? s : countryOf(s) || s);
/** Its two letters, such as NO. */
export const codeOf = s => CODES.get(countryOf(s)) || '';
const BY_CODE = new Map([...CODES].map(([n, c]) => [c, n]));
/** The country of two letters, or ''. */
export const codeName = c => BY_CODE.get(c) || '';
const NAMES_OF = new Map();
/** Every name a country goes by here, in lower case words: “czechia” and “czech republic”. */
export const landNames = land => {
  if (!NAMES_OF.has(land)) NAMES_OF.set(land, [...COUNTRIES].filter(x => x[1] === land).map(x => words(x[0]))); // prettier-ignore
  return NAMES_OF.get(land);
};
/** Names of other places that hold the name of this country: “new mexico” for Mexico, “south sudan” for Sudan. */
export const longerNames = land => {
  const own = landNames(land),
    others = [...COUNTRIES].filter(x => x[1] !== land).map(x => words(x[0]));
  return [...others, ...Object.values(STATES).map(words), 'northern ireland']
    .filter(x => own.some(o => x !== o && ` ${x} `.includes(` ${o} `)))
    .sort((a, b) => b.length - a.length);
};
// name -> how many live there: the US states now, larger cities once their list is here
const TOWNS = new Map(Object.values(STATES).map(x => [fold(x), Infinity]));
TOWNS.delete('georgia'); // the country
/* Other names of cities (Köln, Wien), and the names of states, provinces and islands (Bavaria), also once their lists are here. */
const ABROAD = new Map(), // name -> “Vienna|AT”
  /* Towns with a name of their own in other languages that are too small for that list, and common names that it leaves out. */
  SMALLER = `Venice|IT|Venezia/Venedig/Venise/Venecia/Veneza/Venetie/Wenecja/Benatky
Lucerne|CH|Luzern/Lucerna/Luzerna\nBruges|BE|Brugge/Brujas/Brugia\nTrento|IT|Trient/Trent\nLeuven|BE|Louvain/Lowen/Loewen
Mechelen|BE|Malines/Mecheln\nBolzano|IT|Bozen\nMantua|IT|Mantova/Mantoue\nSyracuse|IT|Siracusa/Syrakus\nCoimbra|PT|Coimbre
Fribourg|CH|Freiburg im Uchtland\nTrier|DE|Treves/Treveris\nRegensburg|DE|Ratisbon/Ratisbonne/Ratisbona\nPilsen|CZ|Plzen\nDelft|NL|Delfia
Lausanne|CH|Losanna/Losana\nBiel/Bienne|CH|Bienne/Bienna\nBern|CH|Berne/Berna\nPrague|CZ|Prag\nLjubljana|SI|Laibach/Lubiana/Liubliana
Tallinn|EE|Reval/Tallin\nAachen|DE|Aix la Chapelle\nThe Hague|NL|s Gravenhage\nGothenburg|SE|Göteborg\nA Coruña|ES|Corunna
Cape Town|ZA|Kaapstad/Kapstaden\nOstend|BE|Oostende/Ostende\nDunkirk|FR|Dunkerque/Dünkirchen\nRome|IT|Rom\nMunich|DE|Monaco di Baviera\nFrankfurt am Main|DE|Frankfurt\nPisa|IT|Pise
Siena|IT|Sienne\nRijeka|HR|Fiume\nSankt Gallen|CH|St Gallen/Saint Gall/San Gallo\nGasteiz / Vitoria|ES|Vitoria Gasteiz\nBogotá|CO|Bogota D C/Bogota DC
Koblenz|DE|Coblence/Coblenza\nKonstanz|DE|Constance\nMulhouse|FR|Mülhausen\nTournai|BE|Doornik\nKortrijk|BE|Courtrai\nIeper|BE|Ypres\nAalst|BE|Alost
Split|HR|Spalato\nNicosia|CY|Nikosia/Nicosie/Lefkosia\nIrakleion|GR|Heraklion\nChania|GR|Canea\nAlmaty|KZ|Alma Ata\nAleppo|SY|Alep\nTrabzon|TR|Trebizond
Kaunas|LT|Kowno\nKlaipėda|LT|Memel\nOpole|PL|Oppeln\nSibiu|RO|Hermannstadt\nPalma|ES|Palma de Mallorca/Palma de Majorque\nOaxaca|MX|Oaxaca de Juárez\nCusco|PE|Cuzco\nKingston upon Hull|GB|Hull\nRio de Janeiro|BR|Rio\nLas Palmas de Gran Canaria|ES|Las Palmas\nJerez de la Frontera|ES|Jerez
Freiburg|DE|Freiburg im Breisgau\nMülheim|DE|Mülheim an der Ruhr\nOffenbach|DE|Offenbach am Main\nEsslingen|DE|Esslingen am Neckar\nWeiden|DE|Weiden in der Oberpfalz\nFrankfurt (Oder)|DE|Frankfurt an der Oder\nNew Orleans|US|Nouvelle Orleans/La Nouvelle Orleans/Nueva Orleans
Ho Chi Minh City|VN|TP Ho Chi Minh/TPHCM/TP HCM\nBuenos Aires|AR|CABA/Ciudad Autonoma de Buenos Aires\nMexico City|MX|Ciudad de Mexico/Mexiko Stadt/Mexico by/Mexico D F/Mexico DF\nAthens|GR|Athen/Αθήνα
Moscow|RU|Москва\nSaint Petersburg|RU|Санкт-Петербург\nKyiv|UA|Київ/Киев\nSofia|BG|София\nBelgrade|RS|Београд\nMinsk|BY|Минск`,
  LANDS = new Map(), // name -> [{ cc, box: [west, south, east, north] }]
  ALL = []; // everything of that list that lies in one country: { names, kind, cc, box }
let towns,
  rows = [], // [name, country, US state, latitude, longitude, people] of the places with 15,000 people or more
  named = null; // name -> rows
const never = () => {};
/** Fetches the names of larger cities and of provinces, so that "New York" is not taken for a person. Never fails, never waits long. */
export const learnPlaces = (wait = 2500) =>
  Promise.race([
    (towns ||= Promise.all([
      snap('cities').then(({ data }) => {
        rows = data;
        named = null;
        // as it is written, and as words() gives it: “st. louis” and “st louis”
        for (const c of data)
          if (c[5] > 1e5)
            for (const k of [fold(c[0]), words(c[0]), withS(words(c[0]))]) TOWNS.set(k, Math.max(TOWNS.get(k) || 0, c[5]));
      }),
      import('../core/othernames.js').then(({ OTHERNAMES }) => {
        for (const l of `${OTHERNAMES.trim()}\n${SMALLER}`.split('\n')) {
          const [name, cc, all] = l.split('|'),
            names = all.split('/');
          for (const x of names)
            for (const k of [fold(x), words(x)]) if (k.length > 2 && !ABROAD.has(k)) ABROAD.set(k, `${name}|${cc}`);
          const was = CALLED.find(x => x.name === name && x.cc === cc);
          was ? was.names.push(...names) : CALLED.push({ name, cc, names });
        }
        called = null;
      }, never),
      import('../core/regions.js').then(({ REGIONS }) => {
        for (const l of REGIONS.trim().split('\n')) {
          const [names, kind, cc, , , ...box] = l.split('|');
          if (cc) ALL.push({ names, kind, cc, box: box.map(Number) });
          if (
            !cc ||
            !/^(?:State|Province|Region|Canton|Country of|County|Republic|Emirate|Islands?|Prefecture|Auto|Union T)/.test(kind)
          )
            continue;
          for (const x of names.split('/'))
            (LANDS.get(fold(x)) || LANDS.set(fold(x), []).get(fold(x))).push({ cc, box: box.map(Number) });
        }
      }, never),
    ]).catch(() => {
      towns = null;
    })),
    new Promise(ok => setTimeout(ok, wait)),
  ]);
const CALLED = [];
let called = null; // words of a name -> what alsoCalled() gives for it
/**
 * The towns that go by this name, and what they are called in other languages: [{ cc, own: the usual names, names: all of them, each as
 * words() gives it, towns(): its rows in the list }]. “Naples” and “Napoli” give the same. What is the usual name of one town is not taken
 * for the name that another one has somewhere.
 */
export function alsoCalled(name) {
  if (!called) {
    called = new Map();
    const usual = new Set(CALLED.map(x => words(x.name).replace(/^the /, '')));
    for (const { name, cc, names } of CALLED) {
      const own = [name, ...shortNames([name, cc])].map(x => words(x).replace(/^the /, '')),
        // “Brussel” is left out of the list, because it is the beginning of the usual name
        it = {
          cc,
          own: new Set(own),
          names: new Set([...own, ...(own[0].length > 6 ? [own[0].slice(0, -1)] : []), ...names.map(words)]),
          towns: () => townsNamed(name).filter(c => c[1] === cc),
        };
      for (const x of it.names) if (it.own.has(x) || !usual.has(x)) called.has(x) ? called.get(x).push(it) : called.set(x, [it]);
    }
  }
  return called.get(name.replace(/^the /, '')) || [];
}
/** Whether these words, as words() gives them, are the name of a larger city, as far as their list is here already. */
export const isTown = w => TOWNS.has(w);
const SMALL = 'van|von|der|den|de|la|le|bin|ibn|al|el|da|di|do|dos|du|del|della|ter|ten|zu|af|av|y|e|bint|abu|ben',
  NAME = new RegExp(`^\\p{Lu}[\\p{L}'’.-]*(?:\\s(?:(?:${SMALL})\\s)*\\p{Lu}[\\p{L}'’.-]*){1,4}$`, 'u'),
  FORM =
    /\b(inc|incorporated|llc|llp|ltd|limited|corp|corporation|company|gmbh|plc|pty|sarl|srl|spa|kft|oyj|aktiengesellschaft|gesellschaft|aktiebolag|aktieselskab|aksjeselskap|technologies|bank|group|university|college|(?:school|academy|library)(?=$| of | for | district| board)|institute|ministry|department|agency|foundation|association|holdings?|partners|ventures|industries|airlines|council|committee|commission|authority|police|church|party|union|organi[sz]ation|bureau|office|trust|fund|court|embassy|hospital|museum)\b\.?/i,
  FORM_CASED = /(?:^|\s)(?:AG|AB|AS|ASA|A\/S|SE|BV|B\.V\.|NV|N\.V\.|SA|S\.A\.|LP|KG|OY|Oy|SpA|Co|Co\.)$/,
  // words that start topics and titles but not people's names
  WORDS = new Set(
    'machine learning artificial intelligence united nations new north south east west central war wars world cold civil climate change project operation battle treaty act bill law security cyber data deep open source social media black white red blue green dark big free first second third national international global public private digital human rights general great health energy nuclear solar supply chain money laundering tax fraud crime organised organized trafficking drug border water oil gas gold silver stock market trade foreign policy election elections campaign news press fake conspiracy theory theories history science space air force navy army special forces ship ships port ports airport street road avenue square river lake mountain mount island islands sea ocean gulf bay cape saint fort city town county state states republic kingdom empire district region valley beach park bridge tower house palace castle station summer winter spring autumn olympic olympics games cup league final championship festival day night year month week early late old modern ancient high low long short hard soft fast slow the a an of and for in on to at with from by'.split(
      ' ',
    ),
  );
/* Those of them that people are also called. */
const ALSO_NAMES = new Set(
  'white black green west north day long short gold silver law lake field house castle winter spring'.split(' '),
);
/* Provinces whose names are more often something else. */
const NO_LAND = new Set(
  'amazon meta delta unity central centre eastern western northern southern capital coast lakes rivers highland'.split(' '),
);
/** Whether a text is the name of a place by itself. “Mary” is a town too, but who types that means a person. */
function isPlace(s) {
  const f = fold(s),
    first = GIVEN.has(f.split(/[\s-]/)[0]);
  return (
    (TOWNS.get(f) || 0) > (GIVEN.has(f) ? 1e6 : 0) ||
    (!first && /^\p{Lu}/u.test(s) && f.length > 3 && (ABROAD.has(f) || (LANDS.has(f) && !NO_LAND.has(f) && !WORDS.has(f))))
  );
}
/* What stands behind the name of a person: “Jane Roe, PhD”, “John Smith, Jr.”, “Jane Roe, director of Example Ltd”. */
const TITLE =
  /^(?:(?:jr|sr|ii|iii|iv|ph\.?\s?d|m\.?d|mba|msc|bsc|esq|dds|rn|qc|kc|obe|mbe|cbe|mp|ceo|cfo|cto|coo|ciso)\.?|(?:(?:\p{L}+\s)?(?:director|chair|chairman|chairwoman|president|founder|owner|manager|professor|minister|secretary|attorney|lawyer|journalist|analyst|officer)|ceo|cfo|cto|coo|mp)(?:\s(?:of|at|for|and)\s.+)?)$/iu;
export const isTitle = s => TITLE.test(s);
/** Whether a text is the given name or names of a person: “Jane”, “John A.”, “Anna Maria”. */
export const isGiven = s => {
  const [a, ...l] = s.split(/[\s-]+/);
  if (/^\p{Lu}\.(?:\s?\p{Lu}\.)?$/u.test(s)) return true;
  return GIVEN.has(fold(a)) && l.length < 3 && l.every(x => GIVEN.has(fold(x)) || /^\p{Lu}\.?$/u.test(x));
};
/** Whether one of the words is a name that people have. */
export const isNamed = s => s.split(/[\s-]+/).some(w => GIVEN.has(fold(w)) || FAMILY.has(fold(w)));
const SURNAME = new RegExp(
  `^(?:(?:${SMALL}|Van|Von|De|Di|Da|La|Le|El|Al)\\s)*\\p{Lu}[\\p{L}'’-]+(?:\\s\\p{Lu}[\\p{L}'’-]+)?$`,
  'u',
);
/** “Roe, Jane”: a family name, then the given one. Two given names are two people, and two towns are two towns. */
export const surnameFirst = (a, b) =>
  SURNAME.test(a) &&
  /^\p{Lu}/u.test(b) &&
  isGiven(b) &&
  // “Ahmed, S.A.”: the first letters of names belong to somebody, and “Ahmed, Omar” may be two
  (!isGiven(a) || FAMILY.has(fold(a)) || (FAMILIES.has(fold(a)) && /^\p{Lu}\./u.test(b))) &&
  !FORM.test(a) &&
  !FORM_CASED.test(a) &&
  !(TOWNS.get(fold(b)) && TOWNS.has(fold(a))) &&
  !isPlace(b);
/* Names of families that are common and that names.js does not have. */
const FAMILIES = new Set(
    'melnyk mukherjee subramanian adebayo boateng mbeki dlamini campbell macdonald mcdonald haddad khoury levi friedman sithole wijaya santoso reyes adams allen baker bell bennett brown carter clark clarke collins cook cooper cox davies davis edwards evans foster fraser graham gray green hall harris harrison henderson hill hughes jackson jenkins kelly king lewis marshall mason miller mills mitchell moore morgan morris murphy murray palmer parker phillips powell price reynolds richards roberts robinson rogers russell simpson stewart sullivan thompson turner walker ward watson white wood wright young bakker bauer becker bernard dahl dupont fischer hansen hoffmann jansen johansen johansson koch kowalski larsen lefebvre leroy lindberg marino moreau neumann nielsen nilsson novak nowak olsen petersen popescu ricci richter romano ruiz schneider schröder schulz schwarz svensson torres visser wagner weber werner zimmermann andreasen chowdhury georgiou mensah atkinson carlson davidson dawson dickson ferguson gibson hanson hutchinson janssen larson lawson mccarthy mckenzie mclean morrison nelson olson patterson peterson richardson stevenson thomson abdullah adeyemi agarwal aguilar ahmad ahmed ali almeida alves aydin balogh banerjee barbieri barbosa baumann beck berg berger bertrand blanc bonnet boyer bruno burke byrne caruso carvalho castillo castro celik cerny chan cheng chevalier cho claes colombo conti cruz cunha das dekker delgado dias dijkstra dogan doyle dvorak engel esposito eze farkas fernandes ferreira flores fontaine fontana fournier franke friedrich gauthier giordano girard gomes goncalves grant greco guerin gunther hahn hartmann hassan herrera hofmann holm horvath huber hunt hunter hussein ibrahim inoue ito iyer jacobs joshi jung kaiser kang keller khalil kilic kimura kiss klein knight kobayashi kovacs kowalczyk kraus krause krawczyk kruger kucera laine lambert lange laurent lefevre lehmann lemaire liang lim lombardi lopes lund maes maier makela malik mancini mansour mariani martin martins matsumoto mayer mazur medina mehta meier meijer mendes mendoza mercier mertens mishra mohamed mohammed molina molnar monteiro morales moreira mulder munoz nagy nair nakamura navarro novotny nunes okafor okeke ortega ortiz owens ozdemir ozturk peeters perrin perry peters petit pinto popa prochazka radu rahman ramos rao reddy reis ribeiro rinaldi rivera rizzo rocha rodrigues romero ross roth roussel roux ryan sahin sanders santoro sasaki schafer schmid schmitt schmitz schreiber schulze shah shaw siddiqui smit soares sommer sousa stan stein stone svoboda szabo tan teixeira toth varga vargas verma vermeulen vieira vogel walsh webb wells west willems winkler winter wojcik wolf wong wouters yamada yamamoto yildirim yildiz yoshida'.split(
      ' ',
    ),
  ),
  /* How names of families end, and those of firms hardly ever: Andersen, Johansson, Virtanen, Ionescu, Shevchenko, Papadopoulos. */
  LIKE_FAMILY =
    /^o['’]\p{L}{4,}$|[^aeious]sen$|(?<!eric)sson$|[aeiou][a-z]*nen$|[eo]wska$|[kq](?:u|v)ist$|escu$|enko$|opoulos$|akis$|[ai]dis$|ovic$|[a-z]{3}[cs]k[iy]$|[a-z]{3}[oe]v$|[a-z]{2}(?:tr|ts|k|l|an|in)ova$(?<!(?:casa|villa|terra|pesca)nova)|shvili$|[a-z]{2}dze$|[a-z]{2}yan$|[a-z]{3}ez$/iu,
  /* Forms that are written with a comma and dots. “Lindqvist, A.B.” is somebody, and hardly ever a firm. */
  COMMA = /^(?:S\.\s?[ALCEP]\.?|[NB]\.\s?V\.?|L\.\s?P\.?|P\.\s?C\.?|N\.\s?A\.?)$/i;
/** Whether “S.A.” behind a name and a comma is rather the first letters of somebody's names: “Smith, S.A.”, and not “Repsol, S.A.”. */
export const areInitials = (name, x) =>
  isGiven(x) &&
  (!COMMA.test(x) ||
    /^(?:van|von|de[rn]?|di|da|del|dos)\s/.test(name) ||
    name
      .split(/\s+/)
      .every(
        w =>
          isNamed(w) ||
          FAMILIES.has(w.toLowerCase()) ||
          FAMILIES.has(fold(w)) ||
          LIKE_FAMILY.test(fold(w)) ||
          /^(?:van|von|der|den|de|la|le|di|da|del|dos)$/i.test(w),
      ));
/* More given names. They only tell a list of people from one of firms, where a name of two words can be either. */
const GIVEN_TOO = new Set(
  'abena adebayo adwoa agata agnieszka aino aisling akosua akua aleksandra amadou aminata ama anders aneta aniela antje anu aoife asa astrid ayse aylin bartosz bastien beata begona berit birgit birgitta blessing bogdan brigitte britta bronislaw burak burcu cem cedric chiamaka chidi chinedu chioma ciara comfort corinne dagmar danuta detlef dorota edyta ebru efua eilidh eimear elzbieta emeka emre enrique ewa fatou femi fernanda folake francoise frode funmilayo gaetan gesine ghislaine giuseppe gokhan gorka grazyna grzegorz gudrun gulsen gunnar hanne hannelore harald hatice heike heiko heinz helga henning henryk hilde hildegard holger horst iker ines inger ingeborg iwona jadwiga jaroslaw javier jens jerzy joanna joao jolanta jorg joost jorunn jose josef josefa jutta juergen jurgen kaija kamila karin katarzyna kerstin kofi krystyna krzysztof kwabena kwadwo kwaku kwame leszek lidia lieselotte luis lutz maciej mahmoud maja malgorzata mamadou marek mareike marjolein marta mateusz matthias mehmet merete mette michal mieczyslaw miroslaw monika moussa murat musa mustafa nadia naoko ngozi niamh nils nkechi noura nuria oluwaseun olumide oumar paivi pawel piotr pilar ragnhild rainer raquel renata renate rocio roisin roswitha ruediger rudiger ryszard salma sabine sami saoirse seda selin sigrid silke simone siobhan slawomir solveig soren stanislaw sunniva susanne sven svetlana swantje sylwia szymon tadeusz tariq terje thandiwe thorsten tomasz torben torsten trine tunde ulrike ursula ute uwe volker waldemar waltraud wieslaw wiebke wilhelmina witold wojciech wolfgang xavier yaa yaw yetunde yusuf zainab zbigniew zdzislaw zeynep zofia wolfram edeltraud miroslawa przemyslaw casilda torbjorn chukwuemeka adaeze sukhdeep xiomara zsofia ioannis dmytro euphrasie thibault inaki tamsin peregrine ottoline imogen rupert araminta cressida piers tarquin hedwig almut gernot gerlinde reinhold reinhard siegfried sieglinde gerhard gertrud irmgard eberhard hartmut helmut heidrun roland volkhard ansgar arne bjarne bengt goran hakan leif magnus mikael pernille stig sture tord trygve turid unni vidar yngve aarne antti eero esa hannu heikki ilkka jari jukka juha markku matti mikko pekka pentti risto seppo tapio timo tuomas ville anneli eeva hanna helena kaarina leena marjatta pirkko raija riitta tuula giulia giacomo gianluca lorenzo matteo alessandro alessia chiara federica francesca ilaria paola raffaele simona umberto vittorio ettore amparo asuncion consuelo encarnacion eulalia fermin gonzalo isidro jacinto jimena joaquin lourdes macarena montserrat nieves paloma purificacion remedios soledad yolanda afonso duarte goncalo henrique joana leonor mafalda margarida nuno rui tiago vasco anatole armelle aurelie benedicte celestin clotilde eloise etienne fabienne gaelle gilles gwenaelle herve honorine jerome laurence loic maelle mathilde mireille muriel noemie odile quentin regis solange sylvain sylvie thierry yannick yvette dariusz ewelina halina henryka ireneusz janusz kazimierz lech lucyna marzena mariola radoslaw teresa urszula wieslawa wioletta zenon oleksandr oleksii oksana olena iryna serhii volodymyr yevhen yulia andriy bohdan kateryna lyudmila mykola nataliya taras vasyl viktor aigul alisher bakhyt dilshod gulnara nursultan rustam timur zarina amina babajide chinwe damilola eniola ifeanyi ifeoma kehinde nnamdi obinna olufemi onyeka segun taiwo zanele thabo sipho nomsa lerato kagiso mandla bongani abebe alemayehu birhanu dawit genet haile mekdes selam tadesse tesfaye tigist anil ashok deepak gaurav harish kavita lakshmi manish neha nikhil pooja pradeep rajesh ravi sandeep sanjay shreya sunita suresh vijay arjun aditya ananya ishaan nguyet phuong thanh trung tuan hiroshi kenji takashi yoko haruto sakura minjun jihoon seoyeon tolga kemal merve onur serkan ufuk volkan ngaire aroha wiremu hemi rangi'.split(
    ' ',
  ),
);
/* What a family does stands before or behind its name: “Bäckerei Huber”, “Garage Dupont”, “Taller Gómez”, “Sanders Plumbing”. */
const TRADE =
    /^(?:\p{L}{2,}(?:erei|eria|erie|haus|betrieb|technik|handel|ernia|iarnia|ownia)|spedition|apotheke|elektro|kanzlei|praxis|verlag|weingut|optik|sanitar|gasthof|fahrschule|brauhaus|immobilien|reisen|mobel|garage|pharmacie|maison|etablissements|ets|transports?|ambulances|laboratoires?|cabinet|domaine|chateau|taller(?:es)?|farmacia|construcciones|transportes|bodegas?|restaurante|hermanos|inmobiliaria|autoescuela|clinica|almacenes|viajes|officina|trasporti|ditta|studio|hurtownia|sklep|apteka|zaklad|firma|przedsiebiorstwo|biuro|uslugi|cafe|hotel|pizzeria|restaurant|chez|bistro|grupo|gruppo|groupe|gruppe|group|banca|banco|banque|bank)$/u,
  TRADES =
    /^(?:transport|plumbing|bakery|motors?|foods?|builders?|building|logistics|energy|steel|farms?|garage|electrical|electric|electronics|roofing|construction|haulage|engineering|partners|associates|solicitors|law|legal|stores?|butchers|travel|cars|taxis?|fashion|designs?|studios?|media|press|books|group|holdings?|industries|systems|software|technology|technologies|tech|solutions|capital|ventures|investments?|insurance|securities|properties|property|estates?|homes|interiors|furniture|tools|supplies|supply|trading|imports?|exports?|shipping|freight|couriers?|security|cleaning|services?|consulting|consultants|management|marketing|pharma|chemicals?|plastics|metals?|mining|minerals|oil|gas|power|water|airlines?|airways|aviation|aerospace|controls|joinery|landscapes|landscaping|brewery|brewing|coffee|wines?|sports|equipment|machinery|textiles|paper|packaging|printing|labs?|laboratories|networks?|telecom|communications|healthcare|medical|dental|pharmacy|clinic|school|academy|international|worldwide|global|company|sons|brothers|bros|bank|trust|fund|logistik|transporte|bau|reisen|immobilien|autos?|cars|hermanos|hijos|figli|fils|freres)$/;
const ALSO_FAMILY = /^(?:law|steel|power|bank|trust|farmer|cars|bau|press|wine|tools|gas|water|paper)$/,
  isFirst = w => GIVEN.has(w) || GIVEN_TOO.has(w);
/** Whether one of its words says what a firm does, so that the names in it are those of its owners. */
export const isTrade = s => {
  const w = s.split(/[\s-]+/).map(fold);
  // “Valerie Roe” and “Jude Law” are people
  return w.length > 1 && ((TRADE.test(w[0]) && !isFirst(w[0])) || (TRADES.test(w.at(-1)) && !(isFirst(w[0]) && ALSO_FAMILY.test(w.at(-1))))); // prettier-ignore
};
/* The name of a firm without its legal form, “the” and “and”, and without what it also leaves out itself: “Wells Fargo Bank”. */
const coreOf = remembered(s => {
  const w = bare(s)
    .replace(/\band\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return w.replace(/(?<=\S )(?:bank|banking|group|holdings?|trading|international)$/, '').trim();
});
/**
 * Whether two names in a list that have one number of a firm can be one firm. A tax number can stand beside “Heike Braun” and “Torsten
 * Vogt”, who work there, beside a town and its fire department, and beside each branch of a foundation: there the names are the same but
 * for the legal form. A register gives its number to one firm only, so “Twitter” and “X Corp” are one. firms: the list says that these
 * are firms.
 */
export const isAkin = (a, b, number = '', firms = false) => {
  if (coreOf(a) === coreOf(b)) return true;
  if (!/^(lei|company number|sec number|fdic number)$/i.test(number)) return false;
  if (firms || isFirm(a) || isFirm(b) || !(isCalled(a) || isCalled(b))) return true;
  const [x, y] = [a, b].map(s => words(s).split(' ')).sort((p, q) => p.length - q.length);
  return x.every(w => y.includes(w));
};
/** Whether the first name is one that people have. */
export const isCalled = s => isFirst(fold(s.split(/[\s-]+/)[0])) && !isTrade(s);
/** Whether this looks like the name of somebody, by the name or by the one of the family. */
export const isSomebody = s =>
  !isTrade(s) &&
  (isNamed(s) ||
    s
      .split(/[\s-]+/)
      .some((w, i) => (!i && GIVEN_TOO.has(fold(w))) || (i > 0 && (FAMILIES.has(fold(w)) || LIKE_FAMILY.test(fold(w))))));
/* “Procter & Gamble”, “Tiffany & Co.”, and a company whose form is written small, as on a phone: “siemens ag”. */
const PAIR =
    /^\p{Lu}[\p{L}\d.'’-]*(?:,?\s\p{Lu}[\p{L}\d.'’-]*)*\s(?:&|\+)\s(?:\p{Lu}[\p{L}\d.'’-]*|co\.?|sons)(?:\s\p{Lu}[\p{L}.'’-]*)*$/u,
  FORM_LOW = /^(?!per se$)(?:\S+\s){0,3}\p{L}{2,}\s(?:ag|asa|nv|bv|kg|se)$/u,
  // “British Airways”, “Deutsche Telekom”, “Air France”: two words like the name of a person
  FIRM_NAME = /\s(?:airways|motors|telekom|telecom|petroleum|pharmaceuticals?)$|^deutsche\s\p{L}{4,}$/iu,
  // after one of these a name is complete: what follows is something else
  FORM_END =
    /(?:^|\s)(?:inc|incorporated|llc|llp|ltd|limited|corp|corporation|gmbh|plc|pty|sarl|srl|spa|kft|oyj|aktiengesellschaft|aktiebolag|aktieselskab|aksjeselskap)\.?$/i;
/** Whether a text shows that it is an organisation. end: by its legal form, so that the name ends there. */
export const isFirm = (s, end) =>
  FORM_END.test(s) ||
  FORM_CASED.test(s) ||
  FORM_LOW.test(s) ||
  (!end &&
    (FORM.test(s) ||
      PAIR.test(s) ||
      FIRM_NAME.test(s) ||
      (/^Air /.test(s) && !!countryOf(s.slice(4))) ||
      numberOf(s)?.kind === 'org'));
/** Whether a text is nothing but a legal form: “Inc.”, “S.A.”, “National Association”. */
export const isForm = s =>
  !/^the$/i.test(s) &&
  !` ${joined(s)}`
    .replace(LEGAL, '')
    .replace(/\bde\b/g, '')
    .replace(LAST, '')
    .trim();
/** A US state or a part of Canada or Australia by its letters, also with a postcode: “IL”, “DC 20500”. Gives { st, cc } or null. */
export const stateCode = s => {
  const [, c, no] =
    /^([A-Z]{2,3})(\s\d{4,5}(?:-\d{4})?|\s[A-Z]\d[A-Z]\s?\d[A-Z]\d)?$/.exec(s.replace(/^([A-Z])\.\s?([A-Z])\./, '$1$2')) || [];
  if (!c) return null;
  if (STATES[c]) return { st: c, cc: 'US' };
  if (/^(?:AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)$/.test(c)) return { cc: 'CA' };
  return /^(?:NSW|VIC|QLD|TAS|ACT)$/.test(c) || (no && /^(?:SA|WA|NT)$/.test(c)) ? { cc: 'AU' } : null;
};
/* “Biel/Bienne” and “Donostia / San Sebastián” have two names, and “Halle (Saale)” is called Halle. */
const shortNames = ([name, cc]) =>
    name.includes('(')
      ? / \((?!Kreis)/.test(name)
        ? [name.replace(/ \(.*$/, '')]
        : []
      : /^(?:CH|ES)$/.test(cc) && name.includes('/')
        ? name.split(/\s*\/\s*/)
        : [],
  placesOf = name => {
    if (!named) {
      named = new Map();
      const put = (k, c) => (named.get(k) || named.set(k, []).get(k)).push(c);
      for (const c of rows) {
        const f = fold(c[0]),
          w = words(c[0]);
        put(f, c);
        // “saint denis” for “Saint-Denis”
        if (w !== f && w.length > 3) put(w, c);
        if (withS(w) !== w) put(`’${withS(w)}`, c);
        for (const x of shortNames(c)) put(fold(x), c);
      }
    }
    const f = fold(name),
      w = words(name),
      bare = withS(w),
      [other, cc] = (ABROAD.get(f) || '').split('|');
    return [
      ...(named.get(f) || (bare !== w && (named.get(w) || named.get(bare))) || []),
      // “Kings Lynn” is King’s Lynn too, and “St Johns” in Florida or St. John’s. Who writes the apostrophe does not mean the one without
      ...((bare === w && named.get(`’${bare}`)) || []),
      ...(named.get(f + ' city') || []),
      ...(other ? (named.get(fold(other)) || []).filter(c => c[1] === cc) : []),
    ];
  };
/** The towns with this name, also where it is the name in another language: rows of the list, as townsNamed() gives them. */
export const townsCalled = name => placesOf(name);
/** The towns that are called just so: [name, country, state, latitude, longitude, people] of each. “Jersey” is none, “Jersey City” is one. */
export const townsNamed = name => {
  const w = withS(words(name));
  return placesOf(name).filter(c => withS(words(c[0])) === w || shortNames(c).some(x => withS(words(x)) === w));
};
/** All towns of the list whose names begin so: “Newcastle upon Tyne” and “Newcastle under Lyme” for “newcastle”. The name as words() gives it. */
export const townsFrom = remembered(name => {
  const saint = /^(?:st|saint|sankt|sint) (.+)$/.exec(name)?.[1],
    begins = saint ? ['st', 'saint', 'sankt', 'sint'].map(x => `${x} ${saint}`) : [name],
    l = new Set(townsNamed(name));
  for (const [k, towns] of named || []) if (begins.some(x => k.startsWith(x) && (k.length === x.length || k[x.length] === ' '))) for (const c of towns) l.add(c); // prettier-ignore
  return [...l];
});
/** Whether a name is that of a state, a province or an island in the lists. */
export const isProvince = name => LANDS.has(fold(name));
/** The states, provinces and regions of a name in any of their spellings: [{ cc, box: [west, south, east, north] }]. */
export const regionsOf = name => LANDS.get(fold(name)) || [];
/** How much of the lists of places is here already: a number that grows when more of them comes. */
export const learned = () => rows.length + ALL.length + CALLED.length;
/** f() of one text, worked out once for each, as long as no more of those lists comes. */
export function remembered(f) {
  const was = new Map();
  let upTo = 0;
  return x => {
    if (upTo !== learned() || was.size > 2e4) was.clear();
    upTo = learned();
    if (!was.has(x)) was.set(x, f(x));
    return was.get(x);
  };
}
/** All that has a name inside one country in the list of regions, rivers and mountains too: [{ names, kind, cc, box }]. */
export const allRegions = () => ALL;
/** Whether a name is in the list of places with 15,000 people or more. */
export const isSomewhere = name => placesOf(name).length > 0;
/**
 * Whether a place lies in another one, which makes the two words one place: true for “Paris” and “Texas”, false for “Paris” and “Berlin”,
 * null where one of them is not known here. 'perhaps': the second is a country or a state, in which there may be a small town of that name.
 */
export function inside(a, b) {
  // without postcodes: “80333 München”, “London SW1A 2AA”
  const at = b.replace(/^(?:[A-Z]{1,2}-)?\d{4,6}\s+/, '').replace(/\s+[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/, '');
  if (!/\p{L}{2}/u.test(at)) return /\d/.test(at); // nothing but a postcode
  if (fold(a) === fold(at)) return true;
  const f = fold(at),
    code = stateCode(at),
    st = code?.st || Object.keys(STATES).find(k => fold(STATES[k]) === f),
    cc = [codeOf(at), code?.cc, /^[A-Z]{2}$/.test(at) && codeName(at) ? at : ''].filter(Boolean),
    lands = LANDS.get(f) || [],
    round = placesOf(at);
  if (!st && !cc.length && !lands.length && !round.length) return null;
  const l = placesOf(a),
    own = LANDS.get(fold(a)) || [];
  if (!l.length && !own.length) return null;
  // next to a large town of its name a small one is not meant: “San Diego, San Jose” is not a suburb in Costa Rica
  const top = Math.max(...l.map(c => c[5])),
    meant = n => n === top || top < 1e5;
  if (
    own.some(x => cc.some(c => x.cc.includes(c))) ||
    l.some(
      ([, land, state, lat, lon, n]) =>
        (st && land === 'US' && state === st) ||
        cc.some(c => c === land && code?.st !== c) ||
        // a province, but not where a smaller town is known by the same name: “Dubai, Abu Dhabi”
        (lands.some(
          ({ cc, box: [w, s, e, n] }) =>
            cc.includes(land) && (lon < w ? lon + 360 : lon) >= w && (lon < w ? lon + 360 : lon) <= e && lat >= s && lat <= n,
        ) &&
          !round.some(c => c[5] > 1e5 && (meant(n) ? c[1] === land && c[5] < n : c[5] > n))) ||
        // a part of a city: “Kreuzberg, Berlin”
        round.some(c => meant(n) && c[1] === land && c[5] > n && km(lat, lon, c[3], c[4]) < 16),
    )
  )
    return true;
  // not for two provinces of one country, and not for two large towns
  return (st || cc.length || lands.length) &&
    l.length &&
    !round.some(c => c[5] > 1e5) &&
    !own.some(x => lands.some(y => x.cc === y.cc))
    ? 'perhaps'
    : false;
}
/* “Wall Street, New York”, “Heathrow Airport, London”: with a town behind it, something one can find on a map. */
const LANDMARK =
  /^\p{Lu}.*\s(?:street|road|avenue|lane|square|place|airport|station|bridge|tower|castle|palace|cathedral|park|harbou?r|port|valley|beach|island|stadium|market|garden|gardens|museum|hotel|hospital)$/iu;
/** Whether a text begins with a house number and a street, or the other way round. */
export const isStreet = s => STREET.test(s);
const HEX = /^(?:[0-9a-f]{32}|[0-9a-f]{40}|[0-9a-f]{64}|[0-9a-f]{96}|[0-9a-f]{128})$/i;
/** The kind of thing a text most likely is. */
export function guess(text) {
  const s = refang(String(text).trim());
  if (!s) return 'topic';
  const no = numberOf(s);
  if (no) return no.kind;
  if (dated(s)) return 'event';
  if (/^https?:\/\/[^\s/]+/i.test(s)) return 'url';
  if (/^[^\s@]+@[^\s@]+$/.test(s) && isHost(s.split('@')[1])) return 'email';
  if (/^@[\w.-]+@[^\s@]+$/.test(s) && isHost(s.split('@')[2])) return 'account';
  if (/^@[\w.-]{2,40}$/.test(s)) return 'username';
  if (ipOf(s)) return 'ip';
  if (/^AS\s?\d{1,10}$/i.test(s)) return 'asn';
  if (/^CVE-\d{4}-\d{4,}$/i.test(s)) return 'cve';
  // before wallets: a fingerprint of 32 hex digits may start with 1 or 3, and wallets are never all hex digits
  if (HEX.test(s)) return 'hash';
  if (/^0x(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(s) || /^[^\s/@]+\.eth$/i.test(s)) return 'crypto';
  if (/^(?:bc1[a-z0-9]{25,62}|[13][1-9A-HJ-NP-Za-km-z]{25,34}|T[1-9A-HJ-NP-Za-km-z]{33}|ltc1[a-z0-9]{25,62})$/.test(s))
    return 'crypto';
  if (/^(?:IMO[\s:]*\d{7}|MMSI[\s:]*\d{9})$/i.test(s)) return 'vessel';
  if (/\d[.,]\d|[°º]|\d\s*[NSEW]\b|^geo:|\+/i.test(s) && !/^\+[\d\s().-]+$/.test(s) && parseCoords(s, { alone: true }))
    return 'place';
  if (/^\d{1,2}[C-X]\s?[A-Z]{2}(?:\s?\d{2,5}){2}$/.test(s) && parseCoords(s, { alone: true })) return 'place';
  if (isPhone(s)) return 'phone';
  if (/^(?:N[1-9]\d{0,4}[A-HJ-NP-Z]{0,2}|[A-Z]{1,2}-[A-Z0-9]{3,5})$/.test(s) && !/^N\d{1,2}$/.test(s)) return 'aircraft';
  if (TAIL.test(s)) return 'aircraft';
  // "node.js" is the name of a thing more often than that of a file
  if (FILES.test(s) && !/\s/.test(s)) return /\.(?:js|ts|jsx|tsx|css|php|asp|jsp)$/i.test(s) ? 'topic' : 'document';
  const slash = s.search(/[/?#]/);
  if (slash > 0 && !/\s/.test(s) && isHost(s.slice(0, slash).replace(/:\d+$/, '')))
    return s.length - slash > 1 ? 'url' : 'domain';
  if (isHost(s.replace(/:\d{1,5}$/, ''))) return 'domain';
  if (countryOf(s)) return 'country';
  if (isPlace(s)) return 'place';
  if (STREET.test(s)) return 'place';
  if (SHIP.test(s)) return 'vessel';
  const parts = s.split(',').map(x => x.trim());
  if (parts.length > 1) {
    const name = parts.slice();
    while (name.length > 1 && TITLE.test(name.at(-1))) name.pop();
    if (name.length < parts.length && guess(name.join(', ')) === 'person') return 'person';
    // “Smith, S.A.” is a person, and “Repsol, S.A.” a firm
    const form = isForm(parts.at(-1)) || /^S\. [AL]\.$/.test(parts.at(-1)); // “Repsol, S. A.”
    if (parts.length === 2 && surnameFirst(...parts) && (!form || areInitials(...parts))) return 'person';
    if (form && !(stateCode(parts.at(-1)) && isSomewhere(parts[0]))) return 'org';
    if (stateCode(parts.at(-1)) && !isFirm(parts[0])) return 'place';
    if (parts.length < 4 && LANDMARK.test(parts[0]) && isPlace(parts[1])) return 'place';
  } else if (/^(?:[A-Z]{1,2}-)?\d{4,6}\s+\D/.test(s) && isPlace(s.replace(/^\S+\s+/, ''))) return 'place'; // “10115 Berlin”
  if (parts.length === 2 && /\S\s+\d{1,4}\s?[a-z]?$/i.test(parts[0]) && TOWNS.has(fold(parts[1]))) return 'place';
  if (parts.length > 1 && parts.length < 4 && (TOWNS.has(fold(parts[0])) || countryOf(parts.at(-1)))) return 'place';
  if (isFirm(s)) return 'org';
  if (/^[A-Za-z0-9_.-]{3,30}$/.test(s) && /[\d_]|[a-z]\.[a-z]/.test(s) && /[a-z]/i.test(s)) return 'username';
  if (NAME.test(s)) {
    const w = s.split(/\s+/);
    // not for Bill Gates and Jack Black
    if (!(w.length === 2 && GIVEN.has(fold(w[0])) && ALSO_NAMES.has(fold(w[1]))))
      if (w.some(x => WORDS.has(x.toLowerCase()) && !GIVEN.has(fold(x)))) return 'topic';
    // in capitals only, as lists of ships have them: a person when one of the words is a name that people have
    return isNamed(s) || s !== s.toUpperCase() || !/[A-Z]/.test(s) ? 'person' : 'vessel';
  }
  if (/^\p{Lu}\p{L}+$/u.test(s) && GIVEN.has(fold(s))) return 'person';
  return /^\p{Lu}[\p{L}\p{N}&'’-]+$/u.test(s) && !WORDS.has(s.toLowerCase()) ? 'org' : 'topic';
}
/* Registrations that begin with a digit or have one in front, as in 9V-SMF, 9M-MRO, 4X-EKA and T7-ABC. */
const TAIL =
    /^(?:2|3[ABCDX]|4[KLORWX]|5[ABHNRTUVWXY]|6[OVWY]|7[OPQT]|8[PQR]|9[AGHJKLMNQSTUVY]|9XR|A[2-9]C?|C[2359]|D[246]|E[3-7]|H4|J[2-8]|P[24]|S[2579]|T[378]|V[2-8]|Z[36])-[A-Z]{3,4}$/i,
  /* What stands before the name of a ship: MV Example, HMS Victory, MSC Oscar. */
  SHIP = /^(?:M\/?V|M\/?T|M\/?Y|S\/?Y|F\/?V|MSC|CMA CGM|COSCO|HMS|HMAS|HMCS|INS|RMS|RRS|USS|USNS|USCGC)\s+\p{Lu}[\p{L}\d .'-]+$/u;
/* A house number with a street, as it is written in English, and in German, French, Spanish and Italian. */
const STREET =
  /^\d{1,5}[a-z]?(?:\s?[-–/]\s?\d{1,5}[a-z]?)?,?\s+(?:\S+\s+){1,5}?(?:street|st|road|rd|avenue|ave|av|lane|ln|drive|dr|way|square|sq|place|pl|court|ct|boulevard|blvd|highway|hwy|terrace|parkway|pkwy|row|close|crescent|quay|plaza|gardens|mews|hill|circle|embankment|broadway)\b\.?(?:\s*$|\s*,|\s+\p{Lu})|^(?:\p{L}[\p{L}.-]*\s?){0,4}(?:stra(?:ß|ss)e|str\.|platz|allee|weg|gasse|damm|ufer|laan|straat|gade|gatan)\s+\d{1,4}\s?[a-z]?(?:\s*$|\s*,)|^(?:\d{1,4}(?:\s?bis)?,?\s+)?(?:rue|avenue|boulevard|quai|place|via|viale|piazza|corso|calle|carrer|paseo|plaza|avenida|rua|praça)\s+(?:\p{L}[\p{L}'’.-]*\s*){1,6},?\s*\d{1,4}(?:\s*$|\s*,)|^\d{1,4}(?:\s?bis)?,?\s+(?:rue|avenue|boulevard|quai|place|impasse|allée)\s+\p{L}/iu;
/* Airlines by their two signs (on tickets) and three letters (on the radio): "AB123" alone could be anything. */
const TICKET = new Set(
    'AA AC AF AH AI AK AM AR AS AT AV AY AZ BA BG BI BR BT BX B6 CA CI CM CX CZ DE DL DY D8 EI EK EN ET EW EY FD FI FR FX FZ F9 GA GF GK G3 G4 G9 HA HO HU HV HX HY IB IR IX I2 JD JL JQ JU JX J2 KC KE KK KL KM KQ KU KX LA LG LH LJ LO LS LX LY ME MF MH MM MS MU NH NK NX NZ OA OD OK OS OU OZ PC PD PG PK PR PS PW PX PY QF QP QR QS QZ RJ RO RX SA SG SK SL SN SQ SU SV SY TG TK TO TP TR TS TU TW UA UK UL UP UU UX U2 VA VB VF VJ VN VS VT VY VZ WB WF WM WN WS WY W4 W6 W9 XJ XQ XY YX ZE ZH Z0 Z2 2B 3K 3U 4U 5J 5X 5Y 6E 7C 7G 8M 9C 9W'.split(
      ' ',
    ),
  ),
  RADIO = new Set(
    'AAL AAR AAY ABX ABY ACA AEA AFL AFR AIC ALK AMC AMU AMX ANA ANG ANZ ARG ASA ASL AUA AUI AVA AXM AZE AZU BAW BBC BCS BEL BHA BKP BTI CAL CAO CCA CEB CES CFC CFE CFG CHH CLX CMP CPA CQH CRK CSA CSC CSN CSZ CTM CTN CXA DAH DAL DHK DKH DLA DLH EIN EJA EJU ELY ETD ETH EVA EWG EXS EZS EZY FDB FDX FFT FIN GAF GEC GFA GIA GLO GTI GWI HAL HVN IBE IBS ICE IGO IRA ITY JAF JAI JAL JBU JJA JSA JST KAC KAL KLM KNE KQA KZR LAN LGL LOT MAS MEA MMA MSR NAX NJE NKS NOZ OAL OCN OMA PAL PGT PIA POE QFA QTR RAM RCH REU RJA ROT RPA RRR RWD RYR SAS SCO SCX SIA SJX SVA SWA SWR SXS TAM TAP TAR TCV TGW THA THY TOM TRA TSC TUI TVF TVS TWB UAE UAL UPS UZB VIR VIV VJC VLG VOZ WIF WJA WMT WUK WZZ'.split(
      ' ',
    ),
  );
/* The check digits of a bank account number: its first four signs are read last. */
const bankOf = s => {
  const x = ibanOf(s);
  return codeName(x.slice(0, 2)) ? x : '';
};
/* Where the number of the bank stands in it. */
const BANK = { AE: [4, 7], AT: [4, 9], BE: [4, 7], CH: [4, 9], DE: [4, 12], DK: [4, 8], ES: [4, 8], FI: [4, 7], FR: [4, 9], GB: [4, 8], IE: [4, 8], IT: [5, 10], LI: [4, 9], LU: [4, 7], NL: [4, 8], NO: [4, 8], PL: [4, 12], PT: [4, 8], SA: [4, 6], SE: [4, 7], TR: [4, 9] }; // prettier-ignore
const ownDigits = s => [...s.slice(0, 6)].reduce((a, d, i) => a + d * (7 - i), 0) % 10 === +s[6]; // of a ship's number
const readAs = ({ vin, as }) => `Read as ${vin}: ${as}, because a vehicle number never has the letters I, O and Q.`;
/**
 * What a number belongs to when its form or its check digits leave no doubt: { kind, label, facts, what }. Else null.
 * facts: the number under the name that the lookups know it by.
 */
export function numberOf(text) {
  const s = String(text).trim(),
    u = s.toUpperCase();
  let x;
  if ((x = /^(?:LEI[\s:]*)?([A-Z\d]{18}\d\d)$/.exec(u)) && /[A-Z]/.test(x[1]) && ownCheck(x[1]))
    return { kind: 'org', label: x[1], facts: { LEI: x[1] }, what: 'the legal entity number of a company' };
  if ((x = /^CIK[\s:#]*0*(\d{1,10})$/.exec(u)))
    return {
      kind: 'org',
      label: 'CIK ' + x[1],
      facts: { 'SEC number': x[1] },
      what: 'a company number of the US stock market office',
    };
  if ((x = /^KRS[\s:]*(\d{10})$/.exec(u)))
    return { kind: 'org', label: 'KRS ' + x[1], facts: { 'Company number': 'PL ' + x[1] }, what: 'a Polish company number' };
  if ((x = /^(?:CNPJ[\s:]*)?(\d\d)\.(\d{3})\.(\d{3})\/(\d{4})-(\d\d)$/.exec(u)))
    return {
      kind: 'org',
      label: s,
      facts: { 'Company number': 'BR ' + x.slice(1).join('') },
      what: 'a Brazilian company number',
    };
  if ((x = /^CHE[\s-]?(\d{3})\.?(\d{3})\.?(\d{3})(?:\s*(?:MWST|TVA|IVA))?$/.exec(u))) {
    const no = `CHE-${x[1]}.${x[2]}.${x[3]}`;
    return { kind: 'org', label: no, facts: { 'Company number': 'CH ' + no }, what: 'a Swiss company number' };
  }
  if ((x = bankOf(s))) {
    const at = BANK[x.slice(0, 2)];
    return {
      kind: 'bank',
      label: x.replace(/(.{4})(?=.)/g, '$1 '),
      facts: { Country: codeName(x.slice(0, 2)), ...(at && { 'Number of the bank': x.slice(...at) }) },
      what: 'a bank account number (IBAN)',
    };
  }
  // ships have numbers from five million on
  if (/^[5-9]\d{6}$/.test(s) && ownDigits(s))
    return { kind: 'vessel', label: 'IMO ' + s, facts: {}, what: 'the number of a ship' };
  if ((x = /^(\d{1,3}(?:\.\d{1,3}){3}|\[[\da-f:.]+\]):(\d{1,5})$/i.exec(s)) && ipOf(x[1].replace(/[[\]]/g, '')))
    return { kind: 'ip', label: ipOf(x[1].replace(/[[\]]/g, '')), facts: { Port: x[2] }, what: 'an internet address' };
  if (
    (x = /^([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{3,4})$/.exec(u) || /^([A-Z]{3})\s?(\d{1,4}[A-Z]{0,2})$/.exec(u)) &&
    (x[1].length === 2 ? TICKET : RADIO).has(x[1]) &&
    s === u
  )
    return { kind: 'flight', label: x[1] + x[2], facts: {}, what: 'a flight number' };
  if ((x = vinOf(s)))
    return {
      kind: 'vehicle',
      label: x.vin,
      facts: x.as ? { 'Typed as': s } : {},
      what: 'a vehicle number',
      note: x.as && readAs(x),
    };
  if ((x = plateOf(s))) return { kind: 'vehicle', label: x, facts: { Country: 'Netherlands' }, what: 'a Dutch number plate' };
  return null;
}
/** What a typed text is put on the graph as: { kind, label, facts }. kind: when the person chose it. */
export const read = (text, kind = guess(text)) => {
  const no =
    numberOf(refang(String(text))) || (kind === 'vehicle' ? numberOf((plateOf(text, true) ? 'NL ' : 'VIN ') + text) : null);
  if (no?.kind === kind) return { kind, label: no.label, facts: no.facts };
  const d = kind === 'event' && dated(text);
  return d
    ? {
        kind,
        label: d.what || String(text).trim(),
        facts: { Date: d.iso.replace('T', ' '), ...(d.until && { Until: d.until.replace('T', ' ') }) },
      }
    : { kind, label: text };
};
/* A date, alone or in front of what happened then: “5 March 2020”, “2020-03-05 Meeting in Bern”. A year alone could be anything. */
const DAY =
  /^(\d{4}-\d\d?-\d\d?(?:[T ]\d\d?:\d\d)?|\d{1,2}(?:st|nd|rd|th)?\s+[a-z]{3,9}\.?,?\s+\d{4}|[a-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{1,2}\.\d{1,2}\.\d{4}|\d{1,2}\/\d{1,2}\/\d{4})(?:\s*[:,–-]?\s+(\S.*))?$/i;
function dated(text) {
  const s = String(text).trim(),
    x = DAY.exec(s),
    d = x ? readDate(x[1]) : /^(?:[a-z]{3,9}\.?,?\s+\d{4}|\d{4}-\d\d)$/i.test(s) && readDate(s);
  if (!d) return null;
  // “10 May 2024 - 12 May 2024 Meeting in Bern”
  const more =
      x?.[2] && /^\s*(?:[–-]|to\b|until\b)/i.test(s.slice(x[1].length)) && DAY.exec(x[2].replace(/^(?:to|until)\s+/i, '')),
    end = more && readDate(more[1]);
  return end && !backwards(d, end)
    ? { iso: d.iso, until: end.iso === d.iso ? '' : end.iso, what: more[2] || '' }
    : { iso: d.iso, what: x?.[2] || '' };
}
/* Kinds that a text shows by its form alone. */
const CERTAIN = new Set('domain url ip asn email phone vehicle crypto bank cve hash flight account'.split(' '));
/**
 * What a text can be looked up as, the likeliest first: { sure, kinds, label, note, maybe }. Every search box of the app that takes more
 * than one kind of thing asks here. sure: its form leaves no doubt. note: a sentence about what was read into it. maybe: it can be
 * a vehicle number with a letter O, I or Q in it where a 0 or 1 belongs, and then { kind, label, note } for that.
 */
export function ways(text) {
  const s = refang(String(text).trim()),
    kind = guess(s),
    { label } = read(s, kind);
  if (CERTAIN.has(kind) || numberOf(s) || /^MMSI[\s:]*\d{9}$/i.test(s))
    return { sure: true, kinds: [kind], label, note: numberOf(s)?.note };
  const one = !/\s/.test(s),
    v = kind !== 'vehicle' && vinLike(s),
    maybe = v ? { kind: 'vehicle', label: v.vin, note: readAs(v) } : undefined,
    able = [...(kind === 'topic' || kind === 'event' ? [] : [kind]), 'org', one ? 'username' : 'person', 'place'].filter(k =>
      valid(k, clean(k, s)),
    );
  return { sure: false, kinds: [...new Set(maybe ? ['vehicle', ...able] : able)], label, maybe };
}
function isPhone(s) {
  if (!/^\+?[\d\s().\-/]+$/.test(s)) return false;
  const d = s.replace(/\D/g, '');
  if (/^\d{4}-\d\d-\d\d$/.test(s) || /^\d{1,2}[./]\d{1,2}[./]\d{2,4}$/.test(s)) return false; // a date
  if (s.startsWith('+') || /^00[1-9]/.test(d)) return d.length > 6 && d.length < 18;
  // ten digits in the American pattern, or a number written in groups that starts with 0
  return /^1?[2-9]\d\d[2-9]\d{6}$/.test(d) || (/^0/.test(d) && d.length > 8 && d.length < 13 && /[\s()/-]/.test(s));
}
/** Whether a text can be a thing of this kind, for lookups that need an exact form. */
export const valid = (kind, label) =>
  ({
    // the form only: endings newer than the list above must work too
    domain: () => !!ascii(label),
    ip: () => !!ipOf(label),
    email: () => /^[^\s@]+@[^\s@]+$/.test(label) && !!ascii(label.split('@')[1]),
    asn: () => /^AS\d{1,10}$/i.test(label),
    cve: () => /^CVE-\d{4}-\d{4,}$/i.test(label),
    url: () => /^https?:\/\/[^\s/]+/i.test(label),
    username: () => /^[^\s/?#@]{1,60}$/.test(label),
    phone: () => label.replace(/\D/g, '').length > 4,
    crypto: () => /^[A-Za-z0-9:]{20,120}$|^[^\s/]+\.eth$/i.test(label.trim()),
    hash: () => HEX.test(label),
    vehicle: () => /^[A-HJ-NPR-Z\d]{17}$/i.test(label) || !!plateOf(label, true),
    bank: () => !!bankOf(label) || /\d{5}/.test(label.replace(/[\s-]/g, '')),
    flight: () => /^(?:[A-Z]{3}|[A-Z]{2}|[A-Z]\d|\d[A-Z])\s?\d{1,4}[A-Z]{0,2}$/i.test(label.trim()),
  })[kind]?.() ?? !!String(label).trim();
/** What a text of this kind should look like, for messages. */
export const SAMPLE = {
  domain: 'example.org',
  ip: '8.8.8.8',
  email: 'name@example.org',
  asn: 'AS13335',
  cve: 'CVE-2024-3400',
  url: 'https://example.org/page',
  username: 'octocat',
  phone: '+44 20 7946 0000',
  crypto: 'bc1q…',
  hash: 'an MD5, SHA-1 or SHA-256 code',
  vehicle: 'the 17 characters of a VIN, such as 1HGCM82633A004352, or a Dutch number plate, such as 18-BXP-9',
  flight: 'BA117 or BAW117',
  bank: 'an IBAN such as DE89 3704 0044 0532 0130 00',
};

/** The label an item of this kind gets. */
export const clean = (k, text) => {
  let s = String(text).trim();
  if (/^(domain|url|email|ip)$/.test(k)) s = refang(s);
  switch (k) {
    case 'domain':
      return s
        .toLowerCase()
        .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
        .replace(/^[^/@]*@/, '')
        .replace(/[/?#].*$/, '')
        .replace(/:\d+$/, '')
        .replace(/^\*\./, '')
        .replace(/\.$/, '');
    case 'url':
      return s && !/^[a-z][a-z0-9+.-]*:/i.test(s.replace(/^[^/]*\.[^/]*:\d+/, '')) ? 'https://' + s : s;
    case 'ip':
      return ipOf(s) || s;
    case 'username':
      return s.replace(/^@/, '');
    case 'account':
      return /^@[\w.-]+@[^\s@]+$/.test(s) ? 'Mastodon: ' + s.slice(1) : s;
    case 'email':
      return s.replace(/^mailto:/i, '').toLowerCase();
    case 'asn':
      return s.toUpperCase().replace(/^AS\s+/, 'AS');
    case 'flight':
      return s.toUpperCase().replace(/\s+/g, '');
    case 'cve':
    case 'aircraft':
      return s.toUpperCase();
    case 'bank':
      return bankOf(s).replace(/(.{4})(?=.)/g, '$1 ') || s;
    case 'vehicle':
      return vinOf(s, true)?.vin ?? (plateOf(s, true) || s);
    default:
      return s;
  }
};
// the same legal form, written out or not
const SHORT = {
  ltd: 'limited',
  inc: 'incorporated',
  corp: 'corporation',
  co: 'company',
  pty: 'proprietary',
  assn: 'association',
  intl: 'international',
};
const PLAIN = new Map(); // what words() has worked out
/** A name as words() gives it, as it is without its apostrophe: “kings lynn” for “king s lynn”. */
export const withS = w => (w.includes(' s') ? w.replace(/(?<=\p{L}) s(?= |$)/gu, 's') : w);
/** Lower case words without accents and punctuation, one space between them. */
export const words = s => {
  // questions ask for the same words of thousands of items again and again
  let w = typeof s === 'string' ? PLAIN.get(s) : undefined;
  if (w === undefined) {
    w = fold(s)
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
    if (PLAIN.size > 3e4) PLAIN.clear();
    if (typeof s === 'string' && s.length < 200) PLAIN.set(s, w);
  }
  return w;
};
/* Legal forms written out in full, as registers often have them, and the short form that everybody uses. */
const IN_FULL = [
    ['public limited company', 'plc'],
    ['limited liability company', 'llc'],
    ['limited liability partnership', 'llp'],
    ['limited partnership', 'lp'],
    ['aktiengesellschaft', 'ag'],
    ['gesellschaft mit beschrankter haftung', 'gmbh'],
    ['kommanditgesellschaft', 'kg'],
    ['societe anonyme', 'sa'],
    ['societe par actions simplifiee', 'sas'],
    ['societe a responsabilite limitee', 'sarl'],
    ['sociedad por acciones simplificada', 'sas'],
    ['sociedad anonima cerrada', 'sac'],
    ['sociedad anonima', 'sa'],
    ['sociedade anonima', 'sa'],
    ['sociedad de responsabilidad limitada', 'srl'],
    ['sociedad limitada', 'sl'],
    ['societa per azioni', 'spa'],
    ['societa a responsabilita limitata', 'srl'],
    ['naamloze vennootschap', 'nv'],
    ['besloten vennootschap', 'bv'],
    ['aktiebolaget', 'ab'],
    ['aktiebolag', 'ab'],
    ['allmennaksjeselskap', 'asa'],
    ['aksjeselskap', 'as'],
    ['aktieselskab', 'as'],
    ['anpartsselskab', 'aps'],
    ['julkinen osakeyhtio', 'oyj'],
    ['osakeyhtio', 'oy'],
    ['spolecnost s rucenim omezenym', 'sro'],
    ['spolocnost s rucenim obmedzenym', 'sro'],
    ['spol s r o', 'sro'],
    ['spol s ro', 'sro'],
    ['s r o', 'sro'],
    ['akciova spolecnost', 'as'],
    ['akciova spolocnost', 'as'],
    // ł keeps its stroke when accents are taken off
    ['sp[oó][lł]ka akcyjna', 'sa'],
    ['sp[oó][lł]ka z ograniczon[aą] odpowiedzialno[sś]ci[aą]', 'spzoo'],
    ['sp z o ?o', 'spzoo'],
    ['korlatolt felelossegu tarsasag', 'kft'],
    ['nyilvanosan mukodo reszvenytarsasag', 'nyrt'],
    ['zartkoruen mukodo reszvenytarsasag', 'zrt'],
    ['anonim sirketi', 'as'],
    ['kabushiki kaisha', 'kk'],
    ['private limited', 'pvt ltd'],
    ['national association', 'na'],
    ['pte limited', 'pte ltd'],
    ['sendirian berhad', 'sdn bhd'],
    ['berhad', 'bhd'],
  ].map(([long, short]) => [new RegExp(`(?<![\\p{L}\\p{N}])${long}(?![\\p{L}\\p{N}])`, 'gu'), short]),
  ANY_FULL = new RegExp(IN_FULL.map(([r]) => r.source).join('|'), 'u');
/** The words of a company name, with "S.A.", "S. A." and "Sociedad Anónima" all as one word: sa. */
const joined = s => {
  const w = words(String(s).replace(/\b(\p{L})\.(?=\p{L}\b)/gu, '$1')).replace(
    /(?<=\S)(?: \p{L}){2,4}$/u,
    x => ' ' + x.replace(/ /g, ''),
  );
  return ANY_FULL.test(w) ? IN_FULL.reduce((x, [long, short]) => x.replace(long, short), w) : w;
};
const LEGAL =
  /\b(inc|incorporated|llc|llp|ltd|limited|corp|corporation|company|co|gmbh|ag|plc|sa|bv|nv|ab|as|asa|oy|oyj|se|kg|spa|srl|sarl|pty|proprietary|lp|the)\b/g;
/* How registers write the forms that people shorten. */
const SPELLED = {
  ag: ['Aktiengesellschaft'],
  sa: ['Société Anonyme', 'Sociedad Anónima'],
  plc: ['Public Limited Company'],
  spa: ['Società per Azioni'],
  nv: ['Naamloze Vennootschap'],
  bv: ['Besloten Vennootschap'],
  ab: ['Aktiebolag'],
  oyj: ['Julkinen Osakeyhtiö'],
  sro: ['spol. s r.o.', 's.r.o.'],
  na: ['National Association'],
  kk: ['Kabushiki Kaisha'],
  gmbh: ['Gesellschaft mit beschränkter Haftung'],
};
/** The ways a register may write the legal form at the end of a company name: "Siemens AG" -> ["Aktiengesellschaft"]. */
export const inFull = s => SPELLED[/\S+$/.exec(joined(s))?.[0]] || [];
// these mean something else in the middle of a name, so they only count at the end, or in front in some countries
const LAST =
    /(?: (?:sro|aps|ehf|hf|sas|sac|sl|slu|sca|snc|scs|srl|ltda|na|kk|pte|pvt|private|bhd|sdn|tbk|kft|zrt|nyrt|rt|doo|dd|eood|ood|uab|sia|ou|spzoo|wll|qsc|pjsc|jsc|psc|cv|sab|sapi|mbh|ohg|ug|ev|eg|kgaa))+$/,
  FIRST = /^(?:pt|uab|sia|ooo|oao|pao|zao|ao|ab|as) (?=\S)/;
/** A company name without its legal form. */
export const bare = s => {
  let w = joined(s)
    .replace(/株式会社|有限会社|合同会社|股份有限公司|有限公司|주식회사/gu, ' ')
    .replace(LEGAL, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const cut of [LAST, FIRST]) w = w.replace(cut, '').trim() || w;
  return w || words(s);
};
/** Two labels of one kind mean the same thing when this text is equal. */
export function keyOf(kind, label) {
  const s = clean(kind, label);
  switch (kind) {
    case 'domain':
      return (ascii(s) || s).replace(/^www\./, '');
    case 'url':
      try {
        const u = new URL(s);
        for (const k of [...u.searchParams.keys()])
          if (/^(utm_\w+|fbclid|gclid|mc_cid|mc_eid|igshid)$/i.test(k)) u.searchParams.delete(k);
        // capitals matter in the part after the name: two video links may differ in nothing else
        return u.host.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + u.search + u.hash;
      } catch {
        return s;
      }
    case 'phone':
      return s.replace(/\D/g, '').replace(/^00/, '') || s;
    case 'crypto':
      return /^(0x|bc1|ltc1)|\.eth$/i.test(s) ? s.toLowerCase() : s;
    case 'vessel':
      return s.replace(/^(imo|mmsi)[\s:]*/i, '$1 ').toLowerCase();
    case 'org':
      return (
        joined(s)
          .split(' ')
          .map(w => SHORT[w] || w)
          .join(' ') || s
      );
    case 'country':
      // “Türkiye” in an older case is the Turkey of today's look-ups
      return words(landLabel(s)) || s;
    case 'person':
    case 'place':
    case 'topic':
      // positions differ by their minus signs and decimals, which words() would drop
      return (/\d/.test(s) && parseCoords(s, { alone: true })?.join()) || words(s) || s;
    default:
      return s.toLowerCase();
  }
}

/* ---- one thing or two ----
   A name alone does not say that two things are the same. Their numbers, years of life, positions and dates do. */
/** Details that belong to one thing only: equal ones make two items the same, whatever they are called. */
const NUMBERS =
  /^(LEI|Company number|Wikidata number|SEC number|ORCID|LittleSis number|FDIC number|IMO|IMO number|MMSI|MMSI number|Registration number|Record number|Registration|Tail number|Number plate|VIN|Serial number|EIN|SIREN|KRS|OGRN|CNPJ|KvK|CVR|ABN|ACN|UEN|HR[AB])$/i;
const ALIKE = {
  imo: 'imo number',
  'mmsi number': 'mmsi',
  registration: 'registration number',
  'tail number': 'registration number',
}; // two names for one number
/** Numbers of firms. A person, a building or a ship has none in such a register: it is that of its owner or employer. */
export const OF_FIRMS = /^(LEI|Company number|SEC number|FDIC number|EIN|SIREN|KRS|OGRN|CNPJ|KvK|CVR|ABN|ACN|UEN|HR[AB])$/i;
/* What stands where a number is not known: “n/a”, “unknown”, “pending”, “applied for in 2024”, “see note 3”, “0”, “XXXXX”. */
const UNKNOWN =
    /(?<![\p{L}\d])(?:unknown|pending|applied|various|multiple|several|missing|exempt|redacted|withheld|confidential|unregistered|foreign|same as|see (?:note|above|below|file|row|page)|not (?:known|given|available|applicable|registered|found|yet|stated|provided|disclosed|assigned)|unbekannt|beantragt|siehe|inconnue?|en cours|desconocid[oa]|pendiente|sconosciut[oa]|onbekend|okänt|ukendt|ukjent|nieznany|tuntematon|desconhecid[oa]|неизвестно|невідомо|lost|obscured|covered|removed|unk|ukn)(?![\p{L}\d])/iu,
  NONE =
    /^(?:n\W?a|nil|not|none|null|nan|no|same|ditto|tb[acd]|keine?[rs]?|ohne|fehlt|entfällt|aucune?|néant|ningun[oa]|sin|nessun[oa]?|geen|saknas|ingen|brak|não|sem|нет|x*)$/iu,
  // plates and the numbers that makers give can be letters alone
  LETTERS_TOO = /^(number plate|serial number|vin|registration|registration number|tail number)$/i;
/** Whether what stands under the name of a number is one. */
const isNo = (k, v) => {
  const digits = v.replace(/\D/g, '');
  // letters alone are a plate in capitals, as on the car: “BADGER”, but not “not visible” or “sin placa”
  if (!digits)
    return (
      LETTERS_TOO.test(k) &&
      /\p{Lu}/u.test(v) &&
      v === v.toUpperCase() &&
      !NONE.test(v.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')) &&
      !UNKNOWN.test(v)
    );
  if (
    /^0+$/.test(digits) &&
    !/\p{L}{2}/u.test(v.replace(/^\W*(?:imo|mmsi|hr[ab]|krs|siren|ein|ogrn|cnpj|kvk|cvr|abn|acn|uen|no|nr)\b/i, ''))
  )
    return false;
  // “pending since 12.05.2024” has a date and no number
  const longest = Math.max(...v.match(/\d+/g).map(x => x.length));
  return (
    !((digits.length < 5 || (longest < 5 && /(?<!\d)(?:19|20)\d\d(?!\d)/.test(v))) && UNKNOWN.test(v)) &&
    !(OF_FIRMS.test(k) && /^(\d)\1{4,}$/.test(digits) && !/\p{L}/u.test(v))
  );
};
/** What stands where a number belongs and is none, without the words that only say that it is not known: “Polish plates”. */
const wordsFor = (k, v) => {
  const t = String(v ?? '').trim();
  return numberKey(k) &&
    /[\p{L}\p{N}]/u.test(t) &&
    !tidyNo(numberKey(k), t) &&
    !NONE.test(t) &&
    /[\p{L}\p{N}]/u.test(t.replace(UNKNOWN, ''))
    ? t
    : '';
};
/** The same of all details: [[name, text]]. */
export const insteadOf = facts => Object.entries(facts || {}).filter(([k, v]) => wordsFor(k, v));
/** What the details say of a number that they do not give: '' when nothing, “?” when that it is not known, or else the words. */
export const unnumbered = facts => {
  for (const k in facts || {}) if (numberKey(k) && /[\p{L}\p{N}]/u.test(facts[k])) return words(wordsFor(k, facts[k])) || '?';
  return '';
};
const tidyNo = (k, v) =>
  /^orcid$/i.test(k)
    ? /(\d{4}-){3}\d{3}[\dX]/i.exec(v)?.[0].toUpperCase() || ''
    : !isNo(k, String(v))
      ? ''
      : String(v)
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]/gu, '')
          .replace(/^(imo|mmsi|hr[ab]|krs|siren|ein|ogrn|cnpj|kvk|cvr|abn|acn|uen)(?=\d+b?$)/, '')
          .replace(/^(\d+)b$/, (x, n) => (/^hr/i.test(k) ? n : x)) // “HRB 12345 B” is in Berlin
          .replace(/^0+(?=\d+$)/, ''); // 0000320193 and 320193 are one number
// a second source’s answer stands under “Born (its name)”
export const plainKey = k => k.replace(/ \(.*\)$/, '');
// “Malta” under “Registration” is no number, but G-ABCD is one
const REGISTERED = /^(registration|tail)/i,
  MARKED = /\d|^\s*[a-z]{1,2}-[a-z]{3,4}\s*$/i,
  // the serial number beside a person or a company is that of a row, a payment or a paper
  // and a registration beside a person that of a car, or for an event
  NOT_THEIRS = { person: /^(serial|registration$)/i, org: /^serial/i };
const numberKeys = new Map(), // the name of a detail -> that of the number it is, or ''
  numberKey = k => {
    let p = numberKeys.get(k);
    if (p === undefined) {
      p = plainKey(k);
      if (!NUMBERS.test(p)) p = '';
      if (numberKeys.size > 5000) numberKeys.clear();
      numberKeys.set(k, p);
    }
    return p;
  };
/** The numbers of an item as ["LEI", value] pairs. kind: what the item is, if that is known. */
export const numbersOf = (facts, kind = '') => {
  const out = [];
  // a list can have thousands of things of one name, and each of them is held against all the others
  for (const k in facts) {
    const p = numberKey(k);
    if (!p || (REGISTERED.test(p) && !MARKED.test(facts[k])) || NOT_THEIRS[kind]?.test(p) || (kind && kind !== 'org' && OF_FIRMS.test(p))) continue; // prettier-ignore
    const n = tidyNo(p, facts[k]);
    if (n) out.push([ALIKE[p.toLowerCase()] || p.toLowerCase(), n]);
  }
  return out;
};
const valuesOf = (facts, name) =>
  Object.entries(facts || {})
    .filter(([k]) => plainKey(k) === name)
    // “05/02/1961” is in May or in February, but in any case in 1961
    .map(([, v]) => dateIn(v)?.from.iso.slice(0, 10) || /(?<!\d)(?:1[5-9]|20)\d\d(?!\d)/.exec(v)?.[0])
    .filter(Boolean);
// “1961” and “1961-05-02” may be one birthday
const fits = (a, b) => {
  const n = Math.min(a.length, b.length);
  return a.slice(0, n) === b.slice(0, n);
};
const PLACED = /^(place|event|topic|org|document|note)$/;
/** Whether something that both say makes them one: an equal number, or the same birthday. */
export function agree(a, b) {
  const own = new Set(numbersOf(a.facts, a.kind).map(x => x.join('|')));
  if (own.size && numbersOf(b.facts, b.kind).some(x => own.has(x.join('|')))) return true;
  return a.kind === 'person' && valuesOf(a.facts, 'Born').some(x => valuesOf(b.facts, 'Born').some(y => fits(x, y)));
}
/**
 * What makes two things of one name different, in words such as “born 1961 and 1984”, or ''. a, b: { kind, facts, lat, lon }.
 * far: from how many km on two positions are two places. part: a day and an hour of that day are no difference. where: spotOf() of
 * spots.js, for what comes from a list: there the words under Town or Address tell two places apart. Two sources write one address in
 * too many ways for that.
 */
export function differ(a, b, { far = 1, part = false, where } = {}) {
  if (agree(a, b)) return '';
  if (a.kind === 'person')
    for (const [k, w] of [
      ['Born', 'born'],
      ['Died', 'died'],
    ]) {
      const [x, y] = [valuesOf(a.facts, k), valuesOf(b.facts, k)];
      if (x.length && y.length && !x.some(p => y.some(q => fits(p, q)))) {
        const n = x[0].slice(0, 4) === y[0].slice(0, 4) ? 10 : 4; // the years say it, unless it is the same year
        return `${w} ${x[0].slice(0, n)} and ${y[0].slice(0, n)}`;
      }
    }
  const no = new Map(numbersOf(a.facts, a.kind));
  for (const [k, v] of numbersOf(b.facts, b.kind))
    if (no.has(k) && no.get(k) !== v)
      return `different ${k === 'lei' ? 'LEI' : k.replace(/^(imo|mmsi|sec|fdic|orcid|vin)\b/, x => x.toUpperCase())}`;
  if (a.kind === 'event') {
    const [x, y] = [dayOf(a.facts), dayOf(b.facts)];
    if (x && y && x !== y && !(part && fits(x, y))) return `${x.replace('T', ' ')} and ${y.replace('T', ' ')}`;
  }
  if (PLACED.test(a.kind) && a.lat != null && b.lat != null) {
    const d = km(+a.lat, +a.lon, +b.lat, +b.lon);
    if (d > far) return `${dist(d)} apart`;
  } else if (where) {
    const l = where(a, b);
    if (Array.isArray(l)) return `${l[0]} and ${l[1]}`.slice(0, 120);
  }
  return '';
}
/** The day, or day and time, of an event. */
const dayOf = facts => {
  const s = String(facts?.Date || '');
  return s && ((/^\d{4}-/.test(s) ? readDate(s) : dateIn(s)?.from)?.iso || s);
};
/** True when two words differ by at most one letter. */
export function oneOff(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
/** The name that a detail is kept under. “constructor” and a few others mean something to JavaScript, and get another spelling. */
export const detailKey = k => {
  if (!(k in {})) return k;
  const x = k.replace(/_/g, '');
  return x[0].toUpperCase() + x.slice(1);
};
/** Whether a detail says anything. false is left over from a “this && that” for things that the detail is not meant for. */
export const given = v => v != null && v !== '' && v !== false;
export const pairKey = (a, b) => [a, b].sort().join('|');
/** Items that may be one and the same, as [a, b, why]. apart: pairs the person has already said are different. */
export function doubles(nodes, apart = []) {
  const seen = new Set(apart),
    out = [],
    put = (a, b, why) => {
      const k = pairKey(a.id, b.id);
      if (a === b || seen.has(k)) return;
      // what is known to be two things is no double, however alike the names are
      if (a.kind === b.kind && differ(a, b, { far: 50, part: true })) return;
      seen.add(k);
      out.push([a, b, why]);
    },
    group = (list, key, why) => {
      const m = new Map();
      for (const n of list) {
        const k = key(n);
        if (!k) continue;
        const l = m.get(k) || m.set(k, []).get(k);
        // of many that share one name each is only held against the first ones
        for (const o of l.slice(0, 20)) put(o, n, why);
        l.push(n);
      }
    },
    of = k => nodes.filter(n => n.kind === k);
  // the surest reason first, because each pair is listed once
  for (const k of ['org', 'person', 'place', 'event', 'topic', 'vessel']) {
    const m = new Map();
    for (const n of of(k))
      for (const [t, v] of numbersOf(n.facts)) {
        const l = m.get(t + v) || m.set(t + v, []).get(t + v);
        for (const o of l) put(o, n, `Same ${t.replace(/^(lei|imo|mmsi|sec|fdic|orcid)\b/, x => x.toUpperCase())}`);
        l.push(n);
      }
  }
  for (const k of ['person', 'org', 'place', 'event', 'topic', 'vessel']) group(of(k), n => keyOf(k, n.label), 'Same name');
  group(of('org'), n => bare(n.label), 'Same name apart from the legal form');
  group(of('person'), n => words(n.label).split(' ').sort().join(' '), 'Same words in another order');
  group(
    of('person'),
    n => {
      const w = words(n.label).split(' ');
      return w.length > 1 && w[0] + ' ' + w.at(-1);
    },
    'Same first and last name',
  );
  group(of('username'), n => n.label.toLowerCase().replace(/[._-]/g, ''), 'Same apart from dots and dashes');
  group(of('place'), n => n.lat == null && words(n.label.split(',')[0]), 'Same first part');
  group(
    nodes.filter(n => /^(org|person|topic)$/.test(n.kind)),
    n => words(n.label),
    'Same name, different kind',
  );
  // “Fund 1” and “Fund 2” are not a slip of the finger
  const digits = s => s.replace(/\D/g, '');
  // a single typing slip: only names that start or end alike are compared, to stay quick on large graphs
  for (const k of ['org', 'person'])
    for (const cut of [s => s.slice(0, 4), s => s.slice(-4)]) {
      const m = new Map();
      for (const n of of(k)) {
        const w = words(n.label);
        if (w.length < 8) continue;
        const l = m.get(cut(w)) || m.set(cut(w), []).get(cut(w));
        for (const [v, o] of l.slice(-60)) if (v !== w && digits(v) === digits(w) && oneOff(v, w)) put(o, n, 'One letter apart');
        l.push([w, n]);
      }
    }
  return out;
}
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '),
  // nothing may be left over behind a date: it would be lost without a word
  HOUR = String.raw`(?:,?\s+(?:at\s+)?(\d\d?:\d\d)(?::\d\d(?:\.\d+)?)?\s?(?:Z|UTC|GMT)?)?\.?$`,
  WRITTEN = [
    new RegExp(String.raw`^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(\d{4})` + HOUR, 'i'),
    new RegExp(String.raw`^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})` + HOUR, 'i'),
  ];
/**
 * Reads a date, also when only the year or the month is known. at: its first moment (UTC), iso: 2020, 2020-03, 2020-03-05 or
 * 2020-03-05T14:30. zone: true when the text says that its time is UTC or how far from it, so that at is the very moment.
 */
export function readDate(text) {
  const s = String(text ?? '').trim();
  let y,
    m,
    d,
    t = '',
    x = /^(\d{4})(?:-(\d\d?)(?:-(\d\d?)(?:[T ](\d\d?:\d\d)(?::\d\d(?:\.\d+)?)?\s?(Z|UTC|[+-]\d\d:?\d\d)?)?)?)?$/i.exec(s);
  if (x) {
    [, y, m, d, t = ''] = x;
    if (/[+-]\d/.test(x[5] || '')) {
      const at = Date.parse(s.replace(' ', 'T'));
      return Number.isFinite(at) ? { at, iso: new Date(at).toISOString().slice(0, 16), zone: true } : null;
    }
  } else if ((x = WRITTEN[0].exec(s))) [, d, m, y, t = ''] = x;
  else if ((x = WRITTEN[1].exec(s))) [, m, d, y, t = ''] = x;
  else if ((x = /^([a-z]{3,9})\.?,?\s+(\d{4})$/i.exec(s))) [, m, y] = x;
  else if ((x = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s))) [, d, m, y] = x;
  else if ((x = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)) && (+x[1] > 12 || +x[2] > 12))
    // with both numbers up to 12 nobody can tell day and month apart, so that is left alone
    [d, m, y] = +x[1] > 12 ? [x[1], x[2], x[3]] : [x[2], x[1], x[3]];
  else return null;
  if (m && !/^\d+$/.test(m)) m = MONTHS.indexOf(m.slice(0, 3).toLowerCase()) + 1 || 'x';
  const two = n => String(n).padStart(2, '0'),
    iso = [y, m && two(m), d && two(d)].filter(Boolean).join('-') + (t ? 'T' + t.padStart(5, '0') : ''),
    at = Date.parse(
      (m ? (d ? iso.slice(0, 10) : iso + '-01') : y + '-01-01') + 'T' + (t ? t.padStart(5, '0') : '00:00') + ':00Z',
    );
  if (!Number.isFinite(at) || (d && new Date(at).getUTCDate() !== +d)) return null;
  return t && /\d\s?(?:Z|UTC|GMT)$/i.test(s) ? { at, iso, zone: true } : { at, iso };
}
/**
 * Reads a date, or a time from one date to another, such as “10 May 2024 - 12 May 2024”, “10 to 12 May 2024” or “2019-2021”:
 * { from, to }, each as readDate() gives it. to is only there with an end. null when it is neither.
 */
export function readSpan(text) {
  const s = String(text ?? '')
      .trim()
      .replace(/^from\s+/i, ''),
    one = readDate(s);
  if (one) return { from: one };
  for (const x of s.matchAll(/\s*[–—-]\s*|\s+(?:to|until|till)\s+|\//gi)) {
    let a = s.slice(0, x.index),
      b = s.slice(x.index + x[0].length);
    if (!a || !b) continue;
    // what both dates have in common is often written once
    if (/^\d{1,2},? \d{4}$/.test(b) && /^[a-z]{3,9}\.? \d/i.test(a)) b = a.split(' ')[0] + ' ' + b;
    const year = /\b\d{4}$/.exec(b)?.[0],
      from =
        readDate(a) || (year && (readDate(`${a} ${year}`) || readDate(a + b.replace(/^\d{1,2}(?:st|nd|rd|th|\.)?/, '')))) || null,
      to = readDate(from?.iso.length > 10 && /^\d\d?:\d\d$/.test(b) ? `${from.iso.slice(0, 10)} ${b}` : b);
    if (from && to) return { from, to };
  }
  return null;
}
/** Whether a time ends before it begins. “2020-03-05 until 2020” is fine: the year is not over on that day. */
export const backwards = (from, to) => {
  const n = Math.min(from.iso.length, to.iso.length);
  return to.iso.slice(0, n) < from.iso.slice(0, n);
};
const START =
  /^(?:\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d)?|\d{1,2}(?:st|nd|rd|th)? \p{L}{3,9}\.?,? \d{4}(?:,? \d\d:\d\d)?|\p{L}{3,9}\.? \d{1,2}(?:st|nd|rd|th)?,? \d{4})(?!\d)/u;
/** The same for the texts of sources, which may say more behind the date, as in “5 May 1961 (age 63)”. */
export function dateIn(text) {
  const s = String(text ?? '')
      .trim()
      .replace(/^Sept |(?<= )Sept /, 'Sep '),
    m = START.exec(s);
  return readSpan(s) || (m && readDate(m[0]) ? { from: readDate(m[0]) } : null);
}
/** A date as people write it: “31 Aug 1995”, “Aug 1995”, “1995” or “31 Aug 1995, 02:00”. iso: as readDate() gives it. */
export function inWords(iso) {
  const [, y, m, d, t] = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?(?:[T ](\d\d:\d\d))?/.exec(iso) || [];
  if (!y) return String(iso);
  const name = m && MONTHS[m - 1];
  return [d && +d, name && name[0].toUpperCase() + name.slice(1), y].filter(Boolean).join(' ') + (t ? `, ${t}` : '');
}
const LAND = /^(?:registered in|country|flag|jurisdiction|nationality|citizenship|incorporated in)(?: \(.*\))?$/i,
  // sources write these days and moments the way computers do
  MOMENT = /^\d{4}-\d\d(?:-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?\s?(?:Z|UTC|[+-]\d\d:?\d\d)?)?)?$/;
/** Two letters that a source gave for a country, as its name: “Registered in: CH” is Switzerland and “US-DE” is Delaware. */
export function landInWords(key, value) {
  if (!LAND.test(key) || !/^[A-Z]{2}(?:-[A-Z\d]{2,3})?(?:, [A-Z]{2}(?:-[A-Z\d]{2,3})?)*$/.test(value)) return value;
  return value
    .split(', ')
    .map(x => {
      const [cc, part] = x.split('-'),
        land = codeName(cc);
      return !land || (part && part === cc) || !part
        ? land || x
        : cc === 'US' && STATES[part]
          ? `${STATES[part]}, ${land}`
          : `${land} (${x})`;
    })
    .join(', ');
}
/** A detail as it is written for a reader: a date in words, and a country by its name. */
export function plainly(key, value) {
  const s = String(value).trim(),
    d = MOMENT.test(s) && readDate(s);
  if (!d) return landInWords(key, value);
  // midnight on the dot is how sources write a day without a time
  const iso = d.iso.replace(/T00:00$/, '');
  return inWords(iso) + (d.zone && iso.length > 10 ? ' UTC' : '');
}
/** The same date on the viewer's own clock, where the text says which clock it is from: { at, iso }. Others stay as they are. */
export function onOwnClock(d) {
  if (!d?.zone) return d;
  const at = d.at - new Date(d.at).getTimezoneOffset() * 60e3;
  return { at, iso: new Date(at).toISOString().slice(0, 16) };
}
/**
 * The time of something as an item keeps it: 2026-12-31 or 2026-12-31 10:05 UTC. at: a Date, a number of milliseconds or a text.
 * Midnight on the dot is how sources write a day without a time. '' when it cannot be read.
 */
export function dateText(at) {
  if (at == null || at === '') return '';
  const d = typeof at === 'number' || at instanceof Date ? new Date(at) : null;
  if (d && !Number.isFinite(+d)) return '';
  const iso = d ? d.toISOString().slice(0, 16) : readDate(at)?.iso;
  if (!iso) return '';
  // ten seconds past midnight is a time of day
  return iso.length < 16 || (iso.endsWith('T00:00') && !(d && +d % 864e5)) ? iso.slice(0, 10) : iso.replace('T', ' ') + ' UTC';
}
