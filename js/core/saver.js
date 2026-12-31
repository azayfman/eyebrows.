// "Save data": the app then loads what is asked for and nothing just in case. Chosen in Settings or beside the map, or by the
// browser itself where it has such a switch (Safari has none, so without ours an iPhone could not say it).
import { get, put } from './store.js';

const line = () => navigator.connection;
export const saving = () => !!(get('saver') || line()?.saveData);
/** Also true on a line that is known to be slow. */
export const frugal = () => saving() || /2g|3g/.test(line()?.effectiveType || '');
export function setSaving(on) {
  put('saver', on || undefined);
  dispatchEvent(new Event('hb:saver'));
}
