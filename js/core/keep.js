// "Save to case": puts something found anywhere in the app into the open case and stays where one is.
import { btn, h, toast } from './dom.js';

/**
 * what: { kind, label, facts, url, lat, lon, zoomTo, note, from, at }, or a function that gives it (asked when pressed). kind is one of
 * js/inv/kinds.js; facts holds { name: value }; from names the source ("USGS"); at is the time of the thing itself, not of now.
 */
export async function keep(what) {
  const o = await (typeof what === 'function' ? what() : what);
  if (!o?.label) return null;
  try {
    const { sendToGraph } = await import('../inv/desk.js');
    return await sendToGraph(o.kind || 'topic', o.label, o);
  } catch (e) {
    toast(`It could not be saved to the case. ${e?.message || ''}`.trim(), 'bad');
    return null;
  }
}
/** The button for it. It says what happened on itself, so that one need not look for a message. a: more attributes, such as a longer name. */
export function keepBtn(what, { label = 'Save to case', cls = 'sm', a } = {}) {
  const b = btn(
    label,
    async () => {
      b.disabled = true;
      const n = await keep(what);
      b.disabled = false;
      if (!n) return;
      b.removeAttribute('aria-label');
      b.replaceChildren('Saved ', h('span', { 'aria-hidden': 'true' }, '✓'));
    },
    cls,
    a,
  );
  return b;
}
