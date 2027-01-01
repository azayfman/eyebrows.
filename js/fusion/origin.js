// Who says what stands in a list of headlines: two lists can pass on one and the same text.

/* The short names of those who publish most through ReliefWeb. */
const KNOWN = {
  'World Health Organization': 'WHO',
  'UN Office for the Coordination of Humanitarian Affairs': 'OCHA',
  "UN Children's Fund": 'UNICEF',
  'UN High Commissioner for Refugees': 'UNHCR',
  'World Food Programme': 'WFP',
  'International Organization for Migration': 'IOM',
  'International Atomic Energy Agency': 'IAEA',
  'Food and Agriculture Organization of the United Nations': 'FAO',
  'UN News Service': 'UN News',
};
/* and how it names two places that would be taken for something else */
const PLACES = { 'occupied Palestinian territory': 'Palestine', Congo: 'Republic of the Congo' };
/* Two lists of one newsroom are one source. */
const ROOM = { 'UN humanitarian news': 'UN News' };
/**
 * Who says what stands in a list of headlines. ReliefWeb writes nothing itself: it passes on what others publish, so those count as
 * the source, and it is only named beside them. In copies made before this was noted the name stands at the start of the text.
 */
export function origin(x) {
  const old = x.by ? null : /^(?:Countr(?:y|ies): .{1,200}? )?Sources?: /.exec(x.d || ''),
    rest = old ? x.d.slice(old[0].length) : '',
    by = x.by || (old && Object.keys(KNOWN).filter(n => rest.startsWith(n)));
  if (x.s !== 'ReliefWeb' || !by?.length) return { source: ROOM[x.s] || x.s, outlet: x.s, text: x.d };
  return {
    source: KNOWN[by[0]] || by[0],
    outlet: x.s,
    via: x.s,
    about: x.c?.map(c => PLACES[c] || c),
    text: old ? rest.slice(by[0].length).trim() : x.d,
  };
}
