// Shows only one kind of a layer's things, such as the wind farms among the power plants.
import { nameKey } from './names.js';

const LISTS = ['lat', 'lon', 'rows', 'colors', 'size', 'weight', 'heat', 'dirs', 'arrows', 'course'];
/**
 * The same data with only the things of this kind, or of every kind when there is none. `all` leads back to everything.
 * without(i): things to leave out as well, because another layer shows them already.
 */
export function onlyKind(d, kind, without) {
  const whole = d.all || d,
    of = whole.brief || whole.get,
    want = kind && nameKey(kind),
    at = []; // where each thing that stays stands in the whole list
  for (let i = 0; i < whole.n; i++) if (!(without?.(i) || (want && nameKey(of(i).kind) !== want))) at.push(i);
  const now = new Map(at.map((i, k) => [i, k])),
    some = l => l && at.map(i => l[i]),
    out = { ...whole, all: whole, kind, less: !!without, n: at.length, get: k => whole.get(at[k]) };
  for (const k of LISTS) if (whole[k]) out[k] = some(whole[k]);
  for (const k of ['id', 'brief']) if (whole[k]) out[k] = i => whole[k](at[i]);
  for (const k of ['here', 'many']) if (whole[k]) out[k] = l => whole[k](l.map(i => at[i]));
  if (whole.same) out.same = k => whole.same(at[k]).flatMap(i => now.get(i) ?? []);
  if (whole.mean) out.mean = { ...whole.mean, of: some(whole.mean.of) };
  if (whole.parts) out.parts = whole.parts.map(p => ({ ...p, of: some(p.of) }));
  if (whole.paths)
    out.paths = whole.paths
      .filter(f => f.properties.i == null || now.has(f.properties.i))
      .map(f => (f.properties.i == null ? f : { ...f, properties: { ...f.properties, i: now.get(f.properties.i) } }));
  if (whole.total != null) out.total = out.weight ? out.weight.reduce((n, w) => n + w, 0) : at.length;
  return out;
}
