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
    /assault|as(sa?u?)?lt\b|\badw\b|batter|homicide|murder|manslaughter|killing|robber|hold.?up|\brape|\bsex|violen|dom(estic)? viol|(domestic|elder|child) abuse|weapon|firearm|gun\b|gunshot|shoot|\bshots?\b|stabb|knife|\bfight|mayhem|imprisonment|endanger|kidnap|abduct|stalk|intimidat|threat|harass|menac|hijack|carjack|human traff|extort|child/i,
  ],
  [
    'vehicles',
    'Vehicles and traffic',
    '#2f8bff',
    /vehic|\bcar\b|\bauto(mobile)?\b(?! (fire )?alarm)|motorcycle|motorist|\bdriv(e|ing)|scooter|traf(f|fic)?\b|\bm ?\/ ?v\b|\bmv[aci]\b|crash|collision|accident(?! at work)|\b(duii?|dwi|oui|owi|ovi)\b|impaired op|roadside|operating after|plate|hit.{1,5}(run|skip)|parking/i,
  ],
  [
    'damage',
    'Damage and fire',
    '#ff9a3c',
    /damag|\bdam\b|vand|\bdest(\b|ruct)|arson|\b(wild|bush)?fire(?!arm)|graffiti|mischief|explos|burn/i,
  ],
  [
    'theft',
    'Theft, burglary, fraud',
    '#ffdf4f',
    /theft|burgl|larc\b|larcen|shoplift|steal|stole|break(ing)?.{0,5}ent|break.?in\b|housebreak|commercial break|\bb ?& ?e\b|pocket.?pick|pickpocket|purse.?snatch|obtained by crime|fraud|forge|counterfeit|decepti|false preten|flim|credit card|launder|embezzl|swindl|scam|identity|impersonat|bad checks?/i,
  ],
  [
    'drugs',
    'Drugs and disorder',
    '#26d3b0',
    /drug|narcot|controlled subst|marij|\bcds\b|liquor|alcohol|drunk|drinking|intoxic|disorder|disturb|noise|loud|barking|dispute|quarrel|riot|unwanted|refus.{1,5}to leave|public (order|peace)|nuisance|trespass|anti-?social|loiter|camping|litter|urinat|panhandl|prostitut|lewd|gambl|indecen|obscen|peace/i,
  ],
  ['other', 'Everything else', '#ffffff', /(?:)/],
];
/** Whether a report is about guns or other weapons: a second way to look through the groups. */
export const armed = text =>
  /\b(hand|shot)?guns?\b|gun ?(shot|fire)|\bshots? ?(fired|heard)|(sound|report)s? of shots|shot.?spotter|\bshoot(ing|er)?s?\b|firearm|\brifle|pistol|\barmed\b|\bweapon/i.test(
    text.replace(/\bnot armed|\bunarmed|(no|without( an?)?|other than|non.?) ?(fire ?arm|gun|weapon)s?/gi, ''),
  );
/** Whether something burns, or smells and looks like it. An alarm that rang by itself is no fire yet. */
export const burning = text =>
  /\bfires?\b|wild ?fire|bush ?fire|\bsmoke\b|\barson/i.test(
    text.replace(
      /((auto\w*|residential|commercial|false) )?(fire|smoke) ?(alarm|detector|drill|inspection|prevention|hydrant|code|lane|permit|watch|dep\w*)s?/gi,
      '',
    ),
  );
const named = GROUPS.slice(0, -1),
  fits = t => named.find(g => g[3].test(t));
/** The group of a report: 'violence', 'theft' and so on. What follows a comma in the description is about the place: "Harassment, Parking lot". */
export const groupOf = (what, detail = '') => (fits(what) || fits(detail.split(',')[0]) || GROUPS.at(-1))[0];
