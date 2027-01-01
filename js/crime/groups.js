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
    /assault|as(sa?u?)?lt\b|\badw\b|batter|homicide|murder|manslaughter|killing|robber|hold.?up|\brape|\bsex|violen|dom(estic)? viol|(domestic|elder|child) abuse|weapon|firearm|gun\b|gunshot|shoot|\bshots?\b|stabb|kni(fe|ves)\b|\bfight|mayhem|imprisonment|endanger|kidnap|abduct|stalk|intimidat|threat|harass|menac|armed (person|encounter|subject)|hijack|carjack|human traff|traffick\w* (of|in) (person|human|child)|extort|molest|child|fondl|sodom|oral cop|\bincest|strang(l|ul)|tortur|affray|hostage|barricaded|home invasion|unlawful restraint|(adult|person|elder\w*|famil\w*|dependent)\W.{0,12}(abuse|neglect)|abuse ?\/ ?neg|(injury|cruel\w*) to (an? )?(elder|depend|disabled|vulnerable)|offen[cs]es? causing death|violations? causing death|harm ?\/ ?death|corporal injury|entic(e|ing)|importun|luring|grooming|solicit.{0,24}\bminor|terror|\bbomb|swatting|hate crime|deadly conduct|road rage|\bporn|voyeur|peeping|intimate (visual|image|material)|image of another person|f\/ ?arm|ammunition|knuckles|switch.?blade|\bdirk\b|\brifle|body armou?r/i,
  ],
  [
    'theft',
    'Theft, burglary, fraud',
    '#ffdf4f',
    /theft|burgl|larc\b|larcen|shoplift|steal|\bstole|break(ing)?.{0,5}ent|break.?in\b|broken into|housebreak|commercial break|\bb ?& ?e\b|pocket.?pick|pickpocket|purse.?snatch|jostl|obtained by crime|fraud|forge|counterfeit|decepti|false preten|flim|credit card|launder|embezzl|swindl|scam|identity|\bpersonat|impersonat|(bad|worthless) checks?|(credit|debit|payment) card|embez|skimm|fiduciary|financial (crime|abuse|exploit)|(computer|internet|cyber|online).{0,4}crime|\bhack|organized retail|safe ?crack|\bloot(ing|er)|(toll|fare) evasion|breaking in|stripped of|vehicle crime|taken? .{0,12}without|unauthori[sz]ed use of (a )?(motor )?veh|joy.?rid|tamper.{0,12}vehic/i,
  ],
  [
    'damage',
    'Damage and fire',
    '#ff9a3c',
    /damag|\bdam\b|vand|\bdest(\b|ruct)|arson|\b(wild|bush)?fire(?!arm|.?fighter|s? (service|dep|unit|assist))|graffiti|mischief|deface|injury to property|explos|burn|\bsmoke (in|from|smell|seen|condition|investig|looked)|(smell|odou?r) of smoke/i,
  ],
  [
    'vehicles',
    'Crashes and traffic',
    '#2f8bff',
    /vehic|\bcar\b|\bauto(mobile)?\b|motorcycle|motorist|\bdriv(e|er|ing)|scooter|traf(f|fic)?\b|\bm ?\/ ?v\b|\bmv[aci]\b|crash|collision|accident(?!al| at work)|\b(duii?|dwi|oui|owi|ovi)\b|impaired op|roadside|operating after|plate|hit.{1,5}(run|skip)|parking|\bspeed|\b(drag|street|illegal) rac(e|ing)|drifters|sideshow|(red|stop) (light|sign|lamp)|\b(head|tail)? ?lamps?\b|\byield|right.of.way|following too close|turn(ing)? (signals?|movements?|around)|\bu-?turn|method of turning|turn prohib|wrong lane|lane use|(?<!intox(icated)? )pedestrian|crosswalk|(compulsory|proof of) insurance|driver.?s? licen[cs]e|instruction permit|(safety|seat) ?belt|muffler|odometer|spilling load|overtaking|mobile electronic|traffic law|in the (street|road)|thoroughfare|roadway|(?<!found )bicycle/i,
  ],
  [
    'drugs',
    'Drugs and disorder',
    '#26d3b0',
    /drug|narcot|controlled subst|marij|\bcds\b|liquor|alcohol|drunk|drinking|intoxic|disorder|disturb|noise|loud|barking|dispute|quarrel|riot|unwanted|refus.{1,5}to leave|public (order|peace)|nuisance|trespass|anti-?social|loiter|camping|litter|urinat|panhandl|prostitut|lewd|gambl|indecen|obscen|peace(?! officer)|cannab|cocaine|heroin|fentanyl|amphetamine|\bmeth\b|paraphernalia|tobacco|nitrous|open container|encampment|\bcamp\b|lodging|sleeping|\bsit ?(\/|and) ?lie|dumping|nud(e|ity)|vending|peddl|curfew|begg(ar|ing)|(?<!criminal )solicit(?!.{0,20}(crime|felony))|betting|bookmak|morals|neighbo(u)?r trouble|entry without permission|(loud|noisy|block|house|juvenile) party|party ?\/|screaming/i,
  ],
  ['other', 'Everything else', '#ffffff', /(?:)/],
];
/* An alarm that rings is nothing yet, and somebody who looks suspicious has done nothing. "Causing alarm to another" rings no bell. */
const ALARM =
    /(?<!\b(caus(e|es|ing)|annoy(ing|ance)?|harass(ing|ment)?|warrants?|affront,?|fear,?)( (or|and|an))? )\balarms?\b(?! (or|and) (annoy|distress|affront)| to (another|others|a person)| deactivation)/i,
  NOTHING_YET = new RegExp(`${ALARM.source}|^(wanted|lookout)\\b|\\bsuspicious\\b(?!.{0,12}(fire|death))`, 'i'),
  ANIMALS =
    /(cruel|abuse|neglect|tortur).*\b(animals?|livestock|dogs?|cats?)\b|\b(animals?|livestock|dogs?|cats?)\b.*(cruel|abuse|neglect|tortur)/i,
  /* A crash that damaged something is a crash, no vandalism. */
  CRASH = /accident(?!al| at work)|crash|collision|\bmv[aci]\b|hit.{1,5}(run|skip)|(leav|left).{0,15}scene/i;
