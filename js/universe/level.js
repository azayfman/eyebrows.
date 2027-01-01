// Which level of detail suits this device. Nobody can ask a graphics chip how strong it is, so it begins with a careful guess, the first
// pictures are timed, and what was learned is remembered for the next visit.
import { get as pref, put } from '../core/store.js';
import { compact } from '../core/dom.js';

/**
 * What a level means. steps: samples of a ray through a cloud. seg: rings of a ball. tex: widest map. lots: share of the catalogues.
 * msaa: samples for smooth edges. room: megabytes on the graphics chip.
 */
export const LEVEL = {
  low: { dpr: 1, steps: 24, seg: 64, tex: 2048, lots: 0.25, msaa: 0, room: 200 },
  medium: { dpr: 1.5, steps: 40, seg: 96, tex: 4096, lots: 0.5, msaa: 2, room: 320 },
  high: { dpr: 2, steps: 64, seg: 160, tex: 8192, lots: 1, msaa: 4, room: 600 },
};
/** Megabytes that come over the line: at the Earth, and all that is asked for on the way out to the galaxies. Measured, see docs/universe.md. */
export const SIZE = { low: [10, 15], medium: [15, 40], high: [32, 60], save: [11, 15] };
const ORDER = ['low', 'medium', 'high'],
  WEEK = 7 * 864e5,
  // chips that are known to be strong; all others have to show it first
  STRONG = /\b(rtx|gtx \d{4}|quadro|radeon (rx|pro)|apple m\d|arc)\b/i;

export function chipOf(gl) {
  const name = String(gl.getParameter(gl.RENDERER) || '');
  if (name && !/^webkit/i.test(name)) return name; // Firefox says it straight away
  const more = gl.getExtension('WEBGL_debug_renderer_info');
  return String((more && gl.getParameter(more.UNMASKED_RENDERER_WEBGL)) || name);
}
/** The level to begin with when the choice is left to us. */
export function guess(chip, { phone = compact(), cores = navigator.hardwareConcurrency || 4 } = {}) {
  const had = pref('universe.device', null);
  if (had && had.chip === chip && LEVEL[had.level]) return had.level;
  return !phone && cores >= 4 && STRONG.test(chip) ? 'high' : 'medium';
}
/** One level lower or higher than this one, or the same at the end. */
export const beside = (name, by) => ORDER[Math.min(2, Math.max(0, ORDER.indexOf(name) + by))];
/** Remembers the level that suits this device. slow: because the one above it was too much. */
export const learn = (chip, level, slow) => put('universe.device', { chip, level, ...(slow && { slow: Date.now() }) });
/** Whether a higher level may be tried. Not in the week after one was too much; but a hot day or an empty battery does not count for ever. */
export function mayRise(chip) {
  const had = pref('universe.device', null);
  return !(had?.chip === chip && Date.now() - had.slow < WEEK);
}
/** Whether a level more would still be quick enough. ms: time for one picture now. dpr: dots of the screen for one of its points. */
export function room(ms, from, to, dpr = devicePixelRatio || 1) {
  const a = LEVEL[from],
    b = LEVEL[to],
    dots = (Math.min(dpr, b.dpr) / Math.min(dpr, a.dpr)) ** 2;
  // medium is where everybody begins, so it needs less of a margin
  return ms * dots * (b.steps / a.steps) * 1.2 < (to === 'medium' ? 24 : 14);
}
/** Those who watch their data get the smallest files, whatever the level. */
export const saving = () => pref('universe.save', navigator.connection?.saveData === true);
