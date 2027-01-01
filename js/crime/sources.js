// Official open data about crimes and emergency calls that a web page may ask by itself: the list of all of it.
//
// A source: { id, name, area, owner, kind, tz, lat, lon, reach, lag, late, page, terms, ask } and, where they apply, the others here.
//   name, owner, page  who publishes it, whose data it is, and the page of the data set
//   kind    'crime': reported crimes, or calls of the last weeks (then calls is true). 'live': emergency calls of today.
//   tz      the clock its times are written in
//   lat, lon, reach   the middle of its area and how far that goes, in km. box: [south, west, north, east] where that fits better
//   land    two letters of the country. cc: the same, where the box also holds parts of others
//   about   what a list of calls is about, where it knows only a part: 'wildfires'. A place that only such lists reach has no open data
//           about crimes, and the page says so
//   lag     how many days the newest reports are usually behind. late: the same in words, after "published". coarse: 'day' or 'month'
//           when it gives no time of day. hours: for calls that arrive here more than an hour after they were made, how
//           many that can be. daily: true when the list is only renewed once a day
//   holds   how many days its list goes back, where that is less than the 90 that can be asked for. It is said beside the number
//   exact   true: it gives exact addresses, which are rounded here
//   spot    only an area is named, and the dot stands in its middle: the zoom from which that area is seen, 14 for some streets, 12 for a
//           postcode, 9 for a county. slack: km that this dot may stand outside the circle
//   within  within({ lat, lon }): whether a place is in its area, where the box holds too much of the neighbours
//   wide    km around the place that are always asked for, where little happens within a smaller circle
//   whole   true: ask() can also be asked for all of its area at once, from its middle with its reach, in one small answer. Then it is
//           part of the list "Happening now"
//   apart   true: calls about one and the same thing stay apart. Only for the copies that scripts/calls.mjs makes
//   every   minutes between two looks at it, where the usual two would be too many
//   terms   [what the publisher says about reuse, where]
//   note    what a reader should know about it
//   lang    the language of its descriptions where that is not English: 'sv'. They are shown as they came, and nothing is concluded from
//           their words, because what the rest of the code knows are English words. The titles are translated all the same
//   ask(q)  asks for the reports; see ask.js. Its rows: { id, what, when, lat, lon } and, where they are known, detail, where, state,
//           place (what kind of place it was) and case (the number of the incident, which several offences can share)
import { MORE } from './more.js';
import { USA } from './usa.js';
import { CANADA, ELSEWHERE } from './world.js';

const of = (land, l) => l.map(s => ({ land: s.cc || land, ...s }));
export const SOURCES = [...of('US', USA), ...of('CA', CANADA), ...of('AU', ELSEWHERE), ...of('US', MORE)];
