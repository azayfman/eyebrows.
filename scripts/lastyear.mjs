// For the job "lastyear": the police of Toronto and Ottawa publish the running year only and empty their lists on 1 January. This keeps
// October to December, so that the page can still answer "the last 90 days" in January, February and March. See overNewYear() in
// js/crime/more.js.
//
// What tidy.js leaves out is not stored either, and nothing is asked for that the page does not ask for itself.
import { question } from '../js/crime/ask.js';
import { unpacked } from '../js/crime/more.js';
import { SOURCES } from '../js/crime/sources.js';
import { tidy } from '../js/crime/tidy.js';
import { moment, there } from '../js/crime/time.js';
import { DAY, get, r } from './helpers.mjs';

const HOUR = 3600e3,
  MOST = 60000; // rows from one publisher: three months of Toronto are 12,000
export const KEPT = ['toronto', 'ottawa'];
/** The quarter that is kept now: that of the running year from October on, and that of the year before until then. */
export function quarter(tz, now = Date.now()) {
  const [year, month] = there(now, tz).split('-').map(Number),
    y = month > 9 ? year : year - 1;
  return { from: moment(`${y}-10-01`, tz), to: moment(`${y + 1}-01-01`, tz), running: month > 9 };
}
/* A table without repeats: number(x) gives the place of x in list. */
const numbered = () => {
  const at = new Map(),
    list = [];
  return {
    list,
    number(x) {
      const k = JSON.stringify(x);
      if (!at.has(k)) at.set(k, list.push(x) - 1);
      return at.get(k);
    },
  };
};
/** Rows of one publisher in the form of the file. */
export function packed(rows, from) {
  const kinds = numbered(),
    areas = numbered(),
    spots = numbered(),
    first = rows[0]?.case || '';
  let n = first.length;
  for (const x of rows) while (!x.case.startsWith(first.slice(0, n))) n--;
  return {
    from: new Date(from).toISOString().slice(0, 16) + 'Z',
    cases: first.slice(0, n), // how all numbers begin
    kinds: kinds.list,
    areas: areas.list,
    spots: spots.list,
    rows: rows.map(x => [
      x.case.slice(n),
      r((x.when - from) / HOUR, 2),
      kinds.number([x.what, x.place || '', x.detail || '']),
      spots.number([r(x.lat, 4), r(x.lon, 4), areas.number(x.where || '')]),
    ]),
  };
}
/** What the file holds of a publisher, if it is of the quarter that is kept now. */
export function kept(name, prev, now) {
  const old = prev?.data?.[name],
    { from } = quarter(SOURCES.find(s => s.id === name).tz, now);
  return old && Date.parse(old.from) === from ? unpacked(old) : [];
}
/** The rows of one publisher. older: those of the last copy. */
export async function yearRows(name, older, now = Date.now()) {
  const s = SOURCES.find(x => x.id === name),
    { from, to, running } = quarter(s.tz, now);
  // nobody asks for them any more; they stay until October all the same, for places where nothing else has happened
  if (now - to > 100 * DAY) return older;
  const q = question(s, { lat: s.lat, lon: s.lon, km: s.reach, days: (now - from) / DAY + 1, limit: MOST, get: url => get(url) }),
    rows = (await s.ask.own(q)).filter(x => x.lat != null && x.when >= from && x.when < to),
    // whether a kind may be shown is the same for all of its reports
    fine = new Map(),
    may = x => {
      const k = [x.what, x.place, x.detail].join('|');
      if (!fine.has(k)) fine.set(k, tidy(s, [x], s, s.reach + 50).rows.length > 0);
      return fine.get(k);
    };
  if (q.cut || q.partly) throw new Error('only a part of the list came back');
  const fresh = rows.filter(may).map(x => ({ ...x, case: String(x.case) }));
  // while the year runs the publisher's list is the truth; once it has emptied it, this copy is
  if (running) return fresh;
  const had = new Set(fresh.map(x => x.case));
  return [...fresh, ...older.filter(x => !had.has(x.case))].sort((a, b) => b.when - a.when);
}
