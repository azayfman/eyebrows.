import { list } from './ask.js';
// Which versions of a product a weakness touches, in words, read from its record in the CVE list. Every maker fills in the same
// few fields in a way of their own, so what they mean is worked out here.
const NONE = /^(0(\.0)*|\*|-|n\/a|unspecified|unknown|not specified)?$/i, // no version at all: "from the beginning"
  COMMIT = /^[\da-f]{40}$/i, // the number of a change to the program's text, which nobody can find on a computer
  one = s => {
    const v = String(s ?? '')
      .trim()
      .replace(/^0:/, '') // stands before every package number of Red Hat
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
 * One entry as stretches of versions: [{ status, from, to, upto, open, series, also }]. to: the first version that no longer
 * belongs to it, upto: the last one that does, open: there is no end to it, series: it ends with this series of versions
 * ("2.426"), also: a repair for an older version that lies within another stretch.
 */
function stretches(v) {
  let [from, to, upto] = [v.version, v.lessThan, v.lessThanOrEqual];
  // ">= 1.0, < 1.2.3" in one field, as GitHub writes it
  const m = !to && !upto && /^(>=|<=?|=)\s*([^\s,<>=]+)(?:,?\s*(<=?)\s*([^\s,<>=]+))?$/.exec(String(from ?? '').trim());
  if (m?.[1] === '<') [from, to] = ['', m[2]];
  else if (m?.[1] === '<=') [from, upto] = ['', m[2]];
  else if (m) [from, to, upto] = [m[2], m[3] === '<' ? m[4] : m[1] === '>=' && !m[3] ? '*' : '', m[3] === '<=' ? m[4] : ''];
  const end = String(to || upto || ''),
    open = end.includes('*'),
    last = open
      ? { open, series: /^\d[\w.-]*\.\*$/.test(end) ? end.slice(0, -2) : '' }
      : { to: one(to), upto: to ? '' : one(upto) };
  // from a version to before the same version would be nothing: the maker gives the first one that is repaired
  if (last.to && last.to === one(from)) from = '';
  // the state can change along the way: several changes to the same one are repairs of several versions, and the last one counts
  const runs = [{ status: v.status, at: [one(from)] }];
  for (const c of v.changes || [])
    c.status === runs.at(-1).status && runs.length > 1
      ? runs.at(-1).at.push(one(c.at))
      : c.status !== runs.at(-1).status && runs.push({ status: c.status, at: [one(c.at)] });
  for (const r of runs) if (r.status === 'unaffected') r.at.sort((a, b) => compare(b, a));
  return runs.flatMap((r, i) => {
    const s = { status: r.status, from: r.at[0], ...(runs[i + 1] ? { to: runs[i + 1].at[0] } : last) };
    return [
      ...(!i || s.open || s.from !== s.to ? [s] : []),
      ...(r.status === 'unaffected' ? r.at.slice(1).map(from => ({ status: r.status, from, open: true, also: true })) : []),
    ];
  });
}
const begin = s => s.from.replace(/\.x$/i, ''); // "17.x" to before 17.5 begins with 17
const say = (s, builds) =>
  s.to
    ? s.from
      ? `${begin(s)} ${builds ? 'before build' : 'to before'} ${s.to}`
      : `before ${s.to}`
    : s.upto
      ? !s.from
        ? `up to ${s.upto}`
        : s.from === s.upto
          ? s.from
          : `${begin(s)} to ${s.upto}`
      : s.series
        ? s.from && s.from !== s.series
          ? `${s.from} and later ${s.series}.x`
          : `all ${s.series}.x`
        : s.open
          ? s.from
            ? `${s.from} and later`
            : 'all'
          : s.from;
/**
 * Some makers give the number of a build as the end: "14.1" to before "43.56" and "13.1" to before "58.32". It shows by an end
 * that is lower than the beginning, or by the older version that ends later than the newer one.
 */
const buildsOf = l => {
  const k = l.filter(s => s.from && s.to && !/^change /.test(s.to)),
    far = s => numbers(s.to)[0] !== numbers(s.from)[0];
  return (
    k.some(s => compare(s.to, s.from) < 0) ||
    k.some(a => far(a) && k.some(b => far(b) && compare(a.from, b.from) < 0 && compare(a.to, b.to) > 0))
  );
};
/** { versions: what is affected, in words, fixed: versions that are repaired although they lie in between } */
function spell(entries, standard) {
  const all = entries.flatMap(stretches),
    fine = all.filter(s => s.status === 'unaffected'),
    // nothing older than this is affected
    start = fine.find(s => !s.from && (s.to || s.upto)),
    from = start ? start.to || 'after ' + start.upto : '',
    ends = fine.filter(s => s.open && s.from);
  let hit = all.filter(s => s.status === 'affected'),
    but = '';
  // where everything counts as affected, the one version named may be no more than the first of them
  if (standard === 'affected') hit = hit.filter(s => s.to || s.upto || s.open || !from || s.from !== from);
  if (hit.length) hit = hit.map(s => (!s.from && from && compare(from, s.to || s.upto || '') < 0 ? { ...s, from } : s));
  else if (standard === 'affected') {
    const last = ends.filter(s => !s.series && !s.also).sort((a, b) => compare(b.from, a.from))[0];
    hit = [{ from, to: last?.from, open: !last }];
    const safe = fine.filter(s => s !== start && !s.open).map(s => say(s));
    if (safe.length) but = from || last ? `, but not ${list(safe, 6)}` : ` but ${list(safe, 6)}`;
  }
  // ">= 8.0.0", ">= 8.0.1" and so on say no more than the first of them
  const first = hit.filter(s => s.open && !s.series).sort((a, b) => compare(a.from, b.from))[0];
  hit = hit.filter(s => !s.open || s.series || s === first);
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
