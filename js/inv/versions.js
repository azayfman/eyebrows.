import { list } from './ask.js';
// Which versions of a product a weakness touches, in words, read from its record in the CVE list. Every maker fills in the same
// few fields in a way of their own, so what they mean is worked out here.
const OPEN = /^(unspecified|unknown|not specified|n\/?a|none|-|)$/i, // the maker leaves this end open
  NONE = new RegExp(`^(0(\\.0)*|\\*)$|${OPEN.source}`, 'i'), // no version at all: "from the beginning"
  UNTOLD = /^publication$/i, // "before the day the update came out"
  PAGE = /(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,}\/[^\s,;]+)/i, // the address of a page with the repaired versions
  OLDER = /\b(previous|prior|earlier|older|below)\b/i, // "9.18.0 and below", "previous versions"
  COMMIT = /^[\da-f]{40}$/i, // the number of a change to the program's text, which nobody can find on a computer
  one = s => {
    const v = String(s ?? '')
      .trim()
      .replace(/^0:/, '') // stands before every package number of Red Hat
      .replace(/^next of\s+/i, '')
      .replace(/^Hotfix-BIGIP-([\d.]+)-ENG(\.iso)?$/i, 'hotfix $1') // the name of a file of F5
      .replace(/\.\*$/, '.x');
    return NONE.test(v) ? '' : COMMIT.test(v) ? 'change ' + v.slice(0, 10) : v;
  };
