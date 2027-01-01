// The kind of a report in words that anybody can read. Publishers send what their officers type: "UUMV", "AGG ASSAULT - NFV", "THEFT I/P".
const KEEP = new Set('DUI DWI OUI OWI OVI ATM CTA US USA RV ATV GTA CCTV II III IV NSW'.split(' '));
export const squeeze = t =>
  String(t ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
/** No shouting, and a capital at the beginning. The words stay those of the publisher. */
export function plain(text) {
  const t = squeeze(text).replace(/_/g, ' '),
    s = (/\p{Lu}{2}/u.test(t) && !/\p{Ll}{2}/u.test(t) ? t.replace(/[\p{L}\d']+/gu, w => (KEEP.has(w) ? w : w.toLowerCase())) : t)
      .replace(/\bw\/o\b ?/gi, 'without ')
      .replace(/\bw\/ ?/gi, 'with ')
      .replace(/ ?\/ ?/g, ' / ')
      .replace(/([a-z]) ?:(?=\w)/gi, '$1: ')
      .replace(/^[\s,;:*-]+|[\s,;:*-]+$/g, '')
      .replace(/\s+/g, ' ');
  return capital(s);
}
const capital = s => s && s[0].toUpperCase() + s.slice(1);
/** Takes the number of the law away: "PC 459(A) BURGLARY" or "211 PC Robbery". */
export const uncode = text => squeeze(text).replace(/^(?:[A-Z]{2,3} )?\d[\dA-Z.-]*(?:\(\w+\))*\s+(?:(?:PC|VC|HS|BP|WI) )?/, '');

/* ---- whole titles ---- */
const WHOLE = {
  uumv: 'Car taken without permission',
  udaa: 'Car taken without permission',
  bmv: 'Break-in into a car',
  adw: 'Assault with a deadly weapon',
  bolo: 'Lookout for a person or a vehicle',
  hs: 'Drug offence',
  generic: '',
  'null (no type listed)': '',
  'suspicious occ': 'Suspicious occurrence',
  'comm oriented police': 'Community policing',
  'veh cites,vin,tows,dui': 'Tickets, vehicle checks, tows and drunk driving',
  'major dist (violence)': 'Major disturbance with violence',
  'daev-dist armed encounter veh': 'Disturbance, armed person in a vehicle',
  'daef-dist armed encounter foot': 'Disturbance, armed person on foot',
  'off. agnst pub ord sensblty &': 'Offence against public order',
  'offenses against public admini': 'Offence against public authorities',
  'offenses against public administration': 'Offence against public authorities',
  'miscellaneous penal law': 'Other offence',
  'other state laws': 'Offence against another state law',
  'other state laws (non penal law)': 'Offence against another state law',
  'administrative code': 'Offence against a city rule',
  'criminal mischief & related of': 'Criminal mischief (damage)',
  'assault 3 & related offenses': 'Assault and related offences',
  'murder & non-negl. manslaughter': 'Murder or manslaughter',
  jostling: 'Jostling, as pickpockets do',
  'other offenses related to theft': 'Other offence, theft',
  'auto boost / strip': 'Car broken into or stripped of parts',
  'complaint unkn': 'Complaint, kind not known',
  'wanted vehicle / sub': 'Wanted vehicle or person',
  'h&r injury accident': 'Hit and run, somebody hurt',
  'trfc hazd / debris': 'Traffic hazard, things on the road',
  'collisn / lvng scn': 'Crash, a driver left the scene',
  'obstruct hwy': 'Road blocked',
  'crash urgent': 'Crash, urgent',
  'crash service': 'Crash, not urgent',
  'warr arr': 'Arrest on a warrant',
  'misc pc': 'Other offence',
  'engine code red': 'One fire engine sent, urgent',
  'engine code yellow': 'One fire engine sent, not urgent',
  'ladder code red': 'One ladder truck sent, urgent',
  'ladder code yellow': 'One ladder truck sent, not urgent',
  'power / gas gas': 'Gas leak or trouble with a power line',
  'hazmat all': 'Dangerous goods',
  'scrap strip bldg': 'Building stripped of metal',
  'shooting / cutting / pent wound': 'Shooting, stabbing or other wound',
  'shooting / cutting / pent wnd, report': 'Shooting, stabbing or other wound, report',
  'dest / dam / vand of property': 'Damage or vandalism',
  'demo / protest': 'Demonstration or protest',
  'weapons / brandish, prom shooting, any': 'Weapons',
  'disturbance / noise, music, verbal, barki': 'Disturbance or noise',
  'animals / bear, abuse, loose, found, inju': 'Animals',
  'theft / grand, petty, from merchant': 'Theft',
  'assaults, battery, 415 physical': 'Assault',
  'suspicious circumstance / vehicle, person': 'Suspicious circumstance, vehicle or person',
  'burglary / auto, residence, commercial': 'Burglary',
  'drugs / any narcotic related offense': 'Drug offence',
  'alcohol related / exception of dui': 'Alcohol offence',
  '40 / 01 - other': 'Other',
  dws: 'Driving with a suspended licence',
};
/* Codes that their publisher does not explain anywhere. Better said than guessed. */
const CODE =
  /^(?:(?=.*\d)[a-z\d-]{1,5}|[^aeiouy\s\d]{2,6}|code \d+|priority \d+|mcso|aoth|dom[a-z]{2,3}|asltos|aslt[a-z]{2}|weap[jv]a?|abuseos|burgos|burgvj|animalvj)$/i;
const CLEAR = /^(dui|dwi|oui|owi|ovi|cds|mva|mvc|theft|gypsy|lynch)$/i;

/* ---- parts of titles, in the order in which they are taken ---- */
const PARTS = [
  // signs
  [/[‘’`]/g, "'"],
  [/ ?_ ?/g, ', '],
  [/\bfailure to stop after accident\b.*/i, 'hit and run'],
  // what a call taker puts in front or behind: a code before the same in words, the desk that took it, the unit that looks after it
  [/^(c\d|ts|cpc|cep|ppc|uemv|uumv) (?=[a-z]+ [a-z])/i, ''],
  [/^dui (?=\w.*(driv|influence|intox|drunk|impair))/i, ''],
  [/^(box[a-z]?|tru|trs|mvi|evt|event|dice|pfe|ocr) ?- ?(?=\w)/i, ''],
  [
    /^(alarm(rb|bb|bh|v)|theftt|fraudt|stlveht|lostt|followt|ws|dt|inv|ani|animalvj|gh|stab|domvt|harasst|vandalt|burgt|aslt?t) ?- ?(?=[a-z])/i,
    '',
  ],
  [/^(bfmv|tfmv)[ ,-]+(?=[a-z])/i, ''],
  [/^bmv\b/i, 'break-in into a car'],
  [/(?<=\bparts) ?\/ ?acc(es+)?\b\.?/i, ''],
  [/^trs\b[ /]*/i, ''],
  [/\W*\btrs\b\W*$/i, ''],
  [/ - telephone reporting unit$/i, ', reported by telephone'],
  [/ -? ?(- )?occurred earlier$/i, ', a while ago'],
  [/ just occur+ed( - routine)?$/i, ', just happened'],
  [/ - (generalist|ziu)\b/gi, ''],
  [/ - ?zone \d+\b| zone \d+\b/gi, ''],
  [/ - \$25k and over\b/i, ', $25,000 or more'],
  [/ - victim 17 or under\b/i, ''],
  [/ - attempt$/i, ', attempted'],
  [/(?<!phone) call$/i, ''],
  [/ supplement$/i, ', added to an earlier report'],
  [/,? criminal attempt$/i, ', attempted'],
  [/ attempt$/i, ', attempted'],
  [/^\(attempted\) (.*)/i, '$1, attempted'],
  [/ - subset of.*/i, ''],
  [/ \((p|pfe|t|h|sid|breakable|unbreakable|le|law|free text)\)/gi, ''],
  [/\(t\)$|\(h\)$|\(ucw\)|\(uumv\)|\(a \/ c\)/gi, ' '],
  [/\(valid only:[^)]*\)?/i, ''],
  // that somebody has no home, or how old a person is that was hurt, is nobody's business
  [/ unhoused\b/i, ''],
  [/\b(under|less than) \d+ yoa\b/gi, 'under age'],
  [/[ ,(]*\b\d+ ?yo? ?(a|&|and)? ?(up|under|or older|and older|older)?\b\)?/gi, ' '],
  [/[ ,-]*\b(on )?a person \d+ yoa.*/i, ' on an older person'],
  // when it happened
  [/ (i|in) ?\/ ?(p|progress)\b/gi, ', going on'],
  [/ inprogress\b| - in progress$/i, ', going on'],
  [/ j ?\/ ?[oh]\b/gi, ', just happened'],
  [/: (report )?hot$/i, ', just happened'],
  [/(: ?(rpt|report)? ?| )cold$/i, ', a while ago'],
  [/(?<=[a-z]{3})(?<!class) C$/i, ', a while ago'],
  // the law
  [/^((pc|hsc|tc|trc|abc) )?\d[\d.]*(\(\w+\))+ ?[a-z]*(20\d\d)?\s+(?=[a-z])/i, ''],
  [/(?<=\d[k\d]*) [a-c]$/i, ''],
  [/^[fm]: /i, ''],
  [/( - |: ?)[fm]$/i, ''],
  [/: [fm]: /gi, ': '],
  [/: ?[fm]-/gi, ': '],
  [/\b(\d+ ?\/ ?)?\d+\(a\) (?=agg)/i, ''],
  [/\(no injury, /i, '('],
  [/ ?>=?\$([\d,]+k?)<=?\$?([\d,]+k?)/gi, ', $$$1 to $$$2'],
  [/ ?>= ?\$([\d,]+k?)<\$([\d,]+k?)/gi, ', $$$1 to $$$2'],
  [/-? ?\$?([\d,]+) or > but ?< ?\$([\d,]+)/g, ', $$$1 to $$$2'],
  [/-? ?> ?\$?([\d,]+) but ?< ?\$([\d,]+)/g, ', $$$1 to $$$2'],
  [/-? ?\$([\d,]+) or less/g, ', up to $$$1'],
  [/ ?< ?\$([\d,]+)( loss)?/g, ', up to $$$1'],
  [/ ?> ?\$([\d,]+)( loss)?/g, ', more than $$$1'],
  [/ under \$100\b/i, ', less than $100'],
  [/ under \$1k\b/i, ', less than $1,000'],
  [/ over \$1k\b/i, ', more than $1,000'],
  [/ bac >= ?0?\.\d+/i, ', much alcohol'],
  [/ ?=?[<>]=?\d+ ?(g|gr|oz|lbs?)(?![a-z])/gi, ''],
  [/ or >=?$/, ''],
  [/\bpg \d(-[ab])?( \/ \d-?[ab]?)?/gi, ''],
  // short words
  [/ - nfv\b/i, ' outside the family'],
  [/ - fv\b/i, ' in the family'],
  [/\bfam(ily)? viol(ence)? ?-? ?/i, 'family violence: '],
  [/\bdom(estic)? viol?\b/gi, 'domestic violence'],
  [/\binv domestic violence/gi, ', domestic violence'],
  [/^dv\b ?-? ?/i, 'domestic violence: '],
  [/\bpd accident\b/i, 'accident with damage'],
  [/\b(prop|property) damage acc(ident)?\b/i, 'accident with damage'],
  [/\buumv[- ]*/i, 'car taken without permission '],
  [/car taken without permission (unauthorized use of (a )?motor veh(icle)?|theft of vehicle)/i, 'car taken without permission'],
  [/\(car taken without permission \)/i, ''],
  [/\bcar taken without permission (?=\))/i, 'car taken without permission'],
  [/\bduii\b/gi, 'driving under the influence'],
  [/\bdws \/ dwr\b/i, 'driving with a suspended licence'],
  [/\bdrive under suspend\b/i, 'driving with a suspended licence'],
  [/\bdriving under revoke\b/i, 'driving with a revoked licence'],
  [/\bmva\b/gi, 'accident'],
  [/\bmv[ci]\b( - )?/gi, 'crash, '],
  [/\bcrash, pi\b/i, 'crash, somebody hurt'],
  [/\btc\b/gi, 'traffic collision'],
  [/^(.*?)[ ,-]*\bnon?[ -]?inj(ury|uries)?\b(.*)$/i, '$1$3, nobody hurt'],
  [/\bpersonal injury acc\b/i, 'accident, somebody hurt'],
  [/\bassault-adw\b/gi, 'assault with a deadly weapon'],
  [/\badw\b/gi, 'assault with a deadly weapon'],
  [/\b(agg|aggr|aggrav)\b\.?/gi, 'aggravated'],
  [/\b(asslt|aslt|aslts?|assalt)\b/gi, 'assault'],
  [/\bbatt\b/gi, 'battery'],
  [/\b(burg|burgl)\b/gi, 'burglary'],
  [/\blarc\b/gi, 'larceny'],
  [/\bharr?as\b/gi, 'harassment'],
  [/\bharrass/gi, 'harass'],
  [/\brob\b/gi, 'robbery'],
  [/\bvand\b/gi, 'vandalism'],
  [/\b(dest|destruct)\b\.?/gi, 'destruction'],
  [/\bdestruction (of )?prop(erty)?\b/gi, 'destruction of property'],
  [/\bmal\b\.?/gi, 'malicious'],
  [/\bcriminal mis\b|\bcrim(inal)? misch?\b/gi, 'criminal mischief'],
  [/\bcrim(?=\b(?! ?-))/gi, 'criminal'],
  [/\btresp\b/gi, 'trespass'],
  [/\bsus(p|icious)\b/gi, 'suspicious'],
  [/\bcirc\b/gi, 'circumstances'],
  [/\bpers\b/gi, 'person'],
  [/\bveh\b/gi, 'vehicle'],
  [/\bvehs\b/gi, 'vehicles'],
  [/\bsuspveh\b/gi, 'suspicious vehicle'],
  [/\bunocc\b/gi, 'empty'],
  [/\bocc\b/gi, 'occupied'],
  [/\boccup\b/gi, 'occupied'],
  [/\bdwell\b/gi, 'home'],
  [/\bmtr\b/gi, 'motor'],
  [/\bmv\b/gi, 'motor vehicle'],
  [/\bstln\b/gi, 'stolen'],
  [/\bprop\b/gi, 'property'],
  [/\bpriv(ate)? property?\b/gi, 'private property'],
  [/\bbldg\b/gi, 'building'],
  [/\bresd\b|\bresid?\b(?! ?arrest)/gi, 'home'],
  [/\bof res\b/gi, 'of a home'],
  [/\bnonresid\b/gi, 'not a home'],
  [/\bposs(es)?\.(?=[a-z])/gi, 'possession '],
  [/\bposs(es)?\b\.?/gi, 'possession'],
  [/\bpossession ?of\b/gi, 'possession of'],
  [/\bcntl sub\b|\bcont\. ?sub\b\.?|\bcs(?= (pg|\W|$))|\bcs$/gi, 'controlled substance'],
  [/\bcds(a)?\b/gi, 'drugs'],
  [/\bpcs\b/gi, 'possession of'],
  [/\bmarij\b/gi, 'marijuana'],
  [/\bviols?\b/gi, 'violation'],
  [/\bequiq?p?\b/gi, 'equipment'],
  [/\bparaphena?lia\b/gi, 'paraphernalia'],
  [/\bwpns?\b|\bweaps?\b/gi, 'weapon'],
  [/\bwith a?n? ?weapon\b|\bw weapon\b/gi, 'with a weapon'],
  [/\bw force\b/gi, 'with force'],
  [/\bunl\b/gi, 'unlawful'],
  [/\bunauth\b/gi, 'unauthorized'],
  [/\bdisp?\b(?= )/gi, 'disturbance'],
  [/\bdist\b/gi, 'disturbance'],
  [/\bdisturbanc\b|\bdisturb\b(?=,|$)/gi, 'disturbance'],
  [/\bunk(n)?\b/gi, 'unknown'],
  [/\bacc\b/gi, 'accident'],
  [/\baccs\b/gi, 'accessories'],
  [/\bmisd\b/gi, 'misdemeanor'],
  [/\bfel\b/gi, 'felony'],
  [/\bmisc\b\.?/gi, 'miscellaneous'],
  [/\bcomp\b/gi, 'complaint'],
  [/\bcompl\b/gi, 'complaint'],
  [/\brpt\b|\brept\b/gi, 'report'],
  [/\baud\b/gi, 'audible'],
  [/\bcomm sex\b/gi, 'commercial sex'],
  [/\bpurch\b/gi, 'buy'],
  [/\bloitr\b/gi, 'loiter'],
  [/\bcomm\b/gi, 'business'],
  [/\bfr\b/gi, 'from'],
  [/\bobscn mat\b/gi, 'obscene material'],
  [/\bmsltr\b/gi, 'manslaughter'],
  [/\bnon-negl\b/gi, 'non-negligent'],
  [/\bswin\b/gi, 'swindle'],
  [/\bconf\b/gi, 'confidence game'],
  [/\billeg\b/gi, 'illegal'],
  [/\bintox\b/gi, 'intoxicated'],
  [/\boffn\b/gi, 'offence'],
  [/\bpolice ofc\b|\bpc\b(?= \/)/gi, 'police officer'],
  [/\bs\.b\. ?injury\b/gi, 'serious injury'],
  [/\btraf\b/gi, 'traffic'],
  [/\bhwy\b/gi, 'road'],
  [/\belec\b/gi, 'electrical'],
  [/\binvest\b/gi, 'looked into'],
  [/\bendagerment\b/gi, 'endangerment'],
  [/\bshopliftng\b/gi, 'shoplifting'],
  [/\balra?ms?\b(?<!alarms?)/gi, 'alarm'],
  [/\bbe\b(?=$)/i, 'break-in'],
  [/\boff\b(?= fail| sex)/gi, 'offence:'],
];
const isCode = t => WHOLE[t.toLowerCase()] == null && CODE.test(t) && !CLEAR.test(t);
/* { t, code }: the words, and the code where it is one. The same few hundred titles come thousands of times, so they are kept. */
const known = new Map();
function words(text) {
  const raw = squeeze(text);
  if (!known.has(raw)) {
    if (known.size > 2e4) known.clear();
    const t = plain(raw);
    known.set(raw, isCode(t) ? { t: '', code: t } : { t: spoken(t) });
  }
  return known.get(raw);
}
/** The title of a report in words that anybody can read. '' when the publisher names no kind. */
export const said = text => {
  const { t, code } = words(text);
  return code ? `Kind not explained by the source (${code})` : t;
};
/** The same for a description. A code that nobody explains says nothing, and is left out. */
export const told = text => words(text).t;
function spoken(t) {
  const whole = WHOLE[t.toLowerCase()];
  if (whole != null) return whole;
  let s = t;
  for (const [a, b] of PARTS) s = s.replace(a, b);
  return capital(
    s
      .replace(/\(\s*\)?/g, m => (m.includes(')') ? '' : '('))
      .replace(/\s+([,:;)])/g, '$1')
      .replace(/([,:;])(?:\s*[,:;])+/g, '$1')
      .replace(/^[\s,;:*-]+|[\s,;:*-]+$/g, '')
      .replace(/\s+/g, ' '),
  );
}