const NO_GUN =
    /strong.?arm(ed)?|\b(not |un)armed|(\bno|\bwithout( an?)?|other than|\bnon.?|personal) ?(dangerous |deadly )?(fire ?arm|gun|weapon)s?/gi,
  // headings that name guns next to other things
  HEADINGS = /assaults? \/ firearm related offences|drug and weapon law/gi;
/** Whether a report is about guns, knives or other weapons: a second way to look through the groups. */
export const armed = text =>
  /\b(hand|shot)?guns?\b|gun ?(shot|fire)|\bshots? ?(fired|heard)|(sound|report)s? of shots|shot.?spotter|\bshoot(ing|er)?s?\b|firearm|\brifle|pistol|\barmed\b|\bweapons?\b|\bknif(e|ing)|\bknives\b|\bstab(bing|bed)?\b|\bcutting\b|machete|dagger|f\/ ?arm|ammunition|knuckles|switch.?blade|\bdirk\b/i.test(
    text
      .replace(HEADINGS, '')
      .replace(NO_GUN, '')
      // "Armed robbery alarm" is the name of a button, and nobody has seen a weapon
      .replace(ALARM.test(text) ? /\barmed\b/gi : '', ''),
  );
/* What sounds like a fire and is none: smoking, fireworks, a hand for the fire service, an alarm that rang by itself. */
const NO_FIRE = [
  /((auto\w*|residential|commercial|false) )?(fire|smoke) ?(alarm|detector|drill|inspection|prevention|hydrant|code|lane|permit|watch|hazard|engine|truck|crew|unit|service|station|district|regulation|protection|fight\w*|dep\w*)s?/gi,
  /\balarms? of fire\b|false (report|alarm).{0,20}\bfires?\b|\bfire report[^,;]*false\b/gi,
  /\bsmoke( ?\/ ?| or )?(ingest|consume|possess|marij|cannabis|pot\b)[^,;]*/gi,
  /\bfire ?(works?|arms?|crackers?)\b/gi,
  /\b(no|guns?|weapons?|open(s|ed|ing)?|line of|agency) ?fire\b/gi,
  /(assist|help|transfer(red)?|request(ed)?|call(ed)?)( to| by| the| from| for)* fire\b/gi,
  /\bfire( assist|,? (and |& )?rescue)\b/gi,
];
/** Whether something burns, or smells and looks like it. */
export const burning = text =>
  /\bfires?\b|wild ?fire|bush ?fire|\bsmoke\b|\barson/i.test(NO_FIRE.reduce((t, no) => t.replace(no, ''), text));
const named = GROUPS.slice(0, -1),
  /* "Immediate threat" and "Life-threatening" say how urgent a call is. */
  fits = text => {
    const t = text.replace(/\b(no )?immediate threat\b|\blife.threat\w*/gi, '');
    if (NOTHING_YET.test(t) || ANIMALS.test(t)) return 'other';
    if (CRASH.test(t) && !named[0][3].test(t)) return 'vehicles';
    return named.find(g => g[3].test(t))?.[0];
  };
/** The group of a report: 'violence', 'theft' and so on. What follows a comma in the description may be about the place: "Other, parking lot". */
export const groupOf = (what, detail = '') => fits(what) || fits(detail.split(',')[0]) || 'other';
/* Words that name a group and stand in calls about somebody's health as well: "Sick child", "Drug reaction", "Burns", "Intoxicated person". */
const WEAK =
  /(?<!\b(injury|harm|crimes?|offen[cs]es?|acts?|abuse|cruelty|violence) (to|against|of|with|on|upon) (an? )?)\b(child(ren|birth)?|minors?|sleeping|(liquor|alcohol)(?! (law|viol|offen[cs]e|sale))|drugs?(?! (law|viol|offen[cs]e|sale|activ|equip|deal|house|parapher))|cocaine|heroin|fentanyl|meth|intoxic\w*|drunk(en)?(?! driv)|drinking|burn(s|ed|ing)?|cars?|auto(mobile)?|vehicles?|motorists?|motorcycles?|scooters?|bicycles?|pedestrians?|drivers?|driving|traffic|roadside|roadway|in the (street|road)|parking|peace|loud|disturbed|screaming|camp(ing)?|encampment|lodging|domestic|party|identity)\b/gi;
/** Whether a title names an offence or an accident, for titles that speak of an ambulance as well. */
export const deed = text => !['other', undefined].includes(fits(text.replace(WEAK, ' ')));
/** The groups in the order in which they name an incident that is made of several offences: the gravest first. */
export const RANK = GROUPS.map(g => g[0]);
