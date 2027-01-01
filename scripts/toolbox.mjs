// Picks what the tool directory shows out of the OSINT Framework, https://github.com/lockfale/OSINT-Framework (MIT).
//
// Left out on purpose: whatever looks up private people (addresses, faces, phones, dates, criminal pasts), leaked passwords,
// cameras that were never meant to be public, tracking links, made-up identities and lists for guessing passwords.
const FOLDERS =
    /^(People Search Engines|Dating|Telephone Numbers|IP Loggers|Persona Creation|Default Passwords|Birth Records|US Voter Records|Breach Data|Data Leaks|Webcams|Wordlist|TOR Directories|Signal \/ Phone Lookup|WhatsApp)$/i,
  PATHS = /^Dark Web\/General Info/i,
  WORDS =
    /\bface(s|check)? (id|search|recognition)\b|facial recogni|people.?(search|finder)|reverse.?(phone|face)|background check|fake (us )?identit|\bnsfw\b|sex offender|mugshot|\binmate|(license|licence|number) plate|leaked (password|credential)/i,
  SITES =
    /(^|\.)(facecheck\.id|pimeyes\.com|lenso\.ai|surfface\.com|faceseek\.online|thatsthem\.com|lullar\.com|breach\.vip|mugshots\.com|familywatchdog\.us|nsopw\.gov|blackbookonline\.info|bop\.gov|findbyplate\.com|finnik\.nl|truecaller\.com|osint\.industries|melissa\.com|neighbor\.report|insecam\.org|gotinder\.com|databases\.today|dehashed\.com)$/i;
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
    WORDS.test(`${n.name} ${n.description || ''} ${n.bestFor || ''} ${n.output || ''}`)
  );
};
/** { groups, rows: [[name, address, text, group, subgroup, marks]] } */
export function toolbox(tree) {
  const all = [],
    walk = (n, path) => (n.children ? n.children.forEach(c => walk(c, [...path, n.name])) : all.push([path.slice(1), n]));
  walk(tree, []);
  const keep = all.filter(([path, n]) => path.length && wanted(path, n)),
    groups = [...new Set(keep.map(([path]) => path[0]))],
    once = new Set(),
    rows = [];
  for (const [path, n] of keep) {
    const sub = path.slice(1).join(', '),
      id = `${path[0]}|${n.url}`;
    if (once.has(id)) continue;
    once.add(id);
    const say = (n.description || '').trim().replace(/\s+/g, ' ');
    rows.push([
      // "(T)", "(R)" and the like say what the marks say
      n.name.replace(/\s*\((?:[TDRM]|R\$)\)/g, '').trim(),
      n.url.trim(),
      say.length > 200 ? say.slice(0, 199).replace(/\s\S*$/, '') + '…' : say,
      groups.indexOf(path[0]),
      sub,
      (n.registration ? MARKS.account : 0) |
        (/^paid$/i.test(n.pricing || '') ? MARKS.paid : 0) |
        (/freemium/i.test(n.pricing || '') ? MARKS.partly : 0) |
        (n.localInstall ? MARKS.install : 0) |
        (n.editUrl ? MARKS.edit : 0) |
        (/^degraded$/i.test(n.status || '') ? MARKS.shaky : 0) |
        (/^active$/i.test(n.opsec || '') ? MARKS.seen : 0),
    ]);
  }
  return { groups, rows, left: all.length - rows.length };
}
