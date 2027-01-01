// Half-written forms. What was typed and not saved yet is kept for each case and item, and is back when the form is drawn again: after
// another tab, another item, or when the page was loaded again in this tab of the browser.
const KEY = 'hb.drafts',
  MOST = 60;
let kept;
const load = () => {
  try {
    kept = new Map(JSON.parse(sessionStorage.getItem(KEY)) || []);
  } catch {
    kept = new Map();
  }
};
load();
addEventListener('hb:cases', load); // they were locked with the cases (js/core/sealed.js)
const store = () => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...kept].slice(-MOST)));
  } catch {
    /* storage is blocked or full: they are still kept while the page is open */
  }
};
const box = f => f.type === 'checkbox' || f.type === 'radio';
const read = f => (box(f) ? f.checked : f.value);
/** Whether something half-written waits under this name. */
export const drafted = key => kept.has(key);
export const drop = key => kept.delete(key) && store();
/**
 * Looks after the fields of one form. key: what the form is about, such as `${case}|detail|${item}`, fields: { name: element }.
 * Gives { back: whether something was put back, drop: to be called when it was saved or given up }.
 */
export function draft(key, fields) {
  const first = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, read(f)])),
    was = kept.get(key);
  if (was) for (const [k, f] of Object.entries(fields)) if (k in was) box(f) ? (f.checked = was[k]) : (f.value = was[k]);
  let over = false;
  const note = e => {
    // leaving a field that was saved a moment ago is no new draft
    if (e.type === 'input') over = false;
    if (over) return;
    const now = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, read(f)]));
    kept.delete(key); // the one written last goes to the end
    if (Object.keys(now).some(k => now[k] !== first[k])) kept.set(key, now);
    store();
  };
  for (const f of Object.values(fields)) for (const e of ['input', 'change']) f.addEventListener(e, note);
  return { back: !!was, drop: () => ((over = true), drop(key)) };
}
