// What publishers say about reuse: [words, address].
export const PDDL = ['Public domain', 'https://opendatacommons.org/licenses/pddl/1-0/'],
  PUBLIC = ['Public domain, as marked by the publisher'],
  CC0 = ['Public domain (CC0)', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  CCBY = ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ODCBY = ['Open Data Commons, attribution', 'https://opendatacommons.org/licenses/by/1-0/'],
  ODBL = ['Open Database License', 'https://opendatacommons.org/licenses/odbl/1-0/'],
  NONE = ['No licence stated'],
  /** Where the publisher's own pages were read, and none was found. */
  none = url => ['No licence stated', url];
/** The page of a data set in the catalogue that most cities with map servers use. */
export const item = id => `https://www.arcgis.com/home/item.html?id=${id}`;
