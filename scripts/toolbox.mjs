// Picks what the tool directory shows out of the OSINT Framework, https://github.com/lockfale/OSINT-Framework (MIT).
//
// Left out on purpose: whatever looks up private people (addresses, faces, phones, dates, criminal pasts), leaked passwords,
// cameras that were never meant to be public, tracking links, made-up identities and lists for guessing passwords.
const FOLDERS =
    /^(People Search Engines|Dating|Telephone Numbers|IP Loggers|Persona Creation|Default Passwords|Birth Records|US Voter Records|Breach Data|Data Leaks|Webcams|Wordlist|TOR Directories|Signal \/ Phone Lookup|WhatsApp)$/i,
  PATHS = /^Dark Web\/General Info/i,
  WORDS =
    /\bface(s|check)? (id|search|recognition)\b|facial recogni|people.?(search|finder)|reverse.?(phone|face)|background check|fake (us )?identit|\bnsfw\b|sex offender|mugshot|\binmate|(license|licence|number) plate|leaked (password|credential)/i,
  /* looked for only in what a tool says it does, not in what it may be good for */
  PRIVATE =
    /\b(tele)?phone (number|lookup|recon)|, phone\b|phone\/email|stealer log|password.?reset|personal email address|associated social media profiles|google accounts using email|read receipt|ambiguous entry/i,
  SITES =
    /(^|\.)(facecheck\.id|pimeyes\.com|lenso\.ai|surfface\.com|faceseek\.online|thatsthem\.com|lullar\.com|breach\.vip|mugshots\.com|familywatchdog\.us|nsopw\.gov|blackbookonline\.info|bop\.gov|findbyplate\.com|finnik\.nl|truecaller\.com|osint\.industries|melissa\.com|neighbor\.report|insecam\.org|gotinder\.com|databases\.today|dehashed\.com)$/i;
