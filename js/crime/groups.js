// The groups that reported crimes are sorted into, with their colours on the map.
//
// The first group whose words are in the title of a report wins; the publisher's finer description only counts when none is. The
// colours stay apart from each other for people who confuse red and green, or blue and yellow.
export const LIVE = '#ff6fe0'; // calls that are being answered right now
export const GROUPS = [
  [
    'violence',
    'Violence and threats',
    '#f0413e',
    /assault|batter|homicide|murder|manslaughter|killing|robber|\brape|\bsex|violen|weapon|firearm|gunshot|\bguns?\b|shoot|\bshots?\b|stabb|knife|kidnap|abduct|stalk|intimidat|threat|harass|menac|hijack|carjack|human traff|extort|child/i,
  ],
  [
    'vehicles',
    'Vehicles and traffic',
    '#2f8bff',
    /vehic|\bcar\b|\bauto(mobile)?\b(?! (fire )?alarm)|motorcycle|scooter|traffic|crash|collision|\bdui\b|\bdwi\b|driving|hit.and.run|parking/i,
  ],
  ['damage', 'Damage and fire', '#ff9a3c', /damage|vandal|arson|fire|graffiti|mischief|explos|burn/i],
  [
    'theft',
    'Theft, burglary, fraud',
    '#ffdf4f',
    /theft|burgl|larcen|shoplift|steal|stole|break(ing)?.{0,5}ent|pickpocket|fraud|forge|counterfeit|decepti|embezzl|swindl|scam|identity|bad checks?/i,
  ],
  [
    'drugs',
    'Drugs and disorder',
    '#26d3b0',
    /drug|narcot|liquor|alcohol|drunk|intoxic|disorder|disturb|noise|public (order|peace)|nuisance|trespass|anti-?social|loiter|prostitut|gambl|indecen|obscen|peace/i,
  ],
  ['other', 'Everything else', '#ffffff', /(?:)/],
];
const named = GROUPS.slice(0, -1),
  fits = t => named.find(g => g[3].test(t));
/** The group of a report: 'violence', 'theft' and so on. What follows a comma in the description is about the place: "Harassment, Parking lot". */
export const groupOf = (what, detail = '') => (fits(what) || fits(detail.split(',')[0]) || GROUPS.at(-1))[0];
