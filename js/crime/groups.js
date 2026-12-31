// The groups that reported crimes are sorted into, with their colours on the map.
//
// The first group whose words are in the title of a report wins, see groupOf(); the publisher's finer description only counts when none
// is. The colours stay apart from each other for people who confuse red and green, or blue and yellow.
export const LIVE = '#ff6fe0'; // calls that are being answered right now
export const GROUPS = [
  [
    'violence',
    'Violence and threats',
    '#f0413e',
    /assault|as(sa?u?)?lt\b|\badw\b|batter|homicide|murder|manslaughter|killing|robber|hold.?up|\brape|\bsex|violen|dom(estic)? viol|(domestic|elder|child) abuse|weapon|firearm|gun\b|gunshot|shoot|\bshots?\b|stabb|kni(fe|ves)\b|\bfight|mayhem|imprisonment|endanger|kidnap|abduct|stalk|intimidat|threat|harass|menac|armed (person|encounter|subject)|hijack|carjack|human traff|extort|molest|child/i,
  ],
  [
    'theft',
    'Theft, burglary, fraud',
    '#ffdf4f',
    /theft|burgl|larc\b|larcen|shoplift|steal|\bstole|break(ing)?.{0,5}ent|break.?in\b|broken into|housebreak|commercial break|\bb ?& ?e\b|pocket.?pick|pickpocket|purse.?snatch|jostl|obtained by crime|fraud|forge|counterfeit|decepti|false preten|flim|credit card|launder|embezzl|swindl|scam|identity|impersonat|bad checks?|vehicle crime|taken? .{0,12}without|unauthori[sz]ed use of (a )?(motor )?veh|joy.?rid|tamper.{0,12}vehic/i,
  ],
  [
    'damage',
    'Damage and fire',
    '#ff9a3c',
    /damag|\bdam\b|vand|\bdest(\b|ruct)|arson|\b(wild|bush)?fire(?!arm)|graffiti|mischief|explos|burn/i,
  ],
  [
    'vehicles',
    'Crashes and traffic',
    '#2f8bff',
    /vehic|\bcar\b|\bauto(mobile)?\b|motorcycle|motorist|\bdriv(e|er|ing)|scooter|traf(f|fic)?\b|\bm ?\/ ?v\b|\bmv[aci]\b|crash|collision|accident(?! at work)|\b(duii?|dwi|oui|owi|ovi)\b|impaired op|roadside|operating after|plate|hit.{1,5}(run|skip)|parking/i,
  ],
  [
    'drugs',
    'Drugs and disorder',
    '#26d3b0',
    /drug|narcot|controlled subst|marij|\bcds\b|liquor|alcohol|drunk|drinking|intoxic|disorder|disturb|noise|loud|barking|dispute|quarrel|riot|unwanted|refus.{1,5}to leave|public (order|peace)|nuisance|trespass|anti-?social|loiter|camping|litter|urinat|panhandl|prostitut|lewd|gambl|indecen|obscen|peace/i,
  ],
  ['other', 'Everything else', '#ffffff', /(?:)/],
];
/* An alarm that rings is nothing yet, and somebody who looks suspicious has done nothing. */
const NOTHING_YET = /\balarms?\b|^(wanted|lookout)\b|\bsuspicious\b(?!.{0,12}(fire|death))/i,
  /* A crash that damaged something is a crash, no vandalism. */
  CRASH = /accident(?! at work)|crash|collision|\bmv[aci]\b|hit.{1,5}(run|skip)|(leav|left).{0,15}scene/i;
const NO_GUN =
    /strong.?arm(ed)?|\b(not |un)armed|(\bno|\bwithout( an?)?|other than|\bnon.?|personal) ?(dangerous |deadly )?(fire ?arm|gun|weapon)s?/gi,
  // headings that name guns next to other things
  HEADINGS = /assaults? \/ firearm related offences|drug and weapon law/gi;
/** Whether a report is about guns, knives or other weapons: a second way to look through the groups. */
export const armed = text =>
  /\b(hand|shot)?guns?\b|gun ?(shot|fire)|\bshots? ?(fired|heard)|(sound|report)s? of shots|shot.?spotter|\bshoot(ing|er)?s?\b|firearm|\brifle|pistol|\barmed\b|\bweapons?\b|\bknif(e|ing)|\bknives\b|\bstab(bing|bed)?\b|\bcutting\b|machete|dagger/i.test(
    text.replace(HEADINGS, '').replace(NO_GUN, ''),
  );
/* What sounds like a fire and is none: smoking, fireworks, a hand for the fire service, an alarm that rang by itself. */
const NO_FIRE = [
  /((auto\w*|residential|commercial|false) )?(fire|smoke) ?(alarm|detector|drill|inspection|prevention|hydrant|code|lane|permit|watch|hazard|engine|truck|crew|station|dep\w*)s?/gi,
  /false (report|alarm).{0,20}\bfires?\b/gi,
  /\bsmoke( ?\/ ?| or )?(ingest|consume|marij|cannabis|pot\b)[^,;]*/gi,
  /\bfire ?(works?|arms?|crackers?)\b/gi,
  /\bgun ?fire\b/gi,
  /(assist|help|transfer(red)?|request(ed)?|call(ed)?)( to| by| the| from| for)* fire\b/gi,
  /\bfire( assist|,? (and |& )?rescue)\b/gi,
];
/** Whether something burns, or smells and looks like it. */
export const burning = text =>
  /\bfires?\b|wild ?fire|bush ?fire|\bsmoke\b|\barson/i.test(NO_FIRE.reduce((t, no) => t.replace(no, ''), text));
const named = GROUPS.slice(0, -1),
  /* "Immediate threat" says how urgent a call is. */
  fits = text => {
    const t = text.replace(/\b(no )?immediate threat\b/gi, '');
    if (NOTHING_YET.test(t)) return 'other';
    if (CRASH.test(t) && !named[0][3].test(t)) return 'vehicles';
    return named.find(g => g[3].test(t))?.[0];
  };
/** The group of a report: 'violence', 'theft' and so on. What follows a comma in the description may be about the place: "Other, parking lot". */
export const groupOf = (what, detail = '') => fits(what) || fits(detail.split(',')[0]) || 'other';
/** The groups in the order in which they name an incident that is made of several offences: the gravest first. */
export const RANK = GROUPS.map(g => g[0]);
