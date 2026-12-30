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
/** "October 2026", "22 Dec 2026" or "22 Dec 2026, 13:05", as exact as the publisher is, on the clock there. */
export function dated({ when, only }, tz) {
  const f = o => new Date(when).toLocaleString('en-GB', { timeZone: tz, year: 'numeric', ...o });
  return only === 'month'
    ? f({ month: 'long' })
    : f({ day: 'numeric', month: 'short', ...(only !== 'day' && { hour: '2-digit', minute: '2-digit' }) });
}
