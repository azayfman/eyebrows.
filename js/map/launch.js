import { ago, day, when } from '../core/dom.js';
// When a rocket flies, in the words the source is sure of. Launch Library 2 always sends a full date and time: a launch that is only
// known to come in January stands there as "31 January, 00:00". Beside it stands how exact that is, and here the two come together.
// https://ll.thespacedevs.com/2.3.0/config/net_precisions/

const MONTHS = 'January February March April May June July August September October November December'.split(' ');
/* What its states mean for somebody who has never seen "TBD". Those of a launch that has flown are clear as they are. */
const STATES = { 1: 'Date fixed', 2: 'Date not known yet', 3: 'Launched', 5: 'On hold', 6: 'In flight', 8: 'Date not confirmed' };

/** What is known about the state of a launch, in plain words. */
export const launchState = x => STATES[x.status?.id] || x.status?.name;

/**
 * When a launch flies:
 * words  "29 Jan 2027, 14:05", "29 Jan 2027", "January 2027", "January to March 2027"
 * off    how long until then, or '' when nobody can say
 * on     the day, month or year as a case keeps it, or nothing when the time itself is known
 * loose  the day is not known
 */
export function launchTime(x) {
  const t = new Date(x.net),
    id = x.net_precision?.id ?? (x.status?.id === 2 ? 7 : x.status?.id === 8 ? 5 : 1);
  if (isNaN(t)) return { words: 'Not known yet', off: '', loose: true };
  const iso = t.toISOString(),
    date = iso.slice(0, 10),
    y = date.slice(0, 4),
    months = (a, b) => ({ words: `${MONTHS[a]} to ${MONTHS[b]} ${y}`, off: '', on: y, loose: true });
  if (id <= 2) return { words: when(x.net), off: ago(x.net), loose: false };
  if (id <= 5)
    return { words: day(date) + (id === 3 ? ', in the morning there' : id === 4 ? ', in the afternoon there' : ''), off: ago(date), on: date, loose: false }; // prettier-ignore
  if (id === 6) return { words: `In the week of ${day(date)}`, off: '', on: date.slice(0, 7), loose: true };
  if (id === 7) return { words: `${MONTHS[t.getUTCMonth()]} ${y}`, off: '', on: date.slice(0, 7), loose: true };
  if (id <= 11) return months((id - 8) * 3, (id - 8) * 3 + 2);
  if (id <= 13) return months((id - 12) * 6, (id - 12) * 6 + 5);
  if (id === 16) return { words: `In the ${y.slice(0, 3)}0s`, off: '', on: y, loose: true };
  return { words: id === 15 ? `Budget year ${y}` : y, off: '', on: y, loose: true };
}
/** Sorts by the day, and within it those whose day is known come first. */
export const launchSort = x => `${x.net}${launchTime(x).loose ? 1 : 0}`;
