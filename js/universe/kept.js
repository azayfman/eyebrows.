// Things that many parts use. Those of one universe go when it is closed; plain shapes and pictures stay and serve the next one too.
const always = new Set();
/** Shared by all parts of one universe: made when it is first asked for. */
export function kept(U, key, make) {
  if (!U.kept.has(key)) U.kept.set(key, make());
  return U.kept.get(key);
}
/** Keeps a shape or picture for as long as the page is open. */
export const lasting = x => (always.add(x), x);
/** The graphics chip forgets what stays, before its renderer goes. The next one sends it again. */
export const letGo = () => always.forEach(x => x.dispose());
