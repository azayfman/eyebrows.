// A stand-in for IODA of Georgia Tech: its list of drops, and the signals in which they were seen.
const HOUR = 3600;
/** One line of its list. d: { cc, source, ago, hours, deep, alarm, real }: began `ago` hours before `until` and goes on for `hours` in the list; `deep`
 * per cent were missing at the worst moment, `alarm` when the alarm went off (the same if not given); it really lasted `real` hours (`hours`). */
export const listedDrop = ({ cc, source = 'bgp', ago, hours, deep, alarm = deep }, until) => ({
  location: 'country/' + cc,
  start: until - ago * HOUR,
  duration: hours * HOUR,
  datasource: source,
  score: alarm * hours * 60, // the share that was missing at the alarm, in per cent, times the minutes
});
/** The signal of one country: 1,000 all the time, and less while it was down. usual(t) may give another level. */
export function signal(drops, cc, source, { until, from, to = until, step = 1800, usual = () => 1000 }) {
  const own = drops.filter(d => d.cc === cc && (d.source || 'bgp') === source),
    at = t => {
      let v = usual(t, cc, source);
      for (const d of own) {
        const a = until - d.ago * HOUR;
        // the first ten minutes are those of the alarm
        if (t >= a && t < a + (d.real ?? d.hours) * HOUR) v *= 1 - (t < a + 600 ? (d.alarm ?? d.deep) : d.deep) / 100;
      }
      return v;
    },
    values = [];
  from = Math.floor(from / step) * step;
  for (let t = from; t < to; t += step) {
    const l = Array.from({ length: 6 }, (_, i) => t + (i * step) / 6).filter(x => x < until);
    values.push(l.length ? l.reduce((n, x) => n + at(x), 0) / l.length : null);
  }
  return { entityType: 'country', entityCode: cc, datasource: source, from, until: from + values.length * step, step, values };
}
/** Answers the questions of the app. drops: a list, or a function that gives it. */
export function ioda(drops) {
  let now = 0; // everything is told from the half hour before the first question
  return url => {
    const u = new URL(url),
      q = u.searchParams,
      from = +q.get('from'),
      to = +q.get('until'),
      list = typeof drops === 'function' ? drops() : drops;
    now ||= Math.floor(to / 1800) * 1800;
    if (u.pathname.endsWith('/outages/events')) {
      const only = q.get('entityCode')?.split(',');
      return {
        data: list.filter(d => !only || only.includes(d.cc)).map(d => listedDrop(d, now)).filter(x => x.start < to && x.start + x.duration > from), // prettier-ignore
      };
    }
    const codes = decodeURIComponent(u.pathname.split('/').pop()).split(','),
      source = q.get('datasource');
    if (to - from >= 100 * 86400) throw new Error('less than 100 days');
    if (codes.length > 20 && to - from > 7 * 86400) throw new Error('not more than 20 countries');
    return {
      data: codes.map(cc =>
        (source ? [source] : ['bgp', 'ping-slash24']).map(s =>
          signal(list, cc, s, {
            until: now,
            from,
            to,
            step: source ? 1800 : Math.max(1800, Math.ceil((to - from) / q.get('maxPoints'))),
          }),
        ),
      ),
    };
  };
}
