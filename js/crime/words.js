// The kind of a report in words that anybody can read. Publishers send what their officers type: "UUMV", "AGG ASSAULT - NFV", "THEFT I/P".
const KEEP = new Set('DUI DWI OUI OWI OVI ATM CTA US USA RV ATV GTA CCTV II III IV NSW'.split(' '));
export const squeeze = t =>
  String(t ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
/** No shouting, and a capital at the beginning. The words stay those of the publisher. */
export function plain(text) {
  const t = squeeze(text).replace(/ _ /g, ', ').replace(/_/g, ' '),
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
/** Names, and sentences in another language, as they came: none of the short forms below means there what it means in English. */
export const asIs = text => capital(squeeze(text));
/** Takes the number of the law away: "PC 459(A) BURGLARY" or "211 PC Robbery". */
export const uncode = text => squeeze(text).replace(/^(?:[A-Z]{2,3} )?\d[\dA-Z.-]*(?:\(\w+\))*\s+(?:(?:PC|VC|HS|BP|WI) )?/, '');

/* ---- whole titles ---- */
/** Titles in small letters, and what they mean. tests/crime.test.mjs sees to it that none of these words hides a report. */
export const WHOLE = {
  uumv: 'Car taken without permission',
  uuv: 'Car taken without permission',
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
  'theft f / auto': 'Theft from a car',
  'recovered o / s stolen': 'Vehicle found again, stolen in another place',
  'o / s agency 10851 vc locate': 'Vehicle found again, stolen in another place',
  'cmp chldporn / exploit': 'Child pornography or exploitation of a child',
  'dpd dems dfd n tro': 'Officer, medic or firefighter in trouble',
  'shot stabbed unk or obv death': 'Shooting or stabbing, perhaps deadly',
  'val - violation of auto law': 'Offence against the traffic laws',
  'val - operating after rev / susp.': 'Driving after the licence was taken away',
  'val - operating without authorization lawful': 'Driving without being allowed to',
  'd / l susp / rev': 'Driving after the licence was taken away',
  'restraining orders / tro, oah, custody, c': 'Restraining orders',
  'osmp notification': 'Notice about the open space and mountain parks',
  'recovery f.o.j. / property': 'Property found again for another police force',
  'foj felony warrant': 'Felony warrant of another police force',
  'foj misdemeanor warrant': 'Misdemeanor warrant of another police force',
  'weapon by prev offender powpo': 'Weapon held by somebody who may not',
  'drunkeness dip': 'Drunk in public',
  'forgery / cc / check': 'Forged credit card or check',
  'mmdp - misdemeanor marijuana diverison program': 'Marijuana, a small amount',
  'theft unauthorized use of ftd': 'Theft with a bank card',
  'false stmnt to po / sp inv / law enf empl /': 'False statement to the police',
  'false info law enf': 'False information given to the police',
  'duty strike structure / fix / hwy / lands': 'Hit and run, something beside the road damaged',
  'duty on striking unattended vehi': 'Hit and run, parked vehicle',
  'traffic - bo signals and down signs': 'Traffic lights out or signs down',
  'aid motorist child locked insd': 'Child locked in a car',
  'violation of h.o.': 'Violation of a harassment order',
  'fire alarm midrise': 'Fire alarm, building of several floors',
  'fire alarm hirise': 'Fire alarm, tall building',
  'internet pc crime': 'Internet or computer crime',
  'federal stats - drugs': 'Drug offence',
  'stat rape': 'Statutory rape',
  '(null)': '',
  undefined: '',
};
/* Codes that their publisher does not explain anywhere. Better said than guessed. */
const CODE =
  /^(?:(?=.*\d)[a-z\d-]{1,5}|[^aeiouy\s\d]{2,6}|code \d+|priority \d+|mcso|aoth|dom[a-z]{2,3}|asltos|aslt[a-z]{2}|weap(?:[jv]a?|sur)|dispj|dispos|aslta|abuseos|burgos|burgvj|animalvj)$/i;
const CLEAR = /^(dui|dwi|oui|owi|ovi|cds|mva|mvc|theft|gypsy|lynch)$/i;

/* ---- parts of titles, in the order in which they are taken ---- */
/* "$750 to $2,500". Where the publisher cuts its titles, as in "THEFT >=$750<$2", only the lower sum is known. */
const sum = t => t.replace(/\D/g, '') * (/k$/i.test(t) ? 1e3 : 1),
  between = (_, from, to) => `, $${from}${sum(to) > sum(from) ? ` to $${to}` : ' or more'}`;
const PARTS = [
  // signs
  [/[‘’`]/g, "'"],
  // "MANUF.CONTR" and "VIOL.OF": a short form is made a word of its own, or its dot would take the space to the next word with it
  [/(?<=\b[a-z]{3,})\.(?=[a-z]{2})/gi, '. '],
  [/\bfailure to stop after accident\b.*/i, 'hit and run'],
  // what a call taker puts in front or behind: a code before the same in words, the desk that took it, the unit that looks after it
  [/^(c\d|ts|cpc|cep|ppc|uemv|uumv) (?=[a-z]+ [a-z&])/i, ''],
  [/^(nibrs|ot warrant|local(?= local)|2015) /i, ''],
  [/ [mf] - \d+[a-z]?$/i, ''],
  [/^dui (?=\w.*(driv|influence|intox|drunk|impair))/i, ''],
  [/^vehicular - /i, 'crash - '],
  [/^(box[a-z]?|tru|trs|mvi|evt|event|dice|pfe|ocr) ?- ?(?=\w)/i, ''],
  [
    /^(alarm(rb|bb|bh|v)|theftt|fraudt|stlveht|lostt|followt|ws|dt|inv|ani|animalvj|gh|stab|domvt|harasst|vandalt|burgt|aslt?t|shooto) ?- ?(?=[a-z])/i,
    '',
  ],
  [/^(bfmv|tfmv)[ ,-]+(?=[a-z])/i, ''],
  [/^bmv\b/i, 'break-in into a car'],
  [/(?<=\bparts) ?\/ ?acc(es+)?\b\.?/i, ''],
  [/^trs\b[ /]*/i, ''],
  [/\W*\btrs\b\W*$/i, ''],
  [/[ -]+trs\b(?=,| - )/i, ''],
  [/ - telephone reporting unit$/i, ', reported by telephone'],
  [/ -? ?(- )?occurred earlier$/i, ', a while ago'],
  [/ just occur+ed( - routine)?$/i, ', just happened'],
  [/ - (generalist|ziu)\b/gi, ''],
  [/ - ?zone \d+\b| zone \d+\b/gi, ''],
  [/ - \$25k and over\b/i, ', $25,000 or more'],
  [/ - victim 17 or under\b/i, ''],
  [/ - attempt$/i, ', attempted'],
  [/(?<!phone|emerge?ncy|emerg|911|9-1-1|obscene|annoying|threatening|kind of) call$/i, ''],
  [/ supplement$/i, ', added to an earlier report'],
  [/,? criminal attempt$/i, ', attempted'],
  [/ attempt$/i, ', attempted'],
  [/^\(attempted\) (.*)/i, '$1, attempted'],
  [/ - subset of.*/i, ''],
  [/ \((p|pfe|t|h|sid|breakable|unbreakable|le|law|free text)\)/gi, ''],
  [/\(t\)$|\(h\)$|\(ucw\)|\(uumv\)|\(a \/ c\)/gi, ' '],
  [/\(valid only:[^)]*\)?/i, ''],
  // that somebody has no home, or how old a person is that was hurt, is nobody's business, nor what the one who stole had done before
  [/ ?\(prior special conviction\b[^)]*\)?/i, ''],
  [/ unhoused\b/i, ''],
  [/\b(under|less than|u ?\/) \d+ yoa\b/gi, 'under age'],
  [/[ ,(]*\b\d+ ?yo? ?(a|&|and)? ?(up|under|or older|and older|older)?\b\)?/gi, ' '],
  [/[ ,-]*\b(on )?a person \d+ yoa.*/i, ' on an older person'],
  // when it happened
  [/ (i|in) ?\/ ?(p|progress)\b/gi, ', going on'],
  [/ inprogress\b| - in progress$/i, ', going on'],
  [/ j ?\/ ?[oh]\b/gi, ', just happened'],
  [/: (report )?hot$/i, ', just happened'],
  [/(: ?(rpt|report)? ?| )cold$/i, ', a while ago'],
  [/^assault C$/i, 'assault, class C'],
  [/\bcls ([abc])$/i, (_, c) => `class ${c.toUpperCase()}`],
  // whether somebody meant to do it, which every crime of this name needs: intentionally or knowingly
  [/[ -]*\bint ?\/ ?kn(ow)?( ?\/ ?reck)?\b/i, ''],
  [/ ?\(must be supplemental\)| must be supplemental\b/i, ''],
  [/\bnot f ?\/ ?arm\b/gi, 'not a firearm'],
  [/\bf ?\/ ?arm\b/gi, 'firearm'],
  [/\bpo ?\/ ?fire\b/gi, 'officer or firefighter'],
  [/ ?\/ ?susp \d+ ?yrs old\w*/i, ''],
  [/\bsusp(?= (over|under)\b)/gi, 'suspect'],
  // the law
  [/^((pc|hsc|tc|trc|abc) )?\d[\d.]*(\([\w, -]+\))+\d?(auto)? ?(20\d\d )?\s*(?=[a-z])/i, ''],
  [/^(\([a-z\d]\) ?)+|^[BG] (?=[A-Z][a-z])/i, ''],
  // numbers of laws: "14-224(A)* EVADE RESPONSIBILITY", "41.24(A), Trespass" and "THEFT OF MEDICAL RECORDS 1ST 218A.322 41849 90Z"
  [/^(?!9-1-1)(pa)?\d+[a-z]?-\d+\S* (?=[a-z]{3})/i, ''],
  [/^\d[\d.]+(\(\w+\)\d?)*, (?=[a-z]{3})/i, ''],
  [
    / ?\(?(\b(pc|p\.c\.|hsc|boc|lgc) ?)?(?<![\d$])(\d{2,3}\.?a?\.\d{2,}|\*+\.\*+)( ?\([\w,-]+\))*( \d{5})?( \d\d[\da-z])?\)?$/i,
    '',
  ],
  [/ tc \d[\d.]*(\([\w-]+\)\d?)*$/i, ''],
  [/(?<=\$\d{1,3}(,\d{3})+)\d{3}\.\d{3}\b.*$/, ''],
  [/(?<=\d[k\d]*) [a-c]$/i, ''],
  [/^[fm]: /i, ''],
  [/( - |: ?)[fm]$/i, ''],
  [/: [fm]: /gi, ': '],
  [/: ?[fm]-/gi, ': '],
  [/\b(\d+ ?\/ ?)?\d+\(a\) (?=agg)/i, ''],
  [/\(no injury, /i, '('],
  [/ ?([<>]) ?or equals?( to)?\b ?/gi, ' $1='],
  // a sum that was cut: "<$30K", "<$30,000" and ">=$30K"
  [/(?<=livestock|\bls) ?<\$30$/i, ''],
  [/,? ?[<>]=? ?\$\d{1,3}(,\d{3})*,\d{0,2}$/, ''],
  [/,? ?>=? ?\$\d$/, ''],
  [/ ?(?:>=? ?)?\$([\d,]+k?) ?[<>]=? ?\$?([\d,]+k?)/gi, between],
  [/-? ?\$?([\d,]+) or > but ?< ?\$([\d,]+)/gi, between],
  [/-? ?> ?\$?([\d,]+) but ?< ?\$([\d,]+)/gi, between],
  [/-? ?\$([\d,]+) or less/g, ', up to $$$1'],
  [/ but ?< ?\$/gi, ' but less than $$'],
  [/ ?< ?\$([\d,]+)( loss)?/g, ', up to $$$1'],
  [/ ?> ?\$([\d,]+)( loss)?/g, ', more than $$$1'],
  [/ under \$100\b/i, ', less than $100'],
  [/ under \$1k\b/i, ', less than $1,000'],
  [/ over \$1k\b/i, ', more than $1,000'],
  [/ bac >= ?0?\.\d+/i, ', much alcohol'],
  [/(?<=\billegal dumping\b[^<>=]*?)( or)? ?[<>=].*/i, ''],
  [/(?<!\bexc\w*) ?=?[<>]=?\d[\d,]*( ?\/ ?\d+)? ?(g|gr|oz|lbs?)(?![a-z])/gi, ''],
  [/( or >=?| ?[<>]=? ?\$)$/, ''],
  // groups of drugs in the laws of Texas
  [/\bpg ?\d(-?[ab])?(( \/ | or )\d-?[ab]?)?/gi, ''],
  [/ (not in )?pen grp\b( \d(-?[ab])?\b)*(( \/ | or )\d(-?[ab])?\b)*( au\b)?/gi, ''],
  [/,? ?>= ?\$(\d[\d,]*k?)-\$(\d[\d,]*k?)/gi, between],
  [/ ?>= ?\$([\d,]+k?)/gi, ', $$$1 or more'],
  [/ 2 ?\/ ?more pr[a-z ]*$/i, ', not for the first time'],
  // a list cuts its titles after so many letters: what hangs over says nothing
  [/ ?\([^()]{0,8}$/, ''],
  [/, othe$| \/ et$/i, ''],
  [/\bwith ve$/i, 'with a vehicle'],
  [/\bshopli$/i, 'shoplifting'],
  [/\bauto pa$/i, 'car parts'],
  [/\bplace of w$/i, 'place of worship'],
  // short words
  [/\bm ?\/ ?v\b/gi, 'motor vehicle'],
  [/\bu\.s\.(?= )/gi, 'US'],
  [/ - (als|bls) (emergent|routine)$/i, ', ambulance called'],
  [/ pri \d\b/i, ''],
  [/\b(with|via) frs\b/i, 'with the fire service'],
  [/\bcrash exch report\b/i, 'the drivers exchanged their details'],
  [/^fail (to )?id\b.*fals.*/i, 'false name given to the police'],
  [/^fail (to )?id\b.*fugi.*/i, 'fugitive did not give the right name'],
  [/^criminal trespass habit.*/i, 'trespass in a home or shelter'],
  [/\b(thft|theft) (of )?mat(erial)? alum.*/i, 'theft of metal'],
  [/ \/ ucw\b/i, ''],
  [/^ucw\b/i, 'weapon carried unlawfully,'],
  [/\bman del\b/i, 'making or selling'],
  [/^manu?f\b\.?[ -]*/i, 'making of '],
  [/\bmanuf\b\.?/gi, 'make'],
  [/\bwith int-(?=cont)/i, 'to sell, '],
  [/ ?<?\.5 gr\b( or more)?/i, ''],
  [/\bsch\.? ?zone\b/gi, 'school zone'],
  [/\bsch\.? (?=[iv]+\b)/gi, 'schedule '],
  [/\bsyn(th)? narc(otic)?\b/gi, 'synthetic narcotic'],
  [/ dfz\b.*/i, ' in a drug-free zone'],
  [/( enh)? iat\b.*$/i, ''],
  [/ ?\(pwid\)| lmco$/i, ''],
  [/\(hosp ?\/ ?med\)/i, '(hospital staff)'],
  [/\(fost care fac\)/i, '(foster home)'],
  [/\(hpd officer\)/i, '(police officer)'],
  [/\(major a \/ fv relatd\)/i, '(family)'],
  [/\bhmn trfk\b/i, 'human trafficking,'],
  // Short forms that stand for several words. Where the words beside them do not tell which, they stay as they are: a riddle is better
  // than a wrong word.
  [/\bposs(?= (gbi|sbi|great bodily|serious bodily|injur|death|patient))/gi, 'possible'],
  [/\bposs ?\/ ?acc\b/gi, 'possession of or access to'],
  [/\(auto acc\)/gi, '(car parts)'],
  [/\bfirearm acc child\b/gi, 'firearm accessible to a child,'],
  [/\bacc(?= fire)/gi, 'accidental'],
  [/(?<=\b(injury|traffic|vehicle|veh|scuba|run|fatal) )acc\b/gi, 'accident'],
  [/\brcvd\b(?=.*\bfor other\b)/gi, 'recovered'],
  [/\brcvd\b/gi, 'received'],
  [/\bdisp ?\/ ?dist\b/gi, 'dispensing or distributing'],
  [/\breq disp\b/gi, 'required disposition'],
  [/\bdis(?= conduct)/gi, 'disorderly'],
  [/\bdist ?\/? ?peace\b/gi, 'disturbing the peace'],
  [/(?<=prod ?\/ ?)dist\b|\bdist(?= (of|obsc\w*|harr?ass)\b)/gi, 'distribution'],
  [/\bbus dist\b/gi, 'business district'],
  [/^dist$|(?<=\b(major|minor|family|domestic|loud) )dist\b/gi, 'disturbance'],
  [/\bobscn? (mat|mtr)\b/gi, 'obscene material'],
  [/\bobscn?\b/gi, 'obscene'],
  [/\bmtr\b(?= ?-?veh|cycle)/gi, 'motor'],
  [/\bcomp(?= (sec|theft|crime|fraud|tresp\w*)\b)/gi, 'computer'],
  [/\bcomp(?= animal)/gi, 'companion'],
  [/\bmult comp\b/gi, 'several computers'],
  [/\bprov comp\b/gi, 'providing payment'],
  [/(?<=\b(animal|noise|parking|dog|party|traffic|music) )comp\b|\bcompl\b/gi, 'complaint'],
  [/\bconf gam\b|(?<=\bswin\w* ?\/ ?)conf\b/gi, 'confidence game'],
  [/(?<=\bto )traff?\b(?= in\b)/gi, 'traffic'],
  [/\b(traff?|trf)(?= (in|con|cont)\b)/gi, 'trafficking'],
  [/^tc(?=$|[ -]+[a-z])/i, 'traffic collision'],
  [/\bmvi\b(?= (required|expired)|\))/gi, 'vehicle inspection'],
  [/\bcomm(?= (oriented|polic|service|cent(er|re))\b)/gi, 'community'],
  [/\belec(tr?)? comm\b/gi, 'electronic communication'],
  [/(?<=\b(electronic|equip) ?(\/ ?)?)comm\b/gi, 'communication'],
  [/\bsusp(?= ?\d)/gi, 'suspect'],
  [/(?<=\b(rev|revoked|conv|driv|l|lic\w*) ?[:/]* ?)susp\b|\bsusp(?= ?\/ ?(rev|etc lic))/gi, 'suspended'],
  [/(?<=breath ?\/ ?)circ\b/gi, 'circulation'],
  [/\bpers(?= prop)/gi, 'personal'],
  [
    /(?<=\b(while|vict|victim|suspicious|susp|by|freeway -reckless) ?\/? ?)intox\b|\bintox\b\.?(?= ?(\/|person|pers|driv\w*|pedestrian|drug|sub)\b)/gi,
    'intoxicated',
  ],
  [/\bintox\b/gi, 'intoxication'],
  [/\bpublic intoxicated\b/gi, 'public intoxication'],
  [/\bdth\b/gi, 'death'],
  [/\bchld\b/gi, 'child'],
  [/\bmnr\b/gi, 'minor'],
  [/\brelatd\b/gi, 'related'],
  [/\b(evidn?)\b/gi, 'evidence'],
  [/\bphys\b/gi, 'physical'],
  [/\bfab\b/gi, 'fabricate'],
  [/\barr\b/gi, 'arrest'],
  [/\bsbi\b/gi, 'serious bodily injury'],
  [/\bgbi\b/gi, 'great bodily injury'],
  [/\bbi\b/gi, 'bodily injury'],
  [/ \(hab\)/i, ', home'],
  [/\bhab\b/gi, 'home'],
  [/\b(oth|othr)\b/gi, 'other'],
  [/\bagcy\b/gi, 'agency'],
  [/\bdang drug\b/gi, 'dangerous drug'],
  [/\bliq\b/gi, 'liquor'],
  [/^dus\b/i, 'driving while suspended:'],
  [/\bviolation of r\.o\.$/i, 'violation of a restraining order'],
  [/\bthft\b/gi, 'theft'],
  [/\bbusn\b/gi, 'business'],
  [/\btrf\b/gi, 'traffic'],
  [/\balco?h\b/gi, 'alcohol'],
  [/\breck drive\b/gi, 'reckless driving'],
  [/\bpsgway\b/gi, 'passage'],
  [/\bdriving whle lic invld\b.*/i, 'driving without a valid licence'],
  [/\bdriving while lic invld\b.*/i, 'driving without a valid licence'],
  [/\bhouseh\b/gi, 'household'],
  [/\bmot\b(?= veh)/gi, 'motor'],
  [/(?<=[a-z]) jh$/i, ', just happened'],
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
  [/^(.*?)[ ,-]*\bnon?[ -]?inj(ury|uries)?\b(.*)$/i, '$1$3, nobody hurt'],
  [/\bpersonal injury acc(ident)?$/i, 'accident, somebody hurt'],
  [/\bassault-adw\b/gi, 'assault with a deadly weapon'],
  [/\badw\b/gi, 'assault with a deadly weapon'],
  [/(?<=assault with a deadly weapon) with deadly weapon\b/gi, ''],
  [/\b(assault|of) (?=\1\b)/gi, ''],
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
  [/\b(cntl|controlled) sub\b\.?|\bcont?\.? ?sub\b\.?|\bcs(?= (pg|\W|$))|\bcs$/gi, 'controlled substance'],
  // how much of it there was, in the signs of the law
  [/(?<=controlled substance)( *((<|>|=|or equals?\b) ?)+(\d+ ?(g|oz|lbs?|au)?\b)?| *\d+ ?(g|oz|lbs?|au)\b)+/gi, ' '],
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
  [/\btbut( or disp(osition)?)?\b[ ,-]*/gi, 'theft: '],
  [/\bdisturbanc\b|\bdisturb\b(?=,|$)/gi, 'disturbance'],
  [/\bunk(n)?\b/gi, 'unknown'],
  [/\baccs\b/gi, 'accessories'],
  [/\bmisd\b/gi, 'misdemeanor'],
  [/\bfel\b/gi, 'felony'],
  [/\bmisc\b\.?/gi, 'miscellaneous'],
  [/\brpt\b|\brept\b/gi, 'report'],
  [/\baud\b/gi, 'audible'],
  [/\bcomm sex\b/gi, 'commercial sex'],
  [/\bpurch\b/gi, 'buy'],
  [/\bloitr\b/gi, 'loiter'],
  [/(?<=\b(burglary|armed in) )comm\b/gi, 'business'],
  [/\bcomm\b\.?/gi, 'commercial'],
  [/\bfr\b/gi, 'from'],
  [/\bmsltr\b/gi, 'manslaughter'],
  [/\bnon-negl\b/gi, 'non-negligent'],
  [/\bswin\b/gi, 'swindle'],
  [/\billeg\b/gi, 'illegal'],
  [/\bill(?= (alter|bomb|carry|cont|discharge|dump|ent\b|gambl|litter|opn|poss|sale|sell|sex act|theft|use|xfer))/gi, 'illegal'],
  [/\boffn\b/gi, 'offence'],
  [/\bpolice ofc\b|\bpc\b(?= \/)/gi, 'police officer'],
  [/\bs\.b\. ?injury\b/gi, 'serious injury'],
  [/\btraf\b/gi, 'traffic'],
  [/\bhwy\b/gi, 'highway'],
  [/\belec(?= (communicat|device|monitor|track|trans))/gi, 'electronic'],
  [/\belec(?= (bi(cycle|ke)|scooter|vehicle))/gi, 'electric'],
  [/\belec\b/gi, 'electrical'],
  [/\binvest\b/gi, 'investigation'],
  [/\bendagerment\b/gi, 'endangerment'],
  [/\bshopliftng\b/gi, 'shoplifting'],
  [/\bcommerical\b/gi, 'commercial'],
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
/* An ambulance that was sent along stands at the end: "Disturbance Medical", "Cutting, medics on scene". Behind "assault on" or "officer, "
   it is the one who was hurt. */
const SENT =
  /(?<!\b(on|of|to|and|or|an?|the|for|by|with|without|from|in|emergency|fire|police|officer|firefighter|false)[\s,/]*)(?<![-:&]\s*)[\s,/(]+(medics?|medical|paramedics?|ems|ambulance)( (is |are |was |were )?(on scene|called|requested|needed|notified|sent|en ?route|responding|standing by))?\)?$/i;
function spoken(t) {
  const whole = WHOLE[t.toLowerCase()];
  if (whole != null) return whole;
  const rest = t.replace(SENT, '');
  if (rest !== t && /\p{L}{2}/u.test(rest)) return `${spoken(rest) || 'Kind not stated'}, ambulance called`;
  let s = t;
  for (const [a, b] of PARTS) s = s.replace(a, b);
  s = capital(
    s
      .replace(/\(\s*\)?/g, m => (m.includes(')') ? '' : '('))
      .replace(/\s+([,:;)])/g, '$1')
      .replace(/([,:;])(?:\s*[,:;])+/g, '$1')
      .replace(/^[\s,;:*-]+|[\s,;:*-]+$/g, '')
      .replace(/\s+/g, ' '),
  );
  // some titles are only known once their short forms are words
  return WHOLE[s.toLowerCase()] ?? s;
}
/* What a name of a crime tells about the health or the home of somebody is nobody's business: of "Rape, victim with a mental disability" the
   first word is enough. */
const PRIVATE = /\bmental|homeless|unhoused|suicid|working code/i;
/** Words without what they say about somebody's health or home, as long as anything is left. */
export const discreet = text => {
  if (!PRIVATE.test(text)) return text;
  const t = text
    .replace(
      / (on|against|by|of|to|from) (an? )?(homeless|mentally \w+)( (person|subject|man|woman|adult|individual|party))?\b/gi,
      '',
    )
    .replace(/ ?\([^)]*\)?/g, m => (PRIVATE.test(m) ? '' : m));
  const kept = t.split(/(,| - |: |;)/).reduce((l, p, i, all) => {
    // every second part is the sign in front of the next one
    if (i % 2) return l;
    return PRIVATE.test(p) ? l : l + (l && i ? all[i - 1] : '') + p;
  }, '');
  return capital((kept || t).trim());
};
/** A page that translates the description of a report. Nothing is sent before somebody opens it. */
export const translated = r =>
  'https://translate.google.com/?' + new URLSearchParams({ sl: r.s.lang, tl: 'en', op: 'translate', text: r.detail });