/* Some entries say nothing about themselves. What they are, for those that are worth keeping; the others are left out. */
const ABOUT = {
  'emailable.com': 'Checks whether an email address can receive mail.',
  'hachoir.readthedocs.io':
    'Python program that reads what is hidden in the parts of a file: pictures, videos, sound, archives and more.',
  'c2paviewer.com': 'Shows the signed record of origin (C2PA) that some cameras and programs write into a picture.',
  'metadata2go.com': 'Shows the details stored in a picture, video or document that is uploaded.',
  'getghiro.org': 'Program for your own server that checks many pictures at once for their details and signs of changes.',
  '29a.ch/photo-forensics':
    'Checks a picture for signs of changes: copied parts, error levels, noise and stored details. The picture stays in your browser.',
  'i2ocr.com': 'Reads the text out of a picture, in more than 100 languages.',
  'newocr.com': 'Reads the text out of pictures and PDF files, in many languages.',
  'onlineocr.net': 'Turns scans and pictures of text into Word, Excel or plain text.',
  'google.com/videohp': 'Google’s search for videos on all sites.',
  'bing.com/videos': 'Microsoft’s search for videos on all sites.',
  'archive.org/details/movies': 'Films, television news and home videos kept by the Internet Archive.',
  'dogpile.com': 'Puts the results of several search engines together.',
  'youtube.github.io/geo-search-tool': 'Finds YouTube videos by where they were filmed.',
  'github.com/jvt038/metatube': 'Program for your own computer that keeps YouTube videos together with their details.',
  'video.search.yahoo.com': 'Yahoo’s search for videos on all sites.',
  'mattw.io/youtube-geofind': 'Finds YouTube videos by place, time and subject, and shows them on a map.',
  'labnol.org/internet/print-youtube-video/28217': 'How to print the small preview pictures of a YouTube video on one page.',
  'chrome.google.com/webstore/detail/frame-by-frame-for-youtub/elkadbdicdciddfkdpmaolomehalghio':
    'Addition for Chrome that moves through a YouTube video picture by picture.',
  'tubechop.com': 'Cuts one scene out of a YouTube video and gives a link to it.',
  'tools.digitalmethods.net/netvizz/youtube':
    'Lists of videos, channels and comments of YouTube as tables, made for research by the University of Amsterdam.',
  'google.com/?q=site:docs.google.com': 'A Google search for public Google Docs.',
  'google.com/?q=site:drive.google.com': 'A Google search for public files on Google Drive.',
  'google.com/?q=site:dl.dropbox.com': 'A Google search for public files on Dropbox.',
  'google.com/search?q=site:s3.amazonaws.com': 'A Google search for public files in Amazon’s storage.',
  'google.com/search?safe=off&q=site:onedrive.live.com': 'A Google search for public files on OneDrive.',
  'google.com/search?q=site:cryptome.org': 'A Google search of Cryptome, an archive of released and leaked government papers.',
  'scribd.com': 'Library of documents and books that people have uploaded.',
  'search.wikileaks.org/advanced': 'Searches everything WikiLeaks has published.',
  'search.wikileaks.org/plusd': 'Searches the diplomatic cables of the United States that were released or leaked.',
  'github.com/needmorecowbell/sniff-paste':
    'Program that collects public pastes from Pastebin and looks for addresses and other marks in them.',
  'myfonts.com/pages/whatthefont': 'Names the font in a picture of some text.',
  'fontsquirrel.com/matcherator': 'Names the font in a picture, and finds free ones that look like it.',
  'identifont.com': 'Finds the name of a font by questions about its letters.',
  'opensyllabus.org': 'Which books and papers are read in university courses, from millions of course plans.',
  'thescipub.com': 'Open scientific journals of one publisher.',
  'arxiv.org': 'Open archive of scientific papers, often before they are reviewed: physics, mathematics, computing and more.',
  'news.google.com/news/advanced_news_search': 'Google’s search for news.',
  'flipboard.com': 'News and articles sorted by subject like a magazine.',
  'newspaperarchive.com': 'Scanned newspapers from the 17th century until today.',
  'pressreader.com': 'Today’s newspapers and magazines from many countries, as they were printed.',
  'newspapermap.com': 'Newspapers of the world on a map, with translation.',
  'allyoucanread.com': 'Newspapers and magazines sorted by country.',
  'wn.com': 'News from many sources, sorted by country and subject.',
  'newsnow.co.uk': 'Headlines of thousands of news sites, a few minutes old.',
  'inshorts.com': 'News from India, each in 60 words.',
  'searchenginecolossus.com': 'Search engines of every country.',
  'zenodo.org': 'Open archive of research papers, data and programs, run by CERN.',
  'bishopfox.com/resources': 'Papers and tools of a security firm, among them SearchDiggity for searches with Google and Bing.',
  'google.com/alerts': 'Sends a mail when Google finds something new for your words.',
  'cse.google.com': 'Makes a Google search of only the sites you choose.',
  'vulert.com/vuln-db': 'Known weaknesses in open source software.',
  'nvd.nist.gov': 'The United States’ list of known weaknesses in software, with how serious each is.',
  'osv.dev': 'Open list of weaknesses in open source software, run by Google.',
  'cvedetails.com': 'Known weaknesses sorted by maker, product and year.',
  'cve.org': 'The official list that gives every known weakness its CVE number.',
  'owasp.org': 'Free guides to the safety of websites and programs, by a foundation.',
  'secuniaresearch.flexerasoftware.com': 'Weaknesses that were found by Secunia Research.',
  'cyber.gov.au': 'Warnings and advice of the Australian government about attacks.',
  'cyber.gc.ca': 'Warnings and advice of the Canadian government about attacks.',
  'exploit-db.com': 'Archive of published ways to use a weakness, kept for testers.',
  'packetstormsecurity.com': 'Security news, warnings and tools since 1998.',
};
const bareUrl = u => u.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[/#?]+$/, ''); // prettier-ignore
/* The most exact entry of the list that the address begins with. */
const about = url => {
  const u = bareUrl(url),
    k = Object.keys(ABOUT).filter(k => u.startsWith(k)).sort((a, b) => b.length - a.length)[0]; // prettier-ignore
  return k && ABOUT[k];
};
/** What to know before using a tool. The page reads these by their place in the number. */
export const MARKS = { account: 1, paid: 2, partly: 4, install: 8, edit: 16, shaky: 32, seen: 64, silent: 128 };
export const wanted = (path, n) => {
  let host;
  try {
    const u = new URL(n.url);
    if (!/^https?:$/.test(u.protocol)) return false; // some are little programs in place of an address
    if (/\/login\/identify/.test(u.pathname)) return false; // finds an account by a person's phone or mail address
    host = u.hostname;
  } catch {
    return false;
  }
  return !(
    /^(down|defunct)$/i.test(n.status || '') ||
    n.deprecated ||
    n.invitationOnly ||
    path.some(p => FOLDERS.test(p)) ||
    PATHS.test(path.join('/')) ||
    SITES.test(host) ||
    PRIVATE.test(`${n.name} ${n.description || ''}`) ||
    WORDS.test(`${n.name} ${n.description || ''} ${n.bestFor || ''} ${n.output || ''}`)
  );
};
/**
 * { groups, rows: [[name, address, text, group, subgroup, marks, also]] }. A tool that stands under several subjects is one row;
 * also: [[group, subgroup], ...] are the others. What nobody describes is left out.
 */
export function toolbox(tree) {
  const all = [],
    walk = (n, path) => (n.children ? n.children.forEach(c => walk(c, [...path, n.name])) : all.push([path.slice(1), n]));
  walk(tree, []);
  const keep = all.filter(([path, n]) => path.length && wanted(path, n)),
    groups = [...new Set(keep.map(([path]) => path[0]))],
    once = new Map(),
    rows = [];
  for (const [path, n] of keep) {
    const sub = path.slice(1).join(', '),
      id = bareUrl(n.url),
      say = (n.description || about(n.url) || '').trim().replace(/\s+/g, ' '),
      had = once.get(id),
      here = [groups.indexOf(path[0]), sub];
    if (!say) continue;
    if (had) {
      const places = [had.slice(3, 5), ...(had[6] || [])];
      if (!places.some(p => p[0] === here[0] && p[1] === here[1])) had[6] = [...(had[6] || []), here];
      continue;
    }
    const row = [
      // "(T)", "(R)" and the like say what the marks say
      n.name.replace(/\s*\((?:[TDRM]|R\$)\)/g, '').trim(),
      n.url.trim(),
      say.length > 200 ? say.slice(0, 199).replace(/\s\S*$/, '') + '…' : say,
      ...here,
      (n.registration ? MARKS.account : 0) |
        (/^paid$/i.test(n.pricing || '') ? MARKS.paid : 0) |
        (/freemium/i.test(n.pricing || '') ? MARKS.partly : 0) |
        (n.localInstall ? MARKS.install : 0) |
        (n.editUrl ? MARKS.edit : 0) |
        (/^degraded$/i.test(n.status || '') ? MARKS.shaky : 0) |
        (/^active$/i.test(n.opsec || '') ? MARKS.seen : 0),
    ];
    once.set(id, row);
    rows.push(row);
  }
  return { groups, rows, left: all.length - rows.length };
}