const numbers = s => (s.match(/\d+/g) || []).map(Number);
function compare(a, b) {
  const [x, y] = [numbers(a), numbers(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}
/**
 * Records from before 2023 give a stretch as two entries, "7.13.0 to unspecified" and "unspecified to before 7.13.7". Each end
 * goes with the lowest beginning since the end before it. The end can also be told by what is good from then on.
 */
function whole(entries) {
  const text = s => String(s ?? '').trim(),
    halves = entries
      .filter(v => !v.changes?.length && (v.lessThan ?? v.lessThanOrEqual) !== undefined)
      .map(v => ({ v, from: text(v.version), to: text(v.lessThan ?? v.lessThanOrEqual) }))
      .filter(h => OPEN.test(h.from) !== OPEN.test(h.to) && !h.to.includes('*') && !PAGE.test(h.to) && !UNTOLD.test(h.to))
      .map(h => ({ ...h, starts: OPEN.test(h.to), at: OPEN.test(h.to) ? h.from : h.to }))
      .sort((a, b) => compare(a.at, b.at) || a.starts - b.starts),
    given = new Map(),
    used = new Set();
  for (const status of new Set(halves.map(h => h.v.status))) {
    let open = [];
    for (const h of halves) {
      const good = status === 'affected' && h.v.status === 'unaffected' && h.starts;
      if (h.v.status !== status && !good) continue;
      if (h.starts && !good) open.push(h.v);
      else {
        if (open.length) {
          given.set(open[0], { ...(good ? { status, lessThan: h.v.version } : h.v), version: open[0].version });
          for (const v of [...open.slice(1), ...(good ? [] : [h.v])]) used.add(v);
        }
        open = [];
      }
    }
  }
  return entries.filter(v => !used.has(v)).map(v => given.get(v) || v);
}
/**
 * One entry as stretches of versions: [{ status, from, after, to, upto, open, patch, series, also, see }]. after: "from" itself does
 * not belong to it, to: the first version that no longer belongs to it, upto: the last one that does, open: there is no end to
 * it, patch: the maker calls the end a patch, series: it ends with this series of versions ("2.426"), also: a repair for an
 * older version that lies within another stretch, see: where the end is told, when the record does not tell it.
 */
function stretches(v) {
  let [from, to, upto] = [v.version, v.lessThan, v.lessThanOrEqual].map(s => String(s ?? '').trim());
  // ">= 1.0, < 1.2.3" in one field, as GitHub writes it
  const m = !to && !upto && /^(>=|<=?|=)\s*([^\s,<>=]+)(?:,?\s*(<=?)\s*([^\s,<>=]+))?$/.exec(from);
  if (m?.[1] === '<') [from, to] = ['', m[2]];
  else if (m?.[1] === '<=') [from, upto] = ['', m[2]];
  else if (m) [from, to, upto] = [m[2], m[3] === '<' ? m[4] : m[1] === '>=' && !m[3] ? '*' : '', m[3] === '<=' ? m[4] : ''];
  if (from === '*' && !to && !upto) to = '*';
  if (/^(latest|current)$/i.test(to || upto)) [to, upto] = ['*', ''];
  const end = to || upto;
  // nothing is known about the beginning nor about the end
  if (end && OPEN.test(from) && OPEN.test(end)) return [];
  if (OLDER.test(to) || /^next of /i.test(to)) [to, upto] = ['', to];
  upto = upto.replace(/^(.*\d\S*)\s+(?:and|or)\s.*$/i, (all, number) => (OLDER.test(all) ? number : all));
  if (end && OLDER.test(from)) from = '';
  const after = /^next of /i.test(from),
    patch = /^patch$/i.test(v.versionType),
    page = PAGE.exec(end)?.[1],
    // "22.3R2-S2, 22.3R3-S1": several versions in one field
    several = page ? [] : end.split(/,\s+|\s\/\s/).filter(Boolean),
    ends = several.length > 1 && several.every(s => /\d/.test(s)) ? several.sort((a, b) => compare(b, a)) : [to || upto],
    last = page
      ? { open: true, see: 'see ' + page }
      : UNTOLD.test(end)
        ? { open: true, see: 'not named' }
        : end.includes('*') || (end && OPEN.test(end))
          ? { open: true, series: /^\d[\w.-]*\*$/.test(end) ? end.replace(/(\.x)?\.?\*$/, '') : '' }
          : { to: to && one(ends[0]), upto: to ? '' : one(ends[0]) };
  // from a version to before the same version would be nothing: the maker gives the first one that is repaired
  if (last.to && last.to === one(from)) from = '';
  // the state can change along the way: several changes to the same one are repairs of several versions, and the last one counts
  const runs = [{ status: v.status, at: [one(from)] }];
  for (const c of v.changes || [])
    c.status === runs.at(-1).status && runs.length > 1
      ? runs.at(-1).at.push(one(c.at))
      : c.status !== runs.at(-1).status && runs.push({ status: c.status, at: [one(c.at)] });
  for (const r of runs) if (r.status === 'unaffected') r.at.sort((a, b) => compare(b, a));
  const repair = from => ({ status: 'unaffected', from, open: true, also: true });
  return [
    ...runs.flatMap((r, i) => {
      const s = {
        status: r.status,
        from: r.at[0],
        after: !i && after,
        patch,
        ...(runs[i + 1] ? { to: runs[i + 1].at[0] } : last),
      };
      return [...(!i || s.open || s.from !== s.to ? [s] : []), ...(r.status === 'unaffected' ? r.at.slice(1).map(repair) : [])];
    }),
    ...ends
      .slice(1)
      .map(one)
      .flatMap(s => (upto ? { status: v.status, from: one(from), after, upto: s } : v.status === 'affected' ? repair(s) : [])),
  ];
}
const begin = s => (s.after ? 'after ' : '') + s.from.replace(/(\.x)+$/i, ''), // "17.x" to before 17.5 begins with 17
  // the word a version begins with: "SaaS", "OTP-", but not the v of "v1.2"
  word = s => (/^[a-z][a-z .-]*/i.exec(s)?.[0] ?? '').toLowerCase().replace(/^(v|ver|version|r|release|hotfix)\W*$/, ''),
  // the number of a build, "43.56"
  short = s => /^\d+(\.\d+)?$/.test(s.to || s.upto || ''),
  main = s => /\d+(\.\d+)*/.exec(s)?.[0] ?? '', // "5.0.0" of "5.0.0-rc.1"
  // the beginning says which edition it is ("SaaS", "2019 (14.0)", "Android 13, 14") and is no number on the way to the end
  edition = (s, end) =>
    !/^change /.test(s.from) &&
    ((word(s.from) && word(s.from) !== word(end)) || /,\s/.test(s.from) || compare(main(end), main(s.from)) < 0);
function say(s, builds) {
  if (s.open) {
    const told = s.see ? ` (repaired version: ${s.see})` : '';
    if (s.series)
      return !s.from || s.from === s.series
        ? `all ${s.series}.x`
        : `${begin(s)} ${numbers(s.series).some((n, i) => n !== numbers(s.from)[i]) ? 'to' : 'and later'} ${s.series}.x`;
    return (!s.from ? 'all' : s.after ? `all after ${s.from}` : `${begin(s)} and later`) + told;
  }
  const end = s.to || s.upto;
  if (!end) return s.from;
  if (!s.from) return `${s.to ? 'before' : 'up to'} ${end}`;
  if (s.from === s.upto) return s.from;
  if (builds && short(s)) return `${begin(s)} ${s.to ? 'before' : 'up to'} build ${end}`;
  return `${begin(s)} ${edition(s, end) ? (s.to ? 'before' : 'up to') : s.to ? 'to before' : 'to'} ${end}`;
}
/**
 * Some makers give the number of a build as the end: "14.1" to before "43.56" and "13.1" to before "58.32". It shows by an end
 * that is lower than the beginning, by the older version that ends later than the newer one, or by a number that no version
 * has. Citrix calls it a patch.
 */
function buildsOf(l) {
  const first = s => numbers(s)[0],
    end = s => s.to || s.upto,
    k = l.filter(s => s.from && !word(s.from) && short(s) && first(end(s)) !== first(s.from));
  return k.some(
    a =>
      a.patch ||
      compare(end(a), a.from) < 0 ||
      (first(end(a)) > 2100 && first(a.from) < 1000) ||
      k.some(b => compare(a.from, b.from) < 0 && compare(end(a), end(b)) > 0),
  );
}
/** What is affected without what is said twice, and without beginnings that mean nothing. */
function tidy(hit) {
  const end = s => s.to || s.upto,
    builds = buildsOf(hit);
  return hit
    .map(s =>
      // "19.0.0 to before 16.0.10417": the number of the edition, which has nothing to do with that of the version
      end(s) && /^\d+(\.\d+)*$/.test(s.from) && numbers(end(s)).length > 2 && compare(main(end(s)), s.from) < 0
        ? { ...s, from: '' }
        : s,
    )
    .filter((s, i, l) => {
      // the version that is the first good one of another entry ("0.3.9309" and "before 0.3.9309", as Facebook writes it)
      if (s.from && !s.open && !end(s)) return !l.some(t => t.to === s.from);
      // "10.0.0 to before 10.0.17763.5458" says all that "10.0.17763.0 to before 10.0.17763.5458" does
      return (
        !end(s) ||
        builds ||
        edition(s, end(s)) ||
        !l.some((t, j) => {
          const less = t.to === s.to && t.upto === s.upto && !(t.from && edition(t, end(t))) && compare(t.from, s.from);
          return less !== false && (less < 0 || (less === 0 && j < i));
        })
      );
    })
    .map((s, i, l) => {
      if (!s.open || s.series || s.see) return s;
      // "16.1.0 and later" beside "17.1.0 to before 17.1.3": what comes after 17.1.0 is told there
      const next = l.filter(t => end(t) && compare(t.from, s.from) > 0).sort((a, b) => compare(a.from, b.from))[0];
      return next ? { ...s, open: false, to: begin({ from: next.from }) } : s;
    });
}
/** { versions: what is affected, in words, fixed: versions that are repaired although they lie in between } */
function spell(entries, standard) {
  const all = whole(entries).flatMap(stretches),
    fine = all.filter(s => s.status === 'unaffected'),
    // nothing older than this is affected
    start = fine.find(s => !s.from && (s.to || s.upto)),
    from = start ? start.to || start.upto : '',
    after = !!start && !start.to,
    ends = fine.filter(s => s.open && s.from);
  let hit = all.filter(s => s.status === 'affected'),
    but = '';
  // where everything counts as affected, the one version named may be no more than the first of them
  if (standard === 'affected') hit = hit.filter(s => s.to || s.upto || s.open || !from || s.from !== from);
  if (hit.length) hit = hit.map(s => (!s.from && from && compare(from, s.to || s.upto || '') < 0 ? { ...s, from, after } : s));
  else if (standard === 'affected') {
    const last = ends.filter(s => !s.series && !s.also).sort((a, b) => compare(b.from, a.from))[0];
    hit = [{ from, after, to: last?.from, open: !last }];
    // one version that is not affected is the repaired one: "all (repaired in 9.0.12, 9.3.2)"
    const safe = fine.filter(s => s !== start && !s.open),
      one = s => /\d/.test(s.from) && (s.upto ? s.upto === s.from : !s.to);
    ends.push(...safe.filter(one));
    if (!safe.every(one)) but = `${from || last ? ',' : ''} but not ${list(safe.filter(s => !one(s)).map(s => say(s)), 6)}`; // prettier-ignore
  }
  // ">= 8.0.0", ">= 8.0.1" and so on say no more than the first of them
  const first = hit.filter(s => s.open && !s.series).sort((a, b) => compare(a.from, b.from))[0];
  hit = tidy(hit.filter(s => !s.open || s.series || s === first));
  const builds = buildsOf(hit);
  return {
    versions: hit
      .map(s => say(s, builds))
      .filter(Boolean)
      .map(s => s + but),
    fixed: ends.map(s => s.from).filter(v => !hit.some(s => s.to === v)),
  };
}
/** The versions of one product in a line: "1.606 to before 2.442 (also repaired in 2.426.3, 2.440.1)". */
export const versionsOf = p =>
  [
    list(p.versions, 6),
    p.fixed.length &&
      `(${p.versions.some(v => /before/.test(v)) ? 'also ' : ''}repaired in ${list(
        [...p.fixed].sort((a, b) => compare(a, b)),
        10,
      )})`,
  ]
    .filter(Boolean)
    .join(' ');
/**
 * What a record says about products: { products, safe, makers }. The list called "affected" also names products that are not,
 * to clear them, so the state of each entry counts and not its place on the list.
 */
export function affected(l = []) {
  const known = y => y && !/^(n\/a|unknown|unspecified)$/i.test(y.trim()) && y.trim().replace(/\s+/g, ' '),
    nameOf = x => known(x.product) || known(x.packageName) || '',
    makerOf = x => known(x.vendor) || '',
    idOf = x => `${makerOf(x)}|${nameOf(x)}`.toLowerCase(),
    isGit = v => v.versionType === 'git' || COMMIT.test(v.version),
    // products whose versions are also told in numbers that a person can compare
    clear = new Set(l.filter(x => x.versions?.some(v => !isGit(v))).map(idOf)),
    products = new Map(),
    safe = new Set(),
    makers = new Map();
  for (const x of l) {
    const id = idOf(x),
      maker = makerOf(x),
      name = nameOf(x) || maker,
      vs = x.versions || [],
      says = [x.defaultStatus, ...vs.flatMap(v => [v.status, ...(v.changes || []).map(c => c.status)])].filter(Boolean),
      sure = says.includes('affected') || !says.length;
    if (!name) continue;
    if (!sure && !says.includes('unknown')) {
      safe.add(name);
      continue;
    }
    const told = clear.has(id) ? vs.filter(v => !isGit(v)) : vs,
      { versions, fixed } = vs.length && !told.length ? { versions: [], fixed: [] } : spell(told, x.defaultStatus),
      p = products.get(id) || products.set(id, { name, versions: [], fixed: [], sure }).get(id);
    p.sure ||= sure;
    p.versions = [...new Set([...p.versions, ...versions])];
    p.fixed = [...new Set([...p.fixed, ...fixed])];
    if (!maker) continue;
    const k = maker.toLowerCase(),
      m = makers.get(k) || makers.set(k, { name: maker, products: [] }).get(k);
    m.sure ||= sure;
    if (!m.products.includes(p)) m.products.push(p);
  }
  const all = [...products.values()];
  for (const p of all) safe.delete(p.name);
  return { products: all, safe: [...safe], makers };
}
