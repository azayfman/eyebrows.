// Clock times at the place a report comes from. Most publishers write "2026-12-22T13:05:00" and mean their own clock.
const made = new Map(),
  clock = tz => {
    if (!made.has(tz)) made.set(tz, new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'medium' }));
    return made.get(tz);
  };
/** What the clock there shows at a moment: "2026-12-22T13:05:00". */
export const there = (ms, tz) => clock(tz).format(ms).replace(' ', 'T');
/** The moment at which the clock there shows this time, in milliseconds. A date alone is its midnight. */
export function moment(text, tz) {
  const s = String(text ?? '')
      .trim()
      .replace(' ', 'T')
      .replace(/(\.\d+)?Z?$/, ''),
    t = Date.parse((s.length === 10 ? s + 'T00:00:00' : s) + 'Z');
  if (isNaN(t)) return NaN;
  const ahead = u => Date.parse(there(u, tz) + 'Z') - u;
  return t - ahead(t - ahead(t)); // looked at twice, for the hours around a change of the clocks
}
/* One writer of dates for each clock and form. To make one takes forty times as long as to use it, and a list has thousands of dates. */
const writers = new Map(),
  FORMS = {
    month: { year: 'numeric', month: 'long' },
    day: { year: 'numeric', month: 'short', day: 'numeric' },
    time: { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' },
    clock: { hour: '2-digit', minute: '2-digit' },
    weekday: { weekday: 'long', day: 'numeric', month: 'long' },
  };
/** A moment on the clock there, in one of the FORMS: "October 2026", "22 Dec 2026", "22 Dec 2026, 13:05", "13:05" or "Tuesday 22 December". */
export function write(ms, form, tz) {
  const k = form + tz;
  if (!writers.has(k)) writers.set(k, new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...FORMS[form] }));
  return writers.get(k).format(ms);
}
/** The date of a report, as exact as the publisher is, on the clock there. */
export const dated = ({ when, only }, tz) => write(when, only || 'time', tz);
/** The date of a moment in UTC: "2026-12-22". Many systems hand out a bare date as its midnight in UTC. */
export const day = ms => new Date(ms).toISOString().slice(0, 10);
/** For numbers that mean the clock there, although the system calls them UTC. */
export const local = (ms, tz) => (Number.isFinite(ms) ? moment(new Date(ms).toISOString(), tz) : NaN);
/** For numbers of which only the date is meant. */
export const dayOf = (ms, tz) => (Number.isFinite(ms) ? moment(day(ms), tz) : NaN);
/** A date with the time beside it: "2300", 930, "06:14:00", or "7:00". Without a time it is the midnight of the date. */
export function joined(date, time, tz) {
  const d = typeof date === 'number' ? day(date) : String(date ?? '').slice(0, 10),
    t = String(time ?? '').trim();
  if (!t) return moment(d, tz);
  const [h, m] = t.includes(':') ? t.split(':') : [t.padStart(4, '0').slice(0, -2), t.slice(-2).padStart(2, '0')];
  return moment(`${d}T${h.padStart(2, '0')}:${m}:00`, tz);
}
/** "30 Dec 2026 17:59", as written in the feeds of Australia. */
export function worded(text, tz) {
  const m = /(\d{1,2}) ([A-Z][a-z]{2})\w* (\d{4}) (\d{1,2}):(\d\d)/.exec(text ?? ''),
    month = m && 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3 + 1;
  return m
    ? moment(`${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00`, tz)
    : NaN;
}
/** "12/30/2026 8:42:26 AM", "12/30/26 7:59" or "12/30/2026 10:50": how American systems write a time. */
export function american(text, tz) {
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4}|\d\d) (\d{1,2}):(\d\d)(?::(\d\d))?(?: ?([AP])M)?/i.exec(text ?? '');
  if (!m) return NaN;
  const two = v => String(v ?? 0).padStart(2, '0'),
    hour = m[7] ? (m[4] % 12) + (/p/i.test(m[7]) ? 12 : 0) : +m[4];
  return moment(`${m[3].length === 2 ? '20' + m[3] : m[3]}-${two(m[1])}-${two(m[2])}T${two(hour)}:${m[5]}:${two(m[6])}`, tz);
}
